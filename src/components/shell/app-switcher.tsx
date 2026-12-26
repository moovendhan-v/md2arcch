"use client";

import { FileText, LayoutGrid, Network, Presentation, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { appLinks, type AppId } from "@/lib/apps";

const LOOK: Record<AppId, [icon: LucideIcon, tile: string]> = {
  hub: [LayoutGrid, "bg-zinc-700 text-white"],
  docs: [FileText, "bg-amber-500 text-zinc-950"],
  slides: [Presentation, "bg-blue-600 text-white"],
  arch: [Network, "bg-violet-600 text-white"],
};

/** The other apps, as entries of a menu. */
export function AppItems() {
  return appLinks(window.location.hostname).map(({ id, name, makes, url }) => {
    const [Sign, tile] = LOOK[id];
    return (
      <DropdownMenuItem key={id} asChild className="gap-2.5">
        <a href={url} aria-current={id === "arch" ? "true" : undefined}>
          <span className={`grid size-7 shrink-0 place-items-center rounded-md ${tile}`}><Sign className="size-4 text-current!" /></span>
          <span className="min-w-0 flex-1">{name}</span>
          <span className="text-xs text-muted-foreground">{id === "arch" ? "You are here" : makes}</span>
        </a>
      </DropdownMenuItem>
    );
  });
}

/** In the top left corner. Md2Magic puts its own, which knows about its sign-in, in the same place. */
export function AppSwitcher() {
  return (
    <span data-md2magic-slot="" className="flex shrink-0 items-center has-[md2magic-switcher]:[&>button]:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Switch app" title="Switch app"><LayoutGrid /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64"><AppItems /></DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
