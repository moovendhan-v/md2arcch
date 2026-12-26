"use client";

import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, ListOrdered, Maximize, Minus, Play, Plus, Redo2, RefreshCw, Undo2, Wand2, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Anchor, DiagramKind, Direction } from "@/domain/dsl/types";
import type { Place } from "@/domain/editor/node-edit";
import type { Box, Point, Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { canBend, heldPiece, pieceAt, STEP } from "@/domain/layout/bend";
import { freeSteps } from "@/domain/layout/moved";
import { anchorAt, anchorsOf, bendEdge } from "@/domain/layout/route";
import { edgeLabel } from "@/domain/layout/size";
import { roundedPath } from "@/domain/render/path";
import { DiagramScene } from "./diagram-scene";
import { focusStyle } from "./focus-style";
import { BASICS, SERVICES, serviceOf, suggest, type Service } from "@/data/services";
import { useMine } from "@/stores/icons";
import { Anchored, SelectionBar, type CanvasActions } from "./selection-bar";
import { TOOL_KEYS, type CanvasTool } from "@/components/shell/canvas-bar";
import { fullLabel } from "@/domain/dsl/parse";
import type { Selection } from "./selection";
import { QuickPicker, SERVICE_TYPE } from "./service-picker";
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
  /** Only look: a proposal is being shown. */
  readOnly?: boolean;
  /** Undo everything that was moved by hand; missing when nothing was. */
  onTidy?(): void;
  tool: CanvasTool;
  onTool(tool: CanvasTool): void;
  /** Asks what to add. */
  adder?: Ref<() => void>;
  marks?: Marks;
  /** Overlay, drawn above the diagram. */
  children?: ReactNode;
}

/** What a proposal adds or changes. */
export interface Marks {
  added: string[];
  changed: string[];
  edges: number[];
}
const ADDED = "#16a34a";
const CHANGED = "#d97706";

type Drag =
  | { type: "press"; x: number; y: number; hit: Selection | null; moved: boolean }
  | { type: "carry"; id: string; group: boolean; many?: string[]; x: number; y: number; moved: boolean }
  | { type: "sweep"; x: number; y: number; moved: boolean }
  | { type: "connect"; from: string; at?: Anchor; x: number; y: number; moved: boolean }
  /** One piece of a line, moved sideways. */
  | { type: "bend"; index: number; piece: number; x: number; y: number; moved: boolean }
  /** One end of a connection, on its way to another node. */
  | { type: "end"; index: number; side: Side; x: number; y: number; moved: boolean };
type Side = "from" | "to";
/** What an end let go here would be joined to, and at which of its dots. */
interface Drop {
  over: string | null;
  dot: Anchor | null;
}
const NOWHERE: Drop = { over: null, dot: null };
const SIDE_NAMES = ["right", "left", "top", "bottom"] as const;

const inside = (b: Box, p: Point) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

const isLevel = (points: Point[], piece: number) => Math.abs(points[piece].y - points[piece + 1].y) < 0.01;

interface Asking {
  at: Box;
  label: string;
  first: Service[];
  pool?: Service[];
  custom?: boolean;
  onPick(s: Service): void;
}

const BOUNDARIES = SERVICES.filter((s) => s.boundary);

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

/** The box around all of these. */
function bounds(list: Box[]): Box | null {
  if (!list.length) return null;
  const x = Math.min(...list.map((n) => n.x));
  const y = Math.min(...list.map((n) => n.y));
  return { x, y, width: Math.max(...list.map((n) => n.x + n.width)) - x, height: Math.max(...list.map((n) => n.y + n.height)) - y };
}

/** What is carried follows the pointer, and its connections step back until it is let go. */
const carryStyle = (scene: Scene, ids: string[], dx: number, dy: number) => {
  const own = ids.map((id) => JSON.stringify(id));
  const edges = scene.edges.flatMap((e, i) => (ids.includes(e.from) || ids.includes(e.to) ? [`[data-edge="${i}"]`] : []));
  return [
    `[data-canvas] :is(${own.flatMap((id) => [`[data-node=${id}]`, `[data-group=${id}]`]).join(", ")}) { transform: translate(${dx}px, ${dy}px); opacity: 0.85 }`,
    edges.length && `[data-canvas] :is(${edges.join(", ")}) { opacity: 0.12 !important }`,
  ].filter(Boolean).join("\n");
};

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
export function Canvas({ scene: target, kind, palette, contentRef, direction, onDirection, selection, onSelect, naming, onNaming, actions, history, readOnly, onTidy, tool, onTool, adder, marks, children }: Props) {
  const [scene, put] = useTween(target);
  const mine = useMine();
  const { svg, view, fit, focus, pan, zoom, reveal, hold } = useView(target);
  const [hovered, setHovered] = useState<string | null>(null);
  const [wire, setWire] = useState<(Point & Drop & { from: string; at?: Anchor }) | null>(null);
  /** An end of a connection that is being dragged, and what it would be joined to. */
  const [loose, setLoose] = useState<(Point & Drop & { index: number; side: Side }) | null>(null);
  /** A line on its way to where it is being dragged. */
  const [bent, setBent] = useState<{ index: number; points: Point[] } | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  /** A node or group on its way to another group. */
  const [carry, setCarry] = useState<{ ids: string[]; dx: number; dy: number; over: string | null } | null>(null);
  const [sweep, setSweep] = useState<{ a: Point; b: Point } | null>(null);
  /** Where a service dragged from the palette would go. */
  const [landing, setLanding] = useState<Selection | null>(null);
  /** Which step is being shown, while going through them. */
  const [walk, setWalk] = useState<number | null>(null);
  const numbers = [...new Set(target.edges.flatMap((e) => (e.step ? [parseInt(e.step, 10)] : [])))].sort((a, b) => a - b);
  const walking = walk !== null && numbers.length ? Math.min(walk, numbers.length - 1) : null;
  const stepsAt = (test: (n: number) => boolean) => target.edges.flatMap((e, i) => (e.step && test(parseInt(e.step, 10)) ? [i] : []));
  const now = walking === null ? [] : stepsAt((n) => n === numbers[walking]);
  /** Show a step up close; null ends it and shows everything again. */
  const show = (at: number | null) => {
    setWalk(at);
    if (at === null) return fit();
    const ids = stepsAt((n) => n === numbers[at]).flatMap((i) => [target.edges[i].from, target.edges[i].to]);
    const around = bounds([...target.nodes, ...target.groups].filter((n) => ids.includes(n.id)));
    if (around) focus(around);
  };
  const go = (by: number) => show(Math.max(0, Math.min(numbers.length - 1, (walking ?? 0) + by)));
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<Drag | null>(null);

  const chosen = selection?.kind === "edge" ? target.edges[selection.index] : null;
  const chosenId = selection && (selection.kind === "node" || selection.kind === "group") ? selection.id : null;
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
    if (readOnly) return null;
    const node = attr(target, "node");
    if (node) return { kind: "node", id: node };
    const edge = attr(target, "edge");
    if (edge) return { kind: "edge", index: Number(edge) };
    const group = attr(target, "group");
    return group ? { kind: "group", id: group } : null;
  };

  const grouped = kind === "architecture" || kind === "flowchart";
  /** The participants of a sequence stand in a row, in the order of the text. */
  const movable = kind !== "sequence";
  const parentOf = (id: string) => (scene.nodes.find((n) => n.id === id) ?? scene.groups.find((g) => g.id === id))?.parent;
  const within = (id: string | undefined, group: string): boolean => !!id && (id === group || within(parentOf(id), group));
  /** The innermost group at a point, leaving out one and what is in it. */
  const groupUnder = (p: Point, except?: string) => scene.groups.findLast((g) => inside(g, p) && !(except && within(g.id, except)))?.id ?? null;
  /** Which end of a connection a point is nearer to. */
  const nearEnd = (index: number, p: Point): Side => {
    const { points } = scene.edges[index];
    const far = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
    return far(points[0]) < far(points[points.length - 1]) ? "from" : "to";
  };
  /** In the middle of something a connection finds its place by itself; near a dot it takes that one. */
  const dropAt = (p: Point, allowed: (id: string) => boolean, intoGroups: boolean): Drop => {
    const near = (id: string, reach: number): Anchor | null => {
      let best: Anchor | null = null;
      for (const q of anchorsOf(scene, id)) {
        const far = Math.hypot(q.x - p.x, q.y - p.y);
        if (far < reach) [best, reach] = [q.at, far];
      }
      return best;
    };
    const node = nodeUnder(p);
    if (node) return allowed(node) ? { over: node, dot: near(node, 18) } : NOWHERE;
    // Dots can also be reached from a little outside.
    for (const { id } of [...scene.nodes, ...(grouped ? scene.groups : [])]) {
      const dot = allowed(id) ? near(id, 14) : null;
      if (dot) return { over: id, dot };
    }
    const group = intoGroups && grouped ? groupUnder(p) : null;
    return group && allowed(group) ? { over: group, dot: near(group, 22) } : NOWHERE;
  };
  /** Not to its other end, nor to a group around that. */
  const joins = (other: string) => (id: string) => !within(other, id) && !within(id, other);
  const endUnder = (index: number, side: Side, p: Point): Drop => {
    const edge = target.edges[index];
    if (!edge) return NOWHERE;
    const other = side === "from" ? edge.to : edge.from;
    // A participant of a sequence reaches all the way down.
    if (kind === "sequence") return { over: scene.nodes.find((n) => p.x >= n.x && p.x <= n.x + n.width)?.id ?? null, dot: null };
    return dropAt(p, joins(other), true);
  };
  const wireUnder = (from: string, p: Point): Drop => (kind === "sequence" ? { over: nodeUnder(p), dot: null } : dropAt(p, joins(from), false));
  /** These and everything in them. */
  const withInner = (ids: string[]) => [...scene.nodes, ...scene.groups].filter((x) => ids.some((id) => within(x.id, id))).map((x) => x.id);
  /** Things are left where the pointer let them go, and glide from there. */
  const leave = (ids: string[], dx: number, dy: number) => {
    hold();
    const all = new Set(withInner(ids));
    const by = <T extends Box & { id: string }>(x: T): T => (all.has(x.id) ? { ...x, x: x.x + dx, y: x.y + dy } : x);
    put((now) => ({ ...now, nodes: now.nodes.map(by), groups: now.groups.map(by) }));
  };
  const used = scene.nodes.map((n) => n.icon);
  const spot = (p: Point): Box => ({ ...p, width: 0, height: 0 });

  /** Ask what to add. Tables have nothing to choose from. */
  const ask = (at: Box, place: Place) => {
    if (kind === "erd") return actions.add(BASICS.erd[0], place);
    const from = scene.nodes.find((n) => n.id === place.from);
    const first = kind === "architecture" ? [...suggest(from?.icon, used), ...(from ? [] : BOUNDARIES.filter((b) => b.provider === "general"))] : BASICS[kind];
    setAsking({ at, label: from ? `What comes after ${from.label}?` : "What do you want to add?", first, onPick: (s) => actions.add(s, place) });
  };
  const askAbout = (what: "inside" | "between" | "replace" | "wrap") => {
    if (!selection || !box) return;
    const at = toScreen(box);
    if (what === "inside" && selection.kind === "group") {
      const provider = BOUNDARIES.find((b) => b.color === scene.groups.find((g) => g.id === selection.id)?.color)?.provider;
      const nested = BOUNDARIES.filter((b) => b.provider === provider).slice(1);
      setAsking({ at, label: "Add inside", first: kind === "architecture" ? [...suggest(undefined, used), ...nested] : BASICS[kind], onPick: (s) => actions.add(s, { group: selection.id }) });
    } else if (what === "between" && selection.kind === "edge") {
      const from = scene.nodes.find((n) => n.id === chosen?.from);
      setAsking({ at, label: "Insert a service", first: kind === "architecture" ? suggest(from?.icon, used) : BASICS[kind], onPick: (s) => actions.insert(selection.index, s) });
    } else if (what === "replace" && selection.kind === "node") {
      const now = serviceOf(scene.nodes.find((n) => n.id === selection.id)?.icon);
      const alike = SERVICES.filter((s) => now && !s.boundary && s.key !== now.key && s.category === now.category);
      const near = [...alike.filter((s) => s.provider === now?.provider), ...alike.filter((s) => s.provider !== now?.provider)];
      setAsking({ at, label: "Change to…", first: near.length ? near.slice(0, 12) : suggest(undefined, used), custom: false, pool: [...mine, ...SERVICES.filter((s) => !s.boundary)], onPick: (s) => actions.replace(selection.id, s) });
    } else if (what === "wrap" && selection.kind !== "edge") {
      const ids = selection.kind === "many" ? selection.ids : [selection.id];
      setAsking({ at, label: "Draw a boundary", first: BOUNDARIES, pool: BOUNDARIES, onPick: (s) => actions.wrap(ids, s) });
    }
  };

  const middleOfView = (): Box => ({ x: svg.current!.clientWidth / 2, y: 120, width: 0, height: 0 });
  useImperativeHandle(adder, () => () => ask(middleOfView(), {}));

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

  /** With the keys: the longest piece that can go that way. */
  const bendBy = (index: number, dx: number, dy: number) => {
    const { points } = target.edges[index];
    if (!canBend(points)) return;
    const long = (i: number) => Math.abs(points[i + 1].x - points[i].x) + Math.abs(points[i + 1].y - points[i].y);
    const can = points.slice(1).flatMap((_, i) => (Math.abs(points[i].y - points[i + 1].y) < 0.01 === !!dy ? [i] : []));
    const inner = can.filter((i) => i > 0 && i < points.length - 2);
    const best = (inner.length ? inner : can).sort((a, b) => long(b) - long(a))[0];
    // From an end it first has to get clear of the snap to its own line.
    const far = inner.length || best === undefined ? 1 : 2;
    const next = best === undefined ? null : bendEdge(target, target.edges[index], best, { x: dx * far, y: dy * far });
    if (next) actions.edge(index, next.way);
  };

  const keys = (e: React.KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (walking !== null && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Escape")) {
      if (e.key === "Escape") show(null);
      else go(e.key === "ArrowLeft" ? -1 : 1);
      return e.preventDefault();
    }
    if (readOnly) return;
    const node = selection?.kind === "node" ? scene.nodes.find((n) => n.id === selection.id) : undefined;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (key === "a") onSelect({ kind: "many", ids: scene.nodes.map((n) => n.id) });
      else if (key === "d" && node) actions.duplicate(node.id);
      else return;
      return e.preventDefault();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Tab" && node && !e.shiftKey) {
      e.preventDefault();
      return ask(toScreen(node), { from: node.id });
    }
    if (e.key === "/") {
      e.preventDefault();
      return ask(middleOfView(), {});
    }
    const pickedTool = !e.shiftKey && TOOL_KEYS[key];
    if (pickedTool && (grouped || (pickedTool !== "boundary" && pickedTool !== "text"))) return onTool(pickedTool);
    if (e.key === "Escape" && tool !== "select") return onTool("select");
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key] && e.shiftKey && movable && selection && selection.kind !== "edge") {
      const [dx, dy] = arrows[e.key];
      actions.move(selection.kind === "many" ? selection.ids : [selection.id], dx, dy);
    } else if (arrows[e.key] && e.shiftKey && movable && selection?.kind === "edge") {
      const [dx, dy] = arrows[e.key];
      bendBy(selection.index, dx * STEP, dy * STEP);
    } else if (arrows[e.key]) step(...arrows[e.key]);
    else if ((e.key === "Delete" || e.key === "Backspace") && selection) actions.remove(selection);
    else if ((e.key === "Enter" || e.key === "F2") && chosenId) onNaming(chosenId);
    else return;
    e.preventDefault();
  };

  // The plus that starts a connection, on the side the diagram flows towards.
  const sideways = kind === "sequence" || direction === "right";
  const grip = readOnly || wire || loose || bent || carry || asking || selection?.kind === "many" ? undefined : scene.nodes.find((n) => n.id === (hovered ?? (selection?.kind === "node" && !selection.quiet ? selection.id : null)));
  const gripAt = grip && (sideways ? { x: grip.x + grip.width + 18 / view.z, y: grip.y + grip.height / 2 } : { x: grip.x + grip.width / 2, y: grip.y + grip.height + 18 / view.z });
  const origin = wire && scene.nodes.find((n) => n.id === wire.from);
  const wireFrom = wire && origin && ((wire.at && anchorAt(scene, wire.from, wire.at)) || { x: origin.x + origin.width / (sideways ? 1 : 2), y: origin.y + origin.height / (sideways ? 2 : 1) });

  // The handles at both ends of the chosen connection.
  const route = !readOnly && !loose && !bent && !wire && !carry && chosen && selection?.kind === "edge" ? scene.edges[selection.index]?.points : undefined;
  const ends = route && ([["from", route[0]], ["to", route[route.length - 1]]] as const).map(([side, p]) => ({ side, ...p }));
  /** The grips on the pieces of the chosen line, beside any text. */
  const texts = scene.edges.flatMap((e) => (e.labelAt ? [{ ...e.labelAt, half: edgeLabel(e).width / 2 + 14 / view.z }] : []));
  const pieces = route && movable && canBend(route) ? route.slice(1).flatMap((b, i) => {
    const a = route[i];
    const level = Math.abs(a.y - b.y) < 0.01;
    const long = (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * view.z;
    if (long < 44) return [];
    const on = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const clear = (p: Point) => texts.every((t) => Math.abs(p.x - t.x) > t.half || Math.abs(p.y - t.y) > 20);
    return [{ i, level, ...([0.5, 0.35, 0.65, 0.2, 0.8].map(on).find(clear) ?? on(0.5)) }];
  }) : [];
  /** Where on a thing the dragged end would join it. */
  const spotOn = [wire, loose].flatMap((w) => (w?.over && w.dot ? [anchorAt(scene, w.over, w.dot)] : [])).find(Boolean);
  const landingAt = (w: Point & Drop): Point => (w.over && w.dot && anchorAt(scene, w.over, w.dot)) || w;
  /** Where the end that stays is, while the other is being dragged. */
  const fixed = loose && scene.edges[loose.index]?.points.at(loose.side === "to" ? 0 : -1);

  const box = ((): Box | null => {
    if (!selection) return null;
    if (selection.kind === "edge") {
      const e = scene.edges[selection.index];
      if (!chosen || !e) return null;
      if (kind === "sequence") return spot(middle(e.points));
      // Clear of the line and of both things it joins.
      const joined = scene.nodes.filter((n) => n.id === e.from || n.id === e.to);
      const own = bounds([...joined, ...e.points.map(spot)])!;
      // The bar goes above it, and higher still while something would be behind it.
      const [half, high] = [190 / view.z, 64 / view.z];
      const mid = own.x + own.width / 2;
      let y = own.y;
      for (const n of [...scene.nodes, ...scene.groups.map((g) => ({ ...g, height: 36 }))].toSorted((a, b) => b.y - a.y)) if (n.x < mid + half && n.x + n.width > mid - half && n.y < y && n.y + n.height > y - high) y = n.y;
      return { ...own, y, height: own.y + own.height - y };
    }
    if (selection.kind === "many") {
      return bounds(scene.nodes.filter((n) => selection.ids.includes(n.id)));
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
        aria-label="Diagram. Arrow keys move between nodes, Enter renames, Tab adds what comes next, Delete removes."
        tabIndex={0}
        className={`size-full touch-none outline-none select-none ${tool === "text" ? "cursor-text [&_*]:cursor-text" : wire || loose || tool === "boundary" || tool === "connect" ? "cursor-crosshair [&_*]:cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
        onKeyDown={keys}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size > 1) {
            drag.current = null;
            setLoose(null);
            setBent(null);
            return setWire(null);
          }
          // Read the target now: pointer capture makes later events target the svg.
          if (tool === "hand") {
            drag.current = { type: "press", x: e.clientX, y: e.clientY, hit: null, moved: false };
            return;
          }
          if (tool === "boundary" && !readOnly) {
            setAsking(null);
            drag.current = { type: "sweep", x: e.clientX, y: e.clientY, moved: false };
            return;
          }
          const from = attr(e.target, "grip") ?? (tool === "connect" && !readOnly ? nodeUnder(toScene(e)) : null);
          const at = hit(e.target);
          const id = at?.kind === "node" ? at.id : at?.kind === "group" && (e.target as Element).closest("[data-header]") ? at.id : null;
          // With a finger, dragging pans, unless the node was selected first.
          const free = movable && id && (e.pointerType === "mouse" || id === chosenId);
          if (asking) setAsking(null);
          if (e.shiftKey && !readOnly && !from && at?.kind !== "node") {
            drag.current = { type: "sweep", x: e.clientX, y: e.clientY, moved: false };
            return;
          }
          if (free && !from && !e.shiftKey && tool === "select") {
            drag.current = { type: "carry", id, group: at?.kind === "group", many: selection?.kind === "many" && selection.ids.includes(id) ? selection.ids : undefined, x: e.clientX, y: e.clientY, moved: false };
            return;
          }
          const end = attr(e.target, "end");
          // With a finger, dragging pans, unless the connection was selected first.
          if (at?.kind === "edge" && tool === "select" && !e.shiftKey && (end || e.pointerType === "mouse" || (selection?.kind === "edge" && selection.index === at.index))) {
            const { points } = scene.edges[at.index];
            const piece = attr(e.target, "piece");
            if (!end && movable && canBend(points)) {
              drag.current = { type: "bend", index: at.index, piece: piece ? Number(piece) : pieceAt(points, toScene(e)), x: e.clientX, y: e.clientY, moved: false };
              return;
            }
            drag.current = { type: "end", index: at.index, side: end === "from" || end === "to" ? end : nearEnd(at.index, toScene(e)), x: e.clientX, y: e.clientY, moved: false };
            return;
          }
          drag.current = from
            ? { type: "connect", from, at: (attr(e.target, "side") as Anchor | null) ?? undefined, x: e.clientX, y: e.clientY, moved: false }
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
          if (d.type === "carry") {
            const over = d.many ? null : groupUnder(toScene(e), d.group ? d.id : undefined);
            setCarry({ ids: d.many ?? [d.id], dx: (e.clientX - d.x) / view.z, dy: (e.clientY - d.y) / view.z, over });
          }
          if (d.type === "sweep") setSweep({ a: toScene({ clientX: d.x, clientY: d.y }), b: toScene(e) });
          if (d.type === "connect") {
            const p = toScene(e);
            setWire({ from: d.from, at: d.at, ...p, ...wireUnder(d.from, p) });
          }
          if (d.type === "bend") {
            const next = bendEdge(scene, scene.edges[d.index], d.piece, { x: (e.clientX - d.x) / view.z, y: (e.clientY - d.y) / view.z });
            if (next) setBent({ index: d.index, points: next.points });
          }
          if (d.type === "end") {
            const p = toScene(e);
            setLoose({ index: d.index, side: d.side, ...p, ...endUnder(d.index, d.side, p) });
          }
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          const d = drag.current;
          drag.current = null;
          setWire(null);
          setCarry(null);
          setSweep(null);
          setLoose(null);
          setBent(null);
          if (!d) return;
          if (d.type === "end") {
            onSelect({ kind: "edge", index: d.index });
            const { over, dot } = d.moved ? endUnder(d.index, d.side, toScene(e)) : NOWHERE;
            const now = target.edges[d.index];
            if (over && (over !== now[d.side] || dot !== (now[`${d.side}At`] ?? null))) {
              // Along the same side the rest of the line can stay.
              const same = over === now[d.side] && dot && now.path && now[`${d.side}At`]?.split("-")[0] === dot.split("-")[0];
              actions.edge(d.index, { ...(over !== now[d.side] && { [d.side]: over }), [`${d.side}At`]: dot, ...(same && { path: now.path }) });
            }
            return;
          }
          if (d.type === "bend") {
            onSelect({ kind: "edge", index: d.index });
            const next = d.moved ? bendEdge(scene, scene.edges[d.index], d.piece, { x: (e.clientX - d.x) / view.z, y: (e.clientY - d.y) / view.z }) : null;
            if (!next) return;
            hold();
            put((now) => ({ ...now, edges: now.edges.map((x, i) => (i === d.index ? { ...x, points: next.points } : x)) }));
            return actions.edge(d.index, next.way);
          }
          if (d.type === "sweep" && tool === "boundary" && (!sweep || !d.moved)) {
            const group = groupUnder(toScene(e)) ?? undefined;
            onTool("select");
            return setAsking({ at: toScreen(spot(toScene(e))), label: "Draw a boundary", first: BOUNDARIES, pool: BOUNDARIES, onPick: (s) => actions.add(s, { group }) });
          }
          if (d.type === "sweep") {
            if (!sweep || !d.moved) return onSelect(null);
            const area = { x: Math.min(sweep.a.x, sweep.b.x), y: Math.min(sweep.a.y, sweep.b.y), width: Math.abs(sweep.a.x - sweep.b.x), height: Math.abs(sweep.a.y - sweep.b.y) };
            const ids = scene.nodes.filter((n) => n.x < area.x + area.width && n.x + n.width > area.x && n.y < area.y + area.height && n.y + n.height > area.y).map((n) => n.id);
            if (tool === "boundary") {
              const group = groupUnder({ x: area.x + area.width / 2, y: area.y + area.height / 2 }) ?? undefined;
              onTool("select");
              return setAsking({ at: toScreen(area), label: "Draw a boundary", first: BOUNDARIES, pool: BOUNDARIES, onPick: (s) => (ids.length ? actions.wrap(ids, s) : actions.add(s, { group })) });
            }
            return onSelect(ids.length > 1 ? { kind: "many", ids } : ids.length ? { kind: "node", id: ids[0] } : null);
          }
          if (d.type === "carry") {
            if (!d.moved) return onSelect(d.group ? { kind: "group", id: d.id } : { kind: "node", id: d.id });
            const [dx, dy] = [(e.clientX - d.x) / view.z, (e.clientY - d.y) / view.z];
            if (d.many) {
              const steps = [Math.round(dx / STEP), Math.round(dy / STEP)] as const;
              if (!steps[0] && !steps[1]) return;
              leave(d.many, dx, dy);
              return actions.move(d.many, ...steps);
            }
            onSelect(d.group ? { kind: "group", id: d.id } : { kind: "node", id: d.id });
            const over = grouped ? groupUnder(toScene(e), d.group ? d.id : undefined) : null;
            if (over !== (parentOf(d.id) ?? null)) {
              const from = [...scene.nodes, ...scene.groups].find((x) => x.id === d.id)!;
              const into = scene.groups.find((g) => g.id === over);
              leave([d.id], dx, dy);
              return actions.moveTo(d.id, over, { x: from.x + dx - (into?.x ?? 0), y: from.y + dy - (into?.y ?? 0) });
            }
            const steps = freeSteps(scene, d.id, dx, dy);
            if (!steps[0] && !steps[1]) return;
            leave([d.id], dx, dy);
            return actions.move([d.id], ...steps);
          }
          if (d.type === "press") {
            if (d.moved || tool === "hand") return;
            if (tool === "text" && !readOnly && d.hit?.kind !== "node") {
              onTool("select");
              return actions.write({ group: groupUnder(toScene(e)) ?? undefined });
            }
            // Shift adds to the selection, or takes away from it.
            if (e.shiftKey && d.hit?.kind === "node") {
              const { id } = d.hit;
              const had = selection?.kind === "many" ? selection.ids : selection?.kind === "node" ? [selection.id] : [];
              const ids = had.includes(id) ? had.filter((x) => x !== id) : [...had, id];
              return onSelect(ids.length > 1 ? { kind: "many", ids } : ids.length ? { kind: "node", id: ids[0] } : null);
            }
            return onSelect(d.hit);
          }
          onTool("select");
          const { over, dot } = d.moved ? wireUnder(d.from, toScene(e)) : NOWHERE;
          if (over) actions.connect(d.from, over, { fromAt: d.at, toAt: dot ?? undefined });
          // On something the chosen connection joins, a click puts that one on this side.
          else if (!d.moved && d.at && selection?.kind === "edge" && chosen && (chosen.from === d.from || chosen.to === d.from)) actions.edge(selection.index, { [chosen.from === d.from ? "fromAt" : "toAt"]: d.at });
          else if (!d.moved || nodeUnder(toScene(e)) !== d.from) {
            const p = toScene(e);
            const source = scene.nodes.find((n) => n.id === d.from);
            if (d.moved) ask(toScreen(spot(p)), { from: d.from, group: groupUnder(p) ?? undefined });
            else if (source) ask(toScreen(source), { from: d.from });
          }
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          drag.current = null;
          setWire(null);
          setCarry(null);
          setSweep(null);
          setLoose(null);
          setBent(null);
        }}
        onDragOver={(e) => {
          if (readOnly || !e.dataTransfer.types.includes(SERVICE_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          const at = hit(e.target);
          if (JSON.stringify(at) !== JSON.stringify(landing)) setLanding(at);
        }}
        onDragLeave={() => setLanding(null)}
        onDrop={(e) => {
          const service = SERVICES.concat(BASICS[kind], mine).find((s) => s.key === e.dataTransfer.getData(SERVICE_TYPE));
          setLanding(null);
          if (!service) return;
          e.preventDefault();
          const at = hit(e.target);
          const p = toScene(e);
          if (service.boundary) {
            if (at?.kind === "node") actions.wrap([at.id], service);
            else actions.add(service, { group: groupUnder(p) ?? undefined });
          } else if (at?.kind === "edge") actions.insert(at.index, service);
          else if (at?.kind === "node") actions.add(service, { from: at.id });
          else actions.add(service, { group: groupUnder(p) ?? undefined });
        }}
        onPointerLeave={() => setHovered(null)}
        onDoubleClick={(e) => {
          if (readOnly) return;
          // After pointer capture the event targets the svg, so look the place up.
          const at = toScene(e);
          const id = nodeUnder(at) ?? scene.groups.findLast((g) => inside({ ...g, height: 40 }, at))?.id;
          if (id) onNaming(id);
          else ask(toScreen(spot(at)), { group: groupUnder(at) ?? undefined });
        }}
      >
        <style>{focusStyle(scene, palette, wire || loose || bent || (selection && !(selection.kind === "node" && selection.quiet)) || carry || landing ? null : hovered, landing ?? selection, walking === null ? undefined : { now, done: stepsAt((n) => n < numbers[walking]) })}</style>
        {carry && <style>{carryStyle(scene, withInner(carry.ids), carry.dx, carry.dy)}</style>}
        {(loose ?? bent) && <style>{`[data-canvas] [data-edge="${(loose ?? bent)!.index}"] { opacity: 0.15 }`}</style>}
        <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <circle cx="1" cy="1" r="1" fill={palette.grid} />
        </pattern>
        <marker id="arrow-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 1 1 L 9 5 L 1 9 z" fill={palette.accent} stroke={palette.accent} strokeLinejoin="round" />
        </marker>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`} style={{ "--step": Math.min(1.9, Math.max(1, 0.85 / view.z)) } as React.CSSProperties}>
          <g ref={contentRef}>
            <DiagramScene scene={scene} palette={palette} />
          </g>
          {marks && (
            <g pointerEvents="none" fill="none" data-marks="">
              {marks.edges.map((i) => scene.edges[i] && <path key={i} d={roundedPath(scene.edges[i].points, 8)} stroke={ADDED} strokeWidth={2.4} strokeDasharray={scene.edges[i].dashed ? "6 4" : undefined} />)}
              {([[marks.added, ADDED, "+"], [marks.changed, CHANGED, "~"]] as const).flatMap(([ids, color, sign]) =>
                [...scene.groups, ...scene.nodes].filter((n) => ids.includes(n.id)).map((n) => (
                  <g key={n.id}>
                    <rect x={n.x - 5} y={n.y - 5} width={n.width + 10} height={n.height + 10} rx={10} fill={color} fillOpacity={0.09} stroke={color} strokeWidth={2} strokeDasharray="7 4" />
                    <circle cx={n.x + n.width + 2} cy={n.y - 2} r={9} fill={color} />
                    <text x={n.x + n.width + 2} y={n.y + 2.5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#ffffff">{sign}</text>
                  </g>
                )),
              )}
            </g>
          )}
          {/* Lines are thin; these make them easy to hit. */}
          <g fill="none" stroke="transparent" strokeWidth={Math.max(12, 14 / view.z)} className="cursor-pointer">
            {scene.edges.map((e, i) => <path key={i} data-edge={i} pointerEvents="stroke" d={roundedPath(e.points)} style={{ stroke: "transparent", strokeWidth: 14 / view.z, markerEnd: "none", markerStart: "none" }} />)}
            {/* The pointer says which way a piece of the line can be dragged. */}
            {!readOnly && movable && tool === "select" && scene.edges.map((e, i) => canBend(e.points) && (
              <g key={i} data-edge={i} strokeWidth={14 / view.z}>
                {e.points.slice(1).map((b, k) => <line key={k} data-piece={k} pointerEvents="stroke" x1={e.points[k].x} y1={e.points[k].y} x2={b.x} y2={b.y} className={isLevel(e.points, heldPiece(e.points, k)) ? "cursor-ns-resize" : "cursor-ew-resize"} />)}
              </g>
            ))}
          </g>
          {carry && carry.over !== (parentOf(carry.ids[0]) ?? null) && scene.groups.filter((g) => g.id === carry.over).map((g) => (
            <rect key={g.id} pointerEvents="none" x={g.x} y={g.y} width={g.width} height={g.height} rx={10} fill={palette.accent} fillOpacity={0.08} stroke={palette.accent} strokeWidth={2.5} />
          ))}
          {sweep && <rect pointerEvents="none" x={Math.min(sweep.a.x, sweep.b.x)} y={Math.min(sweep.a.y, sweep.b.y)} width={Math.abs(sweep.a.x - sweep.b.x)} height={Math.abs(sweep.a.y - sweep.b.y)} rx={4} fill={palette.accent} fillOpacity={0.08} stroke={palette.accent} strokeWidth={1 / view.z} />}
          {wire && origin && (
            <g pointerEvents="none">
              {[...scene.nodes, ...scene.groups].filter((n) => n.id === wire.over && n.id !== wire.from).map((n) => (
                <rect key={n.id} x={n.x - 5} y={n.y - 5} width={n.width + 10} height={n.height + 10} rx={10} fill={palette.accent} fillOpacity={0.12} stroke={palette.accent} strokeWidth={2} />
              ))}
              <path d={`M ${wireFrom!.x} ${wireFrom!.y} L ${landingAt(wire).x} ${landingAt(wire).y}`} stroke={palette.accent} strokeWidth={2} strokeDasharray="6 4" markerEnd="url(#arrow-accent)" />
            </g>
          )}
          {loose && fixed && (
            <g pointerEvents="none">
              {[...scene.nodes, ...scene.groups].filter((n) => n.id === loose.over).map((n) => (
                <rect key={n.id} x={n.x - 5} y={n.y - 5} width={n.width + 10} height={n.height + 10} rx={10} fill={palette.accent} fillOpacity={0.12} stroke={palette.accent} strokeWidth={2} />
              ))}
              <path d={loose.side === "to" ? `M ${fixed.x} ${fixed.y} L ${landingAt(loose).x} ${landingAt(loose).y}` : `M ${landingAt(loose).x} ${landingAt(loose).y} L ${fixed.x} ${fixed.y}`} stroke={palette.accent} strokeWidth={2} strokeDasharray="6 4" markerEnd="url(#arrow-accent)" />
            </g>
          )}
          {bent && <path pointerEvents="none" d={roundedPath(bent.points, 8)} fill="none" stroke={palette.accent} strokeWidth={2.4} strokeDasharray={scene.edges[bent.index]?.dashed ? "6 4" : undefined} markerEnd="url(#arrow-accent)" markerStart={scene.edges[bent.index]?.both ? "url(#arrow-accent)" : undefined} />}
          {pieces.map(({ i, level, x, y }) => (
            <g key={`piece ${i}`} data-edge={selection?.kind === "edge" ? selection.index : undefined} data-piece={i} className={`group/piece ${level ? "cursor-ns-resize" : "cursor-ew-resize"}`} transform={`translate(${x} ${y}) scale(${1 / view.z})${level ? "" : " rotate(90)"}`}>
              <title>{level ? "Drag to move the line up or down" : "Drag to move the line left or right"}</title>
              <rect x={-20} y={-11} width={40} height={22} fill="transparent" />
              <rect x={-11} y={-3.5} width={22} height={7} rx={3.5} fill={palette.accent} stroke={palette.background} strokeWidth={2} className="origin-center transition-transform group-hover/piece:scale-120 motion-reduce:transition-none" />
            </g>
          ))}
          {spotOn && <circle pointerEvents="none" cx={spotOn.x} cy={spotOn.y} r={6 / view.z} fill={palette.accent} stroke={palette.background} strokeWidth={2 / view.z} />}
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
          {/* Easy to grab, but behind what is beside it. */}
          {ends?.map(({ side, x, y }) => (
            <g key={`${side} area`} data-edge={selection?.kind === "edge" ? selection.index : undefined} data-end={side} className="cursor-grab" transform={`translate(${x} ${y}) scale(${1 / view.z})`}>
              <circle r={14} fill="transparent" />
            </g>
          ))}
          {grip && !naming && kind !== "sequence" && SIDE_NAMES.filter((at) => at !== (sideways ? "right" : "bottom")).map((at) => {
            const p = anchorAt(scene, grip.id, at);
            return p && (
              <g key={at} data-grip={grip.id} data-side={at} className="group/dot cursor-crosshair" transform={`translate(${p.x} ${p.y}) scale(${1 / view.z})`}>
                <title>{chosen && (chosen.from === grip.id || chosen.to === grip.id) ? "Click to put the chosen connection here, or drag to draw a new one" : "Drag onto something to connect it from here"}</title>
                <circle r={ends?.length ? 8 : 12} fill="transparent" />
                <circle r={5} fill={palette.accent} stroke={palette.background} strokeWidth={2} className="group-hover/dot:[r:7px]" />
              </g>
            );
          })}
          {ends?.map(({ side, x, y }) => (
            <g key={side} data-edge={selection?.kind === "edge" ? selection.index : undefined} data-end={side} className="cursor-grab" transform={`translate(${x} ${y}) scale(${1 / view.z})`}>
              <title>Drag along the edge, or onto something else</title>
              <circle r={6} fill={palette.background} stroke={palette.accent} strokeWidth={2.5} />
            </g>
          ))}
        </g>
      </svg>
      {children}
      {selection && box && !naming && !wire && !loose && !bent && !carry && !asking && !(selection.kind === "node" && selection.quiet) && (
        <SelectionBar scene={scene} kind={kind} selection={selection} box={toScreen(box)} actions={actions} onRename={() => chosenId && onNaming(chosenId)} onAsk={askAbout} />
      )}
      {asking && (
        <Anchored box={asking.at} label={asking.label} plain>
          <QuickPicker
            kind={kind}
            label={asking.label}
            first={asking.first}
            pool={asking.pool}
            custom={asking.custom}
            onClose={() => setAsking(null)}
            onPick={(s) => {
              setAsking(null);
              asking.onPick(s);
              svg.current?.focus({ preventScroll: true });
            }}
          />
        </Anchored>
      )}
      {!readOnly && <Button size="sm" className="absolute top-3 left-3 z-10 shadow-md md:hidden" title="Add (/)" onClick={() => ask({ x: 136, y: -10, width: 0, height: 20 }, selection?.kind === "group" ? { group: selection.id } : {})}><Plus /> Add</Button>}
      {walking !== null && (
        <div role="group" aria-label="Steps" className="absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-xl border bg-popover p-1 text-sm shadow-lg max-sm:top-14">
          <Button variant="ghost" size="icon-sm" aria-label="Previous step" disabled={walking === 0} onClick={() => go(-1)}><ChevronLeft /></Button>
          <div aria-live="polite" className="min-w-0 px-1 text-center">
            <p className="text-xs text-muted-foreground">Step {walking + 1} of {numbers.length}</p>
            <p className="max-w-80 truncate font-medium">
              {now.map((i) => target.edges[i]).map((e) => `${e.step} ${e.label ?? `${[...target.nodes, ...target.groups].find((n) => n.id === e.from)?.label} → ${[...target.nodes, ...target.groups].find((n) => n.id === e.to)?.label}`}`).join(" · ")}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Next step" disabled={walking === numbers.length - 1} onClick={() => go(1)}><ChevronRight /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close the steps" onClick={() => show(null)}><X /></Button>
        </div>
      )}
      {named && naming && (
        <NameInput
          key={naming}
          box={toScreen(namedGroup ? { ...named, height: 40, width: Math.min(named.width, 180) } : named)}
          value={"shape" in named ? fullLabel(named) : named.label}
          zoom={view.z}
          onDone={(label) => {
            onNaming(null);
            if (label?.trim()) actions.rename(naming, label.trim());
            svg.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-xl border bg-popover p-1 shadow-sm">
        <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.undo} onClick={history.undo}><Undo2 /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!history.redo} onClick={history.redo}><Redo2 /></Button>
        {onTidy && <Button variant="ghost" size="icon-sm" aria-label="Tidy up" title="Tidy up: put everything back where it goes by itself" onClick={onTidy}><Wand2 /></Button>}
        {kind !== "erd" && target.edges.length > 0 && (!readOnly || numbers.length > 0) && (
          <>
            <span aria-hidden className="mx-1 h-5 w-px bg-border" />
            {numbers.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Steps" title="Steps" className="text-primary"><ListOrdered /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  side="top"
                  className="w-auto"
                  // To the diagram, where the arrow keys go through the steps.
                  onCloseAutoFocus={(e) => {
                    e.preventDefault();
                    svg.current?.focus({ preventScroll: true });
                  }}
                >
                  <DropdownMenuItem
                    onSelect={() => {
                      onSelect(null);
                      show(0);
                    }}
                  >
                    <Play /> Go through the steps
                  </DropdownMenuItem>
                  {!readOnly && <DropdownMenuItem onSelect={() => actions.number()}><RefreshCw /> Number again</DropdownMenuItem>}
                  {!readOnly && <DropdownMenuItem onSelect={() => actions.number(true)}><X /> Remove the numbers</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button variant="ghost" size="icon-sm" aria-label="Number the steps" title="Number the steps: 1, 2, 3a, 3b" onClick={() => actions.number()}><ListOrdered /></Button>
            )}
          </>
        )}
        {onDirection && (
          <Button variant="ghost" size="icon-sm" aria-label="Change layout direction" title={direction === "right" ? "Lay out top to bottom" : "Lay out left to right"} onClick={() => onDirection(direction === "right" ? "down" : "right")}>
            {direction === "right" ? <ArrowRight /> : <ArrowDown />}
          </Button>
        )}
      </div>
      <div className="absolute right-3 bottom-3 flex items-center gap-2">
        <div className="rounded-xl border bg-popover p-1 shadow-sm">
          <Button variant="ghost" size="icon-sm" aria-label="Fit to screen" title="Fit to screen" onClick={() => fit()}><Maximize /></Button>
        </div>
        <div className="flex items-center gap-0.5 rounded-xl border bg-popover p-1 shadow-sm max-sm:hidden">
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
        <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">{Math.round(view.z * 100)}%</span>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
        </div>
      </div>
    </div>
  );
}
