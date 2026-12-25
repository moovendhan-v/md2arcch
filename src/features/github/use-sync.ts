"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, ApiError } from "@/services/api";
import { sameText, useDocuments, type Space } from "@/stores/documents";

export type SyncState =
  | { status: "none" | "current" }
  | { status: "behind" | "diverged"; sha: string; content: string }
  | { status: "missing" }
  | { status: "error"; message: string };

/** Compare a workspace, as the text of its file, with that file on GitHub, and follow its pull request. */
export function useSync(space: Space, text: string, signedIn: boolean) {
  const link = space.link;
  const enabled = signedIn && !!link;
  const remote = useQuery({
    queryKey: ["remote", link?.repo, link?.branch, link?.path],
    queryFn: () => api.file(link!.repo, link!.path, link!.branch),
    enabled,
    staleTime: 0,
  });
  const pull = useQuery({
    queryKey: ["pull", link?.repo, link?.pull?.number],
    queryFn: () => api.pull(link!.repo, link!.pull!.number),
    enabled: enabled && !!link.pull,
    staleTime: 0,
  });

  const file = remote.data;
  let state: SyncState = { status: "none" };
  if (enabled) {
    if (remote.error) state = remote.error instanceof ApiError && remote.error.status === 404 ? { status: "missing" } : { status: "error", message: remote.error.message };
    // Cached data from an earlier visit may be old; wait until it has been read again.
    else if (file && remote.isFetchedAfterMount) {
      if (file.sha === link.sha) state = { status: "current" };
      else state = { status: sameText(link.path, text, link.saved) ? "behind" : "diverged", ...file };
    }
  }

  // Both sides ended up with the same text: nothing to decide.
  const identical = (state.status === "behind" || state.status === "diverged") && sameText(link!.path, state.content, text);
  useEffect(() => {
    if (identical && file && link) useDocuments.getState().link(space.id, { ...link, sha: file.sha, saved: file.content });
  }, [identical, file, link, space.id]);

  return { state: identical ? ({ status: "current" } as const) : state, pull: link?.pull ? pull.data : undefined, refresh: () => void Promise.all([remote.refetch(), link?.pull && pull.refetch()]) };
}
