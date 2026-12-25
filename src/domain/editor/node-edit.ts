import { DECL, stripComment } from "@/domain/dsl/parse";
import type { DiagramNode } from "@/domain/dsl/types";

/**
 * Change a node's label or icon in the source. A node that only appears in
 * connections gets a declaration of its own at the end.
 */
export function editNode(source: string, node: Pick<DiagramNode, "id" | "line">, change: { label?: string; icon?: string }): string {
  const label = change.label?.replace(/["\n]/g, "").trim();
  const lines = source.split("\n");
  const index = (node.line ?? 0) - 1;
  const line = lines[index] ?? "";
  const code = stripComment(line).trimEnd();
  const body = code.trimStart();
  const entity = /^entity\s+/.exec(body)?.[0] ?? "";
  const m = DECL.exec(body.slice(entity.length));
  const declared = m && m[1] === node.id && (!m[4] || entity);

  const [, , oldLabel, attrs, brace] = declared ? m : [];
  let list = (attrs ?? "").split(",").map((a) => a.trim()).filter(Boolean);
  if (change.icon) list = [`icon: ${change.icon}`, ...list.filter((a) => !/^icon\s*:/.test(a))];
  const name = label || oldLabel;
  const text = [`${entity}${node.id}`, name !== undefined && `"${name}"`, list.length > 0 && `[${list.join(", ")}]`, brace].filter(Boolean).join(" ");

  if (declared) {
    lines[index] = code.slice(0, code.length - body.length) + text + line.slice(code.length);
    return lines.join("\n");
  }
  return `${source.replace(/\n*$/, "")}\n${text}\n`;
}

/** Set the `direction` line, adding one after the header if there is none. */
export function setDirection(source: string, direction: "right" | "down"): string {
  const lines = source.split("\n");
  const at = lines.findIndex((l) => /^\s*direction\s+\S/.test(l) && !l.includes("->"));
  if (at >= 0) lines[at] = `direction ${direction}`;
  else {
    const header = lines.findLastIndex((l) => /^\s*(diagram|title)\s/.test(l));
    lines.splice(header + 1, 0, `direction ${direction}`);
  }
  return lines.join("\n");
}
