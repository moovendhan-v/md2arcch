import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { ANCHORS } from "@/domain/dsl/types";
import { write } from "@/domain/dsl/write";
import { connect, editEdge, setTitle } from "@/domain/editor/node-edit";
import { numberSteps } from "@/domain/editor/steps";
import { layout } from "@/domain/layout";
import { anchorAt, runsThrough } from "@/domain/layout/route";

const SHOP = `diagram architecture
direction right

web "Web app" [icon: web]
group cloud "Cloud" [icon: cloud, color: #f59e0b] {
  api "API" [icon: aws-lambda]
  db "Orders" [icon: aws-rds]
}
web -> api -> db : SQL [color: #16a34a]
web -> cloud
`;
const edges = (s: string) => parse(s).diagram.edges;
const draw = (s: string) => layout(parse(s).diagram);

describe("the side a connection is on", () => {
  it("is written at the end of the line, for one connection of a chain", () => {
    const one = editEdge(SHOP, 1, { fromAt: "bottom", toAt: "top-left" });
    expect(one).toContain("web -> api : SQL [color: #16a34a]\napi -> db : SQL [color: #16a34a, from: bottom, to: top-left]\n");
    expect(edges(one)[1]).toMatchObject({ fromAt: "bottom", toAt: "top-left", color: "#16a34a" });
    expect(edges(one)[0].toAt).toBeUndefined();
    expect(edges(write(parse(one).diagram))).toEqual(edges(one));
  });

  it("belongs to the ends of a chain", () => {
    const chain = "a -> b -> c [from: top, to: right]";
    expect(edges(chain)).toMatchObject([{ fromAt: "top" }, { toAt: "right" }]);
    expect(edges(chain)[0].toAt).toBeUndefined();
    expect(editEdge(chain, 0, { arrow: "-->" })).toBe("a --> b [from: top]\nb -> c [to: right]");
    expect(edges(numberSteps(chain))).toMatchObject([{ step: "1", fromAt: "top" }, { step: "2", toAt: "right" }]);
  });

  it("stays with its thing, and goes when the end goes elsewhere", () => {
    const one = "a -> b [from: top, to: left-bottom]\nc";
    expect(editEdge(one, 0, { reverse: true })).toContain("b -> a [from: left-bottom, to: top]");
    expect(editEdge(one, 0, { label: "x", color: "#000000" })).toContain("a -> b : x [color: #000000, from: top, to: left-bottom]");
    expect(editEdge(one, 0, { to: "c" })).toContain("a -> c [from: top]");
    expect(editEdge(one, 0, { to: "c", toAt: "right" })).toContain("a -> c [from: top, to: right]");
    expect(editEdge(one, 0, { toAt: null })).toContain("a -> b [from: top]");
    expect(editEdge(one, 0, { via: "c" })).toContain("a -> c [from: top]\nc -> b [to: left-bottom]");
    expect(connect("a\nb", "a", "b", { fromAt: "bottom" })).toBe("a\nb\na -> b [from: bottom]\n");
    expect(connect("a\nb", "a", "b")).toBe("a\nb\na -> b\n");
  });

  it("reports what is not a side, and leaves other brackets in the label", () => {
    expect(parse("a -> b [from: middle]").problems[0].message).toContain('Unknown side "middle"');
    expect(edges("a -> b : list [draft]")[0].label).toBe("list [draft]");
  });

  it("is where the line starts and ends, and nothing else moves", async () => {
    const base = await draw(SHOP);
    const place = (s: typeof base) => s.nodes.map(({ id, x, y }) => [id, x, y]);
    for (const from of ANCHORS)
      for (const to of ANCHORS) {
        const s = await draw(editEdge(SHOP, 1, { fromAt: from, toAt: to }));
        expect(place(s)).toEqual(place(base));
        const { points } = s.edges[1];
        const [a, b] = [anchorAt(s, "api", from)!, anchorAt(s, "db", to)!];
        expect(points[0], `${from} to ${to}`).toEqual({ x: a.x, y: a.y });
        expect(points.at(-1), `${from} to ${to}`).toEqual({ x: b.x, y: b.y });
        expect(points.slice(1).every((p, i) => p.x === points[i].x || p.y === points[i].y)).toBe(true);
        expect(runsThrough(points, s.nodes.find((n) => n.id === "web")!)).toBe(false);
      }
    // Without a side it is drawn as before.
    expect((await draw(setTitle(SHOP, "T"))).edges[1].fromAt).toBeUndefined();
    expect((await draw(SHOP)).edges).toEqual(base.edges);
  });
});
