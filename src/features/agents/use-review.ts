"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { changesBetween, type Changes } from "@/domain/agent/edits";
import { outcome } from "@/domain/agent/proposal";
import type { Proposal } from "@/domain/agent/protocol";
import { parse } from "@/domain/dsl/parse";
import { useAgents } from "@/stores/agents";
import { useDocuments } from "@/stores/documents";
import { apply, connect, reject } from "./link";

export interface Review {
  proposal: Proposal;
  before: string;
  /** Absent when the proposal no longer fits the diagram. */
  after?: string;
  problem?: string;
  changes: Changes;
}

const NOTHING: Changes = { list: [], marks: { added: [], changed: [], edges: [] } };

/** The connection to agents, and the proposal that is being looked at. */
export function useReview() {
  const key = useAgents((s) => s.key);
  const proposals = useAgents((s) => s.proposals);
  const docs = useDocuments((s) => s.docs);
  const activeId = useDocuments((s) => s.activeId);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Look at the diagram as it is now, without the change. */
  const [before, setBefore] = useState(false);

  useEffect(() => {
    if (!key) return;
    return connect(key, { applied: (p) => toast(`${p.client}: ${p.summary}`, { description: p.name, action: { label: "Show", onClick: () => useDocuments.getState().select(p.doc) } }) });
  }, [key]);

  // Opening another diagram ends the review of this one.
  const proposal = proposals.find((p) => p.id === chosen && (p.kind === "create" || p.doc === activeId));
  const source = docs.find((d) => d.id === proposal?.doc)?.source;
  const review = useMemo((): Review | null => {
    if (!proposal) return null;
    try {
      const after = outcome(proposal, source);
      return { proposal, before: source ?? "", after, changes: changesBetween(parse(source ?? "").diagram, parse(after).diagram) };
    } catch (e) {
      return { proposal, before: source ?? "", problem: e instanceof Error ? e.message : "It could not be applied", changes: NOTHING };
    }
  }, [proposal, source]);

  const start = (p: Proposal | undefined) => {
    setBefore(false);
    setChosen(p?.id ?? null);
    if (p && useDocuments.getState().docs.some((d) => d.id === p.doc)) useDocuments.getState().select(p.doc);
  };
  /** On to the next one, or back to editing. */
  const next = (done: Proposal) => start(proposals.find((p) => p.id !== done.id));

  return {
    review,
    before,
    setBefore,
    start,
    stop: () => start(undefined),
    accept: (p: Proposal) => {
      try {
        apply(p);
        next(p);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "It could not be applied");
      }
    },
    reject: (p: Proposal) => {
      reject(p);
      next(p);
    },
  };
}
