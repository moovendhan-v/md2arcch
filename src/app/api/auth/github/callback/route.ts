import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { github } from "@/server/github";
import { consumeState, setSession } from "@/server/session";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const home = (err?: string) => NextResponse.redirect(new URL(err ? `/?auth_error=${encodeURIComponent(err)}` : "/", url.origin));
  if (url.searchParams.get("error")) return home("Authorization was cancelled");
  if (!(await consumeState(url.searchParams.get("state")))) return home("Sign-in expired. Try again.");
  const code = url.searchParams.get("code");
  if (!code) return home("Missing authorization code");

  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: env.githubClientId(), client_secret: env.githubClientSecret(), code, redirect_uri: `${url.origin}/api/auth/github/callback` }),
  });
  const tok = (await res.json().catch(() => ({}))) as { access_token?: string; scope?: string };
  if (!tok.access_token) return home("GitHub sign-in failed");
  const user = await github(tok.access_token).user();
  await setSession({ token: tok.access_token, login: user.login, name: user.name || user.login, avatar: user.avatar_url, scope: tok.scope || "", since: Date.now() });
  return home();
}
