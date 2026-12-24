import { github } from "@/server/github";
import { BadRequest, signedIn, valid } from "@/server/http";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return signedIn(async (s) => {
    const number = Number(q.get("number"));
    if (!Number.isInteger(number) || number < 1) throw new BadRequest("Invalid pull request number");
    const p = await github(s.token).pull(valid.repo(q.get("repo")), number);
    return { number: p.number, url: p.html_url, state: p.merged ? "merged" : p.state };
  });
}
