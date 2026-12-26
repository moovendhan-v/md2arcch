/** Starts a real VS Code with the built extension and runs suite.cjs in it. On Linux it needs a display: `xvfb-run -a npm run vscode:test`. */
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runTests } from "@vscode/test-electron";

const extension = path.join(import.meta.dirname, "..");
// The tests write files, so they get a folder of their own.
const folder = await mkdtemp(path.join(tmpdir(), "md2arch-"));
await cp(path.join(extension, "sample"), folder, { recursive: true });
await runTests({
  extensionDevelopmentPath: extension,
  extensionTestsPath: path.join(extension, "test/suite.cjs"),
  cachePath: path.join(extension, ".vscode-test"),
  launchArgs: [folder, "--disable-extensions", "--disable-workspace-trust"],
});
