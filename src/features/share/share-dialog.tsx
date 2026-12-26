"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { customIn } from "@/domain/icons/custom";
import { encodeShare, LONG_LINK } from "@/domain/share/codec";
import { newHead, writeBook } from "@/domain/workspace/markdown";
import type { Doc, Space } from "@/stores/documents";
import { useIcons } from "@/stores/icons";

const HOUR = 3600e3;
const EXPIRY: [name: string, ms: number][] = [["Never", 0], ["In 1 day", 24 * HOUR], ["In 7 days", 168 * HOUR], ["In 30 days", 720 * HOUR]];

function Choice<T>({ label, options, value, onChange }: { label: string; options: [name: string, value: T][]; value: T; onChange(value: T): void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">
        {options.map(([name, v]) => (
          <button key={name} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`h-8 flex-1 rounded-md px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${v === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A link that holds the workspace itself, so nothing is stored anywhere. Mounted only while open. */
export function ShareDialog({ space, pages, active, document: asDocument, onClose }: { space: Space; pages: Doc[]; active: Doc; /** The document is what is open now. */ document: boolean; onClose(): void }) {
  const [view, setView] = useState<"diagram" | "document">(asDocument ? "document" : "diagram");
  const [one, setOne] = useState(false);
  const [expiry, setExpiry] = useState(0);
  const [password, setPassword] = useState("");
  const [made, setMade] = useState<{ link: string; of: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const icons = useIcons((s) => s.icons);

  // Until a link is made for what is chosen now, the one before is not offered: it may have no password.
  const of = JSON.stringify([view, one, expiry, password]);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      const shown = one ? [active] : pages;
      const md = writeBook({ head: one ? newHead(active.name) : space.head, pages: shown });
      const used = customIn(md);
      const own = icons.filter((i) => used.includes(i.icon));
      const token = await encodeShare({ v: 1, name: one ? active.name : space.name, md, view, page: Math.max(0, shown.indexOf(active)), ...(own.length && { icons: own }), ...(expiry && { expires: Date.now() + expiry }) }, password);
      if (!stale) setMade({ link: `${location.origin}/v#${token}`, of });
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [space, pages, active, icons, view, one, expiry, password, of]);
  const link = made?.of === of ? made.link : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("The browser did not allow copying. Select the link and copy it.");
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] gap-5 overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share a link</DialogTitle>
          <DialogDescription>Whoever opens it sees {one || pages.length === 1 ? "the diagram" : `all ${pages.length} pages`}, without an account. Everything is inside the link itself; nothing is stored on a server.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <Input readOnly aria-label="Link" className="min-w-0 flex-1 font-mono text-xs" value={link || "Making the link…"} onFocus={(e) => e.target.select()} />
            <Button className="w-24" disabled={!link} onClick={() => void copy()}>{copied ? <><Check /> Copied</> : <><Copy /> Copy</>}</Button>
            <Button variant="outline" size="icon" aria-label="Open the link" title="Open the link" disabled={!link} onClick={() => window.open(link, "_blank", "noopener")}><ExternalLink /></Button>
          </div>
          <p role="status" className="min-h-4 text-xs text-muted-foreground">
            {link && `${(link.length / 1024).toFixed(1)} KB.`} {link.length > LONG_LINK && <span className="text-amber-700 dark:text-amber-400">Some chat apps cut long links off, so try it after sending{pages.length > 1 && !one ? ", or share only this page" : ""}.</span>}
          </p>
        </div>
        <Choice<"diagram" | "document"> label="Opens as" options={[["Diagram", "diagram"], ["Document", "document"]]} value={view} onChange={setView} />
        {pages.length > 1 && <Choice label="Pages" options={[[`All ${pages.length}`, false], ["Only this one", true]]} value={one} onChange={setOne} />}
        <Choice label="Expires" options={EXPIRY} value={expiry} onChange={setExpiry} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="s-password">Password <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="s-password" type="password" autoComplete="new-password" value={password} placeholder="None" onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">{password ? "The link is encrypted with it. Send the password another way." : "Without one, anyone who has the link can read it. The expiry date is checked by this page only, so use a password for anything private."}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
