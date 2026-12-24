import { github } from "@/server/github";
import { signedIn, valid } from "@/server/http";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return signedIn(async (s) => {
    const { tree } = await github(s.token).tree(valid.repo(q.get("repo")), valid.text(q.get("branch"), "branch"));
    return tree.filter((f) => f.type === "blob" && f.path.endsWith(".arch")).map((f) => f.path);
  });
}
