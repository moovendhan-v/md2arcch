import { useCallback, useEffect, useRef, useState } from "react";
import type { Box, Scene } from "@/domain/layout/types";
import { calm, DURATION, ease } from "./use-tween";

export interface View {
  x: number;
  y: number;
  z: number;
}

/** The camera goes to the next place slowly enough to follow it with the eyes. */
const TRAVEL = 900;
const soft = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const clamp = (z: number) => Math.min(3, Math.max(0.1, z));

/** Pan and zoom, with this much `room` above and below. The drawing stays fitted to the canvas until the user moves it. */
export function useView(scene: Scene, room = 60) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, z: 1 });
  const current = useRef(view);
  const frame = useRef(0);
  const moved = useRef(false);
  const target = useRef(scene);
  /** The part it looks at, or null for all of it. */
  const near = useRef<Box | null>(null);

  const set = useCallback((v: View) => {
    current.current = v;
    setView(v);
  }, []);

  const glide = useCallback(
    (to: View, animate: boolean, ms = DURATION, curve = ease) => {
      cancelAnimationFrame(frame.current);
      if (!animate || calm()) return set(to);
      const from = current.current;
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const t = Math.min(1, (now - start) / ms);
        const k = curve(t);
        set({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
        if (t < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [set],
  );

  const fit = useCallback(
    (animate = true) => {
      near.current = null;
      const el = svg.current;
      const { x, y, width, height } = target.current;
      if (!el?.clientWidth || !width) return;
      moved.current = false;
      // Room above for the Add button and proposals, and below for the toolbar.
      const top = room;
      const w = el.clientWidth;
      const h = el.clientHeight - room - top;
      const z = clamp(Math.min(1.25, (w - 16) / width, h / height));
      glide({ z, x: (w - width * z) / 2 - x * z, y: top + (h - height * z) / 2 - y * z }, animate);
    },
    [glide, room],
  );

  /** Go closer to this part, as far as it stays whole and nothing gets larger than it is drawn. Null: back to all of it. */
  const look = useCallback(
    (part: Box | null, animate = true) => {
      const el = svg.current;
      const { x, y, width, height } = target.current;
      if (!el?.clientWidth || !width) return;
      near.current = part;
      moved.current = false;
      const [w, h] = [el.clientWidth, el.clientHeight - room * 2];
      const all = clamp(Math.min(1.25, (w - 16) / width, h / height));
      const b = part ?? { x, y, width, height };
      const z = part ? Math.max(all, Math.min(1.15, (w - 48) / b.width, h / b.height)) : all;
      // The part in the middle, but no empty space beside a drawing that is larger than the canvas.
      const place = (start: number, size: number, middle: number, space: number, edge: number) =>
        size * z <= space - edge * 2 ? (space - size * z) / 2 - start * z : Math.min(edge - start * z, Math.max(space - edge - (start + size) * z, space / 2 - middle * z));
      const to = { z, x: place(x, width, b.x + b.width / 2, w, 24), y: room + place(y, height, b.y + b.height / 2, h, 0) };
      glide(to, animate, TRAVEL, soft);
    },
    [glide, room],
  );

  const pan = useCallback(
    (dx: number, dy: number) => {
      cancelAnimationFrame(frame.current);
      moved.current = true;
      const v = current.current;
      set({ ...v, x: v.x + dx, y: v.y + dy });
    },
    [set],
  );

  const zoom = useCallback(
    (factor: number, at?: { x: number; y: number }) => {
      const el = svg.current;
      if (!el) return;
      cancelAnimationFrame(frame.current);
      moved.current = true;
      const p = at ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
      const v = current.current;
      const z = clamp(v.z * factor);
      set({ z, x: p.x - ((p.x - v.x) * z) / v.z, y: p.y - ((p.y - v.y) * z) / v.z });
    },
    [set],
  );

  /** Move only as far as needed to show this box. */
  const reveal = useCallback(
    (b: Box) => {
      const el = svg.current;
      if (!el || !moved.current) return;
      const v = current.current;
      const shift = (lo: number, hi: number, size: number) => (lo < 56 ? 56 - lo : hi > size - 88 ? size - 88 - hi : 0);
      const dx = shift(v.x + b.x * v.z, v.x + (b.x + b.width) * v.z, el.clientWidth);
      const dy = shift(v.y + b.y * v.z, v.y + (b.y + b.height) * v.z, el.clientHeight);
      if (dx || dy) glide({ ...v, x: v.x + dx, y: v.y + dy }, true);
    },
    [glide],
  );

  /** Stay where it is, also when the drawing changes its size. */
  const hold = useCallback(() => {
    cancelAnimationFrame(frame.current);
    moved.current = true;
  }, []);

  useEffect(() => {
    const first = target.current === scene;
    target.current = scene;
    if (!moved.current) fit(!first);
  }, [scene, fit]);

  useEffect(() => {
    const el = svg.current!;
    // React's wheel listener is passive, so the page would scroll too.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // A pinch arrives as a wheel with ctrl held, in smaller steps.
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const resize = new ResizeObserver(() => !moved.current && (near.current ? look(near.current, false) : fit(false)));
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame.current);
      el.removeEventListener("wheel", wheel);
      resize.disconnect();
    };
  }, [fit, look, zoom]);

  return { svg, view, fit, look, pan, zoom, reveal, hold };
}
