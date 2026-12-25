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
  accent: string;
  /** Behind the white number of a step. */
  step: string;
}

export const PALETTES: Record<"light" | "dark", Palette> = {
  light: { background: "#fafafb", grid: "#dddde3", node: "#ffffff", border: "#d9d9e0", shadow: "#18181b", text: "#18181b", muted: "#64646e", edge: "#8b8b96", group: "#f0f0f4", accent: "#4f46e5", step: "#4f46e5" },
  dark: { background: "#0c0c10", grid: "#26262d", node: "#1a1a20", border: "#3a3a44", shadow: "#000000", text: "#fafafa", muted: "#a5a5b0", edge: "#83838f", group: "#15151a", accent: "#818cf8", step: "#6366f1" },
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
