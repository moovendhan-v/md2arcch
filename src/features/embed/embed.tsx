"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PALETTES } from "@/domain/render/palette";
import { parseBook } from "@/domain/workspace/markdown";
import { tourLinesOf } from "@/domain/present/moments";
import { Drawing } from "@/features/document/paper";
import { PageRow } from "@/features/present/page-row";
import { Stage } from "@/features/present/stage";
import { useAhead, useEarlyVoice, type Voice } from "@/features/present/use-speech";
import { useUi } from "@/stores/ui";
import { hearHost, tell, useHost } from "./host";
import { makeFor } from "./voices";

/**
 * Diagrams inside another page, such as Md2Magic's. That page sends the Markdown with
 * `{ type: "md2magic:show", md, mode: "view" | "present" | "live", dark }` once it has heard `md2magic:ready`, and hears
 * `{ type: "md2magic:size", height }`, `md2magic:shown` when the presenter is on the screen,
 * and `md2magic:close`.
 *
 * With `{ type: "md2magic:voice", voice, play?, brief? }` that page makes the voices: it hears `md2magic:say` with
 * `{ id, text, voice }`, and answers `{ type: "md2magic:said", id, audio }`. With `play`, the diagram is part of a tour:
 * it plays by itself, and says `md2magic:played` at the end. An empty frame makes voices for the page (voices.ts).
 * `{ type: "md2magic:lines", id, md, brief }` asks what a tour would say, and is answered with `{ type: "md2magic:lines", id, lines }`.
 * Nothing here reads an account or a repository.
 */
interface Show {
  md: string;
  mode: "view" | "present" | "live";
  dark: boolean;
}

export function Embed() {
  const [show, setShow] = useState<Show | null>(null);
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void useUi.persist.rehydrate();
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent || hearHost(e.data) || makeFor(e.data)) return;
      if (e.data?.type === "md2magic:lines" && typeof e.data.md === "string") {
        const { id, md, brief } = e.data;
        return tell("lines", { id, lines: parseBook(md).pages.flatMap((p) => tourLinesOf(p.name, p.source, `${p.before}\n${p.after}`, brief === true)).filter(Boolean) });
      }
      if (e.data?.type !== "md2magic:show" || typeof e.data.md !== "string") return;
      const { md, mode, dark } = e.data;
      // Only here: it is not the theme someone chose for md2arch.
      document.documentElement.classList.toggle("dark", !!dark);
      setShow({ md, mode: mode === "present" || mode === "live" ? mode : "view", dark: !!dark });
    };
    // The voice is chosen in the presenter, which Md2Magic opens in a frame of its own.
    const changed = (e: StorageEvent) => e.key === useUi.persist.getOptions().name && void useUi.persist.rehydrate();
    window.addEventListener("message", hear);
    window.addEventListener("storage", changed);
    tell("ready");
    return () => {
      window.removeEventListener("message", hear);
      window.removeEventListener("storage", changed);
    };
  }, []);

  const full = !!show && show.mode !== "view";
  useEffect(() => {
    const el = root.current;
    if (!el || full) return;
    const watch = new ResizeObserver(() => tell("size", { height: Math.ceil(el.getBoundingClientRect().height) }));
    watch.observe(el);
    return () => watch.disconnect();
  }, [full, show === null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && tell("close");
    window.addEventListener("keydown", close);
    // The frame after the next one: by then this one is painted.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => tell("shown"))));
    return () => {
      window.removeEventListener("keydown", close);
      cancelAnimationFrame(frame);
    };
  }, [full]);

  const pages = useMemo(() => (show ? parseBook(show.md).pages : []), [show]);
  const own = useUi((s) => s.speaker);
  const tour = useHost((s) => s.play !== undefined);
  const { voice: given, brief } = useHost();
  const voice = tour ? (given as Voice) : own;
  useAhead(pages, voice, tour ? (brief ? "brief" : "full") : undefined);
  useEarlyVoice(pages.length > 0 && voice === "off");
  if (!show) return null;
  const palette = PALETTES[show.dark ? "dark" : "light"];
  const page = pages[Math.min(at, pages.length - 1)];
  if (!page) return <div ref={root} className="p-6 text-sm text-muted-foreground">There is no diagram here.</div>;
  if (full) {
    return (
      <div data-full="" className="flex h-dvh flex-col bg-background">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3 sm:px-5">
          <h1 className="min-w-0 truncate text-sm font-semibold">{page.name}</h1>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => tell("close")}><X /> Close</Button>
        </header>
        <PageRow pages={pages} at={at} onPick={setAt} />
        <Stage key={at} name={page.name} source={page.source} notes={`${page.before}\n${page.after}`} palette={palette} startLive={show.mode === "live"} onNext={at + 1 < pages.length ? () => setAt(at + 1) : undefined} onPrevious={at > 0 ? () => setAt(at - 1) : undefined} />
      </div>
    );
  }
  return (
    <div ref={root} className="flow-root px-4 sm:px-6" style={{ background: palette.background }}>
      {pages.map((p, i) => <Drawing key={i} page={p} palette={palette} />)}
    </div>
  );
}
