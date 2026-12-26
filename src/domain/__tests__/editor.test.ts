import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { complete } from "@/domain/editor/complete";
import { highlightLine } from "@/domain/editor/highlight";
import { iconEdit } from "@/domain/editor/icon-edit";

/** `|` marks the caret. */
const at = (text: string, force = false) => complete(text.replace("|", ""), text.indexOf("|"), force);
const labels = (text: string, force = false) => at(text, force)?.items.map((i) => i.label) ?? [];

describe("highlightLine", () => {
  const types = (line: string) => highlightLine(line).filter((t) => t.text.trim()).map((t) => `${t.type}:${t.text}`);

  it("never changes the text", () => {
    const lines = [...TEMPLATES.flatMap((t) => t.source.split("\n")), '  a->b-->c <-> d : x [y] # z', 'broken "string', "[color: #fff] # c", "???"];
    for (const line of lines) expect(highlightLine(line).map((t) => t.text).join("")).toBe(line);
  });

  it("tells keywords, attributes, labels and comments apart", () => {
    expect(types('group a "A" [color: #6366f1] { # note')).toEqual(["keyword:group", "plain:a", 'string:"A"', "punct:[", "attr:color", "punct::", "value:#6366f1", "punct:]", "punct:{", "comment:# note"]);
    expect(types("web->api : GET /x")).toEqual(["plain:web", "arrow:->", "plain:api", "punct::", "label: GET /x"]);
    expect(types("title -> b")[0]).toBe("plain:title");
  });
});

describe("complete", () => {
  it("offers icons, shapes and attribute names inside brackets", () => {
    expect(labels("a [icon: post|")).toEqual(["postgres", "azure-postgresql"]);
    expect(labels("a [icon: lamb|")).toEqual(["aws-lambda"]);
    expect(labels("a [shape: |")).toContain("diamond");
    expect(labels("a [icon: x, |")).toEqual(["icon", "shape", "color", "handles", "scale", "limit", "sends", "size"]);
    expect(labels("a [color: |")).toEqual([]);
  });

  it("offers known ids after an arrow and at the start of a line", () => {
    const src = "group backend {\n  api\n  auth\n}\n";
    expect(labels(`${src}web -> a|`)).toEqual(["api", "auth", "backend"]);
    expect(labels(`${src}web -> |`)).toEqual(["api", "auth", "backend"]);
    expect(labels(`${src}gr|`)).toEqual(["group", "diagram"]);
  });

  it("replaces the whole word under the caret", () => {
    expect(at("a [icon: re|act]")).toMatchObject({ from: 9, to: 14 });
  });

  it("stays quiet where a suggestion would get in the way", () => {
    for (const text of ["|", "api|", 'a "po|', "# [icon: po|", "entity u {\n  i|", "title My a|"]) expect(at(text)).toBeNull();
    expect(labels("|", true)).toContain("group");
  });
});

describe("iconEdit", () => {
  const apply = (text: string, icon = "redis") => {
    const source = text.replace("|", "");
    const e = iconEdit(source, text.indexOf("|"), icon);
    return source.slice(0, e.from) + e.text + source.slice(e.to);
  };

  it("sets or replaces the icon of the node on the line", () => {
    expect(apply('  db "Cache" [shape: cylinder, icon: box] # hot|')).toBe('  db "Cache" [icon: redis, shape: cylinder] # hot');
    expect(apply("db|")).toBe("db [icon: redis]");
    expect(apply("entity u {|\n}")).toBe("entity u [icon: redis] {\n}");
  });

  it("otherwise adds a node with a free id", () => {
    expect(apply("redis -> a|")).toBe('redis -> a\nredis2 "Redis" [icon: redis]');
    expect(apply("group g {|\n}")).toBe('group g {\n  redis "Redis" [icon: redis]\n}');
    expect(apply("x -> y|", "aws-lambda")).toBe('x -> y\nlambda "Lambda" [icon: aws-lambda]');
    for (const text of ["title X|", "|"]) expect(parse(apply(text)).problems).toEqual([]);
  });
});
