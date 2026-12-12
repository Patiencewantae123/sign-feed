// Takes the screenshots in docs/screenshots/ with the real extension, on sample
// pages, at 1280 × 800, the size the Chrome Web Store asks for. Run it after
// changing anything that shows in them.
//
// Sample pages are served at the supported sites' addresses, but only inside
// this test browser: nothing is fetched from those sites. Needs Node 20+,
// Chrome, and puppeteer-core, which isn't part of the extension:
//
//   npm install --no-save puppeteer-core
//   node tools/take-screenshots.mjs [path to chrome] [--speech=recording.wav]
//
// The video reading screenshot needs a recording of someone speaking English,
// and downloads the speech AI (about 190 MB). Without --speech, it's skipped.

import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'docs', 'screenshots');
const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const CHROME = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] ?? '/usr/bin/google-chrome';
const require = createRequire(pathToFileURL(join(process.cwd(), 'x.js')));
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);
const clips = JSON.parse(await readFile(join(ROOT, 'signs', 'clips.json'), 'utf8')).en;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const STYLE = `<style>
  body { margin: 0; background: #eef1f6; font: 16px system-ui, "Malgun Gothic", sans-serif; color: #0e1b33; }
  main { padding: 44px 60px; }
  article { width: 650px; margin-bottom: 22px; padding: 20px 24px; border: 1px solid #d5dbe5; border-radius: 16px; background: #fff; }
  .who { display: flex; align-items: center; gap: 12px; color: #475569; font-size: 15px; }
  .who i { width: 36px; height: 36px; border-radius: 50%; }
  [data-testid="tweetText"] { margin: 14px 0 0; font-size: 21px; }
  .player { width: 800px; height: 450px; border-radius: 12px; background: #30343b; display: grid; place-items: center; overflow: hidden; }
  video { width: 100%; height: 100%; object-fit: contain; }
  h1 { margin: 22px 0 6px; font-size: 26px; }
  p.about { margin: 0; color: #475569; }
</style>`;

function postsPage(lang, label, posts) {
  const colors = ['#94c973', '#8ecae6', '#ffb703'];
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>Sample posts</title>${STYLE}<main>${posts
    .map((text, i) => `<article><div class="who"><i style="background:${colors[i % 3]}"></i>${label} ${i + 1}</div><div data-testid="tweetText">${text}</div></article>`)
    .join('')}</main>`;
}

// Everyday ASL signs, one after another, from the bundled clips.
const WORDS = ['hello', 'happy', 'water', 'please', 'dog', 'yes', 'thirsty'];
const VIDEO_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Sign practice</title>${STYLE}
<main><div class="player"><video muted autoplay playsinline src="/clip/${WORDS[0]}"></video></div>
<h1>Everyday signs: practice video</h1><p class="about">Seven everyday ASL words, signed one after another.</p></main>
<script>const words = ${JSON.stringify(WORDS)}; let i = 0; const video = document.querySelector('video');
video.addEventListener('ended', () => { i = (i + 1) % words.length; video.src = '/clip/' + words[i]; video.play(); });</script>`;

// A sunny scene with a title, and the speech recording. The page records them
// into a video file first, so the screenshot shows the picture.
const READING_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Morning walk</title>${STYLE}
<main><div class="player"><video muted playsinline loop></video></div>
<h1>A morning walk in the park</h1><p class="about">Sample video with speech and on-screen text.</p></main>
<script>
const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
const g = canvas.getContext('2d');
function draw(t) {
  const sky = g.createLinearGradient(0, 0, 0, 720); sky.addColorStop(0, '#7cc4f0'); sky.addColorStop(1, '#dff1f7');
  g.fillStyle = sky; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(1050, 150 + Math.sin(t / 900) * 6, 80, 0, 7); g.fill();
  [['#9fd08a', 430, 0.004], ['#5fa864', 520, 0.006], ['#3a8048', 600, 0.009]].forEach(([color, y, f]) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 20) g.lineTo(x, y + Math.sin(x * f + t / 3000) * 40);
    g.lineTo(1280, 720); g.fill();
  });
  g.font = 'bold 84px system-ui'; g.textAlign = 'center'; g.lineWidth = 10; g.strokeStyle = '#123'; g.fillStyle = '#fff';
  g.strokeText('GOOD MORNING FRIENDS', 640, 640); g.fillText('GOOD MORNING FRIENDS', 640, 640);
}
(function loop(t) { draw(t); requestAnimationFrame(loop); })(0);
const audio = new Audio('/speech.wav');
const context = new AudioContext();
const sound = context.createMediaStreamDestination();
context.createMediaElementSource(audio).connect(sound);
const recorder = new MediaRecorder(new MediaStream([...canvas.captureStream(25).getVideoTracks(), ...sound.stream.getAudioTracks()]), { mimeType: 'video/webm' });
const parts = [];
recorder.ondataavailable = (e) => parts.push(e.data);
recorder.onstop = () => { const video = document.querySelector('video'); video.src = URL.createObjectURL(new Blob(parts, { type: 'video/webm' })); video.play(); };
audio.onended = () => setTimeout(() => recorder.stop(), 500);
recorder.start(); audio.play();
</script>`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  pipe: true,
  enableExtensions: true,
  protocolTimeout: 10 * 60 * 1000,
  args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'],
});
try {
  const id = await browser.installExtension(ROOT);
  const target = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(id));
  const worker = await target.worker();
  // As if the user had agreed on the welcome page. Posts aren't played by
  // themselves, so each screenshot shows a chosen moment.
  const consent = await worker.evaluate(() => globalThis.SignFeed.CONSENT);
  await worker.evaluate((c) => Promise.all([
    chrome.storage.local.set({ consent: c, readSigning: false }),
    chrome.storage.sync.set({ autoplay: false }),
  ]), consent);
  for (const page of await browser.pages()) if (page.url().includes('welcome.html')) await page.close();

  async function open(url, html, lang) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    // The menu language. Sign Feed runs apart from the page, so it's set here.
    await worker.evaluate((uiLang) => chrome.storage.sync.set({ uiLang }), lang);
    await page.setRequestInterception(true);
    page.on('request', async (request) => {
      const { hostname, pathname } = new URL(request.url());
      if (hostname !== new URL(url).hostname) return request.continue();
      if (pathname === '/speech.wav') {
        return request.respond({ status: 200, contentType: 'audio/wav', body: await readFile(resolve(options.speech)) });
      }
      if (pathname.startsWith('/clip/')) {
        const body = await readFile(join(ROOT, 'signs', clips[pathname.slice(6)].file));
        return request.respond({ status: 200, contentType: 'video/webm', body });
      }
      return request.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
    await page.goto(url);
    return page;
  }

  const panel = (page, script, ...args) => page.evaluate((code, ...a) => {
    const root = document.querySelector('[data-sign-feed="panel"]')?.shadowRoot;
    return root ? new Function('root', '...a', code)(root, ...a) : null;
  }, script, ...args);

  async function showPost(page, steps) {
    await page.waitForFunction(() => document.querySelector('[data-sign-feed="button"]'));
    await page.evaluate(() => document.querySelector('[data-sign-feed="button"]').shadowRoot.querySelector('button').click());
    await page.waitForFunction(() => document.querySelector('[data-sign-feed="panel"]'));
    for (let i = 0; i < steps; i++) {
      await sleep(300);
      await panel(page, 'root.querySelectorAll(".controls .round")[1].click()');
    }
    await sleep(800);
    // Keyboard focus, as after clicking Play, so the screenshot shows the focus ring.
    await panel(page, 'root.querySelector(".play").focus()');
    await sleep(300);
  }

  const english = await open('https://x.com/home', postsPage('en', 'Sample post', ['Music for everyone', 'Lunch with friends today', 'Big news this weekend']), 'en');
  await showPost(english, 0);
  await english.screenshot({ path: join(OUT, 'english-post.png') });
  await english.close();

  const korean = await open('https://x.com/home', postsPage('ko', '예시 글', ['사랑해요', '오늘 날씨가 좋아요', '내일 같이 점심 먹어요']), 'ko');
  await showPost(korean, 3); // ㅏ in 랑
  await korean.screenshot({ path: join(OUT, 'korean-post.png') });
  await korean.close();

  // The small promotional tile: the avatar beside the name, in the panel's colours.
  const portrait = await browser.newPage();
  await portrait.setViewport({ width: 230, height: 280, deviceScaleFactor: 2 });
  await portrait.goto(`chrome-extension://${id}/src/avatar/avatar.html`);
  await sleep(6000);
  const avatar = (await portrait.screenshot({ omitBackground: true })).toString('base64');
  await portrait.close();
  const icon = (await readFile(join(ROOT, 'icons', '128.png'))).toString('base64');
  const tile = await browser.newPage();
  await tile.setViewport({ width: 440, height: 280 });
  await tile.setContent(`<!doctype html><body style="margin:0;width:440px;height:280px;overflow:hidden;
    background:linear-gradient(135deg,#0b2149 0%,#0b2149 55%,#006d77 100%);font-family:system-ui,sans-serif;color:#fff">
    <img src="data:image/png;base64,${avatar}" style="position:absolute;right:-4px;bottom:0;width:230px;height:280px">
    <div style="position:absolute;left:28px;top:40px;width:215px">
      <img src="data:image/png;base64,${icon}" style="width:56px;height:56px;border-radius:14px">
      <div style="margin-top:14px;font-size:38px;font-weight:800;line-height:1">Sign Feed</div>
      <div style="margin-top:12px;font-size:17px;line-height:1.35;color:#5fe0d3;font-weight:600">Social media in sign, with an avatar that copies signers</div>
      <div style="margin-top:14px;display:inline-block;padding:4px 12px;border-radius:999px;background:#ffd23f;color:#0b2149;font-size:13px;font-weight:800">KSL · ASL</div>
    </div></body>`);
  await tile.screenshot({ path: join(OUT, 'promo-tile.png') });
  await tile.close();

  // Video reading: a transcript of speech and on-screen text. The panel is
  // scrolled so the transcript and the sign for its first word show.
  if (options.speech) {
    await worker.evaluate((c) => chrome.storage.local.set({ readVideo: true, agreed: true }), consent);
    const reading = await open('https://www.youtube.com/watch?v=reading', READING_PAGE, 'en');
    const begin = Date.now();
    while (Date.now() - begin < 6 * 60 * 1000) {
      await sleep(3000);
      const kinds = await panel(reading, 'return [...root.querySelectorAll(".live li")].map((li) => li.className).join(" ")');
      if (kinds?.includes('speech') && kinds.includes('screen')) break;
    }
    await sleep(1500);
    await panel(reading, 'root.querySelector(".live li.speech button").click()');
    await sleep(1200);
    await panel(reading, 'root.querySelector(".live").scrollIntoView({ block: "start" })');
    await sleep(500);
    await reading.screenshot({ path: join(OUT, 'video-transcript.png') });
    await reading.close();
    await worker.evaluate(() => chrome.storage.local.set({ readVideo: false }));
  }

  // The avatar copying someone signing. Several moments are saved, because
  // whether the hands are up depends on where the clip is.
  await worker.evaluate(() => chrome.storage.local.set({ readSigning: true }));
  const video = await open('https://www.youtube.com/watch?v=sample', VIDEO_PAGE, 'en');
  await video.waitForFunction(() => document.querySelector('[data-sign-feed="panel"]'), { timeout: 60000 });
  const start = Date.now();
  let shot = 0;
  while (Date.now() - start < 90000) {
    await sleep(1500);
    const state = await panel(video, 'return [root.querySelector(".signing [role=status]")?.textContent, [...root.querySelectorAll(".signing li")].map((li) => li.textContent).join(", ")]');
    console.log(`${Math.round((Date.now() - start) / 1000)}s`, state?.join(' | '));
    if (state?.[0]?.includes('copying')) await video.screenshot({ path: join(OUT, `signing-avatar-${++shot}.png`) });
  }
  console.log(`Saved ${shot} avatar moments as signing-avatar-N.png. Keep the best one as signing-avatar.png.`);
} finally {
  await browser.close();
}
