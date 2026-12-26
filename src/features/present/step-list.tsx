import { ListOrdered, PanelBottom, PanelRight, Volume2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { calm } from "@/components/diagram/use-tween";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Moment } from "@/domain/present/moments";

type Side = "right" | "bottom";

/** Where the steps are listed. */
export function StepsMenu({ listed, canRight, onSide }: { listed: Side | "off"; canRight: boolean; onSide(side: Side | "off"): void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="List of steps" title="List of steps, with what is said" className={listed === "off" ? "text-muted-foreground" : "text-primary"}><ListOrdered /></Button></DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Steps, and what is said in each</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={listed} onValueChange={(v) => onSide(v as Side | "off")}>
          {canRight && <DropdownMenuRadioItem value="right">On the right</DropdownMenuRadioItem>}
          <DropdownMenuRadioItem value="bottom">Below the diagram</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="off">Hidden</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Every step with the words that are said in it. A click shows and says it again. */
export function StepList({ side, name, intro, moments, at, aloud, onPick, onSide, canRight = true }: {
  side: Side;
  name: string;
  intro: { say: string };
  moments: Moment[];
  at: number;
  aloud: boolean;
  onPick(at: number): void;
  onSide(side: Side | "off"): void;
  canRight?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const right = side === "right";
  useEffect(() => {
    const el = list.current;
    const now = el?.children[at] as HTMLElement | undefined;
    if (!el || !now) return;
    // Only the list moves, not the page around it.
    el.scrollTo({ top: now.offsetTop - (el.clientHeight - now.offsetHeight) / 2, left: now.offsetLeft - (el.clientWidth - now.offsetWidth) / 2, behavior: calm() ? "auto" : "smooth" });
  }, [at, side]);
  const all = [{ title: name, say: intro.say.slice(name.length + 2) }, ...moments];
  const Other = right ? PanelBottom : PanelRight;
  return (
    <section aria-label="Steps and what is said" className={`flex shrink-0 flex-col bg-card ${right ? "w-80 border-l" : "border-t"}`}>
      <header className="flex h-10 shrink-0 items-center gap-1 pr-2 pl-4">
        <h2 className="text-xs font-medium text-muted-foreground">Steps and what is said</h2>
        {canRight && <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" aria-label={right ? "Move below the diagram" : "Move to the right"} title={right ? "Move below the diagram" : "Move to the right"} onClick={() => onSide(right ? "bottom" : "right")}><Other /></Button>}
        <Button variant="ghost" size="icon-sm" className={`text-muted-foreground ${canRight ? "" : "ml-auto"}`} aria-label="Hide the steps" title="Hide" onClick={() => onSide("off")}><X /></Button>
      </header>
      <ol ref={list} className={right ? "relative min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3" : "relative flex gap-2 overflow-x-auto px-3 pb-3"}>
        {all.map((m, i) => (
          <li key={i} className={right ? "" : "w-64 shrink-0"}>
            <button type="button" aria-current={at === i ? "step" : undefined} title="Show this step again" onClick={() => onPick(i)} className={`flex w-full gap-2.5 rounded-lg border p-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${right ? "" : "h-28 overflow-y-auto"} ${at === i ? "border-primary/60 bg-primary/10" : `${right ? "border-transparent" : ""} hover:bg-accent`}`}>
              <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${at === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{at === i && aloud ? <Volume2 className="size-3.5" /> : i || "·"}</span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{m.title}</span>
                <span className="mt-0.5 block text-sm leading-snug">{m.say}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
