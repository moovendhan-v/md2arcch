"use client";

import { ArrowDown, ArrowRight, Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { Direction } from "@/domain/dsl/types";
import type { Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { DiagramScene } from "./diagram-scene";
import { focusStyle } from "./focus-style";

const clamp = (z: number) => Math.min(3, Math.max(0.1, z));

interface Props {
  scene: Scene;
  palette: Palette;
  /** The drawing is refitted when this changes. */
  fitKey: string;
  contentRef: Ref<SVGGElement>;
  direction: Direction;
  onDirection?(direction: Direction): void;
  selected: string | null;
  /** A node was clicked, or (with null) the background. */
  onSelect(id: string | null): void;
  /** A group was clicked. */
  onPickLine(line: number): void;
  /** Overlay, drawn above the diagram. */
  children?: ReactNode;
}

/** Pan by dragging, zoom with the wheel or two fingers. Hovering a node traces its connections. */
export function Canvas({ scene, palette, fitKey, contentRef, direction, onDirection, selected, onSelect, onPickLine, children }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [hovered, setHovered] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ x: number; y: number; node: string | null; line: number | null } | null>(null);
  const size = useRef(scene);
  useEffect(() => {
    size.current = scene;
  }, [scene]);

  const fit = useCallback(() => {
    const el = svg.current;
    const { width, height } = size.current;
    if (!el?.clientWidth || !width) return;
    const z = clamp(Math.min(1.4, (el.clientWidth - 48) / width, (el.clientHeight - 96) / height));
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

  // On a narrow screen the details sheet covers the lower half, so bring the node above it.
  useEffect(() => {
    const el = svg.current;
    const n = size.current.nodes.find((x) => x.id === selected);
    if (el && n && el.clientWidth < 640) setView((v) => ({ ...v, x: el.clientWidth / 2 - (n.x + n.width / 2) * v.z, y: el.clientHeight * 0.22 - (n.y + n.height / 2) * v.z }));
  }, [selected]);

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

  const release = (id: number) => pointers.current.delete(id);
  const nodeAt = (target: EventTarget) => (target as Element).closest("[data-node]")?.getAttribute("data-node") ?? null;

  return (
    <div className="relative size-full overflow-hidden" style={{ background: palette.background }}>
      <svg
        ref={svg}
        data-canvas
        role="img"
        aria-label="Diagram preview"
        className="size-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          // Focus stays put on a canvas click, so finish any edit in the details first.
          const focused = document.activeElement;
          if (focused instanceof HTMLInputElement && focused.closest("aside")) focused.blur();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          // Read the target now: pointer capture makes later events target the svg.
          const line = (e.target as Element).closest("[data-line]")?.getAttribute("data-line");
          press.current = e.button === 0 && pointers.current.size === 1 ? { x: e.clientX, y: e.clientY, node: nodeAt(e.target), line: line ? Number(line) : null } : null;
        }}
        onPointerMove={(e) => {
          const last = pointers.current.get(e.pointerId);
          if (!last) return setHovered(e.pointerType === "mouse" ? nodeAt(e.target) : null);
          const next = { x: e.clientX, y: e.clientY };
          const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
          pointers.current.set(e.pointerId, next);
          if (other) {
            const r = e.currentTarget.getBoundingClientRect();
            const before = Math.hypot(last.x - other.x, last.y - other.y);
            const after = Math.hypot(next.x - other.x, next.y - other.y);
            if (before) zoom(after / before, (next.x + other.x) / 2 - r.left, (next.y + other.y) / 2 - r.top);
          } else setView((v) => ({ ...v, x: v.x + next.x - last.x, y: v.y + next.y - last.y }));
        }}
        onPointerUp={(e) => {
          release(e.pointerId);
          const p = press.current;
          press.current = null;
          if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) >= 4) return;
          onSelect(p.node);
          if (!p.node && p.line) onPickLine(p.line);
        }}
        onPointerCancel={(e) => release(e.pointerId)}
        onPointerLeave={() => setHovered(null)}
        // Keep the focus where it is.
        onMouseDown={(e) => e.preventDefault()}
      >
        <style>{focusStyle(scene, palette, hovered, selected)}</style>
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
      {children}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border bg-background/90 p-1 shadow-lg backdrop-blur">
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
        <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">{Math.round(view.z * 100)}%</span>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Fit to screen" title="Fit to screen" onClick={fit}><Maximize /></Button>
        {onDirection && (
          <>
            <span aria-hidden className="mx-1 h-4 w-px bg-border" />
            <Button variant="ghost" size="sm" aria-label="Change layout direction" title="Change layout direction" onClick={() => onDirection(direction === "right" ? "down" : "right")}>
              {direction === "right" ? <ArrowRight /> : <ArrowDown />}
              {direction === "right" ? "Across" : "Down"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
