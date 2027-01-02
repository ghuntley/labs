// Standing about, talking and doing things.
import { pose, clip, PALM_UP, PALM_DOWN, CUP, FIST, POINT, STOP, clamp, ss, env, wave, mix3, n1, breathe } from './lib.js';
import { carry } from './sip.js';
import { phoneHold, heldAs, holding, put, grasp, cupHold, pageHold, readHold, before, dirOf, add, norm } from './holding.js';
import { bowlHold, bowlReady } from './bowl.js';

for (const n of ['idle', 'idle2', 'look', 'arms', 'listen', 'think', 'nervous', 'sad', 'angry', 'proud', 'rail', 'talk', 'talk2', 'talkAngry', 'talkSad', 'talkNervous', 'work', 'table', 'push']) clip(n);
clip('laugh', 'laugh', { fn: P => P.emote('laugh', 0.9).look(0.4) });
clip('hold', 'hold', { mask: 'arms' });
clip('air', 'air', { air: true, fn: P => P.look(0) });

const M = (name, fn, o = {}) => pose(name, { fn, ...o });
const side = i => (i ? -1 : 1);

// ------------------------------------------------------------ attitudes
M('slouch', (P, t, p, A) => { P.keepFeet(); P.shift(0.03, -0.03, 0.03); P.turn('hips', -0.08, 0, 0.05); P.spine(0.25, 0, -0.06); P.head(-0.12, 0, 0.08); P.shoulders(-0.04, 0.15); P.putFeet(0.03); });
export const onHips = (P, k = 1) => { for (let i = 0; i < 2; i++) P.reachTo(i, P.on('hips', side(i) * (P.m.belly.w + 0.03), 0.1, 0.02), { f: [-0.3, -0.7, 0.6], p: [-1, 0, 0], e: [1, 0.1, -0.4], g: 'relaxed', w: k }); };
M('hips', P => { P.spine(-0.05); onHips(P); });
export const clasp = (P, k = 1) => { for (let i = 0; i < 2; i++) P.hand(i, P.belly(side(i) * 0.03, -0.1 + i * 0.02, 0.08 + i * 0.02), { f: [-side(i), -0.5, 0.3], p: [0, 0, -1], e: [side(i), -0.6, -0.3], g: 'loose', w: k }); };
M('clasped', P => clasp(P));
M('pockets', P => { for (let i = 0; i < 2; i++) P.reachTo(i, P.on('hips', side(i) * (P.m.pelvis.w - 0.01), -0.02, 0.06), { f: [-0.3, -1, 0.2], p: [-1, 0, -0.3], e: [0.8, 0, -0.6], g: 'flat' }); });
M('lean', (P, t) => { P.keepFeet(); P.shift(0, -0.04, -0.1); P.spine(0.75); P.head(-0.5); P.putFeet(); P.arms([0.2, -0.3, 0.4], { ...PALM_DOWN }); });
M('bow', (P, t) => { P.spine(0.55); P.head(0.3); P.arm(1, [0.0, -0.15, 0.2], { f: [-1, 0, 0], p: [0, 0, -1], g: 'flat' }); P.look(0.2); });
M('belly', (P, t) => {
  const r = t * 3;
  P.hand(0, P.belly(0.08 + Math.cos(r) * 0.03, 0.05 + Math.sin(r) * 0.03, 0.04), { f: [-1, -0.2, 0.2], p: [0, 0, -1], e: [1, -0.6, -0.3], g: 'flat' });
  P.hand(1, P.belly(-0.08, -0.06, 0.04), { f: [1, 0.1, 0.2], p: [0, 0, -1], e: [-1, -0.6, -0.3], g: 'flat' });
});
M('handsUp', (P, t) => { P.shoulders(0.12); P.arms([0.32, 0.25 + wave(t, 3) * 0.005, 0.08], { f: [0.1, 1, 0], p: [0, 0, 1], e: [1, -0.6, 0], g: 'splay' }); P.emote('fear', 0.6); });
M('guard', P => { P.keepFeet(); P.shift(0, -0.02, 0); P.spine(-0.05); P.putFeet(0.1); clasp(P); P.emote('focus', 0.5); }, { face: ['focus', 0.5] });
M('menace', (P, t, p, A) => { P.spine(0.15); P.head(-0.05); P.shoulders(0.1, 0.1); for (let i = 0; i < 2; i++) { P.hang(i, 0.12, 0.1); P.fingers(i, 'fist'); } P.emote('angry', 0.7); }, { clip: 'angry', face: ['angry', 0.7] });
M('cower', (P, t) => {
  const sh = Math.sin(t * 40) * 0.004;
  P.keepFeet(); P.shift(sh, -0.12, -0.05); P.spine(0.45, 0.3); P.head(0.3, 0.4); P.shoulders(0.2, 0.2); P.putFeet();
  P.touch(0, 'brow', [0.06, 0.02, 0.1], { f: [-1, 0.3, 0], p: [0, 0, 1], e: [0.6, -1, 0.3], g: 'splay' });
  P.touch(1, 'brow', [0.08, -0.06, 0.14], { f: [-0.8, 0.6, 0], p: [0, 0, 1], e: [0.6, -1, 0.3], g: 'splay' });
  P.emote('fear', 1).look(0);
});
M('clutch', (P, t) => { P.spine(0.25); P.head(0.1); P.shoulders(0.1, 0.15); P.arm(1, [-0.06, -0.12, 0.17], { f: [-1, 0.3, 0], p: [0, 0, -1], e: [1, -0.6, 0], g: 'claw' }); P.arm(0, [0.15, -0.35, 0.2], { ...FIST }); P.emote('pain', 0.9); });

// ------------------------------------------------------------ talking
M('rant', (P, t, p, A) => {
  const b = Math.abs(Math.sin(t * 4.5)), c = Math.floor(t / 1.4) % 3;
  P.spine(0.12 + 0.06 * b, n1(t * 0.8, 3) * 0.25); P.shoulders(0.08); P.head(-0.1 + 0.1 * b, n1(t * 1.2, 5) * 0.2);
  if (c === 0) { P.arm(1, [0.2, 0.05 + b * 0.15, 0.42], { ...POINT, f: [0, 0.4, 1] }); P.arm(0, [0.25, -0.15 + b * 0.08, 0.3], { ...FIST, f: [0, 0.5, 1] }); }
  else if (c === 1) P.arms([0.3 + b * 0.08, 0.1 + b * 0.15, 0.3], { f: [0.3, 1, 0.3], p: [-0.5, 0, 1], g: 'splay' });
  else { P.arm(1, [0.12, -0.05 - b * 0.12, 0.4], { f: [0, 0.2, 1], p: [-1, 0, 0], g: 'knife' }); P.arm(0, [0.15, -0.12, 0.36], { ...PALM_UP, g: 'flat' }); }
  P.emote('rage', 0.5);
}, { clip: 'rant', face: ['rage', 0.5] });
M('conduct', (P, t) => {
  const ph = t * 1.6, u = ph % 1, n = Math.floor(ph) % 4, d = Math.sin(u * Math.PI);
  const pts = [[0.1, -0.25], [0.0, -0.15], [0.4, -0.15], [0.2, 0.15]], a = pts[n], b = pts[(n + 1) % 4], q = mix3([a[0], a[1], 0], [b[0], b[1], 0], ss(0, 1, u));
  P.spine(-0.05 + 0.08 * d, 0, (q[0] - 0.2) * 0.3); P.head(-0.1 + 0.1 * d, 0, wave(t, 0.4) * 0.1);
  P.arm(1, [q[0] + 0.05, q[1] + 0.1 - d * 0.08, 0.42], { f: [0, 0.5, 1], p: [0, -1, 0.3], e: [1, -0.5, 0], g: 'pinch' });
  P.arm(0, [0.3, -0.05 + wave(t, 0.8) * 0.12, 0.38], { f: [-0.3, 0.3, 1], p: [0, 1, 0], e: [1, -0.5, 0], g: 'open' });
  P.emote('awe', 0.5);
});
M('whisper', (P, t, p, A) => { P.spine(0.15, 0.15, -0.08); P.head(0.05, 0.3); P.touch(1, 'mouth', [0.05, 0, 0.06], { f: [0, 1, 0.3], p: [-1, 0, 0], g: 'flat' }); }, { mask: 'sideR' });
M('plead', (P, t) => {
  const b = Math.abs(Math.sin(t * 3.5));
  P.keepFeet(); P.shift(0, -0.05 - 0.02 * b, 0); P.spine(0.2 + 0.05 * b); P.head(-0.15); P.shoulders(0.12, 0.1); P.putFeet();
  for (let i = 0; i < 2; i++) P.arm(i, [0.025, -0.12 - b * 0.06, 0.32], { f: [0, 0.8, 0.6], p: [-1, 0, 0], e: [0.8, -1, 0], g: 'flat' });
  P.emote('sad', 0.7);
});

// ------------------------------------------------------------ hands at work
M('phone', (P, t, p, A) => { P.head(0, 0, 0.1); phoneHold(P, A); }, { clip: 'talk', mask: 'sideR', owns: ['phone'] });
M('reach', (P, t) => { P.spine(0.12); P.arm(1, [0.15, -0.1, 0.55], { f: [0, 0, 1], p: [-0.5, -1, 0], g: 'open' }); }, { mask: 'sideR' });
M('carry', (P, t) => { P.spine(-0.08); P.arms([0.2, -0.3, 0.35], { f: [0, 0, 1], p: [-1, 0.4, 0], g: 'cup' }); }, { mask: 'arms' });
M('pour', (P, t, p, A) => {
  P.head(0.35); P.spine(0.08);
  // the bottle tips past level over the glass in the other hand
  const h = heldAs(A, 'cup'), glass = before(P, 0.02, -0.3, 0.36), tip = 2.05 + wave(t, 0.6) * 0.08;
  const up = dirOf(P, Math.sin(tip), Math.cos(tip), 0.15), spout = add(glass, [0, 0.16, 0]);
  grasp(P, h, add(spout, norm(up), -Math.max(0.08, h.top)), up, dirOf(P, 0.2, 0, 1), { e: dirOf(P, -1, 0.1, -0.2) });
  P.reachTo(0, add(glass, dirOf(P, 0.03, 0, 0)), { ...CUP, f: [-0.5, 0, 1], p: [-1, 0, -0.5] }); P.look(0.2);
}, { owns: ['cup'] });
M('hands', (P, t, p, A) => {
  P.head(0.3);
  if (holding(A, 'sheet', 'small')) readHold(P, A, holding(A, 'small') ? -0.05 : 0, -0.22, 0.36);
  else P.arms([0.1, -0.25, 0.32], { f: [-0.4, 0.5, 0.8], p: [-1, 0.4, -0.2], g: 'pinch' });
  P.look(0.3);
}, { owns: ['sheet', 'small'] });
M('read', (P, t, p, A) => {
  P.spine(0.06); P.head(0.38, wave(t, 0.35) * 0.06); breathe(P, t, 0.6);
  readHold(P, A, -0.02, -0.17 + wave(t, 0.25) * 0.006, 0.36); P.look(0.1);
}, { owns: ['sheet', 'small'] });
M('inspect', (P, t, p, A) => {
  const a = wave(t, 0.4); P.head(0.2, a * 0.1, a * 0.15);
  if (holding(A, 'sheet', 'small')) {
    const at = before(P, -0.03, -0.1 + a * 0.02, 0.4);
    pageHold(P, A, at, dirOf(P, a * 0.35, 0.35, -1), { up: dirOf(P, a * 0.12, 1, 0.3) });
  } else P.arms([0.07, -0.08 + a * 0.03, 0.3], { f: [-0.3, 0.7, 0.6], p: [-1, 0.2, -0.3], g: 'pinch' });
  P.emote('squint', 0.6).look(0);
}, { owns: ['sheet', 'small'] });
/** Holds out whatever is in the right hand. Returns false when there is nothing to present. */
export function present(P, A, at, w = 1) {
  if (holding(A, 'cup')) cupHold(P, A, at, { w, e: dirOf(P, -0.7, -1, -0.2) });
  else if (holding(A, 'sheet', 'small')) {
    const h = A.held;
    if (h.fwd[1] > -0.5) grasp(P, h, at, [0, 1, 0], dirOf(P, 0.4, 0, 1), { w });
    else pageHold(P, A, at, dirOf(P, 0.25, 0.35, 1), { w, both: false, e: dirOf(P, -0.8, -1, -0.2) });
  } else if (holding(A, 'food')) put(P, A.held, at, [0, 1, 0], dirOf(P, 0.2, 0, 1), { w });
  else return false;
  return true;
}
M('offer', (P, t, p, A) => { P.spine(0.06); if (!present(P, A, before(P, -0.12, -0.16, 0.48))) P.arm(1, [0.14, -0.18, 0.45], { f: [-0.1, 0.1, 1], p: [-0.4, 1, 0], g: 'open' }); }, { mask: 'sideR', owns: ['cup', 'sheet', 'small', 'food'] });
M('raise', (P, t, p, A) => {
  if (holding(A, 'cup')) cupHold(P, A, before(P, -0.3, 0.36 + wave(t, 1.5) * 0.01, 0.16), { up: dirOf(P, 0.1, 1, -0.15), f: dirOf(P, 0.5, 0, 1), e: dirOf(P, -1, -0.6, 0) });
  else if (holding(A, 'sheet', 'small') && A.held.fwd[1] < -0.5) pageHold(P, A, before(P, -0.3, 0.4, 0.2), dirOf(P, 0.2, 0, 1), { both: false, e: dirOf(P, -1, -0.6, 0) });
  else P.arm(1, [0.28, 0.4, 0.2], { f: [0, 1, 0.1], p: [0, 0, 1], e: [1, -0.5, 0], g: 'open' });
}, { mask: 'sideR', owns: ['cup', 'sheet', 'small'] });
M('shoo', (P, t) => { const b = Math.abs(Math.sin(t * 8)); P.spine(0.1); P.arms([0.35 + b * 0.1, -0.05 + b * 0.1, 0.35 + b * 0.1], { f: [0.5, 0.6, 0.6], p: [0, -0.3, 1], g: 'splay' }); });
M('embrace', (P, t) => {
  const s = wave(t, 0.4); P.spine(0.06, 0, s * 0.04); P.head(0.1, 0.5, 0.1); P.shoulders(0.05, 0.2);
  P.arm(0, [-0.1, 0.0, 0.45], { f: [-1, 0, -0.3], p: [0, 0, -1], e: [1, -0.2, 0.3], g: 'flat' });
  P.arm(1, [-0.1, -0.15, 0.45], { f: [-1, 0.1, -0.3], p: [0, 0, -1], e: [1, -0.5, 0.3], g: 'flat' });
  P.look(0);
});
M('aim', (P, t, p, A) => {
  P.spine(0.05, 0.1); P.head(0.05, -0.1);
  if (holding(A, 'gun')) {
    const at = before(P, -0.02, 0.06, 0.52); put(P, A.held, at, [0, 1, 0], dirOf(P, 0, 0, 1), { e: dirOf(P, -0.7, -1, 0) });
    P.reachTo(0, add(at, dirOf(P, 0.025, -0.025, 0.0)), { f: [-0.5, 0.1, 1], p: [-1, 0.3, 0], e: [0.7, -1, 0], g: 'grip' });
  } else {
    P.arm(1, [0.02, 0.05, 0.55], { f: [0, 0, 1], p: [-1, 0, 0], e: [0.7, -1, 0], g: 'trigger' });
    P.arm(0, [-0.0, 0.02, 0.53], { f: [-0.5, 0.1, 1], p: [-1, 0.2, 0], e: [0.7, -1, 0], g: 'grip' });
  }
  P.emote('focus', 0.7).look(0);
});
M('stir', (P, t) => { const a = t * 7; P.head(0.35); P.spine(0.1); P.reachTo(1, [-0.1 + Math.cos(a) * 0.06, 1.05, 0.42 + Math.sin(a) * 0.06], { f: [-0.3, -0.6, 0.8], p: [-1, 0, 0], g: 'grip' }); P.reachTo(0, [0.15, 0.98, 0.42], { ...CUP, g: 'grip' }); P.look(0.2); });
M('polish', (P, t) => { const a = t * 9; P.head(0.35); P.arm(0, [0.0, -0.28, 0.3], { f: [-0.6, 0, 0.8], p: [0, 1, 0], g: 'cup' }); P.arm(1, [0.02 + Math.cos(a) * 0.05, -0.16 + Math.sin(a) * 0.03, 0.3 + Math.sin(a) * 0.04], { f: [-0.6, -0.2, 0.8], p: [0, -1, 0], g: 'flat' }); P.look(0.2); });
M('windUp', (P, t, p, A) => { P.spine(-0.1, -0.5); P.head(0, 0.45);
  if (holding(A, 'club')) put(P, A.held, P.C(-0.3, 0.3, -0.02), [-0.3, 0.8, -0.6], [0.2, 0.6, 0.8], { e: [-1, -0.3, 0] });
  else if (holding(A, 'cup')) cupHold(P, A, P.C(-0.32, 0.3, -0.02), { up: [0, 1, -0.4], e: [-1, -0.4, 0] });
  else P.arm(1, [0.35, 0.3, -0.05], { f: [0, 1, -0.3], p: [-0.2, 0.2, 1], e: [1, -0.2, -0.2], g: 'grip' });
  P.arm(0, [0.2, -0.05, 0.4], { ...PALM_DOWN, g: 'open' }); }, { owns: ['club', 'cup'] });
M('feel', (P, t) => { P.spine(0.3); P.head(0.3); P.arm(1, [0.1 + wave(t, 0.5) * 0.08, -0.35, 0.5], { ...PALM_DOWN, g: 'open' }); P.look(0.2); }, { mask: 'sideR' });
// both hands under something small held out in front, its underside near (0, 1.2, 0.38)
M('cradle', (P, t) => {
  const s = wave(t, 0.35); P.spine(0, s * 0.03, s * 0.02); P.head(0.3);
  const y = 1.19 + wave(t, 0.5) * 0.006, z = 0.38;
  P.reachTo(0, [0.07, y, z + 0.02], { f: [-0.6, 0.15, 1], p: [-0.4, 1, 0], e: [0.6, -1, -0.2], g: 'cup' });
  P.reachTo(1, [-0.07, y, z - 0.02], { f: [-0.6, 0.15, 1], p: [-0.4, 1, 0], e: [0.6, -1, -0.2], g: 'cup' });
  P.look(0.3);
});
M('grab', (P, t) => { P.spine(0.15); P.arms([0.14, -0.05, 0.5], { f: [-0.2, 0.2, 1], p: [-1, 0, 0], g: 'claw' }); P.emote('angry', 0.5); });
M('grapple', (P, t, p, A) => {
  const a = n1(t * 1.5, A.seed), b = n1(t * 1.2, A.seed + 3);
  P.keepFeet(); P.shift(a * 0.08, -0.1, b * 0.06); P.spine(0.35, a * 0.4, b * 0.15); P.head(-0.2, -a * 0.3); P.putFeet(0.1);
  P.arm(0, [0.15 + a * 0.1, 0.0 + b * 0.1, 0.45], { f: [-0.3, 0.3, 1], p: [-1, 0, 0], g: 'grip' });
  P.arm(1, [0.15 - b * 0.1, -0.1 + a * 0.1, 0.45], { f: [-0.3, 0.3, 1], p: [-1, 0, 0], g: 'grip' });
  P.emote('effort', 0.9).look(0);
});
M('karate', (P, t) => {
  const b = wave(t, 1.2);
  P.clear(); P.hip(0, P.hip0 - 0.14 + b * 0.015, 0); P.tilt(0.05, -0.6); P.spine(0.1, 0.2); P.head(0, 0.4);
  P.foot(0, 0.15, P.ankle, 0.35, { yaw: 0.1 }); P.foot(1, -0.25, P.ankle, -0.3, { yaw: 0.9, knee: [0.8, 0, 0.6] });
  const c = P.at('upperChest');
  P.reachTo(0, [c[0] + 0.05, c[1] + 0.1 + b * 0.03, c[2] + 0.5], { f: [0, 0.6, 1], p: [-1, 0, 0.3], e: [0.5, -1, 0], g: 'knife' });
  P.reachTo(1, [c[0] - 0.25, c[1] + 0.3 - b * 0.03, c[2] + 0.05], { f: [0, 0.8, 0.6], p: [-0.5, 0, 1], e: [1, -0.3, -0.5], g: 'knife' });
  P.emote('angry', 0.7);
}, { clip: null, full: true });
M('flail', (P, t, p, A) => {
  P.spine(n1(t * 3, 1) * 0.2, n1(t * 2.5, 2) * 0.4, n1(t * 2, 3) * 0.2); P.head(n1(t * 3, 4) * 0.3, n1(t * 3, 5) * 0.4);
  for (let i = 0; i < 2; i++) { const a = t * 9 + i * 2; P.arm(i, [0.4 + Math.cos(a) * 0.1, 0.15 + Math.sin(a) * 0.25, 0.2 + Math.cos(a * 0.7) * 0.2], { f: [0.5, 1, 0.3], p: [0, 0, 1], g: 'splay' }); }
  P.emote('gasp', 0.9).look(0);
});
M('type', (P, t) => { P.head(0.2); P.spine(0.1); for (let i = 0; i < 2; i++) P.arm(i, [0.1 + n1(t * 3, i) * 0.04, -0.35 + Math.abs(Math.sin(t * 17 + i * 2)) * 0.015, 0.38], { ...PALM_DOWN, g: 'type' }); P.look(0.3); });
M('cook', (P, t) => { const a = Math.max(0, Math.sin(t * 5)); P.head(0.3); P.spine(0.1); P.reachTo(0, [0.12, 1.0, 0.4 + a * 0.06], { ...CUP, g: 'grip' }); P.reachTo(1, [-0.08 + wave(t, 0.8) * 0.05, 1.08, 0.45], { f: [-0.4, -0.5, 1], p: [-1, -0.5, 0], g: 'grip' }); P.look(0.2); });
M('hammer', (P, t, p, A) => { const u = (t * 1.8) % 1, k = u < 0.7 ? ss(0, 0.7, u) : 1 - ss(0.7, 0.85, u), a = k * 1.3; P.head(0.15); put(P, heldAs(A, 'club'), before(P, -0.06, -0.22 + k * 0.14, 0.3 - k * 0.05), dirOf(P, 0.2, Math.sin(a), Math.cos(a)), dirOf(P, 0, -Math.cos(a), Math.sin(a)), { e: dirOf(P, -1, -0.6, -0.2) }); P.arm(0, [0.0, -0.12, 0.5], { f: [-0.5, 0, 1], p: [-1, 0, 0], g: 'pinch' }); P.look(0.2); });
M('write', (P, t, p, A) => {
  P.head(0.4); P.spine(0.12);
  const pad = before(P, 0.03, -0.3, 0.34), h = heldAs(A, 'pen'), up = norm(dirOf(P, 0.45, -1, 0.35));
  P.reachTo(0, add(pad, [0, -0.02, 0]), { ...PALM_UP, f: [-0.5, 0.2, 1], g: 'flat' });
  const tip = add(pad, dirOf(P, -0.05 + ((t * 0.03) % 0.08), 0.01 + Math.abs(Math.sin(t * 14)) * 0.008, Math.sin(t * 9) * 0.01));
  grasp(P, h, add(tip, up, -h.top), up, dirOf(P, 0.6, -0.3, 0.8), { e: dirOf(P, -0.8, -1, -0.3) });
  P.look(0.1);
});
M('drinkHold', (P, t, p, A) => {
  if (A.carry && !A.seated) return carry(P, t, A);
  const h = heldAs(A, 'cup', 'small'), low = A.seated ? 0.04 : 0;
  cupHold(P, A, before(P, -0.15, -0.25 + low - Math.max(0, h.top - 0.08) * 0.4 + wave(t, 0.3) * 0.005, 0.3));
}, { mask: 'armR' });
pose('bowlHold', { fn: bowlHold, mask: 'arms', owns: ['ball'] });
pose('bowlReady', { fn: bowlReady, clip: null, full: true, mask: 'arms' });
M('lift', (P, t) => { const b = wave(t, 0.5) * 0.02; P.keepFeet(); P.shift(0, -0.15, -0.05); P.spine(0.35 + b); P.head(-0.3); P.putFeet(0.08); P.arms([0.22, -0.45, 0.35], { f: [0, -0.3, 1], p: [-1, 0.5, 0], g: 'grip' }); P.emote('effort', 0.8); });
M('hoist', (P, t) => { P.spine(-0.1); P.head(-0.3); P.shoulders(0.2); P.arms([0.22, 0.5 + wave(t, 1) * 0.01, 0.05], { f: [0, 0.3, 1], p: [0, 1, -0.3], e: [1, -0.5, 0.3], g: 'flat' }); P.emote('effort', 0.6); });
M('sweep', (P, t) => { const s = wave(t, 0.7); P.spine(0.3, s * 0.3); P.head(0.2); P.arm(1, [0.1 + s * 0.05, -0.3, 0.25], { ...CUP, g: 'grip' }); P.arm(0, [0.0 + s * 0.15, -0.55, 0.4], { f: [-0.5, -0.5, 0.7], p: [-1, 0, 0], g: 'grip' }); P.look(0.2); });
M('smoke', (P, t) => { const u = t % 6, k = env(u, 0.5, 1.1, 2.0, 2.7); P.arm(1, [0.18, -0.2, 0.28], { f: [-0.3, 0.8, 0.5], p: [-1, 0, -0.3], g: 'smoke' }); P.touch(1, 'mouth', [0.01, -0.02, 0.05], { f: [-0.3, 1, -0.3], p: [0, 0, -1], g: 'smoke', w: k }); P.emote('puff', env(u, 2.4, 2.8, 3.2, 3.8) * 0.3); }, { mask: 'armR' });
M('count', (P, t) => { const u = (t * 3) % 1; P.head(0.4); P.arm(0, [0.03, -0.28, 0.32], { f: [-0.5, 0.2, 1], p: [0, 1, 0], g: 'pinch' }); P.arm(1, [0.02 + u * 0.08, -0.26 + Math.sin(u * Math.PI) * 0.03, 0.33], { f: [-0.6, 0, 1], p: [0, -1, 0], g: 'pinch' }); P.look(0.1); });
M('search', (P, t, p, A) => { P.spine(0.35, n1(t, 2) * 0.3); P.head(0.2, n1(t * 1.3, 4) * 0.4); for (let i = 0; i < 2; i++) P.arm(i, [0.18 + n1(t * 2, i * 5) * 0.12, -0.4 + Math.abs(n1(t * 2.5, i * 9)) * 0.1, 0.4], { ...PALM_DOWN, g: 'claw' }); P.look(0); });
M('brace', (P, t) => { P.keepFeet(); P.shift(0, -0.1, -0.12); P.spine(0.5); P.head(-0.3); P.putFeet(); P.foot(1, -0.15, P.ankle, -0.45, { pitch: 0.3 }); P.arms([0.2, 0.0, 0.5], { ...STOP, g: 'flat' }); P.emote('effort', 0.7); });
M('peekOver', (P, t) => { P.keepFeet(); P.shift(0, -0.35 * P.k, -0.05); P.spine(0.4); P.head(-0.4, wave(t, 0.25) * 0.4); P.putFeet(0.05); P.arms([0.2, 0.05, 0.35], { f: [0, 0, 1], p: [0, -1, 0], g: 'hook' }); P.emote('wide', 0.5); });

// ------------------------------------------------------------ carrying props (overlays chosen by the grip)
M('pageHold', (P, t, p, A) => {
  P.head(0.22 * (1 - 0.7 * A.talk));
  readHold(P, A, -0.03, -0.2 - 0.06 * A.talk + wave(t, 0.3) * 0.004, 0.36, { upright: 0.5 + 0.2 * A.talk });
  P.look(0.4 + 0.5 * A.talk);
});
M('phoneHold', (P, t, p, A) => phoneHold(P, A), { mask: 'armR' });
M('showHold', (P, t, p, A) => present(P, A, before(P, -0.14, -0.2, 0.34)), { mask: 'armR' });
M('wandHold', (P, t, p, A) => { if (holding(A, 'wand')) put(P, A.held, before(P, -0.16, -0.26, 0.3), dirOf(P, 0.25, 0.25, 1), [0, 1, 0], { e: dirOf(P, -0.5, -1, -0.4) }); }, { mask: 'armR' });
M('foodHold', (P, t, p, A) => { if (holding(A, 'food')) put(P, A.held, before(P, -0.1, -0.26 + wave(t, 0.3) * 0.004, 0.3), dirOf(P, 0.1, 1, -0.15), dirOf(P, 0.6, 0, 1), { e: dirOf(P, -0.5, -1, -0.4) }); }, { mask: 'armR' });
// a bag hangs clear of the leg and swings a little with the stride
M('hangHold', (P, t, p, A) => {
  const h = A.held, half = h ? h.D / 2 : 0.06, sh = P.at('upperArmR'), out = Math.max(P.m.pelvis.w, P.hipW + P.m.thighR) + half + 0.05;
  const x = -Math.max(out, -sh[0] + 0.08), g = P.grip(1), sway = clamp(g[2] - sh[2], -0.3, 0.3) * 0.35;
  const drop = Math.sqrt(Math.max(0.1, (P.armLen + 0.06) ** 2 - (x - sh[0]) ** 2));
  if (A.seated) { P.reachTo(1, [x, P.pose.p[1] + 0.05, 0.15], { f: [0, -0.6, 1], p: [-1, 0, 0], e: [0.6, 0, -1], g: 'grip' }); return; }
  P.reachTo(1, [x, Math.max(sh[1] - drop, (h ? h.L : 0.3) + 0.05), sh[2] + 0.04 + sway], { f: [0.1, -1, 0.1], p: [-1, 0, 0], e: [0.4, 0, -1], g: 'grip' });
}, { mask: 'armR' });
M('staffHold', (P, t, p, A) => {
  const c = P.C(0, 0, 0), at = A.seated ? [-0.33 - P.broad, c[1] - 0.16, 0.28] : [-0.34 - P.broad, P.hip0 + 0.2, 0.2];
  P.reachTo(1, at, { f: [-0.4, 0, 1], p: [-1, 0, -0.4], e: [0.8, -1, -0.3], g: 'grip' });
}, { mask: 'armR' });
M('boxHold', (P, t, p, A) => {
  const s = A.held?.ext || A.held?.size || [0.3, 0.3, 0.25], hw = clamp(s[0] / 2, 0.07, 0.28), c = before(P, 0, -0.3 - Math.max(0, s[1] - 0.3) * 0.4, 0.24 + Math.min(s[2], 0.4) / 2 / P.reach);
  for (let i = 0; i < 2; i++) P.reachTo(i, [c[0] + side(i) * (hw + 0.005), c[1] - 0.02, c[2]], { f: [-0.2, 0.1, 1], p: [-1, 0.3, -0.2], e: [0.7, -1, -0.3], g: 'cup' });
  P.prop = c;
}, { mask: 'arms' });
// something long and wriggling held up in both hands
M('cradleHold', (P, t, p, A) => {
  const s = A.held?.ext || [0.5, 0.14, 0.1], c = before(P, 0, -0.16 + wave(t, 0.8) * 0.008, 0.36), hw = Math.min(0.11, s[0] * 0.2);
  for (let i = 0; i < 2; i++) P.reachTo(i, [c[0] + side(i) * hw, c[1] - s[1] * 0.3, c[2]], { f: [-0.1, 0.3, 1], p: [-0.3, 1, -0.2], e: [0.7, -1, -0.2], g: 'cup' });
  P.prop = c;
}, { mask: 'arms' });
M('trayHold', (P, t, p, A) => { const c = before(P, -0.12, -0.18, 0.38); P.reachTo(1, c, { f: [0, 0, 1], p: [0, 1, 0], e: [0.5, -1, -0.5], g: 'flat' }); P.prop = [c[0], c[1] + 0.0 + (A.held?.size?.[1] || 0.05) / 2, c[2]]; }, { mask: 'armR' });
M('backHold', (P, t, p, A) => {
  const s = P.at('upperArmR'), r = (A.held?.size?.[1] || 0.3) / 2, c = [s[0] - 0.03, s[1] + 0.06 + r, s[2] - 0.1];
  P.reachTo(1, [c[0] - r * 0.75, c[1] - r * 0.7, c[2] + 0.3], { f: [0.2, 0.8, 0.5], p: [-0.7, 0.7, 0], e: [0.5, -1, 0.6], g: 'cup' }); P.prop = c;
}, { mask: 'armR' });
