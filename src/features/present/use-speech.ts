import { useEffect, useEffectEvent, useRef, useState } from "react";
import { bestVoice, inOrder } from "@/domain/present/voice";
import { naturalOf, naturals } from "./natural";

/** `off`, the voice of the device, or one of the natural voices. */
export type Voice = "off" | "device" | NaturalVoice;
/** Made faster than they are said. */
export const QUICK_VOICES = [["eleanor", "Eleanor", "Calm"], ["otis", "Otis", "Deep"], ["edith", "Edith", "Older, soft"], ["frank", "Frank", "Older, rough"]] as const;
/** From a model ten times as large, which takes a while to make each sentence. */
export const FULL_VOICES = [["af_heart", "Heart", "American"], ["am_michael", "Michael", "American"], ["bf_emma", "Emma", "British"], ["bm_george", "George", "British"]] as const;
export type NaturalVoice = (typeof QUICK_VOICES | typeof FULL_VOICES)[number][0];
export const isNatural = (v: Voice): v is NaturalVoice => v !== "off" && v !== "device";
/** They come with the website, so there are none in the VS Code extension. */
export const hasNatural = () => location.protocol.startsWith("http");
export const canSpeak = () => typeof speechSynthesis !== "undefined";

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

/** Rather a wait here and there than one longer than this before anything is said. */
const PATIENCE = 30_000;

interface Speech {
  voice: Voice;
  at: number;
  /** What is said at each step. */
  lines: string[];
  /** It goes on by itself, so it begins once it can do so without waiting between the steps. */
  playing: boolean;
  onDone(at: number): void;
}

/** Says the line of this step, again whenever `at` changes, and gets all others ready meanwhile. */
export function useSpeech({ voice, at, lines, playing, onDone }: Speech) {
  /** How much of the voice is here, in percent; null when it is, or is not needed. */
  const [loading, setLoading] = useState<number | null>(null);
  /** How many lines are made, while that takes long enough to say so. */
  const [preparing, setPreparing] = useState<{ made: number; of: number } | null>(null);
  const [problem, setProblem] = useState(false);
  const done = useEffectEvent(onDone);
  // What cannot be loaded is not asked for again until the voice is chosen anew.
  const [tried, setTried] = useState(voice);
  if (tried !== voice) {
    setTried(voice);
    setProblem(false);
  }
  /** It plays and has begun to speak: from here on it only waits where it must. */
  const begun = useRef(false);
  useEffect(() => {
    if (!playing) begun.current = false;
  }, [playing]);
  const mustWait = useEffectEvent((since: number) => playing && !begun.current && Date.now() - since < PATIENCE && !naturalOf(voice).canGoOn(lines.slice(at), voice));
  const speaks = useEffectEvent(() => {
    if (playing) begun.current = true;
  });

  useEffect(() => {
    const leave = naturals.map((n) => n.use());
    return () => leave.forEach((go) => go());
  }, []);
  useEffect(() => naturalOf(voice).again(), [voice]);

  useEffect(() => {
    if (voice === "off") return;
    const text = lines[at];
    const finished = () => done(at);
    if (!isNatural(voice) || problem) return sayWithDevice(text, finished);
    const natural = naturalOf(voice);
    const audio = new Audio();
    audio.onended = finished;
    let since = Date.now();
    let over = false;
    const look = () => {
      if (over) return;
      setLoading(natural.loading);
      // The download has its own message, and is no reason to be impatient with what comes after it.
      if (natural.loading !== null) since = Date.now();
      if (natural.broken || natural.isBad(text, voice)) {
        leave();
        return setProblem(true);
      }
      const url = natural.sound(text, voice);
      if (!url || mustWait(since)) {
        if (Date.now() - since > 400) setPreparing({ made: lines.filter((l) => natural.sound(l, voice)).length, of: lines.length });
        return;
      }
      leave();
      speaks();
      audio.src = url;
      // The browser may refuse sound before the first click on a page.
      audio.play().catch(() => audio.onended && finished());
    };
    const unwatch = natural.watch(look);
    const again = setInterval(look, 500);
    const leave = () => {
      over = true;
      unwatch();
      clearInterval(again);
      setLoading(null);
      setPreparing(null);
    };
    void natural.want(inOrder(lines, at), voice);
    return () => {
      leave();
      audio.onended = null;
      audio.pause();
    };
  }, [voice, at, lines, problem]);

  return { loading, preparing, problem };
}
