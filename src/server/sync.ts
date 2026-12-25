import "server-only";
import { createHash } from "node:crypto";
import { GitHubError, type github } from "./github";

export interface CommitInput {
  repo: string;
  /** Branch to write to. */
  branch: string;
  /** Set to open a pull request from `branch` into `base`. */
  base?: string;
  path: string;
  content: string;
  /** Rendered picture, committed next to the diagram. */
  svg?: string;
  /** Other files the diagram needs. */
  extra?: { path: string; content: string }[];
  message: string;
  /** Blob sha the file is expected to have; absent for a new file. */
  sha?: string;
}

export interface CommitResult {
  sha: string;
  url: string;
  pull?: { number: number; url: string };
  /** The commit succeeded but the pull request could not be opened. */
  pullError?: string;
}

/** The id git gives this content, so no extra request is needed to learn it. */
export const blobSha = (content: string) => createHash("sha1").update(`blob ${Buffer.byteLength(content)}\0${content}`).digest("hex");

export const svgPath = (path: string) => path.replace(/\.arch$/, "") + ".svg";

/** One commit holding the diagram (and its picture), optionally with a pull request. */
export async function commitDiagram(gh: ReturnType<typeof github>, input: CommitInput): Promise<CommitResult> {
  const { repo, branch, base, path, content, svg, message } = input;
  const head = await gh.head(repo, branch);
  // A pull request may start a new branch; a direct commit needs an existing one.
  const from = head ?? (base ? await gh.head(repo, base) : null);
  if (!from) throw new GitHubError(404, `Branch ${base ?? branch} was not found`);

  const sha = blobSha(content);
  const current = await gh.blob(repo, path, from);
  if (current !== (input.sha ?? null) && current !== sha)
    throw new GitHubError(409, current ? `${path} on ${head ? branch : base} differs from the version you started from` : `${path} no longer exists on ${head ? branch : base}`);

  const files = [{ path, content }, ...(svg ? [{ path: svgPath(path), content: svg }] : []), ...(input.extra ?? [])];
  const parentTree = await gh.tipTree(repo, from);
  const tree = await gh.createTree(repo, parentTree, files);
  // No empty commits when nothing changed.
  const commit = tree === parentTree ? from : await gh.createCommit(repo, message, tree, from);
  if (!head) await gh.createBranch(repo, branch, commit);
  else if (commit !== head) await gh.moveBranch(repo, branch, commit);

  const result: CommitResult = { sha, url: `https://github.com/${repo}/commit/${commit}` };
  if (base) {
    try {
      const pull =
        (await gh.openPulls(repo, branch, base))[0] ??
        (await gh.createPull(repo, { title: message, head: branch, base, body: `Updates \`${path}\`.${svg ? `\n\nRendered: \`${svgPath(path)}\`` : ""}` }));
      result.pull = { number: pull.number, url: pull.html_url };
    } catch (e) {
      result.pullError = e instanceof Error ? e.message : "Could not open the pull request";
    }
  }
  return result;
}
