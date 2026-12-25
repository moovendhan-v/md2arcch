"use client";

import { useMutation } from "@tanstack/react-query";
import { GitBranch, GitPullRequest, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, ApiError, type PullState } from "@/services/api";
import { sameText, useDocuments, type RepoLink, type Space } from "@/stores/documents";
import { DiffView } from "./diff-view";
import type { SyncState } from "./use-sync";

/** Where the workspace lives on GitHub, and what needs doing about it. */
export function SyncBar({ space, text, state, pull, onRefresh }: { space: Space; /** The workspace as its file. */ text: string; state: SyncState; pull?: PullState; onRefresh(): void }) {
  const [resolving, setResolving] = useState(false);
  const link = space.link!;
  const dirty = !sameText(link.path, text, link.saved);
  const finished = pull && pull.state !== "open" && !!link.base;
  const remote = state.status === "behind" || state.status === "diverged" ? state : null;

  const next = (sha: string, content: string): RepoLink => ({ ...link, sha, saved: content });
  const store = useDocuments.getState;

  /** After a merge or close, follow the file on the branch the pull request targeted. */
  const back = useMutation({
    mutationFn: () => api.file(link.repo, link.path, link.base!),
    onSuccess: ({ sha, content }) => {
      const target: RepoLink = { repo: link.repo, path: link.path, branch: link.base!, sha, saved: content };
      if (!dirty) store().pull(space.id, target);
      // Local edits stay, to be committed on top.
      else store().link(space.id, target);
    },
    onError: (e) => {
      if (!(e instanceof ApiError && e.status === 404)) return void toast.error(`Could not read ${link.path} on ${link.base}: ${e.message}`);
      // Closed without merging a new file: there is nothing to follow any more.
      store().unlink(space.id);
      toast.info(`${link.path} is not on ${link.base}. Your workspace is kept in this browser only.`);
    },
  });

  const note =
    state.status === "behind" ? "Newer on GitHub"
    : state.status === "diverged" ? "Changed here and on GitHub"
    : state.status === "missing" ? "Not found on GitHub"
    : state.status === "error" ? state.message
    : dirty ? "Changes not saved to GitHub"
    : state.status === "current" ? "Up to date"
    : "";

  return (
    <div role="status" aria-label="GitHub sync" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1 text-xs">
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <GitBranch className="size-3.5 shrink-0" />
        <span className="truncate">{link.repo} · {link.branch} · {link.path}</span>
      </span>
      {link.pull && (
        <a href={link.pull.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 underline-offset-2 hover:underline">
          <GitPullRequest className="size-3.5" />#{link.pull.number} {pull?.state}
        </a>
      )}
      <span className={remote || state.status === "missing" || state.status === "error" ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>{note}</span>
      <div className="ml-auto flex items-center gap-1">
        {finished && <Button size="xs" variant="outline" disabled={back.isPending} onClick={() => back.mutate()}>Switch to {link.base}</Button>}
        {state.status === "behind" && <Button size="xs" onClick={() => store().pull(space.id, next(state.sha, state.content))}>Pull</Button>}
        {state.status === "diverged" && <Button size="xs" onClick={() => setResolving(true)}>Resolve</Button>}
        <Button size="icon-xs" variant="ghost" aria-label="Check GitHub again" onClick={onRefresh}><RefreshCw /></Button>
      </div>

      {state.status === "diverged" && (
        <Dialog open={resolving} onOpenChange={setResolving}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Which version do you want?</DialogTitle>
              <DialogDescription>Lines marked - are on GitHub; lines marked + are yours.</DialogDescription>
            </DialogHeader>
            <div className="min-w-0"><DiffView before={state.content} after={text} /></div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { store().pull(space.id, next(state.sha, state.content)); setResolving(false); }}>Use GitHub&apos;s</Button>
              {/* Keeps your text and accepts GitHub's version as the one the next commit replaces. */}
              <Button onClick={() => { store().link(space.id, next(state.sha, state.content)); setResolving(false); }}>Keep mine</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
