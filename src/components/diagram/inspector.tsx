"use client";

import { ArrowLeft, ArrowRight, Code2, Shapes, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Scene } from "@/domain/layout/types";

interface Props {
  scene: Scene;
  node: Scene["nodes"][number];
  onSelect(id: string | null): void;
  onRename(label: string): void;
  onIcon(): void;
  onShowCode(): void;
}

/** Details of the selected node. */
export function Inspector({ scene, node, onSelect, onRename, onIcon, onShowCode }: Props) {
  const [label, setLabel] = useState(node.label);
  const name = (id: string) => scene.nodes.find((n) => n.id === id)?.label ?? scene.groups.find((g) => g.id === id)?.label ?? id;
  const links = scene.edges.flatMap((e) =>
    e.from === node.id ? [{ id: e.to, out: true, label: e.label }] : e.to === node.id ? [{ id: e.from, out: false, label: e.label }] : [],
  );
  const save = () => label.trim() && label.trim() !== node.label && onRename(label.trim());

  return (
    <aside aria-label="Node details" className="absolute inset-x-3 bottom-16 flex max-h-[48%] flex-col gap-2 rounded-xl border bg-popover/95 p-3 text-sm shadow-xl backdrop-blur animate-in fade-in-0 slide-in-from-bottom-2 sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-auto sm:max-h-[70%] sm:w-64">
      <div className="flex items-center justify-between gap-2">
        <code className="truncate text-xs text-muted-foreground">{node.id}</code>
        <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={() => onSelect(null)}><X /></Button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Input aria-label="Node label" value={label} onChange={(e) => setLabel(e.target.value)} onBlur={save} />
      </form>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onIcon}><Shapes /> Icon</Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={onShowCode}><Code2 /> Code</Button>
      </div>
      <p className="text-xs font-medium text-muted-foreground">{links.length ? "Connections" : "No connections"}</p>
      {links.length > 0 && (
        <ul className="min-h-0 overflow-auto">
          {links.map((l, i) => (
            <li key={i}>
              <Button variant="ghost" size="sm" className="w-full justify-start gap-2" disabled={!scene.nodes.some((n) => n.id === l.id)} onClick={() => onSelect(l.id)}>
                {l.out ? <ArrowRight aria-label="to" /> : <ArrowLeft aria-label="from" />}
                <span className="truncate">{name(l.id)}</span>
                {l.label && <span className="ml-auto truncate text-xs text-muted-foreground">{l.label}</span>}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
