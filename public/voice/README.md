`kokoro-1.2.1.js` is `dist/kokoro.web.js` of [kokoro-js](https://www.npmjs.com/package/kokoro-js) 1.2.1, unchanged, under the
Apache License 2.0 (`LICENSE`). It is kept here because the npm package also installs a large runtime for servers, which nothing here uses.

`worker.js` is ours. The voice model itself comes from Hugging Face the first time someone chooses a natural voice, and its runtime from jsDelivr.

`quick.js` is ours as well. Its files are downloaded in the background once a file is opened, so that the first Play does not wait for them; not with data saving on or on a mobile network. It runs [Kitten TTS 2 Pico](https://huggingface.co/KittenML/kitten-tts-2-pico) (Apache License 2.0), which also comes from
Hugging Face, with ONNX Runtime from jsDelivr, and uses Kokoro's file above only to turn text into sounds.
