import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { linesOf, tourLinesOf } from "@/domain/present/moments";
import { bestVoice, inOrder } from "@/domain/present/voice";
import { useHost } from "@/features/embed/host";
import { fetchVoice, hasVoice, naturalOf, presenting } from "./natural";

/** `off`, the voice of the device, or one of the natural voices. */
export type Voice = "off" | "device" | NaturalVoice;
/** Made faster than they are said. */
export const QUICK_VOICES = [["eleanor", "Eleanor", "Calm"], ["otis", "Otis", "Deep"], ["edith", "Edith", "Older, soft"], ["frank", "Frank", "Older, rough"]] as const;
/** From a model ten times as large, which takes a while to make each sentence. */
export const FULL_VOICES = [["af_heart", "Heart", "American"], ["am_michael", "Michael", "American"], ["bf_emma", "Emma", "British"], ["bm_george", "George", "British"]] as const;
export type NaturalVoice = (typeof QUICK_VOICES | typeof FULL_VOICES)[number][0];
/** Where nobody chose another one. */
export const DEFAULT_VOICE = "af_heart" satisfies NaturalVoice;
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

/** It begins once it can go on to the end. If that takes longer than this, rather with a wait here and there. */
const PATIENCE = 300_000;

/** How many lines are made, and about how long the others take. */
interface Progress {
  made: number;
  of: number;
  seconds: number | null;
}

interface Speech {
  voice: Voice;
  at: number;
  /** What is said at each step. Empty where it is only shown. */
  lines: string[];
  /** It goes on by itself, so it begins once it can do so without waiting between the steps. */
  playing: boolean;
  /** Another number says the same step again. */
  turn?: number;
  onDone(at: number): void;
}

/** Says the line of this step, again whenever `at` changes, and gets all others ready meanwhile. */
export function useSpeech({ voice, at, lines, playing, turn = 0, onDone }: Speech) {
  /** How much of the voice is here, in percent; null when it is, or is not needed. */
  const [loading, setLoading] = useState<number | null>(null);
  /** It cannot speak yet, and that takes long enough to say so. */
  const [waiting, setWaiting] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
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
  // On a tour, the page has seen to that for the whole file.
  const mustWait = useEffectEvent((since: number) => useHost.getState().play === undefined && playing && !begun.current && Date.now() - since < PATIENCE && !naturalOf(voice).canGoOn(lines.slice(at).filter(Boolean), voice));
  const speaks = useEffectEvent(() => {
    if (playing) begun.current = true;
  });

  useEffect(() => presenting(), []);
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
        if (Date.now() - since > 400) setWaiting(true);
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
      setWaiting(false);
    };
    void natural.want(inOrder(lines, at).filter(Boolean), voice);
    return () => {
      leave();
      audio.onended = null;
      audio.pause();
    };
  }, [voice, at, lines, problem, turn]);

  useEffect(() => {
    if (!isNatural(voice) || problem) return;
    const natural = naturalOf(voice);
    const said = lines.filter(Boolean);
    const look = setInterval(() => {
      const made = said.filter((l) => natural.sound(l, voice)).length;
      const ms = natural.left(said, voice);
      const now = made === said.length ? null : { made, of: said.length, seconds: ms === null ? null : Math.max(5, Math.ceil(ms / 5000) * 5) };
      setProgress((old) => (old?.made === now?.made && old?.seconds === now?.seconds && old?.of === now?.of ? old : now));
    }, 500);
    return () => {
      clearInterval(look);
      setProgress(null);
    };
  }, [voice, lines, problem]);

  return { loading, waiting: waiting || loading !== null, progress, problem };
}

/** Gets the voice for all of these diagrams ready, before anyone presents them. Only for a voice that was chosen before. `tour`: what is said on a tour. */
export function useAhead(pages: { name: string; source: string; before: string; after: string }[], voice: Voice, tour?: "brief" | "full") {
  const lines = useMemo(() => pages.flatMap((p) => {
    const notes = `${p.before}\n${p.after}`;
    return tour ? tourLinesOf(p.name, p.source, notes, tour === "brief").filter(Boolean) : linesOf(p.name, p.source, notes);
  }), [pages, tour]);
  useEffect(() => {
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!isNatural(voice) || !hasNatural() || saving) return;
    const natural = naturalOf(voice);
    void natural.ahead(lines, voice);
    return () => void natural.ahead([], voice);
  }, [lines, voice]);
}

/** The page itself comes first. */
const SETTLED = 2000;

/** Downloads a voice while someone looks at the page, so that the first Play does not wait for it. */
export function useEarlyVoice(on: boolean, voice: Voice = DEFAULT_VOICE) {
  useEffect(() => {
    const { saveData, type, effectiveType } = (navigator as { connection?: { saveData?: boolean; type?: string; effectiveType?: string } }).connection ?? {};
    if (!on || !isNatural(voice) || saveData || type === "cellular" || effectiveType?.includes("2g") || !navigator.locks || typeof caches === "undefined") return;
    let gone = false;
    const wait = setTimeout(async () => {
      if (!useHost.getState().on && !(await hasVoice(voice).catch(() => true)) && !gone) fetchVoice(voice);
    }, SETTLED);
    // One that has begun goes on: whoever pressed Play waits for it.
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [on, voice]);
}
