import { SWATCHES } from "@/domain/render/palette";

/**
 * Two kinds of blocks for documents, beside the diagrams:
 *
 * ```flows
 * # Place an order [color: #1d63b0]
 * Shop page | Cart and address | Signed-in shopper
 * -> Shop API [icon: aws-fargate] | Checks the stock
 * ```
 *
 * ```columns
 * # Network
 * - Two Availability Zones
 * ```
 */
export interface Flow {
  name: string;
  color: string;
  steps: FlowStep[];
}
export interface FlowStep {
  /** How it follows from the step before. */
  arrow?: "->" | "<-" | "<->" | "-->";
  name: string;
  note?: string;
  /** A few words above the name. */
  kicker?: string;
  icon?: string;
}
export interface Column {
  name: string;
  items: string[];
}

const DARK = ["#4f46e5", "#1d63b0", "#0f766e", "#9a4f12", "#9d174d", "#475569"];

function attrs(text: string): { text: string; color?: string; icon?: string } {
  const m = /\s*\[([^\]]*)\]/.exec(text);
  const own: Record<string, string> = {};
  for (const part of m?.[1].split(",") ?? []) {
    const at = part.indexOf(":");
    if (at > 0) own[part.slice(0, at).trim()] = part.slice(at + 1).trim();
  }
  if (!m || (!own.color && !own.icon)) return { text };
  const named = SWATCHES.find(([name]) => name.toLowerCase() === own.color?.toLowerCase())?.[1];
  return { text: text.replace(m[0], ""), icon: own.icon, color: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(own.color ?? "") ? own.color : named };
}

export function parseFlows(source: string): Flow[] {
  const flows: Flow[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const head = /^#+\s+(.+)$/.exec(line);
    if (head || !flows.length) {
      const { text, color } = attrs(head?.[1] ?? "");
      flows.push({ name: text.trim(), color: color ?? DARK[flows.length % DARK.length], steps: [] });
      if (head) continue;
    }
    const [, arrow, rest] = /^(<->|-->|->|<-)?\s*(.*)$/.exec(line)!;
    const { text, icon } = attrs(rest);
    const [name, note, kicker] = text.split("|").map((s) => s.trim());
    flows.at(-1)!.steps.push({ name, icon, note: note || undefined, kicker: kicker || undefined, arrow: arrow as FlowStep["arrow"] });
  }
  return flows;
}

export function parseColumns(source: string): Column[] {
  const columns: Column[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const head = /^#+\s+(.+)$/.exec(line)?.[1];
    if (head) columns.push({ name: head, items: [] });
    else {
      if (!columns.length) columns.push({ name: "", items: [] });
      columns.at(-1)!.items.push(line.replace(/^[-*]\s+/, ""));
    }
  }
  return columns;
}

export interface Title {
  text: string;
  /** The paragraph right under the title. */
  lead?: string;
  /** What stands at the other side: `lead | Aside | small`. */
  aside: string[];
  rest: string;
}

/** The title of a document with the line under it. */
export function parseTitle(head: string): Title | null {
  const m = /^\s*#[ \t]+([^\n]+?)(?:[ \t]+#+)?[ \t]*(?:\n|$)(?:[ \t]*\n)*(?:(?![ \t]*(?:[#>|`~]|[-*+][ \t]|\d+[.)][ \t]|!\[))([^\n]+)(?:\n[ \t]*(?:\n|$)|$))?/.exec(head);
  if (!m) return null;
  const [lead, ...aside] = (m[2] ?? "").split("|").map((s) => s.trim());
  return { text: m[1], lead: lead || undefined, aside: aside.filter(Boolean), rest: head.slice(m[0].length) };
}
