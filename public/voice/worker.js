// Makes speech away from the page, so that arrows keep moving meanwhile.
// In: { id, text, voice }. Out: { progress }, { ready }, { failed }, { id, audio } or { id, error }.
// `{ only: "load" }` downloads the model for later, and answers { loaded } or { failed }.
import { KokoroTTS } from "./kokoro-1.2.1.js";

const FROM = "onnx-community/Kokoro-82M-v1.0-ONNX";
/** Pages that wait for the same download hear here how much of it is there. */
const news = new BroadcastChannel("kokoro-model");
news.onmessage = ({ data }) => postMessage({ progress: data });

let model;
let told = false;
const open = () =>
  KokoroTTS.from_pretrained(FROM, {
    dtype: "q8",
    device: "wasm",
    // Several files come in side by side; the model is the one that takes time.
    progress_callback: (p) => {
      if (p.status !== "progress" || !p.file.endsWith(".onnx")) return;
      const progress = Math.round(p.progress);
      postMessage({ progress });
      news.postMessage(progress);
    },
  });
/** transformers.js keeps the model there. */
const here = async () => (await (await caches.open("transformers-cache")).keys()).some(({ url }) => url.includes("Kokoro") && url.endsWith(".onnx"));
/** Only one of all open pages downloads it. The others wait, and find it in the store. */
const load = () =>
  (model ??= (async () => {
    if (!navigator.locks || (await here().catch(() => true))) return open();
    return navigator.locks.request("kokoro-model", open);
  })());

const VOICES = ["af_heart", "am_michael", "bf_emma", "bm_george"];
/** The other voices are small, so that changing to one of them does not wait for a download. Kept where kokoro-js looks for them. */
const others = async () => {
  const store = await caches.open("kokoro-voices");
  for (const id of VOICES) {
    const from = `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/${id}.bin`;
    if (await store.match(from)) continue;
    const answer = await fetch(from);
    if (answer.ok) await store.put(from, answer);
  }
};

/** 16 bits are as good for speech, and half the size. */
function wav({ audio, sampling_rate: rate }) {
  const view = new DataView(new ArrayBuffer(44 + audio.length * 2));
  const word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + audio.length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, audio.length * 2, true);
  audio.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return view.buffer;
}

/** While the model is on its way: later this worker is too busy with making speech. */
let asked;

/** One at a time, in the order they were asked for. */
let queue = Promise.resolve();
const why = (e) => (e instanceof Error ? e.message : String(e));
self.onmessage = ({ data: { id, text, voice, only } }) => {
  asked ??= others().catch(() => {});
  if (only === "load") return void Promise.all([load(), asked]).then(() => postMessage({ loaded: true }), (e) => postMessage({ failed: why(e) }));
  queue = queue.then(async () => {
    let tts;
    try {
      // A large download on a shaky connection deserves a second try.
      tts = await load().catch(() => {
        model = undefined;
        return new Promise((go) => setTimeout(go, 1000)).then(load);
      });
    } catch (e) {
      model = undefined;
      return postMessage({ failed: why(e) });
    }
    if (!told) postMessage({ ready: (told = true) });
    try {
      const audio = wav(await tts.generate(text, { voice }));
      postMessage({ id, audio }, [audio]);
    } catch (e) {
      postMessage({ id, error: why(e) });
    }
  });
};
