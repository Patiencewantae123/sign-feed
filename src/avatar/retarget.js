// Turns what the tracker sees into a pose for the avatar's skeleton.
//
// MediaPipe gives points in camera space: x to the right of the picture, y down,
// z away from the camera. The avatar faces the camera with its left side on the
// viewer's right, as a signer facing the camera does, so no mirroring is needed:
// only y and z are flipped.
//
// Each bone is turned so it points the way the matching part of the signer
// points. Bones that need more than a direction, such as the hands and head,
// are turned to match two directions at once.

import { Matrix4, Quaternion, Vector3 } from './lib/three/three.module.js';

// MediaPipe pose points.
export const POSE = {
  nose: 0, leftEar: 7, rightEar: 8,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16, leftHip: 23, rightHip: 24,
};

// MediaPipe hand points: the wrist, then 4 for each finger from the base out.
export const HAND = { wrist: 0, thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']; // Rocketbox numbers them 0 to 4

const MIN_VISIBLE = 0.5;

// From MediaPipe's camera space to the avatar's world: y up, z toward the camera.
export function toWorld(point) {
  return new Vector3(point.x, -point.y, -point.z);
}

function direction(from, to) {
  const d = new Vector3().subVectors(to, from);
  return d.lengthSq() > 1e-12 ? d.normalize() : null;
}

// Signers keep their arms in front of them. The tracker's depth is the least
// sure part, so an arm it places far behind the body is brought forward.
const BEHIND = -0.25;
function inFront(arm) {
  if (!arm || arm.z >= BEHIND) return arm;
  const flat = Math.hypot(arm.x, arm.y);
  if (flat < 1e-6) return arm.set(0, -1, 0); // straight back: hang down instead
  const scale = Math.sqrt(1 - BEHIND * BEHIND) / flat;
  return arm.set(arm.x * scale, arm.y * scale, BEHIND);
}

// A rotation whose x axis is `main`, and whose y axis is as close to `second`
// as it can be while staying at right angles to it.
function basis(main, second) {
  const x = main.clone().normalize();
  const z = new Vector3().crossVectors(x, second);
  if (z.lengthSq() < 1e-10) return null;
  z.normalize();
  const y = new Vector3().crossVectors(z, x);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

const visible = (pose, ...names) => names.every((name) => (pose[POSE[name]]?.visibility ?? 1) >= MIN_VISIBLE);
const middle = (a, b) => new Vector3().addVectors(a, b).multiplyScalar(0.5);

// Where each bone should point, from the tracker's points. Returns
// { [bone]: { main, second? } } with only the bones that can be seen.
// pose: 33 world points or null. hands: { left, right }, each 21 world points or null.
export function findTargets(pose, hands = {}) {
  const targets = {};
  if (pose) {
    const p = pose.map(toWorld);
    for (const [side, bone] of [['left', 'L'], ['right', 'R']]) {
      const shoulder = `${side}Shoulder`;
      const elbow = `${side}Elbow`;
      const wrist = `${side}Wrist`;
      if (visible(pose, shoulder, elbow)) {
        const main = inFront(direction(p[POSE[shoulder]], p[POSE[elbow]]));
        if (main) targets[`Bip01_${bone}_UpperArm`] = { main };
      }
      if (visible(pose, elbow, wrist)) {
        const main = inFront(direction(p[POSE[elbow]], p[POSE[wrist]]));
        if (main) targets[`Bip01_${bone}_Forearm`] = { main };
      }
    }
    if (visible(pose, 'leftShoulder', 'rightShoulder')) {
      const shoulders = middle(p[POSE.leftShoulder], p[POSE.rightShoulder]);
      const across = direction(p[POSE.rightShoulder], p[POSE.leftShoulder]);
      // Without the hips, the body is taken to be upright.
      const up = visible(pose, 'leftHip', 'rightHip')
        ? direction(middle(p[POSE.leftHip], p[POSE.rightHip]), shoulders)
        : new Vector3(0, 1, 0);
      if (across && up) targets.Bip01_Spine2 = { main: across, second: up, weight: 0.5 };
      if (visible(pose, 'leftEar', 'rightEar', 'nose')) {
        const ears = middle(p[POSE.leftEar], p[POSE.rightEar]);
        const sideways = direction(p[POSE.rightEar], p[POSE.leftEar]);
        const forward = direction(ears, p[POSE.nose]);
        if (sideways && forward) targets.Bip01_Head = { main: sideways, second: forward, weight: 0.7 };
      }
    }
  }
  for (const [side, bone] of [['left', 'L'], ['right', 'R']]) {
    const hand = hands[side];
    if (!hand) continue;
    const h = hand.map(toWorld);
    const along = direction(h[HAND.wrist], h[HAND.middle[0]]);
    const across = direction(h[HAND.pinky[0]], h[HAND.index[0]]);
    if (along && across) {
      targets[`Bip01_${bone}_Hand`] = { main: along, second: across };
      // The forearm turns with the palm, as a real one does. Otherwise all the
      // turn happens at the wrist, and the hand looks twisted round.
      const forearm = targets[`Bip01_${bone}_Forearm`];
      if (forearm) forearm.second = across;
    }
    FINGERS.forEach((finger, n) => {
      const points = HAND[finger];
      const names = [`Bip01_${bone}_Finger${n}`, `Bip01_${bone}_Finger${n}1`, `Bip01_${bone}_Finger${n}2`];
      names.forEach((name, i) => {
        const main = direction(h[points[i]], h[points[i + 1]]);
        if (main) targets[name] = { main };
      });
    });
  }
  return targets;
}

// Whether the person in the picture faces the camera, as a signer does. Seen
// from behind, their left shoulder is on the left of the picture, and the
// tracker mixes up their arms. posePicture: 33 picture points or null.
export function facesCamera(posePicture) {
  if (!posePicture) return false;
  const left = posePicture[POSE.leftShoulder];
  const right = posePicture[POSE.rightShoulder];
  const nose = posePicture[POSE.nose];
  const seen = (point) => (point?.visibility ?? 1) >= MIN_VISIBLE;
  return seen(left) && seen(right) && seen(nose) && left.x - right.x > 0.02;
}

// Steadies the hands between pictures. The hand tracker sometimes loses a hand
// for a moment, or sees its palm facing the other way for one picture. Then the
// hand keeps its last good pose for up to holdMs, instead of snapping back to
// rest or spinning round. targets: from findTargets(), changed in place. held:
// { L, R }, kept between calls. now: in milliseconds.
export function steadyHands(targets, held, now, holdMs = 400) {
  for (const bone of ['L', 'R']) {
    const hand = targets[`Bip01_${bone}_Hand`];
    const last = held[bone];
    const recent = last && now - last.at <= holdMs;
    const flipped = hand && recent && hand.second.dot(last.targets[`Bip01_${bone}_Hand`].second) < -0.5;
    if (hand && !flipped) {
      const own = Object.entries(targets).filter(([name]) => name.startsWith(`Bip01_${bone}_Hand`) || name.startsWith(`Bip01_${bone}_Finger`));
      held[bone] = { at: now, targets: Object.fromEntries(own) };
    } else if (recent) {
      Object.assign(targets, last.targets);
      const forearm = targets[`Bip01_${bone}_Forearm`];
      if (forearm) forearm.second = last.targets[`Bip01_${bone}_Hand`].second;
    } else {
      delete held[bone];
    }
  }
  return targets;
}

// A calm pose for when no one is seen: arms down by the sides, hands a little
// in front. Directions are in the avatar's world.
export function restTargets() {
  const targets = {};
  for (const [bone, sign] of [['L', 1], ['R', -1]]) {
    targets[`Bip01_${bone}_UpperArm`] = { main: new Vector3(0.16 * sign, -1, 0.06).normalize() };
    targets[`Bip01_${bone}_Forearm`] = { main: new Vector3(0.12 * sign, -0.85, 0.5).normalize() };
  }
  return targets;
}

// Which tracked hand is the signer's left, and which is their right. MediaPipe
// labels hands as if the picture were mirrored, and many sign videos aren't, so
// each hand is matched to the nearest wrist the body tracker found instead.
// hands: [{ image: 21 picture points, world: 21 world points }]. posePicture: 33
// picture points or null.
export function assignHands(hands, posePicture) {
  const result = { left: null, right: null };
  if (hands.length === 0) return result;
  if (!posePicture) {
    // Without a body, the hand on the right of the picture is the signer's left.
    const sorted = [...hands].sort((a, b) => a.image[0].x - b.image[0].x);
    if (sorted.length === 1) result[sorted[0].image[0].x > 0.5 ? 'left' : 'right'] = sorted[0].world;
    else [result.right, result.left] = [sorted[0].world, sorted.at(-1).world];
    return result;
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wrists = { left: posePicture[POSE.leftWrist], right: posePicture[POSE.rightWrist] };
  const pairs = [];
  hands.forEach((hand, i) => {
    for (const side of ['left', 'right']) pairs.push({ i, side, d: distance(hand.image[0], wrists[side]) });
  });
  pairs.sort((a, b) => a.d - b.d);
  const used = new Set();
  for (const { i, side, d } of pairs) {
    if (used.has(i) || result[side] || d > 0.25) continue;
    result[side] = hands[i].world;
    used.add(i);
  }
  return result;
}

// rig.pose(targets, amount) turns the bones toward the targets. amount, from 0 to
// 1, is how far to move this time, which smooths out shaky tracking. Bones
// without a target ease back toward the rest pose.
export function createRig(root) {
  root.updateMatrixWorld(true);
  const bones = new Map();
  root.traverse((node) => { if (node.isBone) bones.set(node.name, node); });
  const position = (name) => bones.get(name)?.getWorldPosition(new Vector3());
  const restLocal = new Map([...bones].map(([name, bone]) => [name, bone.quaternion.clone()]));
  const restWorld = new Map([...bones].map(([name, bone]) => [name, bone.getWorldQuaternion(new Quaternion())]));

  // The same directions as findTargets() uses, measured on the avatar.
  const rest = {};
  const along = (name, from, to) => {
    const main = direction(position(from), position(to));
    if (main) rest[name] = { main };
  };
  for (const bone of ['L', 'R']) {
    along(`Bip01_${bone}_UpperArm`, `Bip01_${bone}_UpperArm`, `Bip01_${bone}_Forearm`);
    along(`Bip01_${bone}_Forearm`, `Bip01_${bone}_Forearm`, `Bip01_${bone}_Hand`);
    rest[`Bip01_${bone}_Forearm`].second = direction(position(`Bip01_${bone}_Finger4`), position(`Bip01_${bone}_Finger1`));
    rest[`Bip01_${bone}_Hand`] = {
      main: direction(position(`Bip01_${bone}_Hand`), position(`Bip01_${bone}_Finger2`)),
      second: direction(position(`Bip01_${bone}_Finger4`), position(`Bip01_${bone}_Finger1`)),
    };
    for (let n = 0; n < 5; n++) {
      const names = [`Bip01_${bone}_Finger${n}`, `Bip01_${bone}_Finger${n}1`, `Bip01_${bone}_Finger${n}2`];
      along(names[0], names[0], names[1]);
      along(names[1], names[1], names[2]);
      rest[names[2]] = rest[names[1]]; // the last bone has no child: it carries on the same way
    }
  }
  rest.Bip01_Spine2 = {
    main: direction(position('Bip01_R_UpperArm'), position('Bip01_L_UpperArm')),
    second: direction(position('Bip01_Pelvis'), position('Bip01_Neck')),
  };
  rest.Bip01_Head = {
    main: direction(position('Bip01_REye'), position('Bip01_LEye')),
    second: new Vector3(0, 0, 1), // the avatar looks straight at the camera
  };

  // Parents come before their children, so each bone is turned after its parent.
  const order = [];
  root.traverse((node) => { if (node.isBone && rest[node.name]) order.push(node.name); });

  // Each parent's rest rotation, turned back: for the turn it has made since.
  const parentRest = new Map(order.map((name) => [name, bones.get(name).parent.getWorldQuaternion(new Quaternion()).invert()]));

  const parentWorld = new Quaternion();
  const parentTurn = new Quaternion();
  const wanted = new Quaternion();
  const swing = new Quaternion();

  function worldRotation(name, target) {
    const from = rest[name];
    if (target.second && from.second) {
      const a = basis(from.main, from.second);
      const b = basis(target.main, target.second);
      if (a && b) return swing.copy(b).multiply(a.invert()).multiply(restWorld.get(name));
    }
    // Only a direction is known, so the bone keeps the turn its parent has made
    // since the rest pose, and is then swung the shortest way to point right.
    // Without this, fingers ignore which way the hand faces and bend sideways.
    const carried = parentTurn.copy(parentWorld).multiply(parentRest.get(name));
    const pointing = from.main.clone().applyQuaternion(carried);
    return swing.setFromUnitVectors(pointing, target.main).multiply(carried).multiply(restWorld.get(name));
  }

  function pose(targets, amount = 1) {
    for (const name of order) {
      const bone = bones.get(name);
      const target = targets[name];
      if (!target) {
        bone.quaternion.slerp(restLocal.get(name), amount * 0.5);
      } else {
        bone.parent.getWorldQuaternion(parentWorld);
        wanted.copy(worldRotation(name, target));        wanted.premultiply(parentWorld.invert());
        // Some bones only follow part of the way, so the body doesn't twist too far.
        if (target.weight !== undefined) wanted.copy(restLocal.get(name)).slerp(wanted, target.weight);
        bone.quaternion.slerp(wanted, amount);
      }
      bone.updateMatrixWorld(true);
    }
  }

  // Where a bone points now, in the avatar's world. Used by the tests.
  function pointing(name) {
    const rotation = bones.get(name).getWorldQuaternion(new Quaternion());
    const turn = rotation.multiply(restWorld.get(name).clone().invert());
    return rest[name].main.clone().applyQuaternion(turn);
  }

  function reset() {
    for (const [name, bone] of bones) bone.quaternion.copy(restLocal.get(name));
    root.updateMatrixWorld(true);
  }

  return { bones, rest, pose, pointing, reset };
}

// The avatar's face shapes that match MediaPipe's, which are the same 52 shapes
// that phones use for face tracking. In avatar.glb they have MediaPipe's names,
// such as "browDownLeft". The original Rocketbox file names them like
// "blendShape1.AK_01_BrowDownLeft", so those work too.
// Returns [[MediaPipe name, the shape's number on the avatar]].
export function matchFaceShapes(dictionary) {
  const pairs = [];
  for (const [name, index] of Object.entries(dictionary ?? {})) {
    const match = /(?:^|\.)AK_\d\d_(\w+)$/.exec(name);
    const plain = match ? match[1][0].toLowerCase() + match[1].slice(1) : name;
    if (/^[a-z]+[A-Z]\w*$/.test(plain)) pairs.push([plain, index]);
  }
  return pairs;
}
