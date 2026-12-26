import * as vscode from "vscode";
import { blocksIn } from "@/domain/workspace/markdown";

export const DIAGRAM_FILES: vscode.DocumentSelector = [{ language: "markdown" }, { language: "md2arch" }];
export const holdsDiagrams = (d: vscode.TextDocument) => d.languageId === "markdown" || d.languageId === "md2arch";

type Block = ReturnType<typeof blocksIn>[number];
const known = new WeakMap<vscode.TextDocument, { version: number; blocks: Block[] }>();

/** The diagrams of a document. Read again only when it has changed. */
export function blocksOf(document: vscode.TextDocument): Block[] {
  const last = known.get(document);
  if (last?.version === document.version) return last.blocks;
  const blocks = blocksIn(document.getText(), document.languageId === "md2arch" ? document.uri.path : "");
  known.set(document, { version: document.version, blocks });
  return blocks;
}

const lengthOf = (b: Block) => b.source.replace(/\n$/, "").split("\n").length;
/** The diagram this line is in, with its backticks; -1 where there is none. */
export const blockAt = (document: vscode.TextDocument, line: number) => blocksOf(document).findIndex((b) => line >= b.start - 1 && line <= b.start + lengthOf(b));
/** The one that belongs to this line: around it, or else the last one before it. */
export const nearest = (document: vscode.TextDocument, line: number) => Math.max(0, blocksOf(document).findLastIndex((b) => b.start - 1 <= line));
