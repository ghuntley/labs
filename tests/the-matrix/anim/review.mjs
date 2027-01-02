// Renders the standard set of review sheets: node review.mjs <outdir> [name,name]
import { readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { open } from './lib/browser.mjs';
import { CLIP_META } from '../../../games/the-matrix/anim/meta.js';

const [out = '/tmp/mx-review', only] = process.argv.slice(2);
const game = resolve(import.meta.dirname, '../../../games/the-matrix');
const b = await open();
for (const f of readdirSync(game + '/assets/anim').filter(f => f.endsWith('.mxa'))) await b.load('/games/the-matrix/assets/anim/' + f);
const info = await b.pg.evaluate(() => window.P.info());

const strip = (n, N) => {
  const m = CLIP_META[n] || {}, i = info[n], t = Array.from({ length: N }, (_, k) => (i.d * k) / (i.l ? N : N - 1));
  for (const h of m.hits || []) { let k = 1; for (let j = 1; j < N - 1; j++) if (Math.abs(t[j] - h) < Math.abs(t[k] - h)) k = j; t[k] = h; }
  return t.sort((x, y) => x - y);
};
// The most telling moment of a clip.
const key = n => { const m = CLIP_META[n] || {}, i = info[n]; return m.hits?.at(-1) ?? (m.pose ? m.pose * i.d : i.holdAt ?? m.events?.[0]?.[0] ?? (i.l ? i.d * 0.3 : m.hold ? i.d : i.d * 0.4)); };
const list = s => s.split(/\s+/).filter(Boolean);
const grid = (s, o = {}) => ['sheet', { rows: list(s).map(clip => ({ clip, times: [key(clip)] })), per: 8, w: 200, h: 240, view: 'q', ...o }];
// "clip@view" overrides the view for one row.
const strips = (s, o = {}) => ['sheet', { rows: list(s).map(e => { const [clip, view] = e.split('@'); return { clip, times: strip(clip, o.n || 8), pair: o.pair ? CLIP_META[clip].pair : undefined, view: view || o.view }; }), w: 180, h: 210, ...o }];
const live = (s, o = {}) => ['live', { scenes: list(s), w: 200, h: 210, ...o }];

const SHEETS = {
  '01-idles': grid('idle idle_2 idle_3 idle_f idle_f2 idle_tense idle_cool idle_agent idle_agent2 idle_poised idle_loose idle_homely idle_guarded idle_alert idle_eager idle_heavy idle_old arms_crossed hands_hips lean_wall talk talk_angry talk_f listen'),
  '02-locomotion': strips('walk jog run sprint walk_f walk_model crouch_walk sneak', { view: 'side', n: 8, w: 160, h: 190 }),
  '03-stances': grid('fight_idle fight_idle_b fight_idle_agent guard guard_one stance_crane stance_wide stunned windup_light windup_heavy block_high block_mid block_low parry_l block_one_a block_one_b', { view: 'q' }),
  '04-strikes': grid('jab jab2 cross hook uppercut palm elbow backfist knifehand hammer charge_punch one_inch one_palm one_flick kick_front kick_side kick_round kick_high kick_low kick_spin kick_axe knee sweep headbutt', { view: 'p', dist: 5.2 }),
  '05-strike-strips': strips('cross hook palm kick_round kick_side kick_spin sweep combo3', { view: 'side', dist: 5.2 }),
  '06-wirefu': strips('crane_kick flying_kick jump_kick wall_kick superman flurry ground_pound', { view: 'side', n: 10, w: 170, h: 200, dist: 6, cy: 1.2 }),
  '07-signature': strips('matrix_dodge come_on_f@rside stop_bullets@qr inspect_bullet@qr rise@side absorb_dive@side burst_out@front takeoff', { view: 'q', n: 8, w: 190, h: 210, dist: 5.2 }),
  '08-pairs': strips('counter_a counter_b counter_c throw_hip disarm', { pair: 1, view: 'side', n: 8, w: 230, h: 200 }),
  '09-finishers': strips('finisher_a finisher_b finisher_c choke@q choke_rear@q', { pair: 1, view: 'side', n: 9, w: 220, h: 210 }),
  '10-reactions': strips('hit_face hit_heavy stagger knockdown launched get_up kip_up death_spin', { view: 'q', dist: 5.2 }),
  '11-traversal': strips('leap dive roll cartwheel backflip vault slide wall_run_l', { view: 'q', dist: 5.5 }),
  '12-guns': grid('pistol_aim aim_hold dual_idle dual_aim smg_aim rifle_idle rifle_aim minigun_fire cover_idle cover_rifle reload dual_reload rifle_reload dive_shoot dive_shoot_f shoot_dodge', { dist: 5 }),
  '13-acting': grid('sit sit_2 sit_f sit_table sit_talk sit_slump sit_type sit_eat sit_drive sit_bound sit_offer ride sit_floor meditate sit_brace kneel kneel_both cower lie lie_front lie_chair dead_back type operate phone_talk hands_up hands_head bound offer_hands carry struggle cry', { dist: 5 }),
  '14-gestures': grid('shake_head shrug point wave beckon come_on cheer facepalm look_hands drink eat swallow glasses_on earpiece wipe_blood salute_bow interact pickup reach press open_door kick_door phone_answer handshake give startle recoil shove throw pull_plug coat_open laugh', { view: 'qr' }),
  '15-transitions': strips('sit_down stand_up kneel_down lie_down lie_down_chair wake emerge collapse', { view: 'q', dist: 5.5 }),
  '16-runtime-motion': live('walk run turn stairs slope ragdoll'),
  '17-runtime-acting': live('seated seataim shake hug kiss kissover'),
  '18-runtime-combat': live('finisher:finisher_a finisher:finisher_b counter:0 throw crane', { w: 230, h: 190 }),
};
for (const [name, [fn, arg]] of Object.entries(SHEETS)) if (!only || only.split(',').some(o => name.includes(o))) await b.shot(join(out, name + '.jpg'), fn, arg);
await b.close();
if (b.errors.length) process.exit(1);
