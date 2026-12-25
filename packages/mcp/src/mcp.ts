import { inputSchema, isTool, TOOL_NAMES, TOOLS, type ToolName } from "@/domain/agent/tools";
import type { Result } from "./room";

declare const __VERSION__: string;
export const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "0.0.0";

/** Whatever answers tool calls: this process, or the one that already talks to the browser. */
export interface Backend {
  greet(client: string): Promise<void>;
  call(tool: ToolName, args: unknown, client: string): Promise<Result>;
}

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/** The name an agent gives itself is shown to the user, so keep it short and plain. */
export const plain = (v: unknown) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} ._/-]/gu, "").trim().slice(0, 40) : "");

/** One MCP conversation. Give it a message; it returns the answer, or null when none is due. */
export function mcpSession(backend: Backend) {
  let client = "MCP client";
  return async (message: unknown): Promise<object | null> => {
    const { id, method, params } = (message ?? {}) as { id?: string | number; method?: string; params?: Record<string, unknown> };
    const fail = (code: number, text: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message: text } });
    if (typeof method !== "string") return id === undefined ? fail(-32600, "Not a request") : null;
    // Notifications want no answer.
    if (id === undefined) return null;
    const answer = (result: unknown) => ({ jsonrpc: "2.0", id, result });

    switch (method) {
      case "initialize": {
        const info = params?.clientInfo as { title?: string; name?: string } | undefined;
        client = plain(info?.title) || plain(info?.name) || client;
        void backend.greet(client).catch(() => {});
        const asked = String(params?.protocolVersion);
        return answer({
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: "md2arch", title: "md2arch", version: VERSION },
          instructions: "Reads and edits the user's architecture diagrams in md2arch, which is open in their browser. Read get_syntax before writing a diagram. Look at a diagram with get_diagram before changing it, and change it with patch_diagram. Changes are usually proposals: tell the user to review them in md2arch, and never say that something was saved to GitHub.",
        });
      }
      case "ping":
        return answer({});
      case "tools/list":
        return answer({ tools: TOOL_NAMES.map((name) => ({ name, description: TOOLS[name].description, inputSchema: inputSchema(name), annotations: { readOnlyHint: TOOLS[name].reads, destructiveHint: false, openWorldHint: false } })) });
      case "tools/call": {
        const name = String(params?.name);
        if (!isTool(name)) return fail(-32602, `There is no tool "${name}"`);
        const r = await backend.call(name, params?.arguments, client);
        return answer({ content: [{ type: "text", text: r.ok ? (typeof r.value === "string" ? r.value : JSON.stringify(r.value)) : r.error }], isError: !r.ok });
      }
      default:
        return fail(-32601, `Unknown method ${method}`);
    }
  };
}
