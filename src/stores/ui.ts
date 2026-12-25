import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Library } from "@/data/services";

export type Tab = "workspaces" | "services" | "icons";
export type View = "code" | "split" | "diagram";

/** The code as components to click, or as text. */
export type Writing = "components" | "code";

interface Ui {
  view: View;
  writing: Writing;
  /** Editor width in split view, in percent. */
  split: number;
  sidebar: boolean;
  tab: Tab;
  /** The library whose services are listed. */
  provider: Library;
  /** Repositories that are listed even while no workspace of theirs is open. */
  repos: string[];
  /** The sample gallery was shown on the first visit. */
  welcomed: boolean;
  /** The canvas tips were read. */
  tipsSeen: boolean;
  setView(view: View): void;
  setSplit(split: number): void;
  setSidebar(open: boolean): void;
  hideTips(): void;
  set(change: Partial<Pick<Ui, "tab" | "writing" | "provider" | "welcomed" | "repos">>): void;
}

export const useUi = create<Ui>()(
  persist(
    (set) => ({
      view: "diagram",
      writing: "components",
      split: 34,
      sidebar: true,
      tab: "services",
      provider: "aws",
      repos: [],
      welcomed: false,
      tipsSeen: false,
      // Whoever asks for the code gets the code; beside the diagram it stays as it was.
      setView: (view) => set(view === "code" ? { view, writing: "code" } : { view }),
      setSplit: (split) => set({ split: Math.min(70, Math.max(20, split)) }),
      setSidebar: (sidebar) => set({ sidebar }),
      hideTips: () => set({ tipsSeen: true }),
      set,
    }),
    { name: "md2arch.ui", version: 2, migrate: (old) => ({ ...(old as Ui), tab: (old as { tab: string }).tab === "diagrams" ? "workspaces" : "services" }), skipHydration: true },
  ),
);
