"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, type Repo } from "@/services/api";
import { isDirty, useDocuments } from "@/stores/documents";

export function OpenDialog({ open, onOpenChange }: { open: boolean; onOpenChange(v: boolean): void }) {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [filter, setFilter] = useState("");
  const repos = useQuery({ queryKey: ["repos"], queryFn: api.repos, enabled: open });
  const files = useQuery({ queryKey: ["diagrams", repo?.name, repo?.branch], queryFn: () => api.diagrams(repo!.name, repo!.branch), enabled: open && !!repo });
  const load = useMutation({
    mutationFn: async (path: string) => ({ path, ...(await api.file(repo!.name, path, repo!.branch)) }),
    onSuccess: ({ path, sha, content }) => {
      const s = useDocuments.getState();
      const known = s.docs.find((d) => d.link?.repo === repo!.name && d.link.path === path && d.link.branch === repo!.branch);
      const link = { repo: repo!.name, branch: repo!.branch, path, sha, saved: content };
      if (!known) s.add({ name: path.split("/").pop()!.replace(/\.arch$/, ""), source: content, link });
      else {
        s.select(known.id);
        // Never overwrite local edits.
        if (!isDirty(known)) s.pull(known.id, link);
        else if (known.link!.sha !== sha) toast.warning("This file also changed on GitHub. Your local edits are kept.");
      }
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const rows = repo ? (files.data ?? []) : (repos.data ?? []).map((r) => r.name);
  const shown = rows.filter((r) => r.toLowerCase().includes(filter.toLowerCase()));
  const query = repo ? files : repos;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{repo ? repo.name : "Open from GitHub"}</DialogTitle>
          <DialogDescription>{repo ? `.arch files on ${repo.branch}` : "Choose a repository"}</DialogDescription>
        </DialogHeader>
        {repo && <Button variant="ghost" className="self-start" onClick={() => { setRepo(null); setFilter(""); }}>← Repositories</Button>}
        <Input aria-label="Filter" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="flex max-h-72 flex-col overflow-auto">
          {shown.map((row) => (
            <li key={row}>
              <Button
                variant="ghost"
                className="w-full justify-start"
                disabled={load.isPending}
                onClick={() => {
                  if (repo) load.mutate(row);
                  else {
                    setRepo(repos.data!.find((r) => r.name === row)!);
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
        {query.data && !shown.length && <p className="text-sm text-muted-foreground">{repo ? "No .arch files yet. Use Commit to add one." : "No repositories match."}</p>}
      </DialogContent>
    </Dialog>
  );
}
