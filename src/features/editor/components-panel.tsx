"use client";

import { ArrowRight, Check, ChevronRight, CircleDashed, Code2, Ellipsis, FolderInput, FolderOutput, GripVertical, MoveHorizontal, MoveRight, Plus, Search, Spline, Trash2, Ungroup, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CanvasActions } from "@/components/diagram/selection-bar";
import type { Selection } from "@/components/diagram/selection";
import { QuickPicker, ServiceIcon } from "@/components/diagram/service-picker";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BASICS, SERVICES, suggest, type Service } from "@/data/services";
import { fullLabel } from "@/domain/dsl/parse";
import type { Diagram, DiagramEdge, DiagramGroup, DiagramNode } from "@/domain/dsl/types";
import { SWATCHES } from "@/domain/render/palette";
import { useMine } from "@/stores/icons";

/** Marks a drag that carries a component or a section to another section. */
const PART_TYPE = "application/x-md2arch-part";
const BOUNDARIES = SERVICES.filter((s) => s.boundary);
const ARROWS = [["->", "Solid", MoveRight], ["-->", "Dashed", Spline], ["<->", "Both ways", MoveHorizontal]] as const;
const arrowOf = (e: DiagramEdge) => (e.both ? "<->" : e.dashed ? "-->" : "->");

interface Props {
  diagram: Diagram;
  selection: Selection | null;
  onSelect(selection: Selection): void;
  actions: CanvasActions;
}

/** A text that is saved when it is left, or with Enter. */
function Field({ value, label, placeholder, required, className = "", onSave }: { value: string; label: string; placeholder?: string; required?: boolean; className?: string; onSave(v: string): void }) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  if (value !== saved) {
    setSaved(value);
    setText(value);
  }
  const save = () => {
    const next = text.trim();
    if (next === value) return;
    if (!next && required) return setText(value);
    onSave(next);
  };
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      title={text}
      className={`h-7 min-w-0 rounded-md bg-transparent px-1.5 outline-none hover:bg-muted focus:bg-muted focus:ring-2 focus:ring-ring ${className}`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.stopPropagation();
          setText(value);
        }
      }}
    />
  );
}

function Tool({ name, onClick, children }: { name: string; onClick?(): void; children: ReactNode }) {
  return <Button variant="ghost" size="icon-xs" aria-label={name} title={name} className="shrink-0 text-muted-foreground hover:text-foreground" onClick={onClick}>{children}</Button>;
}

type Part = { id: string; label: string; icon?: string; shape?: DiagramNode["shape"]; color?: string; boundary?: boolean };

/** Choose a component or a section by its picture and name. */
function PartMenu({ parts, value, label, onPick, children }: { parts: Part[]; value?: string; label: string; onPick(id: string): void; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={label} title={label} className="flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">{children}</button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 w-auto max-w-72 min-w-44 overflow-y-auto">
        {parts.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => p.id !== value && onPick(p.id)}>
            <ServiceIcon service={p} size={18} />
            <span className="min-w-0 flex-1 truncate">{p.label}</span>
            {p.id === value && <Check />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The code as things to click: sections with their components, and the connections between them.
 * Every change here is a change to the code.
 */
export function ComponentsPanel({ diagram, selection, onSelect, actions }: Props) {
  const { kind, nodes, groups, edges } = diagram;
  const grouped = kind === "architecture" || kind === "flowchart";
  const mine = useMine();
  const [query, setQuery] = useState("");
  /** Sections that were closed. */
  const [closed, setClosed] = useState<string[]>([]);
  /** What is being chosen, and where: a new component, a new section or another icon. */
  const [picking, setPicking] = useState<{ what: "add" | "icon" | "section"; at: string } | null>(null);
  /** The section something is dragged over; "" is outside all of them. */
  const [over, setOver] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const chosen = selection?.kind === "edge" ? `edge-${selection.index}` : selection && selection.kind !== "many" ? `${selection.kind}-${selection.id}` : null;
  useEffect(() => {
    const el = chosen && list.current?.querySelector(`[data-part=${JSON.stringify(chosen)}]`);
    if (el && !el.contains(document.activeElement)) el.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [chosen]);

  const words = query.trim().toLowerCase();
  const matches = (p: { id: string; label: string }) => !words || `${p.label} ${p.id}`.toLowerCase().includes(words);
  const byId = new Map<string, Part>([...groups.map((g): [string, Part] => [g.id, { ...g, boundary: true }]), ...nodes.map((n): [string, Part] => [n.id, n])]);
  const within = (id: string | undefined, group: string): boolean => !!id && (id === group || within(groups.find((g) => g.id === id)?.parent ?? nodes.find((n) => n.id === id)?.parent, group));
  /** What a connection may join, given its other end. */
  const joinable = (other: string) => [...byId.values()].filter((p) => (p.id !== other || kind === "sequence") && (!p.boundary || (grouped && !within(other, p.id))) && !within(p.id, other));
  const used = nodes.map((n) => n.icon);
  const first = kind === "architecture" ? suggest(undefined, used) : BASICS[kind];

  /** The picker, in the flow of the list so that nothing cuts it off. */
  const picker = (what: "add" | "icon" | "section", at: string, props: { label: string; first: Service[]; pool?: Service[]; custom?: boolean; onPick(s: Service): void }) =>
    picking?.what === what && picking.at === at && (
      <div className="p-1.5 [&>div]:w-full [&>div]:shadow-none">
        <QuickPicker kind={kind} {...props} onClose={() => setPicking(null)} onPick={(s) => { setPicking(null); props.onPick(s); }} />
      </div>
    );

  const drop = (group: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!grouped || !e.dataTransfer.types.includes(PART_TYPE)) return;
      e.preventDefault();
      e.stopPropagation();
      if (over !== (group ?? "")) setOver(group ?? "");
    },
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData(PART_TYPE);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      if (group === null || !within(group, id)) actions.moveTo(id, group);
    },
  });
  const drag = (id: string) => ({
    draggable: grouped,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation();
      e.dataTransfer.setData(PART_TYPE, id);
      e.dataTransfer.effectAllowed = "move";
    },
    onDragEnd: () => setOver(null),
  });
  const grip = grouped && <GripVertical aria-hidden className="size-3.5 shrink-0 cursor-grab text-muted-foreground/60" />;

  const moves = (id: string, parent?: string) => {
    const targets = groups.filter((g) => g.id !== parent && !within(g.id, id));
    if (!grouped || (!targets.length && !parent)) return null;
    return (
      <>
        <DropdownMenuSeparator />
        {targets.map((g) => <DropdownMenuItem key={g.id} onSelect={() => actions.moveTo(id, g.id)}><FolderInput /> Move to {g.label}</DropdownMenuItem>)}
        {parent && <DropdownMenuItem onSelect={() => actions.moveTo(id, null)}><FolderOutput /> Move out of the section</DropdownMenuItem>}
      </>
    );
  };

  const component = (n: DiagramNode) => {
    const on = chosen === `node-${n.id}`;
    const out = edges.flatMap((e, i) => (e.from === n.id ? [{ e, i }] : []));
    const targets = joinable(n.id);
    return (
      <li key={n.id} data-part={`node-${n.id}`} className={`rounded-lg border ${on ? "border-primary/60 bg-primary/5" : "border-transparent hover:bg-muted/50"}`} onClick={() => !on && onSelect({ kind: "node", id: n.id })}>
        <div className="flex items-center gap-1 px-1 py-0.5" {...drag(n.id)}>
          {grip}
          <button type="button" disabled={kind === "erd"} aria-label={`Change the icon of ${n.label}`} title="Change the icon" className="flex size-8 shrink-0 items-center justify-center rounded-md outline-none enabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setPicking({ what: "icon", at: n.id })}>
            <ServiceIcon service={n} size={22} />
          </button>
          <Field value={fullLabel(n)} required label={`Name of ${n.label}`} className="flex-1 text-sm" onSave={(label) => actions.style({ kind: "node", id: n.id }, { label })} />
          {n.fields && <span className="shrink-0 text-xs text-muted-foreground">{n.fields.length} columns</span>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`More for ${n.label}`} className="shrink-0 text-muted-foreground"><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-auto max-w-64 overflow-y-auto">
              <DropdownMenuItem onSelect={() => actions.showCode({ kind: "node", id: n.id })}><Code2 /> Show in code</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.duplicate(n.id)}><Plus /> Duplicate</DropdownMenuItem>
              {moves(n.id, n.parent)}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove({ kind: "node", id: n.id })}><Trash2 /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {picker("icon", n.id, { label: "Change to…", first, custom: false, pool: [...mine, ...SERVICES.filter((s) => !s.boundary)], onPick: (s) => actions.replace(n.id, s) })}
        {on && (
          <div className="flex flex-wrap items-center gap-1 px-2 pb-2 text-xs">
            {out.map(({ e, i }) => (
              <span key={i} className="flex h-6 max-w-full items-center gap-1 rounded-full border bg-background pr-1 pl-2">
                <ArrowRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{byId.get(e.to)?.label}</span>
                <button type="button" aria-label={`Remove the connection to ${byId.get(e.to)?.label}`} className="rounded-full p-0.5 text-muted-foreground hover:text-destructive" onClick={(ev) => { ev.stopPropagation(); actions.remove({ kind: "edge", index: i }); }}><X className="size-3" /></button>
              </span>
            ))}
            {targets.length > 0 && <PartMenu parts={targets} label={`Connect ${n.label} to`} onPick={(id) => actions.connect(n.id, id)}><Plus className="size-3" /> Connect to…</PartMenu>}
          </div>
        )}
      </li>
    );
  };

  const adder = (at: string) =>
    picker("add", at, { label: "Add a component", first, onPick: (s) => actions.add(s, at ? { group: at } : {}) }) || (
      <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={() => (kind === "erd" ? actions.add(BASICS.erd[0], {}) : setPicking({ what: "add", at }))}><Plus /> Add {kind === "erd" ? "a table" : "a component"}</Button>
    );

  /** With a search, only what matches, and the sections it is in. */
  const has = (g: DiagramGroup): boolean => matches(g) || nodes.some((n) => n.parent === g.id && matches(n)) || groups.some((x) => x.parent === g.id && has(x));

  const section = (g: DiagramGroup): ReactNode => {
    const open = !!words || !closed.includes(g.id);
    const all = matches(g);
    const inside = nodes.filter((n) => n.parent === g.id);
    const color = g.color ?? "var(--border)";
    return (
      <section key={g.id} aria-label={g.label} data-part={`group-${g.id}`} className={`rounded-xl border border-l-[3px] bg-background ${over === g.id ? "ring-2 ring-primary" : chosen === `group-${g.id}` ? "ring-1 ring-primary/60" : ""}`} style={{ borderLeftColor: color }} {...drop(g.id)}>
        <div className="flex items-center gap-1 px-1 py-1" {...drag(g.id)} onClick={() => chosen !== `group-${g.id}` && onSelect({ kind: "group", id: g.id })}>
          <button type="button" aria-expanded={open} aria-label={open ? `Close ${g.label}` : `Open ${g.label}`} className="rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); setClosed(open ? [...closed, g.id] : closed.filter((x) => x !== g.id)); }}>
            <ChevronRight className={`size-4 transition-transform ${open ? "rotate-90" : ""}`} />
          </button>
          <button type="button" aria-label={`Change the kind of ${g.label}`} title="Change what kind of section it is" className="flex size-7 shrink-0 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setPicking({ what: "icon", at: g.id })}>
            <ServiceIcon service={{ ...g, boundary: true }} size={22} />
          </button>
          <Field value={g.label} required label={`Name of the section ${g.label}`} className="flex-1 text-sm font-semibold" onSave={(label) => actions.style({ kind: "group", id: g.id }, { label })} />
          <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">{inside.length}</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`More for ${g.label}`} className="shrink-0 text-muted-foreground"><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-96 w-auto max-w-64 overflow-y-auto">
              <div role="group" aria-label="Colour" className="flex gap-1 p-1">
                {SWATCHES.map(([name, c]) => (
                  <DropdownMenuItem key={c} aria-label={name} title={name} className="size-5 justify-center rounded-full p-0 ring-ring focus:ring-2" style={{ background: c }} onSelect={() => actions.style({ kind: "group", id: g.id }, { color: c })}>
                    {g.color === c && <Check className="size-3 text-white!" />}
                  </DropdownMenuItem>
                ))}
              </div>
              <DropdownMenuItem onSelect={() => setTimeout(() => setPicking({ what: "section", at: g.id }), 50)}><Plus /> Add a section inside</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.showCode({ kind: "group", id: g.id })}><Code2 /> Show in code</DropdownMenuItem>
              {moves(g.id, g.parent)}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => actions.remove({ kind: "group", id: g.id })}><Ungroup /> Remove the section, keep what is in it</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove({ kind: "group", id: g.id }, true)}><Trash2 /> Delete with everything in it</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {picker("icon", g.id, { label: "Kind of section", first: BOUNDARIES, pool: BOUNDARIES, custom: false, onPick: (s) => actions.style({ kind: "group", id: g.id }, { icon: s.icon, color: s.color }) })}
        {picker("section", g.id, { label: "Add a section", first: BOUNDARIES, pool: BOUNDARIES, onPick: (s) => actions.add({ ...s, boundary: true }, { group: g.id }) })}
        {open && (
          <div className="flex flex-col gap-1 border-t p-1">
            <ul className="flex flex-col">{inside.filter((n) => all || matches(n)).map(component)}</ul>
            {groups.filter((x) => x.parent === g.id && (all || has(x))).map(section)}
            {!words && adder(g.id)}
          </div>
        )}
      </section>
    );
  };

  const top = groups.filter((g) => !g.parent && has(g));
  const loose = nodes.filter((n) => !n.parent && matches(n));
  const lines = edges.flatMap((e, i) => ([e.from, e.to].some((id) => matches({ id, label: byId.get(id)?.label ?? id })) || (e.label && matches({ id: "", label: e.label })) ? [{ e, i }] : []));
  const end = (e: DiagramEdge, i: number, side: "from" | "to") => {
    const p = byId.get(e[side]);
    return (
      <PartMenu parts={joinable(side === "from" ? e.to : e.from)} value={e[side]} label={`${side === "from" ? "From" : "To"} ${p?.label ?? e[side]}`} onPick={(id) => actions.edge(i, { [side]: id })}>
        <span className="shrink-0">{p ? <ServiceIcon service={p} size={16} /> : <CircleDashed className="size-4" />}</span>
        <span className="truncate">{p?.label ?? e[side]}</span>
      </PartMenu>
    );
  };

  return (
    <div className="flex size-full flex-col bg-card">
      <label className="relative block p-2">
        <Search aria-hidden className="absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input type="search" aria-label="Find a component" placeholder="Find a component" className="h-8 w-full rounded-lg border bg-background pr-2 pl-8 text-sm outline-none focus:ring-2 focus:ring-ring" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-4">
        {top.map(section)}
        {(loose.length > 0 || !words) && (
          <section aria-label="Without a section" className={`rounded-xl border border-dashed p-1 ${over === "" ? "ring-2 ring-primary" : ""}`} {...drop(null)}>
            {groups.length > 0 && <h3 className="px-2 py-1 text-xs font-medium text-muted-foreground">Without a section</h3>}
            <ul className="flex flex-col">{loose.map(component)}</ul>
            {!words && adder("")}
          </section>
        )}
        {grouped && !words && (picker("section", "", { label: "Add a section", first: BOUNDARIES, pool: BOUNDARIES, onPick: (s) => actions.add({ ...s, boundary: true }, {}) }) || (
          <Button variant="outline" size="sm" className="w-full border-dashed" onClick={() => setPicking({ what: "section", at: "" })}><Plus /> Add a section</Button>
        ))}
        {lines.length > 0 && (
          <section aria-label="Connections" className="rounded-xl border bg-background">
            <h3 className="flex items-center justify-between px-3 py-2 text-sm font-semibold">Connections <span className="text-xs font-normal text-muted-foreground tabular-nums">{edges.length}</span></h3>
            <ul className="border-t p-1">
              {lines.map(({ e, i }) => {
                const arrow = arrowOf(e);
                const [, name, Icon] = ARROWS.find(([a]) => a === arrow)!;
                return (
                  <li key={i} data-part={`edge-${i}`} className={`rounded-lg border px-1 py-0.5 text-[13px] ${chosen === `edge-${i}` ? "border-primary/60 bg-primary/5" : "border-transparent hover:bg-muted/50"}`} onClick={() => chosen !== `edge-${i}` && onSelect({ kind: "edge", index: i })}>
                    <div className="flex items-center gap-0.5">
                      {e.step && <span className="shrink-0 rounded-full bg-primary px-1.5 text-[10px] leading-4 font-semibold text-primary-foreground">{e.step}</span>}
                      <div className="flex min-w-0 flex-1">{end(e, i, "from")}</div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`Arrow: ${name}`} title="Change the arrow" className="shrink-0"><Icon strokeDasharray={arrow === "-->" ? "4 3" : undefined} /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent className="w-auto">
                          {ARROWS.filter(([a]) => a !== "<->" || kind !== "sequence").map(([a, title, A]) => <DropdownMenuItem key={a} onSelect={() => actions.edge(i, { arrow: a })}><A strokeDasharray={a === "-->" ? "4 3" : undefined} /> {title}</DropdownMenuItem>)}
                          <DropdownMenuItem onSelect={() => actions.edge(i, { reverse: true })}><ArrowRight className="rotate-180" /> Turn around</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <div className="flex min-w-0 flex-1">{end(e, i, "to")}</div>
                      <Tool name="Delete the connection" onClick={() => actions.remove({ kind: "edge", index: i })}><Trash2 /></Tool>
                    </div>
                    {(e.label || chosen === `edge-${i}`) && <Field value={e.label ?? ""} label="Label of the connection" placeholder="Add a label" className="w-full text-xs text-muted-foreground" onSave={(label) => actions.edge(i, { label })} />}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {words && !top.length && !loose.length && !lines.length && <p className="p-4 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>}
      </div>
    </div>
  );
}
