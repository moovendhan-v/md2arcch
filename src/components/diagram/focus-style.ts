import type { Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";

const q = (s: string) => JSON.stringify(s);

/**
 * CSS that marks a node and fades what it is not connected to. It lives outside
 * the exported group, so exports are never dimmed.
 */
export function focusStyle(scene: Scene, palette: Palette, hovered: string | null, selected: string | null): string {
  const css = ["[data-canvas] [data-node], [data-canvas] [data-edge] { transition: opacity 120ms }"];
  const focus = hovered ?? selected;
  if (focus && scene.nodes.some((n) => n.id === focus)) {
    const near = new Set([focus]);
    const edges: number[] = [];
    scene.edges.forEach((e, i) => {
      if (e.from !== focus && e.to !== focus) return;
      near.add(e.from).add(e.to);
      edges.push(i);
    });
    const keepNodes = [...near].map((id) => `:not([data-node=${q(id)}])`).join("");
    const keepEdges = edges.map((i) => `:not([data-edge=${q(String(i))}])`).join("");
    css.push(`[data-canvas] [data-node]${keepNodes}, [data-canvas] [data-edge]${keepEdges} { opacity: 0.22 }`);
    for (const i of edges) css.push(`[data-canvas] path[data-edge=${q(String(i))}] { stroke: ${palette.accent}; stroke-width: 2.2 }`);
  }
  if (selected) css.push(`[data-canvas] [data-node=${q(selected)}] > :first-child { stroke: ${palette.accent}; stroke-width: 2.5 }`);
  return css.join("\n");
}
