"use client";

import { useState } from "react";
import { NodeIcon } from "@/components/diagram/node-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ICON_NAMES } from "@/domain/icons/registry";

export function IconDialog({ open, onOpenChange, onPick, about = "Sets the icon of the node on the current line, or adds a new node." }: { about?: string; open: boolean; onOpenChange(v: boolean): void; onPick(name: string): void }) {
  const [filter, setFilter] = useState("");
  const shown = ICON_NAMES.filter((n) => n.includes(filter.trim().toLowerCase()));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Icons</DialogTitle>
          <DialogDescription>{about}</DialogDescription>
        </DialogHeader>
        <Input aria-label="Search icons" placeholder="Search" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="grid max-h-72 grid-cols-3 gap-1 overflow-auto sm:grid-cols-4">
          {shown.map((name) => (
            <li key={name}>
              <Button variant="ghost" className="h-auto w-full flex-col gap-1.5 py-2 text-xs" onClick={() => onPick(name)}>
                <svg width={20} height={20} aria-hidden>
                  <NodeIcon name={name} x={0} y={0} color="currentColor" />
                </svg>
                <span className="max-w-full truncate">{name}</span>
              </Button>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="text-sm text-muted-foreground">No icons match.</p>}
      </DialogContent>
    </Dialog>
  );
}
