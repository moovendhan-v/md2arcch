import { fullLabel, writeMove, writeStyle, writeTraffic } from "./parse";
import type { Diagram, DiagramGroup, DiagramNode, Traffic } from "./types";

const clean = (s: string) => s.replace(/["\n\r{}[\]]/g, " ").trim();

/** Make any string safe to use as a node id. */
export const toId = (s: string) => {
  const id = s.replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "");
  return /^[A-Za-z_]/.test(id) ? id : `n_${id}`;
};

/** Diagram model back to text; used by the code analyzers. */
export function write(d: Diagram): string {
  const out = [`diagram ${d.kind}`];
  if (d.title) out.push(`title ${clean(d.title)}`);
  out.push(`direction ${d.direction}`, "");

  const declare = (n: DiagramGroup & { shape?: string; note?: string; traffic?: Traffic }) => {
    const attrs = [n.icon && `icon: ${n.icon}`, n.shape && n.shape !== "box" && `shape: ${n.shape}`, n.color && `color: ${n.color}`, n.move && `move: ${writeMove(n.move)}`, ...writeTraffic(n.traffic)].filter(Boolean).join(", ");
    return `${n.id} "${clean(fullLabel(n))}"${attrs ? ` [${attrs}]` : ""}`;
  };
  const node = (n: DiagramNode, pad: string) => {
    const head = declare(n);
    if (!n.fields) return void out.push(pad + head);
    out.push(`${pad}entity ${head} {`);
    for (const f of n.fields) out.push(`${pad}  ${[f.name, f.type, ...f.flags].join(" ")}`.trimEnd());
    out.push(`${pad}}`);
  };
  const level = (parent: string | undefined, pad: string) => {
    for (const g of d.groups.filter((g: DiagramGroup) => g.parent === parent)) {
      out.push(`${pad}group ${declare(g)} {`);
      level(g.id, `${pad}  `);
      out.push(`${pad}}`);
    }
    for (const n of d.nodes.filter((n) => n.parent === parent)) node(n, pad);
  };
  level(undefined, "");

  if (d.edges.length) out.push("");
  for (const e of d.edges) out.push(`${e.step ? `${e.step}. ` : ""}${e.from} ${e.both ? "<->" : e.dashed ? "-->" : "->"} ${e.to}${e.label ? ` : ${clean(e.label)}` : ""}${writeStyle(e)}`);
  return out.join("\n") + "\n";
}
