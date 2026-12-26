"use client";

import { ChevronLeft, ChevronRight, Maximize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DiagramScene, EdgeText } from "@/components/diagram/diagram-scene";
import { calm } from "@/components/diagram/use-tween";
import { useView } from "@/components/diagram/use-view";
import { Button } from "@/components/ui/button";
import { introOf, momentsOf, type Moment } from "@/domain/present/moments";
import type { Point, Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import { useDiagram } from "@/hooks/use-diagram";
import { useMedia } from "@/hooks/use-media";
import { useUi } from "@/stores/ui";
import { bestVoice } from "@/domain/present/voice";

interface Props {
  name: string;
  source: string;
  /** The text around the diagram, which can say what happens in each step. */
  notes: string;
  palette: Palette;
  /** Go to the page after this one, or before it. */
  onNext?(): void;
  onPrevious?(): void;
}

const lengthOf = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
/** How long an arrow takes to draw itself, in milliseconds. */
const drawing = (scene: Scene, m: Moment) => Math.max(0, ...m.edges.map((i) => Math.min(1300, Math.max(450, lengthOf(scene.edges[i]?.points ?? []) * 2))));
const reading = (text: string) => 1500 + text.split(/\s+/).length * 300;

/** What has happened stays, what happens now stands out, and the rest waits in the background. */
function stageStyle(scene: Scene, moments: Moment[], at: number, accent: string): string {
  const css = ["[data-stage] :is([data-node], [data-edge], [data-group]) { transition: opacity 260ms; cursor: default }"];
  if (!at) return css[0];
  const q = JSON.stringify;
  const now = moments[at - 1].edges;
  const later = moments.slice(at).flatMap((m) => m.edges);
  const ends = (list: number[]) => list.flatMap((i) => (scene.edges[i] ? [scene.edges[i].from, scene.edges[i].to] : []));
  const active = new Set(ends(now));
  const seen = new Set(ends(moments.slice(0, at).flatMap((m) => m.edges)));
  for (const n of scene.nodes) if (!active.has(n.id)) css.push(`[data-stage] [data-node=${q(n.id)}] { opacity: ${seen.has(n.id) ? 0.7 : 0.25} }`);
  scene.edges.forEach((_, i) => {
    // The line itself is drawn above, over time.
    if (now.includes(i)) css.push(`[data-stage] path[data-edge="${i}"] { opacity: 0; transition: none }`);
    else css.push(`[data-stage] [data-edge="${i}"] { opacity: ${later.includes(i) ? 0.1 : 0.5} }`);
  });
  for (const id of active) css.push(`[data-stage] :is([data-node=${q(id)}], [data-group=${q(id)}]) > [data-outline] { stroke: ${accent}; stroke-width: 2.4; stroke-opacity: 1 }`);
  return css.join("\n");
}

/** A diagram that stays where it is while its arrows draw themselves, one step after the other. */
export function Stage({ name, source, notes, palette, onNext, onPrevious }: Props) {
  const phone = useMedia("(max-width: 767px)");
  const { scene, error } = useDiagram(source, phone ? "down" : undefined);
  if (scene) return <Steps key={source} {...{ name, source, notes, palette, onNext, onPrevious, scene }} />;
  return <div role="status" className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">{error ? `This diagram cannot be drawn: ${error}` : "Drawing…"}</div>;
}

function Steps({ name, source, notes, palette, onNext, onPrevious, scene }: Props & { scene: Scene }) {
  const moments = useMemo(() => momentsOf(source, notes), [source, notes]);
  /** 0 is the whole diagram, before the first step. */
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = moments.length;
  const moment = moments[at - 1] as Moment | undefined;
  const { voice, set } = useUi();
  const canSpeak = typeof speechSynthesis !== "undefined";
  const aloud = voice && canSpeak;
  /** The step that was read to its end. */
  const [spoken, setSpoken] = useState(-1);
  const { svg, view, fit, pan, zoom } = useView(scene, 28);
  const root = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);

  const intro = useMemo(() => introOf(name, last, notes), [name, last, notes]);
  const say = moment?.say ?? intro.say;
  useEffect(() => {
    if (!aloud) return;
    const words = new SpeechSynthesisUtterance(say);
    words.voice = bestVoice(speechSynthesis.getVoices(), navigator.language);
    words.onend = words.onerror = () => setSpoken(at);
    // Some browsers drop what is said right after stopping what came before.
    const wait = setTimeout(() => speechSynthesis.speak(words), 80);
    return () => {
      clearTimeout(wait);
      words.onend = words.onerror = null;
      speechSynthesis.cancel();
    };
  }, [aloud, say, at]);

  const go = (to: number) => {
    setSpoken(-1);
    setAt(Math.max(0, Math.min(last, to)));
  };
  const next = () => (at < last ? go(at + 1) : onNext?.());
  const previous = () => (at > 0 ? go(at - 1) : onPrevious?.());
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (!last) return;
    if (at === 0 || at === last) go(1);
    setPlaying(true);
  };

  const heard = spoken === at;
  const onward = useEffectEvent(() => (at < last ? next() : setPlaying(false)));
  const drawn = moment ? drawing(scene, moment) : 0;
  useEffect(() => {
    if (!playing) return;
    // A voice that never says it is done must not stop everything.
    const wait = aloud ? (heard ? 600 : drawn + 4000 + say.length * 130) : drawn + reading(moment ? moment.text || say : intro.text || say);
    const timer = setTimeout(() => onward(), wait);
    return () => clearTimeout(timer);
  }, [playing, at, aloud, heard, drawn, say, moment, intro]);

  const fullScreen = () => {
    const el = root.current?.closest<HTMLElement>("[data-full]") ?? root.current;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el?.requestFullscreen?.().catch(() => {});
  };
  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, [role=tablist]")) return;
    const onButton = !!(e.target as Element).closest?.("button, a");
    const key = e.key.toLowerCase();
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !onButton)) next();
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") previous();
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(last);
    else if (key === "p") toggle();
    else if (key === "v" && canSpeak) set({ voice: !voice });
    else if (key === "f") fullScreen();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const still = calm();
  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="relative min-h-0 flex-1" data-stage="">
        <svg
          ref={svg}
          role="img"
          aria-label={`Diagram: ${name}`}
          className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
          style={{ background: palette.background }}
          onPointerDown={(e) => {
            grab.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!grab.current || !e.isPrimary) return;
            pan(e.clientX - grab.current.x, e.clientY - grab.current.y);
            grab.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => (grab.current = null)}
          onPointerCancel={() => (grab.current = null)}
          onDoubleClick={() => fit()}
        >
          <style>{stageStyle(scene, moments, at, palette.accent)}</style>
          <marker id="stage-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 1 1 L 9 5 L 1 9 z" fill={palette.accent} stroke={palette.accent} strokeLinejoin="round" />
          </marker>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`} style={{ "--step": Math.min(1.9, Math.max(1, 0.85 / view.z)) } as React.CSSProperties}>
            <DiagramScene scene={scene} palette={palette} />
            {moment?.edges.map((i) => {
              const e = scene.edges[i];
              if (!e) return null;
              const d = roundedPath(e.points, 8);
              const id = `stage-${at}-${i}`;
              return (
                <g key={id} pointerEvents="none" fill="none" stroke={palette.accent}>
                  <mask id={id} maskUnits="userSpaceOnUse" x={scene.x - 100} y={scene.y - 100} width={scene.width + 200} height={scene.height + 200}>
                    <path d={d} pathLength={1} stroke="#fff" strokeWidth={26} strokeDasharray="1 1" className="stage-draw" style={{ animationDuration: `${drawn}ms` }} />
                  </mask>
                  <path mask={`url(#${id})`} d={d} strokeWidth={3} strokeDasharray={e.dashed ? "7 5" : undefined} markerEnd="url(#stage-arrow)" markerStart={e.both ? "url(#stage-arrow)" : undefined} />
                  {!still && <circle r={5} fill={palette.accent} stroke={palette.background} strokeWidth={2} className="stage-move" style={{ offsetPath: `path("${d}")`, animationDelay: `${drawn + 200}ms`, animationDuration: `${Math.max(1100, drawn * 1.4)}ms` }} />}
                </g>
              );
            })}
            {/* Numbers and labels stay readable where the arrow passes. */}
            <g fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif">
              {moment?.edges.map((i) => { const e = scene.edges[i]; return e?.labelAt && <EdgeText key={i} index={i} e={e} at={e.labelAt} p={palette} />; })}
            </g>
          </g>
        </svg>
        <div className="absolute right-3 bottom-3 flex items-center gap-0.5 rounded-xl border bg-popover p-1 shadow-sm max-sm:hidden">
          <Button variant="ghost" size="sm" className="tabular-nums" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>−</Button>
          <Button variant="ghost" size="sm" className="w-12 px-0 text-xs tabular-nums text-muted-foreground" aria-label="Fit to screen" title="Fit to screen" onClick={() => fit()}>{Math.round(view.z * 100)}%</Button>
          <Button variant="ghost" size="sm" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</Button>
        </div>
      </div>
      {last > 0 && (
        <div className="shrink-0 border-t bg-card px-3 pt-2.5 pb-3 sm:px-5">
          <div role="group" aria-label="Steps" className="flex h-4 items-center gap-1">
            {moments.map((m, i) => (
              <button key={i} type="button" aria-label={`Step ${i + 1}: ${m.title}`} aria-current={at === i + 1 ? "step" : undefined} title={`${i + 1}. ${m.title}`} onClick={() => { setPlaying(false); go(i + 1); }} className="group h-4 min-w-0 flex-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className={`block h-1 rounded-full transition-colors group-hover:h-1.5 ${i < at ? "bg-primary" : "bg-muted-foreground/25"}`} />
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-x-4 gap-y-2 max-sm:flex-col max-sm:items-stretch">
            <div aria-live={aloud ? "off" : "polite"} className="flex h-14 min-w-0 flex-1 items-center gap-3">
              {moment ? <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground tabular-nums">{at}</span> : null}
              <div className="max-h-14 min-w-0 overflow-y-auto">
                <p className={(moment ?? intro).text ? "text-sm text-muted-foreground" : "text-base font-semibold"}>{moment?.title ?? name}</p>
                <p className={(moment ?? intro).text ? "text-base leading-snug font-medium text-balance" : "text-sm text-muted-foreground"}>{moment ? moment.text : intro.text || `${last} ${last === 1 ? "step" : "steps"}. Press Play, or go through them with the arrow keys.`}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 max-sm:justify-center">
              {canSpeak && <Button variant="ghost" size="icon" aria-label="Read aloud" aria-pressed={voice} title={voice ? "Stop reading aloud (V)" : "Read each step aloud (V)"} className={voice ? "text-primary" : "text-muted-foreground"} onClick={() => set({ voice: !voice })}>{voice ? <Volume2 /> : <VolumeX />}</Button>}
              <Button variant="outline" size="icon" aria-label="Previous step" title="Previous (←)" disabled={at === 0 && !onPrevious} onClick={() => { setPlaying(false); previous(); }}><ChevronLeft /></Button>
              <Button className="w-24" title="Play or pause (P)" onClick={toggle}>{playing ? <><Pause /> Pause</> : at === last ? <><RotateCcw /> Again</> : <><Play /> Play</>}</Button>
              <Button variant="outline" size="icon" aria-label={at === last && onNext ? "Next page" : "Next step"} title={at === last && onNext ? "Next page (→)" : "Next (→)"} disabled={at === last && !onNext} onClick={() => { setPlaying(false); next(); }}><ChevronRight /></Button>
              <Button variant="ghost" size="icon" aria-label="Full screen" title="Full screen (F)" className="text-muted-foreground max-sm:hidden" onClick={fullScreen}><Maximize /></Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
