import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import "@utcp/http";
import { UtcpClient } from "@utcp/sdk";
import WebSocket from "ws";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { outcome } from "@/domain/agent/proposal";
import { OFF, SUBPROTOCOL, TAKEN, type Access, type FromBrowser, type Proposal, type ToBrowser } from "@/domain/agent/protocol";
import { TOOLS } from "@/domain/agent/tools";
import { parse } from "@/domain/dsl/parse";
import { openLocal, type Local } from "../src/local";
import { mcpSession } from "../src/mcp";

/** The real MCP and UTCP clients, with a stand-in for the browser on the other side. */

const SITE = "https://md2arch.cybertechmind.com";
const PORT = 20_000 + (process.pid % 20_000);
const base = `http://127.0.0.1:${PORT}`;
const open = () => openLocal({ port: PORT, patience: 400 });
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

const SHOP = { id: "shop", name: "Shop" };

/** A stand-in for the md2arch tab: it holds the diagrams and decides about proposals. */
class Tab {
  docs = new Map([["release", RELEASE]]);
  seen: ToBrowser[] = [];
  closed = 0;
  decide: (p: Proposal) => "applied" | "rejected" | null = () => null;
  private ws!: WebSocket;
  async connect(access: Access, origin = SITE) {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}`, SUBPROTOCOL, { origin });
    this.ws.on("message", (m) => this.receive(JSON.parse(String(m)) as ToBrowser));
    this.ws.on("close", (code) => (this.closed = code));
    await new Promise((ok, no) => this.ws.once("open", ok).once("error", no));
    this.send({ t: "hello", access, active: "release", docs: [...this.docs.keys()], icons: [{ icon: "custom:deploy", name: "Deploy" }] });
    for (const [id, source] of this.docs) this.send({ t: "doc", doc: { id, name: id, source, workspace: SHOP } });
    // The answer to the greeting shows that it has arrived.
    await vi.waitFor(() => expect(this.seen.length).toBeGreaterThan(0));
    return this;
  }
  send(m: FromBrowser) {
    this.ws.send(JSON.stringify(m));
  }
  /** Wait until everything sent so far has been read: messages arrive in order, so a pong comes after them. */
  arrived() {
    this.ws.ping();
    return new Promise((ok) => this.ws.once("pong", ok));
  }
  async close(code = 1000) {
    this.ws.close(code);
    await vi.waitFor(() => expect(this.closed).toBe(code));
  }
  private receive(m: ToBrowser) {
    this.seen.push(m);
    if (m.t === "draw") this.send({ t: "drawn", id: m.id, svg: "<svg/>" });
    if (m.t === "state") for (const p of m.proposals) this.answer(p, p.auto ? "applied" : this.decide(p));
  }
  answer(p: Proposal, status: "applied" | "rejected" | null) {
    if (!status) return;
    if (status === "applied") {
      const source = outcome(p, this.docs.get(p.doc));
      this.docs.set(p.doc, source);
      this.send({ t: "doc", doc: { id: p.doc, name: p.name, source, workspace: SHOP } });
    }
    this.send({ t: "decide", id: p.id, status });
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
let local: Local;

beforeEach(async () => {
  local = await open();
  tab = await new Tab().connect("propose");
});
afterEach(() => local.close());

type Call = (tool: string, args?: object) => Promise<{ value?: Record<string, never>; error?: string }>;

async function overMcp(to: Local = local): Promise<Call> {
  const client = new Client({ name: "codex", version: "1" });
  const handle = mcpSession(to);
  const transport: Transport = {
    start: async () => {},
    close: async () => {},
    send: async (m) => {
      const answer = await handle(JSON.parse(JSON.stringify(m)));
      if (answer) transport.onmessage?.(JSON.parse(JSON.stringify(answer)));
    },
  };
  await client.connect(transport);
  expect((await client.listTools()).tools.map((t) => t.name)).toEqual(Object.keys(TOOLS));
  return async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args as Record<string, unknown> });
    const text = (r.content as { text: string }[])[0].text;
    if (r.isError) return { error: text };
    return { value: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
  };
}

async function overUtcp(): Promise<Call> {
  const client = await UtcpClient.create(process.cwd(), {
    manual_call_templates: [{ name: "md2arch", call_template_type: "http", http_method: "GET", url: `${base}/utcp` }],
  } as never);
  expect((await client.getTools()).map((t) => t.name)).toEqual(Object.keys(TOOLS).map((n) => `md2arch.${n}`));
  return async (name, args = {}) => {
    const r = await client.callTool(`md2arch.${name}`, { body: args });
    return { value: r.result, error: r.error };
  };
}

describe.each([["MCP", overMcp], ["UTCP", overUtcp]])("over %s", (_, over) => {
  it("proposes a change, which leaves the diagram alone until it is accepted", async () => {
    const call = await over();
    const list = await call("list_diagrams");
    expect(list.value).toMatchObject({ access: "propose", workspaces: [{ id: "shop", name: "Shop", pages: [{ id: "release", open: true, kind: "flowchart" }] }] });
    const { version } = (await call("get_diagram")).value!;
    const r = await call("patch_diagram", { summary: "Add a rollback", edits: ROLLBACK, expected_version: version });
    expect(r.value).toMatchObject({ status: "pending", diagram: "release" });
    expect(tab.docs.get("release")).toBe(RELEASE);
    expect((await call("get_diagram")).value).toMatchObject({ source: RELEASE, waiting_for_user: [{ summary: "Add a rollback" }] });

    tab.answer(await tab.proposal(r.value!.proposal), "applied");
    await tab.arrived();
    expect((await call("get_proposal", { proposal: r.value!.proposal })).value).toMatchObject({ status: "applied" });
    const { diagram, problems } = parse(tab.docs.get("release")!);
    expect(problems).toEqual([]);
    expect(diagram.edges.at(-1)).toMatchObject({ from: "healthy", to: "rollback", label: "No" });
  });

  it("changes nothing when rejected, or when the change is refused", async () => {
    const call = await over();
    const p = await call("patch_diagram", { summary: "x", edits: ROLLBACK });
    tab.answer(await tab.proposal(p.value!.proposal), "rejected");
    await tab.arrived();
    expect((await call("get_proposal", { proposal: p.value!.proposal })).value).toMatchObject({ status: "rejected" });
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "connect", from: "deploy", to: "nowhere" }] })).error).toContain('no node or group "nowhere"');
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "live", label: "Live" }] })).error).toContain("already exists");
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "n", label: "N", icon: "aws-nothing" }] })).error).toContain("list_icons");
    expect((await call("patch_diagram", { summary: "x", edits: [{ op: "add_node", id: "n", label: "N", colour: "red" }] })).error).toContain("Invalid arguments");
    expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK, expected_version: "old" })).error).toContain("has changed");
    expect(tab.docs.get("release")).toBe(RELEASE);
  });

  it("respects read-only access", async () => {
    tab.send({ t: "access", access: "read" });
    await tab.arrived();
    const call = await over();
    expect((await call("get_diagram")).value).toMatchObject({ source: RELEASE });
    expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK })).error).toContain("read-only");
  });
});

describe("agents", () => {
  it("adds a page to a workspace, and numbers a flow", async () => {
    const call = await overMcp();
    expect((await call("create_diagram", { name: "Data", source: "a -> b", workspace: "none", summary: "x" })).error).toContain("no workspace");
    const page = await call("create_diagram", { name: "Data", source: "a -> b", workspace: "shop", summary: "Add the data page" });
    expect(await tab.proposal(page.value!.proposal)).toMatchObject({ kind: "create", workspace: "shop" });
    const steps = await call("patch_diagram", { summary: "Number the flow", edits: [{ op: "number_steps" }] });
    const p = await tab.proposal(steps.value!.proposal);
    expect(outcome(p, RELEASE)).toMatch(/^1\. /m);
  });

  it("cannot be reached by other websites", async () => {
    const post = (headers: Record<string, string>) => fetch(`${base}/api/tools/list_diagrams`, { method: "POST", body: "{}", headers });
    expect((await post({})).status).toBe(200);
    expect((await post({ origin: "https://elsewhere.test" })).status).toBe(403);
    await expect(new Tab().connect("edit", "https://elsewhere.test")).rejects.toThrow("403");
    await expect(new Tab().connect("edit", "https://md2arch.cybertechmind.com.elsewhere.test")).rejects.toThrow("403");
    // A site that points its own name at this computer.
    const rebound = new WebSocket(`ws://127.0.0.1:${PORT}`, SUBPROTOCOL, { origin: SITE, headers: { host: `elsewhere.test:${PORT}` } });
    await expect(new Promise((ok, no) => rebound.once("open", ok).once("error", no))).rejects.toThrow("403");
    expect((await fetch(`${base}/other`)).status).toBe(404);
  });

  it("lose access when the user turns them off, and wait for a tab that is about to connect", async () => {
    const call = await overMcp();
    await tab.close(OFF);
    expect((await call("list_diagrams")).error).toContain("not connected");
    const soon = call("get_diagram");
    await new Tab().connect("propose");
    expect((await soon).value).toMatchObject({ source: RELEASE });
  });

  it("share one tab, and take over when the first one ends", async () => {
    const second = await open();
    try {
      expect([local.main(), second.main()]).toEqual([true, false]);
      const call = await overMcp(second);
      expect((await call("patch_diagram", { summary: "x", edits: ROLLBACK })).value).toMatchObject({ status: "pending" });
      expect(tab.seen.findLast((m) => m.t === "state")).toMatchObject({ proposals: [{ client: "codex" }] });
      local.close();
      await vi.waitFor(() => expect(tab.closed).toBeGreaterThan(0));
      const again = call("list_diagrams");
      await vi.waitFor(() => expect(second.main()).toBe(true));
      await new Tab().connect("propose");
      expect((await again).value).toMatchObject({ access: "propose" });
    } finally {
      second.close();
    }
  });

  it("talk to the newest tab", async () => {
    const newer = await new Tab().connect("read");
    await vi.waitFor(() => expect(tab.closed).toBe(TAKEN));
    expect((await (await overMcp())("list_diagrams")).value).toMatchObject({ access: "read" });
    await newer.close();
  });

  it("edit at once when allowed to, but never commit by themselves", async () => {
    tab.send({ t: "access", access: "edit" });
    await tab.arrived();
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
    await tab.arrived();
    expect((await call("patch_diagram", { summary: "x", edits: [ROLLBACK[1]] })).value).toMatchObject({ status: "unchanged" });
  });

  it("can build on a diagram that still waits, and are told when no tab is open", async () => {
    await tab.close();
    const call = await overMcp();
    const made = await call("create_diagram", { name: "Shop", summary: "x", template: "aws-serverless" });
    expect(made.value).toMatchObject({ status: "pending", note: expect.stringContaining("No md2arch tab") });
    const { diagram } = made.value!;
    expect((await call("patch_diagram", { diagram, summary: "x", edits: [{ op: "add_node", id: "cache", label: "Cache", icon: "aws-elasticache", group: "aws" }, { op: "connect", from: "orders", to: "cache" }] })).value).toMatchObject({ status: "pending" });
    expect((await call("export_diagram")).error).toContain("No md2arch tab");
    await new Tab().connect("propose");
    expect((await call("export_diagram")).value).toEqual({ format: "svg", svg: "<svg/>" });
  });

  it("find icons, the user's own included", async () => {
    const call = await overMcp();
    expect((await call("list_icons", { query: "deploy", provider: "mine" })).value).toEqual([{ icon: "custom:deploy", name: "Deploy", provider: "mine" }]);
    expect((await call("list_icons", { query: "alb" })).value).toMatchObject([{ icon: "aws-elb" }]);
    expect((await call("validate_diagram", { source: "a [icon: custom:deploy]\nb [icon: custom:other]\na -> b" })).value).toEqual({ ok: false, problems: [expect.stringContaining("custom:other")] });
  });
});
