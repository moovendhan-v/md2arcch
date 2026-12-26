import { useEffect, useEffectEvent, useState } from "react";
import { bestVoice } from "@/domain/present/voice";

/** What public/voice/worker.js takes and answers. */
type ToWorker = { id: number; text: string; voice: string };
type FromWorker = { progress: number } | { failed: string } | { id: number; audio: ArrayBuffer } | { id: number; error: string };

/** `off`, the voice of the device, or one of the natural voices. */
export type Voice = "off" | "device" | NaturalVoice;
export const NATURAL_VOICES = [["af_heart", "Heart", "American"], ["am_michael", "Michael", "American"], ["bf_emma", "Emma", "British"], ["bm_george", "George", "British"]] as const;
export type NaturalVoice = (typeof NATURAL_VOICES)[number][0];
export const isNatural = (v: Voice): v is NaturalVoice => v !== "off" && v !== "device";
/** They come with the website, so there are none in the VS Code extension. */
export const hasNatural = () => location.protocol.startsWith("http");
export const canSpeak = () => typeof speechSynthesis !== "undefined";

/** Kokoro, an open voice model that runs in the browser: the text is not sent anywhere. */
class Natural {
  private worker?: Worker;
  private asked = new Map<string, Promise<string>>();
  private open = new Map<number, { done(url: string): void; fail(e: Error): void }>();
  private last = 0;
  progress = new Set<(percent: number) => void>();

  private start() {
    if (this.worker) return this.worker;
    const worker = new Worker("/voice/worker.js", { type: "module" });
    const failed = (why: string) => {
      for (const { fail } of this.open.values()) fail(new Error(why));
      this.open.clear();
      worker.terminate();
      if (this.worker === worker) this.worker = undefined;
    };
    worker.onerror = (e) => failed(e.message || "The voice could not start");
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if ("progress" in data) return this.progress.forEach((tell) => tell(data.progress));
      if ("failed" in data) return failed(data.failed);
      const waiting = this.open.get(data.id);
      this.open.delete(data.id);
      if ("error" in data) waiting?.fail(new Error(data.error));
      else waiting?.done(URL.createObjectURL(new Blob([data.audio], { type: "audio/wav" })));
    };
    return (this.worker = worker);
  }

  /** The address of the spoken text. The same text is only made once. */
  make(text: string, voice: NaturalVoice): Promise<string> {
    const key = `${voice} ${text}`;
    const known = this.asked.get(key);
    if (known) return known;
    const made = new Promise<string>((done, fail) => {
      const id = ++this.last;
      const worker = this.start();
      this.open.set(id, { done, fail });
      worker.postMessage({ id, text, voice } satisfies ToWorker);
    });
    this.asked.set(key, made);
    made.catch(() => this.asked.delete(key));
    return made;
  }

  stop() {
    this.worker?.terminate();
    this.worker = undefined;
    this.open.clear();
    for (const made of this.asked.values()) void made.then(URL.revokeObjectURL, () => {});
    this.asked.clear();
  }
}

function sayWithDevice(text: string, done: () => void): () => void {
  if (!canSpeak()) return () => {};
  const words = new SpeechSynthesisUtterance(text);
  words.voice = bestVoice(speechSynthesis.getVoices(), navigator.language);
  words.onend = words.onerror = done;
  // Some browsers drop what is said right after stopping what came before.
  const wait = setTimeout(() => speechSynthesis.speak(words), 80);
  return () => {
    clearTimeout(wait);
    words.onend = words.onerror = null;
    speechSynthesis.cancel();
  };
}

/** Says `text`, again whenever `at` changes, and gets `ahead` ready meanwhile. */
export function useSpeech({ voice, at, text, ahead, onDone }: { voice: Voice; at: number; text: string; ahead?: string; onDone(at: number): void }) {
  const [natural] = useState(() => new Natural());
  /** How much of the voice is here, in percent; null when it is, or is not needed. */
  const [loading, setLoading] = useState<number | null>(null);
  /** The sentence is being made, and that takes long enough to say so. */
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState(false);
  const done = useEffectEvent(onDone);
  // What cannot be loaded is not asked for again until the voice is chosen anew.
  const [tried, setTried] = useState(voice);
  if (tried !== voice) {
    setTried(voice);
    setProblem(false);
  }

  useEffect(() => {
    const tell = (percent: number) => setLoading(percent < 100 ? percent : null);
    natural.progress.add(tell);
    return () => {
      natural.progress.delete(tell);
      natural.stop();
    };
  }, [natural]);

  useEffect(() => {
    if (voice === "off") return;
    const finished = () => done(at);
    if (!isNatural(voice) || problem) return sayWithDevice(text, finished);
    let stale = false;
    const audio = new Audio();
    audio.onended = finished;
    const slow = setTimeout(() => setPreparing(true), 400);
    const here = () => {
      clearTimeout(slow);
      setPreparing(false);
    };
    natural.make(text, voice).then(
      (url) => {
        setLoading(null);
        if (stale) return;
        here();
        audio.src = url;
        // The browser may refuse sound before the first click on a page.
        audio.play().catch(() => !stale && finished());
        if (ahead) natural.make(ahead, voice).catch(() => {});
      },
      () => {
        setLoading(null);
        if (stale) return;
        here();
        setProblem(true);
      },
    );
    return () => {
      stale = true;
      here();
      audio.onended = null;
      audio.pause();
    };
  }, [natural, voice, at, text, ahead, problem]);

  return { loading, preparing, problem };
}
