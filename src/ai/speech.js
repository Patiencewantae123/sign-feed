// Decides which sound goes to Whisper, and which of its results to show.
//
// Whisper can make up words when nobody is talking, such as "MBC 뉴스" for silence.
// Someone who can't hear the video can't check for that, so only sound the speech
// detector is confident about gets through. It can still be wrong, and the panel
// says so.

export const SAMPLE_RATE = 16000;
export const FRAME = 512; // samples the speech detector checks at a time (32 ms)
const CONTEXT = 64;

const START = 0.6;
const CONTINUE = 0.35;
const BEFORE_FRAMES = 10; // keep 320 ms before speech, so first sounds aren't cut off
// Whisper makes more mistakes with short pieces, because it has less context. So a
// piece under 4 seconds needs a longer pause to end it.
const SHORT_FRAMES = 125;
const END_FRAMES_SHORT = 30; // about 1 second
const END_FRAMES = 14; // about 0.45 seconds
const MAX_FRAMES = 280; // about 9 seconds
const MIN_SPEECH_FRAMES = 12;
// Average score of everything except pauses. In tests, 0.8 rejected quiet speech
// after loud music, and 0.6 let more singing through.
const MIN_CONFIDENCE = 0.7;

// The speech detector needs the last 64 samples of the previous frame before
// each new one. Without them it still runs, but misses most quiet speech.
export function createDetectorInput() {
  const input = new Float32Array(CONTEXT + FRAME);
  return (frame) => {
    input.copyWithin(0, FRAME);
    input.set(frame, CONTEXT);
    return input.slice();
  };
}

function join(frames) {
  const out = new Float32Array(frames.length * FRAME);
  frames.forEach((frame, i) => out.set(frame, i * FRAME));
  return out;
}

// Call with each frame and its speech score (0 to 1). Returns
// { audio, confidence } when a piece of speech ends, otherwise null.
export function createSegmenter() {
  let before = [];
  let frames = [];
  let scores = [];
  let quiet = 0;
  let speaking = false;

  function finish() {
    // Leave out pauses, or a piece with pauses between sentences would look like
    // uncertain speech.
    const spoken = scores.filter((s) => s >= CONTINUE);
    const audio = join(frames);
    const speechFrames = spoken.length;
    const confidence = spoken.reduce((sum, s) => sum + s, 0) / Math.max(1, speechFrames);
    before = [];
    frames = [];
    scores = [];
    quiet = 0;
    speaking = false;
    return speechFrames >= MIN_SPEECH_FRAMES && confidence >= MIN_CONFIDENCE ? { audio, confidence } : null;
  }

  return function push(frame, score) {
    if (!speaking) {
      if (score < START) {
        before.push(frame);
        if (before.length > BEFORE_FRAMES) before.shift();
        return null;
      }
      speaking = true;
      frames = before;
    }
    frames.push(frame);
    scores.push(score);
    quiet = score < CONTINUE ? quiet + 1 : 0;
    const pause = scores.length - quiet < SHORT_FRAMES ? END_FRAMES_SHORT : END_FRAMES;
    return quiet >= pause || scores.length >= MAX_FRAMES ? finish() : null;
  };
}

const MIN_LANGUAGE_SCORE = 0.6;

// scores: how likely each language is, such as { ko: 0.9, en: 0.05, sw: 0.01 }.
// Returns 'ko' or 'en' if it's clearly one of those, otherwise null. Told to
// expect the wrong language, Whisper writes sentences nobody said.
export function chooseLanguage(scores) {
  const [best] = Object.entries(scores).sort(([, a], [, b]) => b - a);
  return best && ['ko', 'en'].includes(best[0]) && best[1] >= MIN_LANGUAGE_SCORE ? best[0] : null;
}

// Phrases Whisper often makes up, learned from video subtitles. A real one may
// be dropped too, but these rarely matter to what a video is about.
const MADE_UP = [
  /^(시청|구독|영상을? 봐)\s*해?\s*주셔서 감사합니다$/,
  /^구독과 좋아요/,
  /^(MBC|KBS|SBS|YTN) ?뉴스/i,
  /다음 (영상|시간)에서? (만나요|뵙겠습니다)$/,
  /다른 영상에서 만나요$/,
  /^(한글 ?)?자막\s*(제공|by|:)/i,
  /^(thank you|thanks) (so much )?for watching$/i,
  /^(please )?(like and subscribe|subscribe to (my|our|the) channel)$/i,
  /^(subtitles|captions) (by|provided)/i,
  /^(you|oh|ah|uh)$/i,
];

// Returns the text to show, or '' to show nothing.
export function cleanTranscript(raw) {
  const text = raw
    .replace(/\[[^\]]*\]|\([^)]*\)|♪|♫/g, ' ') // notes such as [Music]
    .replace(/\s+/g, ' ')
    .trim();
  const plain = text.replace(/[.,!?~…"']+/g, '').trim();
  if ((plain.match(/\p{L}/gu) ?? []).length < 2) return '';
  if (MADE_UP.some((pattern) => pattern.test(plain))) return '';
  // Whisper can get stuck repeating itself: the same word or phrase 4+ times in a row.
  if (/(\S.{0,30}?)(?:[\s,.]*\1){3,}/u.test(plain)) return '';
  return text;
}
