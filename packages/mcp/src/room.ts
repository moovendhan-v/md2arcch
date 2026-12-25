import { z } from "zod";
import { search, SERVICES, type Service } from "@/data/services";
import { TEMPLATES } from "@/data/templates";
import { EditError, revision, type Edit } from "@/domain/agent/edits";
import { outcome } from "@/domain/agent/proposal";
import { MAX_DOCS, MAX_SOURCE, type Access, type Activity, type FromBrowser, type Proposal, type SharedDoc, type ToBrowser } from "@/domain/agent/protocol";
import { SYNTAX } from "@/domain/agent/syntax";
import { TOOLS, type Input, type ToolName } from "@/domain/agent/tools";
import { parse } from "@/domain/dsl/parse";
import { ICON_NAMES } from "@/domain/icons/registry";

export type Result = { ok: true; value: unknown } | { ok: false; error: string };

/** What an md2arch tab said about itself. */
interface Meta {
  access: Access;
  active: string;
  icons: { icon: string; name: string }[];
}

const MAX_PENDING = 20;
/** Decided proposals that agents can still ask about. */
const MAX_KEPT = 50;
const KNOWN = new Set(ICON_NAMES);

/**
 * The shared workspace: a copy of the diagrams in the user's browser and what agents propose.
 * Proposals are only ever applied by the browser, which holds the real diagrams.
 */
export class Room {
  private meta?: Meta;
  private docs = new Map<string, SharedDoc>();
  private all = new Map<string, Proposal>();
  private activity: Activity | null = null;
  private waiting = new Map<string, (value: unknown) => void>();

  constructor(
    /** False when no tab is connected. */
    private send: (message: ToBrowser) => boolean,
    private patience = 15_000,
  ) {}

  exists = () => !!this.meta;

  /** The user turned agents off. */
  forget() {
    this.meta = undefined;
    this.docs.clear();
    this.all.clear();
  }

  // From the browser

  receive(m: FromBrowser) {
    if (m.t === "hello") {
      this.meta = { access: m.access, active: m.active, icons: m.icons };
      for (const id of this.docs.keys()) if (!m.docs.includes(id)) this.docs.delete(id);
      return this.update();
    }
    const meta = this.meta;
    if (!meta) return;
    if (m.t === "doc") {
      if (m.doc.source.length > MAX_SOURCE || (!this.docs.has(m.doc.id) && this.docs.size >= MAX_DOCS)) return;
      this.docs.set(m.doc.id, m.doc);
    } else if (m.t === "gone") this.docs.delete(m.id);
    else if (m.t === "active") meta.active = m.id;
    else if (m.t === "access") meta.access = m.access;
    else if (m.t === "icons") meta.icons = m.icons;
    else if (m.t === "decide") {
      const p = this.all.get(m.id);
      if (p?.status !== "pending") return;
      this.all.set(m.id, { ...p, status: m.status, note: m.note });
      this.settle(m.id, m.status);
      this.update();
    } else if (m.t === "drawn") this.settle(m.id, m);
  }

  private settle(id: string, value: unknown) {
    this.waiting.get(id)?.(value);
    this.waiting.delete(id);
  }

  private wait<T>(id: string, ms: number): Promise<T | undefined> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve(undefined);
      }, ms);
      this.waiting.set(id, (v) => {
        clearTimeout(timer);
        resolve(v as T);
      });
    });
  }

  /** Tell the browser what is waiting and what agents did last. */
  update(): boolean {
    return this.send({ t: "state", proposals: this.pending(), activity: this.activity });
  }

  private proposals = () => [...this.all.values()].sort((a, b) => a.at - b.at);
  private pending = () => this.proposals().filter((p) => p.status === "pending");

  // From agents

  /** An agent has connected and listed the tools. */
  greet(client: string) {
    this.note(client, "connected");
  }

  private note(client: string, action: string) {
    this.activity = { client, action, at: Date.now() };
    this.update();
  }

  async call(tool: ToolName, args: unknown, client: string): Promise<Result> {
    const meta = this.meta;
    if (!meta) return { ok: false, error: "md2arch is not connected. Ask the user to open md2arch in a browser on this computer, turn on Agents and look at that tab, then try again." };
    const parsed = TOOLS[tool].input.safeParse(args ?? {});
    if (!parsed.success) return { ok: false, error: `Invalid arguments. ${z.prettifyError(parsed.error)}` };
    if (!TOOLS[tool].reads && meta.access === "read") return { ok: false, error: "The user gave agents read-only access. They can change that under Agents in md2arch." };
    try {
      const value = await this.run(tool, parsed.data as never, client, meta);
      this.note(client, tool);
      return { ok: true, value };
    } catch (e) {
      if (e instanceof EditError) return { ok: false, error: e.message };
      throw e;
    }
  }

  private run(tool: ToolName, input: never, client: string, meta: Meta): unknown {
    switch (tool) {
      case "get_syntax":
        return SYNTAX;
      case "list_diagrams":
        return {
          access: meta.access,
          workspaces: this.workspaces(meta),
        };
      case "get_diagram":
        return this.read(input, meta);
      case "list_icons":
        return this.icons(input, meta);
      case "list_templates": {
        const words = ((input as Input<"list_templates">).query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
        return TEMPLATES.filter((t) => words.every((w) => `${t.id} ${t.name} ${t.group} ${t.about}`.toLowerCase().includes(w))).map((t) => (words.length ? t : { id: t.id, name: t.name, group: t.group, about: t.about }));
      }
      case "validate_diagram": {
        const problems = this.problems((input as Input<"validate_diagram">).source, meta);
        return { ok: !problems.length, problems };
      }
      case "create_diagram":
        return this.create(input, client, meta);
      case "patch_diagram":
        return this.patch(input, client, meta);
      case "rewrite_diagram":
        return this.rewrite(input, client, meta);
      case "get_proposal": {
        const p = this.all.get((input as Input<"get_proposal">).proposal);
        if (!p) throw new EditError("There is no such proposal");
        return this.report(p);
      }
      case "export_diagram":
        return this.draw(input, meta);
      case "request_commit":
        return this.commit(input, client, meta);
    }
  }

  /** The diagrams by the file they are pages of. */
  private workspaces(meta: Meta) {
    const out = new Map<string, { id: string; name: string; github?: string; pages: unknown[] }>();
    for (const d of this.docs.values()) {
      const github = d.path ? `${d.repo}/${d.path} on ${d.branch}` : d.repo ? `${d.repo}, not saved yet` : undefined;
      const own = out.get(d.workspace.id) ?? { ...d.workspace, ...(github && { github }), pages: [] };
      out.set(own.id, own);
      own.pages.push({ id: d.id, name: d.name, kind: parse(d.source).diagram.kind, version: revision(d.source), open: d.id === meta.active });
    }
    return [...out.values()];
  }

  /** A diagram as it will be once everything that waits is accepted. */
  private draft(id: string | undefined, meta: Meta) {
    const doc = this.docs.get(id ?? meta.active);
    const waiting = this.pending().filter((p) => p.doc === (id ?? meta.active) && p.kind !== "commit");
    if (!doc && !waiting.length) throw new EditError(id ? `There is no diagram "${id}". Use list_diagrams` : "The user has no diagram open. Use list_diagrams");
    let source = doc?.source;
    for (const p of waiting) {
      try {
        source = outcome(p, source);
      } catch {
        // The user has since changed what it was about. They will see that when they review it.
      }
    }
    if (source === undefined) throw new EditError("There is no such diagram");
    return { id: id ?? meta.active, name: doc?.name ?? waiting[0].name, doc, source, waiting };
  }

  private read({ diagram }: Input<"get_diagram">, meta: Meta) {
    const { id, name, doc, source, waiting } = this.draft(diagram, meta);
    const now = doc?.source ?? source;
    const { diagram: d, problems } = parse(now);
    return {
      id,
      name,
      version: revision(now),
      source: now,
      kind: d.kind,
      nodes: d.nodes.map((n) => ({ id: n.id, label: n.label, icon: n.icon, group: n.parent })),
      groups: d.groups.map((g) => ({ id: g.id, label: g.label, group: g.parent })),
      connections: d.edges.map((e) => ({ from: e.from, to: e.to, label: e.label, arrow: e.both ? "<->" : e.dashed ? "-->" : "->", step: e.step })),
      problems,
      ...(waiting.length && { waiting_for_user: waiting.map((p) => ({ proposal: p.id, summary: p.summary })), source_if_accepted: source }),
    };
  }

  private icons({ query, provider }: Input<"list_icons">, meta: Meta) {
    const mine = meta.icons.map((i): Service => ({ key: i.icon, icon: i.icon, name: i.name, provider: "mine", category: "My icons", words: "" }));
    const pool = [...mine, ...SERVICES.filter((s) => s.icon)].filter((s) => !provider || s.provider === provider);
    return search(pool, query ?? "")
      .slice(0, query ? 40 : 400)
      .map((s) => ({ icon: s.icon, name: s.name, provider: s.provider, ...(s.boundary && { group: true, color: s.color }) }));
  }

  private problems(source: string, meta: Meta): string[] {
    const { diagram, problems } = parse(source);
    return [...problems.map((p) => `Line ${p.line}: ${p.message}`), ...this.unknown([...diagram.nodes, ...diagram.groups].map((n) => n.icon), meta)];
  }

  private unknown(icons: (string | undefined)[], meta: Meta): string[] {
    const bad = new Set(icons.filter((i): i is string => !!i && !KNOWN.has(i) && !meta.icons.some((m) => m.icon === i)));
    return [...bad].map((i) => `Unknown icon "${i}". Find names with list_icons`);
  }

  private check(source: string, meta: Meta, before = "") {
    // What was already wrong is not this change's fault.
    const old = this.problems(before, meta).map((p) => p.replace(/^Line \d+: /, ""));
    const fresh = this.problems(source, meta).filter((p) => !old.includes(p.replace(/^Line \d+: /, "")));
    if (fresh.length) throw new EditError(fresh.slice(0, 10).join("\n"));
    if (source.length > MAX_SOURCE) throw new EditError("The diagram would be too large");
  }

  private create(input: Input<"create_diagram">, client: string, meta: Meta) {
    if (!input.source === !input.template) throw new EditError("Give either source or template");
    const source = input.source ?? TEMPLATES.find((t) => t.id === input.template)?.source;
    if (!source) throw new EditError(`There is no template "${input.template}". Use list_templates`);
    if (input.workspace && ![...this.docs.values()].some((d) => d.workspace.id === input.workspace)) throw new EditError(`There is no workspace "${input.workspace}". Use list_diagrams`);
    this.check(source, meta);
    return this.propose({ kind: "create", workspace: input.workspace, source: source.endsWith("\n") ? source : `${source}\n`, doc: crypto.randomUUID(), name: input.name, summary: input.summary }, input.request_id, client, meta);
  }

  private patch(input: Input<"patch_diagram">, client: string, meta: Meta) {
    const again = this.same(input.request_id);
    if (again) return again;
    const d = this.draft(input.diagram, meta);
    this.expect(d, input.expected_version);
    const edits: Edit[] = input.edits;
    const next = outcome({ kind: "edits", edits } as Proposal, d.source);
    if (next === d.source) return { status: "unchanged", message: "The diagram already looks like this. Nothing was proposed." };
    this.check(next, meta, d.source);
    return this.propose({ kind: "edits", edits, doc: d.id, name: d.name, summary: input.summary }, input.request_id, client, meta);
  }

  private rewrite(input: Input<"rewrite_diagram">, client: string, meta: Meta) {
    const again = this.same(input.request_id);
    if (again) return again;
    const d = this.draft(input.diagram, meta);
    if (d.waiting.length) throw new EditError("An earlier proposal for this diagram still waits for the user. Try again after they decide");
    this.expect(d, input.expected_version);
    if (input.source === d.source) return { status: "unchanged", message: "The diagram already looks like this. Nothing was proposed." };
    this.check(input.source, meta);
    return this.propose({ kind: "rewrite", source: input.source, base: revision(d.source), doc: d.id, name: d.name, summary: input.summary }, input.request_id, client, meta);
  }

  private commit(input: Input<"request_commit">, client: string, meta: Meta) {
    const d = this.draft(input.diagram, meta);
    if (!d.doc) throw new EditError("The user has not accepted this diagram yet");
    return this.propose({ kind: "commit", message: input.message, doc: d.id, name: d.name, summary: `Commit: ${input.message}` }, input.request_id, client, meta);
  }

  private expect(d: { doc?: SharedDoc; source: string }, version: string | undefined) {
    const now = revision(d.doc?.source ?? d.source);
    if (version && version !== now) throw new EditError(`The diagram has changed: it is now version ${now}. Read it again with get_diagram`);
  }

  private same(request: string | undefined) {
    const p = request && this.proposals().find((x) => x.request === request);
    return p ? this.report(p) : null;
  }

  private async propose(what: Record<string, unknown> & { kind: Proposal["kind"] }, request: string | undefined, client: string, meta: Meta) {
    const again = this.same(request);
    if (again) return again;
    if (this.pending().length >= MAX_PENDING) throw new EditError("Too many proposals wait for the user. Try again after they decide");
    const auto = meta.access === "edit" && what.kind !== "commit";
    // Later than every other one, so that the order they were made in is kept.
    const at = Math.max(Date.now(), (this.proposals().at(-1)?.at ?? 0) + 1);
    const p = { ...what, id: crypto.randomUUID(), client, at, status: "pending", auto, request } as Proposal;
    this.all.set(p.id, p);
    this.prune();
    const decided = auto ? this.wait(p.id, Math.min(5000, this.patience)) : null;
    const open = this.update();
    if (open && decided) await decided;
    return { ...this.report(this.all.get(p.id)!), ...(!open && { note: "No md2arch tab is open. The user will see this when they open one, as long as you are still running." }) };
  }

  /** Forget the oldest decided proposals. */
  private prune() {
    const old = this.proposals().filter((p) => p.status !== "pending").slice(0, -MAX_KEPT);
    for (const p of old) this.all.delete(p.id);
  }

  private report(p: Proposal) {
    const message = {
      pending: "Shown to the user, who has not decided yet. The diagram is unchanged until they accept. Check with get_proposal.",
      applied: p.kind === "commit" ? "The user has opened the commit form. Only they can see whether it was saved." : "Applied to the diagram in the user's browser. It is not on GitHub until they commit it.",
      rejected: "The user rejected this. The diagram is unchanged.",
      failed: "This could not be applied. The diagram is unchanged.",
    }[p.status];
    return { status: p.status, proposal: p.id, diagram: p.doc, message, ...(p.note && { reason: p.note }) };
  }

  private async draw({ diagram }: Input<"export_diagram">, meta: Meta) {
    const d = this.draft(diagram, meta);
    const id = crypto.randomUUID();
    const drawn = this.wait<{ svg?: string; error?: string }>(id, this.patience);
    if (!this.send({ t: "draw", id, source: d.doc?.source ?? d.source })) {
      this.settle(id, undefined);
      throw new EditError("No md2arch tab is open to draw it. Ask the user to open md2arch");
    }
    const r = await drawn;
    if (!r?.svg) throw new EditError(r?.error ?? "The md2arch tab did not answer");
    return { format: "svg", svg: r.svg };
  }
}
