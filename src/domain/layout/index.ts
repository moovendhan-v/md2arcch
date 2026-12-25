import type { Diagram } from "@/domain/dsl/types";
import { layoutGraph } from "./graph";
import { layoutSequence } from "./sequence";
import { textWidth } from "./size";
import type { Scene } from "./types";

export type { Scene } from "./types";

const TITLE = 40;

export async function layout(d: Diagram): Promise<Scene> {
  const scene = d.kind === "sequence" ? layoutSequence(d) : await layoutGraph(d);
  if (!d.title || (!scene.nodes.length && !scene.groups.length)) return scene;
  // Make room for the title above the drawing.
  const down = <T extends { y: number }>(p: T): T => ({ ...p, y: p.y + TITLE });
  return {
    width: Math.max(scene.width, textWidth(d.title, 18) + 48),
    height: scene.height + TITLE,
    title: { text: d.title, x: 24, y: 40 },
    nodes: scene.nodes.map(down),
    groups: scene.groups.map(down),
    edges: scene.edges.map((e) => ({ ...e, points: e.points.map(down), labelAt: e.labelAt && down(e.labelAt) })),
    lifelines: scene.lifelines.map((l) => ({ ...l, y1: l.y1 + TITLE, y2: l.y2 + TITLE })),
  };
}
