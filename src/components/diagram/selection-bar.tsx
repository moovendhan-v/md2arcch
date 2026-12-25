"use client";

import { ArrowLeftRight, Circle, Code2, Diamond, FolderInput, FolderOutput, Group, MoveHorizontal, Palette as PaletteIcon, Pencil, Plus, Shapes, Spline, Square, Cylinder, Trash2, Ungroup, MoveRight, Check, RectangleHorizontal } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { DiagramKind, Shape } from "@/domain/dsl/types";
import type { EdgeLook, Look } from "@/domain/editor/node-edit";
import type { Box, Scene } from "@/domain/layout/types";
import { SWATCHES } from "@/domain/render/palette";
import type { Selection } from "./selection";

/** What the canvas can do to the diagram. */
export interface CanvasActions {
  add(look: Look, from?: string): void;
  addGroup(around?: string): void;
  connect(from: string, to: string): void;
  rename(id: string, label: string): void;
  style(selection: Selection, look: Look): void;
  moveTo(id: string, group: string | null): void;
  edge(index: number, look: EdgeLook): void;
  remove(selection: Selection): void;
  pickIcon(): void;
  showCode(selection: Selection): void;
}

const SHAPES: [Shape, string, typeof Square][] = [
  ["box", "Box", RectangleHorizontal],
  ["pill", "Pill", Circle],
  ["diamond", "Decision", Diamond],
  ["cylinder", "Database", Cylinder],
];

/** A floating bar above a box on the canvas, or below it when there is no room. */
export function Anchored({ box, label, children }: { box: Box; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const area = el.offsetParent as HTMLElement;
    const x = Math.max(8, Math.min(box.x + box.width / 2 - el.offsetWidth / 2, area.clientWidth - el.offsetWidth - 8));
    const above = box.y - el.offsetHeight - 12;
    const y = above >= 8 ? above : Math.min(box.y + box.height + 40, area.clientHeight - el.offsetHeight - 64);
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
  return (
    <div ref={ref} role="toolbar" aria-label={label} className="absolute top-0 left-0 z-10 flex max-w-[calc(100%-16px)] items-center gap-0.5 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg max-sm:[&_button]:size-9">
      {children}
    </div>
  );
}

function Tool({ name, danger, pressed, onClick, children }: { name: string; danger?: boolean; pressed?: boolean; onClick?(): void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={name} title={name} aria-pressed={pressed} className={`${danger ? "hover:bg-destructive/10 hover:text-destructive" : ""} ${pressed ? "bg-primary/10 text-primary" : ""}`} onClick={onClick}>
      {children}
    </Button>
  );
}

const Divider = () => <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border" />;

function Colours({ value, onPick }: { value?: string; onPick(color: string | null): void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Colour" title="Colour">
          {value ? <span className="size-4 rounded-full border" style={{ background: value }} /> : <PaletteIcon />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="grid w-auto min-w-0 grid-cols-5 gap-1 p-2">
        <DropdownMenuItem aria-label="No colour" title="No colour" className="size-7 justify-center rounded-full border p-0" onSelect={() => onPick(null)}>
          <span className="h-px w-4 rotate-45 bg-muted-foreground" />
        </DropdownMenuItem>
        {SWATCHES.map(([name, color]) => (
          <DropdownMenuItem key={color} aria-label={name} title={name} className="size-7 justify-center rounded-full p-0 ring-ring focus:ring-2" style={{ background: color }} onSelect={() => onPick(color)}>
            {value === color && <Check className="text-white!" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EdgeLabel({ value, onSave }: { value: string; onSave(v: string): void }) {
  const [text, setText] = useState(value);
  return (
    <input
      aria-label="Connection label"
      placeholder="Add a label"
      className="h-7 w-28 min-w-0 rounded-md bg-muted px-2 text-base outline-none focus:ring-2 focus:ring-ring sm:text-sm"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== value && onSave(text.trim())}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(value);
      }}
    />
  );
}

export function SelectionBar({ scene, kind, selection, box, actions, onRename }: { scene: Scene; kind: DiagramKind; selection: Selection; box: Box; actions: CanvasActions; onRename(): void }) {
  const remove = <Tool name="Delete" danger onClick={() => actions.remove(selection)}><Trash2 /></Tool>;
  const code = <Tool name="Show in code" onClick={() => actions.showCode(selection)}><Code2 /></Tool>;

  if (selection.kind === "edge") {
    const e = scene.edges[selection.index];
    const arrow = e.both ? "<->" : e.dashed ? "-->" : "->";
    const set = (look: EdgeLook) => actions.edge(selection.index, look);
    return (
      <Anchored box={box} label="Connection">
        <EdgeLabel key={`${selection.index}:${e.label}`} value={e.label ?? ""} onSave={(label) => set({ label })} />
        <Divider />
        <Tool name="Solid" pressed={arrow === "->"} onClick={() => set({ arrow: "->" })}><MoveRight /></Tool>
        <Tool name="Dashed" pressed={arrow === "-->"} onClick={() => set({ arrow: "-->" })}><Spline strokeDasharray="4 3" /></Tool>
        {kind !== "sequence" && <Tool name="Both ways" pressed={arrow === "<->"} onClick={() => set({ arrow: "<->" })}><MoveHorizontal /></Tool>}
        <Tool name="Reverse" onClick={() => set({ reverse: true })}><ArrowLeftRight /></Tool>
        <Divider />
        {remove}
      </Anchored>
    );
  }

  if (selection.kind === "group") {
    const g = scene.groups.find((x) => x.id === selection.id)!;
    return (
      <Anchored box={box} label="Group">
        <Tool name="Rename" onClick={onRename}><Pencil /></Tool>
        <Colours value={g.color} onPick={(color) => actions.style(selection, { color })} />
        <Tool name="Add a node inside" onClick={() => actions.add({})}><Plus /></Tool>
        <Divider />
        {code}
        <Tool name="Ungroup" onClick={() => actions.remove(selection)}><Ungroup /></Tool>
      </Anchored>
    );
  }

  const n = scene.nodes.find((x) => x.id === selection.id)!;
  const Current = SHAPES.find(([s]) => s === n.shape)![2];
  return (
    <Anchored box={box} label="Node">
      <Tool name="Rename" onClick={onRename}><Pencil /></Tool>
      <Tool name="Icon" onClick={actions.pickIcon}><Shapes /></Tool>
      <Colours value={n.color} onPick={(color) => actions.style(selection, { color })} />
      {!n.fields && kind !== "sequence" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Shape" title="Shape"><Current /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {SHAPES.map(([shape, name, Icon]) => (
              <DropdownMenuItem key={shape} onSelect={() => actions.style(selection, { shape })}><Icon /> {name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {kind !== "sequence" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Group" title="Group"><Group /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-auto max-w-64">
            <DropdownMenuItem onSelect={() => actions.addGroup(n.id)}><Plus /> New group around this</DropdownMenuItem>
            {(n.parent || scene.groups.length > 0) && <DropdownMenuSeparator />}
            {scene.groups.filter((g) => g.id !== n.parent).map((g) => (
              <DropdownMenuItem key={g.id} onSelect={() => actions.moveTo(n.id, g.id)}><FolderInput /> Move to {g.label}</DropdownMenuItem>
            ))}
            {n.parent && <DropdownMenuItem onSelect={() => actions.moveTo(n.id, null)}><FolderOutput /> Take out of its group</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Divider />
      {code}
      {remove}
    </Anchored>
  );
}
