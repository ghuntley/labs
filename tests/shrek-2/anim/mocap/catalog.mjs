// Every captured clip in the game and where it comes from.
// rb = Microsoft Rocketbox, s100 = 100STYLE, cmu = CMU Graphics Lab, accad = ACCAD Open Motion Project, ual = Quaternius.
import { G, K, Lp, Act, many, custom, arms, legs, M, MA, MG } from './recipes.mjs';
import { talk, Up, React } from './acting.mjs';
import { SHOWS } from './shows.mjs';
import { FIGHTS } from './fights.mjs';

export const CATALOG = {};
const add = o => Object.assign(CATALOG, o);

// ---------------------------------------------------------------- locomotion
const WALK = { upright: 0.5, toon: { swing: 1.35, bob: 1.8, twist: 1.5, roll: 1.6, knee: 1.1 } };
const RUN = { upright: 0.35, toon: { swing: 1.5, bob: 1.5, twist: 1.2, roll: 1.2, knee: 1.15, pump: 0.06 } };
const tw = o => ({ toon: { ...WALK.toon, ...o } }), tr = o => ({ toon: { ...RUN.toon, ...o } });
const wide = (x, y = 0, z = 0) => v => arms(v, (v, a, s) => { v[a] += s * x; v[a + 1] += y; v[a + 2] += z; });
const lift = k => v => legs(v, (v, g) => { v[g + 1] *= k; });
const all = (...f) => (v, u, i) => f.forEach(fn => fn(v, u, i));

add({
  g_man_walk: G('rb:m_walk_neutral_03', { ...WALK, mix: [['accad:Male2_B3_Walk', 0.4]] }),
  g_man_run: G('rb:m_run_neutral', { ...RUN, mix: [['accad:Male2_C3_Run', 0.5]] }),
  g_man_sprint: G('rb:m_run_fast_01', { ...RUN, upright: 0.4 }),
  g_hero_walk: G('rb:m_walk_fast_01', { ...WALK, upright: 0.8, mix: [['s100:Proud_FW', 0.35]], add: { bend: -0.04 } }),
  g_hero_run: G('accad:Male2_C3_Run', { ...RUN, ...tr({ pump: 0.1, out: 0.04, knee: 1.25 }), mix: [['rb:m_run_neutral_01', 0.4]] }),
  g_hero_sprint: G('rb:m_run_fast_01', { ...RUN, upright: 0.4, bob: 1.3 }),
  g_woman_walk: G('rb:f_walk_neutral_01', { ...WALK, mix: [['rb:f_walk_fast_01', 0.4]] }),
  g_woman_run: G('rb:f_run_neutral_01', { ...RUN, mix: [['rb:f_run_neutral', 0.5]] }),
  g_woman_sprint: G('rb:f_run_fast_01', { ...RUN, ...tr({ twist: 0.7, swing: 1.2 }), body: 0.7 }),
  g_lady_walk: G('rb:f_walk_self-assured', { ...WALK, mix: [['rb:f_walk_fast_03', 0.4]], add: { bend: -0.04 } }),
  g_lady_run: G('rb:f_run_neutral_01', { ...RUN, mix: [['rb:f_run_neutral', 0.5]] }),
  g_lady_sprint: G('rb:f_run_fast_01', { ...RUN, ...tr({ twist: 0.7, swing: 1.2 }), body: 0.7 }),
  g_queen_walk: G('rb:f_walk_neutral_03', { ...WALK, ...tw({ twist: 1, roll: 1 }), mix: [['rb:f_walk_self-assured', 0.5]], add: { bend: -0.05 } }),
  g_queen_run: G('rb:f_run_slow_01', { ...RUN, mix: [['rb:f_run_extremefemale', 0.3]] }),
  g_ogress_walk: G('rb:f_walk_fast_03', { ...WALK, mix: [['rb:f_walk_cool_01', 0.4], ['cmu:17_08', 0.25, { arms: 0.2 }]] }),
  g_ogress_run: G('rb:f_run_neutral_02', { ...RUN, mix: [['accad:Male2_C3_Run', 0.4]] }),
  g_ogress_sprint: G('rb:f_run_fast_01', { ...RUN, ...tr({ twist: 0.7, swing: 1.2 }), body: 0.7 }),
  // Shrek: rolling shoulders, arms carried wide, heavy footfall.
  g_ogre_walk: G('rb:m_walk_cool_02', { ...WALK, ...tw({ twist: 1.5, roll: 2.2, out: 0.06, pump: 0.05 }), mix: [['cmu:137_42', 0.5, { legs: 0.2 }], ['cmu:17_08', 0.5, { arms: 0.5, legs: 0.2 }], ['s100:SwingShoulders_FW', 0.15, { arms: 0 }]] }),
  g_ogre_run: G('accad:Male1_C03_Run', { ...RUN, ...tr({ roll: 1.8, pump: 0.16, out: 0.12, knee: 1.2 }), mix: [['accad:Male2_C3_Run', 0.5], ['s100:Heavyset_FR', 0.2, { legs: 0, arms: 0.1, time: 0 }]] }),
  g_ogre_sprint: G('rb:m_run_fast_01', { ...RUN, upright: 0.4, mix: [['s100:Heavyset_FR', 0.25, { legs: 0, time: 0 }]], edit: wide(0.08) }),
  g_heavy_walk: G('rb:m_walk_neutral_03', { ...WALK, mix: [['cmu:17_08', 0.5, { legs: 0.3 }], ['s100:WideLegs_FW', 0.25, { arms: 0, time: 0 }]] }),
  g_heavy_run: G('accad:Male1_C03_Run', { ...RUN, mix: [['s100:Heavyset_FR', 0.3, { legs: 0, time: 0 }]] }),
  g_brute_walk: G('cmu:137_42', { ...WALK, mix: [['rb:m_walk_cool_01', 0.5, { time: 0.8, legs: 0.6 }], ['s100:Heavyset_FW', 0.4, { time: 0 }]], edit: wide(0.05) }),
  g_brute_run: G('accad:Male1_C03_Run', { ...RUN, mix: [['s100:Angry_FR', 0.3, { legs: 0, time: 0 }]], edit: wide(0.1) }),
  // Puss and Charming swagger.
  g_cat_walk: G('rb:m_walk_cool_02', { ...WALK, ...tw({ twist: 1.8, roll: 2, knee: 1.4, out: 0.08 }), mix: [['s100:Strutting_FW', 0.5, { legs: 0.3 }], ['cmu:142_10', 0.3, { arms: 0.1, legs: 0 }]] }),
  g_cat_run: G('rb:m_run_neutral_01', { ...RUN, ...tr({ pump: 0.15, out: 0.08 }), mix: [['s100:Strutting_FR', 0.3, { legs: 0, arms: 0.2, time: 0 }]] }),
  g_prince_walk: G('s100:Proud_FW', { ...WALK, ...tw({ twist: 1.7, roll: 1.8 }), mix: [['rb:m_walk_cool_02', 0.55, { time: 0.7, legs: 0.6 }], ['cmu:142_10', 0.35, { arms: 0.15, legs: 0 }]] }),
  g_prince_run: G('rb:m_run_slow_02', { ...RUN, ...tr({ pump: 0.08 }), mix: [['s100:Proud_FR', 0.3, { legs: 0, arms: 0.2, time: 0 }]] }),
  // Harold bustles.
  g_king_walk: G('rb:m_walk_funny_02', { ...WALK, ...tw({ roll: 2, out: 0.08, pump: 0.14 }), mix: [['s100:Rushed_FW', 0.35], ['s100:LeanBack_FW', 0.3, { arms: 0, legs: 0, time: 0 }]] }),
  g_king_run: G('rb:m_run_funny_02', { ...RUN, mix: [['rb:f_run_funny_01', 0.3]] }),
  g_guard_walk: G('rb:m_walk_neutral_02', { ...WALK, mix: [['s100:March_FW', 0.45], ['cmu:20_06', 0.3, { legs: 0.2 }]] }),
  g_guard_run: G('accad:Male2_C3_Run', { ...RUN, body: 0.8 }),
  g_small_walk: G('cmu:142_08', { ...WALK, mix: [['s100:Elated_FW', 0.35], ['rb:m_walk_funny_02', 0.3]] }),
  g_small_run: G('rb:m_run_funny_02', { ...RUN, mix: [['rb:m_run_neutral', 0.5]] }),
  g_cookie_walk: G('s100:Elated_FW', { ...WALK, ...tw({ twist: 1 }), mix: [['cmu:142_09', 0.4], ['s100:HighKnees_FW', 0.3, { arms: 0, time: 0 }]] }),
  g_cookie_run: G('rb:f_run_funny_01', { ...RUN, mix: [['s100:HighKnees_FR', 0.4, { arms: 0, time: 0 }]] }),
  g_puppet_walk: G('rb:m_walk_funny_01', { ...WALK, mix: [['s100:Robot_FW', 0.5, { legs: 0.2, time: 0 }], ['s100:March_FW', 0.4, { arms: 0.2 }]] }),
  g_puppet_run: G('rb:m_run_funny_02', { ...RUN, mix: [['s100:Robot_FR', 0.4, { legs: 0, time: 0 }]] }),
  g_pig_walk: G('rb:f_walk_funny_02', { ...WALK, ...tw({ roll: 2.5, bob: 2.2 }), mix: [['s100:WideLegs_FW', 0.45, { time: 0, legs: 0.5 }]] }),
  g_pig_run: G('rb:f_run_funny_02', { ...RUN, mix: [['s100:WideLegs_FR', 0.35, { time: 0 }]] }),
  g_wolf_walk: G('rb:m_walk_stroll_01', { ...WALK, mix: [['s100:Depressed_FW', 0.3, { time: 0 }], ['rb:m_walk_cool_01', 0.4]], upright: 0.2 }),
  g_wolf_run: G('rb:m_run_neutral_01', { ...RUN, ...tr({ swing: 1.2, bob: 1.2 }), add: { bend: 0.08 } }),
  g_giant_walk: G('s100:BigSteps_FW', { ...WALK, ...tw({ roll: 2.2, bob: 1.5 }), mix: [['cmu:17_08', 0.5, { legs: 0.2 }], ['s100:WideLegs_FW', 0.3, { arms: 0, time: 0 }]] }),
  g_giant_run: G('accad:Male1_C03_Run', { ...RUN, mix: [['s100:Heavyset_FR', 0.4, { legs: 0, time: 0 }]] }),

  g_strut: G('s100:Strutting_FW', { ...WALK, ...tw({ twist: 2, roll: 2.2 }), add: { bend: -0.06 }, mix: [['rb:m_walk_cool_02', 0.5, { time: 0.7 }], ['cmu:142_10', 0.3, { arms: 0 }]] }),
  g_skip: G('s100:Skip_FW', { bob: 1.8, swing: 1.6, edit: lift(1.3) }),
  g_limp: G('s100:LimpLeft_FW', { even: 0, bob: 3, body: 2.2, mix: [['rb:f_walk_bruised', 0.3, { even: 0 }]] }),
  g_march: G('s100:March_FW', { ...WALK, mix: [['cmu:20_06', 0.4]] }),
  g_sneak: G('s100:Cat_FW', { bob: 1.5, mix: [['cmu:142_16', 0.5, { arms: 0.3, time: 0 }]], add: { hy: -0.08 } }),
  g_tiptoe: G('s100:Tiptoe_FW', { bob: 2, mix: [['s100:HighKnees_FW', 0.5, { arms: 0, time: 0 }]] }),
  g_crouch: G('s100:Crouched_FW', { mix: [['cmu:142_16', 0.5]], add: { hy: -0.2 }, scale: { bend: 0.8 } }),
  g_panic: G('rb:m_run_fast_01', { ...RUN, mix: [['s100:WildArms_FR', 0.6, { legs: 0, time: 0 }]] }),
  g_carry: G('accad:Male1_B20_WalkWithBox', { bob: 1.3, mix: [['s100:LeanBack_FW', 0.2, { arms: 0, legs: 0, time: 0 }]] }),
  g_push: G('s100:Rushed_FW', { add: { bend: 0.2, hy: -0.1 } }),
  g_sad: G('rb:m_walk_slow_01', { ...WALK, upright: 0, mix: [['s100:Depressed_FW', 0.45, { pre: { level: 0 } }]] }),
  g_angry: G('s100:Angry_FW', { ...WALK, upright: 0.2, mix: [['rb:m_walk_fast_01', 0.4]] }),
  g_happy: G('cmu:142_08', { ...WALK, mix: [['s100:Elated_FW', 0.4]] }),
});

// Starts, stops and pivots, played as offsets from the standing end.
const TR = { root: 'none', origin: 'lock', heading: 'travel', fps: 30 };
add({
  go_walk: K('rb:m_walk_start', 0, 1, { ...TR, meta: { play: 0.5 } }),
  go_run: K('accad:Male2_C1_StandToRun', 1.6, 2.9, { ...TR, meta: { play: 0.55 } }),
  stop_walk: K('accad:Male2_B2_WalkToStand', 2.3, 3.5, { ...TR, body: 1.5, meta: { play: 0.6, ref: 1 } }),
  stop_run: K('accad:Male2_C2_RunToStand', 0.9, 2.1, { ...TR, meta: { play: 0.65, ref: 1 } }),
  pivot: K('accad:Male2_B15_WalkTurnAround', 3.4, 4.9, { ...TR, heading: 'lock', meta: { play: 0.45 } }),
});

// ---------------------------------------------------------------- idles and fidgets
const ID = { fps: 10, fade: 1.2, amp: 1.6, origin: 'feet' };
add({
  idle_m1: Lp('rb:m_idle_neutral_06', 0, 16, ID),
  idle_m2: Lp('rb:m_gestic_listen_neutral_02', 4, 20, ID),
  idle_m3: Lp('rb:m_gestic_listen_relaxed_01', 4, 20, ID),
  idle_f1: Lp('rb:f_idle_neutral_03', 0, 16, { ...ID, amp: 2 }),
  idle_f2: Lp('rb:f_gestic_listen_neutral_02', 2, 18, ID),
  idle_f3: Lp('rb:f_gestic_listen_self-assured_01', 8, 24, ID),
  idle_heavy: Lp('s100:Heavyset_ID', 0, 13, { ...ID, amp: 1.2, heading: 'follow', origin: 'follow' }),
  idle_fussy: Lp('rb:m_gestic_listen_nervous_01', 2, 18, { ...ID, amp: 1.2 }),
  idle_lively: Lp('rb:m_gestic_listen_excited_01', 4, 20, { ...ID, amp: 1.2 }),
  idle_nervous: Lp('rb:m_idle_nervous_02', 3, 17, { ...ID, amp: 1, fps: 15, origin: 'follow', heading: 'follow' }),
  idle_nervous_f: Lp('rb:f_idle_nervous_02', 3, 17, { ...ID, amp: 1, fps: 15, origin: 'follow', heading: 'follow' }),
  idle_bored: Lp('rb:m_idle_waiting_02', 8, 22, { ...ID, amp: 1.2 }),
  idle_bored_f: Lp('rb:f_idle_waiting_01', 10, 24, { ...ID, amp: 1.2 }),
  idle_sad: Lp('s100:Depressed_ID', 0, 10, { ...ID, amp: 1.2 }),
  idle_angry: Lp('rb:m_idle_angry_01', 0, 14, { ...ID, amp: 1, fps: 15, heading: 'follow' }),
  idle_angry_f: Lp('rb:f_idle_angry_01', 2, 16, { ...ID, amp: 1, fps: 15, heading: 'follow' }),
});
const FG = { heading: 'mean', origin: 'mean', fps: 15, max: 4.5 };
add({
  fg_look: Act('rb:m_idle_look_around_01', FG), fg_look_f: Act('rb:f_idle_look_around_03', FG),
  fg_look2: Act('rb:m_idle_look_around_02', FG),
  fg_shift: Act('rb:m_idle_roll_head_01', { ...FG, amp: 1.3 }), fg_shift_f: Act('rb:f_idle_roll_head_02', { ...FG, amp: 1.3 }),
  fg_scratch: Act('rb:m_idle_scratch_head_02', FG), fg_scratch_f: Act('rb:f_idle_scratch_head_01', FG),
  fg_stretch: Act('rb:m_idle_stretch_arms_01', FG), fg_stretch_f: Act('rb:f_idle_stretch_arms_01', FG),
  fg_hair: Act('rb:m_idle_touch_hair_01', FG), fg_hair_f: Act('rb:f_idle_touch_hair_01', FG),
  fg_nails: Act('rb:f_idle_finger_nail_01', FG),
  fg_face: Act('rb:m_idle_touch_face_01', FG), fg_face_f: Act('rb:f_idle_touch_face_01', FG),
  fg_dust: Act('rb:m_idle_dust_01', FG), fg_dust_f: Act('rb:f_idle_dust_01', FG),
  fg_shake: Act('rb:m_idle_shake_arms_01', FG), fg_shake_f: Act('rb:f_idle_shake_arms_01', FG),
  fg_yawn: Act('rb:m_idle_yawn_01', FG), fg_yawn_f: Act('rb:f_idle_yawn_01', FG),
  fg_leg: Act('rb:m_idle_shake_leg_01', FG), fg_leg_f: Act('rb:f_idle_move_leg_01', FG),
});

// ---------------------------------------------------------------- conversation
// talk_<family>_<m|f><n>: one gesture phrase each, its stroke landing at `hit`.
const mt = (...l) => l.map(n => `rb:m_gestic_talk_${n}`), ft = (...l) => l.map(n => `rb:f_gestic_talk_${n}`);
const TALK = {
  calm: [mt('neutral_03', 'neutral_04', 'neutral_01'), ft('neutral_03', 'neutral_04', 'neutral_01'), { big: 1.3, lift: 0.06, floor: -0.45 }],
  warm: [mt('relaxed_02', 'relaxed_01', 'neutral_03'), ft('relaxed_01', 'relaxed_02', 'excited_01'), { big: 1.25, lift: 0.1, snap: 1.05, hold: 0.75, grip: 0.2 }],
  bright: [[...mt('excited_02', 'excited_01'), 'cmu:19_08'], [...ft('excited_02', 'excited_01'), 'accad:Female1_D3_ConversationGestures'], { big: 1.35, lift: 0.1, floor: -0.3, span: 0.95, out: 0.08, snap: 1.35, body: 2 }],
  smug: [mt('cool', 'self_assured_01', 'self_assured_02'), ft('cool', 'self-assured_01', 'self-assured_02'), { big: 1.3, lift: 0.1, snap: 1.1, hold: 0.7 }],
  grand: [['rb:m_gestic_presentation_left_01', 'rb:m_gestic_presentation_right_01', ...mt('neutral_05', 'excited_02')], ['rb:f_gestic_presentation_left_01', 'rb:f_gestic_presentation_right_01', ...ft('neutral_05', 'excited_02')], { big: 1.4, lift: 0.12, low: -0.5, floor: -0.2, span: 1, out: 0.12, hold: 0.65, grip: 0.12 }],
  angry: [[...mt('angry_01'), 'cmu:18_10', 'cmu:80_48', 'cmu:19_10'], [...ft('angry_02', 'angry_01'), 'cmu:19_11', 'cmu:18_11'], { big: 1.25, lift: 0.08, floor: -0.3, span: 0.9, snap: 1.5, hold: 0.8, body: 1.8, grip: 0.75, idx: 0.5 }],
  cross: [mt('angry_02', 'self_assured_02', 'neutral_04'), ft('angry_01', 'neutral_05', 'cool'), { big: 1.25, lift: 0.06, snap: 1.4, grip: 0.5, idx: 0.3 }],
  urgent: [[...mt('angry_02', 'neutral_05'), 'cmu:80_14'], [...ft('neutral_05', 'angry_02'), 'cmu:139_25'], { big: 1.25, fwd: 0.08, floor: -0.35, span: 0.85, snap: 1.45, hold: 0.9, rate: 1.1 }],
  fear: [[...mt('nervous_01'), 'cmu:79_74', ...ft('femalestressed_01')], ft('femalestressed_01', 'nervous_02', 'nervous_01'), { big: 1.2, lift: 0.12, snap: 1.4, hold: 0.95, rate: 1.1, body: 1.8 }],
  plead: [[...mt('nervous_01', 'neutral_05'), 'rb:m_moderate_01'], [...ft('nervous_02', 'excited_01'), 'rb:f_moderate_01'], { big: 1.1, out: -0.06, lift: 0.1, fwd: 0.08, snap: 1.1, grip: 0.25 }],
  sad: [[['cmu:79_71', { min: 0.4 }], ...mt('neutral_02', 'relaxed_01')], [['cmu:79_71', { min: 0.4 }], ...ft('neutral_02', 'neutral_01')], { big: 1.15, lift: 0, floor: -0.6, span: 0.5, snap: 1, hold: 0.8, rate: 0.8, low: -0.85 }],
  shock: [[...mt('excited_02'), 'cmu:79_74', 'cmu:120_15'], [...ft('excited_02', 'femalestressed_01'), 'cmu:120_16'], { big: 1.35, lift: 0.12, floor: -0.25, span: 0.9, out: 0.1, snap: 1.6, hold: 0.6, grip: 0.1 }],
  doubt: [['rb:m_gestic_shrug_02', ...mt('neutral_04', 'cool')], ['rb:f_gestic_shrug_02', ...ft('neutral_04', 'relaxed_02')], { big: 1.3, out: 0.1, lift: 0.06, span: 0.85, grip: 0.2 }],
  flat: [mt('neutral_01', 'neutral_02', 'relaxed_01'), ft('neutral_01', 'neutral_02', 'relaxed_01'), { big: 1.1, lift: 0.02, floor: -0.58, span: 0.5, snap: 1.1, rate: 0.9, low: -0.85, min: 0.5 }],
};
for (const [f, [m, w, o]] of Object.entries(TALK)) { add(talk(`talk_${f}_m`, m, 8, o)); add(talk(`talk_${f}_f`, w, 8, o)); }

const LS = { amp: 2, fps: 10 };
add({
  listen_calm: Up('rb:m_gestic_listen_neutral_03', 4, 18, LS), listen_calm_f: Up('rb:f_gestic_listen_neutral_03', 3, 17, LS),
  listen_warm: Up('rb:m_gestic_listen_relaxed_01', 18, 32, LS), listen_warm_f: Up('rb:f_gestic_listen_neutral_01', 4, 18, { ...LS, amp: 2.6 }),
  listen_bright: Up('rb:m_gestic_listen_excited_01', 10, 24, { ...LS, amp: 1.6 }), listen_bright_f: Up('rb:f_gestic_listen_excited_01', 4, 18, { ...LS, amp: 1.2 }),
  listen_cross: Up('rb:m_gestic_listen_angry_01', 8, 22, LS), listen_cross_f: Up('rb:f_gestic_listen_angry_01', 8, 22, { ...LS, amp: 1.5 }),
  listen_fear: Up('rb:m_gestic_listen_nervous_01', 16, 30, { ...LS, amp: 1.6 }), listen_fear_f: Up('rb:f_gestic_listen_nervous_01', 6, 20, { ...LS, amp: 1.5 }),
  listen_smug: Up('rb:m_gestic_listen_right_01', 8, 22, LS), listen_smug_f: Up('rb:f_gestic_listen_self-assured_01', 10, 24, LS),
  listen_seat: Up('rb:m_sit_chair_idle_waiting_02', 4, 20, { ...LS, amp: 2.2 }), listen_seat_f: Up('rb:f_sit_chair_idle_waiting_02', 6, 22, { ...LS, amp: 2.2 }),
  listen_seat2: Up('rb:m_sit_chair_idle_nervous_01', 8, 24, { ...LS, amp: 2 }), listen_seat2_f: Up('rb:f_sit_chair_idle_neutral_02', 14, 30, { ...LS, amp: 2.6 }),
  listen_table: Up('rb:m_sit_table_idle_waiting_01', 2, 18, { ...LS, amp: 2 }), listen_table_f: Up('rb:f_sit_table_idle_relaxed_01', 6, 22, { ...LS, amp: 2 }),
  react_yes: React('rb:m_gestic_listen_accept_03', 0.2, 2.6, { gain: 2.5 }), react_yes_f: React('rb:f_gestic_listen_accept_04', 0.3, 2.8, { gain: 2 }),
  react_no: React('rb:m_gestic_listen_deny_03', 0.3, 3, { gain: 2.5 }), react_no_f: React('rb:f_gestic_listen_deny_04', 0.4, 3, { gain: 2.2 }),
  react_no2: React('rb:m_gestic_listen_deny_05', 0.1, 2.8, { gain: 2.2 }), react_no2_f: React('rb:f_gestic_listen_deny_03', 0, 1.95, { gain: 2.5 }),
  react_laugh: React('rb:m_gestic_laugh_low', 3, 5.8, { gain: 2.2 }), react_laugh_f: React('rb:f_gestic_laugh_loud', 1, 3.8, { gain: 2.5 }),
  react_shrug: React('rb:m_gestic_shrug_02', 0.4, 3, { gain: 2 }), react_shrug_f: React('rb:f_gestic_shrug_02', 0.5, 3.3, { gain: 2 }),
});

add(SHOWS);
add(FIGHTS);
