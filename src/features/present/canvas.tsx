import { type PointerEvent, useRef } from "react";
import { Focus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Move the drawing by dragging it. */
export function useDrag(pan: (dx: number, dy: number) => void) {
  const grab = useRef<{ x: number; y: number } | null>(null);
  const end = () => { grab.current = null; };
  return {
    onPointerDown(e: PointerEvent) {
      grab.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      if (!grab.current || !e.isPrimary) return;
      pan(e.clientX - grab.current.x, e.clientY - grab.current.y);
      grab.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

export function ZoomBar({ z, zoom, fit, follow, onFollow }: { z: number; zoom(by: number): void; fit(): void; /** Whether it goes to each step by itself. */ follow?: boolean; onFollow?(on: boolean): void }) {
  return (
    <div className={`absolute right-3 bottom-3 flex items-center gap-0.5 rounded-xl border bg-popover p-1 shadow-sm ${onFollow ? "" : "max-sm:hidden"}`}>
      {onFollow && <Button variant="ghost" size="sm" aria-pressed={follow} title={`Go closer to each step (Z): ${follow ? "on" : "off"}`} className={`gap-1.5 text-xs ${follow ? "bg-accent text-foreground" : "text-muted-foreground"}`} onClick={() => onFollow(!follow)}><Focus className={follow ? "text-primary" : ""} /> Auto zoom <span className="text-muted-foreground">{follow ? "on" : "off"}</span></Button>}
      <div className="flex items-center gap-0.5 max-sm:hidden">
      <Button variant="ghost" size="sm" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>−</Button>
      <Button variant="ghost" size="sm" className="w-12 px-0 text-xs tabular-nums text-muted-foreground" aria-label="Fit to screen" title="Fit to screen" onClick={() => fit()}>{Math.round(z * 100)}%</Button>
      <Button variant="ghost" size="sm" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</Button>
      </div>
    </div>
  );
}

export function fullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  // The whole page, or its menus would stay behind.
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}
