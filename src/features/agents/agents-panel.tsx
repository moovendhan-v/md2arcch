"use client";

import { ArrowLeft, Check, ChevronRight, Copy, GitCommitHorizontal, KeyRound, Pencil, Plug, Power, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACCESS, type Proposal } from "@/domain/agent/protocol";
import { newKey, useAgents } from "@/stores/agents";
import { revoke } from "./link";
import type { Review } from "./use-review";

const LOOK = {
  add: ["+", "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"],
  remove: ["−", "bg-rose-500/12 text-rose-800 dark:text-rose-300"],
  change: ["~", "bg-amber-500/12 text-amber-800 dark:text-amber-300"],
} as const;

const CLIENTS = [
  ["codex", "Codex"],
  ["claude", "Claude Code"],
  ["other", "Other MCP"],
  ["utcp", "UTCP"],
] as const;
type ClientId = (typeof CLIENTS)[number][0];

function setup(client: ClientId, origin: string, key: string): { where: string; text: string }[] {
  const auth = `Bearer ${key}`;
  if (client === "codex") return [{ where: "Add to ~/.codex/config.toml", text: `[mcp_servers.md2arch]\nurl = "${origin}/mcp"\nhttp_headers = { Authorization = "${auth}" }` }];
  if (client === "claude") return [{ where: "Run in a terminal", text: `claude mcp add --transport http md2arch ${origin}/mcp --header "Authorization: ${auth}"` }];
  if (client === "other") return [{ where: "MCP settings, such as .cursor/mcp.json", text: JSON.stringify({ mcpServers: { md2arch: { url: `${origin}/mcp`, headers: { Authorization: auth } } } }, null, 2) }];
  return [
    {
      where: "Save as .utcp_config.json",
      text: JSON.stringify({ variables: { md2arch_MD2ARCH_KEY: key }, manual_call_templates: [{ name: "md2arch", call_template_type: "http", http_method: "GET", url: `${origin}/utcp` }] }, null, 2),
    },
  ];
}

const EXAMPLE = "Look at my open md2arch diagram and add a cache between the app and the database.";

function Snippet({ where, text, secret }: { where: string; text: string; secret?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Allow clipboard access and try again.");
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/50 py-1 pr-1 pl-3 text-xs text-muted-foreground">
        {where}
        <Button variant="ghost" size="xs" onClick={() => void copy()}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}</Button>
      </div>
      <pre className={`overflow-auto px-3 py-2 text-xs leading-5 whitespace-pre-wrap ${secret ? "font-mono break-all" : "font-sans"}`}>{secret ? text.replaceAll(secret, `${secret.slice(0, 6)}••••••`) : text}</pre>
    </div>
  );
}

const section = "flex flex-col gap-2 border-t px-4 py-4";

function ReviewCard({ review, waiting, connected, canCommit, onAccept, onReject, onCommit, onBack }: {
  review: Review;
  waiting: number;
  connected: boolean;
  canCommit: boolean;
  onAccept(p: Proposal): void;
  onReject(p: Proposal): void;
  onCommit(p: Proposal): void;
  onBack(): void;
}) {
  const { proposal: p, changes, problem } = review;
  const commit = p.kind === "commit";
  return (
    <section aria-label="Review" className={section}>
      <Button variant="ghost" size="xs" className="-ml-2 self-start text-muted-foreground" onClick={onBack}><ArrowLeft /> Back to editing</Button>
      <p className="text-xs text-muted-foreground">{p.client} · {p.kind === "create" ? `new diagram “${p.name}”` : p.name}</p>
      <h3 className="text-base leading-snug font-semibold">{commit ? "Commit this diagram?" : p.summary}</h3>
      {commit && <p className="text-sm text-muted-foreground">Suggested message: “{p.message}”. You choose the repository and see the changes first.</p>}
      {problem && <p role="alert" className="rounded-lg bg-amber-500/12 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">This no longer fits the diagram: {problem}</p>}
      {!commit && changes.list.length > 0 && (
        <ul aria-label="Changes" className="flex max-h-[40vh] flex-col gap-px overflow-auto rounded-lg text-sm">
          {changes.list.map((c, i) => (
            <li key={i} className={`flex gap-2 px-3 py-1.5 ${LOOK[c.type][1]}`}>
              <span aria-label={c.type} className="w-3 shrink-0 text-center font-mono">{LOOK[c.type][0]}</span>
              <span className="min-w-0 break-words">{c.text}</span>
            </li>
          ))}
        </ul>
      )}
      {!commit && !problem && !changes.list.length && <p className="text-sm text-muted-foreground">Only the text changes; the drawing stays the same.</p>}
      {commit && !canCommit && <p className="text-sm text-muted-foreground">Sign in with GitHub first.</p>}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <Button disabled={!connected || !!problem || (commit && !canCommit)} onClick={() => (commit ? onCommit(p) : onAccept(p))}>{commit ? <GitCommitHorizontal /> : <Check />} {commit ? "Review and commit" : "Accept"}</Button>
        <Button variant="outline" disabled={!connected} onClick={() => onReject(p)}><X /> Reject</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {!connected ? "Reconnecting. You can decide in a moment." : commit ? "" : "Undo takes it back. Nothing goes to GitHub until you commit."}
        {waiting > 1 && ` ${waiting - 1} more waiting.`}
      </p>
    </section>
  );
}

interface Props {
  onClose(): void;
  review: Review | null;
  onReview(p: Proposal): void;
  onAccept(p: Proposal): void;
  onReject(p: Proposal): void;
  onCommit(p: Proposal): void;
  onBack(): void;
  canCommit: boolean;
}

/** Everything about agents: what they propose, how to connect one, and what they may do. */
export function AgentsPanel({ onClose, review, onReview, onAccept, onReject, onCommit, onBack, canCommit }: Props) {
  const { key, access, status, failing, proposals, activity, set } = useAgents();
  const [client, setClient] = useState<ClientId>("codex");
  const [asking, setAsking] = useState<"key" | "off" | null>(null);
  const used = !!activity;
  const origin = location.origin;

  const state: [string, string] =
    status === "on" ? ["bg-emerald-500", used ? `${activity.client} connected` : "Ready for an agent"]
    : status === "elsewhere" ? ["bg-amber-500", "Open in another tab"]
    : failing ? ["bg-rose-500", "Cannot reach the server"]
    : ["bg-amber-500 animate-pulse", "Connecting…"];

  const wrap = (children: ReactNode) => (
    <aside aria-label="Agents" className={`flex w-[340px] shrink-0 flex-col border-l bg-background max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-xl max-sm:w-full ${review ? "max-sm:static max-sm:h-[42%] max-sm:border-t max-sm:border-l-0" : ""}`}>
      <div className="flex items-center gap-2 px-4 py-2.5">
        <Plug className="size-4" />
        <h2 className="flex-1 font-semibold">Agents</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close agents" onClick={onClose}><X /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </aside>
  );

  if (!key)
    return wrap(
      <div className="flex flex-col gap-4 border-t px-4 py-4 text-sm">
        <p className="text-base font-medium">Let Codex, Claude Code or another agent draw with you</p>
        <ol className="flex flex-col gap-3">
          {[
            ["Connect", "Copy one setting into your agent. It works over MCP and UTCP."],
            ["Ask", "“Add a cache between the app and the database.”"],
            ["Review", "See the change on the canvas, then accept or reject it."],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
              <span><span className="font-medium">{title}</span><span className="block text-muted-foreground">{text}</span></span>
            </li>
          ))}
        </ol>
        <Button onClick={() => set({ key: newKey(), status: "connecting" })}><Plug /> Turn on agents</Button>
        <p className="text-xs text-muted-foreground">While this is on, md2arch&apos;s server keeps a copy of the diagrams in this browser so that your agent can read them. Turning it off deletes the copy. Agents cannot commit to GitHub.</p>
      </div>,
    );

  return wrap(
    <>
      <div className="flex items-center gap-2 border-t px-4 py-3 text-sm">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${state[0]}`} />
        <span role="status" className="min-w-0 flex-1 truncate">{state[1]}</span>
        {status === "elsewhere" && <Button size="xs" variant="outline" onClick={() => location.reload()}>Use here</Button>}
        {status === "on" && used && <span className="shrink-0 text-xs text-muted-foreground" title={new Date(activity.at).toLocaleString()}>{activity.action.replace(/_/g, " ")}, {new Date(activity.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>}
      </div>

      {review ? (
        <ReviewCard review={review} waiting={proposals.length} connected={status === "on"} canCommit={canCommit} onAccept={onAccept} onReject={onReject} onCommit={onCommit} onBack={onBack} />
      ) : (
        proposals.length > 0 && (
          <section aria-label="Waiting for you" className={section}>
            <h3 className="font-medium">Waiting for you</h3>
            <ul className="flex flex-col gap-1.5">
              {proposals.map((p) => (
                <li key={p.id}>
                  <button type="button" className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm outline-none hover:border-ring hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onReview(p)}>
                    <span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium">{p.summary}</span><span className="block truncate text-xs text-muted-foreground">{p.client} · {p.name}</span></span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      {!review && (
        <>
          <section aria-label="What agents may do" className={section}>
            <h3 className="font-medium">What agents may do</h3>
            <div role="radiogroup" aria-label="Access" className="flex flex-col gap-1">
              {ACCESS.map(([id, name, about]) => (
                <label key={id} className="flex cursor-pointer gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-sm hover:bg-accent has-checked:border-primary/40 has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring">
                  <input type="radio" name="access" className="mt-0.5 accent-primary" checked={access === id} onChange={() => set({ access: id })} />
                  <span><span className="font-medium">{name}</span><span className="block text-xs text-muted-foreground">{about}</span></span>
                </label>
              ))}
            </div>
          </section>
          <section aria-label="Connect" className={section}>
            <h3 className="font-medium">{used ? "Connect another agent" : "Connect your agent"}</h3>
            <div role="group" aria-label="Agent" className="flex flex-wrap gap-1">
              {CLIENTS.map(([id, name]) => (
                <button key={id} type="button" aria-pressed={client === id} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-foreground" onClick={() => setClient(id)}>{name}</button>
              ))}
            </div>
            {setup(client, origin, key).map((s) => <Snippet key={s.where} {...s} secret={key} />)}
            <p className="text-xs text-muted-foreground">Contains your private key. Anyone who has it can read your diagrams, so keep it out of shared files.</p>
            <h4 className="pt-2 text-sm font-medium">Then try asking</h4>
            <Snippet where="Example" text={EXAMPLE} />
          </section>
          <section aria-label="Settings" className={`${section} flex-row!`}>
            <Button variant="outline" size="sm" disabled={status !== "on"} onClick={() => setAsking("key")}><KeyRound /> New key</Button>
            <Button variant="outline" size="sm" onClick={() => setAsking("off")}><Power /> Turn off</Button>
          </section>
        </>
      )}
      <Dialog open={!!asking} onOpenChange={(v) => !v && setAsking(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{asking === "key" ? "Make a new key?" : "Turn off agents?"}</DialogTitle>
            <DialogDescription>
              {asking === "key" ? "The old key stops working at once. You will need to update your agent's settings." : "Agents lose access, and the shared copy of your diagrams is deleted. The diagrams in this browser stay."}
              {status !== "on" && " The server cannot be reached now, so its copy stays until it has gone unused for 30 days."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(null)}>Cancel</Button>
            <Button
              onClick={() => {
                revoke();
                const next = asking === "key" ? newKey() : null;
                // After the message has left.
                setTimeout(() => set({ key: next, status: next ? "connecting" : "off", failing: false, proposals: [], activity: null }), 150);
                setAsking(null);
              }}
            >
              {asking === "key" ? "Make a new key" : "Turn off"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>,
  );
}

/** On the canvas while a proposal is shown, or to point at one that waits. */
export function ReviewBar({ review, before, onBefore, onAccept, onReject, connected }: { review: Review; before: boolean; onBefore(v: boolean): void; onAccept(p: Proposal): void; onReject(p: Proposal): void; connected: boolean }) {
  const p = review.proposal;
  if (p.kind === "commit") return null;
  const fits = review.after !== undefined;
  return (
    <div role="region" aria-label="Proposed change" className="absolute top-3 left-1/2 z-10 flex w-max -translate-x-1/2 items-center gap-1.5 rounded-xl border bg-popover p-1 shadow-lg">
      {p.kind !== "create" && fits && (
        <div role="group" aria-label="Version" className="grid grid-cols-2 rounded-lg bg-muted p-0.5">
          {([["Now", true], ["Proposed", false]] as const).map(([name, v]) => (
            <button key={name} type="button" aria-pressed={before === v} className="h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm" onClick={() => onBefore(v)}>{name}</button>
          ))}
        </div>
      )}
      <Button size="sm" disabled={!fits || !connected} onClick={() => onAccept(p)}><Check /> Accept</Button>
      <Button size="sm" variant="ghost" disabled={!connected} onClick={() => onReject(p)}><X /> Reject</Button>
    </div>
  );
}

export function WaitingBar({ proposals, onReview }: { proposals: Proposal[]; onReview(p: Proposal): void }) {
  const [p] = proposals;
  return (
    <button type="button" className="absolute top-3 left-1/2 z-10 flex max-w-[min(440px,calc(100%-200px))] -translate-x-1/2 animate-in items-center gap-2 rounded-xl border border-primary/40 bg-popover py-1.5 pr-1.5 pl-3 text-sm shadow-lg outline-none fade-in-0 slide-in-from-top-2 focus-visible:ring-2 focus-visible:ring-ring max-sm:top-14 max-sm:max-w-[calc(100%-24px)] motion-reduce:animate-none" onClick={() => onReview(p)}>
      <Pencil className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 truncate"><span className="font-medium">{p.client}:</span> {p.summary}</span>
      <span className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">Review{proposals.length > 1 ? ` ${proposals.length}` : ""}</span>
    </button>
  );
}
