import { FOLDER, isLegacy } from "@/domain/workspace/markdown";

/** Files that are workspaces by where they are: a Markdown file elsewhere may be anything. */
export const isWorkspaceFile = (path: string) => isLegacy(path) || path.includes(FOLDER) || /(^|\/)[^/]*architecture[^/]*\.md$/i.test(path);

/** Likely workspaces first. */
export const inOrder = (paths: string[]) => [...paths.filter(isWorkspaceFile), ...paths.filter((p) => !isWorkspaceFile(p))];
