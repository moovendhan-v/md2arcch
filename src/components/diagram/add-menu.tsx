"use client";

import { Group, Plus, Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { DiagramKind } from "@/domain/dsl/types";
import type { Look } from "@/domain/editor/node-edit";
import { NodeIcon } from "./node-icon";

const ITEMS: Record<DiagramKind, Look[]> = {
  architecture: [
    { label: "Service", icon: "server" },
    { label: "Database", icon: "database", shape: "cylinder" },
    { label: "Queue", icon: "queue" },
    { label: "Function", icon: "function" },
    { label: "Web app", icon: "web" },
    { label: "Users", icon: "users" },
  ],
  flowchart: [{ label: "Step" }, { label: "Decision", shape: "diamond" }, { label: "Start or end", shape: "pill" }, { label: "Data", icon: "database", shape: "cylinder" }],
  erd: [{ label: "Table" }],
  sequence: [{ label: "Participant", icon: "server" }, { label: "Person", icon: "user" }],
};
const SHAPE_ICON = { box: "box", diamond: "workflow", pill: "box", cylinder: "database" };

export function AddMenu({ kind, onAdd, onGroup, onIcons }: { kind: DiagramKind; onAdd(look: Look): void; onGroup(): void; onIcons(): void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="absolute top-3 left-3 z-10 shadow-md"><Plus /> Add</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-48">
        {ITEMS[kind].map((look) => (
          <DropdownMenuItem key={look.label} onSelect={() => onAdd(look)}>
            <svg width={16} height={16} aria-hidden><NodeIcon name={look.icon ?? SHAPE_ICON[look.shape ?? "box"]} x={0} y={0} size={16} color="currentColor" /></svg>
            {look.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {(kind === "architecture" || kind === "flowchart") && <DropdownMenuItem onSelect={onGroup}><Group /> Group</DropdownMenuItem>}
        <DropdownMenuItem onSelect={onIcons}><Shapes /> All icons…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
