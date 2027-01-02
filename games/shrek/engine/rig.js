// Shared biped skeleton for heroes, folk and anim.
// Bind pose is a T-pose facing +Z with the character's left at +X and palms facing down.
// All bones have identity rotation in the bind pose, so one rotation means the same on every body.
// Each body supplies its own joint positions; these are only a 1.8 m reference.
export const PARENT = {};
export const REF = {};
const bone = (n, p, x, y, z) => { PARENT[n] = p; REF[n] = [x, y, z]; };
bone('hips', null, 0, 0.96, 0);
bone('spine', 'hips', 0, 1.07, 0);
bone('chest', 'spine', 0, 1.22, 0);
bone('chest2', 'chest', 0, 1.36, 0);
bone('neck', 'chest2', 0, 1.51, -0.01);
bone('head', 'neck', 0, 1.6, 0);
bone('jaw', 'head', 0, 1.63, 0.02);
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
for (const [s, k] of [['L', 1], ['R', -1]]) {
  bone('eye' + s, 'head', 0.032 * k, 1.69, 0.08);
  bone('clav' + s, 'chest2', 0.03 * k, 1.45, 0);
  bone('arm' + s, 'clav' + s, 0.19 * k, 1.45, -0.01);
  bone('fore' + s, 'arm' + s, 0.47 * k, 1.45, -0.01);
  bone('hand' + s, 'fore' + s, 0.72 * k, 1.45, -0.01);
  bone('thumb1' + s, 'hand' + s, 0.745 * k, 1.435, 0.02);
  bone('thumb2' + s, 'thumb1' + s, 0.78 * k, 1.43, 0.045);
  bone('thumb3' + s, 'thumb2' + s, 0.805 * k, 1.43, 0.06);
  [0.022, 0.002, -0.018, -0.036].forEach((z, i) => {
    const f = FINGERS[i + 1];
    bone(f + '1' + s, 'hand' + s, 0.815 * k, 1.45, z - 0.01);
    bone(f + '2' + s, f + '1' + s, 0.855 * k, 1.45, z - 0.01);
    bone(f + '3' + s, f + '2' + s, 0.882 * k, 1.45, z - 0.01);
  });
  bone('thigh' + s, 'hips', 0.1 * k, 0.92, 0);
  bone('shin' + s, 'thigh' + s, 0.1 * k, 0.5, 0.01);
  bone('foot' + s, 'shin' + s, 0.1 * k, 0.09, -0.02);
  bone('toe' + s, 'foot' + s, 0.1 * k, 0.02, 0.11);
}
export const BONES = Object.keys(PARENT);
export const REQUIRED = BONES.filter(n => !/^(eye|jaw|thumb|index|middle|ring|pinky|toe)/.test(n));

// Sockets. A held prop has its origin at the grip. Its +Z runs along the handle out of the thumb side of the fist
// (blade, torch flame, top of a mug); its +Y points along the knuckles (blade edge, axe bit, front of a mug).
// fwd/up give where the prop's +Z and +Y point in the bind pose.
export const SOCKETS = {
  handR: { bone: 'handR', at: [-0.08, -0.03, 0], fwd: [-0.26, 0, 0.966], up: [-0.966, 0, -0.26] },
  handL: { bone: 'handL', at: [0.08, -0.03, 0], fwd: [0.26, 0, 0.966], up: [0.966, 0, -0.26] },
  head: { bone: 'head', at: [0, 0.2, 0] },
  mouth: { bone: 'head', at: [0, 0.02, 0.12] },
  back: { bone: 'chest2', at: [0, 0, -0.16] },
  chest: { bone: 'chest2', at: [0, -0.05, 0.16] },
  shoulder: { bone: 'chest2', at: [-0.18, 0.16, 0] },
  seat: { bone: 'hips', at: [0, -0.05, -0.14] },
  hip: { bone: 'hips', at: [-0.2, 0, 0] },
};
