import type { Metadata } from "next";
import { SharedView } from "@/features/share/shared-view";

// What is shared stands after the # of the address, so there is nothing here for search engines.
export const metadata: Metadata = { title: "Shared diagram · md2arch", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return <SharedView />;
}
