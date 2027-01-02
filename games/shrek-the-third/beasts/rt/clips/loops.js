// Looping stances and activities.
import { C, SIDE, arm, pole, wrist, grip, foot, arms, poles, grips, wrists, feet, hips, hipR, spine, chest, head, body, shrug, reach, reach2, fist, open, relax, point, hold, fists, opens, sin, cos, abs, clamp, lerp, sm, PI, TAU, wob, osc, other, armAdd, E, bump } from '../clipkit.js';
import { stand, handsHips, handsBack, handsFront, crossArms, guardArms, carryArms, carryOver, sneakArms, seated, floorSit, lying, kneel, fight, down, seatH, sitY } from './stances.js';

const L = {};
const loop = (name, fn, o = {}) => { L[name] = Object.assign(fn, o); };
const cyc = (t, d) => ((t / d) % 1 + 1) % 1;
const S2 = (f) => { f('L', 1, 0); f('R', -1, 1); };

// ---------------------------------------------------------------- idles
loop('idle', stand);
loop('idle_happy', (P, t, c) => { stand(P, t, c); const b = abs(sin(t * TAU / 1.5)); P[C.hy] += b * 0.03 - 0.01; P[C.sz] += sin(t * TAU / 3) * 0.06; P[C.nz] = -sin(t * TAU / 3) * 0.1; P[C.cx] -= 0.06; arms(P, 0.3, -0.85 + b * 0.05, 0.15); grips(P, 0.3); P[C.awL] = P[C.awR] = 0; poles(P, 0.4, -0.2, -1); wrists(P, 0.1); P[C.fpL] = P[C.fpR] = b * 0.15; P[C.wag] = 1; P[C.ear] = 0.6; c.face = 'smile'; c.faceW = 0.7; });
loop('idle_sad', (P, t, c) => { stand(P, t, c); spine(P, 0.2, 0, 0); chest(P, 0.15); head(P, 0.35 + sin(t * 1.5) * 0.03, sin(t * 0.8) * 0.1, 0.05); shrug(P, -0.05, 0.2); arms(P, 0.05, -0.95, 0.18); P[C.awL] = P[C.awR] = 0; poles(P, 0.3, 0, -1); wrists(P, 0.1); grips(P, 0.3); P[C.hy] = -0.04; P[C.ear] = -1; P[C.tailUp] = -1; P[C.look] = 0.4; c.face = 'sad'; c.faceW = 0.8; });
loop('idle_proud', (P, t, c) => { stand(P, t, c); handsHips(P, c.R); spine(P, -0.08); chest(P, -0.12 - sin(t * 1.6) * 0.02); head(P, -0.15, 0.3 * sin(t * 0.8), 0); shrug(P, 0.03, -0.15); feet(P, 0.14, 0, 0, 0, 0.3); P[C.hy] = 0; P[C.tailUp] = 1; P[C.ear] = 0.6; c.face = 'smirk'; c.faceW = 0.6; }, { hands: 1 });
loop('idle_nervous', (P, t, c) => { stand(P, t, c); const j = sin(t * 31) * 0.006; S2((s, k, i) => { reach(P, c.R, s, 'mid', 0.07, -0.55 + sin(t * 9 + i * 3) * 0.025, 0.3); pole(P, s, 0.7, -1, -0.3); grip(P, s, 0.6); }); shrug(P, 0.16, 0.15); spine(P, 0.1, sin(t * 2) * 0.08); head(P, 0.05, sin(t * 2.1) * 0.5 * sm(0.2, 0.6, abs(sin(t * 0.7))), 0); P[C.hx] = sin(t * 4) * 0.03 + j; P[C.hy] = -0.05; feet(P, -0.02, 0, 0, 0, -0.15); P[C.knL] = P[C.knR] = -0.3; P[C.ear] = -0.7; c.face = 'fear'; c.faceW = 0.45; }, { hands: 1 });
loop('idle_angry', (P, t, c) => { stand(P, t, c); const b = sin(t * 4.2); arms(P, 0.36, -0.82, 0.22); P[C.awL] = P[C.awR] = 0; poles(P, 1, 0, -0.6); wrists(P, 0.2); fists(P); shrug(P, 0.14 + b * 0.04, 0.12); spine(P, 0.16); chest(P, 0.05 + b * 0.03); head(P, -0.12); P[C.hy] = -0.07; feet(P, 0.15, 0, 0, 0, 0.25); P[C.hx] = sin(t * 40) * 0.003; P[C.ear] = -1; c.face = 'angry'; }, { hands: 1 });
loop('sneak_idle', (P, t, c) => { hips(P, 0, -0.3, -0.05); hipR(P, 0.15, 0.2); spine(P, 0.3, -0.1); head(P, -0.1, sin(t * 1.3) * 0.5 - 0.1); sneakArms(P, c.R, t, sin(t * 2) * 0.5); foot(P, 'L', 0.1, 0, 0.22, 0, 0.2); foot(P, 'R', 0.1, 0, -0.22, 0.5, 0.4); P[C.ear] = -0.5; }, { hands: 1 });
loop('sneak_wall', (P, t, c) => { hips(P, 0, -0.06, -0.12); spine(P, -0.08); chest(P, -0.05 - abs(sin(t * 2)) * 0.03); head(P, 0, sin(t * 1.05) > 0 ? 1.1 * sm(0, 0.3, sin(t * 1.05)) : -1.1 * sm(0, 0.3, -sin(t * 1.05))); arms(P, 0.55, -0.6, -0.25); poles(P, 0.5, 0, -1); wrists(P, -0.6, 0); opens(P); P[C.awL] = P[C.awR] = 1; feet(P, 0.12, 0, -0.05, 0, 0.6); P[C.look] = 0; c.face = 'fear'; c.faceW = 0.4; }, { hands: 1 });
loop('listen', (P, t, c) => { stand(P, t, c); const n = bump(cyc(t, 4), 0.1, 0.3) + bump(cyc(t, 4), 0.3, 0.45) * 0.6; P[C.nx] += n * 0.14 + 0.03; P[C.nz] = 0.08; P[C.sx] += 0.04; if (c.seed % 3 === 0 && !c.R.style.stance) handsBack(P, c.R); });
loop('arms_crossed', (P, t, c) => { stand(P, t, c); crossArms(P, c.R); P[C.cx] = -0.06; P[C.sx] = -0.02; feet(P, 0.1, 0, 0, 0, 0.2); P[C.fpR] = 0; }, { hands: 1, arms: 1 });
loop('hands_hips', (P, t, c) => { stand(P, t, c); handsHips(P, c.R); feet(P, 0.1, 0, 0, 0, 0.25); P[C.cx] -= 0.05; }, { hands: 1, arms: 1 });
loop('think', (P, t, c) => { stand(P, t, c); thinkPose(P, c.R, t); c.face = 'confused'; c.faceW = 0.35; }, { hands: 1 });
export function thinkPose(P, R, t) { reach(P, R, 'R', 'chin', 0.15, -0.25, 0.15); pole(P, 'R', 0.3, -1, 0.2); grip(P, 'R', 0.7, 0.6); wrist(P, 'R', 0.3, 0); reach(P, R, 'L', 'mid', -0.25, -0.55, 0.25); pole(P, 'L', 0.6, -1, 0); grip(P, 'L', 0.5); head(P, -0.08, 0.15, 0.12 + sin(t * 1.5) * 0.03); P[C.look] = 0.3; }
loop('lean', (P, t, c) => { stand(P, t, c); hips(P, -0.1, -0.04, 0); hipR(P, 0, 0, -0.1); spine(P, 0, 0, -0.12); head(P, 0, -0.2, 0.15); crossArms(P, c.R); foot(P, 'L', -0.12, 0, 0.05, 0, 0.2); foot(P, 'R', -0.12, 0.02, 0.15, 0.5, -0.2); }, { hands: 1 });
loop('sleep_stand', (P, t, c) => { const b = sin(t * TAU / 4); stand(P, t, c); spine(P, 0.12 + b * 0.05, 0, sin(t * 0.8) * 0.05); chest(P, 0.1); head(P, 0.45 + b * 0.1, 0.1, 0.25); arms(P, 0.12, -0.95, 0.15); P[C.awL] = P[C.awR] = 0; shrug(P, b * 0.05); P[C.hy] = -0.05; P[C.shut] = 1; P[C.jaw] = 0.15 + b * 0.12; P[C.look] = 0; c.face = 'sleep'; });

// ---------------------------------------------------------------- talk loops (explicit)
const talkLoop = (name, f, face) => loop(name, (P, t, c) => { stand(P, t, c); const b = Math.exp(-((t * f.rate) % 1) * 4), g = wob(t * 0.9, 1), g2 = wob(t * 0.8, 5); f.fn(P, t, c, b, g, g2); P[C.nx] += b * 0.06; if (!c.a?.speaking) P[C.jaw] = Math.max(0, sin(t * 13) * sin(t * 4.8)) * 0.5; if (face) { c.face = face; c.faceW = 0.7; } }, { hands: 1 });
const ga = (P, s, x, y, z, tw = -1.2, cu = 0.2) => { arm(P, s, x, y, z); P[SIDE[s].aw] = 0; pole(P, s, 0.5, -1, -0.5); wrist(P, s, 0, tw); grip(P, s, cu); };
talkLoop('talk', { rate: 1.5, fn: (P, t, c, b, g, g2) => { ga(P, 'R', 0.25 + g * 0.2, -0.5 + g2 * 0.15 + b * 0.06, 0.55); ga(P, 'L', 0.2, -0.7 + g * 0.1, 0.4); P[C.sy] = g * 0.1; } });
talkLoop('talk_calm', { rate: 1, fn: (P, t, c, b, g) => { ga(P, 'R', 0.15 + g * 0.1, -0.62 + b * 0.04, 0.45); P[C.nz] = 0.06; } });
talkLoop('talk_excited', { rate: 2.5, fn: (P, t, c, b, g, g2) => { ga(P, 'R', 0.45 + g * 0.3, -0.15 + g2 * 0.4 + b * 0.1, 0.5, -1, 0.05); ga(P, 'L', 0.45 - g * 0.3, -0.2 - g2 * 0.4 + b * 0.1, 0.5, -1, 0.05); P[C.hy] += b * 0.03; P[C.sy] = g * 0.2; } }, 'grin');
talkLoop('talk_angry', { rate: 2.5, fn: (P, t, c, b, g, g2) => { ga(P, 'R', 0.15, -0.2 - b * 0.15, 0.8, 0, 1); P[C.ptR] = 1; ga(P, 'L', 0.35, -0.55 - b * 0.1, 0.4, 0, 1); P[C.sx] = 0.15; shrug(P, 0.1, 0.1); } }, 'angry');
talkLoop('talk_sly', { rate: 0.8, fn: (P, t, c, b, g, g2) => { ga(P, 'R', 0.1, -0.35, 0.55, -0.5 + sin(t * 3) * 0.6, 0.5); reach(P, c.R, 'L', 'hip', 0.03, 0, 0); pole(P, 'L', 1, 0, -0.4); P[C.sx] = 0.1; P[C.sy] = -0.15; P[C.nz] = 0.12; } }, 'smirk');

// ---------------------------------------------------------------- sitting, lying
loop('sit', (P, t, c) => { seated(P, t, c); P[C.ny] = wob(t * 0.3, c.seed) * 0.15; P[C.sx] += (c.R.style.lean || 0) + (c.R.style.slouch ? 0.1 : 0); });
loop('sit_talk', (P, t, c) => { seated(P, t, c, { lean: 0.08 }); if (!c.a?.speaking) { const g = wob(t, 2); ga(P, 'R', 0.2 + g * 0.15, -0.45 + g * 0.1, 0.55); P[C.jaw] = Math.max(0, sin(t * 12) * sin(t * 3.7)) * 0.4; } P[C.nz] = sin(t * 1.3) * 0.05; });
loop('sit_eat', (P, t, c) => { seated(P, t, c, { lean: 0.15 }); const u = cyc(t, 1.5), up = sm(0.1, 0.4, u) * (1 - sm(0.55, 0.85, u)); const a = c.R.at('R', 'mouth', 0.1, -0.2, 0.2); arm(P, 'R', lerp(0.05, a[0], up), lerp(-0.6, a[1], up), lerp(0.6, a[2], up)); P[C.awR] = 1; grip(P, 'R', 0.7); pole(P, 'R', 0.5, -1, 0); arm(P, 'L', 0.05, -0.6, 0.6); P[C.jaw] = u > 0.3 && u < 0.5 ? 0.6 * bump(u, 0.3, 0.5) : u > 0.5 || u < 0.1 ? 0.12 * abs(sin(t * 14)) : 0; P[C.nx] = 0.15 - up * 0.1; }, { hands: 1 });
loop('sit_floor', (P, t, c) => { floorSit(P, t, c); P[C.ny] = wob(t * 0.3, c.seed) * 0.15; });
loop('sit_slump', (P, t, c) => { seated(P, t, c, { lean: 0.3 }); P[C.hz] = 0.12; P[C.hrx] = -0.35; P[C.hy] -= 0.04; spine(P, 0.3); chest(P, 0.25); head(P, 0.3 + sin(t) * 0.03, 0, 0.1); shrug(P, 0.05, 0.25); arms(P, 0.25, -0.92, 0.2); wrists(P, 0.2, 0); P[C.fzL] += 0.25; P[C.fzR] += 0.3; P[C.fxL] += 0.1; P[C.fxR] += 0.1; P[C.look] = 0.5; c.face = 'bored'; c.faceW = 0.6; });
loop('meditate', (P, t, c) => { floorSit(P, t, c); const b = sin(t * TAU / 4); spine(P, 0.02 + b * 0.02); hipR(P, -0.05); head(P, 0.05); S2(s => { arm(P, s, 0.42, -0.68, 0.42); wrist(P, s, -0.2, -1.6); grip(P, s, 0.5, 0, 0.9); pole(P, s, 0.6, -0.2, -1); }); P[C.shut] = 1; P[C.look] = 0; if (c.R.style.float) P[C.gy] = 0.25 + b * 0.05; }, { hands: 1 });
loop('lie', (P, t, c) => { lying(P, t, c, seatH(c, 0.5)); const b = sin(t * 1.6); P[C.cx] = -b * 0.02; reach(P, c.R, 'L', 'belly', 0.1, 0, 0.05); reach(P, c.R, 'R', 'belly', 0.05, 0.08, 0.08); poles(P, 1, 0, -0.3); });
loop('lie_front', (P, t, c) => { lying(P, t, c, seatH(c, 0.5), { front: 1 }); head(P, -0.2, 1.2, 0); arms(P, 0.55, 0.45, 0.1); poles(P, 1, -0.5, 0); P[C.fpL] = P[C.fpR] = 1.2; });
loop('down', (P, t, c) => { down(P, t, c); P[C.cx] = sin(t * 3) * 0.03; c.face = 'dizzy'; c.faceW = 0.8; });
loop('swoon', (P, t, c) => { lying(P, t, c, c.seat ? seatH(c) : 0, { turn: 0.6 }); reach(P, c.R, 'R', 'face', 0.2, 0.75, 0.1); pole(P, 'R', 1, 0.3, 0); wrist(P, 'R', 0.8, 0); arm(P, 'L', 0.8, -0.4, 0); foot(P, 'L', 0.05, 0.3, 0.1, 0.6); P[C.shut] = 0.8; P[C.jaw] = 0.15; P[C.sz] = 0.1; c.face = 'sleep'; c.faceW = 0.6; });
loop('kneel', (P, t, c) => { kneel(P, t, c, c.data?.both); P[C.cx] = sin(t * 2) * 0.015; });
loop('cower', (P, t, c) => { const j = sin(t * 38) * 0.012; hips(P, j, -0.5, -0.1); hipR(P, 0.3); spine(P, 0.45, 0, j * 3); chest(P, 0.2); head(P, 0.1); feet(P, 0.12, 0, 0.05, 0.3, 0.2); S2((s, k, i) => { reach(P, c.R, s, 'top', 0.6, -0.2 + (i ? 0 : 0.1), 0.5); pole(P, s, 0.5, -0.5, 1); grip(P, s, 0.4); }); shrug(P, 0.25, 0.2); P[C.look] = 0.3; P[C.ear] = -1; c.face = 'fear'; }, { hands: 1 });

// ---------------------------------------------------------------- emoting loops
loop('cheer', (P, t, c) => { const u = cyc(t + c.seed * 0.13, 0.6), j = sin(u * PI); hips(P, 0, -0.1 + j * 0.16, 0); const air = Math.max(0, j - 0.55) * 0.25; feet(P, 0.1, air, 0, air * 3, 0.2); const alt = sin(t * TAU / 1.2); S2((s, k) => { arm(P, s, 0.45 + 0.1 * alt * k, 0.82 + 0.12 * j * (k > 0 ? 1 : 0.8), 0.15); pole(P, s, 1, -0.5, 0); grip(P, s, c.seed % 2 ? 1 : 0.1); }); spine(P, -0.08, alt * 0.1); head(P, -0.2); c.face = 'grin'; P[C.jaw] = 0.3 * j; P[C.wag] = 1; }, { hands: 1 });
loop('clap', (P, t, c) => { stand(P, t, c); const k = abs(sin(t * TAU * 2)); S2(s => { reach(P, c.R, s, 'mid', 0.07 + k * 0.2, -0.3, 0.55); pole(P, s, 0.7, -1, -0.2); grip(P, s, 0.1, 0, 0.1); wrist(P, s, 0, 0, 0.5); }); P[C.hy] -= 0.01 * k; c.face = 'smile'; }, { hands: 1, arms: 1 });
loop('laugh_loop', (P, t, c) => laughPose(P, t, c, 1), { hands: 1 });
export function laughPose(P, t, c, k = 1) { const b = sin(t * 26) * 0.5 + 0.5, sw = sin(t * 2.5); stand(P, t, c); spine(P, (-0.12 + sw * 0.14) * k); chest(P, -0.1 * k + b * 0.05 * k); head(P, (-0.3 + sw * 0.15) * k + b * 0.05, 0, sw * 0.08); shrug(P, b * 0.1 * k); S2(s => { reach(P, c.R, s, 'belly', 0.22, 0.02, 0.02); pole(P, s, 1, -0.3, -0.5); grip(P, s, 0.3); }); P[C.hy] = -0.04 - b * 0.012; c.face = 'laugh'; }
loop('cry', (P, t, c) => { const b = sin(t * 15) * 0.5 + 0.5, h = sm(0.3, 1, sin(t * 2.1)); spine(P, 0.25 + h * 0.05); chest(P, 0.15); head(P, 0.3 + b * 0.03 * h); shrug(P, 0.1 + b * 0.1 * h, 0.2); S2(s => { reach(P, c.R, s, 'eye', 0.2, -0.45, 0.15); pole(P, s, 0.4, -1, 0.2); grip(P, s, 0.6); }); P[C.hy] = -0.05; P[C.look] = 0; c.face = 'cry'; }, { hands: 1 });
loop('beg', (P, t, c) => { const b = sin(t * TAU); hips(P, 0, -0.12, 0); spine(P, 0.2 + b * 0.04); head(P, -0.35); S2(s => { reach(P, c.R, s, 'mid', 0.06, -0.15 + b * 0.07, 0.55); pole(P, s, 0.6, -1, 0); grip(P, s, 0.6); wrist(P, s, 0, 0, 0.6); }); feet(P, 0.05, 0, 0, 0, 0); c.face = 'pleading'; }, { hands: 1 });
loop('sing', (P, t, c) => { stand(P, t, c); const u = t * TAU / 3, s1 = sin(u), s2 = sin(u * 2); spine(P, -0.06, s1 * 0.15, s1 * 0.06); chest(P, -0.1); head(P, -0.18 + s2 * 0.05, s1 * 0.2, -s1 * 0.1); arm(P, 'R', 0.6 + s1 * 0.2, 0.1 + s2 * 0.25, 0.55); wrist(P, 'R', -0.3, -1.4); grip(P, 'R', 0.1); pole(P, 'R', 0.5, -1, -0.3); P[C.awR] = 0; reach(P, c.R, 'L', 'chest', 0.1, 0, 0.05); pole(P, 'L', 1, -0.6, 0); grip(P, 'L', 0.15); if (!c.a?.speaking) P[C.jaw] = 0.35 + 0.3 * sin(t * 5) * sin(t * 1.3); P[C.hx] = s1 * 0.04; c.face = 'awe'; c.faceW = 0.5; }, { hands: 1 });
loop('flex', (P, t, c) => { const b = sin(t * TAU / 2), p = sm(-0.2, 0.6, sin(t * TAU)); hips(P, 0, -0.08, 0); hipR(P, 0, b * 0.3); spine(P, 0.05, b * 0.2); chest(P, -0.1 + p * 0.1); S2(s => { arm(P, s, 0.55, 0.42 + p * 0.05, 0.12); pole(P, s, 1, -0.6, 0); fist(P, s); wrist(P, s, 0.5, 0); }); feet(P, 0.2, 0, 0, 0, 0.35); head(P, 0, -b * 0.4); shrug(P, 0.1); c.face = 'grin'; }, { hands: 1 });
loop('hands_up', (P, t, c) => { const j = sin(t * 25) * 0.01; arms(P, 0.5 + j, 0.55, 0.15); poles(P, 1, -1, 0); opens(P); wrists(P, -0.2, 1.5); spine(P, -0.06); shrug(P, 0.12); P[C.hy] = -0.03; c.face = 'fear'; c.faceW = 0.7; }, { hands: 1, arms: 1 });
loop('dizzy', (P, t, c) => { const u = t * TAU / 2; hips(P, cos(u) * 0.07, -0.08, sin(u) * 0.05); spine(P, sin(u + 1) * 0.14, 0, cos(u + 1) * 0.16); head(P, sin(u + 2) * 0.2, 0, cos(u + 2) * 0.3); arms(P, 0.4, -0.8, 0.1); P[C.azL] += sin(u) * 0.2; P[C.azR] -= sin(u) * 0.2; feet(P, 0.14, 0, 0, 0, 0.3); P[C.look] = 0; c.face = 'dizzy'; });
loop('stunned', (P, t, c) => { L.dizzy(P, t * 1.33, c); P[C.hy] = -0.14; P[C.sx] += 0.15; reach(P, c.R, 'R', 'top', 0.5, -0.3, 0.3); pole(P, 'R', 1, 0, 0.5); c.face = 'dizzy'; }, { hands: 1 });

// dances
loop('dance', (P, t, c) => { const u = t * TAU / 1.6, s1 = sin(u), b = abs(sin(u * 2)); // side step and swing
  hips(P, s1 * 0.14, -0.1 + b * 0.06 - 0.03, 0); hipR(P, 0.05, s1 * 0.3, -s1 * 0.1); spine(P, 0.05, -s1 * 0.35, s1 * 0.12); head(P, b * 0.1 - 0.05, -s1 * 0.1, -s1 * 0.1);
  foot(P, 'L', 0.12 + Math.max(0, s1) * 0.15, Math.max(0, sin(u * 2)) * 0.08 * (s1 > 0 ? 1 : 0), 0, 0, 0.3); foot(P, 'R', 0.12 + Math.max(0, -s1) * 0.15, Math.max(0, sin(u * 2)) * 0.08 * (s1 < 0 ? 1 : 0), 0, 0, 0.3);
  S2((s, k) => { arm(P, s, 0.3 - s1 * k * 0.3, -0.45 + b * 0.15 + (s1 * k) * 0.15, 0.5); pole(P, s, 0.6, -1, -0.5); grip(P, s, 0.8); }); c.face = 'grin'; c.faceW = 0.8; P[C.wag] = 1; }, { hands: 1 });
loop('dance2', (P, t, c) => { const u = t * TAU / 1.2, s1 = sin(u), b = abs(cos(u)); // disco point
  const up = sm(-0.3, 0.3, s1); hips(P, -0.08 + up * 0.14, -0.08, 0); hipR(P, 0, 0, 0.12 - up * 0.24); spine(P, 0, -0.2 + up * 0.3, -0.15 + up * 0.3);
  arm(P, 'R', lerp(-0.4, 0.6, up), lerp(-0.7, 0.75, up), lerp(0.45, 0.2, up)); point(P, 'R'); pole(P, 'R', 0.5, -1, -0.5); P[C.awR] = 1; reach(P, c.R, 'L', 'hip', 0.03, 0, 0); pole(P, 'L', 1, 0, -0.4);
  head(P, lerp(0.25, -0.3, up), lerp(0.3, -0.5, up)); foot(P, 'L', 0.15, 0, 0, 0, 0.3); foot(P, 'R', 0.15, 0, 0.1, (1 - up) * 0.5, 0.3); c.face = 'grin'; }, { hands: 1 });
loop('dance_silly', (P, t, c) => { const u = t * TAU / 1.4, s1 = sin(u * 2), s2 = sin(u); // flailing elbows and knees
  hips(P, s2 * 0.1, -0.15 + abs(s1) * 0.1, 0); hipR(P, 0.1, s1 * 0.4, s2 * 0.15); spine(P, 0.1 * s1, -s1 * 0.6, -s2 * 0.2); head(P, s1 * 0.15, s1 * 0.3, s2 * 0.3);
  S2((s, k, i) => { const f = sin(u * 2 + i * PI); arm(P, s, 0.35 + f * 0.2, -0.1 + f * 0.45, 0.3 + cos(u * 2 + i) * 0.25); pole(P, s, 1, 0.2 * f, 0); grip(P, s, 0.2); wrist(P, s, f, f); foot(P, s, 0.05 + 0.1 * f, Math.max(0, f) * 0.3, 0.1 * f, 0.2, -0.3 + f * 0.5); P[SIDE[s].kn] = f * 0.8; }); c.face = 'laugh'; c.faceW = 0.7; }, { hands: 1 });
loop('puppet_dance', (P, t, c) => { const n = t * 5, i = Math.floor(n), f = sm(0, 0.3, n - i), r = (k, j = i) => { const x = sin(j * 12.9 + k * 78.2) * 43758.5; return x - Math.floor(x) - 0.5; }, R_ = k => lerp(r(k, i - 1), r(k), f);
  hips(P, R_(1) * 0.1, -0.05 + R_(2) * 0.08, 0); spine(P, 0.1 + R_(3) * 0.2, R_(4) * 0.5, R_(5) * 0.3); head(P, 0.2 + R_(6) * 0.3, R_(7) * 0.6, R_(8) * 0.6);
  S2((s, k, j) => { arm(P, s, 0.5 + R_(10 + j) * 0.4, 0.1 + R_(12 + j) * 0.9, 0.3 + R_(14 + j) * 0.4); pole(P, s, 0.3, -1, 0); wrist(P, s, 1.2, 0); grip(P, s, 0.2); foot(P, s, 0.1, Math.max(0, R_(16 + j)) * 0.7, R_(18 + j) * 0.3, 0.8, 0.2); }); P[C.jaw] = abs(R_(20)) * 1.2; P[C.look] = 0; }, { hands: 1 });

// ---------------------------------------------------------------- restraint
loop('bound', (P, t, c) => { const w = sin(t * 2.1); S2(s => { reach(P, c.R, s, 'back', 0.05, -0.05, 0.02); pole(P, s, 1, 0, 0); grip(P, s, 0.8); }); feet(P, -0.04, 0, 0, 0, 0.05); spine(P, 0.05, w * 0.08, w * 0.03); shrug(P, 0.08, -0.1); head(P, 0.1, w * 0.2); }, { hands: 1 });
loop('struggle', (P, t, c) => { const u = t * TAU / 1.2, a = sin(u * 2), b = sin(u * 3 + 1); L.bound(P, t, c); hips(P, a * 0.06, -0.08, 0); hipR(P, 0, a * 0.3, b * 0.08); spine(P, 0.1 + b * 0.12, -a * 0.5, a * 0.15); head(P, -0.1 + b * 0.15, a * 0.5, 0); shrug(P, 0.15 + a * 0.1, -0.1); P[C.shrugL] = 0.15 + a * 0.15; P[C.fyL] = Math.max(0, a) * 0.1; P[C.fyR] = Math.max(0, -a) * 0.1; c.face = 'effort'; }, { hands: 1 });
loop('chained', (P, t, c) => { const b = sin(t * 2.1), p = sm(0.6, 1, sin(t * TAU / 3)); // wrists hauled up and out
  hips(P, 0, -0.1 - p * 0.03, 0.05); spine(P, 0.12 + p * 0.1 + b * 0.02); chest(P, 0.05); head(P, 0.05 - p * 0.15, sin(t * 0.7) * 0.2);
  S2(s => { arm(P, s, 0.72, 0.5 - p * 0.12, 0.05 + p * 0.2); pole(P, s, 0.3, -1, -0.3); fist(P, s); wrist(P, s, 0.3, 0); }); feet(P, 0.22, 0, 0, 0, 0.25); c.face = p > 0.3 ? 'effort' : 'angry'; c.faceW = 0.7; }, { hands: 1 });

// ---------------------------------------------------------------- riding and carrying
function ride(P, t, c, g) { // origin is the saddle surface
  const R = c.R, b = g ? sin(t * TAU / 0.6) : sin(t * TAU / 2) * 0.15, up = (c.lift || 0) / (R.scaleW || 1);
  hips(P, 0, sitY(R, up) + (g ? 0.06 + b * 0.04 : 0), 0); hipR(P, g ? 0.25 : 0); spine(P, g ? 0.25 + b * 0.08 : 0.03); head(P, g ? -0.4 : 0);
  const host = c.a?.mount?.on, spread = c.data?.spread ?? (host?.body === 'dragon' ? 0.35 : host?.body === 'dronkey' ? -0.1 : host && !host.cast && up > 0 ? 0.2 : 0);
  S2(s => { foot(P, s, 0.32 + spread, (R.hipRest.y / R.L) + P[C.hy] - 0.72, 0.12, 0.1, 0.3); P[SIDE[s].kn] = 0.9; arm(P, s, -0.05, -0.55 + b * 0.05, 0.6 + (g ? 0.15 : 0)); grip(P, s, 0.9); pole(P, s, 0.6, -0.6, -1); });
  P[C.plant] = 0; P[C.seatK] = 1;
}
loop('ride', (P, t, c) => ride(P, t, c, 0), { hands: 1 });
loop('ride_gallop', (P, t, c) => ride(P, t, c, 1), { hands: 1 });
loop('broom_ride', (P, t, c) => { const R = c.R, b = sin(t * TAU / 2), up = (c.lift || 0) / (R.scaleW || 1); hips(P, 0, sitY(R, up) + b * 0.02, 0); hipR(P, 0.3, 0, b * 0.06); spine(P, 0.3, 0, -b * 0.05); head(P, -0.5);
  S2((s, k, i) => { foot(P, s, 0.12, R.hipRest.y / R.L + P[C.hy] - 0.6, -0.15 + i * 0.1 + b * 0.04 * k, 0.7, 0.2);
    // both hands on the handle ahead of the knees
    const a = R.toArm(s, k * 0.02 * R.H, R.hipRest.y + (0.02 + i * 0.03) * R.H, (0.2 + i * 0.07) * R.H + R.depth * 0.5); arm(P, s, a[0], a[1] + 0.25, a[2] - 0.1); P[SIDE[s].aw] = 1; grip(P, s, 1); pole(P, s, 1, -0.3, 0); }); P[C.plant] = 0; P[C.seatK] = 0.6; }, { hands: 1 });
loop('carried', (P, t, c) => { const R = c.R, b = sin(t * 3), kind = c.fig?.carryKind, a = c.a; // sitting in someone's arms, origin under the pelvis
  if (a?.f?.state === 'held') { lying(P, t, c, 0, { z: 0.38 * R.H / R.L - (R.I.eyeY - R.hipRest.y) / R.L }); P[C.gry] = PI / 2; const f = sin(t * 16); feet(P, 0.15, 0.2, 0.3, 0.4); P[C.fzL] += f * 0.25; P[C.fzR] -= f * 0.25; arms(P, 0.6, 0.2, 0.5); P[C.ayL] += f * 0.4; P[C.ayR] -= f * 0.4; grips(P, 0); c.face = 'fear'; return; }
  const across = abs(sin(a?.mount?.yaw || 0)) > 0.7;
  if (kind === 'shoulder') { // slung face down over a shoulder, legs dangling in front of the carrier
    body(P, 0, (R.depth * 0.8 - R.hipRest.y) / R.L, 0, 1.45, 0, 0); P[C.air] = 1; spine(P, 0.35); head(P, -0.6, 0, 0); hips(P); hipR(P);
    feet(P, 0.1, 0.25, 0.75, 0.6); P[C.fzL] += b * 0.06; P[C.fzR] -= b * 0.06; arms(P, 0.3, -0.1, 0.9); P[C.ayL] += b * 0.1; grips(P, 0.5); poles(P, 1, 0, -0.3);
  } else if (R.H < 0.8 || c.data?.cradle) { hips(P, 0, sitY(R, 0), 0); hipR(P, -0.5); spine(P, 0.2); head(P, 0.1, sin(t) * 0.4); S2((s, k) => { foot(P, s, 0.15, 0.25 + Math.max(0, sitY(R, 0) + 0.6) , 0.55, 0.3); P[SIDE[s].fy] = Math.max(0.05, R.hipRest.y / R.L + P[C.hy] - 0.35 + sin(t * 5) * k * 0.06); arm(P, s, 0.4, -0.3 + sin(t * 4) * k * 0.15, 0.5); grip(P, s, 0.4); }); }
  else if (across || a?.face === 'sleep') { // cradled across both arms, head and knees over the carrier's forearms
    lying(P, t, c, -0.03 * R.H, { z: 0.38 * R.H / R.L - (R.I.eyeY - R.hipRest.y) / R.L + 0.12, turn: 0.4 }); P[C.grx] = -1.0; spine(P, 0.3); head(P, 0.25, 0.4, 0.2);
    feet(P, 0.06, 0.35, 0.45, 0.7); P[C.knL] = P[C.knR] = 0.1; reach(P, R, 'L', 'belly', 0.1, 0, 0.05); arm(P, 'R', 0.5, -0.7, -0.4); poles(P, 1, 0, -0.3); P[C.seatK] = 0.7;
  }
  else { seated(P, t, { ...c, seat: 0 }, { y: 0 }); P[C.fyL] = P[C.fyR] = 0; hips(P, 0, sitY(R, 0), 0); P[C.air] = 1; feet(P, 0.08, 0.45, 0.5, 0.5); P[C.fzL] += b * 0.04; arm(P, 'L', 0.6, 0.1, -0.1); arm(P, 'R', 0.1, -0.6, 0.5);
    if (kind === 'front' && abs(Math.cos(a.mount.yaw || 0) + 1) < 0.3) { arms(P, 0.35, 0.1, 0.8); poles(P, 1, -0.5, 0); feet(P, 0.3, 0.4, 0.5, 0.5); P[C.knL] = P[C.knR] = 0.8; } } // facing the carrier in a hug
  P[C.plant] = 0; }, { hands: 1 });
loop('carry', (P, t, c) => { stand(P, t, c); if (c.a?.f?.held || c.data?.overhead) { carryOver(P, c.R); c.face = 'effort'; c.faceW = 0.6; } else carryArms(P, c.R); P[C.sx] = -0.08; P[C.hy] = -0.04; }, { hands: 1, arms: 1 });
function cradle(P, c, sw = 0) { const R = c.R, y = -0.62 + R.wide * 0.08, z = 0.4 - R.wide * 0.2; reach(P, R, 'L', 'mid', -0.05 + sw, y, z); reach(P, R, 'R', 'mid', 0.05 - sw, y - 0.06, z - 0.04); poles(P, 0.8, -1, 0); wrists(P, 0.2, -1.3); grips(P, 0.4); }
loop('hold_baby', (P, t, c) => { stand(P, t, c); cradle(P, c); head(P, 0.35, 0.15, 0.08); P[C.look] = 0.5; P[C.sz] = sin(t * 1.5) * 0.03; c.face = 'love'; c.faceW = 0.6; }, { hands: 1, arms: 1 });
loop('rock_baby', (P, t, c) => { stand(P, t, c); const s = sin(t * TAU / 1.5); cradle(P, c, s * 0.08); P[C.sy] = s * 0.25; P[C.sz] = s * 0.08; P[C.hx] = s * 0.05; head(P, 0.35, 0.1, -s * 0.1); P[C.look] = 0.3; c.face = 'love'; c.faceW = 0.7; }, { hands: 1, arms: 1 });

// ---------------------------------------------------------------- activities
loop('conduct', (P, t, c) => { stand(P, t, c); const u = cyc(t, 1.2) * 4, i = Math.floor(u), f = E.io(u - i), pat = [[0.1, -0.3], [0.0, 0.0], [0.6, 0.0], [0.25, 0.45]], a = pat[i], b = pat[(i + 1) % 4]; const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f) + sin(f * PI) * 0.12;
  arm(P, 'R', x, y, 0.65); arm(P, 'L', x * 0.8 + 0.1, y * 0.8 - 0.05, 0.6); P[C.awL] = P[C.awR] = 1; poles(P, 0.8, -1, 0); wrists(P, 0.4 * sin(f * PI), 0.8); grip(P, 'R', 0.7); grip(P, 'L', 0.15); spine(P, 0.05 - y * 0.15, 0, (x - 0.3) * 0.15); head(P, -y * 0.3 + 0.05); P[C.hy] = -0.03 + y * 0.05; c.face = 'determined'; c.faceW = 0.5; }, { hands: 1 });
loop('play_piano', (P, t, c) => { if (c.seat !== undefined || !c.data?.stand) seated(P, t, c, { lean: 0.12 }); else stand(P, t, c); const sw = sin(t * TAU / 3);
  S2((s, k, i) => { const x = 0.25 + sin(t * 2.3 + i * 2) * 0.18 + sw * k * 0.1, hit = abs(sin(t * 11 + i * 1.7)); reach(P, c.R, s, 'mid', x, -0.48 + hit * 0.05 + Math.max(0, sin(t * 4.2 + i)) * 0.06, 0.68); pole(P, s, 0.8, -0.6, -0.4); wrist(P, s, 0.3, 1.5); grip(P, s, 0.45 + hit * 0.2); });
  P[C.sz] = sw * 0.1; P[C.sx] += 0.08 + sin(t * 4.2) * 0.05; head(P, 0.05 + sin(t * 4.2) * 0.12 - 0.1, sw * 0.3, sw * 0.1); P[C.look] = 0.4; }, { hands: 1 });
loop('play_drum', (P, t, c) => { if (c.seat !== undefined) seated(P, t, c); else { stand(P, t, c); P[C.hy] = -0.06; } S2((s, k, i) => { const h = Math.max(0, sin(t * TAU * 2 + i * PI)); reach(P, c.R, s, 'mid', 0.25, -0.62 + h * 0.3, 0.55); pole(P, s, 0.8, -0.5, -0.5); wrist(P, s, 0.3 - h * 0.6, 1.2); grip(P, s, 0.6); }); head(P, 0.15 + abs(sin(t * TAU)) * 0.12); P[C.sy] = sin(t * TAU * 2) * 0.08; }, { hands: 1 });
loop('play_horn', (P, t, c) => { stand(P, t, c); const b = sin(t * PI); reach(P, c.R, 'R', 'mouth', 0.15, -0.25, 0.55); reach(P, c.R, 'L', 'mouth', 0.15, -0.3, 0.95); poles(P, 1, -0.6, 0); grips(P, 0.7); spine(P, -0.08 + b * 0.05, b * 0.15); head(P, -0.12); shrug(P, 0.08); P[C.look] = 0.2; }, { hands: 1, arms: 1 });
loop('scrub', (P, t, c) => { const u = t * TAU / 0.6; if (c.data?.stand) { hips(P, 0, -0.1, 0); spine(P, 0.4); } else { kneel(P, t, c, true); P[C.hrx] = 0.5; P[C.hy] = -0.55; spine(P, 0.5); }
  head(P, -0.4); arm(P, 'R', 0.05 + cos(u) * 0.18, -0.75 + (c.data?.stand ? 0.2 : 0.6), 0.6 + sin(u) * 0.18 + 0.2); arm(P, 'L', 0.2, c.data?.stand ? -0.6 : -0.2, 0.75); wrists(P, -0.8, 1.5); grips(P, 0.4); P[C.sy] = cos(u) * 0.1; poles(P, 0.6, 0, -1); }, { hands: 1 });
loop('stir', (P, t, c) => { stand(P, t, c); const u = t * TAU / 0.75; reach(P, c.R, 'R', 'mid', 0.1 + cos(u) * 0.13, -0.5, 0.6 + sin(u) * 0.13); reach(P, c.R, 'L', 'mid', 0.3, -0.62, 0.55); grips(P, 0.8); poles(P, 0.7, -0.6, -0.6); wrist(P, 'R', 0.3, 0.5); spine(P, 0.15, cos(u) * 0.06); head(P, 0.3); P[C.look] = 0.4; }, { hands: 1 });
loop('hammer_work', (P, t, c) => { const u = cyc(t, 1), h = u < 0.7 ? E.o(u / 0.7) : 1 - E.i(clamp((u - 0.7) / 0.15)); hips(P, 0, -0.08, 0); spine(P, 0.3 - h * 0.15, -h * 0.15); head(P, 0.15);
  arm(P, 'R', 0.15, lerp(-0.5, 0.45, h), lerp(0.7, 0.3, h)); pole(P, 'R', 0.6, -1, -0.3); hold(P, 'R'); wrist(P, 'R', 0, 0, lerp(0.8, -0.3, h)); arm(P, 'L', -0.1, -0.55, 0.65); grip(P, 'L', 0.5); wrist(P, 'L', 0, 1.4); foot(P, 'L', 0.1, 0, 0.15); foot(P, 'R', 0.1, 0, -0.15); }, { hands: 1 });
loop('steer', (P, t, c) => { const a = (c.data?.steer ?? sin(t * TAU / 4) * 0.6) * 1.0 + sin(t * 9) * 0.02; hips(P, -a * 0.04, -0.08, 0); spine(P, 0.1, 0, a * 0.12); feet(P, 0.2, 0, 0, 0, 0.3);
  S2((s, k) => { const an = k * 1.0 + a * 0.8, r = 0.38; const x = sin(an) * r, y = cos(an) * r; reach(P, c.R, s, 'mid', x * k, -0.55 + y, 0.62); grip(P, s, 1); pole(P, s, 0.8, -1, -0.2); }); head(P, -0.05, 0, -a * 0.1); }, { hands: 1 });
loop('tug', (P, t, c) => { const u = sin(t * TAU / 1.2), j = sin(t * 30) * 0.008; hips(P, j, -0.25, -0.25 - u * 0.06); hipR(P, -0.3, 0.3); spine(P, -0.15 - u * 0.08, -0.2); head(P, 0.35, -0.1);
  foot(P, 'L', 0.05, 0, 0.4, -0.3); foot(P, 'R', 0.12, 0, -0.15, 0, 0.5); reach(P, c.R, 'L', 'mid', 0.0, -0.4, 0.75 - u * 0.08); reach(P, c.R, 'R', 'mid', 0.0, -0.45, 0.5 - u * 0.08); grips(P, 1); poles(P, 0.6, -1, -0.5); c.face = 'effort'; }, { hands: 1 });
loop('push', (P, t, c) => { const u = sin(t * 5) * 0.02; hips(P, 0, -0.15, -0.2 + u); hipR(P, 0.3); spine(P, 0.35); head(P, -0.5); foot(P, 'L', 0.08, 0, 0.15); foot(P, 'R', 0.08, 0, -0.6, 0.6); arms(P, 0.05, 0.25, 0.9); wrists(P, -1.2, 0); opens(P); poles(P, 0.6, -1, 0); c.face = 'effort'; }, { hands: 1 });

// ---------------------------------------------------------------- traversal loops
loop('crawl', (P, t, c) => { const u = (c.phase ?? t / 1.2) * TAU, R = c.R; // hands and knees, body pitched about the hips
  const h = Math.min(R.L * 0.55, R.A * 0.95), pitch = 1.4 + clamp((R.L * 0.55 - h) / R.L, 0, 0.3);
  body(P, 0, (h - R.hipRest.y) / R.L, -0.3, pitch, 0, 0); P[C.air] = 1; P[C.plant] = 0; spine(P, -0.08, sin(u) * 0.08, 0); head(P, -0.95);
  // in the pitched frame, body +Z points at the floor and body -Y points backward
  const dn = h / R.L, cs = cos(pitch), sn = sin(pitch);
  S2((s, k) => { const f = sin(u) * k, l = Math.max(0, cos(u) * k);
    // ankle target in world offsets from the hip: down dn, back 0.45
    const wy = -(dn - 0.06 - l * 0.05), wz = -0.42 + f * 0.12, by = wy * cs + wz * sn, bz = -wy * sn + wz * cs;
    const rest = (R.hipRest.y - R.I.ankY) / R.L; foot(P, s, 0.08, by + rest, bz, 1.3, 0); P[SIDE[s].kn] = 0.1;
    const torso = (R.I.shY - R.hipRest.y), ay = -(h - torso * cs - 0.03) + l * 0.06 * R.A, az = 0.05 * R.A + f * 0.22 * R.A;
    const ly = (ay * cs + az * sn) / R.A, lz = (-ay * sn + az * cs) / R.A; arm(P, s, 0.05, ly, lz); P[SIDE[s].aw] = 1; pole(P, s, 0.5, -1, -0.3); wrist(P, s, -1.3, 0); grip(P, s, 0.1); }); }, { hands: 1 });
loop('fall', (P, t, c) => { const f = sin(t * 14), g = cos(t * 11); P[C.air] = 1; spine(P, -0.1); head(P, -0.1); S2((s, k, i) => { arm(P, s, 0.65, 0.45 + sin(t * 13 + i * 2) * 0.2, 0.1 + cos(t * 13 + i * 2) * 0.2); grip(P, s, 0.1); pole(P, s, 0.5, -1, -0.5); foot(P, s, 0.12, 0.2 + sin(t * 12 + i * PI) * 0.12, cos(t * 12 + i * PI) * 0.2, 0.5); }); c.face = 'fear'; c.faceW = 0.6; });
loop('_rise', (P, t, c) => { P[C.air] = 1; spine(P, 0.05, 0.1); head(P, -0.15); foot(P, 'L', 0.05, 0.42, 0.25, 0.3); foot(P, 'R', 0.05, 0.08, -0.15, 0.8); arm(P, 'L', 0.4, -0.5, -0.2); arm(P, 'R', 0.35, 0.3, 0.45); grips(P, 0.6); poles(P, 0.6, -1, -0.3); });
loop('fly', (P, t, c) => { const b = sin(t * TAU / 1.2); body(P, 0, 0.3 + b * 0.04, 0, 1.25, 0, sin(t * 1.3) * 0.08); P[C.air] = 1; spine(P, -0.2); head(P, -0.9); arm(P, 'R', 0.1, 0.97, 0.1); fist(P, 'R'); arm(P, 'L', 0.25, -0.9, -0.1); foot(P, 'L', 0.05, 0.05, -0.05 + b * 0.04, 1.0); foot(P, 'R', 0.05, 0.15, -0.1 - b * 0.04, 1.0); P[C.wing] = 1; P[C.flap] = 1; }, { hands: 1 });
loop('hover', (P, t, c) => { const b = sin(t * TAU / 1.5); body(P, 0, 0.35 + b * 0.06, 0, 0.1); P[C.air] = 1; arms(P, 0.6, -0.55 + b * 0.1, 0.1); wrists(P, -0.4, 1.2); opens(P); foot(P, 'L', 0.05, 0.12, 0.05, 0.9); foot(P, 'R', 0.05, 0.3, -0.05, 0.9); spine(P, 0.05); P[C.wing] = 1; P[C.flap] = 1.3; });
loop('swim', (P, t, c) => { const u = t * TAU / 1.4, R = c.R; body(P, 0, -R.hipRest.y / R.L * 0.55 - 0.3, 0, 1.3, 0, sin(u) * 0.3); P[C.air] = 1; P[C.plant] = 0; head(P, -0.8, sin(u) * 0.4);
  S2((s, k, i) => { const a = u + i * PI; arm(P, s, 0.25 + Math.max(0, -cos(a)) * 0.2, cos(a) * 0.95, sin(a) * 0.8 + 0.1); pole(P, s, 1, 0, -0.5); grip(P, s, 0.1); foot(P, s, 0.05, 0.05, sin(u * 3 + i * PI) * 0.15, 1.1); }); }, { hands: 1 });
loop('tread', (P, t, c) => { const u = t * TAU / 1.6, R = c.R; body(P, 0, 0, 0); P[C.gy] = -((R.I.shY || R.H * 0.8) - R.H * 0.12) / R.L + sin(u * 2) * 0.02; if (c.data?.float !== undefined) P[C.gy] = -c.data.float; P[C.air] = 1; head(P, -0.15);
  S2((s, k, i) => { arm(P, s, 0.6 + sin(u * 2) * 0.15, -0.35, 0.35 + cos(u * 2) * 0.15); grip(P, s, 0.1); wrist(P, s, 0, 1.2); foot(P, s, 0.15, 0.25 + sin(u + i * PI) * 0.12, 0.15 + cos(u + i * PI) * 0.15, 0.6); }); }, { hands: 1 });
loop('hang', (P, t, c) => { const b = sin(t * TAU / 2); P[C.air] = 1; body(P, 0, 0, 0, b * 0.04, 0, b * 0.03); arms(P, 0.12, 0.97, 0.08); grips(P, 1); poles(P, 1, 0, 0); shrug(P, 0.25); foot(P, 'L', 0.03, 0.08, 0.05 + b * 0.06, 0.7); foot(P, 'R', 0.03, 0.15, -0.03 - b * 0.06, 0.7); head(P, -0.15); P[C.sz] = b * 0.03; }, { hands: 1 });
loop('climb', (P, t, c) => { const u = t * TAU, s1 = sin(u); P[C.air] = 1; hips(P, s1 * 0.04, 0, 0); spine(P, 0.05, 0, s1 * 0.08); head(P, -0.4); S2((s, k) => { const f = s1 * k; arm(P, s, 0.25, 0.5 + f * 0.35, 0.4); grip(P, s, 1); pole(P, s, 0.7, -1, 0); foot(P, s, 0.15, 0.3 - f * 0.22, 0.3, 0); P[SIDE[s].kn] = 0.5; }); }, { hands: 1 });
loop('balance', (P, t, c) => { const w = sin(t * TAU / 1.5) + 0.4 * sin(t * 7.3), w2 = sin(t * 2.9); hips(P, w * 0.06, -0.1, 0); spine(P, 0.1 + w2 * 0.08, 0, -w * 0.25); hipR(P, 0, 0, w * 0.1); head(P, 0.1, 0, w * 0.15); S2((s, k) => { arm(P, s, 0.92, 0.05 + w * k * 0.4 + sin(t * 9) * 0.04, 0.1); grip(P, s, 0.05); pole(P, s, 0, -1, -0.5); }); foot(P, 'L', -0.08, 0, 0.18, 0, 0); foot(P, 'R', -0.08, 0, -0.18, 0.2, 0); c.face = 'fear'; c.faceW = 0.4; }, { hands: 1 });
loop('slide', (P, t, c) => { const w = sin(t * 9) * 0.03; hips(P, 0, -0.5, 0); hipR(P, -0.6, 0.3); spine(P, 0.25, -0.2, w); head(P, 0.3, -0.1); foot(P, 'L', 0.05, 0.12, 0.85, -0.3); foot(P, 'R', 0.15, 0.02, 0.4, 0.2); P[C.knR] = 1.2; P[C.plant] = 0; arm(P, 'L', 0.6, 0.2 + w * 3, 0.3); arm(P, 'R', 0.5, -0.6, -0.5); opens(P); c.face = 'grin'; }, { hands: 1 });

// ---------------------------------------------------------------- combat loops
loop('fight_idle', fight, { gait: 'fight_walk' });
loop('guard', (P, t, c) => { fight(P, t, c); P[C.hy] -= 0.06; P[C.sx] += 0.12; P[C.nx] += 0.1; S2((s, k, i) => { reach(P, c.R, s, 'face', 0.45 - i * 0.5, -0.5 + i * 0.2, 0.9 + i * 0.2); pole(P, s, 0.3, -1, 0.3); fist(P, s); }); shrug(P, 0.18, 0.15); c.face = 'determined'; }, { hands: 1, gait: 'fight_walk', upperKeep: true });

export default L;
