// Shared key poses.
import { STAND, P, mir } from '../lib/key.mjs';
export { STAND, P, mir };

// Hand shorthands. H(at, opts) in chest space, W(at, opts) in world space, Hd in head space.
export const H = (at, o = {}) => ({ at, sp: 'c', ...o });
export const W = (at, o = {}) => ({ at, sp: 'w', ...o });
export const Hd = (at, o = {}) => ({ at, sp: 'h', ...o });
export const Bd = (at, o = {}) => ({ at, sp: 'b', ...o });
export const O = (at, o = {}) => ({ at, sp: 'o', ...o });
export const Mv = (at, o = {}) => ({ at, sp: 'm', ...o });
export const Pv = (at, o = {}) => ({ at, sp: 'p', ...o });
// Airborne foot.
export const Air = (at, o = {}) => ({ at, air: true, ...o });
export const AirP = (at, o = {}) => ({ at, air: true, sp: 'p', ...o });

export const UP = [0, 1, 0], DN = [0, -1, 0], FW = [0, 0, 1], BK = [0, 0, -1], LF = [1, 0, 0], RT = [-1, 0, 0];

// ---------------------------------------------------------------- stances
// Kung fu guard, left side leading: lead palm forward, rear hand guarding the chest.
export const GUARD = P(STAND, {
  hip: [0, 0.84, -0.02], rot: [4, -38, 0], spine: [6, 14, 0], look: [0, 1.5, 4], lookW: 1,
  L: O([0.05, 1.36, 0.58], { pole: [0.5, -1, -0.2], dir: [0, 1, 0.4], palm: [-0.6, 0, 1], f: 'knife' }),
  R: O([-0.04, 1.26, 0.3], { pole: [-0.7, -1, -0.2], dir: [0.4, 0.7, 0.6], palm: [0.5, -0.3, 0.8], f: 'knife' }),
  fL: { at: [0.13, 0, 0.3], yaw: -12 }, fR: { at: [-0.2, 0, -0.3], yaw: -62 },
  ch: { look: 0.6 },
});
// Wider, lower wushu stance with open claws (the opening stance in the dojo).
export const GUARD_B = P(STAND, {
  hip: [0, 0.8, -0.06], rot: [2, -45, 0], spine: [2, 18, -3], look: [0, 1.5, 4], lookW: 1,
  L: O([0.1, 1.4, 0.52], { pole: [0.6, -1, 0], dir: [0, 0.5, 1], palm: [-0.6, 0.6, 0.3], f: 'claw' }),
  R: O([-0.36, 1.56, 0.02], { pole: [-1, -0.7, -0.3], dir: [0.2, 0.8, 0.5], palm: [0.2, -0.2, 1], f: 'claw' }),
  fL: { at: [0.12, 0, 0.36], yaw: -10, pitch: 10 }, fR: { at: [-0.22, 0, -0.3], yaw: -70 },
  ch: { look: 0.6 },
});
// Agent: upright, square, economical.
export const GUARD_A = P(STAND, {
  hip: [0, 0.92, 0], rot: [3, -25, 0], spine: [3, 8, 0], look: [0, 1.6, 4], lookW: 1,
  L: O([0.1, 1.4, 0.36], { pole: [0.4, -1, 0], dir: [0, 0.6, 0.8], palm: [-1, 0, 0], f: 'fist' }),
  R: O([-0.12, 1.36, 0.2], { pole: [-0.4, -1, -0.2], dir: [0.2, 0.7, 0.6], palm: [1, 0, 0], f: 'fist' }),
  fL: { at: [0.14, 0, 0.2], yaw: -8 }, fR: { at: [-0.17, 0, -0.2], yaw: -45 },
  ch: { look: 0.6 },
});
// One-handed guard: right hand behind the back.
export const GUARD_ONE = P(STAND, {
  hip: [0, 0.93, 0], rot: [0, -30, 0], spine: [0, 10, 0], look: [0, 1.6, 4], lookW: 1,
  L: O([0.1, 1.36, 0.42], { pole: [0.5, -1, 0], dir: [-0.1, 1, 0.3], palm: [-0.8, 0, 0.5], f: 'knife' }),
  R: Pv([-0.04, 1.02, -0.17], { pole: [-1, -0.3, -0.3], dir: [1, -0.2, 0], palm: [0, 0, -1], f: 'relaxed' }),
  fL: { at: [0.12, 0, 0.18], yaw: -10 }, fR: { at: [-0.15, 0, -0.18], yaw: -50 },
  ch: { look: 0.8 },
});

// ---------------------------------------------------------------- everyday
export const SIT = P(STAND, {
  hip: [0, 0.57, -0.02], rot: [-8, 0, 0], spine: [10, 0, 0], look: [0, 1.25, 4],
  L: W([0.15, 0.66, 0.24], { pole: [0.6, -0.5, -1], dir: [-0.1, -0.2, 1], palm: [0, -1, 0] }),
  R: W([-0.15, 0.66, 0.24], { pole: [-0.6, -0.5, -1], dir: [0.1, -0.2, 1], palm: [0, -1, 0] }),
  fL: { at: [0.15, 0, 0.42], yaw: 8 }, fR: { at: [-0.15, 0, 0.42], yaw: -8 },
});
export const CROUCH = P(STAND, {
  hip: [0, 0.6, -0.08], rot: [22, -10, 0], spine: [18, 8, 0], look: [0, 1.1, 4], lookW: 0.9,
  L: H([0.2, 1.05, 0.3], { pole: [0.6, -0.5, -1], f: 'relaxed' }),
  R: H([-0.2, 1.02, 0.26], { pole: [-0.6, -0.5, -1], f: 'relaxed' }),
  fL: { at: [0.16, 0, 0.18], yaw: 5 }, fR: { at: [-0.16, 0, -0.22], yaw: -20, pitch: 35 },
});
export const KNEEL = P(STAND, {
  hip: [0, 0.56, -0.02], rot: [6, 0, 0], spine: [6, 0, 0], look: [0, 1.2, 4],
  L: W([0.16, 0.62, 0.3], { pole: [0.6, -0.5, -1], dir: [0, -0.3, 1], palm: DN }),
  R: W([-0.2, 0.6, 0.12], { pole: [-0.5, -0.5, -1] }),
  fL: { at: [0.15, 0, 0.36], yaw: 5 }, fR: Air([-0.13, 0.14, -0.42], { pitch: 75, pole: [0, -1, 0.6], toe: -60 }),
});
// Lying on the back on the floor, head toward -Z.
export const DOWN = P(STAND, {
  hip: [0, 0.13, 0], rot: [-88, 0, 0], spine: [4, 0, 0], look: null, head: [8, 20, 0],
  L: W([0.42, 0.05, -0.1], { pole: [1, 0.3, 0], dir: [0.4, 0, 1], palm: UP }),
  R: W([-0.4, 0.05, -0.25], { pole: [-1, 0.3, -0.3], dir: [-0.5, 0, 1], palm: UP }),
  fL: Air([0.18, 0.1, 0.82], { dir: [0.3, 1, 0.4], up: [0, 0.4, -1], pole: [0.3, 1, 0] }),
  fR: Air([-0.2, 0.1, 0.7], { dir: [-0.3, 1, 0.5], up: [0, 0.4, -1], pole: [-0.4, 1, 0] }),
  fit: false, ch: { look: 0.3 },
});
// Face down, head toward +Z.
export const PRONE = P(STAND, {
  hip: [0, 0.13, 0], rot: [88, 0, 0], spine: [-4, 0, 0], look: null, head: [-10, 65, 0],
  L: W([0.36, 0.05, 0.62], { pole: [1, 0.2, -0.3], dir: [-0.3, 0, 1], palm: DN }),
  R: W([-0.34, 0.05, 0.2], { pole: [-1, 0.3, 0.3], dir: [0, 0, -1], palm: UP }),
  fL: Air([0.16, 0.12, -0.82], { dir: [0.3, -0.5, -1], up: [0, -1, 0.5], pole: [0.2, -1, 0] }),
  fR: Air([-0.24, 0.1, -0.72], { dir: [-0.6, -0.3, -1], up: [0, -1, 0.3], pole: [-1, -0.3, 0.2] }),
  fit: false, ch: { look: 0 },
});
// Knocked down but alive.
export const DOWNED = P(DOWN, { head: [14, 10, 0], fR: Air([-0.18, 0.1, 0.55], { dir: [-0.2, 0.3, 1], up: [0, 1, -0.3], pole: [-0.2, 1, 0] }),
  R: W([-0.12, 0.3, -0.2], { pole: [-1, 0, 0], dir: [1, 0, 0.2], palm: DN }) });
