import { outcome } from "@/domain/agent/proposal";
import { MAX_DOCS, MAX_SOURCE, OFF, PORT, SUBPROTOCOL, TAKEN, type FromBrowser, type Proposal, type SharedDoc, type ToBrowser } from "@/domain/agent/protocol";
import { renderSvg } from "@/features/export/render-svg";
import { useAgents } from "@/stores/agents";
import { useDocuments, type Doc, type Space } from "@/stores/documents";
import { breakStep } from "@/stores/history";
import { useIcons } from "@/stores/icons";

const PAUSE = 300;
/** How often to look for an agent. */
const RETRY = 3000;

let socket: WebSocket | null = null;
/** Proposals decided here, so that one the agent's side still lists is not applied again. */
const decided = new Map<string, Extract<FromBrowser, { t: "decide" }>>();
/** What the agent's side has of each diagram. */
let sent = new Map<string, string>();

function send(message: FromBrowser): boolean {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(message));
  return true;
}

const share = (d: Doc, { id, name, repo, link }: Space): SharedDoc => ({ id: d.id, name: d.name, source: d.source, workspace: { id, name }, repo: link?.repo ?? repo, branch: link?.branch, path: link?.path });
const icons = () => useIcons.getState().icons.map(({ icon, name }) => ({ icon, name }));

/** Send what changed since the last time. */
function sync() {
  if (socket?.readyState !== WebSocket.OPEN) return;
  const { docs, spaces } = useDocuments.getState();
  const now = new Map(docs.filter((d) => d.source.length <= MAX_SOURCE).slice(0, MAX_DOCS).map((d) => [d.id, JSON.stringify(share(d, spaces.find((s) => s.id === d.space)!))]));
  for (const id of sent.keys()) if (!now.has(id)) send({ t: "gone", id });
  for (const [id, text] of now) if (sent.get(id) !== text) send({ t: "doc", doc: JSON.parse(text) as SharedDoc });
  sent = now;
}

function decide(p: Proposal, status: "applied" | "rejected" | "failed", note?: string) {
  const message = { t: "decide" as const, id: p.id, status, note };
  decided.set(p.id, message);
  // First the diagram, so that an agent that hears "applied" reads the new text.
  sync();
  send(message);
  useAgents.setState((s) => ({ proposals: s.proposals.filter((x) => x.id !== p.id) }));
}

export const reject = (p: Proposal) => decide(p, "rejected");
/** The user went on to the commit form. */
export const accepted = (p: Proposal) => decide(p, "applied");

/** Put a proposal into the diagram, as one undo step. Throws when it no longer fits. */
export function apply(p: Proposal) {
  const store = useDocuments.getState();
  const source = outcome(p, store.docs.find((d) => d.id === p.doc)?.source);
  if (p.kind === "create") store.add({ id: p.doc, name: p.name, source, space: p.workspace });
  else {
    breakStep();
    store.setSource(source, p.doc);
    breakStep();
  }
  decide(p, "applied");
}

export interface Told {
  /** A change was applied without asking, as the user allowed. */
  applied(p: Proposal): void;
}

/** Look for md2arch-mcp on this computer and stay connected to it. Returns what stops it. */
export function connect(told: Told): () => void {
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const { set } = useAgents.getState();

  const receive = (m: ToBrowser) => {
    if (m.t === "draw") {
      renderSvg(m.source).then(
        (svg) => send({ t: "drawn", id: m.id, svg }),
        (e) => send({ t: "drawn", id: m.id, error: e instanceof Error ? e.message : "Could not draw it" }),
      );
    } else if (m.t === "state") {
      const open: Proposal[] = [];
      for (const p of m.proposals) {
        const done = decided.get(p.id);
        if (done) send(done);
        // The setting here counts, in case it was changed a moment ago.
        else if (p.auto && useAgents.getState().access === "edit") {
          try {
            apply(p);
            told.applied(p);
          } catch (e) {
            decide(p, "failed", e instanceof Error ? e.message : undefined);
          }
        } else open.push(p);
      }
      // An agent may have ended after it proposed something. That is still for the user to decide.
      const kept = useAgents.getState().proposals.filter((p) => !decided.has(p.id) && !m.proposals.some((x) => x.id === p.id));
      set({ proposals: [...kept, ...open], activity: m.activity });
    }
  };

  const open = () => {
    set({ status: "connecting" });
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`, SUBPROTOCOL);
    socket = ws;
    ws.onopen = () => {
      const { docs, activeId } = useDocuments.getState();
      send({ t: "hello", access: useAgents.getState().access, active: activeId, docs: docs.map((d) => d.id), icons: icons() });
      sent = new Map();
      sync();
      set({ status: "on" });
    };
    ws.onmessage = (e) => !stopped && receive(JSON.parse(String(e.data)) as ToBrowser);
    ws.onclose = (e) => {
      if (stopped || socket !== ws) return;
      if (e.code === TAKEN) return set({ status: "elsewhere", proposals: [] });
      set({ status: "connecting", activity: null });
      retry = setTimeout(open, RETRY);
    };
  };
  open();

  // Browsers slow down timers in a tab that is not looked at, so try again when the user returns.
  const back = () => {
    if (document.hidden || socket?.readyState !== WebSocket.CLOSED || useAgents.getState().status !== "connecting") return;
    clearTimeout(retry);
    open();
  };
  document.addEventListener("visibilitychange", back);
  const offs = [
    useDocuments.subscribe((now, before) => {
      if (now.activeId !== before.activeId) send({ t: "active", id: now.activeId });
      if (now.docs === before.docs && now.spaces === before.spaces) return;
      clearTimeout(pause);
      pause = setTimeout(sync, PAUSE);
    }),
    useIcons.subscribe((now, before) => void (now.icons !== before.icons && send({ t: "icons", icons: icons() }))),
    useAgents.subscribe((now, before) => void (now.access !== before.access && send({ t: "access", access: now.access }))),
  ];

  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(pause);
    document.removeEventListener("visibilitychange", back);
    offs.forEach((off) => off());
    socket?.close(useAgents.getState().on ? 1000 : OFF);
    socket = null;
  };
}
