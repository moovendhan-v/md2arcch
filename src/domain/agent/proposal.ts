import { applyEdits, EditError, revision } from "./edits";
import type { Proposal } from "./protocol";

/** The text a proposal leads to. Throws when it no longer fits what the diagram is now. */
export function outcome(p: Proposal, current: string | undefined): string {
  if (p.kind === "create") return p.source;
  if (current === undefined) throw new EditError("The diagram no longer exists");
  if (p.kind === "commit") return current;
  if (p.kind === "edits") return applyEdits(current, p.edits);
  if (revision(current) !== p.base) throw new EditError("The diagram has changed since this was written");
  return p.source;
}
