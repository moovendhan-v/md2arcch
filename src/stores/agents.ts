import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Access, Activity, Proposal } from "@/domain/agent/protocol";

/** "elsewhere": another tab has the connection. */
export type LinkStatus = "off" | "connecting" | "on" | "elsewhere";

interface Agents {
  /** What agents sign in with; null while agents are turned off. */
  key: string | null;
  access: Access;
  status: LinkStatus;
  /** The server could not be reached several times in a row. */
  failing: boolean;
  proposals: Proposal[];
  activity: Activity | null;
  set(change: Partial<Omit<Agents, "set">>): void;
}

export const useAgents = create<Agents>()(
  persist(
    (set) => ({ key: null, access: "propose", status: "off", failing: false, proposals: [], activity: null, set }),
    { name: "md2arch.agents", version: 1, skipHydration: true, partialize: ({ key, access }) => ({ key, access }) },
  ),
);

export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `m2a_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
