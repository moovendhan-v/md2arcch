import "server-only";
import { NextResponse } from "next/server";
import { GitHubError } from "./github";
import { getSession, type Session } from "./session";

export class BadRequest extends Error {}

/** Values that end up in a GitHub API URL are checked before use. */
export const valid = {
  repo(v: unknown): string {
    if (typeof v !== "string" || !/^[\w-]+\/[\w.-]+$/.test(v) || /\/\.{1,2}$/.test(v)) throw new BadRequest("Repository must look like owner/name");
    return v;
  },
  path(v: unknown): string {
    if (typeof v !== "string" || !v || v.length > 500 || v.split("/").some((s) => !s || s === "." || s === "..")) throw new BadRequest("Invalid file path");
    return v;
  },
  branch(v: unknown): string {
    if (typeof v !== "string" || !v || v.length > 200 || /[\s~^:?*[\\]|\.\.|\/\/|^[-/]|[/.]$|@\{/.test(v)) throw new BadRequest("Invalid branch name");
    return v;
  },
  text(v: unknown, name: string, max = 200): string {
    if (typeof v !== "string" || !v.trim() || v.length > max) throw new BadRequest(`Invalid ${name}`);
    return v;
  },
};

/** Run a handler and turn failures into JSON errors. */
export async function respond(run: () => Promise<unknown>) {
  try {
    return NextResponse.json(await run());
  } catch (e) {
    const status = e instanceof GitHubError ? e.status : e instanceof BadRequest ? 400 : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Request failed" }, { status });
  }
}

export const signedIn = (run: (s: Session) => Promise<unknown>) =>
  respond(async () => {
    const session = await getSession();
    if (!session) throw new GitHubError(401, "Sign in with GitHub first");
    return run(session);
  });
