"use client";

import { useEffect, useMemo, useState } from "react";
import { parse } from "@/domain/dsl/parse";
import { layout, type Scene } from "@/domain/layout";

/** Parse on every change; lay out after a short pause and keep the last good drawing. */
export function useDiagram(source: string) {
  const { diagram, problems } = useMemo(() => parse(source), [source]);
  const [result, setResult] = useState<{ scene: Scene | null; error: string | null }>({ scene: null, error: null });

  useEffect(() => {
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
  }, [diagram]);

  return { diagram, problems, ...result };
}
