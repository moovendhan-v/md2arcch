"use client";

import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Canvas } from "@/components/diagram/canvas";
import { Header } from "@/components/shell/header";
import { Sidebar } from "@/components/shell/sidebar";
import { PALETTES } from "@/domain/render/palette";
import { AnalyzeDialog } from "@/features/analyze/analyze-dialog";
import { CodeEditor, type EditorHandle } from "@/features/editor/code-editor";
import { download, toPng, toSvg } from "@/features/export/export";
import { CommitDialog } from "@/features/github/commit-dialog";
import { OpenDialog } from "@/features/github/open-dialog";
import { SyncBar } from "@/features/github/sync-bar";
import { useSync } from "@/features/github/use-sync";
import { useDiagram } from "@/hooks/use-diagram";
import { api } from "@/services/api";
import { selectActive, useDocuments } from "@/stores/documents";

export function Workspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.resolve(useDocuments.persist.rehydrate()).then(() => setReady(true));
    const error = new URLSearchParams(location.search).get("auth_error");
    if (error) {
      // Deferred so the toaster has mounted.
      setTimeout(() => toast.error(error));
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  return ready ? <Studio /> : <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
}

function Studio() {
  const doc = useDocuments(selectActive);
  const setSource = useDocuments((s) => s.setSource);
  const { scene, problems, error } = useDiagram(doc.source);
  const { resolvedTheme } = useTheme();
  const signedIn = !!useQuery({ queryKey: ["me"], queryFn: api.me }).data?.user;
  const sync = useSync(doc, signedIn);
  const palette = PALETTES[resolvedTheme === "dark" ? "dark" : "light"];
  const content = useRef<SVGGElement>(null);
  const editor = useRef<EditorHandle>(null);
  const [dialog, setDialog] = useState<"analyze" | "open" | "commit" | null>(null);
  const toggle = (name: typeof dialog) => (open: boolean) => setDialog(open ? name : null);

  // The first layout of a document arrives after it is selected; refit when it does.
  const [shown, setShown] = useState({ scene, id: "" });
  if (scene !== shown.scene) setShown({ scene, id: doc.id });

  const onExport = async (format: "svg" | "png") => {
    if (!scene || !content.current) return;
    try {
      const svg = toSvg(content.current, scene, palette.background);
      download(`${doc.name}.${format}`, format === "svg" ? new Blob([svg], { type: "image/svg+xml" }) : await toPng(svg, scene));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    }
  };

  return (
    <div className="flex h-dvh flex-col">
      <Header onAnalyze={() => setDialog("analyze")} onOpen={() => setDialog("open")} onCommit={() => setDialog("commit")} onExport={onExport} />
      {signedIn && doc.link && <SyncBar key={doc.id} doc={doc} state={sync.state} pull={sync.pull} onRefresh={sync.refresh} />}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
          <section aria-label="Editor" className="h-2/5 min-h-0 border-b lg:h-full lg:w-[38%] lg:border-r lg:border-b-0">
            <CodeEditor key={doc.id} ref={editor} value={doc.source} problems={error ? [...problems, { line: 1, message: error }] : problems} onChange={setSource} />
          </section>
          <section aria-label="Preview" className="min-h-0 min-w-0 flex-1">
            {scene && <Canvas scene={scene} palette={palette} fitKey={shown.id} contentRef={content} onPick={(line) => editor.current?.goTo(line)} />}
          </section>
        </main>
      </div>
      <AnalyzeDialog open={dialog === "analyze"} onOpenChange={toggle("analyze")} />
      <OpenDialog open={dialog === "open"} onOpenChange={toggle("open")} />
      {dialog === "commit" && <CommitDialog doc={doc} pull={sync.pull} onClose={() => setDialog(null)} />}
    </div>
  );
}
