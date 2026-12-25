import { create } from "zustand";
import { persist } from "zustand/middleware";
import { TEMPLATES } from "@/data/templates";
import { baseName, canonical, isLegacy, newBefore, newHead, parseBook, retitle, titleOf, writeBook, type Book } from "@/domain/workspace/markdown";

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

/** A workspace: one Markdown file with one or more pages. */
export interface Space {
  id: string;
  name: string;
  /** The Markdown before the first page. */
  head: string;
  /** The repository it is meant for, until it is saved there. */
  repo?: string;
  link?: RepoLink;
}

/** A page of a workspace: one diagram. */
export interface Doc {
  id: string;
  space: string;
  name: string;
  source: string;
  /** The Markdown around the diagram, heading included. */
  before: string;
  after: string;
  /** The word after the backticks of its block, where it is not the usual one. */
  fence?: string;
}

interface State {
  spaces: Space[];
  /** The pages of all workspaces. Those of one workspace are in their order. */
  docs: Doc[];
  activeId: string;
}

interface Documents extends State {
  select(id: string): void;
  /** Add a page to a workspace, or without `space` a new workspace with this page. */
  add(page: { name: string; source: string; id?: string; space?: string; repo?: string }): void;
  /** Add a workspace from the text of a whole file. */
  addBook(name: string, text: string, repo?: string): void;
  /** Change a workspace as text. Returns false, and changes nothing, when there is no diagram in it. */
  write(space: string, text: string): boolean;
  /** Open a file from GitHub as a workspace. Returns false when it had no diagram in it yet. */
  open(link: RepoLink): boolean;
  /** Change the open page, or another one. */
  setSource(source: string, id?: string): void;
  rename(id: string, name: string): void;
  renameSpace(id: string, name: string): void;
  /** Remove a page. A workspace keeps at least one. */
  remove(id: string): void;
  removeSpace(id: string): void;
  duplicate(id: string): void;
  /** Move a page before or after its neighbours. */
  move(id: string, by: number): void;
  /** Put back what was removed, where it was. */
  restore(space: Space, docs: Doc[], index: number): void;
  link(space: string, link: RepoLink): void;
  unlink(space: string): void;
  /** Replace the content with what GitHub has now. */
  pull(space: string, link: RepoLink): void;
}

const START: State = {
  spaces: [{ id: "welcome", name: TEMPLATES[0].name, head: newHead(TEMPLATES[0].name) }],
  docs: [{ id: "welcome", space: "welcome", name: TEMPLATES[0].name, source: TEMPLATES[0].source, before: newBefore(TEMPLATES[0].name), after: "" }],
  activeId: "welcome",
};
const page = (space: string, name: string, source: string, id: string = crypto.randomUUID()): Doc => ({ id, space, name, source, before: newBefore(name), after: "" });

/** Nothing was done yet: only the first diagram is there, as it came. */
const isFresh = (s: State) => s.docs.length === 1 && s.docs[0].id === START.activeId && s.docs[0].source === START.docs[0].source && !s.spaces[0].link;

const pagesOf = (docs: Doc[], space: string) => docs.filter((d) => d.space === space);
/** A file as a workspace holds it. */
const read = (link: RepoLink): Book =>
  isLegacy(link.path) ? { head: newHead(baseName(link.path)), pages: [{ name: baseName(link.path), source: link.saved, before: newBefore(baseName(link.path)), after: "" }] } : parseBook(link.saved);

/** Pages read from a file take over the ids of those they replace, so that undo and the open page stay. */
function match(space: string, book: Book, old: Doc[]): Doc[] {
  const left = [...old];
  const take = (at: number) => (at < 0 ? undefined : left.splice(at, 1)[0].id);
  const ids = book.pages.map((p) => take(left.findIndex((d) => d.name === p.name)));
  return book.pages.map((p, i) => ({ ...p, space, id: ids[i] ?? take(left.length ? 0 : -1) ?? crypto.randomUUID() }));
}

/** Put these pages where the workspace's pages are now. */
function place(docs: Doc[], space: string, pages: Doc[]): Doc[] {
  const at = docs.findIndex((d) => d.space === space);
  const rest = docs.filter((d) => d.space !== space);
  return at < 0 ? [...rest, ...pages] : rest.toSpliced(docs.slice(0, at).filter((d) => d.space !== space).length, 0, ...pages);
}

const change = <T extends { id: string }>(list: T[], id: string, by: Partial<T> | ((x: T) => Partial<T>)) => list.map((x) => (x.id === id ? { ...x, ...(typeof by === "function" ? by(x) : by) } : x));
/** One `.arch` file holds one diagram: with more pages the workspace becomes a new Markdown file. */
const freed = (spaces: Space[], id: string) => change(spaces, id, (s) => (s.link && isLegacy(s.link.path) ? { link: undefined, repo: s.link.repo } : {}));

/** What the first version saved: diagrams that were each on their own. */
interface Version1 {
  docs: { id: string; name: string; source: string; link?: RepoLink }[];
  activeId: string;
}
export const migrate = (old: unknown, version: number): State => {
  if (version > 1) return old as State;
  const { docs, activeId } = old as Version1;
  return {
    spaces: docs.map(({ id, name, link }) => ({ id, name, head: newHead(name), link })),
    docs: docs.map(({ id, name, source }) => page(id, name, source, id)),
    activeId,
  };
};

export const useDocuments = create<Documents>()(
  persist(
    (set, get) => ({
      ...START,
      select: (activeId) => set({ activeId }),
      add: ({ name, source, id = crypto.randomUUID(), space, repo }) =>
        set((s) => {
          if (space && s.spaces.some((x) => x.id === space)) {
            const pages = [...pagesOf(s.docs, space), page(space, name, source, id)];
            return { spaces: freed(s.spaces, space), docs: place(s.docs, space, pages), activeId: id };
          }
          // The untouched first diagram makes room for the one that was chosen.
          const fresh = isFresh(s);
          const own: Space = { id: crypto.randomUUID(), name, head: newHead(name), repo };
          return { spaces: [...(fresh ? [] : s.spaces), own], docs: [...(fresh ? [] : s.docs), page(own.id, name, source, id)], activeId: id };
        }),
      addBook: (name, text, repo) => {
        const book = parseBook(text);
        const id = crypto.randomUUID();
        const pages = match(id, book, []);
        if (!pages.length) return;
        set((s) => {
          const fresh = isFresh(s);
          return { spaces: [...(fresh ? [] : s.spaces), { id, name: titleOf(book.head) ?? name, head: book.head, repo }], docs: [...(fresh ? [] : s.docs), ...pages], activeId: pages[0].id };
        });
      },
      write: (id, text) => {
        const book = parseBook(text);
        if (!book.pages.length) return false;
        set((s) => {
          const pages = match(id, book, pagesOf(s.docs, id));
          return {
            // An .arch file has no room for text.
            spaces: change(freed(s.spaces, id), id, (x) => ({ head: book.head, name: titleOf(book.head) ?? x.name })),
            docs: place(s.docs, id, pages),
            activeId: selectSpace(s).id === id && !pages.some((p) => p.id === s.activeId) ? pages[0].id : s.activeId,
          };
        });
        return true;
      },
      open: (link) => {
        const book = read(link);
        const id = crypto.randomUUID();
        const name = titleOf(book.head) ?? baseName(link.path);
        const pages = book.pages.length ? match(id, book, []) : [page(id, "Architecture", "diagram architecture\n")];
        set((s) => ({ spaces: [...s.spaces, { id, name, head: book.head, link }], docs: [...s.docs, ...pages], activeId: pages[0].id }));
        return book.pages.length > 0;
      },
      setSource: (source, id) => set((s) => ({ docs: change(s.docs, id ?? s.activeId, { source }) })),
      rename: (id, name) => set((s) => ({ docs: change(s.docs, id, (d) => ({ name, before: retitle(d.before, name) })) })),
      renameSpace: (id, name) => set((s) => ({ spaces: change(s.spaces, id, (x) => ({ name, head: titleOf(x.head) || !x.link ? retitle(x.head, name, "#") : x.head })) })),
      remove: (id) =>
        set((s) => {
          const doc = s.docs.find((d) => d.id === id);
          const pages = doc ? pagesOf(s.docs, doc.space) : [];
          if (pages.length < 2) return s;
          const at = pages.findIndex((d) => d.id === id);
          return { docs: s.docs.filter((d) => d.id !== id), activeId: s.activeId === id ? (pages[at + 1] ?? pages[at - 1]).id : s.activeId };
        }),
      removeSpace: (id) =>
        set((s) => {
          if (s.spaces.length === 1) return s;
          const docs = s.docs.filter((d) => d.space !== id);
          return { spaces: s.spaces.filter((x) => x.id !== id), docs, activeId: docs.some((d) => d.id === s.activeId) ? s.activeId : docs[0].id };
        }),
      duplicate: (id) =>
        set((s) => {
          const at = s.docs.findIndex((d) => d.id === id);
          if (at < 0) return s;
          const { space, name, source } = s.docs[at];
          const copy = page(space, `${name} copy`, source);
          return { spaces: freed(s.spaces, space), docs: s.docs.toSpliced(at + 1, 0, copy), activeId: copy.id };
        }),
      move: (id, by) =>
        set((s) => {
          const doc = s.docs.find((d) => d.id === id);
          if (!doc) return s;
          const pages = pagesOf(s.docs, doc.space);
          const at = pages.indexOf(doc);
          const to = Math.max(0, Math.min(pages.length - 1, at + by));
          return to === at ? s : { docs: place(s.docs, doc.space, pages.toSpliced(at, 1).toSpliced(to, 0, doc)) };
        }),
      restore: (space, docs, index) =>
        set((s) => {
          const back = docs.filter((d) => !s.docs.some((x) => x.id === d.id));
          if (!back.length) return s;
          const spaces = s.spaces.some((x) => x.id === space.id) ? s.spaces : [...s.spaces, space];
          return { spaces, docs: s.docs.toSpliced(index, 0, ...back), activeId: back[0].id };
        }),
      link: (id, link) => set((s) => ({ spaces: change(s.spaces, id, { link, repo: undefined }) })),
      unlink: (id) => set((s) => ({ spaces: change(s.spaces, id, (x) => ({ link: undefined, repo: x.link?.repo })) })),
      pull: (id, link) => {
        const book = read(link);
        const s = get();
        const old = pagesOf(s.docs, id);
        // A file without diagrams still needs a page to show.
        const pages = book.pages.length ? match(id, book, old) : [page(id, "Architecture", "diagram architecture\n", old[0]?.id)];
        const legacy = isLegacy(link.path);
        set({
          spaces: change(s.spaces, id, (x) => ({ link, repo: undefined, ...(legacy ? {} : { head: book.head, name: titleOf(book.head) ?? x.name }) })),
          docs: place(s.docs, id, legacy ? pages.map((p) => ({ ...p, name: old[0]?.name ?? p.name, before: old[0]?.before ?? p.before })) : pages),
          activeId: old.some((d) => d.id === s.activeId) && !pages.some((d) => d.id === s.activeId) ? pages[0].id : s.activeId,
        });
      },
    }),
    // Rehydrated after mount so server and first client render match.
    { name: "md2arch.documents", version: 2, migrate: migrate as never, skipHydration: true, partialize: ({ spaces, docs, activeId }) => ({ spaces, docs, activeId }) },
  ),
);

export const selectActive = (s: State) => s.docs.find((d) => d.id === s.activeId) ?? s.docs[0];
export const selectSpace = (s: State) => s.spaces.find((x) => x.id === selectActive(s).space)!;
export const repoOf = (s: Space) => s.link?.repo ?? s.repo;
export const pagesIn = (docs: Doc[], space: Space) => pagesOf(docs, space.id);

/** The workspace as the text of its file. */
export function textOf(space: Space, docs: Doc[]): string {
  const pages = pagesOf(docs, space.id);
  return space.link && isLegacy(space.link.path) ? pages[0].source : writeBook({ head: space.head, pages });
}

/** The workspace as Markdown, whatever kind of file it is saved in. */
export const bookOf = (space: Space, docs: Doc[]): string => writeBook({ head: space.head, pages: pagesOf(docs, space.id) });

/** Whether a file on GitHub says the same as this text, however it is laid out. */
export const sameText = (path: string, a: string, b: string) => a === b || (!isLegacy(path) && canonical(a) === canonical(b));
export const isDirty = (space: Space, docs: Doc[]) => !!space.link && !sameText(space.link.path, space.link.saved, textOf(space, docs));
