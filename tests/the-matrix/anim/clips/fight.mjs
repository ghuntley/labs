// Combat stances and footwork.
import { over, env, def, variant, section, procGait, live, planted, breathe, nudge, S, P, mir, GUARD, GUARD_B, GUARD_A, GUARD_ONE, DOWN, DOWNED, O, W, H, Air, UP, DN, FW, add, mocap, texture, B, solve } from './common.mjs';
section('fight');

const TEXB = [B.spine, B.chest, B.upperChest, B.neck, B.head];
// Flowing guard: weight rocks between the feet and the hands circle.
// Several cycles per loop, each a little different, so the rhythm does not tick like a clock.
function stance(base, o = {}) {
  return m => planted(live(m.dur, base, (s, u) => {
    const n = o.n || 1, vary = n > 1 ? 0.85 + 0.25 * S(u, 1, 0.1) : 1, sway = n > 1 ? S(u, 1, 0.35) : 0;
    const a = S(u, n), b = S(u, n, 0.25), k = (o.k ?? 1) * vary;
    s.hip = add(s.hip, [0.012 * b * k + 0.012 * sway * (o.k ?? 1), -0.018 * (0.5 + 0.5 * a) * k, 0.025 * b * k]);
    s.rot = add(s.rot, [1.5 * a * k, 4 * b * k + 3 * sway, 0]);
    s.spine = add(s.spine, [2 * a * k, -3 * b * k - 2 * sway, 1.5 * a * k]);
    if (!o.stillL) nudge(s.L, [0.03 * b * k, 0.035 * a * k + 0.02 * sway * (o.k ?? 1), 0.04 * b * k]);
    if (!o.stillR) nudge(s.R, [-0.02 * a * k, 0.025 * S(u, n, 0.4) * k, 0.03 * a * k]);
    breathe(s, u, 1.5, n);
  }, { fps: 20, tex: 'am2_E8_Bounce', texAt: 1, texK: 0.5, texBones: TEXB }));
}
const LONG = { dur: 6.4 };
def('fight_idle', stance(GUARD, { n: 4 }), LONG);
def('fight_idle_b', stance(GUARD_B, { k: 1.2, n: 4 }), LONG);
def('fight_idle_agent', stance(GUARD_A, { k: 0.45, n: 4 }), LONG);
// Street brawlers: square, hunched, fists up by the cheeks.
export const BRAWL = P(GUARD, { hip: [0, 0.88, -0.02], rot: [8, -25, 0], spine: [12, 12, 0], head: [8, 0, 0], sh: [6, 8, 6, 8],
  L: O([0.14, 1.4, 0.36], { pole: [0.4, -1, 0], dir: [-0.1, 1, 0.4], palm: [-1, 0, -0.2], f: 'fist' }),
  R: O([-0.14, 1.4, 0.2], { pole: [-0.4, -1, -0.2], dir: [0.1, 1, 0.3], palm: [1, 0, -0.3], f: 'fist' }),
  fL: { at: [0.16, 0, 0.24], yaw: -8 }, fR: { at: [-0.2, 0, -0.24], yaw: -50 } });
variant('fight_idle_brawl', stance(BRAWL, { k: 1.3, n: 4 }), { dur: 4.8, loop: true });
// A looser, wider brawler with the hands low and open.
variant('fight_idle_brawl2', stance(P(BRAWL, { hip: [0, 0.84, 0], rot: [12, -15, 0], spine: [14, 8, 0], head: [0, 0, 0],
  L: O([0.32, 1.15, 0.36], { pole: [1, -0.6, -0.4], dir: [-0.2, 0.3, 1], palm: [-1, -0.3, 0], f: 'claw' }),
  R: O([-0.32, 1.12, 0.28], { pole: [-1, -0.6, -0.4], dir: [0.2, 0.3, 1], palm: [1, -0.3, 0], f: 'claw' }),
  fL: { at: [0.24, 0, 0.2], yaw: 5 }, fR: { at: [-0.26, 0, -0.2], yaw: -35 } }), { k: 1.1, n: 3 }), { dur: 6, loop: true });
export const BLOCK = P(GUARD, { hip: [0, 0.82, -0.06], rot: [8, -25, 0], spine: [12, 10, 0], head: [10, 0, 0], sh: [8, 8, 8, 8],
  L: O([0.07, 1.42, 0.3], { pole: [0.2, -1, 0.3], dir: [-0.25, 1, 0.1], palm: [-0.6, 0, -0.8], f: 'fist' }),
  R: O([-0.07, 1.4, 0.27], { pole: [-0.2, -1, 0.3], dir: [0.25, 1, 0.1], palm: [0.6, 0, -0.8], f: 'fist' }) });
def('guard', stance(BLOCK, { k: 0.4 }));
// The head wanders off to take in the room while the hand stays ready.
def('guard_one', m => {
  const s = stance(P(GUARD_ONE, { ch: { look: 0.3 } }), { k: 0.5, stillR: 1 })({ dur: 6 });
  return over(s, 1, (e, k, t) => { const y = 35 * env(t, 1.5, 2.3, 3.2, 4) - 20 * env(t, 4.2, 4.8, 5.2, 5.9); e.turn('neck', [0, y * 0.4, 0]); e.turn('head', [0, y * 0.6, 0]); });
}, { dur: 6 });

// Morpheus's one-legged crane stance: left knee out, left hand dropped from a raised elbow, right hand low.
export const CRANE = P(GUARD, { hip: [-0.08, 0.92, 0], rot: [0, -10, -3], spine: [-2, 8, 4],
  L: O([0.1, 1.4, 0.24], { pole: [1, 0.1, 0], dir: [-0.6, -0.7, 0.4], palm: [0, -0.5, -0.8], f: 'knife' }),
  R: O([-0.12, 1.1, 0.18], { pole: [-1, 0, -0.3], dir: [0.9, -0.3, 0.3], palm: [0, -0.2, -1], f: 'knife' }),
  fL: Air([0.2, 0.46, 0.16], { pitch: 40, yaw: 30, pole: [0.8, 0.6, 0.8] }), fR: { at: [-0.1, 0, 0], yaw: -25 } });
def('stance_crane', m => stance(CRANE, { k: 0.5 })(m).ch('plantL', 0), { dur: 2, loop: true });
// Neo's reset in the dojo: deep stance, left arm flung high, right arm hanging long.
export const WIDE = P(GUARD, { hip: [0, 0.78, 0], rot: [2, -25, 0], spine: [0, 18, -4],
  L: O([0.48, 1.74, 0.12], { pole: [0.5, -1, 0], dir: [0.6, 0.8, 0.2], palm: [0, 0, 1], f: 'knife' }),
  R: O([-0.26, 0.8, 0.2], { pole: [-0.5, 0, -1], dir: [0, -1, 0.3], palm: [1, 0, 0], f: 'knife' }),
  fL: { at: [0.22, 0, 0.38], yaw: 5 }, fR: { at: [-0.3, 0, -0.38], yaw: -60 } });
def('stance_wide', stance(WIDE, { k: 0.6 }), { dur: 2, loop: true });

// Shuffle footwork: the leading foot steps out and the trailing foot follows.
function shuffle(dir, v, o = {}) {
  return m => {
    const base = o.base || GUARD;
    const lead = dir === 0 || dir > 0 && dir < 3 ? 0 : 1; // left leads forward and left
    const offs = lead === 0 ? [0.55, 0.1] : [0.1, 0.55];
    const s = procGait({ dur: m.dur, v, dir, base, duty: 0.58, lift: 0.06, offs, bob: 0.02, bobPh: 0.1, sway: 0.012, twist: 3, roll: 1, heel: 8,
      mod: (sp, u, st, c) => { nudge(sp.L, [0, 0.02 * c, 0.03 * c]); nudge(sp.R, [0, -0.015 * c, -0.02 * c]); sp.spine[0] += 2 * c; } });
    texture(s, mocap('am2_E4_QuickAdvance').cut(0.5, 1.5), 0.5, TEXB);
    m.info.v = v; if (dir) m.info.dir = +dir.toFixed(3); return s;
  };
}
def('fight_walk', shuffle(0, 1.3));
def('fight_back', shuffle(Math.PI, 1.2));
def('fight_strafe_l', shuffle(Math.PI / 2, 1.2));
def('fight_strafe_r', shuffle(-Math.PI / 2, 1.2));

def('stunned', m => planted(live(m.dur, P(GUARD, { hip: [0, 0.88, -0.05], rot: [-4, -15, 0], spine: [14, 5, 0], look: null, head: [18, 0, 8],
  L: H([0.3, 1.0, 0.15], { f: 'relaxed' }), R: H([-0.3, 0.98, 0.1], { f: 'relaxed' }), ch: { look: 0, face: 1 } }), (s, u) => {
  const a = S(u), b = S(u, 1, 0.25);
  s.hip = add(s.hip, [0.07 * a, -0.02 * Math.abs(b), 0.04 * b]);
  s.spine = add(s.spine, [6 * b, 8 * a, 10 * a]); s.head = add(s.head, [6 * S(u, 1, 0.1), 15 * S(u, 1, 0.15), 10 * S(u, 1, 0.2)]);
  nudge(s.L, [0.06 * S(u, 1, -0.1), 0.03 * b, 0.05 * b]); nudge(s.R, [0.06 * S(u, 1, -0.1), -0.03 * b, -0.05 * b]);
}, { fps: 20 })), { face: 'pain' });

def('down', m => live(m.dur, DOWNED, (s, u) => { breathe(s, u, 3); s.head[1] += 8 * S(u); }, { fps: 15 }), { face: 'pain', kind: 'down', noik: 1 });
