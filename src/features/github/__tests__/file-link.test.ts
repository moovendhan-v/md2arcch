import { describe, expect, it } from "vitest";
import { pageOf, readFileLink, withoutFileLink } from "@/features/github/file-link";

describe("links to a file", () => {
  it("reads the file, and leaves out what isn't one", () => {
    expect(readFileLink("?repo=ada/shop&file=docs/architecture/a%20b.md&branch=next&picture=a.x.svg")).toEqual({ repo: "ada/shop", path: "docs/architecture/a b.md", branch: "next", picture: "a.x.svg" });
    expect(readFileLink("?repo=ada/shop&file=x.arch")).toMatchObject({ path: "x.arch", branch: undefined });
    for (const bad of ["", "?repo=ada&file=a.md", "?repo=ada/shop", "?repo=ada/shop&file=../a.md", "?repo=ada/shop&file=/a.md", "?repo=ada/shop&file=a.png"]) expect(readFileLink(bad), bad).toBeNull();
  });
  it("takes only the link out of the address", () => {
    expect(withoutFileLink("https://x.dev/?repo=a/b&file=c.md&picture=d&branch=e&z=1#k")).toBe("/?z=1#k");
  });
  it("finds the page of a picture", () => {
    const pages = [{ name: "Overview" }, { name: "Check out" }, { name: "Check out" }];
    expect(pageOf("docs/shop.md", pages, "shop.check-out.svg")).toBe(1);
    expect(pageOf("docs/shop.md", pages, "shop.check-out-2.svg")).toBe(2);
    expect(pageOf("docs/shop.md", pages, "gone.svg")).toBe(0);
    expect(pageOf("docs/shop.md", pages)).toBe(0);
  });
});
