import { toast } from "sonner";
import { isDirty, useDocuments, type RepoLink } from "@/stores/documents";

/** Show a file from GitHub, as the workspace it already is here or as a new one. */
export function openFile(link: RepoLink) {
  const s = useDocuments.getState();
  const known = s.spaces.find((x) => x.link?.repo === link.repo && x.link.path === link.path && x.link.branch === link.branch);
  if (!known) {
    if (!s.open(link)) toast(`${link.path} had no diagrams, so it got a first page`, { description: "Nothing changes on GitHub until you save." });
    return;
  }
  s.select(s.docs.find((d) => d.space === known.id)!.id);
  // Never overwrite local edits.
  if (!isDirty(known, s.docs)) s.pull(known.id, link);
  else if (known.link!.sha !== link.sha) toast.warning("This file also changed on GitHub. Your local edits are kept.");
}
