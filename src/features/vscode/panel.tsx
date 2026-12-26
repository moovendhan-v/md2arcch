import { Activity, Play, X } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { useView } from "@/components/diagram/use-view";
import { Button } from "@/components/ui/button";
import { parse } from "@/domain/dsl/parse";
import type { Scene } from "@/domain/layout";
import { hasTraffic, planOf } from "@/domain/present/traffic";
import { PALETTES, type Palette } from "@/domain/render/palette";
import { blocksIn } from "@/domain/workspace/markdown";
import { useDrag, ZoomBar } from "@/features/present/canvas";
import { PageRow } from "@/features/present/page-row";
import { Stage } from "@/features/present/stage";
import { useDiagram } from "@/hooks/use-diagram";
import type { FromPanel, Mode, ToPanel } from "./protocol";

/** The diagrams of the file that is being written, beside it. */
export function Panel({ dark, tell }: { dark: boolean; tell(message: FromPanel): void }) {
  const [file, setFile] = useState<{ text: string; path: string } | null>(null);
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<Mode>("view");
  const hear = useEffectEvent(({ data }: MessageEvent<ToPanel>) => {
    if (data.type === "show") setFile(data);
    else if (data.type === "mode") {
      setAt(data.page);
      setMode(data.mode);
    }
    // While it is being presented, the cursor changes nothing.
    else if (data.type === "at" && mode === "view") setAt(data.page);
  });
  const ready = useEffectEvent(() => tell({ type: "ready" }));
  useEffect(() => {
    const listen = (e: MessageEvent) => hear(e);
    window.addEventListener("message", listen);
    ready();
    return () => window.removeEventListener("message", listen);
  }, []);
  useEffect(() => {
    if (mode === "view") return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setMode("view");
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mode]);

  const pages = useMemo(() => (file ? blocksIn(file.text, file.path) : []), [file]);
  const index = Math.max(0, Math.min(at, pages.length - 1));
  const page = pages[index];
  const live = useMemo(() => !!page && hasTraffic(planOf(parse(page.source).diagram)), [page]);
  if (!file) return null;
  const palette = PALETTES[dark ? "dark" : "light"];
  if (!page) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <h1 className="text-base font-semibold">There is no diagram in this file yet</h1>
        <p className="max-w-sm text-sm text-muted-foreground">Write one under a heading. It is drawn here while you type.</p>
        <pre className="rounded-lg border bg-card px-4 py-3 text-left font-mono text-xs leading-relaxed">{"```md2arch\nuser -> api -> db\n```"}</pre>
      </main>
    );
  }
  return (
    <div data-full="" className="flex h-dvh flex-col bg-background">
      <header className="flex h-11 shrink-0 items-center gap-1.5 border-b px-3">
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{page.name}</h1>
        {mode === "view" ? (
          <>
            {live && <Button variant="ghost" size="sm" onClick={() => setMode("live")}><Activity /> Live traffic</Button>}
            <Button variant="outline" size="sm" onClick={() => setMode("present")}><Play /> Present</Button>
          </>
        ) : <Button variant="ghost" size="sm" onClick={() => setMode("view")}><X /> Close</Button>}
      </header>
      <PageRow pages={pages} at={index} onPick={setAt} />
      {mode === "view" ? (
        <Viewer key={index} name={page.name} source={page.source} palette={palette} onLine={(line) => tell({ type: "line", page: index, line })} onDrawn={(shapes) => tell({ type: "drawn", page: index, shapes })} />
      ) : (
        <Stage key={`${index} ${mode}`} name={page.name} source={page.source} notes={`${page.before}\n${page.after}`} palette={palette} startLive={mode === "live"} asWritten onNext={index + 1 < pages.length ? () => setAt(index + 1) : undefined} onPrevious={index > 0 ? () => setAt(index - 1) : undefined} />
      )}
    </div>
  );
}

interface ViewerProps {
  name: string;
  source: string;
  palette: Palette;
  onLine(line: number): void;
  onDrawn(shapes: number): void;
}
function Viewer({ source, ...rest }: ViewerProps) {
  const { scene, diagram, problems, error } = useDiagram(source);
  const drawn = useEffectEvent((s: Scene) => rest.onDrawn(s.nodes.length + s.groups.length));
  useEffect(() => { if (scene) drawn(scene); }, [scene]);
  const lineOf = (kind: "node" | "group", id: string) => (kind === "node" ? diagram.nodes : diagram.groups).find((x) => x.id === id)?.line;
  const wrong = problems[0];
  return (
    <div className="relative min-h-0 flex-1">
      {scene ? <Drawn {...rest} scene={scene} lineOf={lineOf} /> : <p role="status" className="p-8 text-center text-sm text-muted-foreground">{error ? "" : "Drawing…"}</p>}
      {(wrong || error) && (
        <button type="button" disabled={!wrong} onClick={() => wrong && rest.onLine(wrong.line)} className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg border border-destructive/40 bg-popover px-3 py-1.5 text-left text-xs text-destructive shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {wrong ? `Line ${wrong.line}: ${wrong.message}` : `This diagram cannot be drawn: ${error}`}
        </button>
      )}
    </div>
  );
}

function Drawn({ name, scene, palette, onLine, lineOf }: Omit<ViewerProps, "source" | "onDrawn"> & { scene: Scene; lineOf(kind: "node" | "group", id: string): number | undefined }) {
  const { svg, view, fit, pan, zoom } = useView(scene, 28);
  const drag = useDrag(pan);
  /** Where it was pressed, and on what: a drag is no click. */
  const pressed = useRef<{ x: number; y: number; line?: number } | null>(null);
  const lineAt = (target: EventTarget) => {
    for (const kind of ["node", "group"] as const) {
      const id = (target as Element).closest(`[data-${kind}]`)?.getAttribute(`data-${kind}`);
      if (id) return lineOf(kind, id);
    }
  };
  return (
    <>
      <svg
        ref={svg}
        role="img"
        aria-label={`Diagram: ${name}`}
        data-viewer=""
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        style={{ background: palette.background }}
        {...drag}
        onPointerDown={(e) => {
          pressed.current = { x: e.clientX, y: e.clientY, line: lineAt(e.target) };
          drag.onPointerDown(e);
        }}
        onPointerUp={(e) => {
          drag.onPointerUp();
          const p = pressed.current;
          pressed.current = null;
          if (p?.line && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) onLine(p.line);
        }}
        onDoubleClick={() => fit()}
      >
        <style>{"[data-viewer] :is([data-node], [data-group]) { cursor: pointer } [data-viewer] [data-node]:hover { opacity: 0.8 }"}</style>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}><DiagramScene scene={scene} palette={palette} /></g>
      </svg>
      <ZoomBar z={view.z} zoom={zoom} fit={fit} />
    </>
  );
}
