import * as vscode from "vscode";
import type { FromPanel, Mode, ToPanel } from "@/features/vscode/protocol";
import { blockAt, blocksOf, nearest } from "./diagrams";
import { panelHtml } from "./html";

/** One side panel for each file, which follows its text and the cursor in it. */
export class Panels implements vscode.Disposable {
  private readonly open = new Map<string, { panel: vscode.WebviewPanel; send(m: ToPanel): void; ready: Promise<void> }>();
  private readonly heard = new vscode.EventEmitter<FromPanel>();
  /** What the panels say, for the tests. */
  readonly onMessage = this.heard.event;

  constructor(private readonly extension: vscode.Uri) {}

  async show(document: vscode.TextDocument, mode: Mode, page?: number) {
    const key = document.uri.toString();
    const editor = vscode.window.visibleTextEditors.find((e) => e.document === document);
    const at = page ?? nearest(document, editor?.selection.active.line ?? 0);
    const it = this.open.get(key) ?? this.create(document, key);
    it.panel.reveal(undefined, mode === "view");
    await it.ready;
    it.send({ type: "mode", mode, page: at });
  }

  private create(document: vscode.TextDocument, key: string) {
    const name = document.uri.path.split("/").pop()!;
    const panel = vscode.window.createWebviewPanel("md2arch.panel", `Diagram: ${name}`, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(this.extension, "dist")] });
    panel.iconPath = { light: vscode.Uri.joinPath(this.extension, "media", "diagram-light.svg"), dark: vscode.Uri.joinPath(this.extension, "media", "diagram-dark.svg") };
    const send = (m: ToPanel) => void panel.webview.postMessage(m);
    const path = document.languageId === "md2arch" ? document.uri.path : "";
    const text = () => send({ type: "show", text: document.getText(), path });
    const subscriptions: vscode.Disposable[] = [
      vscode.workspace.onDidChangeTextDocument((e) => { if (e.document === document && e.contentChanges.length) text(); }),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (e.textEditor.document !== document) return;
        const page = blockAt(document, e.selections[0].active.line);
        if (page >= 0) send({ type: "at", page });
      }),
    ];
    const ready = new Promise<void>((done) => {
      subscriptions.push(panel.webview.onDidReceiveMessage((m: FromPanel) => {
        this.heard.fire(m);
        if (m.type === "ready") {
          text();
          done();
        } else if (m.type === "line") void reveal(document, m.page, m.line);
      }));
    });
    panel.onDidDispose(() => {
      this.open.delete(key);
      subscriptions.forEach((s) => s.dispose());
    });
    panel.webview.html = panelHtml(panel.webview, this.extension);
    const it = { panel, send, ready };
    this.open.set(key, it);
    return it;
  }

  dispose() {
    for (const { panel } of [...this.open.values()]) panel.dispose();
    this.heard.dispose();
  }
}

async function reveal(document: vscode.TextDocument, page: number, line: number) {
  const block = blocksOf(document)[page];
  if (!block) return;
  const range = document.lineAt(Math.min(document.lineCount - 1, block.start + line - 1)).range;
  const shown = vscode.window.visibleTextEditors.find((e) => e.document === document);
  const editor = await vscode.window.showTextDocument(document, { viewColumn: shown?.viewColumn ?? vscode.ViewColumn.One });
  editor.selection = new vscode.Selection(range.end, range.end);
  editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}
