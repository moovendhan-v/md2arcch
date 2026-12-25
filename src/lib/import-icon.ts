import { MAX_ICON } from "@/domain/icons/custom";

const SIDE = 128;
const TYPES = ["image/svg+xml", "image/png", "image/webp"];
export const ICON_FILES = ".svg,.png,.webp";

/** Turn a picture file into a small, clean SVG. */
export async function importIcon(file: File): Promise<{ name: string; svg: string }> {
  const name = file.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 40) || "Icon";
  if (!TYPES.includes(file.type)) throw new Error(`${file.name}: use an SVG, PNG or WebP file`);
  if (file.size > 2_000_000) throw new Error(`${file.name} is larger than 2 MB`);
  const svg = file.type === "image/svg+xml" ? cleanSvg(await file.text(), name) : await traceless(file, name);
  if (svg.length > MAX_ICON) throw new Error(`${file.name} is too detailed for an icon`);
  await drawable(svg, file.name);
  return { name, svg };
}

/** Keep the drawing; drop scripts, embedded pages and anything loaded from elsewhere. */
export function cleanSvg(text: string, title?: string): string {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (doc.querySelector("parsererror") || root.localName !== "svg") throw new Error("This is not a valid SVG file");
  if (title) root.querySelectorAll("title").forEach((t) => t.remove());
  for (const el of [...root.querySelectorAll("*")]) if (/^(script|foreignObject|iframe|object|embed|audio|video|a|animate.*|set|metadata)$/i.test(el.localName)) {
    if (el.localName === "a") el.replaceWith(...el.childNodes);
    else el.remove();
  }
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (el.localName === "style" && /@import|url\(\s*['"]?(?!#)/i.test(el.textContent ?? "")) el.remove();
    for (const a of [...el.attributes]) {
      const outside = a.localName === "href" ? !/^(#|data:image\/(png|webp|jpeg);)/i.test(a.value.trim()) : /url\(\s*['"]?(?!#)/i.test(a.value);
      if (/^on/i.test(a.localName) || outside) el.removeAttributeNode(a);
    }
  }
  if (!root.hasAttribute("viewBox")) root.setAttribute("viewBox", `0 0 ${parseFloat(root.getAttribute("width") ?? "") || 24} ${parseFloat(root.getAttribute("height") ?? "") || 24}`);
  // Without a size of its own, some browsers draw nothing on a canvas.
  root.setAttribute("width", String(SIDE));
  root.setAttribute("height", String(SIDE));
  if (title) {
    const t = doc.createElementNS("http://www.w3.org/2000/svg", "title");
    t.textContent = title;
    root.prepend(t);
  }
  return new XMLSerializer().serializeToString(root);
}

export const titleOf = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("title")?.textContent?.trim();

async function traceless(file: File, name: string): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} could not be read`);
  });
  const scale = SIDE / Math.max(bitmap.width, bitmap.height);
  const [w, h] = [bitmap.width * scale, bitmap.height * scale];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  canvas.getContext("2d")!.drawImage(bitmap, (SIDE - w) / 2, (SIDE - h) / 2, w, h);
  return cleanSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><image width="${SIDE}" height="${SIDE}" href="${canvas.toDataURL("image/png")}"/></svg>`, name);
}

async function drawable(svg: string, file: string) {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode().catch(() => {
    throw new Error(`${file} could not be drawn`);
  });
}
