import { parse as yaml } from "yaml";
import type { Diagram, DiagramNode } from "@/domain/dsl/types";
import { toId, write } from "@/domain/dsl/write";
import { FRAMEWORKS, SERVICES } from "./catalog";
import type { AnalysisResult, RepoSource } from "./types";

const VENDORED = /(^|\/)(node_modules|dist|build|vendor|\.next|fixtures|examples?|templates?)\//;
const COMPOSE = /(^|\/)(docker-)?compose(\.[\w-]+)?\.ya?ml$/;
const MAX_PACKAGES = 20;

const imageIcon = (image: string) =>
  ["postgres", "redis", "mongo", "mysql", "nginx", "kafka", "rabbitmq", "elasticsearch"].find((k) => image.includes(k))?.replace(/^mongo$/, "mongodb");

/** Apps from package.json files, plus the containers declared in docker compose. */
export async function analyzeArchitecture(repo: RepoSource): Promise<AnalysisResult> {
  const usable = repo.paths.filter((p) => !VENDORED.test(p));
  const packages = usable.filter((p) => /(^|\/)package\.json$/.test(p)).sort((a, b) => a.split("/").length - b.split("/").length).slice(0, MAX_PACKAGES);
  const compose = usable.find((p) => COMPOSE.test(p));
  const d: Diagram = { kind: "architecture", title: repo.name, direction: "right", nodes: [], groups: [], edges: [] };
  const files: string[] = [];
  const add = (n: DiagramNode) => void (d.nodes.some((x) => x.id === n.id) || d.nodes.push(n));
  const group = (id: string, label: string) => void (d.groups.some((g) => g.id === id) || d.groups.push({ id, label }));
  const link = (from: string, to: string, label?: string) =>
    void (d.edges.some((e) => e.from === from && e.to === to) || d.edges.push({ from, to, label, dashed: false, both: false }));

  for (const path of packages) {
    let pkg: { name?: string; dependencies?: Record<string, string> };
    try {
      pkg = JSON.parse(await repo.read(path));
    } catch {
      continue;
    }
    const deps = Object.keys(pkg.dependencies ?? {});
    const framework = deps.map((k) => FRAMEWORKS[k]).find(Boolean);
    const services = deps.map((k) => SERVICES[k]).filter(Boolean);
    if (!framework && !services.length) continue;
    files.push(path);
    const dir = path.split("/").slice(0, -1).join("/");
    const name = pkg.name ?? (dir || repo.name);
    const id = toId(`app_${dir || "root"}`);
    group("apps", "Applications");
    add({ id, label: framework ? `${name} (${framework[0]})` : name, icon: framework?.[1] ?? "nodejs", shape: "box", parent: "apps" });
    for (const s of services) {
      group(s.group, s.group === "data" ? "Data" : "External services");
      add({ id: s.id, label: s.label, icon: s.icon, shape: s.group === "data" ? "cylinder" : "box", parent: s.group });
      link(id, s.id);
    }
  }

  if (compose) {
    const doc = (yaml(await repo.read(compose)) ?? {}) as { services?: Record<string, { image?: string; depends_on?: string[] | Record<string, unknown> } | null> };
    const services = Object.entries(doc.services ?? {});
    if (services.length) {
      files.push(compose);
      group("compose", "Docker Compose");
      for (const [name, s] of services) add({ id: toId(`dc_${name}`), label: name, icon: imageIcon(s?.image ?? "") ?? "docker", shape: "box", parent: "compose" });
      for (const [name, s] of services) {
        const needs = Array.isArray(s?.depends_on) ? s.depends_on : Object.keys(s?.depends_on ?? {});
        for (const dep of needs) if (services.some(([n]) => n === dep)) link(toId(`dc_${name}`), toId(`dc_${dep}`));
      }
    }
  }

  if (!d.nodes.length) throw new Error("No package.json dependencies or compose services to draw in this repository.");
  return { source: write(d), files };
}
