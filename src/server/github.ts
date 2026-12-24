import "server-only";

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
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

  const contents = (repo: string, path: string) => `/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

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
    async commit(repo: string, path: string, input: { branch: string; message: string; content: string; sha?: string }) {
      const res = await call<{ content: { sha: string }; commit: { html_url: string } }>(contents(repo, path), {
        method: "PUT",
        body: JSON.stringify({ ...input, content: Buffer.from(input.content, "utf8").toString("base64") }),
      });
      return { sha: res.content.sha, url: res.commit.html_url };
    },
  };
}
