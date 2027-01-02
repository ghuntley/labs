// Canonical humanoid skeleton shared by the figures and their animation.
// Rest pose: T-pose, facing +Z, character's left is +X, Y up, palms down.
// Every bone has an identity rest rotation, so a local rotation means the same
// thing on every body. Positions below are a reference 1.80 m adult in metres.
export const BONES = [];
export const PARENT = {};
export const REST = {};
const b = (n, p, x, y, z) => { BONES.push(n); PARENT[n] = p; REST[n] = [x, y, z]; };
b('hips', null, 0, 0.98, 0);
b('spine', 'hips', 0, 1.08, 0);
b('chest', 'spine', 0, 1.22, 0);
b('upperChest', 'chest', 0, 1.36, 0);
b('neck', 'upperChest', 0, 1.52, -0.01);
b('head', 'neck', 0, 1.61, 0);
b('jaw', 'head', 0, 1.64, 0.02);
for (const [s, k] of [['L', 1], ['R', -1]]) {
  b('eye' + s, 'head', 0.032 * k, 1.69, 0.08);
  b('shoulder' + s, 'upperChest', 0.03 * k, 1.46, 0.01);
  b('upperArm' + s, 'shoulder' + s, 0.19 * k, 1.46, -0.01);
  b('foreArm' + s, 'upperArm' + s, 0.47 * k, 1.46, -0.01);
  b('hand' + s, 'foreArm' + s, 0.73 * k, 1.46, -0.01);
  b('thumb1' + s, 'hand' + s, 0.755 * k, 1.445, 0.02);
  b('thumb2' + s, 'thumb1' + s, 0.79 * k, 1.44, 0.045);
  b('thumb3' + s, 'thumb2' + s, 0.815 * k, 1.44, 0.06);
  [['index', 0.02], ['middle', 0.0], ['ring', -0.02], ['pinky', -0.038]].forEach(([f, z]) => {
    b(f + '1' + s, 'hand' + s, 0.825 * k, 1.46, z - 0.01);
    b(f + '2' + s, f + '1' + s, 0.865 * k, 1.46, z - 0.01);
    b(f + '3' + s, f + '2' + s, 0.892 * k, 1.46, z - 0.01);
  });
  b('thigh' + s, 'hips', 0.095 * k, 0.94, 0);
  b('shin' + s, 'thigh' + s, 0.1 * k, 0.51, 0.01);
  b('foot' + s, 'shin' + s, 0.1 * k, 0.09, -0.02);
  b('toe' + s, 'foot' + s, 0.1 * k, 0.02, 0.11);
}
export const REF_HIP_HEIGHT = 0.98;
export const REF_HEIGHT = 1.8;
// Bones every body must have. Fingers other than these, eyes and jaw are optional.
export const REQUIRED = BONES.filter(n => !/^(eye|jaw|thumb|index|middle|ring|pinky)/.test(n));

// Attachment sockets: bone, offset in that bone's rest frame (metres, reference body),
// and the directions the prop's +Z (fwd) and +Y (up) take in that rest frame.
// A held prop's own frame: origin at the grip, +Z along the barrel or blade, +Y toward
// the top of the gun (thumb side). In T-pose thumbs point +Z and palms face -Y.
export const SOCKETS = {
  handR: { bone: 'handR', pos: [-0.08, -0.03, 0], fwd: [-1, 0, 0], up: [0, 0, 1] },
  handL: { bone: 'handL', pos: [0.08, -0.03, 0], fwd: [1, 0, 0], up: [0, 0, 1] },
  head: { bone: 'head', pos: [0, 0.08, 0.1] },
  back: { bone: 'upperChest', pos: [0, 0, -0.15] },
  chest: { bone: 'upperChest', pos: [0, 0, 0.14] },
  hipR: { bone: 'hips', pos: [-0.2, 0, 0] },
  hipL: { bone: 'hips', pos: [0.2, 0, 0] },
};
