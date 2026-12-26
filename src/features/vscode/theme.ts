/** VS Code says on the page which kind of theme it has. */
export function isDark(): boolean {
  const { classList } = document.body;
  return !classList.contains("vscode-light") && !classList.contains("vscode-high-contrast-light");
}
