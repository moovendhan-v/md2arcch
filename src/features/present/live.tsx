"use client";

import { Activity, ListOrdered, Maximize, Pause, Play, RotateCcw, Zap } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { calm } from "@/components/diagram/use-tween";
import { useView } from "@/components/diagram/use-view";
import { Button } from "@/components/ui/button";
import { TILE } from "@/domain/layout/size";
import type { Scene, SceneNode } from "@/domain/layout/types";
import { advance, newWorld, type Part, type PartState, type Plan, type Settings, START, totals, type World } from "@/domain/present/traffic";
import { PALETTES, type Palette } from "@/domain/render/palette";
import { fullScreen, useDrag, ZoomBar } from "./canvas";
import { type Colors, Glow } from "./glow";

export function ModeSwitch({ live, onChange }: { live: boolean; onChange(live: boolean): void }) {
  return (
    <div role="group" aria-label="Show" className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 gap-0.5 rounded-xl border bg-popover p-1 shadow-sm">
      {([[false, "Steps", ListOrdered], [true, "Live traffic", Activity]] as const).map(([v, name, Icon]) => (
        <button key={name} type="button" aria-pressed={live === v} onClick={() => onChange(v)} className={`flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring ${live === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
          <Icon className="size-3.5" /> {name}
        </button>
      ))}
    </div>
  );
}

const TOP = 10_000;
/** Small numbers get as much of the slider as large ones. */
const toSlider = (rate: number) => Math.log10(1 + rate) / Math.log10(1 + TOP);
const fromSlider = (v: number) => {
  const rate = 10 ** (v * Math.log10(1 + TOP)) - 1;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, rate))) - 1);
  return Math.round(rate / step) * step;
};
const SPEEDS = [0.25, 0.5, 1, 2, 4];
const number = (n: number) => (n >= 10 || n === 0 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("en-US");
const COLORS: Record<"light" | "dark", Colors> = {
  light: { request: "#2563eb", answer: "#059669", failed: "#dc2626", busy: "#d97706" },
  dark: { request: "#60a5fa", answer: "#34d399", failed: "#f87171", busy: "#fbbf24" },
};

/** How many requests a second there are during a rush: up, a while at the top, and down again. */
const RUSH = 16;
const rush = (t: number) => (t < 3 ? t / 3 : t < 10 ? 1 : Math.max(0, 1 - (t - 10) / 3));

/** The diagram while requests go through it. */
export function Live({ name, palette, scene, plan: written, usual, modes }: { name: string; palette: Palette; scene: Scene; plan: Plan; usual: number; modes: React.ReactNode }) {
  const [changed, setChanged] = useState<Record<string, Partial<Settings>>>({});
  const plan = useMemo(() => ({ ...written, parts: written.parts.map((p) => ({ ...p, ...changed[p.id] })) }), [written, changed]);
  const [rate, setRate] = useState(usual);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [world, setWorld] = useState<World>(() => newWorld(plan));
  /** Seconds since a rush began; null without one. */
  const [rushing, setRushing] = useState<number | null>(null);
  const { svg, view, fit, pan, zoom } = useView(scene, 60);
  const drag = useDrag(pan);
  const canvas = useRef<HTMLCanvasElement>(null);
  const colors = COLORS[palette.background === PALETTES.dark.background ? "dark" : "light"];

  /** What runs between two frames. What is on the screen as text follows a few times a second. */
  const engine = useRef<{ world: World; glow: Glow; rushing: number | null; shown: number } | null>(null);
  const frame = useEffectEvent((seconds: number, now: number) => {
    const e = (engine.current ??= { world, glow: new Glow(scene), rushing: null, shown: 0 });
    if (playing) {
      const dt = Math.min(0.1, seconds) * speed;
      if (e.rushing !== null && (e.rushing += dt) > RUSH) e.rushing = null;
      // Small steps, or fast forward would jump over what happens.
      const steps = Math.ceil(dt / 0.05);
      for (let i = 0; i < steps; i++) e.world = advance(plan, e.world, sent(e.rushing), dt / steps);
      if (!calm()) e.glow.move(e.world, dt);
    }
    if (canvas.current) e.glow.draw(canvas.current, view, e.world, plan, colors, now / 1000);
    if (now - e.shown > 120) {
      e.shown = now;
      setWorld(e.world);
      setRushing(e.rushing);
    }
  });
  const sent = (r: number | null) => (r === null ? rate : rate + Math.max(rate * 9, 200) * rush(r));

  useEffect(() => {
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      frame((now - last) / 1000, now);
      last = now;
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  // A new layout has other lines.
  useEffect(() => {
    if (engine.current) engine.current.glow = new Glow(scene);
  }, [scene]);

  const again = () => {
    if (engine.current) engine.current = { ...engine.current, world: newWorld(plan), glow: new Glow(scene), rushing: null };
    setRate(usual);
    setPlaying(true);
  };
  const startRush = () => {
    if (engine.current) engine.current.rushing = 0;
    setPlaying(true);
  };
  const nudge = (by: number) => setRate((r) => fromSlider(Math.min(1, Math.max(0, toSlider(r) + by))));
  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, [role=menu]")) return;
    const key = e.key.toLowerCase();
    if (key === "p" || (e.key === " " && !(e.target as Element).closest?.("button, a"))) setPlaying((p) => !p);
    else if (e.key === "ArrowUp" || e.key === "ArrowRight") nudge(0.04);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") nudge(-0.04);
    else if (key === "f") fullScreen();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const now = sent(rushing);
  const { failed, waiting } = totals(plan, world);
  const shown = plan.parts.filter((p) => p.shown);
  const latest = world.events.at(-1);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        <div className="relative min-h-0 flex-1">
          <svg ref={svg} role="img" aria-label={`Diagram with live traffic: ${name}`} className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing" style={{ background: palette.background }} {...drag} onDoubleClick={() => fit()}>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`} pointerEvents="none">
              <DiagramScene scene={scene} palette={palette} />
            </g>
          </svg>
          <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`} fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif">
              {scene.nodes.map((n) => {
                const part = shown.find((p) => p.id === n.id);
                return part && <Badge key={n.id} n={n} part={part} state={world.parts[n.id]} palette={palette} colors={colors} />;
              })}
            </g>
          </svg>
          {modes}
          <ul className="absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-background/80 px-2 py-1 text-xs text-muted-foreground max-sm:hidden">
            {([["Request", colors.request], ["Answer", colors.answer], ["Turned away", colors.failed]] as const).map(([text, color]) => <li key={text} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: color }} />{text}</li>)}
          </ul>
          <ZoomBar z={view.z} zoom={zoom} fit={fit} />
        </div>
        <aside aria-label="What is running" className="flex shrink-0 flex-col border-l bg-card max-lg:max-h-44 max-lg:border-t max-lg:border-l-0 lg:w-72">
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {shown.length ? (
              <ul className="space-y-2">
                {shown.map((p) => <Meter key={p.id} part={p} state={world.parts[p.id]} colors={colors} onChange={(c) => setChanged((all) => ({ ...all, [p.id]: { ...all[p.id], ...c } }))} />)}
              </ul>
            ) : <p className="text-sm text-muted-foreground">Nothing here has a limit yet. Write what one copy takes, and how many there may be: <code className="font-mono text-foreground">[handles: 50/s, scale: 1-10]</code></p>}
          </div>
          <ol aria-label="What happened" className="h-36 shrink-0 space-y-1 overflow-y-auto border-t p-3 text-xs max-lg:hidden">
            {world.events.length ? world.events.toReversed().map((e) => (
              <li key={e.id} className="flex gap-2 text-muted-foreground first:text-foreground">
                <span aria-hidden className="mt-1.25 size-1.5 shrink-0 rounded-full" style={{ background: { up: colors.request, down: "currentColor", bad: colors.failed, good: colors.answer }[e.kind] }} />
                {e.text}
              </li>
            )) : <li className="text-muted-foreground">What starts, stops or fills up is listed here.</li>}
          </ol>
        </aside>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-t bg-card px-3 py-3 sm:px-5">
        <label className="flex min-w-56 flex-1 items-center gap-3">
          <span className="w-28 shrink-0 leading-tight">
            <span className={`block text-xl font-semibold tabular-nums ${rushing !== null ? "text-primary" : ""}`}>{number(now)}</span>
            <span className="block text-xs text-muted-foreground">requests a second</span>
          </span>
          <input type="range" min={0} max={1} step={0.005} value={toSlider(now)} aria-label="Requests a second" aria-valuetext={`${number(now)} requests a second`} onChange={(e) => { if (engine.current) engine.current.rushing = null; setRushing(null); setRate(fromSlider(Number(e.target.value))); }} className="h-6 min-w-0 flex-1 cursor-pointer accent-primary" />
        </label>
        <dl className="flex gap-5 text-xs">
          {([["Turned away", failed, colors.failed, "/s"], ["Waiting", waiting, colors.busy, ""]] as const).map(([text, n, color, unit]) => (
            <div key={text} className="flex w-20 flex-col-reverse leading-tight"><dt className="text-muted-foreground">{text}</dt><dd className="text-xl font-semibold tabular-nums" style={n >= 0.5 ? { color } : undefined}>{number(n < 0.5 ? 0 : n)}{unit}</dd></div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="outline" title="Ten times as many for a while" onClick={startRush} disabled={rushing !== null}><Zap /> Rush</Button>
          <Button className="w-24" title="Play or pause (P)" onClick={() => setPlaying(!playing)}>{playing ? <><Pause /> Pause</> : <><Play /> Play</>}</Button>
          <div role="group" aria-label="Speed" className="flex rounded-lg border p-0.5">
            {SPEEDS.map((s) => <button key={s} type="button" aria-pressed={speed === s} aria-label={`${s} times the speed`} onClick={() => setSpeed(s)} className={`h-7 rounded-md px-2 text-xs font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring ${speed === s ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{s}×</button>)}
          </div>
          <Button variant="ghost" size="icon" aria-label="Start again" title="Start again" className="text-muted-foreground" onClick={again}><RotateCcw /></Button>
          <Button variant="ghost" size="icon" aria-label="Full screen" title="Full screen (F)" className="text-muted-foreground max-sm:hidden" onClick={fullScreen}><Maximize /></Button>
        </div>
        <p role="status" className="sr-only">{latest?.text}</p>
      </div>
    </div>
  );
}

const colorOf = (part: Part, s: PartState, c: Colors) => (s.failed > 0.1 || (part.role === "queue" && s.full) ? c.failed : s.load >= 0.9 ? c.busy : c.answer);
const MANY = 8;

/** Above a service: one small box for each copy, filled as far as it is busy. Above a queue: how much waits. */
function Badge({ n, part, state: s, palette, colors }: { n: SceneNode; part: Part; state: PartState; palette: Palette; colors: Colors }) {
  const cx = n.tile ? n.x + n.tile.x + TILE / 2 : n.x + n.width / 2;
  const top = (n.tile ? n.y + n.tile.y : n.y) - 13;
  const color = colorOf(part, s, colors);
  const queue = part.role === "queue";
  const all = queue ? 0 : s.copies + s.starting.length;
  const boxes = Math.min(MANY, all);
  const text = queue ? `${number(s.waiting)} waiting` : all > MANY ? `×${s.copies}  ${Math.round(s.load * 100)}%` : `${Math.round(s.load * 100)}%`;
  const wide = boxes * 11 + text.length * 7 + 20;
  const left = cx - wide / 2;
  return (
    <g>
      <rect x={left} y={top - 20} width={wide} height={22} rx={11} fill={palette.node} stroke={color} strokeWidth={1.4} />
      {Array.from({ length: boxes }, (_, i) => {
        const wait = i < s.copies ? 0 : s.starting[i - s.copies];
        const fill = wait ? 1 - wait / START : s.load;
        return (
          <g key={i} opacity={wait ? 0.65 : 1}>
            <rect x={left + 8 + i * 11} y={top - 15} width={8.5} height={12} rx={2.5} fill="none" stroke={wait ? palette.muted : color} strokeWidth={1.2} strokeDasharray={wait ? "2 1.6" : undefined} />
            <rect x={left + 9.4 + i * 11} y={top - 4.4 - 9.2 * fill} width={5.7} height={9.2 * fill} rx={1.4} fill={wait ? palette.muted : color} />
          </g>
        );
      })}
      <text x={left + 10 + boxes * 11} y={top - 4.8} fontSize={11.5} fontWeight={650} fill={palette.text} style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "pre" }}>{text}</text>
    </g>
  );
}

function Meter({ part: p, state: s, colors, onChange }: { part: Part; state: PartState; colors: Colors; onChange(c: Partial<Settings>): void }) {
  const queue = p.role === "queue";
  const known = Number.isFinite(p.handles);
  const field = (label: string, value: number, least: number, most: number, set: (n: number) => void) => (
    <input type="number" aria-label={`${p.label}: ${label}`} min={least} max={most} value={value} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= least && n <= most) set(n); }} className="h-6 w-13 rounded-md border bg-background px-1.5 text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring" />
  );
  return (
    <li className="rounded-lg border bg-background p-2.5 text-xs text-muted-foreground">
      <p className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-medium text-foreground">{p.label}</span><span className="shrink-0 tabular-nums">{number(s.in)}/s</span></p>
      {queue ? <p className="mt-0.5 tabular-nums">{number(s.waiting)} waiting, {number(s.out)}/s taken out</p>
        : <p className="mt-0.5 truncate tabular-nums" title={p.size}>{known ? `${s.copies} of ${p.max} ${p.max === 1 ? "copy" : "copies"}` : `lets in ${number(p.limit)}/s`}{s.starting.length ? `, ${s.starting.length} starting` : ""}{p.size ? ` · ${p.size}` : ""}</p>}
      {(queue || known) && (
        <div className="mt-2 flex items-center gap-2">
          <span className="w-8 shrink-0">{queue ? "Full" : "CPU"}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${s.load * 100}%`, background: colorOf(p, s, colors) }} /></span>
          <span className="w-8 shrink-0 text-right tabular-nums">{Math.round(s.load * 100)}%</span>
        </div>
      )}
      {p.role === "service" && known && (
        <p className="mt-2 flex flex-wrap items-center gap-1">Each takes {field("requests a second for one copy", Math.round(p.handles), 1, 99_999, (handles) => onChange({ handles }))}/s, up to {field("most copies", p.max, p.min, 1000, (max) => onChange({ max }))}</p>
      )}
    </li>
  );
}
