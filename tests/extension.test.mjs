import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import '../src/shared/language.js';
import '../src/shared/letters.js';
import '../src/shared/i18n.js';
import '../src/shared/settings.js';
import '../src/content/sites.js';
import '../src/content/icons.js';
import '../src/content/reader.js';
import '../src/content/speech-languages.js';
import '../src/content/live.js';
import '../src/content/video.js';
import '../src/content/text-language.js';

const SF = globalThis.SignFeed;
const root = new URL('../', import.meta.url);
const exists = (path) => existsSync(new URL(path, root));
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

test('every file the manifest lists exists', () => {
  const manifest = json('manifest.json');
  const files = [
    ...manifest.content_scripts.flatMap((script) => script.js),
    ...Object.values(manifest.icons),
    manifest.action.default_popup,
    manifest.background.service_worker,
    'src/backend/offscreen.html',
    'src/backend/lib/LICENSE-onnxruntime.txt',
    'src/backend/lib/LICENSE-transformers.js.txt',
  ];
  assert.deepEqual(files.filter((file) => !exists(file)), []);
  assert.deepEqual(manifest.permissions, ['storage', 'offscreen', 'unlimitedStorage']);
  // All code must come with the extension.
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'");
});

test('the AI library has no default website to load code from', () => {
  const lib = readdirSync(new URL('src/backend/lib/', root)).filter((name) => /\.m?js$/.test(name));
  assert.ok(lib.length >= 3);
  for (const name of lib) {
    const code = readFileSync(new URL(`src/backend/lib/${name}`, root), 'utf8');
    assert.doesNotMatch(code, /jsdelivr|unpkg\.com|esm\.sh|cdnjs/, name);
  }
  const changed = readFileSync(new URL('src/backend/lib/transformers.min.js', root), 'utf8');
  assert.ok(changed.startsWith('/*! Transformers.js') && changed.includes('CHANGED for Sign Feed'));
});

test('nothing on a page is read before the user agrees', async () => {
  const code = readFileSync(new URL('src/content/content.js', root), 'utf8');
  const asks = code.indexOf('await SF.waitForConsent()');
  for (const use of ['querySelectorAll(selector)', 'SF.watchVideos(', 'getSelection()', 'new MutationObserver(']) {
    assert.ok(asks > 0 && code.indexOf(use) > asks, use);
  }
  // An older or different answer isn't enough. It starts as soon as the user agrees.
  let saved = {};
  const listeners = new Set();
  globalThis.chrome = {
    storage: {
      local: { get: async () => saved },
      onChanged: { addListener: (f) => listeners.add(f), removeListener: (f) => listeners.delete(f) },
    },
  };
  try {
    let started = false;
    const waiting = SF.waitForConsent().then(() => { started = true; });
    for (const value of [{}, { consent: 0 }, { consent: SF.CONSENT - 1 }, { consent: true }]) {
      saved = value;
      for (const listener of [...listeners]) await listener();
      await new Promise((resolve) => setTimeout(resolve));
      assert.equal(started, false, JSON.stringify(value));
    }
    saved = { consent: SF.CONSENT };
    for (const listener of [...listeners]) await listener();
    await waiting;
    assert.equal(listeners.size, 0);
  } finally {
    delete globalThis.chrome;
  }
});

test('all text on the welcome page and popup exists in both languages', () => {
  for (const page of ['src/pages/welcome.html', 'src/pages/popup.html']) {
    const keys = [...readFileSync(new URL(page, root), 'utf8').matchAll(/data-text="(\w+)"/g)].map((m) => m[1]);
    assert.ok(keys.length > 5);
    for (const key of keys) {
      for (const strings of Object.values(SF.STRINGS)) assert.ok(strings[key], `${page}: ${key}`);
    }
  }
});

test('sound is converted to 16 kHz with the right length, pitch and volume', () => {
  for (const rate of [48000, 44100, 16000]) {
    const out = [];
    const push = SF.createResampler((chunk) => out.push(...chunk), 1600);
    const input = Float32Array.from({ length: rate * 2 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate));
    // Sound arrives in small pieces, so check that joining them leaves no gaps.
    for (let i = 0; i < input.length; i += 441) push(input.subarray(i, i + 441), rate);
    assert.ok(Math.abs(out.length - 32000) <= 1600, `${rate}: ${out.length} samples`);
    const crossings = out.filter((v, i) => i > 0 && out[i - 1] < 0 && v >= 0).length;
    assert.ok(Math.abs(crossings / (out.length / 16000) - 440) < 3, `${rate}: ${crossings} cycles`);
    assert.ok(Math.abs(Math.max(...out) / 32767 - 0.5) < 0.02, `${rate}: volume`);
  }
});

test('sound survives being sent as text', () => {
  const samples = Int16Array.from({ length: 8000 }, (_, i) => ((i * 7919) % 65536) - 32768);
  const bytes = Uint8Array.from(atob(SF.toBase64(samples)), (c) => c.charCodeAt(0));
  assert.deepEqual(new Int16Array(bytes.buffer), samples);
});

test('screen text is not repeated while it stays on screen', () => {
  const isNew = SF.createRepeatFilter();
  assert.deepEqual(isNew(['오늘은 날씨가', 'Hello'], 0), ['오늘은 날씨가', 'Hello']);
  assert.deepEqual(isNew(['오늘은날씨가', 'hello!', '새 글'], 2000), ['새 글']);
  for (let now = 4000; now <= 60000; now += 2000) assert.deepEqual(isNew(['Hello'], now), []);
  assert.deepEqual(isNew(['Hello'], 100000), ['Hello']);
});

test('slightly different readings of the same text are not repeated', () => {
  const isNew = SF.createRepeatFilter();
  // Real readings of the same lyric.
  assert.equal(isNew(['In all of eternity there-is no one else like you;'], 0).length, 1);
  assert.equal(isNew(['In all of eternity there is no one eise like you ;'], 2000).length, 0);
  assert.equal(isNew(['In all of eternit there is one else like you;'], 4000).length, 0);
  // Different text is still shown, including when only a number changes.
  assert.equal(isNew(['Your love is better than life'], 6000).length, 1);
  assert.equal(isNew(['하루 2알로 시작하는 건강 습관 만들기 7일차'], 8000).length, 1);
  assert.equal(isNew(['하루 2알로 시작하는 건강 습관 만들기 14일차'], 10000).length, 1);
  assert.equal(isNew(['I love you'], 12000).length, 1);
  assert.equal(isNew(['I loved you'], 14000).length, 1);
});

test('scrolling text is shown less often, but none is missed', () => {
  const ticker = 'Mkuu wa Shirika la Haki za Binaadamu la Umoja wa Mataifa Volker Turk ameelezea wasiwasi wake hii leo kuhusu hatari ya ukiukwaji wa haki inayoletwa na mpango wa mataifa ya Ulaya wa kuwapeleka watu';
  const isNew = SF.createRepeatFilter();
  const shown = [];
  let readings = 0;
  for (let at = 0; at + 90 <= ticker.length; at += 10) {
    readings += 1;
    if (isNew([ticker.slice(at, at + 90)], readings * 2000).length > 0) shown.push(at);
  }
  assert.ok(shown.length <= readings / 3, shown.length + ' of ' + readings);
  for (let i = 1; i < shown.length; i++) assert.ok(shown[i] - shown[i - 1] <= 90, 'no gap between lines');
});

test('the transcript light matches what is happening', () => {
  const state = (status) => SF.liveState(SF.liveMessages(status));
  assert.equal(state({ speech: 'loading', screen: 'loading' }), 'loading');
  assert.equal(state({ speech: 'loading', screen: 'ready', percent: 60 }), 'loading');
  assert.equal(state({ speech: 'ready', screen: 'ready' }), 'reading');
  // Not green if only the screen text or only the speech can be read.
  assert.equal(state({ speech: 'noGpu', screen: 'ready' }), 'problem');
  assert.equal(state({ speech: 'failed', screen: 'ready' }), 'problem');
  assert.equal(state({ speech: 'ready', screen: 'ready', soundBlocked: true }), 'problem');
  assert.equal(state({ speech: 'ready', screen: 'ready', noSpeech: true }), 'reading');
  assert.equal(state({ speech: 'failed', screen: 'failed' }), 'problem');
});

test('written text languages are the ones on the XLM-RoBERTa model card', () => {
  const codes = SF.XLMR_LANGUAGES;
  assert.equal(codes.length, 93);
  assert.equal(new Set(codes).size, 93);
  for (const code of ['ko', 'en', 'sw', 'ar', 'zh', 'he', 'tl']) assert.ok(codes.includes(code), code);
  // Kikuyu and Kamba aren't among them.
  for (const code of ['ki', 'kam']) assert.ok(!codes.includes(code), code);
});

test('the language of written text is used only when it is clear', () => {
  const found = (language, isReliable = false) => ({ isReliable, languages: [{ language, percentage: 100 }] });
  const swahili = 'Habari za asubuhi! Leo ni siku nzuri sana kwa kwenda sokoni na familia yangu yote.';
  assert.ok([...swahili].length >= 75);
  assert.equal(SF.chooseTextLanguage(swahili, found('sw')), 'sw');
  // Short Latin text stays English unless the detector is sure, and even then needs 40 characters.
  assert.equal(SF.chooseTextLanguage('Asante sana kwa video hii', found('sw')), null);
  assert.equal(SF.chooseTextLanguage('Asante sana kwa video hii', found('sw', true)), null);
  assert.equal(SF.chooseTextLanguage('Asante sana kwa video hii, imenisaidia sana', found('sw', true)), 'sw');
  // Common English words keep it English, so English clips are kept.
  assert.equal(SF.chooseTextLanguage(`${swahili} Thank you for the video`, found('sw', true)), null);
  assert.equal(SF.chooseTextLanguage(swahili, found('en')), 'en');
  // The browser's codes for Hebrew and Tagalog, and other writing systems at any length.
  assert.equal(SF.chooseTextLanguage('שלום לכולם', found('iw')), 'he');
  assert.equal(SF.chooseTextLanguage('Maraming salamat sa video na ito, nakatulong ito sa akin nang sobra talaga ngayon', found('fil')), 'tl');
  assert.equal(SF.chooseTextLanguage('شكرا جزيلا', found('ar')), 'ar');
  assert.equal(SF.chooseTextLanguage('谢谢', found('zh-Hant')), 'zh');
  // Not an XLM-RoBERTa language, or no answer.
  assert.equal(SF.chooseTextLanguage(swahili, found('zu', true)), null);
  assert.equal(SF.chooseTextLanguage(swahili, { isReliable: false, languages: [] }), null);
  assert.equal(SF.chooseTextLanguage('', null), null);
});

test('Kikuyu and Kamba text is not taken for English, or named as another language', () => {
  const found = (language, isReliable = false) => ({ isReliable, languages: [{ language, percentage: 100 }] });
  // The detector names other languages for these. Short text works too, since
  // English doesn't use ĩ or ũ.
  assert.equal(SF.chooseTextLanguage('Ngai akurathime mũno', found('vi')), 'und');
  assert.equal(SF.chooseTextLanguage('Nĩ ngũgũcokeria ngaatho nĩ ũndũ wa vidio ĩno', found('sk', true)), 'und');
  assert.equal(SF.chooseTextLanguage('Nĩ nesa mũno', found('sw')), 'und');
  assert.equal(SF.chooseTextLanguage('Nĩ nesa mũno', found('ny')), 'und');
  assert.equal(SF.chooseTextLanguage('Ngai akurathime mũno', null), 'und');
  // Mixed with English keeps English clips.
  assert.equal(SF.chooseTextLanguage('Thank you mũno', found('en')), null);
  // Vietnamese also writes ĩ, with its own letters such as ơ and đ.
  const vietnamese = 'Cảm ơn bạn rất nhiều, video này giúp tôi hiểu kĩ hơn về ngôn ngữ ký hiệu của người Điếc';
  assert.equal(SF.chooseTextLanguage(vietnamese, found('vi')), 'vi');
  assert.equal(SF.chooseTextLanguage(vietnamese.normalize('NFD'), found('vi')), 'vi');
  // Text in Latin letters is spelled without English clips, and no language is named.
  assert.ok(SF.tokenize('Ngai akurathime mũno', 'und').every((word) => word.lang === 'latin'));
  assert.equal(SF.languageName('und', 'en'), null);
});

test('language names follow the interface language', () => {
  assert.equal(SF.languageName('sw', 'en'), 'Swahili');
  assert.equal(SF.languageName('ar', 'sw'), 'Kiarabu');
  assert.equal(SF.languageName('ar', 'ko'), '아랍어');
  assert.equal(SF.languageName('xx', 'en'), null);
});

test('text in a language other than English is spelled without English clips', () => {
  const clips = json('signs/clips.json');
  const english = SF.tokenize('no water', null);
  assert.ok(english.every((word) => SF.findClip(word, clips)));
  const spanish = SF.tokenize('no water', 'es');
  assert.ok(spanish.every((word) => word.lang === 'latin' && !SF.findClip(word, clips)));
  assert.deepEqual(SF.dictionaryLinks(spanish[0]), []);
});

test('the sign follows speech, and screen text only when nothing is said', () => {
  const s = 1000;
  const now = 1000 * s;
  const rank = (kind, heardAgo, captionAgo) => SF.signRank(kind, now, { heardAt: now - heardAgo * s, captionSeenAt: now - captionAgo * s });
  const never = 1e6;
  // Speech is shown, and matters more than screen text.
  assert.equal(rank('speech', never, never), 2);
  assert.equal(rank('speech', 2, never), 2);
  // The site's captions are used instead of speech while they're on.
  assert.equal(rank('speech', never, 3), 0);
  assert.equal(rank('speech', never, 11), 2);
  // Screen text is shown when nothing has been said, such as before speech starts.
  assert.equal(rank('screen', never, never), 1);
  // It stays in the transcript while speech or captions are coming.
  assert.equal(rank('screen', 5, never), 0);
  assert.equal(rank('screen', 29, never), 0);
  assert.equal(rank('screen', never, 5), 0);
  assert.equal(rank('screen', 31, 31), 1);
});

test('the copyright notice is on every screen, and leaves out third-party content', () => {
  for (const { copyright, owner } of Object.values(SF.STRINGS)) {
    assert.match(owner, /Chosun University.* · ICLAB NLP PROJECT$/);
    for (const part of ['© 2026', 'Chosun University', 'ICLAB NLP PROJECT', 'PWG GICHUHI PATIENCE', 'VINCENT MWANIA NGUNDI', 'MESHACK CHEBOI', 'All rights reserved']) assert.ok(copyright.includes(part), part);
  }
  assert.match(SF.STRINGS.en.copyright, /Chosun University.*except for third-party content/);
  assert.match(SF.STRINGS.ko.copyright, /조선대학교.*제3자 콘텐츠 제외/);
  assert.match(readFileSync(new URL('src/content/panel.js', root), 'utf8'), /t\('copyright'\)/);
  for (const page of ['src/pages/popup.html', 'src/pages/welcome.html']) {
    const html = readFileSync(new URL(page, root), 'utf8');
    for (const key of ['owner', 'copyright']) assert.ok(html.includes(`data-text="${key}"`), `${page}: ${key}`);
  }
});

test('every icon that is used exists, and icons need no files', () => {
  const used = new Set(['speech', 'screen']); // line.kind in live.js
  for (const name of ['panel', 'live', 'content']) {
    const code = readFileSync(new URL(`src/content/${name}.js`, root), 'utf8');
    for (const [, icon] of code.matchAll(/(?:SF\.icon|iconButton)\('(\w+)'/g)) used.add(icon);
  }
  assert.deepEqual([...used].filter((name) => !SF.ICONS[name]), []);
  assert.deepEqual(Object.keys(SF.ICONS).filter((name) => !used.has(name)), []);
  // Site rules can block pictures used in CSS.
  for (const name of ['panel', 'live', 'content']) {
    assert.doesNotMatch(readFileSync(new URL(`src/content/${name}.js`, root), 'utf8'), /url\(/, name);
  }
  const order = json('manifest.json').content_scripts[0].js;
  assert.ok(order.indexOf('src/content/icons.js') >= 0 && order.indexOf('src/content/icons.js') < order.indexOf('src/content/panel.js'));
});

test('transcript messages match what is being read', () => {
  const keys = (status) => SF.liveMessages(status).map(([key]) => key);
  assert.deepEqual(keys({ speech: 'ready', screen: 'ready' }), ['readingBoth']);
  assert.deepEqual(keys({ speech: 'loading', screen: 'ready', percent: 40 }), ['speechLoading', 'readingScreen']);
  assert.deepEqual(keys({ speech: 'loading', screen: 'loading' }), ['readLoading']);
  assert.deepEqual(keys({ speech: 'ready', screen: 'ready', noSpeech: true }), ['readingBoth', 'noSpeech']);
  assert.deepEqual(keys({ speech: 'ready', screen: 'ready', noSpeech: true, otherLanguage: true }), ['readingBoth', 'otherLanguage']);
  assert.deepEqual(keys({ speech: 'noGpu', screen: 'ready', noSpeech: true }), ['speechNoGpu', 'readingScreen']);
  assert.deepEqual(keys({ speech: 'noGpu', screen: 'ready' }), ['speechNoGpu', 'readingScreen']);
  assert.deepEqual(keys({ speech: 'ready', screen: 'ready', soundBlocked: true }), ['soundBlocked', 'readingScreen']);
  assert.deepEqual(keys({ speech: 'ready', screen: 'ready', pictureBlocked: true }), ['pictureBlocked', 'readingSpeech']);
  assert.deepEqual(keys({ speech: 'failed', screen: 'failed' }), ['readFailed']);
  for (const key of ['readingBoth', 'readLoading', 'speechLoading', 'noSpeech', 'speechNoGpu', 'soundBlocked', 'pictureBlocked', 'readFailed']) {
    assert.ok(SF.STRINGS.en[key] && SF.STRINGS.ko[key], key);
  }
});

test('every Korean letter that can be spelled has an entry', () => {
  const used = new Set();
  for (let code = 0xac00; code <= 0xd7a3; code++) {
    for (const { letter } of SF.spell({ text: String.fromCodePoint(code), lang: 'ko' })) used.add(letter);
  }
  assert.equal(used.size, 32);
  assert.deepEqual([...used].filter((letter) => !SF.ALPHABETS.ko[letter]), []);
});

test('letter images exist, and no unused images are included', () => {
  const images = Object.values(SF.ALPHABETS).flatMap(Object.values).map((l) => l.image).filter(Boolean);
  assert.deepEqual(images.filter((image) => !exists(image)), []);
  for (const set of ['ksl', 'asl']) {
    const bundled = readdirSync(new URL(`signs/${set}/`, root)).map((name) => `signs/${set}/${name}`);
    assert.deepEqual(bundled.filter((image) => !images.includes(image)), []);
  }
});

test('photos reported wrong are not included', () => {
  for (const name of ['eu', 'e', 'ye']) assert.equal(exists(`signs/ksl/${name}.jpg`), false, name);
});

test('clips.json points only to files in signs/clips', () => {
  for (const entries of Object.values(json('signs/clips.json'))) {
    for (const [word, { file }] of Object.entries(entries)) {
      assert.match(file, /^clips\/[^/]/, word);
      assert.equal(file.includes('..'), false, word);
      assert.ok(exists(`signs/${file}`), `${word}: ${file} is missing`);
    }
  }
});

test('clips: words can be looked up, sources are credited, and no unused files are included', () => {
  const clips = json('signs/clips.json');
  const used = new Set();
  for (const [lang, entries] of Object.entries(clips)) {
    for (const [word, { file, from }] of Object.entries(entries)) {
      used.add(file);
      const tokens = SF.tokenize(word);
      assert.equal(tokens.length, 1, word);
      assert.equal(tokens[0].lang, lang, word);
      assert.equal(SF.findClip(tokens[0], clips)?.file, file, word);
      if (from === undefined) continue;
      assert.ok(Object.hasOwn(SF.CLIP_SOURCES, from), `${word}: unknown source`);
    }
  }
  for (const { credit, status, licence, licenceUrl, source } of Object.values(SF.CLIP_SOURCES)) {
    for (const strings of Object.values(SF.STRINGS)) assert.ok(strings[credit] && strings[status]);
    assert.ok(licence && licenceUrl.startsWith('https://') && source.startsWith('https://'));
  }
  if (!exists('signs/clips')) return assert.equal(used.size, 0);
  const bundled = readdirSync(new URL('signs/clips/', root)).map((name) => `clips/${name}`);
  assert.deepEqual(bundled.filter((file) => !used.has(file)), []);
});

test('every interface language has the same keys and placeholders', () => {
  const { en, ...others } = SF.STRINGS;
  assert.deepEqual(Object.keys(others).sort(), ['ko', 'sw']);
  const slots = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [lang, strings] of Object.entries(others)) {
    assert.deepEqual(Object.keys(strings).sort(), Object.keys(en).sort(), lang);
    for (const key of Object.keys(en)) assert.deepEqual(slots(strings[key]), slots(en[key]), `${lang}: ${key}`);
  }
});

test('the language menus offer every interface language', () => {
  for (const page of ['src/pages/popup.html', 'src/pages/welcome.html']) {
    const html = readFileSync(new URL(page, root), 'utf8');
    for (const lang of Object.keys(SF.STRINGS)) assert.ok(html.includes(`<option value="${lang}" lang="${lang}">`), `${page}: ${lang}`);
  }
  for (const lang of Object.keys(SF.STRINGS)) {
    const { extName, extDescription } = json(`_locales/${lang}/messages.json`);
    assert.equal(extName.message, 'Sign Feed');
    assert.ok([...extDescription.message].length <= 132, lang);
  }
});

test('speech languages are the 99 that Whisper base knows', () => {
  const codes = SF.SPEECH_LANGUAGES;
  assert.equal(codes.length, 99);
  assert.equal(new Set(codes).size, 99);
  for (const code of ['ko', 'en', 'sw', 'haw', 'jw']) assert.ok(codes.includes(code), code);
  // Each one is a language the bundled library accepts.
  const library = readFileSync(new URL('src/backend/lib/transformers.min.js', root), 'utf8');
  assert.deepEqual(codes.filter((code) => !library.includes(`["${code}","`)), []);
});

test('interface language follows the setting, then the browser', () => {
  assert.equal(SF.translator('auto', 'ko-KR').lang, 'ko');
  assert.equal(SF.translator('auto', 'fr-FR').lang, 'en');
  assert.equal(SF.translator('auto', 'sw-KE').lang, 'sw');
  assert.equal(SF.translator('en', 'ko-KR').lang, 'en');
  assert.equal(SF.translator('sw', 'ko-KR').lang, 'sw');
});

test('recognises pages for watching one video, but not lists of videos', () => {
  const watching = (url) => {
    const { hostname, pathname } = new URL(url);
    return SF.siteFor(hostname).videoPath.test(pathname);
  };
  for (const url of [
    'https://www.facebook.com/watch/?v=123',
    'https://www.facebook.com/reel/123',
    'https://www.facebook.com/NASA/videos/1234567890123/',
    'https://www.facebook.com/NASA/videos/a-video-title/1234567890123/',
    'https://www.instagram.com/reel/Df-NlR0PjmN/',
    'https://www.instagram.com/reels/Df-NlR0PjmN/',
    'https://www.instagram.com/nasa/reel/Df-NlR0PjmN/',
    'https://www.tiktok.com/@name/video/123',
    'https://www.youtube.com/watch?v=abc',
    'https://x.com/name/status/123/video/1',
  ]) assert.ok(watching(url), url);
  for (const url of [
    'https://www.facebook.com/',
    'https://www.facebook.com/NASA/videos',
    'https://www.facebook.com/NASA/videos/',
    'https://www.instagram.com/nasa/',
    'https://www.instagram.com/nasa/reels/',
    'https://www.instagram.com/nasa/p/Df-NlR0PjmN/',
    'https://www.youtube.com/',
    'https://x.com/name/status/123',
  ]) assert.equal(watching(url), false, url);
});

test('matches supported sites but not lookalike addresses', () => {
  assert.equal(SF.siteFor('www.youtube.com').name, 'YouTube');
  assert.equal(SF.siteFor('x.com').name, 'X');
  assert.equal(SF.siteFor('netflix.com'), null);
  assert.equal(SF.siteFor('youtube.com.example.org'), null);
});
