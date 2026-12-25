import { stripComment } from "@/domain/dsl/parse";
import type { DiagramKind, Shape } from "@/domain/dsl/types";
import { scan, type Line } from "./scan";

/** Edits made on the canvas, as changes to the source text. */

type Declared = Extract<Line, { id: string }>;
export interface Look {
  label?: string;
  icon?: string;
  /** null removes it. */
  color?: string | null;
  shape?: Shape;
}

const clean = (s: string) => s.replace(/["\n]/g, "").trim();
const indentOf = (s: string) => /^\s*/.exec(s)![0];
const commentOf = (raw: string) => raw.slice(stripComment(raw).trimEnd().length);
const append = (source: string, text: string) => `${source.replace(/\s*$/, "")}\n${text}\n`.replace(/^\n/, "");

const find = (lines: Line[], id: string, group = false) =>
  lines.findIndex((l) => "id" in l && l.id === id && (l.kind === "group") === group);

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
  return set(set(set(attrs, "icon", look.icon), "color", look.color), "shape", look.shape === "box" ? null : look.shape);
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
export const editGroup = (source: string, id: string, look: Pick<Look, "label" | "color">) => edit(source, id, look, true);

function ids(lines: Line[]): Set<string> {
  return new Set(lines.flatMap((l) => ("id" in l ? [l.id] : l.kind === "edge" ? l.ids : [])));
}

function freeId(taken: Set<string>, label: string): string {
  const words = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s_-]/g, "").trim().split(/[\s-]+/).filter(Boolean);
  let base = words.join("_") || "node";
  // Words that start a line mean something else, and an id cannot start with a digit.
  if (/^\d/.test(base) || /^(group|entity|title|diagram|direction)$/.test(base)) base = `n_${base}`;
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}_${i}`;
  return id;
}

/** Add a node: inside a group, right after the node it comes from, or at the end. */
export function addNode(source: string, kind: DiagramKind, look: Look, place: { group?: string; from?: string } = {}): { source: string; id: string } {
  const scanned = scan(source);
  const label = clean(look.label ?? "") || "New node";
  const id = freeId(ids(scanned), label);
  const own = write({ kind: kind === "erd" ? "entity" : "node", id, label, attrs: restyle([], look) });
  const text = kind === "erd" ? [own, "  id uuid pk", "}"] : [own];
  const lines = source.split("\n");

  const group = place.group ? find(scanned, place.group, true) : -1;
  const from = place.from ? find(scanned, place.from) : -1;
  let next: string;
  if (group >= 0 && (scanned[group] as Declared).end > group) {
    const pad = `${indentOf(lines[group])}  `;
    next = lines.toSpliced((scanned[group] as Declared).end, 0, ...text.map((t) => pad + t)).join("\n");
  } else if (from >= 0) {
    const pad = indentOf(lines[from]);
    next = lines.toSpliced((scanned[from] as Declared).end + 1, 0, ...text.map((t) => pad + t)).join("\n");
  } else next = append(source, text.join("\n"));
  return { source: place.from ? connect(next, place.from, id) : next, id };
}

/** Add an empty group, or one around a node. */
export function addGroup(source: string, node?: string): { source: string; id: string } {
  const id = freeId(ids(scan(source)), "New group");
  const next = append(source, `group ${id} "New group" {\n}`);
  return { source: node ? moveNode(next, node, id) : next, id };
}

export function connect(source: string, from: string, to: string): string {
  return append(source, `${from} -> ${to}`);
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
    const text = l.kind === "edge" ? writeEdge(l.ids.map((x) => (x === id ? next : x)), l.arrows, l.label) : write({ ...(l as Declared), id: next });
    lines[i] = indentOf(lines[i]) + text + commentOf(lines[i]);
  });
  return { source: lines.join("\n"), id: next };
}

function writeEdge(chain: string[], arrows: string[], label?: string): string {
  const text = chain.map((id, i) => (i ? `${arrows[i - 1]} ${id}` : id)).join(" ");
  if (!label) return text;
  return `${text} : ${/#/.test(label) ? `"${label}"` : label}`;
}

/** Drop connections from a chain; what remains stays in as few chains as possible. */
function cut(l: Extract<Line, { kind: "edge" }>, gone: (index: number) => boolean): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i <= l.arrows.length; i++) {
    if (i < l.arrows.length && !gone(i)) continue;
    if (i > start) out.push(writeEdge(l.ids.slice(start, i + 1), l.arrows.slice(start, i), l.label));
    start = i + 1;
  }
  return out;
}

/** Declare the nodes that were only named in a connection that is now gone. */
function keepNodes(before: string, after: string, except?: string): string {
  const left = ids(scan(after));
  const lost = [...ids(scan(before))].filter((id) => id !== except && !left.has(id));
  return lost.reduce(append, after);
}

function withoutEdges(source: string, id: string): string {
  const scanned = scan(source);
  const next = source
    .split("\n")
    .flatMap((raw, i) => {
      const l = scanned[i];
      if (l.kind !== "edge" || !l.ids.includes(id)) return [raw];
      const kept = cut(l, (k) => l.ids[k] === id || l.ids[k + 1] === id);
      return kept.map((t, k) => indentOf(raw) + t + (k === 0 ? commentOf(raw) : ""));
    })
    .join("\n");
  return keepNodes(source, next, id);
}

/** Remove a node and its connections. */
export function removeNode(source: string, id: string): string {
  const next = withoutEdges(source, id);
  const scanned = scan(next);
  const at = find(scanned, id);
  return at < 0 ? next : next.split("\n").toSpliced(at, (scanned[at] as Declared).end - at + 1).join("\n");
}

/** Remove a group but keep what is in it. */
export function ungroup(source: string, id: string): string {
  const next = withoutEdges(source, id);
  const scanned = scan(next);
  const at = find(scanned, id, true);
  if (at < 0) return next;
  const { end } = scanned[at] as Declared;
  return next
    .split("\n")
    .flatMap((raw, i) => (i === at || (i === end && end > at) ? [] : i > at && i < end ? [raw.replace(/^( {2}|\t)/, "")] : [raw]))
    .join("\n");
}

/** Move a node into a group, or out of any with null. */
export function moveNode(source: string, id: string, group: string | null): string {
  let next = source;
  if (find(scan(next), id) < 0) next = append(next, id);
  const scanned = scan(next);
  const at = find(scanned, id);
  const d = scanned[at] as Declared;
  if ((d.parent ?? null) === group) return source;
  const lines = next.split("\n");
  const pad = indentOf(lines[at]).length;
  const block = lines.slice(at, d.end + 1).map((l) => l.slice(Math.min(pad, indentOf(l).length)));
  const rest = lines.toSpliced(at, block.length).join("\n");
  if (group === null) {
    // Above the outermost group it was in, where the other loose nodes usually are.
    let top = d;
    while (top.parent) top = scanned[find(scanned, top.parent, true)] as Declared;
    return rest.split("\n").toSpliced(scanned.indexOf(top), 0, ...block).join("\n");
  }
  const after = scan(rest);
  const target = find(after, group, true);
  if (target < 0) return source;
  const out = rest.split("\n");
  const inner = `${indentOf(out[target])}  `;
  return out.toSpliced((after[target] as Declared).end, 0, ...block.map((l) => inner + l)).join("\n");
}

export interface EdgeLook {
  label?: string;
  arrow?: "->" | "-->" | "<->";
  reverse?: boolean;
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
    const before = at > 0 ? [writeEdge(l.ids.slice(0, at + 1), l.arrows.slice(0, at), l.label)] : [];
    const after = at + 1 < l.arrows.length ? [writeEdge(l.ids.slice(at + 1), l.arrows.slice(at + 1), l.label)] : [];
    const pair = l.ids.slice(at, at + 2);
    if (look?.reverse) pair.reverse();
    const own = look ? [writeEdge(pair, [look.arrow ?? l.arrows[at]], look.label === undefined ? l.label : clean(look.label) || undefined)] : [];
    const text = [...before, ...own, ...after];
    const next = lines.toSpliced(i, 1, ...text.map((t, k) => indentOf(lines[i]) + t + (k === 0 ? commentOf(lines[i]) : ""))).join("\n");
    return keepNodes(source, next);
  }
  return source;
}

/** Set the `direction` line, adding one after the header if there is none. */
export function setDirection(source: string, direction: "right" | "down"): string {
  const lines = source.split("\n");
  const at = lines.findIndex((l) => /^\s*direction\s+\S/.test(l) && !l.includes("->"));
  if (at >= 0) lines[at] = `direction ${direction}`;
  else {
    const header = lines.findLastIndex((l) => /^\s*(diagram|title)\s/.test(l));
    lines.splice(header + 1, 0, `direction ${direction}`);
  }
  return lines.join("\n");
}
