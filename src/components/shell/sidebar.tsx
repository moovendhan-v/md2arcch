"use client";

import { FolderGit2, ImagePlus, LayoutTemplate, PanelLeftClose, Shapes } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useUi, type Tab } from "@/stores/ui";

const TABS: [id: Tab, name: string, short: string, Icon: typeof Shapes][] = [
  ["workspaces", "Workspaces", "Files", FolderGit2],
  ["services", "Components", "Add", Shapes],
  ["icons", "My icons", "Icons", ImagePlus],
];

const RAIL = "flex w-full flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-primary/10 aria-selected:text-primary";

/** A rail to choose what the panel next to it shows. On narrow screens both are in a drawer. */
export function Sidebar({ open, onClose, onSamples, panels }: { open: boolean; onClose(): void; onSamples(): void; panels: Record<Tab, ReactNode> }) {
  const { sidebar: shown, setSidebar, tab, set } = useUi();
  const [, name] = TABS.find(([id]) => id === tab)!;
  return (
    <>
      {open && <div aria-hidden className="absolute inset-0 z-20 bg-black/30 lg:hidden" onClick={onClose} />}
      <nav aria-label="Sidebar" className={`shrink-0 border-r bg-background max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:shadow-xl lg:flex ${open ? "flex" : "max-lg:hidden"}`}>
        <div className="flex w-14 shrink-0 flex-col gap-1 border-r bg-muted/40 p-1">
          <div role="tablist" aria-label="Sidebar" aria-orientation="vertical" className="flex flex-col gap-1">
            {TABS.map(([id, label, short, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                title={label}
                aria-selected={tab === id && (shown || open)}
                className={RAIL}
                onClick={() => {
                  // The open one closes the panel, to leave more room for the diagram.
                  if (!open) setSidebar(tab !== id || !shown);
                  set({ tab: id });
                }}
              >
                <Icon className="size-5" />
                {short}
              </button>
            ))}
          </div>
          <button type="button" aria-label="Browse samples" title="Browse samples" className={RAIL} onClick={onSamples}>
            <LayoutTemplate className="size-5" />
            Samples
          </button>
        </div>
        <div role="tabpanel" aria-label={name} className={`w-60 min-w-0 flex-col ${shown ? "flex" : open ? "flex lg:hidden" : "hidden"}`}>
          <div className="flex h-10 shrink-0 items-center justify-between border-b pr-1 pl-3">
            <h2 className="text-sm font-semibold">{name}</h2>
            <Button variant="ghost" size="icon-xs" aria-label="Close the panel" title="Close the panel" onClick={() => (open ? onClose() : setSidebar(false))}><PanelLeftClose /></Button>
          </div>
          {panels[tab]}
        </div>
      </nav>
    </>
  );
}
