export interface Palette {
  background: string;
  grid: string;
  node: string;
  border: string;
  shadow: string;
  text: string;
  muted: string;
  edge: string;
  group: string;
  /** Inside a decision without a colour of its own. */
  decision: string;
  accent: string;
  /** Behind the white number of a step. */
  step: string;
}

export const PALETTES: Record<"light" | "dark", Palette> = {
  light: { background: "#ffffff", grid: "#dfe3ea", node: "#ffffff", border: "#c9d0dc", shadow: "#14213d", text: "#14213d", muted: "#52607a", edge: "#33415c", group: "#f7f9fc", decision: "#fffbea", accent: "#2563eb", step: "#2563eb" },
  dark: { background: "#0b0d12", grid: "#232833", node: "#161a22", border: "#3a4252", shadow: "#000000", text: "#f3f5f9", muted: "#a3aec2", edge: "#9aa7bf", group: "#11151d", decision: "#25210f", accent: "#60a5fa", step: "#2563eb" },
};

/** Colours offered for nodes and groups. */
export const SWATCHES: [name: string, color: string][] = [
  ["Indigo", "#6366f1"], ["Blue", "#0ea5e9"], ["Green", "#10b981"], ["Yellow", "#eab308"],
  ["Orange", "#f97316"], ["Red", "#ef4444"], ["Pink", "#ec4899"], ["Purple", "#a855f7"],
];

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A brand colour, unless it would vanish against a node: black logos in the dark, white ones in the light. */
export function readable(color: string, p: Palette): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return p.accent;
  return Math.abs(luminance(color) - luminance(p.node)) < 0.12 ? p.text : color;
}

/** `color` laid over `base` at this strength, as one opaque colour. */
export function tint(color: string | undefined, base: string, amount: number): string | null {
  const read = (c: string) => {
    const h = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c)?.slice(1).map((x) => x + x) ?? /^#(..)(..)(..)$/.exec(c)?.slice(1);
    const v = h?.map((x) => parseInt(x, 16));
    return v?.every((x) => !Number.isNaN(x)) ? v : null;
  };
  const top = color && read(color);
  const under = read(base);
  if (!top || !under) return null;
  return `#${under.map((v, i) => Math.round(v + (top[i] - v) * amount).toString(16).padStart(2, "0")).join("")}`;
}
