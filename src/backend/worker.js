// Runs the AI models on this device. It downloads model files, but never uploads
// video sound, pictures or text.

import { Tensor, env, pipeline } from './lib/transformers.min.js';
import * as ort from './lib/ort.webgpu.min.mjs';
import { createScreenReader } from './models/screen-text.js';
import { FRAME, SAMPLE_RATE, chooseLanguage, cleanTranscript, createDetectorInput, createSegmenter } from './models/speech.js';

// All engine code comes with the extension. Only model files are downloaded.
const LIB = new URL('./lib/', import.meta.url).href;
for (const wasm of [env.backends.onnx.wasm, ort.env.wasm]) {
  wasm.wasmPaths = LIB;
  wasm.numThreads = 1; // more threads need a setting that extension pages don't have
}
env.allowLocalModels = false;
env.useWasmCache = false;

// Everything is pinned to an exact version. Files loaded here are also checked
// against a SHA-256 fingerprint.
const HUB = 'https://huggingface.co';
const FILES = {
  det: {
    url: `${HUB}/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/e6f4fa85f00e168c862bc462aebca69eef9b3d3d/inference.onnx`,
    sha256: 'a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d',
  },
  rec: {
    url: `${HUB}/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/resolve/5c6f574b8e2230adf4287b33e736d71b9fabd28e/inference.onnx`,
    sha256: '92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08',
  },
  vad: {
    url: `${HUB}/onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx`,
    sha256: 'a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808',
  },
};
const WHISPER = {
  model: 'onnx-community/whisper-base',
  revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
  dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
};
const CACHE = 'sign-feed-models-v1';
const TOTAL_BYTES = 190e6; // only used to show progress
const MAX_WAITING = 2; // if Whisper falls behind, skip older speech
const RETRY_MS = [2000, 8000];

const clients = new Map();
const status = { speech: 'off', screen: 'off', percent: 0 };
const downloaded = new Map();
let loading = null;
let whisper = null;
let vad = null;
let readScreen = null;

function setStatus(changes) {
  const before = JSON.stringify(status);
  Object.assign(status, changes);
  if (JSON.stringify(status) !== before) postMessage({ type: 'status', ...status });
}

function addProgress(name, bytes) {
  downloaded.set(name, bytes);
  const sum = [...downloaded.values()].reduce((a, b) => a + b, 0);
  setStatus({ percent: Math.max(status.percent, Math.min(99, Math.round((100 * sum) / TOTAL_BYTES))) });
}

// An engine can't run two tasks at once, so each one gets its own queue.
// Whisper has its own engine, so it doesn't hold up the others.
function createQueue() {
  let last = Promise.resolve();
  return (task) => {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  };
}
const smallModels = createQueue();
const largeModel = createQueue();

async function download(url, name) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name}: download failed (${response.status})`);
  const parts = [];
  let size = 0;
  for (let reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    addProgress(name, size);
  }
  return new Blob(parts).arrayBuffer();
}

async function isCorrect(bytes, sha256) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join('') === sha256;
}

async function loadSession(name) {
  const { url, sha256 } = FILES[name];
  const cache = await caches.open(CACHE);
  const saved = await cache.match(url);
  let bytes = saved ? await saved.arrayBuffer() : null;
  if (!bytes || !(await isCorrect(bytes, sha256))) {
    bytes = await download(url, name);
    if (!(await isCorrect(bytes, sha256))) throw new Error(`${name}: the downloaded file is not the expected one`);
    try {
      await cache.put(url, new Response(bytes));
    } catch (error) {
      // For example, the disk is full. It still works now, but this file will
      // need downloading again next time.
      console.warn(`Sign Feed: couldn't save the ${name} model.`, error);
    }
  }
  addProgress(name, bytes.byteLength);
  return ort.InferenceSession.create(new Uint8Array(bytes), {
    executionProviders: ['wasm'],
    logSeverityLevel: 3, // errors only: these models cause many harmless warnings
  });
}

async function loadScreen() {
  if (readScreen) return;
  setStatus({ screen: 'loading' });
  const characters = await (await fetch(new URL('./models/characters.json', import.meta.url))).json();
  const [det, rec] = await smallModels(async () => [await loadSession('det'), await loadSession('rec')]);
  readScreen = createScreenReader({ ort, det, rec, characters });
  setStatus({ screen: 'ready' });
}

async function loadSpeech() {
  if (whisper && vad) return;
  // Without this, speech would be processed much more slowly than it's spoken.
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter?.features.has('shader-f16')) {
    setStatus({ speech: 'noGpu' });
    return;
  }
  setStatus({ speech: 'loading' });
  vad ??= await smallModels(() => loadSession('vad'));
  const model = await pipeline('automatic-speech-recognition', WHISPER.model, {
    revision: WHISPER.revision,
    dtype: WHISPER.dtype,
    device: 'webgpu',
    progress_callback: (p) => {
      if (p.status === 'progress') addProgress(p.file, p.loaded);
    },
  });
  // The first run is slow because it prepares the graphics code, so do it now.
  await model(new Float32Array(SAMPLE_RATE), { language: 'english', task: 'transcribe', max_new_tokens: 4 });
  whisper = model;
  setStatus({ speech: 'ready' });
}

// Without this, a short network problem while the large speech model downloads
// would leave only screen text working.
async function withRetries(job) {
  for (const delay of RETRY_MS) {
    try {
      return await job();
    } catch (error) {
      console.warn('Sign Feed: loading failed. Trying again.', error);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return job();
}

function load() {
  loading ??= (async () => {
    const jobs = [['screen', loadScreen], ['speech', loadSpeech]];
    for (const [name, job] of jobs) {
      try {
        await withRetries(job);
      } catch (error) {
        console.error(`Sign Feed: couldn't load the ${name} reader.`, error);
        setStatus({ [name]: 'failed' });
      }
    }
  })().finally(() => { loading = null; }); // the next video tries again if this failed
  return loading;
}

function fromBase64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

function resetSpeech(client) {
  client.segment = createSegmenter();
  client.detectorInput = createDetectorInput();
  client.state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]);
  client.rest = new Float32Array(0);
  client.waiting = [];
}

// Whisper's first step scores every language. The library skips that step and
// assumes English unless it's told the language, so run it here.
async function detectLanguage(audio) {
  const { processor, model } = whisper;
  const { decoder_start_token_id: first, lang_to_id: languages } = model.generation_config;
  const { input_features } = await processor(audio);
  const output = await model({
    input_features,
    decoder_input_ids: new Tensor('int64', BigInt64Array.of(BigInt(first)), [1, 1]),
  });
  const { data } = output.logits;
  const codes = Object.keys(languages);
  const raw = codes.map((code) => data[languages[code]]);
  const highest = Math.max(...raw);
  const weights = raw.map((value) => Math.exp(value - highest));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  // Free the graphics memory used by the other outputs.
  for (const value of Object.values(output)) {
    if (value?.location === 'gpu-buffer') value.dispose();
  }
  // Codes look like <|ko|>.
  return Object.fromEntries(codes.map((code, i) => [code.slice(2, -2), weights[i] / total]));
}

// Whisper language codes look like sw, en or haw.
function isWhisperLanguage(code) {
  return Object.hasOwn(whisper.model.generation_config.lang_to_id, `<|${code}|>`);
}

async function transcribe(client, audio) {
  const chosen = isWhisperLanguage(client.lang) ? client.lang : null;
  const lang = chosen ?? chooseLanguage(await detectLanguage(audio));
  if (!lang) return { otherLanguage: true };
  const { text } = await whisper(audio, { language: lang, task: 'transcribe', max_new_tokens: 96 });
  return { text: cleanTranscript(text), lang };
}

async function transcribeWaiting(client) {
  if (client.transcribing) return;
  client.transcribing = true;
  try {
    while (client.waiting.length > 0) {
      const { audio, session } = client.waiting.shift();
      const { text, lang, otherLanguage } = await largeModel(() => transcribe(client, audio));
      if (!clients.has(client.id) || session !== client.session) continue;
      if (otherLanguage) postMessage({ type: 'otherLanguage', id: client.id, session });
      else if (text) postMessage({ type: 'speech', id: client.id, session, text, lang });
    }
  } finally {
    client.transcribing = false;
  }
}

async function handleAudio(client, session, base64) {
  if (!whisper || !vad || session !== client.session) return;
  const samples = new Int16Array(fromBase64(base64).buffer);
  const all = new Float32Array(client.rest.length + samples.length);
  all.set(client.rest);
  for (let i = 0; i < samples.length; i++) all[client.rest.length + i] = samples[i] / 32768;

  let start = 0;
  for (; start + FRAME <= all.length; start += FRAME) {
    const frame = all.slice(start, start + FRAME);
    const input = client.detectorInput(frame);
    const { output, stateN } = await smallModels(() => vad.run({
      input: new ort.Tensor('float32', input, [1, input.length]),
      sr: new ort.Tensor('int64', BigInt64Array.of(BigInt(SAMPLE_RATE)), []),
      state: client.state,
    }));
    if (session !== client.session) return; // the video changed meanwhile
    client.state = stateN;
    const piece = client.segment(frame, output.data[0]);
    if (piece) {
      client.waiting.push({ audio: piece.audio, session });
      if (client.waiting.length > MAX_WAITING) client.waiting.shift();
      transcribeWaiting(client).catch((error) => console.error('Sign Feed: speech reading failed.', error));
    }
  }
  client.rest = all.slice(start);
}

async function handleFrame(client, session, base64) {
  let lines = [];
  try {
    if (readScreen && session === client.session) {
      const image = await createImageBitmap(new Blob([fromBase64(base64)], { type: 'image/jpeg' }));
      try {
        lines = (await smallModels(() => readScreen(image))).map((line) => line.text);
      } finally {
        image.close();
      }
    }
  } finally {
    // Always reply, because the page waits for this before sending another picture.
    postMessage({ type: 'screen', id: client.id, session, lines });
  }
}

addEventListener('message', ({ data }) => {
  const { id, type, session } = data;
  if (type === 'close') {
    clients.delete(id);
    return;
  }
  if (type === 'start') {
    const client = clients.get(id) ?? { id, work: Promise.resolve(), transcribing: false };
    // Any other value means detect the language.
    Object.assign(client, { session, lang: /^[a-z]{2,3}$/.test(data.lang) ? data.lang : 'auto' });
    resetSpeech(client);
    clients.set(id, client);
    // This tries again, so don't report an old failure.
    if (!loading) {
      for (const name of ['speech', 'screen']) if (status[name] === 'failed') setStatus({ [name]: 'off' });
    }
    postMessage({ type: 'status', id, ...status });
    load();
    return;
  }
  const client = clients.get(id);
  if (!client) return;
  if (type === 'audio') {
    // Keep sound in order: each piece depends on the one before it.
    client.work = client.work
      .then(() => handleAudio(client, session, data.pcm))
      .catch((error) => console.error('Sign Feed: speech detection failed.', error));
  } else if (type === 'frame') {
    handleFrame(client, session, data.jpeg)
      .catch((error) => console.error('Sign Feed: screen text reading failed.', error));
  }
});
