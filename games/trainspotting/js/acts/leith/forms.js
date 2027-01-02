// Hand-made body shapes for moments the shared animation does not cover yet.
// Set `person.form = 'name'` (and optionally `person.formK`, 0..1) after calling forms(g) once in the scene.
// Keep `person.anim` on the nearest shared name so that the director and cameras treat the pose sensibly.

const mir = o => { const r = { ...o }; for (const k in o) if (k.endsWith('L')) { const [x, y, z] = o[k]; r[k.slice(0, -1) + 'R'] = [x, -y, -z]; } return r; };
const flip = ([w, e, f, p, c]) => { const m = v => [-v[0], v[1], v[2]]; return [m(w), m(e), m(f), m(p), c]; };
const both = r => ({ L: r, R: flip(r) });
const lerp = (a, b, u) => a + (b - a) * u;
const S = Math.sin, H = Math.PI / 2;
const DOWN = { upperArmL: [0, -0.1, -1.3], foreArmL: [0, -0.25, 0] };

// Each returns { full, reach, y, lie, roll, over, level, body } from time t and k.
// `level` gives reach targets upright in the body's frame whatever the lean of the chest; `body` gives wrists in metres from the feet.
// `p.on(bone, offset)` finds a point on the person named in `person.formOn`, for `body` targets; `p.head` is their own head.
export const FORMS = {
  // ---- down the pan. k: 0 kneeling over the bowl, 1 head and shoulders inside.
  plunge(t, k) {
    const kick = Math.max(0, (k - 0.45) / 0.55), a = S(t * 13) * kick, b = S(t * 13 + 2.6) * kick;
    return { y: 1, full: { spine: [lerp(0.35, 0.05, k), 0, 0], chest: [lerp(0.25, 0.05, k), 0, 0], head: [lerp(-0.3, -0.1, k), 0, 0],
      thighL: [lerp(-1.2, -0.15, k) + a * 0.35, 0, 0.1 + kick * 0.1], shinL: [lerp(1.7, 0.5, k) + a * 0.4, 0, 0], footL: [0.5, 0, 0],
      thighR: [lerp(-1.2, -0.15, k) + b * 0.35, 0, -0.1 - kick * 0.1], shinR: [lerp(1.7, 0.5, k) + b * 0.4, 0, 0], footR: [0.5, 0, 0] },
      reach: { R: [[-0.06, lerp(0.15, 0.62, k), lerp(0.42, 0.12, k)], [-1, -0.3, 0], [0.1, 0.8, 0.5], [1, 0, 0], 0.4], L: [[lerp(0.2, 0.08, k), lerp(0.0, 0.6, k), lerp(0.4, 0.14, k)], [1, -0.3, 0], [-0.1, 0.8, 0.5], [-1, 0, 0], 0.4] } };
  },
  // ---- rising out of the pan, one arm first
  emerge(t, k) {
    return { y: 1, full: mir({ thighL: [-0.1, 0, 0.06], shinL: [0.3, 0, 0], head: [-0.3, 0, 0] }),
      reach: { R: [[-0.1, 0.66, 0.1], [-1, 0, 0.2], [0, 1, 0.1], [0, 0, 1], 0.2 + 0.3 * Math.abs(S(t * 6))], L: [[lerp(0.12, 0.2, k), lerp(-0.2, 0.2, k), lerp(0.12, 0.4, k)], [0.5, -1, 0], [0, lerp(-1, 0.3, k), lerp(0.1, 1, k)], [0, -1, 0.2], 0.5] } };
  },
  // ---- front crawl, upright in the body frame (the body is tipped by the caller)
  stroke(t) {
    const p = t * 4.2, arm = (s, ph) => { const c = Math.cos(ph), u = S(ph); return [[s * (0.16 + 0.08 * Math.max(0, -u)), 0.28 + c * 0.36, 0.12 + Math.max(0, u) * 0.3 - Math.max(0, -u) * 0.2], [s, 0, -0.6], [0, c, 0.4], [-s * 0.3, -0.5, 1], 0.2]; };
    return { y: 1, full: { head: [-0.45, 0, 0], thighL: [S(t * 9) * 0.25, 0, 0.04], shinL: [0.25 + S(t * 9 - 1) * 0.2, 0, 0], footL: [0.7, 0, 0], thighR: [-S(t * 9) * 0.25, 0, -0.04], shinR: [0.25 - S(t * 9 - 1) * 0.2, 0, 0], footR: [0.7, 0, 0] }, reach: { L: arm(1, p), R: arm(-1, p + Math.PI) } };
  },
  // ---- face down on the grass, propped on the elbows. In this frame +Y runs forward and +Z runs into the ground.
  prone(t, k, p) {
    const talk = p.talk ? S(t * 5) : 0;
    return { y: 0.15, lie: H, full: { spine: [-0.22, 0, 0], chest: [-0.28, 0, 0], neck: [-0.4, 0, 0], head: [-0.35, p.turn || 0, 0],
      thighL: [0.08, 0, 0.1], shinL: [0.25 + S(t * 1.3) * 0.15, 0, 0], footL: [0.7, 0, 0], thighR: [0.08, 0, -0.1], shinR: [0.15 + Math.max(0, S(t * 0.7)) * 0.4, 0, 0], footR: [0.7, 0, 0] },
      reach: { L: [[0.06, 0.22, 0.36], [0.8, -0.4, 1], [-0.7, 0.6, 0], [-0.5, 0, 1], 0.5], R: [[-0.06 - (p.talk ? 0.12 : 0), 0.24 + (p.talk ? 0.06 : 0), 0.36 - (p.talk ? 0.1 + talk * 0.03 : 0)], [-0.8, -0.4, 1], [p.talk ? 0.1 : 0.7, 0.8, p.talk ? -0.5 : 0], [0.5, 0, p.talk ? 0.3 : 1], 0.4] } };
  },
  proneAim(t) {
    return { y: 0.15, lie: H, full: { spine: [-0.18, 0, 0], chest: [-0.22, 0, 0], neck: [-0.4, 0, 0], head: [-0.45, 0.05, -0.2],
      thighL: [0.05, 0, 0.25], shinL: [0.15, 0, 0], footL: [0.6, 0, 0], thighR: [0.05, 0, -0.25], shinR: [0.3 + S(t) * 0.05, 0, 0], footR: [0.6, 0, 0] },
      reach: { R: [[-0.1, 0.26, 0.1], [-1, -0.3, 0.8], [0.3, 0.9, -0.3], [1, 0, 0], 1.2], L: [[-0.06, 0.5, 0.22], [0.8, -0.2, 1], [-0.8, 0.5, -0.2], [-0.2, -0.4, -1], 0.8] } };
  },
  proneLook(t) {
    return { y: 0.15, lie: H, full: { spine: [-0.22, 0, 0], chest: [-0.28, 0, 0], neck: [-0.4, 0, 0], head: [-0.4, 0, 0],
      thighL: [0.05, 0, 0.15], shinL: [0.3, 0, 0], footL: [0.6, 0, 0], thighR: [0.05, 0, -0.15], shinR: [0.6 + S(t) * 0.1, 0, 0], footR: [0.6, 0, 0] },
      reach: both([[0.1, 0.36, 0.02], [0.8, -0.5, 1], [-0.4, 0.6, -0.6], [-1, 0, 0], 0.9]) };
  },
  // ---- dragged along the ground behind something, head first
  dragged(t) {
    return { y: 0.16, lie: H - 0.05, roll: S(t * 7) * 0.2, full: { spine: [-0.08, 0, S(t * 9) * 0.08], chest: [-0.12, 0, 0], neck: [-0.4, 0, 0], head: [-0.4, S(t * 6) * 0.3, 0],
      thighL: [S(t * 11) * 0.2, 0, 0.2], shinL: [0.25 + S(t * 11) * 0.2, 0, 0], footL: [0.6, 0, 0], thighR: [-S(t * 11) * 0.2, 0, -0.2], shinR: [0.25 - S(t * 11) * 0.2, 0, 0], footR: [0.6, 0, 0] },
      reach: both([[0.1, 0.66, 0.0], [1, 0, 0.3], [-0.1, 1, 0], [-1, 0, 0], 1.2]) };
  },
  // ---- sitting back with a newspaper
  loungeRead(t) { return { y: 0.24, full: mir({ hips: [-0.6, 0, 0], thighL: [-1.25, 0, 0.12], shinL: [0.75, 0, 0], footL: [0.3, 0, 0], spine: [0.12, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0] }), reach: both([[0.3, 0.05 + S(t) * 0.005, 0.36], [1, -1, 0], [-0.2, 0.8, 0.5], [-1, 0, 0], 0.8]) }; },
  // ---- seated and leaning in, hands everywhere
  gabble(t, k) { const a = S(t * 9), b = S(t * 7.3 + 1), e = 0.5 + k * 0.7; return { level: true, over: { spine: [0.2, a * 0.08 * e, b * 0.05], chest: [0.1, b * 0.1 * e, 0], head: [-0.2, 0, a * 0.06] },
    reach: { L: [[0.25 + a * 0.12 * e, -0.05 + b * 0.14 * e, 0.38], [1, -1, 0], [0.3 * a, 0.5, 1], [-0.6, 0.6, 0.3], 0.3], R: [[-0.25 - b * 0.12 * e, -0.05 - a * 0.14 * e, 0.38], [-1, -1, 0], [-0.3 * b, 0.5, 1], [0.6, 0.6, 0.3], 0.3] } }; },
  // ---- a glass raised across the table. k: 0 on the table, 1 clinking.
  cheers(t, k) { return { body: true, over: { spine: [0.15 * k, 0, 0], chest: [0.1 * k, 0, 0] }, reach: { R: [[lerp(-0.15, -0.06, k), lerp(0.88, 1.05, k), lerp(0.36, 0.6, k)], [-0.7, -1, -0.3], [0.35, 0.05, 1], [1, 0, -0.35], 1.0] } }; },
  // ---- arms out like a tightrope walker. k: -1..1 lean.
  wobble(t, k) { const l = k * 0.3 + S(t * 7) * 0.03; return { over: { spine: [0, 0, l], chest: [0, 0, l * 0.5] }, reach: { L: [[0.6, 0.1 + k * 0.3, 0.1], [0.3, -1, -0.3], [1, 0.2, 0.1], [0, -1, 0], 0.2], R: [[-0.6, 0.1 - k * 0.3, 0.1], [-0.3, -1, -0.3], [-1, 0.2, 0.1], [0, -1, 0], 0.2] } }; },
  // ---- recoiling in a chair
  recoil(t, k) { return { level: true, over: { spine: [-0.18 * k, 0, 0], chest: [-0.1 * k, 0, 0] }, reach: both([[0.2, -0.05 + 0.1 * k, 0.3], [1, -1, 0], [0, 1, 0.2], [0, 0, 1], 0.2]) }; },
  // ---- horrified in a chair: thrown back, hands up by the face
  aghast(t) { const a = S(t * 13) * 0.012; return { level: true, over: { spine: [-0.2, 0, a], chest: [-0.12, 0, 0], head: [-0.05, S(t * 5) * 0.15, 0] },
    reach: { L: [[0.2, 0.1 + a, 0.26], [1, -1, 0], [0.1, 1, 0.1], [-0.2, 0, 1], 0.1], R: [[-0.2, 0.14 - a, 0.24], [-1, -1, 0], [-0.1, 1, 0.1], [0.2, 0, 1], 0.1] } }; },
  // ---- holding soiled hands away from the body in disgust
  soiled(t) { const a = S(t * 6) * 0.015; return { level: true, over: { spine: [-0.14, 0, 0], chest: [-0.08, 0.1, 0], head: [0.15, -0.35, 0.1] },
    reach: { L: [[0.36, -0.08 + a, 0.3], [1, -0.6, -0.4], [0.5, -0.3, 0.8], [0, -0.6, -0.8], 0.15], R: [[-0.38, -0.02 - a, 0.28], [-1, -0.6, -0.4], [-0.5, -0.2, 0.8], [0, -0.6, -0.8], 0.15] } }; },
  // ---- elbows on knees
  hunch(t) { return { level: true, over: { spine: [0.3, 0, 0], chest: [0.15, 0, 0], head: [-0.25, 0, 0] }, reach: both([[0.08, -0.25, 0.36], [1, -1, 0], [-0.5, -0.4, 0.8], [-1, 0, 0], 0.6]) }; },
  // ---- a receiver held to the right ear
  phone(t) { return { over: { head: [0.05, 0, 0.08] }, reach: { R: [[-0.12, 0.17, 0.1], [-0.5, -1, 0.3], [0.1, 1, -0.2], [1, 0, 0], 1.0] } }; },
  // ---- doubled over with cramp
  cramp(t) { return { over: { spine: [0.45, 0, S(t * 3) * 0.04], chest: [0.3, 0, 0], head: [-0.35, 0, 0] }, reach: { L: [[0.08, -0.3, 0.2], [1, -0.4, -0.3], [-1, 0, 0.2], [0, 0, -1], 0.6], R: [[-0.06, -0.24, 0.22], [-1, -0.4, -0.3], [1, 0.1, 0.2], [0, 0, -1], 0.6] } }; },
  // ---- on the back on a weights bench, pressing. +Z is up.
  press(t, k, p) {
    const u = p.still ? 0.15 : 0.5 - 0.5 * Math.cos(t * 2.4);
    return { y: 0.13, lie: -H, full: mir({ thighL: [-0.35, 0, 0.55], shinL: [1.3, 0, 0], footL: [0.1, 0, 0] }), reach: both([[0.3, 0.06, lerp(0.22, 0.52, u)], [1, -0.4, -0.5], [0, 0.2, 1], [0, 1, 0], 1.5]) };
  },
  // ---- hauling on something held in both hands
  haul(t, k) { return { level: true, over: { spine: [-0.25 - k * 0.15, 0, S(t * 8) * 0.03], chest: [-0.1, 0, 0], head: [0.2, 0, 0] }, reach: both([[0.1, -0.12, 0.42 - k * 0.1], [1, -0.8, -0.3], [-0.2, 0, 1], [-1, 0, 0], 1.3]) }; },
  // ---- hanging on to the left arm of whoever is in front (`formOn`), both fists round it. k: how hard they pull.
  bearhug(t, k, p) {
    const u = p.on?.('upperArmL') || [-0.05, 1.4, 0.45], e = p.on?.('foreArmL') || [0.05, 1.2, 0.4], w = p.on?.('handL') || [0.1, 1.05, 0.3], j = S(t * 9) * 0.008;
    const at = (a, b, s, dx, dy, dz) => [lerp(a[0], b[0], s) + dx, lerp(a[1], b[1], s) + dy + j, lerp(a[2], b[2], s) + dz];
    return { body: true, over: { spine: [-0.1 - k * 0.1, 0, S(t * 8) * 0.03], chest: [-0.06, 0, 0], head: [0.12, 0, 0] },
      reach: { L: [at(e, w, 0.75, 0.07, 0.02, -0.03), [1, -0.8, -0.2], [-0.9, -0.1, 0.4], [-0.4, -0.3, -0.9], 1.3], R: [at(e, w, 0.15, -0.07, 0.02, -0.03), [-1, -0.8, -0.2], [0.9, -0.1, 0.4], [0.4, -0.3, -0.9], 1.3] } };
  },
  // ---- straining forward against someone holding the left arm back
  lunge(t, k) { const a = S(t * 11) * (0.4 + k); return { level: true, over: { spine: [0.12 + k * 0.1, 0.15 + a * 0.06, 0], chest: [0.06, 0.15, a * 0.04], head: [-0.15, -0.3, 0] }, reach: { L: [[0.26, -0.22, -0.4], [1, 0.2, -0.2], [0.1, -0.5, -0.9], [-1, 0, 0], 1.2], R: [[-0.22, 0.02 - a * 0.1, 0.5], [-1, -1, 0], [0.2, 0.2, 1], [1, 0, 0], 1.2] } }; },
  // ---- a careless flick over the right shoulder. k 0..1
  flick(t, k) { return { level: true, over: { chest: [0, -0.3 * k, 0] }, reach: { R: [[lerp(-0.15, -0.4, k), lerp(-0.1, 0.45, k), lerp(0.3, -0.2, k)], [-1, -0.6, 0.2], [-0.2, 1, -0.3 * k], [1, 0, 0.3], lerp(1, 0.3, k)] } }; },
  // ---- arms thrown wide
  wide(t, k) { return { over: { chest: [-0.1, 0, 0], head: [-0.15, 0, 0] }, reach: both([[0.62, 0.2 + S(t * 6) * 0.05, 0.12], [0.3, -1, -0.3], [1, 0.4, 0.1], [0, 0, 1], 0.15]) }; },
  // ---- both hands up in surrender or triumph
  up(t) { return { reach: both([[0.3, 0.6 + S(t * 8) * 0.04, 0.1], [1, -0.3, 0], [0.1, 1, 0], [0, 0, 1], 0.3]) }; },
  // ---- hands on head
  despair(t) { return { over: { head: [0.15, S(t * 3) * 0.1, 0] }, reach: both([[0.13, 0.36, 0.06], [1, 0.2, 0.6], [-0.5, 0.6, -0.5], [-1, -0.3, 0], 0.5]) }; },
  // ---- pointing ahead
  point(t) { return { reach: { R: [[-0.14, 0.08 + S(t * 7) * 0.015, 0.55], [-1, -1, 0], [0.1, 0.05, 1], [1, 0, 0], 0.5] } }; },
  // ---- a hand cupped to the ear or mouth
  shout(t) { return { over: { head: [-0.15, 0, 0] }, reach: both([[0.08, 0.2, 0.2], [1, -1, 0], [-0.2, 0.3, 1], [-1, 0, 0], 0.3]) }; },
  // ---- rummaging low with both hands
  rummage(t) { return { over: { spine: [0.4, 0, 0], chest: [0.25, 0, 0] }, reach: { L: [[0.15, -0.2 + S(t * 9) * 0.08, 0.4], [1, -0.5, 0], [-0.2, -0.5, 1], [0, -1, 0], 0.6], R: [[-0.15, -0.2 - S(t * 9) * 0.08, 0.4], [-1, -0.5, 0], [0.2, -0.5, 1], [0, -1, 0], 0.6] } }; },
  // ---- arms folded against the cold
  cold(t) { return { over: { spine: [0.12, 0, S(t * 30) * 0.01], head: [0.2, 0, 0] }, reach: { L: [[-0.08, -0.1, 0.2], [1, -1, 0.2], [-1, 0.3, -0.2], [0, 0, -1], 0.6], R: [[0.08, -0.05, 0.22], [-1, -1, 0.2], [1, 0.3, -0.2], [0, 0, -1], 0.6] } }; },
  // ---- holding something up in front of the face with both hands
  inspect(t) { return { over: { head: [0.2, 0, 0] }, reach: both([[0.1, 0.02, 0.34], [1, -1, 0], [-0.3, 0.6, 0.7], [-1, 0.2, -0.3], 0.6]) }; },
  // ---- leaning in to shout in the ear of whoever sits alongside. k: +1 toward their left, -1 toward their right.
  // The far hand is cupped beside the mouth while they shout; the near one rests on the knee.
  ear(t, k, p) {
    const s = k < 0 ? -1 : 1, a = p.talk ? S(t * 9) : 0, side = r => s > 0 ? r : flip(r);
    const knee = side([[0.17, 0.62, 0.36], [1, -0.3, -0.6], [-0.2, -0.3, 1], [0, -1, -0.2], 0.5]);
    const h = p.head || [s * 0.1, 1.2, 0.15], cup = side([[s * h[0] - 0.04, h[1] - 0.11 + a * 0.012, h[2] + 0.15], [-0.5, -1, 0], [0.25, 0.9, 0.4], [1, -0.2, 0.1], 0.35]);
    const rest = side([[-0.15, 0.63, 0.34], [-1, -0.3, -0.6], [0.3, -0.3, 1], [0, -1, -0.2], 0.5]);
    const far = p.talk ? cup : rest;
    return { body: true, over: { spine: [0.14 + a * 0.02, s * 0.3, -s * 0.14], chest: [0.06, s * 0.22, -s * 0.06] }, reach: s > 0 ? { L: knee, R: far } : { R: knee, L: far } };
  },
  // ---- one hand cupped behind the ear
  listen(t) { return { over: { head: [0, 0.2, 0.15], spine: [0.1, 0, 0] }, reach: { R: [[-0.13, 0.24, 0.0], [-1, -0.5, 0.2], [0.1, 1, 0], [0.3, 0, 1], 0.5] } }; },
  // ---- a slow dance with `formOn`, standing half a step apart. k: where in the sway this couple is.
  // The lead clasps the partner's right hand out to the side and rests the other on their back.
  hold(t, k, p) {
    const w = p.t * 2.2 + k, a = S(w), b = S(w * 2), c = p.on?.('spine', [-0.13, 0.2, -0.1]) || [-0.13, 1.15, 0.5];
    return { body: true, over: { spine: [0.06, 0.08, a * 0.07], chest: [0.04 + b * 0.015, 0.06, -a * 0.04], neck: [0.08, 0, 0.12], head: [0.12, 0.25, 0.12 + a * 0.05] },
      reach: { L: [[0.33, 1.3 + b * 0.02, 0.17], [1, -1, -0.2], [0.3, 0.8, 0.5], [-0.5, -0.2, 0.8], 0.8], R: [[c[0] - 0.08, c[1], c[2] - 0.04], [-1, -0.8, -0.1], [0.9, 0.1, 0.4], [0.3, 0, -1], 0.4] } };
  },
  holdUp(t, k, p) {
    const w = p.t * 2.2 + k, a = -S(w), b = S(w * 2), c = p.on?.('upperArmR', [0.02, 0.06, 0.02]) || [0.2, 1.45, 0.4];
    return { body: true, over: { spine: [0.05, 0.08, a * 0.07], chest: [0.03 + b * 0.015, 0.06, -a * 0.04], neck: [0.04, 0, 0.14], head: [0.05, 0.25, 0.16 + a * 0.05] },
      reach: { R: [[-0.33, 1.3 + b * 0.02, 0.17], [-1, -1, -0.2], [-0.3, 0.8, 0.5], [0.5, -0.2, 0.8], 0.8], L: [[c[0] + 0.02, c[1] - 0.02, c[2] - 0.08], [1, -0.8, 0], [-0.2, 0.2, 1], [0, -1, 0.2], 0.4] } };
  },
  // ---- one hand up, without much enthusiasm
  vote(t, k) { return { reach: { R: [[-0.34, 0.36 + k * 0.1 + S(t * 2) * 0.01, 0.14], [-1, -0.6, 0], [-0.1, 1, 0.1], [0.2, 0, 1], 0.3] } }; },
  // ---- holding forth. k: the force of the latest jab.
  rant(t, k) { const a = S(t * 6) * 0.03; return { level: true, over: { spine: [0.08 + k * 0.14, -0.15 * k, 0], chest: [0.05, -0.1 * k, 0], head: [-0.05 - k * 0.08, 0, 0] },
    reach: { L: [[0.2 + k * 0.22, -0.2 + k * 0.3 + a, 0.3 + k * 0.2], [1, -1, 0], [0.2 + k * 0.5, 0.3, 1], [-0.6, 0.6, 0.2], 0.5 - k * 0.3], R: [[-0.2, -0.25 + k * 0.15 - a, 0.28], [-1, -1, 0], [0.2, 0.2, 1], [1, 0, 0], 1.0] } }; },
  // ---- arms spread to take in the view
  behold(t) { return { over: { chest: [-0.12, 0, 0], head: [-0.12, 0, 0] }, reach: both([[0.55, 0.05 + S(t * 1.5) * 0.03, 0.3], [0.5, -1, -0.2], [0.8, 0.2, 0.6], [0, 0.6, 0.8], 0.2]) }; },
  // ---- waving someone on over the shoulder
  beckon(t) { const a = S(t * 10); return { reach: { R: [[-0.3, 0.35 + a * 0.06, 0.25 + a * 0.1], [-1, -0.6, 0], [0, 1, -0.3 * a], [0, 0, -1], 0.4] } }; },
  // ---- holding something out at arm's length. k: how far.
  offer(t, k) { return { level: true, over: { spine: [0.1 + k * 0.15, 0, 0], chest: [0.05, 0.1, 0] }, reach: { R: [[-0.1, -0.08 + S(t * 3) * 0.008, lerp(0.3, 0.55, k)], [-1, -1, 0], [0.15, 0.15, 1], [0.6, 0.8, 0], 0.7] } }; },
  // ---- juggling
  juggle(t) { const a = S(t * 11); return { over: { head: [-0.25, 0, 0] }, reach: { L: [[0.2, -0.15 + a * 0.08, 0.32], [1, -1, 0], [-0.2, 0.2, 1], [0, 1, 0], 0.5], R: [[-0.2, -0.15 - a * 0.08, 0.32], [-1, -1, 0], [0.2, 0.2, 1], [0, 1, 0], 0.5] } }; },
  // ---- a bar held up in the right fist, jabbing as orders are given
  brandish(t) { const a = S(t * 7); return { level: true, over: { chest: [0, 0.12, 0] }, reach: { R: [[-0.26, -0.16 + a * 0.03, 0.36 + a * 0.04], [-0.8, -1, -0.3], [0.2, -0.35 + a * 0.2, 1], [1, 0, -0.2], 1.5] } }; },
  // ---- a bar carried low at the side
  tote(t) { return { level: true, reach: { R: [[-0.27, -0.42, 0.12], [-0.6, -0.3, -1], [0.05, -0.8, 0.6], [1, 0, 0], 1.3] } }; },
  // ---- bringing a bar down on something. k: 0 raised, 1 struck.
  smash(t, k) { return { level: true, over: { spine: [lerp(-0.1, 0.4, k), -0.2 * (1 - k), 0], chest: [lerp(-0.05, 0.15, k), 0, 0], head: [0.2, 0, 0] },
    reach: { R: [[lerp(-0.25, -0.08, k), lerp(0.45, -0.3, k), lerp(0.1, 0.5, k)], [-1, -0.6, 0], [0.1, lerp(0.8, -0.5, k), 0.8], [1, 0, 0], 1.5], L: [[0.25, -0.3, 0.3], [1, -1, 0], [-0.2, -0.3, 1], [0, -1, 0], 0.5] } }; },
  // ---- face in hands
  weep(t) { const a = S(t * 7) * 0.015; return { over: { spine: [0.25 + a, 0, 0], chest: [0.15 + a, 0, 0], head: [0.3, 0, 0] }, reach: both([[0.05, 0.2, 0.17], [0.4, -1, 0.3], [-0.2, 1, 0.1], [0, 0, -1], 0.3]) }; },
  // ---- curled away from someone, knees up. k: toward which side they turn away.
  away(t, k) { return { over: { spine: [0.1, k * 0.3, -k * 0.12], chest: [0.05, k * 0.2, 0], head: [0.1, k * 0.5, 0] }, reach: { L: [[-0.05, -0.12, 0.2], [1, -1, 0.2], [-1, 0.2, -0.2], [0, 0, -1], 0.6], R: [[0.06, -0.08, 0.22], [-1, -1, 0.2], [1, 0.2, -0.2], [0, 0, -1], 0.6] } }; },
  // ---- leaning in through a car window
  leanIn(t, k) { const a = S(t * 9) * 0.04 * k; return { level: true, over: { spine: [0.55, 0, 0], chest: [0.3, 0, 0], head: [-0.3, 0, 0] }, reach: { L: [[0.15, -0.35 + a, 0.5], [1, -0.3, 0], [-0.2, -0.5, 1], [0, -1, 0.3], 0.8], R: [[-0.15, -0.35 - a, 0.52], [-1, -0.3, 0], [0.2, -0.5, 1], [0, -1, 0.3], 0.8] } }; },
  // ---- reading something held low in both hands
  peruse(t) { return { level: true, over: { spine: [0.12, 0, 0], head: [0.35, 0, 0] }, reach: both([[0.08, -0.18, 0.32], [1, -1, 0], [-0.3, 0.3, 1], [-0.5, 0.8, -0.2], 0.6]) }; },
  // ---- turning something over in both hands at chest height
  weigh(t) { return { level: true, over: { spine: [0.15, 0, 0], head: [0.3, 0, 0] }, reach: both([[0.09, -0.02 + S(t * 2) * 0.005, 0.36], [1, -1, 0], [-0.3, 0.5, 1], [-0.5, 0.8, -0.2], 0.6]) }; },
  // ---- sprawled on the back, limbs flung out
  sprawl() { return { y: 0.13, lie: -H, full: { thighL: [-0.1, 0, 0.25], shinL: [0.3, 0, 0], thighR: [-0.5, 0, -0.2], shinR: [0.9, 0, 0], head: [0.1, 0.4, 0] }, reach: { L: [[0.6, 0.25, 0], [0.3, -1, 0], [1, 0.4, 0], [0, 0, 1], 0.4], R: [[-0.55, -0.15, 0.02], [-0.3, -1, 0], [-1, -0.3, 0], [0, 0, 1], 0.4] } }; },
  // ---- lying back with hands behind the head
  lounge(t, k, p) { return { y: 0.13, lie: -H, full: { thighL: [-0.6, 0, 0.1], shinL: [1.1, 0, 0], thighR: [-0.05, 0, -0.08], shinR: [0.1, 0, 0], head: [0.2, p.turn || 0, 0], chest: [0.08, 0, 0] }, reach: both([[0.1, 0.36, -0.08], [1, 0.3, 0.2], [-1, 0.2, -0.2], [0, 0, 1], 0.4]) }; },
};

// Lets everyone in the scene use `form`.
export function forms(g) {
  return g.gfx(kit => {
    const { THREE } = kit, hooked = new Map(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
    const hook = (f, id) => {
      const base = f.update.bind(f), reach = f.reach.bind(f), st = { name: null, def: null, mode: null, lie: 0, roll: 0 };
      f.reach = (r, w) => {
        if (!st.mode || r !== f.reachOver && r !== st.def?.reach) return reach(r, w);
        q.identity(); c.set(f.rp[0] * f.hip, f.rp[1] * f.hip, f.rp[2] * f.hip);
        for (let b = 0; b <= 3; b++) { if (b) c.add(v.copy(f.bones[b].position).applyQuaternion(q)); q.multiply(qb.fromArray(f.pose, b * 4)); }
        qi.copy(q).invert(); const k = f.hip / 0.92, out = {};
        const rot = a => v.set(a[0], a[1], a[2]).applyQuaternion(qi).toArray();
        for (const s in r) { const [to, pole, hand, palm, curl] = r[s]; out[s] = [rot(st.mode === 'body' ? [(to[0] - c.x) / k, (to[1] - c.y) / k, (to[2] - c.z) / k] : to), rot(pole), rot(hand), rot(palm), curl]; }
        return reach(out, w);
      };
      f.update = dt => {
        const p = g.cast[id], name = p?.form || null, F = name && FORMS[name];
        if (F) {
          const sp = g.speaking, talk = !!sp && sp.by === p;
          let turn = p.formTurn || 0;
          if (f.look && p.formTurn === undefined) { const v = f.root.worldToLocal(f.look.clone()); turn = Math.max(-0.9, Math.min(0.9, Math.atan2(v.x, Math.max(0.2, v.z)))); }
          st.turn = (st.turn ?? turn) + (turn - (st.turn ?? turn)) * Math.min(1, dt * 5);
          // a point on someone else's body, offset in their frame and given in ours
          const other = p.formOn && kit.figure(p.formOn.id || p.formOn);
          const on = other?.bonePos ? (bone, [x, y, z] = [0, 0, 0]) => { other.bonePos(bone, w); const a = other.root.rotation.y, ca = Math.cos(a), sa = Math.sin(a); w.x += x * ca + z * sa; w.y += y; w.z += z * ca - x * sa; f.root.updateMatrixWorld(); return f.body.worldToLocal(w).toArray(); } : null;
          const head = f.body.worldToLocal(f.bonePos('head', w)).toArray();
          const d = F(f.time, p.formK || 0, { talk, turn: st.turn, still: p.formStill, on, head, t: g.time });
          st.mode = d.body ? 'body' : d.level ? 'level' : null;
          if (d.full) {
            if (st.name !== name || f.def !== st.def) { f.snapshot(st.name === null && f.fade >= 1 && f.time > 0 && !st.fresh ? 0.25 : 0); st.def = { base: 'idle' }; }
            Object.assign(st.def, { full: d.full, reach: d.reach, y: d.y, lie: d.lie || 0, roll: d.roll || 0 });
            f.def = st.def; f.loco = false; st.name = name; f.overOn = false;
          } else {
            if (st.def) release(f, st);
            if (st.name && st.name !== name && f.overW > 0.5) f.snapshot(0.2);
            f.overlay = d.over || null; f.reachOver = d.reach || null; f.overClip = null; f.overOn = true; if (st.fresh || !dt) f.overW = 1; f.overName = 'form'; st.name = name;
          }
        } else if (st.name) release(f, st, p);
        const lie = st.def?.lie || 0, roll = st.def?.roll || 0;
        if (lie) { f.look = null; f.lookW = 0; }
        base(dt);
        if (lie || st.lie) {
          const u = f.fade < 1 ? Math.min(1, dt * 10) : 1; st.lie = lerp(st.lie, lie, u); st.roll = lerp(st.roll, roll, u);
          if (!lie && Math.abs(st.lie) < 0.01) st.lie = st.roll = 0;
          if (st.lie) f.bones[0].quaternion.premultiply(q.setFromEuler(e.set(st.lie, st.roll, 0, 'XYZ')));
        }
      };
      hooked.set(f, st);
    };
    const release = (f, st, p) => {
      if (st.def) { if (f.def === st.def) { const n = f.name; f.name = ''; if (n === 'move') f.move(0.25); else f.play(n, 0.25); } st.def = null; }
      else if (f.overName === 'form') f.setOverlay(p?.overlay || null);
      st.name = null; st.mode = null;
    };
    return {
      update() { for (const id in g.cast) { const p = g.cast[id]; if (!p.form || p.animal) continue; const f = kit.figure(id); if (f && f.bones && !hooked.has(f)) { hook(f, id); hooked.get(f).fresh = true; f.update(0.016); hooked.get(f).fresh = false; f.root.updateMatrixWorld(true); } } },
      dispose() { hooked.clear(); },
    };
  });
}
