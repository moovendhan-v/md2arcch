import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { DiagramScene } from "@/components/diagram/diagram-scene";
import { viewBox } from "@/domain/layout/types";
import { remarksIn } from "@/domain/present/moments";
import { parseTitle } from "@/domain/document/blocks";
import { parse } from "@/domain/dsl/parse";
import { layout } from "@/domain/layout";
import type { Palette } from "@/domain/render/palette";
import { withoutPicture } from "@/domain/workspace/markdown";
import type { Doc, Space } from "@/stores/documents";
import { Columns, Flows } from "./blocks";

const PARTS: Components = {
  // A block of code is a component of its own here, so the frame around it goes.
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const text = String(children);
    const language = /language-(\S+)/.exec(className ?? "")?.[1];
    if (language === "flows") return <Flows source={text} />;
    if (language === "columns") return <Columns source={text} />;
    if (!language && !text.includes("\n")) return <code>{children}</code>;
    return <pre><code>{text.replace(/\n$/, "")}</code></pre>;
  },
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  // Pictures next to the file cannot be read from here.
  // eslint-disable-next-line @next/next/no-img-element
  img: ({ src, alt }) => (typeof src === "string" && /^https:/.test(src) ? <img src={src} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" /> : <em>{alt}</em>),
};

const Text = ({ children }: { children: string }) => {
  const text = remarksIn(children).rest;
  return text.trim() ? <Markdown remarkPlugins={[remarkGfm]} components={PARTS}>{text}</Markdown> : null;
};

export function Drawing({ page, palette, onEdit }: { page: Pick<Doc, "name" | "source">; palette: Palette; onEdit?(): void }) {
  const { data: scene, error } = useQuery({
    // The heading of the page is above it already.
    queryKey: ["paper", page.source],
    queryFn: () => layout({ ...parse(page.source).diagram, title: undefined }),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
  const empty = scene && !scene.nodes.length && !scene.groups.length;
  const drawn = (
    <>
      {error ? (
        <span className="block rounded-xl border border-dashed p-8 text-sm text-destructive">This diagram cannot be drawn: {error.message}</span>
      ) : empty ? (
        <span className="block rounded-xl border border-dashed p-8 text-sm text-muted-foreground">An empty diagram. Click to draw it.</span>
      ) : scene ? (
        <svg role="img" aria-label={`Diagram: ${page.name}`} className="mx-auto h-auto w-full max-sm:min-w-(--least)" style={{ maxWidth: scene.width * 1.2, "--least": `${scene.width * 0.5}px` } as CSSProperties} viewBox={viewBox(scene)}>
          <DiagramScene scene={scene} palette={palette} />
        </svg>
      ) : (
        <span className="block h-48 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
      )}
    </>
  );
  return (
    <figure className="group relative my-6 break-inside-avoid">
      {!onEdit ? <div className="overflow-x-auto rounded-xl">{drawn}</div> : <><button type="button" aria-label={`Edit the diagram ${page.name}`} className="block w-full cursor-pointer overflow-x-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onEdit}>
        {drawn}
      </button>
      <span aria-hidden data-no-print="" className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5 rounded-lg border bg-popover px-2.5 py-1 text-xs font-medium opacity-0 shadow-md transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <Pencil className="size-3.5" /> Edit on the canvas
      </span></>}
    </figure>
  );
}

/** A workspace as the page it describes: its text, with the diagrams drawn. */
export function Paper({ space, pages, palette, onEdit, ref }: { space: Space; pages: Doc[]; palette: Palette; /** Missing where it is only read. */ onEdit?(page: Doc): void; ref?: Ref<HTMLElement> }) {
  const title = parseTitle(space.head);
  return (
    <article ref={ref} aria-label={space.name} className="paper mx-auto w-full max-w-[1180px] overflow-hidden rounded-2xl border bg-background shadow-sm">
      {title && (
        <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3 bg-[#122640] px-[clamp(20px,4vw,48px)] py-7 text-white">
          <div className="min-w-0">
            <h1 className="text-[clamp(26px,3.4vw,40px)] leading-tight font-bold tracking-tight">{title.text}</h1>
            {title.lead && <p className="mt-1.5 text-[#b9d3ee]">{title.lead}</p>}
          </div>
          {title.aside.length > 0 && (
            <div>
              <p className="text-lg font-semibold text-[#86e0d0]">{title.aside[0]}</p>
              {title.aside.slice(1).map((t) => <p key={t} className="text-sm">{t}</p>)}
            </div>
          )}
        </header>
      )}
      <div className="px-[clamp(20px,4vw,48px)] py-6">
        <Text>{title ? title.rest : space.head}</Text>
        {pages.map((p) => {
          const before = withoutPicture(p.before);
          // A new workspace has one page with its own name, which the title says already.
          const twice = pages.length === 1 && title?.text === p.name;
          return (
            <section key={p.id}>
              <Text>{twice ? before.replace(/^\s*#+[^\n]*\n?/, "") : before}</Text>
              <Drawing page={p} palette={palette} onEdit={onEdit && (() => onEdit(p))} />
              <Text>{p.after}</Text>
            </section>
          );
        })}
      </div>
    </article>
  );
}

/** Print only the page, or save it as a PDF, by way of a frame of its own. */
export function print(paper: HTMLElement, name: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:1200px;height:0;border:0;visibility:hidden";
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.title = name;
  for (const style of document.querySelectorAll("style, link[rel=stylesheet]")) doc.head.append(style.cloneNode(true));
  const own = doc.createElement("style");
  own.textContent = "@page { margin: 10mm } * { print-color-adjust: exact; -webkit-print-color-adjust: exact } body { background: none } .paper { border: 0; border-radius: 0; box-shadow: none; max-width: none } [data-no-print] { display: none }";
  doc.head.append(own);
  doc.body.append(paper.cloneNode(true));
  const links = [...doc.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].map((l) => new Promise((done) => { l.onload = l.onerror = done; setTimeout(done, 2000); }));
  void Promise.all(links).then(() => {
    frame.contentWindow!.addEventListener("afterprint", () => frame.remove());
    frame.contentWindow!.print();
  });
}
