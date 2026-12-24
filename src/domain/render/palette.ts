export interface Palette {
  background: string;
  grid: string;
  node: string;
  border: string;
  text: string;
  muted: string;
  edge: string;
  group: string;
  accent: string;
}

export const PALETTES: Record<"light" | "dark", Palette> = {
  light: { background: "#ffffff", grid: "#e4e4e7", node: "#ffffff", border: "#d4d4d8", text: "#18181b", muted: "#71717a", edge: "#71717a", group: "#f4f4f5", accent: "#6366f1" },
  dark: { background: "#09090b", grid: "#27272a", node: "#18181b", border: "#3f3f46", text: "#fafafa", muted: "#a1a1aa", edge: "#a1a1aa", group: "#111114", accent: "#818cf8" },
};
