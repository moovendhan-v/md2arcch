import { randomBytes } from "node:crypto";
import * as vscode from "vscode";

/** The page of the side panel. It loads nothing from the internet. */
export function panelHtml(webview: vscode.Webview, extension: vscode.Uri): string {
  const asset = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(extension, "dist", file)).toString();
  const nonce = randomBytes(16).toString("base64");
  const csp = `default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="${asset("panel.css")}" />
  <title>md2arch</title>
</head>
<body style="padding: 0">
  <div id="root"></div>
  <script nonce="${nonce}" src="${asset("panel.js")}"></script>
</body>
</html>`;
}
