"use client";

import { ArrowLeft, ArrowRight, Copy, Database, GitBranch, ListOrdered, MoreHorizontal, Network, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { pagesIn, selectActive, selectSpace, useDocuments, type Doc } from "@/stores/documents";

const ICONS: Record<string, typeof Network> = { flowchart: GitBranch, erd: Database, sequence: ListOrdered };

export function PageIcon({ page, className }: { page: Doc; className?: string }) {
  const Icon = ICONS[/^\s*diagram\s+(\w+)/m.exec(page.source)?.[1] ?? ""] ?? Network;
  return <Icon className={className} />;
}

function remove(page: Doc) {
  const { docs, spaces, remove, restore } = useDocuments.getState();
  const index = docs.findIndex((d) => d.id === page.id);
  const space = spaces.find((s) => s.id === page.space)!;
  remove(page.id);
  toast(`Deleted "${page.name}"`, { action: { label: "Undo", onClick: () => restore(space, [page], index) }, duration: 8000 });
}

/** The pages of the open workspace. They are all kept in its one file. */
export function PageTabs({ onAdd }: { onAdd(): void }) {
  const docs = useDocuments((s) => s.docs);
  const space = useDocuments(selectSpace);
  const active = useDocuments(selectActive);
  const { select, rename, duplicate, move } = useDocuments.getState();
  const pages = pagesIn(docs, space);
  const [naming, setNaming] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: scrolling returns a promise in newer browsers, which is not a cleanup.
    void row.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active.id]);

  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b bg-muted/40 px-2">
      <div
        ref={row}
        role="tablist"
        aria-label={`Pages of ${space.name}`}
        className="flex min-w-0 items-center gap-1 overflow-x-auto py-1 [scrollbar-width:none]"
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          const next = by && !naming && pages[pages.findIndex((p) => p.id === active.id) + by];
          if (!next) return;
          e.preventDefault();
          select(next.id);
          document.getElementById(`page-${next.id}`)?.focus();
        }}
      >
        {pages.map((p, i) => {
          const on = p.id === active.id;
          return naming === p.id ? (
            <input
              key={p.id}
              autoFocus
              aria-label="Page name"
              defaultValue={p.name}
              className="h-7 w-36 shrink-0 rounded-md border bg-background px-2 text-base outline-none focus:ring-2 focus:ring-ring sm:text-xs"
              onFocus={(e) => e.target.select()}
              onBlur={(e) => {
                if (e.target.value.trim() && e.target.value !== p.name) rename(p.id, e.target.value.trim());
                setNaming(null);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setNaming(null);
              }}
            />
          ) : (
            <div
              key={p.id}
              className={`group flex h-7 shrink-0 items-center rounded-md border ${on ? "border-border bg-background shadow-sm" : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"} ${dragged === p.id ? "opacity-50" : ""}`}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                setDragged(p.id);
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                if (dragged !== p.id) move(dragged, i - pages.findIndex((x) => x.id === dragged));
              }}
            >
              <button
                id={`page-${p.id}`}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                className="flex h-full items-center gap-1.5 rounded-md px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => select(p.id)}
                onDoubleClick={() => setNaming(p.id)}
              >
                <PageIcon page={p} className="size-3.5 shrink-0" />
                <span className="max-w-40 truncate">{p.name}</span>
              </button>
              {on && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`Options for ${p.name}`} className="mr-0.5"><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-auto" onCloseAutoFocus={(e) => document.activeElement?.matches("input") && e.preventDefault()}>
                    <DropdownMenuItem onSelect={() => setTimeout(() => setNaming(p.id), 50)}><Pencil /> Rename</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => duplicate(p.id)}><Copy /> Duplicate</DropdownMenuItem>
                    <DropdownMenuItem disabled={i === 0} onSelect={() => move(p.id, -1)}><ArrowLeft /> Move left</DropdownMenuItem>
                    <DropdownMenuItem disabled={i === pages.length - 1} onSelect={() => move(p.id, 1)}><ArrowRight /> Move right</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={pages.length === 1} variant="destructive" onSelect={() => remove(p)}><Trash2 /> Delete page</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
      </div>
      <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground" aria-label="Add a page" title="Add a page to this workspace" onClick={onAdd}><Plus /> <span className={pages.length > 1 ? "sr-only" : ""}>Page</span></Button>
    </div>
  );
}
