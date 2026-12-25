import type { DiagramNode } from "@/domain/dsl/types";

/** Side of the square an icon sits in, and the gap to the label. */
export const ICON = 32;
export const ICON_GAP = 10;

/** Text width estimate; keeps layout usable outside a browser. */
export const textWidth = (s: string, size = 14) => Math.ceil(s.length * size * 0.56);

export const ROW = 24;
export const HEADER = 44;

export function nodeSize(n: DiagramNode): { width: number; height: number } {
  if (n.fields) {
    const rows = n.fields.map((f) => textWidth(`${f.name}    ${f.type} ${f.flags.join(" ")}`, 12.5));
    return { width: Math.max(190, textWidth(n.label) + (n.icon ? 64 : 32), ...rows.map((w) => w + 32)), height: HEADER + Math.max(1, n.fields.length) * ROW + 8 };
  }
  const width = Math.max(104, textWidth(n.label) + (n.icon ? ICON + ICON_GAP + 28 : 40));
  if (n.shape === "diamond") return { width: Math.max(150, textWidth(n.label) + (n.icon ? 130 : 84)), height: 88 };
  if (n.shape === "cylinder") return { width, height: 72 };
  return { width, height: 56 };
}
