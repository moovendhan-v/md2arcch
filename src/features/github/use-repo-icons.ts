"use client";

import { useEffect } from "react";
import { customIn, iconPath } from "@/domain/icons/custom";
import { cleanSvg, titleOf } from "@/lib/import-icon";
import { api } from "@/services/api";
import type { Doc, Space } from "@/stores/documents";
import { useIcons, type MyIcon } from "@/stores/icons";

/** Fetch the custom icons of a diagram from its repository when this browser does not have them. */
export function useRepoIcons(doc: Doc, space: Space, signedIn: boolean) {
  const { repo, branch } = space.link ?? {};
  const icons = useIcons((s) => s.icons);
  const missing = repo && signedIn ? customIn(doc.source).filter((i) => !icons.some((x) => x.icon === i)).join(" ") : "";
  useEffect(() => {
    if (!missing || !repo || !branch) return;
    let stale = false;
    const read = async (icon: string): Promise<MyIcon | null> => {
      try {
        const svg = cleanSvg((await api.file(repo, iconPath(icon), branch)).content);
        return { icon, svg, name: titleOf(svg) || icon.slice(7) };
      } catch {
        return null; // Not there: a plain box is drawn.
      }
    };
    void Promise.all(missing.split(" ").map(read)).then((found) => !stale && found.some(Boolean) && useIcons.getState().load(found.filter((i) => i !== null)));
    return () => {
      stale = true;
    };
  }, [missing, repo, branch]);
}
