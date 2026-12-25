import type { Edit } from "./edits";

/** What the browser and the md2arch-mcp package on the same computer tell each other. */

export type Access = "read" | "propose" | "edit";
export const ACCESS: [Access, string, string][] = [
  ["read", "Read only", "Agents can look at diagrams but not suggest changes."],
  ["propose", "Propose edits", "You accept or reject every change."],
  ["edit", "Edit drafts", "Changes appear at once. Undo takes them back."],
];

export interface SharedDoc {
  id: string;
  name: string;
  source: string;
  /** The Markdown file this diagram is a page of. */
  workspace: { id: string; name: string };
  repo?: string;
  branch?: string;
  path?: string;
}

export type ProposalStatus = "pending" | "applied" | "rejected" | "failed";
interface Common {
  id: string;
  /** The diagram it is about. For a new one, the id it will get. */
  doc: string;
  name: string;
  summary: string;
  client: string;
  at: number;
  status: ProposalStatus;
  note?: string;
  /** Apply without asking: the user lets agents edit drafts. */
  auto?: boolean;
  /** The agent's own id for the request, so that a repeat is noticed. */
  request?: string;
}
export type Proposal = Common &
  (
    | { kind: "edits"; edits: Edit[] }
    /** The whole text, written against the version with this revision. */
    | { kind: "rewrite"; source: string; base: string }
    | { kind: "create"; source: string; /** Add it to this workspace; without it, start a new one. */ workspace?: string }
    | { kind: "commit"; message: string }
  );

export interface Activity {
  client: string;
  action: string;
  at: number;
}

export type FromBrowser =
  | { t: "hello"; access: Access; active: string; docs: string[]; icons: { icon: string; name: string }[] }
  | { t: "doc"; doc: SharedDoc }
  | { t: "gone"; id: string }
  | { t: "active"; id: string }
  | { t: "access"; access: Access }
  | { t: "icons"; icons: { icon: string; name: string }[] }
  | { t: "decide"; id: string; status: Exclude<ProposalStatus, "pending">; note?: string }
  | { t: "drawn"; id: string; svg?: string; error?: string };

export type ToBrowser =
  | { t: "state"; proposals: Proposal[]; activity: Activity | null }
  /** Draw this for an agent and send it back. */
  | { t: "draw"; id: string; source: string };

/** Close code for "another tab took over", so that the browser does not reconnect. */
export const TAKEN = 4001;
/** Close code for "the user turned agents off". */
export const OFF = 4002;
export const SUBPROTOCOL = "md2arch";
/** Where the package listens. Only programs on the same computer can reach it. */
export const PORT = 4127;
/** Longest diagram that is shared. */
export const MAX_SOURCE = 200_000;
export const MAX_DOCS = 200;
