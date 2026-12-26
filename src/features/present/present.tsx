"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Palette } from "@/domain/render/palette";
import type { Doc } from "@/stores/documents";
import { PageRow } from "./page-row";
import { useUi } from "@/stores/ui";
import { Stage } from "./stage";
import { useAhead } from "./use-speech";

/** The pages of a workspace over the whole window, to show them to others. */
export function Present({ name, pages, start, palette, onClose }: { name: string; pages: Doc[]; start: string; palette: Palette; onClose(page: Doc): void }) {
  const [at, setAt] = useState(() => Math.max(0, pages.findIndex((p) => p.id === start)));
  const page = pages[at];
  useAhead(pages, useUi((s) => s.speaker));
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose(page)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content data-full="" aria-describedby={undefined} className="fixed inset-0 z-50 flex flex-col bg-background outline-none" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}>
          <div className="flex h-12 shrink-0 items-center gap-3 border-b px-3 sm:px-5">
            <DialogPrimitive.Title className="min-w-0 truncate text-sm font-semibold">{pages.length > 1 ? name : page.name}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild><Button variant="ghost" size="sm" className="ml-auto"><X /> Close</Button></DialogPrimitive.Close>
          </div>
          <PageRow pages={pages} at={at} onPick={setAt} />
          <Stage key={page.id} name={page.name} source={page.source} notes={`${page.before}\n${page.after}`} palette={palette} onNext={at + 1 < pages.length ? () => setAt(at + 1) : undefined} onPrevious={at > 0 ? () => setAt(at - 1) : undefined} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
