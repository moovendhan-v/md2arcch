import { describe, expect, it } from "vitest";
import { decodeShare, encodeShare, type Shared } from "@/domain/share/codec";

const shared: Shared = { v: 1, name: "Shop – ünï", md: "# Shop\n\n```md2arch\na -> b\n```\n", page: 1, view: "document", icons: [{ icon: "custom:logo", name: "Logo", svg: "<svg/>" }] };
const raw = async (value: unknown) => encodeShare(value as Shared);

describe("share links", () => {
  it("bring back what was shared, in letters an address can hold", async () => {
    const token = await encodeShare(shared);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeShare(token)).toEqual(shared);
  });
  it("need the password they were made with", async () => {
    const token = await encodeShare(shared, "secret words");
    await expect(decodeShare(token)).rejects.toMatchObject({ reason: "password" });
    await expect(decodeShare(token, "secret")).rejects.toMatchObject({ reason: "wrong-password" });
    expect((await decodeShare(token, "secret words")).md).toBe(shared.md);
  });
  it("end when they should", async () => {
    const token = await encodeShare({ ...shared, expires: 1000 });
    expect((await decodeShare(token, "", 999)).name).toBe(shared.name);
    await expect(decodeShare(token, "", 1001)).rejects.toMatchObject({ reason: "expired" });
  });
  it("are not trusted", async () => {
    for (const bad of ["", "x", "%%%", "AQ", "AQAAAA", (await encodeShare(shared)).slice(0, -8)]) await expect(decodeShare(bad), bad).rejects.toMatchObject({ reason: "damaged" });
    await expect(decodeShare(await raw(null))).rejects.toMatchObject({ reason: "damaged" });
    await expect(decodeShare(await raw({ md: 5 }))).rejects.toMatchObject({ reason: "damaged" });
    await expect(decodeShare(`Ag${(await encodeShare(shared)).slice(2)}`)).rejects.toMatchObject({ reason: "newer" });
    await expect(decodeShare(await raw({ md: "x".repeat(9_000_000) }))).rejects.toMatchObject({ reason: "damaged" });
    expect(await decodeShare(await raw({ md: "x", name: 3, icons: [null, { icon: "other:x", name: "", svg: "" }, 4], page: "2", view: "odd", expires: "never" }))).toEqual({ v: 1, md: "x", name: "Shared diagram", icons: [], page: 0, view: "diagram", expires: undefined });
  });
});
