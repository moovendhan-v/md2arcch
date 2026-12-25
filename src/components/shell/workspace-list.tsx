"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { FileDown, FileText, FolderGit2, MonitorDown, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { baseName } from "@/domain/workspace/markdown";
import { isWorkspaceFile } from "@/features/github/files";
import { openFile } from "@/features/github/open-file";
import { api } from "@/services/api";
import { isDirty, pagesIn, repoOf, selectActive, useDocuments, type Space } from "@/stores/documents";
import { useUi } from "@/stores/ui";
import { PageIcon } from "./page-tabs";

function remove(space: Space) {
  const { docs, removeSpace, restore } = useDocuments.getState();
  const index = docs.findIndex((d) => d.space === space.id);
  const pages = pagesIn(docs, space);
  removeSpace(space.id);
  toast(space.link ? `Closed "${space.name}"` : `Deleted "${space.name}"`, {
    description: !space.link ? undefined : isDirty(space, docs) ? "Its file on GitHub stays. Changes that were not saved are gone, unless you undo." : "Its file on GitHub stays as it is.",
    action: { label: "Undo", onClick: () => restore(space, pages, index) },
    duration: 8000,
  });
}

const ROW = "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const QUIET = "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100";

function SpaceRow({ space, onDone }: { space: Space; onDone(): void }) {
  const { docs, spaces, select } = useDocuments();
  const active = useDocuments(selectActive);
  const pages = pagesIn(docs, space);
  const open = active.space === space.id;
  return (
    <li>
      <div className={`group flex items-center rounded-md ${open ? "bg-accent font-medium" : "hover:bg-accent/60"}`}>
        <button
          type="button"
          aria-current={open}
          title={space.link?.path ?? space.name}
          className={ROW}
          onClick={() => {
            if (!open) select(pages[0].id);
            onDone();
          }}
        >
          <FileText className={`size-4 shrink-0 ${open ? "text-primary" : "text-muted-foreground"}`} />
          <span className="truncate">{space.name || "Untitled"}</span>
          {isDirty(space, docs) && <span title="Changes not saved to GitHub" aria-label="Changes not saved to GitHub" role="img" className="size-1.5 shrink-0 rounded-full bg-amber-500" />}
          {repoOf(space) && !space.link && <span className="shrink-0 rounded bg-amber-500/15 px-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">Draft</span>}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label={`Options for ${space.name}`} className={`mr-1 ${QUIET}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto">
            <DropdownMenuItem disabled={spaces.length === 1} variant="destructive" onSelect={() => remove(space)}><Trash2 /> {space.link ? "Close, and keep it on GitHub" : "Delete workspace"}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {open && pages.length > 1 && (
        <ul aria-label={`Pages of ${space.name}`} className="my-0.5 ml-4 border-l pl-1.5">
          {pages.map((p) => (
            <li key={p.id}>
              <button type="button" aria-current={p.id === active.id ? "page" : undefined} className={`${ROW} h-7 w-full text-xs text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground`} onClick={() => { select(p.id); onDone(); }}>
                <PageIcon page={p} className="size-3.5 shrink-0" />
                <span className="truncate">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Workspaces in the repository that are not open here. */
function MoreFiles({ repo, open, empty, onDone }: { repo: string; open: string[]; /** Nothing is listed for this repository yet. */ empty: boolean; onDone(): void }) {
  const repos = useQuery({ queryKey: ["repos"], queryFn: api.repos });
  const branch = repos.data?.find((r) => r.name === repo)?.branch;
  const files = useQuery({ queryKey: ["diagrams", repo, branch], queryFn: () => api.diagrams(repo, branch!), enabled: !!branch, staleTime: 60_000 });
  const load = useMutation({
    mutationFn: async (path: string) => ({ repo, branch: branch!, path, ...(await api.file(repo, path, branch!)) }),
    onSuccess: ({ content, ...link }) => {
      openFile({ ...link, saved: content });
      onDone();
    },
    onError: (e) => toast.error(e.message),
  });
  const more = (files.data ?? []).filter((p) => isWorkspaceFile(p) && !open.includes(p));
  if (files.isLoading) return <li className="px-2 py-1 text-xs text-muted-foreground">Looking for workspaces…</li>;
  if (files.error) return <li role="alert" className="px-2 py-1 text-xs text-destructive">{files.error.message}</li>;
  if (!more.length && empty && files.data) return <li className="px-2 py-1 text-xs text-muted-foreground">No workspaces yet</li>;
  return more.map((path) => (
    <li key={path}>
      <button type="button" title={`Open ${path}`} disabled={load.isPending} className={`${ROW} w-full text-muted-foreground hover:bg-accent/60 hover:text-foreground`} onClick={() => load.mutate(path)}>
        <FileDown className="size-4 shrink-0" />
        <span className="truncate">{baseName(path)}</span>
      </button>
    </li>
  ));
}

function Section({ icon, name, title, actions, children }: { icon: ReactNode; name: string; title?: string; actions: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={name} className="group/section mb-3">
      <div className="flex h-8 items-center gap-1.5 pr-1 pl-2 text-xs font-semibold text-muted-foreground" title={title}>
        {icon}
        <h3 className="min-w-0 flex-1 truncate">{name}</h3>
        {actions}
      </div>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </section>
  );
}

/** Workspaces by the repository their files are in. */
export function WorkspaceList({ signedIn, configured, onNew, onAddRepo, onDone }: { signedIn: boolean; configured: boolean; onNew(repo?: string): void; onAddRepo(): void; onDone(): void }) {
  const spaces = useDocuments((s) => s.spaces);
  const { repos: pinned, set } = useUi();
  const repos = [...new Set([...pinned, ...spaces.flatMap((s) => repoOf(s) ?? [])])].sort((a, b) => a.localeCompare(b));
  const loose = spaces.filter((s) => !repoOf(s));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {repos.map((repo) => {
          const own = spaces.filter((s) => repoOf(s) === repo);
          return (
            <Section
              key={repo}
              icon={<FolderGit2 className="size-3.5 shrink-0" />}
              name={repo.split("/")[1]}
              title={repo}
              actions={
                <>
                  {!own.length && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-xs" aria-label={`Options for ${repo}`}><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-auto">
                        <DropdownMenuItem onSelect={() => set({ repos: pinned.filter((r) => r !== repo) })}><Trash2 /> Take off this list</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  <Button variant="ghost" size="icon-xs" aria-label={`New workspace in ${repo}`} title="New workspace in this repository" onClick={() => onNew(repo)}><Plus /></Button>
                </>
              }
            >
              {own.map((s) => <SpaceRow key={s.id} space={s} onDone={onDone} />)}
              {signedIn && <MoreFiles repo={repo} empty={!own.length} open={own.flatMap((s) => s.link?.path ?? [])} onDone={onDone} />}
            </Section>
          );
        })}
        {(loose.length > 0 || !repos.length) && (
          <Section icon={<MonitorDown className="size-3.5 shrink-0" />} name="Only in this browser" actions={<Button variant="ghost" size="icon-xs" aria-label="New workspace in this browser" title="New workspace" onClick={() => onNew()}><Plus /></Button>}>
            {loose.map((s) => <SpaceRow key={s.id} space={s} onDone={onDone} />)}
          </Section>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t p-2">
        {signedIn ? (
          <Button variant="outline" size="sm" onClick={onAddRepo}><FolderGit2 /> Add a repository</Button>
        ) : (
          configured && <Button size="sm" asChild><a href="/api/auth/github/login"><FolderGit2 /> Sign in with GitHub</a></Button>
        )}
        <p className="px-1 text-xs text-muted-foreground">{signedIn ? "Each workspace is one Markdown file in your repository." : "Sign in to keep workspaces as Markdown files in your own repositories."}</p>
      </div>
    </div>
  );
}
