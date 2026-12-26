import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Voice } from "@/features/present/use-speech";
import type { Library } from "@/data/services";

export type View = "document" | "code" | "split" | "diagram";
/** What the panel beside the canvas lists. */
export type Panel = "library" | "mine";

/** The code as components to click, or as text. */
export type Writing = "components" | "code";

interface Ui {
  view: View;
  writing: Writing;
  /** Editor width in split view, in percent. */
  split: number;
  /** Null while it is closed. */
  panel: Panel | null;
  /** The library whose services are listed. */
  provider: Library;
  /** Repositories that are listed even while no workspace of theirs is open. */
  repos: string[];
  /** The sample gallery was shown on the first visit. */
  welcomed: boolean;
  /** The canvas tips were read. */
  tipsSeen: boolean;
  /** Who reads the steps aloud while presenting. */
  speaker: Voice;
  /** The diagram comes closer to where a step happens. */
  follow: boolean;
  /** Where the steps are listed while presenting. Null until someone chose: beside the diagram where there is room. */
  steps: "right" | "bottom" | "off" | null;
  setView(view: View): void;
  setSplit(split: number): void;
  hideTips(): void;
  set(change: Partial<Pick<Ui, "panel" | "writing" | "provider" | "welcomed" | "repos" | "speaker" | "follow" | "steps">>): void;
}

export const useUi = create<Ui>()(
  persist(
    (set) => ({
      view: "diagram",
      writing: "components",
      split: 34,
      panel: null,
      provider: "aws",
      repos: [],
      welcomed: false,
      tipsSeen: false,
      speaker: "off",
      follow: true,
      steps: null,
      // Whoever asks for the code gets the code; beside the diagram it stays as it was.
      setView: (view) => set(view === "code" ? { view, writing: "code" } : { view }),
      setSplit: (split) => set({ split: Math.min(70, Math.max(20, split)) }),
      hideTips: () => set({ tipsSeen: true }),
      set,
    }),
    { name: "md2arch.ui", version: 4, migrate: (old) => ({ ...(old as Ui), panel: null }), skipHydration: true },
  ),
);
