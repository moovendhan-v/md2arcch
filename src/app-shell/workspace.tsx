"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, CircleHelp, Code2, LayoutList, Columns2, Copy, Download, FileText, FolderGit2, GitCommitHorizontal, ListOrdered, Network, Play, Plug, Plus, Share2, Sparkles, SunMoon, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Canvas, type Marks } from "@/components/diagram/canvas";
import { ServicePalette } from "@/components/diagram/service-picker";
import { MyIcons } from "@/components/diagram/my-icons";
import { handy, serviceOf, type Service } from "@/data/services";
import type { CanvasActions } from "@/components/diagram/selection-bar";
import type { Selection } from "@/components/diagram/selection";
import { EXPORTS, Header, type ExportFormat } from "@/components/shell/header";
import { PageTabs } from "@/components/shell/page-tabs";
import { FilesDrawer } from "@/components/shell/files-drawer";
import { CanvasBar, type CanvasTool } from "@/components/shell/canvas-bar";
import { WorkspaceList } from "@/components/shell/workspace-list";
import { Split } from "@/components/shell/split";
import { Button } from "@/components/ui/button";
import { fullLabel, parse } from "@/domain/dsl/parse";
import type { Direction } from "@/domain/dsl/types";
import { addGroup, addNode, connect, duplicateNode, editEdge, editGroup, editNode, moveTo, nameNode, nudge, removeNode, setDirection, splitEdge, tidy, ungroup, type Look, type Place } from "@/domain/editor/node-edit";
import { clearSteps, continueSteps, numberSteps, shiftSteps, tidySteps } from "@/domain/editor/steps";
import { layout } from "@/domain/layout";
import { freeSteps, isMoved } from "@/domain/layout/moved";
import { PALETTES } from "@/domain/render/palette";
import { AgentsPanel, ReviewBar, WaitingBar } from "@/features/agents/agents-panel";
import { accepted } from "@/features/agents/link";
import { useReview } from "@/features/agents/use-review";
import { AnalyzeDialog } from "@/features/analyze/analyze-dialog";
import { CommandMenu, type Command } from "@/features/command/command-menu";
import { DocumentView } from "@/features/document/document-view";
import { IconsPanel } from "@/features/editor/icons-panel";
import { ComponentsPanel } from "@/features/editor/components-panel";
import { CodeEditor, type EditorHandle } from "@/features/editor/code-editor";
import { download, toPng, toSvg } from "@/features/export/export";
import { CommitDialog } from "@/features/github/commit-dialog";
import { DiffView } from "@/features/github/diff-view";
import { OpenDialog } from "@/features/github/open-dialog";
import { SyncBar } from "@/features/github/sync-bar";
import { readNewLink, withoutFileLink } from "@/features/github/file-link";
import { useFileLink } from "@/features/github/use-file-link";
import { useRepoIcons } from "@/features/github/use-repo-icons";
import { useSync } from "@/features/github/use-sync";
import { Present } from "@/features/present/present";
import { ShareDialog } from "@/features/share/share-dialog";
import { HelpDialog } from "@/features/help/help-dialog";
import { NewDialog, type Target } from "@/features/start/new-dialog";
import { useDiagram } from "@/hooks/use-diagram";
import { useMedia } from "@/hooks/use-media";
import { api } from "@/services/api";
import { useAgents } from "@/stores/agents";
import { baseName } from "@/domain/workspace/markdown";
import { pagesIn, repoOf, selectActive, selectSpace, textOf, useDocuments } from "@/stores/documents";
import { breakStep, joinStep, redo, undo, useHistory } from "@/stores/history";
import { useIcons } from "@/stores/icons";
import { useUi } from "@/stores/ui";
import { useEarlyVoice } from "@/features/present/use-speech";

export function Workspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([useDocuments.persist.rehydrate(), useUi.persist.rehydrate(), useIcons.persist.rehydrate(), useAgents.persist.rehydrate()]).then(() => setReady(true));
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

type DialogName = "present" | "share" | "new" | "analyze" | "open" | "commit" | "command" | "help";

function Studio() {
  const doc = useDocuments(selectActive);
  const docs = useDocuments((s) => s.docs);
  const speaker = useUi((s) => s.speaker);
  useEarlyVoice(!!doc?.source.trim() && speaker === "off");
  const spaces = useDocuments((s) => s.spaces);
  const space = useDocuments(selectSpace);
  const text = textOf(space, docs);
  const { setSource, select } = useDocuments.getState();
  const { view, setView, writing, panel: listed, tipsSeen, hideTips, provider, welcomed, set: setUi } = useUi();
  // Phones are tall and narrow, so diagrams run downwards there unless switched.
  const phone = useMedia("(max-width: 767px)");
  const [phoneDirection, setPhoneDirection] = useState<Direction>("down");
  const { review, before, setBefore, ...reviewing } = useReview();
  const proposals = useAgents((s) => s.proposals);
  const agents = useAgents((s) => (s.on ? s.status : null));
  const [panel, setPanel] = useState(false);
  const wide = useMedia("(min-width: 1024px)");
  // The panel covers the canvas on narrow screens, so there it opens only when asked for.
  const [over, setOver] = useState(false);
  const icons = panel ? null : wide || over ? (listed ?? (over ? "library" : null)) : null;
  const [tool, setTool] = useState<CanvasTool>("select");
  const adder = useRef<() => void>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  // A proposal is shown in place of the diagram, and the diagram itself stays as it is.
  const proposed = review && review.proposal.kind !== "commit" && !before ? review.after : undefined;
  const looking = !!review && review.proposal.kind !== "commit";
  const source = proposed ?? doc.source;
  const { diagram, scene, problems, error, written } = useDiagram(source, phone ? phoneDirection : undefined);
  const { resolvedTheme, setTheme } = useTheme();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me }).data;
  const signedIn = !!me?.user;
  const linked = useFileLink(me);
  const sync = useSync(space, text, signedIn);
  useRepoIcons(doc, space, signedIn);
  const palette = PALETTES[resolvedTheme === "dark" ? "dark" : "light"];
  const content = useRef<SVGGElement>(null);
  const editor = useRef<EditorHandle>(null);
  // A new visitor chooses what to start from, unless a link did.
  const [meantFor] = useState(() => readNewLink(location.search) ?? undefined);
  const [welcome, setWelcome] = useState(!welcomed && !linked);
  const [message, setMessage] = useState<string>();
  const [dialog, setDialog] = useState<DialogName | null>((welcomed && !meantFor) || linked ? null : "new");
  useEffect(() => setUi({ welcomed: true }), [setUi]);
  useEffect(() => { if (meantFor) history.replaceState(null, "", withoutFileLink(location.href)); }, [meantFor]);
  const [target, setTarget] = useState<Target>({ page: false, repo: meantFor });
  const create = (next: Partial<Target> = {}) => {
    setDrawer(false);
    setTarget({ page: false, repo: repoOf(space), ...next });
    setDialog("new");
  };
  /** Ctrl+S and every Save button. */
  const save = () => {
    if (signedIn) setDialog("commit");
    else if (me?.configured) toast("Sign in with GitHub to save this to your repository", { description: "Until then it is kept in this browser.", action: { label: "Sign in", onClick: () => window.open("/api/auth/github/login", "_self") } });
    else toast("Kept in this browser", { description: "GitHub is not set up on this server." });
  };
  const toggle = (name: DialogName) => (open: boolean) => {
    if (!open) setWelcome(false);
    setDialog(open ? name : null);
  };
  const [drawer, setDrawer] = useState(false);

  // What is selected and what is being named belong to one document.
  const [picked, setPicked] = useState<{ doc: string; selection: Selection; naming?: string; fresh?: boolean } | null>(null);
  const mine = picked?.doc === doc.id ? picked : null;
  const selection = looking ? null : (mine?.selection ?? null);
  const choose = (next: Selection | null) => setPicked(next && { doc: doc.id, selection: next });
  const selectedNode = selection?.kind === "node" ? scene?.nodes.find((n) => n.id === selection.id) : undefined;
  const marked = selection?.kind === "node" || selection?.kind === "group" ? (selection.kind === "node" ? selectedNode : scene?.groups.find((g) => g.id === selection.id))?.line : undefined;

  // The first layout of a document arrives after it is selected.
  const [shown, setShown] = useState<{ scene: typeof scene; id: string; kind: typeof diagram.kind; marks?: Marks }>({ scene, id: "", kind: diagram.kind });
  if (scene !== shown.scene) setShown({ scene, id: proposed && review?.proposal.kind === "create" ? review.proposal.id : doc.id, kind: diagram.kind, marks: proposed && review?.proposal.kind !== "create" ? review?.changes.marks : undefined });

  const steps = useHistory((s) => s.steps[doc.id]);

  /** Change the source from the canvas, as an undo step of its own. */
  const change = (next: string) => {
    hideTips();
    breakStep();
    setSource(next);
  };
  /** Select something just added; a placeholder name is asked for at once. */
  const added = (kind: "node" | "group", r: { source: string; id: string }, name = false) => {
    change(r.source);
    setPicked({ doc: doc.id, selection: { kind, id: r.id }, ...(name ? { naming: r.id, fresh: true } : {}) });
  };
  const lookOf = (s: Service): Look => ({ label: s.name, icon: s.icon, shape: s.shape, color: s.color });
  const place = (s: Service, at: Place) => {
    if (s.boundary) return addGroup(doc.source, lookOf(s), { group: at.group });
    const r = addNode(doc.source, diagram.kind, lookOf(s), at);
    // In a numbered diagram, what is added is the next step.
    return at.from ? { ...r, source: continueSteps(r.source, diagram.edges.length) } : r;
  };
  /** After something went, the numbers close up, if they had no gaps before. */
  const without = (next: string) => (tidySteps(doc.source) === doc.source ? tidySteps(next) : next);
  const wrap = (ids: string[], s: Service) => added("group", addGroup(doc.source, lookOf(s), { around: ids }), s.unnamed);

  const openReview = (p: (typeof proposals)[number]) => {
    choose(null);
    setPanel(true);
    if (view === "code" || view === "document") setView("split");
    reviewing.start(p);
  };

  /** A click in the palette. What is selected decides where it goes, and stays selected to add more. */
  const fromPalette = (s: Service) => {
    setOver(false);
    if (looking) return void toast("Apply or reject the proposed change first");
    if (replacing && replacing === selectedNode?.id && !s.boundary) {
      setReplacing(null);
      return actions.replace(replacing, s);
    }
    const sel = selection?.kind === "node" && selection.quiet ? null : selection;
    if (s.boundary && (sel?.kind === "node" || sel?.kind === "many")) return wrap(sel.kind === "node" ? [sel.id] : sel.ids, s);
    if (sel?.kind === "edge") return actions.insert(sel.index, s);
    const at: Place = sel?.kind === "node" ? { from: sel.id } : sel?.kind === "group" ? { group: sel.id } : {};
    const r = place(s, at);
    if (s.boundary || s.unnamed) return added(s.boundary ? "group" : "node", r, s.unnamed);
    change(r.source);
    if (!sel || sel.kind === "many") choose({ kind: "node", id: r.id, quiet: true });
  };
  const hint = ((): string => {
    const name = selection?.kind === "node" && !selection.quiet ? selectedNode?.label : selection?.kind === "group" ? scene?.groups.find((g) => g.id === selection.id)?.label : undefined;
    if (selection?.kind === "edge") return "Click a service to insert it into the connection.";
    if (selection?.kind === "many") return "Click a boundary to draw it around the selection.";
    if (name) return selection?.kind === "group" ? `Click to add inside ${name}.` : `Click to add after ${name}.`;
    return phone ? "Tap to add." : "Click to add, or drag onto the diagram.";
  })();

  /** A phone may show it turned. What is then moved by hand belongs to that direction. */
  const asSeen = phone && phoneDirection !== written ? setDirection(doc.source, phoneDirection) : doc.source;
  const actions: CanvasActions = {
    add: (s, at) => added(s.boundary ? "group" : "node", place(s, at), s.unnamed),
    insert: (index, s) => {
      const r = splitEdge(doc.source, index, diagram.kind, lookOf(s));
      added("node", { ...r, source: shiftSteps(r.source, index) }, s.unnamed);
    },
    number: (clear) => change(clear ? clearSteps(doc.source) : numberSteps(doc.source)),
    replace: (id, s) => {
      const node = scene?.nodes.find((n) => n.id === id);
      // Keep a name the user gave; a service's own name follows the service.
      const own = !node || node.label === serviceOf(node.icon)?.name;
      change(editNode(doc.source, id, { icon: s.icon, shape: s.shape ?? (s.provider === "general" ? undefined : "box"), ...(own ? { label: node ? fullLabel({ ...node, label: s.name }) : s.name } : {}) }));
    },
    write: (at) => added("node", addNode(doc.source, diagram.kind, { label: "Text", shape: "text" }, at), true),
    wrap,
    duplicate: (id) => added("node", duplicateNode(doc.source, id)),
    connect: (from, to, at) => {
      change(continueSteps(connect(doc.source, from, to, at), diagram.edges.length));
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
    style: (s, look) => {
      if (s.kind === "group") change(editGroup(doc.source, s.id, look));
      else if (s.kind !== "edge") change((s.kind === "many" ? s.ids : [s.id]).reduce((text, id) => editNode(text, id, look), doc.source));
    },
    move: (ids, dx, dy) => change(ids.reduce((text, id) => nudge(text, id, dx, dy), asSeen)),
    moveTo: (id, group, at) => {
      const next = moveTo(asSeen, id, group);
      // Its new place is counted from where it would go by itself in there.
      void layout(parse(next).diagram).then((there) => {
        if (selectActive(useDocuments.getState()).source !== doc.source) return;
        const own = [...there.nodes, ...there.groups].find((x) => x.id === id);
        const into = there.groups.find((g) => g.id === group);
        if (!own || !at) return change(next);
        change(nudge(next, id, ...freeSteps(there, id, at.x + (into?.x ?? 0) - own.x, at.y + (into?.y ?? 0) - own.y)));
      }, () => change(next));
    },
    edge: (index, look) => change(editEdge(look.path ? asSeen : doc.source, index, look)),
    remove: (s, deep) => {
      if (s.kind === "edge") change(without(editEdge(doc.source, s.index, null)));
      else if (s.kind === "group" && !deep) change(without(ungroup(doc.source, s.id)));
      else change(without((s.kind === "many" ? s.ids : [s.id]).reduce(removeNode, doc.source)));
      choose(null);
    },
    showCode: (s) => {
      const line = (s.kind === "node" || s.kind === "group") && (scene?.nodes.find((n) => n.id === s.id) ?? scene?.groups.find((g) => g.id === s.id))?.line;
      if (line) showLine(line);
    },
  };

  const showLine = (line: number) => {
    setUi({ writing: "code" });
    if (view === "diagram" || (view === "split" && matchMedia("(max-width: 767px)").matches)) setView("code");
    // After the editor is visible.
    setTimeout(() => editor.current?.goTo(line), 30);
  };

  const onExport = async (format: ExportFormat) => {
    try {
      if (format === "source") return download(`${space.name}.md`, new Blob([text], { type: "text/markdown" }));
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
  const closePanel = () => {
    setOver(false);
    setUi({ panel: null });
  };
  const onPanel = (next: "library" | "mine") => {
    const close = icons === next;
    setPanel(false);
    setOver(!close);
    setUi({ panel: close ? null : next });
  };

  const onSave = useEffectEvent(save);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog((d) => (d === "command" ? null : "command"));
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!document.querySelector("[role=dialog]")) onSave();
      } else if (e.key === "Escape" && !e.defaultPrevented) {
        setPicked(null);
        setReplacing(null);
        setTool("select");
      } else if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) {
        // One history for the text and the canvas; other fields keep their own.
        const el = e.target as HTMLElement;
        if (el.closest("input, [role=dialog], [data-own-undo]") || document.querySelector("[data-marks]")) return;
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
          { id: "new", group: "Actions", name: "New workspace", icon: <Plus />, run: () => create() },
          { id: "page", group: "Actions", name: "New page in this workspace", icon: <Plus />, run: () => create({ page: true }) },
          ...(diagram.kind !== "erd" && diagram.edges.length ? [{ id: "steps", group: "Actions", name: "Number the steps (1, 2, 3a, 3b)", icon: <ListOrdered />, run: () => actions.number() }] : []),
          { id: "present", group: "Actions", name: "Present, step by step", icon: <Play />, run: () => setDialog("present") },
          { id: "share", group: "Actions", name: "Share a link", icon: <Share2 />, run: () => setDialog("share") },
          { id: "agents", group: "Actions", name: "Agents (MCP and UTCP)", icon: <Plug />, run: () => setPanel(true) },
          { id: "repo", group: "Actions", name: "Diagram from a repository", icon: <Sparkles />, run: () => setDialog("analyze") },
          ...(signedIn
            ? [
                { id: "open", group: "Actions", name: "Open from GitHub", icon: <FolderGit2 />, run: () => setDialog("open") },
                { id: "commit", group: "Actions", name: "Save to GitHub", icon: <GitCommitHorizontal />, run: save },
              ]
            : []),
          ...EXPORTS.map(([format, name]) => ({ id: format, group: "Export", name, icon: format === "copy" ? <Copy /> : <Download />, run: () => void onExport(format) })),
          { id: "v-document", group: "View", name: "Document", icon: <BookOpen />, run: () => setView("document") },
          { id: "v-code", group: "View", name: "Code only", icon: <Code2 />, run: () => setView("code") },
          { id: "v-split", group: "View", name: "Code and canvas", icon: <Columns2 />, run: () => setView("split") },
          { id: "v-diagram", group: "View", name: "Canvas only", icon: <Network />, run: () => setView("diagram") },
          { id: "theme", group: "View", name: "Toggle dark theme", icon: <SunMoon />, run: onTheme },
          { id: "help", group: "Help", name: "Syntax and shortcuts", icon: <BookOpen />, run: () => setDialog("help") },
          ...(scene?.nodes ?? []).map((n) => ({
            id: `node-${n.id}`,
            group: "Nodes in this diagram",
            name: n.label,
            icon: <Network />,
            run: () => {
              if (view === "code" || view === "document") setView("split");
              choose({ kind: "node", id: n.id });
            },
          })),
          ...docs.filter((d) => d.id !== doc.id).map((d) => ({ id: d.id, group: "Go to page", name: d.space === space.id ? d.name : `${spaces.find((s) => s.id === d.space)?.name} / ${d.name}`, icon: <FileText />, run: () => select(d.id) })),
        ];

  return (
    <div className="flex h-dvh flex-col">
      <Header
        onMenu={() => setDrawer((v) => !v)}
        onSearch={() => setDialog("command")}
        onNew={() => create()}
        onPage={() => create({ page: true })}
        onAnalyze={() => { setTarget({ page: false, repo: repoOf(space) }); setDialog("analyze"); }}
        onOpen={() => setDialog("open")}
        onCommit={save}
        onAgents={() => (panel ? setPanel(false) : proposals.length && !review ? openReview(proposals[0]) : setPanel(true))}
        waiting={agents === "on" || proposals.length ? proposals.length : null}
        onTheme={onTheme}
        onHelp={() => setDialog("help")}
        onExport={(f) => void onExport(f)}
        onPresent={() => setDialog("present")}
        onShare={() => setDialog("share")}
      />
      {signedIn && space.link && <SyncBar key={space.id} space={space} text={text} state={sync.state} pull={sync.pull} onRefresh={sync.refresh} />}
      <div className="relative flex min-h-0 flex-1">
        <FilesDrawer open={drawer} onClose={() => setDrawer(false)}>
          <WorkspaceList signedIn={signedIn} configured={!!me?.configured} onNew={(repo) => create({ repo })} onAddRepo={() => { setDrawer(false); setDialog("open"); }} onDone={() => setDrawer(false)} />
        </FilesDrawer>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {view !== "document" && pagesIn(docs, space).length > 1 && <PageTabs onAdd={() => create({ page: true })} />}
        {view === "document" ? <DocumentView key={space.id} space={space} palette={palette} onEdit={(page) => { select(page.id); setView("diagram"); }} /> : <Split
          editor={
            looking && review?.after !== undefined ? (
              <DiffView full before={review.before} after={review.after} />
            ) : (
            <div className="flex size-full flex-col">
              <div role="group" aria-label="Edit as" className="flex shrink-0 items-center gap-0.5 border-b bg-card p-1.5 pl-3">
                <span className="mr-auto flex min-w-0 items-center gap-2 text-sm font-medium"><FileText className="size-4 shrink-0 text-muted-foreground" /> <span className="truncate">{space.link ? baseName(space.link.path) : space.name || "Untitled"}</span></span>
                {([["components", "Components", LayoutList], ["code", "Code", Code2]] as const).map(([id, name, Icon]) => (
                  <Button key={id} variant="ghost" size="sm" aria-pressed={writing === id} className={`${writing === id ? "bg-accent text-foreground" : "text-muted-foreground"}`} onClick={() => setUi({ writing: id })}>
                    <Icon /> {name}
                    {id === "code" && problems.length > 0 && <span aria-label={`${problems.length} problems`} className="rounded-full bg-destructive/15 px-1.5 text-xs text-destructive">{problems.length}</span>}
                  </Button>
                ))}
                <Button variant="ghost" size="icon-sm" aria-label="Syntax and shortcuts" title="Syntax and shortcuts" className="text-muted-foreground" onClick={() => setDialog("help")}><CircleHelp /></Button>
              </div>
              {writing === "components" && <div className="min-h-0 flex-1"><ComponentsPanel key={doc.id} diagram={diagram} selection={selection} onSelect={choose} actions={actions} /></div>}
              {/* Stays, so that it keeps its place and its undo steps. */}
              <div className={`min-h-0 flex-1 ${writing === "code" ? "" : "hidden"}`}>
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
              onCaret={(line) => {
                const at = scene?.nodes.find((n) => n.line === line);
                choose(at ? { kind: "node", id: at.id, quiet: true } : null);
              }}
            />
              </div>
            </div>
            )
          }
          preview={
            scene && (
              <div className="flex size-full flex-col">
              {!phone && <CanvasBar tool={tool} onTool={setTool} grouped={diagram.kind === "architecture" || diagram.kind === "flowchart"} off={looking} onAdd={() => adder.current?.()} handy={handy(diagram.kind, diagram.nodes.map((n) => n.icon))} onPick={fromPalette} open={!!icons} onOpen={() => (icons ? closePanel() : onPanel("library"))} />}
              <div className="min-h-0 flex-1">
              <Canvas
                key={shown.id}
                scene={scene}
                kind={shown.kind}
                palette={palette}
                contentRef={content}
                direction={diagram.direction}
                readOnly={looking}
                tool={tool}
                onTool={setTool}
                adder={adder}
                onPresent={() => setDialog("present")}
                onTidy={!looking && isMoved(diagram) ? () => change(tidy(doc.source)) : undefined}
                marks={looking && !before ? shown.marks : undefined}
                onDirection={looking || diagram.kind === "sequence" ? undefined : phone ? setPhoneDirection : (d) => change(setDirection(doc.source, d))}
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
                history={looking ? {} : { undo: steps?.past.length ? undo : undefined, redo: steps?.future.length ? redo : undefined }}
              >
                {looking && review && <ReviewBar review={review} before={before} onBefore={setBefore} onAccept={reviewing.accept} onReject={reviewing.reject}/>}
                {!review && proposals.length > 0 && !mine?.naming && <WaitingBar proposals={proposals} onReview={openReview} />}
                {!scene.nodes.length && !scene.groups.length && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="font-medium">Nothing here yet</p>
                    <p className="text-sm text-muted-foreground">{phone ? "Tap Add to place your first service." : "Drag a service here, or press / to search."}</p>
                    <Button variant="outline" size="sm" className="pointer-events-auto" onClick={() => create()}>Browse samples</Button>
                  </div>
                )}
                {problems.length > 0 && view === "diagram" && (
                  <Button variant="outline" size="sm" className="absolute top-3 right-3 text-destructive shadow-md" onClick={() => showLine(problems[0].line)}>
                    {problems.length} {problems.length === 1 ? "problem" : "problems"} in the code
                  </Button>
                )}
                {!tipsSeen && !selection && !looking && scene.nodes.length > 0 && (
                  <div className="absolute bottom-16 left-1/2 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover py-1 pr-1 pl-3 text-xs text-muted-foreground shadow-md">
                    <span>{phone ? "Tap a node to edit it. Drag its dots to connect." : "Click to edit. Drag to move. Drag a dot to connect."}</span>
                    <Button variant="ghost" size="icon-xs" aria-label="Hide tip" onClick={hideTips}><X /></Button>
                  </div>
                )}
              </Canvas>
              </div>
              </div>
            )
          }
        />}
        </div>
        {icons && view !== "document" && view !== "code" && (
          <IconsPanel
            library={<ServicePalette key={diagram.kind} kind={diagram.kind} hint={replacing && replacing === selectedNode?.id ? `Click the new icon for ${selectedNode.label}.` : hint} provider={provider} onProvider={(p) => setUi({ provider: p })} onPick={fromPalette} draggable={!phone} used={diagram.nodes.flatMap((n) => n.icon ?? [])} />}
            mine={<div className="min-h-0 flex-1 overflow-auto p-2"><MyIcons search onPick={fromPalette} draggable={!phone} /></div>}
            selected={selectedNode}
            replacing={!!replacing && replacing === selectedNode?.id}
            onReplacing={(on) => setReplacing(on && selectedNode ? selectedNode.id : null)}
            onClose={closePanel}
          />
        )}
        {panel && (
          <AgentsPanel
            onClose={() => {
              setPanel(false);
              reviewing.stop();
            }}
            review={review}
            onReview={openReview}
            onAccept={reviewing.accept}
            onReject={reviewing.reject}
            onBack={reviewing.stop}
            canCommit={signedIn}
            onCommit={(p) => {
              if (p.kind !== "commit") return;
              accepted(p);
              reviewing.stop();
              setMessage(p.message);
              setDialog("commit");
            }}
          />
        )}
      </div>
      <NewDialog welcome={welcome} open={dialog === "new"} onOpenChange={toggle("new")} onFromRepo={() => setDialog("analyze")} target={target} onTarget={setTarget} />
      <AnalyzeDialog open={dialog === "analyze"} onOpenChange={toggle("analyze")} target={target} onTarget={setTarget} />
      {dialog === "present" && <Present name={space.name} pages={pagesIn(docs, space)} start={doc.id} palette={palette} onClose={(page) => { setDialog(null); select(page.id); }} />}
      {dialog === "share" && <ShareDialog space={space} pages={pagesIn(docs, space)} active={doc} document={view === "document"} onClose={() => setDialog(null)} />}
      {dialog === "open" && <OpenDialog open onOpenChange={toggle("open")} />}
      {dialog === "commit" && <CommitDialog space={space} pull={sync.pull} suggested={message} onClose={() => { setDialog(null); setMessage(undefined); }} />}
      <CommandMenu open={dialog === "command"} onOpenChange={toggle("command")} commands={commands} />
      <HelpDialog open={dialog === "help"} onOpenChange={toggle("help")} />
    </div>
  );
}
