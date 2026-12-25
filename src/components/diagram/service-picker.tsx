"use client";

import { ChevronRight, ChevronsUpDown, ImagePlus, LayoutGrid, Search, Wrench } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PROVIDERS, search, servicesFor, type Library, type Provider, type Service } from "@/data/services";
import type { DiagramKind } from "@/domain/dsl/types";
import { isCustom } from "@/domain/icons/custom";
import { BRANDS, CLOUD } from "@/domain/icons/registry";
import { useMine } from "@/stores/icons";
import { MyIcons } from "./my-icons";
import { NodeIcon } from "./node-icon";

/** Marks a drag that carries a service. */
export const SERVICE_TYPE = "application/x-md2arch-service";

export function ServiceIcon({ service: s, size = 24 }: { service: Pick<Service, "icon" | "shape" | "color" | "boundary">; size?: number }) {
  if (s.boundary) {
    return (
      <span className="flex items-center justify-center rounded-md border-[1.5px]" style={{ width: size, height: size, borderColor: s.color ?? "currentColor", color: s.color }}>
        {s.icon && <svg width={size * 0.6} height={size * 0.6} aria-hidden><NodeIcon name={s.icon} x={0} y={0} size={size * 0.6} color="currentColor" /></svg>}
      </span>
    );
  }
  if (!s.icon) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        {s.shape === "diamond" ? <path d="M12 3 22 12 12 21 2 12Z" /> : <rect x="2" y="6" width="20" height="12" rx={s.shape === "pill" ? 6 : 3} />}
      </svg>
    );
  }
  const inner = CLOUD[s.icon] || isCustom(s.icon) ? size : size * 0.84;
  return (
    <svg width={size} height={size} aria-hidden className={BRANDS[s.icon] || CLOUD[s.icon] ? "" : "text-primary"}>
      <NodeIcon name={s.icon} x={(size - inner) / 2} y={(size - inner) / 2} size={inner} color="currentColor" />
    </svg>
  );
}

function group(list: Service[]): [string, Service[]][] {
  const out = new Map<string, Service[]>();
  for (const s of list) out.set(s.category, [...(out.get(s.category) ?? []), s]);
  return [...out];
}

const LIBRARIES: [id: Library, name: string, mark: string, color: string][] = [
  ["all", "Everything", "", ""],
  ["aws", "AWS", "aws", "#ea8a00"],
  ["azure", "Azure", "Az", "#0078d4"],
  ["gcp", "Google Cloud", "G", "#4285f4"],
  ["k8s", "Kubernetes", "K8s", "#326ce5"],
  ["general", "Tools and logos", "", ""],
  ["mine", "My icons", "", ""],
];

function LibraryMark({ id }: { id: Library }) {
  const [, , mark, color] = LIBRARIES.find(([x]) => x === id)!;
  const Icon = id === "all" ? LayoutGrid : id === "mine" ? ImagePlus : Wrench;
  return mark ? (
    <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: color }}>{mark}</span>
  ) : (
    <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="size-3.5" /></span>
  );
}

function Tile({ service: s, onPick, draggable }: { service: Service; onPick(s: Service): void; draggable?: boolean }) {
  return (
    <button
      type="button"
      title={s.name}
      draggable={draggable}
      className="flex h-[72px] w-full flex-col items-center gap-1.5 rounded-lg pt-2.5 text-center outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-safe:transition-transform"
      onClick={() => onPick(s)}
      onDragStart={(e) => {
        e.dataTransfer.setData(SERVICE_TYPE, s.key);
        e.dataTransfer.effectAllowed = "copy";
      }}
    >
      <span className="shrink-0"><ServiceIcon service={s} size={26} /></span>
      <span className="line-clamp-2 w-full text-[11px] leading-[1.15] tracking-tight break-words">{s.name}</span>
    </button>
  );
}

/** Every service, by library and category. Click one to add it, or drag it onto the diagram. */
export function ServicePalette({ kind, hint, provider, onProvider, onPick, draggable, only, used = [] }: {
  kind: DiagramKind;
  hint: string;
  provider: Library;
  onProvider(p: Library): void;
  onPick(s: Service): void;
  draggable?: boolean;
  /** Leave out what has no icon of its own. */
  only?: "icons";
  /** Icons in the diagram, offered again at the top. */
  used?: string[];
}) {
  const [query, setQuery] = useState("");
  /** Sections that were opened or closed by hand. */
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const mine = useMine();
  const all = useMemo(() => [...mine, ...servicesFor(kind)].filter((s) => only !== "icons" || (s.icon && !s.boundary && s.category !== "Basics")), [kind, only, mine]);
  const searching = !!query.trim();
  const listed = (id: Library) => all.filter((s) => (id === "all" || s.provider === id) && s.category !== "Basics");
  const shown = searching ? search(all, query).slice(0, 60) : listed(provider);
  const again = [...new Set(used)].flatMap((icon) => all.find((s) => s.icon === icon && !s.boundary) ?? []).slice(0, 8);
  const basics = all.filter((s) => s.category === "Basics");
  const sections: [string, Service[]][] = searching
    ? [["Results", shown]]
    : [["Basics", basics] as [string, Service[]], ["In this diagram", again] as [string, Service[]], ...group(shown.filter((s) => s.provider !== "mine"))].filter(([, list]) => list.length);
  const [, libraryName] = LIBRARIES.find(([id]) => id === provider)!;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 p-2">
        <label className="relative block">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search services" placeholder={kind === "erd" ? "Search" : `Search ${all.length} components`} className="bg-background pl-8" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && shown[0] && onPick(shown[0])} />
        </label>
        {kind !== "erd" && !searching && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" aria-label={`Library: ${libraryName}`} className="h-9 w-full justify-start gap-2 bg-background px-1.5">
                <LibraryMark id={provider} />
                <span className="min-w-0 flex-1 truncate text-left">{libraryName}</span>
                <ChevronsUpDown className="text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {LIBRARIES.map(([id, name]) => (
                <DropdownMenuItem key={id} className="gap-2" onSelect={() => { onProvider(id); setOpen({}); }}>
                  <LibraryMark id={id} />
                  <span className={`flex-1 ${id === provider ? "font-medium" : ""}`}>{name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{listed(id).length}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {sections.map(([name, list]) => {
          // Everything at once is a lot, so there the categories start closed.
          const isOpen = searching || (open[name] ?? (provider !== "all" || name === "In this diagram" || name === "Basics" || name === "Boundaries"));
          return (
            <section key={name} aria-label={name} className="mb-1">
              <h3>
                <button type="button" aria-expanded={isOpen} disabled={searching} className="flex h-7 w-full items-center gap-1 rounded-md px-1 text-left text-xs font-medium text-muted-foreground outline-none enabled:hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setOpen({ ...open, [name]: !isOpen })}>
                  {!searching && <ChevronRight aria-hidden className={`size-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`} />}
                  <span className="flex-1">{name}</span>
                  <span className="tabular-nums opacity-70">{list.length}</span>
                </button>
              </h3>
              {isOpen && (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-0.5">
                  {list.map((s) => <li key={s.key}><Tile service={s} onPick={onPick} draggable={draggable} /></li>)}
                </ul>
              )}
            </section>
          );
        })}
        {(provider === "mine" || provider === "all") && !searching && kind !== "erd" && (provider === "mine" || mine.length > 0) && <MyIcons onPick={onPick} draggable={draggable} />}
        {!shown.length && searching && <p className="p-3 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>}
      </div>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

const PROVIDER_NAME = Object.fromEntries(PROVIDERS) as Record<Provider, string>;

/** Pick one service by typing; Enter takes the first. An unknown name can be used as it is. */
export function QuickPicker({ kind, label, first, onPick, onClose, custom = true, pool }: {
  kind: DiagramKind;
  label: string;
  /** Offered before anything is typed. */
  first: Service[];
  onPick(s: Service): void;
  onClose(): void;
  custom?: boolean;
  /** Search these only. */
  pool?: Service[];
}) {
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const mine = useMine();
  const all = useMemo(() => pool ?? [...(kind === "erd" ? [] : mine), ...servicesFor(kind)], [kind, pool, mine]);
  const typed = query.trim();
  const options: Service[] = typed ? search(all, typed).slice(0, 30) : first;
  if (typed && custom) options.push({ key: "custom", name: typed, provider: "general", category: "Basics", words: "" });

  const move = (by: number) => {
    const next = Math.max(0, Math.min(options.length - 1, at + by));
    setAt(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div
      role="dialog"
      aria-label={label}
      className="flex w-64 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && onClose()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === "ArrowDown") move(1);
        else if (e.key === "ArrowUp") move(-1);
        else if (e.key === "Enter" && options[at]) onPick(options[at]);
        else if (e.key === "Escape" || e.key === "Tab") onClose();
        else return;
        e.preventDefault();
      }}
    >
      <input
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls="picker-options"
        aria-activedescendant={options[at] ? `pick-${at}` : undefined}
        aria-label={label}
        placeholder={label}
        className="h-10 border-b bg-transparent px-3 text-base outline-none sm:text-sm"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
          list.current?.scrollTo({ top: 0 });
        }}
      />
      <ul ref={list} id="picker-options" role="listbox" aria-label="Services" className="max-h-64 overflow-auto p-1">
        {options.map((s, i) => (
          <li
            key={s.key}
            id={`pick-${i}`}
            role="option"
            aria-selected={i === at}
            className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm aria-selected:bg-accent"
            onPointerMove={() => i !== at && setAt(i)}
            // Before the input loses the focus, which would close the picker.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onPick(s)}
          >
            <ServiceIcon service={s} size={20} />
            <span className="min-w-0 flex-1 truncate">{s.key === "custom" ? `Add “${s.name}”` : s.name}</span>
            {s.provider !== "general" && <span className="text-xs text-muted-foreground">{PROVIDER_NAME[s.provider]}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
