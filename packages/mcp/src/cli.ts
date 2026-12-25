import { createInterface } from "node:readline";
import { PORT } from "@/domain/agent/protocol";
import { openLocal } from "./local";
import { mcpSession, VERSION } from "./mcp";

const HELP = `md2arch-mcp ${VERSION}

Lets agents read and edit the diagrams that are open in md2arch, on this computer.

  md2arch-mcp         MCP over standard input and output; agents start this themselves
  md2arch-mcp serve   UTCP over HTTP; the manual is at http://127.0.0.1:${PORT}/utcp

Then open https://md2arch.cybertechmind.com and turn on Agents.

MD2ARCH_SITE          another address of md2arch that may connect, if you host it yourself
`;

const [command, ...rest] = process.argv.slice(2);
const sites = process.env.MD2ARCH_SITE?.split(",").map((s) => s.trim().replace(/\/$/, ""));

async function main() {
  if (command === "--version" || command === "-v") return console.log(VERSION);
  if ((command && command !== "serve") || rest.length) {
    console.log(HELP);
    process.exitCode = command === "--help" || command === "-h" ? 0 : 1;
    return;
  }
  const local = await openLocal({ port: PORT, sites });
  const stop = () => {
    local.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  if (command === "serve") {
    if (!local.main()) {
      console.error(`Port ${PORT} is in use. If an agent has already started md2arch-mcp, UTCP works through that one.`);
      process.exit(1);
    }
    return console.log(`UTCP manual: http://127.0.0.1:${PORT}/utcp\nWaiting for md2arch. Press Ctrl+C to stop.`);
  }

  // Standard output carries the protocol, one message a line, and nothing else.
  const handle = mcpSession(local);
  const working = new Set<Promise<void>>();
  const write = (message: object | null) => void (message && process.stdout.write(`${JSON.stringify(message)}\n`));
  createInterface({ input: process.stdin })
    .on("line", (line) => {
      if (!line.trim()) return;
      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        return write({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not valid JSON" } });
      }
      const work = handle(message).then(write, (e) => {
        console.error(e);
        write({ jsonrpc: "2.0", id: (message as { id?: string }).id ?? null, error: { code: -32603, message: "Something went wrong" } });
      });
      working.add(work);
      void work.finally(() => working.delete(work));
    })
    // The agent has ended.
    .on("close", () => void Promise.all(working).then(stop));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
