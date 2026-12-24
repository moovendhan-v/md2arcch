import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { write } from "@/domain/dsl/write";
import { layout } from "@/domain/layout";

describe("parse", () => {
  it("reads groups, attributes, chains and labels", () => {
    const { diagram, problems } = parse(`
      group cloud "Cloud" [color: #0ea5e9] { # trailing comment
        api "API: v2" [icon: nodejs]
      }
      web -> api -> db : SQL
      api <-> cache
      api --> queue
    `);
    expect(problems).toEqual([]);
    expect(diagram.groups).toEqual([{ id: "cloud", label: "Cloud", color: "#0ea5e9", parent: undefined, line: 2 }]);
    expect(diagram.nodes.find((n) => n.id === "api")).toMatchObject({ label: "API: v2", parent: "cloud", icon: "nodejs" });
    expect(diagram.edges.map((e) => [e.from, e.to, e.label, e.dashed, e.both])).toEqual([
      ["web", "api", "SQL", false, false],
      ["api", "db", "SQL", false, false],
      ["api", "cache", undefined, false, true],
      ["api", "queue", undefined, true, false],
    ]);
  });

  it("places a node declared after its first use, and allows edges to groups", () => {
    const { diagram } = parse(`user -> backend\ngroup backend {\n  api\n}\ngroup g {\n  user\n}`);
    expect(diagram.nodes.map((n) => [n.id, n.parent])).toEqual([["user", "g"], ["api", "backend"]]);
  });

  it("reports bad lines with their number and keeps the rest", () => {
    const { diagram, problems } = parse(`diagram pie\n???\na -> b\n}`);
    expect(problems.map((p) => p.line)).toEqual([1, 2, 4]);
    expect(diagram.edges).toHaveLength(1);
  });

  it.each(TEMPLATES)("template $id parses, lays out and survives a round trip", async ({ source }) => {
    const { diagram, problems } = parse(source);
    expect(problems).toEqual([]);
    const scene = await layout(diagram);
    expect(scene.nodes).toHaveLength(diagram.nodes.length);
    expect(scene.edges).toHaveLength(diagram.edges.length);
    const again = parse(write(diagram));
    expect(again.problems).toEqual([]);
    expect(again.diagram.nodes.length).toBe(diagram.nodes.length);
    expect(again.diagram.edges).toEqual(diagram.edges);
  });
});
