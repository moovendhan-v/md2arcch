import { ARROW_SPLIT, ARROWS, DECL, stripComment, takeStep, takeStyle, type EdgeStyle } from "@/domain/dsl/parse";

export type Line =
  | { kind: "node" | "group" | "entity"; id: string; label?: string; attrs: string[]; end: number; parent?: string }
  | { kind: "edge"; ids: string[]; arrows: string[]; label?: string; /** Of the first arrow; each next one is a step on. */ step?: string; style: EdgeStyle }
  | { kind: "directive" | "close" | "other" };

/** What each source line is, read the way the parser reads it. `end` is the last line of a block. */
export function scan(source: string): Line[] {
  const out: Line[] = [];
  const open: { index: number; id: string }[] = [];
  let entity = -1;
  source.split("\n").forEach((raw, index) => {
    const text = stripComment(raw).trim();
    const push = (line: Line) => void out.push(line);
    if (entity >= 0) {
      if (text === "}") {
        (out[entity] as { end: number }).end = index;
        entity = -1;
      }
      return push({ kind: "other" });
    }
    if (text === "}") {
      const top = open.pop();
      if (top) (out[top.index] as { end: number }).end = index;
      return push({ kind: "close" });
    }
    if (/^(diagram|title|direction)\s+./.test(text) && !ARROWS.some((a) => text.includes(a))) return push({ kind: "directive" });

    const parent = open.at(-1)?.id;
    const block = /^(group|entity)\s+(.+)$/.exec(text);
    const isBlock = block && !ARROW_SPLIT.test(block[2]);
    if (!isBlock && ARROW_SPLIT.test(text.replace(/"[^"]*"/g, '""'))) {
      const { step, rest: numbered } = takeStep(text);
      const { style, rest } = takeStyle(numbered);
      const colon = rest.indexOf(":");
      const parts = (colon < 0 ? rest : rest.slice(0, colon)).trim().split(ARROW_SPLIT);
      const label = colon < 0 ? undefined : rest.slice(colon + 1).trim().replace(/^"|"$/g, "") || undefined;
      const ids = parts.filter((_, i) => i % 2 === 0);
      // The parser reports such a line and draws nothing for it.
      if (ids.length < 2 || ids.some((id) => !/^[A-Za-z_][\w.-]*$/.test(id))) return push({ kind: "other" });
      return push({ kind: "edge", ids, arrows: parts.filter((_, i) => i % 2 === 1), label, step, style });
    }
    const m = DECL.exec(isBlock ? block[2] : text);
    if (!m || !!m[4] !== !!isBlock) return push({ kind: "other" });
    const attrs = (m[3] ?? "").split(",").map((a) => a.trim()).filter(Boolean);
    const kind = isBlock ? (block[1] as "group" | "entity") : "node";
    push({ kind, id: m[1], label: m[2], attrs, end: index, parent });
    if (kind === "group") open.push({ index, id: m[1] });
    if (kind === "entity") entity = index;
  });
  return out;
}
