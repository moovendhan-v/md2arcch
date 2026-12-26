import type { Diagram, DiagramNode, Traffic } from "@/domain/dsl/types";

/**
 * Requests going through a diagram, as rates per second and not one by one. The rules are few, so that a drawing can be
 * understood and checked by hand: 100 requests a second need two copies of what handles 50.
 */

/** What something does with a request. */
export type Role = "source" | "balancer" | "queue" | "service" | "other";

export interface Settings {
  /** Requests a second for one copy; Infinity where nothing is known. */
  handles: number;
  min: number;
  max: number;
  /** Requests a second it lets in. */
  limit: number;
}
export interface Part extends Settings {
  id: string;
  label: string;
  role: Role;
  size?: string;
  /** Written in the diagram, or shown because it can grow. */
  shown: boolean;
}
/** A connection in the direction in which requests go. */
interface Way {
  edge: number;
  from: string;
  to: string;
  /** The drawn line points the other way, as when a worker polls a queue. */
  against: boolean;
  /** Closes a circle: it is shown, and adds nothing to what arrives. */
  back: boolean;
  share?: number;
}
export interface Plan {
  parts: Part[];
  ways: Way[];
}

export interface PartState {
  in: number;
  out: number;
  /** Turned away, a second. */
  failed: number;
  copies: number;
  /** Seconds until each new copy is ready. */
  starting: number[];
  /** In a queue. */
  waiting: number;
  /** 0 to 1, of all copies. */
  load: number;
  /** Seconds since something was started or stopped, and since there was more than is needed. */
  since: number;
  idle: number;
  full: boolean;
}
export interface Flow {
  /** Requests a second on the line. */
  rate: number;
  /** The part of them that is turned away, 0 to 1. */
  failing: number;
  /** An answer comes back. Not from a queue. */
  answers: boolean;
  against: boolean;
}
export interface Event {
  id: number;
  at: number;
  kind: "up" | "down" | "bad" | "good";
  text: string;
}
export interface World {
  time: number;
  parts: Record<string, PartState>;
  /** By the number of the connection in the diagram. */
  flows: Record<number, Flow>;
  events: Event[];
}

/** How long a new copy takes to start, in seconds. */
export const START = 2.5;
const PAUSE = 0.7;
const CALM = 4;
/** What is waiting should be gone in this many seconds. */
const CATCH_UP = 10;
const DEFAULT: Settings = { handles: 50, min: 1, max: 10, limit: Infinity };

const words = (n: DiagramNode) => `${n.icon ?? ""} ${n.label} ${n.id}`.toLowerCase().replace(/[^a-z0-9]+/g, " ");
const BALANCER = /\bload balanc|\b[ane]lb\b/;
const QUEUE = /\b(sqs|queues?|kafka|msk|rabbitmq|kinesis|service bus|event hubs?|pub ?sub)\b/;
const SERVICE = /\b(ecs|fargate|ec2|lambda|servers?|workers?|app runner|cloud run|functions?|pods?|deployment|containers?|virtual machines?|consumers?|compute|microservices?)\b/;
const POLLS = /\b(polls?|receives?|consumes?|reads?|pulls?)\b/i;

function roleOf(n: DiagramNode, t: Traffic): Role {
  const icon = ` ${(n.icon ?? "").replace(/[^a-z0-9]+/gi, " ")} `;
  if (BALANCER.test(words(n))) return "balancer";
  // "Queue worker" is a worker: what the icon says counts more than the name.
  if (QUEUE.test(icon) || (QUEUE.test(words(n)) && !SERVICE.test(words(n)))) return "queue";
  if (t.handles || t.scale || SERVICE.test(words(n))) return "service";
  return "other";
}

/** What can go through a diagram, and where. */
export function planOf(diagram: Diagram): Plan {
  if (diagram.kind !== "architecture" && diagram.kind !== "flowchart") return { parts: [], ways: [] };
  const groups = new Set(diagram.groups.map((g) => g.id));
  const parts = new Map<string, Part>();
  for (const n of diagram.nodes) {
    const t = n.traffic ?? {};
    const role = roleOf(n, t);
    const grows = role === "service";
    const [min, max] = t.scale ?? (grows && !t.handles ? [DEFAULT.min, DEFAULT.max] : [1, 1]);
    parts.set(n.id, { id: n.id, label: n.label, role, size: t.size, handles: t.handles ?? (grows ? DEFAULT.handles : Infinity), min, max, limit: t.limit ?? Infinity, shown: grows || role === "queue" || !!t.limit });
  }
  for (const g of diagram.groups) parts.set(g.id, { id: g.id, label: g.label, role: "other", handles: Infinity, min: 1, max: 1, limit: Infinity, shown: false });

  const ways: Way[] = diagram.edges.flatMap((e, edge) => {
    const [a, b] = [parts.get(e.from), parts.get(e.to)];
    if (!a || !b || e.from === e.to) return [];
    const against = b.role === "queue" && a.role === "service" && POLLS.test(e.label ?? "");
    const share = /(\d{1,3})\s*%/.exec(e.label ?? "")?.[1];
    return [{ edge, from: against ? e.to : e.from, to: against ? e.from : e.to, against, back: false, ...(share && { share: Math.min(100, Number(share)) / 100 }) }];
  });
  // What reaches a group reaches what is first in it, and an arrow from a group takes along what goes through it.
  for (const g of groups) {
    if (!ways.some((w) => w.to === g)) continue;
    const inside = diagram.nodes.filter((n) => n.parent === g);
    const first = inside.filter((n) => !ways.some((w) => w.to === n.id));
    for (const n of first.length ? first : inside.slice(0, 1)) ways.push({ edge: -1, from: g, to: n.id, against: false, back: false });
  }

  // From where requests start, along the arrows. What leads back to something on the way there closes a circle.
  const open = new Set<string>();
  const done = new Set<string>();
  const order: string[] = [];
  const visit = (id: string) => {
    open.add(id);
    for (const w of ways) {
      if (w.from !== id) continue;
      if (open.has(w.to)) w.back = true;
      else if (!done.has(w.to)) visit(w.to);
    }
    open.delete(id);
    done.add(id);
    order.push(id);
  };
  const starts = [...parts.keys()].filter((id) => ways.some((w) => w.from === id) && !ways.some((w) => w.to === id));
  // Users and other clients start everything; what else has no arrow to it only does so if there are none.
  const senders = starts.filter((id) => diagram.nodes.find((n) => n.id === id)?.traffic?.sends || /\b(users?|clients?|customers?|browsers?|mobile|phones?|visitors?|shoppers?|devices?|internet)\b/.test(words(diagram.nodes.find((n) => n.id === id) ?? { id, label: "", shape: "box" })));
  for (const id of senders.length ? senders : starts.length ? starts : ways.length ? [ways[0].from] : []) {
    parts.get(id)!.role = "source";
    parts.get(id)!.shown = false;
    visit(id);
  }
  for (const id of parts.keys()) if (!done.has(id)) visit(id);
  return { parts: order.reverse().map((id) => parts.get(id)!), ways };
}

export const hasTraffic = (plan: Plan) => plan.ways.some((w) => w.edge >= 0) && plan.parts.some((p) => p.role === "source");
/** How much the diagram says is sent, or a number that already needs a second copy. */
export const usualRate = (diagram: Diagram) => diagram.nodes.reduce((sum, n) => sum + (n.traffic?.sends ?? 0), 0) || 100;

export const newWorld = (plan: Plan): World => ({
  time: 0,
  parts: Object.fromEntries(plan.parts.map((p) => [p.id, { in: 0, out: 0, failed: 0, copies: p.min, starting: [], waiting: 0, load: 0, since: 9, idle: 0, full: false }])),
  flows: {},
  events: [],
});

const round = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("en-US");
const count = (n: number) => `${n} ${n === 1 ? "copy" : "copies"}`;

/** What one queue gets of a reader that has others too: who asks for little gets it all, and the rest is split evenly. */
function shareOf(takes: number, mine: number, others: number[]) {
  let left = takes;
  let n = others.length + 1;
  for (const asks of [mine, ...others].sort((a, b) => a - b)) {
    if (asks > left / n) break;
    left -= asks;
    n--;
  }
  const even = n ? left / n : Infinity;
  return Math.max(n ? even : 0, takes - others.reduce((sum, asks) => sum + Math.min(asks, even), 0));
}

/** What happens in the next `dt` seconds when `rate` requests are sent each second. */
export function advance(plan: Plan, was: World, rate: number, dt: number): World {
  const time = was.time + dt;
  const events: Event[] = [];
  const tell = (kind: Event["kind"], text: string) => events.push({ id: (was.events.at(-1)?.id ?? 0) + events.length + 1, at: time, kind, text });
  const arriving = new Map<string, number>();
  /** What came into the queues in front of something, for how much it should grow. */
  const wanted = new Map<string, number>();
  const flows: World["flows"] = {};
  const parts: World["parts"] = {};
  const sources = plan.parts.filter((p) => p.role === "source").length;

  for (const p of plan.parts) {
    const old = was.parts[p.id];
    const s: PartState = { ...old, starting: old.starting.map((t) => t - dt), since: old.since + dt };
    parts[p.id] = s;
    const ready = s.starting.filter((t) => t <= 0).length;
    if (ready) {
      s.starting = s.starting.filter((t) => t > 0);
      s.copies += ready;
      // One message for a whole row of them.
      if (!s.starting.length) tell("up", `${p.label}: ${count(s.copies)} running`);
    }
    // The settings can be changed while it runs.
    s.copies = Math.min(p.max, Math.max(p.min, s.copies));
    s.starting = s.starting.slice(0, p.max - s.copies);

    s.in = p.role === "source" ? rate / sources : (arriving.get(p.id) ?? 0);
    const ways = plan.ways.filter((w) => w.from === p.id);
    const capacity = s.copies * p.handles;

    if (p.role === "queue") {
      const readers = ways.filter((w) => !w.back);
      const can = readers.map((w) => {
        const r = plan.parts.find((x) => x.id === w.to)!;
        const takes = Math.min(r.limit, was.parts[w.to].copies * r.handles);
        const others = plan.ways.filter((o) => o.to === w.to && o.from !== p.id && !o.back && plan.parts.find((x) => x.id === o.from)?.role === "queue");
        if (!others.length || takes === Infinity) return takes;
        const asked = others.map((o) => was.parts[o.from].in + was.parts[o.from].waiting / dt);
        return Math.max(0, Math.min(shareOf(takes, s.in + s.waiting / dt, asked), takes - (arriving.get(w.to) ?? 0)));
      });
      // Nobody reads it in the drawing: it is only passed.
      const all = readers.length ? can.reduce((a, b) => a + b, 0) : Infinity;
      const there = s.waiting + s.in * dt;
      s.out = Math.min(all, there / dt);
      s.waiting = Math.max(0, there - s.out * dt);
      if (s.waiting < 0.5) s.waiting = 0;
      s.failed = 0;
      s.load = Number.isFinite(all) ? Math.min(1, s.waiting / Math.max(1, all * CATCH_UP)) : 0;
      readers.forEach((w, i) => {
        const part = all === Infinity ? 1 / readers.length : all ? can[i] / all : 0;
        arriving.set(w.to, (arriving.get(w.to) ?? 0) + s.out * part);
        wanted.set(w.to, (wanted.get(w.to) ?? 0) + (s.in + s.waiting / CATCH_UP - s.out) * part);
        flows[w.edge] = { rate: s.out * part, failing: 0, answers: false, against: w.against };
      });
      const full = old.full ? s.waiting > 0 : s.load > 0.3;
      if (full && !old.full) tell("bad", `${p.label} is filling up: ${round(s.waiting)} waiting`);
      if (!full && old.full) tell("good", `${p.label} is empty again`);
      s.full = full;
    } else {
      const let_ = Math.min(s.in, p.limit);
      s.out = Math.min(let_, capacity);
      s.failed = s.in - s.out;
      s.load = Number.isFinite(capacity) && capacity > 0 ? Math.min(1, let_ / capacity) : 0;
      // A hair over is no problem worth a message.
      const full = s.failed > s.in * 0.01 && s.failed > 0.1;
      if (full && !old.full) tell("bad", s.in > p.limit ? `${p.label} lets in ${round(p.limit)} a second and turns away ${round(s.in - p.limit)}` : `${p.label} is full at ${round(capacity)} a second`);
      if (!full && old.full) tell("good", `${p.label} keeps up again`);
      s.full = full;

      const forward = ways.filter((w) => !w.back);
      const fixed = forward.reduce((sum, w) => sum + (w.share ?? 0), 0);
      const free = forward.filter((w) => w.share === undefined).length;
      for (const w of ways) {
        const part = w.share ?? (p.role === "balancer" && !w.back ? Math.max(0, 1 - fixed) / free : 1);
        if (!w.back) arriving.set(w.to, (arriving.get(w.to) ?? 0) + s.out * part);
        if (w.edge >= 0) flows[w.edge] = { rate: s.out * part, failing: 0, answers: plan.parts.find((x) => x.id === w.to)?.role !== "queue", against: w.against };
      }
    }

    if (p.max > p.min || s.copies + s.starting.length < p.min) {
      const need = Math.min(p.limit, s.in + Math.max(0, wanted.get(p.id) ?? 0));
      const target = Math.min(p.max, Math.max(p.min, Math.ceil(need / p.handles - 0.001)));
      const now = s.copies + s.starting.length;
      s.idle = target < now ? s.idle + dt : 0;
      if (target > now && s.since >= PAUSE) {
        const more = Math.max(1, Math.ceil((target - now) / 4));
        s.starting = [...s.starting, ...Array.from({ length: more }, () => START)];
        s.since = 0;
        if (now === s.copies) tell("up", `${p.label} needs ${count(target)}, so more are starting`);
      } else if (s.idle >= CALM && s.since >= PAUSE) {
        const less = Math.max(1, Math.ceil((now - target) / 4));
        const cancelled = Math.min(less, s.starting.length);
        s.starting = s.starting.slice(0, s.starting.length - cancelled);
        s.copies -= less - cancelled;
        s.since = 0;
        if (less > cancelled && s.copies === target) tell("down", `${p.label} needs less, so it went down to ${count(target)}`);
      }
    }
  }
  // Only now is it known who turned what away.
  for (const w of plan.ways) {
    const to = parts[w.to];
    if (flows[w.edge] && !w.back && to.in > 0) flows[w.edge].failing = to.failed / to.in;
  }
  return { time, parts, flows, events: events.length ? [...was.events, ...events].slice(-40) : was.events };
}

/** Of the whole: what is answered, turned away and waiting. */
export function totals(plan: Plan, world: World) {
  let failed = 0;
  let waiting = 0;
  for (const p of plan.parts) {
    failed += world.parts[p.id].failed;
    waiting += world.parts[p.id].waiting;
  }
  return { failed, waiting };
}
