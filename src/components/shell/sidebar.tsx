"use client";

import { Copy, Database, GitBranch, ListOrdered, MoreHorizontal, Network, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isDirty, useDocuments, type Doc } from "@/stores/documents";
import { useUi } from "@/stores/ui";

const ICONS: Record<string, typeof Network> = { flowchart: GitBranch, erd: Database, sequence: ListOrdered };

function remove(doc: Doc) {
  const { docs, remove, restore } = useDocuments.getState();
  const index = docs.findIndex((d) => d.id === doc.id);
  remove(doc.id);
  toast(`Deleted "${doc.name}"`, { action: { label: "Undo", onClick: () => restore(doc, index) }, duration: 8000 });
}

/** Services to add and the document list: a column on wide screens, a drawer on narrower ones. */
const TABS = [["services", "Services"], ["diagrams", "Diagrams"]] as const;

export function Sidebar({ open, onClose, onNew, services }: { open: boolean; onClose(): void; onNew(): void; services: ReactNode }) {
  const { docs, activeId, select, duplicate } = useDocuments();
  const { sidebar: column, tab, set } = useUi();
  return (
    <>
      {open && <div aria-hidden className="absolute inset-0 z-20 bg-black/30 lg:hidden" onClick={onClose} />}
      <nav
        aria-label="Sidebar"
        className={`w-64 shrink-0 flex-col border-r bg-muted max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:shadow-xl lg:w-60 lg:bg-muted/40 ${open ? "max-lg:flex" : "max-lg:hidden"} ${column ? "lg:flex" : "lg:hidden"}`}
      >
        <div role="tablist" aria-label="Sidebar" className="m-2 mb-0 grid grid-cols-2 rounded-lg bg-muted p-0.5">
          {TABS.map(([id, name]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="h-7 rounded-md text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm" onClick={() => set({ tab: id })}>
              {name}
            </button>
          ))}
        </div>
        {tab === "services" ? services : (
        <>
        <div className="p-2">
          <Button variant="outline" size="sm" className="w-full" onClick={onNew}><Plus /> New diagram</Button>
        </div>
        <ul className="min-h-0 flex-1 overflow-auto px-2 pb-2">
          {docs.map((d) => {
            const Icon = ICONS[/^\s*diagram\s+(\w+)/m.exec(d.source)?.[1] ?? ""] ?? Network;
            const active = d.id === activeId;
            return (
              <li key={d.id} className={`group mb-0.5 flex items-center rounded-lg border ${active ? "border-border bg-background shadow-sm" : "border-transparent"}`}>
                <Button
                  variant="ghost"
                  className="min-w-0 flex-1 justify-start gap-2"
                  aria-current={active}
                  onClick={() => {
                    select(d.id);
                    onClose();
                  }}
                >
                  <Icon />
                  <span className="truncate">{d.name}</span>
                  {isDirty(d) && <span title="Uncommitted changes" className="size-1.5 shrink-0 rounded-full bg-amber-500" />}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Options for ${d.name}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => duplicate(d.id)}><Copy /> Duplicate</DropdownMenuItem>
                    <DropdownMenuItem disabled={docs.length === 1} variant="destructive" onSelect={() => remove(d)}><Trash2 /> Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">Saved in this browser</p>
        </>
        )}
      </nav>
    </>
  );
}
