import { ANCHORS, type Anchor, type Direction } from "@/domain/dsl/types";
import { bend, canBend, follow, STEP, stepsOf, type End } from "./bend";
import { edgeLabel, groupHeader, TILE } from "./size";
import type { Box, Point, Scene } from "./types";

/**
 * A new way for a connection whose ends were moved by hand: right angles, around services and
 * their names, with few corners, and not on top of other connections. Connections of one kind
 * that leave or reach the same thing may share their way.
 */

/** Right, down, left, up. */
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
const CLEAR = 16;
const TURN = 40;

interface Port extends Point {
  /** Direction away from the thing. */
  out: number;
  cost: number;
}
type Edge = Scene["edges"][number];

const cross = (a1: number, a2: number, b1: number, b2: number) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

/** Whether a straight piece runs through a box, not only along its edge. */
const through = (a: Point, b: Point, r: Box) =>
  Math.max(a.x, b.x) > r.x + 0.5 && Math.min(a.x, b.x) < r.x + r.width - 0.5 && Math.max(a.y, b.y) > r.y + 0.5 && Math.min(a.y, b.y) < r.y + r.height - 0.5;

export const runsThrough = (points: Point[], r: Box) => points.slice(1).some((p, i) => through(points[i], p, r));

/** What no connection may cross: a tile and its text apart, so that the corners beside a tile stay free. */
function solids(s: Scene): Box[] {
  return s.nodes.flatMap((n): Box[] => {
    if (!n.tile || n.tile.side) return [n];
    return [{ x: n.x + n.tile.x, y: n.y, width: TILE, height: TILE }, { x: n.x, y: n.y + TILE, width: n.width, height: n.height - TILE }];
  });
}

/** Arrows arrive and leave in the direction of the flow, unless that is a long way round. */
const ASIDE = 90;

function ports(s: Scene, id: string, inward: boolean, down: boolean): Port[] {
  const [level, upright] = down ? [ASIDE, 0] : [0, ASIDE];
  const n = s.nodes.find((x) => x.id === id);
  if (n) {
    const cx = n.tile ? n.x + n.tile.x + TILE / 2 : n.x + n.width / 2;
    const cy = n.tile ? n.y + n.tile.y + TILE / 2 : n.y + n.height / 2;
    const left = n.tile ? n.x + n.tile.x : n.x;
    const right = n.tile && !n.tile.side ? left + TILE : n.x + n.width;
    const text = n.tile?.side ? 60 : 0;
    return [
      { x: right, y: cy, out: 0, cost: level + text },
      { x: left, y: cy, out: 2, cost: level },
      { x: cx, y: n.tile?.side ? cy + TILE / 2 : n.y + n.height, out: 1, cost: upright },
      { x: cx, y: n.tile ? cy - TILE / 2 : n.y, out: 3, cost: upright },
    ];
  }
  const g = s.groups.find((x) => x.id === id);
  if (!g) return [];
  const { x, y, width: w, height: h } = g;
  const sides: Port[] = [
    ...[0.5, 0.3, 0.7].flatMap((t, i): Port[] => [{ x: x + w, y: y + h * t, out: 0, cost: level + i * 6 }, { x, y: y + h * t, out: 2, cost: level + i * 6 }]),
    ...[0.5, 0.3, 0.7].flatMap((t, i): Port[] => [{ x: x + w * t, y: y + h, out: 1, cost: upright + i * 6 }, { x: x + w * t, y, out: 3, cost: upright + i * 6 }]),
  ];
  return inward ? sides.map((p) => ({ ...p, out: (p.out + 2) % 4 })) : sides;
}

const SIDES = ["right", "bottom", "left", "top"];

/** Where the dot with this name is. */
export function anchorAt(s: Scene, id: string, at: Anchor): (Point & { out: number }) | null {
  const all = ports(s, id, false, false);
  const [side, to] = at.split("-");
  const out = SIDES.indexOf(side);
  // The first one on a side is the one in its middle.
  const mid = all.find((p) => p.out === out);
  if (!mid) return null;
  const n = s.nodes.find((x) => x.id === id);
  const { x, y, width, height } = n ?? s.groups.find((g) => g.id === id)!;
  const part = !to || n?.shape === "diamond" ? 0 : to === "left" || to === "top" ? -1 : 1;
  const reach = n?.tile ? TILE / 4 : (out % 2 ? width : height) / 4;
  // Beside the name of a group there is no room.
  if (!n) return out % 2 ? { x: x + width / 2 + part * reach, y: mid.y, out } : { x: mid.x, y: y + height / 2 + part * reach, out };
  return out % 2 ? { x: mid.x + part * reach, y: mid.y, out } : { x: mid.x, y: mid.y + part * reach, out };
}
/** All dots of something; a diamond has them only at its corners. */
export const anchorsOf = (s: Scene, id: string): (Point & { at: Anchor })[] =>
  ANCHORS.filter((at) => !at.includes("-") || s.nodes.find((n) => n.id === id)?.shape !== "diamond").flatMap((at) => {
    const p = anchorAt(s, id, at);
    return p ? [{ at, x: p.x, y: p.y }] : [];
  });

const insideOf = (s: Scene) => {
  const parent = new Map([...s.nodes, ...s.groups].map((x) => [x.id, x.parent]));
  const inside = (id: string | undefined, group: string): boolean => !!id && (id === group || inside(parent.get(id), group));
  return inside;
};

/** Where one end of a connection is when it is on this dot. A line to what is in a group leaves inwards. */
function endAt(s: Scene, e: Pick<Edge, "from" | "to">, side: "from" | "to", at: Anchor): End | null {
  const p = anchorAt(s, e[side], at);
  return p && { ...p, out: insideOf(s)(side === "from" ? e.to : e.from, e[side]) ? (p.out + 2) % 4 : p.out };
}

/** What is written about a line that was moved by hand. */
export interface Way {
  fromAt: Anchor;
  toAt: Anchor;
  path: number[] | null;
}

/** One piece of a line moved sideways: where the line then goes, and how that is written. Null when it cannot go there. */
export function bendEdge(s: Scene, e: Edge, piece: number, by: Point): { points: Point[]; way: Way } | null {
  return canBend(e.points) && e.points[piece + 1] ? settle(s, e, bend(e.points, piece, by)) : null;
}

function settle(s: Scene, e: Edge, points: Point[]): { points: Point[]; way: Way } | null {
  const near = (id: string, own: Anchor | undefined, p: Point, next: Point): Anchor => {
    if (own) return own;
    const flat = Math.abs(p.y - next.y) < 0.01;
    const list = anchorsOf(s, id).filter((a) => /^(left|right)/.test(a.at) === flat);
    return list.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a)).at;
  };
  const fromAt = near(e.from, e.fromAt, points[0], points[1]);
  const toAt = near(e.to, e.toAt, points[points.length - 1], points[points.length - 2]);
  const [a, b] = [endAt(s, e, "from", fromAt), endAt(s, e, "to", toAt)];
  if (!a || !b) return null;
  let path = stepsOf(points);
  // Straight, but its ends are not on one line: it needs a corner on the way.
  if (points.length === 2 && !follow(a, b, path)) path = [Math.round((a.out % 2 ? b.y - a.y : b.x - a.x) / 2 / STEP)];
  const line = follow(a, b, path);
  return line && { points: line, way: { fromAt, toAt, path: path.length ? path : null } };
}

const friends = (a: Edge, b: Edge) => a.dashed === b.dashed && a.color === b.color && (a.from === b.from || a.to === b.to);

function find(s: Scene, e: Edge, others: Edge[], down: boolean, pinned = true): Point[] | null {
  const inside = insideOf(s);
  const joints = (id: string, inward: boolean, at?: Anchor): Port[] => {
    const own = at && anchorAt(s, id, at);
    return own ? [{ ...own, out: inward ? (own.out + 2) % 4 : own.out, cost: 0 }] : ports(s, id, inward, down);
  };
  const from = joints(e.from, inside(e.to, e.from), pinned ? e.fromAt : undefined);
  const to = joints(e.to, inside(e.from, e.to), pinned ? e.toAt : undefined);
  if (!from.length || !to.length) return null;

  const walls = solids(s);
  const heads = s.groups.map((g) => ({ x: g.x + 9, y: g.y + 8, width: groupHeader(g), height: 28 }));
  const foreign = s.groups.filter((g) => !inside(e.from, g.id) && !inside(e.to, g.id));
  const lanes = others.flatMap((o) => o.points.slice(1).map((b, i) => ({ a: o.points[i], b, friend: friends(o, e) })));

  // Only the places where a line could turn are looked at.
  const near = [CLEAR, CLEAR + 12];
  const line = (at: "x" | "y", size: "width" | "height") => {
    const all = [...from, ...to].map((p) => p[at]);
    for (const b of [...walls, ...s.groups]) for (const d of near) all.push(b[at] - d, b[at] + b[size] + d);
    const sorted = [...new Set(all.map((v) => Math.round(v * 2) / 2))].sort((a, b) => a - b);
    return sorted.flatMap((v, i) => (i && v - sorted[i - 1] > 48 ? [(v + sorted[i - 1]) / 2, v] : [v]));
  };
  const xs = line("x", "width");
  const ys = line("y", "height");
  const at = (list: number[], v: number) => list.indexOf(Math.round(v * 2) / 2);
  const W = xs.length;
  const state = (x: number, y: number, d: number) => (y * W + x) * 4 + d;

  const cost = (a: Point, b: Point): number => {
    const flat = a.y === b.y;
    const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const len = x2 - x1 + (y2 - y1);
    /** How much of the piece is within `d` of a box. */
    const over = (r: Box, d = 0) => (flat ? (a.y > r.y - d && a.y < r.y + r.height + d ? cross(x1, x2, r.x - d, r.x + r.width + d) : 0) : a.x > r.x - d && a.x < r.x + r.width + d ? cross(y1, y2, r.y - d, r.y + r.height + d) : 0);
    let v = len;
    for (const r of walls) {
      if (through(a, b, r)) return Infinity;
      v += over(r, 9) * 1.5;
    }
    for (const r of heads) v += over(r) * 4;
    for (const r of foreign) v += over(r) * 0.6;
    for (const g of s.groups) {
      const edges = flat ? [g.y, g.y + g.height] : [g.x, g.x + g.width];
      if (edges.some((k) => Math.abs((flat ? a.y : a.x) - k) < 6)) v += 3 * (flat ? cross(x1, x2, g.x, g.x + g.width) : cross(y1, y2, g.y, g.y + g.height));
    }
    for (const { a: p, b: q, friend } of lanes) {
      const level = p.y === q.y;
      if (level === flat) {
        const gap = Math.abs(flat ? p.y - a.y : p.x - a.x);
        if (gap >= 10) continue;
        const shared = flat ? cross(x1, x2, Math.min(p.x, q.x), Math.max(p.x, q.x)) : cross(y1, y2, Math.min(p.y, q.y), Math.max(p.y, q.y));
        // On the line of a friend it costs less; right beside it the two would look like one thick line.
        v += shared * (friend ? (gap < 0.6 ? -0.4 : 2) : gap < 6 ? 12 : 4);
      } else if (!friend && (flat ? p.x > x1 && p.x <= x2 && a.y > Math.min(p.y, q.y) && a.y < Math.max(p.y, q.y) : p.y > y1 && p.y <= y2 && a.x > Math.min(p.x, q.x) && a.x < Math.max(p.x, q.x))) v += 24;
    }
    return Math.max(len * 0.3, v);
  };

  const best = new Map<number, number>();
  const back = new Map<number, number>();
  const start = new Map<number, Port>();
  const goal = new Map<number, Port>();
  for (const p of to) goal.set(state(at(xs, p.x), at(ys, p.y), (p.out + 2) % 4), p);
  const done = new Set<number>();
  const queue = new Heap();
  for (const p of from) {
    const k = state(at(xs, p.x), at(ys, p.y), p.out);
    if (p.cost >= (best.get(k) ?? Infinity)) continue;
    best.set(k, p.cost);
    start.set(k, p);
    queue.push(p.cost, k);
  }
  let end = -1;
  let least = Infinity;
  while (queue.size) {
    const [v, k] = queue.pop();
    if (v >= least) break;
    if (done.has(k)) continue;
    done.add(k);
    const d = k % 4;
    const cell = (k - d) / 4;
    const x = cell % W;
    const y = (cell - x) / W;
    const target = goal.get(k);
    if (target && back.has(k) && v + target.cost < least) [least, end] = [v + target.cost, k];
    const here = { x: xs[x], y: ys[y] };
    for (const t of [0, 1, 3]) {
      // It leaves straight, and does not turn on the spot.
      if (t && !back.has(k)) continue;
      const nd = (d + t) % 4;
      const [nx, ny] = [x + DX[nd], y + DY[nd]];
      if (nx < 0 || ny < 0 || nx >= W || ny >= ys.length) continue;
      const nk = state(nx, ny, nd);
      if (done.has(nk)) continue;
      const nv = v + cost(here, { x: xs[nx], y: ys[ny] }) + (t ? TURN : 0);
      if (nv >= (best.get(nk) ?? Infinity)) continue;
      best.set(nk, nv);
      back.set(nk, k);
      queue.push(nv, nk);
    }
  }
  if (end < 0) return null;
  const raw: Point[] = [];
  let k = end;
  for (;;) {
    const cell = (k - (k % 4)) / 4;
    raw.unshift({ x: xs[cell % W], y: ys[Math.floor(cell / W)] });
    const before = back.get(k);
    if (before === undefined) break;
    k = before;
  }
  return raw.filter((p, i) => i === 0 || i === raw.length - 1 || !((raw[i - 1].x === p.x && p.x === raw[i + 1].x) || (raw[i - 1].y === p.y && p.y === raw[i + 1].y)));
}

class Heap {
  private a: [number, number][] = [];
  get size() {
    return this.a.length;
  }
  push(v: number, k: number) {
    const a = this.a;
    let i = a.push([v, k]) - 1;
    while (i && a[(i - 1) >> 1][0] > a[i][0]) {
      const p = (i - 1) >> 1;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
        if (a[c][0] >= a[i][0]) break;
        [a[c], a[i]] = [a[i], a[c]];
        i = c;
      }
    }
    return top;
  }
}

/** Where the text of a connection covers the least. */
function labelSpot(s: Scene, e: Edge, points: Point[], others: Edge[]): Point {
  const { width, height } = edgeLabel(e);
  const walls = [...solids(s), ...s.groups.map((g) => ({ x: g.x + 9, y: g.y + 8, width: groupHeader(g), height: 28 }))];
  const taken = others.flatMap((o) => (o.labelAt ? [{ at: o.labelAt, ...edgeLabel(o) }] : [])).map((o) => ({ x: o.at.x - o.width / 2, y: o.at.y - o.height / 2, width: o.width, height: o.height }));
  let best = points[0];
  let least = Infinity;
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const flat = a.y === b.y;
    const len = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const c = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const r = { x: c.x - width / 2, y: c.y - height / 2, width, height };
      let v = Math.abs(t - 0.5) * 20 - Math.min(len, 200) / 8 + Math.max(0, (flat ? width : height) + 24 - len);
      for (const w of [...walls, ...taken]) v += (cross(r.x, r.x + width, w.x, w.x + w.width) * cross(r.y, r.y + height, w.y, w.y + w.height)) / 4;
      for (const o of others) if (runsThrough(o.points, r)) v += 40;
      if (v < least) [least, best] = [v, c];
    }
  });
  return best;
}

/** Finds a way for these connections, short ones first. The rest stay as they are. */
export function reroute(s: Scene, which: number[], direction: Direction) {
  const middle = (id: string): Point => {
    const n = s.nodes.find((x) => x.id === id) ?? s.groups.find((x) => x.id === id)!;
    return { x: n.x + n.width / 2, y: n.y + n.height / 2 };
  };
  const far = (e: Edge) => {
    const [a, b] = [middle(e.from), middle(e.to)];
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  };
  const todo = new Set(which);
  const placed = s.edges.filter((_, i) => !todo.has(i));
  for (const i of which.toSorted((a, b) => Number(!!s.edges[b].path) - Number(!!s.edges[a].path) || far(s.edges[a]) - far(s.edges[b]))) {
    const e = s.edges[i];
    const [from, to] = [e.fromAt && endAt(s, e, "from", e.fromAt), e.toAt && endAt(s, e, "to", e.toAt)];
    // As it was drawn by hand, while that still fits between the two.
    const own = e.path && from && to ? follow(from, to, e.path) : null;
    const points = own ?? find(s, e, placed, direction === "down") ?? (e.fromAt || e.toAt ? find(s, e, placed, direction === "down", false) : null);
    // With no way around, a straight line still says what is joined.
    e.points = points ?? [middle(e.from), middle(e.to)];
    if (edgeLabel(e).width) e.labelAt = labelSpot(s, e, e.points, placed);
    placed.push(e);
  }
}
