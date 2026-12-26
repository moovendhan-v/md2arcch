import { parse } from "@/domain/dsl/parse";
import { numberSteps } from "@/domain/editor/steps";

/** What is shown at once while a diagram is presented: one arrow, or several that happen side by side. */
export interface Moment {
  /** Positions of its connections in the diagram. */
  edges: number[];
  /** `Web app → API` */
  title: string;
  /** What happens, in words: from the text under the diagram, or the label of the connection. */
  text: string;
  /** What is read aloud. */
  say: string;
  /** Someone wrote words for it; otherwise they come from the arrow. */
  told: boolean;
}

const plain = (md: string) => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\*\*|__|`|(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w))/g, "").replace(/\s+/g, " ").trim();

/** The items of the first list with numbers in a text, outside of code. */
export function numbered(text: string): string[] {
  const out: string[] = [];
  let fence = "";
  for (const line of text.split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = "";
      continue;
    }
    const item = /^ {0,3}(\d{1,3})[.)][ \t]+(.+)$/.exec(line);
    if (item) {
      if (!out.length && item[1] !== "1") continue;
      out.push(item[2]);
    } else if (out.length) {
      if (!line.trim()) continue;
      // More of the item above is indented; anything else ends the list.
      if (!mark && /^\s{2,}\S/.test(line)) out[out.length - 1] += ` ${line.trim()}`;
      else break;
    }
    if (mark) fence = mark;
  }
  return out.map(plain);
}

interface Remark {
  kind: "audio" | "note" | "summary";
  /** The step it belongs to; without one it belongs to the whole diagram. */
  step?: number;
  text: string;
}
const REMARK = /^\s*@(audio|note|summary|summari[sz]e)\b(?:[ \t]+(\d{1,3})(?=[ \t]*[:.)\n]))?[ \t]*[:.)]?\s*([\s\S]*)$/i;
const read = (text: string): Remark | null => {
  const m = REMARK.exec(text);
  const kind = m?.[1].toLowerCase();
  return m && m[3].trim() ? { kind: kind === "audio" || kind === "note" ? kind : "summary", ...(m[2] && { step: Number(m[2]) }), text: plain(m[3]) } : null;
};

/**
 * `@audio`, `@note` and `@summary`, each on a line of its own or in a comment, which GitHub hides.
 * Returns them, and the text without them: notes and summaries become quotes, what is only heard goes.
 */
export function remarksIn(text: string): { remarks: Remark[]; rest: string } {
  const remarks: Remark[] = [];
  const rest: string[] = [];
  const lines = text.split("\n");
  let fence = "";
  for (let i = 0; i < lines.length; i++) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(lines[i])?.[1];
    if (mark && (!fence || (mark[0] === fence[0] && mark.length >= fence.length))) fence = fence ? "" : mark;
    if (fence || mark) {
      rest.push(lines[i]);
      continue;
    }
    if (/^ {0,3}<!--\s*(@|$)/.test(lines[i])) {
      let end = i;
      while (end < lines.length && !lines[end].includes("-->")) end++;
      const inside = end < lines.length && read(lines.slice(i, end + 1).join("\n").replace(/^\s*<!--\s*/, "").replace(/\s*-->[\s\S]*$/, ""));
      if (inside) {
        remarks.push(inside);
        i = end;
        continue;
      }
    }
    const own = /^ {0,3}@/.test(lines[i]) ? read(lines[i]) : null;
    if (!own) {
      rest.push(lines[i]);
      continue;
    }
    remarks.push(own);
    if (own.kind !== "audio") rest.push("", `> **${own.kind === "note" ? "Note" : "Summary"}${own.step ? ` · step ${own.step}` : ""}:** ${lines[i].replace(/^\s*@\w+(?:[ \t]+\d{1,3}(?=[ \t]*[:.)]))?[ \t]*[:.)]?\s*/, "")}`, "");
  }
  return { remarks, rest: rest.join("\n") };
}

/** What is shown and said before the first step. */
export function introOf(name: string, steps: number, around = ""): { text: string; say: string } {
  const own = remarksIn(around).remarks.filter((r) => !r.step);
  const shown = own.filter((r) => r.kind !== "audio").map((r) => r.text).join(" ");
  const heard = own.filter((r) => r.kind === "audio").map((r) => r.text).join(" ") || shown;
  return { text: shown, say: `${name}. ${heard || `${steps} ${steps === 1 ? "step" : "steps"}.`}` };
}

/**
 * The connections of a diagram in the order they happen: by their numbers, or in the order they would get.
 * A numbered list beside the diagram with one item for each step says what happens in it, and so does `@note 2: …`.
 */
export function momentsOf(source: string, around = ""): Moment[] {
  const { diagram } = parse(source);
  const steps = (diagram.edges.some((e) => e.step) ? diagram : parse(numberSteps(source)).diagram).edges.map((e) => e.step);
  const numbers = [...new Set(steps.flatMap((s) => (s ? [parseInt(s, 10)] : [])))].sort((a, b) => a - b);
  const names = new Map([...diagram.nodes, ...diagram.groups].map((n) => [n.id, n.label]));
  const { remarks, rest } = remarksIn(around);
  const said = numbered(rest);
  const notes = said.length === numbers.length ? said : [];
  return numbers.map((n, at) => {
    const edges = steps.flatMap((s, i) => (s && parseInt(s, 10) === n ? [i] : [])).sort((a, b) => steps[a]!.localeCompare(steps[b]!));
    const own = edges.map((i) => diagram.edges[i]);
    const [from, to] = [new Set(own.map((e) => names.get(e.from))), new Set(own.map((e) => names.get(e.to)))];
    const title = own.length > 1 && from.size > 1 && to.size > 1
      ? own.map((e) => `${names.get(e.from)} → ${names.get(e.to)}`).join(", ")
      : `${[...from].join(", ")} ${own.every((e) => e.both) ? "↔" : "→"} ${[...to].join(", ")}`;
    const labels = [...new Set(own.flatMap((e) => (e.label ? [e.label] : [])))].join(" · ");
    const of = (kind: Remark["kind"]) => remarks.filter((r) => r.kind === kind && r.step === at + 1).map((r) => r.text).join(" ");
    const note = of("note") || notes[at];
    const text = note ?? labels;
    const aloud = title.replaceAll(" → ", " to ").replaceAll(" ↔ ", " and ");
    return { edges, title, text, told: !!(of("audio") || note), say: of("audio") || (note ?? (labels ? `${aloud}: ${labels.replaceAll(" · ", ", ")}` : aloud)) };
  });
}

/** All that is said for a diagram: the introduction, then each step. */
export function linesOf(name: string, source: string, notes = ""): string[] {
  const moments = momentsOf(source, notes);
  return [introOf(name, moments.length, notes).say, ...moments.map((m) => m.say)];
}

/**
 * What is said on a tour through a file, where the name was just read as the title above the diagram. A `brief` one says
 * nothing about a step that nobody wrote words for.
 */
export function tourLinesOf(name: string, source: string, notes: string, brief: boolean): string[] {
  const moments = momentsOf(source, notes);
  return [introOf(name, moments.length, notes).say.slice(name.length + 2), ...moments.map((m) => (brief && !m.told ? "" : m.say))];
}
