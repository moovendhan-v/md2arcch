import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { OFF, SUBPROTOCOL, TAKEN, type FromBrowser } from "@/domain/agent/protocol";
import { isTool, type ToolName } from "@/domain/agent/tools";
import { plain, type Backend } from "./mcp";
import { Room, type Result } from "./room";
import { manual } from "./utcp";

const HOST = "127.0.0.1";
const MAX_BODY = 1_000_000;
const MAX_MESSAGE = 5_000_000;
const SITE = "https://md2arch.cybertechmind.com";
const LOCAL_PAGE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export interface Options {
  port: number;
  /** Other addresses of md2arch, for people who host it themselves. */
  sites?: string[];
  /** How long a call waits for a tab that is about to connect. */
  patience?: number;
}

/** Listens on this computer only: md2arch tabs over WebSocket, UTCP clients and other md2arch-mcp processes over HTTP. */
class Hub {
  private tab: WebSocket | null = null;
  private waiting: (() => void)[] = [];
  readonly room: Room;

  private constructor(
    private server: Server,
    private options: Options,
  ) {
    this.room = new Room((message) => {
      if (this.tab?.readyState !== 1) return false;
      this.tab.send(JSON.stringify(message));
      return true;
    }, options.patience);
    server.on("request", (req, res) => void this.answer(req, res).catch(() => res.headersSent || json(res, { error: "Something went wrong" }, 500)));

    const sites = [SITE, ...(options.sites ?? [])];
    const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, handleProtocols: () => SUBPROTOCOL });
    server.on("upgrade", (req, socket, head) => {
      // Any website can try to connect to this computer. Only md2arch may.
      const origin = req.headers.origin ?? "";
      const known = sites.includes(origin) || LOCAL_PAGE.test(origin);
      if (!known || !this.here(req) || req.headers["sec-websocket-protocol"] !== SUBPROTOCOL) return void socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      sockets.handleUpgrade(req, socket, head, (ws) => this.connected(ws));
    });
  }

  /** Null when another process has the port. */
  static open(options: Options): Promise<Hub | null> {
    const server = createServer();
    return new Promise((resolve, reject) => {
      server.once("error", (e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" ? resolve(null) : reject(e)));
      server.listen(options.port, HOST, () => resolve(new Hub(server, options)));
    });
  }

  close() {
    this.tab?.terminate();
    this.server.closeAllConnections();
    this.server.close();
  }

  /** One tab at a time, so that a change is applied once. */
  private connected(ws: WebSocket) {
    this.tab?.close(TAKEN, "Opened in another tab");
    this.tab = ws;
    ws.on("message", (data) => {
      if (this.tab !== ws) return;
      try {
        this.room.receive(JSON.parse(String(data)) as FromBrowser);
      } catch {
        return ws.close(1007);
      }
      if (this.room.exists()) this.waiting.splice(0).forEach((go) => go());
    });
    ws.on("close", (code) => {
      if (this.tab !== ws) return;
      this.tab = null;
      if (code === OFF) this.room.forget();
    });
    ws.on("error", () => ws.terminate());
  }

  /** The browser looks for this process every few seconds, so the first call may come a little too soon. */
  async call(tool: ToolName, args: unknown, client: string): Promise<Result> {
    if (!this.room.exists())
      await new Promise<void>((go) => {
        const timer = setTimeout(go, Math.min(8000, this.options.patience ?? 8000));
        this.waiting.push(() => {
          clearTimeout(timer);
          // The diagrams follow right after the greeting.
          setTimeout(go, 100);
        });
      });
    return this.room.call(tool, args, client);
  }

  /** A site can point its own name at this computer; the Host header gives that away. */
  private here = (req: IncomingMessage) => [`${HOST}:${this.options.port}`, `localhost:${this.options.port}`].includes(req.headers.host ?? "");

  private async answer(req: IncomingMessage, res: ServerResponse) {
    // Browsers send an origin with every request that could do something; agents do not.
    if (req.headers.origin || !this.here(req)) return json(res, { error: "Not allowed" }, 403);
    const path = new URL(req.url ?? "/", `http://${HOST}`).pathname;
    if (path === "/utcp") return req.method === "GET" ? json(res, manual(`http://${HOST}:${this.options.port}`)) : json(res, { error: "Use GET" }, 405);
    const tool = /^\/api\/tools\/([a-z_]+)$/.exec(path)?.[1];
    if (tool === undefined && path !== "/api/hello") return json(res, { error: "Not found" }, 404);
    if (req.method !== "POST") return json(res, { error: "Use POST" }, 405);

    const client = plain(decodeURIComponent(String(req.headers["x-client"] ?? ""))) || "UTCP client";
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MAX_BODY) return json(res, { error: "Too large" }, 413);
      chunks.push(chunk as Buffer);
    }
    if (tool === undefined) {
      this.room.greet(client);
      return json(res, {});
    }
    if (!isTool(tool)) return json(res, { error: `There is no tool "${tool}"` }, 404);
    let input: unknown;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    } catch {
      return json(res, { error: "Not valid JSON" }, 400);
    }
    const r = await this.call(tool, input, client);
    // The outcome is in the body, because UTCP clients hide the body of a failed request.
    json(res, r.ok ? { result: r.value } : { error: r.error });
  }
}

function json(res: ServerResponse, body: unknown, status = 200) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));
}

export interface Local extends Backend {
  /** Whether this process is the one the browser talks to. */
  main(): boolean;
  close(): void;
}

/**
 * Each agent starts its own process, but the browser talks to one. The first to run listens;
 * the others pass their calls on to it, and one of them takes over when it ends.
 */
export async function openLocal(options: Options): Promise<Local> {
  let hub = await Hub.open(options);
  let closed = false;
  const takeOver = async () => {
    if (hub || closed) return;
    const next = await Hub.open(options).catch(() => null);
    if (closed || hub) next?.close();
    else hub = next;
  };
  const watch = setInterval(() => void takeOver(), 2000);
  watch.unref();

  const pass = async (path: string, body: unknown, client: string) => {
    const res = await fetch(`http://${HOST}:${options.port}${path}`, { method: "POST", headers: { "x-client": encodeURIComponent(client) }, body: JSON.stringify(body ?? {}) });
    return (await res.json()) as { result?: unknown; error?: string };
  };

  return {
    main: () => !!hub,
    async greet(client) {
      if (hub) hub.room.greet(client);
      else await pass("/api/hello", {}, client);
    },
    async call(tool, args, client) {
      if (!hub) {
        try {
          const r = await pass(`/api/tools/${tool}`, args, client);
          return r.error === undefined ? { ok: true, value: r.result } : { ok: false, error: r.error };
        } catch {
          // It has just ended, or something else has the port.
          await takeOver();
        }
      }
      return hub ? hub.call(tool, args, client) : { ok: false, error: `Port ${options.port} is used by another program, so md2arch cannot be reached. Ask the user to close it.` };
    },
    close() {
      closed = true;
      clearInterval(watch);
      hub?.close();
    },
  };
}
