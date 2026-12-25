"use client";

import { useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export interface Command {
  id: string;
  name: string;
  group: string;
  icon: ReactNode;
  run(): void;
}

function Menu({ commands, onClose }: { commands: Command[]; onClose(): void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const words = query.toLowerCase().split(/\s+/);
  const shown = commands.filter((c) => words.every((w) => `${c.group} ${c.name}`.toLowerCase().includes(w)));

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    // After this dialog has closed, so one that the command opens keeps the focus.
    setTimeout(c.run);
  };

  return (
    <>
      <input
        role="combobox"
        aria-expanded
        aria-controls="commands"
        aria-activedescendant={shown[index] ? `command-${shown[index].id}` : undefined}
        aria-label="Search commands"
        placeholder="Type a command or diagram name…"
        className="w-full border-b bg-transparent px-4 py-3 text-base outline-none sm:text-sm"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") run(shown[index]);
          const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
          if (step && shown.length) {
            e.preventDefault();
            setIndex((index + step + shown.length) % shown.length);
          }
        }}
      />
      <ul id="commands" role="listbox" aria-label="Commands" className="max-h-80 overflow-auto p-1.5">
        {shown.map((c, i) => (
          <li key={c.id} role="presentation">
            {c.group !== shown[i - 1]?.group && <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{c.group}</p>}
            <div
              id={`command-${c.id}`}
              role="option"
              aria-selected={i === index}
              ref={i === index ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 [&_svg]:size-4 [&_svg]:text-muted-foreground ${i === index ? "bg-accent" : ""}`}
              onPointerMove={() => setIndex(i)}
              onClick={() => run(c)}
            >
              {c.icon}
              <span className="truncate">{c.name}</span>
            </div>
          </li>
        ))}
        {!shown.length && <li className="px-2 py-6 text-center text-muted-foreground">Nothing matches.</li>}
      </ul>
    </>
  );
}

export function CommandMenu({ open, onOpenChange, commands }: { open: boolean; onOpenChange(v: boolean): void; commands: Command[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogTitle className="sr-only">Commands</DialogTitle>
        <DialogDescription className="sr-only">Search for an action or a diagram</DialogDescription>
        <Menu commands={commands} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
