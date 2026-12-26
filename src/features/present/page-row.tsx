/** The pages of a workspace, to go from one to the other. */
export function PageRow({ pages, at, onPick }: { pages: { name: string }[]; at: number; onPick(at: number): void }) {
  if (pages.length < 2) return null;
  return (
    <nav aria-label="Pages" className="flex shrink-0 gap-1 overflow-x-auto border-b bg-card px-2 py-1.5 [scrollbar-width:none] sm:px-4">
      {pages.map((p, i) => (
        <button key={i} type="button" aria-current={i === at ? "page" : undefined} onClick={() => onPick(i)} className={`h-7 max-w-60 shrink-0 truncate rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${i === at ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
          {p.name}
        </button>
      ))}
    </nav>
  );
}
