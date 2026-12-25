"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText, Search, Sparkles } from "lucide-react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TEMPLATE_GROUPS, TEMPLATES, type Template } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { layout } from "@/domain/layout";
import { PALETTES } from "@/domain/render/palette";
import { useDocuments } from "@/stores/documents";
import { useUi } from "@/stores/ui";

const BLANK = "diagram architecture\n";
const PROVIDER = { AWS: "aws", Azure: "azure", "Google Cloud": "gcp", Kubernetes: "k8s", Workflows: undefined, General: undefined } as const;

const CARD = "flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm outline-none transition hover:-translate-y-0.5 hover:border-ring hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transform-none";

function Thumbnail({ source }: { source: string }) {
  const { data: scene } = useQuery({ queryKey: ["scene", source], queryFn: () => layout(parse(source).diagram), staleTime: Infinity, gcTime: Infinity });
  const { resolvedTheme } = useTheme();
  const palette = PALETTES[resolvedTheme === "dark" ? "dark" : "light"];
  return (
    <span aria-hidden className="flex h-40 items-center justify-center border-b p-2" style={{ background: palette.background }}>
      {scene ? (
        <svg className="size-full animate-in fade-in-0" viewBox={`0 0 ${scene.width} ${scene.height}`}>
          <DiagramScene scene={{ ...scene, title: undefined }} palette={palette} />
        </svg>
      ) : (
        <span className="h-3/5 w-4/5 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
      )}
    </span>
  );
}

type Filter = "All" | (typeof TEMPLATE_GROUPS)[number];

export function NewDialog({ open, onOpenChange, onFromRepo, welcome }: { open: boolean; onOpenChange(v: boolean): void; onFromRepo(): void; welcome?: boolean }) {
  const add = useDocuments((s) => s.add);
  const setUi = useUi((s) => s.set);
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const create = (name: string, source: string, group?: Template["group"]) => {
    add({ name, source });
    const provider = group && PROVIDER[group];
    // The palette follows the cloud that was chosen.
    setUi({ tab: "services", ...(provider ? { provider } : {}) });
    onOpenChange(false);
    setQuery("");
  };
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = TEMPLATES.filter((t) => (terms.length || filter === "All" || t.group === filter) && terms.every((w) => `${t.name} ${t.group} ${t.about} ${t.source}`.toLowerCase().includes(w)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // On a touch screen, focus in the search box would open the keyboard over the samples.
        onOpenAutoFocus={(e) => matchMedia("(pointer: coarse)").matches && e.preventDefault()}
        className="flex h-[min(88dvh,860px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <div className="flex flex-col gap-3 border-b p-4">
          <DialogHeader>
            <DialogTitle className="text-lg">{welcome ? "What are you building?" : "New diagram"}</DialogTitle>
            <DialogDescription>Pick the closest architecture and change it to match yours.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-52 flex-1">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" aria-label="Search samples" placeholder="Search samples, such as queue or Lambda" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div role="group" aria-label="Cloud" className="flex flex-wrap gap-1">
              {(["All", ...TEMPLATE_GROUPS] as Filter[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={filter === g && !terms.length}
                  className="h-8 rounded-full border px-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-foreground"
                  onClick={() => {
                    setFilter(g);
                    setQuery("");
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-3 overflow-auto bg-muted/40 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => (
            <li key={t.id} className="flex">
              <button type="button" className={`${CARD} w-full`} onClick={() => create(t.name, t.source, t.group)}>
                <Thumbnail source={t.source} />
                <span className="flex flex-1 flex-col gap-0.5 px-3 py-2.5">
                  <span className="flex items-baseline justify-between gap-2 font-medium">
                    {t.name} <span className="shrink-0 text-xs font-normal text-muted-foreground">{t.group}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{t.about}</span>
                </span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="col-span-full py-12 text-center text-muted-foreground">No samples match “{query}”. Start blank and add services instead.</li>}
        </ul>
        <div className="grid grid-cols-2 gap-2 border-t p-3">
          <button type="button" className={`${CARD} flex-row! items-center gap-2.5 px-3 py-2`} onClick={() => create("Untitled", BLANK)}>
            <FileText className="size-5 shrink-0 text-muted-foreground" />
            <span><span className="font-medium">Blank</span><span className="block text-xs text-muted-foreground max-sm:hidden">Start from an empty canvas</span></span>
          </button>
          <button type="button" className={`${CARD} flex-row! items-center gap-2.5 px-3 py-2`} onClick={onFromRepo}>
            <Sparkles className="size-5 shrink-0 text-muted-foreground" />
            <span><span className="font-medium">From a repository</span><span className="block text-xs text-muted-foreground max-sm:hidden">Read Terraform, Kubernetes or app code and draw it</span></span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
