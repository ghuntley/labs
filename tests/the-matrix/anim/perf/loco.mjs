// Performed locomotion: captured strafes and low gaits, gaits for each character, starts and stops.
import * as A from '../lib/perform.mjs';
import * as S from '../lib/stride.mjs';
const { perf, add2, guide, B } = A;
const PI = Math.PI, ARMS = [B.upperArmL, B.upperArmR, B.foreArmL, B.foreArmR];
const memo = f => { const c = {}; return k => (c[k] ||= f(k)); };
const old = n => S.reopen(guide(n));
const keep = (s, c) => { const r = s.clone(); r.v = c.v; r.dir = c.dir; r.loop = true; return r; };
const copy = c => keep(c, c);

// Replace a released gait at its released speed and duration.
const swap = (n, f, o = {}) => perf(n, { make: (G, m) => S.done(m, S.pace(f(G), G.info.v, { dur: G.seq.dur, ...o }), o) });
const MADE = {};
const gait = (n, f, v, o = {}) => { MADE[n] = memo(() => { let s = f(); if (v) s = S.pace(s, v, o); return S.done({ info: {} }, s, o); }); add2(n, 'move', { dur: 1, loop: true }, { make: (G, m) => { const s = copy(MADE[n]('')); m.info.v = +s.v.toFixed(3); if (s.dir) m.info.dir = +s.dir.toFixed(3); return s; } }); };
const any = n => (MADE[n] ? copy(MADE[n]('')) : old(n));

// ---------------------------------------------------------------- strafes
const side = memo(k => k === 'l' ? S.cycle('c143_40', { dir: PI / 2, range: [1.3, 3.6], find: { min: 0.5, max: 1.4 } }) : S.flip(side('l')));
// The listed strafes are also posed on ledges, so they step foot to foot. The blend space uses a quicker crossover.
const step = memo(k => k === 'r' ? S.cycle('c141_33', { dir: -PI / 2, range: [1.3, 4], find: { min: 0.6, max: 1.6 } }) : S.flip(step('r')));
for (const k of ['l', 'r']) {
  swap('strafe_' + k, () => S.square(copy(step(k)), 0.7), { hands: 'loose', post: { drop: 0.03, bend: [4, 0, 0] }, lo: 0.6, hi: 1.6 });
  gait('strafe_x_' + k, () => S.square(copy(side(k)), 0.7), 1.8, { hands: 'loose', post: { drop: 0.03, bend: [4, 0, 0] } });
}

// ---------------------------------------------------------------- low gaits
const crouch = memo(() => S.cycle('c136_10', { range: [2.8, 7.5], find: { min: 0.9, max: 2 } }));
const low = (s, y, k = 0.5) => { S.lower(s, y); S.wear(s, A.meanPose(guide('crouch_walk').seq), { k, own: 0.8, parts: { head: 0.3 } }); S.gaze(s, [0, 1.1, 5], 0.6); return s; };
swap('crouch_walk', () => low(copy(crouch('')), 0.68), { share: 0.6 });
gait('crouch_run', () => low(copy(crouch('')), 0.74, 0.4), 2.4, { share: 0.45, hi: 1.45, hands: 'loose', post: { bend: [8, 0, 0] } });
gait('crouch_back', () => low(S.cycle('c136_11', { dir: PI, range: [2.5, 8], find: { min: 0.9, max: 2.2 } }), 0.7), 1.3);
perf('crouch_idle', { cap: 'rm_crouch_idle@0:6.5', fit: { mode: 'stance', over: true, amp: [0.015, 0.008, 0.06, 0.1], fps: 15, smooth: 2 } });
swap('sneak', () => { const s = S.longCycle('c77_31', { win: 3, max: 2.4 }); S.lower(s, 0.82); S.wear(s, guide('sneak').seq, { k: 0.45, own: 0.8, parts: { head: 0.6 } }); return s; });

// ---------------------------------------------------------------- fight footwork
// Captured footwork worn under the guard.
const foot = (n, src, range, dir, find, o = {}) => swap(n, () => {
  const c = S.cycle(src, { mirror: true, range, dir, find });
  return S.styled(old(n), c, null, { k: 0.7, y: 0.3, wide: 0.3, parts: { arms: 0.25, head: 0.2, legs: 0.8, hips: 0.5 }, amp: 1.2, ...o });
}, { share: 0 });
foot('fight_walk', 'am2_E3_Advance', [1.2, 5], 0, { min: 0.7, max: 1.2 });
foot('fight_back', 'am2_E5_Retreat', [1.8, 6], PI, { min: 0.7, max: 1.3 });
foot('fight_strafe_r', 'am2_E9_SideStepLeft', [0.6, 1.7], -PI / 2, { min: 0.5, max: 1.0, from: 0 });
foot('fight_strafe_l', 'am2_E10_SideStepRight', [0.5, 1.7], PI / 2, { min: 0.5, max: 1.0, from: 0 });

// ---------------------------------------------------------------- more plain gaits
gait('walk_brisk', () => S.cycle('rm_walk_fast_02'), 0);
gait('walk_2', () => S.cycle('rm_walk_neutral_02'), 1.6);
gait('walk_3', () => S.cycle('rm_walk_neutral'), 1.6, { post: { head: [-5, 0, 0] } });
gait('walk_4', () => S.cycle('rm_walk_slow_02'), 1.35, { share: 0.6 });
gait('jog_2', () => S.cycle('rm_run_neutral_01'), 3.36, { hands: 'loose', post: { head: [-6, 0, 0] } });
gait('jog_3', () => S.cycle('rm_run_slow_02'), 3.2, { hands: 'loose' });
gait('walk_f_brisk', () => S.cycle('rf_walk_fast_02'), 0, { post: { bend: [-5, 0, 0] } });
gait('walk_f_2', () => S.cycle('rf_walk_fast_03'), 1.6, { post: { bend: [-5, 0, 0] } });
gait('walk_f_3', () => S.cycle('rf_walk_neutral_01'), 1.55, { post: { bend: [-4, 0, 0] } });
gait('walk_f_4', () => S.cycle('rf_walk_neutral_02'), 1.55, { post: { bend: [-4, 0, 0] } });
gait('jog_f_slow', () => S.cycle('rf_run_slow_01'), 0, { hands: 'loose', post: { bend: [-6, 0, 0] } });
gait('jog_f_2', () => S.cycle('rf_run_neutral_01'), 3.25, { hands: 'loose', post: { bend: [-6, 0, 0] } });
gait('run_back_fast', () => S.reopen(guide('run_back')), 4.2, { share: 0.6 });

// ---------------------------------------------------------------- character gaits
const manner = memo(n => S.longCycle(`p_style-${n}-fw`, { win: 2.8, max: 2.2 }));
const style = (n, base, sty, k, o = {}) => gait(n, () => { const s = S.styled(any(base), manner(sty), manner('neutral'), { k, ...o }); if (o.arms) s.amp(o.arms, ARMS); return s; }, o.v || 0, o);
style('walk_agent', 'walk', 'stiff', 0.6, { arms: 0.55, hands: 'loose', post: { bend: [-6, 0, 0], head: [2, 0, 0] }, parts: { hips: 0.5 } });
style('walk_poised', 'walk', 'proud', 0.7, { arms: 0.7, post: { bend: [-6, 0, 0], head: [-3, 0, 0], wide: 0.02 } });
gait('walk_guarded', () => any('walk_2').amp(0.75, ARMS), 0, { post: { bend: [5, 0, 0], fwd: 5, head: [2, 0, 0] } });
style('walk_heavy', 'walk', 'heavyset', 0.6, { parts: { arms: 0.3 }, post: { wide: 0.05, arms: 7, drop: 0.01 }, hands: 'loose', v: 1.55 });
gait('walk_eager', () => any('walk_3').amp(1.25, ARMS), 1.65, { post: { bend: [3, 0, 0], head: [-4, 0, 0] } });
style('walk_strut', 'walk_cool', 'strutting', 0.4, { v: 1.55, parts: { arms: 0.4 }, amp: 0.8 });
style('walk_stern', 'walk', 'angry', 0.35, { hands: 'loose', parts: { hips: 0.2, arms: 0.5 }, post: { bend: [4, 0, 0] } });
style('walk_old', 'walk_slow', 'old', 0.4, { v: 1.35, parts: { legs: 0.2 }, post: { bend: [8, 0, 0], head: [-10, 0, 0], drop: 0.02 } });
style('walk_f_cool2', 'walk_f_cool', 'proud', 0.4, { v: 1.6, arms: 0.8 });
style('walk_f_soft', 'walk_f_3', 'old', 0.25, { v: 1.35, parts: { legs: 0.1 }, post: { bend: [6, 0, 0] } });

// ---------------------------------------------------------------- setting off and pulling up
const go = (n, src, o = {}) => add2(n, 'move', { dur: 1 }, { make: (G, m) => S.transit(m, src, o) });
go('go_walk', 'rm_walk_start', { cut: [0.15, 0.97] });
go('go_walk_f', 'rf_walk_start', { cut: [0.08, 0.93], post: { bend: [-4, 0, 0] } });
go('go_jog', 'c143_03', { cut: [1.0, 1.55], dur: 0.7, hands: 'loose' });
go('go_run', 'c143_03', { cut: [1.02, 1.72], tol: 1.6, hands: 'loose' });
go('halt_walk', 'rm_walk_stop', { stop: 1, cut: [0.1, 1.8] });
go('halt_walk_f', 'rf_walk_stop', { stop: 1, cut: [0.05, 1.5], post: { bend: [-4, 0, 0] } });
go('halt_jog', 'rm_run_stop', { stop: 1, cut: [0.05, 1.27], hands: 'loose', fn: s => S.temper(s, 0.55) });
go('halt_run', 'c143_02', { stop: 1, cut: [0.4, 1.5], tol: 1.6, hands: 'loose', fn: s => S.temper(S.upright(s, guide('idle').seq.f[0], 0.5), 0.7) });
