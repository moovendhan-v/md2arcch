import { DECL, parse, stripComment } from "@/domain/dsl/parse";

export interface Edit {
  from: number;
  to: number;
  text: string;
}

/**
 * Give the node declared on the caret's line this icon. On any other line,
 * add a new node with the icon underneath it.
 */
export function iconEdit(source: string, caret: number, icon: string): Edit {
  const from = source.lastIndexOf("\n", caret - 1) + 1;
  const newline = source.indexOf("\n", caret);
  const to = newline < 0 ? source.length : newline;
  const line = source.slice(from, to);
  const code = stripComment(line).trimEnd();
  const comment = line.slice(code.length);
  const body = code.trimStart();
  const indent = code.slice(0, code.length - body.length);
  const entity = /^entity\s+/.exec(body)?.[0] ?? "";
  const m = DECL.exec(body.slice(entity.length));

  const directive = /^(diagram|title|direction)\s/.test(body);
  if (m && !directive && (!m[4] || entity)) {
    const [, id, label, attrs, brace] = m;
    const kept = (attrs ?? "").split(",").map((a) => a.trim()).filter((a) => a && !/^icon\s*:/.test(a));
    const text = [`${indent}${entity}${id}`, label !== undefined && `"${label}"`, `[${[`icon: ${icon}`, ...kept].join(", ")}]`, brace].filter(Boolean).join(" ");
    return { from, to, text: text + comment };
  }

  const taken = new Set(parse(source).diagram.nodes.map((n) => n.id));
  // "aws-lambda" becomes a node called lambda.
  const name = icon.replace(/^(aws|azure|gcp|k8s)-/, "");
  let id = name;
  for (let i = 2; taken.has(id); i++) id = `${name}${i}`;
  const pad = body.endsWith("{") ? `${indent}  ` : indent;
  const node = `${pad}${id} "${name[0].toUpperCase()}${name.slice(1)}" [icon: ${icon}]`;
  return line.trim() ? { from: to, to, text: `\n${node}` } : { from, to, text: node };
}
