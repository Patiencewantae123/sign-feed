// Reads single ASL signs by comparing the signer's movement with the bundled
// sign clips. Each clip was tracked ahead of time (see tools/build-sign-patterns.mjs),
// so this only compares numbers. It knows only the words that have clips, and it
// can't read sentences, fingerspelling or KSL.
//
// Each moment becomes a short list of numbers describing both hands: where the
// hand is next to the body, its shape and which way it points. A sign is matched
// with dynamic time warping, which lets someone sign faster or slower than the
// clip. Left-handed signing is matched too, by also comparing a mirrored copy.

import { HAND, POSE } from './retarget.js';

const SIDE = 16; // numbers for each hand
export const FEATURES = SIDE * 2;
const WEIGHTS = [
  2, // seen or not
  1.5, 1.5, 1, // where the wrist is, next to the shoulders
  0.8, 0.8, 0.8, 0.8, 0.8, 0.8, // hand shape: how far each fingertip is from the wrist, and thumb to index
  0.6, 0.6, 0.6, // which way the palm faces
  0.6, 0.6, 0.6, // which way the fingers point
];
const MIRRORED_X = [1, 10, 13];
const SHORT_SIGN = 6; // moments: signs shorter than this need a closer match // numbers that change sign in a mirror image

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const length = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => { const l = length(v) || 1; return v.map((n) => n / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The numbers for one hand. wrist: where the body tracker saw this wrist, or null.
function handFeatures(hand, wrist, shoulders) {
  const out = new Array(SIDE).fill(0);
  if (!hand) return out;
  out[0] = 1;
  if (wrist && shoulders) {
    const [x, y, z] = sub(wrist, shoulders.middle);
    out[1] = x / shoulders.width;
    out[2] = y / shoulders.width;
    out[3] = z / shoulders.width;
  }
  const palm = length(sub(hand[HAND.middle[0]], hand[HAND.wrist])) || 1;
  const tips = [HAND.thumb, HAND.index, HAND.middle, HAND.ring, HAND.pinky].map((f) => hand[f[3]]);
  tips.forEach((tip, i) => { out[4 + i] = length(sub(tip, hand[HAND.wrist])) / palm; });
  out[9] = length(sub(tips[0], tips[1])) / palm;
  const along = unit(sub(hand[HAND.middle[0]], hand[HAND.wrist]));
  const across = unit(sub(hand[HAND.index[0]], hand[HAND.pinky[0]]));
  out.splice(10, 3, ...unit(cross(along, across)));
  out.splice(13, 3, ...along);
  return out;
}

// The numbers for one moment. pose: 33 world points or null. hands: { left, right }.
export function frameFeatures(pose, hands = {}) {
  let shoulders = null;
  if (pose) {
    const l = pose[POSE.leftShoulder];
    const r = pose[POSE.rightShoulder];
    const width = length(sub(l, r));
    if (width > 1e-6) shoulders = { width, middle: { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, z: (l.z + r.z) / 2 } };
  }
  return [
    ...handFeatures(hands.left, pose?.[POSE.leftWrist], shoulders),
    ...handFeatures(hands.right, pose?.[POSE.rightWrist], shoulders),
  ];
}

// The same moment seen in a mirror: the hands swap, and left becomes right.
export function mirror(frame) {
  const left = frame.slice(0, SIDE);
  const right = frame.slice(SIDE);
  const flip = (side) => side.map((n, i) => (MIRRORED_X.includes(i) ? -n : n));
  return [...flip(right), ...flip(left)];
}

function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < FEATURES; i++) {
    const d = a[i] - b[i];
    sum += WEIGHTS[i % SIDE] * d * d;
  }
  return Math.sqrt(sum);
}

// How well `pattern` matches the end of `recent`: the lowest average cost of
// lining the pattern up with recent moments, where the match may start anywhere
// but has to end within the last `slack` moments. Returns { cost, start, end }.
export function matchEnd(pattern, recent, slack = 4) {
  const n = pattern.length;
  const m = recent.length;
  if (n === 0 || m === 0) return { cost: Infinity, start: 0, end: 0 };
  // cost[j], steps[j], from[j] for the previous and current pattern row.
  let cost = new Float64Array(m);
  let steps = new Uint16Array(m);
  let from = new Uint16Array(m);
  for (let j = 0; j < m; j++) {
    cost[j] = distance(pattern[0], recent[j]);
    steps[j] = 1;
    from[j] = j; // free start
  }
  for (let i = 1; i < n; i++) {
    const nextCost = new Float64Array(m);
    const nextSteps = new Uint16Array(m);
    const nextFrom = new Uint16Array(m);
    for (let j = 0; j < m; j++) {
      const d = distance(pattern[i], recent[j]);
      let best = cost[j]; // the signer held still
      let bestSteps = steps[j];
      let bestFrom = from[j];
      if (j > 0) {
        if (cost[j - 1] < best) { best = cost[j - 1]; bestSteps = steps[j - 1]; bestFrom = from[j - 1]; }
        if (nextCost[j - 1] < best) { best = nextCost[j - 1]; bestSteps = nextSteps[j - 1]; bestFrom = nextFrom[j - 1]; }
      }
      nextCost[j] = best + d;
      nextSteps[j] = bestSteps + 1;
      nextFrom[j] = bestFrom;
    }
    cost = nextCost;
    steps = nextSteps;
    from = nextFrom;
  }
  let result = { cost: Infinity, start: 0, end: 0 };
  for (let j = Math.max(0, m - slack); j < m; j++) {
    const span = j - from[j] + 1;
    // A match squeezed into far fewer or more moments than the sign takes isn't one.
    if (span < n / 2.5 || span > n * 2.5) continue;
    const average = cost[j] / steps[j];
    if (average < result.cost) result = { cost: average, start: from[j], end: j };
  }
  return result;
}

// Keeps the last few seconds of movement and says when it matches a sign.
// patterns: { [word]: frames[] }, at `rate` moments a second.
// accept: how close a match must be, as a share of the distance from each sign
// to the most similar other sign.
export function createRecognizer(patterns, { rate = 10, accept = 0.55, margin = 0.85 } = {}) {
  const words = Object.keys(patterns);
  const longest = Math.max(1, ...words.map((w) => patterns[w].length));
  const keep = Math.ceil(longest * 2.5);
  let recent = [];
  let lastWord = null;
  let lastAt = -Infinity;
  const thresholds = signThresholds(patterns, accept);

  // Whether a sign may have just ended: a hand was seen in the last few
  // moments, and hands moved during the last second. Signs can be shorter than
  // half a second, so this doesn't need hands for long.
  const seen = (f) => f[0] || f[SIDE];
  function isSigning() {
    if (!recent.slice(-4).some(seen)) return false;
    const window = recent.slice(-rate);
    let moved = 0;
    let pairs = 0;
    for (let i = 1; i < window.length; i++) {
      if (!seen(window[i]) || !seen(window[i - 1])) continue;
      moved += distance(window[i], window[i - 1]);
      pairs += 1;
    }
    return pairs === 0 || moved / pairs > 0.05;
  }

  // Add one moment. Returns { word, cost } when a sign has just ended, otherwise null.
  function push(frame, now) {
    recent.push(frame);
    if (recent.length > keep) recent.shift();
    if (recent.length < 4 || !isSigning()) return null;
    const mirrored = recent.map(mirror);
    const scored = words.map((word) => {
      const a = matchEnd(patterns[word], recent);
      const b = matchEnd(patterns[word], mirrored);
      return { word, ...(b.cost < a.cost ? b : a) };
    }).sort((x, y) => x.cost - y.cost);
    const [best, second] = scored;
    if (!best || best.cost > thresholds[best.word]) return null;
    if (second && best.cost > second.cost * margin) return null; // too close to call
    if (best.word === lastWord && now - lastAt < 2000) return null;
    lastWord = best.word;
    lastAt = now;
    recent = recent.slice(best.end + 1); // don't read the same movement twice
    return { word: best.word, cost: best.cost };
  }

  return { push, reset: () => { recent = []; }, thresholds };
}

// How close a match to each sign has to be: a share of the distance from it to
// the most similar other sign. A sign that looks like many others needs a
// closer match, so common movements don't get read as it all the time.
export function signThresholds(patterns, share = 0.55) {
  const words = Object.keys(patterns).filter((word) => patterns[word].length > 0);
  const result = {};
  for (const word of words) {
    let nearest = Infinity;
    for (const other of words) {
      if (other === word || patterns[other] === patterns[word]) continue;
      nearest = Math.min(nearest, matchEnd(patterns[other], patterns[word], patterns[word].length).cost);
    }
    // A very short sign fits inside parts of many longer movements, so it needs
    // a closer match too.
    const short = Math.min(1, patterns[word].length / SHORT_SIGN);
    result[word] = share * short * (Number.isFinite(nearest) ? nearest : 2);
  }
  return result;
}
