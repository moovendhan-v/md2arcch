import { DurableObject } from "cloudflare:workers";
import { REVOKED, SUBPROTOCOL, TAKEN, type FromBrowser, type ToBrowser } from "@/domain/agent/protocol";
import type { ToolName } from "@/domain/agent/tools";
import { Room } from "./room";

/** Forget a workspace that no browser has opened for this long. */
const KEEP = 30 * 24 * 60 * 60 * 1000;

/** Keeps one user's shared workspace, and the connection to their browser. */
export class AgentRoom extends DurableObject {
  private room: Room;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    const kv = ctx.storage.kv;
    this.room = new Room({
      get: <T,>(key: string) => kv.get(key) as T | undefined,
      put: (key, value) => kv.put(key, value),
      delete: (key) => void kv.delete(key),
      list: <T,>(prefix: string) => [...kv.list({ prefix })].map(([, v]) => v as T),
      send: (message) => this.send(message),
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private send(message: ToBrowser): boolean {
    const tab = this.ctx.getWebSockets("tab").find((ws) => ws.readyState === WebSocket.OPEN);
    try {
      tab?.send(JSON.stringify(message));
      return !!tab;
    } catch {
      return false;
    }
  }

  /** A browser tab connects. One at a time, so that a change is applied once. */
  async fetch(): Promise<Response> {
    for (const old of this.ctx.getWebSockets("tab")) {
      try {
        old.close(TAKEN, "Opened in another tab");
      } catch {
        // It was closing already.
      }
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, ["tab"]);
    await this.ctx.storage.setAlarm(Date.now() + KEEP);
    return new Response(null, { status: 101, webSocket: client, headers: { "sec-websocket-protocol": SUBPROTOCOL } });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== "string" || ws.readyState !== WebSocket.OPEN) return;
    const message = JSON.parse(data) as FromBrowser;
    if (message.t !== "revoke") return void this.room.receive(message);
    await this.ctx.storage.deleteAll();
    ws.close(REVOKED, "Access removed");
  }

  async alarm() {
    // Still open in a browser.
    if (this.ctx.getWebSockets("tab").length) return this.ctx.storage.setAlarm(Date.now() + KEEP);
    await this.ctx.storage.deleteAll();
  }

  // Called by the Worker on behalf of agents
  exists() {
    return this.room.exists();
  }
  greet(client: string) {
    this.room.greet(client);
  }
  call(tool: ToolName, args: unknown, client?: string) {
    return this.room.call(tool, args, client);
  }
}
