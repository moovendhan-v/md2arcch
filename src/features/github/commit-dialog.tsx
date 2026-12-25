"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toId } from "@/domain/dsl/write";
import { renderSvg } from "@/features/export/render-svg";
import { customIn } from "@/domain/icons/custom";
import { useIcons } from "@/stores/icons";
import { api, ApiError, type PullState } from "@/services/api";
import { useDocuments, type Doc } from "@/stores/documents";
import { DiffView } from "./diff-view";

/** Mounted only while open, so the fields start from the current document. */
export function CommitDialog({ doc, pull, suggested, onClose }: { doc: Doc; pull?: PullState; /** Commit message to start with. */ suggested?: string; onClose(): void }) {
  const client = useQueryClient();
  const repos = useQuery({ queryKey: ["repos"], queryFn: api.repos });
  const link = doc.link;
  // A merged or closed pull request takes no more commits.
  const finished = !!link?.pull && (pull?.state === "merged" || pull?.state === "closed");
  const open = finished ? undefined : link?.pull;
  // The document is already on a branch meant for a pull request, even if opening one failed.
  const reuse = !!link?.base && !finished;
  const slug = toId(doc.name).toLowerCase();

  const [mode, setMode] = useState<"commit" | "pull">(reuse ? "pull" : "commit");
  const [repo, setRepo] = useState(link?.repo ?? "");
  const [into, setInto] = useState(link?.base ?? link?.branch ?? "");
  const [head, setHead] = useState(() => (reuse ? link!.branch : `md2arch/${slug}-${Date.now().toString(36).slice(-4)}`));
  const [path, setPath] = useState(link?.path ?? `diagrams/${slug}.arch`);
  const [message, setMessage] = useState(suggested ?? `${link ? "Update" : "Add"} ${doc.name} diagram`);
  const [picture, setPicture] = useState(true);
  const used = customIn(doc.source);
  const icons = useIcons((s) => s.icons).filter((i) => used.includes(i.icon)).map((i) => ({ name: i.icon.slice(7), svg: i.svg }));

  const target = into || repos.data?.find((r) => r.name === repo)?.branch || "";
  const branch = mode === "pull" ? head : target;
  const sameFile = !!link && link.repo === repo && link.path === path;
  // The known sha applies when we write to, or branch from, the branch it was read on.
  const known = sameFile && (branch === link.branch || (mode === "pull" && target === link.branch));
  const updating = mode === "pull" && open && sameFile && head === link!.branch && target === link!.base;

  const commit = useMutation({
    mutationFn: async () => {
      const content = doc.source;
      return api.commit({
        repo,
        branch,
        base: mode === "pull" ? target : undefined,
        path,
        message,
        content,
        icons: icons.length ? icons : undefined,
        svg: picture ? await renderSvg(content) : undefined,
        sha: known ? link.sha : undefined,
      });
    },
    onSuccess: async (r) => {
      // Cache what was just written, so the sync check does not compare against the old file.
      const key = ["remote", repo, branch, path];
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, { sha: r.sha, content: doc.source });
      useDocuments.getState().link(doc.id, {
        repo,
        branch,
        path,
        sha: r.sha,
        saved: doc.source,
        ...(mode === "pull" && { base: target, pull: r.pull }),
      });
      void client.invalidateQueries({ queryKey: ["diagrams", repo] });
      const url = r.pull?.url ?? r.url;
      const view = { label: "View", onClick: () => window.open(url, "_blank", "noopener") };
      if (r.pullError) toast.warning(`Committed to ${branch}, but no pull request: ${r.pullError}`, { action: view });
      else toast.success(r.pull ? `Pull request #${r.pull.number} ${updating ? "updated" : "opened"}` : "Committed", { action: view });
      onClose();
    },
  });

  const field = (id: string, label: string, value: string, set: (v: string) => void, extra?: React.ComponentProps<typeof Input>) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => set(e.target.value)} {...extra} />
    </div>
  );
  const action = updating ? `Update pull request #${open!.number}` : mode === "pull" ? "Open pull request" : "Commit";

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Save to GitHub</DialogTitle>
          <DialogDescription>Commit straight to a branch, or propose the change in a pull request.</DialogDescription>
        </DialogHeader>
        <form className="flex min-w-0 flex-col gap-3" onSubmit={(e) => { e.preventDefault(); commit.mutate(); }}>
          <Tabs value={mode} onValueChange={(v) => setMode(v as "commit" | "pull")}>
            <TabsList>
              <TabsTrigger value="commit">Commit</TabsTrigger>
              <TabsTrigger value="pull">Pull request</TabsTrigger>
            </TabsList>
          </Tabs>
          {field("c-repo", "Repository", repo, setRepo, { list: "repo-names", placeholder: "owner/name" })}
          <datalist id="repo-names">{repos.data?.map((r) => <option key={r.name} value={r.name} />)}</datalist>
          {field("c-into", mode === "pull" ? "Merge into" : "Branch", into, setInto, { placeholder: target || "default branch" })}
          {mode === "pull" && field("c-head", "New branch", head, setHead)}
          {field("c-path", "File", path, setPath)}
          {field("c-message", mode === "pull" ? "Title" : "Message", message, setMessage)}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={picture} onChange={(e) => setPicture(e.target.checked)} />
            <span className="min-w-0 break-all">Also commit a picture ({path.replace(/\.arch$/, "")}.svg)</span>
          </label>
          {icons.length > 0 && <p className="text-sm text-muted-foreground">Your {icons.length === 1 ? "icon goes" : `${icons.length} icons go`} into .md2arch/icons/, so others see {icons.length === 1 ? "it" : "them"} too.</p>}
          {sameFile && <DiffView before={link.saved} after={doc.source} />}
          {finished && sameFile && (
            <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
              Pull request #{link.pull!.number} was {pull!.state}. Close this and choose “Switch to {link.base}” first.
            </p>
          )}
          {commit.error && (
            <p role="alert" className="text-sm text-destructive">
              {commit.error.message}
              {commit.error instanceof ApiError && commit.error.status === 409 && ". Close this and resolve the difference, or choose another file or branch."}
            </p>
          )}
          <Button type="submit" disabled={!repo || !target || !branch || !path || !message || commit.isPending || (finished && sameFile)}>
            {commit.isPending ? "Saving…" : action}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
