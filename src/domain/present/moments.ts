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

/**
 * The connections of a diagram in the order they happen: by their numbers, or in the order they would get.
 * A numbered list under the diagram with one item for each step says what happens in it.
 */
export function momentsOf(source: string, after = ""): Moment[] {
  const { diagram } = parse(source);
  const steps = (diagram.edges.some((e) => e.step) ? diagram : parse(numberSteps(source)).diagram).edges.map((e) => e.step);
  const numbers = [...new Set(steps.flatMap((s) => (s ? [parseInt(s, 10)] : [])))].sort((a, b) => a - b);
  const names = new Map([...diagram.nodes, ...diagram.groups].map((n) => [n.id, n.label]));
  const said = numbered(after);
  const notes = said.length === numbers.length ? said : [];
  return numbers.map((n, at) => {
    const edges = steps.flatMap((s, i) => (s && parseInt(s, 10) === n ? [i] : [])).sort((a, b) => steps[a]!.localeCompare(steps[b]!));
    const own = edges.map((i) => diagram.edges[i]);
    const [from, to] = [new Set(own.map((e) => names.get(e.from))), new Set(own.map((e) => names.get(e.to)))];
    const title = own.length > 1 && from.size > 1 && to.size > 1
      ? own.map((e) => `${names.get(e.from)} → ${names.get(e.to)}`).join(", ")
      : `${[...from].join(", ")} ${own.every((e) => e.both) ? "↔" : "→"} ${[...to].join(", ")}`;
    const labels = [...new Set(own.flatMap((e) => (e.label ? [e.label] : [])))].join(" · ");
    const text = notes[at] ?? labels;
    const aloud = title.replaceAll(" → ", " to ").replaceAll(" ↔ ", " and ");
    return { edges, title, text, say: notes[at] ?? (labels ? `${aloud}: ${labels.replaceAll(" · ", ", ")}` : aloud) };
  });
}
