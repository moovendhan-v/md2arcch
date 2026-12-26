import * as vscode from "vscode";
import type { Mode } from "@/features/vscode/protocol";
import { blocksOf, holdsDiagrams } from "./diagrams";
import { addInstructions } from "./instructions";
import { Panels } from "./panels";
import { helpWithWriting } from "./writing";

/** From a button above a diagram there is a file and a number; from a menu a file; from the command list nothing. */
async function show(panels: Panels, mode: Mode, uri: unknown, page: unknown) {
  const document = uri instanceof vscode.Uri ? await vscode.workspace.openTextDocument(uri) : vscode.window.activeTextEditor?.document;
  if (!document || !holdsDiagrams(document)) return void vscode.window.showInformationMessage("Open a Markdown file with a diagram first.");
  await panels.show(document, mode, typeof page === "number" ? page : undefined);
}

export function activate(context: vscode.ExtensionContext) {
  const panels = new Panels(context.extensionUri);
  /** The button in the title is only there for files with a diagram. */
  const mark = () => {
    const document = vscode.window.activeTextEditor?.document;
    void vscode.commands.executeCommand("setContext", "md2arch.hasDiagram", !!document && holdsDiagrams(document) && blocksOf(document).length > 0);
  };
  mark();
  context.subscriptions.push(
    panels,
    helpWithWriting(),
    vscode.window.onDidChangeActiveTextEditor(mark),
    vscode.workspace.onDidChangeTextDocument((e) => { if (e.document === vscode.window.activeTextEditor?.document) mark(); }),
    ...([["open", "view"], ["present", "present"], ["live", "live"]] as const).map(([name, mode]) => vscode.commands.registerCommand(`md2arch.${name}`, (uri?: unknown, page?: unknown) => show(panels, mode, uri, page))),
    vscode.commands.registerCommand("md2arch.insert", () => vscode.commands.executeCommand("editor.action.insertSnippet", { langId: "markdown", name: "Architecture diagram" })),
    vscode.commands.registerCommand("md2arch.instructions", addInstructions),
  );
  return { onMessage: panels.onMessage };
}
