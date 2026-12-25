import { ArrowLeft, ArrowRight, MoveHorizontal } from "lucide-react";
import { NodeIcon } from "@/components/diagram/node-icon";
import { parseColumns, parseFlows, type FlowStep } from "@/domain/document/blocks";
import { CLOUD } from "@/domain/icons/registry";
import { isCustom } from "@/domain/icons/custom";

const ARROWS = { "->": [ArrowRight, "leads to"], "-->": [ArrowRight, "later leads to"], "<-": [ArrowLeft, "comes from"], "<->": [MoveHorizontal, "exchanges with"] } as const;

function Arrow({ kind }: { kind: NonNullable<FlowStep["arrow"]> }) {
  const [Icon, name] = ARROWS[kind];
  return <Icon role="img" aria-label={name} className="size-6 shrink-0 @max-3xl:rotate-90" strokeWidth={1.8} strokeDasharray={kind === "-->" ? "4 3" : undefined} />;
}

/** One row per workflow, each step in the same column as the steps above and below it. */
export function Flows({ source }: { source: string }) {
  const flows = parseFlows(source);
  const most = Math.max(1, ...flows.map((f) => f.steps.length));
  return (
    <ol className="@container my-6 flex list-none flex-col gap-3 p-0">
      {flows.map((f, i) => (
        <li key={i} className="flex break-inside-avoid gap-4 rounded-xl border bg-card p-3 shadow-xs @max-3xl:flex-col">
          <div className="flex w-44 shrink-0 flex-col justify-center rounded-lg px-4 py-3 text-white @max-3xl:w-full" style={{ background: f.color }}>
            <span className="text-xs font-semibold tabular-nums opacity-85">{String(i + 1).padStart(2, "0")}</span>
            <strong className="text-base leading-snug">{f.name}</strong>
          </div>
          <ol className="grid min-w-0 flex-1 list-none gap-x-2 p-0 @max-3xl:flex @max-3xl:flex-col @max-3xl:gap-2" style={{ gridTemplateColumns: `repeat(${most}, minmax(0, 1fr))` }}>
            {f.steps.map((s, k) => (
              <li key={k} className="flex min-w-0 items-center gap-2 @max-3xl:flex-col @max-3xl:items-start" style={{ color: `color-mix(in oklab, ${f.color} 78%, var(--foreground))` }}>
                {s.arrow ? <Arrow kind={s.arrow} /> : k > 0 && <span className="w-6 shrink-0 @max-3xl:hidden" />}
                <span className="flex min-w-0 items-center gap-2.5">
                  {s.icon && <svg aria-hidden width={34} height={34} className="shrink-0"><NodeIcon name={s.icon} x={CLOUD[s.icon] || isCustom(s.icon) ? 0 : 4} y={CLOUD[s.icon] || isCustom(s.icon) ? 0 : 4} size={CLOUD[s.icon] || isCustom(s.icon) ? 34 : 26} color="currentColor" /></svg>}
                  <span className="min-w-0">
                    {s.kicker && <span className="block text-xs font-semibold">{s.kicker}</span>}
                    <span className="block leading-snug font-semibold text-foreground">{s.name}</span>
                    {s.note && <span className="block text-[13px] leading-snug text-muted-foreground">{s.note}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** Short lists side by side on a dark panel. */
export function Columns({ source }: { source: string }) {
  return (
    <div className="my-6 grid break-inside-avoid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-6 rounded-xl bg-[#14294a] px-6 py-5 text-white">
      {parseColumns(source).map((c, i) => (
        <section key={i}>
          {c.name && <h3 className="mb-2 text-base font-semibold text-[#86e0d0]">{c.name}</h3>}
          <ul className="flex list-none flex-col gap-1.5 p-0 text-sm">{c.items.map((t, k) => <li key={k}>{t}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
