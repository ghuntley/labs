// Shared skeletons. Every bone rests with an identity rotation, so a local rotation means
// the same on every body. Characters face +Z, their left is +X, Y is up.

function skeleton() {
  const S = { bones: [], parent: {}, rest: {} };
  S.add = (n, p, x, y, z) => { S.bones.push(n); S.parent[n] = p; S.rest[n] = [x, y, z]; };
  return S;
}

// Biped: T-pose, palms down, thumbs forward (+Z). Reference adult 1.8 m.
// Stylised bodies keep these names and the T-pose directions; proportions are free.
export const BIPED = skeleton();
BIPED.height = 1.8;
{
  const a = BIPED.add;
  a('hips', null, 0, 0.98, 0); a('spine', 'hips', 0, 1.08, 0); a('chest', 'spine', 0, 1.22, 0); a('upperchest', 'chest', 0, 1.36, 0);
  a('neck', 'upperchest', 0, 1.52, 0); a('head', 'neck', 0, 1.61, 0); a('jaw', 'head', 0, 1.64, 0.02);
  for (const [s, k] of [['_l', 1], ['_r', -1]]) {
    a('eye' + s, 'head', 0.032 * k, 1.69, 0.08); a('ear' + s, 'head', 0.08 * k, 1.7, 0);
    a('clavicle' + s, 'upperchest', 0.03 * k, 1.46, 0); a('upperarm' + s, 'clavicle' + s, 0.19 * k, 1.46, 0);
    a('forearm' + s, 'upperarm' + s, 0.47 * k, 1.46, 0); a('hand' + s, 'forearm' + s, 0.73 * k, 1.46, 0);
    a('thumb1' + s, 'hand' + s, 0.755 * k, 1.445, 0.03); a('thumb2' + s, 'thumb1' + s, 0.79 * k, 1.44, 0.055);
    a('index1' + s, 'hand' + s, 0.825 * k, 1.46, 0.025); a('index2' + s, 'index1' + s, 0.865 * k, 1.46, 0.025);
    a('fingers1' + s, 'hand' + s, 0.825 * k, 1.46, -0.015); a('fingers2' + s, 'fingers1' + s, 0.865 * k, 1.46, -0.015);
    a('thigh' + s, 'hips', 0.1 * k, 0.94, 0); a('shin' + s, 'thigh' + s, 0.1 * k, 0.51, 0); a('foot' + s, 'shin' + s, 0.1 * k, 0.09, -0.02); a('toe' + s, 'foot' + s, 0.1 * k, 0.02, 0.11);
  }
  a('tail1', 'hips', 0, 0.95, -0.12); a('tail2', 'tail1', 0, 0.85, -0.35); a('tail3', 'tail2', 0, 0.85, -0.6);
}
BIPED.optional = /^(eye|ear|jaw|thumb|index|fingers|tail|toe)/;

// Quadruped: standing square, legs straight down. Reference donkey 1.45 m to the top of the head.
export const QUAD = skeleton();
QUAD.height = 1.45;
{
  const a = QUAD.add;
  a('hips', null, 0, 0.85, -0.4); a('spine', 'hips', 0, 0.86, -0.15); a('chest', 'spine', 0, 0.86, 0.15); a('upperchest', 'chest', 0, 0.88, 0.38);
  a('neck', 'upperchest', 0, 0.95, 0.5); a('neck2', 'neck', 0, 1.12, 0.62); a('head', 'neck2', 0, 1.3, 0.72); a('jaw', 'head', 0, 1.24, 0.78);
  a('tail1', 'hips', 0, 0.92, -0.58); a('tail2', 'tail1', 0, 0.75, -0.66); a('tail3', 'tail2', 0, 0.55, -0.7);
  for (const [s, k] of [['_l', 1], ['_r', -1]]) {
    a('eye' + s, 'head', 0.09 * k, 1.34, 0.82); a('ear' + s, 'head', 0.07 * k, 1.42, 0.7); a('ear2' + s, 'ear' + s, 0.11 * k, 1.58, 0.68);
    a('fleg1' + s, 'upperchest', 0.14 * k, 0.8, 0.4); a('fleg2' + s, 'fleg1' + s, 0.14 * k, 0.58, 0.4); a('fleg3' + s, 'fleg2' + s, 0.14 * k, 0.32, 0.4); a('fhoof' + s, 'fleg3' + s, 0.14 * k, 0.1, 0.4);
    a('bleg1' + s, 'hips', 0.14 * k, 0.82, -0.42); a('bleg2' + s, 'bleg1' + s, 0.14 * k, 0.58, -0.36); a('bleg3' + s, 'bleg2' + s, 0.14 * k, 0.36, -0.48); a('bhoof' + s, 'bleg3' + s, 0.14 * k, 0.1, -0.46);
  }
}
QUAD.optional = /^(eye|ear|jaw|tail|neck2)/;
export const RIGS = { biped: BIPED, quad: QUAD };
export const required = rig => RIGS[rig].bones.filter(n => !RIGS[rig].optional.test(n));

// Attachment points. A held prop has its origin at the grip, +Z along the blade or forward, +Y up (thumb side).
// Offsets are in the bone's rest frame for the reference body; figures scale or override them.
export const SOCKETS = {
  biped: {
    hand_r: { bone: 'hand_r', pos: [-0.08, -0.03, 0], fwd: [0, 0, 1], up: [-1, 0, 0] },
    hand_l: { bone: 'hand_l', pos: [0.08, -0.03, 0], fwd: [0, 0, 1], up: [1, 0, 0] },
    head: { bone: 'head', pos: [0, 0.2, 0] }, mouth: { bone: 'head', pos: [0, 0.02, 0.11] },
    back: { bone: 'upperchest', pos: [0, 0, -0.15] }, chest: { bone: 'upperchest', pos: [0, 0, 0.15] },
    shoulder_r: { bone: 'upperchest', pos: [-0.2, 0.16, 0] }, shoulder_l: { bone: 'upperchest', pos: [0.2, 0.16, 0] },
    hip: { bone: 'hips', pos: [0.2, 0, 0] }, carry: { bone: 'upperchest', pos: [0, -0.2, 0.4] },
  },
  quad: {
    saddle: { bone: 'spine', pos: [0, 0.2, 0.1] }, saddle2: { bone: 'hips', pos: [0, 0.2, 0.05] },
    mouth: { bone: 'head', pos: [0, -0.12, 0.3] }, hand_r: { bone: 'head', pos: [0, -0.12, 0.3] }, hand_l: { bone: 'head', pos: [0, -0.12, 0.3] },
    head: { bone: 'head', pos: [0, 0.15, 0.02] }, back: { bone: 'spine', pos: [0, 0.2, 0] },
  },
};
