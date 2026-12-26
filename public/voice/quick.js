// Kitten TTS 2 Pico: a small open voice model that makes speech several times faster than it is said.
// In and out: the same as worker.js, and `{ only: "load" }` in, `{ loaded: true }` out, to download it for later.
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs";
import { KokoroTTS } from "./kokoro-1.2.1.js";

const FROM = "https://huggingface.co/KittenML/kitten-tts-2-pico/resolve/main/";
const RATE = 24000;
ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
ort.env.wasm.numThreads = 1;

const STORE = "md2arch-voice-model-1";
/** Pages that wait for the same file hear here how much of it is there. */
const news = new BroadcastChannel(STORE);

/** A file, from the store of this browser once it was downloaded. `tell` hears how much is here, in percent. */
async function file(name, tell) {
  const store = await caches.open(STORE).catch(() => null);
  const known = async () => (await store?.match(FROM + name))?.arrayBuffer();
  const here = await known();
  if (here) return here;
  const hear = ({ data }) => data.name === name && tell?.(data.progress);
  news.addEventListener("message", hear);
  try {
    // Only one of all open pages downloads it. The others find it in the store.
    return await navigator.locks.request(`${STORE} ${name}`, async () => (await known()) ?? download(name, store, tell));
  } finally {
    news.removeEventListener("message", hear);
  }
}

async function download(name, store, tell) {
  const answer = await fetch(FROM + name);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  const size = Number(answer.headers.get("content-length"));
  const parts = [];
  let here = 0;
  let told = -1;
  for (const reader = answer.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    here += value.length;
    const progress = Math.min(100, Math.round((here / size) * 100));
    if (!size || progress === told) continue;
    told = progress;
    tell?.(progress);
    news.postMessage({ name, progress });
  }
  const whole = new Blob(parts);
  await store?.put(FROM + name, new Response(whole)).catch(() => {});
  return whole.arrayBuffer();
}

const files = (tell) => Promise.all([file("kitten_tts_2_pico_en.onnx", tell), file("voices_en.npz"), file("vocab.json")]);

/** Everything that is needed later, without starting the model. The browser keeps the runtime itself. */
async function load() {
  await Promise.all([files(), ...["mjs", "wasm"].map(async (end) => (await fetch(`${ort.env.wasm.wasmPaths}ort-wasm-simd-threaded.${end}`)).arrayBuffer())]);
}

/** The voices are arrays in a zip file that is not compressed: 510 styles of 256 numbers each, one for each length. */
function voicesIn(zip) {
  const view = new DataView(zip);
  const voices = {};
  let end = zip.byteLength - 22;
  while (view.getUint32(end, true) !== 0x06054b50) end--;
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const [length, extra, remark] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
    const name = new TextDecoder().decode(new Uint8Array(zip, at + 46, length));
    const local = view.getUint32(at + 42, true);
    const array = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const numbers = array + 10 + view.getUint16(array + 8, true);
    voices[name.replace(".npy", "")] = new Float32Array(zip.slice(numbers, numbers + 510 * 256 * 4));
    at += 46 + length + extra + remark;
  }
  return voices;
}

let sounds;
/** Reads numbers and abbreviations as words, and words as sounds. That part of Kokoro needs no model. */
const reader = new KokoroTTS(null, (text) => {
  sounds = text;
  throw reader;
});
/** The model writes some sounds with one letter that are two elsewhere. */
const ONE = [["eɪ", "A"], ["aɪ", "I"], ["oʊ", "O"], ["əʊ", "O"], ["aʊ", "W"], ["ɔɪ", "Y"], ["tʃ", "ʧ"], ["dʒ", "ʤ"], ["əl", "ᵊl"], ["ɜːɹ", "ɜː"], ["ɜː", "ɜɹ"], ["oː", "ɔ"], ["ɾ", "T"], ["n̩", "ᵊn"], ["ɚ", "əɹ"], ["ɐ", "ə"], ["ː", ""], ["r", "ɹ"], ["g", "ɡ"]];
async function soundsOf(text) {
  await reader.generate(text, { voice: "af_heart" }).catch((e) => {
    if (e !== reader) throw e;
  });
  return ONE.reduce((s, [two, one]) => s.replaceAll(two, one), sounds);
}

function wav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return view.buffer;
}

async function start() {
  const [model, voices, letters] = await files((progress) => postMessage({ progress }));
  return { session: await ort.InferenceSession.create(model), voices: voicesIn(voices), letters: JSON.parse(new TextDecoder().decode(letters)) };
}

async function say({ session, voices, letters }, text, voice) {
  // The model takes 510 sounds at once.
  const ids = [...(await soundsOf(text))].map((c) => letters[c]).filter((id) => id !== undefined).slice(0, 508);
  const input = BigInt64Array.from([0, ...ids, 0], BigInt);
  const out = await session.run({
    input_ids: new ort.Tensor("int64", input, [1, input.length]),
    style: new ort.Tensor("float32", voices[voice].slice(ids.length * 256, (ids.length + 1) * 256), [1, 256]),
    speed: new ort.Tensor("float32", new Float32Array([1]), [1]),
  });
  return wav(out[session.outputNames[0]].data);
}

let model;
let told = false;
let queue = Promise.resolve();
const why = (e) => (e instanceof Error ? e.message : String(e));
self.onmessage = ({ data: { id, text, voice, only } }) => {
  if (only === "load") return void load().then(() => postMessage({ loaded: true }), (e) => postMessage({ failed: why(e) }));
  queue = queue.then(async () => {
    let ready;
    try {
      ready = await (model ??= start());
    } catch (e) {
      model = undefined;
      return postMessage({ failed: why(e) });
    }
    if (!told) postMessage({ ready: (told = true) });
    try {
      const audio = await say(ready, text, voice);
      postMessage({ id, audio }, [audio]);
    } catch (e) {
      postMessage({ id, error: why(e) });
    }
  });
};
