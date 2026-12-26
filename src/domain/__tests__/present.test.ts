import { bestVoice, canGoOn, inOrder } from "@/domain/present/voice";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { introOf, linesOf, momentsOf, tourLinesOf, numbered, remarksIn } from "@/domain/present/moments";

const HEAD = 'diagram architecture\nweb "Web app | small"\napi "API"\ndb "Database"\nqueue "Queue"\n';

describe("presenting", () => {
  it("goes by the numbers on the connections", () => {
    const m = momentsOf(`${HEAD}2b. api -> queue : publish\n1. web -> api : GET /orders\n2a. api -> db : SQL`);
    expect(m).toEqual([
      { edges: [1], title: "Web app → API", text: "GET /orders", say: "Web app to API: GET /orders", told: false },
      { edges: [2, 0], title: "API → Database, Queue", text: "SQL · publish", say: "API to Database, Queue: SQL, publish", told: false },
    ]);
  });
  it("finds an order where there are no numbers", () => {
    const m = momentsOf(`${HEAD}api -> db\nweb <-> api`);
    expect(m.map((x) => x.title)).toEqual(["Web app ↔ API", "API → Database"]);
    expect(m[0].say).toBe("Web app and API");
  });
  it("says what the list under the diagram says", () => {
    const text = `${HEAD}web -> api : x\napi -> db`;
    const after = "\nHow it works:\n\n```\n1. not this\n```\n\n1. The shopper **opens** the `cart`,\n   or [comes back](https://x.y).\n2. The API reads snake_case names.\n\nMore.\n";
    expect(momentsOf(text, after).map((x) => x.say)).toEqual(["The shopper opens the cart, or comes back.", "The API reads snake_case names."]);
    // A list of another length is about something else.
    expect(momentsOf(text, "1. Only one").map((x) => x.text)).toEqual(["x", ""]);
    expect(numbered("3. three\n4. four")).toEqual([]);
  });
  it("shows notes and says audio, for a step or the whole", () => {
    const text = `${HEAD}web -> api : x\napi -> db`;
    const around = "# Orders\n@summary: How an **order** is paid.\n<!-- @audio 1: The shopper pays.\n     Then it goes on. -->\n@note 2) Kept for good.\n\n```\n@note 1: only code\n```\n@noted by someone\nada@example.com\n<!-- a comment -->";
    const m = momentsOf(text, around);
    expect(m[0]).toMatchObject({ text: "x", say: "The shopper pays. Then it goes on." });
    expect(m[1]).toMatchObject({ text: "Kept for good.", say: "Kept for good." });
    expect(introOf("Orders", 2, around)).toEqual({ text: "How an order is paid.", say: "Orders. How an order is paid." });
    expect(introOf("Orders", 2, "@summarize Short.\n@audio Hello.")).toEqual({ text: "Short.", say: "Orders. Hello." });
    expect(introOf("Orders", 1)).toEqual({ text: "", say: "Orders. 1 step." });
    expect(linesOf("Orders", text, around)).toEqual(["Orders. How an order is paid.", ...m.map((x) => x.say)]);
    const { rest } = remarksIn(around);
    expect(rest).toContain("> **Summary:** How an **order** is paid.");
    expect(rest).toContain("> **Note · step 2:** Kept for good.");
    expect(rest).toContain("@note 1: only code");
    expect(rest).toContain("@noted by someone");
    expect(rest).not.toContain("shopper");
    expect(remarksIn("@note 3 services take part").remarks).toEqual([{ kind: "note", text: "3 services take part" }]);
  });
  it("picks the most natural voice of the right language", () => {
    const v = (name: string, lang: string, more = {}) => ({ name, lang, default: false, localService: true, voiceURI: name, ...more });
    const voices = [v("Albert", "en-US", { default: true }), v("Thomas Premium", "fr-FR"), v("Google UK English", "en-GB", { localService: false }), v("Aria Online (Natural)", "en-US"), v("eSpeak", "en_US")];
    expect(bestVoice(voices, "en-US")?.name).toBe("Aria Online (Natural)");
    expect(bestVoice(voices, "fr-CA")?.name).toBe("Thomas Premium");
    expect(bestVoice(voices, "ta-IN")).toBeNull();
    expect(bestVoice([], "en")).toBeNull();
  });
  it("shows every connection of every sample once", () => {
    for (const t of TEMPLATES) {
      const edges = parse(t.source).diagram.edges;
      const shown = momentsOf(t.source).flatMap((m) => m.edges).sort((a, b) => a - b);
      const expected = edges.some((e) => e.step) ? edges.flatMap((e, i) => (e.step ? [i] : [])) : edges.map((_, i) => i);
      expect(shown, t.name).toEqual(expected);
    }
  });
  it("has nothing to show without connections", () => expect(momentsOf("diagram architecture\na \"A\"")).toEqual([]));
});

describe("a voice that takes longer to make than to say", () => {
  const line = (made: boolean) => ({ text: "x".repeat(60), made });
  const lines = (made: number, of = 6) => Array.from({ length: of }, (_, i) => line(i < made));
  it("begins when no step will have to wait", () => {
    expect(canGoOn(lines(0), 10)).toBe(false);
    expect(canGoOn(lines(1), null)).toBe(false);
    expect(canGoOn(lines(6), null)).toBe(true);
    // Faster than it is said: the first one is enough.
    expect(canGoOn(lines(1), 60)).toBe(true);
    // Three times slower than it is said.
    expect([1, 2, 3, 4, 5].map((n) => canGoOn(lines(n), 200))).toEqual([false, false, false, false, true]);
    expect([1, 2, 3, 4, 5].map((n) => canGoOn(lines(n), 200, 3))).toEqual([false, false, true, true, true]);
  });
  it("makes what is said next before what is over", () => {
    expect(inOrder(["intro", "a", "b", "c"], 2)).toEqual(["b", "c", "a", "intro"]);
  });
});

it("a tour leaves the name out, and a brief one also the steps without words of their own", () => {
  const text = "a -> b : Order\nb -> c";
  expect(tourLinesOf("Orders", text, "@audio 2: It is stored.", true)).toEqual(["2 steps.", "", "It is stored."]);
  expect(tourLinesOf("Orders", text, "@audio 2: It is stored.", false)).toEqual(["2 steps.", "a to b: Order", "It is stored."]);
});
