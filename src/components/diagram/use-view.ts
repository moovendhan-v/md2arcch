import { useCallback, useEffect, useRef, useState } from "react";
import type { Box, Scene } from "@/domain/layout/types";
import { calm, DURATION, ease } from "./use-tween";

export interface View {
  x: number;
  y: number;
  z: number;
}

const clamp = (z: number) => Math.min(3, Math.max(0.1, z));

/** Pan and zoom. The drawing stays fitted to the canvas until the user moves it. */
export function useView(scene: Scene) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, z: 1 });
  const current = useRef(view);
  const frame = useRef(0);
  const moved = useRef(false);
  const target = useRef(scene);

  const set = useCallback((v: View) => {
    current.current = v;
    setView(v);
  }, []);

  const glide = useCallback(
    (to: View, animate: boolean) => {
      cancelAnimationFrame(frame.current);
      if (!animate || calm()) return set(to);
      const from = current.current;
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const t = Math.min(1, (now - start) / DURATION);
        const k = ease(t);
        set({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
        if (t < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [set],
  );

  const fit = useCallback(
    (animate = true) => {
      const el = svg.current;
      const { x, y, width, height } = target.current;
      if (!el?.clientWidth || !width) return;
      moved.current = false;
      // Room above for the Add button and proposals, and below for the toolbar.
      const top = 60;
      const w = el.clientWidth;
      const h = el.clientHeight - 60 - top;
      const z = clamp(Math.min(1.25, (w - 16) / width, h / height));
      glide({ z, x: (w - width * z) / 2 - x * z, y: top + (h - height * z) / 2 - y * z }, animate);
    },
    [glide],
  );

  /** Bring this part close, with some of what is around it. */
  const focus = useCallback(
    (b: Box) => {
      const el = svg.current;
      if (!el?.clientWidth) return;
      moved.current = true;
      const [w, h] = [el.clientWidth, el.clientHeight - 140];
      const z = clamp(Math.min(1.1, (w - 96) / b.width, (h - 32) / b.height));
      glide({ z, x: w / 2 - (b.x + b.width / 2) * z, y: 72 + h / 2 - (b.y + b.height / 2) * z }, true);
    },
    [glide],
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
    const resize = new ResizeObserver(() => !moved.current && fit(false));
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame.current);
      el.removeEventListener("wheel", wheel);
      resize.disconnect();
    };
  }, [fit, zoom]);

  return { svg, view, fit, focus, pan, zoom, reveal, hold };
}
