import type { Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import type { Selection } from "./selection";

const q = (s: string) => JSON.stringify(s);

/**
 * CSS that marks what is selected and fades what the hovered node is not connected to.
 * It lives outside the exported group, so exports never carry it.
 */
export function focusStyle(scene: Scene, palette: Palette, hovered: string | null, selected: Selection | null): string {
  const css = ["[data-canvas] :is([data-node], [data-edge]) { transition: opacity 160ms }"];
  const edgesOf = (id: string) => scene.edges.flatMap((e, i) => (e.from === id || e.to === id ? [i] : []));
  const mark = (i: number) => {
    const start = scene.edges[i]?.both ? "; marker-start: url(#arrow-accent)" : "";
    css.push(`[data-canvas] path[data-edge="${i}"] { stroke: ${palette.accent}; stroke-width: 2.2; marker-end: url(#arrow-accent)${start} }`);
  };

  if (hovered) {
    const edges = edgesOf(hovered);
    if (edges.length) {
      const near = new Set([hovered, ...edges.flatMap((i) => [scene.edges[i].from, scene.edges[i].to])]);
      const others = [...near].map((id) => `:not([data-node=${q(id)}])`).join("");
      // After a moment, so that crossing the diagram does not make it flicker.
      css.push(`[data-canvas] :is([data-node]${others}, [data-edge]${edges.map((i) => `:not([data-edge="${i}"])`).join("")}) { opacity: 0.28; transition-delay: 180ms }`);
      edges.forEach(mark);
    }
  }
  if (selected?.kind === "edge") mark(selected.index);
  else if (selected?.kind === "many") {
    for (const id of selected.ids) css.push(`[data-canvas] [data-node=${q(id)}] > [data-outline] { stroke: ${palette.accent}; stroke-width: 2.5 }`);
  } else if (selected) {
    if (selected.kind === "node") edgesOf(selected.id).forEach(mark);
    css.push(`[data-canvas] [data-${selected.kind}=${q(selected.id)}] > [data-outline] { stroke: ${palette.accent}; stroke-width: 2.5; stroke-opacity: 1 }`);
  }
  return css.join("\n");
}
