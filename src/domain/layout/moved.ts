import type { Diagram } from "@/domain/dsl/types";
import { STEP } from "./bend";
import { reroute, runsThrough } from "./route";
import { groupHeader } from "./size";
import type { Box, Point, Scene } from "./types";

const EDGE = 24;
const HEAD = 52;
/** What is put beside something else keeps this much room. */
const GAP = 12;

const isPinned = (e: Diagram["edges"][number]) => !!(e.fromAt || e.toAt);
export const hasMoves = (d: Pick<Diagram, "nodes" | "groups">) => [...d.nodes, ...d.groups].some((x) => x.move);
/** Whether anything was moved by hand, a line too. */
export const isMoved = (d: Diagram) => hasMoves(d) || d.edges.some((e) => e.path);

/** The drawing with everything where it was put by hand. Boundaries grow and shrink with what is in them. */
export function applyMoves(base: Scene, d: Diagram): Scene {
  if (!hasMoves(d) && !d.edges.some(isPinned)) return base;
  const scene: Scene = { ...base, nodes: base.nodes.map((n) => ({ ...n })), groups: base.groups.map((g) => ({ ...g })), edges: base.edges.map((e, i) => ({ ...e, fromAt: d.edges[i]?.fromAt, toAt: d.edges[i]?.toAt, path: d.edges[i]?.path })) };
  const nodes = new Map(scene.nodes.map((n) => [n.id, n]));
  const groups = new Map(scene.groups.map((g) => [g.id, g]));
  /** How far each thing went; null once its size changed too. */
  const went = new Map<string, Point | null>();

  const visit = (parent: string | undefined, dx: number, dy: number): boolean => {
    let changed = false;
    for (const n of d.nodes) {
      const at = n.parent === parent ? nodes.get(n.id) : undefined;
      if (!at) continue;
      const by = { x: dx + (n.move?.[0] ?? 0) * STEP, y: dy + (n.move?.[1] ?? 0) * STEP };
      at.x += by.x;
      at.y += by.y;
      went.set(n.id, by);
      changed ||= !!n.move;
    }
    for (const g of d.groups) {
      const at = g.parent === parent ? groups.get(g.id) : undefined;
      if (!at) continue;
      const by = { x: dx + (g.move?.[0] ?? 0) * STEP, y: dy + (g.move?.[1] ?? 0) * STEP };
      const inner = visit(g.id, by.x, by.y);
      at.x += by.x;
      at.y += by.y;
      went.set(g.id, by);
      if (inner) {
        const own = [...d.nodes.filter((n) => n.parent === g.id).map((n) => nodes.get(n.id)!), ...d.groups.filter((c) => c.parent === g.id).map((c) => groups.get(c.id)!)];
        const next = around(own, groupHeader(g) + 20);
        if (next.x !== at.x || next.y !== at.y || next.width !== at.width || next.height !== at.height) went.set(g.id, null);
        Object.assign(at, next);
      }
      changed ||= inner || !!g.move;
    }
    return changed;
  };
  visit(undefined, 0, 0);

  // Between the name of a group and what a connection reaches from above there must be room.
  const under = new Set(d.edges.flatMap((e) => [...(e.fromAt?.startsWith("top") ? [e.from] : []), ...(e.toAt?.startsWith("top") ? [e.to] : [])]));
  const raise = (parent: string | undefined) => {
    for (const g of d.groups.filter((x) => x.parent === parent)) {
      raise(g.id);
      const box = groups.get(g.id);
      const own = [...d.nodes, ...d.groups].filter((x) => x.parent === g.id);
      const y = Math.min(...own.map((x) => (nodes.get(x.id) ?? groups.get(x.id)!).y - HEAD - (under.has(x.id) ? 20 : 0)));
      if (!box || y >= box.y) continue;
      box.height += box.y - y;
      box.y = y;
      went.set(g.id, null);
    }
  };
  if (under.size) raise(undefined);

  const moved = [...scene.nodes].filter((n) => {
    const by = went.get(n.id);
    return by && (by.x || by.y);
  });
  const again: number[] = [];
  scene.edges.forEach((e, i) => {
    const [a, b] = [went.get(e.from), went.get(e.to)];
    if (isPinned(e) || !a || !b || a.x !== b.x || a.y !== b.y) return void again.push(i);
    const by = (p: Point) => ({ x: p.x + a.x, y: p.y + a.y });
    e.points = e.points.map(by);
    e.labelAt &&= by(e.labelAt);
    // Something may now stand in its way.
    const rest = a.x || a.y ? scene.nodes : moved;
    if (rest.some((n) => n.id !== e.from && n.id !== e.to && runsThrough(e.points, n))) again.push(i);
  });
  reroute(scene, again, d.direction);
  return frame(scene);
}

function around(inside: Box[], header: number): Box {
  const x = Math.min(...inside.map((r) => r.x)) - EDGE;
  const y = Math.min(...inside.map((r) => r.y)) - HEAD;
  return {
    x,
    y,
    width: Math.max(Math.max(...inside.map((r) => r.x + r.width)) + EDGE - x, header, 140),
    height: Math.max(...inside.map((r) => r.y + r.height)) + EDGE - y,
  };
}

/** The same margin on every side, however far things were moved. */
function frame(s: Scene): Scene {
  const boxes: Box[] = [...s.nodes, ...s.groups, ...s.edges.flatMap((e) => e.points.map((p) => ({ ...p, width: 0, height: 0 })))];
  const x = Math.min(...boxes.map((b) => b.x)) - EDGE;
  const y = Math.min(...boxes.map((b) => b.y)) - EDGE;
  return { ...s, x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) + EDGE - x, height: Math.max(...boxes.map((b) => b.y + b.height)) + EDGE - y };
}

/** The steps nearest to this distance at which something covers nothing beside it. */
export function freeSteps(s: Scene, id: string, dx: number, dy: number): [number, number] {
  const all = [...s.nodes, ...s.groups];
  const own = all.find((x) => x.id === id);
  const want: [number, number] = [Math.round(dx / STEP), Math.round(dy / STEP)];
  if (!own) return want;
  const others = all.filter((x) => x.id !== id && x.parent === own.parent);
  const free = (x: number, y: number) => {
    const [l, t] = [own.x + x * STEP, own.y + y * STEP];
    return others.every((o) => l >= o.x + o.width + GAP || l + own.width + GAP <= o.x || t >= o.y + o.height + GAP || t + own.height + GAP <= o.y);
  };
  let best = want;
  let far = Infinity;
  for (let x = -60; x <= 60; x++)
    for (let y = -60; y <= 60; y++) {
      const away = x * x + y * y;
      if (away < far && free(want[0] + x, want[1] + y)) [best, far] = [[want[0] + x, want[1] + y], away];
    }
  return best;
}
