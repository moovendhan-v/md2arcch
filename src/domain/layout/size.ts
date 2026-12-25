import type { DiagramEdge, DiagramKind, DiagramNode } from "@/domain/dsl/types";

/** Side of the square an icon sits in, and the gap to the label. */
export const ICON = 32;
export const ICON_GAP = 10;

/** Text width estimate; keeps layout usable outside a browser. */
export const textWidth = (s: string, size = 14) => Math.ceil(s.length * size * 0.56);

export const ROW = 24;
export const HEADER = 44;

/** In an architecture, services are drawn the way the vendors do: a tile with the name beside it. */
export const isCard = (n: Pick<DiagramNode, "icon" | "shape" | "fields">, kind: DiagramKind) => kind === "architecture" && !!n.icon && (n.shape === "box" || n.shape === "cylinder") && !n.fields;
export const TILE = 64;

const NAME = 14;
const NOTE = 12.5;
/** Bold letters are a little wider. */
const boldWidth = (s: string) => Math.ceil(textWidth(s, NAME) * 1.06);

/** Break a text into lines of about this width. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const next = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(next) <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

export interface TextLine {
  text: string;
  size: number;
  bold?: boolean;
  /** From the top of the text to the line it is written on. */
  y: number;
}

/** The name in bold with the small text under it. */
export function textBlock(n: Pick<DiagramNode, "label" | "note">, width = 150): { width: number; height: number; lines: TextLine[] } {
  const lines: TextLine[] = [];
  let y = 0;
  let widest = 0;
  for (const text of wrap(n.label, width, boldWidth)) {
    lines.push({ text, size: NAME, bold: true, y: (y += 18) - 4 });
    widest = Math.max(widest, boldWidth(text));
  }
  for (const line of n.note?.split("\n") ?? []) {
    for (const text of wrap(line, width + 30, (s) => textWidth(s, NOTE))) {
      lines.push({ text, size: NOTE, y: (y += 18) - 4 });
      widest = Math.max(widest, textWidth(text, NOTE));
    }
  }
  return { width: widest, height: y, lines };
}

export const groupHeader = (g: { label: string; icon?: string }) => Math.ceil(textWidth(g.label, 14) * 1.06) + (g.icon ? 28 : 0) + 20;

/** Height of the badge with a step's number; its width grows with the text. */
export const BADGE = 20;
export const badgeWidth = (step: string) => Math.max(BADGE, textWidth(step, 11) + 10);

/** What is written on a connection: the number of its step, then the label. */
export function edgeLabel(e: Pick<DiagramEdge, "label" | "step">): { width: number; height: number; badge: number } {
  const badge = e.step ? badgeWidth(e.step) : 0;
  return { badge, width: badge + (e.label ? textWidth(e.label, 12) + 12 : 0), height: e.step ? BADGE + 4 : 20 };
}

export function nodeSize(n: DiagramNode): { width: number; height: number } {
  if (n.fields) {
    const rows = n.fields.map((f) => textWidth(`${f.name}    ${f.type} ${f.flags.join(" ")}`, 12.5));
    return { width: Math.max(190, textWidth(n.label) + (n.icon ? 64 : 32), ...rows.map((w) => w + 32)), height: HEADER + Math.max(1, n.fields.length) * ROW + 8 };
  }
  if (n.shape === "text") {
    const { width, height } = textBlock(n, 260);
    return { width: width + 12, height: height + 8 };
  }
  const { label, note } = n;
  if (note) {
    const own = nodeSize({ ...n, note: undefined });
    const extra = n.icon ? ICON + ICON_GAP + 28 : 40;
    return { width: Math.max(own.width, ...note.split("\n").map((l) => textWidth(l, NOTE) + extra)), height: own.height + 18 * note.split("\n").length };
  }
  const width = Math.max(104, boldWidth(label) + (n.icon ? ICON + ICON_GAP + 28 : 40));
  if (n.shape === "diamond") return { width: Math.max(150, textWidth(n.label) + (n.icon ? 130 : 84)), height: 88 };
  if (n.shape === "cylinder") return { width, height: 72 };
  return { width, height: 56 };
}
