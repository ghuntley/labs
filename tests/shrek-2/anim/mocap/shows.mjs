// Captured reactions, dances, work, falls and get-ups. Played by games/shrek-2/anim/perform.js.
import { Shot, Loop, dance, Fall, Rise } from './perform.mjs';
export const SHOWS = {};
const add = o => Object.assign(SHOWS, o);

// ---------------------------------------------------------------- dances
const D = { beats: 8 };
add(dance('dance_cool_m', 'rb:m_dancing_cool', 4, D));
add(dance('dance_cool_f', 'rb:f_dancing_cool', 4, D));
add(dance('dance_hard_m', 'rb:m_dancing_aggressive', 3, { ...D, body: 1.2, swing: 1.15 }));
add(dance('dance_hard_f', 'rb:f_dancing_aggressive', 3, { ...D, body: 1.2, swing: 1.15 }));
add(dance('dance_silly_m', 'rb:m_dancing_silly', 4, D));
add(dance('dance_silly_f', 'rb:f_dancing_silly', 4, { ...D, lift: 0.15 }));
add(dance('dance_easy_m', 'rb:m_dancing_neutral', 2, { ...D, body: 1.8, swing: 1.6, bob: 2, lift: 0.15 }));
add(dance('dance_easy_f', 'rb:f_dancing_neutral', 2, { ...D, body: 1.8, swing: 1.6, bob: 2, lift: 0.15 }));
add(dance('dance_show_m', 'rb:m_dancing_sexy', 3, D));
add(dance('dance_flow_f', 'rb:f_dancing_affective', 3, { ...D, body: 1.5, swing: 1.3 }));
add(dance('dance_twist_', 'cmu:141_12', 2, { ...D, from: 0.3, body: 1.1, swing: 1.1, bob: 1.2 }));
add(dance('dance_charl_', 'cmu:93_03', 1, { ...D, from: 0.2, body: 1.1, swing: 1.1, bob: 1.1, raise: 0.2 }));
add(dance('dance_chick_', 'cmu:143_34', 2, { ...D, from: 0.5, low: 0.25 }));
add(dance('dance_salsa_', 'cmu:60_01', 2, { ...D, from: 4, to: 14, body: 1.2 }));
add(dance('dance_salsa2_', 'cmu:61_01', 2, { ...D, from: 3, to: 30, body: 1.2, maxTurn: 1.6 }));
add(dance('dance_hop_', 'cmu:85_03', 2, { ...D, from: 5, to: 25, minHy: 0.8, body: 1.15, swing: 1.1, bob: 1.2, raise: 0.15 }));
add(dance('dance_hop2_', 'cmu:85_11', 1, { ...D, from: 2, to: 14, minHy: 0.8, maxTurn: 1.5, body: 1.15, swing: 1.1, bob: 1.2 }));
add(dance('dance_toon_', 'cmu:120_05', 1, { ...D, from: 3, to: 10.5, body: 1, lift: 0.4, out: 0.3, reach: 0.8 }));
add(dance('dance_toon2_', 'cmu:120_06', 2, { ...D, from: 1, body: 1, lift: 0.4, out: 0.3, reach: 0.8 }));
add(dance('dance_bear_', 'cmu:55_12', 2, { ...D, from: 1, lift: 0.25, out: 0.15 }));
add(dance('dance_lindy_', 'cmu:93_05', 1, { ...D, from: 1, body: 1.2, maxTurn: 1.6 }));
add(dance('dance_lindyf_', 'cmu:93_04', 1, { ...D, from: 1, body: 1.2, maxTurn: 1.6 }));
add(dance('dance_jive_', 'cmu:93_06', 2, { ...D, from: 1, body: 1.2 }));

// ---------------------------------------------------------------- cheering
const CH = { high: 3, grip: 0.85, bob: 1.3, body: 1.3, raise: 0.1, keep: { bend: 0.3 } };
add({
  cheer_m1: Shot('rb:m_cheer_02', 0.2, 2.6, CH), cheer_m2: Shot('rb:m_cheer_02', 9.8, 12.4, CH),
  cheer_m3: Shot('rb:m_cheer_04', 0.4, 3.0, { ...CH, grip: 0.5, swing: 1.5 }), cheer_m4: Shot('rb:m_cheer_02', 5.4, 7.6, CH),
  cheer_m5: Shot('rb:m_wave_02', 0.7, 3.2, { ...CH, grip: 0.3 }),
  cheer_f1: Shot('rb:f_cheer_02', 4.9, 7.0, { ...CH, raise: 0.2 }), cheer_f2: Shot('rb:f_wave_02', 1.1, 3.3, { ...CH, grip: 0.2 }),
  cheer_f3: Shot('rb:f_cheer_01', 3.6, 5.8, { ...CH, raise: 0.2 }), cheer_f4: Shot('rb:f_cheer_04', 2.5, 4.9, { ...CH, grip: 0.6 }),
  win_m1: Shot('rb:m_cheer_02', 0.1, 3.4, { ...CH, zero: false }), win_m2: Shot('rb:m_cheer_02', 9.6, 13, { ...CH, zero: false }),
  win_m3: Shot('cmu:79_69', 5.6, 8.6, { ...CH, grip: 0.5, zero: false, raise: 0.25 }),
  win_f1: Shot('rb:f_cheer_02', 4.4, 7.8, { ...CH, zero: false, raise: 0.2 }), win_f2: Shot('rb:f_cheer_01', 2.8, 6.2, { ...CH, zero: false, raise: 0.25 }),
  crowd_m1: Loop('rb:m_cheer_02', 0.6, 3.0, { ...CH, fade: 0.5 }), crowd_m2: Loop('rb:m_cheer_02', 10, 13, CH),
  crowd_m3: Loop('cmu:79_69', 5.8, 8.6, { ...CH, grip: 0.5, raise: 0.3 }), crowd_m4: Loop('rb:m_wave_02', 1.3, 4.8, { ...CH, grip: 0.2 }),
  crowd_m5: Loop('rb:m_cheer_02', 5.8, 8.0, { ...CH, fade: 0.5 }),
  crowd_f1: Loop('rb:f_cheer_02', 5.2, 7.8, { ...CH, raise: 0.25, fade: 0.5 }), crowd_f2: Loop('rb:f_cheer_01', 2.5, 6, { ...CH, raise: 0.3, swing: 1.4 }),
  crowd_f3: Loop('rb:f_wave_02', 1.3, 3.3, { ...CH, grip: 0.2, fade: 0.4 }), crowd_f4: Loop('rb:f_wave_02', 4.6, 6.8, { ...CH, grip: 0.2, fade: 0.5 }),
  clap_m1: Loop('rb:m_claphands_01', 2.5, 6, { swing: 1, body: 1.8, grip: 0.1 }), clap_m2: Loop('rb:m_claphands_02', 3, 9, { swing: 1, body: 1.8, grip: 0.1 }),
  clap_f1: Loop('rb:f_claphands_01', 3, 9, { swing: 1, body: 1.8, grip: 0.1 }), clap_f2: Loop('rb:f_claphands_02', 2, 8, { swing: 1, body: 1.6, grip: 0.1 }),
});

// ---------------------------------------------------------------- reactions
const LA = { zero: false, body: 0.8, head: 1.1, swing: 1.1, keep: { bend: 0.5 }, scale: { bend: 0.6 } };
add({
  laugh_m1: Shot('rb:m_gestic_laugh_extreme', 0.8, 3.8, LA), laugh_m2: Shot('rb:m_gestic_laugh_extreme', 4.4, 7.2, LA),
  laugh_m3: Shot('cmu:79_70', 1.8, 4.6, LA), laugh_m4: Shot('cmu:14_18', 6.4, 9.6, LA), laugh_m5: Shot('cmu:13_14', 14.2, 17.2, LA),
  laugh_f1: Shot('rb:f_gestic_laugh_extreme', 3.8, 6.6, LA), laugh_f2: Shot('rb:f_gestic_laugh_extreme', 14, 16.8, LA),
  laugh_f3: Shot('rb:f_gestic_laugh_loud', null, 3, { zero: false, body: 2.2, head: 2 }),
  wave_m1: Shot('rb:m_wave_01', 0.3, 2.3, { right: 1, swing: 1.3, grip: 0.1, body: 1.8 }), wave_m2: Shot('cmu:141_16', 0.2, 3.4, { right: 1, swing: 1.3, grip: 0.1, raise: 0.15 }),
  wave_f1: Shot('rb:f_wave_01', 0.8, 2.8, { right: 1, swing: 1.3, grip: 0.1, body: 1.8 }), wave_f2: Shot('cmu:113_27', 0.4, 2.2, { right: 1, swing: 1.4, grip: 0.1, raise: 0.25 }),
  shrug_m1: Shot('cmu:141_21', 1.0, 2.8, { swing: 1.8, body: 2, grip: 0.15 }), shrug_m2: Shot('rb:m_gestic_shrug_02', 0.9, 2.8, { swing: 2, body: 2.4, grip: 0.15 }),
  shrug_f1: Shot('rb:f_gestic_shrug_02', 1.3, 3.3, { swing: 2, body: 2.4, grip: 0.15 }),
  stretch_m1: Shot('cmu:143_30', 1, 5.3, { grip: 0.5, raise: 0.2 }), stretch_m2: Shot('cmu:141_13', 1, 4.4, { grip: 0.5, raise: 0.2 }),
  stretch_f1: Shot('cmu:113_23', 0.6, 6.2, { grip: 0.4 }),
  flex_m1: Shot('cmu:79_94', 5.5, 9.5, { grip: 1, zero: false, body: 1.3, yaw: 0.6 }), flex_m2: Shot('cmu:55_22', 7.3, 9.6, { grip: 1, zero: false, body: 1.2, yaw: 0.6, lim: 0.2 }),
  bow_m1: Shot('cmu:113_02', 0.3, 2.9, { body: 1, head: 1, swing: 1, keep: { bend: 1, nod: 1 }, range: { twist: [-0.3, 0.3] } }),
  bow_f1: Shot('cmu:113_03', 0.4, 2.5, { body: 1.3, swing: 1.2 }), bow_f2: Shot('cmu:141_26', 2.8, 4.3, { body: 1, swing: 1 }),
  startle_m1: Shot('cmu:120_16', 5.5, 6.7, { grip: 0.1, travel: 0.5, lim: 0.3, follow: 0.25, zero: false, keep: { bend: 1 } }),
  startle_m2: Shot('cmu:76_03', 0.9, 2.3, { grip: 0.1, travel: 0.5, lim: 0.3, body: 1.3, yaw: 0.4 }),
  startle_m3: Shot('cmu:120_15', 7.4, 8.6, { grip: 0.1, travel: 0.5, lim: 0.3, follow: 0.25, zero: false, keep: { bend: 1 } }),
  recoil_m1: Shot('cmu:76_11', 0.5, 1.7, { grip: 0.2, travel: 0.4, lim: 0.3, body: 1.6 }), recoil_m2: Shot('cmu:76_06', 0.1, 1.4, { grip: 0.2, travel: 0.5, lim: 0.3, body: 1.6 }),
  recoil_m3: Shot('ual:2_Idle_Shield_Break', 0, 1.0, { grip: 0.3, lim: 0.3, zero: false }),
  stumble_m1: Shot('cmu:104_13', 0.6, 2.1, { travel: 0.2, lim: 0.3, origin: 'mean', zero: false, yaw: 0.5 }),
  stumble_m2: Shot('cmu:142_02', 7.7, 9.1, { travel: 0.2, lim: 0.3, origin: 'mean', zero: false, follow: 0.4 }),
  cough_m1: Shot('rb:m_idle_cough_01', null, 2.2, { body: 2.4, head: 2, right: 1 }), cough_f1: Shot('rb:f_idle_cough_01', null, 2.2, { body: 2.4, head: 2, right: 1 }),
  tantrum_m1: Shot('cmu:79_74', 4.0, 6.4, { zero: false, grip: 1, body: 1.5 }), tantrum_m2: Shot('cmu:80_48', 6.2, 9.2, { zero: false, grip: 1, body: 1.5 }),
  tantrum_f1: Shot('rb:f_idle_angry_01', null, 3, { zero: false, grip: 1, body: 1.8, swing: 1.5 }),
  roar_m1: Shot('cmu:120_02', 5.0, 6.8, { zero: false, grip: 0.6, body: 0.8, keep: { bend: 0.5 }, lim: 0.25, yaw: 0.5 }), roar_m2: Shot('cmu:79_45', 4.5, 8, { zero: false, grip: 0.6, body: 1.4 }),
  present_m1: Shot('rb:m_gestic_presentation_right_01', 1.6, 4.0, { grip: 0.1, swing: 1.3, body: 1.8, right: 1 }), present_m2: Shot('rb:m_gestic_presentation_right_01', 19.8, 22.2, { grip: 0.1, swing: 1.3, body: 1.8, right: 1 }),
  present_f1: Shot('rb:f_gestic_presentation_right_01', 2.6, 5.4, { grip: 0.1, swing: 1.3, body: 1.8, right: 1 }),
  look_m1: Shot('rb:m_idle_look_around_01', null, 4, { head: 1.3, body: 1.6 }), look_f1: Shot('rb:f_idle_look_around_03', null, 4, { head: 1.3, body: 1.6 }),
  hair_m1: Shot('cmu:79_84', null, 3, { zero: false, right: 1 }),
  point_m1: Shot('cmu:139_25', 1.8, 3.6, { zero: false, right: 1, body: 1.5 }), point_m2: Shot('cmu:23_21', null, 2, { zero: false, right: 1, body: 1.5 }),
  beckon_m1: Shot('rb:m_invite_sit', null, 2, { right: 1, body: 1.8 }), beckon_f1: Shot('rb:f_invite_sit', null, 2, { right: 1, body: 1.8 }),
  sigh_m1: Shot('rb:m_gestic_listen_sad_01', null, 2.5, { body: 2.4, head: 1.6 }), sigh_f1: Shot('rb:f_gestic_listen_sad_01', null, 2.5, { body: 2.4, head: 1.6 }),
  twirl_m1: Shot('cmu:75_09', 0.8, 2.3, { follow: 0.15, drift: 0.3, zero: false, lim: 0.15, lock: 0, grip: 0.2 }), twirl_f1: Shot('cmu:55_01', null, 1.6, { follow: 0.15, drift: 0.3, zero: false, lim: 0.15, lock: 0, grip: 0.2, maxTurn: 99, high: 2 }),
  twirl_f2: Shot('cmu:05_02', 5.2, 6.8, { follow: 0.15, drift: 0.3, zero: false, lim: 0.15, lock: 0, grip: 0.2 }),
});

// ---------------------------------------------------------------- moods held
const MD = { body: 1.4, head: 1.3, fps: 12 };
add({
  cry_m1: Loop('cmu:79_72', null, 7, { ...MD, body: 2, keep: { bend: 1, nod: 1 } }), cry_m2: Loop('cmu:80_45', null, 7, { ...MD, body: 2.4, keep: { bend: 1, nod: 1 } }),
  fear_m1: Loop('cmu:79_73', null, 6, { ...MD, body: 1.8, swing: 1.4, grip: 0.3 }), fear_m2: Loop('cmu:142_17', null, 6, { ...MD, grip: 0.3, maxTurn: 2 }),
  panic_m1: Loop('cmu:120_16', 5.8, 9.0, { ...MD, reach: 0.5, fps: 20, grip: 0.1, follow: 0.5, drift: 0.6, lim: 0.25, body: 0.8, keep: { bend: 0.3 } }), panic_m2: Loop('cmu:79_74', 7, 10, { ...MD, fps: 20, grip: 0.2, rate: 1.3 }),
  dizzy_m1: Loop('cmu:137_15', null, 8, { ...MD, body: 1.5, lim: 0.3, maxTurn: 2 }), dizzy_m2: Loop('rb:m_drunk_gestic_02', null, 8, { ...MD, body: 1.8, sway: 2 }),
  struggle_m1: Loop('cmu:19_03', 1.5, 4.6, { ...MD, fps: 20, grip: 1, lim: 0.25, drift: 0.5 }), struggle_m2: Loop('cmu:19_04', 0.8, 3.8, { ...MD, fps: 20, grip: 1, lim: 0.25, drift: 0.5 }),
  sing_m1: Loop('cmu:120_04', 15, 24, { ...MD, fps: 15, grip: 0.15, body: 1.2 }), sing_m2: Loop('cmu:120_04', 2, 9.5, { ...MD, fps: 15, grip: 0.15, body: 1, minHy: 0.5 }),
  sing_f1: Loop('rb:f_dancing_affective', null, 8, { ...MD, grip: 0.15, body: 1.5, swing: 1.3, high: 2 }), sing_f2: Loop('rb:f_moderate_01', null, 8, { ...MD, grip: 0.15, body: 1.8, swing: 1.5, high: 2, raise: 0.3 }),
});

// ---------------------------------------------------------------- work and music
const WK = { body: 1.4, head: 1.2, fps: 15 }, TB = { ...WK, body: 1.6, swing: 1, size: 0.22, anchor: [-0.14, -0.42, 0.6], grip: 0.45, fps: 18, range: { bend: [-0.1, 0.4], turn: [-0.5, 0.5] } };
add({
  work_m1: Loop('rb:m_work_table', null, 7, { ...TB, body: 1.8 }), work_m2: Loop('cmu:79_14', null, 7, TB), work_m3: Loop('cmu:79_10', null, 7, TB),
  work_m4: Loop('cmu:62_03', null, 6, { ...TB, grip: 0.8 }), work_m5: Loop('cmu:80_17', null, 7, TB), work_m6: Loop('cmu:62_01', null, 6, { ...TB, grip: 0.8 }),
  work_f1: Loop('rb:f_work_table', null, 7, { ...TB, body: 1.8 }), work_f2: Loop('rb:f_work_mid', null, 7, { ...TB, body: 1.8 }),
  hammer_m1: Loop('cmu:62_07', null, 5, { ...WK, grip: 0.9, fps: 20 }),
  stir_m1: Loop('cmu:79_13', null, 7, { ...WK, grip: 0.9, swing: 1.5 }), stir_m2: Loop('cmu:80_16', null, 7, { ...WK, grip: 0.9, swing: 1.5 }),
  piano_m1: Loop('cmu:80_70', null, 8, { ...WK, body: 1.8, head: 1.6, upper: 1, fps: 20 }), piano_m2: Loop('cmu:79_19', null, 7, { ...WK, body: 1.8, head: 1.6, upper: 1, fps: 20 }),
  drum_m1: Loop('cmu:80_13', null, 6, { ...WK, grip: 1, fps: 24, body: 1.2 }), drum_m2: Loop('cmu:79_18', null, 6, { ...WK, grip: 1, fps: 24 }),
  pull_m1: Loop('cmu:81_07', null, 5, { ...WK, grip: 1, keep: { bend: 1 }, lim: 0.25, drift: 0.6, minHy: 0.4 }), pull_m2: Loop('cmu:18_03', 1.4, 4.4, { ...WK, grip: 1, keep: { bend: 1 }, lim: 0.25, drift: 0.6 }),
  push_m1: Loop('cmu:82_06', null, 5, { ...WK, grip: 0.2, keep: { bend: 1 }, lim: 0.25, drift: 0.6 }),
  bang_m1: Loop('cmu:82_16', null, 4, { ...WK, grip: 1, fps: 20 }),
  search_m1: Loop('cmu:77_06', null, 7, { ...WK, keep: { bend: 1, nod: 1 }, body: 1.1 }),
  drive_m1: Loop('cmu:79_76', null, 8, { ...WK, upper: 1, grip: 0.9, body: 1.5 }),
  pick_m1: Shot('accad:Male2_A5_PickUpBox', null, 3, { minHy: 0, keep: { bend: 1 }, body: 1, head: 1, swing: 1, grip: 0.6 }),
  pick_f1: Shot('accad:Female1_A05_PickUpBox', null, 3, { minHy: 0, keep: { bend: 1 }, body: 1, head: 1, swing: 1, grip: 0.6 }),
});

// ---------------------------------------------------------------- falls and get-ups
add({
  fall_back1: Fall('cmu:90_18', 0.55, 2.2),
  fall_back2: Fall('ual:1_Death01', 0.1, 2.1),
  fall_back3: Fall('ual:2_Hit_Knockback_RM', 0.07, 0.85, { travel: 0.3, maxYaw: 0.3 }),
  fall_slow: Fall('cmu:140_08', 0.8, 5.4, { back: 1, trim: 1, warp: 1.2, maxYaw: 0.4 }),
  fall_front1: Fall('cmu:140_01', 1.2, 4.8, { front: 1, back: 1, trim: 1, warp: 1.3 }),
  fall_front2: Fall('cmu:77_16', 1.3, 4.0, { front: 1, back: 1, trim: 1, warp: 1.3 }),
  fall_front3: Fall('cmu:90_16', 2.75, 4.8, { front: 1, travel: 0.3 }),
  rise_back1: Rise('cmu:140_08', 0.8, 5.6), rise_back2: Rise('cmu:113_08', 10.2, 14), rise_back3: Rise('ual:2_LayToIdle', 0, 1.55, { maxYaw: 0.35 }),
  rise_front1: Rise('cmu:140_01', 1.2, 5.0, { front: 1 }), rise_front2: Rise('cmu:77_16', 1.3, 4.2, { front: 1 }),
});
