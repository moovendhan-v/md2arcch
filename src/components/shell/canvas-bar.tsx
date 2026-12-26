"use client";

import { LayoutGrid, MoveUpRight, Plus, SquareDashed, Type } from "lucide-react";
import { SERVICE_TYPE, ServiceIcon } from "@/components/diagram/service-picker";
import { Button } from "@/components/ui/button";
import type { Service } from "@/data/services";

/** What a press on the canvas does. */
export type CanvasTool = "select" | "hand" | "boundary" | "connect" | "text";

const TOOLS: [id: CanvasTool, name: string, does: string, key: string, Icon: typeof Type][] = [
  ["boundary", "Box", "Draw a box around services", "B", SquareDashed],
  ["connect", "Arrow", "Drag from one service to another", "C", MoveUpRight],
  ["text", "Text", "Click where the text should be", "T", Type],
];
export const TOOL_KEYS: Record<string, CanvasTool> = { v: "select", h: "hand", ...Object.fromEntries(TOOLS.map(([id, , , key]) => [key.toLowerCase(), id])) };

/** Everything that can be put on the canvas, in one row above it. */
export function CanvasBar({ tool, onTool, grouped, off, onAdd, handy, onPick, open, onOpen }: {
  tool: CanvasTool;
  onTool(tool: CanvasTool): void;
  /** Only some kinds of diagrams have boundaries and loose text. */
  grouped: boolean;
  /** The canvas cannot be changed now. */
  off: boolean;
  onAdd(): void;
  /** The services that are used most, to click or drag. */
  handy: Service[];
  onPick(s: Service): void;
  /** Whether the panel with all icons is open. */
  open: boolean;
  onOpen(): void;
}) {
  return (
    <div role="toolbar" aria-label="Add to the diagram" className="flex shrink-0 items-center gap-1.5 border-b bg-background px-2 py-1.5">
      <Button size="sm" className="h-8 px-3" title="Search and add (/)" disabled={off} onClick={onAdd}><Plus /> Add</Button>
      {TOOLS.filter(([id]) => grouped || id === "connect").map(([id, name, does, key, Icon]) => (
        <Button key={id} variant="outline" size="sm" className="h-8 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary" aria-pressed={tool === id} title={`${does} (${key})`} disabled={off} onClick={() => onTool(tool === id ? "select" : id)}>
          <Icon /> {name}
        </Button>
      ))}
      <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
      {/* As many as fit; the rest wrap out of sight. */}
      <div className="flex h-8 min-w-0 flex-1 flex-wrap gap-1.5 overflow-hidden">
        {handy.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-label={`Add ${s.name}`}
            title={`${s.name}: click, or drag it onto the diagram`}
            disabled={off}
            draggable={!off}
            className="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-lg border bg-card outline-none hover:border-ring hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-40"
            onClick={() => onPick(s)}
            onDragStart={(e) => {
              e.dataTransfer.setData(SERVICE_TYPE, s.key);
              e.dataTransfer.effectAllowed = "copy";
            }}
          >
            <ServiceIcon service={s} size={20} />
          </button>
        ))}
      </div>
      <Button variant="ghost" size="sm" className="h-8 aria-pressed:bg-accent" aria-pressed={open} title="Every icon, and your own" onClick={onOpen}><LayoutGrid /> All icons</Button>
    </div>
  );
}
