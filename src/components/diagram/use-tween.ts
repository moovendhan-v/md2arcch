import { useCallback, useEffect, useRef, useState } from "react";
import type { Box, Scene } from "@/domain/layout/types";

export const DURATION = 240;
export const ease = (t: number) => 1 - (1 - t) ** 3;
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function blend(from: Scene, to: Scene, t: number): Scene {
  const place = <T extends Box & { id: string }>(list: T[], old: (Box & { id: string })[]) => {
    const was = new Map(old.map((o) => [o.id, o]));
    return list.map((n) => {
      const o = was.get(n.id);
      return o ? { ...n, x: mix(o.x, n.x, t), y: mix(o.y, n.y, t), width: mix(o.width, n.width, t), height: mix(o.height, n.height, t) } : n;
    });
  };
  const edges = new Map(from.edges.map((e) => [`${e.from} ${e.to}`, e]));
  return {
    ...to,
    nodes: place(to.nodes, from.nodes),
    groups: place(to.groups, from.groups),
    edges: to.edges.map((e) => {
      const o = edges.get(`${e.from} ${e.to}`);
      // A route with other corners cannot be blended; it is drawn where it will be.
      if (!o || o.points.length !== e.points.length) return e;
      return {
        ...e,
        points: e.points.map((p, i) => ({ x: mix(o.points[i].x, p.x, t), y: mix(o.points[i].y, p.y, t) })),
        labelAt: e.labelAt && o.labelAt ? { x: mix(o.labelAt.x, e.labelAt.x, t), y: mix(o.labelAt.y, e.labelAt.y, t) } : e.labelAt,
      };
    }),
  };
}

/** The scene on its way from the last layout to this one, so nodes glide instead of jumping. `put` changes where it starts from. */
export function useTween(target: Scene): [Scene, put: (change: (now: Scene) => Scene) => void] {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = calm() ? 1 : Math.min(1, (now - start) / DURATION);
      current.current = t < 1 ? blend(from, target, ease(t)) : target;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const put = useCallback((change: (now: Scene) => Scene) => setShown((current.current = change(current.current))), []);
  return [shown, put];
}
