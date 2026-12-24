import type { Diagram, Field } from "@/domain/dsl/types";
import { write } from "@/domain/dsl/write";
import type { AnalysisResult, RepoSource } from "./types";

/** Prisma models to an entity relationship diagram. */
export function prismaToDiagram(schemas: string[], title: string): Diagram {
  const text = schemas.join("\n").replace(/\/\/.*$/gm, "");
  const models = [...text.matchAll(/^\s*model\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm)];
  const names = new Set(models.map((m) => m[1]));
  const d: Diagram = { kind: "erd", title, direction: "right", nodes: [], groups: [], edges: [] };

  for (const [, model, body] of models) {
    const fields: Field[] = [];
    for (const line of body.split("\n")) {
      const m = /^\s*(\w+)\s+(\w+)(\[\]|\?)?(.*)$/.exec(line);
      if (!m) continue;
      const [, name, type, modifier = "", rest] = m;
      if (names.has(type)) {
        // The side holding the foreign key owns the edge, so each relation is drawn once.
        const fk = /@relation\([^)]*fields:\s*\[([^\]]+)\]/.exec(rest)?.[1];
        if (fk) d.edges.push({ from: model, to: type, label: fk.trim(), dashed: false, both: false });
        continue;
      }
      const flags = [/@id\b/.test(rest) && "pk", /@unique\b/.test(rest) && "unique", modifier === "?" && "null"].filter(Boolean) as string[];
      fields.push({ name, type: modifier === "[]" ? `${type}[]` : type, flags });
    }
    d.nodes.push({ id: model, label: model, shape: "box", fields });
  }
  return d;
}

export async function analyzeErd(repo: RepoSource): Promise<AnalysisResult> {
  const files = repo.paths.filter((p) => p.endsWith(".prisma") && !p.includes("node_modules/")).slice(0, 20);
  const d = prismaToDiagram(await Promise.all(files.map((f) => repo.read(f))), `${repo.name} data model`);
  if (!d.nodes.length) throw new Error("No Prisma models found. ERD analysis reads *.prisma files.");
  return { source: write(d), files };
}
