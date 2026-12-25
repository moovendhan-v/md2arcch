import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Access, Activity, Proposal } from "@/domain/agent/protocol";

/** "elsewhere": another tab has the connection. */
export type LinkStatus = "off" | "connecting" | "on" | "elsewhere";

interface Agents {
  /** Whether this tab looks for agents on this computer. */
  on: boolean;
  access: Access;
  status: LinkStatus;
  proposals: Proposal[];
  activity: Activity | null;
  set(change: Partial<Omit<Agents, "set">>): void;
}

export const useAgents = create<Agents>()(
  persist(
    (set) => ({ on: false, access: "propose", status: "off", proposals: [], activity: null, set }),
    { name: "md2arch.agents", version: 1, skipHydration: true, partialize: ({ on, access }) => ({ on, access }) },
  ),
);
