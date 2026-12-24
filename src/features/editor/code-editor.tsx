"use client";

import { useRef } from "react";
import type { Problem } from "@/domain/dsl/types";

export function CodeEditor({ value, problems, onChange }: { value: string; problems: Problem[]; onChange(v: string): void }) {
  const gutter = useRef<HTMLDivElement>(null);
  const bad = new Set(problems.map((p) => p.line));

  return (
    <div className="flex size-full flex-col bg-card font-mono text-[13px] leading-6">
      <div className="flex min-h-0 flex-1">
        <div ref={gutter} aria-hidden className="w-11 shrink-0 overflow-hidden border-r py-3 text-right text-muted-foreground select-none">
          {value.split("\n").map((_, i) => (
            <div key={i} className={`pr-2 ${bad.has(i + 1) ? "bg-destructive/15 text-destructive" : ""}`}>{i + 1}</div>
          ))}
        </div>
        <textarea
          aria-label="Diagram source"
          className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 whitespace-pre outline-none"
          spellCheck={false}
          wrap="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onKeyDown={(e) => {
            if (e.key !== "Tab" || e.shiftKey) return;
            e.preventDefault();
            // execCommand keeps the browser's undo history.
            document.execCommand("insertText", false, "  ");
          }}
        />
      </div>
      {problems.length > 0 && (
        <ul role="status" className="max-h-28 shrink-0 overflow-auto border-t px-3 py-2 text-xs text-destructive">
          {problems.map((p, i) => (
            <li key={i}>Line {p.line}: {p.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
