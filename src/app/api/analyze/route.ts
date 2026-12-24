import { analyze, ANALYSES, type Analysis } from "@/domain/analyze";
import { github } from "@/server/github";
import { BadRequest, respond, valid } from "@/server/http";
import { env } from "@/server/env";
import { getSession } from "@/server/session";

/** Build a diagram from a repository. Public repositories work without signing in. */
export async function POST(req: Request) {
  return respond(async () => {
    const b = await req.json().catch(() => ({}));
    const repo = valid.repo(b.repo);
    if (!ANALYSES.includes(b.kind)) throw new BadRequest("Unknown analysis");

    const session = env.authConfigured() ? await getSession() : null;
    const gh = github(session?.token);
    const info = await gh.repo(repo);
    const branch = b.branch ? valid.text(b.branch, "branch") : info.default_branch;
    const { tree } = await gh.tree(repo, branch);
    try {
      return await analyze(b.kind as Analysis, {
        name: info.name,
        paths: tree.filter((f) => f.type === "blob").map((f) => f.path),
        read: async (path) => (await gh.file(repo, path, branch)).content,
      });
    } catch (e) {
      if (e instanceof Error && e.constructor === Error) throw new BadRequest(e.message);
      throw e;
    }
  });
}
