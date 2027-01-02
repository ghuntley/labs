// Standing about, talking and doing things.
import { pose, clip, PALM_UP, PALM_DOWN, CUP, FIST, POINT, STOP, clamp, ss, env, wave, mix3, n1 } from './lib.js';
import { phoneHand } from './seated.js';
import { bowlHold, bowlReady } from './bowl.js';

for (const n of ['idle', 'idle2', 'look', 'arms', 'listen', 'think', 'nervous', 'sad', 'angry', 'proud', 'rail', 'talk', 'talk2', 'talkAngry', 'talkSad', 'talkNervous', 'work', 'table', 'read', 'push']) clip(n);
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
M('guard', P => { P.keepFeet(); P.shift(0, -0.02, 0); P.spine(-0.05); P.putFeet(0.1); clasp(P); P.emote('focus', 0.5); });
M('menace', (P, t, p, A) => { P.spine(0.15); P.head(-0.05); P.shoulders(0.1, 0.1); for (let i = 0; i < 2; i++) { P.hang(i, 0.12, 0.1); P.fingers(i, 'fist'); } P.emote('angry', 0.7); }, { clip: 'angry' });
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
}, { clip: 'rant' });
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
M('phone', (P, t, p, A) => { P.head(0, 0, 0.1); phoneHand(P); }, { clip: 'talk', mask: 'sideR' });
M('reach', (P, t) => { P.spine(0.12); P.arm(1, [0.15, -0.1, 0.55], { f: [0, 0, 1], p: [-0.5, -1, 0], g: 'open' }); }, { mask: 'sideR' });
M('carry', (P, t) => { P.spine(-0.08); P.arms([0.2, -0.3, 0.35], { f: [0, 0, 1], p: [-1, 0.4, 0], g: 'cup' }); }, { mask: 'arms' });
M('pour', (P, t) => {
  P.head(0.35); P.spine(0.08);
  P.arm(1, [0.08, -0.12, 0.36], { f: [-0.3, 0, 1], p: [-0.3, -1, 0], e: [1, 0.2, -0.2], g: 'glass' });
  P.arm(0, [0.06, -0.3, 0.34], { ...CUP }); P.look(0.2);
});
M('hands', (P, t, p, A) => {
  P.head(0.3);
  if (A.held?.kind === 'sheet') {
    // both hands on the edges of a page tilted toward the eyes
    const hw = clamp(A.held.W / 2, 0.05, 0.2) / P.reach, x = -0.02;
    P.arm(1, [hw - x, -0.24, 0.32], { f: [-1, 0, 0], p: [0, 0.55, -0.83], e: [0.8, -1, -0.2], g: 'pinch' });
    P.arm(0, [hw + x, -0.24, 0.32], { f: [-1, 0, 0], p: [0, 0.55, -0.83], e: [0.8, -1, -0.2], g: 'pinch' });
  } else P.arms([0.1, -0.25, 0.32], { f: [-0.4, 0.5, 0.8], p: [-1, 0.4, -0.2], g: 'pinch' });
  P.look(0.3);
});
M('inspect', (P, t) => { const a = wave(t, 0.4); P.head(0.2, a * 0.1, a * 0.15); P.arms([0.07, -0.08 + a * 0.03, 0.3], { f: [-0.3, 0.7, 0.6], p: [-1, 0.2, -0.3], g: 'pinch' }); P.emote('squint', 0.6).look(0); });
M('offer', P => { P.spine(0.06); P.arm(1, [0.14, -0.18, 0.45], { f: [-0.1, 0.1, 1], p: [-0.4, 1, 0], g: 'open' }); }, { mask: 'sideR' });
M('raise', P => P.arm(1, [0.28, 0.4, 0.2], { f: [0, 1, 0.1], p: [0, 0, 1], e: [1, -0.5, 0], g: 'open' }), { mask: 'sideR' });
M('shoo', (P, t) => { const b = Math.abs(Math.sin(t * 8)); P.spine(0.1); P.arms([0.35 + b * 0.1, -0.05 + b * 0.1, 0.35 + b * 0.1], { f: [0.5, 0.6, 0.6], p: [0, -0.3, 1], g: 'splay' }); });
M('embrace', (P, t) => {
  const s = wave(t, 0.4); P.spine(0.06, 0, s * 0.04); P.head(0.1, 0.5, 0.1); P.shoulders(0.05, 0.2);
  P.arm(0, [-0.1, 0.0, 0.45], { f: [-1, 0, -0.3], p: [0, 0, -1], e: [1, -0.2, 0.3], g: 'flat' });
  P.arm(1, [-0.1, -0.15, 0.45], { f: [-1, 0.1, -0.3], p: [0, 0, -1], e: [1, -0.5, 0.3], g: 'flat' });
  P.look(0);
});
M('aim', (P, t) => {
  P.spine(0.05, 0.1); P.head(0.05, -0.1);
  P.arm(1, [0.02, 0.05, 0.55], { f: [0, 0, 1], p: [-1, 0, 0], e: [0.7, -1, 0], g: 'trigger' });
  P.arm(0, [-0.0, 0.02, 0.53], { f: [-0.5, 0.1, 1], p: [-1, 0.2, 0], e: [0.7, -1, 0], g: 'grip' });
  P.emote('focus', 0.7).look(0);
});
M('stir', (P, t) => { const a = t * 7; P.head(0.35); P.spine(0.1); P.reachTo(1, [-0.1 + Math.cos(a) * 0.06, 1.05, 0.42 + Math.sin(a) * 0.06], { f: [-0.3, -0.6, 0.8], p: [-1, 0, 0], g: 'grip' }); P.reachTo(0, [0.15, 0.98, 0.42], { ...CUP, g: 'grip' }); P.look(0.2); });
M('polish', (P, t) => { const a = t * 9; P.head(0.35); P.arm(0, [0.0, -0.28, 0.3], { f: [-0.6, 0, 0.8], p: [0, 1, 0], g: 'cup' }); P.arm(1, [0.02 + Math.cos(a) * 0.05, -0.16 + Math.sin(a) * 0.03, 0.3 + Math.sin(a) * 0.04], { f: [-0.6, -0.2, 0.8], p: [0, -1, 0], g: 'flat' }); P.look(0.2); });
M('windUp', P => { P.spine(-0.1, -0.5); P.head(0, 0.45); P.arm(1, [0.35, 0.3, -0.05], { f: [0, 1, -0.3], p: [-0.2, 0.2, 1], e: [1, -0.2, -0.2], g: 'grip' }); P.arm(0, [0.2, -0.05, 0.4], { ...PALM_DOWN, g: 'open' }); });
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
M('hammer', (P, t) => { const u = (t * 1.8) % 1, k = u < 0.7 ? ss(0, 0.7, u) : 1 - ss(0.7, 0.85, u); P.head(0.15); P.arm(1, [0.12, -0.1 + k * 0.3, 0.42 - k * 0.12], { f: [0, k * 0.8, 1], p: [-1, 0, 0], g: 'grip' }); P.arm(0, [0.0, -0.12, 0.5], { f: [-0.5, 0, 1], p: [-1, 0, 0], g: 'pinch' }); P.look(0.2); });
M('write', (P, t) => { P.head(0.4); P.spine(0.12); P.arm(0, [0.05, -0.3, 0.32], { ...PALM_UP, f: [-0.5, 0.2, 1], g: 'flat' }); P.arm(1, [0.02 - ((t * 0.3) % 0.1), -0.26 + Math.abs(Math.sin(t * 14)) * 0.01, 0.33 + Math.sin(t * 9) * 0.01], { f: [-0.6, -0.3, 0.8], p: [-0.5, -1, 0], g: 'pinch' }); P.look(0.1); });
M('drinkHold', (P, t) => P.arm(1, [0.16, -0.24 + wave(t, 0.3) * 0.005, 0.3], { ...CUP, e: [0.5, -1, -0.4] }), { mask: 'armR' });
pose('bowlHold', { fn: bowlHold, mask: 'arms' });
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
M('staffHold', P => P.reachTo(1, [-0.32 - P.broad, P.hip0 + 0.15, 0.2], { f: [-0.3, 0, 1], p: [-1, 0, 0], e: [0.8, -1, -0.3], g: 'grip' }), { mask: 'armR' });
M('boxHold', (P, t, p, A) => {
  const s = A.held?.ext || A.held?.size || [0.3, 0.3, 0.25], hw = clamp(s[0] / 2, 0.07, 0.28), c = P.C(0, -0.3, 0.2 + Math.min(s[2], 0.4) / 2 + 0.04);
  for (let i = 0; i < 2; i++) P.reachTo(i, [c[0] + side(i) * (hw + 0.01), c[1] - 0.02, c[2]], { f: [0, 0.1, 1], p: [-1, 0.3, 0], e: [0.7, -1, -0.3], g: 'cup' });
  P.prop = c;
}, { mask: 'arms' });
M('trayHold', (P, t, p, A) => { const c = P.C(-0.12, -0.18, 0.38); P.reachTo(1, c, { f: [0, 0, 1], p: [0, 1, 0], e: [0.5, -1, -0.5], g: 'flat' }); P.prop = [c[0], c[1] + 0.02 + (A.held?.size?.[1] || 0.05) / 2, c[2]]; }, { mask: 'armR' });
M('backHold', (P, t) => { const s = P.at('upperArmR'), c = [s[0] + 0.02, s[1] + 0.2, s[2]]; P.reachTo(1, [c[0] - 0.08, c[1] - 0.1, c[2] + 0.25], { f: [-0.3, 1, 0.2], p: [-1, 0.5, 0], e: [0.5, -1, 0.5], g: 'grip' }); P.prop = c; }, { mask: 'armR' });
