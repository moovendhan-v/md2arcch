import { z } from "zod";
import { parse, STEP } from "@/domain/dsl/parse";
import { SHAPES, type Diagram, type DiagramNode } from "@/domain/dsl/types";
import { addGroup, addNode, connect, editEdge, editGroup, editNode, moveTo, removeNode, setDirection, setTitle, ungroup } from "@/domain/editor/node-edit";
import { clearSteps, numberSteps } from "@/domain/editor/steps";

/** The edits an agent can make. The same code checks them on the server and applies them in the browser. */

const id = z.string().regex(/^[A-Za-z_][\w.-]{0,63}$/, "must start with a letter and hold only letters, digits, _ . or -");
const label = z.string().trim().min(1).max(120).regex(/^[^"\n]*$/, "cannot hold quotes or line breaks");
// These end up inside [ ] in the source, where a comma or bracket would mean something else.
const icon = z.string().max(80).regex(/^[\w:-]+$/).describe("Icon name from list_icons, such as aws-lambda");
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/).describe("Hex colour, such as #0ea5e9");
const shape = z.enum(SHAPES);
const arrow = z.enum(["->", "-->", "<->"]).describe("-> solid, --> dashed (asynchronous), <-> both ways");
const step = z.string().regex(STEP).describe("Its place in the flow: 1, 2, then 3a and 3b for what happens side by side");
const RESERVED = /^(group|entity|title|diagram|direction)$/;
const fresh = id.refine((v) => !RESERVED.test(v), "is a reserved word").describe("Id for the new item; must not be in use");

export const editSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("add_node"), id: fresh, label, icon: icon.optional(), shape: shape.optional(), color: color.optional(), group: id.optional().describe("Id of the group to put it in") }),
  z.strictObject({ op: z.literal("add_group"), id: fresh, label, icon: icon.optional(), color: color.optional(), group: id.optional().describe("Id of the group around it"), around: z.array(id).max(100).optional().describe("Ids of existing nodes and groups to move into it") }),
  z.strictObject({ op: z.literal("update"), id: id.describe("Id of a node or group"), label: label.optional(), icon: icon.optional(), shape: shape.optional().describe("Nodes only"), color: color.nullable().optional().describe("null removes the colour") }),
  z.strictObject({ op: z.literal("remove"), id: id.describe("Id of a node or group; its connections go too"), keep_contents: z.boolean().optional().describe("For a group: keep what is in it") }),
  z.strictObject({ op: z.literal("move"), id, group: id.nullable().describe("Id of the group to move it into; null moves it out") }),
  z.strictObject({ op: z.literal("connect"), from: id, to: id, label: label.optional(), arrow: arrow.optional(), step: step.optional().describe("Its place in the flow: 1, 2, then 3a and 3b side by side. For a connection that exists, this changes its number") }),
  z.strictObject({ op: z.literal("disconnect"), from: id, to: id, label: label.optional().describe("Needed when several connections join the two") }),
  z.strictObject({ op: z.literal("number_steps"), clear: z.boolean().optional().describe("Remove the numbers instead") }).describe("Number all connections in the order of the flow"),
  z.strictObject({ op: z.literal("set_title"), title: label }),
  z.strictObject({ op: z.literal("set_direction"), direction: z.enum(["right", "down"]) }),
]);
export type Edit = z.infer<typeof editSchema>;

export class EditError extends Error {}

/** Apply edits in order. Any that does not fit stops them all, with a message the agent can act on. */
export function applyEdits(source: string, edits: Edit[]): string {
  return edits.reduce((text, e, i) => {
    try {
      return applyEdit(text, e);
    } catch (error) {
      throw error instanceof EditError ? new EditError(`Edit ${i + 1} (${e.op}): ${error.message}`) : error;
    }
  }, source);
}

function applyEdit(source: string, e: Edit): string {
  const { diagram } = parse(source);
  const node = (x: string) => diagram.nodes.find((n) => n.id === x);
  const group = (x: string) => diagram.groups.find((g) => g.id === x);
  const need = (x: string, what: "node or group" | "group" = "node or group") => {
    if (!group(x) && (what === "group" || !node(x))) throw new EditError(`there is no ${what} "${x}"`);
  };
  const free = (x: string) => {
    if (node(x) || group(x)) throw new EditError(`"${x}" already exists. Use update to change it, or choose another id`);
  };

  switch (e.op) {
    case "add_node":
      free(e.id);
      if (e.group) need(e.group, "group");
      return addNode(source, diagram.kind, e, { group: e.group, id: e.id }).source;
    case "add_group":
      free(e.id);
      if (diagram.kind === "sequence" || diagram.kind === "erd") throw new EditError(`a ${diagram.kind} diagram has no groups`);
      if (e.group) need(e.group, "group");
      e.around?.forEach((x) => need(x));
      return addGroup(source, e, { id: e.id, group: e.group, around: e.around?.length ? e.around : undefined }).source;
    case "update": {
      need(e.id);
      if (!group(e.id)) return editNode(source, e.id, e);
      if (e.shape) throw new EditError("a group has no shape");
      return editGroup(source, e.id, e);
    }
    case "remove":
      need(e.id);
      return group(e.id) && e.keep_contents ? ungroup(source, e.id) : removeNode(source, e.id);
    case "move": {
      need(e.id);
      if (e.group !== null) need(e.group, "group");
      if ((node(e.id) ?? group(e.id))!.parent === (e.group ?? undefined)) return source;
      const next = moveTo(source, e.id, e.group);
      if (next === source) throw new EditError(`"${e.id}" cannot go into "${e.group}"`);
      return next;
    }
    case "connect": {
      need(e.from);
      need(e.to);
      const dashed = e.arrow === "-->";
      const both = e.arrow === "<->";
      // Asking twice must not draw it twice. In a sequence, a repeated message means something.
      const same = diagram.kind === "sequence" ? -1 : diagram.edges.findIndex((x) => x.from === e.from && x.to === e.to && x.label === e.label && x.dashed === dashed && x.both === both);
      if (same >= 0) return e.step ? editEdge(source, same, { step: e.step }) : source;
      return editEdge(connect(source, e.from, e.to), diagram.edges.length, { label: e.label, arrow: e.arrow, step: e.step });
    }
    case "disconnect": {
      const found = diagram.edges.flatMap((x, i) => (x.from === e.from && x.to === e.to && (e.label === undefined || x.label === e.label) ? [i] : []));
      if (!found.length) throw new EditError(`"${e.from}" is not connected to "${e.to}"${e.label ? ` with the label "${e.label}"` : ""}`);
      if (found.length > 1) throw new EditError(`${found.length} connections go from "${e.from}" to "${e.to}"; say which with label`);
      return editEdge(source, found[0], null);
    }
    case "number_steps":
      return e.clear ? clearSteps(source) : numberSteps(source);
    case "set_title":
      return setTitle(source, e.title);
    case "set_direction":
      return setDirection(source, e.direction);
  }
}

/** A short id for a version of the text, to notice that it has changed. */
export function revision(source: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < source.length; i++) {
    a = Math.imul(a ^ source.charCodeAt(i), 0x01000193);
    b = (Math.imul(b, 33) + source.charCodeAt(i)) | 0;
  }
  return [a, b].map((n) => (n >>> 0).toString(36)).join("");
}

export interface Change {
  type: "add" | "remove" | "change";
  text: string;
}
export interface Changes {
  list: Change[];
  /** What to mark in the drawing of the new version. */
  marks: { added: string[]; changed: string[]; edges: number[] };
}

/** What differs between two versions, in the words of the diagram. */
export function changesBetween(before: Diagram, after: Diagram): Changes {
  const list: Change[] = [];
  const marks: Changes["marks"] = { added: [], changed: [], edges: [] };
  const all = (d: Diagram) => new Map([...d.groups.map((g) => ({ ...g, group: true })), ...d.nodes.map((n) => ({ ...n, group: false }))].map((x) => [x.id, x]));
  const old = all(before);
  const now = all(after);
  const name = (id: string) => (now.get(id) ?? old.get(id))?.label ?? id;

  if (before.title !== after.title) list.push({ type: "change", text: `Title: ${after.title ?? "none"}` });
  if (before.direction !== after.direction) list.push({ type: "change", text: `Direction: ${after.direction}` });
  if (before.kind !== after.kind) list.push({ type: "change", text: `Diagram type: ${after.kind}` });
  for (const [id, x] of now) {
    const was = old.get(id);
    if (!was) {
      list.push({ type: "add", text: x.label });
      marks.added.push(id);
      continue;
    }
    const what = [
      was.label !== x.label && `renamed from ${was.label}`,
      (was as Partial<DiagramNode>).note !== (x as Partial<DiagramNode>).note && "new small text",
      was.parent !== x.parent && (x.parent ? `moved into ${name(x.parent)}` : `moved out of ${name(was.parent!)}`),
      was.icon !== x.icon && "new icon",
      was.color !== x.color && "new colour",
      "shape" in was && "shape" in x && was.shape !== x.shape && "new shape",
      "fields" in x && JSON.stringify((was as typeof x).fields) !== JSON.stringify(x.fields) && "new columns",
    ].filter(Boolean);
    if (!what.length) continue;
    list.push({ type: "change", text: `${x.label}: ${what.join(", ")}` });
    marks.changed.push(id);
  }
  for (const [id, x] of old) if (!now.has(id)) list.push({ type: "remove", text: x.label });

  const key = (e: Diagram["edges"][number]) => JSON.stringify([e.from, e.to, e.label, e.dashed, e.both, e.step]);
  const text = (e: Diagram["edges"][number]) => `${e.step ? `${e.step}. ` : ""}${name(e.from)} ${e.both ? "↔" : "→"} ${name(e.to)}${e.label ? ` (${e.label})` : ""}`;
  const left = before.edges.map(key);
  const fresh: Diagram["edges"] = [];
  after.edges.forEach((e, i) => {
    const at = left.indexOf(key(e));
    if (at >= 0) return void left.splice(at, 1);
    list.push({ type: "add", text: text(e) });
    marks.edges.push(i);
    fresh.push(e);
  });
  for (const k of left) {
    const e = before.edges.find((x) => key(x) === k)!;
    // The same connection with another number is not a new one.
    const at = fresh.findIndex((x) => key({ ...x, step: e.step }) === k);
    const now = at < 0 ? undefined : fresh.splice(at, 1)[0];
    if (!now) list.push({ type: "remove", text: text(e) });
    else list[list.findIndex((c) => c.type === "add" && c.text === text(now))] = { type: "change", text: `${text({ ...now, step: undefined })}: ${now.step ? `step ${now.step}` : "no number"}` };
  }
  return { list, marks };
}
