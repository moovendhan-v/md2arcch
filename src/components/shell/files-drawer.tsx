"use client";

import { X } from "lucide-react";
import { useEffect, useEffectEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** The workspaces, over the left side of the app. */
export function FilesDrawer({ open, onClose, children }: { open: boolean; onClose(): void; children: ReactNode }) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  if (!open) return null;
  return (
    <>
      <div aria-hidden className="absolute inset-0 z-30 animate-in bg-black/20 fade-in-0 motion-reduce:animate-none" onClick={onClose} />
      <nav aria-label="Workspaces" className="absolute inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] animate-in flex-col border-r bg-background shadow-xl duration-200 slide-in-from-left motion-reduce:animate-none">
        <div className="flex h-11 shrink-0 items-center justify-between border-b pr-1.5 pl-4">
          <h2 className="font-semibold">Workspaces</h2>
          <Button autoFocus variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}><X /></Button>
        </div>
        {children}
      </nav>
    </>
  );
}
