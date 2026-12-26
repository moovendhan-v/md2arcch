import type { Diagram } from "@/domain/dsl/types";
import { layoutGraph } from "./graph";
import { applyMoves } from "./moved";
import { layoutSequence } from "./sequence";
import { textWidth } from "./size";
import type { Scene } from "./types";

export type { Scene } from "./types";

const TITLE = 52;

/** The last drawings as they were before anything was moved by hand. */
const known = new Map<string, Scene>();
const keyOf = (d: Diagram) => JSON.stringify(d, (k, v) => (k === "move" || k === "fromAt" || k === "toAt" || k === "path" ? undefined : v));

export async function layout(d: Diagram): Promise<Scene> {
  if (d.kind === "sequence") return titled(layoutSequence(d), d);
  const key = keyOf(d);
  const base = known.get(key) ?? (await layoutGraph({ ...d, edges: d.edges.map((e) => ({ ...e, fromAt: undefined, toAt: undefined, path: undefined })) }));
  known.delete(key);
  known.set(key, base);
  if (known.size > 12) known.delete(known.keys().next().value!);
  return titled(applyMoves(base, d), d);
}

/** The drawing at once, when only what was moved by hand is different. */
export function layoutNow(d: Diagram): Scene | null {
  const base = d.kind === "sequence" ? undefined : known.get(keyOf(d));
  return base ? titled(applyMoves(base, d), d) : null;
}

function titled(scene: Scene, d: Diagram): Scene {
  if (!d.title || (!scene.nodes.length && !scene.groups.length)) return scene;
  // Make room for the title above the drawing.
  const down = <T extends { y: number }>(p: T): T => ({ ...p, y: p.y + TITLE });
  return {
    x: scene.x,
    y: scene.y,
    width: Math.max(scene.width, textWidth(d.title, 24) + 48),
    height: scene.height + TITLE,
    title: { text: d.title, x: scene.x + Math.max(scene.width, textWidth(d.title, 24) + 48) / 2, y: scene.y + 46 },
    nodes: scene.nodes.map(down),
    groups: scene.groups.map(down),
    edges: scene.edges.map((e) => ({ ...e, points: e.points.map(down), labelAt: e.labelAt && down(e.labelAt) })),
    lifelines: scene.lifelines.map((l) => ({ ...l, y1: l.y1 + TITLE, y2: l.y2 + TITLE })),
  };
}
