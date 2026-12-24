import "server-only";

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Pull {
  number: number;
  html_url: string;
  state: "open" | "closed";
  merged?: boolean;
}

const segments = (s: string) => s.split("/").map(encodeURIComponent).join("/");

async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

/** Thin GitHub REST client. Without a token only public repositories are readable. */
export function github(token?: string) {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`https://api.github.com${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "md2arch",
        "x-github-api-version": "2022-11-28",
        ...(token && { authorization: `Bearer ${token}` }),
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const limited = res.headers.get("x-ratelimit-remaining") === "0";
      throw new GitHubError(res.status, limited ? "GitHub rate limit reached. Sign in or try again later." : (body as { message?: string }).message || res.statusText);
    }
    return body as T;
  }

  const post = <T>(path: string, body: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(body) });
  const contents = (repo: string, path: string) => `/repos/${repo}/contents/${segments(path)}`;

  return {
    user: () => call<{ login: string; name: string | null; avatar_url: string }>("/user"),
    repos: () => call<{ full_name: string; private: boolean; default_branch: string }[]>("/user/repos?per_page=100&sort=pushed"),
    repo: (repo: string) => call<{ default_branch: string; name: string }>(`/repos/${repo}`),
    tree: (repo: string, branch: string) =>
      call<{ tree: { path: string; type: string }[]; truncated: boolean }>(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`),
    async file(repo: string, path: string, branch: string) {
      const f = await call<{ content: string; encoding: string; sha: string }>(`${contents(repo, path)}?ref=${encodeURIComponent(branch)}`);
      if (f.encoding !== "base64") throw new GitHubError(413, `${path} is too large to read`);
      return { sha: f.sha, content: Buffer.from(f.content, "base64").toString("utf8") };
    },
    /** Head commit of a branch, or null when there is no such branch. */
    async head(repo: string, branch: string): Promise<string | null> {
      const ref = await orNull(call<{ object: { sha: string } }>(`/repos/${repo}/git/ref/heads/${segments(branch)}`));
      return ref?.object.sha ?? null;
    },
    /** Blob sha of a file at a commit, or null when it does not exist. */
    async blob(repo: string, path: string, ref: string): Promise<string | null> {
      const f = await orNull(call<{ sha: string }>(`${contents(repo, path)}?ref=${encodeURIComponent(ref)}`));
      return f?.sha ?? null;
    },
    tipTree: async (repo: string, commit: string) => (await call<{ tree: { sha: string } }>(`/repos/${repo}/git/commits/${commit}`)).tree.sha,
    createTree: async (repo: string, base: string, files: { path: string; content: string }[]) =>
      (await post<{ sha: string }>(`/repos/${repo}/git/trees`, { base_tree: base, tree: files.map((f) => ({ ...f, mode: "100644", type: "blob" })) })).sha,
    createCommit: async (repo: string, message: string, tree: string, parent: string) =>
      (await post<{ sha: string }>(`/repos/${repo}/git/commits`, { message, tree, parents: [parent] })).sha,
    createBranch: (repo: string, branch: string, sha: string) => post(`/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha }),
    /** Fast-forward only, so a commit pushed meanwhile is never lost. */
    moveBranch: (repo: string, branch: string, sha: string) =>
      call(`/repos/${repo}/git/refs/heads/${segments(branch)}`, { method: "PATCH", body: JSON.stringify({ sha, force: false }) }),
    openPulls: (repo: string, branch: string, base: string) =>
      call<Pull[]>(`/repos/${repo}/pulls?${new URLSearchParams({ head: `${repo.split("/")[0]}:${branch}`, base, state: "open" })}`),
    createPull: (repo: string, input: { title: string; head: string; base: string; body: string }) => post<Pull>(`/repos/${repo}/pulls`, input),
    pull: (repo: string, number: number) => call<Pull>(`/repos/${repo}/pulls/${number}`),
  };
}
