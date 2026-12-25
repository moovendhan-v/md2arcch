import { ICON_ID, iconPath, MAX_ICON } from "@/domain/icons/custom";
import { github } from "@/server/github";
import { BadRequest, signedIn, valid } from "@/server/http";
import { commitDiagram } from "@/server/sync";

/** Custom icons, each kept as a file of its own next to the diagrams. */
function icons(v: unknown) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 50) throw new BadRequest("Invalid icons");
  return v.map((i: { name?: unknown; svg?: unknown } | null) => {
    if (typeof i?.name !== "string" || !ICON_ID.test(i.name) || typeof i.svg !== "string" || !i.svg.startsWith("<svg") || i.svg.length > MAX_ICON) throw new BadRequest("Invalid icon");
    return { path: iconPath(i.name), content: i.svg };
  });
}

/** A picture of each page, in the folder of the file they belong to. */
function pictures(v: unknown, file: string) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 100) throw new BadRequest("Invalid pictures");
  const folder = file.slice(0, file.lastIndexOf("/") + 1);
  return v.map((p: { path?: unknown; svg?: unknown } | null) => {
    const path = valid.path(p?.path);
    if (!path.endsWith(".svg") || !path.startsWith(folder) || path.slice(folder.length).includes("/")) throw new BadRequest("Invalid picture");
    return { path, content: valid.text(p?.svg, "picture", 3_000_000) };
  });
}

export async function POST(req: Request) {
  return signedIn(async (s) => {
    const b = await req.json().catch(() => ({}));
    const path = valid.path(b.path);
    if (!/\.(md|arch)$/.test(path)) throw new BadRequest("The file name must end in .md");
    const branch = valid.branch(b.branch);
    const base = b.base ? valid.branch(b.base) : undefined;
    if (base === branch) throw new BadRequest("A pull request needs a branch other than the one it merges into");
    return commitDiagram(github(s.token), {
      repo: valid.repo(b.repo),
      branch,
      base,
      path,
      content: valid.text(b.content, "content", 1_000_000),
      pictures: pictures(b.pictures, path),
      extra: icons(b.icons),
      message: valid.text(b.message, "commit message", 250),
      sha: b.sha ? valid.text(b.sha, "sha", 64) : undefined,
    });
  });
}
