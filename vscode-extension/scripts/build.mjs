/** Builds dist/ from the sources of the website: the extension, its side panel, and the drawings in the Markdown preview. */
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const here = path.join(import.meta.dirname, "..");
const root = path.join(here, "..");
const dist = path.join(here, "dist");
await rm(dist, { recursive: true, force: true });

const shared = { bundle: true, minify: true, legalComments: "none", logLevel: "warning", alias: { "@": path.join(root, "src") }, define: { "process.env.NODE_ENV": '"production"' } };
const web = { ...shared, platform: "browser", target: "chrome120", format: "iife", jsx: "automatic" };
/** The extension needs the names of the cloud icons, not the drawings. */
const namesOnly = {
  name: "icon-names-only",
  setup(b) {
    b.onLoad({ filter: /cloud-icons\.generated\.json$/ }, async ({ path: file }) => ({
      loader: "json",
      contents: JSON.stringify(Object.fromEntries(Object.keys(JSON.parse(await readFile(file, "utf8"))).map((name) => [name, {}]))),
    }));
  },
};
const styles = async () => {
  const from = path.join(here, "src/panel.css");
  const { css } = await postcss([tailwind({ base: root, optimize: { minify: true } })]).process(await readFile(from, "utf8"), { from });
  await writeFile(path.join(dist, "panel.css"), css);
};

await Promise.all([
  build({ ...shared, entryPoints: [path.join(here, "src/extension.ts")], outfile: path.join(dist, "extension.js"), platform: "node", target: "node20", format: "cjs", external: ["vscode"], plugins: [namesOnly] }),
  build({ ...web, entryPoints: [path.join(root, "src/features/vscode/main.tsx")], outfile: path.join(dist, "panel.js") }),
  build({ ...web, entryPoints: [path.join(root, "src/features/vscode/preview.tsx")], outfile: path.join(dist, "preview.js") }),
]);
await styles();
