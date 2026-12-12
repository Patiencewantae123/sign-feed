// Builds signs/sign-patterns.json: the movement of each ASL sign clip, which the
// avatar uses to read signs. Run it again whenever signs/clips.json changes.
//
// It opens the avatar page in Chrome, which tracks each clip the same way it
// tracks videos. Needs Node 20+, Chrome, and puppeteer-core, which isn't part of
// the extension:
//
//   npm install --no-save puppeteer-core
//   node tools/build-sign-patterns.mjs [path to chrome]
//
// To test how well signs are read, make a second, slightly different copy by
// starting each clip a little later:
//
//   node tools/build-sign-patterns.mjs --offset=0.05 --out=test-patterns.json

import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const OUT = options.out ? resolve(options.out) : join(ROOT, 'signs', 'sign-patterns.json');
const OFFSET = Number(options.offset ?? 0);
const CHROME = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] ?? '/usr/bin/google-chrome';
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.png': 'image/png',
};

// Found from where the command is run, so the extension's folder needs no packages.
const require = createRequire(pathToFileURL(join(process.cwd(), 'x.js')));
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);

// Serves this folder to Chrome on this computer only.
const server = createServer(async (request, response) => {
  const path = normalize(join(ROOT, decodeURIComponent(new URL(request.url, 'http://localhost').pathname)));
  if (!path.startsWith(ROOT)) return response.writeHead(403).end();
  try {
    const body = await readFile(path);
    const headers = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
    // Chrome can only seek to a moment in a clip if it can ask for part of the file.
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    if (!range) return response.writeHead(200, headers).end(body);
    const start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    headers['content-range'] = `bytes ${start}-${end}/${body.length}`;
    response.writeHead(206, headers).end(body.subarray(start, end + 1));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const { port } = server.address();

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 30 * 60 * 1000 });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.goto(`http://127.0.0.1:${port}/src/avatar/avatar.html?build`);
  await page.waitForSelector('html[data-ready="build"]');
  console.log('Tracking the sign clips. This takes a few minutes…');
  const result = await page.evaluate((offset) => globalThis.buildPatterns(null, offset), OFFSET);
  const empty = Object.entries(result.patterns).filter(([, frames]) => frames.length === 0).map(([word]) => word);
  if (empty.length > 0) console.warn(`No hands were found in: ${empty.join(', ')}. These signs can't be read.`);
  await writeFile(OUT, `${JSON.stringify(result)}\n`);
  console.log(`Saved ${Object.keys(result.patterns).length} signs to ${OUT}`);
} finally {
  await browser.close();
  server.close();
}
