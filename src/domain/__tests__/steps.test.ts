import { describe, expect, it } from "vitest";
import { parse } from "@/domain/dsl/parse";
import { write } from "@/domain/dsl/write";
import { editEdge, nameNode, removeNode, splitEdge } from "@/domain/editor/node-edit";
import { highlightLine } from "@/domain/editor/highlight";
import { clearSteps, continueSteps, numberSteps, shiftSteps, tidySteps } from "@/domain/editor/steps";
import { layout } from "@/domain/layout";

const steps = (s: string) => parse(s).diagram.edges.map((e) => `${e.step ?? "-"} ${e.from}>${e.to}`);

describe("steps", () => {
  it("reads and writes numbers in front of connections", () => {
    const s = "1. a -> b : go\n3b) b -> c\nc -> d";
    expect(parse(s).problems).toEqual([]);
    expect(steps(s)).toEqual(["1 a>b", "3b b>c", "- c>d"]);
    expect(steps(write(parse(s).diagram))).toEqual(steps(s));
    expect(parse("1. a -> b : go").diagram.edges[0].label).toBe("go");
  });
  it("counts up along a chain", () => expect(steps("3a. a -> b -> c")).toEqual(["3a a>b", "4a b>c"]));
  it("reports a number without a connection", () => expect(parse("1. a").problems).toHaveLength(1));

  it("numbers a flow, with letters for what happens side by side", () => {
    const s = "users -> cdn : HTTPS\ncdn -> api\napi -> fn # main\napi -> auth\nfn -> db\n";
    const n = numberSteps(s);
    expect(steps(n)).toEqual(["1 users>cdn", "2 cdn>api", "3a api>fn", "3b api>auth", "4 fn>db"]);
    expect(n).toContain("3a. api -> fn # main");
    expect(clearSteps(n)).toBe(s);
  });
  it("splits a chain only where the numbers do not count up", () => {
    expect(numberSteps("a -> b -> c\nb -> d")).toBe("1. a -> b\n2a. b -> c\n2b. b -> d");
    expect(numberSteps("a -> b -> c")).toBe("1. a -> b -> c");
  });
  it("goes on inside a group that was reached, and through circles", () => {
    expect(steps(numberSteps("group g {\n  x\n}\na -> g\nx -> y"))).toEqual(["1 a>g", "2 x>y"]);
    expect(steps(numberSteps("a -> b\nb -> a"))).toEqual(["1 a>b", "2 b>a"]);
  });
  it("numbers one flow after the other, and starts together what leads to the same place", () => {
    expect(steps(numberSteps("users -> api\nregistry -> api\nci -> registry\napi -> db"))).toEqual(["1 users>api", "4 registry>api", "3 ci>registry", "2 api>db"]);
    expect(steps(numberSteps("x -> bus\ny -> bus\nbus -> z"))).toEqual(["1a x>bus", "1b y>bus", "2 bus>z"]);
  });
  it("numbers messages in their order", () => expect(steps(numberSteps("diagram sequence\na -> b\na -> b"))).toEqual(["1 a>b", "2 a>b"]));

  it("gives a new connection the next number", () => {
    expect(steps(continueSteps("1. a -> b\nb -> c", 1))).toEqual(["1 a>b", "2 b>c"]);
    expect(steps(continueSteps("1. a -> b\n2. b -> c\nb -> d", 2))).toEqual(["1 a>b", "2a b>c", "2b b>d"]);
    expect(continueSteps("a -> b\nb -> c", 1)).toBe("a -> b\nb -> c");
  });
  it("moves later steps on when a service is inserted", () => {
    const { source } = splitEdge("1. a -> b\n2. b -> c", 0, "architecture", { label: "Mid" });
    expect(steps(shiftSteps(source, 0))).toEqual(["1 a>mid", "2 mid>b", "3 b>c"]);
  });
  it("closes gaps", () => expect(steps(tidySteps("1. a -> b\n4b. b -> c\n6a. c -> d\n6c. c -> e"))).toEqual(["1 a>b", "2 b>c", "3a c>d", "3b c>e"]));

  it("keeps numbers through edits on the canvas", () => {
    expect(steps(editEdge("1. a -> b -> c -> d", 1, { label: "x" }))).toEqual(["1 a>b", "2 b>c", "3 c>d"]);
    expect(editEdge("1. a -> b", 0, { step: "7c" })).toBe("7c. a -> b");
    expect(editEdge("1. a -> b", 0, { step: null })).toBe("a -> b");
    expect(steps(removeNode("1. a -> b -> c -> d", "a"))).toEqual(["2 b>c", "3 c>d"]);
    expect(steps(nameNode("1. a -> b", "b", "Queue").source)).toEqual(["1 a>queue"]);
  });
  it("leaves room for the number in the layout", async () => {
    const scene = await layout(parse("1. a -> b\nb -> c").diagram);
    expect(scene.edges[0].labelAt).toBeDefined();
    expect(scene.edges[1].labelAt).toBeUndefined();
  });
  it("colours the number", () => {
    const line = "  3a. api -> db : save";
    const t = highlightLine(line);
    expect(t.map((x) => x.text).join("")).toBe(line);
    expect(t[0]).toEqual({ type: "step", text: "  3a." });
    expect(t.at(-1)).toEqual({ type: "label", text: " save" });
  });
});
