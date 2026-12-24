import type { DiagramNode } from "@/domain/dsl/types";
import { CLOUD } from "@/domain/icons/registry";

/** Vendor icons carry detail, so they are drawn larger than the line icons. */
export const iconSize = (name: string) => (CLOUD[name] ? 30 : 20);

/** Text width estimate; keeps layout usable outside a browser. */
export const textWidth = (s: string, size = 13) => Math.ceil(s.length * size * 0.58);

export const ROW = 22;
export const HEADER = 34;

export function nodeSize(n: DiagramNode): { width: number; height: number } {
  if (n.fields) {
    const rows = n.fields.map((f) => textWidth(`${f.name}   ${f.type} ${f.flags.join(" ")}`, 12));
    return { width: Math.max(180, textWidth(n.label) + 48, ...rows.map((w) => w + 32)), height: HEADER + Math.max(1, n.fields.length) * ROW + 6 };
  }
  const width = Math.max(132, textWidth(n.label) + (n.icon ? iconSize(n.icon) + 48 : 36));
  if (n.shape === "diamond") return { width: Math.max(150, textWidth(n.label) + 80), height: 80 };
  if (n.shape === "cylinder") return { width, height: 64 };
  return { width, height: 52 };
}
