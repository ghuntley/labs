// Each character's own way of standing, walking, sitting and talking.
//   idle, walk, run, sitClip: captured clips.  stride: scales step length (cadence follows).
//   stand(p, c), go(p, c), sit(p, c): laid over the capture.  acts: this character's own version of an action.  tics: idle business.  face: resting expression.
//   takes: false keeps authored motion only.
//   out: how far the arms hang from the body.  gest: strength of conversational gestures.
import { S, C, TAU, wob, win, sm, sat, K, bump, mix } from './puppet.js';
import { O, onHips, hipsBoth, behind, clasp, crossed, pockets, onChest, onBelly, lap, march } from './poses.js';

const ph = c => S(c.ph * TAU);
const swing = (p, c, out, amp, bend, w = 0.8, g = 'relax') => { const s = ph(c); p.arm('L', out, -s * amp, bend, { w, g }); p.arm('R', out, s * amp, bend, { w, g }); };
const bounce = (p, c, a) => { p.k.moveHip([0, (Math.abs(C(c.ph * TAU)) - 0.5) * a * p.u * c.mv, 0]); };

const SHOW = { smile: 1, grin: 0.6, wide: 0.4 };
function showArms(p, k, c) {
  p.hand('R', 0.25 + 0.2 * k, -0.2 + 0.45 * k, 0.25, { at: 'sh', up: [0, 0, 1], fw: [0.8, mix(-0.5, 0.7, k), 0.1], g: 'hold' });
  p.hand('L', 0.25 + 0.2 * k, -0.2 + 0.5 * k, 0.15, { at: 'sh', f: [0.6, 0.8, 0], n: [0, 0, 1], g: 'open', e: [1, -0.5, 0] });
  p.set('propR', 'cane'); p.set('propL', 'hat'); p.set('wag', 1);
}

export const STYLES = {
  // Easy, a little cocky: weight on one leg, thumb in a pocket.
  starr: { idle: 'idleB', walk: 'cool', face: { smirk: 0.15 }, tics: ['scratch', 'wipe', 'shrug', 'look'], gest: 0.8,
    stand(p, c) { p.lean(-0.04, 0.04); p.head(-0.03, 0, 0.04); if (c.v % 3 === 0) pockets(p, 0.9); else if (c.v % 3 === 1) { onHips(p, 'L', 0.9); } else crossed(p, 0.9); },
    go(p, c) { p.lean(-0.05, ph(c) * 0.04, ph(c) * 0.12); swing(p, c, 0.22, 0.45, 0.3, 0.5); },
    sitClip: 'lounge', sit(p, c) { p.lean(-0.08); } },
  // Heavy, happy, always half a dog.
  barf: { idle: 'idle', walk: 'walk', run: 'scamper', dog: 1, out: 0.18, face: { smile: 0.3 }, tics: ['scratch', 'sniff', 'yawn', 'tilt', 'pant'], gest: 1, stride: 0.95,
    stand(p, c) { p.lean(0.03, S(c.t * 1.2) * 0.03); p.head(0, 0, S(c.t * 0.7) * 0.08); if (c.v % 2) { onBelly(p, 'L', 0.9); onBelly(p, 'R', 0.9); } else p.arms2(0.3, 0.1, 0.4, { w: 0.7, g: 'relax' }); p.set('wag', 0.25); },
    go(p, c) { const s = ph(c); p.lean(0.06, s * 0.1, s * 0.15); p.head(0, -s * 0.1, -s * 0.08); bounce(p, c, 0.04); swing(p, c, 0.38, 0.5, 0.5, 0.8); p.set('wag', 0.7); if (c.sp > 2.5) p.set('tongue', 1); },
    sit(p, c) { onBelly(p, 'L', 0.8); } },
  // Chin up, quick little steps, a swish in the hips.
  vespa: { idle: 'idleBF', walk: 'flounce', run: 'scurry', face: { smirk: 0.1 }, tics: ['hair', 'huff', 'look', 'nails'], gest: 1.1,
    stand(p, c) { p.lean(-0.06); p.head(-0.08, 0, 0.06); if (c.v % 3 === 0) onHips(p, 'R'); else if (c.v % 3 === 1) crossed(p); else clasp(p, -0.38, 0.2, 0.9); },
    go(p, c) { const s = ph(c); p.tilt(0, s * 0.12 * c.mv, s * 0.06 * c.mv); p.plant = 0; p.lean(-0.08, -s * 0.08, -s * 0.2); p.head(-0.1); swing(p, c, 0.3, 0.35, 0.5, 0.6); },
    sit(p, c) { clasp(p, -0.36, 0.22, 0.9); p.lean(-0.05); } },
  // Prim and mechanical: hands folded, gliding, head in small precise turns.
  dot: { idle: 'standF', walk: 'formal', robot: 1, stride: 0.7, tics: ['tilt', 'look', 'brush'], gest: 0.7, stiff: 1,
    stand(p, c) { p.erect(0.8); p.lean(-0.03); clasp(p, -0.36, 0.22); const n = Math.floor(c.t / 2.5), f = sm((c.t / 2.5 - n) * 6); p.head(0, (wob(n, 1) + (wob(n + 1, 1) - wob(n, 1)) * f) * 0.3); },
    go(p, c) { const h = p.P.h; h[1] += (0.985 - h[1]) * 0.7; h[0] *= 0.3; p.k.fk(); p.erect(0.7); p.lean(0.04); clasp(p, -0.36, 0.22, c.sp > 3 ? 0 : 1); if (c.sp > 3) p.both(0.25, 0.1, 0.3, { ...O.fwd, g: 'open' }); },
    sit(p, c) { p.erect(0.6); clasp(p, -0.34, 0.24); } },
  // A short man strutting like a tall one; sulks when crossed.
  helmet: { idle: 'stand', walk: 'strut', stride: 0.85, out: 0.2, tics: ['huff', 'fistpump', 'look', 'brush'], gest: 1.2,
    stand(p, c) { p.move(0, -0.01, 0); p.feet(0.17, 0, 0, { y: 0.3 }); p.lean(-0.1 + S(c.t * 1.8) * 0.015); p.head(-0.06);
      if (c.mood === 'sad' || c.mood === 'whine' || c.mood === 'annoy' || c.v % 4 === 3) { crossed(p); p.head(0.2, 0.4); } else if (c.v % 2) behind(p); else hipsBoth(p); },
    go(p, c) { const s = ph(c); p.lean(-0.1, s * 0.1, s * 0.28); p.head(-0.05, -s * 0.2); bounce(p, c, 0.05); swing(p, c, 0.42, 0.75, 0.35, 0.9, 'fist'); },
    sit(p, c) { p.both(0.22, 0.15, 0.2, { at: 'hips', ...O.down, g: 'claw', e: [1, 0, -0.3] }); } },
  // Ramrod straight, hands behind the back.
  sandurz: { idle: 'stand', walk: 'formal', tics: ['look', 'brush', 'nod'], gest: 0.6, face: { frown: 0.15 },
    stand(p, c) { p.erect(0.7); p.lean(-0.07); p.head(-0.05); p.shrug(0, -0.1); behind(p); },
    go(p, c) { p.lean(-0.07); p.head(-0.05); if (c.sp < 2.5) behind(p, 0.9); },
    sit(p, c) { p.erect(0.6); p.lean(-0.03); } },
  // Fidgety, chest out, always working the room.
  skroob: { idle: 'idleC', walk: 'brisk', stride: 0.85, tics: ['brush', 'nails', 'shrug', 'look'], gest: 1.3, face: { smirk: 0.2 },
    stand(p, c) { p.lean(-0.08, S(c.t * 1.5) * 0.03); p.move(0, Math.max(0, S(c.t * 3)) * 0.008, 0); if (c.v % 2) p.both(0.09, -0.12, 0.17, { f: [0, 1, 0], n: [-0.5, 0, -1], g: 'hold' }); else hipsBoth(p); },
    go(p, c) { const s = ph(c); p.lean(-0.1, s * 0.06, s * 0.2); bounce(p, c, 0.04); swing(p, c, 0.3, 0.7, 0.9, 0.8); },
    sitClip: 'lounge', sit(p, c) { p.lean(-0.1); } },
  // Stooped and shuffling, wise and wry.
  yogurt: { idle: 'idle', walk: 'trudge', stride: 0.6, tics: ['nod', 'stroke', 'shrug'], gest: 1, face: { squint: 0.2, smile: 0.15 },
    stand(p, c) { p.lean(0.18); p.head(-0.18, 0, 0.06); clasp(p, -0.3, 0.25); },
    go(p, c) { const s = ph(c); p.lean(0.22, s * 0.1, s * 0.1); p.head(-0.2); clasp(p, -0.3, 0.25, 0.9); },
    sit(p, c) { clasp(p, -0.3, 0.25); } },
  // Portly and pleased with himself.
  roland: { idle: 'idle', walk: 'stroll', out: 0.15, tics: ['brush', 'yawn', 'look'], gest: 1.1, face: { smile: 0.2 },
    stand(p, c) { p.lean(-0.1); p.head(-0.06); if (c.v % 2) { onBelly(p, 'L'); onBelly(p, 'R'); } else behind(p); },
    go(p, c) { const s = ph(c); p.lean(-0.1, s * 0.1, s * 0.1); p.head(-0.08); swing(p, c, 0.35, 0.3, 0.4, 0.7); },
    sit(p, c) { onBelly(p, 'L'); onBelly(p, 'R'); } },
  // Nodding off where he stands.
  valium: { idle: 'idle', walk: 'trudge', stride: 0.8, face: { blink: 0.55 }, tics: ['yawn'], gest: 0.3, sleepy: 1, sit(p, c) { doze(p, c, 0.8); },
    stand(p, c) { doze(p, c); }, go(p, c) { p.lean(0.12, ph(c) * 0.08); p.head(0.2); p.arms2(0.1, 0.05, 0.05, { w: 0.8 }); } },
  dink: { takes: false, idle: 'idle', walk: 'funny', stride: 1.1, tics: ['hop', 'look', 'tilt'], gest: 1.3,
    stand(p, c) { p.move(0, Math.abs(S(c.t * 4)) * 0.03, 0); p.lean(0, S(c.t * 4) * 0.08); p.arms2(0.5, 0.2, 0.6, { w: 0.8 }); },
    go(p, c) { march(p, c, 1); bounce(p, c, 0.12); } },
  alien: { idle: 'idle', walk: 'funny', vaude: 1, face: { smile: 0.6 }, tics: ['twirl', 'present'], gest: 1.4,
    stand(p, c) { const s = S(c.t * 5); p.move(s * 0.03, -Math.abs(s) * 0.03, 0); p.lean(-0.1, s * 0.1); onHips(p, 'L'); p.set('wag', 0.5); },
    go(p, c) { march(p, c, 0.8); bounce(p, c, 0.1); p.set('wag', 0.8); },
    // On stage every blow is a step of the routine.
    acts: {
      kick: { full: 1, in: 0.05, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'o', 0.6, 0.9, 1, 0]), s = c.n % 2 ? 'L' : 'R', g = s === 'L' ? -1 : 1;
        p.erect(1); p.free(); p.hipAt(0.88 + k * 0.04, 0); p.lie(-0.2 * k, c.cheat || 0, g * 0.15 * k); p.leg(s, 1.7 * k, 0.35 * k, 0.1, 0.5 * k); p.leg(s === 'L' ? 'R' : 'L', 0, 0.05, 0.2 * (1 - k), 0);
        showArms(p, k, c); p.head(-0.15 * k); p.feel(SHOW); } },
      twirl: { full: 1, f(p, u, c) { const k = bump(u, 0, 1), a = u * TAU * 2;
        p.erect(1); p.free(); p.hipAt(0.88 + k * 0.05, 0); p.lie(0, (c.cheat || 0) + sm(u) * TAU); p.leg('L', 0, 0.03, 0, 0.5 * k); p.leg('R', 0.6 * k, 0.2, 1.3 * k, 0.5);
        p.hand('R', 0.35, 0.1, 0.3, { at: 'sh', up: [0, 0, 1], fw: [C(a), S(a), 0.2], g: 'hold' }); p.hand('L', 0.1, 0.12, 0.02, { at: 'head', f: [-0.5, 0.5, 0.5], n: [0, -1, 0], g: 'cup', e: [1, 0, 0] });
        p.feel(SHOW); p.set('propR', 'cane'); p.set('propL', 'hat'); p.nolook(); } },
      cheerOnce: { full: 1, f(p, u, c) { const k = K(u, [0, 0, 0.1, -0.2, c.h, 1, 'B', 0.8, 1, 1, 0]);
        p.erect(1); p.free(); p.hipAt(0.88 + k * 0.03, 0); p.lie(0, c.cheat || 0); p.lean(-0.2 * k, 0.1 * k); p.head(-0.2 * k); p.leg('L', 0.05, 0.1, 0.05); p.leg('R', 0.45 * sat(k), 0.3 * sat(k), 0.05, -0.3 * sat(k));
        showArms(p, sat(k), c); p.feel({ ...SHOW, jaw: 0.5 }); } },
    } },
  trooper: { idle: 'stand', walk: 'formal', tics: ['look', 'scratch'], gest: 0.6, stand(p, c) { p.erect(0.5); p.lean(-0.04); if (c.v % 3 === 0) behind(p); } },
  officer: { idle: 'stand', walk: 'formal', tics: ['look', 'nod'], gest: 0.7, stand(p, c) { p.erect(0.5); p.lean(-0.05); if (c.v % 2) behind(p); } },
  heavy: { idle: 'idle', walk: 'walk', out: 0.2, tics: ['scratch', 'shrug'], go(p, c) { p.lean(0.04, ph(c) * 0.08, ph(c) * 0.1); swing(p, c, 0.38, 0.4, 0.4, 0.6); } },
  robot: { idle: 'stand', walk: 'formal', robot: 1, stiff: 1, gest: 0.8, stand(p, c) { p.erect(0.8); }, go(p, c) { p.erect(0.6); swing(p, c, 0.2, 0.5, 1.2, 0.9); } },
  // Rooted to the spot: the whole mass heaves and sways.
  blob: { blob: 1, gest: 0, tics: [], face: { frown: 0.3 },
    stand(p, c) { const b = c.beat || 0, t = c.talk ? 1 : 0; p.erect(1, true); p.hipAt(0.9, 0); p.free(); p.lean(S(c.t * 1.3) * 0.04 + b * 0.05, S(c.t * 0.8) * 0.05, S(c.t * 0.5) * 0.08);
      p.arm('L', 0.55, 0.7 + t * 0.3 * S(c.t * 3), 0.9, { g: 'claw' }); p.arm('R', 0.55 + t * 0.3 + b * 0.4, 0.7 + t * 0.3, 0.9 - b * 0.4, { g: 'claw' }); p.set('squash', S(c.t * 1.3) * 0.04 + b * 0.04); },
    acts: { laugh: { up: 1, f(p, u, c) { const b = S(c.s * 16), k = K(u, [0, 0, 0.15, 1, 'o', 0.8, 1, 1, 0]); p.lean(-0.12 * k + b * 0.04, S(c.s * 5) * 0.06); p.head(-0.2 * k);
      p.arms2(0.7 + b * 0.1, 0.8, 0.7, { g: 'open' }); p.set('squash', b * 0.12 * k); p.feel({ smile: 1, jaw: 0.5 + b * 0.3, squint: 0.8 }, k); } } } },
  beast: { takes: false, idle: 'idle', walk: 'walk', out: 0.25, tics: ['sniff', 'scratch'], go(p, c) { p.lean(0.2, ph(c) * 0.12, ph(c) * 0.15); p.head(-0.15); swing(p, c, 0.45, 0.5, 0.4, 0.8, 'claw'); }, stand(p, c) { p.lean(0.15); p.head(-0.1); p.arms2(0.4, 0.2, 0.4, { w: 0.8, g: 'claw' }); } },
  bear: { idle: 'idle', walk: 'walk', out: 0.3, roar: 1, tics: ['sniff', 'scratch'], go(p, c) { p.lean(0.15, ph(c) * 0.14, ph(c) * 0.15); p.head(-0.1); swing(p, c, 0.5, 0.5, 0.4, 0.8, 'claw'); }, stand(p, c) { p.lean(0.1, S(c.t) * 0.04); p.head(-0.1); p.arms2(0.5, 0.3, 0.6, { w: 0.8, g: 'claw' }); } },
  patient: { supine: 1, tics: ['scratch', 'wipe'] },
  prim: { idle: 'standF', walk: 'proud', tics: ['hair', 'look'], stand(p, c) { p.lean(-0.05); if (c.v % 2) onHips(p, 'R'); else clasp(p, -0.38, 0.2); } },
  clergy: { idle: 'stand', walk: 'formal', gest: 0.8, stand(p, c) { clasp(p, -0.3, 0.24); } },
  stunt: { idle: 'idle2', walk: 'cool', tics: ['flex', 'wipe', 'look'], gest: 0.5, stand(p, c) { if (c.v % 2) hipsBoth(p); else crossed(p); } },
  eager: { idle: 'idleC', walk: 'brisk', tics: ['nod', 'look', 'brush'], gest: 1.2, face: { brow: 0.25, smile: 0.15 },
    stand(p, c) { p.erect(0.4); p.lean(0.06); p.move(0, Math.max(0, S(c.t * 2.5)) * 0.006, 0); if (c.v % 2) clasp(p, -0.3, 0.24, 0.9); } },
  lady: { idle: 'idleBF', walk: 'proud', out: 0.22, tics: ['hair', 'huff', 'stroke'], gest: 1.3, face: { smirk: 0.3 },
    stand(p, c) { p.lean(-0.08, S(c.t * 1.5) * 0.04); p.head(-0.08, 0, 0.08); hipsBoth(p); },
    go(p, c) { const s = ph(c); p.lean(-0.06, s * 0.1, s * 0.15); swing(p, c, 0.45, 0.4, 0.5, 0.7); } },
  anchor: { idle: 'stand', walk: 'formal', tics: ['nod', 'brush'], gest: 0.9, face: { smile: 0.5, brow: 0.3 },
    stand(p, c) { p.erect(0.6); p.head(-0.04, 0, 0.05); clasp(p, -0.28, 0.26); }, sit(p, c) { p.erect(0.6); p.both(0.12, -0.3, 0.36, { ...O.down, g: 'relax' }); } },
  // A gangster with servos: thumbs in the lapels, head in clicks.
  vinnie: { idle: 'stand', walk: 'cool', robot: 1, stiff: 1, mooch: 1, gest: 1, tics: ['brush', 'tilt'], face: { smirk: 0.4 },
    stand(p, c) { p.erect(0.7); p.lean(-0.06); const n = Math.floor(c.t / 2), f = sm((c.t / 2 - n) * 8); p.head(0.04, (wob(n, 3) + (wob(n + 1, 3) - wob(n, 3)) * f) * 0.25, 0.06); p.both(0.1, -0.14, 0.17, { f: [0, 1, 0], n: [-0.5, 0, -1], g: 'hold' }); },
    go(p, c) { p.erect(0.5); swing(p, c, 0.2, 0.5, 0.8, 0.8); } },
  man: { tics: ['look', 'scratch', 'shrug', 'brush'] },
  woman: { tics: ['look', 'hair', 'shrug', 'nails'] },
};

export function doze(p, c, k = 1) {
  // the head sinks slowly, then jerks back up
  const u = (c.t / 4.5) % 1, d = u < 0.85 ? sm(u / 0.85) : 1 - sm((u - 0.85) / 0.06);
  p.lean((0.06 + d * 0.14) * k, S(c.t * 0.9) * 0.05 * k); p.head((0.1 + d * 0.5) * k, 0, 0.15 * d * k); p.shrug(-0.06 * k);
  if (p.lower && !c.seat) p.move(S(c.t * 0.9) * 0.02 * k, -0.03 * d * k, 0);
  p.feel({ blink: 0.5 + 0.5 * d, aa: 0.2 * d }, k);
}

// Small business for idle moments.
export const TICS = {
  look: (p, u, c) => { p.head(-0.03, S(u * Math.PI * 2) * 0.7); },
  tilt: (p, u, c) => { p.head(0, 0.1, 0.35); p.set('ears', 1); p.feel({ brow: 0.6 }); },
  hair: (p, u, c) => p.hand('R', 0.11, -0.02 - u * 0.08, -0.04, { at: 'head', f: [0, 1, -0.2], n: [-1, 0, 0], g: 'relax', e: [1, -1, 0.3] }),
  huff: (p, u, c) => { p.shrug(0.15 * S(u * Math.PI)); p.head(-0.1, 0.5); crossed(p); p.feel({ frown: 0.5, pout: 0.4 }); },
  nails: (p, u, c) => { p.head(0.3); p.hand('R', 0.1, -0.15, 0.3, { f: [-0.5, 0.6, -0.5], n: [0, -0.5, -1], g: 'claw' }); },
  brush: (p, u, c) => { p.head(0.3, 0.3); p.hand('R', -0.08, -0.1 - Math.abs(S(u * 12)) * 0.1, 0.18, { ...O.self, g: 'flat' }); },
  pant: (p, u, c) => { p.set('tongue', 1); p.set('wag', 0.8); p.shrug(S(c.t * 18) * 0.03); p.feel({ aa: 0.4 + S(c.t * 18) * 0.1, smile: 0.6 }); },
  stroke: (p, u, c) => p.hand('R', 0.01, -0.13 - (u * 2 % 1) * 0.06, 0.06, { at: 'head', f: [-0.3, 1, 0], n: [0, 0, -1], g: 'cup' }),
  hop: (p, u, c) => { const j = Math.abs(S(u * Math.PI * 2)); p.move(0, j * 0.2, 0); p.free(); p.legs2(0.3 * j, 0.1, 0.6 * j, 0.4); p.arms2(0.5 + 1.5 * j, 0.2, 0.3); },
};
