import { parse as yaml } from "yaml";
import type { Diagram } from "@/domain/dsl/types";
import { toId, write } from "@/domain/dsl/write";
import type { AnalysisResult, RepoSource } from "./types";

interface Workflow {
  name?: string;
  on?: string | string[] | Record<string, unknown>;
  jobs?: Record<string, { name?: string; needs?: string | string[] } | null>;
}

/** GitHub Actions workflows to a flowchart of triggers and jobs. */
export async function analyzePipeline(repo: RepoSource): Promise<AnalysisResult> {
  const files = repo.paths.filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)).slice(0, 15);
  const d: Diagram = { kind: "flowchart", title: `${repo.name} CI/CD`, direction: "right", nodes: [], groups: [], edges: [] };

  for (const [i, path] of files.entries()) {
    const wf = (yaml(await repo.read(path)) ?? {}) as Workflow;
    const jobs = Object.entries(wf.jobs ?? {});
    if (!jobs.length) continue;
    const gid = `wf${i}`;
    const jobId = (job: string) => `${gid}_${toId(job)}`;
    const on = typeof wf.on === "string" ? [wf.on] : Array.isArray(wf.on) ? wf.on : Object.keys(wf.on ?? {});
    d.groups.push({ id: gid, label: wf.name ?? path.split("/").pop()! });
    d.nodes.push({ id: `${gid}_on`, label: on.join(", ") || "trigger", shape: "pill", icon: "github", parent: gid });
    for (const [key, job] of jobs) {
      d.nodes.push({ id: jobId(key), label: job?.name?.includes("${{") ? key : (job?.name ?? key), shape: "box", parent: gid });
      const needs = [job?.needs ?? []].flat();
      for (const from of needs.length ? needs.map(jobId) : [`${gid}_on`]) d.edges.push({ from, to: jobId(key), dashed: false, both: false });
    }
  }

  if (!d.nodes.length) throw new Error("No GitHub Actions workflows with jobs found.");
  return { source: write(d), files };
}
