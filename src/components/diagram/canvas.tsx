"use client";

import { Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { DiagramScene } from "./diagram-scene";

const clamp = (z: number) => Math.min(3, Math.max(0.1, z));

/** Pan by dragging, zoom with the wheel. Refits when `fitKey` changes. */
interface Props {
  scene: Scene;
  palette: Palette;
  fitKey: string;
  contentRef: Ref<SVGGElement>;
  /** A node or group was clicked (not dragged). */
  onPick(line: number): void;
}

export function Canvas({ scene, palette, fitKey, contentRef, onPick }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const press = useRef<{ x: number; y: number; line: number } | null>(null);
  const size = useRef(scene);
  useEffect(() => {
    size.current = scene;
  }, [scene]);

  const fit = useCallback(() => {
    const el = svg.current;
    const { width, height } = size.current;
    if (!el || !width) return;
    const z = clamp(Math.min(1.2, (el.clientWidth - 48) / width, (el.clientHeight - 48) / height));
    setView({ z, x: (el.clientWidth - width * z) / 2, y: (el.clientHeight - height * z) / 2 });
  }, []);

  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = svg.current;
    if (!el) return;
    const px = cx ?? el.clientWidth / 2;
    const py = cy ?? el.clientHeight / 2;
    setView((v) => {
      const z = clamp(v.z * factor);
      return { z, x: px - ((px - v.x) * z) / v.z, y: py - ((py - v.y) * z) / v.z };
    });
  }, []);

  useEffect(fit, [fit, fitKey]);

  useEffect(() => {
    const el = svg.current!;
    // React's wheel listener is passive, so the page would scroll too.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const resize = new ResizeObserver(fit);
    resize.observe(el);
    return () => {
      el.removeEventListener("wheel", wheel);
      resize.disconnect();
    };
  }, [fit, zoom]);

  return (
    <div className="relative size-full overflow-hidden" style={{ background: palette.background }}>
      <svg
        ref={svg}
        role="img"
        aria-label="Diagram preview"
        className="size-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
          // Read the target now: pointer capture makes later events target the svg.
          const line = (e.target as Element).closest("[data-line]")?.getAttribute("data-line");
          press.current = e.button === 0 && line ? { x: e.clientX, y: e.clientY, line: Number(line) } : null;
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          drag.current = { x: e.clientX, y: e.clientY };
          setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        }}
        onPointerUp={(e) => {
          drag.current = null;
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) onPick(p.line);
          press.current = null;
        }}
        // Keep the focus that a click moves to the editor.
        onMouseDown={(e) => e.preventDefault()}
        onPointerCancel={() => (drag.current = null)}
      >
        <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <circle cx="1" cy="1" r="1" fill={palette.grid} />
        </pattern>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <g ref={contentRef}>
            <DiagramScene scene={scene} palette={palette} />
          </g>
        </g>
      </svg>
      <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-lg border bg-background p-1 shadow-sm">
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
        <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">{Math.round(view.z * 100)}%</span>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Fit to screen" onClick={fit}><Maximize /></Button>
      </div>
    </div>
  );
}
