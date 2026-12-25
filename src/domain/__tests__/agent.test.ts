import { describe, expect, it } from "vitest";
import { applyEdits, changesBetween, revision, type Edit } from "@/domain/agent/edits";
import { outcome } from "@/domain/agent/proposal";
import type { Proposal } from "@/domain/agent/protocol";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";

const SOURCE = `diagram architecture
title Shop

# kept
group vpc "VPC" [color: #8b5cf6] {
  api "API" [icon: aws-lambda]
}
db "DB"

api -> db : reads
`;
const diagram = (s: string) => parse(s).diagram;
const run = (...edits: Edit[]) => applyEdits(SOURCE, edits);

describe("agent edits", () => {
  it("add, connect, move, change and remove, leaving the rest of the text alone", () => {
    const next = run(
      { op: "add_group", id: "data", label: "Data", group: "vpc" },
      { op: "move", id: "db", group: "data" },
      { op: "add_node", id: "q", label: "Jobs", icon: "aws-sqs", group: "vpc" },
      { op: "connect", from: "api", to: "q", arrow: "-->", label: "enqueue" },
      { op: "update", id: "api", label: "Orders", color: "#0ea5e9" },
      { op: "set_title", title: "Shop 2" },
      { op: "set_direction", direction: "down" },
      { op: "disconnect", from: "api", to: "db" },
    );
    const d = diagram(next);
    expect(parse(next).problems).toEqual([]);
    expect(next).toContain("# kept");
    expect(d).toMatchObject({ title: "Shop 2", direction: "down", edges: [{ from: "api", to: "q", dashed: true, label: "enqueue" }] });
    expect(d.nodes.find((n) => n.id === "db")?.parent).toBe("data");
    expect(d.nodes.find((n) => n.id === "api")).toMatchObject({ label: "Orders", icon: "aws-lambda", color: "#0ea5e9" });
    expect(diagram(run({ op: "remove", id: "vpc" })).nodes.map((n) => n.id)).toEqual(["db"]);
    expect(diagram(run({ op: "remove", id: "vpc", keep_contents: true })).nodes.map((n) => n.id)).toEqual(["api", "db"]);
  });

  it("stop with the number of the edit that does not fit", () => {
    expect(() => run({ op: "set_title", title: "x" }, { op: "remove", id: "nope" })).toThrow('Edit 2 (remove): there is no node or group "nope"');
    expect(() => run({ op: "move", id: "vpc", group: "vpc" })).toThrow("cannot go into");
  });

  it("are described the way the user reads the diagram", () => {
    const next = run({ op: "add_node", id: "q", label: "Jobs" }, { op: "connect", from: "api", to: "q" }, { op: "update", id: "db", label: "Aurora" }, { op: "disconnect", from: "api", to: "db" });
    const { list, marks } = changesBetween(diagram(SOURCE), diagram(next));
    expect(list).toEqual([
      { type: "change", text: "Aurora: renamed from DB" },
      { type: "add", text: "Jobs" },
      { type: "add", text: "API → Jobs" },
      { type: "remove", text: "API → Aurora (reads)" },
    ]);
    expect(marks).toEqual({ added: ["q"], changed: ["db"], edges: [0] });
    for (const t of TEMPLATES) expect(changesBetween(diagram(t.source), diagram(t.source)).list).toEqual([]);
  });

  it("still fit after unrelated changes, but a rewrite does not", () => {
    const edits = { kind: "edits", edits: [{ op: "add_node", id: "q", label: "Jobs" }] } as unknown as Proposal;
    expect(outcome(edits, `${SOURCE}cache "Cache"\n`)).toContain("Jobs");
    const rewrite = { kind: "rewrite", source: "a -> b", base: revision(SOURCE) } as Proposal;
    expect(outcome(rewrite, SOURCE)).toBe("a -> b");
    expect(() => outcome(rewrite, `${SOURCE}x`)).toThrow("has changed");
  });
});

describe("agent steps", () => {
  it("number connections and change a number without drawing the connection twice", () => {
    const next = run({ op: "connect", from: "api", to: "db", label: "reads", step: "1" }, { op: "add_node", id: "q", label: "Jobs" }, { op: "connect", from: "api", to: "q", step: "2a" });
    expect(diagram(next).edges.map((e) => [e.to, e.step])).toEqual([["db", "1"], ["q", "2a"]]);
    expect(changesBetween(diagram(SOURCE), diagram(next)).list).toContainEqual({ type: "change", text: "API → DB (reads): step 1" });
    expect(diagram(run({ op: "number_steps" })).edges[0].step).toBe("1");
    expect(applyEdits(run({ op: "number_steps" }), [{ op: "number_steps", clear: true }])).toBe(SOURCE);
  });
});
