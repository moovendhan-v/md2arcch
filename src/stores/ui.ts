import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Provider } from "@/data/services";

export type View = "code" | "split" | "diagram";

interface Ui {
  view: View;
  /** Editor width in split view, in percent. */
  split: number;
  sidebar: boolean;
  tab: "services" | "diagrams";
  /** The cloud whose services are listed. */
  provider: Provider;
  /** The sample gallery was shown on the first visit. */
  welcomed: boolean;
  /** The canvas tips were read. */
  tipsSeen: boolean;
  setView(view: View): void;
  setSplit(split: number): void;
  setSidebar(open: boolean): void;
  hideTips(): void;
  set(change: Partial<Pick<Ui, "tab" | "provider" | "welcomed">>): void;
}

export const useUi = create<Ui>()(
  persist(
    (set) => ({
      view: "diagram",
      split: 34,
      sidebar: true,
      tab: "services",
      provider: "aws",
      welcomed: false,
      tipsSeen: false,
      setView: (view) => set({ view }),
      setSplit: (split) => set({ split: Math.min(70, Math.max(20, split)) }),
      setSidebar: (sidebar) => set({ sidebar }),
      hideTips: () => set({ tipsSeen: true }),
      set,
    }),
    { name: "md2arch.ui", version: 1, skipHydration: true },
  ),
);
