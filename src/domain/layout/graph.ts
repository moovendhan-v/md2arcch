import type { ELK, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";
import type { Diagram, DiagramNode } from "@/domain/dsl/types";
import { clipToDiamond } from "./clip";
import { edgeLabel, groupHeader, isCard, nodeSize, textBlock, TILE } from "./size";
import type { Point, Scene, SceneNode } from "./types";

let elk: Promise<ELK> | null = null;
const engine = () => (elk ??= import("elkjs/lib/elk.bundled.js").then((m) => new m.default()));

const PADDING = 24;
/** Between a tile and its text. */
const GAP = 10;

/** Layered layout (ELK) with nested groups and right-angled edges. */
export async function layoutGraph(d: Diagram): Promise<Scene> {
  const spacing = {
    "elk.spacing.nodeNode": d.kind === "architecture" ? "34" : "28",
    "elk.layered.spacing.nodeNodeBetweenLayers": d.kind === "erd" ? "80" : d.kind === "architecture" ? "52" : "44",
    "elk.spacing.edgeNode": "18",
    "elk.spacing.edgeEdge": "14",
    // A service stands in the middle of what it leads to.
    ...(d.kind === "architecture" && { "elk.layered.nodePlacement.favorStraightEdges": "false", "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED" }),
  };

  const tiles = d.nodes.filter((n) => isCard(n, d.kind));
  /** Where the flow ends, or runs downwards, the text stands beside the tile, out of the way of the arrows. */
  const cards = new Map(tiles.map((n) => [n.id, { text: textBlock(n), side: d.direction === "down" || !d.edges.some((e) => e.from === n.id) }]));
  const port = (id: string, side: string, x: number, y: number) => ({ id, x, y, width: 0, height: 0, layoutOptions: { "elk.port.side": side } });
  const child = (n: DiagramNode): ElkNode => {
    const card = cards.get(n.id);
    if (!card) return { id: n.id, ...nodeSize(n) };
    const { width, height } = card.text;
    return {
      id: n.id,
      width: TILE,
      height: TILE,
      labels: [{ text: n.label, width: card.side ? width + GAP : width, height: card.side ? height : height + GAP }],
      // One point where everything arrives and one where everything leaves, in the middle of the tile.
      ports: d.direction === "down" ? [port(`${n.id}:in`, "NORTH", TILE / 2, 0), port(`${n.id}:out`, "SOUTH", TILE / 2, TILE)] : [port(`${n.id}:in`, "WEST", 0, TILE / 2), port(`${n.id}:out`, "EAST", TILE, TILE / 2)],
      layoutOptions: { "elk.portConstraints": "FIXED_POS", "elk.nodeLabels.placement": card.side ? "[H_RIGHT, V_CENTER, OUTSIDE]" : "[H_CENTER, V_BOTTOM, OUTSIDE]", "elk.nodeSize.constraints": "" },
    };
  };

  const build = (parent: string | undefined): ElkNode[] => [
    ...d.groups
      .filter((g) => g.parent === parent)
      .map((g) => ({
        id: g.id,
        children: build(g.id),
        width: Math.max(140, groupHeader(g) + 20),
        height: 90,
        layoutOptions: { ...spacing, "elk.padding": "[top=52,left=24,bottom=24,right=24]", "elk.nodeSize.constraints": "MINIMUM_SIZE", "elk.nodeSize.minimum": `(${Math.max(140, groupHeader(g) + 20)}, 90)` },
      })),
    ...d.nodes.filter((n) => n.parent === parent).map(child),
  ];

  const root: ElkNode = {
    id: "__root",
    children: build(undefined),
    edges: d.edges.map((e, i) => ({
      id: `e${i}`,
      sources: [cards.has(e.from) ? `${e.from}:out` : e.from],
      targets: [cards.has(e.to) ? `${e.to}:in` : e.to],
      labels: edgeLabel(e).width ? [{ text: e.label ?? e.step, width: edgeLabel(e).width, height: edgeLabel(e).height, layoutOptions: { "elk.edgeLabels.inline": String(!!e.step) } }] : [],
    })),
    layoutOptions: {
      ...spacing,
      "elk.algorithm": "layered",
      "elk.direction": d.direction === "down" ? "DOWN" : "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      // What leaves a service leaves it as one line, and what arrives does too.
      ...(d.kind === "architecture" && { "elk.layered.mergeEdges": "true" }),
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.padding": `[top=${PADDING},left=${PADDING},bottom=${PADDING},right=${PADDING}]`,
    },
  };

  const out = await (await engine()).layout(root);

  const scene: Scene = { x: 0, y: 0, width: out.width ?? 0, height: out.height ?? 0, nodes: [], groups: [], edges: [], lifelines: [] };
  const origin = new Map<string, Point>([["__root", { x: 0, y: 0 }]]);
  const walk = (parent: ElkNode, at: Point) => {
    for (const c of parent.children ?? []) {
      const box = { x: at.x + (c.x ?? 0), y: at.y + (c.y ?? 0), width: c.width ?? 0, height: c.height ?? 0 };
      origin.set(c.id, box);
      const group = d.groups.find((g) => g.id === c.id);
      if (group) scene.groups.push({ ...group, ...box });
      else {
        const node = d.nodes.find((n) => n.id === c.id)!;
        const card = cards.get(c.id);
        if (!card) scene.nodes.push({ ...node, ...box });
        else {
          const { text, side } = card;
          const width = side ? TILE + GAP + text.width : Math.max(TILE, text.width);
          const height = side ? Math.max(TILE, text.height) : TILE + GAP + text.height;
          const tile = { x: side ? 0 : (width - TILE) / 2, y: side ? (height - TILE) / 2 : 0, side };
          scene.nodes.push({ ...node, x: box.x - tile.x, y: box.y - tile.y, width, height, tile });
        }
      }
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
  inOrder(scene);
  // The text of a tile can reach further out than the layout counts on.
  const right = Math.max(...scene.nodes.map((n) => n.x + n.width), 0);
  const bottom = Math.max(...scene.nodes.map((n) => n.y + n.height), 0);
  const left = Math.min(...scene.nodes.map((n) => n.x), PADDING);
  scene.width = Math.max(scene.width, right + PADDING);
  scene.height = Math.max(scene.height, bottom + PADDING);
  return left < PADDING ? shift(scene, PADDING - left) : scene;
}

function shift(s: Scene, by: number): Scene {
  const move = <T extends { x: number }>(p: T): T => ({ ...p, x: p.x + by });
  return { ...s, width: s.width + by, nodes: s.nodes.map(move), groups: s.groups.map(move), edges: s.edges.map((e) => ({ ...e, points: e.points.map(move), labelAt: e.labelAt && move(e.labelAt) })) };
}

/** End points that hang on the same service take their places in the order of the text. */
function inOrder(s: Scene) {
  const fans = new Map<string, { node: SceneNode; edge: Scene["edges"][number] }[]>();
  for (const node of s.nodes) {
    const own = s.edges.filter((e) => e.from === node.id || e.to === node.id);
    if (!node.tile?.side || own.length !== 1 || own[0].to !== node.id) continue;
    const key = JSON.stringify([own[0].from, node.parent, node.x, node.height]);
    fans.set(key, [...(fans.get(key) ?? []), { node, edge: own[0] }]);
  }
  for (const fan of fans.values()) {
    const places = fan.map(({ node, edge }) => ({ y: node.y, points: edge.points, labelAt: edge.labelAt })).sort((a, b) => a.y - b.y);
    fan.sort((a, b) => s.edges.indexOf(a.edge) - s.edges.indexOf(b.edge)).forEach(({ node, edge }, i) => {
      node.y = places[i].y;
      edge.points = places[i].points;
      if (edge.labelAt) edge.labelAt = places[i].labelAt ?? edge.labelAt;
    });
  }
}
