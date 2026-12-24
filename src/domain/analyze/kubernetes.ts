import { parseAllDocuments } from "yaml";
import type { Diagram } from "@/domain/dsl/types";
import { toId, write } from "@/domain/dsl/write";
import type { AnalysisResult, RepoSource } from "./types";

const SKIP = /(^|\/)(node_modules|vendor|\.github|fixtures|testdata)\/|(^|\/)(docker-)?compose[\w.-]*\.ya?ml$/;
const MANIFEST_DIR = /(^|\/)(k8s|kubernetes|kube|manifests|deploy|deployment|deployments)\//i;
const MAX_FILES = 60;

const ICONS: Record<string, string> = {
  Deployment: "k8s-deployment", StatefulSet: "k8s-statefulset", DaemonSet: "k8s-daemonset", Job: "k8s-job", CronJob: "k8s-cronjob",
  Pod: "k8s-pod", Service: "k8s-service", Ingress: "k8s-ingress", ConfigMap: "k8s-configmap", Secret: "k8s-secret",
  PersistentVolumeClaim: "k8s-pvc", HorizontalPodAutoscaler: "k8s-hpa",
};

interface Manifest {
  kind?: string;
  metadata?: { name?: string; namespace?: string; labels?: Record<string, string> };
  spec?: Record<string, unknown>;
}

/** Every object anywhere below a value, so references are found at any depth. */
function* objects(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) for (const v of value) yield* objects(v);
  else if (value && typeof value === "object") {
    yield value as Record<string, unknown>;
    for (const v of Object.values(value)) yield* objects(v);
  }
}

const get = (value: unknown, ...keys: string[]): unknown => keys.reduce((v, k) => (v as Record<string, unknown> | undefined)?.[k], value);

export function kubernetesToDiagram(manifests: Manifest[], title: string): Diagram {
  const d: Diagram = { kind: "architecture", title, direction: "right", nodes: [], groups: [], edges: [] };
  const known = manifests.filter((m) => m && typeof m.kind === "string" && m.kind in ICONS && m.metadata?.name);
  const ns = (m: Manifest) => m.metadata!.namespace ?? "default";
  const id = (kind: string, namespace: string, name: string) => toId(`${namespace}.${kind.toLowerCase()}.${name}`);
  const namespaces = new Set(known.map(ns));

  for (const m of known) {
    const own = id(m.kind!, ns(m), m.metadata!.name!);
    if (d.nodes.some((n) => n.id === own)) continue;
    const parent = namespaces.size > 1 || !namespaces.has("default") ? toId(`ns.${ns(m)}`) : undefined;
    if (parent && !d.groups.some((g) => g.id === parent)) d.groups.push({ id: parent, label: `Namespace ${ns(m)}` });
    d.nodes.push({ id: own, label: m.metadata!.name!, icon: ICONS[m.kind!], shape: "box", parent });
  }

  const link = (from: string, to: string, label?: string) => {
    const has = (x: string) => d.nodes.some((n) => n.id === x);
    if (has(from) && has(to) && !d.edges.some((e) => e.from === from && e.to === to)) d.edges.push({ from, to, label, dashed: false, both: false });
  };
  const template = (m: Manifest) => (m.kind === "CronJob" ? get(m.spec, "jobTemplate", "spec", "template") : m.kind === "Pod" ? m : get(m.spec, "template"));

  for (const m of known) {
    const namespace = ns(m);
    const own = id(m.kind!, namespace, m.metadata!.name!);
    if (m.kind === "Ingress") {
      for (const o of objects(m.spec)) {
        const service = (get(o, "service", "name") ?? o.serviceName) as string | undefined;
        if (service) link(own, id("Service", namespace, service));
      }
    } else if (m.kind === "Service") {
      const selector = Object.entries((get(m.spec, "selector") ?? {}) as Record<string, string>);
      if (!selector.length) continue;
      for (const w of known) {
        if (ns(w) !== namespace || w === m) continue;
        const labels = get(template(w), "metadata", "labels") as Record<string, string> | undefined;
        if (labels && selector.every(([k, v]) => labels[k] === v)) link(own, id(w.kind!, namespace, w.metadata!.name!));
      }
    } else if (m.kind === "HorizontalPodAutoscaler") {
      const target = get(m.spec, "scaleTargetRef") as { kind?: string; name?: string } | undefined;
      if (target?.kind && target.name) link(own, id(target.kind, namespace, target.name), "scales");
    } else {
      for (const o of objects(template(m))) {
        const config = (get(o, "configMapRef", "name") ?? get(o, "configMapKeyRef", "name") ?? get(o, "configMap", "name")) as string | undefined;
        const secret = (get(o, "secretRef", "name") ?? get(o, "secretKeyRef", "name") ?? get(o, "secret", "secretName")) as string | undefined;
        const claim = get(o, "persistentVolumeClaim", "claimName") as string | undefined;
        if (config) link(own, id("ConfigMap", namespace, config));
        if (secret) link(own, id("Secret", namespace, secret));
        if (claim) link(own, id("PersistentVolumeClaim", namespace, claim));
      }
    }
  }
  return d;
}

export async function analyzeKubernetes(repo: RepoSource): Promise<AnalysisResult> {
  const yaml = repo.paths.filter((p) => /\.ya?ml$/.test(p) && !SKIP.test(p));
  // Prefer the usual manifest directories, so unrelated YAML does not use up the limit.
  const usual = yaml.filter((p) => MANIFEST_DIR.test(p));
  const candidates = (usual.length ? usual : yaml).slice(0, MAX_FILES);
  const manifests: Manifest[] = [];
  const files: string[] = [];
  for (const path of candidates) {
    const documents = parseAllDocuments(await repo.read(path), { logLevel: "error" });
    // Templates (Helm and the like) are not valid YAML and are left out.
    const found = (Array.isArray(documents) ? documents : []).filter((x) => !x.errors.length).map((x) => x.toJS() as Manifest).filter((m) => m?.kind && m.kind in ICONS);
    if (found.length) files.push(path);
    manifests.push(...found);
  }
  const d = kubernetesToDiagram(manifests, `${repo.name} cluster`);
  if (!d.nodes.length) throw new Error("No Kubernetes manifests found. Helm templates are not supported yet.");
  return { source: write(d), files };
}
