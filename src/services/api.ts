import type { Analysis, AnalysisResult } from "@/domain/analyze/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || res.statusText);
  return data as T;
}

export interface Me {
  configured: boolean;
  user: { login: string; name: string; avatar: string } | null;
}
export interface Repo {
  name: string;
  private: boolean;
  branch: string;
}

export interface PullState {
  number: number;
  url: string;
  state: "open" | "closed" | "merged";
}

const q = (params: Record<string, string>) => new URLSearchParams(params).toString();

export const api = {
  me: () => call<Me>("/api/auth/me"),
  logout: () => call("/api/auth/logout", {}),
  repos: () => call<Repo[]>("/api/github/repos"),
  diagrams: (repo: string, branch: string) => call<string[]>(`/api/github/tree?${q({ repo, branch })}`),
  file: (repo: string, path: string, branch: string) => call<{ sha: string; content: string }>(`/api/github/file?${q({ repo, path, branch })}`),
  commit: (input: { repo: string; branch: string; base?: string; path: string; message: string; content: string; pictures?: { path: string; svg: string }[]; icons?: { name: string; svg: string }[]; sha?: string }) =>
    call<{ sha: string; url: string; pull?: { number: number; url: string }; pullError?: string }>("/api/github/commit", input),
  pull: (repo: string, number: number) => call<PullState>(`/api/github/pull?${q({ repo, number: String(number) })}`),
  analyze: (input: { repo: string; kind: Analysis }) => call<AnalysisResult>("/api/analyze", input),
};
