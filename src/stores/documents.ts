import { create } from "zustand";
import { persist } from "zustand/middleware";
import { TEMPLATES } from "@/data/templates";

export interface RepoLink {
  repo: string;
  branch: string;
  path: string;
  /** Blob sha the next commit must replace. */
  sha: string;
  /** Content as it is on GitHub. */
  saved: string;
  /** With a pull request: the branch it merges into, while `branch` is its head. */
  base?: string;
  pull?: { number: number; url: string };
}

export interface Doc {
  id: string;
  name: string;
  source: string;
  link?: RepoLink;
}

interface Documents {
  docs: Doc[];
  activeId: string;
  select(id: string): void;
  add(doc: Omit<Doc, "id"> & { id?: string }): void;
  /** Change the open document, or another one. */
  setSource(source: string, id?: string): void;
  rename(id: string, name: string): void;
  remove(id: string): void;
  duplicate(id: string): void;
  /** Put a removed document back where it was. */
  restore(doc: Doc, index: number): void;
  link(id: string, link: RepoLink): void;
  unlink(id: string): void;
  /** Replace the content with what GitHub has now. */
  pull(id: string, link: RepoLink): void;
}

const first: Doc = { id: "welcome", name: TEMPLATES[0].name, source: TEMPLATES[0].source };

export const useDocuments = create<Documents>()(
  persist(
    (set) => ({
      docs: [first],
      activeId: first.id,
      select: (activeId) => set({ activeId }),
      add: (doc) => {
        const id = doc.id ?? crypto.randomUUID();
        // The untouched first diagram makes room for the one that was chosen.
        set((s) => ({ docs: [...s.docs.filter((d) => d.id !== first.id || d.source !== first.source || d.link), { ...doc, id }], activeId: id }));
      },
      setSource: (source, id) => set((s) => ({ docs: s.docs.map((d) => (d.id === (id ?? s.activeId) ? { ...d, source } : d)) })),
      rename: (id, name) => set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, name } : d)) })),
      remove: (id) =>
        set((s) => {
          if (s.docs.length === 1) return s;
          const docs = s.docs.filter((d) => d.id !== id);
          return { docs, activeId: s.activeId === id ? docs[0].id : s.activeId };
        }),
      duplicate: (id) =>
        set((s) => {
          const at = s.docs.findIndex((d) => d.id === id);
          if (at < 0) return s;
          // The copy is not linked to the GitHub file, so it cannot overwrite it.
          const copy = { id: crypto.randomUUID(), name: `${s.docs[at].name} copy`, source: s.docs[at].source };
          return { docs: s.docs.toSpliced(at + 1, 0, copy), activeId: copy.id };
        }),
      restore: (doc, index) => set((s) => (s.docs.some((d) => d.id === doc.id) ? s : { docs: s.docs.toSpliced(index, 0, doc), activeId: doc.id })),
      link: (id, link) => set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, link } : d)) })),
      unlink: (id) => set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, link: undefined } : d)) })),
      pull: (id, link) => set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, link, source: link.saved } : d)) })),
    }),
    // Rehydrated after mount so server and first client render match.
    { name: "md2arch.documents", version: 1, skipHydration: true },
  ),
);

export const selectActive = (s: Documents) => s.docs.find((d) => d.id === s.activeId) ?? s.docs[0];
export const isDirty = (d: Doc) => !!d.link && d.link.saved !== d.source;
