import { picturePaths, type Page } from "@/domain/workspace/markdown";

/** A file that a link asks for: `?repo=owner/name&file=docs/architecture/shop.md`. */
export interface FileLink {
  repo: string;
  path: string;
  /** The repository's default branch, unless given. */
  branch?: string;
  /** The file name of a page's picture, to open that page. */
  picture?: string;
}

const PARAMS = ["repo", "file", "branch", "picture"];

export function readFileLink(search: string): FileLink | null {
  const q = new URLSearchParams(search);
  const repo = q.get("repo") ?? "";
  const path = q.get("file") ?? "";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/\.(md|arch)$/i.test(path) || path.split("/").some((p) => !p || p === "." || p === "..")) return null;
  return { repo, path, branch: q.get("branch") || undefined, picture: q.get("picture") || undefined };
}

/** The address without the link, so that a reload shows what is open by then. */
export function withoutFileLink(href: string): string {
  const url = new URL(href);
  for (const p of PARAMS) url.searchParams.delete(p);
  return url.pathname + url.search + url.hash;
}

/** Which page a picture shows. */
export function pageOf(path: string, pages: Pick<Page, "name">[], picture?: string): number {
  return Math.max(0, picturePaths(path, pages).findIndex((p) => p.split("/").pop() === picture));
}
