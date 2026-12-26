import { renderToStaticMarkup } from "react-dom/server";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { viewBox } from "@/domain/layout/types";
import { parse } from "@/domain/dsl/parse";
import { layout } from "@/domain/layout";
import { PALETTES } from "@/domain/render/palette";

/** A light-theme SVG of the source, independent of what is on screen. */
export async function renderSvg(source: string): Promise<string> {
  const scene = await layout(parse(source).diagram);
  const palette = PALETTES.light;
  return (
    renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" width={scene.width} height={scene.height} viewBox={viewBox(scene)}>
        <rect x={scene.x} y={scene.y} width="100%" height="100%" fill={palette.background} />
        <DiagramScene scene={scene} palette={palette} />
      </svg>,
    ) + "\n"
  );
}
