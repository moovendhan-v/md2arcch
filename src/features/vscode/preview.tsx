import { renderToStaticMarkup } from "react-dom/server";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { parse } from "@/domain/dsl/parse";
import { layout } from "@/domain/layout";
import { viewBox } from "@/domain/layout/types";
import { PALETTES } from "@/domain/render/palette";
import { isDiagram } from "@/domain/workspace/markdown";
import { isDark } from "./theme";

/** Draws the diagrams in the Markdown preview that comes with VS Code. */
const drawings = new Map<string, string>();

async function draw(source: string): Promise<string> {
  const palette = PALETTES[isDark() ? "dark" : "light"];
  const key = `${palette.background} ${source}`;
  const known = drawings.get(key);
  if (known) return known;
  const scene = await layout(parse(source).diagram);
  const svg = renderToStaticMarkup(
    <svg role="img" aria-label="Diagram" viewBox={viewBox(scene)} style={{ display: "block", width: "100%", maxWidth: scene.width * 1.2, height: "auto", margin: "0 auto", background: palette.background, borderRadius: 10 }}>
      <DiagramScene scene={scene} palette={palette} />
    </svg>,
  );
  drawings.set(key, svg);
  if (drawings.size > 60) drawings.delete(drawings.keys().next().value!);
  return svg;
}

async function drawAll() {
  for (const code of document.querySelectorAll("pre > code[class*='language-']")) {
    const language = /language-(\S+)/.exec(code.className)?.[1] ?? "";
    const source = code.textContent ?? "";
    if (!isDiagram(language, source) || !source.trim()) continue;
    try {
      const svg = await draw(source);
      const pre = code.parentElement;
      // It may have been written again meanwhile.
      if (!pre?.isConnected || code.textContent !== source) continue;
      const box = document.createElement("div");
      box.dataset.md2arch = "";
      box.style.margin = "1em 0";
      // The words of a diagram are escaped by React.
      box.innerHTML = svg;
      pre.replaceWith(box);
    } catch {
      // It stays as text.
    }
  }
}

window.addEventListener("vscode.markdown.updateContent", () => void drawAll());
void drawAll();
