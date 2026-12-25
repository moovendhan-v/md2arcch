"use client";

import { ChevronDown, Folder, FolderOpen, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { pagesIn, selectActive, selectSpace, useDocuments } from "@/stores/documents";
import { PageIcon } from "./page-tabs";

/** Which page of which workspace is open, and the way to the others. */
export function Breadcrumb({ onNew, onPage, onFiles }: { onNew(): void; onPage(): void; onFiles(): void }) {
  const space = useDocuments(selectSpace);
  const active = useDocuments(selectActive);
  const docs = useDocuments((s) => s.docs);
  const { select, rename, renameSpace } = useDocuments.getState();
  const [naming, setNaming] = useState<"space" | "page" | null>(null);
  const pages = pagesIn(docs, space);

  if (naming) {
    const value = naming === "space" ? space.name : active.name;
    return (
      <input
        autoFocus
        aria-label={naming === "space" ? "Workspace name" : "Page name"}
        defaultValue={value}
        className="h-8 w-60 min-w-0 rounded-lg border bg-background px-2 text-base font-medium outline-none focus:ring-2 focus:ring-ring sm:text-sm"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (next && next !== value) {
            if (naming === "space") renameSpace(space.id, next);
            else rename(active.id, next);
          }
          setNaming(null);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setNaming(null);
        }}
      />
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`${space.name}, ${active.name}. Pages and workspaces`} className="min-w-0 shrink gap-2 font-medium">
          <Folder className="shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate">{space.name || "Untitled"}{active.name !== space.name && <> <span className="text-muted-foreground">/</span> {active.name}</>}</span>
          <ChevronDown className="shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64" onCloseAutoFocus={(e) => document.activeElement?.matches("input") && e.preventDefault()}>
        {pages.map((p) => (
          <DropdownMenuItem key={p.id} aria-current={p.id === active.id ? "page" : undefined} className="aria-[current=page]:font-semibold" onSelect={() => select(p.id)}>
            <PageIcon page={p} /> <span className="truncate">{p.name}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={onPage}><Plus /> New page</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setTimeout(() => setNaming("page"), 50)}><Pencil /> Rename page</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTimeout(() => setNaming("space"), 50)}><Pencil /> Rename workspace</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onNew}><Plus /> New workspace</DropdownMenuItem>
        <DropdownMenuItem onSelect={onFiles}><FolderOpen /> All workspaces</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
