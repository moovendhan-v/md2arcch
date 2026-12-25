"use client";

import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { PROVIDERS, search, servicesFor, type Provider, type Service } from "@/data/services";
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

/** Every service, by cloud and category. Click one to add it, or drag it onto the diagram. */
export function ServicePalette({ kind, hint, provider, onProvider, onPick, draggable, only }: {
  kind: DiagramKind;
  hint: string;
  provider: Provider;
  onProvider(p: Provider): void;
  onPick(s: Service): void;
  draggable?: boolean;
  /** Leave out what has no icon of its own. */
  only?: "icons";
}) {
  const [query, setQuery] = useState("");
  const mine = useMine();
  const all = useMemo(() => [...mine, ...servicesFor(kind)].filter((s) => only !== "icons" || (s.icon && !s.boundary && s.category !== "Basics")), [kind, only, mine]);
  const basics = all.filter((s) => s.category === "Basics");
  const shown = query.trim() ? search(all, query).slice(0, 60) : all.filter((s) => s.provider === provider && s.category !== "Basics");
  const sections: [string, Service[]][] = query.trim() ? [["Results", shown]] : [...(basics.length ? [["Basics", basics] as [string, Service[]]] : []), ...group(shown)];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 p-2">
        <label className="relative block">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search services" placeholder="Search services" className="bg-background pl-8" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && shown[0] && onPick(shown[0])} />
        </label>
        {kind !== "erd" && !query.trim() && (
          <div role="group" aria-label="Cloud" className="flex flex-wrap gap-1">
            {PROVIDERS.map(([id, name]) => (
              <button key={id} type="button" aria-pressed={provider === id} className="rounded-full border bg-background px-2 py-0.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-foreground" onClick={() => onProvider(id)}>
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {provider === "mine" && !query.trim() && kind !== "erd" && <MyIcons onPick={onPick} draggable={draggable} />}
        {sections.filter(([name]) => name !== "My icons").map(([name, list]) => (
          <section key={name} aria-label={name} className="mb-2">
            <h3 className="px-1 py-1 text-xs font-medium text-muted-foreground">{name}</h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-0.5">
              {list.map((s) => (
                <li key={s.key}>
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
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!shown.length && !basics.length && !!query.trim() && <p className="p-3 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>}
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
