"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, Code2, Columns2, Copy, Download, FileText, FolderGit2, GitCommitHorizontal, Network, Plus, Sparkles, SunMoon, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Canvas } from "@/components/diagram/canvas";
import { AddMenu } from "@/components/diagram/add-menu";
import type { CanvasActions } from "@/components/diagram/selection-bar";
import type { Selection } from "@/components/diagram/selection";
import { EXPORTS, Header, type ExportFormat } from "@/components/shell/header";
import { Sidebar } from "@/components/shell/sidebar";
import { Split } from "@/components/shell/split";
import { Button } from "@/components/ui/button";
import type { Direction } from "@/domain/dsl/types";
import { addGroup, addNode, connect, editEdge, editGroup, editNode, moveNode, nameNode, removeNode, setDirection, ungroup } from "@/domain/editor/node-edit";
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
import { breakStep, joinStep, redo, undo, useHistory } from "@/stores/history";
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
  const { view, setView, sidebar, setSidebar, tipsSeen, hideTips } = useUi();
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

  // What is selected and what is being named belong to one document.
  const [picked, setPicked] = useState<{ doc: string; selection: Selection; naming?: string; fresh?: boolean } | null>(null);
  const mine = picked?.doc === doc.id ? picked : null;
  const selection = mine?.selection ?? null;
  const choose = (next: Selection | null) => setPicked(next && { doc: doc.id, selection: next });
  const selectedNode = selection?.kind === "node" ? scene?.nodes.find((n) => n.id === selection.id) : undefined;
  const marked = selection && selection.kind !== "edge" ? (selection.kind === "node" ? selectedNode : scene?.groups.find((g) => g.id === selection.id))?.line : undefined;

  // The first layout of a document arrives after it is selected.
  const [shown, setShown] = useState({ scene, id: "", kind: diagram.kind });
  if (scene !== shown.scene) setShown({ scene, id: doc.id, kind: diagram.kind });

  const steps = useHistory((s) => s.steps[doc.id]);

  /** Change the source from the canvas, as an undo step of its own. */
  const change = (next: string) => {
    hideTips();
    breakStep();
    setSource(next);
  };
  /** Select something just added and ask for its name. */
  const added = (kind: "node" | "group", r: { source: string; id: string }) => {
    change(r.source);
    setPicked({ doc: doc.id, selection: { kind, id: r.id }, naming: r.id, fresh: true });
  };

  const actions: CanvasActions = {
    add: (look, from) => added("node", addNode(doc.source, diagram.kind, look, { from, group: !from && selection?.kind === "group" ? selection.id : undefined })),
    addGroup: (around) => added("group", addGroup(doc.source, around)),
    connect: (from, to) => {
      change(connect(doc.source, from, to));
      choose({ kind: "edge", index: diagram.edges.length });
    },
    rename: (id, label) => {
      if (!mine) return;
      const kind = mine.selection.kind === "group" ? "group" : "node";
      if (mine.fresh) {
        const named = nameNode(doc.source, id, label);
        // Naming completes the adding, so one undo takes back both.
        joinStep();
        setSource(named.source);
        return choose({ kind, id: named.id });
      }
      change(kind === "group" ? editGroup(doc.source, id, { label }) : editNode(doc.source, id, { label }));
    },
    style: (s, look) => s.kind !== "edge" && change(s.kind === "group" ? editGroup(doc.source, s.id, look) : editNode(doc.source, s.id, look)),
    moveTo: (id, group) => change(moveNode(doc.source, id, group)),
    edge: (index, look) => change(editEdge(doc.source, index, look)),
    remove: (s) => {
      change(s.kind === "edge" ? editEdge(doc.source, s.index, null) : s.kind === "group" ? ungroup(doc.source, s.id) : removeNode(doc.source, s.id));
      choose(null);
    },
    pickIcon: () => setDialog("icon"),
    showCode: (s) => {
      const line = s.kind !== "edge" && (scene?.nodes.find((n) => n.id === s.id) ?? scene?.groups.find((g) => g.id === s.id))?.line;
      if (line) showLine(line);
    },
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
        setPicked(null);
        setDrawer(false);
      } else if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) {
        // One history for the text and the canvas; other fields keep their own.
        const el = e.target as HTMLElement;
        if (el.closest("input, [role=dialog]")) return;
        e.preventDefault();
        if (e.shiftKey || e.key.toLowerCase() === "y") redo();
        else undo();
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
              choose({ kind: "node", id: n.id });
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
              onChange={(v) => {
                setSource(v);
                // Positions in the diagram may have shifted under a selected connection.
                if (selection) choose(null);
              }}
              marked={marked}
              onHelp={() => setDialog("help")}
              onCaret={(line) => {
                const at = scene?.nodes.find((n) => n.line === line);
                choose(at ? { kind: "node", id: at.id, quiet: true } : null);
              }}
            />
          }
          preview={
            scene && (
              <Canvas
                key={shown.id}
                scene={scene}
                kind={shown.kind}
                palette={palette}
                contentRef={content}
                direction={diagram.direction}
                onDirection={diagram.kind === "sequence" ? undefined : phone ? setPhoneDirection : (d) => change(setDirection(doc.source, d))}
                selection={selection}
                onSelect={choose}
                naming={mine?.naming ?? null}
                onNaming={(id) => {
                  if (id) {
                    const group = !scene.nodes.some((n) => n.id === id);
                    setPicked({ doc: doc.id, selection: { kind: group ? "group" : "node", id }, naming: id });
                  } else setPicked((p) => p && { doc: p.doc, selection: p.selection });
                }}
                actions={actions}
                history={{ undo: steps?.past.length ? undo : undefined, redo: steps?.future.length ? redo : undefined }}
              >
                <AddMenu
                  kind={diagram.kind}
                  onAdd={(look) => actions.add(look)}
                  onGroup={() => actions.addGroup()}
                  onIcons={() => {
                    if (selection?.kind === "node") choose(null);
                    setDialog("icon");
                  }}
                />
                {!scene.nodes.length && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="font-medium">Nothing here yet</p>
                    <p className="text-sm text-muted-foreground">Use Add to place your first node, or start from a template.</p>
                    <Button variant="outline" size="sm" className="pointer-events-auto" onClick={() => setDialog("new")}>Choose a template</Button>
                  </div>
                )}
                {problems.length > 0 && view === "diagram" && (
                  <Button variant="outline" size="sm" className="absolute top-3 right-3 text-destructive shadow-md" onClick={() => showLine(problems[0].line)}>
                    {problems.length} {problems.length === 1 ? "problem" : "problems"} in the code
                  </Button>
                )}
                {!tipsSeen && !selection && scene.nodes.length > 0 && (
                  <div className="absolute bottom-16 left-1/2 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover py-1 pr-1 pl-3 text-xs text-muted-foreground shadow-md">
                    <span>{phone ? "Tap a node to edit it. Drag its + to connect." : "Click a node to edit it. Double-click to rename. Drag its + to connect."}</span>
                    <Button variant="ghost" size="icon-xs" aria-label="Hide tip" onClick={hideTips}><X /></Button>
                  </div>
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
        about={selectedNode ? `Choose an icon for ${selectedNode.label}.` : "Choose an icon to add a node with it."}
        onPick={(icon) => {
          setDialog(null);
          if (selectedNode) change(editNode(doc.source, selectedNode.id, { icon }));
          else {
            const name = icon.replace(/^(aws|azure|gcp|k8s)-/, "").replaceAll("-", " ");
            // After the dialog has handed focus back.
            setTimeout(() => actions.add({ icon, label: name[0].toUpperCase() + name.slice(1) }), 50);
          }
        }}
      />
    </div>
  );
}
