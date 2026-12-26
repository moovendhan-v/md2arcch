import { canGoOn } from "@/domain/present/voice";
import { HostHand, useHost } from "@/features/embed/host";

/** What public/voice/worker.js takes and answers. */
type ToWorker = { id: number; text: string; voice: string };
type FromWorker = { progress: number } | { ready: true } | { failed: string } | { id: number; audio: ArrayBuffer } | { id: number; error: string };

interface Line {
  key: string;
  text: string;
  voice: string;
}
interface Hand {
  worker: Worker | HostHand;
  line: Line | null;
  since: number;
  /** It has the model, so that is in this browser and the next hand does not download it again. */
  ready: boolean;
}

const STORE = "md2arch-voice-1";
const KEPT = 1000;
const IDLE = 120_000;
/** A line that takes longer than this is not coming any more. */
const HANGS = 60_000;
/** Whoever holds it may use the computer for voices: one page of all that are open, and a presentation before the others. */
const LOCK = "md2arch-voice";
const keyOf = (text: string, voice: string) => `${voice} ${text}`;

/** Where the sound of a line is kept. The address holds a fingerprint of the text, not the text. */
async function addressOf(key: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return `/voice/made/${Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}
async function recall(key: string): Promise<Blob | undefined> {
  try {
    return await (await (await caches.open(STORE)).match(await addressOf(key)))?.blob();
  } catch {
    // Without a store, as in some private windows, it is made again.
    return undefined;
  }
}
async function keep(key: string, sound: Blob) {
  try {
    const store = await caches.open(STORE);
    await store.put(await addressOf(key), new Response(sound));
    const all = await store.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - KEPT)).map((old) => store.delete(old)));
  } catch {}
}

/** Each one holds the model in memory, so a phone gets one. */
const handsHere = () => (matchMedia("(pointer: coarse)").matches ? 1 : Math.min(3, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2))));

/**
 * An open voice model that runs in the browser: the text is not sent anywhere. Making a sentence can take longer
 * than saying it, so all lines are made ahead, several side by side, and what was made once is kept in this browser.
 */
class Natural {
  private hands: Hand[] = [];

  /** `script` runs the model, and `most` says how many of them at most. */
  constructor(
    private script: string,
    private most: () => number,
  ) {}
  private wanted: Line[] = [];
  /** What nobody presents yet. */
  private later: Line[] = [];
  /** Gives the lock back. */
  private release?: () => void;
  private asking = false;
  private sounds = new Map<string, string>();
  private bad = new Set<string>();
  private listeners = new Set<() => void>();
  private last = 0;
  private users = 0;
  private idle?: ReturnType<typeof setTimeout>;
  /** Milliseconds for one letter, from what was made so far. */
  private pace: number | null = null;
  /** How much of the voice is here, in percent; null when it is, or is not needed. */
  loading: number | null = null;
  /** It could not be loaded. */
  broken = false;

  watch(tell: () => void) {
    this.listeners.add(tell);
    return () => void this.listeners.delete(tell);
  }
  private tell() {
    for (const tell of [...this.listeners]) tell();
  }

  /** Someone presents. Shortly after the last one is gone, the model leaves the memory. */
  use() {
    this.users++;
    clearTimeout(this.idle);
    return () => {
      this.wanted = [];
      if (--this.users === 0) this.rest();
      this.pump();
    };
  }

  sound = (text: string, voice: string) => this.sounds.get(keyOf(text, voice));
  isBad = (text: string, voice: string) => this.bad.has(keyOf(text, voice));
  canGoOn = (texts: string[], voice: string) => canGoOn(texts.map((text) => ({ text, made: !!this.sound(text, voice) })), this.pace, Math.max(1, this.hands.length));

  /** Milliseconds for a letter with all hands together; null while that is unknown. */
  get speed() {
    return this.pace === null ? null : this.pace / Math.max(1, this.hands.length);
  }

  /** How long it takes until all of these are made, in milliseconds; null while that is unknown. */
  left(texts: string[], voice: string): number | null {
    if (this.pace === null) return null;
    const letters = texts.reduce((sum, text) => sum + (this.sound(text, voice) ? 0 : text.length), 0);
    return (letters * this.pace) / Math.max(1, this.hands.length);
  }

  /** Try again after a failure. */
  again() {
    this.broken = false;
    this.bad.clear();
  }

  /** Make these, the first one first. What was asked for before and is not begun is forgotten. */
  want = (texts: string[], voice: string) => this.ask("wanted", texts, voice);
  /** Make these when there is nothing else to do, for whoever presents them later. */
  ahead = (texts: string[], voice: string) => this.ask("later", texts, voice);

  private async ask(list: "wanted" | "later", texts: string[], voice: string) {
    const lines = [...new Set(texts)].map((text) => ({ key: keyOf(text, voice), text, voice }));
    this[list] = lines;
    await this.recall(lines);
    if (this[list] !== lines) return;
    this.tell();
    this.pump();
  }

  /** What was made before, here or by another page. */
  private async recall(lines: Line[]) {
    await Promise.all(
      lines.map(async ({ key }) => {
        if (this.sounds.has(key)) return;
        const sound = await recall(key);
        if (sound && !this.sounds.has(key)) this.sounds.set(key, URL.createObjectURL(sound));
      }),
    );
  }

  private pump() {
    const making = new Set(this.hands.flatMap((h) => h.line?.key ?? []));
    const open = this.broken ? [] : [...this.wanted, ...this.later].filter(({ key }) => !this.sounds.has(key) && !this.bad.has(key) && !making.has(key));
    if (!open.length) {
      if (making.size) return;
      this.release?.();
      if (!this.users && this.hands.length) this.rest();
      return;
    }
    if (!this.users && !this.release) return this.line();
    // Someone reads the page meanwhile, so it takes no more than it needs.
    const most = this.users ? this.most() : 1;
    while (open.length) {
      let hand = this.hands.find((h) => !h.line);
      if (!hand) {
        if (this.hands.length >= most || (this.hands.length && !this.hands[0].ready)) return;
        hand = this.hire();
      }
      const line = open.shift()!;
      hand.line = line;
      hand.since = performance.now();
      this.guard(hand, line);
      hand.worker.postMessage({ id: ++this.last, text: line.text, voice: line.voice } satisfies ToWorker);
    }
  }

  /** Some browsers let a worker without memory stop without a word. Another one takes over. */
  private guard(hand: Hand, line: Line) {
    // What the page around a frame makes has its own order, and its own guard.
    if (hand.worker instanceof HostHand) return;
    let ticks = 0;
    // Counted, since a computer that slept is no reason.
    const watch = setInterval(() => {
      if (hand.line !== line || !this.hands.includes(hand)) return clearInterval(watch);
      if (!hand.ready || ++ticks * 5000 < HANGS) return;
      clearInterval(watch);
      (hand.worker as Worker).onerror?.(new ErrorEvent("error"));
    }, 5000);
  }

  private hire(): Hand {
    const hand: Hand = { worker: useHost.getState().on ? new HostHand() : new Worker(this.script, { type: "module" }), line: null, since: 0, ready: false };
    const first = !this.hands.length;
    const gone = () => {
      hand.worker.terminate();
      if (!this.hands.includes(hand)) return;
      this.hands = this.hands.filter((h) => h !== hand);
      const fewer = this.hands.length;
      // One less, for instance where the memory is full, is still enough. Its line is made by another.
      if (this.hands.length) this.most = () => fewer;
      else this.broken = true;
      this.loading = null;
      this.tell();
      this.pump();
    };
    hand.worker.onerror = gone;
    hand.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if ("progress" in data) {
        if (!first) return;
        this.loading = data.progress < 100 ? data.progress : null;
        return this.tell();
      }
      if ("ready" in data) {
        hand.ready = true;
        // Its first line waited for the model, which says nothing about the next.
        hand.since = performance.now();
        if (first) this.loading = null;
        this.tell();
        return this.pump();
      }
      if ("failed" in data) return gone();
      const line = hand.line;
      hand.line = null;
      if (line && "audio" in data) {
        const sound = new Blob([data.audio], { type: "audio/wav" });
        this.sounds.set(line.key, URL.createObjectURL(sound));
        void keep(line.key, sound);
        const took = (performance.now() - hand.since) / line.text.length;
        this.pace = this.pace === null ? took : this.pace * 0.5 + took * 0.5;
      } else if (line) this.bad.add(line.key);
      this.tell();
      this.pump();
    };
    this.hands.push(hand);
    return hand;
  }

  /** Waits for its turn to make what is for later. */
  private line() {
    if (this.asking || !navigator.locks) return;
    this.asking = true;
    navigator.locks
      .request(LOCK, async () => {
        // The one before may have made the same.
        await this.recall(this.later);
        await new Promise<void>((done) => {
          this.release = done;
          this.pump();
        });
      })
      // A presentation took it.
      .catch(() => !this.users && this.dismiss())
      .finally(() => {
        this.asking = false;
        this.release = undefined;
        this.pump();
      });
  }

  /** Nothing to do. The model leaves the memory if that stays so. */
  private rest() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => (this.hands.some((h) => h.line) ? this.rest() : this.stop()), IDLE);
  }

  private dismiss() {
    for (const { worker } of this.hands) worker.terminate();
    this.hands = [];
    this.loading = null;
  }

  private stop() {
    this.dismiss();
    this.wanted = [];
    for (const url of this.sounds.values()) URL.revokeObjectURL(url);
    this.sounds.clear();
  }
}

const QUICK = "/voice/quick.js";
const FULL = "/voice/worker.js";
/** Where quick.js and worker.js keep their models. */
const QUICK_MODEL = "md2arch-voice-model-1";
const FULL_MODEL = "transformers-cache";
/** The voices of Kokoro have an underscore in their name. */
const isFull = (voice: string) => voice.includes("_");
const fetching = new Map<string, Worker>();

export async function hasVoice(voice: string) {
  const kept = await (await caches.open(isFull(voice) ? FULL_MODEL : QUICK_MODEL)).keys();
  return isFull(voice) ? kept.some(({ url }) => url.includes("Kokoro") && url.endsWith(".onnx")) : kept.length >= 3;
}

/** Downloads the model of a voice for later. */
export function fetchVoice(voice: string) {
  const script = isFull(voice) ? FULL : QUICK;
  if (fetching.has(script)) return;
  const worker = new Worker(script, { type: "module" });
  fetching.set(script, worker);
  const over = () => {
    worker.terminate();
    fetching.delete(script);
  };
  // Without it, it is downloaded when someone asks for the voice.
  worker.onerror = over;
  worker.onmessage = ({ data }) => !("progress" in data) && over();
  worker.postMessage({ only: "load" });
}

/** One of each for the whole page, so that the next diagram does not start the model again. */
const kokoro = new Natural(FULL, handsHere);
/** Kitten TTS 2 Pico is made several times faster than it is said, so one is enough. */
const kitten = new Natural(QUICK, () => 1);
export const naturalOf = (voice: string) => (isFull(voice) ? kokoro : kitten);
const naturals = [kitten, kokoro];

/** Someone presents here, so other pages make no voices meanwhile. */
export function presenting() {
  const leave = naturals.map((n) => n.use());
  // The page around this one makes them, and has its own turn.
  if (useHost.getState().on) return () => leave.forEach((go) => go());
  let done = () => {};
  const over = new Promise<void>((go) => (done = go));
  navigator.locks?.request(LOCK, { steal: true }, () => over).catch(() => {});
  return () => {
    leave.forEach((go) => go());
    done();
  };
}
