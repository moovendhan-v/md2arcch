import { viewBox, type Scene } from "@/domain/layout/types";

/** A standalone SVG document from the drawing on screen, without the current pan and zoom. */
export function toSvg(content: SVGGElement, scene: Scene, background: string): string {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ width: scene.width, height: scene.height, viewBox: viewBox(scene) })) svg.setAttribute(k, String(v));
  const bg = document.createElementNS(ns, "rect");
  bg.setAttribute("x", String(scene.x));
  bg.setAttribute("y", String(scene.y));
  bg.setAttribute("width", "100%");
  bg.setAttribute("height", "100%");
  bg.setAttribute("fill", background);
  svg.append(bg, ...Array.from(content.childNodes, (n) => n.cloneNode(true)));
  return new XMLSerializer().serializeToString(svg);
}

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function toPng(svg: string, scene: Scene, scale = 2): Promise<Blob> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(scene.width * scale);
  canvas.height = Math.ceil(scene.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The diagram is too large for PNG"))), "image/png"));
}
