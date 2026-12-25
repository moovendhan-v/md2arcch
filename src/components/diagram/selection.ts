export type Selection =
  /** `quiet`: only marked, because the caret is on its line or it was just added. No tools are shown. */
  | { kind: "node"; id: string; quiet?: boolean }
  | { kind: "group"; id: string }
  | { kind: "many"; ids: string[] }
  | { kind: "edge"; index: number };
