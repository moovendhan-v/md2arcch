import type { Metadata } from "next";
import { Embed } from "@/features/embed/embed";

export const metadata: Metadata = { title: "md2arch", robots: { index: false } };

export default function Page() {
  return <Embed />;
}
