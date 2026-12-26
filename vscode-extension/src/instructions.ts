import * as vscode from "vscode";

const GUIDE = "https://md2arch.cybertechmind.com/llms-full.txt";
const TEXT = `## Architecture diagrams

Diagrams are \`md2arch\` code blocks in Markdown files, each under a heading of its own.
Read ${GUIDE} before you write or change one.
`;

/** Coding agents read AGENTS.md or CLAUDE.md by themselves. The text is added there, unsaved, to be looked at first. */
export async function addInstructions() {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const active = vscode.window.activeTextEditor && vscode.workspace.getWorkspaceFolder(vscode.window.activeTextEditor.document.uri);
  const folder = active ?? (folders.length > 1 ? await vscode.window.showWorkspaceFolderPick() : folders[0]);
  if (!folder) return;
  const read = async (name: string) => {
    try {
      return await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder.uri, name));
    } catch {
      return null;
    }
  };
  const files = [await read("AGENTS.md"), await read("CLAUDE.md")].filter((d) => d !== null);
  const done = files.find((d) => d.getText().includes(GUIDE));
  if (done) {
    await vscode.window.showTextDocument(done);
    void vscode.window.showInformationMessage(`${vscode.workspace.asRelativePath(done.uri)} has the instructions already.`);
    return;
  }
  const edit = new vscode.WorkspaceEdit();
  const target = files[0]?.uri ?? vscode.Uri.joinPath(folder.uri, "AGENTS.md");
  const before = files[0]?.getText() ?? "";
  if (!files[0]) edit.createFile(target, { ignoreIfExists: true });
  const gap = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  edit.insert(target, files[0]?.lineAt(files[0].lineCount - 1).range.end ?? new vscode.Position(0, 0), gap + TEXT);
  await vscode.workspace.applyEdit(edit);
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(target));
}
