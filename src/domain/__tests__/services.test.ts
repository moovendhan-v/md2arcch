import { describe, expect, it } from "vitest";
import { SERVICES, search, servicesFor, suggest } from "@/data/services";
import { TEMPLATES } from "@/data/templates";
import { parse } from "@/domain/dsl/parse";
import { ICON_NAMES } from "@/domain/icons/registry";

const names = (q: string) => search(SERVICES, q).map((s) => s.key);

describe("services", () => {
  it("have unique keys and icons that exist", () => {
    expect(new Set(SERVICES.map((s) => s.key)).size).toBe(SERVICES.length);
    for (const s of SERVICES) if (s.icon) expect(ICON_NAMES).toContain(s.icon);
    const listed = new Set(SERVICES.map((s) => s.icon));
    expect(ICON_NAMES.filter((n) => !listed.has(n))).toEqual([]);
  });

  it("are found by name, nickname and cloud", () => {
    expect(names("lambda")[0]).toBe("aws-lambda");
    expect(names("alb")[0]).toBe("aws-elb");
    expect(names("azure queue")).toContain("azure-service-bus");
    expect(names("vpc")[0]).toBe("aws:VPC");
    expect(names("s3")[0]).toBe("aws-s3");
    expect(names("nothing like this")).toEqual([]);
    expect(servicesFor("erd").map((s) => s.name)).toEqual(["Table"]);
  });

  it("suggest what fits the cloud in use", () => {
    expect(suggest("azure-functions", []).every((s) => s.provider === "azure")).toBe(true);
    expect(suggest("users", ["gcp-cloud-run"]).every((s) => s.provider === "gcp")).toBe(true);
    expect(suggest("aws-lambda", []).map((s) => s.name)).toContain("DynamoDB");
  });

  it.each(TEMPLATES)("sample $id is free of problems and unknown icons", ({ source }) => {
    const { diagram, problems } = parse(source);
    expect(problems).toEqual([]);
    for (const n of [...diagram.nodes, ...diagram.groups]) if (n.icon) expect(ICON_NAMES).toContain(n.icon);
    for (const n of diagram.nodes) expect(diagram.edges.some((e) => e.from === n.id || e.to === n.id)).toBe(true);
  });
});
