import type { Box, Point } from "./types";

/**
 * The layout treats every node as a rectangle. Move an edge end that sits on a
 * diamond's bounding box inwards, along its own direction, until it meets the outline.
 */
export function clipToDiamond(end: Point, next: Point, box: Box): Point {
  const hw = box.width / 2;
  const hh = box.height / 2;
  const cx = box.x + hw;
  const cy = box.y + hh;
  if (Math.abs(end.x - next.x) < 0.5) {
    const reach = hh * Math.max(0, 1 - Math.abs(end.x - cx) / hw);
    return { x: end.x, y: next.y < cy ? cy - reach : cy + reach };
  }
  const reach = hw * Math.max(0, 1 - Math.abs(end.y - cy) / hh);
  return { x: next.x < cx ? cx - reach : cx + reach, y: end.y };
}
