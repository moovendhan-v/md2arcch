"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderGit2, GitCommitHorizontal, LogOut, Moon, Plus, Sparkles, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { TEMPLATES } from "@/data/templates";
import { api } from "@/services/api";
import { selectActive, useDocuments } from "@/stores/documents";

interface Props {
  onAnalyze(): void;
  onOpen(): void;
  onCommit(): void;
  onExport(format: "svg" | "png"): void;
}

export function Header({ onAnalyze, onOpen, onCommit, onExport }: Props) {
  const doc = useDocuments(selectActive);
  const { add, rename } = useDocuments.getState();
  const { resolvedTheme, setTheme } = useTheme();
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const user = me.data?.user;

  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <strong className="mr-1 text-sm">md2arch</strong>
      <Input aria-label="Document name" className="h-8 w-48" value={doc.name} onChange={(e) => rename(doc.id, e.target.value)} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm"><Plus /> New</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {TEMPLATES.map((t) => (
            <DropdownMenuItem key={t.id} onSelect={() => add({ name: t.name, source: t.source })}>{t.name}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="outline" size="sm" onClick={onAnalyze}><Sparkles /> From repo</Button>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {user && (
          <>
            <Button variant="outline" size="sm" onClick={onOpen}><FolderGit2 /> Open</Button>
            <Button size="sm" onClick={onCommit}><GitCommitHorizontal /> Commit</Button>
          </>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm"><Download /> Export</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onExport("svg")}>SVG</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport("png")}>PNG</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon-sm" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          {resolvedTheme === "dark" ? <Sun /> : <Moon />}
        </Button>
        {user ? (
          <Button variant="ghost" size="sm" onClick={() => void api.logout().then(() => client.resetQueries())}>
            <LogOut /> {user.login}
          </Button>
        ) : (
          me.data && (
            <Button size="sm" asChild={me.data.configured} disabled={!me.data.configured} title={me.data.configured ? undefined : "Set the GitHub OAuth variables to enable sign-in"}>
              {me.data.configured ? <a href="/api/auth/github/login">Sign in with GitHub</a> : "Sign in with GitHub"}
            </Button>
          )
        )}
      </div>
    </header>
  );
}
