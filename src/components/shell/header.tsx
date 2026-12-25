"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderGit2, GitCommitHorizontal, LogOut, Menu, Moon, MoreVertical, Plug, Plus, Search, Sparkles, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api";
import { selectSpace, useDocuments } from "@/stores/documents";
import { ViewSwitch } from "./view-switch";

interface Props {
  onMenu(): void;
  onSearch(): void;
  onNew(): void;
  onAnalyze(): void;
  onOpen(): void;
  onCommit(): void;
  onAgents(): void;
  /** Proposals that wait for the user; null while agents are off. */
  waiting: number | null;
  onTheme(): void;
  onExport(format: ExportFormat): void;
}

export type ExportFormat = "png" | "svg" | "copy" | "source";

export const EXPORTS: [ExportFormat, string][] = [
  ["png", "Download PNG"],
  ["svg", "Download SVG"],
  ["copy", "Copy image"],
  ["source", "Download workspace (.md)"],
];

export function Header({ onMenu, onSearch, onNew, onAnalyze, onOpen, onCommit, onAgents, waiting, onTheme, onExport }: Props) {
  const space = useDocuments(selectSpace);
  const { renameSpace } = useDocuments.getState();
  const { resolvedTheme } = useTheme();
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const user = me.data?.user;
  const signOut = () => void api.logout().then(() => client.resetQueries());

  return (
    <header className="flex flex-wrap items-center gap-2 border-b bg-background px-2 py-2 sm:px-3">
      <Button variant="ghost" size="icon-sm" aria-label="Show or hide the sidebar" title="Services and diagrams" onClick={onMenu}><Menu /></Button>
      <strong className="flex items-center gap-1.5 text-sm max-sm:hidden">
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <rect width="24" height="24" rx="7" className="fill-primary" />
          <path d="M8 8 L16 8 L16 16" fill="none" stroke="#fff" strokeWidth="1.6" />
          <g fill="#fff"><circle cx="8" cy="8" r="2.4" /><circle cx="16" cy="8" r="2.4" /><circle cx="16" cy="16" r="2.4" /></g>
        </svg>
        <span className="max-lg:hidden">md2arch</span>
      </strong>
      <span aria-hidden className="h-5 w-px bg-border max-sm:hidden" />
      <Input
        aria-label="Workspace name"
        title="The name of this workspace"
        className="h-8 min-w-0 flex-1 border-transparent bg-transparent font-medium shadow-none hover:border-input md:max-w-56"
        value={space.name}
        onChange={(e) => renameSpace(space.id, e.target.value)}
      />

      <ViewSwitch className="max-md:order-last max-md:w-full md:mx-auto" />

      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" className="text-muted-foreground max-lg:hidden" onClick={onSearch}>
          <Search /> Search <kbd className="rounded border bg-muted px-1 text-[10px]">Ctrl K</kbd>
        </Button>
        <Button variant="outline" size="sm" className="max-lg:hidden" onClick={onAnalyze}><Sparkles /> From repo</Button>
        <Button variant="outline" size="sm" className="relative max-lg:hidden" onClick={onAgents}>
          <Plug /> Agents
          {waiting === 0 && <span aria-label="on" className="size-1.5 rounded-full bg-emerald-500" />}
          {!!waiting && <span aria-label={`${waiting} waiting`} className="min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground">{waiting}</span>}
        </Button>
        <Button size="sm" aria-label="New workspace" onClick={onNew}><Plus /> <span className="max-sm:hidden">New</span></Button>
        {user && (
          <>
            <Button variant="outline" size="sm" className="max-lg:hidden" onClick={onOpen}><FolderGit2 /> Open</Button>
            <Button variant="outline" size="sm" className="max-lg:hidden" title="Save to GitHub (Ctrl+S)" onClick={onCommit}><GitCommitHorizontal /> Save</Button>
          </>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" aria-label="Export" className="max-sm:hidden"><Download /> <span className="max-xl:hidden">Export</span></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {EXPORTS.map(([format, name]) => (
              <DropdownMenuItem key={format} onSelect={() => onExport(format)}>{name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon-sm" className="max-sm:hidden" aria-label="Toggle theme" title="Toggle theme" onClick={onTheme}>
          {resolvedTheme === "dark" ? <Sun /> : <Moon />}
        </Button>
        {user ? (
          <Button variant="ghost" size="sm" className="max-lg:hidden" onClick={signOut}><LogOut /> {user.login}</Button>
        ) : (
          me.data?.configured && (
            <Button variant="outline" size="sm" className="max-lg:hidden" asChild><a href="/api/auth/github/login">Sign in with GitHub</a></Button>
          )
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions" className="lg:hidden"><MoreVertical /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onSearch}><Search /> Search commands</DropdownMenuItem>
            <DropdownMenuItem className="max-sm:hidden" onSelect={onAgents}><Plug /> Agents{waiting ? ` (${waiting} waiting)` : ""}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onAnalyze}><Sparkles /> From repository</DropdownMenuItem>
            {user && <DropdownMenuItem onSelect={onOpen}><FolderGit2 /> Open from GitHub</DropdownMenuItem>}
            {user && <DropdownMenuItem onSelect={onCommit}><GitCommitHorizontal /> Save to GitHub</DropdownMenuItem>}
            <DropdownMenuSeparator />
            {EXPORTS.map(([format, name]) => (
              <DropdownMenuItem key={format} onSelect={() => onExport(format)}><Download /> {name}</DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onTheme}>{resolvedTheme === "dark" ? <Sun /> : <Moon />} Toggle theme</DropdownMenuItem>
            {user && <DropdownMenuItem onSelect={signOut}><LogOut /> Sign out {user.login}</DropdownMenuItem>}
            {!user && me.data?.configured && (
              <DropdownMenuItem asChild><a href="/api/auth/github/login">Sign in with GitHub</a></DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
