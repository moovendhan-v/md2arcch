"use client";

import { useEffect, useState } from "react";

/** The names browsers have given this permission. */
const NAMES = ["loopback-network", "local-network-access"];

/** Whether the browser lets this site connect to programs on this computer. Null when it does not say. */
export function useLocalAccess(): PermissionState | null {
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    let status: PermissionStatus | undefined;
    let gone = false;
    const read = () => setState(status?.state ?? null);
    void (async () => {
      for (const name of NAMES) {
        const found = await navigator.permissions?.query({ name: name as PermissionName }).catch(() => undefined);
        if (gone) return;
        if (!found) continue;
        status = found;
        status.addEventListener("change", read);
        return read();
      }
    })();
    return () => {
      gone = true;
      status?.removeEventListener("change", read);
    };
  }, []);
  return state;
}
