import type { Point } from "./types";

/**
 * The way of a connection whose line was moved by hand. It goes at right angles, and the pieces
 * between its first and its last are kept as steps: `+5-12+20`. The first half of them is counted
 * from where it starts and the rest from where it ends, so it stretches when either is moved.
 */

/** How far one step is, here and in `move: +1-2`. */
export const STEP = 8;
/** What stays straight at an end, so the line does not run along the thing. */
const STUB = 16;
/** Two pieces this close to one line become one. */
const SNAP = 7;

/** Where a connection joins something. `out`: the way it leaves, to the right, down, left or up. */
export type End = Point & { out: number };

const X = [1, 0, -1, 0];
const Y = [0, 1, 0, -1];
/** What a level piece is moved along is its y. */
const across = (level: boolean) => (level ? "y" : "x");
const isLevel = (a: Point, b: Point) => Math.abs(a.y - b.y) < 0.01;

/** Whether all pieces are at right angles; only such a line can be moved. */
export const canBend = (points: Point[]) => points.length > 1 && points.slice(1).every((b, i) => Math.abs(b.x - points[i].x) < 0.01 !== Math.abs(b.y - points[i].y) < 0.01);

/** Without points on top of each other or in the middle of a piece. */
function simple(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    if (out.length && Math.hypot(p.x - out[out.length - 1].x, p.y - out[out.length - 1].y) < 0.01) continue;
    const [a, b] = out.slice(-2);
    if (b && isLevel(a, b) === isLevel(b, p) && (isLevel(b, p) || Math.abs(b.x - p.x) < 0.01)) out.pop();
    out.push(p);
  }
  return out;
}

/** The line through these steps, or null when it does not fit between its ends. */
export function follow(from: End, to: End, path: number[]): Point[] | null {
  const level = (i: number) => (from.out + i) % 2 === 0;
  const last = path.length + 1;
  if (level(last) !== (to.out % 2 === 0)) return null;
  const half = Math.ceil(path.length / 2);
  const at = (i: number) => {
    const side = across(level(i));
    if (i === 0) return from[side];
    if (i === last) return to[side];
    return (i <= half ? from : to)[side] + path[i - 1] * STEP;
  };
  const points: Point[] = [{ x: from.x, y: from.y }];
  for (let i = 1; i <= last; i++) points.push(level(i) ? { x: at(i - 1), y: at(i) } : { x: at(i), y: at(i - 1) });
  points.push({ x: to.x, y: to.y });
  // One straight line has to meet the other end.
  if (last === 1 && level(0) === level(1)) return null;
  const leaves = (a: Point, b: Point, out: number) => (b.x - a.x) * X[out] + (b.y - a.y) * Y[out] > 3;
  if (!leaves(points[0], points[1], from.out) || !leaves(points[last + 1], points[last], to.out)) return null;
  return simple(points);
}

/** The steps of a line that already is where it should be. */
export function stepsOf(points: Point[]): number[] {
  const inner = points.length - 3;
  const half = Math.ceil(inner / 2);
  const [first, last] = [points[0], points[points.length - 1]];
  return Array.from({ length: Math.max(0, inner) }, (_, k) => {
    const side = across(isLevel(points[k + 1], points[k + 2]));
    return Math.round((points[k + 1][side] - (k < half ? first : last)[side]) / STEP);
  });
}

/** The piece that moves when this one is taken: an end too short for a corner of its own leaves it to the next. */
export function heldPiece(points: Point[], piece: number): number {
  const last = points.length - 2;
  const short = (i: number) => Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y) < 24;
  if (last < 1 || !short(piece)) return piece;
  return piece === 0 ? 1 : piece === last ? last - 1 : piece;
}

/** The line with one of its pieces moved sideways; its neighbours stretch with it. */
export function bend(points: Point[], piece: number, by: Point): Point[] {
  const list = points.map((p) => ({ ...p }));
  let i = heldPiece(points, piece);
  const stub = (a: Point, b: Point): Point => {
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const t = Math.min(STUB, far / 3) / far;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  // An end stays where it is, so the piece on it gets a corner first.
  if (i === points.length - 2) {
    const q = stub(list[i + 1], list[i]);
    list.splice(i + 1, 0, q, { ...q });
  }
  if (i === 0) {
    const q = stub(list[0], list[1]);
    list.splice(1, 0, q, { ...q });
    i = 2;
  }
  const side = across(isLevel(list[i], list[i + 1]));
  let to = list[i][side] + by[side];
  for (const near of [i - 2, i + 2]) if (list[near] && list[near + 1] && Math.abs(list[near][side] - to) < SNAP) to = list[near][side];
  // Never back over the thing it comes from.
  for (const [end, next] of [[0, 1], [list.length - 1, list.length - 2]]) {
    if (next !== i && next !== i + 1) continue;
    const out = Math.sign(points[end ? points.length - 2 : 1][side] - list[end][side]);
    if (out && (to - list[end][side]) * out < STEP) to = list[end][side] + out * STEP;
  }
  list[i][side] = list[i + 1][side] = to;
  return simple(list);
}

/** The piece of a line a point is nearest to. */
export function pieceAt(points: Point[], p: Point): number {
  let best = 0;
  let least = Infinity;
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const far = Math.hypot(p.x - Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), p.x)), p.y - Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), p.y)));
    if (far < least) [best, least] = [i, far];
  });
  return heldPiece(points, best);
}
