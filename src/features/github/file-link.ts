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

/** `?repo=owner/name` alone asks for a new workspace for that repository. */
export function readNewLink(search: string): string | null {
  const q = new URLSearchParams(search);
  const repo = q.get("repo") ?? "";
  return !q.has("file") && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
}

/** Where to use a saved picture: a new deck or document in the same repository, in the same suite. */
export function placesFor(here: { protocol: string; host: string }, repo: string, picture: string) {
  const suite = /^arch\./.test(here.host);
  const at = (app: "slides" | "docs") => `${suite ? `${here.protocol}//${here.host.replace(/^arch\./, `${app}.`)}` : `https://md2${app}.cybertechmind.com`}/app?${new URLSearchParams({ repo, diagram: picture })}`;
  return { deck: at("slides"), document: at("docs") };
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
