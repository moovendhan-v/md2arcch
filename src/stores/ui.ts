import { create } from "zustand";
import { persist } from "zustand/middleware";

export type View = "code" | "split" | "diagram";

interface Ui {
  view: View;
  /** Editor width in split view, in percent. */
  split: number;
  sidebar: boolean;
  /** The canvas tips were read. */
  tipsSeen: boolean;
  setView(view: View): void;
  setSplit(split: number): void;
  setSidebar(open: boolean): void;
  hideTips(): void;
}

export const useUi = create<Ui>()(
  persist(
    (set) => ({
      view: "split",
      split: 36,
      sidebar: true,
      tipsSeen: false,
      setView: (view) => set({ view }),
      setSplit: (split) => set({ split: Math.min(70, Math.max(20, split)) }),
      setSidebar: (sidebar) => set({ sidebar }),
      hideTips: () => set({ tipsSeen: true }),
    }),
    { name: "md2arch.ui", version: 1, skipHydration: true },
  ),
);
