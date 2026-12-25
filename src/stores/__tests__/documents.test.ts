import { beforeEach, describe, expect, it } from "vitest";
import { isDirty, migrate, pagesIn, selectActive, selectSpace, textOf, useDocuments, type RepoLink } from "@/stores/documents";

const s = () => useDocuments.getState();
const start = useDocuments.getInitialState();
const space = () => selectSpace(s());
const names = () => pagesIn(s().docs, space()).map((d) => d.name);
const link = (saved: string, path = "docs/architecture/shop.md"): RepoLink => ({ repo: "o/r", branch: "main", path, sha: "1", saved });
const FILE = "# Shop\n\n## One\n\n```md2arch\na -> b\n```\n\nNotes.\n\n## Two\n\n```md2arch\nc\n```\n";

beforeEach(() => useDocuments.setState(start, true));

describe("workspaces", () => {
  it("starts a workspace with a page, in place of the untouched first one", () => {
    s().add({ name: "Shop", source: "a\n", repo: "o/frontend" });
    expect(s().spaces.map((x) => [x.name, x.repo])).toEqual([["Shop", "o/frontend"]]);
    s().add({ name: "Data", source: "b\n", space: space().id });
    expect(names()).toEqual(["Shop", "Data"]);
    expect(textOf(space(), s().docs)).toBe("# Shop\n\n## Shop\n\n```md2arch\na\n```\n\n## Data\n\n```md2arch\nb\n```\n");
  });
  it("opens a file and only counts real changes", () => {
    expect(s().open(link(FILE))).toBe(true);
    expect(names()).toEqual(["One", "Two"]);
    expect(isDirty(space(), s().docs)).toBe(false);
    s().setSource("a -> c\n");
    expect(isDirty(space(), s().docs)).toBe(true);
    expect(textOf(space(), s().docs)).toBe(FILE.replace("a -> b", "a -> c"));
  });
  it("does not count another layout as a change", () => {
    s().open(link("# Shop\n## One\n~~~md2arch\na\n~~~\n## Two\n~~~md2arch\nb\n~~~"));
    expect(isDirty(space(), s().docs)).toBe(false);
  });
  it("gives a file without diagrams a first page", () => {
    expect(s().open(link("# Read me\n\ntext\n", "README.md"))).toBe(false);
    expect(space().name).toBe("Read me");
    expect(textOf(space(), s().docs)).toContain("text\n\n## Architecture\n\n```md2arch\n");
  });
  it("renames, moves, copies and removes pages", () => {
    s().open(link(FILE));
    const [one, two] = pagesIn(s().docs, space());
    s().rename(one.id, "First");
    s().move(two.id, -1);
    expect(names()).toEqual(["Two", "First"]);
    expect(textOf(space(), s().docs)).toContain("## First\n");
    s().duplicate(two.id);
    expect(names()).toEqual(["Two", "Two copy", "First"]);
    s().remove(selectActive(s()).id);
    expect(selectActive(s()).name).toBe("First");
    s().remove(one.id);
    s().remove(two.id);
    expect(names()).toEqual(["Two"]);
    s().restore(space(), [one], s().docs.length);
    expect(names()).toEqual(["Two", "One"]);
    s().renameSpace(space().id, "Store");
    expect(textOf(space(), s().docs)).toMatch(/^# Store\n/);
  });
  it("removes and puts back a workspace", () => {
    s().open(link(FILE));
    const [own, docs] = [space(), pagesIn(s().docs, space())];
    s().removeSpace(own.id);
    expect(s().spaces).toHaveLength(1);
    s().removeSpace(space().id);
    expect(s().spaces).toHaveLength(1);
    s().restore(own, docs, 0);
    expect(names()).toEqual(["One", "Two"]);
  });
  it("takes GitHub's version and keeps the open page", () => {
    s().open(link(FILE));
    const two = pagesIn(s().docs, space())[1];
    s().select(two.id);
    s().pull(space().id, { ...link("# Shop\n\n## Two\n\n```md2arch\nd\n```\n"), sha: "2" });
    expect(selectActive(s())).toMatchObject({ id: two.id, source: "d\n" });
    expect(names()).toEqual(["Two"]);
  });
  it("keeps .arch files as they are, until there is a second page", () => {
    s().open(link("a -> b\n", "diagrams/x.arch"));
    expect(textOf(space(), s().docs)).toBe("a -> b\n");
    expect(isDirty(space(), s().docs)).toBe(false);
    s().add({ name: "More", source: "c\n", space: space().id });
    expect(space()).toMatchObject({ link: undefined, repo: "o/r" });
  });
  it("carries over what the first version saved", () => {
    const old = { docs: [{ id: "x", name: "Old", source: "a", link: link("a", "d/x.arch") }, { id: "y", name: "Draft", source: "b" }], activeId: "y" };
    const next = migrate(old, 1);
    expect(next.spaces.map((x) => x.name)).toEqual(["Old", "Draft"]);
    expect(isDirty(next.spaces[0], next.docs)).toBe(false);
    expect(selectActive(next)).toMatchObject({ id: "y", source: "b", space: "y" });
  });
});
