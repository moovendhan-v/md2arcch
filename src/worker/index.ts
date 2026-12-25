// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore: made by the OpenNext build
import app from "../../.open-next/worker.js";
import { KEY, SUBPROTOCOL } from "@/domain/agent/protocol";
import type { AgentRoom } from "./agent-room";
import { handleAgent, type RoomStub } from "./api";

export { AgentRoom } from "./agent-room";

/** The key itself is never stored or used as a name; only its hash is. */
async function roomOf(key: string, ctx: ExecutionContext) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const name = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const rooms = (ctx as unknown as { exports: { AgentRoom: DurableObjectNamespace<AgentRoom> } }).exports.AgentRoom;
  return rooms.get(rooms.idFromName(name));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/agents/live") {
      // A browser cannot set headers on a WebSocket, so the key comes as a subprotocol, which stays out of URLs and logs.
      const [protocol, key = ""] = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
      if (request.headers.get("upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
      if (request.headers.get("origin") !== url.origin || protocol !== SUBPROTOCOL || !KEY.test(key)) return new Response("Not allowed", { status: 403 });
      return (await roomOf(key, ctx)).fetch(request);
    }
    const answer = await handleAgent(request as unknown as globalThis.Request, async (key) => (await roomOf(key, ctx)) as unknown as RoomStub);
    return (answer as Response | null) ?? app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
