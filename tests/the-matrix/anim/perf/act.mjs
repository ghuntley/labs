// Performed idles, postures, conversation and gestures.
import * as A from '../lib/perform.mjs';
import { auto, loopOf, planted, maskOf, busiest } from '../clips/common.mjs';
const { perf, add2, guide, edit, maskFor, beats, posture, B, clamp } = A;

// ---------------------------------------------------------------- character idles
// Each attitude is now a captured idle that keeps part of the authored bearing.
const att = (n, cap, o) => perf(n, { cap, fit: { mode: 'attitude', ...o } });
att('idle_poised', 'rm_idle_neutral_05@2:10', { k: 0.5, keep: { arms: 1 }, hold: ['handL', 'handR'], amp: 0.8 });
att('idle_agent', 'rm_idle_neutral_06@3:11', { k: 0.7, keep: { arms: 1 }, hold: ['handL', 'handR'], amp: 0.4, stance: 0.8 });
att('idle_agent2', 'rm_idle_breathe_03@2:10', { k: 0.7, amp: 0.45, stance: 0.8 });
att('idle_guarded', 'rm_idle_neutral_07@0:8', { k: 0.4, keep: { arms: 0.3 } });
att('idle_alert', 'rf_gestic_listen_self-assured_01@4.5:12.5', { k: 0.4, keep: { arms: 0.2 } });
att('idle_loose', 'rm_gestic_listen_neutral_03@6:14', { k: 0.5, keep: { arms: 0.3 } });
att('idle_homely', 'rf_idle_neutral_05@3:11', { k: 0.5, keep: { arms: 1 }, hold: ['handL', 'handR'] });
att('idle_eager', 'rm_gestic_listen_excited_01@3:11', { k: 0.4, keep: { arms: 0.5 } });
att('idle_heavy', 'rm_idle_angry_01@2:10', { k: 0.6, stance: 0.8 });
att('idle_old', 'rm_gestic_listen_sad_01@3:11', { k: 0.7, keep: { arms: 0.3 } });
// more idles for extras
const idle = (n, src, o = {}) => add2(n, 'talk', { dur: 8, loop: true }, { make: () => { const s = auto(src, 8, { calm: true, gapW: 3, fps: 12, ...o }); return planted(s); } });
idle('idle_4', 'rm_idle_neutral_05', { at: 7 }); idle('idle_5', 'rm_idle_neutral_06', { at: 7 }); idle('idle_6', 'rm_idle_waiting_01', { at: 1 });
idle('idle_f3', 'rf_idle_neutral_08'); idle('idle_f4', 'rf_idle_waiting_01'); idle('idle_f5', 'rf_idle_waiting_02');

// ---------------------------------------------------------------- conversation
const TALK = { dur: 8, loop: true, upper: true, kind: 'talk' };
const talk = (n, src, o = {}) => add2(n, 'talk', { ...TALK, dur: o.len || 8 }, { make: (G, m) => {
  const s = auto(src, o.len || 8, { fps: 15, gapW: 1.5, damp: 0.6, ...o });
  if (o.post) posture(s, o.post);
  m.info.beats = beats(s); return planted(s);
} });
const M = 'rm_gestic_', F = 'rf_gestic_';
const MORE = {
  talk_3: M + 'talk_neutral_03', talk_4: M + 'talk_neutral_04', talk_5: M + 'talk_neutral_05',
  talk_sure2: M + 'talk_self_assured_01', talk_intense2: M + 'talk_excited_02', talk_explain2: M + 'presentation_left_01', talk_explain3: M + 'presentation_right_02',
  talk_calm3: M + 'talk_relaxed_01@0.5', talk_nervous2: M + 'talk_nervous_01@7', talk_sad2: M + 'talk_sad_01@7', talk_cool2: M + 'talk_cool@0.5',
  talk_f_2: F + 'talk_neutral_02', talk_f_3: F + 'talk_neutral_03', talk_f_4: F + 'talk_neutral_04', talk_f_5: F + 'talk_neutral_05',
  talk_f_calm2: F + 'talk_relaxed_02', talk_f_sure2: F + 'talk_self-assured_01', talk_f_angry2: F + 'talk_angry_02', talk_f_intense2: F + 'talk_excited_02',
  talk_f_nervous2: F + 'talk_nervous_02', talk_f_nervous3: F + 'talk_femalestressed_01', talk_f_explain: F + 'presentation_right_01', talk_f_explain2: F + 'presentation_left_01',
};
for (const [n, v] of Object.entries(MORE)) { const [src, at] = v.split('@'); talk(n, src, at ? { at: +at, mirror: true, len: 6 } : /angry|intense|nervous/.test(n) ? { len: 6 } : {}); }
// beats for the loops that were already there
for (const n of 'talk talk_2 talk_calm talk_intense talk_angry talk_explain talk_cool talk_nervous talk_sad talk_sure talk_f talk_f_calm talk_f_angry talk_f_intense talk_f_sure talk_f_cool talk_f_nervous talk_f_sad talk_calm2 talk_angry2 sit_talk sit_talk_f sit_talk_calm sit_talk_sure sit_talk_angry sit_talk_intense sit_talk_sad sit_talk_nervous sit_talk_cool sit_talk_f_calm sit_talk_f_sure sit_talk_f_angry sit_talk_f_intense sit_talk_f_sad'.split(' '))
  perf(n, { make: (G, m) => { m.info.beats = beats(G.seq); return G.seq.clone(); } });

const listen = (n, src, o = {}) => add2(n, 'talk', { ...TALK, dur: 8 }, { make: () => planted(auto(src, 8, { fps: 12, gapW: 2, calm: false, k: 0.3, ...o })) });
listen('listen_2', M + 'listen_neutral_02'); listen('listen_3', M + 'listen_accept_05');
listen('listen_angry', M + 'listen_angry_01', { at: 3 }); listen('listen_nervous', M + 'listen_nervous_01'); listen('listen_sad', M + 'listen_sad_01'); listen('listen_intense', M + 'listen_excited_01');
listen('listen_think', M + 'thoughtful_01', { at: 2.5 }); listen('listen_calm', M + 'listen_relaxed_01'); listen('listen_sure', M + 'listen_neutral_03', { at: 4 }); listen('listen_4', M + 'listen_deny_06', { at: 1, k: 0 });
listen('listen_f_2', F + 'listen_neutral_02'); listen('listen_f_3', F + 'listen_neutral_03'); listen('listen_f_calm', F + 'listen_relaxed_01');
listen('listen_f_angry', F + 'listen_angry_01'); listen('listen_f_nervous', F + 'listen_nervous_01'); listen('listen_f_sad', F + 'listen_sad_01'); listen('listen_f_intense', F + 'listen_excited_01');
listen('listen_f_sure', F + 'listen_self-assured_01', { at: 5 }); listen('listen_f_4', F + 'listen_accept_05');
// short answers a listener gives: agreement and doubt
const reply = (n, src) => { const d = Math.min(3.6, A.libIndex()[src].n / A.libIndex()[src].fps - 0.1); add2(n, 'talk', { dur: d, upper: true, add: 2 }, { make: () => {
  const s = A.mocap(src).cut(0, d).center(0).ground().retime(d, 20), r = s.f[0].clone();
  s.each((p, t) => { const e = A.env(t, 0, 0.15, d - 0.6, d); p.blend(r, 1 - e); }); s.f[s.n - 1] = r.clone(); return planted(s); } }); };
reply('hear_yes', M + 'listen_accept_02'); reply('hear_yes2', M + 'listen_accept_01'); reply('hear_yes3', M + 'listen_accept_04');
reply('hear_no', M + 'listen_deny_04'); reply('hear_no2', M + 'listen_deny_02');
reply('hear_f_yes', F + 'listen_accept_01'); reply('hear_f_yes2', F + 'listen_accept_03'); reply('hear_f_yes3', F + 'listen_accept_02');
reply('hear_f_no', F + 'listen_deny_02'); reply('hear_f_no2', F + 'listen_deny_03');

// seated
const seat = s => { const dy = 0.585 - s.f[0].p[1]; return s.each(p => edit(p, e => e.move([0, dy, 0]))); };
const SIT = { dur: 8, loop: true, seat: 0.45, kind: 'sit' };
const sit = (n, src, at = 2) => add2(n, 'talk', SIT, { make: () => planted(seat(loopOf(src, at, 8, { fps: 12, ground: false }))) });
sit('sit_5', 'rm_sit_chair_idle_waiting_02'); sit('sit_nervous', 'rm_sit_chair_idle_nervous_01');
sit('sit_f3', 'rf_sit_chair_idle_neutral_02'); sit('sit_f4', 'rf_sit_chair_idle_waiting_01'); sit('sit_f5', 'rf_sit_chair_idle_relaxed_01');
const sitTalk = (n, src, base) => add2(n, 'talk', { ...SIT, dur: 6 }, { make: (G, m) => {
  const s = seat(loopOf(base, 1, 6, { fps: 15, ground: false })), t = auto(src, 6, { fps: 15 });
  const mask = maskOf('chest', 'upperChest', 'neck', 'head', 'shoulder*', 'upperArm*', 'foreArm*', 'hand*'); mask[B.chest] = 0.5;
  s.each((p, tt, i) => { p.blend(t.f[Math.min(i, t.n - 1)], 0.85, mask, false);
    edit(p, e => { for (const k of ['L', 'R']) { const a = e.saved[k].at; if (a[1] < 0.85) e.reach(k, [a[0] * 0.9, 0.85 + (a[1] - 0.85) * 0.3 - 0.12, Math.max(a[2], 0.2) + 0.08]); } }, {}); });
  s.closeLoop(0.3); m.info.beats = beats(s); return planted(s);
} });
sitTalk('sit_talk_2', M + 'talk_neutral_03', 'rm_sit_chair_breathe_01'); sitTalk('sit_talk_calm2', M + 'talk_relaxed_02', 'rm_sit_chair_breathe_01');
sitTalk('sit_talk_sure2', M + 'talk_self_assured_01', 'rm_sit_chair_breathe_01'); sitTalk('sit_talk_angry2', M + 'talk_angry_02', 'rm_sit_chair_breathe_01');
sitTalk('sit_talk_intense2', M + 'talk_excited_02', 'rm_sit_chair_breathe_01');
sitTalk('sit_talk_f_2', F + 'talk_neutral_02', 'rf_sit_chair_idle_neutral_01'); sitTalk('sit_talk_f_calm2', F + 'talk_relaxed_02', 'rf_sit_chair_idle_neutral_01');
sitTalk('sit_talk_f_sure2', F + 'talk_self-assured_01', 'rf_sit_chair_idle_neutral_01'); sitTalk('sit_talk_f_nervous', F + 'talk_nervous_01', 'rf_sit_chair_idle_neutral_01');
sitTalk('sit_talk_f_cool', F + 'talk_cool', 'rf_sit_chair_idle_neutral_01');

// ---------------------------------------------------------------- fidgets
const fid = (n, src, a, b) => add2(n, 'talk', { dur: b - a, upper: true }, { make: () => planted(A.mocap(src).cut(a, b).center(0).ground().retime(b - a, 12)) });
fid('fid_look2', 'rm_idle_look_around_02', 0.3, 4.8); fid('fid_head2', 'rm_idle_scratch_head_02', 0.2, 3.8); fid('fid_hair_m', 'rm_idle_touch_hair_01', 0.3, 4.8);
fid('fid_cough', 'rm_idle_cough_01', 0.2, 3.8); fid('fid_breath', 'rm_idle_breathe_01', 0.1, 2.9); fid('fid_dust', 'rm_idle_dust_01', 0.4, 5.6);
fid('fid_look_f2', 'rf_idle_look_around_02', 0.2, 3.8); fid('fid_head_f', 'rf_idle_scratch_head_01', 0.2, 3.8); fid('fid_neck_f', 'rf_idle_roll_head_02', 0.3, 4.8); fid('fid_breath_f', 'rf_idle_breathe_01', 0.1, 2.9);
const sfid = (n, src, a, b) => add2(n, 'talk', { dur: b - a, upper: true, seat: 0.45, kind: 'sit' }, { make: () => planted(seat(A.mocap(src).cut(a, b).center(0).retime(b - a, 12))) });
sfid('fid_sit_hair', 'rm_sit_chair_idle_touch_hair', 0.5, 6.5); sfid('fid_sit_shrug', 'rm_sit_chair_gestic_shrug_02', 0.1, 2.9);
sfid('fid_sit_hair_f', 'rf_sit_chair_idle_touch_hair', 0.4, 5.6); sfid('fid_sit_head_f', 'rf_sit_chair_idle_scratch_head', 0.2, 3.8);

// ---------------------------------------------------------------- held postures
att('arms_crossed', 'rm_idle_neutral_06@1:13', { k: 0.3, keep: { arms: 1 }, hold: ['handL', 'handR'], space: 'chest', fps: 12 });
att('hands_hips', 'rm_gestic_listen_angry_01@2.5:13.5', { k: 0.4, keep: { arms: 1 }, hold: ['handL', 'handR'], fps: 12 });
att('phone_talk', 'rm_cell_phone_talk_01@3:11', { k: 0.2, keep: { armR: 1 }, hold: ['handR'], space: 'head', damp: 0.5 });
att('carry_phone', 'rm_cell_phone_talk_02@5:9', { k: 0.5, keep: { armR: 1 }, hold: ['handR'], space: 'head', holdW: 0.9 });
att('cry', 'c79_72@2.5:5.5', { face: 1, k: 0.3, keep: { arms: 0.6 }, hold: ['handL', 'handR'], space: 'head', holdW: 0.6 });
att('cower', 'c79_73@1:4', { face: 1, k: 0.6, keep: { arms: 0.8 }, y: 1, amp: 1.5 });
att('hands_up', 'rm_idle_nervous_02@6:10', { k: 0.6, keep: { arms: 1 }, amp: 1.5 });
att('hands_head', 'rm_idle_nervous_01@4:8', { k: 0.6, keep: { arms: 1 }, hold: ['handL', 'handR'], space: 'head' });
att('bound', 'rm_gestic_listen_sad_01@6:10', { k: 0.6, keep: { arms: 1 }, hold: ['handL', 'handR'] });
att('offer_hands', 'rm_idle_neutral_05@8:12', { k: 0.6, keep: { arms: 1 }, amp: 0.7 });
att('carry', 'rm_idle_breathe_02@2:6', { k: 0.7, keep: { arms: 1 } });
att('operate', 'rm_work_mid@3:9', { k: 0.6, keep: { arms: 1 }, hold: ['handL', 'handR'], space: 'w', holdW: 0.85, post: (s, g) => A.pin(s, g, ['handL', 'handR'], 0.85) });
att('type', 'rm_work_table@0.5:10.5', { k: 0.6, keep: { arms: 1 }, post: (s, g) => A.pin(s, g, ['handL', 'handR'], 0.9) });
// Seated, kneeling and lying bodies keep their authored pose and take on captured restlessness.
const live = (n, cap, amp, o = {}) => perf(n, { cap, fit: { mode: 'stance', over: true, amp, fps: 15, smooth: 2, parts: { hips: 0.3 }, ...o } });
const BOTH = { hold: ['handL', 'handR'] };
live('sit_eat', 'rm_sit_table_idle_nervous_01@1:15', [0.006, 0.004, 0.06, 0.1], { hold: ['handR'], holdW: 0.8 });
live('sit_eat2', 'rf_sit_table_idle_relaxed_01@2:14', [0.006, 0.004, 0.06, 0.1], { hold: ['handR'], holdW: 0.8 });
live('sit_type', 'rm_sit_table_idle_neutral_01@3:13', [0.005, 0.003, 0.05, 0.05], BOTH);
live('sit_drive', 'c80_38@4:10', [0.008, 0.005, 0.06, 0.08], { ...BOTH, holdW: 0.8 });
live('sit_bound', 'rm_sit_chair_idle_nervous_01@2:12', [0.01, 0.005, 0.08, 0.08], { ...BOTH, space: 'hips' });
live('sit_slump', 'rm_sit_chair_breathe_01@4:10', [0.004, 0.004, 0.03, 0.04]);
live('sit_offer', 'rm_sit_chair_breathe_01@6:10', [0.004, 0.003, 0.03, 0.04], { ...BOTH, holdW: 0.7 });
live('sit_floor', 'c82_05@3:15', [0.01, 0.005, 0.07, 0.12]);
live('meditate', 'rm_sit_chair_breathe_01@2:8', [0.004, 0.003, 0.02, 0.03]);
live('kneel', 'rm_crouch_idle@0:7', [0.012, 0.006, 0.06, 0.1]);
live('kneel_both', 'rf_crouch_idle@2:8', [0.01, 0.005, 0.05, 0.08]);
live('lie_chair', 'rm_sit_chair_idle_waiting_02@2:14', [0.004, 0.003, 0.04, 0.08], { feet: false, parts: { hips: 0, legs: 0.5 } });
live('lie', 'rm_sit_chair_breathe_01@5:11', [0.003, 0.003, 0.03, 0.06], { feet: false, parts: { hips: 0, legs: 0.4 } });
live('lean_wall', 'rm_gestic_listen_relaxed_01@4:10', [0.008, 0.004, 0.05, 0.1]);
live('smoke', 'rm_idle_neutral_06@6:12', [0.01, 0.004, 0.05, 0.06], { parts: { armR: 0 } });

// ---------------------------------------------------------------- gestures
const ge = (n, cap, o = {}) => perf(n, { cap, fit: { mode: 'gesture', ...o } });
ge('shrug', 'rm_gestic_shrug_02@0.6:3.2');
ge('wave', 'rm_wave_01', { flipAuto: 'R' });
ge('cheer', 'rm_cheer_02', { flipAuto: 'R' });
ge('point', undefined, { flipAuto: 'R', keep: { armR: 0.5 } });
ge('beckon', undefined, { flipAuto: 'R', keep: { armR: 0.5 } });
ge('look_hands', undefined, { keep: { arms: 0.4, head: 0.8 } });
ge('startle', undefined, { keep: { all: 0.45 } });
ge('recoil', undefined, { keep: { all: 0.5, arms: 0.8 } });
ge('pickup', 'c111_17@0.3:3.5', { keep: { armR: 0.4 } });
ge('look_around', 'rm_idle_look_around_01@0.3:4.3', { add: 1, even: 1, k: 1.4, mix: 0.6 });
ge('laugh', 'rm_gestic_laugh_loud@8:10.6', { add: 1, even: 1, k: 1.4, mix: 0.75 });
ge('sigh', 'rm_idle_breathe_01', { add: 1, even: 1, k: 1.5, mix: 0.6 });
ge('shake_head', 'rm_gestic_listen_deny_01@0.3:2.3', { add: 1, even: 1, k: 1.2, mix: 0.7, parts: { arms: 0.3 } });
ge('gasp', 'p_anim-surprise@0:1.5', { add: 1, even: 1, k: 1.2, mix: 0.6 });
// Gestures whose hand must arrive somewhere exact keep that arm; the rest of the body is captured.
const body = (n, cap, o = {}) => perf(n, { cap, fit: { mode: 'over', k: 0.6, parts: { armR: 0, armL: 0.5, hips: 0.4 }, root: 0.3, in: 0.2, ...o } });
body('reach', 'rm_knock_door@0.5:2.5'); body('interact', 'rm_knock_door@0.5:2'); body('press', 'rm_work_mid@1:2.5');
body('earpiece', 'rm_idle_touch_face_01@0.3:2.5'); body('facepalm', 'rm_idle_touch_face_02@0.5:3'); body('wipe_blood', 'rm_idle_touch_face_01@0.3:2.5');
body('drink', 'rm_drink_drinking@1:5'); body('eat', 'rm_drink_drinking@1:4'); body('swallow', 'rm_drink_drinking@1:4');
body('give', 'rm_invite_sit@0.5:3'); body('take', 'rm_invite_sit@0.5:3'); body('handshake', 'c79_06@0.5:3.5');
body('salute_bow', 'c111_02@0.5:3', { k: 0.3, parts: { arms: 0 } });
body('come_on', 'am2_D11_ReadyToTaunt1ToReady', { k: 0.5, parts: { armR: 0.1, armL: 0.4 } });
body('come_on_f', 'am2_D11_ReadyToTaunt1ToReady', { k: 0.5, parts: { armR: 0.1, armL: 0.4 } });
body('open_door', 'rm_try_door_outwards@1:4', { k: 0.4 });
perf('shove', { fit: { mode: 'blow', keep: { armL: 0.6, armR: 0.3 } } });
perf('throw', { cap: 'u2_OverhandThrow', fit: { mode: 'blow', abs: 0.7, absY: 0.3, lunge: 0.5 } });
perf('kick_door', { cap: '~am2_G17_PushKickLeft@1.6:3.8', fit: { mode: 'blow' } });

// ---------------------------------------------------------------- changes of posture
perf('sit_down', { cap: 'rm_sit_down_chair_01', fit: { mode: 'shift', mirror: false } });
perf('stand_up', { cap: 'rm_sit_stand_up_chair_01', fit: { mode: 'shift', mirror: false } });
perf('kneel_down', { fit: { mode: 'shift', mix: 0.3 } });
perf('kneel_up', { fit: { mode: 'shift', mix: 0.3 } });
perf('collapse', { fit: { mode: 'fall', thud: 1.3, start: 0, land: 2.5, map: [[0.5, 0.7]] } });
