export type Selection =
  /** `quiet`: marked because the caret is on its line, so no tools are shown. */
  | { kind: "node"; id: string; quiet?: boolean }
  | { kind: "group"; id: string }
  | { kind: "edge"; index: number };
