import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { github } = await import("../github");
const { blobSha, commitDiagram } = await import("../sync");
const { valid } = await import("../http");

/** Just enough of GitHub's git and pulls API, in memory. */
function fakeGitHub(initial: Record<string, string>) {
  const trees = new Map<string, Record<string, string>>([["t0", initial]]);
  const commits = new Map<string, string>([["c0", "t0"]]);
  const branches = new Map<string, string>([["main", "c0"]]);
  const pulls: { number: number; html_url: string; state: "open"; head: string }[] = [];
  const log: string[] = [];
  let pullsFail = false;

  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname.replace("/repos/o/r", ""));
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    const missing = () => json({ message: "Not Found" }, 404);
    if (method !== "GET") log.push(`${method} ${path}`);

    if (path.startsWith("/git/ref/heads/")) {
      const sha = branches.get(path.slice(15));
      return sha ? json({ object: { sha } }) : missing();
    }
    if (path.startsWith("/contents/")) {
      const content = trees.get(commits.get(u.searchParams.get("ref")!)!)![path.slice(10)];
      return content === undefined ? missing() : json({ sha: blobSha(content) });
    }
    if (method === "GET" && path.startsWith("/git/commits/")) return json({ tree: { sha: commits.get(path.slice(13)) } });
    if (path === "/git/trees") {
      const next = { ...trees.get(body.base_tree)! };
      for (const f of body.tree) next[f.path] = f.content;
      const same = [...trees].find(([, files]) => JSON.stringify(files) === JSON.stringify(next))?.[0];
      const sha = same ?? `t${trees.size}`;
      trees.set(sha, next);
      return json({ sha });
    }
    if (path === "/git/commits") {
      const sha = `c${commits.size}`;
      commits.set(sha, body.tree);
      return json({ sha });
    }
    if (path === "/git/refs") return json(branches.set(body.ref.replace("refs/heads/", ""), body.sha) && {});
    if (method === "PATCH") return json(branches.set(path.slice(16), body.sha) && {});
    if (path === "/pulls" && method === "GET") return json(pulls.filter((p) => `o:${p.head}` === u.searchParams.get("head")));
    if (path === "/pulls") {
      if (pullsFail) return json({ message: "Resource not accessible" }, 403);
      const pull = { number: pulls.length + 1, html_url: "https://github.com/o/r/pull/1", state: "open" as const, head: body.head };
      pulls.push(pull);
      return json(pull);
    }
    return missing();
  });

  const files = (branch: string) => trees.get(commits.get(branches.get(branch)!)!)!;
  return { branches, files, log, pulls, failPulls: () => (pullsFail = true) };
}

afterEach(() => vi.unstubAllGlobals());

const base = { repo: "o/r", path: "d/a.arch", message: "Update" };
const run = (input: Partial<Parameters<typeof commitDiagram>[1]> & { content: string; branch: string }) => commitDiagram(github("t"), { ...base, ...input });

describe("commitDiagram", () => {
  it("opens a pull request from a new branch with the diagram and picture in one commit", async () => {
    const gh = fakeGitHub({ "d/a.arch": "a -> b\n" });
    const r = await run({ branch: "md2arch/x", base: "main", content: "a -> c\n", pictures: [{ path: "d/a.svg", content: "<svg/>" }], sha: blobSha("a -> b\n") });
    expect(r).toMatchObject({ sha: blobSha("a -> c\n"), pull: { number: 1 } });
    expect(gh.files("md2arch/x")).toEqual({ "d/a.arch": "a -> c\n", "d/a.svg": "<svg/>" });
    expect(gh.files("main")).toEqual({ "d/a.arch": "a -> b\n" });
    expect(gh.log.filter((l) => l === "POST /git/commits")).toHaveLength(1);

    await run({ branch: "md2arch/x", base: "main", content: "a -> d\n", sha: r.sha });
    expect(gh.pulls).toHaveLength(1);
    expect(gh.files("md2arch/x")["d/a.arch"]).toBe("a -> d\n");
  });

  it.each([
    ["the file changed", { "d/a.arch": "theirs\n" }, blobSha("old\n")],
    ["the file appeared", { "d/a.arch": "theirs\n" }, undefined],
    ["the file was deleted", {}, blobSha("old\n")],
  ])("writes nothing when %s on GitHub", async (_, files, sha) => {
    const gh = fakeGitHub(files);
    await expect(run({ branch: "main", content: "mine\n", sha })).rejects.toMatchObject({ status: 409 });
    await expect(run({ branch: "md2arch/x", base: "main", content: "mine\n", sha })).rejects.toMatchObject({ status: 409 });
    expect(gh.log).toEqual([]);
    expect(gh.branches.has("md2arch/x")).toBe(false);
  });

  it("makes no empty commit", async () => {
    const gh = fakeGitHub({ "d/a.arch": "a\n" });
    await run({ branch: "main", content: "a\n", sha: blobSha("a\n") });
    expect(gh.log).toEqual(["POST /git/trees"]);
  });

  it("reports a failed pull request without losing the commit", async () => {
    const gh = fakeGitHub({});
    gh.failPulls();
    const r = await run({ branch: "md2arch/x", base: "main", content: "a\n" });
    expect(r.pullError).toBe("Resource not accessible");
    expect(gh.files("md2arch/x")["d/a.arch"]).toBe("a\n");
  });

  it("needs an existing branch for a direct commit", async () => {
    fakeGitHub({});
    await expect(run({ branch: "nope", content: "a" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("branch names", () => {
  it.each(["-x", "a b", "a..b", "/a", "a/", "a//b", "a~1", "a:b", "a@{1}", "a[", "a\\b", ""])("rejects %j", (v) => expect(() => valid.branch(v)).toThrow());
  it.each(["main", "md2arch/web-1a2b", "feat/x.y_z"])("accepts %j", (v) => expect(valid.branch(v)).toBe(v));
});
