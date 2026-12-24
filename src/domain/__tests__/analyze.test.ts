import { describe, expect, it } from "vitest";
import { analyze, type RepoSource } from "@/domain/analyze";
import { parse } from "@/domain/dsl/parse";
import { layout } from "@/domain/layout";

const repo = (files: Record<string, string>): RepoSource => ({ name: "shop", paths: Object.keys(files), read: async (p) => files[p] });

const files = repo({
  "package.json": JSON.stringify({ name: "shop", dependencies: { next: "1", pg: "1", stripe: "1" } }),
  "node_modules/x/package.json": JSON.stringify({ dependencies: { mongodb: "1" } }),
  "docker-compose.yml": "services:\n  web:\n    image: node\n    depends_on: [db]\n  db:\n    image: postgres:16\n",
  "prisma/schema.prisma": `
    model User {
      id    String @id
      posts Post[]
    }
    model Post {
      id       String  @id
      title    String? // optional
      author   User    @relation(fields: [authorId], references: [id])
      authorId String
    }`,
  ".github/workflows/ci.yml": 'name: CI\non: [push]\njobs:\n  test: {}\n  deploy:\n    needs: test\n    name: Deploy to ${{ matrix.env }}\n',
});

async function run(kind: Parameters<typeof analyze>[0]) {
  const { source } = await analyze(kind, files);
  const { diagram, problems } = parse(source);
  expect(problems).toEqual([]);
  await layout(diagram);
  return diagram;
}

describe("analyze", () => {
  it("draws apps, their services and compose dependencies", async () => {
    const d = await run("architecture");
    expect(d.nodes.map((n) => n.id).sort()).toEqual(["app_root", "dc_db", "dc_web", "postgres", "stripe"]);
    expect(d.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(["app_root>postgres", "app_root>stripe", "dc_web>dc_db"]);
  });

  it("turns Prisma relations into one edge each", async () => {
    const d = await run("erd");
    expect(d.edges).toMatchObject([{ from: "Post", to: "User", label: "authorId" }]);
    expect(d.nodes.find((n) => n.id === "Post")!.fields!.map((f) => f.name)).toEqual(["id", "title", "authorId"]);
  });

  it("follows job dependencies", async () => {
    const d = await run("pipeline");
    expect(d.edges.map((e) => `${e.from}>${e.to}`)).toEqual(["wf0_on>wf0_test", "wf0_test>wf0_deploy"]);
    expect(d.nodes.map((n) => n.label)).toContain("deploy");
  });

  it("says why nothing could be drawn", async () => {
    await expect(analyze("erd", repo({}))).rejects.toThrow("No Prisma models");
  });
});
