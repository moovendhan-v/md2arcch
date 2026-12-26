"use client";

import { useEffect, useMemo, useState } from "react";
import { parse } from "@/domain/dsl/parse";
import type { Direction } from "@/domain/dsl/types";
import { layout, layoutNow, type Scene } from "@/domain/layout";

/** Parse on every change; lay out after a short pause and keep the last good drawing. */
export function useDiagram(source: string, direction?: Direction) {
  const parsed = useMemo(() => parse(source), [source]);
  const { problems } = parsed;
  // The drawing can be turned to suit the screen without touching the text.
  const diagram = useMemo(() => {
    const d = parsed.diagram;
    if (!direction || direction === d.direction) return d;
    // What was moved by hand was moved in the direction it is written in.
    return { ...d, direction, nodes: d.nodes.map((n) => ({ ...n, move: undefined })), groups: d.groups.map((g) => ({ ...g, move: undefined })) };
  }, [parsed, direction]);
  // Moving something by hand needs no new layout, so it shows without a wait.
  const now = useMemo(() => layoutNow(diagram), [diagram]);
  const [result, setResult] = useState<{ scene: Scene | null; error: string | null }>({ scene: null, error: null });

  if (now && result.scene !== now) setResult({ scene: now, error: null });

  useEffect(() => {
    if (now) return;
    let stale = false;
    const timer = setTimeout(() => {
      layout(diagram).then(
        (scene) => !stale && setResult({ scene, error: null }),
        (e) => !stale && setResult((r) => ({ scene: r.scene, error: e instanceof Error ? e.message : "Layout failed" })),
      );
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [diagram, now]);

  return { diagram, problems, /** The direction in the text. */ written: parsed.diagram.direction, ...result };
}
