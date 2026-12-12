// Reads large text in a video frame using PaddleOCR's text finder (det) and
// Korean text reader (rec), which also reads English. Wrong text is worse than
// no text, so it skips small, tall or uncertain text.

const DET_LONG_SIDE = 960;
const DET_MEAN = [0.485, 0.456, 0.406];
const DET_STD = [0.229, 0.224, 0.225];
const PIXEL_THRESHOLD = 0.3;
const BOX_THRESHOLD = 0.6;
const UNCLIP_RATIO = 1.5; // the finder marks text smaller than it is, so grow the box
const REC_HEIGHT = 48;
const REC_MIN_WIDTH = 320;
const REC_MAX_WIDTH = 1600;

const MIN_TEXT_HEIGHT = 0.03; // of the frame's shorter side
const MAX_BOXES = 12;
const MIN_SCORE = 0.9;

// Groups connected text pixels, and returns a box around each group in map pixels.
export function findBoxes(map, width, height) {
  const seen = new Uint8Array(map.length);
  const stack = [];
  const boxes = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= PIXEL_THRESHOLD) continue;
    let left = width, right = 0, top = height, bottom = 0, count = 0, sum = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop();
      const x = i % width;
      const y = (i - x) / width;
      count += 1;
      sum += map[i];
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const n = ny * width + nx;
          if (!seen[n] && map[n] > PIXEL_THRESHOLD) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    if (count < 10 || sum / count < BOX_THRESHOLD) continue;
    const grow = (w * h * UNCLIP_RATIO) / (2 * (w + h));
    const x0 = Math.max(0, left - grow);
    const y0 = Math.max(0, top - grow);
    boxes.push({
      x: x0,
      y: y0,
      w: Math.min(width, right + 1 + grow) - x0,
      h: Math.min(height, bottom + 1 + grow) - y0,
    });
  }
  return boxes;
}

// Each step scores every character. 0 means "no character", and a character that
// repeats in consecutive steps counts once.
export function decodeText(scores, steps, classes, characters) {
  let text = '';
  let total = 0;
  let count = 0;
  let previous = 0;
  for (let step = 0; step < steps; step++) {
    let best = 0;
    for (let c = 1; c < classes; c++) {
      if (scores[step * classes + c] > scores[step * classes + best]) best = c;
    }
    if (best !== 0 && best !== previous) {
      text += characters[best - 1] ?? '';
      total += scores[step * classes + best];
      count += 1;
    }
    previous = best;
  }
  return { text: text.normalize('NFC').trim(), score: count > 0 ? total / count : 0 };
}

// Top to bottom. Boxes on about the same line go left to right.
export function readingOrder(boxes) {
  const lines = [];
  for (const box of [...boxes].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const middle = box.y + box.h / 2;
    const line = lines.at(-1);
    if (line && Math.abs(middle - line.middle) < Math.min(box.h, line.h) / 2) line.boxes.push(box);
    else lines.push({ middle, h: box.h, boxes: [box] });
  }
  return lines.flatMap((line) => line.boxes.sort((a, b) => a.x - b.x));
}

// characters: the reader's characters in order. A space is added at the end.
export function createScreenReader({ ort, det, rec, characters }) {
  const table = [...characters, ' '];
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext('2d', { willReadFrequently: true });

  // Returns pixels in the blue, green, red order both models expect.
  function pixels(image, source, width, height, paddedWidth, normalize) {
    canvas.width = paddedWidth;
    canvas.height = height;
    context.drawImage(image, source.x, source.y, source.w, source.h, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, paddedWidth, height);
    const size = paddedWidth * height;
    const out = new Float32Array(size * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) { // anything past width is padding and stays 0
        const i = y * paddedWidth + x;
        for (let c = 0; c < 3; c++) out[c * size + i] = normalize(data[i * 4 + 2 - c] / 255, c);
      }
    }
    return new ort.Tensor('float32', out, [1, 3, height, paddedWidth]);
  }

  async function run(session, tensor) {
    const result = await session.run({ [session.inputNames[0]]: tensor });
    return result[session.outputNames[0]];
  }

  async function readBox(image, box) {
    const width = Math.min(REC_MAX_WIDTH, Math.max(1, Math.ceil((REC_HEIGHT * box.w) / box.h)));
    const padded = Math.max(REC_MIN_WIDTH, width);
    const output = await run(rec, pixels(image, box, width, REC_HEIGHT, padded, (v) => (v - 0.5) / 0.5));
    const [, steps, classes] = output.dims;
    if (classes !== table.length + 1) throw new Error(`Expected ${table.length + 1} characters, but the model has ${classes}`);
    return decodeText(output.data, steps, classes, table);
  }

  // image: an ImageBitmap or canvas. Returns [{ text, score }] in reading order.
  return async function read(image) {
    const scale = Math.min(1, DET_LONG_SIDE / Math.max(image.width, image.height));
    const fit = (n) => Math.max(32, Math.round((n * scale) / 32) * 32);
    const width = fit(image.width);
    const height = fit(image.height);
    const whole = { x: 0, y: 0, w: image.width, h: image.height };
    const map = await run(det, pixels(image, whole, width, height, width, (v, c) => (v - DET_MEAN[c]) / DET_STD[c]));

    const scaleX = image.width / width;
    const scaleY = image.height / height;
    const minHeight = Math.min(image.width, image.height) * MIN_TEXT_HEIGHT;
    const boxes = findBoxes(map.data, width, height)
      .map((b) => ({ x: b.x * scaleX, y: b.y * scaleY, w: b.w * scaleX, h: b.h * scaleY }))
      .filter((b) => b.h >= minHeight && b.w >= b.h)
      .sort((a, b) => b.w * b.h - a.w * a.h)
      .slice(0, MAX_BOXES);

    const lines = [];
    for (const box of readingOrder(boxes)) {
      const line = await readBox(image, box);
      const letters = line.text.match(/\p{L}/gu)?.length ?? 0;
      if (line.score >= MIN_SCORE && letters >= 2) lines.push(line);
    }
    return lines;
  };
}
