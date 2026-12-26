// Runs inside VS Code, see run.mjs.
const assert = require("node:assert/strict");
const vscode = require("vscode");

async function until(what, check, ms = 20_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    const found = await check();
    if (found) return found;
  }
  throw new Error(`Waited too long for ${what}`);
}
const names = (list) => list.map((x) => x.title ?? x.label?.label ?? x.label);

exports.run = async () => {
  const folder = vscode.workspace.workspaceFolders[0].uri;
  const document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder, "shop.md"));
  const editor = await vscode.window.showTextDocument(document);
  const lineOf = (text, from = 0) => { for (let i = from; ; i++) if (document.lineAt(i).text.includes(text)) return i; };
  const extension = vscode.extensions.getExtension("moovendhan-the-cybertechmind.md2arch");
  const { onMessage } = await extension.activate();
  const said = [];
  onMessage((m) => said.push(m));

  // The buttons above each diagram.
  const lenses = await until("the buttons", async () => {
    const all = await vscode.commands.executeCommand("vscode.executeCodeLensProvider", document.uri, 10);
    return all.length >= 5 && all;
  });
  assert.deepEqual(names(lenses.map((l) => l.command)).toSorted(), ["Live traffic", "Open diagram", "Open diagram", "Present", "Present"]);
  assert.equal(lenses[0].range.start.line, lineOf("```md2arch"));

  // The panel draws the diagram, and follows the cursor and the text.
  await vscode.commands.executeCommand("md2arch.open");
  const drawn = (page, shapes) => until(`${shapes} shapes on page ${page}`, () => said.some((m) => m.type === "drawn" && m.page === page && m.shapes === shapes));
  await drawn(0, 7);
  editor.selection = new vscode.Selection(lineOf("entity orders"), 0, lineOf("entity orders"), 0);
  await drawn(1, 2);
  await editor.edit((e) => e.insert(new vscode.Position(lineOf("orders -> customers"), 0), "entity payments {\n  id uuid pk\n}\n"));
  await drawn(1, 3);
  assert.equal(vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.label === "Diagram: shop.md").length, 1);
  await vscode.commands.executeCommand("md2arch.present", document.uri, 0);
  await vscode.window.showTextDocument(document, vscode.ViewColumn.One);

  // Suggestions, only inside a diagram.
  const suggest = async (line, text) => {
    await vscode.window.activeTextEditor.edit((e) => e.insert(new vscode.Position(line, 0), `${text}\n`));
    const list = await vscode.commands.executeCommand("vscode.executeCompletionItemProvider", document.uri, new vscode.Position(line, text.length));
    await vscode.window.activeTextEditor.edit((e) => e.delete(new vscode.Range(line, 0, line + 1, 0)));
    return names(list.items.filter((i) => i.detail === "md2arch"));
  };
  assert.ok((await suggest(lineOf("1. customer"), "api -> wor")).includes("workers"));
  assert.ok((await suggest(lineOf("1. customer"), "x [icon: aws-lamb")).includes("aws-lambda"));
  assert.deepEqual(await suggest(lineOf("How an order"), "api -> wor"), []);

  // Mistakes are underlined where they are.
  assert.deepEqual(vscode.languages.getDiagnostics(document.uri), []);
  const at = lineOf("2. alb -> api");
  await vscode.window.activeTextEditor.edit((e) => e.insert(new vscode.Position(at, 0), "cache [icon: no-such-icon]\n-> nothing\n"));
  const wrong = await until("the underlines", () => { const d = vscode.languages.getDiagnostics(document.uri); return d.length === 2 && d; });
  assert.deepEqual(wrong.map((d) => d.range.start.line).toSorted((a, b) => a - b), [at, at + 1]);

  // Instructions for coding agents: written once.
  await vscode.commands.executeCommand("md2arch.instructions");
  const guide = vscode.window.activeTextEditor.document;
  assert.match(guide.uri.path, /AGENTS\.md$/);
  assert.match(guide.getText(), /llms-full\.txt/);
  await guide.save();
  const once = guide.getText();
  await vscode.commands.executeCommand("md2arch.instructions");
  assert.equal(vscode.window.activeTextEditor.document.getText(), once);

  // A file that is one diagram.
  const arch = vscode.Uri.joinPath(folder, "small.arch");
  await vscode.workspace.fs.writeFile(arch, Buffer.from("a -> b\n"));
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(arch));
  said.length = 0;
  await vscode.commands.executeCommand("md2arch.open");
  await drawn(0, 2);
};
