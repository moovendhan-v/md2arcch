import { describe, expect, it } from "vitest";
import { register } from "@utcp/http";
import { UtcpManualSerializer } from "@utcp/sdk";
import { LLMS, LLMS_FULL, MANUAL } from "@/domain/agent/pages";
import { parse } from "@/domain/dsl/parse";
import { ICON_NAMES } from "@/domain/icons/registry";
import { parseBook } from "@/domain/workspace/markdown";

describe("what AI tools read", () => {
  it("has examples that are right", () => {
    const blocks = [...LLMS_FULL.matchAll(/^```\n(diagram [\s\S]*?)^```$/gm)].map((m) => m[1]);
    expect(blocks.length).toBe(2);
    const file = /^````md\n([\s\S]*?)^````$/m.exec(LLMS_FULL)![1];
    const { pages } = parseBook(file);
    expect(pages.map((p) => p.name)).toEqual(["Checkout"]);
    for (const source of [...blocks, pages[0].source]) {
      const { problems, diagram } = parse(source);
      expect(problems).toEqual([]);
      for (const { icon } of [...diagram.nodes, ...diagram.groups]) if (icon) expect(ICON_NAMES).toContain(icon);
    }
  });
  it("leads to pages that exist", () => {
    const ours = (LLMS + LLMS_FULL).matchAll(/https:\/\/md2arch\.cybertechmind\.com\/([\w.-]+)/g);
    expect([...new Set([...ours].map((m) => m[1].replace(/\.$/, "")))].sort()).toEqual(["icons.txt", "llms-full.txt", "utcp.json"]);
  });
  it("is a manual that UTCP clients accept", () => {
    register();
    expect(new UtcpManualSerializer().validateDict(MANUAL as never).tools.map((t) => t.name)).toEqual(["get_syntax", "list_icons"]);
  });
});
