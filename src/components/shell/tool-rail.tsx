"use client";

import { CircleHelp, Hand, ImagePlus, MousePointer2, MoveUpRight, Plus, Shapes, Square, Type } from "lucide-react";
import type { ReactNode } from "react";

/** What a press on the canvas does. */
export type CanvasTool = "select" | "hand" | "boundary" | "connect" | "text";

const TOOLS: [id: CanvasTool, name: string, key: string, Icon: typeof Hand][] = [
  ["select", "Select and move", "V", MousePointer2],
  ["hand", "Move the view", "H", Hand],
  ["boundary", "Draw a boundary", "B", Square],
  ["connect", "Connect two services", "C", MoveUpRight],
  ["text", "Write text", "T", Type],
];
export const TOOL_KEYS = Object.fromEntries(TOOLS.map(([id, , key]) => [key.toLowerCase(), id])) as Record<string, CanvasTool>;

function Item({ name, pressed, disabled, onClick, children }: { name: string; pressed?: boolean; disabled?: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      disabled={disabled}
      className="flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 aria-pressed:bg-primary/10 aria-pressed:text-primary [&_svg]:size-[18px]"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** The tools at the edge of the canvas. */
export function ToolRail({ tool, onTool, grouped, off, onAdd, panel, onPanel, onHelp }: {
  tool: CanvasTool;
  onTool(tool: CanvasTool): void;
  /** Only some kinds of diagrams have boundaries and loose text. */
  grouped: boolean;
  /** The canvas cannot be changed now. */
  off: boolean;
  onAdd(): void;
  panel: "library" | "mine" | null;
  onPanel(panel: "library" | "mine"): void;
  onHelp(): void;
}) {
  return (
    <nav aria-label="Tools" className="flex w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r bg-background py-2 [scrollbar-width:none]">
      <Item name="Add a service (/)" disabled={off} onClick={onAdd}><Plus /></Item>
      {TOOLS.map(([id, name, key, Icon]) => <Item key={id} name={`${name} (${key})`} pressed={tool === id} disabled={(off && id !== "select" && id !== "hand") || (!grouped && (id === "boundary" || id === "text"))} onClick={() => onTool(id)}><Icon /></Item>)}
      <span aria-hidden className="my-1 h-px w-6 shrink-0 bg-border" />
      <Item name="Icons and services" pressed={panel === "library"} onClick={() => onPanel("library")}><Shapes /></Item>
      <Item name="My icons" pressed={panel === "mine"} onClick={() => onPanel("mine")}><ImagePlus /></Item>
      <span className="flex-1" />
      <Item name="Syntax and shortcuts" onClick={onHelp}><CircleHelp /></Item>
    </nav>
  );
}
