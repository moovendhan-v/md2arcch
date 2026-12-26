"use client";

import { ArrowLeftRight, Circle, Code2, Copy, Diamond, FolderInput, FolderOutput, Group, MoveHorizontal, Palette as PaletteIcon, Pencil, Plus, Route, Shapes, Spline, Square, Cylinder, Trash2, Ungroup, MoveRight, Type, Check, RectangleHorizontal } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Service } from "@/data/services";
import type { DiagramEdge, DiagramKind, Shape } from "@/domain/dsl/types";
import { isCard } from "@/domain/layout/size";
import { isStep } from "@/domain/editor/steps";
import type { EdgeLook, Look, Place } from "@/domain/editor/node-edit";
import type { Box, Point, Scene } from "@/domain/layout/types";
import { SWATCHES } from "@/domain/render/palette";
import type { Selection } from "./selection";

/** What the canvas can do to the diagram. */
export interface CanvasActions {
  /** Add a service, or a boundary, and select it. */
  add(service: Service, place: Place): void;
  /** Put a service in the middle of a connection. */
  insert(edge: number, service: Service): void;
  /** Turn a node into another service. */
  replace(id: string, service: Service): void;
  /** Draw a boundary around nodes or a group. */
  wrap(ids: string[], boundary: Service): void;
  duplicate(id: string): void;
  /** Add free text and ask for its words. */
  write(place: Place): void;
  /** `at`: the dots it was drawn between, where they matter. */
  connect(from: string, to: string, at?: Pick<DiagramEdge, "fromAt" | "toAt">): void;
  rename(id: string, label: string): void;
  style(selection: Selection, look: Look): void;
  /** Move things by hand, in steps from where they are. */
  move(ids: string[], dx: number, dy: number): void;
  /** Into a group, or out of all with null. `at` is where in there it should stand. */
  moveTo(id: string, group: string | null, at?: Point): void;
  edge(index: number, look: EdgeLook): void;
  /** Deleting a group keeps what is in it, unless `deep`. */
  remove(selection: Selection, deep?: boolean): void;
  /** Number the connections in the order of the flow, or take the numbers away. */
  number(clear?: boolean): void;
  showCode(selection: Selection): void;
}

const SHAPES: [Shape, string, typeof Square][] = [
  ["box", "Box", RectangleHorizontal],
  ["pill", "Pill", Circle],
  ["diamond", "Decision", Diamond],
  ["cylinder", "Database", Cylinder],
  ["text", "Text only", Type],
];

/** A floating bar above a box on the canvas, or below it when there is no room. */
export function Anchored({ box, label, plain, children }: { box: Box; label: string; plain?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const area = el.offsetParent as HTMLElement;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const clamp = (v: number, size: number, room: number) => Math.max(8, Math.min(v, room - size - 8));
    let x = clamp(box.x + box.width / 2 - w / 2, w, area.clientWidth);
    let y = box.y - h - 12;
    if (plain) {
      y = box.y + box.height + 8;
      if (y + h > area.clientHeight - 8) {
        // No room below: beside it, so that it stays in sight.
        y = clamp(box.y, h, area.clientHeight);
        const right = box.x + box.width + 28;
        x = right + w < area.clientWidth ? right : clamp(box.x - w - 12, w, area.clientWidth);
      }
    } else if (y < 8) y = Math.min(box.y + box.height + 40, area.clientHeight - h - 64);
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
  return (
    <div ref={ref} role={plain ? undefined : "toolbar"} aria-label={plain ? undefined : label} className={plain ? "absolute top-0 left-0 z-30" : "absolute top-0 left-0 z-10 flex max-w-[calc(100%-16px)] items-center gap-0.5 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg max-sm:[&_button]:min-h-9 max-sm:[&_button]:min-w-9"}>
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

/** The number of a step: 1, 2, 3a. Empty takes it away. */
function StepInput({ value, onSave }: { value: string; onSave(v: string | null): void }) {
  const [text, setText] = useState(value);
  const typed = text.trim().toLowerCase().replace(/[.)]$/, "");
  const bad = !!typed && !isStep(typed);
  return (
    <input
      aria-label="Step number"
      title="Step number, such as 1, 2, 3a or 3b"
      placeholder="#"
      aria-invalid={bad}
      className={`h-7 min-w-0 shrink-0 rounded-full text-center text-base font-semibold outline-none focus:ring-2 focus:ring-ring aria-invalid:ring-2 aria-invalid:ring-destructive sm:text-xs ${value ? "w-9 bg-primary text-primary-foreground" : "w-8 border border-dashed bg-transparent"}`}
      value={text}
      maxLength={5}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => (bad ? setText(value) : typed !== value && onSave(typed || null))}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(value);
      }}
    />
  );
}

interface Props {
  scene: Scene;
  kind: DiagramKind;
  selection: Selection;
  box: Box;
  actions: CanvasActions;
  onRename(): void;
  /** Ask for a service to put after, in, or in place of what is selected. */
  onAsk(what: "inside" | "between" | "replace" | "wrap"): void;
}

/** Groups that something can move to, and a way out of the one it is in. */
function MoveMenu({ id, scene, parent, actions, onWrap }: { id: string; scene: Scene; parent?: string; actions: CanvasActions; onWrap(): void }) {
  const within = (g: string | undefined): boolean => !!g && (g === id || within(scene.groups.find((x) => x.id === g)?.parent));
  const targets = scene.groups.filter((g) => g.id !== parent && !within(g.id));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Boundary" title="Boundary"><Group /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto max-w-64">
        <DropdownMenuItem onSelect={() => setTimeout(onWrap, 50)}><Plus /> Draw a boundary around it…</DropdownMenuItem>
        {(parent || targets.length > 0) && <DropdownMenuSeparator />}
        {targets.map((g) => (
          <DropdownMenuItem key={g.id} onSelect={() => actions.moveTo(id, g.id)}><FolderInput /> Move to {g.label}</DropdownMenuItem>
        ))}
        {parent && <DropdownMenuItem onSelect={() => actions.moveTo(id, null)}><FolderOutput /> Move out</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SelectionBar({ scene, kind, selection, box, actions, onRename, onAsk }: Props) {
  const remove = <Tool name="Delete" danger onClick={() => actions.remove(selection)}><Trash2 /></Tool>;
  const code = <Tool name="Show in code" onClick={() => actions.showCode(selection)}><Code2 /></Tool>;

  if (selection.kind === "many") {
    return (
      <Anchored box={box} label="Selected nodes">
        <span className="px-2 text-xs whitespace-nowrap text-muted-foreground">{selection.ids.length} selected</span>
        <Button variant="ghost" size="sm" onClick={() => onAsk("wrap")}><Group /> Draw a boundary</Button>
        <Colours onPick={(color) => actions.style(selection, { color })} />
        <Divider />
        {remove}
      </Anchored>
    );
  }

  if (selection.kind === "edge") {
    const e = scene.edges[selection.index];
    const arrow = e.both ? "<->" : e.dashed ? "-->" : "->";
    const set = (look: EdgeLook) => actions.edge(selection.index, look);
    return (
      <Anchored box={box} label="Connection">
        {kind !== "erd" && <StepInput key={`step:${selection.index}:${e.step}`} value={e.step ?? ""} onSave={(step) => set({ step })} />}
        <EdgeLabel key={`label:${selection.index}:${e.label}`} value={e.label ?? ""} onSave={(label) => set({ label })} />
        {kind !== "sequence" && kind !== "erd" && <Tool name="Insert a service here" onClick={() => onAsk("between")}><Plus /></Tool>}
        <Divider />
        <Tool name="Solid" pressed={arrow === "->"} onClick={() => set({ arrow: "->" })}><MoveRight /></Tool>
        <Tool name="Dashed" pressed={arrow === "-->"} onClick={() => set({ arrow: "-->" })}><Spline strokeDasharray="4 3" /></Tool>
        {kind !== "sequence" && <Tool name="Both ways" pressed={arrow === "<->"} onClick={() => set({ arrow: "<->" })}><MoveHorizontal /></Tool>}
        <Colours value={e.color} onPick={(color) => set({ color })} />
        <Tool name="Reverse" onClick={() => set({ reverse: true })}><ArrowLeftRight /></Tool>
        {(e.fromAt || e.toAt) && <Tool name="Straighten: let it find its own way" onClick={() => set({ fromAt: null, toAt: null, path: null })}><Route /></Tool>}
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
        <Tool name="Add inside" onClick={() => onAsk("inside")}><Plus /></Tool>
        <MoveMenu id={g.id} scene={scene} parent={g.parent} actions={actions} onWrap={() => onAsk("wrap")} />
        <Divider />
        {code}
        <Tool name="Ungroup, keep contents" onClick={() => actions.remove(selection)}><Ungroup /></Tool>
        <Tool name="Delete with contents" danger onClick={() => actions.remove(selection, true)}><Trash2 /></Tool>
      </Anchored>
    );
  }

  const n = scene.nodes.find((x) => x.id === selection.id)!;
  const Current = SHAPES.find(([s]) => s === n.shape)![2];
  return (
    <Anchored box={box} label="Node">
      <Tool name="Rename" onClick={onRename}><Pencil /></Tool>
      {kind !== "erd" && <Tool name="Change service" onClick={() => onAsk("replace")}><Shapes /></Tool>}
      <Colours value={n.color} onPick={(color) => actions.style(selection, { color })} />
      {!n.fields && !isCard(n, kind) && kind !== "sequence" && (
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
      {(kind === "architecture" || kind === "flowchart") && <MoveMenu id={n.id} scene={scene} parent={n.parent} actions={actions} onWrap={() => onAsk("wrap")} />}
      <Tool name="Duplicate" onClick={() => actions.duplicate(n.id)}><Copy /></Tool>
      <Divider />
      {code}
      {remove}
    </Anchored>
  );
}
