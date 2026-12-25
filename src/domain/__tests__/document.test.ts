import { beforeEach, describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parseColumns, parseFlows, parseTitle } from "@/domain/document/blocks";
import { fullLabel, parse } from "@/domain/dsl/parse";
import { editEdge, editNode } from "@/domain/editor/node-edit";
import { layout } from "@/domain/layout";
import { parseBook, writeBook } from "@/domain/workspace/markdown";
import { bookOf, useDocuments } from "@/stores/documents";

describe("small text and colours", () => {
  it("reads the text after the bar as a note", () => {
    const { diagram, problems } = parse('diagram architecture\na "Lambda | Create order" [icon: aws-lambda]\nb\na -> b : SQL [color: #16a34a]\n');
    expect(problems).toEqual([]);
    expect(diagram.nodes[0]).toMatchObject({ id: "a", label: "Lambda", note: "Create order" });
    expect(fullLabel(diagram.nodes[0])).toBe("Lambda | Create order");
    expect(diagram.edges[0]).toMatchObject({ label: "SQL", color: "#16a34a" });
  });
  it("keeps them when something else changes", () => {
    const source = 'diagram architecture\na "Lambda | Create order"\na -> b : SQL [color: #16a34a]\n';
    expect(editNode(source, "a", { icon: "aws-lambda" })).toContain('"Lambda | Create order"');
    expect(parse(editEdge(source, 0, { label: "Query" })).diagram.edges[0]).toMatchObject({ label: "Query", color: "#16a34a" });
  });
  it("puts services that hang on one service in the order of the text", async () => {
    const t = TEMPLATES.find((x) => x.id === "aws-event-driven")!;
    const scene = await layout(parse(t.source).diagram);
    const y = ["stock", "notify", "stream"].map((id) => scene.nodes.find((n) => n.id === id)!.y);
    expect(y).toEqual([...y].sort((a, b) => a - b));
    // Every connection ends at its service after the change.
    for (const e of scene.edges) {
      const to = scene.nodes.find((n) => n.id === e.to)!;
      const end = e.points.at(-1)!;
      expect(end.y).toBeGreaterThan(to.y);
      expect(end.y).toBeLessThan(to.y + to.height);
    }
  });
});

describe("arch blocks", () => {
  it("are pages, and stay as they were written", () => {
    const text = "# A\n\nText\n\n```arch\ndiagram architecture\na -> b\n```\n";
    const book = parseBook(text);
    expect(book.pages).toHaveLength(1);
    expect(writeBook(book)).toContain("```arch\n");
  });
  it("leave the language of md2slides alone", () => {
    for (const code of ["Shop => API", "Cloud {\n  api\n}", "Shop [react] | website"]) expect(parseBook(`\`\`\`arch\n${code}\n\`\`\`\n`).pages).toHaveLength(0);
  });
});

describe("a workspace as text", () => {
  beforeEach(() => useDocuments.setState(useDocuments.getInitialState(), true));
  const open = () => useDocuments.getState().spaces.at(-1)!;
  it("adds a document, and changes it by its text", () => {
    const t = TEMPLATES.find((x) => x.document)!;
    useDocuments.getState().addBook(t.name, t.document!);
    const space = open();
    expect(space.name).toBe("Web shop on AWS");
    const text = bookOf(space, useDocuments.getState().docs);
    expect(text).toContain("```flows");
    const id = useDocuments.getState().activeId;
    expect(useDocuments.getState().write(space.id, text.replace("Web shop on AWS", "New name").replace("Shop API |", "Orders API |"))).toBe(true);
    expect(open().name).toBe("New name");
    expect(useDocuments.getState().activeId).toBe(id);
    expect(useDocuments.getState().docs.find((d) => d.id === id)!.source).toContain("Orders API |");
  });
  it("changes nothing when no diagram is left", () => {
    const before = useDocuments.getState();
    expect(before.write(before.spaces[0].id, "# Only text\n")).toBe(false);
    expect(useDocuments.getState().docs).toBe(before.docs);
  });
});

describe("document blocks", () => {
  it("reads rows", () => {
    const [a, b] = parseFlows("# Web [color: #4f46e5]\nBrowser | Shop | Visitors\n<-> S3 [icon: aws-s3] | Files\n\n# Next\nx\n--> y");
    expect(a).toMatchObject({ name: "Web", color: "#4f46e5" });
    expect(a.steps).toEqual([{ name: "Browser", note: "Shop", kicker: "Visitors", icon: undefined, arrow: undefined }, { name: "S3", note: "Files", kicker: undefined, icon: "aws-s3", arrow: "<->" }]);
    expect(b.steps[1].arrow).toBe("-->");
    expect(b.color).toMatch(/^#/);
  });
  it("never passes on a colour that is not one", () => {
    expect(parseFlows("# Web [color: url(https://x)]\na")[0].color).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("reads columns and titles", () => {
    expect(parseColumns("# Network\n- One\n* Two")).toEqual([{ name: "Network", items: ["One", "Two"] }]);
    expect(parseTitle("# Shop\n\nLeft | Right | small\n\nMore text\n")).toMatchObject({ text: "Shop", lead: "Left", aside: ["Right", "small"] });
    expect(parseTitle("# Shop\n\nLeft\n\nMore text\n")!.rest.trim()).toBe("More text");
    expect(parseTitle("# Shop\n\n- a list\n")!.rest.trim()).toBe("- a list");
    expect(parseTitle("Only text")).toBeNull();
  });
});
