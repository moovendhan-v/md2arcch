"use client";

import { MoreHorizontal, Pencil, Search, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { Service } from "@/data/services";
import { customIn } from "@/domain/icons/custom";
import { ICON_FILES, importIcon } from "@/lib/import-icon";
import { useDocuments } from "@/stores/documents";
import { asService, useIcons, type MyIcon } from "@/stores/icons";
import { ServiceIcon, SERVICE_TYPE } from "./service-picker";

async function upload(files: Iterable<File>) {
  const { add } = useIcons.getState();
  let added = 0;
  for (const file of files) {
    try {
      const { name, svg } = await importIcon(file);
      add(name, svg);
      added++;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `${file.name} could not be added`);
    }
  }
  if (added) toast.success(added === 1 ? "Icon added" : `${added} icons added`);
}

/** The user's own icons: add files, then use them like any service. */
export function MyIcons({ onPick, draggable, search }: { onPick(s: Service): void; draggable?: boolean; /** On a panel of its own, with a search. */ search?: boolean }) {
  const { icons, rename, remove } = useIcons();
  const [over, setOver] = useState(false);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const [asking, setAsking] = useState<{ what: "rename" | "remove"; icon: MyIcon } | null>(null);
  const [name, setName] = useState("");
  const uses = asking ? useDocuments.getState().docs.filter((d) => customIn(d.source).includes(asking.icon.icon)) : [];

  return (
    <section aria-label="My icons">
      {search && icons.length > 0 && (
        <label className="relative mb-3 block">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search my icons" placeholder="Search icons" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      <label
        className={`mb-2 flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-ring hover:text-foreground ${over ? "border-primary bg-primary/10" : ""}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void upload([...e.dataTransfer.files]);
        }}
      >
        <Upload className="size-5" />
        <span className="text-sm"><span className="font-medium text-primary underline underline-offset-2">Upload icons</span> or drop files here</span>
        SVG, PNG or WebP
        <input
          type="file"
          multiple
          accept={ICON_FILES}
          aria-label="Add icon files"
          className="sr-only"
          onChange={(e) => {
            void upload([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </label>
      {search && icons.length > 0 && <h3 className="mt-4 mb-2 flex items-center gap-2 text-xs font-semibold">Project icons <span className="rounded-full bg-muted px-1.5 font-normal text-muted-foreground tabular-nums">{icons.length}</span></h3>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-0.5">
        {icons.filter((i) => `${i.name} ${i.icon}`.toLowerCase().includes(words)).map((i) => (
          <li key={i.icon} className="group relative">
            <button
              type="button"
              title={i.icon}
              draggable={draggable}
              className="flex h-[72px] w-full flex-col items-center gap-1.5 rounded-lg pt-2.5 text-center outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-safe:transition-transform"
              onClick={() => onPick(asService(i))}
              onDragStart={(e) => {
                e.dataTransfer.setData(SERVICE_TYPE, i.icon);
                e.dataTransfer.effectAllowed = "copy";
              }}
            >
              <ServiceIcon service={asService(i)} size={26} />
              <span className="line-clamp-2 w-full text-[11px] leading-[1.15] tracking-tight break-words">{i.name}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label={`Options for ${i.name}`} className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"><MoreHorizontal /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => { setName(i.name); setAsking({ what: "rename", icon: i }); }}><Pencil /> Rename</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setAsking({ what: "remove", icon: i })}><Trash2 /> Remove</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <Dialog open={!!asking} onOpenChange={(v) => !v && setAsking(null)}>
        <DialogContent className="sm:max-w-sm">
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (asking?.what === "remove") remove(asking.icon.icon);
              else if (asking && name.trim()) rename(asking.icon.icon, name.trim());
              setAsking(null);
            }}
          >
            <DialogHeader>
              <DialogTitle>{asking?.what === "remove" ? `Remove ${asking.icon.name}?` : "Rename icon"}</DialogTitle>
              <DialogDescription>
                {asking?.what !== "remove"
                  ? "Diagrams that use it are not affected."
                  : uses.length
                    ? `It is used in ${uses.map((d) => d.name).join(", ")}, where a plain box will take its place.`
                    : "No diagram uses it."}
              </DialogDescription>
            </DialogHeader>
            {asking?.what === "rename" && <Input aria-label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAsking(null)}>Cancel</Button>
              <Button type="submit" variant={asking?.what === "remove" ? "destructive" : "default"}>{asking?.what === "remove" ? "Remove" : "Rename"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
