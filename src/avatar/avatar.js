// The avatar page. It's shown inside the video panel, gets pictures of the video
// from it, and copies the signer's body, hands and face onto a 3D person. It
// also reads single ASL signs. Everything runs on this device.
//
// With ?build in its address, it instead tracks the bundled sign clips and
// returns their patterns (see tools/build-sign-patterns.mjs).

import * as THREE from './lib/three/three.module.js';
import { GLTFLoader } from './lib/three/GLTFLoader.js';
import { createRecognizer, frameFeatures } from './recognize.js';
import { createRig, facesCamera, findTargets, matchFaceShapes, restTargets, steadyHands } from './retarget.js';
import { createTracker } from './track.js';

const GLB = new URL('./glb/', import.meta.url);
const SIGNS = new URL('../../signs/', import.meta.url);
const RATE = 10; // pictures a second, for both the clips and the video
const FOLLOW = 14; // how quickly the avatar catches up with the signer, per second
const LOST_MS = 800; // after this long without seeing anyone, return to rest

const canvas = document.querySelector('canvas');
let tracker = null;
let rig = null;
let faceParts = []; // [{ mesh, shapes: [[name, index]] }]
let recognizer = null;
let port = null;
let targets = restTargets();
let face = null;
let seenAt = 0;
let blinkAt = performance.now() + 3000;
let lastMoment = null; // { features, time }: the last moment given to the recognizer
let heldHands = {}; // the last good pose of each hand (see steadyHands)

// Tell the panel how loading is going.
function report(message) {
  port?.postMessage(message);
}

async function loadPerson(scene) {
  const { scene: person } = await new GLTFLoader().loadAsync(new URL('avatar.glb', GLB).href);
  person.traverse((node) => {
    if (!node.isMesh) return;
    node.frustumCulled = false; // the arms move outside the resting shape's box
    for (const material of [].concat(node.material)) {
      if (material.map) material.map.anisotropy = 4;
    }
    // Each material is a separate part, and the face shapes are on each part.
    if (node.morphTargetDictionary) faceParts.push({ mesh: node, shapes: matchFaceShapes(node.morphTargetDictionary) });
  });
  scene.add(person);
  rig = createRig(person);
  rig.pose(targets, 1);
}

function createScene() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  // Room for the hands at both sides and above the head. Units are centimetres.
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 1000);
  camera.position.set(0, 136, 158);
  camera.lookAt(0, 135, 0);
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0x6d7f94, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-80, 220, 200);
  const fill = new THREE.DirectionalLight(0xdbe8ff, 0.8);
  fill.position.set(120, 120, 120);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2);
  rim.position.set(0, 200, -150);
  scene.add(key, fill, rim);

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the same height in view, so a narrow panel doesn't cut off the head.
    camera.fov = w / h < 1.2 ? 34 : 30;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return { renderer, scene, camera };
}

// Eases each face shape toward what the signer shows. Without a face, it blinks
// now and then, so it doesn't stare.
function updateFace(now, amount) {
  let blink = 0;
  if (!face) {
    if (now > blinkAt) blinkAt = now + 2500 + Math.random() * 3000;
    const t = (blinkAt - now) / 140;
    blink = t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
  }
  for (const { mesh, shapes } of faceParts) {
    const influences = mesh.morphTargetInfluences;
    for (const [name, index] of shapes) {
      let value = face?.[name] ?? 0;
      if (!face && name.startsWith('eyeBlink')) value = blink;
      influences[index] += (Math.min(1, value) - influences[index]) * (face ? amount : 0.5);
    }
  }
}

function startDrawing({ renderer, scene, camera }) {
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden || !rig) return;
    if (now - seenAt > LOST_MS) {
      targets = restTargets();
      face = null;
    }
    const amount = 1 - Math.exp(-FOLLOW * seconds);
    rig.pose(targets, amount);
    updateFace(now, amount);
    renderer.render(scene, camera);
  });
}

async function loadPatterns() {
  try {
    const response = await fetch(new URL('sign-patterns.json', SIGNS));
    if (!response.ok) return null;
    const { rate, patterns } = await response.json();
    return createRecognizer(patterns, { rate });
  } catch (error) {
    console.warn('Sign Feed: the sign patterns could not be read, so signs won’t be read.', error);
    return null;
  }
}

// Gives the recognizer RATE moments a second, whatever the speed of this
// computer. When pictures arrive further apart, the moments between are filled
// in, so a sign doesn't look faster than it is. time: when the picture was taken.
function read(features, time) {
  if (!recognizer) return null;
  const step = 1000 / RATE;
  const gap = lastMoment ? Math.round((time - lastMoment.time) / step) : 1;
  if (gap < 1) return null; // too soon after the last moment
  let sign = null;
  // After a long gap, such as a pause, don't invent the movement in between.
  const filled = gap <= 5 ? gap : 1;
  for (let i = 1; i <= filled; i++) {
    const share = i / filled;
    const moment = i === filled ? features : lastMoment.features.map((n, k) => n + (features[k] - n) * share);
    sign = recognizer.push(moment, Date.now()) ?? sign;
  }
  lastMoment = { features, time: lastMoment && gap <= 5 ? lastMoment.time + gap * step : time };
  return sign;
}

function handleFrame({ image, time }) {
  let result;
  try {
    result = tracker.track(image, time);
  } catch (error) {
    // Always reply, because the panel waits for this. A picture from a video the
    // page isn't allowed to read can't be tracked.
    const blocked = error?.name === 'SecurityError';
    if (!blocked) console.warn('Sign Feed: tracking failed.', error);
    report({ type: 'done', seen: false, sign: null, error: blocked ? 'blocked' : 'failed' });
    return;
  } finally {
    image.close?.();
  }
  // Only a person facing the camera is copied, as a signer faces it. Someone seen
  // from behind, such as a dancer, would twist the avatar's arms. A close-up of
  // hands, with no body in the picture, is copied too.
  const seen = result.seen && (result.posePicture ? facesCamera(result.posePicture) : true);
  if (seen) {
    seenAt = performance.now();
    targets = { ...restTargets(), ...steadyHands(findTargets(result.pose, result.hands), heldHands, seenAt) };
    face = result.face;
  }
  const sign = read(seen ? frameFeatures(result.pose, result.hands) : frameFeatures(null, {}), time);

  // The panel waits for this before sending the next picture.
  report({ type: 'done', seen, sign });
}

function listen() {
  // The panel sends a private channel first. Only the first one is used, so the
  // page can't take over the avatar later.
  addEventListener('message', (event) => {
    if (port || event.source !== parent || event.data?.type !== 'sign-feed-avatar' || !event.ports[0]) return;
    port = event.ports[0];
    port.onmessage = ({ data }) => {
      if (data?.type === 'frame' && tracker) handleFrame(data);
      else if (data?.type === 'reset') {
        recognizer?.reset();
        lastMoment = null;
        heldHands = {};
        seenAt = 0;
      }
    };
    report({ type: 'status', state: tracker ? 'ready' : 'loading', percent: 0 });
  });
}

async function start() {
  listen();
  const view = createScene();
  try {
    await loadPerson(view.scene);
    startDrawing(view);
    [tracker, recognizer] = await Promise.all([
      createTracker((percent) => report({ type: 'status', state: 'loading', percent })),
      loadPatterns(),
    ]);
    report({ type: 'status', state: 'ready', signs: Boolean(recognizer) });
  } catch (error) {
    console.error('Sign Feed: the avatar couldn’t start.', error);
    report({ type: 'status', state: 'failed' });
  }
  addEventListener('pagehide', () => tracker?.close());
}

// Tracks each bundled clip, RATE pictures a second.
// words: only these, for testing. Otherwise all of them. offset: seconds to
// start later, to make a second, slightly different copy for testing.
async function buildPatterns(words = null, offset = 0) {
  const all = (await (await fetch(new URL('clips.json', SIGNS))).json()).en;
  const clips = words ? Object.fromEntries(words.map((word) => [word, all[word]])) : all;
  const builder = await createTracker();
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  const patterns = {};
  const files = {};
  let time = 0;
  for (const [word, { file }] of Object.entries(clips)) {
    if (files[file]) { // some clips are shared by two words
      patterns[word] = patterns[files[file]];
      continue;
    }
    video.src = new URL(file, SIGNS).href;
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error(`${file} could not be played`));
    });
    const frames = [];
    for (let at = offset; at < video.duration; at += 1 / RATE) {
      video.currentTime = at;
      await new Promise((resolve) => { video.onseeked = resolve; });
      time += 1000 / RATE;
      // A snapshot of the picture, as the panel sends. Given the video itself,
      // the tracker can miss the hands after seeking.
      const image = await createImageBitmap(video);
      const result = builder.track(image, time);
      image.close();
      frames.push(frameFeatures(result.pose, result.hands));
    }
    time += 10000; // a gap, so tracking starts afresh with the next clip
    // Only the part where a hand is seen is the sign.
    const shown = frames.map((f) => f[0] || f[16]);
    const first = shown.indexOf(1);
    const last = shown.lastIndexOf(1);
    patterns[word] = first < 0 ? [] : frames.slice(first, last + 1).map((f) => f.map((n) => Math.round(n * 1000) / 1000));
    files[file] = word;
  }
  builder.close();
  return { rate: RATE, patterns };
}

if (new URLSearchParams(location.search).has('build')) {
  globalThis.buildPatterns = buildPatterns;
  document.documentElement.dataset.ready = 'build';
} else {
  start();
}
