import { TILE } from "@/domain/layout/size";
import type { Scene } from "@/domain/layout/types";
import type { Plan, World } from "@/domain/present/traffic";
import { roundedPath } from "@/domain/render/path";

/** Requests, answers, and what is turned away. */
export interface Colors {
  request: string;
  answer: string;
  failed: string;
  busy: string;
}
interface Dot {
  edge: number;
  /** How far it has come, in the units of the drawing. */
  at: number;
  kind: "request" | "answer" | "failed";
}
interface Line {
  length: number;
  /** x, y and the direction across the line, every STEP units. */
  points: Float32Array;
  shape: Path2D;
}

const STEP = 4;
const SPEED = 170;
const MOST = 500;
/** Requests keep to one side of the line and answers to the other, like on a road. */
const LANE = 4.5;
const TAIL = 34;
/** Seconds that a node lights up for something that arrives. */
const RING = 0.7;

function measure(d: string): Line {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  const length = path.getTotalLength();
  const n = Math.max(2, Math.ceil(length / STEP) + 1);
  const points = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const p = path.getPointAtLength(Math.min(length, i * STEP));
    const a = path.getPointAtLength(Math.max(0, i * STEP - 1));
    const b = path.getPointAtLength(Math.min(length, i * STEP + 1));
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    points.set([p.x, p.y, -(b.y - a.y) / l, (b.x - a.x) / l], i * 4);
  }
  return { length, points, shape: new Path2D(d) };
}

/** Dots a second on a line: more for more requests, and never so many that they run together. */
export const density = (rate: number) => (rate <= 0 ? 0 : Math.min(5.5, 0.5 + 0.62 * Math.log2(1 + rate / 8)));

/** Draws what moves and what glows over the diagram. It keeps the dots; everything else it is told. */
export class Glow {
  private lines: Line[];
  private dots: Dot[] = [];
  private due: number[];
  /** How long ago something arrived at a node. */
  private rings = new Map<string, { age: number; failed: boolean }[]>();
  constructor(private scene: Scene) {
    this.lines = scene.edges.map((e) => measure(roundedPath(e.points, 8)));
    this.due = scene.edges.map((_, i) => (i * 0.37) % 1);
  }

  /** `dt` in seconds, already with the chosen speed in it. */
  move(world: World, dt: number) {
    for (const d of this.dots) d.at += dt * SPEED;
    for (const [id, all] of this.rings) this.rings.set(id, all.map((x) => ({ ...x, age: x.age + dt })).filter((x) => x.age < RING));
    const answers: Dot[] = [];
    this.dots = this.dots.filter((d) => {
      if (d.at < this.lines[d.edge].length) return true;
      const flow = world.flows[d.edge];
      if (d.kind === "request" && flow) {
        const failed = Math.random() < flow.failing;
        const e = this.scene.edges[d.edge];
        const node = flow.against ? e.from : e.to;
        const rings = this.rings.get(node) ?? [];
        // One after the other, or a busy node would only flicker.
        if (!rings.length || rings.at(-1)!.age > RING * 0.8) this.rings.set(node, [...rings, { age: 0, failed }]);
        if (failed) answers.push({ edge: d.edge, at: 0, kind: "failed" });
        else if (flow.answers) answers.push({ edge: d.edge, at: 0, kind: "answer" });
      }
      return false;
    });
    this.dots.push(...answers);
    this.lines.forEach((_, i) => {
      const rate = world.flows[i]?.rate ?? 0;
      this.due[i] += density(rate) * dt;
      while (this.due[i] >= 1) {
        this.due[i] -= 1;
        if (this.dots.length < MOST) this.dots.push({ edge: i, at: 0, kind: "request" });
      }
    });
  }

  draw(canvas: HTMLCanvasElement, view: { x: number; y: number; z: number }, world: World, plan: Plan, colors: Colors, beat: number) {
    const g = canvas.getContext("2d");
    if (!g) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(ratio * view.z, 0, 0, ratio * view.z, ratio * view.x, ratio * view.y);
    g.lineJoin = "round";

    // Lines glow with how much goes through them.
    this.lines.forEach((line, i) => {
      const flow = world.flows[i];
      if (!flow || flow.rate < 0.05) return;
      const strength = Math.min(1, 0.35 + Math.log10(1 + flow.rate) / 4.5);
      g.strokeStyle = flow.failing > 0.01 ? colors.failed : colors.request;
      for (const [width, alpha] of [[LANE * 2 + 9, 0.13], [1.6, 0.35]]) {
        g.lineWidth = width;
        g.globalAlpha = alpha * strength;
        g.stroke(line.shape);
      }
    });

    // So does everything that has something to do, and more the busier it is.
    const roles = new Map(plan.parts.map((p) => [p.id, p]));
    for (const n of this.scene.nodes) {
      const s = world.parts[n.id];
      const p = roles.get(n.id);
      if (!s || !p || (s.in < 0.05 && !s.waiting)) continue;
      const hurt = s.failed > 0.1 || (p.role === "queue" && s.full);
      const strength = Math.min(1, 0.4 + s.load * 0.6) * (hurt ? 0.8 + 0.2 * Math.sin(beat * 5) : 1);
      const [x, y, width, height] = n.tile ? [n.x + n.tile.x, n.y + n.tile.y, TILE, TILE] : [n.x, n.y, n.width, n.height];
      g.strokeStyle = hurt ? colors.failed : s.load >= 0.9 ? colors.busy : colors.request;
      for (const [out, line, alpha] of [[9, 10, 0.08], [6, 6, 0.14], [3.5, 2, 0.8]]) {
        g.lineWidth = line;
        g.globalAlpha = alpha * strength;
        g.beginPath();
        g.roundRect(x - out, y - out, width + out * 2, height + out * 2, 9 + out);
        g.stroke();
      }
      for (const { age, failed } of this.rings.get(n.id) ?? []) {
        const t = age / RING;
        const out = 4 + 15 * (1 - (1 - t) ** 2);
        g.strokeStyle = failed ? colors.failed : colors.request;
        g.lineWidth = 2;
        g.globalAlpha = 0.55 * (1 - t);
        g.beginPath();
        g.roundRect(x - out, y - out, width + out * 2, height + out * 2, 9 + out);
        g.stroke();
      }
    }

    for (const d of this.dots) {
      const line = this.lines[d.edge];
      const way = world.flows[d.edge]?.against ? -1 : 1;
      const forward = (d.kind === "request") === (way === 1);
      const place = (at: number) => {
        const where = Math.min(line.points.length / 4 - 1.001, Math.max(0, (forward ? at : line.length - at) / STEP));
        const i = Math.floor(where) * 4;
        const [k, side, p] = [where % 1, forward ? -LANE : LANE, line.points];
        const mix = (o: number) => p[i + o] + (p[i + o + 4] - p[i + o]) * k;
        return [mix(0) + mix(2) * side, mix(1) + mix(3) * side];
      };
      g.strokeStyle = g.fillStyle = colors[d.kind];
      // A tail that thins out shows where it comes from.
      const tail = Math.min(d.at, TAIL);
      const pieces = Math.ceil(tail / STEP);
      let last = place(d.at - tail);
      for (let i = 1; i <= pieces; i++) {
        const next = place(d.at - tail + (tail * i) / pieces);
        g.globalAlpha = 0.75 * (i / pieces) ** 2;
        g.lineWidth = 0.8 + 3.4 * (i / pieces);
        g.beginPath();
        g.moveTo(last[0], last[1]);
        g.lineTo(next[0], next[1]);
        g.stroke();
        last = next;
      }
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(last[0], last[1], 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}
