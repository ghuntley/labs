// Passing reactions of face and body, asked for with p.react(name, k) or arising by themselves in conversation.
// Angles in radians: pitch +down, yaw +left, roll +toward the right shoulder, lean +forward, lift raises the shoulders.

const S = Math.sin, sat = v => (v < 0 ? 0 : v > 1 ? 1 : v), sm = v => { v = sat(v); return v * v * (3 - 2 * v); };
// rises over `a`, holds, falls over the last `z` of the span
const env = (u, a = 0.2, z = 0.35) => sm(u / a) * sm((1 - u) / z);

// [seconds, (u 0..1, t seconds, side ±1, o) => void]
export const REACTS = {
  nod: [1.0, (u, t, s, o) => { const e = env(u, 0.1, 0.4); o.pitch += (0.5 - 0.5 * Math.cos(u * Math.PI * 4)) * 0.2 * e; o.face.browInnerUp = 0.15 * e; o.face.eyeBlink = 0.1 * e; }],
  shake: [1.2, (u, t, s, o) => { const e = env(u, 0.12, 0.4); o.yaw += S(u * Math.PI * 5) * 0.24 * e * s; o.pitch += 0.05 * e; o.face.browDown = 0.25 * e; o.face.mouthPress = 0.35 * e; o.face.eyeBlink = 0.12 * e; }],
  shrug: [1.3, (u, t, s, o) => { const e = env(u, 0.25, 0.45); o.lift += e; o.roll += 0.1 * e * s; o.pitch += 0.04 * e; o.arms = 'shrug'; o.armK = e;
    Object.assign(o.face, { browInnerUp: 0.5 * e, browOuterUp: 0.5 * e, mouthFrown: 0.35 * e, mouthShrugLower: 0.6 * e, mouthPress: 0.3 * e }); }],
  laugh: [1.8, (u, t, s, o) => { const e = env(u, 0.12, 0.45), b = Math.abs(S(t * 15)); o.pitch += (-0.14 + b * 0.05) * e; o.lean -= (0.06 - b * 0.03) * e; o.lift += b * 0.35 * e;
    Object.assign(o.face, { mouthSmile: e, cheekSquint: 0.8 * e, eyeSquint: 0.6 * e, eyeBlink: 0.25 * e, jawOpen: (0.12 + 0.14 * b) * e, mouthUpperUp: 0.4 * e, mouthLowerDown: 0.3 * e, browInnerUp: 0.2 * e }); }],
  sigh: [2.0, (u, t, s, o) => { const up = env(u / 0.4, 0.7, 0.3), dn = env((u - 0.3) / 0.7, 0.3, 0.5); o.lift += 0.6 * up; o.pitch += -0.06 * up + 0.14 * dn; o.lean += 0.07 * dn; o.gazeY += 0.1 * dn;
    Object.assign(o.face, { eyeBlink: 0.35 * dn, browInnerUp: 0.35 * dn, mouthFunnel: 0.35 * dn, jawOpen: 0.08 * dn, mouthFrown: 0.2 * dn }); }],
  gasp: [1.3, (u, t, s, o) => { const e = env(u, 0.08, 0.5); o.pitch -= 0.1 * e; o.lean -= 0.07 * e; o.lift += 0.5 * e;
    Object.assign(o.face, { eyeWide: 0.9 * e, browInnerUp: 0.7 * e, browOuterUp: 0.7 * e, jawOpen: 0.3 * e, mouthFunnel: 0.4 * e }); }],
  wince: [1.1, (u, t, s, o) => { const e = env(u, 0.1, 0.5); o.pitch += 0.08 * e; o.yaw -= 0.15 * e * s; o.roll += 0.1 * e * s; o.lift += 0.6 * e; o.lean -= 0.04 * e;
    Object.assign(o.face, { eyeSquint: e, eyeBlink: 0.55 * e, browDown: 0.7 * e, noseSneer: 0.5 * e, cheekSquint: 0.6 * e, mouthStretch: 0.6 * e, mouthUpperUp: 0.4 * e, mouthLowerDown: 0.4 * e, mouthFrown: 0.3 * e }); }],
  startle: [1.2, (u, t, s, o) => { const e = env(u, 0.06, 0.6); o.lean -= 0.14 * e; o.pitch -= 0.08 * e; o.lift += 0.8 * e; o.arms = 'guard'; o.armK = e * 0.7;
    Object.assign(o.face, { eyeWide: e, browInnerUp: 0.8 * e, browOuterUp: 0.8 * e, jawOpen: 0.2 * e, mouthStretch: 0.5 * e }); o.blink = u < 0.08; }],
  scoff: [1.3, (u, t, s, o) => { const e = env(u, 0.15, 0.5), j = Math.exp(-t * 8); o.pitch -= 0.1 * e; o.yaw += (0.18 * e + 0.08 * j) * s; o.lift += 0.3 * j; o.gazeX += 0.12 * e * s;
    Object.assign(o.face, { mouthSmileL: 0.5 * e, mouthDimpleL: 0.5 * e, noseSneerL: 0.45 * e, browOuterUpR: 0.5 * e, browDownL: 0.3 * e, eyeBlink: 0.15 * e, mouthPressR: 0.3 * e }); }],
  eyeroll: [1.5, (u, t, s, o) => { const e = env(u, 0.2, 0.35), a = sm((u - 0.15) / 0.55) * Math.PI; o.gazeX += Math.cos(a) * 0.2 * e * s; o.gazeY -= S(a) * 0.22 * e; o.pitch -= 0.08 * e; o.roll += Math.cos(a) * 0.06 * e * s;
    Object.assign(o.face, { browOuterUp: 0.4 * e, browInnerUp: 0.3 * e, mouthPress: 0.4 * e, mouthFrown: 0.25 * e, eyeBlink: 0.1 * e }); }],
  think: [2.4, (u, t, s, o) => { const e = env(u, 0.2, 0.3); o.gazeX += 0.18 * e * s; o.gazeY -= 0.14 * e; o.yaw += 0.15 * e * s; o.pitch -= 0.06 * e; o.roll -= 0.08 * e * s;
    Object.assign(o.face, { browDownL: 0.45 * e, browOuterUpR: 0.4 * e, eyeSquintL: 0.35 * e, mouthLeft: 0.25 * e, mouthPress: 0.35 * e, mouthPucker: 0.15 * e }); }],
  glance: [1.3, (u, t, s, o) => { const e = env(u, 0.12, 0.3), h = env((u - 0.08) / 0.92, 0.25, 0.35); o.gazeX += 0.25 * e * s; o.yaw += 0.4 * h * s; o.face.browOuterUp = 0.25 * e; }],
  recoil: [1.4, (u, t, s, o) => { const e = env(u, 0.1, 0.55); o.lean -= 0.24 * e; o.pitch += 0.1 * e; o.yaw -= 0.15 * e * s; o.lift += 0.5 * e; o.arms = 'guard'; o.armK = e;
    Object.assign(o.face, { eyeWide: 0.7 * e, browInnerUp: 0.6 * e, browDown: 0.3 * e, noseSneer: 0.3 * e, mouthStretch: 0.45 * e, mouthFrown: 0.4 * e }); }],
  wink: [0.8, (u, t, s, o) => { const e = env(u, 0.2, 0.35), k = s > 0 ? 'L' : 'R', q = s > 0 ? 'R' : 'L'; o.roll += 0.07 * e * -s; o.pitch += 0.05 * e;
    Object.assign(o.face, { ['eyeBlink' + k]: e, ['cheekSquint' + k]: 0.8 * e, ['mouthSmile' + k]: 0.6 * e, ['browDown' + k]: 0.4 * e, ['browOuterUp' + q]: 0.4 * e, ['mouthSmile' + q]: 0.25 * e }); o.wink = e; }],
  brow: [0.9, (u, t, s, o) => { const e = env(u, 0.2, 0.5); o.pitch -= 0.03 * e; Object.assign(o.face, { browOuterUp: 0.6 * e, browInnerUp: 0.4 * e, eyeWide: 0.25 * e }); }],
  smile: [1.6, (u, t, s, o) => { const e = env(u, 0.3, 0.5); Object.assign(o.face, { mouthSmile: 0.55 * e, cheekSquint: 0.4 * e, eyeSquint: 0.2 * e }); }],
  frown: [1.6, (u, t, s, o) => { const e = env(u, 0.25, 0.5); o.pitch += 0.04 * e; Object.assign(o.face, { browDown: 0.5 * e, eyeSquint: 0.3 * e, mouthPress: 0.4 * e, mouthFrown: 0.3 * e }); }],
  tilt: [1.8, (u, t, s, o) => { const e = env(u, 0.25, 0.4); o.roll += 0.14 * e * s; o.face.browInnerUp = 0.25 * e; }],
};

export const reactState = () => ({ list: [], seen: 0, pitch: 0, yaw: 0, roll: 0, lean: 0, lift: 0, gazeX: 0, gazeY: 0, arms: null, armK: 0, blink: false, wink: 0, face: {} });

export function react(R, name, k = 1, side = 1, delay = 0, auto = false) {
  if (!REACTS[name]) return false;
  R.list = R.list.filter(r => r.name !== name);
  R.list.push({ name, k, side, t: -delay, auto });
  if (R.list.length > 4) R.list.shift();
  return true;
}

const KEYS = ['pitch', 'yaw', 'roll', 'lean', 'lift', 'gazeX', 'gazeY'];
const one = { face: {} };
export function stepReacts(R, dt) {
  for (const k of KEYS) R[k] = 0;
  R.arms = null; R.armK = 0; R.blink = false; R.wink = 0; R.winking = false; R.face = {};
  if (!R.list.length) return R;
  R.list = R.list.filter(r => (r.t += dt) < REACTS[r.name][0]);
  for (const r of R.list) {
    if (r.t < 0) continue;
    for (const k of KEYS) one[k] = 0;
    one.arms = null; one.armK = 0; one.blink = false; one.wink = 0; one.face = {};
    const [dur, fn] = REACTS[r.name]; fn(r.t / dur, r.t, r.side, one);
    for (const k of KEYS) R[k] += one[k] * r.k;
    for (const n in one.face) R.face[n] = Math.min(1, (R.face[n] || 0) + one.face[n] * r.k);
    if (one.arms && !r.auto && one.armK * r.k > R.armK) { R.arms = one.arms; R.armK = Math.min(1, one.armK * r.k); }
    R.blink ||= one.blink; R.wink = Math.max(R.wink, one.wink * r.k); if (r.name === 'wink') R.winking = true;
  }
  return R;
}
