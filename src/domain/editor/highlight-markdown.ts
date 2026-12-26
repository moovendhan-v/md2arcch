import { highlightLine, type Token } from "./highlight";

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w-]*)/;
const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]*\]\([^)]*\))|([^`*[]+|.)/g;

const inline = (text: string): Token[] =>
  [...text.matchAll(INLINE)].map(([t, code, bold, link]) => ({ type: code ? "string" : bold ? "bold" : link ? "attr" : "plain", text: t }));

/** `Name [icon: x] | small text | more`, as in a block of rows. */
const row = (text: string): Token[] =>
  text.split(/(->|\||\[[^\]]*\])/).filter(Boolean).flatMap((t): Token[] => (t === "->" ? [{ type: "arrow", text: t }] : t === "|" ? [{ type: "punct", text: t }] : t.startsWith("[") ? highlightLine(t) : [{ type: "plain", text: t }]));

/** Colour classes for a document, line by line. The texts of a line always add up to the line. */
export function highlightMarkdown(source: string): Token[][] {
  let open: { mark: string; name: string } | null = null;
  return source.split("\n").map((line): Token[] => {
    const fence = FENCE.exec(line);
    if (open) {
      if (fence && !fence[2] && fence[1].startsWith(open.mark)) {
        open = null;
        return [{ type: "comment", text: line }];
      }
      if (open.name === "arch" || open.name === "md2arch") return highlightLine(line);
      if (open.name !== "flows" && open.name !== "columns") return [{ type: "string", text: line }];
      if (/^\s*#/.test(line)) return [{ type: "keyword", text: line }];
      const item = /^\s*-(?!>)\s?/.exec(line)?.[0] ?? "";
      return [...(item ? [{ type: "arrow" as const, text: item }] : []), ...row(line.slice(item.length))];
    }
    if (fence) {
      open = { mark: fence[1], name: fence[2] };
      const at = fence[0].length - fence[2].length;
      return [{ type: "comment", text: line.slice(0, at) }, { type: "keyword", text: line.slice(at) }];
    }
    if (/^ {0,3}#{1,6}\s/.test(line)) return [{ type: "heading", text: line }];
    const mark = /^\s*([-*+]|\d+[.)]|>)\s+/.exec(line)?.[0] ?? "";
    return [...(mark ? [{ type: "arrow" as const, text: mark }] : []), ...inline(line.slice(mark.length))];
  });
}
