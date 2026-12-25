import type { DiagramEdge, DiagramNode } from "@/domain/dsl/types";
import { isCustom } from "@/domain/icons/custom";
import { CLOUD } from "@/domain/icons/registry";

/** Side of the square an icon sits in, and the gap to the label. */
export const ICON = 32;
export const ICON_GAP = 10;

/** Text width estimate; keeps layout usable outside a browser. */
export const textWidth = (s: string, size = 14) => Math.ceil(s.length * size * 0.56);

export const ROW = 24;
export const HEADER = 44;

/** Cloud services are drawn the way the vendors do: a large icon above the name. */
export const isCard = (n: Pick<DiagramNode, "icon" | "shape" | "fields">) => !!n.icon && (!!CLOUD[n.icon] || isCustom(n.icon)) && n.shape === "box" && !n.fields;
export const CARD_ICON = 44;

export const groupHeader = (g: { label: string; icon?: string }) => textWidth(g.label, 13) + (g.icon ? 26 : 0) + 22;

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
  if (isCard(n)) return { width: Math.max(108, textWidth(n.label, 13) + 24), height: 94 };
  const width = Math.max(104, textWidth(n.label) + (n.icon ? ICON + ICON_GAP + 28 : 40));
  if (n.shape === "diamond") return { width: Math.max(150, textWidth(n.label) + (n.icon ? 130 : 84)), height: 88 };
  if (n.shape === "cylinder") return { width, height: 72 };
  return { width, height: 56 };
}
