import { create } from "zustand";

/** What the page around a frame says about reading aloud, with `{ type: "md2magic:voice", … }`. */
interface Host {
  /** That page makes the voices, so nothing is downloaded or made here. */
  on: boolean;
  /** It is on a tour through its file, and this is part of it: whether it plays now. Undefined: no tour. */
  play?: boolean;
  voice: string;
  /** Only the most important is said. */
  brief: boolean;
}
export const useHost = create<Host>(() => ({ on: false, voice: "", brief: false }));

export const tell = (type: string, more = {}) => window.parent.postMessage({ type: `md2magic:${type}`, ...more }, "*");

/** Takes such a message, and says whether it was one. */
export function hearHost(data: { type?: unknown; play?: unknown; voice?: unknown; brief?: unknown }) {
  if (data?.type !== "md2magic:voice") return false;
  useHost.setState({ on: true, play: typeof data.play === "boolean" ? data.play : undefined, voice: typeof data.voice === "string" ? data.voice : "", brief: data.brief === true });
  return true;
}

type Answer = { progress: number } | { ready: true } | { failed: string } | { audio: Blob } | { error: string };
/** Looks like a worker with a voice model, but the page around this frame does the work. */
export class HostHand {
  private static last = 0;
  private mine = new Map<number, number>();
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: unknown = null;
  private hear = ({ source, data }: MessageEvent) => {
    if (source !== window.parent || data?.type !== "md2magic:said") return;
    const { id, ...answer } = data as { id?: number } & Answer;
    if ("progress" in answer) return this.give({ progress: answer.progress });
    const own = this.mine.get(id ?? 0);
    if (own === undefined) return;
    this.mine.delete(id!);
    this.give({ ...answer, id: own });
  };
  constructor() {
    window.addEventListener("message", this.hear);
    queueMicrotask(() => this.give({ ready: true }));
  }
  private give(data: object) {
    this.onmessage?.({ data } as MessageEvent);
  }
  postMessage({ id, text, voice }: { id: number; text: string; voice: string }) {
    this.mine.set(++HostHand.last, id);
    tell("say", { id: HostHand.last, text, voice });
  }
  terminate() {
    window.removeEventListener("message", this.hear);
    for (const id of this.mine.keys()) tell("unsay", { id });
  }
}
