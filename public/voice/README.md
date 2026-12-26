`kokoro-1.2.1.js` is `dist/kokoro.web.js` of [kokoro-js](https://www.npmjs.com/package/kokoro-js) 1.2.1, unchanged, under the
Apache License 2.0 (`LICENSE`). It is kept here because the npm package also installs a large runtime for servers, which nothing here uses.

`worker.js` is ours. The voice model itself comes from Hugging Face the first time someone chooses a natural voice, and its runtime from jsDelivr.
