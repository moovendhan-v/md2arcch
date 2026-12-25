import { chmod, readFile } from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";

/** Bundles the package into one file, so that installing it brings nothing else along. */
const here = import.meta.dirname;
const { version } = JSON.parse(await readFile(path.join(here, "package.json"), "utf8"));
const outfile = path.join(here, "dist/cli.js");

await build({
  entryPoints: [path.join(here, "src/cli.ts")],
  outfile,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  minifySyntax: true,
  minifyWhitespace: true,
  legalComments: "eof",
  alias: { "@": path.join(here, "../../src") },
  define: { __VERSION__: JSON.stringify(version), "process.env.NODE_ENV": '"production"' },
  banner: { js: '#!/usr/bin/env node\nimport { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  plugins: [
    {
      name: "icon-names-only",
      setup(b) {
        // Agents need the names of the cloud icons, not the drawings.
        b.onLoad({ filter: /cloud-icons\.generated\.json$/ }, async ({ path: file }) => ({
          loader: "json",
          contents: JSON.stringify(Object.fromEntries(Object.keys(JSON.parse(await readFile(file, "utf8"))).map((name) => [name, {}]))),
        }));
      },
    },
  ],
});
await chmod(outfile, 0o755);
