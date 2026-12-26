/** What the VS Code extension and its side panel say to each other. */
export type Mode = "view" | "present" | "live";
export type ToPanel =
  | { type: "show"; text: string; path: string }
  /** The diagram the cursor is in. */
  | { type: "at"; page: number }
  | { type: "mode"; mode: Mode; page: number };
export type FromPanel =
  | { type: "ready" }
  /** Show this line of a diagram in the editor, counted from 1. */
  | { type: "line"; page: number; line: number }
  /** How many shapes the diagram on the screen has, for the tests. */
  | { type: "drawn"; page: number; shapes: number };
