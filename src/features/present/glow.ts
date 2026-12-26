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
const LANE = 3.2;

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
export const density = (rate: number) => (rate <= 0 ? 0 : Math.min(11, 0.7 + 1.25 * Math.log2(1 + rate / 8)));

/** Draws what moves and what glows over the diagram. It keeps the dots; everything else it is told. */
export class Glow {
  private lines: Line[];
  private dots: Dot[] = [];
  private due: number[];
  constructor(private scene: Scene) {
    this.lines = scene.edges.map((e) => measure(roundedPath(e.points, 8)));
    this.due = scene.edges.map((_, i) => (i * 0.37) % 1);
  }

  /** `dt` in seconds, already with the chosen speed in it. */
  move(world: World, dt: number) {
    for (const d of this.dots) d.at += dt * SPEED;
    const answers: Dot[] = [];
    this.dots = this.dots.filter((d) => {
      if (d.at < this.lines[d.edge].length) return true;
      const flow = world.flows[d.edge];
      if (d.kind === "request" && flow) {
        if (Math.random() < flow.failing) answers.push({ edge: d.edge, at: 0, kind: "failed" });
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
    g.lineCap = g.lineJoin = "round";

    // Lines glow with how much goes through them.
    this.lines.forEach((line, i) => {
      const flow = world.flows[i];
      if (!flow || flow.rate < 0.05) return;
      const strength = Math.min(1, 0.35 + Math.log10(1 + flow.rate) / 4.5);
      g.strokeStyle = flow.failing > 0.01 ? colors.failed : colors.request;
      for (const [width, alpha] of [[14, 0.07], [8, 0.12], [2.4, 0.6]]) {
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
      for (const [out, line, alpha] of [[8, 9, 0.1], [5, 6, 0.16], [3, 2, 0.75]]) {
        g.lineWidth = line;
        g.globalAlpha = alpha * strength;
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
        const i = Math.min(line.points.length / 4 - 1, Math.max(0, Math.round((forward ? at : line.length - at) / STEP))) * 4;
        const side = forward ? -LANE : LANE;
        return [line.points[i] + line.points[i + 2] * side, line.points[i + 1] + line.points[i + 3] * side];
      };
      g.fillStyle = colors[d.kind];
      // A short tail shows where it comes from.
      for (const [behind, r, alpha] of [[0, 9, 0.16], [14, 1.6, 0.25], [9, 2.2, 0.4], [4.5, 2.7, 0.65], [0, 3.4, 1]]) {
        if (d.at < behind) continue;
        const [x, y] = place(d.at - behind);
        g.globalAlpha = alpha;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}
