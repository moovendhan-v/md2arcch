import type { ELK, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";
import type { Diagram } from "@/domain/dsl/types";
import { clipToDiamond } from "./clip";
import { edgeLabel, groupHeader, nodeSize } from "./size";
import type { Point, Scene } from "./types";

let elk: Promise<ELK> | null = null;
const engine = () => (elk ??= import("elkjs/lib/elk.bundled.js").then((m) => new m.default()));

const PADDING = 24;

/** Layered layout (ELK) with nested groups and right-angled edges. */
export async function layoutGraph(d: Diagram): Promise<Scene> {
  const spacing = {
    "elk.spacing.nodeNode": "28",
    "elk.layered.spacing.nodeNodeBetweenLayers": d.kind === "erd" ? "80" : "44",
    "elk.spacing.edgeNode": "18",
    "elk.spacing.edgeEdge": "14",
  };

  const build = (parent: string | undefined): ElkNode[] => [
    ...d.groups
      .filter((g) => g.parent === parent)
      .map((g) => ({
        id: g.id,
        children: build(g.id),
        width: Math.max(140, groupHeader(g) + 20),
        height: 90,
        layoutOptions: { ...spacing, "elk.padding": "[top=50,left=20,bottom=20,right=20]", "elk.nodeSize.constraints": "MINIMUM_SIZE", "elk.nodeSize.minimum": `(${Math.max(140, groupHeader(g) + 20)}, 90)` },
      })),
    ...d.nodes.filter((n) => n.parent === parent).map((n) => ({ id: n.id, ...nodeSize(n) })),
  ];

  const root: ElkNode = {
    id: "__root",
    children: build(undefined),
    edges: d.edges.map((e, i) => ({
      id: `e${i}`,
      sources: [e.from],
      targets: [e.to],
      labels: edgeLabel(e).width ? [{ text: e.label ?? e.step, width: edgeLabel(e).width, height: edgeLabel(e).height, layoutOptions: { "elk.edgeLabels.inline": String(!!e.step) } }] : [],
    })),
    layoutOptions: {
      ...spacing,
      "elk.algorithm": "layered",
      "elk.direction": d.direction === "down" ? "DOWN" : "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.padding": `[top=${PADDING},left=${PADDING},bottom=${PADDING},right=${PADDING}]`,
    },
  };

  const out = await (await engine()).layout(root);

  const scene: Scene = { width: out.width ?? 0, height: out.height ?? 0, nodes: [], groups: [], edges: [], lifelines: [] };
  const origin = new Map<string, Point>([["__root", { x: 0, y: 0 }]]);
  const walk = (parent: ElkNode, at: Point) => {
    for (const c of parent.children ?? []) {
      const box = { x: at.x + (c.x ?? 0), y: at.y + (c.y ?? 0), width: c.width ?? 0, height: c.height ?? 0 };
      origin.set(c.id, box);
      const group = d.groups.find((g) => g.id === c.id);
      if (group) scene.groups.push({ ...group, ...box });
      else scene.nodes.push({ ...d.nodes.find((n) => n.id === c.id)!, ...box });
      walk(c, box);
    }
  };
  walk(out, { x: 0, y: 0 });

  for (const e of (out.edges ?? []) as (ElkExtendedEdge & { container?: string })[]) {
    // ELK reports edge coordinates relative to the container it assigns the edge to.
    const at = origin.get(e.container ?? "__root") ?? { x: 0, y: 0 };
    const move = (p: Point) => ({ x: p.x + at.x, y: p.y + at.y });
    const s = e.sections?.[0];
    if (!s) continue;
    const label = e.labels?.[0];
    const edge = d.edges[Number(e.id.slice(1))];
    const points = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(move);
    const last = points.length - 1;
    const diamond = (id: string) => scene.nodes.find((n) => n.id === id && n.shape === "diamond" && !n.fields);
    const source = diamond(edge.from);
    const target = diamond(edge.to);
    if (source) points[0] = clipToDiamond(points[0], points[1], source);
    if (target) points[last] = clipToDiamond(points[last], points[last - 1], target);
    scene.edges.push({
      ...edge,
      points,
      labelAt: label ? move({ x: (label.x ?? 0) + (label.width ?? 0) / 2, y: (label.y ?? 0) + (label.height ?? 0) / 2 }) : undefined,
    });
  }
  return scene;
}
