import { github } from "@/server/github";
import { signedIn, valid } from "@/server/http";

export async function POST(req: Request) {
  return signedIn(async (s) => {
    const b = await req.json().catch(() => ({}));
    return github(s.token).commit(valid.repo(b.repo), valid.path(b.path), {
      branch: valid.text(b.branch, "branch"),
      message: valid.text(b.message, "commit message", 500),
      content: valid.text(b.content, "content", 500_000),
      sha: b.sha ? valid.text(b.sha, "sha", 64) : undefined,
    });
  });
}
