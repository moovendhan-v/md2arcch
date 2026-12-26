import { parse, stripComment } from "@/domain/dsl/parse";
import { KINDS, SHAPES } from "@/domain/dsl/types";
import { ICON_NAMES } from "@/domain/icons/registry";

export type ItemKind = "keyword" | "node" | "group" | "icon" | "shape" | "attribute" | "value";
export interface Item {
  label: string;
  insert: string;
  kind: ItemKind;
}
export interface Completion {
  /** The range of the source that accepting an item replaces. */
  from: number;
  to: number;
  items: Item[];
}

const LIMIT = 8;
const items = (kind: ItemKind, names: readonly string[], suffix = "") => names.map((n) => ({ label: n, insert: n + suffix, kind }));

/** Suggestions at the caret. `force` lists them even before anything is typed. */
export function complete(source: string, caret: number, force = false): Completion | null {
  const start = source.lastIndexOf("\n", caret - 1) + 1;
  const before = source.slice(start, caret);
  // Nothing to offer inside a comment or a quoted label.
  if (stripComment(before).length < before.length || (before.split('"').length - 1) % 2) return null;

  const word = /[\w.-]*$/.exec(before)![0];
  const head = before.slice(0, before.length - word.length);
  const rest = /^[\w.-]*/.exec(source.slice(caret))![0];
  let options: Item[] = [];
  let needsWord = false;

  if (head.lastIndexOf("[") > head.lastIndexOf("]")) {
    const key = /(\w+)\s*:\s*(custom:)?$/.exec(head)?.[1];
    if (key === "icon") options = items("icon", ICON_NAMES);
    else if (key === "shape") options = items("shape", SHAPES);
    else if (!key) options = items("attribute", ["icon", "shape", "color", "handles", "scale", "limit", "sends", "size"], ": ");
  } else if (/^\s*diagram\s+$/.test(head)) options = items("value", KINDS);
  else if (/^\s*direction\s+$/.test(head)) options = items("value", ["right", "down"]);
  else if (/(<->|-->|->)\s*$/.test(head) || /^\s*(\d{1,3}[a-z]?[.)]\s+)?$/.test(head)) {
    // Inside an entity block a line is a column, not a node.
    if (/entity[^\n}]*\{[^}]*$/.test(source.slice(0, start))) return null;
    const { diagram } = parse(source.slice(0, caret - word.length) + source.slice(caret + rest.length));
    options = [
      ...items("node", diagram.nodes.map((n) => n.id)),
      ...items("group", diagram.groups.map((g) => g.id)),
    ];
    if (!head.trim()) {
      options.push(...items("keyword", ["group", "entity", "title", "direction", "diagram"], " "));
      needsWord = true;
    }
  }

  if (!force && needsWord && !word) return null;
  const q = word.toLowerCase();
  const found = options
    .filter((o) => o.label.toLowerCase().includes(q) && o.label !== word + rest)
    .sort((a, b) => Number(!a.label.toLowerCase().startsWith(q)) - Number(!b.label.toLowerCase().startsWith(q)));
  return found.length ? { from: caret - word.length, to: caret + rest.length, items: force ? found : found.slice(0, LIMIT) } : null;
}
