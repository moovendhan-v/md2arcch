import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import "@utcp/http";
import { UtcpClient } from "@utcp/sdk";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { outcome } from "@/domain/agent/proposal";
import type { Access, Proposal, ToBrowser } from "@/domain/agent/protocol";
import { TOOLS } from "@/domain/agent/tools";
import { parse } from "@/domain/dsl/parse";
import { handleAgent } from "../api";
import { Room } from "../room";

/** The real MCP and UTCP clients, talking over HTTP to the handlers the Worker uses. */

const KEY = `m2a_${"k".repeat(43)}`;
const RELEASE = `diagram flowchart
title Release workflow

deploy "Deploy to ECS"
healthy "Healthy?" [shape: diamond]
live "Live" [shape: pill]

deploy -> healthy
healthy -> live : Yes
`;
const ROLLBACK = [
  { op: "add_node", id: "rollback", label: "Roll back" },
  { op: "connect", from: "healthy", to: "rollback", label: "No" },
];

/** A stand-in for the md2arch tab: it holds the diagrams and decides about proposals. */
class Tab {
  docs = new Map([["release", RELEASE]]);
  open = true;
  seen: ToBrowser[] = [];
  decide: (p: Proposal) => "applied" | "rejected" | null = () => null;
  private store = new Map<string, unknown>();
  room = new Room(
    {
      get: <T,>(k: string) => structuredClone(this.store.get(k)) as T | undefined,
      put: (k, v) => void this.store.set(k, structuredClone(v)),
      delete: (k) => void this.store.delete(k),
      list: <T,>(prefix: string) => [...this.store].filter(([k]) => k.startsWith(prefix)).map(([, v]) => structuredClone(v) as T),
      send: (m) => {
        if (this.open) setTimeout(() => this.receive(m));
        return this.open;
      },
    },
    300,
  );
  hello(access: Access) {
    this.room.receive({ t: "hello", access, active: "release", docs: [...this.docs.keys()], icons: [{ icon: "custom:deploy", name: "Deploy" }] });
    for (const [id, source] of this.docs) this.room.receive({ t: "doc", doc: { id, name: id, source } });
  }
  private receive(m: ToBrowser) {
    this.seen.push(m);
    if (m.t === "draw") this.room.receive({ t: "drawn", id: m.id, svg: "<svg/>" });
    if (m.t === "state") for (const p of m.proposals) this.answer(p, p.auto ? "applied" : this.decide(p));
  }
  answer(p: Proposal, status: "applied" | "rejected" | null) {
    if (!status) return;
    if (status === "applied") {
      const source = outcome(p, this.docs.get(p.doc));
      this.docs.set(p.doc, source);
      this.room.receive({ t: "doc", doc: { id: p.doc, name: p.name, source } });
    }
    this.room.receive({ t: "decide", id: p.id, status });
  }
  /** Messages arrive a little after the answer to the agent, as they do in a browser. */
  proposal(id: string) {
    return vi.waitFor(() => {
      const last = this.seen.findLast((m) => m.t === "state");
      const p = last?.t === "state" && last.proposals.find((x) => x.id === id);
      if (!p) throw new Error("The tab has not heard of it");
      return p;
    });
  }
}

let tab: Tab;
let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const request = new Request(base + req.url, { method: req.method, headers: req.headers as Record<string, string>, body: req.method === "POST" ? Buffer.concat(chunks) : undefined });
    const answer = (await handleAgent(request, (key) => (key === KEY ? tab.room : new Tab().room))) ?? new Response("app", { status: 404 });
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());
beforeEach(() => {
  tab = new Tab();
  tab.hello("propose");
});

type Call = (tool: string, args?: object) => Promise<{ value?: Record<string, never>; error?: string }>;

async function overMcp(key = KEY): Promise<Call> {
  const client = new Client({ name: "codex", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { authorization: `Bearer ${key}` } } }));
  expect((await client.listTools()).tools.map((t) => t.name)).toEqual(Object.keys(TOOLS));
  return async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args as Record<string, unknown> });
    const text = (r.content as { text: string }[])[0].text;
    if (r.isError) return { error: text };
    return { value: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
  };
}

async function overUtcp(key = KEY): Promise<Call> {
  const client = await UtcpClient.create(process.cwd(), {
    variables: { md2arch_MD2ARCH_KEY: key },
    manual_call_templates: [{ name: "md2arch", call_template_type: "http", http_method: "GET", url: `${base}/utcp` }],
  } as never);
  expect((await client.getTools()).map((t) => t.name)).toEqual(Object.keys(TOOLS).map((n) => `md2arch.${n}`));
  return async (name, args = {}) => {
    const r = await client.callTool(`md2arch.${name}`, { body: args });
    return { value: r.result, error: r.error };
  };
}

describe.each([["MCP", overMcp], ["UTCP", overUtcp]])("over %s", (_, connect) => {
  it("proposes a change, which leaves the diagram alone until it is accepted", async () => {
    const call = await connect();
    const list = await call("list_diagrams");
    expect(list.value).toMatchObject({ access: "propose", diagrams: [{ id: "release", open: true, kind: "flowchart" }] });
    const { version } = (await call("get_diagram")).value!;
    const r = await call("patch_diagram", { summary: "Add a rollback", edits: ROLLBACK, expected_version: version });
    expect(r.value).toMatchObject({ status: "pending", diagram: "release" });
    expect(tab.docs.get("release")).toBe(RELEASE);
    expect((await call("get_diagram")).value).toMatchObject({ source: RELEASE, waiting_for_user: [{ summary: "Add a rollback" }] });

    tab.answer(await tab.proposal(r.value!.proposal), "applied");
    expect((await call("get_proposal", { proposal: r.value!.proposal })).value).toMatchObject({ status: "applied" });
    const { diagram, problems } = parse(tab.docs.get("release")!);
    expect(problems).toEqual([]);
    expect(diagram.edges.at(-1)).toMatchObject({ from: "healthy", to: "rollback", label: "No" });
  });

  it("changes nothing when rejected, or when the change is refused", async () => {
    const call = await connect();
    const p = await call("patch_diagram", { summary: "x", edits: ROLLBACK });
    tab.answer(await tab.proposal(p.value!.proposal), "rejected");
    expect((await call("get_proposal", { proposal: p.value!.proposal })).value).toMatchObject({ status: "rejected" });
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "connect", from: "deploy", to: "nowhere" }] })).error).toContain('no node or group "nowhere"');
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "live", label: "Live" }] })).error).toContain("already exists");
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "n", label: "N", icon: "aws-nothing" }] })).error).toContain("list_icons");
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "n", label: "N", colour: "red" }] })).error).toContain("Invalid arguments");
    expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK, expected_version: "old" })).error).toContain("has changed");
    expect(tab.docs.get("release")).toBe(RELEASE);
  });

  it("respects read-only access", async () => {
    tab.hello("read");
    const call = await connect();
    expect((await call("get_diagram")).value).toMatchObject({ source: RELEASE });
    expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK })).error).toContain("read-only");
  });
});

describe("agents", () => {
  it("get nothing without a key that is in use", async () => {
    await expect(overMcp(`m2a_${"x".repeat(43)}`)).rejects.toThrow();
    const post = (headers: Record<string, string>) => fetch(`${base}/api/tools/list_diagrams`, { method: "POST", body: "{}", headers });
    expect((await post({})).status).toBe(401);
    expect((await post({ authorization: "Bearer nonsense" })).status).toBe(401);
    expect((await post({ authorization: `Bearer ${KEY}`, origin: "https://elsewhere.test" })).status).toBe(403);
    expect((await post({ authorization: `Bearer ${KEY}` })).status).toBe(200);
    expect((await fetch(`${base}/mcp`)).status).toBe(405);
    expect((await fetch(`${base}/other`)).status).toBe(404);
    // The manual is public, and must not carry anyone's key.
    expect(await (await fetch(`${base}/utcp`)).text()).not.toContain("m2a_");
  });

  it("edit at once when allowed to, but never commit by themselves", async () => {
    tab.hello("edit");
    const call = await overMcp();
    expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK })).value).toMatchObject({ status: "applied" });
    expect(tab.docs.get("release")).toContain("Roll back");
    expect((await call("request_commit", { message: "Add rollback" })).value).toMatchObject({ status: "pending" });
  });

  it("do not propose the same thing twice", async () => {
    const call = await overMcp();
    const args = { summary: "x", edits: ROLLBACK, request_id: "r1" };
    const first = await call("patch_diagram", args);
    expect((await call("patch_diagram", args)).value!.proposal).toBe(first.value!.proposal);
    tab.answer(await tab.proposal(first.value!.proposal), "applied");
    expect((await call("patch_diagram", { summary: "x", edits: [ROLLBACK[1]] })).value).toMatchObject({ status: "unchanged" });
  });

  it("can build on a diagram that still waits, and are told when no tab is open", async () => {
    tab.open = false;
    const call = await overMcp();
    const made = await call("create_diagram", { name: "Shop", summary: "x", template: "aws-serverless" });
    expect(made.value).toMatchObject({ status: "pending", note: expect.stringContaining("No md2arch tab") });
    const { diagram } = made.value!;
    expect((await call("patch_diagram", { diagram, summary: "x", edits: [{ op: "add_node", id: "cache", label: "Cache", icon: "aws-elasticache", group: "aws" }, { op: "connect", from: "orders", to: "cache" }] })).value).toMatchObject({ status: "pending" });
    expect((await call("export_diagram")).error).toContain("No md2arch tab");
    tab.open = true;
    expect((await call("export_diagram")).value).toEqual({ format: "svg", svg: "<svg/>" });
  });

  it("find icons, the user's own included", async () => {
    const call = await overMcp();
    expect((await call("list_icons", { query: "deploy", provider: "mine" })).value).toEqual([{ icon: "custom:deploy", name: "Deploy", provider: "mine" }]);
    expect((await call("list_icons", { query: "alb" })).value).toMatchObject([{ icon: "aws-elb" }]);
    expect((await call("validate_diagram", { source: "a [icon: custom:deploy]\nb [icon: custom:other]\na -> b" })).value).toEqual({ ok: false, problems: [expect.stringContaining("custom:other")] });
  });
});
