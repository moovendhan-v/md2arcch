import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/app-shell/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "md2arch",
  description: "Diagrams as code, generated from your repositories and synced to GitHub.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
