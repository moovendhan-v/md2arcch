"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelp, Download, FolderGit2, GitCommitHorizontal, LogOut, Menu, Moon, MoreVertical, Play, Plug, Plus, Search, Share2, Sparkles, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/services/api";
import { AppItems, AppSwitcher } from "./app-switcher";
import { Breadcrumb } from "./breadcrumb";
import { Logo } from "./logo";
import { ViewSwitch } from "./view-switch";

interface Props {
  onMenu(): void;
  onSearch(): void;
  onNew(): void;
  onPage(): void;
  onAnalyze(): void;
  onOpen(): void;
  onCommit(): void;
  onAgents(): void;
  /** Proposals that wait for the user; null while agents are off. */
  waiting: number | null;
  onTheme(): void;
  onHelp(): void;
  onExport(format: ExportFormat): void;
  onPresent(): void;
  onShare(): void;
}

export type ExportFormat = "png" | "svg" | "copy" | "source";

export const EXPORTS: [ExportFormat, string][] = [
  ["png", "Download PNG"],
  ["svg", "Download SVG"],
  ["copy", "Copy image"],
  ["source", "Download workspace (.md)"],
];

export function Header({ onMenu, onSearch, onNew, onPage, onAnalyze, onOpen, onCommit, onAgents, waiting, onTheme, onHelp, onExport, onPresent, onShare }: Props) {
  const { resolvedTheme } = useTheme();
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const user = me.data?.user;
  const signOut = () => void api.logout().then(() => client.resetQueries());

  return (
    <header className="flex flex-wrap items-center gap-2 border-b bg-background px-2 py-2 sm:px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <AppSwitcher />
      <strong className="flex items-center gap-2 pr-1 text-base max-sm:hidden">
        <Logo />
        <span className="max-lg:hidden">md2arch</span>
      </strong>
      <span aria-hidden className="h-5 w-px bg-border max-sm:hidden" />
      <Button variant="ghost" size="icon-sm" aria-label="Workspaces" title="Workspaces" onClick={onMenu}><Menu /></Button>
      <Breadcrumb onNew={onNew} onPage={onPage} onFiles={onMenu} />
      </div>

      <ViewSwitch className="max-md:order-last max-md:w-full" />

      <div className="flex items-center justify-end gap-1.5">
        <Button variant="outline" size="sm" className="relative max-lg:hidden" onClick={onAgents}>
          <Plug /> Agents
          {waiting === 0 && <span aria-label="on" className="size-1.5 rounded-full bg-emerald-500" />}
          {!!waiting && <span aria-label={`${waiting} waiting`} className="min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground">{waiting}</span>}
        </Button>
        <Button variant="outline" size="sm" aria-label="Present" title="Present: the arrows draw themselves, step by step" onClick={onPresent}><Play /> <span className="max-lg:hidden">Present</span></Button>
        <Button variant="outline" size="sm" aria-label="Share" title="Share a link" className="max-sm:hidden" onClick={onShare}><Share2 /> <span className="max-xl:hidden">Share</span></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon-sm" aria-label="Export" title="Export" className="max-sm:hidden"><Download /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {EXPORTS.map(([format, name]) => (
              <DropdownMenuItem key={format} onSelect={() => onExport(format)}>{name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" title="Commit to GitHub (Ctrl+S)" onClick={onCommit}><GitCommitHorizontal /> Commit</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions" title="More"><MoreVertical /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem onSelect={onSearch}><Search /> Search <DropdownMenuShortcut>Ctrl K</DropdownMenuShortcut></DropdownMenuItem>
            <DropdownMenuItem onSelect={onNew}><Plus /> New workspace</DropdownMenuItem>
            <DropdownMenuItem className="lg:hidden" onSelect={onAgents}><Plug /> Agents{waiting ? ` (${waiting} waiting)` : ""}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onAnalyze}><Sparkles /> From repository</DropdownMenuItem>
            {user && <DropdownMenuItem onSelect={onOpen}><FolderGit2 /> Open from GitHub</DropdownMenuItem>}
            <DropdownMenuSeparator className="sm:hidden" />
            <DropdownMenuItem className="sm:hidden" onSelect={onShare}><Share2 /> Share a link</DropdownMenuItem>
            {EXPORTS.map(([format, name]) => (
              <DropdownMenuItem key={format} className="sm:hidden" onSelect={() => onExport(format)}><Download /> {name}</DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onTheme}>{resolvedTheme === "dark" ? <Sun /> : <Moon />} Toggle theme</DropdownMenuItem>
            <DropdownMenuItem onSelect={onHelp}><CircleHelp /> Syntax and shortcuts</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Switch app</DropdownMenuLabel>
            <AppItems />
            <DropdownMenuSeparator />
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
