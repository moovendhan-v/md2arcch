import { ANCHORS, KINDS, SHAPES, type Anchor, type Diagram, type DiagramKind, type DiagramNode, type Direction, type Move, type ParseResult, type Problem, type Shape, type Traffic } from "./types";

const ID = String.raw`[A-Za-z_][\w.-]*?`;
export const ARROWS = ["<->", "-->", "->"] as const;
export const ARROW_SPLIT = /\s*(<->|-->|->)\s*/;

/** Cut a `#` comment, ignoring `#` inside quotes or a colour value such as `#0ea5e9`. */
export function stripComment(line: string): string {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (!quoted && line[i] === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
      if (!/^#[0-9a-fA-F]{3,8}\b/.test(line.slice(i))) return line.slice(0, i);
    }
  }
  return line;
}

export const STEP = /^\d{1,3}[a-z]?$/;

/** The number in front of a connection: `3a. api -> db`. */
export function takeStep(line: string): { step?: string; rest: string } {
  const m = /^(\d{1,3}[a-z]?)[.)]\s+/i.exec(line);
  return m ? { step: m[1].toLowerCase(), rest: line.slice(m[0].length) } : { rest: line };
}

/** What is said about a connection at its end. In a chain, `fromAt` is about its first name and `toAt` about its last. */
export interface EdgeStyle {
  color?: string;
  fromAt?: Anchor;
  toAt?: Anchor;
  /** Only when the line holds one connection. */
  path?: number[];
}
const EDGE_STYLE = /\s*\[((?:\s*(?:color|from|to|path)\s*:\s*[#\w+-]+\s*,?)+)\]$/;
/** `+5-12+20`: how far each piece of a line is from where it starts, or ends. */
const readPath = (text = "") => (/^(?:[+-]\d{1,3}){1,16}$/.test(text) ? text.match(/[+-]\d+/g)!.map(Number) : undefined);
/** `api -> db : SQL [color: #16a34a, from: right, to: top-left, path: +5]`. */
export function takeStyle(line: string): { style: EdgeStyle; rest: string; bad?: string } {
  const m = EDGE_STYLE.exec(line);
  if (!m) return { style: {}, rest: line };
  const { color, from, to, path: way } = parseAttrs(m[1]);
  const path = readPath(way);
  const at = (s?: string) => ((ANCHORS as readonly string[]).includes(s ?? "") ? (s as Anchor) : undefined);
  // Anything else in brackets is a part of the label.
  if (color && !/^#[0-9a-fA-F]{3,8}$/.test(color)) return { style: {}, rest: line };
  const [fromAt, toAt] = [at(from), at(to)];
  return { style: { ...(color && { color }), ...(fromAt && { fromAt }), ...(toAt && { toAt }), ...(path && { path }) }, rest: line.slice(0, m.index), bad: from && !fromAt ? from : to && !toAt ? to : undefined };
}
export function writeStyle({ color, fromAt, toAt, path }: EdgeStyle): string {
  const all = [color && `color: ${color}`, fromAt && `from: ${fromAt}`, toAt && `to: ${toAt}`, path?.length && fromAt && toAt && `path: ${path.map(signed).join("")}`].filter(Boolean);
  return all.length ? ` [${all.join(", ")}]` : "";
}

/** `"Lambda | Create order"` is a name with small text under it. */
export function splitLabel(text: string): { label: string; note?: string } {
  const [label, ...rest] = text.split("|").map((s) => s.trim());
  const note = rest.filter(Boolean).join("\n");
  return label && note ? { label, note } : { label: label || text };
}
/** The name and the small text as they are written. */
export const fullLabel = (n: { label: string; note?: string }) => [n.label, ...(n.note?.split("\n") ?? [])].join(" | ");

/** Along a chain each connection is the next step: 3a, then 4a. */
export const stepAfter = (step: string | undefined, by = 1) => step?.replace(/\d+/, (n) => String(Number(n) + by));

function parseAttrs(raw: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (raw ?? "").split(",")) {
    const i = part.indexOf(":");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/** `+10-4`: ten steps to the right and four up. */
export function readMove(text: string | undefined): Move | undefined {
  const m = /^([+-]\d{1,3})([+-]\d{1,3})$/.exec(text ?? "");
  return m ? [Number(m[1]), Number(m[2])] : undefined;
}
/** `50/s`, `3000/min` or `50`: a number for each second. */
function readRate(text: string): number | undefined {
  const m = /^(\d{1,9}(?:\.\d+)?)(k)?\s*(?:(?:requests?|req|messages?|msg)?\s*(?:\/|per)\s*(s|sec|second|min|minute|h|hour))?$/i.exec(text);
  const n = m && (Number(m[1]) * (m[2] ? 1000 : 1)) / (/^m/i.test(m[3] ?? "") ? 60 : /^h/i.test(m[3] ?? "") ? 3600 : 1);
  return n || undefined;
}
function readTraffic(attrs: Record<string, string>, report: (message: string) => void): { traffic?: Traffic } {
  const traffic: Traffic = {};
  for (const key of ["sends", "handles", "limit"] as const) {
    if (attrs[key] === undefined) continue;
    const rate = readRate(attrs[key]);
    if (rate) traffic[key] = rate;
    else report(`"${key}: ${attrs[key]}" is not a number of requests. Write it like ${key}: 50/s.`);
  }
  if (attrs.scale !== undefined) {
    const m = /^(\d{1,4})(?:\s*(?:-|\.\.|to)\s*(\d{1,4}))?$/.exec(attrs.scale);
    const [min, max] = [Number(m?.[1]), Number(m?.[2] ?? m?.[1])];
    if (m && min >= 1 && max >= min && max <= 1000) traffic.scale = [min, max];
    else report(`"scale: ${attrs.scale}" is not a number of copies. Write it like scale: 1-10.`);
  }
  if (attrs.size) traffic.size = attrs.size;
  return Object.keys(traffic).length ? { traffic } : {};
}
export const writeTraffic = (t: Traffic = {}) =>
  [t.sends && `sends: ${+t.sends.toFixed(3)}/s`, t.handles && `handles: ${+t.handles.toFixed(3)}/s`, t.scale && `scale: ${t.scale[0] === t.scale[1] ? t.scale[0] : t.scale.join("-")}`, t.limit && `limit: ${+t.limit.toFixed(3)}/s`, t.size && `size: ${t.size}`].filter(Boolean);
const signed = (n: number) => (n < 0 ? String(n) : `+${n}`);
export const writeMove = ([x, y]: Move) => signed(x) + signed(y);

export const DECL = new RegExp(String.raw`^(${ID})(?:\s+"([^"]*)")?(?:\s*\[([^\]]*)\])?\s*(\{)?$`);

/** Text to diagram model. Never throws: bad lines are reported and skipped. */
export function parse(source: string): ParseResult {
  const diagram: Diagram = { kind: "architecture", direction: "right", nodes: [], groups: [], edges: [] };
  const problems: Problem[] = [];
  const nodes = new Map<string, DiagramNode>();
  const moveOf = (attrs: Record<string, string>, report: (message: string) => void) => {
    const move = readMove(attrs.move);
    if (attrs.move !== undefined && !move) report(`Move "${attrs.move}" is not a distance. Write it like +10-4: 10 right and 4 up.`);
    return move && { move };
  };
  /** Nodes that only appeared in an edge so far; a later declaration may still place them. */
  const implicit = new Set<string>();
  const groupIds = new Set<string>();
  const stack: string[] = [];
  let entity: DiagramNode | null = null;

  let current = 0;
  const ensure = (id: string): DiagramNode => {
    let n = nodes.get(id);
    if (!n) {
      n = { id, label: id, shape: "box", line: current };
      nodes.set(id, n);
      implicit.add(id);
    }
    return n;
  };

  source.split("\n").forEach((raw, index) => {
    current = index + 1;
    const line = stripComment(raw).trim();
    const report = (message: string) => problems.push({ line: index + 1, message });
    if (!line) return;

    if (entity) {
      if (line === "}") {
        entity = null;
        return;
      }
      const [name, type = "", ...flags] = line.split(/\s+/);
      entity.fields!.push({ name, type, flags });
      return;
    }

    if (line === "}") {
      if (!stack.pop()) report("Unmatched }");
      return;
    }

    const directive = /^(diagram|title|direction)\s+(.+)$/.exec(line);
    if (directive && !ARROWS.some((a) => line.includes(a))) {
      const [, key, value] = directive;
      if (key === "title") diagram.title = value.replace(/^"|"$/g, "");
      else if (key === "diagram") {
        if ((KINDS as readonly string[]).includes(value)) diagram.kind = value as DiagramKind;
        else report(`Unknown diagram type "${value}". Use ${KINDS.join(", ")}.`);
      } else if (value === "right" || value === "down") diagram.direction = value as Direction;
      else report('Direction must be "right" or "down"');
      return;
    }

    const block = /^(group|entity)\s+(.+)$/.exec(line);
    if (block && !ARROW_SPLIT.test(block[2])) {
      const m = DECL.exec(block[2]);
      if (!m || !m[4]) return report(`Expected: ${block[1]} id "Label" {`);
      const [, id, label, attrText] = m;
      const attrs = parseAttrs(attrText);
      if (block[1] === "group") {
        if (groupIds.has(id) || (nodes.has(id) && !implicit.has(id))) return report(`"${id}" is already used`);
        nodes.delete(id);
        implicit.delete(id);
        groupIds.add(id);
        diagram.groups.push({ id, line: current, label: label ?? id, icon: attrs.icon, color: attrs.color, parent: stack.at(-1), ...moveOf(attrs, report) });
        stack.push(id);
      } else {
        if (groupIds.has(id)) return report(`"${id}" is already a group`);
        const n = ensure(id);
        implicit.delete(id);
        Object.assign(n, { line: current, label: label ?? id, icon: attrs.icon, color: attrs.color, parent: stack.at(-1), fields: n.fields ?? [], ...moveOf(attrs, report) });
        entity = n;
      }
      return;
    }

    if (ARROW_SPLIT.test(line.replace(/"[^"]*"/g, '""'))) {
      const { step, rest: numbered } = takeStep(line);
      const { style: { color, fromAt, toAt, path }, rest, bad } = takeStyle(numbered);
      if (bad) report(`Unknown side "${bad}". Use right, left, top or bottom, or a place on it such as top-left.`);
      const colon = rest.indexOf(":");
      const chain = colon < 0 ? rest : rest.slice(0, colon);
      const label = colon < 0 ? undefined : rest.slice(colon + 1).trim().replace(/^"|"$/g, "") || undefined;
      const parts = chain.trim().split(ARROW_SPLIT);
      const ids = parts.filter((_, i) => i % 2 === 0);
      if (ids.length < 2 || ids.some((id) => !new RegExp(`^${ID}$`).test(id))) return report("Expected: from -> to : label");
      for (const id of ids) if (!groupIds.has(id)) ensure(id);
      for (let i = 0; i + 1 < ids.length; i++) {
        const arrow = parts[i * 2 + 1];
        diagram.edges.push({ from: ids[i], to: ids[i + 1], label, dashed: arrow === "-->", both: arrow === "<->", ...(step && { step: stepAfter(step, i) }), ...(color && { color }), ...(i === 0 && fromAt && { fromAt }), ...(i + 2 === ids.length && toAt && { toAt }), ...(ids.length === 2 && fromAt && toAt && path && { path }) });
      }
      return;
    }

    const m = DECL.exec(line);
    if (!m || m[4]) return report("Could not read this line");
    const [, id, label, attrText] = m;
    if (groupIds.has(id)) return report(`"${id}" is already a group`);
    const attrs = parseAttrs(attrText);
    if (attrs.shape && !(SHAPES as readonly string[]).includes(attrs.shape)) report(`Unknown shape "${attrs.shape}". Use ${SHAPES.join(", ")}.`);
    const n = ensure(id);
    implicit.delete(id);
    n.line = current;
    if (label !== undefined) Object.assign(n, { note: undefined }, splitLabel(label));
    n.icon = attrs.icon ?? n.icon;
    n.color = attrs.color ?? n.color;
    Object.assign(n, moveOf(attrs, report), readTraffic(attrs, report));
    if ((SHAPES as readonly string[]).includes(attrs.shape)) n.shape = attrs.shape as Shape;
    n.parent = stack.at(-1) ?? n.parent;
  });

  if (stack.length || entity) problems.push({ line: source.split("\n").length, message: "Missing closing }" });
  // An edge may name a group before the group is declared.
  diagram.nodes = [...nodes.values()].filter((n) => !groupIds.has(n.id));
  return { diagram, problems };
}
