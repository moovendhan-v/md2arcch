import { github } from "@/server/github";
import { signedIn } from "@/server/http";

export async function GET() {
  return signedIn(async (s) => (await github(s.token).repos()).map((r) => ({ name: r.full_name, private: r.private, branch: r.default_branch })));
}
