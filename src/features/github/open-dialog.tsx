"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, type Repo } from "@/services/api";
import { useUi } from "@/stores/ui";
import { inOrder } from "./files";
import { openFile } from "./open-file";

export function OpenDialog({ open, onOpenChange }: { open: boolean; onOpenChange(v: boolean): void }) {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [filter, setFilter] = useState("");
  const repos = useQuery({ queryKey: ["repos"], queryFn: api.repos, enabled: open });
  const files = useQuery({ queryKey: ["diagrams", repo?.name, repo?.branch], queryFn: () => api.diagrams(repo!.name, repo!.branch), enabled: open && !!repo });
  const load = useMutation({
    mutationFn: async (path: string) => ({ path, ...(await api.file(repo!.name, path, repo!.branch)) }),
    onSuccess: ({ path, sha, content }) => {
      openFile({ repo: repo!.name, branch: repo!.branch, path, sha, saved: content });
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const rows = repo ? inOrder(files.data ?? []) : (repos.data ?? []).map((r) => r.name);
  const shown = rows.filter((r) => r.toLowerCase().includes(filter.toLowerCase()));
  const query = repo ? files : repos;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{repo ? repo.name : "Open from GitHub"}</DialogTitle>
          <DialogDescription>{repo ? `Markdown files on ${repo.branch}. Any of them can hold diagrams.` : "Choose a repository"}</DialogDescription>
        </DialogHeader>
        {repo && <Button variant="ghost" className="self-start" onClick={() => { setRepo(null); setFilter(""); }}>← Repositories</Button>}
        <Input aria-label="Filter" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="flex max-h-72 flex-col overflow-auto">
          {shown.slice(0, 200).map((row) => (
            <li key={row}>
              <Button
                variant="ghost"
                className="w-full justify-start"
                disabled={load.isPending}
                onClick={() => {
                  if (repo) load.mutate(row);
                  else {
                    setRepo(repos.data!.find((r) => r.name === row)!);
                    // It gets a place in the sidebar, for the workspaces to come.
                    const { repos: pinned, set } = useUi.getState();
                    if (!pinned.includes(row)) set({ repos: [...pinned, row] });
                    setFilter("");
                  }
                }}
              >
                {row}
              </Button>
            </li>
          ))}
        </ul>
        {query.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {query.error && <p role="alert" className="text-sm text-destructive">{query.error.message}</p>}
        {query.data && !shown.length && <p className="text-sm text-muted-foreground">{repo ? "No Markdown files yet. Save a workspace to add one." : "No repositories match."}</p>}
      </DialogContent>
    </Dialog>
  );
}
