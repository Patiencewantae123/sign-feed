import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME, chooseLanguage, cleanTranscript, createDetectorInput, createSegmenter } from '../src/backend/models/speech.js';
import { decodeText, findBoxes, readingOrder } from '../src/backend/models/screen-text.js';

function feed(scores) {
  const push = createSegmenter();
  return scores.map((score) => push(new Float32Array(FRAME), score)).filter(Boolean);
}
const times = (n, value) => Array(n).fill(value);

test('speech: a clear sentence makes one piece, with sound from before it', () => {
  const pieces = feed([...times(30, 0.02), ...times(50, 0.97), ...times(40, 0.02)]);
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].audio.length, (10 + 50 + 30) * FRAME);
  assert.ok(pieces[0].confidence > 0.95);
});

test('speech: short sentences stay together, and longer ones end at a shorter pause', () => {
  const together = feed([...times(40, 0.95), ...times(20, 0.02), ...times(40, 0.95), ...times(40, 0.02)]);
  assert.equal(together.length, 1);
  assert.ok(together[0].confidence > 0.9, 'pauses do not lower the confidence');
  const apart = feed([...times(150, 0.95), ...times(20, 0.02), ...times(40, 0.95), ...times(40, 0.02)]);
  assert.equal(apart.length, 2);
});

test('speech: silence, short sounds and uncertain sound are ignored', () => {
  assert.equal(feed(times(500, 0.05)).length, 0);
  assert.equal(feed([...times(5, 0.95), ...times(40, 0.02)]).length, 0);
  assert.equal(feed([...times(60, 0.65), ...times(40, 0.02)]).length, 0);
});

test('speech: long speech is split, with none lost', () => {
  const pieces = feed([...times(560, 0.95), ...times(40, 0.02)]);
  assert.equal(pieces.length, 2);
  assert.equal(pieces.reduce((n, p) => n + p.audio.length, 0), 560 * FRAME);
});

// Without these samples, the detector missed 7 of 10 real English recordings.
test('speech: each frame starts with the last 64 samples of the one before', () => {
  const prepare = createDetectorInput();
  const first = Float32Array.from({ length: FRAME }, (_, i) => i + 1);
  const second = Float32Array.from({ length: FRAME }, (_, i) => -(i + 1));
  const a = prepare(first);
  assert.equal(a.length, 64 + FRAME);
  assert.deepEqual([...a.slice(0, 64)], Array(64).fill(0));
  assert.deepEqual([...a.slice(64)], [...first]);
  const b = prepare(second);
  assert.deepEqual([...b.slice(0, 64)], [...first.slice(-64)]);
  assert.deepEqual([...b.slice(64)], [...second]);
  assert.deepEqual([...a.slice(64)], [...first], 'an earlier result does not change');
});

test('speech: accepts any language, but only when it is clear', () => {
  assert.equal(chooseLanguage({ en: 0.02, ko: 0.95 }), 'ko');
  assert.equal(chooseLanguage({ en: 0.9, ko: 0.05 }), 'en');
  assert.equal(chooseLanguage({ sw: 0.8, en: 0.15, ko: 0.01 }), 'sw');
  assert.equal(chooseLanguage({ en: 0.4, ko: 0.3, ja: 0.3 }), null);
  assert.equal(chooseLanguage({ sw: 0.55, en: 0.45 }), null);
  assert.equal(chooseLanguage({}), null);
});

test('speech: keeps real sentences', () => {
  for (const text of ['안녕하세요. 오늘은 날씨가 정말 좋습니다.', 'Hello everyone.', '네, 감사합니다.', 'No, no, I said thank you.', '아니 아니 그게 아니라']) {
    assert.equal(cleanTranscript(text), text);
  }
});

test('speech: drops made-up phrases, sound notes and loops', () => {
  for (const text of [
    'MBC 뉴스 김성현입니다.', '구독과 좋아요는 필수!', '이 영상은 또 다른 영상에서 만나요.', '시청해주셔서 감사합니다.',
    'Thank you for watching!', 'you', '아', 'Oh.', '[음악]', '♪♪', '(박수)', '', '네네네네네네',
    '그래서 제가 그래서 제가 그래서 제가 그래서 제가',
  ]) {
    assert.equal(cleanTranscript(text), '', text);
  }
  assert.equal(cleanTranscript('[음악] 반갑습니다'), '반갑습니다');
});

test('screen text: finds separate areas and ignores faint ones', () => {
  const width = 100;
  const map = new Float32Array(width * 60);
  const fill = (x0, y0, w, h, value) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) map[y * width + x] = value;
  };
  fill(10, 10, 40, 6, 0.9);
  fill(60, 40, 30, 6, 0.9);
  fill(10, 40, 30, 6, 0.4);
  const boxes = findBoxes(map, width, 60);
  assert.equal(boxes.length, 2);
  // Boxes grow beyond the marked area, but not past the edge of the picture.
  assert.ok(boxes[0].x < 10 && boxes[0].y < 10 && boxes[0].w > 40 && boxes[0].h > 6);
  assert.ok(boxes.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= width && b.y + b.h <= 60));
});

test('screen text: decodes repeated characters, gaps and spaces', () => {
  const characters = ['가', '나', ' '];
  const classes = 4;
  const picks = [0, 1, 1, 0, 1, 3, 2, 2, 0];
  const scores = new Float32Array(picks.length * classes);
  picks.forEach((pick, step) => { scores[step * classes + pick] = 0.9; });
  const { text, score } = decodeText(scores, picks.length, classes, characters);
  assert.equal(text, '가가 나');
  assert.ok(Math.abs(score - 0.9) < 1e-6);
  assert.deepEqual(decodeText(new Float32Array(8), 2, 4, characters), { text: '', score: 0 });
});

test('screen text: reads lines from top to bottom, left to right', () => {
  const box = (name, x, y) => ({ name, x, y, w: 50, h: 20 });
  const order = readingOrder([box('d', 0, 100), box('b', 200, 8), box('a', 0, 12), box('c', 0, 50)]);
  assert.equal(order.map((b) => b.name).join(''), 'abcd');
});
