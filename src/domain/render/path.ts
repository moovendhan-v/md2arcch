import type { Point } from "@/domain/layout/types";

/** Polyline with rounded corners. */
export function roundedPath(points: Point[], radius = 8): string {
  if (points.length < 2) return "";
  const toward = (a: Point, b: Point, d: number): Point => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const t = Math.min(d, len / 2) / len;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const a = toward(points[i], points[i - 1], radius);
    const b = toward(points[i], points[i + 1], radius);
    d += ` L ${a.x} ${a.y} Q ${points[i].x} ${points[i].y} ${b.x} ${b.y}`;
  }
  const end = points[points.length - 1];
  return `${d} L ${end.x} ${end.y}`;
}
