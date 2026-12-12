// Builds src/avatar/glb/avatar.glb: the avatar as one file, with its skeleton,
// face shapes and textures. Run it again to change the avatar.
//
// It downloads the person from Microsoft Rocketbox (MIT licence), at a fixed
// version, gives it textures that look right in a browser, and saves it as GLB
// using three.js in Chrome. Needs Node 20+, Chrome, and these packages, which
// aren't part of the extension:
//
//   npm install --no-save three@0.187.0 puppeteer-core @gltf-transform/core @gltf-transform/functions
//   node tools/build-avatar-glb.mjs [path to chrome]

import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'src', 'avatar', 'glb', 'avatar.glb');
const PERSON = 'Female_Adult_01';
const PREFIX = 'f001';
const COMMIT = '0943055db6ec570bcef9f2c8b41c9e5467c808f9';
const SOURCE = `https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/${COMMIT}/Assets/Avatars/Adults/${PERSON}`;
const FILES = {
  'person.fbx': `${SOURCE}/Export/${PERSON}_facial.fbx`, // the version with face shapes
  'body-color.tga': `${SOURCE}/Textures/${PREFIX}_body_color.tga`,
  'body-normal.tga': `${SOURCE}/Textures/${PREFIX}_body_normal.tga`,
  'head-color.tga': `${SOURCE}/Textures/${PREFIX}_head_color.tga`,
  'head-normal.tga': `${SOURCE}/Textures/${PREFIX}_head_normal.tga`,
  'opacity-color.tga': `${SOURCE}/Textures/${PREFIX}_opacity_color.tga`,
};
const CHROME = process.argv[2] ?? {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] ?? '/usr/bin/google-chrome';

// Found from where the command is run, so the extension's folder needs no packages.
const require = createRequire(pathToFileURL(join(process.cwd(), 'x.js')));
const THREE = dirname(dirname(require.resolve('three'))); // three/build/three.cjs
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { default: puppeteer } = await load('puppeteer-core');
const { NodeIO } = await load('@gltf-transform/core');
const { dedup, prune, sparse } = await load('@gltf-transform/functions');

const work = join(tmpdir(), 'sign-feed-avatar');
await mkdir(work, { recursive: true });
for (const [name, url] of Object.entries(FILES)) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  await writeFile(join(work, name), Buffer.from(await response.arrayBuffer()));
}

// Runs in Chrome. Textures are made smaller, and saved as JPEG except the one
// that needs see-through parts.
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
globalThis.convert = async () => {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => (/${PREFIX}_.*\\.tga$/i.test(url) ? 'data:,' : url));
  const tga = new TGALoader(manager);
  const texture = async (name, srgb, mimeType) => {
    // The exporter needs pictures it can draw, so copy the pixels onto a canvas.
    const data = await tga.loadAsync('/work/' + name);
    const { width, height } = data.image;
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.image.data), width, height), 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    if (srgb) map.colorSpace = THREE.SRGBColorSpace;
    map.userData.mimeType = mimeType;
    return map;
  };
  const skin = async (part) => new THREE.MeshStandardMaterial({
    name: part,
    map: await texture(part + '-color.tga', true, 'image/jpeg'),
    normalMap: await texture(part + '-normal.tga', false, 'image/jpeg'),
    roughness: 0.62,
    metalness: 0,
  });
  const materials = {
    ${PREFIX}_body: await skin('body'),
    ${PREFIX}_head: await skin('head'),
    ${PREFIX}_opacity: new THREE.MeshStandardMaterial({
      name: 'opacity',
      map: await texture('opacity-color.tga', true, 'image/png'),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0,
    }),
  };
  const person = await new FBXLoader(manager).loadAsync('/work/person.fbx');
  person.name = 'avatar';
  const lights = [];
  person.traverse((node) => {
    if (node.isLight) lights.push(node);
    if (node.isMesh) node.material = [].concat(node.material).map((m) => materials[m.name] ?? m);
  });
  lights.forEach((light) => light.removeFromParent());
  person.traverse((node) => {
    if (!node.morphTargetDictionary) return;
    // Keep only the 52 face shapes the tracker reports, named as it names them,
    // such as browDownLeft. The others would make the file much bigger.
    const geometry = node.geometry;
    const kept = [];
    for (const [name, index] of Object.entries(node.morphTargetDictionary)) {
      const match = /(?:^|\.)AK_\d\d_(\w+)$/.exec(name);
      if (match) kept.push([match[1][0].toLowerCase() + match[1].slice(1), index]);
    }
    geometry.morphAttributes.position = kept.map(([name, index]) => {
      const attribute = geometry.morphAttributes.position[index];
      attribute.name = name;
      return attribute;
    });
    delete geometry.morphAttributes.normal; // lighting barely changes, and these double the size
    node.morphTargetDictionary = Object.fromEntries(kept.map(([name], i) => [name, i]));
    node.morphTargetInfluences = kept.map(() => 0);
  });
  const glb = await new GLTFExporter().parseAsync(person, { binary: true, maxTextureSize: 1024, onlyVisible: false });
  // Sent back as base64 text, because it's too big to send as a list of numbers.
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.readAsDataURL(new Blob([glb]));
  });
};
document.documentElement.dataset.ready = '1';
</script>`;

const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (path === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  const [base, rest] = path.startsWith('/three/') ? [THREE, path.slice(7)] : path.startsWith('/work/') ? [work, path.slice(6)] : [];
  const file = base && normalize(join(base, rest));
  if (!file?.startsWith(normalize(base))) return response.writeHead(404).end();
  try {
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 30 * 60 * 1000 });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector('html[data-ready]');
  const exported = Buffer.from(await page.evaluate(() => globalThis.convert()), 'base64');
  // Each face shape only moves the face, so store just the points that move.
  const io = new NodeIO();
  const document = await io.readBinary(exported);
  await document.transform(dedup(), prune(), sparse({ ratio: 1 / 3 }));
  const bytes = Buffer.from(await io.writeBinary(document));
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, bytes);
  console.log(`Saved ${OUT} (${(bytes.length / 1e6).toFixed(1)} MB)`);
} finally {
  await browser.close();
  server.close();
}
