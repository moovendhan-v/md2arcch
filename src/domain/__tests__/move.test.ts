import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { write } from "@/domain/dsl/write";
import { highlightMarkdown } from "@/domain/editor/highlight-markdown";
import { duplicateNode, moveTo, nudge, setDirection, tidy } from "@/domain/editor/node-edit";
import { layout, layoutNow } from "@/domain/layout";
import { STEP } from "@/domain/layout/bend";
import { freeSteps } from "@/domain/layout/moved";
import { runsThrough } from "@/domain/layout/route";
import { TEMPLATES } from "@/data/templates";

const SHOP = `diagram architecture
direction right

web "Web app" [icon: web]
group cloud "Cloud" [icon: cloud, color: #f59e0b] {
  api "API" [icon: aws-lambda] # main
  db "Orders" [icon: aws-rds]
}
mail "Email" [icon: mail]

web -> api : HTTPS
api -> db
api --> mail : sent
`;
const draw = (source: string) => layout(parse(source).diagram);
const at = (s: Awaited<ReturnType<typeof draw>>, id: string) => [...s.nodes, ...s.groups].find((n) => n.id === id)!;

describe("moving by hand", () => {
  it("writes the distance, adds to it and takes it out at zero", () => {
    const once = nudge(SHOP, "api", 3, -2);
    expect(once).toContain('  api "API" [icon: aws-lambda, move: +3-2] # main');
    expect(nudge(once, "api", 1, 2)).toContain("move: +4+0]");
    expect(nudge(once, "api", -3, 2)).toBe(SHOP);
    expect(nudge(SHOP, "cloud", 0, 5)).toContain('group cloud "Cloud" [icon: cloud, color: #f59e0b, move: +0+5] {');
  });

  it("reads and writes it in the model, and reports what is not a distance", () => {
    const { diagram, problems } = parse(nudge(SHOP, "db", -4, 12));
    expect(diagram.nodes.find((n) => n.id === "db")!.move).toEqual([-4, 12]);
    expect(problems).toEqual([]);
    expect(parse(write(diagram)).diagram.nodes.find((n) => n.id === "db")!.move).toEqual([-4, 12]);
    expect(parse("a [move: 10]").problems).toHaveLength(1);
  });

  it("is forgotten by tidying, turning, copying and changing the group", () => {
    const moved = nudge(nudge(SHOP, "api", 3, 2), "cloud", 1, 1);
    expect(tidy(moved)).toBe(SHOP);
    expect(setDirection(moved, "down")).not.toContain("move:");
    expect(moveTo(nudge(SHOP, "db", 3, 2), "db", null)).not.toContain("move:");
    expect(duplicateNode(nudge(SHOP, "db", 3, 2), "db").source.match(/move:/g)).toHaveLength(1);
  });

  it("puts a service where it was dropped and leaves the others alone", async () => {
    const before = await draw(SHOP);
    const after = await draw(nudge(SHOP, "mail", 5, 20));
    const from = (s: typeof before, id: string) => ({ x: at(s, id).x - at(s, "web").x, y: at(s, id).y - at(s, "web").y });
    expect(from(after, "mail")).toEqual({ x: from(before, "mail").x + 5 * STEP, y: from(before, "mail").y + 20 * STEP });
    expect(from(after, "db")).toEqual(from(before, "db"));
  });

  it("lets a boundary grow with what is in it, and carries everything along when it moves", async () => {
    const before = await draw(SHOP);
    const grown = await draw(nudge(SHOP, "db", 10, 20));
    const [box, db] = [at(grown, "cloud"), at(grown, "db")];
    expect(box.width).toBeGreaterThan(at(before, "cloud").width);
    expect(db.x + db.width).toBeLessThanOrEqual(box.x + box.width);
    expect(db.y + db.height).toBeLessThanOrEqual(box.y + box.height);
    const gone = await draw(nudge(SHOP, "cloud", 4, 9));
    expect(at(gone, "db").y - at(gone, "cloud").y).toBeCloseTo(at(before, "db").y - at(before, "cloud").y);
    expect(at(gone, "db").y - at(gone, "web").y).toBeCloseTo(at(before, "db").y - at(before, "web").y + 9 * STEP);
  });

  it("is drawn at once when only that changed", async () => {
    await draw(SHOP);
    expect(layoutNow(parse(nudge(SHOP, "db", 2, 2)).diagram)).not.toBeNull();
    expect(layoutNow(parse(`${SHOP}new "New"`).diagram)).toBeNull();
  });

  it("finds room beside what is already there", async () => {
    const s = await draw(SHOP);
    const [web, mail] = [at(s, "web"), at(s, "mail")];
    const [x, y] = freeSteps(s, "mail", web.x - mail.x, web.y - mail.y);
    const put = { ...mail, x: mail.x + x * STEP, y: mail.y + y * STEP };
    expect(put.x < web.x + web.width && put.x + put.width > web.x && put.y < web.y + web.height && put.y + put.height > web.y).toBe(false);
  });

  it("draws every connection around the services, in every sample, wherever one is moved", { timeout: 60_000 }, async () => {
    let checked = 0;
    for (const sample of TEMPLATES) {
      const { diagram } = parse(sample.source);
      if (diagram.kind === "sequence") continue;
      for (const node of [diagram.nodes[0], diagram.nodes[Math.floor(diagram.nodes.length / 2)], diagram.nodes.at(-1)!]) {
        const base = await layout(diagram);
        const s = await draw(nudge(sample.source, node.id, ...freeSteps(base, node.id, 90, 170)));
        s.edges.forEach((e) => {
          if (e.from !== node.id && e.to !== node.id) return;
          checked++;
          const others = s.nodes.filter((n) => n.id !== e.from && n.id !== e.to);
          expect(others.filter((n) => runsThrough(e.points, n.tile && !n.tile.side ? { x: n.x + n.tile.x, y: n.y, width: 64, height: 64 } : n)).map((n) => n.id), `${sample.id}: ${e.from} to ${e.to} after moving ${node.id}`).toEqual([]);
          expect(e.points.slice(1).every((p, i) => p.x === e.points[i].x || p.y === e.points[i].y), `${sample.id}: right angles`).toBe(true);
        });
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe("highlightMarkdown", () => {
  it("colours headings, text and diagrams without changing a character", () => {
    const source = "# Shop\n\nSee **this** and `that` or [a link](x).\n- one\n\n```arch\ndiagram architecture\nweb -> api : HTTPS\n```\n\n```flows\n# Web\nBrowser [icon: web] | People\n-> CDN | Edge\n```\nEnd *of* it [";
    const lines = highlightMarkdown(source);
    expect(lines.map((l) => l.map((t) => t.text).join("")).join("\n")).toBe(source);
    expect(lines[0][0].type).toBe("heading");
    expect(lines[6][0]).toEqual({ type: "keyword", text: "diagram" });
    expect(lines[12].some((t) => t.type === "value")).toBe(true);
    expect(lines[13][0]).toEqual({ type: "arrow", text: "->" });
  });
});
