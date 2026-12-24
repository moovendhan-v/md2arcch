import type { Diagram, DiagramNode } from "@/domain/dsl/types";
import { toId, write } from "@/domain/dsl/write";
import { parseBlocks, type Block } from "./hcl";
import { CONNECTORS, CONTAINERS, FOLDED, ICONS, KEPT, NOISE } from "./terraform-catalog";
import type { AnalysisResult, RepoSource } from "./types";

const SKIP = /(^|\/)(node_modules|\.terraform|vendor|fixtures|testdata)\//;
const MAX_FILES = 60;

interface Resource {
  id: string;
  type: string;
  name: string;
  dir: string;
  body: string;
}

/** The text of one argument or nested block inside a block body. */
function argument(body: string, names: string): string {
  return [...body.matchAll(new RegExp(String.raw`^[ \t]*(?:${names})\b[ \t]*(?:=[ \t]*([^\n]+)|\{([\s\S]*?)\})`, "gm"))].map((m) => m[1] ?? m[2]).join(" ");
}

/** Resources and modules of a Terraform repository, with references between them as edges. */
export function terraformToDiagram(files: { path: string; source: string }[], title: string): Diagram {
  const resources = new Map<string, Resource>();
  const dirs = new Set<string>();
  /** IAM policy documents, which are data blocks rather than resources. */
  const policies = new Map<string, string>();
  for (const file of files) {
    const dir = file.path.split("/").slice(0, -1).join("/");
    for (const b of parseBlocks(file.source)) {
      if (b.kind === "data" && b.labels[0] === "aws_iam_policy_document") policies.set(`${dir}|${b.labels[1]}`, b.body);
      const address = addressOf(b);
      if (!address) continue;
      dirs.add(dir);
      const type = b.kind === "module" ? "module" : b.labels[0];
      resources.set(`${dir}|${address}`, { id: "", type, name: b.labels.at(-1)!, dir, body: b.body });
    }
  }
  // Separate directories are separate configurations, so names may repeat between them.
  const many = dirs.size > 1;
  for (const [key, r] of resources) r.id = toId(`${many ? `${r.dir || "root"}.` : ""}${key.split("|")[1]}`);

  /** Everything a piece of configuration mentions, within the same directory. */
  const refs = (text: string, dir: string): Resource[] =>
    [...text.matchAll(/(?<![\w.-])(module\.[\w-]+|[a-z]+_[a-z0-9_]+\.[\w-]+)/g)].map((m) => resources.get(`${dir}|${m[1]}`)).filter((r) => r !== undefined);

  const hidden = (r: Resource) => (NOISE.test(r.type) && !KEPT.test(r.type)) || r.type in CONNECTORS || FOLDED.test(r.type);
  const isContainer = (r: Resource) => CONTAINERS.test(r.type);

  /** What a reference stands for once folded resources are looked through. */
  const expand = (r: Resource, seen = new Set<Resource>()): Resource[] => {
    if (seen.has(r)) return [];
    seen.add(r);
    // A rule is attached to a listener, which belongs to a load balancer.
    if (/_listener$/.test(r.type)) return refs(argument(r.body, "load_balancer_arn"), r.dir);
    return FOLDED.test(r.type) ? refs(r.body, r.dir).flatMap((x) => expand(x, seen)) : [r];
  };
  /** As an edge target, a target group means whatever serves it. */
  const serving = (r: Resource): Resource[] => {
    if (!/_target_group$/.test(r.type)) return expand(r);
    const all = [...resources.values()].filter((x) => x.dir === r.dir);
    const attached = all.filter((x) => /_target_group_attachment$/.test(x.type) && refs(argument(x.body, "target_group_arn"), r.dir).includes(r)).flatMap((x) => refs(argument(x.body, "target_id"), r.dir));
    const registered = all.filter((x) => !hidden(x) && refs(x.body, r.dir).includes(r));
    return [...attached, ...registered];
  };

  /** Containers form a tree: a subnet sits in its VPC, a VPC in its resource group. */
  const depth = (r: Resource, seen = new Set<Resource>()): number => {
    seen.add(r);
    return 1 + Math.max(0, ...refs(r.body, r.dir).filter((x) => isContainer(x) && !seen.has(x)).map((x) => depth(x, seen)));
  };
  const parentOf = (r: Resource): Resource | undefined => {
    const direct = [...new Set(refs(r.body, r.dir).flatMap((x) => (FOLDED.test(x.type) || /_subnet_group$/.test(x.type) ? refs(x.body, x.dir) : [x])))].filter((x) => x !== r && isContainer(x));
    if (!direct.length) return undefined;
    const chain = (c: Resource): Resource[] => {
      const out = [c];
      for (let p = parentOf(c); p && !out.includes(p); p = parentOf(p)) out.push(p);
      return out;
    };
    const deepest = Math.max(...direct.map((c) => depth(c)));
    const candidates = direct.filter((c) => depth(c) === deepest);
    // Spread over several subnets: place it in what they share.
    return candidates.map(chain).reduce((a, b) => a.filter((x) => b.includes(x)))[0];
  };

  const d: Diagram = { kind: "architecture", title, direction: "right", nodes: [], groups: [], edges: [] };
  const groups = new Map<Resource, string>();
  const visible = [...resources.values()].filter((r) => !hidden(r));
  const children = new Map(visible.map((r) => [r, parentOf(r)]));
  // A container with nothing in it is drawn as an ordinary node.
  const used = new Set(children.values());
  for (const r of visible) if (used.has(r)) groups.set(r, r.id);

  if (many) for (const dir of dirs) d.groups.push({ id: toId(`dir.${dir || "root"}`), label: dir || "root" });
  for (const r of visible) {
    const parent = children.get(r);
    const inside = parent ? groups.get(parent) : many ? toId(`dir.${r.dir || "root"}`) : undefined;
    const label = `${r.name} (${r.type.replace(/^(aws|google|azurerm)_/, "").replace(/_/g, " ")})`;
    if (groups.has(r)) d.groups.push({ id: r.id, label, parent: inside });
    else {
      const icon = r.type === "module" ? "terraform" : (ICONS.find(([pattern]) => pattern.test(r.type))?.[1] ?? "terraform");
      d.nodes.push({ id: r.id, label, icon, shape: "box", parent: inside } satisfies DiagramNode);
    }
  }

  const link = (from: Resource, to: Resource, access = false) => {
    if (from === to || hidden(from) || hidden(to)) return;
    // Naming a network or subnet says where something sits, not that it calls it.
    if (isContainer(from) || isContainer(to)) return;
    // One arrow per pair, in whichever direction was found first.
    if (access && d.edges.some((e) => e.from === to.id && e.to === from.id)) return;
    if (!d.edges.some((e) => e.from === from.id && e.to === to.id)) d.edges.push({ from: from.id, to: to.id, label: access ? "access" : undefined, dashed: access, both: false });
  };
  for (const r of resources.values()) {
    const connector = CONNECTORS[r.type];
    if (connector) {
      const [from, to] = connector.map((name) => refs(argument(r.body, name), r.dir));
      // An attachment only describes its target group; `serving` reads it.
      if (!/_target_group_attachment$/.test(r.type)) for (const a of from.flatMap((x) => expand(x))) for (const b of to.flatMap((x) => serving(x))) link(a, b);
    } else if (!hidden(r)) {
      for (const x of refs(r.body, r.dir)) if (!/_target_group$/.test(x.type)) for (const to of expand(x)) link(r, to);
    }
  }
  // Often only IAM says what a function or task uses: follow its role to the policies.
  const all = [...resources.values()];
  const granted = (role: Resource): Resource[] =>
    all
      .filter((p) => p.dir === role.dir && /^aws_iam_(role_policy|role_policy_attachment|policy_attachment)$/.test(p.type) && refs(argument(p.body, "role|roles"), p.dir).includes(role))
      .flatMap((p) => {
        const attached = refs(argument(p.body, "policy_arn"), p.dir).filter((x) => x.type === "aws_iam_policy");
        return [p, ...attached].flatMap((x) => {
          const documents = [...x.body.matchAll(/data\.aws_iam_policy_document\.([\w-]+)/g)].map((m) => policies.get(`${x.dir}|${m[1]}`) ?? "");
          return refs([x.body, ...documents].join("\n"), x.dir);
        });
      });
  for (const r of all) {
    if (hidden(r) && !FOLDED.test(r.type)) continue;
    const roles = refs(r.body, r.dir).filter((x) => x.type === "aws_iam_role");
    // A task definition's role belongs to the services that run it.
    const actors = FOLDED.test(r.type) ? all.filter((s) => !hidden(s) && refs(s.body, s.dir).includes(r)) : [r];
    for (const role of roles) for (const target of granted(role).flatMap((x) => expand(x))) for (const actor of actors) link(actor, target, true);
  }
  return d;
}

function addressOf(b: Block): string | null {
  if (b.kind === "resource" && b.labels.length === 2) return b.labels.join(".");
  if (b.kind === "module" && b.labels.length === 1) return `module.${b.labels[0]}`;
  return null;
}

export async function analyzeTerraform(repo: RepoSource): Promise<AnalysisResult> {
  const files = repo.paths
    .filter((p) => p.endsWith(".tf") && !SKIP.test(p))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    .slice(0, MAX_FILES);
  const d = terraformToDiagram(await Promise.all(files.map(async (path) => ({ path, source: await repo.read(path) }))), `${repo.name} infrastructure`);
  if (!d.nodes.length && !d.groups.length) throw new Error("No Terraform resources or modules found. This analysis reads *.tf files.");
  return { source: write(d), files };
}
