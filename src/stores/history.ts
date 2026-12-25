import { create } from "zustand";
import { selectActive, useDocuments } from "./documents";

interface Steps {
  past: string[];
  future: string[];
}

const LIMIT = 200;
/** Typing within this time is undone in one go. */
const PAUSE = 600;
const NONE: Steps = { past: [], future: [] };

/** Undo steps per document, for edits made in the text and on the canvas alike. Not saved. */
export const useHistory = create<{ steps: Record<string, Steps> }>()(() => ({ steps: {} }));

let applying = false;
let last = { id: "", at: 0 };

useDocuments.subscribe((now, before) => {
  // Loading what was saved is not an edit.
  if (applying || now.docs === before.docs || !useDocuments.persist.hasHydrated()) return;
  for (const doc of now.docs) {
    const old = before.docs.find((d) => d.id === doc.id);
    if (!old || old.source === doc.source) continue;
    const at = Date.now();
    const joined = last.id === doc.id && at - last.at < PAUSE;
    last = { id: doc.id, at };
    useHistory.setState(({ steps }) => {
      const { past } = steps[doc.id] ?? NONE;
      return { steps: { ...steps, [doc.id]: { past: joined && past.length ? past : [...past, old.source].slice(-LIMIT), future: [] } } };
    });
  }
});

/** Start a new undo step even if the last edit was moments ago. */
export const breakStep = () => void (last = { id: "", at: 0 });

/** Undo the next edit together with the one before it, however long ago that was. */
export const joinStep = () => void (last = { id: useDocuments.getState().activeId, at: Date.now() });

function move(from: "past" | "future", to: "past" | "future") {
  const docs = useDocuments.getState();
  const doc = selectActive(docs);
  const steps = useHistory.getState().steps[doc.id] ?? NONE;
  const source = steps[from].at(-1);
  if (source === undefined) return;
  applying = true;
  docs.setSource(source);
  applying = false;
  breakStep();
  useHistory.setState((s) => ({
    steps: { ...s.steps, [doc.id]: { ...steps, [from]: steps[from].slice(0, -1), [to]: [...steps[to], doc.source] } },
  }));
}

export const undo = () => move("past", "future");
export const redo = () => move("future", "past");
