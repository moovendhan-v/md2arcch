import { parse, STEP, stepAfter, stripComment } from "@/domain/dsl/parse";
import type { DiagramEdge } from "@/domain/dsl/types";
import { partOf, writeEdge } from "./node-edit";
import { scan } from "./scan";

/** The numbers on connections that say what comes next: 1, 2, then 3a and 3b side by side. */

type Steps = (string | undefined)[];
export const isStep = (s: string) => STEP.test(s);
const number = (step: string) => parseInt(step, 10);
const letter = (step: string) => step.replace(/\d+/, "");

/** Give every connection the number at its position, splitting chains whose numbers do not count up. */
export function setSteps(source: string, steps: Steps): string {
  const scanned = scan(source);
  let seen = 0;
  return source
    .split("\n")
    .flatMap((raw, i) => {
      const l = scanned[i];
      if (l.kind !== "edge") return [raw];
      const own: Steps = l.arrows.map((_, k) => steps[seen + k]);
      seen += l.arrows.length;
      if (own.every((s, k) => s === stepAfter(l.step, k))) return [raw];
      const out: string[] = [];
      let start = 0;
      for (let k = 1; k <= own.length; k++) {
        if (k < own.length && own[k] === stepAfter(own[k - 1])) continue;
        out.push(writeEdge(l.ids.slice(start, k + 1), l.arrows.slice(start, k), l.label, own[start], partOf(l, start, k)));
        start = k;
      }
      const indent = /^\s*/.exec(raw)![0];
      return out.map((t, k) => indent + t + (k === 0 ? raw.slice(stripComment(raw).trimEnd().length) : ""));
    })
    .join("\n");
}

const edgesOf = (source: string) => parse(source).diagram.edges;

/** The same number for several gets letters: 3a, 3b. */
function lettered(numbers: number[]): string[] {
  return numbers.map((n, i) => {
    const same = numbers.flatMap((x, k) => (x === n ? [k] : []));
    return same.length > 1 && same.length <= 26 ? `${n}${String.fromCharCode(97 + same.indexOf(i))}` : String(n);
  });
}

/** Number all connections in the order things happen, starting where nothing leads to. */
export function numberSteps(source: string): string {
  const { diagram: d } = parse(source);
  if (d.kind === "sequence") return setSteps(source, d.edges.map((_, i) => String(i + 1)));
  const parent = new Map([...d.nodes, ...d.groups].map((x) => [x.id, x.parent]));
  /** Something and the groups around it: what reaches a group reaches what is in it. */
  const around = (id: string | undefined): string[] => (id ? [id, ...around(parent.get(id))] : []);
  const depth = new Map<number, number>();
  const visit = (start: DiagramEdge[], first: number) => {
    const queue = start.map((edge) => ({ edge, at: first }));
    for (const { edge, at } of queue) {
      const i = d.edges.indexOf(edge);
      if (depth.has(i)) continue;
      depth.set(i, at);
      for (const next of d.edges) if (around(next.from).includes(edge.to)) queue.push({ edge: next, at: at + 1 });
    }
  };
  const reached = new Set(d.edges.map((e) => e.to));
  const starts = d.edges.filter((e) => !around(e.from).some((x) => reached.has(x)));
  // The first flow, then the next one: a build that feeds the same service is not step 1 of a request.
  for (let left = d.edges; left.length; left = d.edges.filter((_, i) => !depth.has(i))) {
    const first = left.find((e) => starts.includes(e)) ?? left[0];
    const own = starts.includes(first) ? left.filter((e) => e.from === first.from) : [first];
    // Several that lead to the same place start together.
    const joined = left.filter((e) => starts.includes(e) && own.some((o) => o.to === e.to));
    visit([...new Set([...own, ...joined])].sort((a, b) => d.edges.indexOf(a) - d.edges.indexOf(b)), Math.max(0, ...depth.values()) + 1);
  }
  return setSteps(source, lettered(d.edges.map((_, i) => depth.get(i)!)));
}

export const clearSteps = (source: string) => setSteps(source, []);

/** In a numbered diagram, give a new connection the number that comes next. */
export function continueSteps(source: string, index: number): string {
  const { kind, edges } = parse(source).diagram;
  const e = edges[index];
  const steps = edges.map((x) => x.step);
  const numbers = steps.flatMap((s) => (s ? [number(s)] : []));
  if (!e || e.step || !numbers.length) return source;
  const of = (side: "from" | "to") => edges.flatMap((x) => (x.step && x[side] === e.from ? [number(x.step)] : []));
  const [beside, before] = [of("from"), of("to")];
  const n = kind === "sequence" ? Math.max(...numbers) + 1 : beside.length ? Math.max(...beside) : (before.length ? Math.max(...before) : Math.max(...numbers)) + 1;
  const same = steps.flatMap((s, i) => (s && number(s) === n ? [i] : []));
  if (same.length === 1 && !letter(steps[same[0]]!)) steps[same[0]] = `${n}a`;
  const last = same.map((i) => letter(steps[i]!)).sort().at(-1);
  steps[index] = !same.length || !last || last === "z" ? String(n) : `${n}${String.fromCharCode(last.charCodeAt(0) + 1)}`;
  return setSteps(source, steps);
}

/** After a service was put into a numbered connection: its second half is the next step, and the rest moves on. */
export function shiftSteps(source: string, index: number): string {
  const steps: Steps = edgesOf(source).map((e) => e.step);
  const own = steps[index];
  if (!own) return source;
  return setSteps(source, steps.map((s, i) => (i === index + 1 ? stepAfter(own) : s && number(s) > number(own) ? stepAfter(s) : s)));
}

/** Close the gaps: 1, 2, 4 becomes 1, 2, 3, and 3b without a 3a becomes 3. */
export function tidySteps(source: string): string {
  const steps = edgesOf(source).map((e) => e.step);
  const all = [...new Set(steps.filter((s) => s !== undefined))];
  const numbers = [...new Set(all.map(number))].sort((a, b) => a - b);
  return setSteps(source, steps.map((s) => {
    if (!s) return s;
    const beside = all.filter((x) => number(x) === number(s)).map(letter).sort();
    return `${numbers.indexOf(number(s)) + 1}${beside.length > 1 ? (beside[0] ? String.fromCharCode(97 + beside.indexOf(letter(s))) : letter(s)) : ""}`;
  }));
}
