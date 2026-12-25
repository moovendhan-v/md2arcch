import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { editNode, setDirection } from "@/domain/editor/node-edit";

const node = (source: string, id: string) => parse(source).diagram.nodes.find((n) => n.id === id)!;

describe("editNode", () => {
  it("renames a declared node, keeping indent, attributes and comment", () => {
    const source = 'group g {\n  api "API" [icon: nodejs] # main\n}';
    expect(editNode(source, node(source, "api"), { label: 'Public "API"' })).toBe('group g {\n  api "Public API" [icon: nodejs] # main\n}');
  });

  it("swaps the icon and keeps other attributes", () => {
    const source = "db [icon: redis, shape: cylinder]";
    expect(editNode(source, node(source, "db"), { icon: "postgres" })).toBe("db [icon: postgres, shape: cylinder]");
  });

  it("declares a node that only appears in a connection, at the end", () => {
    const source = "group g {\n  a -> b\n}\n";
    const next = editNode(source, node(source, "b"), { label: "Worker" });
    expect(next).toBe('group g {\n  a -> b\n}\nb "Worker"\n');
    expect(node(next, "b")).toMatchObject({ label: "Worker" });
  });

  it("renames an entity", () => {
    const source = "diagram erd\nentity users {\n  id uuid pk\n}";
    expect(editNode(source, node(source, "users"), { label: "People" })).toContain('entity users "People" {');
  });
});

describe("setDirection", () => {
  it("replaces or adds the line", () => {
    expect(setDirection("diagram flowchart\ndirection right\na", "down")).toBe("diagram flowchart\ndirection down\na");
    expect(setDirection("diagram flowchart\ntitle T\na", "down")).toBe("diagram flowchart\ntitle T\ndirection down\na");
    expect(setDirection("a -> b", "down")).toBe("direction down\na -> b");
  });
});
