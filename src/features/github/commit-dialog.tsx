"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toId } from "@/domain/dsl/write";
import { api } from "@/services/api";
import { useDocuments, type Doc } from "@/stores/documents";

/** Mounted only while open, so the fields start from the current document. */
export function CommitDialog({ doc, onClose }: { doc: Doc; onClose(): void }) {
  const client = useQueryClient();
  const repos = useQuery({ queryKey: ["repos"], queryFn: api.repos });
  const [repo, setRepo] = useState(doc.link?.repo ?? "");
  const [branch, setBranch] = useState(doc.link?.branch ?? "");
  const [path, setPath] = useState(doc.link?.path ?? `diagrams/${toId(doc.name).toLowerCase()}.arch`);
  const [message, setMessage] = useState(`${doc.link ? "Update" : "Add"} ${doc.name} diagram`);
  const target = branch || repos.data?.find((r) => r.name === repo)?.branch || "";
  const same = doc.link && doc.link.repo === repo && doc.link.path === path && doc.link.branch === target;

  const commit = useMutation({
    mutationFn: () =>
      api.commit({ repo, branch: target, path, message, content: doc.source, sha: same ? doc.link!.sha : undefined }).catch((e: Error) => {
        // GitHub rejects a stale or missing blob sha; say what to do about it.
        if (/does not match|"sha" wasn't supplied/i.test(e.message))
          throw new Error("A different version of this file is on GitHub. Commit to another file or branch, or delete your local copy and open it again.");
        throw e;
      }),
    onSuccess: ({ sha, url }) => {
      useDocuments.getState().link(doc.id, { repo, branch: target, path, sha, saved: doc.source });
      void client.invalidateQueries({ queryKey: ["diagrams", repo] });
      toast.success("Committed", { action: { label: "View", onClick: () => window.open(url, "_blank", "noopener") } });
      onClose();
    },
  });

  const field = (id: string, label: string, value: string, set: (v: string) => void, extra?: React.ComponentProps<typeof Input>) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => set(e.target.value)} {...extra} />
    </div>
  );

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Commit to GitHub</DialogTitle>
          <DialogDescription>Saves this diagram as a text file in your repository.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); commit.mutate(); }}>
          {field("c-repo", "Repository", repo, setRepo, { list: "repo-names", placeholder: "owner/name" })}
          <datalist id="repo-names">{repos.data?.map((r) => <option key={r.name} value={r.name} />)}</datalist>
          {field("c-branch", "Branch", branch, setBranch, { placeholder: target || "default branch" })}
          {field("c-path", "File", path, setPath)}
          {field("c-message", "Message", message, setMessage)}
          {commit.error && <p role="alert" className="text-sm text-destructive">{commit.error.message}</p>}
          <Button type="submit" disabled={!repo || !target || !path || !message || commit.isPending}>{commit.isPending ? "Committing…" : "Commit"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
