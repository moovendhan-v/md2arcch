/**
 * A workspace is one Markdown file. Each page is a heading with a ```md2arch or ```arch block under it;
 * everything else in the file is kept as it is.
 */

export interface Page {
  name: string;
  source: string;
  /** From the heading to the diagram, heading included. */
  before: string;
  /** From the diagram to the next page. */
  after: string;
  /** The word after the backticks, where it is not the usual one. */
  fence?: string;
}
export interface Book {
  /** What comes before the first page. */
  head: string;
  pages: Page[];
}

export const FENCE = "md2arch";
/** Shorter to type. md2slides has a language of its own under this name, which is left alone. */
export const SHORT_FENCE = "arch";
const FOREIGN = /=>|\]\s*\||^(?!\s*(?:group|entity)\s)[^"\n]*\{\s*$/m;
export const isDiagram = (language: string, source: string) => language === FENCE || (language === SHORT_FENCE && !FOREIGN.test(source));

/** Where new workspaces go, and where the sidebar looks for them. */
export const FOLDER = "docs/architecture/";
export const isLegacy = (path: string) => path.endsWith(".arch");
export const baseName = (path: string) => path.split("/").pop()!.replace(/\.(md|arch)$/, "");

const clean = (name: string) => name.replace(/\s+/g, " ").trimStart();
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*\n?$/;
const PICTURE = /^!\[[^\]]*\]\([^)\s]+ "md2arch"\)[ \t]*\n(?:[ \t]*\n)?/m;

export const newHead = (name: string) => `# ${clean(name)}\n\n`;
export const newBefore = (name: string) => `## ${clean(name)}\n\n`;

/** Change the first heading, or add one. */
export function retitle(text: string, name: string, level = "##"): string {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const at = lines.findIndex((l) => HEADING.test(l));
  if (at < 0) return `${level} ${clean(name)}\n\n${text}`;
  lines[at] = `${HEADING.exec(lines[at])![1]} ${clean(name)}\n`;
  return lines.join("");
}

/** The name a file gives itself. */
export const titleOf = (head: string) => (head.match(/[^\n]+/g) ?? []).map((l) => /^ {0,3}#[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(l)?.[1]).find(Boolean);

/** `found` hears of the line with the backticks of every diagram, counted from 0. */
export function parseBook(text: string, found?: (line: number) => void): Book {
  const lines = text.replace(/\r\n/g, "\n").match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const book: Book = { head: "", pages: [] };
  /** Since the last diagram, and where the last heading in it is. */
  let chunk: string[] = [];
  let heading = -1;
  const settle = (upTo: number) => {
    const rest = chunk.slice(0, upTo).join("");
    if (book.pages.length) book.pages.at(-1)!.after = rest;
    else book.head = rest;
  };

  for (let i = 0; i < lines.length; i++) {
    const open = /^( {0,3})(`{3,}|~{3,})[ \t]*([^\s`]*)[^\n`]*\n?$/.exec(lines[i]);
    if (!open) {
      if (HEADING.test(lines[i])) heading = chunk.length;
      chunk.push(lines[i]);
      continue;
    }
    const [, , marks, language] = open;
    const close = new RegExp(`^ {0,3}${marks[0]}{${marks.length},}[ \\t]*\\n?$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end])) end++;
    const source = lines.slice(i + 1, end).join("");
    if (!isDiagram(language, source)) {
      chunk.push(...lines.slice(i, end + 1));
      i = end;
      continue;
    }
    found?.(i);
    const at = heading < 0 ? chunk.length : heading;
    settle(at);
    const before = chunk.slice(at).join("");
    book.pages.push({ name: HEADING.exec(chunk[at] ?? "")?.[2]?.trim() || `Page ${book.pages.length + 1}`, source, before, after: "", ...(language !== FENCE && { fence: language }) });
    chunk = [];
    heading = -1;
    i = end;
  }
  settle(chunk.length);
  return book;
}

/** The diagrams of a file with the line their text begins on, counted from 0. An .arch file is one diagram. */
export function blocksIn(text: string, path = ""): (Page & { start: number })[] {
  if (isLegacy(path)) return [{ name: baseName(path), source: text.replace(/\r\n/g, "\n"), before: "", after: "", start: 0 }];
  const lines: number[] = [];
  return parseBook(text, (line) => lines.push(line)).pages.map((p, i) => ({ ...p, start: lines[i] + 1 }));
}

const lineEnd = (s: string) => (!s || s.endsWith("\n") ? s : `${s}\n`);
/** Headings and blocks need an empty line above them. */
const spaced = (s: string) => (!s || s.endsWith("\n\n") || s === "\n" ? s : `${lineEnd(s)}\n`);

export function writeBook({ head, pages }: Book): string {
  let out = "";
  const add = (text: string) => {
    if (text) out = (out && !text.startsWith("\n") ? spaced(out) : out) + text;
  };
  add(head);
  for (const p of pages) {
    add(p.before);
    // A longer fence, if the text has one in it.
    const longest = Math.max(2, ...[...p.source.matchAll(/^ {0,3}(`{3,})/gm)].map((m) => m[1].length));
    const fence = "`".repeat(longest + 1);
    add(`${fence}${p.fence ?? FENCE}\n${lineEnd(p.source)}${fence}\n`);
    add(p.after);
  }
  return lineEnd(out);
}

/** The same file written the way this module writes it, to compare by content. */
export const canonical = (text: string) => writeBook(parseBook(text));

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
export const slugOf = (name: string, fallback = "architecture") => slug(name) || fallback;

/** A picture of each page, next to the file, and its path. */
export function picturePaths(path: string, pages: Pick<Page, "name">[]): string[] {
  const taken = new Set<string>();
  return pages.map((p, i) => {
    const base = `${path.replace(/\.(md|arch)$/, "")}.${slugOf(p.name, `page-${i + 1}`)}`;
    let out = `${base}.svg`;
    for (let n = 2; taken.has(out); n++) out = `${base}-${n}.svg`;
    taken.add(out);
    return out;
  });
}

/** The text above a page without the picture of it that GitHub shows. */
export const withoutPicture = (before: string) => before.replace(PICTURE, "");

/** Show the pictures in the file, so that GitHub draws the pages; with null, show none. */
export function withPictures(book: Book, paths: string[] | null): Book {
  return {
    ...book,
    pages: book.pages.map((p, i) => {
      const own = withoutPicture(p.before);
      if (!paths) return { ...p, before: own };
      const alt = p.name.replace(/[[\]\\]/g, "");
      return { ...p, before: `${spaced(own)}![${alt}](${encodeURI(paths[i].split("/").pop()!)} "md2arch")\n\n` };
    }),
  };
}
