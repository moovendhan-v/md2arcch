"use client";

import { FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isDirty, useDocuments } from "@/stores/documents";

export function Sidebar() {
  const { docs, activeId, select, remove } = useDocuments();
  return (
    <nav aria-label="Documents" className="flex shrink-0 gap-1 overflow-auto border-b p-2 md:w-56 md:flex-col md:border-r md:border-b-0">
      {docs.map((d) => (
        <div key={d.id} className={`group flex shrink-0 items-center rounded-lg ${d.id === activeId ? "bg-accent" : ""}`}>
          <Button variant="ghost" className="min-w-0 flex-1 justify-start gap-2" aria-current={d.id === activeId} onClick={() => select(d.id)}>
            <FileText />
            <span className="truncate">{d.name}</span>
            {isDirty(d) && <span title="Uncommitted changes" className="size-1.5 shrink-0 rounded-full bg-amber-500" />}
          </Button>
          {docs.length > 1 && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${d.name}`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              onClick={() => confirm(`Delete "${d.name}" from this browser?`) && remove(d.id)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
    </nav>
  );
}
