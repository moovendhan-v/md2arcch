"use client";

import { Check, Copy, FolderGit2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ServiceIcon } from "@/components/diagram/service-picker";
import { Button } from "@/components/ui/button";
import type { DiagramNode } from "@/domain/dsl/types";
import { isCustom } from "@/domain/icons/custom";
import { useUi } from "@/stores/ui";

/** What the diagram can be made of, and the icon of what is selected. */
export function IconsPanel({ library, mine, selected, replacing, onReplacing, onClose }: {
  library: ReactNode;
  mine: ReactNode;
  selected?: DiagramNode;
  /** The next icon that is clicked takes the place of the selected one. */
  replacing: boolean;
  onReplacing(on: boolean): void;
  onClose(): void;
}) {
  const { panel, set } = useUi();
  const [copied, setCopied] = useState("");
  const copy = async (icon: string) => {
    try {
      await navigator.clipboard.writeText(icon);
      setCopied(icon);
    } catch {
      toast.error("Could not copy. Allow clipboard access and try again.");
    }
  };
  const icon = selected?.icon;
  return (
    <aside aria-label="Icons" className="flex w-[300px] shrink-0 flex-col border-l bg-background max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:max-w-[calc(100%-48px)] max-lg:shadow-xl">
      <div className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4">
        <h2 className="font-semibold">Icons</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close the icons" onClick={onClose}><X /></Button>
      </div>
      <div role="group" aria-label="Icons from" className="mx-3 mb-1 grid shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5">
        {([["library", "Library"], ["mine", "My icons"]] as const).map(([id, name]) => (
          <button key={id} type="button" aria-pressed={panel === id} className="h-8 rounded-md text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm" onClick={() => set({ panel: id })}>{name}</button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-1">{panel === "mine" ? mine : library}</div>
      {selected && !selected.fields && selected.shape !== "text" && (
        <section aria-label="Selected" className="shrink-0 border-t p-4">
          <h3 className="mb-2 text-xs text-muted-foreground">Selected icon</h3>
          <div className="flex items-center gap-3">
            <ServiceIcon service={selected} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{selected.label}</p>
              {icon ? (
                <button type="button" title="Copy the name of the icon" className="mt-1 flex max-w-full items-center gap-1.5 rounded bg-muted px-1.5 py-0.5 font-mono text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" onClick={() => void copy(icon)}>
                  <span className="truncate">{icon}</span> {copied === icon ? <Check className="size-3 shrink-0" /> : <Copy className="size-3 shrink-0" />}
                </button>
              ) : <p className="text-xs text-muted-foreground">No icon yet</p>}
            </div>
          </div>
          <Button className="mt-3 w-full" variant={replacing ? "outline" : "default"} aria-pressed={replacing} onClick={() => onReplacing(!replacing)}>{replacing ? "Now click the new icon" : icon ? "Replace icon" : "Choose an icon"}</Button>
          {icon && isCustom(icon) && <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><FolderGit2 className="size-3.5" /> .md2arch/icons/</p>}
        </section>
      )}
    </aside>
  );
}
