import { readMove, stepAfter, stripComment, writeMove, writeStyle, type EdgeStyle } from "@/domain/dsl/parse";
import type { Anchor, DiagramKind, Move, Shape } from "@/domain/dsl/types";
import { scan, type Line } from "./scan";

/** Edits made on the canvas, as changes to the source text. */

type Declared = Extract<Line, { id: string }>;
export interface Look {
  label?: string;
  icon?: string;
  /** null removes it. */
  color?: string | null;
  shape?: Shape;
  /** null puts it back where it goes by itself. */
  move?: Move | null;
}

const clean = (s: string) => s.replace(/["\n]/g, "").trim();
const indentOf = (s: string) => /^\s*/.exec(s)![0];
const commentOf = (raw: string) => raw.slice(stripComment(raw).trimEnd().length);
const append = (source: string, text: string) => `${source.replace(/\s*$/, "")}\n${text}\n`.replace(/^\n/, "");

const find = (lines: Line[], id: string, group = false) =>
  lines.findIndex((l) => "id" in l && l.id === id && (l.kind === "group") === group);

/** Where a node or a group is declared. */
const locate = (lines: Line[], id: string) => lines.findIndex((l) => "id" in l && l.id === id);

function write(d: Pick<Declared, "kind" | "id" | "label" | "attrs">): string {
  return [
    d.kind !== "node" && d.kind,
    d.id,
    d.label !== undefined && `"${d.label}"`,
    d.attrs.length > 0 && `[${d.attrs.join(", ")}]`,
    d.kind !== "node" && "{",
  ].filter(Boolean).join(" ");
}

function restyle(attrs: string[], look: Look): string[] {
  const set = (list: string[], key: string, value: string | null | undefined) => {
    if (value === undefined) return list;
    const at = list.findIndex((a) => a.startsWith(`${key}:`) || a.startsWith(`${key} :`));
    if (value === null) return list.filter((_, i) => i !== at);
    return at < 0 ? [...list, `${key}: ${value}`] : list.with(at, `${key}: ${value}`);
  };
  // A box is what a node is without a shape.
  return set(set(set(set(attrs, "icon", look.icon), "color", look.color), "shape", look.shape === "box" ? null : look.shape), "move", look.move && !look.move[0] && !look.move[1] ? null : look.move ? writeMove(look.move) : look.move);
}

function edit(source: string, id: string, look: Look, group: boolean): string {
  const lines = source.split("\n");
  const scanned = scan(source);
  const at = find(scanned, id, group);
  const label = look.label === undefined ? undefined : clean(look.label) || undefined;
  if (at < 0) return group ? source : append(source, write({ kind: "node", id, label, attrs: restyle([], look) }));
  const d = scanned[at] as Declared;
  lines[at] = indentOf(lines[at]) + write({ ...d, label: label ?? d.label, attrs: restyle(d.attrs, look) }) + commentOf(lines[at]);
  return lines.join("\n");
}

/** A node that only appears in connections gets a declaration of its own at the end. */
export const editNode = (source: string, id: string, look: Look) => edit(source, id, look, false);
export const editGroup = (source: string, id: string, look: Pick<Look, "label" | "icon" | "color">) => edit(source, id, look, true);

const LIMIT = 400;
const clamp = (n: number) => Math.max(-LIMIT, Math.min(LIMIT, Math.round(n)));

/** Move a node or a group by some steps from where it is now. */
export function nudge(source: string, id: string, dx: number, dy: number): string {
  if (!dx && !dy) return source;
  const lines = scan(source);
  const at = locate(lines, id);
  const d = at < 0 ? undefined : (lines[at] as Declared);
  const now = readMove(d?.attrs.find((a) => /^move\s*:/.test(a))?.replace(/^move\s*:\s*/, "")) ?? [0, 0];
  return edit(source, id, { move: [clamp(now[0] + dx), clamp(now[1] + dy)] }, d?.kind === "group");
}

/** Everything back to where it goes by itself, or only one thing. */
export function tidy(source: string, only?: string): string {
  if (!only) {
    const lines = scan(source);
    source = source
      .split("\n")
      .map((raw, i) => {
        const l = lines[i];
        return l.kind === "edge" && l.style.path ? indentOf(raw) + writeEdge(l.ids, l.arrows, l.label, l.step, { ...l.style, path: undefined }) + commentOf(raw) : raw;
      })
      .join("\n");
  }
  return scan(source).reduce((text, l) => ("attrs" in l && (!only || l.id === only) && l.attrs.some((a) => /^move\s*:/.test(a)) ? edit(text, l.id, { move: null }, l.kind === "group") : text), source);
}

function ids(lines: Line[]): Set<string> {
  return new Set(lines.flatMap((l) => ("id" in l ? [l.id] : l.kind === "edge" ? l.ids : [])));
}

function freeId(taken: Set<string>, label: string): string {
  const words = label.split("|")[0].toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s_-]/g, "").trim().split(/[\s-]+/).filter(Boolean);
  let base = words.join("_") || "node";
  // Words that start a line mean something else, and an id cannot start with a digit.
  if (/^\d/.test(base) || /^(group|entity|title|diagram|direction)$/.test(base)) base = `n_${base}`;
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}_${i}`;
  return id;
}

/** Put lines inside a group, before its closing brace; at the end of the text without one. */
function insert(source: string, text: string[], group?: string): string {
  const scanned = scan(source);
  const at = group ? find(scanned, group, true) : -1;
  if (at < 0 || (scanned[at] as Declared).end === at) return append(source, text.join("\n"));
  const lines = source.split("\n");
  const pad = `${indentOf(lines[at])}  `;
  return lines.toSpliced((scanned[at] as Declared).end, 0, ...text.map((t) => (t ? pad + t : t))).join("\n");
}

export interface Place {
  group?: string;
  /** Connect it from this node. */
  from?: string;
  /** Use this id instead of one made from the name. It must be free. */
  id?: string;
}

/** Add a node: inside a group, right after the node it comes from, or at the end. */
export function addNode(source: string, kind: DiagramKind, look: Look, place: Place = {}): { source: string; id: string } {
  const scanned = scan(source);
  const label = clean(look.label ?? "") || "New node";
  const id = place.id ?? freeId(ids(scanned), label);
  const own = write({ kind: kind === "erd" ? "entity" : "node", id, label, attrs: restyle([], look) });
  const text = kind === "erd" ? [own, "  id uuid pk", "}"] : [own];

  const from = place.from ? find(scanned, place.from) : -1;
  let next: string;
  if (!place.group && from >= 0) {
    const lines = source.split("\n");
    const pad = indentOf(lines[from]);
    next = lines.toSpliced((scanned[from] as Declared).end + 1, 0, ...text.map((t) => pad + t)).join("\n");
  } else next = insert(source, text, place.group);
  return { source: place.from ? connect(next, place.from, id) : next, id };
}

/** Add a node in the middle of a connection. */
export function splitEdge(source: string, index: number, kind: DiagramKind, look: Look): { source: string; id: string } {
  const edge = edgeAt(source, index);
  if (!edge) return addNode(source, kind, look);
  const added = addNode(source, kind, look, { group: parentOf(source, edge.to) ?? undefined });
  // Declaring the node may have moved lines, but not the order of the connections.
  return { source: editEdge(added.source, index, { via: added.id }), id: added.id };
}

function edgeAt(source: string, index: number): { from: string; to: string } | undefined {
  return scan(source)
    .flatMap((l) => (l.kind === "edge" ? l.arrows.map((_, i) => ({ from: l.ids[i], to: l.ids[i + 1] })) : []))
    .at(index);
}

/** The group something is declared in. */
export function parentOf(source: string, id: string): string | null {
  const d = scan(source).find((l) => "id" in l && l.id === id);
  return (d as Declared | undefined)?.parent ?? null;
}

/** Copy a node, without its connections. */
export function duplicateNode(source: string, id: string): { source: string; id: string } {
  const scanned = scan(source);
  const at = find(scanned, id);
  const next = freeId(ids(scanned), id.replace(/_\d+$/, ""));
  if (at < 0) return { source: append(source, write({ kind: "node", id: next, label: id, attrs: [] })), id: next };
  const d = scanned[at] as Declared;
  const lines = source.split("\n");
  const copy = [indentOf(lines[at]) + write({ ...d, id: next, label: d.label ?? id, attrs: restyle(d.attrs, { move: null }) }), ...lines.slice(at + 1, d.end + 1)];
  return { source: lines.toSpliced(d.end + 1, 0, ...copy).join("\n"), id: next };
}

/** Add an empty group in another one, or a group around some nodes and groups. */
export function addGroup(source: string, look: Look, place: { group?: string; around?: string[]; id?: string } = {}): { source: string; id: string } {
  const label = clean(look.label ?? "") || "New group";
  const id = place.id ?? freeId(ids(scan(source)), label);
  const around = place.around ?? [];
  const parents = new Set(around.map((n) => parentOf(source, n)));
  const parent = around.length ? (parents.size === 1 ? ([...parents][0] ?? undefined) : undefined) : place.group;
  const head = write({ kind: "group", id, label, attrs: restyle([], look) });
  return { source: around.reduce((s, n) => moveTo(s, n, id), insert(source, [head, "}"], parent)), id };
}

export function connect(source: string, from: string, to: string, at: { fromAt?: Anchor; toAt?: Anchor } = {}): string {
  return append(source, writeEdge([from, to], ["->"], undefined, undefined, at));
}

/** Name a node or group that was just added, and make its id follow the name. */
export function nameNode(source: string, id: string, label: string): { source: string; id: string } {
  const taken = ids(scan(source));
  taken.delete(id);
  const next = freeId(taken, clean(label));
  const group = find(scan(source), id, true) >= 0;
  const lines = edit(source, id, { label }, group).split("\n");
  scan(lines.join("\n")).forEach((l, i) => {
    const own = l.kind === "edge" ? l.ids.includes(id) : "id" in l && l.id === id;
    if (!own) return;
    const text = l.kind === "edge" ? writeEdge(l.ids.map((x) => (x === id ? next : x)), l.arrows, l.label, l.step, l.style) : write({ ...(l as Declared), id: next });
    lines[i] = indentOf(lines[i]) + text + commentOf(lines[i]);
  });
  return { source: lines.join("\n"), id: next };
}

export function writeEdge(chain: string[], arrows: string[], label?: string, step?: string, style: EdgeStyle = {}): string {
  const text = (step ? `${step}. ` : "") + chain.map((id, i) => (i ? `${arrows[i - 1]} ${id}` : id)).join(" ");
  const end = writeStyle(style);
  if (!label) return text + end;
  return `${text} : ${/#/.test(label) ? `"${label}"` : label}${end}`;
}

/** What is said about a chain, for its connections from `start` up to `end`. */
export const partOf = (l: Extract<Line, { kind: "edge" }>, start: number, end: number): EdgeStyle => ({ color: l.style.color, fromAt: start === 0 ? l.style.fromAt : undefined, toAt: end === l.arrows.length ? l.style.toAt : undefined, path: l.arrows.length === 1 ? l.style.path : undefined });

/** Drop connections from a chain; what remains stays in as few chains as possible. */
function cut(l: Extract<Line, { kind: "edge" }>, gone: (index: number) => boolean): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i <= l.arrows.length; i++) {
    if (i < l.arrows.length && !gone(i)) continue;
    if (i > start) out.push(writeEdge(l.ids.slice(start, i + 1), l.arrows.slice(start, i), l.label, stepAfter(l.step, start), partOf(l, start, i)));
    start = i + 1;
  }
  return out;
}

/** Declare the nodes that were only named in a connection that is now gone. */
function keepNodes(before: string, after: string, except: string[] = []): string {
  const left = ids(scan(after));
  const lost = [...ids(scan(before))].filter((id) => !except.includes(id) && !left.has(id));
  return lost.reduce(append, after);
}

function withoutEdges(source: string, gone: string[]): string {
  const scanned = scan(source);
  const has = (id: string) => gone.includes(id);
  const next = source
    .split("\n")
    .flatMap((raw, i) => {
      const l = scanned[i];
      if (l.kind !== "edge" || !l.ids.some(has)) return [raw];
      const kept = cut(l, (k) => has(l.ids[k]) || has(l.ids[k + 1]));
      return kept.map((t, k) => indentOf(raw) + t + (k === 0 ? commentOf(raw) : ""));
    })
    .join("\n");
  return keepNodes(source, next, gone);
}

/** Remove a node, or a group and all that is in it, with the connections. */
export function removeNode(source: string, id: string): string {
  const before = scan(source);
  const start = locate(before, id);
  const inside = start < 0 ? [] : before.slice(start, (before[start] as Declared).end + 1).flatMap((l) => ("id" in l ? [l.id] : []));
  const next = withoutEdges(source, [id, ...inside]);
  const scanned = scan(next);
  const at = locate(scanned, id);
  return at < 0 ? next : next.split("\n").toSpliced(at, (scanned[at] as Declared).end - at + 1).join("\n");
}

/** Remove a group but keep what is in it. */
export function ungroup(source: string, id: string): string {
  const next = withoutEdges(source, [id]);
  const scanned = scan(next);
  const at = find(scanned, id, true);
  if (at < 0) return next;
  const { end } = scanned[at] as Declared;
  return next
    .split("\n")
    .flatMap((raw, i) => (i === at || (i === end && end > at) ? [] : i > at && i < end ? [raw.replace(/^( {2}|\t)/, "")] : [raw]))
    .join("\n");
}

/** Move a node or group into a group, or out of any with null. */
export function moveTo(source: string, id: string, group: string | null): string {
  // Its distance was counted from its place in the old one.
  let next = tidy(source, id);
  if (locate(scan(next), id) < 0) next = append(next, id);
  const scanned = scan(next);
  const at = locate(scanned, id);
  const d = scanned[at] as Declared;
  const into = group === null ? -1 : find(scanned, group, true);
  // Nothing to do, or a group would end up inside itself.
  if ((d.parent ?? null) === group || (into >= at && into <= d.end)) return source;
  const lines = next.split("\n");
  const pad = indentOf(lines[at]).length;
  const block = lines.slice(at, d.end + 1).map((l) => l.slice(Math.min(pad, indentOf(l).length)));
  const rest = lines.toSpliced(at, block.length).join("\n");
  if (group !== null) return into < 0 ? source : insert(rest, block, group);
  // Above the outermost group it was in, where the other loose nodes usually are.
  let top = d;
  while (top.parent) top = scanned[find(scanned, top.parent, true)] as Declared;
  return rest.split("\n").toSpliced(scanned.indexOf(top), 0, ...block).join("\n");
}

export interface EdgeLook {
  label?: string;
  arrow?: "->" | "-->" | "<->";
  reverse?: boolean;
  /** Let it start, or end, at another node or group. */
  from?: string;
  to?: string;
  /** Where it leaves and arrives; null lets it find its place by itself, as does a new `from` or `to`. */
  fromAt?: Anchor | null;
  toAt?: Anchor | null;
  /** The way of its line. It goes when one of its ends changes, unless a new one is given. */
  path?: number[] | null;
  /** null removes it. */
  step?: string | null;
  color?: string | null;
  /** Lead it through this node. */
  via?: string;
}

/** Change (or with null remove) the connection at this position in the diagram. */
export function editEdge(source: string, index: number, look: EdgeLook | null): string {
  let seen = 0;
  const lines = source.split("\n");
  const scanned = scan(source);
  for (let i = 0; i < scanned.length; i++) {
    const l = scanned[i];
    if (l.kind !== "edge") continue;
    const at = index - seen;
    seen += l.arrows.length;
    if (at >= l.arrows.length) continue;
    const before = at > 0 ? [writeEdge(l.ids.slice(0, at + 1), l.arrows.slice(0, at), l.label, l.step, partOf(l, 0, at))] : [];
    const after = at + 1 < l.arrows.length ? [writeEdge(l.ids.slice(at + 1), l.arrows.slice(at + 1), l.label, stepAfter(l.step, at + 1), partOf(l, at + 1, l.arrows.length))] : [];
    const pair = l.ids.slice(at, at + 2);
    if (look?.reverse) pair.reverse();
    if (look?.from) pair[0] = look.from;
    if (look?.to) pair[1] = look.to;
    const arrow = look?.arrow ?? l.arrows[at];
    const color = look?.color === undefined ? l.style.color : (look.color ?? undefined);
    const now = partOf(l, at, at + 1);
    const [a, b] = look?.reverse ? [now.toAt, now.fromAt] : [now.fromAt, now.toAt];
    const fromAt = look?.fromAt === undefined ? (look?.from ? undefined : a) : (look.fromAt ?? undefined);
    const toAt = look?.toAt === undefined ? (look?.to ? undefined : b) : (look.toAt ?? undefined);
    const moved = look && (look.reverse || look.from || look.to || look.via || look.fromAt !== undefined || look.toAt !== undefined);
    const path = look?.path === undefined ? (moved ? undefined : now.path) : (look.path ?? undefined);
    // The label stays on the first half.
    const rest = look?.via ? [writeEdge([look.via, pair[1]], [arrow], undefined, undefined, { color, toAt })] : [];
    if (look?.via) pair[1] = look.via;
    const own = look ? [writeEdge(pair, [arrow], look.label === undefined ? l.label : clean(look.label) || undefined, look.step === undefined ? stepAfter(l.step, at) : (look.step ?? undefined), { color, fromAt, toAt: look.via ? undefined : toAt, path }), ...rest] : [];
    const text = [...before, ...own, ...after];
    const next = lines.toSpliced(i, 1, ...text.map((t, k) => indentOf(lines[i]) + t + (k === 0 ? commentOf(lines[i]) : ""))).join("\n");
    return keepNodes(source, next);
  }
  return source;
}

/** Set the title line, adding one after the diagram type if there is none. */
export function setTitle(source: string, title: string): string {
  const lines = source.split("\n");
  const at = lines.findIndex((l) => /^\s*title\s+\S/.test(l) && !l.includes("->"));
  if (at >= 0) lines[at] = `title ${clean(title)}`;
  else lines.splice(lines.findIndex((l) => /^\s*diagram\s/.test(l)) + 1, 0, `title ${clean(title)}`);
  return lines.join("\n");
}

/** Set the `direction` line, adding one after the header if there is none. */
export function setDirection(source: string, direction: "right" | "down"): string {
  // Turned around, nothing would be where it was put.
  const lines = tidy(source).split("\n");
  const at = lines.findIndex((l) => /^\s*direction\s+\S/.test(l) && !l.includes("->"));
  if (at >= 0) lines[at] = `direction ${direction}`;
  else {
    const header = lines.findLastIndex((l) => /^\s*(diagram|title)\s/.test(l));
    lines.splice(header + 1, 0, `direction ${direction}`);
  }
  return lines.join("\n");
}
