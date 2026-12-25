"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, Code2, Columns2, Copy, Download, FileText, FolderGit2, GitCommitHorizontal, Network, Plus, Sparkles, SunMoon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Canvas } from "@/components/diagram/canvas";
import { Inspector } from "@/components/diagram/inspector";
import { EXPORTS, Header, type ExportFormat } from "@/components/shell/header";
import { Sidebar } from "@/components/shell/sidebar";
import { Split } from "@/components/shell/split";
import { Button } from "@/components/ui/button";
import type { Direction } from "@/domain/dsl/types";
import { editNode, setDirection } from "@/domain/editor/node-edit";
import { PALETTES } from "@/domain/render/palette";
import { AnalyzeDialog } from "@/features/analyze/analyze-dialog";
import { CommandMenu, type Command } from "@/features/command/command-menu";
import { CodeEditor, type EditorHandle } from "@/features/editor/code-editor";
import { IconDialog } from "@/features/editor/icon-dialog";
import { download, toPng, toSvg } from "@/features/export/export";
import { CommitDialog } from "@/features/github/commit-dialog";
import { OpenDialog } from "@/features/github/open-dialog";
import { SyncBar } from "@/features/github/sync-bar";
import { useSync } from "@/features/github/use-sync";
import { HelpDialog } from "@/features/help/help-dialog";
import { NewDialog } from "@/features/start/new-dialog";
import { useDiagram } from "@/hooks/use-diagram";
import { useMedia } from "@/hooks/use-media";
import { api } from "@/services/api";
import { selectActive, useDocuments } from "@/stores/documents";
import { useUi } from "@/stores/ui";

export function Workspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([useDocuments.persist.rehydrate(), useUi.persist.rehydrate()]).then(() => setReady(true));
    const error = new URLSearchParams(location.search).get("auth_error");
    if (error) {
      // Deferred so the toaster has mounted.
      setTimeout(() => toast.error(error));
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  return ready ? <Studio /> : <Skeleton />;
}

/** The layout's outline while saved diagrams load. */
function Skeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex h-dvh animate-pulse flex-col motion-reduce:animate-none">
      <div className="h-12 border-b bg-muted/40" />
      <div className="flex flex-1">
        <div className="w-56 border-r bg-muted/40 max-md:hidden" />
        <div className="w-1/3 border-r max-md:hidden" />
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading your diagrams…</div>
      </div>
    </div>
  );
}

type DialogName = "new" | "analyze" | "open" | "commit" | "command" | "help" | "icon";

function Studio() {
  const doc = useDocuments(selectActive);
  const docs = useDocuments((s) => s.docs);
  const { setSource, select } = useDocuments.getState();
  const { view, setView, sidebar, setSidebar } = useUi();
  // Phones are tall and narrow, so diagrams run downwards there unless switched.
  const phone = useMedia("(max-width: 767px)");
  const [phoneDirection, setPhoneDirection] = useState<Direction>("down");
  const { diagram, scene, problems, error } = useDiagram(doc.source, phone ? phoneDirection : undefined);
  const { resolvedTheme, setTheme } = useTheme();
  const signedIn = !!useQuery({ queryKey: ["me"], queryFn: api.me }).data?.user;
  const sync = useSync(doc, signedIn);
  const palette = PALETTES[resolvedTheme === "dark" ? "dark" : "light"];
  const content = useRef<SVGGElement>(null);
  const editor = useRef<EditorHandle>(null);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const toggle = (name: DialogName) => (open: boolean) => setDialog(open ? name : null);
  const [drawer, setDrawer] = useState(false);

  // The selected node belongs to one document.
  const [selection, setSelection] = useState<{ doc: string; node: string } | null>(null);
  const node = selection?.doc === doc.id ? scene?.nodes.find((n) => n.id === selection.node) : undefined;
  const pick = (id: string | null) => setSelection(id ? { doc: doc.id, node: id } : null);

  // The first layout of a document arrives after it is selected; refit when it does.
  const [shown, setShown] = useState({ scene, id: "" });
  if (scene !== shown.scene) setShown({ scene, id: doc.id });

  /** Change the source from outside the editor, with a way back. */
  const change = (next: string, what: string) => {
    const before = doc.source;
    if (next === before) return;
    setSource(next);
    toast(what, {
      action: {
        label: "Undo",
        onClick: () => {
          // Only while nothing else has been changed since.
          const now = useDocuments.getState();
          if (selectActive(now).id === doc.id && selectActive(now).source === next) now.setSource(before);
          else toast.error("The diagram has changed since, so it was left as it is");
        },
      },
    });
  };

  const showLine = (line: number) => {
    if (view === "diagram" || (view === "split" && matchMedia("(max-width: 767px)").matches)) setView("code");
    // After the editor is visible.
    setTimeout(() => editor.current?.goTo(line), 30);
  };

  const onExport = async (format: ExportFormat) => {
    try {
      if (format === "source") return download(`${doc.name}.arch`, new Blob([doc.source], { type: "text/plain" }));
      if (!scene || !content.current) return void toast.error("There is nothing to export yet");
      const svg = toSvg(content.current, scene, palette.background);
      if (format === "copy") {
        // The promise is handed over so that Safari still counts this as the click.
        await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng(svg, scene) })]);
        return void toast.success("Image copied");
      }
      download(`${doc.name}.${format}`, format === "svg" ? new Blob([svg], { type: "image/svg+xml" }) : await toPng(svg, scene));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    }
  };

  const onTheme = () => setTheme(resolvedTheme === "dark" ? "light" : "dark");
  const onMenu = () => (matchMedia("(max-width: 1023px)").matches ? setDrawer((v) => !v) : setSidebar(!sidebar));

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog((d) => (d === "command" ? null : "command"));
      } else if (e.key === "Escape" && !e.defaultPrevented) {
        setSelection(null);
        setDrawer(false);
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  const commands: Command[] =
    dialog !== "command"
      ? []
      : [
          { id: "new", group: "Actions", name: "New diagram", icon: <Plus />, run: () => setDialog("new") },
          { id: "repo", group: "Actions", name: "Diagram from a repository", icon: <Sparkles />, run: () => setDialog("analyze") },
          ...(signedIn
            ? [
                { id: "open", group: "Actions", name: "Open from GitHub", icon: <FolderGit2 />, run: () => setDialog("open") },
                { id: "commit", group: "Actions", name: "Commit to GitHub", icon: <GitCommitHorizontal />, run: () => setDialog("commit") },
              ]
            : []),
          ...EXPORTS.map(([format, name]) => ({ id: format, group: "Export", name, icon: format === "copy" ? <Copy /> : <Download />, run: () => void onExport(format) })),
          { id: "v-code", group: "View", name: "Code only", icon: <Code2 />, run: () => setView("code") },
          { id: "v-split", group: "View", name: "Code and diagram", icon: <Columns2 />, run: () => setView("split") },
          { id: "v-diagram", group: "View", name: "Diagram only", icon: <Network />, run: () => setView("diagram") },
          { id: "theme", group: "View", name: "Toggle dark theme", icon: <SunMoon />, run: onTheme },
          { id: "help", group: "Help", name: "Syntax and shortcuts", icon: <BookOpen />, run: () => setDialog("help") },
          ...(scene?.nodes ?? []).map((n) => ({
            id: `node-${n.id}`,
            group: "Nodes in this diagram",
            name: n.label,
            icon: <Network />,
            run: () => {
              if (view === "code") setView("split");
              pick(n.id);
            },
          })),
          ...docs.filter((d) => d.id !== doc.id).map((d) => ({ id: d.id, group: "Go to diagram", name: d.name, icon: <FileText />, run: () => select(d.id) })),
        ];

  return (
    <div className="flex h-dvh flex-col">
      <Header
        onMenu={onMenu}
        onSearch={() => setDialog("command")}
        onNew={() => setDialog("new")}
        onAnalyze={() => setDialog("analyze")}
        onOpen={() => setDialog("open")}
        onCommit={() => setDialog("commit")}
        onTheme={onTheme}
        onExport={(f) => void onExport(f)}
      />
      {signedIn && doc.link && <SyncBar key={doc.id} doc={doc} state={sync.state} pull={sync.pull} onRefresh={sync.refresh} />}
      <div className="relative flex min-h-0 flex-1">
        <Sidebar open={drawer} onClose={() => setDrawer(false)} onNew={() => setDialog("new")} />
        <Split
          editor={
            <CodeEditor
              key={doc.id}
              ref={editor}
              value={doc.source}
              problems={error ? [...problems, { line: 1, message: error }] : problems}
              onChange={setSource}
              onHelp={() => setDialog("help")}
              onCaret={(line) => {
                const at = scene?.nodes.find((n) => n.line === line);
                pick(at?.id ?? null);
              }}
            />
          }
          preview={
            scene && (
              <Canvas
                scene={scene}
                palette={palette}
                fitKey={shown.id}
                contentRef={content}
                direction={diagram.direction}
                onDirection={
                  diagram.kind === "sequence"
                    ? undefined
                    : phone
                      ? setPhoneDirection
                      : (d) => change(setDirection(doc.source, d), d === "down" ? "Laid out top to bottom" : "Laid out left to right")
                }
                selected={node?.id ?? null}
                onSelect={pick}
                onPickLine={showLine}
              >
                {!scene.nodes.length && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="font-medium">Nothing to draw yet</p>
                    <p className="text-sm text-muted-foreground">Type <code className="rounded bg-muted px-1">a -&gt; b</code> in the editor, or start from a template.</p>
                    <Button size="sm" className="pointer-events-auto" onClick={() => setDialog("new")}><Plus /> Choose a template</Button>
                  </div>
                )}
                {problems.length > 0 && view === "diagram" && (
                  <Button variant="outline" size="sm" className="absolute top-3 left-3 text-destructive shadow-md" onClick={() => showLine(problems[0].line)}>
                    {problems.length} {problems.length === 1 ? "problem" : "problems"} in the code
                  </Button>
                )}
                {node && (
                  <Inspector
                    key={`${node.id}:${node.label}`}
                    scene={scene}
                    node={node}
                    onSelect={pick}
                    onRename={(label) => change(editNode(doc.source, node, { label }), "Renamed")}
                    onIcon={() => setDialog("icon")}
                    onShowCode={() => node.line && showLine(node.line)}
                  />
                )}
              </Canvas>
            )
          }
        />
      </div>
      <NewDialog open={dialog === "new"} onOpenChange={toggle("new")} onFromRepo={() => setDialog("analyze")} />
      <AnalyzeDialog open={dialog === "analyze"} onOpenChange={toggle("analyze")} />
      <OpenDialog open={dialog === "open"} onOpenChange={toggle("open")} />
      {dialog === "commit" && <CommitDialog doc={doc} pull={sync.pull} onClose={() => setDialog(null)} />}
      <CommandMenu open={dialog === "command"} onOpenChange={toggle("command")} commands={commands} />
      <HelpDialog open={dialog === "help"} onOpenChange={toggle("help")} />
      <IconDialog
        open={dialog === "icon"}
        onOpenChange={toggle("icon")}
        onPick={(icon) => {
          setDialog(null);
          if (node) change(editNode(doc.source, node, { icon }), "Icon changed");
        }}
      />
    </div>
  );
}
