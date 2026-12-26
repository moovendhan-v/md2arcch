import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { write } from "@/domain/dsl/write";
import { advance, hasTraffic, newWorld, planOf, totals, type World } from "@/domain/present/traffic";

const plan = (text: string) => planOf(parse(`diagram architecture\n${text}`).diagram);
/** Runs it for this many seconds. */
function run(p: ReturnType<typeof plan>, rate: number, seconds: number, from: World = newWorld(p)) {
  let w = from;
  for (let i = 0; i < seconds * 10; i++) w = advance(p, w, rate, 0.1);
  return w;
}

const WEB = `users "Users" [icon: users]
lb "ALB" [icon: aws-elb]
api "API" [icon: aws-ecs, handles: 50/s, scale: 1-10, size: 0.25 vCPU 1 GB]
db "Postgres" [icon: postgres]
users -> lb -> api -> db`;

describe("what a diagram says about traffic", () => {
  it("is read, reported when it is wrong, and written back", () => {
    const { diagram, problems } = parse(`a "A" [icon: aws-ecs, handles: 3000/min, scale: 2-8, limit: 1k/s, size: 1 vCPU 2 GB]\nb [sends: 20, scale: 3]\nc [handles: many, scale: 5-2]`);
    expect(diagram.nodes[0].traffic).toEqual({ handles: 50, scale: [2, 8], limit: 1000, size: "1 vCPU 2 GB" });
    expect(diagram.nodes[1].traffic).toEqual({ sends: 20, scale: [3, 3] });
    expect(diagram.nodes[2].traffic).toBeUndefined();
    expect(problems).toHaveLength(2);
    expect(parse(write(diagram)).diagram.nodes[0].traffic).toEqual(diagram.nodes[0].traffic);
  });
});

describe("live traffic", () => {
  it("needs two copies for 100 requests when one takes 50, and goes back to one", () => {
    const p = plan(WEB);
    const busy = run(p, 100, 10);
    expect(busy.parts.api).toMatchObject({ copies: 2, in: 100, out: 100, failed: 0, load: 1 });
    expect(busy.parts.db.in).toBe(100);
    expect(busy.events.map((e) => e.text)).toEqual(expect.arrayContaining(["API is full at 50 a second", "API needs 2 copies, so more are starting", "API: 2 copies running"]));
    expect(run(p, 40, 12, busy).parts.api.copies).toBe(1);
  });
  it("stops at the most copies and turns the rest away", () => {
    const w = run(plan(WEB), 800, 40);
    expect(w.parts.api).toMatchObject({ copies: 10, out: 500, failed: 300, load: 1 });
    expect(Object.values(w.flows).map((f) => f.failing)).toEqual([0, 0.375, 0]);
    expect(totals(plan(WEB), w).failed).toBe(300);
  });
  it("turns away what is over a limit without starting more for it", () => {
    const w = run(plan(`u "Users"\ng "Gateway" [limit: 100/s]\ns "Server" [handles: 50/s, scale: 1-10]\nu -> g -> s`), 400, 20);
    expect(w.parts.g).toMatchObject({ out: 100, failed: 300 });
    expect(w.parts.s).toMatchObject({ copies: 2, failed: 0 });
    expect(w.events.some((e) => e.text === "Gateway lets in 100 a second and turns away 300")).toBe(true);
  });
  it("lets a queue fill, starts workers for it, and is empty in the end", () => {
    const p = plan(`u "Users"\nq "Jobs" [icon: aws-sqs]\nw "Worker" [icon: aws-lambda, handles: 10/s, scale: 1-20]\nu -> q -> w`);
    const early = run(p, 100, 3);
    expect(early.parts.q.waiting).toBeGreaterThan(100);
    expect(early.parts.w.failed).toBe(0);
    const later = run(p, 100, 60, early);
    expect(later.parts.q.waiting).toBe(0);
    expect(later.parts.w.copies).toBeGreaterThanOrEqual(10);
    expect(later.parts.w.out).toBeCloseTo(100);
    // Nothing is lost: what went in came out.
    expect(later.flows[1]).toMatchObject({ answers: false });
    expect(run(p, 0, 60, later).parts.w.copies).toBe(1);
  });
  it("takes from the queue when the arrow says that a worker polls it", () => {
    const w = run(plan(`u "Users"\nq "Queue"\nw "Worker"\nu -> q\nw -> q : polls`), 40, 5);
    expect(w.parts.w.in).toBeCloseTo(40);
    expect(w.flows[1].against).toBe(true);
  });
  it("splits at a load balancer and by percentages, and goes everywhere else in full", () => {
    const w = run(plan(`u "Users"\nlb "Load balancer"\na\nb\nc "Cache"\nd "Database"\nu -> lb\nlb -> a\nlb -> b\na -> c : 80%\na -> d : 20%`), 100, 1);
    expect([w.parts.a.in, w.parts.b.in, w.parts.c.in, w.parts.d.in]).toEqual([50, 50, 40, 10]);
  });
  it("lets a worker share its time between its queues, and turns nothing away that can wait", () => {
    const p = plan(`u "Users"\ngate "Gateway"\nsmall "Codes" [icon: kafka]\nbig "Orders" [icon: kafka]\nbulk "Sale" [icon: kafka]\nw "Worker" [handles: 100/s, scale: 1]\nu -> gate\ngate -> small : 5%\ngate -> big : 65%\ngate -> bulk : 30%\nsmall -> w\nbig -> w\nbulk -> w`);
    let w = newWorld(p);
    for (let i = 0; i < 100; i++) {
      w = advance(p, w, 200, 0.1);
      expect(totals(p, w).failed).toBeCloseTo(0);
    }
    expect(w.parts.w.in).toBeCloseTo(100);
    expect(w.parts.small.waiting).toBe(0);
    expect(w.parts.big.waiting).toBeGreaterThan(w.parts.bulk.waiting);
    expect(totals(p, run(p, 10, 20, w)).waiting).toBe(0);
  });
  it("does not grow without end in a circle, and goes into groups", () => {
    const w = run(plan(`u "Users"\ngroup g "Cluster" {\n  a "Server A" [handles: 500/s]\n  b\n}\nu -> g\na -> b\nb -> a`), 100, 5);
    expect([w.parts.a.in, w.parts.b.in]).toEqual([100, 100]);
  });
  it("works for every template that has a flow", () => {
    let live = 0;
    for (const t of TEMPLATES) {
      const p = planOf(parse(t.source).diagram);
      if (!hasTraffic(p)) continue;
      live++;
      const w = run(p, 300, 20);
      for (const s of Object.values(w.parts)) for (const n of [s.in, s.out, s.failed, s.copies, s.waiting, s.load]) expect(Number.isFinite(n) && n >= 0, t.id).toBe(true);
    }
    expect(live).toBeGreaterThan(10);
  });
});
