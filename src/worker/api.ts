import { KEY } from "@/domain/agent/protocol";
import { inputSchema, isTool, TOOLS, type ToolName } from "@/domain/agent/tools";
import type { Result } from "./room";

/** A room as seen from here: in production, a Durable Object on the other side of a call. */
export interface RoomStub {
  exists(): Promise<boolean> | boolean;
  greet(client: string): Promise<void> | void;
  call(tool: ToolName, args: unknown, client?: string): Promise<Result>;
}

const VERSION = "1.0.0";
const MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_BODY = 1_000_000;
const names = Object.keys(TOOLS) as ToolName[];

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

/** The name an agent gives itself is shown to the user, so keep it short and plain. */
const plain = (v: unknown) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} ._/-]/gu, "").trim().slice(0, 40) : "");

async function body(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new RangeError();
  return JSON.parse(text || "{}");
}

/**
 * Requests from agents: `/mcp` (MCP over HTTP), `/utcp` (the UTCP manual) and the tools it lists.
 * Returns null for anything else.
 */
export async function handleAgent(req: Request, room: (key: string) => RoomStub | Promise<RoomStub>): Promise<Response | null> {
  const url = new URL(req.url);
  const tool = /^\/api\/tools\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (url.pathname === "/utcp") return req.method === "GET" ? json(manual(url.origin), 200, { "cache-control": "public, max-age=300" }) : json({ error: "Use GET" }, 405, { allow: "GET" });
  if (url.pathname !== "/mcp" && tool === undefined) return null;

  // Agents are not web pages; another site's page has no business here.
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return json({ error: "Not allowed from another site" }, 403);
  // No stream is offered: every answer comes with its own request.
  if (req.method !== "POST") return json({ error: "Use POST" }, 405, { allow: "POST" });

  const key = /^Bearer (.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1].trim() ?? "";
  const mine = KEY.test(key) ? await room(key) : null;
  if (!mine || !(await mine.exists())) return json({ error: "Missing or revoked key. Copy a new one from Agents in md2arch." }, 401, { "www-authenticate": 'Bearer realm="md2arch"' });

  let input: unknown;
  try {
    input = await body(req);
  } catch (e) {
    return e instanceof RangeError ? json({ error: "Too large" }, 413) : json({ error: "Not valid JSON" }, 400);
  }
  if (tool === undefined) return mcp(input, mine, plain(req.headers.get("user-agent")?.split("/")[0]) || "MCP client");
  if (!isTool(tool)) return json({ error: `There is no tool "${tool}"` }, 404);
  const r = await mine.call(tool, input, "UTCP client");
  // The outcome is in the body, because UTCP clients hide the body of a failed request.
  return json(r.ok ? { result: r.value } : { error: r.error });
}

async function mcp(message: unknown, room: RoomStub, agent: string): Promise<Response> {
  if (Array.isArray(message)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one message at a time" } }, 400);
  const { id, method, params } = (message ?? {}) as { id?: string | number; method?: string; params?: Record<string, unknown> };
  if (typeof method !== "string") return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Not a request" } }, 400);
  // Notifications want no answer.
  if (id === undefined) return new Response(null, { status: 202 });
  const answer = (result: unknown) => json({ jsonrpc: "2.0", id, result });

  switch (method) {
    case "initialize": {
      const info = params?.clientInfo as { title?: string; name?: string } | undefined;
      await room.greet(plain(info?.title) || plain(info?.name) || agent);
      const asked = String(params?.protocolVersion);
      return answer({
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "md2arch", title: "md2arch", version: VERSION },
        instructions: "Reads and edits the user's architecture diagrams in md2arch. Read get_syntax before writing a diagram. Look at a diagram with get_diagram before changing it, and change it with patch_diagram. Changes are usually proposals: tell the user to review them in md2arch, and never say that something was saved to GitHub.",
      });
    }
    case "ping":
      return answer({});
    case "tools/list":
      return answer({ tools: names.map((name) => ({ name, description: TOOLS[name].description, inputSchema: inputSchema(name), annotations: { readOnlyHint: TOOLS[name].reads, destructiveHint: false, openWorldHint: false } })) });
    case "tools/call": {
      const name = String(params?.name);
      if (!isTool(name)) return json({ jsonrpc: "2.0", id, error: { code: -32602, message: `There is no tool "${name}"` } });
      const r = await room.call(name, params?.arguments);
      return answer({ content: [{ type: "text", text: r.ok ? (typeof r.value === "string" ? r.value : JSON.stringify(r.value)) : r.error }], isError: !r.ok });
    }
    default:
      return json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method ${method}` } });
  }
}

/** The tools for UTCP clients (https://utcp.io), which call them as plain HTTP requests. */
export function manual(origin: string) {
  return {
    utcp_version: "1.0.1",
    manual_version: VERSION,
    tools: names.map((name) => ({
      name,
      description: TOOLS[name].description,
      inputs: { type: "object", properties: { body: inputSchema(name) }, required: ["body"] },
      outputs: { type: "object", properties: { result: { description: "What the tool returned" }, error: { type: "string", description: "Set instead of result when it did not work" } } },
      tags: ["architecture", "diagram", "cloud"],
      tool_call_template: {
        call_template_type: "http",
        http_method: "POST",
        url: `${origin}/api/tools/${name}`,
        content_type: "application/json",
        body_field: "body",
        auth: { auth_type: "api_key", api_key: "Bearer ${MD2ARCH_KEY}", var_name: "Authorization", location: "header" },
      },
    })),
  };
}
