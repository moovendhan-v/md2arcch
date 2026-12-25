"use client";

import { ArrowDown, ArrowRight, Maximize, Minus, Plus, Redo2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { DiagramKind, Direction } from "@/domain/dsl/types";
import type { Box, Point, Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import { DiagramScene } from "./diagram-scene";
import { focusStyle } from "./focus-style";
import { SelectionBar, type CanvasActions } from "./selection-bar";
import type { Selection } from "./selection";
import { useTween } from "./use-tween";
import { useView } from "./use-view";

interface Props {
  scene: Scene;
  kind: DiagramKind;
  palette: Palette;
  contentRef: Ref<SVGGElement>;
  direction: Direction;
  onDirection?(direction: Direction): void;
  selection: Selection | null;
  onSelect(selection: Selection | null): void;
  /** Id of the node or group whose name is being typed. */
  naming: string | null;
  onNaming(id: string | null): void;
  actions: CanvasActions;
  history: { undo?(): void; redo?(): void };
  /** Overlay, drawn above the diagram. */
  children?: ReactNode;
}

type Drag =
  | { type: "press"; x: number; y: number; hit: Selection | null; moved: boolean }
  | { type: "connect"; from: string; x: number; y: number; moved: boolean };

const inside = (b: Box, p: Point) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

/** The middle of a route, by length. */
function middle(points: Point[]): Point {
  const parts = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = parts.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < parts.length; i++) {
    if (left <= parts[i]) {
      const t = parts[i] ? left / parts[i] : 0;
      return { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t };
    }
    left -= parts[i];
  }
  return points[0];
}

function NameInput({ box, value, zoom, onDone }: { box: Box; value: string; zoom: number; onDone(label: string | null): void }) {
  const [text, setText] = useState(value);
  const done = useRef(false);
  const finish = (label: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(label);
  };
  const width = Math.max(box.width, 150);
  const height = Math.max(Math.min(box.height, 56 * zoom), 36);
  return (
    <input
      autoFocus
      aria-label="Name"
      className="absolute z-20 rounded-lg border-2 border-primary bg-background px-2 text-center font-medium shadow-lg outline-none"
      style={{ left: box.x + box.width / 2 - width / 2, top: box.y + box.height / 2 - height / 2, width, height, fontSize: Math.max(16, 14 * zoom) }}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(text)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") finish(text);
        if (e.key === "Escape") finish(null);
      }}
    />
  );
}

/**
 * The diagram, editable in place: click to select, double-click to rename, drag a node's
 * plus to connect it. Dragging elsewhere pans; the wheel or two fingers zoom.
 */
export function Canvas({ scene: target, kind, palette, contentRef, direction, onDirection, selection, onSelect, naming, onNaming, actions, history, children }: Props) {
  const scene = useTween(target);
  const { svg, view, fit, pan, zoom, reveal } = useView(target);
  const [hovered, setHovered] = useState<string | null>(null);
  const [wire, setWire] = useState<(Point & { from: string; over: string | null }) | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<Drag | null>(null);

  const chosen = selection?.kind === "edge" ? target.edges[selection.index] : null;
  const chosenId = selection && selection.kind !== "edge" ? selection.id : null;
  useEffect(() => {
    const box = target.nodes.find((n) => n.id === chosenId);
    if (box) reveal(box);
  }, [target, chosenId, reveal]);

  const toScene = (e: { clientX: number; clientY: number }): Point => {
    const r = svg.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.z, y: (e.clientY - r.top - view.y) / view.z };
  };
  const toScreen = (b: Box): Box => ({ x: b.x * view.z + view.x, y: b.y * view.z + view.y, width: b.width * view.z, height: b.height * view.z });
  const nodeUnder = (p: Point) => scene.nodes.findLast((n) => inside(n, p))?.id ?? null;
  const attr = (target: EventTarget, name: string) => (target as Element).closest(`[data-${name}]`)?.getAttribute(`data-${name}`) ?? null;
  const hit = (target: EventTarget): Selection | null => {
    const node = attr(target, "node");
    if (node) return { kind: "node", id: node };
    const edge = attr(target, "edge");
    if (edge) return { kind: "edge", index: Number(edge) };
    const group = attr(target, "group");
    return group ? { kind: "group", id: group } : null;
  };

  /** The nearest node in the direction of an arrow key. */
  const step = (dx: number, dy: number) => {
    const from = target.nodes.find((n) => n.id === chosenId);
    if (!from) return target.nodes[0] && onSelect({ kind: "node", id: target.nodes[0].id });
    let best: { id: string; far: number } | null = null;
    for (const n of target.nodes) {
      const x = n.x + n.width / 2 - from.x - from.width / 2;
      const y = n.y + n.height / 2 - from.y - from.height / 2;
      const along = x * dx + y * dy;
      const far = along + 2 * Math.abs(x * dy + y * dx);
      if (along > 1 && (!best || far < best.far)) best = { id: n.id, far };
    }
    if (best) onSelect({ kind: "node", id: best.id });
  };

  const keys = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key]) step(...arrows[e.key]);
    else if ((e.key === "Delete" || e.key === "Backspace") && selection) actions.remove(selection);
    else if ((e.key === "Enter" || e.key === "F2") && chosenId) onNaming(chosenId);
    else return;
    e.preventDefault();
  };

  // The plus that starts a connection, on the side the diagram flows towards.
  const sideways = kind === "sequence" || direction === "right";
  const grip = wire ? undefined : scene.nodes.find((n) => n.id === (hovered ?? (selection?.kind === "node" && !selection.quiet ? selection.id : null)));
  const gripAt = grip && (sideways ? { x: grip.x + grip.width + 18 / view.z, y: grip.y + grip.height / 2 } : { x: grip.x + grip.width / 2, y: grip.y + grip.height + 18 / view.z });
  const origin = wire && scene.nodes.find((n) => n.id === wire.from);

  const box = ((): Box | null => {
    if (!selection) return null;
    if (selection.kind === "edge") {
      const e = scene.edges[selection.index];
      return chosen && e ? { ...middle(e.points), width: 0, height: 0 } : null;
    }
    return (selection.kind === "node" ? scene.nodes : scene.groups).find((n) => n.id === selection.id) ?? null;
  })();
  const named = naming ? (scene.nodes.find((n) => n.id === naming) ?? scene.groups.find((g) => g.id === naming)) : null;
  const namedGroup = !!named && !("shape" in named);

  return (
    <div className="relative size-full overflow-hidden" style={{ background: palette.background }}>
      <svg
        ref={svg}
        data-canvas
        role="application"
        aria-label="Diagram. Arrow keys move between nodes, Enter renames, Delete removes."
        tabIndex={0}
        className={`size-full touch-none outline-none select-none ${wire ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
        onKeyDown={keys}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size > 1) {
            drag.current = null;
            return setWire(null);
          }
          // Read the target now: pointer capture makes later events target the svg.
          const from = attr(e.target, "grip");
          drag.current = from
            ? { type: "connect", from, x: e.clientX, y: e.clientY, moved: false }
            : { type: "press", x: e.clientX, y: e.clientY, hit: hit(e.target), moved: false };
        }}
        onPointerMove={(e) => {
          const last = pointers.current.get(e.pointerId);
          if (!last) return setHovered(e.pointerType === "mouse" ? (attr(e.target, "grip") ?? attr(e.target, "node")) : null);
          const next = { x: e.clientX, y: e.clientY };
          const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
          pointers.current.set(e.pointerId, next);
          if (other) {
            const r = e.currentTarget.getBoundingClientRect();
            const before = Math.hypot(last.x - other.x, last.y - other.y);
            const after = Math.hypot(next.x - other.x, next.y - other.y);
            if (before) zoom(after / before, { x: (next.x + other.x) / 2 - r.left, y: (next.y + other.y) / 2 - r.top });
            return;
          }
          const d = drag.current;
          if (!d) return;
          // A hand is never quite still: only a real movement is a drag.
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
          if (!d.moved && d.type === "press") pan(e.clientX - d.x, e.clientY - d.y);
          else if (d.type === "press") pan(next.x - last.x, next.y - last.y);
          d.moved = true;
          if (d.type === "connect") {
            const p = toScene(e);
            setWire({ from: d.from, ...p, over: nodeUnder(p) });
          }
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          const d = drag.current;
          drag.current = null;
          setWire(null);
          if (!d) return;
          if (d.type === "press") {
            if (!d.moved) onSelect(d.hit);
            return;
          }
          const over = d.moved ? nodeUnder(toScene(e)) : null;
          if (over && (over !== d.from || kind === "sequence")) actions.connect(d.from, over);
          else if (!over) actions.add({}, d.from);
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          drag.current = null;
          setWire(null);
        }}
        onPointerLeave={() => setHovered(null)}
        onDoubleClick={(e) => {
          // After pointer capture the event targets the svg, so look the place up.
          const at = toScene(e);
          const id = nodeUnder(at) ?? scene.groups.findLast((g) => inside({ ...g, height: 40 }, at))?.id;
          if (id) onNaming(id);
        }}
      >
        <style>{focusStyle(scene, palette, wire || (selection && !(selection.kind === "node" && selection.quiet)) ? null : hovered, selection)}</style>
        <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <circle cx="1" cy="1" r="1" fill={palette.grid} />
        </pattern>
        <marker id="arrow-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 1 1 L 9 5 L 1 9 z" fill={palette.accent} stroke={palette.accent} strokeLinejoin="round" />
        </marker>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <g ref={contentRef}>
            <DiagramScene scene={scene} palette={palette} />
          </g>
          {/* Lines are thin; these make them easy to hit. */}
          <g fill="none" stroke="transparent" strokeWidth={Math.max(12, 14 / view.z)} className="cursor-pointer">
            {scene.edges.map((e, i) => <path key={i} data-edge={i} pointerEvents="stroke" d={roundedPath(e.points)} style={{ stroke: "transparent", strokeWidth: 14 / view.z, markerEnd: "none", markerStart: "none" }} />)}
          </g>
          {wire && origin && (
            <g pointerEvents="none">
              {scene.nodes.filter((n) => n.id === wire.over && n.id !== wire.from).map((n) => (
                <rect key={n.id} x={n.x - 5} y={n.y - 5} width={n.width + 10} height={n.height + 10} rx={16} fill={palette.accent} fillOpacity={0.12} stroke={palette.accent} strokeWidth={2} />
              ))}
              <path d={`M ${origin.x + origin.width / (sideways ? 1 : 2)} ${origin.y + origin.height / (sideways ? 2 : 1)} L ${wire.x} ${wire.y}`} stroke={palette.accent} strokeWidth={2} strokeDasharray="6 4" markerEnd="url(#arrow-accent)" />
            </g>
          )}
          {grip && gripAt && !naming && (
            <g data-grip={grip.id} role="button" aria-label={`Connect ${grip.label}`} className="cursor-crosshair">
              {/* Bridges the gap, so the plus stays while the pointer travels to it. */}
              <rect
                x={sideways ? grip.x + grip.width : gripAt.x - 16 / view.z}
                y={sideways ? gripAt.y - 16 / view.z : grip.y + grip.height}
                width={(sideways ? 34 : 32) / view.z}
                height={(sideways ? 32 : 34) / view.z}
                fill="transparent"
              />
              <g transform={`translate(${gripAt.x} ${gripAt.y}) scale(${1 / view.z})`}>
                <circle r={10} fill={palette.accent} stroke={palette.background} strokeWidth={2} />
                <path d="M -4 0 H 4 M 0 -4 V 4" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" />
              </g>
            </g>
          )}
        </g>
      </svg>
      {children}
      {selection && box && !naming && !wire && !(selection.kind === "node" && selection.quiet) && (
        <SelectionBar scene={scene} kind={kind} selection={selection} box={toScreen(box)} actions={actions} onRename={() => chosenId && onNaming(chosenId)} />
      )}
      {named && naming && (
        <NameInput
          key={naming}
          box={toScreen(namedGroup ? { ...named, height: 40, width: Math.min(named.width, 180) } : named)}
          value={named.label}
          zoom={view.z}
          onDone={(label) => {
            onNaming(null);
            if (label?.trim()) actions.rename(naming, label.trim());
            svg.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border bg-popover p-1 shadow-lg">
        <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.undo} onClick={history.undo}><Undo2 /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!history.redo} onClick={history.redo}><Redo2 /></Button>
        <span aria-hidden className="mx-1 h-5 w-px bg-border" />
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
        <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">{Math.round(view.z * 100)}%</span>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Fit to screen" title="Fit to screen" onClick={() => fit()}><Maximize /></Button>
        {onDirection && (
          <Button variant="ghost" size="icon-sm" aria-label="Change layout direction" title={direction === "right" ? "Lay out top to bottom" : "Lay out left to right"} onClick={() => onDirection(direction === "right" ? "down" : "right")}>
            {direction === "right" ? <ArrowRight /> : <ArrowDown />}
          </Button>
        )}
      </div>
    </div>
  );
}
