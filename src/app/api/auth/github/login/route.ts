import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { issueState } from "@/server/session";

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  if (!env.authConfigured()) return NextResponse.redirect(new URL("/?auth_error=GitHub+sign-in+is+not+configured", origin));
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: env.githubClientId(),
    redirect_uri: `${origin}/api/auth/github/callback`,
    scope: "repo read:user",
    state: await issueState(),
  }).toString();
  return NextResponse.redirect(url);
}
