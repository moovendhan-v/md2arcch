"use client";

import { ChevronLeft, ChevronRight, Maximize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DiagramScene, EdgeText } from "@/components/diagram/diagram-scene";
import { calm } from "@/components/diagram/use-tween";
import { useView } from "@/components/diagram/use-view";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { introOf, linesOf, momentsOf, tourLinesOf, type Moment } from "@/domain/present/moments";
import { StepList, StepsMenu } from "./step-list";
import { hasTraffic, planOf, usualRate } from "@/domain/present/traffic";
import type { Box, Point, Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import { useDiagram } from "@/hooks/use-diagram";
import { useMedia } from "@/hooks/use-media";
import { tell, useHost } from "@/features/embed/host";
import { useUi } from "@/stores/ui";
import { fullScreen, useDrag, ZoomBar } from "./canvas";
import { Live, ModeSwitch } from "./live";
import { canSpeak, hasNatural, isNatural, DEFAULT_VOICE, FULL_VOICES, QUICK_VOICES, useSpeech, type Voice } from "./use-speech";

interface Props {
  name: string;
  source: string;
  /** The text around the diagram, which can say what happens in each step. */
  notes: string;
  palette: Palette;
  /** Go to the page after this one, or before it. */
  onNext?(): void;
  onPrevious?(): void;
  /** Begin with the live traffic. */
  startLive?: boolean;
  /** Keep the direction in the text, also where there is little width. */
  asWritten?: boolean;
}

const lengthOf = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
/** How long an arrow takes to draw itself, in milliseconds. */
const drawing = (scene: Scene, m: Moment) => Math.max(0, ...m.edges.map((i) => Math.min(1300, Math.max(450, lengthOf(scene.edges[i]?.points ?? []) * 2))));
const reading = (text: string) => 1500 + text.split(/\s+/).length * 300;

/** What a step is about: its services, its arrows and their labels, with a little around it. */
function placeOf(scene: Scene, m: Moment): Box | null {
  const edges = m.edges.flatMap((i) => scene.edges[i] ?? []);
  if (!edges.length) return null;
  const ends = new Set(edges.flatMap((e) => [e.from, e.to]));
  const boxes: Box[] = [
    ...[...scene.nodes, ...scene.groups].filter((n) => ends.has(n.id)),
    ...edges.flatMap((e) => [...e.points, ...(e.labelAt ? [e.labelAt] : [])].map((p) => ({ ...p, width: 0, height: 0 }))),
  ];
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  const around = 56;
  return { x: x - around, y: y - around, width: Math.max(...boxes.map((b) => b.x + b.width)) - x + around * 2, height: Math.max(...boxes.map((b) => b.y + b.height)) - y + around * 2 };
}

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
export function Stage({ name, source, notes, palette, onNext, onPrevious, startLive = false, asWritten }: Props) {
  const phone = useMedia("(max-width: 767px)");
  const { scene, error, diagram } = useDiagram(source, phone && !asWritten ? "down" : undefined);
  const plan = useMemo(() => planOf(diagram), [diagram]);
  const [live, setLive] = useState(startLive);
  const tour = useHost((s) => s.play !== undefined);
  const modes = hasTraffic(plan) && !tour && <ModeSwitch live={live} onChange={setLive} />;
  if (scene && live && modes) return <Live key={source} {...{ name, palette, scene, plan, modes }} usual={usualRate(diagram)} />;
  if (scene) return <Steps key={source} {...{ name, source, notes, palette, onNext, onPrevious, scene, modes }} />;
  return <div role="status" className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">{error ? `This diagram cannot be drawn: ${error}` : "Drawing…"}</div>;
}

function Steps({ name, source, notes, palette, onNext, onPrevious, scene, modes }: Props & { scene: Scene; modes: React.ReactNode }) {
  const moments = useMemo(() => momentsOf(source, notes), [source, notes]);
  /** 0 is the whole diagram, before the first step. */
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => !!useHost.getState().play);
  const last = moments.length;
  const moment = moments[at - 1] as Moment | undefined;
  const { speaker, follow, steps, set } = useUi();
  const wide = useMedia("(min-width: 1024px)");
  /** Beside the diagram there is no room on a small screen. */
  const listed = steps === null ? (wide ? "right" : "off") : steps === "right" && !wide ? "bottom" : steps;
  /** Counts how often a step was asked for, to show the same one again. */
  const [turn, setTurn] = useState(0);
  const host = useHost();
  /** Md2Magic shows it on the way through a file, and has the buttons. */
  const tour = host.play !== undefined;
  /** The step that was clicked. It is said even where a tour is paused, or would only show it. */
  const [asked, setAsked] = useState(-1);
  const lines = useMemo(() => {
    if (!tour) return linesOf(name, source, notes);
    const all = tourLinesOf(name, source, notes, false);
    return tourLinesOf(name, source, notes, host.brief).map((line, i) => (i === asked ? all[i] : line));
  }, [name, source, notes, tour, host.brief, asked]);
  const voice = tour ? ((host.play || asked === at) && lines[at] ? (host.voice as Voice) : "off") : speaker;
  const aloud = voice !== "off";
  /** The step that was read to its end. */
  const [spoken, setSpoken] = useState(-1);
  const { svg, view, fit, look, pan, zoom } = useView(scene, modes ? 60 : 28);
  const drag = useDrag(pan);

  const intro = useMemo(() => introOf(name, last, notes), [name, last, notes]);
  const say = lines[at] || (moment ?? intro).say;
  const { loading, waiting, progress, problem } = useSpeech({ voice, at, lines, playing, turn, onDone: setSpoken });
  /** Mute, and back to the voice from before. */
  const lastVoice = useRef<Voice>(speaker !== "off" ? speaker : hasNatural() ? DEFAULT_VOICE : "device");
  const choose = (v: Voice) => {
    if (v !== "off") lastVoice.current = v;
    set({ speaker: v });
  };

  const go = (to: number) => {
    setSpoken(-1);
    setAt(Math.max(0, Math.min(last, to)));
    setTurn((n) => n + 1);
  };
  const pick = (to: number) => {
    setAsked(to);
    go(to);
  };
  const next = () => (at < last ? go(at + 1) : onNext?.());
  const previous = () => (at > 0 ? go(at - 1) : onPrevious?.());
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (!last) return;
    if (at === 0 || at === last) go(1);
    setPlaying(true);
  };

  const place = useMemo(() => (moment ? placeOf(scene, moment) : null), [scene, moment]);
  // The first look is at all of it, which is where it is anyway.
  useEffect(() => {
    if (turn) look(follow ? place : null);
  }, [look, follow, place, turn]);

  const heard = spoken === at;
  const onward = useEffectEvent(() => {
    if (at < last) return next();
    setPlaying(false);
    look(null);
    if (tour) tell("played");
  });
  const [told, setTold] = useState(host.play);
  if (told !== host.play) {
    setTold(host.play);
    setAsked(-1);
    setPlaying(!!host.play);
  }
  useEffect(() => {
    if (tour) tell("saying", { text: say });
  }, [tour, say]);
  const drawn = moment ? drawing(scene, moment) : 0;
  useEffect(() => {
    // While the voice is still on its way, the step waits for it.
    if (!playing || waiting) return;
    // A voice that never says it is done must not stop everything.
    const wait = aloud ? (heard ? 600 : drawn + (isNatural(voice) ? 30_000 : 4000) + say.length * 130) : tour && host.brief ? drawn + 900 : drawn + reading(moment ? moment.text || say : intro.text || say);
    const timer = setTimeout(() => onward(), wait);
    return () => clearTimeout(timer);
  }, [playing, at, aloud, heard, drawn, say, moment, intro, waiting, voice, tour, host.brief, turn]);

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, [role=tablist], [role=menu]")) return;
    const onButton = !!(e.target as Element).closest?.("button, a");
    const key = e.key.toLowerCase();
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !onButton)) next();
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") previous();
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(last);
    else if (key === "p") toggle();
    else if (key === "v") choose(aloud ? "off" : lastVoice.current);
    else if (key === "z") set({ follow: !follow });
    else if (key === "f") fullScreen();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  /** While it is read aloud, the words that are said. */
  const words = moment ? (aloud && moment.told ? moment.say : moment.text) : intro.text;
  const still = calm();
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex min-h-0 flex-1">
      <div className="relative min-h-0 min-w-0 flex-1" data-stage="">
        <svg
          ref={svg}
          role="img"
          aria-label={`Diagram: ${name}`}
          className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
          style={{ background: palette.background }}
          {...drag}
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
              const id = `stage-${at}-${i}-${turn}`;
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
        {/* While it plays, nothing covers the diagram. */}
        {modes && <div inert={playing} className={`transition-opacity duration-300 motion-reduce:transition-none ${playing ? "opacity-0" : ""}`}>{modes}</div>}
        <VoiceStatus {...{ loading, waiting, problem }} progress={tour && !waiting ? null : progress} />
        <ZoomBar z={view.z} zoom={zoom} fit={fit} follow={follow} onFollow={last > 0 ? (on) => set({ follow: on }) : undefined} />
      </div>
      {listed === "right" && last > 0 && <StepList side="right" {...{ moments, intro, name, at, aloud }} onPick={pick} onSide={(side) => set({ steps: side })} />}
      </div>
      {listed === "bottom" && last > 0 && <StepList side="bottom" {...{ moments, intro, name, at, aloud }} onPick={pick} onSide={(side) => set({ steps: side })} canRight={wide} />}
      {last > 0 && (
        <div className="shrink-0 border-t bg-card px-3 pt-2.5 pb-3 sm:px-5">
          <div role="group" aria-label="Steps" className="flex h-4 items-center gap-1">
            {moments.map((m, i) => (
              <button key={i} type="button" aria-label={`Step ${i + 1}: ${m.title}`} aria-current={at === i + 1 ? "step" : undefined} title={`${i + 1}. ${m.title}`} onClick={() => pick(i + 1)} className="group h-4 min-w-0 flex-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className={`block h-1 rounded-full transition-colors group-hover:h-1.5 ${i < at ? "bg-primary" : "bg-muted-foreground/25"}`} />
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-x-4 gap-y-2 max-sm:flex-col max-sm:items-stretch">
            <div aria-live={aloud ? "off" : "polite"} className="flex h-14 min-w-0 flex-1 items-center gap-3">
              {moment ? <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground tabular-nums">{at}</span> : null}
              <div className="max-h-14 min-w-0 overflow-y-auto">
                <p className={words ? "text-sm text-muted-foreground" : "text-base font-semibold"}>{moment?.title ?? name}</p>
                <p className={words ? "text-base leading-snug font-medium text-balance" : "text-sm text-muted-foreground"}>{moment ? words : words || `${last} ${last === 1 ? "step" : "steps"}. Press Play, or go through them with the arrow keys.`}</p>
              </div>
            </div>
            {tour && listed === "off" && <StepsMenu listed={listed} canRight={wide} onSide={(side) => set({ steps: side })} />}
            {!tour && <div className="flex shrink-0 items-center gap-1.5 max-sm:justify-center">
              <StepsMenu listed={listed} canRight={wide} onSide={(side) => set({ steps: side })} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Read aloud" title={aloud ? "Voice (V to mute)" : "Read each step aloud (V)"} className={aloud ? "text-primary" : "text-muted-foreground"}>{aloud ? <Volume2 /> : <VolumeX />}</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end" className="w-64">
                  <DropdownMenuRadioGroup value={voice} onValueChange={(v) => choose(v as Voice)}>
                    <DropdownMenuRadioItem value="off">Muted</DropdownMenuRadioItem>
                    {canSpeak() && <DropdownMenuRadioItem value="device">Voice of this device</DropdownMenuRadioItem>}
                    {hasNatural() && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Natural and quick, in English. The first time downloads about 20 MB.</DropdownMenuLabel>
                        {QUICK_VOICES.map(([id, name, how]) => <DropdownMenuRadioItem key={id} value={id}>{name} <span className="text-muted-foreground">{how}</span></DropdownMenuRadioItem>)}
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Natural and fuller. Downloads about 90 MB once, and prepares the steps before it begins.</DropdownMenuLabel>
                        {FULL_VOICES.map(([id, name, how]) => <DropdownMenuRadioItem key={id} value={id}>{name} <span className="text-muted-foreground">{how}</span></DropdownMenuRadioItem>)}
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Your text stays in this browser.</DropdownMenuLabel>
                      </>
                    )}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="outline" size="icon" aria-label="Previous step" title="Previous (←)" disabled={at === 0 && !onPrevious} onClick={() => { setPlaying(false); previous(); }}><ChevronLeft /></Button>
              <Button className="w-24" title="Play or pause (P)" onClick={toggle}>{playing ? <><Pause /> Pause</> : at === last ? <><RotateCcw /> Again</> : <><Play /> Play</>}</Button>
              <Button variant="outline" size="icon" aria-label={at === last && onNext ? "Next page" : "Next step"} title={at === last && onNext ? "Next page (→)" : "Next (→)"} disabled={at === last && !onNext} onClick={() => { setPlaying(false); next(); }}><ChevronRight /></Button>
              <Button variant="ghost" size="icon" aria-label="Full screen" title="Full screen (F)" className="text-muted-foreground max-sm:hidden" onClick={fullScreen}><Maximize /></Button>
            </div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** How far the voice is, over the diagram so that nothing moves when it comes and goes. */
function VoiceStatus({ loading, waiting, progress, problem }: ReturnType<typeof useSpeech>) {
  if (!problem && loading === null && !progress) return null;
  const left = progress?.seconds ? `, about ${progress.seconds} s left` : "";
  const text = problem
    ? "The natural voice did not load, so this is your device's."
    : loading !== null
      ? `Getting the voice, ${loading}%. Only once.`
      : `${waiting ? "Preparing the voice" : "Voice"}: ${progress?.made} of ${progress?.of} ready${left}`;
  const percent = loading ?? (progress ? (progress.made / progress.of) * 100 : 0);
  return (
    <div role="status" className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-10.5rem)] rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground tabular-nums">
      {text}
      {!problem && <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} /></span>}
    </div>
  );
}
