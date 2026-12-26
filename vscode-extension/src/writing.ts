import * as vscode from "vscode";
import { parse } from "@/domain/dsl/parse";
import { complete, type ItemKind } from "@/domain/editor/complete";
import { ICON_NAMES } from "@/domain/icons/registry";
import { hasTraffic, planOf } from "@/domain/present/traffic";
import { blockAt, blocksOf, DIAGRAM_FILES, holdsDiagrams } from "./diagrams";

const KINDS: Record<ItemKind, vscode.CompletionItemKind> = {
  keyword: vscode.CompletionItemKind.Keyword, node: vscode.CompletionItemKind.Variable, group: vscode.CompletionItemKind.Module, icon: vscode.CompletionItemKind.File,
  shape: vscode.CompletionItemKind.EnumMember, attribute: vscode.CompletionItemKind.Property, value: vscode.CompletionItemKind.Value,
};

const suggestions: vscode.CompletionItemProvider = {
  provideCompletionItems(document, position, _, { triggerKind }) {
    const block = blocksOf(document)[blockAt(document, position.line)];
    if (!block || position.line < block.start) return;
    // The text of the document, whose lines may end in two characters.
    const start = document.offsetAt(new vscode.Position(block.start, 0));
    const end = document.offsetAt(new vscode.Position(block.start + block.source.split("\n").length - 1, 0));
    const source = document.getText().slice(start, Math.max(end, document.offsetAt(document.lineAt(position.line).range.end)));
    const found = complete(source, document.offsetAt(position) - start, triggerKind !== vscode.CompletionTriggerKind.TriggerCharacter || undefined);
    if (!found) return;
    const range = new vscode.Range(document.positionAt(start + found.from), document.positionAt(start + found.to));
    return found.items.map((o, i) => Object.assign(new vscode.CompletionItem(o.label, KINDS[o.kind]), { insertText: o.insert, range, sortText: String(i).padStart(4, "0"), detail: "md2arch" }));
  },
};

/** Above each diagram. */
class Lenses implements vscode.CodeLensProvider {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this.changed.event;
  readonly watch = vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration("md2arch.codeLens")) this.changed.fire(); });

  provideCodeLenses(document: vscode.TextDocument) {
    if (!vscode.workspace.getConfiguration("md2arch", document).get("codeLens", true)) return [];
    return blocksOf(document).flatMap((b, page) => {
      const range = new vscode.Range(Math.max(0, b.start - 1), 0, Math.max(0, b.start - 1), 0);
      const lens = (title: string, command: string) => new vscode.CodeLens(range, { title, command, arguments: [document.uri, page] });
      return [lens("Open diagram", "md2arch.open"), lens("Present", "md2arch.present"), ...(hasTraffic(planOf(parse(b.source).diagram)) ? [lens("Live traffic", "md2arch.live")] : [])];
    });
  }
}

const ICONS = new Set(ICON_NAMES);
/** The parser reads any name, as a repository can have icons of its own. */
function mistakes(source: string) {
  const { diagram, problems } = parse(source);
  const icons = [...diagram.nodes, ...diagram.groups].flatMap(({ icon, line }) => (icon && line && !icon.startsWith("custom:") && !ICONS.has(icon) ? [{ line, message: `There is no icon called ${icon}.` }] : []));
  return [...problems, ...icons];
}

/** What cannot be read is underlined, shortly after typing stops. */
function problems(): vscode.Disposable {
  const list = vscode.languages.createDiagnosticCollection("md2arch");
  const timers = new Map<string, NodeJS.Timeout>();
  const check = (document: vscode.TextDocument) => {
    if (document.isClosed || !holdsDiagrams(document)) return;
    list.set(document.uri, blocksOf(document).flatMap((b) => mistakes(b.source).map((p) => {
      const line = document.lineAt(Math.min(document.lineCount - 1, b.start + p.line - 1));
      const range = new vscode.Range(line.lineNumber, line.firstNonWhitespaceCharacterIndex, line.lineNumber, line.range.end.character);
      return Object.assign(new vscode.Diagnostic(range, p.message, vscode.DiagnosticSeverity.Warning), { source: "md2arch" });
    })));
  };
  const soon = (document: vscode.TextDocument) => {
    const key = document.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); check(document); }, 300));
  };
  vscode.workspace.textDocuments.forEach(check);
  return vscode.Disposable.from(
    list,
    vscode.workspace.onDidOpenTextDocument(check),
    vscode.workspace.onDidChangeTextDocument((e) => { if (holdsDiagrams(e.document)) soon(e.document); }),
    vscode.workspace.onDidCloseTextDocument((d) => list.delete(d.uri)),
    { dispose: () => timers.forEach(clearTimeout) },
  );
}

export function helpWithWriting(): vscode.Disposable {
  const lenses = new Lenses();
  return vscode.Disposable.from(
    vscode.languages.registerCompletionItemProvider(DIAGRAM_FILES, suggestions, " ", ":", "[", ","),
    vscode.languages.registerCodeLensProvider(DIAGRAM_FILES, lenses),
    lenses.watch,
    problems(),
  );
}
