import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { momentsOf, numbered } from "@/domain/present/moments";

const HEAD = 'diagram architecture\nweb "Web app | small"\napi "API"\ndb "Database"\nqueue "Queue"\n';

describe("presenting", () => {
  it("goes by the numbers on the connections", () => {
    const m = momentsOf(`${HEAD}2b. api -> queue : publish\n1. web -> api : GET /orders\n2a. api -> db : SQL`);
    expect(m).toEqual([
      { edges: [1], title: "Web app → API", text: "GET /orders", say: "Web app to API: GET /orders" },
      { edges: [2, 0], title: "API → Database, Queue", text: "SQL · publish", say: "API to Database, Queue: SQL, publish" },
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
