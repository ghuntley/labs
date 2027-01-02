// A few poses of our own, added to the cast's animator when it is the full one.
// Otherwise the fallbacks named in js/vocab/lanes.js play.
import * as Cast from '../../../cast/index.js';

let done = null;
export function installPoses() {
  return done ||= (async () => {
    let L, Bw;
    if (!Cast.sitTalk) return;
    try { L = await import('../../../cast/anim/lib.js'); Bw = await import('../../../cast/anim/bowl.js'); } catch { return; }
    if (!L?.pose || !L.MOVES) return;
    try { define(L, Bw); } catch (e) { console.warn('poses', e); }
  })();
}

const side = i => (i ? -1 : 1);

function define(L, Bw) {
  const { pose, MOVES, breathe, onLap, chatter, wave, n1, ss, lerp, clamp } = L;
  const M = (name, fn, o = {}) => { if (!MOVES[name] || MOVES[name].own) pose(name, { fn, own: true, ...o }); };
  const sit = (P, p, o) => P.sit(typeof p?.seat === 'number' ? p.seat : 0.45, o);
  const talkHead = (P, t, A, k = 1) => { if (A.talk > 0.05) P.head(n1(t * 1.5, A.seed) * 0.06 * k * A.talk, n1(t * 0.7, A.seed + 4) * 0.1 * k * A.talk, 0); };

  // seated with a ball in the lap; p.rub moves the free hand over it
  M('sitBall', (P, t, p, A) => {
    sit(P, p, { back: 0.02, lean: 0.14, spread: 0.22 }); breathe(P, t, 1, A.seed); talkHead(P, t, A);
    const a = P.lap(0, 0.55), b = P.lap(1, 0.55), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.09, (a[2] + b[2]) / 2];
    Bw.cradle(P, c, { left: p.rub ? 0 : 1 });
    if (p.rub) { const r = t * 11; P.reachTo(0, [c[0] + Math.cos(r) * 0.05, c[1] + 0.115, c[2] + Math.sin(r) * 0.05], { f: [-0.5, -0.1, 1], p: [0, -1, 0], e: [0.8, -0.5, -0.3], g: 'flat' }); P.head(0.3); P.look(0.2); }
  }, { seat: true, clip: null });

  // seated, polishing a ball held up
  M('sitPolish', (P, t, p, A) => {
    sit(P, p, { back: 0, lean: 0.16, spread: 0.22 }); breathe(P, t, 1, A.seed);
    const c = P.C(0, -0.3, 0.34), r = (p.ph ?? t * 10);
    Bw.cradle(P, c, { left: 0 });
    P.reachTo(0, [c[0] + 0.03 + Math.cos(r) * 0.05, c[1] + 0.11, c[2] + Math.sin(r) * 0.05], { f: [-0.5, -0.1, 1], p: [0, -1, 0], e: [0.8, -0.5, -0.3], g: 'flat' });
    P.head(0.35); P.look(0.2);
  }, { seat: true, clip: null });

  // seated, arms folded
  M('sitArms', (P, t, p, A) => {
    sit(P, p, { back: 0.16, lean: -0.02, spread: 0.22 }); breathe(P, t, 1, A.seed); talkHead(P, t, A);
    P.arm(0, [-0.1, -0.2, 0.2], { f: [-1, 0.1, 0], p: [0, 0, -1], e: [1, -0.6, 0.3], g: 'relaxed' });
    P.arm(1, [-0.1, -0.15, 0.23], { f: [-1, 0.1, 0], p: [0, 0, -1], e: [1, -0.6, 0.3], g: 'relaxed' });
  }, { seat: true, clip: null });

  // seated, writing at the scoring table; p.pen -1..1 moves the pencil
  M('sitWrite', (P, t, p, A) => {
    sit(P, p, { back: 0, lean: 0.2 }); breathe(P, t, 1, A.seed);
    const y = 0.8, w = p.pen ?? 0, s = p.scribble ? Math.sin(t * 22) * 0.012 : 0;
    P.reachTo(0, [0.16, y, 0.4], { f: [-0.5, 0, 1], p: [-0.4, -1, 0], e: [0.8, -0.6, -0.3] });
    P.reachTo(1, [-0.06 - w * 0.1 + s, y + 0.02 + (p.lift || 0) * 0.12, 0.44 + s], { f: [-0.4, -0.5, 1], p: [-0.6, -0.8, 0], e: [0.8, -0.6, -0.3], g: 'pinch' });
    P.head(0.3); P.look(0.3);
  }, { seat: true, clip: null });

  // seated, staring down at something in the hands
  M('sitLap', (P, t, p, A) => {
    sit(P, p, { back: -0.04, lean: 0.24, spread: 0.22 }); breathe(P, t, 1.2, A.seed);
    const a = P.lap(0, 0.7), b = P.lap(1, 0.7), c = [(a[0] + b[0]) / 2, a[1] + 0.1, a[2] + 0.05], j = p.buzz ? Math.sin(t * 70) * 0.004 : 0;
    P.reachTo(1, [c[0] - 0.03 + j, c[1], c[2]], { f: [-0.5, 0.3, 1], p: [-0.5, 0.8, 0], e: [0.7, -0.7, -0.3], g: 'phone' });
    P.reachTo(0, [c[0] + 0.05, c[1] - 0.02 + (p.cover || 0) * 0.06, c[2]], { f: [-0.6, 0.1, 1], p: [-0.3, p.cover ? -1 : 0.8, 0], e: [0.7, -0.7, -0.3], g: p.cover ? 'flat' : 'cup' });
    P.head(A.talk > 0.3 ? 0.1 : 0.4); talkHead(P, t, A); P.look(A.talk > 0.3 ? 0.8 : 0.2);
  }, { seat: true, clip: null });

  // slumped deep in an easy chair, knees up
  M('sitSprawl', (P, t, p, A) => {
    sit(P, p, { back: 0.55, fwd: 0.16, spread: 0.26, reach: [0.42, 0.5], lean: 0.05 });
    P.head(0.15); breathe(P, t, 1.2, A.seed); talkHead(P, t, A, 0.6);
    P.reachTo(0, P.H(0.3, 0.1, 0.05), { f: [0, -0.2, 1], p: [0, -1, 0], e: [0.8, -0.3, -0.6] });
    P.reachTo(1, P.belly(-0.08, 0.02, 0.08), { f: [-0.6, 0.3, 0.6], p: [-0.6, 0.6, -0.4], e: [0.8, -0.5, -0.4], g: 'phone' });
    if (A.talk > 0.05) P.arm(0, [0.25, -0.15 + Math.sin(t * 3) * 0.04, 0.3], { f: [0.2, 0.3, 1], p: [0, 1, 0], g: 'open', w: 0.7 * A.talk });
  }, { seat: true, clip: null });

  // on a bar stool, hunched over a glass. p.swirl turns the glass; p.slump deepens the hunch.
  M('sitHunch', (P, t, p, A) => {
    stool(P, p, 0.3 + (p.slump || 0) * 0.12); breathe(P, t, 1.3, A.seed);
    const bar = 1.1, a = (p.swirl || 0), m = p.stir ? 0.025 : 0;
    P.reachTo(0, [0.1, bar, 0.47], { f: [-0.9, 0, 0.5], p: [-0.2, -1, 0], e: [1, -0.3, 0] });
    P.reachTo(1, [-0.08 + Math.cos(a) * m, bar + 0.03, 0.48 + Math.sin(a) * m], { f: [-0.5, 0, 1], p: [-1, 0, -0.4], e: [1, -0.4, 0], g: 'glass' });
    P.head(A.talk > 0.3 ? 0.02 : 0.2); talkHead(P, t, A, 0.6); P.look(0.8);
  }, { seat: true, clip: null });
  // on a bar stool with the head in one hand
  M('sitDespair', (P, t, p, A) => {
    stool(P, p, 0.34); breathe(P, t, 1.4, A.seed);
    P.head(0.25, 0, 0.1);
    P.touch(0, 'brow', [0.0, 0.0, 0.04], { f: [-0.5, 1, 0], p: [0, 0, -1], e: [0.3, -1, 0.6], g: 'flat' });
    P.reachTo(1, [-0.12, 1.13, 0.48], { f: [-0.5, 0, 1], p: [-1, 0, -0.3], e: [1, -0.4, 0], g: 'glass' });
    P.look(0);
  }, { seat: true, clip: null });
  // on a bar stool, turned toward a neighbour (p.turn > 0 to the left), one elbow on the bar
  M('sitTurned', (P, t, p, A) => {
    const s = p.turn ?? 0.6, i = s > 0 ? 1 : 0, o = 1 - i;
    stool(P, p, 0.1); P.spine(0.05, s * 0.6); P.head(0, s * 0.3); breathe(P, t, 1.1, A.seed); talkHead(P, t, A, 0.7);
    P.reachTo(i, [side(i) * 0.16, 1.13, 0.46], { f: [-0.5, 0, 1], p: [-1, 0, -0.4], e: [1, -0.4, 0], g: 'glass' });
    P.reachTo(o, P.lap(o, 0.6), { f: [-0.3, -0.2, 1], p: [-0.3, -1, 0], e: [0.8, -0.5, -0.3] });
    if (A.talk > 0.05) chatter(P, t, A.seed, 0.6, 0.5 * A.talk, -0.18);
  }, { seat: true, clip: null });
  // taking a call on a bar stool
  M('sitStoolPhone', (P, t, p, A) => {
    stool(P, p, 0.2); breathe(P, t, 1, A.seed); talkHead(P, t, A, 0.6); P.head(0, 0, 0.1);
    P.reachTo(0, [0.12, 1.1, 0.47], { f: [-0.8, 0, 0.6], p: [-0.2, -1, 0], e: [1, -0.3, 0] });
    P.touch(1, 'ear', [0.035, -0.04, 0.03], { f: [0, 0.8, -0.6], p: [-1, 0, 0], e: [0.5, -1, 0.4], g: 'phone' });
  }, { seat: true, clip: null });
  function stool(P, p, lean) {
    const h = p.seat ?? 0.75; P.sit(h, { back: 0, lean, nofeet: true });
    const hy = h + P.seatLift - P.drop, sp = 0.15 * P.k + P.broad * 0.5;
    P.foot(0, sp, hy - P.shin * 0.95, P.thigh * 0.95, { knee: [0.25, 0.3, 1], pitch: 0.1 });
    P.foot(1, -sp * 1.1, hy - P.shin * 1.12, P.thigh * 0.85, { knee: [0.3, 0.2, 1], pitch: 0.4 });
  }

  // tightening the strap of a wrist guard
  M('strap', (P, t) => {
    const k = Math.max(0, Math.sin(t * 5));
    P.keepFeet(); P.spine(0.08); P.head(0.3); P.putFeet();
    const c = P.C(-0.04, -0.22, 0.36);
    P.reachTo(1, c, { f: [-0.8, 0.3, 0.6], p: [-0.2, -0.6, -0.8], e: [0.8, -0.6, -0.3], g: 'fist' });
    P.reachTo(0, [c[0] - 0.06 + k * 0.05, c[1] + 0.03 + k * 0.04, c[2] - 0.02], { f: [-0.8, -0.2, 0.5], p: [-0.3, -1, 0], e: [0.8, -0.6, -0.3], g: 'pinch' });
    P.look(0);
  });
  // a hand held over the dryer on the ball return. p.at is where, in model space.
  M('dryer', (P, t, p) => {
    const c = p.at || [-0.05, 0.85, 0.5];
    P.keepFeet(); P.shift(0, -0.1, 0.02); P.spine(0.55); P.head(-0.2); P.putFeet();
    P.reachTo(1, [c[0] + wave(t, 0.6) * 0.03, c[1], c[2]], { f: [0, -0.1, 1], p: [wave(t, 0.5) * 0.9, -1, 0], e: [0.8, -0.2, -0.5], g: 'splay' });
    P.reachTo(0, P.on('hips', P.m.belly.w + 0.03, 0.1, 0.02), { f: [-0.3, -0.7, 0.6], p: [-1, 0, 0], e: [1, 0.1, -0.4] });
    P.look(0.2);
  });
  // one finger thrust at the ceiling
  M('oneUp', (P, t) => {
    P.spine(-0.12, 0.2, 0.06); P.head(-0.2, -0.2); P.keepFeet(); P.putFeet(0.12);
    P.arm(1, [0.32, 0.5 + wave(t, 2) * 0.01, 0.15], { f: [0.1, 1, 0], p: [0, 0, 1], e: [1, -0.3, 0], g: 'point' });
    P.reachTo(0, P.on('hips', P.m.belly.w + 0.03, 0.1, 0.02), { f: [-0.3, -0.7, 0.6], p: [-1, 0, 0], e: [1, 0.1, -0.4] });
    P.emote('smirk', 1).look(0.3);
  });
  // arms spread wide in triumph
  M('spread', (P, t) => {
    P.spine(-0.12); P.head(-0.15);
    P.arms([0.62, 0.12 + wave(t, 0.8) * 0.03, 0.15], { f: [1, 0.3, 0.2], p: [0, 0.6, 0.8], e: [0.5, -1, 0], g: 'open' });
    P.emote('smirk', 0.9);
  });
  // holding someone back from behind
  M('restrain', (P, t, p, A) => {
    const a = n1(t * 2, A.seed);
    P.keepFeet(); P.shift(a * 0.05, -0.08, -0.08); P.spine(-0.12, a * 0.2); P.head(0.1); P.putFeet(0.1);
    P.arms([0.16, -0.12, 0.5], { f: [-0.6, 0, 1], p: [-1, 0, -0.3], e: [0.8, -0.6, 0], g: 'grip' });
    P.emote('effort', 0.8);
  });
  // straining forward against that grip
  M('strain', (P, t, p, A) => {
    const a = n1(t * 2.2, A.seed), b = Math.abs(Math.sin(t * 6));
    P.keepFeet(); P.shift(a * 0.05, -0.08, 0.08); P.spine(0.35, a * 0.3); P.head(-0.3); P.putFeet(0.08);
    P.arm(1, [0.15, 0.05 + b * 0.12, 0.55], { f: [0, 0.2, 1], p: [-1, 0, 0], g: 'point' });
    P.arm(0, [0.3, -0.1 + (1 - b) * 0.15, 0.4], { f: [0, 0.6, 0.8], p: [-1, 0, 0], g: 'fist' });
    P.emote('rage', 0.9);
  });
  // palms out, placating
  M('easy', (P, t) => {
    const b = Math.sin(t * 4) * 0.03; P.spine(-0.04);
    P.arms([0.24, -0.12 + b, 0.4], { f: [0, 0.5, 1], p: [0, -0.8, 0.6], e: [0.7, -1, -0.2], g: 'open' });
  });
  // a pistol raised beside the head
  M('brandish', (P, t) => {
    P.spine(-0.05, 0.15);
    P.arm(1, [0.3 + wave(t, 1.5) * 0.03, 0.22, 0.25], { f: [0, 1, 0.3], p: [-1, 0, 0], e: [0.8, -1, 0], g: 'trigger' });
    P.arm(0, [0.3, -0.1 + Math.abs(Math.sin(t * 4)) * 0.1, 0.35], { f: [0.2, 0.3, 1], p: [0, 1, 0], g: 'open' });
  });
  // a blade held ready
  M('blade', (P, t) => {
    P.keepFeet(); P.shift(0, -0.06, 0); P.spine(0.08, -0.25); P.head(0, 0.25); P.putFeet(0.1);
    P.arm(1, [0.22, -0.05 + wave(t, 0.8) * 0.02, 0.42], { f: [-0.2, 0.5, 1], p: [-1, 0, 0], e: [0.6, -1, -0.2], g: 'grip' });
    P.arm(0, [0.35, -0.15, 0.1], { f: [0.5, -0.3, 0.8], p: [0, -1, 0], g: 'open' });
    P.emote('angry', 0.7);
  });

  // a phone carried low at the side, ignored
  M('phoneLow', (P, t) => { P.hang(1, 0.04, 0.06); P.fingers(1, 'phone'); }, { mask: 'armR' });

  // ---- the brawl
  // Both hands on the handle of a heavy bag. p.bag = [x, y, z] in model space; p.twist, p.lean, p.duck.
  const bagArms = (P, p) => {
    const b = p.bag || [0, 0.8, 0.3];
    P.spine(clamp(p.lean || 0, -0.4, 0.6), clamp(p.twist || 0, -0.9, 0.9), 0);
    P.head(-(p.lean || 0) * 0.6, -(p.twist || 0) * 0.6);
    const c = P.at('upperChest'); let d = [b[0] - c[0], b[1] - c[1], b[2] - c[2]]; const l = Math.hypot(...d) || 1; d = d.map(v => v / l);
    const r = Math.min(P.armLen * 1.05, Math.max(0.3, l - 0.28)), h = [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];
    p.grip = h;
    for (let i = 0; i < 2; i++) P.reachTo(i, [h[0] + side(i) * 0.04, h[1], h[2]], { f: [d[0] * side(i), d[1], d[2]], p: [-1, 0, 0], e: [0.8, -0.6, -0.2], g: 'grip' });
  };
  M('bagSwing', (P, t, p, A) => {
    const k = p.duck || 0;
    P.keepFeet(); P.shift(0, -0.08 - k * 0.25, 0); P.putFeet(0.1);
    bagArms(P, p); P.emote(p.effort ? 'effort' : 'fear', 0.6).look(0.6);
  });
  M('bagArms', (P, t, p) => bagArms(P, p), { mask: 'upperFull' });
  // chambering a kick
  M('chamber', (P, t, p) => {
    const u = ss(0, 1, p.u ?? 1), hi = p.high ? 1 : 0;
    P.clear(); P.hip(0.05, P.hip0 - 0.05, -0.05 * u); P.tilt(-0.15 * u - hi * 0.1, -0.5 * u - hi * 0.5); P.spine(-0.1 * u, 0.3 * u); P.head(0.1, 0.4 * u);
    P.foot(0, 0.12, P.ankle, 0.05, { yaw: 0.4 });
    const h = P.at('thighR');
    P.foot(1, h[0] - 0.05 - hi * 0.2 * u, lerp(P.ankle, h[1] - 0.35 + hi * 0.15, u), h[2] + 0.2 * u, { pitch: 0.5, knee: [0.2 + hi, 0.6, 1] });
    P.arm(0, [0.3, 0.05, 0.4], { f: [0.2, 0.6, 1], p: [-1, 0, 0.3], g: 'knife' });
    P.arm(1, [0.35, 0.2, -0.1], { f: [0, 0.8, 0.4], p: [-0.5, 0, 1], e: [1, -0.3, -0.5], g: 'fist' });
    P.emote('rage', 0.8).look(0.5);
  }, { clip: null, full: true });
  // the kick itself, driven by p.u 0..1
  M('kickOut', (P, t, p) => {
    const u = clamp(p.u ?? 0.5, 0, 1), e = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - ss(0.6, 1, u)), hi = p.high ? 1 : 0;
    P.clear(); P.hip(0.05, P.hip0 - 0.06, 0.05 * e); P.tilt(-0.3 * e - hi * 0.15, -0.4 - hi * 0.8); P.spine(-0.15 * e, 0.3 + hi * 0.3); P.head(0.15, 0.3 + hi * 0.4);
    P.foot(0, 0.12, P.ankle, 0, { yaw: 0.6 });
    const h = P.at('thighR'), a = lerp(0.6, 1.55 + hi * 0.45, e), L = P.legLen * lerp(0.6, 0.98, e);
    P.foot(1, h[0] * 0.3, Math.max(P.ankle, h[1] - Math.cos(a) * L), h[2] + Math.sin(a) * L, { pitch: 0.3, knee: [0.2 + hi, 0.5, 1] });
    P.arm(0, [0.45, -0.1, 0.3], { f: [0.5, 0, 1], p: [0, -1, 0], g: 'knife' }); P.arm(1, [0.5, -0.2, -0.25], { f: [0.8, -0.4, -0.4], p: [0, -1, 0], g: 'fist' });
    P.emote('effort', 1).look(0);
  }, { clip: null, full: true });
  // a flying kick
  M('flyKick', (P, t, p) => {
    const u = clamp(p.u ?? 0.5, 0, 1), air = Math.sin(u * Math.PI);
    P.clear(); P.hip(0, P.hip0 + 0.35 * air, 0); P.tilt(-0.35 * air, -0.3); P.spine(0.1, 0.2); P.head(0.2, 0.1);
    P.leg(1, 1.6, 0.05, 0.05, 0.3); P.leg(0, 0.9, 0.15, 1.9, 0.6);
    P.arm(0, [0.5, 0.2, 0.2], { f: [0.6, 0.6, 0.5], p: [0, 0, 1], g: 'knife' }); P.arm(1, [0.45, 0.25, -0.2], { f: [0.3, 1, -0.2], p: [-0.5, 0, 1], g: 'fist' });
    P.emote('rage', 1).look(0);
  }, { clip: null, full: true, air: true });
  // winded, hands on knees
  M('winded', (P, t) => {
    const b = Math.sin(t * 7) * 0.03;
    P.keepFeet(); P.shift(0, -0.12, -0.1); P.spine(0.75 + b); P.head(-0.45); P.putFeet(0.08);
    for (let i = 0; i < 2; i++) { const k = P.at(i ? 'shinR' : 'shinL'); P.reachTo(i, [k[0], k[1] + 0.08, k[2] + 0.05], { f: [-0.3, -0.8, 0.5], p: [0, -0.3, -1], e: [1, 0, -0.3] }); }
    P.emote('pain', 0.6).look(0.4);
  });
  // doubled over
  M('doubled', (P, t) => {
    P.keepFeet(); P.shift(0, -0.15, -0.12); P.spine(0.8 + Math.sin(t * 5) * 0.04, 0, 0.1); P.head(0.1); P.putFeet(0.06);
    for (let i = 0; i < 2; i++) P.hand(i, P.belly(side(i) * 0.06, 0, 0.05), { f: [-side(i), 0, 0.3], p: [0, 0.3, -1], e: [side(i), -0.5, 0], g: 'claw' });
    P.emote('pain', 1).look(0);
  });
  // reeling backward
  M('reel', (P, t) => {
    const s = Math.sin(t * 8);
    P.keepFeet(); P.shift(s * 0.04, -0.06, -0.1); P.spine(-0.3, s * 0.2, s * 0.1); P.head(-0.3, s * 0.3); P.putFeet(0.08);
    P.arms([0.45, 0.05 + s * 0.1, 0.2], { f: [0.6, 0.5, 0.6], p: [0, 0, 1], g: 'splay' });
    P.emote('pain', 0.9).look(0);
  });
  // leaning away from a kick
  M('evade', (P, t, p) => {
    const s = p.side || 0;
    P.keepFeet(); P.shift(s * 0.15, -0.15, -0.12); P.spine(-0.25, 0, -s * 0.35); P.head(0.1); P.putFeet(0.1);
    if (p.bag) bagArms(P, p); else P.arms([0.35, 0.15, 0.25], { f: [0.3, 1, 0.3], p: [0, 0, 1], g: 'splay' });
    P.emote('surprise', 0.9).look(0.5);
  });

  // ---- after
  // lying back with the head toward -Z, raised onto a friend's lap
  M('lieHeld', (P, t, p, A) => {
    P.clear(); P.hip(0, 0.15 * P.k, 0.1); P.tilt(-1.05);
    P.spine(0.15 + Math.sin(t * 1.4) * 0.008); P.head(0.35, 0.3, -0.15);
    P.leg(0, 0.75, 0.12, 0.7, 0.5); P.leg(1, 0.5, 0.1, 0.15, 0.5);
    const sh = P.at('upperArmR');
    P.reachTo(1, [sh[0] - 0.2, 0.05, sh[2] + 0.45], { f: [0.3, 0, 1], p: [0, 1, 0], e: [1, -0.5, 0], g: 'relaxed' });
    P.reachTo(0, P.belly(-0.02, 0.1, 0.05), { f: [-1, 0, -0.3], p: [0, -1, 0], e: [1, -0.6, 0.3], g: 'relaxed' });
    P.look(0);
  }, { seat: true, lie: true, clip: null });
  // sitting on the ground with that friend across the lap, head to the left. p.hold and p.chest are where they are (gfx/brawl.js).
  M('kneelCradle', (P, t, p, A) => {
    const rock = Math.sin(t * 1.3) * 0.02;
    P.clear(); P.hip(0.05, 0.08 + P.seatLift, -0.05); P.tilt(0.1, 0.15); P.spine(0.4 + rock, 0.1); P.head(0.3, 0.1, 0.08);
    P.foot(0, 0.6, P.ankle, 0.55, { knee: [1, 0.6, 0.2], yaw: 0.8 });
    P.foot(1, -0.62, P.ankle, 0.2, { knee: [1, 0.6, 0.2], yaw: 0.8 });
    const h = p.hold || [0.4, 0.4, 0.5], c = p.chest || [0.1, 0.36, 0.5], pat = Math.max(0, Math.sin(t * 2.6)) * 0.025;
    P.hand(0, [h[0] + 0.1, h[1] - 0.04, h[2] - 0.02], { f: [0.1, -0.3, 1], p: [-1, 0.4, 0], e: [1, -0.3, -0.3], g: 'cup' });
    P.hand(1, [c[0] - 0.02, c[1] + 0.15 + pat, c[2] + 0.04], { f: [0.5, -0.2, 1], p: [0, -1, 0], e: [-1, -0.3, 0], g: 'flat' });
    P.look(0.5);
  }, { seat: true, clip: null });
  // kneeling on one knee beside someone, leaning in. p.up straightens to look at someone.
  M('kneelBy', (P, t, p, A) => {
    const u = p.up || 0;
    P.clear(); P.hip(0, 0.5 * P.k, -0.05); P.tilt(0.15 - u * 0.1); P.spine(0.4 - u * 0.3); P.head(0.1 - u * 0.2);
    P.foot(0, 0.2, P.ankle, 0.35, { knee: [0.2, 0.6, 1] });
    P.leg(1, 0.25, 0.12, 1.7, 0.9);
    breathe(P, t, 1.4, A.seed); talkHead(P, t, A, 0.6);
    P.reachTo(0, P.lap(0, 0.95, 0.03), { f: [-0.3, -0.5, 1], p: [-0.3, -1, 0], e: [0.8, 0, -0.5], g: 'relaxed' });
    if (p.reach) P.reachTo(1, [-0.05, 0.3, 0.62], { f: [-0.2, -0.6, 1], p: [-0.3, -1, 0], e: [0.8, -0.2, -0.3], g: 'flat' });
    else P.reachTo(1, P.lap(1, 0.8, 0.03), { f: [-0.2, -0.6, 1], p: [-0.2, -1, 0.3], e: [0.8, 0, -0.5], g: 'relaxed' });
  }, { seat: true, clip: null });
}
