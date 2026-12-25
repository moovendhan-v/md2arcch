import { diffLines } from "@/domain/diff/lines";

const STYLE = { same: "text-muted-foreground", add: "bg-emerald-500/15", remove: "bg-rose-500/15" };
const MARK = { same: " ", add: "+", remove: "-" };

export function DiffView({ before, after, full }: { before: string; after: string; /** Fill the space there is. */ full?: boolean }) {
  const lines = diffLines(before, after);
  if (lines.every((l) => l.type === "same")) return <p className="text-xs text-muted-foreground">No changes.</p>;
  return (
    <pre aria-label="Changes" className={full ? "size-full overflow-auto py-3 font-mono text-[13px] leading-6" : "max-h-56 overflow-auto rounded-lg border py-1 font-mono text-xs leading-5"}>
      <div className="w-max min-w-full">
        {lines.map((l, i) => (
          <div key={i} className={`px-2 ${STYLE[l.type]}`}>
            {MARK[l.type]} {l.text}
          </div>
        ))}
      </div>
    </pre>
  );
}
