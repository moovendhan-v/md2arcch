"use client";

import { useRef, type ReactNode } from "react";
import { useUi } from "@/stores/ui";

/**
 * Preview on the left and editor on the right, with a draggable divider on wide screens.
 * Narrow screens show one at a time. Both stay mounted so nothing is lost.
 */
export function Split({ editor, preview }: { editor: ReactNode; preview: ReactNode }) {
  const { view, split, setSplit } = useUi();
  const box = useRef<HTMLElement>(null);
  const dragging = useRef(false);

  return (
    <main ref={box} className="flex min-h-0 min-w-0 flex-1" style={{ "--split": `${split}%` } as React.CSSProperties}>
      {/* On narrow screens the split view shows the diagram. */}
      <section aria-label="Preview" className={`min-h-0 min-w-0 flex-1 ${view === "code" ? "hidden" : ""}`}>
        {preview}
      </section>
      {view === "split" && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize editor"
          aria-valuenow={Math.round(split)}
          aria-valuemin={20}
          aria-valuemax={70}
          tabIndex={0}
          className="relative z-10 hidden w-px shrink-0 cursor-col-resize touch-none bg-border outline-none after:absolute after:inset-y-0 after:-inset-x-1.5 hover:bg-ring focus-visible:bg-ring md:block"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragging.current = true;
          }}
          onPointerMove={(e) => {
            const r = box.current!.getBoundingClientRect();
            if (dragging.current) setSplit(((r.right - e.clientX) / r.width) * 100);
          }}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          onDoubleClick={() => setSplit(34)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplit(split + 2);
            if (e.key === "ArrowRight") setSplit(split - 2);
          }}
        />
      )}
      <section
        aria-label="Editor"
        className={`min-h-0 min-w-0 ${view === "diagram" ? "hidden" : view === "code" ? "flex-1" : "max-md:hidden md:w-(--split) md:shrink-0"}`}
      >
        {editor}
      </section>
    </main>
  );
}
