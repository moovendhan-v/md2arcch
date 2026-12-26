import { memo } from "react";
import { highlightLine, type TokenType } from "@/domain/editor/highlight";
import { highlightMarkdown } from "@/domain/editor/highlight-markdown";

const COLORS: Record<TokenType, string> = {
  plain: "",
  keyword: "text-violet-700 dark:text-violet-300",
  string: "text-emerald-700 dark:text-emerald-300",
  arrow: "text-rose-600 dark:text-rose-400",
  attr: "text-sky-700 dark:text-sky-300",
  value: "text-amber-700 dark:text-amber-300",
  comment: "text-muted-foreground italic",
  punct: "text-muted-foreground",
  step: "text-indigo-600 dark:text-indigo-300",
  heading: "text-blue-700 dark:text-blue-300 font-bold",
  bold: "font-bold",
  label: "text-emerald-700 dark:text-emerald-300",
};

const Line = memo(function Line({ text }: { text: string }) {
  return (
    <div className="h-6">
      {highlightLine(text).map((t, i) => (
        <span key={i} className={COLORS[t.type]}>{t.text}</span>
      ))}
    </div>
  );
});

export function Highlighted({ source }: { source: string }) {
  return source.split("\n").map((line, i) => <Line key={i} text={line} />);
}

/** A whole document. Its lines wrap the way they do in the text field above it. */
export function HighlightedDocument({ source }: { source: string }) {
  return highlightMarkdown(source).map((tokens, i) => (
    <div key={i}>{source && tokens.some((t) => t.text) ? tokens.map((t, k) => <span key={k} className={COLORS[t.type]}>{t.text}</span>) : <br />}</div>
  ));
}
