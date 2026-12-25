"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ANALYSES, type Analysis } from "@/domain/analyze/types";
import { api } from "@/services/api";
import { TargetPicker, useCreate, type Target } from "@/features/start/new-dialog";

const INFO: Record<Analysis, [name: string, reads: string]> = {
  architecture: ["Architecture", "package.json files and docker compose"],
  erd: ["Data model", "Prisma schema files"],
  pipeline: ["CI/CD", "GitHub Actions workflows"],
  terraform: ["Terraform", "*.tf files: resources, modules and what they refer to"],
  kubernetes: ["Kubernetes", "YAML manifests: ingresses, services, workloads and configuration"],
};

export function AnalyzeDialog({ open, onOpenChange, target, onTarget }: { open: boolean; onOpenChange(v: boolean): void; target: Target; onTarget(t: Target): void }) {
  const [repo, setRepo] = useState("");
  const [kind, setKind] = useState<Analysis>("architecture");
  const add = useCreate(target);
  const run = useMutation({
    mutationFn: api.analyze,
    onSuccess: (r, input) => {
      add(`${input.repo.split("/")[1]} ${INFO[input.kind][0].toLowerCase()}`, r.source);
      toast.success(`Built from ${r.files.length} ${r.files.length === 1 ? "file" : "files"}`);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Diagram from a repository</DialogTitle>
          <DialogDescription>Public repositories work without signing in.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run.mutate({ repo: repo.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, ""), kind });
          }}
        >
          <TargetPicker target={target} onTarget={onTarget} />
          <Label htmlFor="repo">Repository</Label>
          <Input id="repo" placeholder="owner/name or GitHub URL" value={repo} onChange={(e) => setRepo(e.target.value)} />
          <Tabs value={kind} onValueChange={(v) => setKind(v as Analysis)}>
            <TabsList className="grid h-auto! w-full grid-cols-3 gap-0.5">
              {ANALYSES.map((a) => (
                <TabsTrigger key={a} value={a} className="h-7">{INFO[a][0]}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <p className="text-xs text-muted-foreground">Reads {INFO[kind][1]}.</p>
          {run.error && <p role="alert" className="text-sm text-destructive">{run.error.message}</p>}
          <Button type="submit" disabled={!repo.trim() || run.isPending}>{run.isPending ? "Reading repository…" : "Generate diagram"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
