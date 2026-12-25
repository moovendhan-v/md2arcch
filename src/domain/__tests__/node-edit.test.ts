import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { addGroup, addNode, connect, duplicateNode, editEdge, editGroup, editNode, moveTo, nameNode, removeNode, setDirection, splitEdge, ungroup } from "@/domain/editor/node-edit";

const node = (source: string, id: string) => parse(source).diagram.nodes.find((n) => n.id === id)!;

describe("editNode", () => {
  it("renames a declared node, keeping indent, attributes and comment", () => {
    const source = 'group g {\n  api "API" [icon: nodejs] # main\n}';
    expect(editNode(source, "api", { label: 'Public "API"' })).toBe('group g {\n  api "Public API" [icon: nodejs] # main\n}');
  });

  it("swaps the icon and keeps other attributes", () => {
    const source = "db [icon: redis, shape: cylinder]";
    expect(editNode(source, "db", { icon: "postgres" })).toBe("db [icon: postgres, shape: cylinder]");
  });

  it("declares a node that only appears in a connection, at the end", () => {
    const source = "group g {\n  a -> b\n}\n";
    const next = editNode(source, "b", { label: "Worker" });
    expect(next).toBe('group g {\n  a -> b\n}\nb "Worker"\n');
    expect(node(next, "b")).toMatchObject({ label: "Worker" });
  });

  it("renames an entity", () => {
    const source = "diagram erd\nentity users {\n  id uuid pk\n}";
    expect(editNode(source, "users", { label: "People" })).toContain('entity users "People" {');
  });
});

describe("setDirection", () => {
  it("replaces or adds the line", () => {
    expect(setDirection("diagram flowchart\ndirection right\na", "down")).toBe("diagram flowchart\ndirection down\na");
    expect(setDirection("diagram flowchart\ntitle T\na", "down")).toBe("diagram flowchart\ntitle T\ndirection down\na");
    expect(setDirection("a -> b", "down")).toBe("direction down\na -> b");
  });
});

const edges = (source: string) => parse(source).diagram.edges.map((e) => `${e.from}>${e.to}${e.label ? `:${e.label}` : ""}`);

describe("canvas edits", () => {
  const source = 'diagram architecture\n\ngroup g "G" {\n  a "A" # first\n  b\n}\nc\n\na -> b -> c : calls\n';

  it("sets and clears colour and shape", () => {
    const styled = editNode(source, "a", { color: "#ff0000", shape: "pill" });
    expect(styled).toContain('  a "A" [color: #ff0000, shape: pill] # first');
    expect(editNode(styled, "a", { color: null, shape: "box" })).toBe(source);
    expect(editGroup(source, "g", { label: "Core", color: "#00ff00" })).toContain('group g "Core" [color: #00ff00] {');
  });

  it("adds a connected node next to its source, then names it", () => {
    const added = addNode(source, "architecture", {}, { from: "a" });
    expect(added.source).toContain('  a "A" # first\n  new_node "New node"\n  b\n');
    expect(edges(added.source)).toContain("a>new_node");
    const named = nameNode(added.source, added.id, "Payment API");
    expect(named.id).toBe("payment_api");
    expect(edges(named.source)).toContain("a>payment_api");
    expect(parse(named.source).problems).toEqual([]);
  });

  it("adds into a group, at the end, and as a table", () => {
    const inside = addNode(source, "architecture", { label: "DB", icon: "database" }, { group: "g" });
    expect(node(inside.source, "db")).toMatchObject({ parent: "g", icon: "database" });
    expect(addNode("", "architecture", { label: "A" }).source).toBe('a "A"\n');
    const table = addNode("diagram erd\n", "erd", { label: "Orders" });
    expect(node(table.source, "orders").fields).toHaveLength(1);
  });

  it("wraps a node in a new group and names it", () => {
    const added = addGroup("a -> b", {}, { around: ["a"] });
    const named = nameNode(added.source, added.id, "Back end");
    expect(named.source).toBe('a -> b\ngroup back_end "Back end" {\n  a\n}\n');
    expect(parse(named.source).problems).toEqual([]);
  });

  it("never makes an id the language reserves or that is taken", () => {
    for (const label of ["Group", "1st", "a", "日本"]) {
      const { source: next, id } = addNode(source, "architecture", { label });
      expect(parse(next).problems).toEqual([]);
      expect(node(next, id).label).toBe(label);
    }
  });

  it("removes a node and mends the chains it was in", () => {
    const four = "a -> b -> c -> d -> e : x # note";
    expect(removeNode(four, "c")).toBe("a -> b : x # note\nd -> e : x");
    expect(removeNode("a -> b", "a")).toBe("b\n");
    expect(editEdge("a -> b", 0, null)).toBe("a\nb\n");
    expect(removeNode(source, "a")).not.toContain("first");
    expect(removeNode("entity t {\n  id int\n}\nu", "t")).toBe("u");
  });

  it("changes one connection of a chain", () => {
    expect(edges(editEdge(source, 0, { label: "reads" }))).toEqual(["a>b:reads", "b>c:calls"]);
    expect(edges(editEdge(source, 1, { reverse: true, label: "" }))).toEqual(["a>b:calls", "c>b"]);
    expect(edges(editEdge(source, 1, null))).toEqual(["a>b:calls"]);
    expect(edges(editEdge(source, 0, { label: "issue #4" }))[0]).toBe("a>b:issue #4");
    expect(edges(connect(source, "c", "a")).at(-1)).toBe("c>a");
  });

  it("points a connection somewhere else, and keeps what it pointed at", () => {
    expect(edges(editEdge(source, 1, { to: "a" }))).toEqual(["a>b:calls", "b>a:calls"]);
    expect(edges(editEdge(source, 0, { from: "c" }))).toEqual(["c>b:calls", "b>c:calls"]);
    expect(edges(editEdge("a -> b : x", 0, { to: "c" }))).toEqual(["a>c:x"]);
    expect(editEdge("1. a --> b : x # note", 0, { to: "c" })).toBe("1. a --> c : x # note\nb\n");
    expect(edges(editEdge(source, 1, { to: "g" })).at(-1)).toBe("b>g:calls");
  });

  it("moves nodes between groups and dissolves a group", () => {
    const out = moveTo(source, "a", null);
    expect(node(out, "a")).toMatchObject({ label: "A", parent: undefined });
    expect(node(moveTo(out, "c", "g"), "c").parent).toBe("g");
    expect(ungroup(source, "g")).toBe('diagram architecture\n\na "A" # first\nb\nc\n\na -> b -> c : calls\n');
  });

  it("nests, wraps and removes groups", () => {
    const vpc = addGroup(source, { label: "VPC", icon: "aws-vpc" }, { group: "g" });
    expect(vpc.source).toContain('  group vpc "VPC" [icon: aws-vpc] {\n  }\n}');
    const wrapped = addGroup(source, { label: "Subnet" }, { around: ["a", "b"] });
    expect(node(wrapped.source, "a").parent).toBe("subnet");
    expect(parse(wrapped.source).diagram.groups.find((g) => g.id === "subnet")?.parent).toBe("g");
    expect(moveTo(wrapped.source, "g", "subnet")).toBe(wrapped.source);
    expect(parse(moveTo(wrapped.source, "subnet", null)).diagram.groups.find((g) => g.id === "subnet")?.parent).toBeUndefined();
    const left = parse(removeNode(wrapped.source, "g")).diagram;
    expect([left.groups.length, left.nodes.map((n) => n.id), left.edges.length]).toEqual([0, ["c"], 0]);
  });

  it("puts a node in the middle of a connection", () => {
    const { source: next, id } = splitEdge(source, 1, "architecture", { label: "Queue" });
    expect(id).toBe("queue");
    expect(edges(next)).toEqual(["a>b:calls", "b>queue:calls", "queue>c"]);
    expect(node(splitEdge(source, 0, "architecture", { label: "Q" }).source, "q").parent).toBe("g");
  });

  it("duplicates a node where it is", () => {
    const { source: next, id } = duplicateNode(source, "a");
    expect(next).toContain('  a "A" # first\n  a_2 "A"\n');
    expect(duplicateNode(next, id).id).toBe("a_3");
    expect(duplicateNode("entity t {\n  id int\n}", "t").source).toBe('entity t {\n  id int\n}\nentity t_2 "t" {\n  id int\n}');
  });
});
