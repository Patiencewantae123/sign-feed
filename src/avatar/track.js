// Finds the signer's body, hands and face in a video picture, with MediaPipe.
// Its code and models come with the extension, so nothing is downloaded, and
// its usage logging is turned off (see lib/mediapipe/vision_bundle.mjs).

import { FaceLandmarker, HandLandmarker, PoseLandmarker } from './lib/mediapipe/vision_bundle.mjs';
import { assignHands } from './retarget.js';

const LIB = new URL('./lib/mediapipe/', import.meta.url).href;

async function modelBytes(name) {
  const response = await fetch(new URL(`models/${name}`, LIB));
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

// The graphics card is faster, but not every computer can use it from here.
async function create(Task, vision, name, options) {
  const modelAssetBuffer = await modelBytes(name);
  for (const delegate of ['GPU', 'CPU']) {
    try {
      return await Task.createFromOptions(vision, { baseOptions: { modelAssetBuffer, delegate }, runningMode: 'VIDEO', ...options });
    } catch (error) {
      if (delegate === 'CPU') throw error;
      console.warn(`Sign Feed: ${name} can't use the graphics card here, so it uses the processor.`, error);
    }
  }
  return null;
}

// onProgress(percent) is called while the models load.
export async function createTracker(onProgress = () => {}) {
  // Where MediaPipe's engine is. Only files that come with the extension are used.
  const vision = {
    wasmLoaderPath: new URL('wasm/vision_wasm_internal.js', LIB).href,
    wasmBinaryPath: new URL('wasm/vision_wasm_internal.wasm', LIB).href,
  };
  onProgress(20);
  const pose = await create(PoseLandmarker, vision, 'pose_landmarker_lite.task', { numPoses: 1 });
  onProgress(50);
  const hands = await create(HandLandmarker, vision, 'hand_landmarker.task', {
    numHands: 2,
    minHandDetectionConfidence: 0.4,
    minHandPresenceConfidence: 0.4,
  });
  onProgress(80);
  const face = await create(FaceLandmarker, vision, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true });
  onProgress(100);

  let lastTime = -1;

  // image: an ImageBitmap or video. time: in milliseconds, and it must go up.
  // Returns { pose, hands: { left, right }, face, seen }, where pose and hands are
  // world points in metres, and face is { [shape]: 0 to 1 }.
  function track(image, time) {
    const at = Math.max(time, lastTime + 1);
    lastTime = at;
    const body = pose.detectForVideo(image, at);
    const found = hands.detectForVideo(image, at);
    const faces = face.detectForVideo(image, at);
    const posePicture = body.landmarks?.[0] ?? null;
    const poseWorld = body.worldLandmarks?.[0] ?? null;
    const handList = (found.landmarks ?? []).map((image, i) => ({ image, world: found.worldLandmarks[i] }));
    const shapes = faces.faceBlendshapes?.[0]?.categories ?? [];
    return {
      pose: poseWorld,
      posePicture,
      hands: assignHands(handList, posePicture),
      face: shapes.length > 0 ? Object.fromEntries(shapes.map((s) => [s.categoryName, s.score])) : null,
      seen: Boolean(poseWorld || handList.length > 0),
    };
  }

  function close() {
    for (const task of [pose, hands, face]) task?.close();
  }

  return { track, close };
}
