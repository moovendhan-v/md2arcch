import { describe, expect, it } from "vitest";
import { diffLines } from "@/domain/diff/lines";

const show = (a: string, b: string) => diffLines(a, b).map((l) => `${l.type[0]} ${l.text}`);

describe("diffLines", () => {
  it("keeps common lines and marks the rest", () => {
    expect(show("a\nb\nc\n", "a\nB\nc\nd\n")).toEqual(["s a", "r b", "a B", "s c", "a d"]);
  });
  it("handles new, emptied and CRLF files", () => {
    expect(show("", "a\n")).toEqual(["a a"]);
    expect(show("a\n", "")).toEqual(["r a"]);
    expect(show("a\r\nb\r\n", "a\nb\n")).toEqual(["s a", "s b"]);
  });
});
