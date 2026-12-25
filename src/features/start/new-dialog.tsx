"use client";

import { useTheme } from "next-themes";
import { FileText, Sparkles } from "lucide-react";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TEMPLATES } from "@/data/templates";
import { PALETTES } from "@/domain/render/palette";
import { useDiagram } from "@/hooks/use-diagram";
import { useDocuments } from "@/stores/documents";

const BLANK = `diagram architecture

# Type "a -> b" to connect two things.
`;

const CARD = "flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm outline-none transition hover:-translate-y-0.5 hover:border-ring hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transform-none";

function Thumbnail({ source }: { source: string }) {
  const { scene } = useDiagram(source);
  const { resolvedTheme } = useTheme();
  const palette = PALETTES[resolvedTheme === "dark" ? "dark" : "light"];
  return (
    <span aria-hidden className="flex h-28 items-center justify-center border-b p-2" style={{ background: palette.background }}>
      {scene && (
        <svg className="size-full" viewBox={`0 0 ${scene.width} ${scene.height}`}>
          <DiagramScene scene={scene} palette={palette} />
        </svg>
      )}
    </span>
  );
}

export function NewDialog({ open, onOpenChange, onFromRepo }: { open: boolean; onOpenChange(v: boolean): void; onFromRepo(): void }) {
  const add = useDocuments((s) => s.add);
  const create = (name: string, source: string) => {
    add({ name, source });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New diagram</DialogTitle>
          <DialogDescription>Start from a template, from your code, or from nothing.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${CARD} gap-1 p-3`} onClick={onFromRepo}>
            <Sparkles className="size-5" />
            <span className="font-medium">From a repository</span>
            <span className="text-xs text-muted-foreground">Read a GitHub repository and draw it</span>
          </button>
          <button type="button" className={`${CARD} gap-1 p-3`} onClick={() => create("Untitled", BLANK)}>
            <FileText className="size-5" />
            <span className="font-medium">Blank</span>
            <span className="text-xs text-muted-foreground">An empty diagram</span>
          </button>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TEMPLATES.map((t) => (
            <li key={t.id} className="flex">
              <button type="button" className={`${CARD} w-full`} onClick={() => create(t.name, t.source)}>
                <Thumbnail source={t.source} />
                <span className="px-3 py-2 text-sm font-medium">{t.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
