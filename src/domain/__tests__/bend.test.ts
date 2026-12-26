import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { write } from "@/domain/dsl/write";
import { editEdge, tidy } from "@/domain/editor/node-edit";
import { layout } from "@/domain/layout";
import { bend, canBend, follow, stepsOf, type End } from "@/domain/layout/bend";
import { bendEdge } from "@/domain/layout/route";

const SHOP = `diagram architecture
direction right

web "Web app" [icon: web]
group cloud "Cloud" [icon: cloud, color: #f59e0b] {
  api "API" [icon: aws-lambda]
  db "Orders" [icon: aws-rds]
}
web -> api
api -> db : SQL
web -> db
web -> cloud
api -> cloud
`;
const draw = (s: string) => layout(parse(s).diagram);
const at = (x: number, y: number, out: number): End => ({ x, y, out });

describe("moving a line by hand", () => {
  it("moves one piece and stretches the ones beside it", () => {
    const line = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 80 }, { x: 120, y: 80 }];
    expect(bend(line, 1, { x: 24, y: 99 })).toEqual([{ x: 0, y: 0 }, { x: 64, y: 0 }, { x: 64, y: 80 }, { x: 120, y: 80 }]);
    // Not back over the thing it comes from.
    expect(bend(line, 1, { x: -90, y: 0 })[1]).toEqual({ x: 8, y: 0 });
  });

  it("gives a straight line corners, and takes them away again", () => {
    const line = [{ x: 0, y: 0 }, { x: 160, y: 0 }];
    const up = bend(line, 0, { x: 0, y: -40 });
    expect(up).toEqual([{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 16, y: -40 }, { x: 144, y: -40 }, { x: 144, y: 0 }, { x: 160, y: 0 }]);
    expect(bend(up, 2, { x: 0, y: 37 })).toEqual(line);
  });

  it("is kept from both ends, so it stretches with them", () => {
    const path = [2, -5, -2];
    const line = follow(at(0, 0, 0), at(160, 0, 2), path)!;
    expect(stepsOf(line)).toEqual(path);
    expect(follow(at(0, 0, 0), at(300, 40, 2), path)).toEqual([{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 16, y: -40 }, { x: 284, y: -40 }, { x: 284, y: 40 }, { x: 300, y: 40 }]);
    // The end is now behind the start: it no longer fits.
    expect(follow(at(0, 0, 0), at(300, 0, 0), path)).toBeNull();
    expect(follow(at(0, 0, 0), at(300, 0, 3), path)).toBeNull();
  });

  it("is written with both sides, and only there", () => {
    const one = editEdge("a -> b : x", 0, { fromAt: "right", toAt: "left", path: [5, -12] });
    expect(one).toBe("a -> b : x [from: right, to: left, path: +5-12]");
    const edge = parse(one).diagram.edges[0];
    expect(edge).toMatchObject({ label: "x", path: [5, -12] });
    expect(parse(write(parse(one).diagram)).diagram.edges[0]).toEqual(edge);
    expect(editEdge(one, 0, { label: "y", color: "#000000" })).toContain("path: +5-12");
    for (const look of [{ reverse: true }, { toAt: "top" as const }, { path: null }, { via: "c" }]) expect(editEdge(one, 0, look)).not.toContain("path");
    expect(tidy(one)).toBe("a -> b : x [from: right, to: left]");
    expect(parse("a -> b [path: +5]").diagram.edges[0].path).toBeUndefined();
    expect(parse("a -> b -> c [from: top, to: top, path: +5]").diagram.edges.some((e) => e.path)).toBe(false);
  });

  it("lands where it was shown, for every piece of every line, and nothing else moves", async () => {
    const base = await draw(SHOP);
    let moved = 0;
    for (const [i, e] of base.edges.entries()) {
      expect(canBend(e.points)).toBe(true);
      for (let piece = 0; piece + 1 < e.points.length; piece++)
        for (const by of [-64, -24, 24, 64]) {
          const next = bendEdge(base, e, piece, { x: by, y: by });
          if (!next) continue;
          moved++;
          const s = await draw(editEdge(SHOP, i, next.way));
          expect(s.edges[i].points, `${e.from} ${e.to} ${piece} ${by}`).toEqual(next.points);
          expect(canBend(next.points)).toBe(true);
          expect(s.nodes.map((n) => [n.id, n.x, n.y])).toEqual(base.nodes.map((n) => [n.id, n.x, n.y]));
        }
    }
    expect(moved).toBeGreaterThan(30);
  });

  it("follows what is moved", async () => {
    const base = await draw(SHOP);
    const { way } = bendEdge(base, base.edges[1], 2, { x: 40, y: 64 })!;
    const text = editEdge(SHOP, 1, way);
    const s = await draw(text);
    const far = await draw(text.replace("[icon: aws-rds]", "[icon: aws-rds, move: +9+0]"));
    expect(far.edges[1].points).toHaveLength(s.edges[1].points.length);
    expect(far.edges[1].points.at(-1)!.x).toBe(s.edges[1].points.at(-1)!.x + 72);
  });
});
