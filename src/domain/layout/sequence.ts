import type { Diagram } from "@/domain/dsl/types";
import { edgeLabel, nodeSize } from "./size";
import type { Scene } from "./types";

/** Participants across the top, one row per message, in source order. */
export function layoutSequence(d: Diagram): Scene {
  const PAD = 24;
  const STEP = 48;
  const widest = Math.max(0, ...d.edges.map((e) => edgeLabel(e).width));
  const sizes = d.nodes.map(nodeSize);
  const gap = Math.max(48, widest + 20 - Math.min(...sizes.map((s) => s.width), 132));
  const top = Math.max(52, ...sizes.map((s) => s.height));

  let x = PAD;
  const nodes = d.nodes.map((n, i) => {
    const box = { ...n, x, y: PAD, width: sizes[i].width, height: top };
    x += box.width + gap;
    return box;
  });
  const center = new Map(nodes.map((n) => [n.id, n.x + n.width / 2]));
  const first = PAD + top + 40;
  const bottom = first + d.edges.length * STEP;

  const edges = d.edges.flatMap((e, i) => {
    const a = center.get(e.from);
    const b = center.get(e.to);
    if (a === undefined || b === undefined) return [];
    const y = first + i * STEP;
    const self = a === b;
    const points = self
      ? [{ x: a, y: y - 12 }, { x: a + 36, y: y - 12 }, { x: a + 36, y: y + 8 }, { x: a, y: y + 8 }]
      : [{ x: a, y }, { x: b, y }];
    const { width } = edgeLabel(e);
    const labelAt = width ? { x: self ? a + 38 + width / 2 : (a + b) / 2, y: self ? y : y - 11 } : undefined;
    return [{ ...e, points, labelAt }];
  });

  const right = Math.max(x - gap, ...edges.map((e) => (e.labelAt ? e.labelAt.x + edgeLabel(e).width / 2 : 0)));
  return {
    x: 0,
    y: 0,
    width: right + PAD,
    height: bottom + PAD,
    nodes,
    groups: [],
    edges,
    lifelines: nodes.map((n) => ({ x: n.x + n.width / 2, y1: n.y + n.height, y2: bottom })),
  };
}
