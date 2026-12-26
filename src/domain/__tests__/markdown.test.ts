import { describe, expect, it } from "vitest";
import { blocksIn, canonical, newBefore, newHead, parseBook, picturePaths, retitle, titleOf, withPictures, writeBook } from "@/domain/workspace/markdown";

const FILE = `# Shop

How the shop works.

## Overview

The whole thing.

\`\`\`md2arch
a -> b
\`\`\`

Notes on the overview.

\`\`\`bash
# not a heading
echo hi
\`\`\`

## Checkout

\`\`\`md2arch
diagram sequence
a -> b : pay
\`\`\`

The end.
`;

describe("workspace files", () => {
  it("finds the pages and keeps the rest", () => {
    const b = parseBook(FILE);
    expect(b.head).toBe("# Shop\n\nHow the shop works.\n\n");
    expect(b.pages.map((p) => [p.name, p.source])).toEqual([["Overview", "a -> b\n"], ["Checkout", "diagram sequence\na -> b : pay\n"]]);
    expect(b.pages[0].before).toBe("## Overview\n\nThe whole thing.\n\n");
    expect(b.pages[0].after).toContain("# not a heading");
    expect(writeBook(b)).toBe(FILE);
    expect(titleOf(b.head)).toBe("Shop");
  });
  it("reads Windows line ends, other fences and files without a last line end", () => {
    const b = parseBook("## A\r\n~~~md2arch\r\nx -> y\r\n~~~\r\n```md2arch\r\nz");
    expect(b.pages.map((p) => [p.name, p.source])).toEqual([["A", "x -> y\n"], ["Page 2", "z"]]);
    expect(canonical(canonical("## A\n~~~md2arch\nx\n~~~\ntail"))).toBe(canonical("## A\n~~~md2arch\nx\n~~~\ntail"));
  });
  it("leaves a file without diagrams alone", () => {
    expect(parseBook("# Read me\n\ntext")).toEqual({ head: "# Read me\n\ntext", pages: [] });
    expect(parseBook("")).toEqual({ head: "", pages: [] });
  });
  it("ignores blocks inside other blocks", () => expect(parseBook("````md\n```md2arch\na\n```\n````\n").pages).toEqual([]));
  it("writes a new file", () => {
    const page = (name: string, source: string) => ({ name, source, before: newBefore(name), after: "" });
    const text = writeBook({ head: newHead("Shop"), pages: [page("One", "a -> b"), page("Two", "")] });
    expect(text).toBe("# Shop\n\n## One\n\n```md2arch\na -> b\n```\n\n## Two\n\n```md2arch\n```\n");
    expect(writeBook(parseBook(text))).toBe(text);
  });
  it("survives a fence inside a diagram", () => {
    const b = { head: "", pages: [{ name: "A", source: "a\n```\nb\n", before: "## A\n\n", after: "" }] };
    expect(parseBook(writeBook(b)).pages[0].source).toBe("a\n```\nb\n");
  });
  it("renames headings and keeps their level", () => {
    expect(retitle("### Old ##\n\ntext\n", "New")).toBe("### New\n\ntext\n");
    expect(retitle("text\n", "New")).toBe("## New\n\ntext\n");
  });
  it("shows a picture of each page, once", () => {
    const b = parseBook(FILE);
    const paths = picturePaths("docs/architecture/shop.md", b.pages);
    expect(paths).toEqual(["docs/architecture/shop.overview.svg", "docs/architecture/shop.checkout.svg"]);
    const text = writeBook(withPictures(b, paths));
    expect(text).toContain('![Checkout](shop.checkout.svg "md2arch")\n\n```md2arch');
    expect(writeBook(withPictures(parseBook(text), paths))).toBe(text);
    expect(writeBook(withPictures(parseBook(text), null))).toBe(FILE);
    expect(picturePaths("a.md", [{ name: "日本" }, { name: "X" }, { name: "x" }])).toEqual(["a.page-1.svg", "a.x.svg", "a.x-2.svg"]);
  });
});

describe("blocksIn", () => {
  it("knows where the text of each diagram begins", () => {
    const lines = FILE.split("\n");
    expect(blocksIn(FILE).map((b) => [b.name, lines[b.start]])).toEqual([["Overview", "a -> b"], ["Checkout", "diagram sequence"]]);
    expect(blocksIn(FILE.replaceAll("\n", "\r\n")).map((b) => b.start)).toEqual(blocksIn(FILE).map((b) => b.start));
  });
  it("skips diagrams that are shown as an example", () => {
    expect(blocksIn("````md\n```md2arch\na -> b\n```\n````\n")).toEqual([]);
  });
  it("reads an .arch file as one diagram", () => {
    expect(blocksIn("a -> b\n", "docs/shop.arch")).toMatchObject([{ name: "shop", source: "a -> b\n", start: 0 }]);
  });
});
