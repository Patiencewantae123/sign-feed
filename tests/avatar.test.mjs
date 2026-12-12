import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { Bone, Group, Quaternion, Vector3 } from '../src/avatar/lib/three/three.module.js';
import { assignHands, createRig, facesCamera, findTargets, steadyHands, matchFaceShapes, restTargets, toWorld, POSE } from '../src/avatar/retarget.js';
import { FEATURES, createRecognizer, frameFeatures, matchEnd, mirror, signThresholds } from '../src/avatar/recognize.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

// A small skeleton with the avatar's bone names, in its A-pose, in centimetres.
function skeleton() {
  const group = new Group();
  const bones = {};
  const add = (name, parent, x, y, z) => {
    const bone = new Bone();
    bone.name = name;
    const at = new Vector3(x, y, z);
    if (parent) {
      const p = bones[parent].userData.at;
      bone.position.copy(at.clone().sub(p));
      bones[parent].add(bone);
    } else {
      bone.position.copy(at);
      group.add(bone);
    }
    bone.userData.at = at;
    bones[name] = bone;
  };
  add('Bip01_Pelvis', null, 0, 92, 0);
  add('Bip01_Spine2', 'Bip01_Pelvis', 0, 129, -2);
  add('Bip01_Neck', 'Bip01_Spine2', 0, 145, -7);
  add('Bip01_Head', 'Bip01_Neck', 0, 152, -6);
  add('Bip01_LEye', 'Bip01_Head', 3, 161, 3);
  add('Bip01_REye', 'Bip01_Head', -3, 161, 3);
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    add(`Bip01_${side}_UpperArm`, 'Bip01_Spine2', 17 * s, 138, -6);
    add(`Bip01_${side}_Forearm`, `Bip01_${side}_UpperArm`, 36 * s, 121, -6);
    add(`Bip01_${side}_Hand`, `Bip01_${side}_Forearm`, 52 * s, 106, 3);
    for (let n = 0; n < 5; n++) {
      const x = (53 + n) * s;
      const z = 7 - n * 1.5;
      add(`Bip01_${side}_Finger${n}`, `Bip01_${side}_Hand`, x, 100, z);
      add(`Bip01_${side}_Finger${n}1`, `Bip01_${side}_Finger${n}`, x + 1 * s, 96, z);
      add(`Bip01_${side}_Finger${n}2`, `Bip01_${side}_Finger${n}1`, x + 1.5 * s, 93, z);
    }
  }
  return group;
}

const close = (a, b, message) => assert.ok(a.angleTo(b) < 0.02, `${message}: ${a.toArray()} vs ${b.toArray()}`);

test('camera space becomes the avatar’s space, without mirroring', () => {
  // Right of the picture is the signer’s left, which is the avatar’s left (+x).
  assert.deepEqual(toWorld({ x: 1, y: 2, z: 3 }).toArray(), [1, -2, -3]);
});

test('arms point where the signer’s arms point', () => {
  const rig = createRig(skeleton());
  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  // Left arm straight out to the side, forearm pointing up. MediaPipe’s y is down.
  pose[POSE.leftShoulder] = { x: 0.2, y: -0.5, z: 0, visibility: 1 };
  pose[POSE.leftElbow] = { x: 0.5, y: -0.5, z: 0, visibility: 1 };
  pose[POSE.leftWrist] = { x: 0.5, y: -0.8, z: 0, visibility: 1 };
  pose[POSE.rightShoulder] = { x: -0.2, y: -0.5, z: 0, visibility: 1 };
  // The right arm is hidden, so it gets no target.
  pose[POSE.rightElbow] = { x: -0.4, y: -0.2, z: 0, visibility: 0.1 };
  const targets = findTargets(pose, {});
  assert.ok(!targets.Bip01_R_UpperArm);
  rig.pose(targets, 1);
  close(rig.pointing('Bip01_L_UpperArm'), new Vector3(1, 0, 0), 'upper arm');
  close(rig.pointing('Bip01_L_Forearm'), new Vector3(0, 1, 0), 'forearm');
});

test('the rest pose has the arms down, and reset returns to the model’s pose', () => {
  const rig = createRig(skeleton());
  const before = rig.pointing('Bip01_R_Forearm');
  rig.pose(restTargets(), 1);
  assert.ok(rig.pointing('Bip01_L_UpperArm').y < -0.9);
  rig.reset();
  close(rig.pointing('Bip01_R_Forearm'), before, 'after reset');
});

test('fingers bend with the signer’s fingers', () => {
  const rig = createRig(skeleton());
  // A hand pointing up with the index finger bent forward at its middle joint.
  const hand = Array.from({ length: 21 }, (_, i) => ({ x: 0.01 * (i % 4), y: -0.02 * Math.floor(i / 4), z: 0 }));
  hand[0] = { x: 0, y: 0, z: 0 };
  hand[5] = { x: 0.02, y: -0.08, z: 0 };
  hand[6] = { x: 0.02, y: -0.11, z: 0 };
  hand[7] = { x: 0.02, y: -0.11, z: -0.03 }; // toward the camera
  hand[8] = { x: 0.02, y: -0.11, z: -0.05 };
  hand[9] = { x: 0, y: -0.08, z: 0 };
  hand[17] = { x: -0.03, y: -0.07, z: 0 };
  rig.pose(findTargets(null, { left: hand }), 1);
  close(rig.pointing('Bip01_L_Finger1'), new Vector3(0, 1, 0), 'index base');
  close(rig.pointing('Bip01_L_Finger11'), new Vector3(0, 0, 1), 'index middle');
});

test('the forearm turns with the palm, so the wrist isn’t twisted', () => {
  const rig = createRig(skeleton());
  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  pose[POSE.leftShoulder] = { x: 0.2, y: -0.5, z: 0, visibility: 1 };
  pose[POSE.leftElbow] = { x: 0.2, y: -0.2, z: 0, visibility: 1 };
  pose[POSE.leftWrist] = { x: 0.2, y: -0.45, z: -0.2, visibility: 1 };
  pose[POSE.rightShoulder] = { x: -0.2, y: -0.5, z: 0, visibility: 1 };
  // A hand pointing up, with the index side toward the camera.
  const hand = Array.from({ length: 21 }, () => ({ x: 0, y: -0.05, z: 0 }));
  hand[0] = { x: 0, y: 0, z: 0 };
  hand[5] = { x: 0, y: -0.08, z: -0.03 };
  hand[9] = { x: 0, y: -0.08, z: 0 };
  hand[17] = { x: 0, y: -0.07, z: 0.03 };
  rig.pose(findTargets(pose, { left: hand }), 1);
  // The forearm's little-finger-to-index direction turns toward the camera, as
  // the hand's does, instead of staying sideways as in the rest pose.
  const forearm = rig.bones.get('Bip01_L_Forearm').getWorldQuaternion(new Quaternion());
  const rest = createRig(skeleton()).bones.get('Bip01_L_Forearm').getWorldQuaternion(new Quaternion());
  const across = rig.rest.Bip01_L_Forearm.second.clone().applyQuaternion(forearm.multiply(rest.invert()));
  assert.ok(across.z > 0.6 && Math.abs(across.x) < 0.2, `forearm roll: ${across.toArray()}`);
});

test('arms the tracker places far behind the body are brought in front', () => {
  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  pose[POSE.leftShoulder] = { x: 0.2, y: -0.5, z: 0, visibility: 1 };
  pose[POSE.leftElbow] = { x: 0.25, y: -0.3, z: 0.3, visibility: 1 }; // MediaPipe’s z is away from the camera
  pose[POSE.leftWrist] = { x: 0.25, y: -0.3, z: 0.6, visibility: 1 };
  const targets = findTargets(pose, {});
  assert.ok(targets.Bip01_L_UpperArm.main.z >= -0.25 - 1e-9);
  assert.ok(targets.Bip01_L_Forearm.main.z >= -0.25 - 1e-9);
});

test('only a person facing the camera is copied', () => {
  const picture = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  picture[POSE.leftShoulder] = { x: 0.6, y: 0.4, visibility: 1 };
  picture[POSE.rightShoulder] = { x: 0.4, y: 0.4, visibility: 1 };
  assert.equal(facesCamera(picture), true);
  // Seen from behind, the left shoulder is on the left of the picture.
  [picture[POSE.leftShoulder], picture[POSE.rightShoulder]] = [picture[POSE.rightShoulder], picture[POSE.leftShoulder]];
  assert.equal(facesCamera(picture), false);
  assert.equal(facesCamera(null), false);
});

test('a hand lost or flipped for a moment keeps its last pose', () => {
  const hand = (sx) => ({ Bip01_L_Hand: { main: new Vector3(0, 1, 0), second: new Vector3(sx, 0, 0) }, Bip01_L_Finger1: { main: new Vector3(0, 1, 0) } });
  const held = {};
  steadyHands(hand(1), held, 0);
  // Lost: the last pose is kept, with the forearm turned to match.
  const lost = steadyHands({ Bip01_L_Forearm: { main: new Vector3(0, -1, 0) } }, held, 200);
  assert.equal(lost.Bip01_L_Hand.second.x, 1);
  assert.equal(lost.Bip01_L_Forearm.second.x, 1);
  // Flipped for one picture: ignored.
  assert.equal(steadyHands(hand(-1), held, 300).Bip01_L_Hand.second.x, 1);
  // Still flipped after the hold: it’s real, so it’s followed.
  assert.equal(steadyHands(hand(-1), held, 900).Bip01_L_Hand.second.x, -1);
  // Gone for longer: nothing is kept.
  assert.ok(!steadyHands({}, held, 2000).Bip01_L_Hand);
});

test('hands are matched to the nearest wrist, not MediaPipe’s mirrored labels', () => {
  const posePicture = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 }));
  posePicture[POSE.leftWrist] = { x: 0.7, y: 0.6 };
  posePicture[POSE.rightWrist] = { x: 0.3, y: 0.6 };
  const a = { image: [{ x: 0.31, y: 0.6 }], world: 'A' };
  const b = { image: [{ x: 0.69, y: 0.62 }], world: 'B' };
  assert.deepEqual(assignHands([a, b], posePicture), { left: 'B', right: 'A' });
  assert.deepEqual(assignHands([b], null), { left: 'B', right: null });
  // A hand far from both wrists belongs to someone else.
  assert.deepEqual(assignHands([{ image: [{ x: 0.5, y: 0.05 }], world: 'C' }], posePicture), { left: null, right: null });
});

test('face shapes are matched by MediaPipe’s names', () => {
  assert.deepEqual(matchFaceShapes({ browDownLeft: 0, jawOpen: 1 }), [['browDownLeft', 0], ['jawOpen', 1]]);
  assert.deepEqual(matchFaceShapes({ 'blendShape1.AK_25_JawOpen': 3, 'blendShape1.AU_45_Blink': 4, 'blendShape1._Neutral': 5 }), [['jawOpen', 3]]);
});

// A made-up moment: one hand at a position, with a hand shape.
function moment(x, y, shape = 1) {
  const hand = Array.from({ length: 21 }, (_, i) => ({ x: x + 0.01 * (i % 5) * shape, y: y - 0.01 * Math.floor(i / 4), z: 0.001 * i }));
  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  pose[POSE.leftShoulder] = { x: 0.2, y: -0.4, z: 0 };
  pose[POSE.rightShoulder] = { x: -0.2, y: -0.4, z: 0 };
  pose[POSE.rightWrist] = { x, y, z: 0 };
  return frameFeatures(pose, { right: hand });
}

test('each moment becomes the same number of features, and mirroring twice changes nothing', () => {
  const f = moment(0.1, -0.2);
  assert.equal(f.length, FEATURES);
  assert.equal(frameFeatures(null, {}).length, FEATURES);
  assert.deepEqual(mirror(mirror(f)), f);
  assert.equal(mirror(f)[0], 1); // the right hand is now on the left
});

const wave = (n, from, to, shape) => Array.from({ length: n }, (_, i) => moment(from + ((to - from) * i) / (n - 1), -0.2, shape));
const patterns = {
  across: wave(12, -0.3, 0.3, 1),
  back: wave(12, 0.3, -0.3, 1),
  still: Array.from({ length: 12 }, (_, i) => moment(0, -0.1 * (i % 2), 3)),
};

test('a sign is found at the end of recent movement, even when signed slower', () => {
  const slower = wave(18, -0.3, 0.3, 1);
  const recent = [...Array.from({ length: 5 }, () => moment(0, 0.3)), ...slower];
  const across = matchEnd(patterns.across, recent);
  const back = matchEnd(patterns.back, recent);
  assert.ok(across.cost < back.cost / 3, `${across.cost} vs ${back.cost}`);
  assert.ok(across.start >= 4 && across.end === recent.length - 1);
});

test('the recognizer reads a sign once, and ignores stillness', () => {
  const recognizer = createRecognizer(patterns, { rate: 10 });
  assert.deepEqual(recognizer.thresholds, signThresholds(patterns, 0.55));
  assert.ok(Object.values(recognizer.thresholds).every((n) => n > 0));
  const read = [];
  let now = 0;
  for (const frame of [...Array.from({ length: 10 }, () => frameFeatures(null, {})), ...wave(13, -0.3, 0.3, 1)]) {
    const result = recognizer.push(frame, (now += 100));
    if (result) read.push(result.word);
  }
  assert.deepEqual(read, ['across']);
  // Holding still afterwards doesn't read it again.
  for (let i = 0; i < 20; i++) assert.equal(recognizer.push(moment(0.3, -0.2), (now += 100)), null);
});

test('short signs need a closer match, so they aren’t found inside other movements', () => {
  const tap = patterns.across.slice(0, 3); // half the length of a full sign
  const all = { ...patterns, tap };
  const nearest = Math.min(...Object.values(patterns).map((other) => matchEnd(other, tap, tap.length).cost));
  // Much longer signs can't line up with it at all, so they don't count, and
  // with nothing comparable a default distance of 2 is used.
  assert.ok(Math.abs(signThresholds(all, 0.7).tap - 0.7 * 0.5 * (Number.isFinite(nearest) ? nearest : 2)) < 1e-9);
  // Signs at least 6 moments long keep the whole share.
  const full = Math.min(...['back', 'still'].map((word) => matchEnd(patterns[word], patterns.across, 12).cost));
  assert.ok(Math.abs(signThresholds(patterns, 0.7).across - 0.7 * full) < 1e-9);
});

test('left-handed signing is read too', () => {
  const recognizer = createRecognizer(patterns, { rate: 10 });
  let found = null;
  let now = 0;
  for (const frame of wave(13, -0.3, 0.3, 1).map(mirror)) found ??= recognizer.push(frame, (now += 100));
  assert.equal(found?.word, 'across');
});

test('the avatar comes with everything it needs, and nothing calls out', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.ok(manifest.web_accessible_resources[0].resources.includes('src/avatar/avatar.html'));
  assert.ok(manifest.content_scripts[0].js.includes('src/content/signing.js'));
  for (const file of [
    'src/avatar/avatar.html', 'src/avatar/glb/avatar.glb', 'src/avatar/glb/LICENSE-rocketbox.md',
    'src/avatar/lib/three/LICENSE-three.js.txt', 'src/avatar/lib/mediapipe/LICENSE-mediapipe.txt',
    'src/avatar/lib/mediapipe/wasm/vision_wasm_internal.js', 'src/avatar/lib/mediapipe/wasm/vision_wasm_internal.wasm',
    'src/avatar/lib/mediapipe/models/pose_landmarker_lite.task', 'src/avatar/lib/mediapipe/models/hand_landmarker.task',
    'src/avatar/lib/mediapipe/models/face_landmarker.task', 'signs/sign-patterns.json',
  ]) assert.ok(existsSync(new URL(file, root)), file);
  // The GLB holds only the face shapes that are used, so it stays small.
  assert.ok(statSync(new URL('src/avatar/glb/avatar.glb', root)).size < 8e6);
  const bundle = read('src/avatar/lib/mediapipe/vision_bundle.mjs');
  assert.ok(bundle.startsWith('/*! MediaPipe') && bundle.includes('CHANGED for Sign Feed'));
  assert.doesNotMatch(bundle, /odml\.pa\.googleapis|v1\/log"/);
  assert.match(bundle, /async send\(t,e,r\)\{return;/);
  for (const dir of ['src/avatar/', 'src/avatar/lib/three/', 'src/avatar/lib/mediapipe/', 'src/avatar/lib/mediapipe/wasm/']) {
    for (const name of readdirSync(new URL(dir, root)).filter((n) => /\.m?js$/.test(n))) {
      assert.doesNotMatch(read(dir + name), /jsdelivr|unpkg\.com|esm\.sh|cdnjs|storage\.googleapis/, dir + name);
    }
  }
});

test('every sign with a clip has a pattern, made at the rate the panel sends pictures', () => {
  const clips = JSON.parse(read('signs/clips.json')).en;
  const { rate, patterns: saved } = JSON.parse(read('signs/sign-patterns.json'));
  assert.equal(rate, 10);
  assert.deepEqual(Object.keys(saved).sort(), Object.keys(clips).sort());
  const empty = Object.keys(saved).filter((word) => saved[word].length === 0);
  assert.ok(empty.length <= 5, `no pattern for: ${empty.join(', ')}`);
  for (const frames of Object.values(saved)) for (const frame of frames) assert.equal(frame.length, FEATURES);
  assert.match(read('src/content/signing.js'), /const FRAME_MS = 100;/);
});
