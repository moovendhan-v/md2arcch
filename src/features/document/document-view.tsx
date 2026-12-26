"use client";

import { Columns3, Eye, FileText, Network, PanelLeft, Pencil, Printer, Rows3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { PALETTES, type Palette } from "@/domain/render/palette";
import { baseName, canonical, parseBook } from "@/domain/workspace/markdown";
import { bookOf, pagesIn, useDocuments, type Doc, type Space } from "@/stores/documents";
import { HighlightedDocument } from "@/features/editor/highlighted";
import { Paper, print } from "./paper";

// The text field and the coloured copy behind it must break their lines at the same places.
const TEXT = "px-4 py-3 font-mono text-base leading-[22px] whitespace-pre-wrap [overflow-wrap:anywhere] [tab-size:2] [font-variant-ligatures:none] sm:text-[13px]";

const BLOCKS = [
  { name: "Diagram", Icon: Network, text: "## New diagram\n\n```arch\ndiagram architecture\ndirection right\n\nweb \"Web app | What people see\" [icon: web]\napi \"API | Does the work\" [icon: server]\ndb \"PostgreSQL | Keeps the data\" [icon: postgres]\n\nweb -> api : HTTPS\napi -> db\n```\n" },
  { name: "Workflow rows", Icon: Rows3, text: "```flows\n# Web access\nBrowser | What people use | Visitors\n-> CDN | Cached pages | Edge\n-> Web app | Renders the page | Origin\n```\n" },
  { name: "Columns", Icon: Columns3, text: "```columns\n# Network\n- Two zones\n- Private subnets\n\n# Security\n- Roles per service\n- Encrypted at rest\n```\n" },
];

/** The file of a workspace as text, beside the page it makes. */
export function DocumentView({ space, palette, onEdit }: { space: Space; palette: Palette; onEdit(page: Doc): void }) {
  const docs = useDocuments((s) => s.docs);
  const text = bookOf(space, docs);
  /** What is being typed. The stored text is laid out in a fixed way, which would move the caret. */
  const [draft, setDraft] = useState(text);
  const [seen, setSeen] = useState(text);
  if (text !== seen) {
    setSeen(text);
    if (canonical(draft) !== text) setDraft(text);
  }
  const missing = !parseBook(draft).pages.length;
  const [writing, setWriting] = useState(() => matchMedia("(min-width: 1024px)").matches);
  /** The page keeps its layout beside the text and gets smaller instead. Phones get one column. */
  const [zoom, setZoom] = useState(1);
  const desk = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setZoom(e.contentRect.width < 560 ? 1 : Math.min(1, e.contentRect.width / 1100)));
    watch.observe(desk.current!);
    return () => watch.disconnect();
  }, []);
  const area = useRef<HTMLTextAreaElement>(null);
  const paper = useRef<HTMLElement>(null);
  /** Paper is white, so it is printed in the light colours whatever the screen shows. */
  const [printing, setPrinting] = useState(false);
  const onPrint = () => {
    flushSync(() => setPrinting(true));
    if (paper.current) print(paper.current, space.name);
    setPrinting(false);
  };

  /** Put a block on lines of its own at the caret, as if it was typed, so that Ctrl+Z takes it back. */
  const insert = (block: string) => {
    const put = () => {
      const el = area.current!;
      const value = el.value;
      let at = el.selectionEnd;
      // Never inside another block.
      const fences = [...value.matchAll(/^ {0,3}(`{3,}|~{3,})[^\n]*$/gm)];
      const inside = fences.findIndex((f, i) => i % 2 === 0 && f.index < at && (!fences[i + 1] || at < fences[i + 1].index + fences[i + 1][0].length));
      if (inside >= 0) at = fences[inside + 1] ? fences[inside + 1].index + fences[inside + 1][0].length : value.length;
      const end = value.indexOf("\n", at);
      at = end < 0 ? value.length : end;
      el.focus();
      el.setSelectionRange(at, at);
      document.execCommand("insertText", false, `\n\n${block}`);
    };
    if (writing) return put();
    setWriting(true);
    setTimeout(put, 50);
  };

  return (
    <div className="flex size-full flex-col">
      <div role="toolbar" aria-label="Document" className="flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-background px-2 py-1.5 [scrollbar-width:none]">
        <Button variant="ghost" size="sm" aria-pressed={writing} onClick={() => setWriting(!writing)}>
          {writing ? <><Eye className="lg:hidden" /><PanelLeft className="max-lg:hidden" /> <span className="lg:hidden">Read</span><span className="max-lg:hidden">Hide text</span></> : <><Pencil /> Write</>}
        </Button>
        <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
        <span className="shrink-0 px-1 text-xs text-muted-foreground max-sm:hidden">Insert</span>
        {BLOCKS.map(({ name, Icon, text }) => <Button key={name} variant="outline" size="sm" className="shrink-0" aria-label={`Insert ${name}`} onClick={() => insert(text)}><Icon /> {name}</Button>)}
        <Button variant="ghost" size="sm" className="ml-auto shrink-0" onClick={onPrint}><Printer /> Print or PDF</Button>
      </div>
      <div className="flex min-h-0 flex-1">
        {writing && (
          <section aria-label="Text" className="flex min-h-0 w-full flex-col border-r bg-card lg:w-[38%] lg:max-w-[620px] lg:shrink-0">
            <div className="flex h-9 shrink-0 items-center gap-2 border-b px-3 text-sm font-medium"><FileText className="size-4 text-muted-foreground" /> <span className="truncate">{space.link ? baseName(space.link.path) : space.name || "Untitled"}.md</span></div>
            <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="relative min-h-full">
            <div aria-hidden className={`pointer-events-none ${TEXT}`}><HighlightedDocument source={draft} /></div>
            <textarea
              ref={area}
              data-own-undo=""
              aria-label="Document text"
              spellCheck={false}
              className={`absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-foreground outline-none ${TEXT}`}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                useDocuments.getState().write(space.id, e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Tab" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                document.execCommand("insertText", false, "  ");
              }}
            />
            </div>
            </div>
            {missing && <p role="status" className="border-t bg-amber-500/12 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">Not saved: a document needs at least one diagram. Insert one, or press Ctrl+Z.</p>}
          </section>
        )}
        <div ref={desk} className={`min-w-0 flex-1 overflow-auto [scrollbar-gutter:stable] bg-muted/60 p-3 sm:p-6 ${writing ? "max-lg:hidden" : ""}`}>
          <div style={{ zoom }}>
          <Paper ref={paper} space={space} pages={pagesIn(docs, space)} palette={printing ? PALETTES.light : palette} onEdit={onEdit} />
          </div>
        </div>
      </div>
    </div>
  );
}
