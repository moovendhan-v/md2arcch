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

export async function POST(req: Request) {
  return signedIn(async (s) => {
    const b = await req.json().catch(() => ({}));
    const path = valid.path(b.path);
    if (!path.endsWith(".arch")) throw new BadRequest("The file name must end in .arch");
    const branch = valid.branch(b.branch);
    const base = b.base ? valid.branch(b.base) : undefined;
    if (base === branch) throw new BadRequest("A pull request needs a branch other than the one it merges into");
    return commitDiagram(github(s.token), {
      repo: valid.repo(b.repo),
      branch,
      base,
      path,
      content: valid.text(b.content, "content", 500_000),
      svg: b.svg ? valid.text(b.svg, "picture", 3_000_000) : undefined,
      extra: icons(b.icons),
      message: valid.text(b.message, "commit message", 250),
      sha: b.sha ? valid.text(b.sha, "sha", 64) : undefined,
    });
  });
}
