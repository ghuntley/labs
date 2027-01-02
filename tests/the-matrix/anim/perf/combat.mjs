// Performed strikes, reactions, defences, falls and paired moves.
import * as A from '../lib/perform.mjs';
const { perf, add2, guide, fit, contactsOf, graft, pin, anchor, env, clamp, smooth, capTake, blow, impact, fall, stance, enliven, edit, calmSpin } = A;

// ---------------------------------------------------------------- strikes
const STRIKES = {
  jab: ['throws a quick left jab punch.', 'in a fighting stance punches forward with the left hand.'],
  jab2: ['throws a quick straight right punch.', 'in a fighting stance punches forward with the right hand.'],
  cross: ['throws a powerful right cross punch.', 'steps in and throws a heavy right punch.'],
  hook: ['throws a left hook punch.', 'in a fighting stance throws a left hook to the head.'],
  uppercut: ['throws a right uppercut punch.', 'dips and throws a powerful right uppercut.'],
  palm: ['strikes forward with the palm of the right hand.', 'in a martial arts stance pushes forward hard with the right palm.'],
  elbow: ['strikes forward with the right elbow.', 'throws a right elbow strike in a fighting stance.'],
  backfist: ['throws a backfist strike with the left hand.', 'snaps a left backhand strike forward.'],
  knifehand: ['performs a karate chop with the right hand.', 'strikes forward with a right knife hand chop.'],
  hammer: ['swings the right fist down in a hammer fist strike.', 'raises the right arm and smashes the fist downward.'],
  kick_front: ['performs a front kick with the right leg.', 'kicks forward with the right leg.'],
  kick_side: ['performs a side kick with the left leg.', 'kicks sideways with the left leg.'],
  kick_round: ['performs a roundhouse kick with the right leg.', 'throws a right roundhouse kick to the body.'],
  kick_high: ['performs a high roundhouse kick with the right leg.', 'throws a high right kick to the head.'],
  kick_low: ['performs a low kick with the right leg.', 'kicks low at the opponent\'s leg with the right leg.'],
  kick_spin: ['performs a spinning back kick with the right leg.', 'spins around and kicks with the right leg.'],
  kick_axe: ['performs an axe kick with the right leg.', 'raises the right leg high and brings the heel down.'],
  knee: ['performs a knee strike with the right knee.', 'drives the right knee up in a knee strike.'],
  sweep: ['drops low and performs a spinning leg sweep.', 'crouches and sweeps the right leg along the ground.'],
};
// Captured blows. Where no capture of the technique exists the body comes from a related capture or
// from generation, and the striking limb keeps the authored line.
const CAPTURED = {
  jab: ['~am2_E2_JabRight', {}],
  jab2: ['~am2_E3_CrossLeft', { abs: 0.4, pre: 0.2, post: 0.35, gain: { hips: 0.7, spine: 0.7 } }],
  cross: ['am2_E4_CrossRight', { abs: 0.6, keep: { armL: 0.4 } }],
  hook: ['~am2_E6_HookRight', { abs: 0.6, shape: 0.3 }],
  uppercut: ['~am2_E7_UppercutLeft', { seek: 'up', pre: 0.42, abs: 0.6, absY: 0.3, shape: 0.3 }],
  palm: ['am2_E14_BodyCrossRight', { abs: 0.5, keep: { armL: 0.6 } }],
  backfist: ['am2_E11_BackfistLeft', { abs: 0.4, shape: 0.35 }],
  knifehand: ['~am2_E5_HookLeft', { abs: 0.4, keep: { armR: 0.55, armL: 0.5 }, body: 0.7 }],
  elbow: ['~am2_E5_HookLeft', { abs: 0.4, keep: { armR: 0.9, trunk: 0.3 } }],
  hammer: ['~am2_E3_CrossLeft', { abs: 0.3, keep: { armR: 0.9, trunk: 0.6 }, lunge: 0.9 }],
  kick_front: ['~am2_G17_PushKickLeft@1.6:3.8', {}],
  kick_side: ['am2_G1_SidekickLeadingLeft', { shape: 0.25 }],
  kick_round: ['am2_G15_RoundhouseBodyRight', {}],
  kick_high: ['am2_G9_RoundhouseRightT2', {}],
  kick_low: ['p_pad-0007', { lunge: 0.8, absY: 0.3, shape: 0.5, body: 0.9 }],
  kick_spin: ['p_solo-0019', { turnThrough: 1, look: 0, support: 1 }],
  kick_axe: ['~am2_G12_CrescentLeft', { hit: 1.32, wind: [0.27, 1.2], pre: 0.55, post: 0.5 }],
  knee: ['~am2_G17_PushKickLeft@1.6:3.8', { hit: 0.9, keep: { arms: 0.8, legR: 0.8, trunk: 0.4 }, lunge: 0.8 }],
};
const GENERATED = { sweep: { abs: 0.6, keep: { all: 0.65 }, look: 0, spin: false, lunge: 1 } };
for (const [n, p] of Object.entries(STRIKES)) {
  const G = guide(n), c = contactsOf(G)[0], kick = c.limb % 4 >= 2, mid = c.limb >= 4, spin = /spin|sweep/.test(n);
  if (CAPTURED[n]) { perf(n, { cap: CAPTURED[n][0], fit: { mode: 'blow', ...CAPTURED[n][1] } }); continue; }
  const len = kick ? 1.5 : 1.1, base = { p, len, pre: 0.1, post: 0.2, n: 4, tm: [[c.t, kick ? 0.45 : 0.4]] };
  if (spin) base.turn = [[0, 'end', 0.08]];
  perf(n, {
    gen: [
      { ...base, keys: mid ? [0, 'hit', 'end'] : [0, 'end'] },
      { ...base, keys: [0, 'hit', 'end'], ee: false },
      { ...base, keys: [0, 'end'], noise: 0.75, n: 2, bias: -0.15 },
    ],
    fit: { mode: 'blow', ...GENERATED[n] },
  });
}

// ---------------------------------------------------------------- stances
// The authored guard, moved by the sway and bounce of a captured fighter.
const st = (n, cap, amp, o = {}) => perf(n, { cap, fit: { mode: 'stance', amp, smooth: 2, ...o } });
st('fight_idle', '~am2_E8_Bounce@0.5:6.9', [0.03, 0.016, 0.07, 0.12]);
st('fight_idle_b', 'c77_03@1.5:7.9', [0.035, 0.014, 0.08, 0.14]);
st('fight_idle_agent', 'c139_02@0.5:6.9', [0.012, 0.005, 0.03, 0.05]);
st('fight_idle_brawl', '~am2_E8_Bounce@2:6.8', [0.04, 0.025, 0.1, 0.16]);
st('fight_idle_brawl2', 'am2_E8_Bounce@1:7', [0.04, 0.018, 0.1, 0.16]);
st('guard', '~am2_E8_Bounce@1:2.5', [0.012, 0.008, 0.03, 0.05]);
st('guard_one', 'c139_02@1:7', [0.012, 0.005, 0.03, 0.03], { over: true, parts: { armR: 0.2 } });
st('stance_crane', 'c49_18@3:5', [0.012, 0.006, 0.04, 0.08]);
st('stance_wide', '~am2_E8_Bounce@3:5', [0.015, 0.01, 0.04, 0.08]);
st('stunned', 'c137_15@5:7.5', [0.06, 0.015, 0.16, 0.2]);

// ---------------------------------------------------------------- defence
// Blocks keep the authored line of the guarding arm; the body behind it is captured.
const ov = (n, cap, o = {}) => perf(n, { cap, fit: { mode: 'over', k: 0.7, parts: { armL: 0.15, armR: 0.5 }, ...o } });
ov('block_high', '~am2_E13_BlockRightHigh');
ov('block_mid', '~am2_E16_BlockRightMiddle');
ov('block_low', '~am2_E14_BlockRightLow');
ov('parry_l', 'p_pair-0081_b');
ov('parry_r', 'p_pair-0035_b', { parts: { armR: 0.15, armL: 0.5 } });
ov('block_one_a', 'p_pair-0072_b', { k: 0.3, parts: { armL: 0.1, armR: 0 } });
ov('block_one_b', 'p_pair-0057_b', { k: 0.3, parts: { armL: 0.1, armR: 0 } });
ov('dodge_l', '~am2_E10_SideStepRight', { k: 0.8, parts: { arms: 0.6, legs: 0.5 } });
ov('dodge_r', '~am2_E9_SideStepLeft', { k: 0.8, parts: { arms: 0.6, legs: 0.5 } });
ov('dodge_back', '~am2_E6_QuickRetreat@1.9:3.2', { k: 0.8, parts: { arms: 0.6, legs: 0.5 } });
perf('duck', { cap: '~am2_E22_DuckRight', fit: { mode: 'impact', at: 0.13, hold: 0.16, max: 0.12, steps: 0.2, gain: 2.2, drop: 1, mirror: false } });
perf('sway', { cap: 'p_pair-0438_b', fit: { mode: 'impact', at: 0.16, hold: 0.16, gain: 2.5, abs: 0.3, absArms: 0.5, root: 1 } });

// ---------------------------------------------------------------- reactions
const LIGHT = { at: 0.1, within: 0.45, size: 1.25, gain: 2, abs: 0.25, absArms: 0.5, mix: 0.3 };
const HEAVY = { ...LIGHT, at: 0.11, hold: 0.36, size: 1.5, gain: 2.4, max: 0.3, abs: 0.35, absArms: 0.7, steps: 0.6, mix: 0.25 };
const REEL = { ...HEAVY, at: 0.14, hold: 0.5, size: 1.6, gain: 2.6, max: 0.35, abs: 0.45, absArms: 0.8, pace: 2, mix: 0.2 };
const hit = (n, o = {}, base = LIGHT) => perf(n, { fit: { mode: 'impact', ...base, ...o } });
hit('hit_face'); hit('hit_face2');
hit('hit_head_l', { mix: 0.5 }); hit('hit_head_r', { mix: 0.5 });
hit('hit_body'); hit('hit_body2', { mix: 0.45 }); hit('hit_body3');
hit('hit_shot', { at: 0.08, mix: 0.45 }); hit('hit_shot2', { at: 0.08, mix: 0.45 }); hit('hit_shot3', { at: 0.08 });
hit('hit_gut', { hold: 0.25, absArms: 0.7, drop: 1, size: 1.1 });
hit('hit_leg', { hold: 0.15, mix: 0.6, drop: 1 });
hit('hit_heavy', {}, HEAVY); hit('hit_heavy2', { mix: 0.55 }, HEAVY); hit('hit_heavy3', {}, HEAVY);
hit('stagger', {}, REEL); hit('stagger2', { mix: 0.5 }, REEL); hit('stagger3', { drop: 1, mix: 0.35 }, REEL);
hit('guard_break', { mix: 0.45 }, HEAVY);

// ---------------------------------------------------------------- falls
const fl = (n, o = {}) => perf(n, { fit: { mode: 'fall', ...o } });
fl('death_front');
fl('death_knees', { start: 0, land: 2.5, map: [[0.65, 0.8], [1.15, 1.5]] });
fl('death_spin', { start: 1.3, mix: 0.3 });
fl('death_back');
fl('death_back4', { own: 1 });
fl('death_back3', { own: 1 });
fl('knockdown_drop');
perf('knockdown_swept', { cap: 'c90_17@2.8:4.6', fit: { mode: 'fall', start: 0.05, land: 0.85, mix: 0.5 } });
// more ways to go down, chosen only for bodies combat kills
const DV = (n, like, thud, end) => add2(n, 'more', { dur: 1.4, hold: true }, { like, inherit: true, set: { thud }, fit: { mode: 'fall', thud, own: 1 } });
DV('death_back5', 'death_back', 0.6); DV('death_back6', 'death_back', 0.65); DV('death_front3', 'death_front', 0.8);

// ---------------------------------------------------------------- second takes
// Other performances of much-used moves, so a long fight does not repeat itself.
const again = (n, k, cap, o = {}) => add2(`${n}_v${k}`, 'more', {}, { like: n, inherit: true, info: { of: n }, cap, fit: { ...A.PERF[n].fit, ...o } });
again('jab', 2, 'am2_E1_JabLeft');
again('cross', 2, '~am2_E3_CrossLeft');
again('kick_front', 2, 'p_pad-0001');
again('kick_round', 2, 'p_pad-0061');
again('kick_high', 2, 'p_pad-0013');
again('kick_side', 2, '~am2_G3_SidekickLeadingRight');
again('backfist', 2, '~am2_E12_BackfistRight');
again('hit_face', 3); again('hit_body', 4); again('hit_heavy', 4); again('hit_shot', 4); again('stagger', 4);
