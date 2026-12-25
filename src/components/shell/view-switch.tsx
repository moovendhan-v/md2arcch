"use client";

import { Code2, Columns2, FileText, Network } from "lucide-react";
import { useUi, type View } from "@/stores/ui";

const VIEWS: { id: View; name: string; Icon: typeof Code2 }[] = [
  { id: "document", name: "Document", Icon: FileText },
  { id: "code", name: "Code", Icon: Code2 },
  { id: "split", name: "Split", Icon: Columns2 },
  { id: "diagram", name: "Canvas", Icon: Network },
];

export function ViewSwitch({ className = "" }: { className?: string }) {
  const { view, setView } = useUi();
  return (
    <div role="group" aria-label="View" className={`flex gap-0.5 rounded-lg bg-muted p-0.5 ${className}`}>
      {VIEWS.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => setView(id)}
          className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            view === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          } ${id === "split" ? "max-md:hidden" : ""} ${view === "split" && id === "diagram" ? "max-md:bg-background max-md:text-foreground max-md:shadow-sm" : ""}`}
        >
          <Icon className="size-3.5" />
          {name}
        </button>
      ))}
    </div>
  );
}
