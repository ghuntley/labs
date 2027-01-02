// Poses the early chapters need beyond the shared library. Each falls back to a shared move (vocab/early.js).
// Loaded lazily so that scenes still run on a cast without the procedural animator.
let ready = null;
export const loadPoses = () => (ready ||= Promise.all([
  import('../../../cast/anim/lib.js').then(define, () => {}),
  import('../../../cast/anim/grips.js').then(({ GRIPS }) => {
    for (const n of ['half', 'skim', 'cream', 'choc']) GRIPS['early_' + n] ||= { kind: 'cup', at: 0.45 };
  }, () => {}),
]));

function define(L) {
  const { pose, breathe, chatter, n1, wave, lerp, clamp } = L;
  const S = (name, fn, o = {}) => pose(name, { fn, seat: true, clip: null, ...o });
  const side = i => (i ? -1 : 1);
  const knees = (P, z = 0.05) => { for (let i = 0; i < 2; i++) P.foot(i, side(i) * 0.16, 0.09, z - P.shin * 0.95, { knee: [0.15, -0.6, 1], pitch: 1.5, toe: 0 }); };

  // Kneeling over a bowl whose middle is 0.7 m ahead. v.rise 0: face in the water; 1: hauled upright by the hair.
  S('kneelBowl', (P, t, p, A) => {
    const u = clamp(p.rise ?? 1, 0, 1), fight = (1 - u) * (p.fight ?? 1), w = Math.sin(t * 13) * 0.04 * fight + n1(t * 3, 2) * 0.08 * fight;
    const lean = lerp(1.9, 0.15, u), hy = lerp(0.48, 0.56, u);
    P.clear(); P.hip(w * 0.3, hy, lerp(0.0, -0.1, u)); P.tilt(lean * 0.6, 0, w * 0.5); P.spine(lean * 0.4, w, 0);
    P.head(lerp(0.3, -0.2, u), w * 2, w); P.shoulders(0.2 * (1 - u * 0.5), 0.1);
    for (let i = 0; i < 2; i++) P.foot(i, side(i) * 0.17, 0.1, -0.32, { knee: [0.2, -0.8, 1], pitch: 1.5, toe: 0 });
    for (let i = 0; i < 2; i++) {
      const s = side(i), k = Math.sin(t * 11 + i * 2) * 0.03 * fight, e = clamp((u - 0.55) / 0.45, 0, 1);
      P.reachTo(i, [s * lerp(0.22, 0.3, e), lerp(0.44, 0.85, e) + k, lerp(0.58, 0.3, e) + k], { f: [-0.2, lerp(-0.2, 0.5, e), 1], p: [-0.4, lerp(-1, 0.5, e), 0], e: [1, lerp(0.5, -0.6, e), -0.2], g: e < 0.5 ? 'claw' : 'open' });
    }
    if (u > 0.6) breathe(P, t * 3, 2.5, A.seed);
    P.emote(u < 0.5 ? 'grimace' : 'gasp', 0.8).look(u > 0.8 ? 0.5 : 0);
  });

  // Bent over someone kneeling ahead, one fist in their hair. v.grip = [x, y, z] in this body's frame.
  pose('stoopHold', { clip: null, full: true, fn: (P, t, p, A) => {
    const g = p.grip || [0, 0.9, 0.6], low = clamp((1.25 - g[1]) / 0.7, 0, 1);
    P.clear(); P.hip(0, P.hip0 - 0.05 - 0.25 * low, -0.05 - 0.05 * low); P.tilt(0.15 + 0.75 * low); P.spine(0.12 + 0.45 * low, 0.25);
    P.level(0.9, 0.25);
    P.foot(0, 0.22, P.ankle, 0.15, { knee: [0.4, 0, 1], yaw: 0.3 }); P.foot(1, -0.22, P.ankle, -0.3, { knee: [0.3, 0, 1], yaw: 0.4 });
    breathe(P, t, 1.5, A.seed);
    P.reachTo(1, [g[0] - 0.03, g[1] + 0.13, g[2] - 0.08], { f: [-0.3, -0.5, 0.8], p: [0, -1, -0.4], e: [1, 0.2, -0.4], g: 'claw' });
    P.reachTo(0, [g[0] + 0.2, g[1] - lerp(0.28, 0.0, low), g[2] - lerp(0.12, 0.35, low)], { f: [-0.5, -0.3, 1], p: [-0.4, -1, 0], e: [1, 0, -0.5], g: 'grip' });
    P.emote('angry', 0.7).look(0.5);
  } });

  // Being run along by the collar. An overlay for walking.
  pose('hauled', { mask: 'upperFull', fn: (P, t) => {
    P.spine(0.45, n1(t * 4) * 0.15); P.head(-0.35, n1(t * 3, 3) * 0.3); P.shoulders(0.25);
    for (let i = 0; i < 2; i++) P.arm(i, [0.3 + n1(t * 5, i) * 0.1, -0.15 + n1(t * 6, i + 4) * 0.15, 0.35], { f: [0, 0.3, 1], p: [0, 0, 1], e: [1, -0.3, 0], g: 'splay' });
    P.emote('gasp', 0.9).look(0);
  } });
  pose('hauling', { mask: 'upperFull', fn: (P, t) => {
    P.spine(0.25); P.head(-0.2);
    for (let i = 0; i < 2; i++) P.arm(i, [0.14, 0.02 + n1(t * 4, i) * 0.03, 0.5], { f: [-0.3, 0, 1], p: [-1, -0.3, 0], e: [1, -0.4, -0.2], g: 'grip' });
    P.emote('angry', 0.7).look(0);
  } });

  // Slumped on the floor against a wall, knees up.
  S('sitSlumped', (P, t, p, A) => {
    P.clear(); P.hip(0, 0.06 + P.seatLift, 0); P.tilt(-0.3); P.spine(0.35); P.head(-0.1 + (p.chin || 0));
    for (let i = 0; i < 2; i++) P.foot(i, side(i) * 0.22, P.ankle, 0.52 * P.k, { knee: [0.5, 1, 0.3], yaw: 0.3 });
    breathe(P, t, 1.4, A.seed);
    for (let i = 0; i < 2; i++) { const k = P.lap(i, 1, 0.02); P.reachTo(i, [k[0] - side(i) * 0.06, k[1] - 0.06, k[2] + 0.13], { f: [-0.5, -0.7, 0.5], p: [-0.5, -0.4, -0.6], e: [0.8, -0.3, -0.2], g: 'relaxed' }); }
    if (A.talk > 0.05) chatter(P, t, A.seed, 0.6, 0.5 * A.talk, -0.2);
  });

  // Kneeling side-on to a bowl, groping in it. v.fish = [x, y, z]; v.dip 0..1.
  S('kneelFish', (P, t, p, A) => {
    const g = p.fish || [0, 0.35, 0.6], d = p.dip ?? 1;
    P.clear(); P.hip(0, 0.42, 0.0); P.tilt(0.55); P.spine(0.55, 0.25); P.head(-0.45, 0.6);
    knees(P, 0.15);
    breathe(P, t, 1, A.seed);
    P.reachTo(1, [g[0] + Math.sin(t * 5) * 0.04, g[1] + (1 - d) * 0.35, g[2] + Math.cos(t * 4) * 0.04], { f: [0, -1, 0.3], p: [-1, 0, 0], e: [1, 0.6, -0.3], g: 'claw' });
    P.reachTo(0, [g[0] + 0.2, 0.45, g[2] - 0.05], { f: [0, 0, 1], p: [0, -1, 0], e: [1, 0, -0.3], g: 'flat' });
    P.emote('disgust', 0.5).look(0);
  });

  // Standing with his back to us, hands out of sight in front.
  pose('backTurned', { fn: (P, t) => {
    P.spine(-0.08, 0, wave(t, 0.4) * 0.02); P.head(-0.15);
    for (let i = 0; i < 2; i++) P.reachTo(i, P.belly(side(i) * 0.04, -0.2, 0.08), { f: [-0.6, -0.5, 0.6], p: [-0.8, 0, -0.3], e: [1, -0.2, -0.6], g: 'loose' });
    P.look(0.3);
  } });

  // Holding something up under the nose.
  pose('sniffing', { mask: 'sideR', fn: (P, t) => {
    const s = Math.max(0, Math.sin(t * 18));
    P.head(0.12 - 0.04 * s); P.touch(1, 'nose', [0.02, -0.13, 0.1], { ...L.CUP });
    P.look(0).emote('squint', 0.4);
  } });

  // ---- in the car
  const carSeat = (P, t, A, o = {}) => { P.sit(0.45, { back: 0.28, spread: 0.15, reach: 0.62, floor: 0.2, lean: 0.02, ...o }); breathe(P, t, 0.8, A.seed); };
  // On the phone in the passenger seat.
  S('sitCarPhone', (P, t, p, A) => {
    carSeat(P, t, A, { back: 0.2 }); P.head(0, -0.2, 0.1);
    P.touch(1, 'ear', [0.035, -0.04, 0.03], { f: [0, 0.8, -0.6], p: [-1, 0, 0], e: [0.5, -1, 0.4], g: 'phone' });
    L.onLap(P, 0.6, 1, 0);
    if (A.talk > 0.05) { const [x, dy, z, on] = L.beat(t, A.seed, 1.1); P.arm(0, [0.2 + x, -0.15 + dy, 0.32 + z], { ...L.PALM_UP, w: A.talk * on }); }
  });
  // Peering into something open on the lap.
  S('sitCarLap', (P, t, p, A) => {
    carSeat(P, t, A, { back: 0.22, lean: 0.05 }); P.head(0.45);
    for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * 0.27, 0.72, 0.36], { f: [-0.3, 0, 1], p: [-1, 0, 0], e: [1, -0.6, -0.4], g: 'grip' });
    P.look(0.4);
  });
  // Shushing the driver with an outstretched arm.
  pose('shush', { mask: 'sideL', fn: (P, t) => {
    P.spine(0, 0.25); P.arm(0, [0.45, 0.02 + wave(t, 3) * 0.03, 0.3], { f: [0.3, 1, 0.2], p: [0.6, 0, 0.6], e: [0.5, -1, 0], g: 'open' });
  } });
  // Thrown across from the passenger seat to grab the wheel. v.wheel = [x, y, z]; v.steer -1..1.
  S('sitLunge', (P, t, p, A) => {
    const w = p.wheel || [0.6, 0.82, 0.43], st = (p.steer || 0) * 1.2;
    P.sit(0.45, { back: 0.0, spread: 0.18, reach: 0.55, floor: 0.2, lean: 0.3 });
    P.spine(0.15, 0.6, -0.45 - st * 0.1); P.head(-0.2, -0.5, 0.3);
    for (let i = 0; i < 2; i++) {
      const a = (i ? Math.PI + 0.9 : 0.3) + st;
      P.hand(i, [w[0] + Math.cos(a) * 0.19, w[1] - Math.sin(a) * 0.17, w[2] - Math.sin(a) * 0.07], { f: [0.3, 0.5, 1], p: [-Math.cos(a), 0, 0.3], e: [i ? -0.5 : 0.8, -1, -0.2], g: 'grip' });
    }
    P.emote('fear', 0.8).look(0);
  });
  // Half out of the driver's door.
  S('sitBail', (P, t, p, A) => {
    P.sit(0.45, { back: 0.08, spread: 0.2, reach: 0.5, floor: 0.2, lean: 0.15, yaw: 0.3 });
    P.spine(0.05, -0.35, -0.1); P.head(-0.1, -0.2); breathe(P, t * 2, 2, A.seed);
    const c = [0.08, 1.13 + wave(t, 1.5) * 0.025, 0.34];
    P.reachTo(0, [c[0] + 0.16, c[1] - 0.05, c[2]], { f: [0, 0.3, 1], p: [0, 1, 0], e: [1, -0.8, -0.3], g: 'grip' });
    P.reachTo(1, [c[0] - 0.14, c[1] - 0.05, c[2]], { f: [0, 0.3, 1], p: [0, 1, 0], e: [0.8, -1, -0.2], g: 'grip' });
    P.prop = c;
    P.emote('angry', 0.6).look(0.6);
  });

  // Running with a case waved overhead. An overlay.
  pose('waveCase', { mask: 'upperFull', fn: (P, t) => {
    const k = wave(t, 1.6);
    P.spine(-0.05, k * 0.1); P.head(-0.15);
    P.arm(1, [0.25 + k * 0.12, 0.5, 0.05], { f: [0, 1, 0], p: [-0.3, 0, 1], e: [1, 0, 0], g: 'grip' });
    P.arm(0, [0.35 - k * 0.1, 0.4, 0.1], { f: [0.2, 1, 0], p: [0, 0, 1], e: [1, -0.3, 0], g: 'open' });
    P.look(0.3);
  } });
  // Arms hanging, shoulders dropped.
  // Filling in a cheque on a counter 0.98 m up and 0.45 m ahead.
  pose('signCheque', { fn: (P, t, p, A) => {
    P.spine(0.28); P.head(0.35); breathe(P, t, 0.8, A.seed);
    P.reachTo(0, [0.12, 1.01, 0.44], { ...L.PALM_DOWN, f: [-0.4, -0.1, 1] });
    P.reachTo(1, [-0.04 + ((t * 0.025) % 0.08), 1.03 + Math.abs(Math.sin(t * 12)) * 0.01, 0.45 + Math.sin(t * 8) * 0.012], { f: [-0.5, -0.6, 0.8], p: [-0.8, -0.6, 0], e: [1, -0.3, -0.4], g: 'nip' });
    P.look(0.1);
  } });
  pose('deflated', { fn: (P, t, p, A) => { P.spine(0.12); P.head(0.18); P.shoulders(-0.1); breathe(P, t, 1.2, A.seed); } });
  // Curled up, rolling along the ground. v.spin in radians.
  S('lieRoll', (P, t, p) => {
    P.clear(); P.hip(0, 0.35, 0); P.tilt(0.3); P.turn('hips', 0, 0, Math.PI / 2); P.turn('hips', 0, 0, 0);
    P.turn('hips', p.spin || 0, 0, 0); P.spine(0.6); P.head(0.4);
    for (let i = 0; i < 2; i++) { P.leg(i, 1.3, 0.15, 1.8, 0.4); P.arm(i, [0.12, -0.1, 0.25], { f: [-0.6, 0.3, 0.5], p: [0, 0, -1], g: 'fist' }); }
    P.emote('grimace', 0.8).look(0);
  });

  // Astride a motorbike; the seat is 0.84 m up and 0.3 m behind the bike's origin.
  S('sitBike', (P, t, p, A) => {
    P.clear(); P.hip(0, 0.84 + P.seatLift, -0.28); P.tilt(0.35); P.spine(0.3); P.level(1, 0.05);
    for (let i = 0; i < 2; i++) {
      P.foot(i, side(i) * 0.26, 0.4, 0.0, { knee: [0.3, 0.4, 1], pitch: 0.1 });
      P.reachTo(i, [side(i) * 0.32, 1.09, 0.37], { f: [0, -0.2, 1], p: [0, -1, 0], e: [1, -0.3, -0.2], g: 'grip' });
    }
    P.look(0);
  });
}

// Keeps a hand on whoever v.hold names.
export function grips(S, g) {
  for (const id in g.cast) {
    const own = g.cast[id].anim === 'sitBail' && S.figs[id]?.f;
    if (own && own.gripOver) own.gripOver = null;
    const a = g.cast[id], o = a.v.hold && g.who(a.v.hold), F = o && S.figs[o.id];
    if (!F?.posed) continue;
    const dx = F.head.x - a.x, dz = F.head.z - a.z, c = Math.cos(a.ry), s = Math.sin(a.ry);
    a.v.grip = [dx * c - dz * s, F.head.y - 0.08 - a.y, dx * s + dz * c];
  }
}
