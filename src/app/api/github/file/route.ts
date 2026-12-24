import { github } from "@/server/github";
import { signedIn, valid } from "@/server/http";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return signedIn((s) => github(s.token).file(valid.repo(q.get("repo")), valid.path(q.get("path")), valid.text(q.get("branch"), "branch")));
}
