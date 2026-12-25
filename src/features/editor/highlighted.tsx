import { memo } from "react";
import { highlightLine, type TokenType } from "@/domain/editor/highlight";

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
