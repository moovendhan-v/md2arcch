import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { github } = await import("../github");
const { valid } = await import("../http");

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
afterEach(() => vi.unstubAllGlobals());

describe("github client", () => {
  it("decodes file content and encodes the path", async () => {
    const fetch = reply({ sha: "abc", encoding: "base64", content: Buffer.from("a -> b ✓").toString("base64") });
    vi.stubGlobal("fetch", fetch);
    expect(await github("t").file("o/r", "docs/my file.arch", "feat/x")).toEqual({ sha: "abc", content: "a -> b ✓" });
    expect(fetch).toHaveBeenCalledWith("https://api.github.com/repos/o/r/contents/docs/my%20file.arch?ref=feat%2Fx", expect.anything());
  });

  it("surfaces GitHub errors with their status", async () => {
    vi.stubGlobal("fetch", reply({ message: "Not Found" }, 404));
    await expect(github().repo("o/r")).rejects.toMatchObject({ status: 404, message: "Not Found" });
  });
});

describe("request validation", () => {
  it.each(["../x", "a/..", "a/b/c", "a b/c", ""])("rejects repository %j", (v) => expect(() => valid.repo(v)).toThrow());
  it.each(["../x", "a//b", "/a", "a/./b"])("rejects path %j", (v) => expect(() => valid.path(v)).toThrow());
  it("accepts normal values", () => {
    expect(valid.repo("moovendhan-v/md2arcch")).toBe("moovendhan-v/md2arcch");
    expect(valid.path(".github/a.arch")).toBe(".github/a.arch");
  });
});
