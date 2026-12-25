"use client";

import { CircleHelp, Shapes } from "lucide-react";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { Problem } from "@/domain/dsl/types";
import { complete, type Completion, type Item } from "@/domain/editor/complete";
import { iconEdit, type Edit } from "@/domain/editor/icon-edit";
import { Highlighted } from "./highlighted";
import { IconDialog } from "./icon-dialog";

export interface EditorHandle {
  /** Select a line and scroll it into view. */
  goTo(line: number): void;
}

const LINE = 24;
const PAD = 12;
// The textarea and the coloured copy behind it must lay text out identically.
const TEXT = "px-3 py-3 font-mono text-[13px] leading-6 whitespace-pre [tab-size:2] [font-variant-ligatures:none]";

interface Props {
  value: string;
  problems: Problem[];
  onChange(v: string): void;
  onHelp(): void;
  /** Line of what is selected on the canvas. */
  marked?: number;
  /** The line the caret moved to by click or arrow key. */
  onCaret(line: number): void;
  ref?: Ref<EditorHandle>;
}

export function CodeEditor({ value, problems, onChange, onHelp, onCaret, marked, ref }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const [menu, setMenu] = useState<(Completion & { index: number; x: number; y: number }) | null>(null);
  const [icons, setIcons] = useState(false);
  const caret = useRef(0);
  const bad = new Set(problems.map((p) => p.line));

  const handle: EditorHandle = {
    goTo(line) {
      const el = area.current!;
      const lines = el.value.split("\n");
      const from = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
      el.focus({ preventScroll: true });
      el.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
      el.scrollTop = (line - 1) * LINE - el.clientHeight / 2 + LINE;
      el.scrollLeft = 0;
    },
  };
  useImperativeHandle(ref, () => handle);

  // A change from outside (undo, the canvas) would send the caret to the end; keep it at the change.
  const known = useRef(value);
  useLayoutEffect(() => {
    const el = area.current!;
    const before = known.current;
    known.current = value;
    if (before === value || document.activeElement !== el) return;
    let tail = 0;
    while (tail < Math.min(before.length, value.length) && before.at(-1 - tail) === value.at(-1 - tail)) tail++;
    el.setSelectionRange(value.length - tail, value.length - tail);
  }, [value]);

  useEffect(() => {
    const el = area.current!;
    if (!marked || document.activeElement === el) return;
    const y = (marked - 1) * LINE;
    if (y < el.scrollTop || y + 2 * LINE > el.scrollTop + el.clientHeight) el.scrollTo({ top: y - el.clientHeight / 2, behavior: "smooth" });
  }, [marked]);

  /** Replace a range as if it was typed. */
  const replace = ({ from, to, text }: Edit) => {
    const el = area.current!;
    el.focus({ preventScroll: true });
    el.setSelectionRange(from, to);
    document.execCommand("insertText", false, text);
  };

  const suggest = (el: HTMLTextAreaElement, force = false) => {
    const found = el.selectionStart === el.selectionEnd ? complete(el.value, el.selectionStart, force) : null;
    if (!found) return setMenu(null);
    const lines = el.value.slice(0, found.from).split("\n");
    const column = lines.at(-1)!.replace(/\t/g, "  ").length;
    const char = probe.current!.getBoundingClientRect().width / 10;
    setMenu({ ...found, index: 0, x: PAD + column * char - el.scrollLeft, y: PAD + lines.length * LINE - el.scrollTop });
  };

  const accept = (item: Item) => {
    if (!menu) return;
    replace({ from: menu.from, to: menu.to, text: item.insert });
    setMenu(null);
    // "icon: " leads straight on to the list of icons.
    if (item.kind === "attribute") suggest(area.current!);
  };

  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === " " && e.ctrlKey) {
      e.preventDefault();
      return suggest(e.currentTarget, true);
    }
    if (menu) {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) {
        e.preventDefault();
        return setMenu({ ...menu, index: (menu.index + step + menu.items.length) % menu.items.length });
      }
      if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
        e.preventDefault();
        return accept(menu.items[menu.index]);
      }
      if (e.key === "Escape") return setMenu(null);
      if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") setMenu(null);
    }
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      document.execCommand("insertText", false, "  ");
    }
  };

  const lines = value.split("\n");
  const report = (el: HTMLTextAreaElement) => onCaret(el.value.slice(0, el.selectionStart).split("\n").length);

  return (
    <div className="flex size-full flex-col bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-2 py-1">
        <span className="truncate text-xs text-muted-foreground">Ctrl+Space for suggestions</span>
        <div className="flex shrink-0">
          <Button variant="ghost" size="sm" onClick={onHelp}><CircleHelp /> Syntax</Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              caret.current = area.current!.selectionStart;
              setIcons(true);
            }}
          >
            <Shapes /> Icons
          </Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 font-mono text-[13px] leading-6">
        <div aria-hidden className="w-11 shrink-0 overflow-hidden border-r text-right text-muted-foreground select-none">
          <div className="py-3" style={{ transform: `translateY(${-scroll.y}px)` }}>
            {lines.map((_, i) => (
              <div key={i} className={`h-6 pr-2 ${bad.has(i + 1) ? "bg-destructive/15 text-destructive" : ""}`}>{i + 1}</div>
            ))}
          </div>
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {marked && <div className="absolute inset-x-0 h-6 border-l-2 border-primary bg-primary/8" style={{ top: PAD + (marked - 1) * LINE - scroll.y }} />}
            <div className={`w-max ${TEXT}`} style={{ transform: `translate(${-scroll.x}px, ${-scroll.y}px)` }}>
              <Highlighted source={value} />
            </div>
          </div>
          <span ref={probe} aria-hidden className="invisible absolute font-mono text-[13px] whitespace-pre">0000000000</span>
          <textarea
            ref={area}
            aria-label="Diagram source"
            aria-autocomplete="list"
            aria-controls={menu ? "suggestions" : undefined}
            aria-activedescendant={menu ? `suggestion-${menu.index}` : undefined}
            className={`absolute inset-0 size-full resize-none overflow-auto bg-transparent text-transparent caret-foreground outline-none ${TEXT}`}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            value={value}
            onChange={(e) => {
              known.current = e.target.value;
              onChange(e.target.value);
              const type = (e.nativeEvent as InputEvent).inputType;
              // Suggest while typing or deleting, not after a paste, undo or new line.
              if (type === "insertText" || (type?.startsWith("delete") && menu)) suggest(e.target);
              else setMenu(null);
            }}
            onScroll={(e) => {
              setScroll({ x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop });
              setMenu(null);
            }}
            onPointerDown={() => setMenu(null)}
            onBlur={() => setMenu(null)}
            onKeyDown={keys}
            onClick={(e) => report(e.currentTarget)}
            onKeyUp={(e) => /^(Arrow|Home|End|Page)/.test(e.key) && report(e.currentTarget)}
          />
          {menu && (
            <ul
              id="suggestions"
              role="listbox"
              aria-label="Suggestions"
              className="absolute z-10 max-h-52 w-56 overflow-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
              // Stay inside the editor: flip above the line near the bottom, and hug the right edge.
              ref={(el) => {
                if (!el?.parentElement) return;
                const { clientWidth, clientHeight } = el.parentElement;
                el.style.left = `${Math.max(0, Math.min(menu.x, clientWidth - el.offsetWidth - 4))}px`;
                const above = menu.y - LINE - el.offsetHeight;
                el.style.top = `${menu.y + el.offsetHeight > clientHeight && above >= 0 ? above : menu.y}px`;
              }}
            >
              {menu.items.map((item, i) => (
                <li
                  key={`${item.kind}-${item.label}`}
                  id={`suggestion-${i}`}
                  ref={i === menu.index ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                  role="option"
                  aria-selected={i === menu.index}
                  className={`flex cursor-pointer justify-between gap-3 rounded-md px-2 ${i === menu.index ? "bg-accent" : ""}`}
                  // Keep focus, and so the menu, until the item is applied.
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => accept(item)}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{item.kind}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {problems.length > 0 && (
        <ul role="status" className="max-h-28 shrink-0 overflow-auto border-t px-3 py-2 font-mono text-xs text-destructive">
          {problems.map((p, i) => (
            <li key={i}>
              <button type="button" className="w-full rounded px-1 text-left hover:bg-destructive/10" onClick={() => handle.goTo(p.line)}>Line {p.line}: {p.message}</button>
            </li>
          ))}
        </ul>
      )}
      <IconDialog
        open={icons}
        onOpenChange={setIcons}
        onPick={(name) => {
          setIcons(false);
          // After the dialog has handed focus back.
          setTimeout(() => replace(iconEdit(area.current!.value, caret.current, name)), 0);
        }}
      />
    </div>
  );
}
