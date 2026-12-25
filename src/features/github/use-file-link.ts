import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, type Me } from "@/services/api";
import { pagesIn, selectSpace, useDocuments } from "@/stores/documents";
import { pageOf, readFileLink, withoutFileLink } from "./file-link";
import { openFile } from "./open-file";

/** Opens the file that the address asks for, once. Returns whether there is one. */
export function useFileLink(me: Me | undefined): boolean {
  const [link] = useState(() => readFileLink(location.search));
  const client = useQueryClient();
  const done = useRef(false);
  useEffect(() => {
    if (!link || !me || done.current) return;
    done.current = true;
    if (!me.user) {
      toast(`Sign in with GitHub to open ${link.path}`, me.configured ? { duration: 20_000, action: { label: "Sign in", onClick: () => window.open("/api/auth/github/login", "_self") } } : undefined);
      return;
    }
    history.replaceState(null, "", withoutFileLink(location.href));
    const open = async () => {
      const repo = (await client.fetchQuery({ queryKey: ["repos"], queryFn: api.repos })).find((r) => r.name.toLowerCase() === link.repo.toLowerCase());
      if (!repo) throw new Error(`your account has no access to ${link.repo}`);
      const branch = link.branch ?? repo.branch;
      const { sha, content } = await api.file(repo.name, link.path, branch);
      openFile({ repo: repo.name, branch, path: link.path, sha, saved: content });
      const s = useDocuments.getState();
      const pages = pagesIn(s.docs, selectSpace(s));
      s.select(pages[pageOf(link.path, pages, link.picture)].id);
    };
    const wait = toast.loading(`Opening ${link.path}…`);
    open().then(
      () => toast.dismiss(wait),
      (e: Error) => toast.error(`Could not open ${link.path}: ${e.message}`, { id: wait }),
    );
  }, [link, me, client]);
  return !!link;
}
