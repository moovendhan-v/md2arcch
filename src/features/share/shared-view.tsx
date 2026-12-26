"use client";

import { FileText, Link2Off, Lock, Moon, Network, PencilRuler, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setCustomIcons } from "@/domain/icons/custom";
import { PALETTES } from "@/domain/render/palette";
import { decodeShare, ShareError, type Shared } from "@/domain/share/codec";
import { parseBook } from "@/domain/workspace/markdown";
import { Paper } from "@/features/document/paper";
import { PageRow } from "@/features/present/page-row";
import { Stage } from "@/features/present/stage";
import { useAhead, useEarlyVoice } from "@/features/present/use-speech";
import { cleanSvg } from "@/lib/import-icon";
import { useDocuments } from "@/stores/documents";
import { useIcons } from "@/stores/icons";
import { useUi } from "@/stores/ui";

const hash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

/** What a shared link holds. It is read here in the browser and never sent anywhere. */
export function SharedView() {
  const token = useSyncExternalStore(hash, () => location.hash.slice(1), () => null);
  if (token === null) return <Middle><p role="status" className="text-sm text-muted-foreground">Opening…</p></Middle>;
  return <Open key={token} token={token} />;
}

const Middle = ({ children }: { children: React.ReactNode }) => <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">{children}</main>;

function Open({ token }: { token: string }) {
  const [shared, setShared] = useState<Shared | null>(null);
  const [problem, setProblem] = useState<ShareError | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(true);
  const read = (with_: string) =>
    decodeShare(token, with_).then(
      (s) => {
        // Pictures from someone else: cleaned, and only for this page.
        const icons = (s.icons ?? []).flatMap((i) => {
          try {
            return [{ ...i, svg: cleanSvg(i.svg) }];
          } catch {
            return [];
          }
        });
        setCustomIcons(icons);
        setShared({ ...s, icons });
      },
      (e) => setProblem(e instanceof ShareError ? e : new ShareError("damaged", "This link could not be opened.")),
    ).finally(() => setBusy(false));
  useEffect(() => {
    void useUi.persist.rehydrate();
    void read("");
    // Once for this link: another one gets a view of its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (shared) return <Shown shared={shared} />;
  if (!problem) return <Middle><p role="status" className="text-sm text-muted-foreground">Opening…</p></Middle>;
  const locked = problem.reason === "password" || problem.reason === "wrong-password";
  return (
    <Middle>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">{locked ? <Lock /> : <Link2Off />}</span>
      <h1 className="text-xl font-semibold text-balance">{locked ? "This diagram has a password" : "This link does not open"}</h1>
      {locked ? (
        <form
          className="flex w-full max-w-xs flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            void read(password);
          }}
        >
          <Input autoFocus type="password" aria-label="Password" autoComplete="off" value={password} aria-invalid={problem.reason === "wrong-password"} onChange={(e) => setPassword(e.target.value)} />
          {problem.reason === "wrong-password" && !busy && <p role="alert" className="text-sm text-destructive">{problem.message}</p>}
          <Button type="submit" disabled={!password || busy}>{busy ? "Opening…" : "Open"}</Button>
        </form>
      ) : (
        <>
          <p className="max-w-sm text-sm text-muted-foreground">{token ? problem.message : "There is nothing in this address. Copy the whole link and open it again."}</p>
          <Button asChild variant="outline"><Link href="/">Go to md2arch</Link></Button>
        </>
      )}
    </Middle>
  );
}

function Shown({ shared }: { shared: Shared }) {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const palette = PALETTES[dark ? "dark" : "light"];
  const { space, pages } = useMemo(() => {
    const book = parseBook(shared.md);
    return { space: { id: "shared", name: shared.name, head: book.head }, pages: book.pages.map((p, i) => ({ ...p, id: String(i), space: "shared" })) };
  }, [shared]);
  const voice = useUi((s) => s.speaker);
  useAhead(pages, voice);
  useEarlyVoice(pages.length > 0 && voice === "off");
  const [at, setAt] = useState(() => Math.max(0, Math.min(pages.length - 1, shared.page ?? 0)));
  const [view, setView] = useState(pages.length ? shared.view : "document");
  useEffect(() => { document.title = `${shared.name} · md2arch`; }, [shared.name]);

  const router = useRouter();
  const [copying, setCopying] = useState(false);
  /** Into the workspaces of whoever looks at it. */
  const copy = async () => {
    setCopying(true);
    await Promise.all([useDocuments.persist.rehydrate(), useIcons.persist.rehydrate()]);
    useIcons.getState().load(shared.icons ?? []);
    useDocuments.getState().addBook(shared.name, shared.md);
    useUi.getState().set({ welcomed: true });
    router.push("/");
  };
  const page = pages[at];
  return (
    <div data-full="" className="flex h-dvh flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3 sm:gap-3 sm:px-5">
        <Link href="/" aria-label="md2arch" title="Made with md2arch" className="shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"><Logo /></Link>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{shared.name}</h1>
        {pages.length > 0 && (
          <div role="group" aria-label="View" className="flex shrink-0 gap-0.5 rounded-lg bg-muted p-0.5">
            {([["diagram", "Diagram", Network], ["document", "Document", FileText]] as const).map(([id, name, Icon]) => (
              <button key={id} type="button" aria-label={name} aria-pressed={view === id} onClick={() => setView(id)} className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${view === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon className="size-3.5" /> <span className="max-sm:hidden">{name}</span>
              </button>
            ))}
          </div>
        )}
        <Button variant="ghost" size="icon-sm" aria-label="Toggle theme" title={dark ? "Light" : "Dark"} onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? <Sun /> : <Moon />}</Button>
        {pages.length > 0 && <Button size="sm" disabled={copying} onClick={() => void copy()}><PencilRuler /> <span className="max-sm:hidden">Edit a copy</span><span className="sm:hidden">Copy</span></Button>}
      </header>
      {view === "diagram" && page ? (
        <>
          <PageRow pages={pages} at={at} onPick={setAt} />
          <Stage key={page.id} name={page.name} source={page.source} notes={`${page.before}\n${page.after}`} palette={palette} onNext={at + 1 < pages.length ? () => setAt(at + 1) : undefined} onPrevious={at > 0 ? () => setAt(at - 1) : undefined} />
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto bg-muted/60 p-3 sm:p-6"><Paper space={space} pages={pages} palette={palette} /></div>
      )}
    </div>
  );
}
