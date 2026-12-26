import { naturalOf, presenting } from "@/features/present/natural";

interface Line {
  text: string;
  voice: string;
}
const keyOf = ({ text, voice }: Line) => `${voice} ${text}`;

let lines: Line[] = [];
/** What the page has already, so that it is sent once. */
const sent = new Set<string>();
let leave: (() => void) | undefined;
let watched = false;
const answer = (more: object) => window.parent.postMessage({ type: "md2magic:made", ...more }, "*");

function look() {
  if (!lines.length) return;
  const natural = naturalOf(lines[0].voice);
  answer({ loading: natural.loading, broken: natural.broken, speed: natural.speed });
  for (const line of lines) {
    const key = keyOf(line);
    if (sent.has(key)) continue;
    const url = natural.sound(line.text, line.voice);
    if (!url && !natural.isBad(line.text, line.voice)) continue;
    sent.add(key);
    if (!url) answer({ ...line, bad: true });
    else
      void fetch(url)
        .then((r) => r.blob())
        .then((audio) => answer({ ...line, audio }))
        .catch(() => sent.delete(key));
  }
}

/**
 * Makes voices for the page around this frame. `{ type: "md2magic:make", lines }` holds all it still needs, the first one
 * first and all in one voice. With `later`, it is made without hurry, for what may come. The answers are
 * `{ type: "md2magic:made", text, voice, audio }`, or `bad`, and `{ loading, broken, speed }`,
 * the last in milliseconds for a letter.
 */
export function makeFor(data: { type?: unknown; lines?: unknown; later?: unknown }) {
  if (data?.type !== "md2magic:make") return false;
  if (!Array.isArray(data.lines)) return true;
  lines = data.lines.filter((l): l is Line => typeof l?.text === "string" && typeof l?.voice === "string");
  if (!watched) {
    watched = true;
    for (const voice of ["af_heart", "eleanor"]) naturalOf(voice).watch(look);
  }
  const calm = data.later === true;
  if (!lines.length || calm) {
    leave?.();
    leave = undefined;
  } else leave ??= presenting();
  if (!lines.length) return true;
  const natural = naturalOf(lines[0].voice);
  // What the page asks for again, it has lost.
  for (const line of lines) sent.delete(keyOf(line));
  if (natural.broken) natural.again();
  void natural[calm ? "ahead" : "want"](lines.map((l) => l.text), lines[0].voice);
  return true;
}
