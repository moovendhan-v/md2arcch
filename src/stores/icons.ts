import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Service } from "@/data/services";
import { setCustomIcons } from "@/domain/icons/custom";

export interface MyIcon {
  /** `custom:name`. Stays the same when the icon is renamed, so diagrams keep it. */
  icon: string;
  name: string;
  svg: string;
}

interface Icons {
  icons: MyIcon[];
  add(name: string, svg: string): string;
  /** Icons that came with a diagram from GitHub. */
  load(icons: MyIcon[]): void;
  rename(icon: string, name: string): void;
  remove(icon: string): void;
}

export const useIcons = create<Icons>()(
  persist(
    (set, get) => ({
      icons: [],
      add: (name, svg) => {
        const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "icon";
        const taken = new Set(get().icons.map((i) => i.icon));
        let icon = `custom:${base}`;
        for (let i = 2; taken.has(icon); i++) icon = `custom:${base}-${i}`;
        set((s) => ({ icons: [...s.icons, { icon, name, svg }] }));
        return icon;
      },
      load: (more) => set((s) => ({ icons: [...s.icons, ...more.filter((m) => !s.icons.some((i) => i.icon === m.icon))] })),
      rename: (icon, name) => set((s) => ({ icons: s.icons.map((i) => (i.icon === icon ? { ...i, name } : i)) })),
      remove: (icon) => set((s) => ({ icons: s.icons.filter((i) => i.icon !== icon) })),
    }),
    { name: "md2arch.icons", version: 1, skipHydration: true },
  ),
);

useIcons.subscribe((now, before) => now.icons !== before.icons && setCustomIcons(now.icons));

export const asService = ({ icon, name }: MyIcon): Service => ({ key: icon, icon, name, provider: "mine", category: "My icons", words: "" });

export function useMine(): Service[] {
  const icons = useIcons((s) => s.icons);
  return useMemo(() => icons.map(asService), [icons]);
}
