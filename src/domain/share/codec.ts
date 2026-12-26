/**
 * A workspace inside a link: JSON, deflated, encrypted when there is a password, as base64url.
 * It stands after the `#`, which browsers never send to a server.
 * [version][flags] and the deflated bytes, or [salt 16][iv 12][ciphertext] with a password.
 */

export interface Shared {
  v: 1;
  name: string;
  /** The Markdown file. */
  md: string;
  /** The custom icons it uses. */
  icons?: { icon: string; name: string; svg: string }[];
  /** The page to start with. */
  page?: number;
  view?: "diagram" | "document";
  /** Not shown after this moment. */
  expires?: number;
}

const VERSION = 1;
const ENCRYPTED = 1;
const ITERATIONS = 310_000;
/** A link of a few letters can hold gigabytes. */
const MAX_BYTES = 8 * 1024 * 1024;
export const LONG_LINK = 8_000;

export class ShareError extends Error {
  constructor(public reason: "damaged" | "password" | "wrong-password" | "expired" | "newer", message: string) {
    super(message);
  }
}
const damaged = () => new ShareError("damaged", "This link is incomplete or damaged. Ask for it again.");

async function pipe(bytes: Uint8Array, through: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, BlobPart>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      void reader.cancel();
      throw new ShareError("damaged", "This link holds too much to open.");
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function keyFor(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: ITERATIONS, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encodeShare(shared: Shared, password = ""): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(shared)), new CompressionStream("deflate-raw"));
  if (!password) return toBase64Url(new Uint8Array([VERSION, 0, ...packed]));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(password, salt), packed as BufferSource));
  return toBase64Url(new Uint8Array([VERSION, ENCRYPTED, ...salt, ...iv, ...sealed]));
}

/** Read a link, which anyone may have written: only what is known comes back, each part with the type it should have. */
export async function decodeShare(token: string, password = "", now = Date.now()): Promise<Shared> {
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(token.trim());
  } catch {
    throw damaged();
  }
  if (bytes.length < 3) throw damaged();
  if (bytes[0] !== VERSION) throw new ShareError("newer", "This link was made with a newer version of md2arch.");
  let packed = bytes.subarray(2);
  if (bytes[1] === ENCRYPTED) {
    if (!password) throw new ShareError("password", "This diagram is protected with a password.");
    const key = await keyFor(password, bytes.subarray(2, 18));
    try {
      packed = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(18, 30) as BufferSource }, key, bytes.subarray(30) as BufferSource));
    } catch {
      throw new ShareError("wrong-password", "That is not the password.");
    }
  }
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream("deflate-raw"), MAX_BYTES)));
  } catch (e) {
    throw e instanceof ShareError ? e : damaged();
  }
  if (typeof raw?.md !== "string") throw damaged();
  if (typeof raw.expires === "number" && now > raw.expires) throw new ShareError("expired", "This link has expired. Ask for a new one.");
  const icons = Array.isArray(raw.icons) ? raw.icons.filter((i) => i && [i.icon, i.name, i.svg].every((x) => typeof x === "string") && /^custom:[a-z0-9-]{1,40}$/.test(i.icon)) : [];
  return {
    v: 1,
    md: raw.md,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.slice(0, 200) : "Shared diagram",
    icons: icons.map(({ icon, name, svg }) => ({ icon, name, svg })),
    page: Number.isInteger(raw.page) ? (raw.page as number) : 0,
    view: raw.view === "document" ? "document" : "diagram",
    expires: typeof raw.expires === "number" ? raw.expires : undefined,
  };
}
