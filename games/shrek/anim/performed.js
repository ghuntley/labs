// Performed motion (assets/anim/acts.bin, built by tests/shrek/anim/perform.py) in place of authored clips.
// Fields as in clips.js, plus:
//   lay   how a gesture rides on the body: 'R' right arm, 'B' both arms, 'A' none (all added on),
//         'U' whole upper body, 'u' trunk and right arm. Whatever isn't replaced adds its change.
//   amp   scale of what is added.  legs  share of leg motion kept when standing.  fit  see fit.js.
//   face  [expression, weight, mouth] or (u, t, c) => that.
//   life  keep the authored pose and add this take's restlessness: { k, arms, legs, hips }.
//   mix   blend a share of the authored pose back in (mixMask limits it to some bones).
//   floor 'sit' | 'lie' | 'front': rests on the ground or on actor.data.seat.
// Sources ending in F serve feminine bodies and those ending in H heavy ones.
import { DEFS } from './clips.js';
import { sm, env, bump } from './poser.js';
import { reaction, felling, rising } from './brawl.js';

const S = Math.sin;
const v = (n, k = 2) => [n, ...Array.from({ length: k - 1 }, (_, i) => `${n}_${i + 2}`)];
const R = (n, o) => ({ src: n, lay: 'R', in: 0.12, out: 0.22, ...o });
const B = (n, o) => R(n, { lay: 'B', ...o });
const A = (n, o) => R(n, { lay: 'A', ...o });
const U = (n, o) => R(n, { lay: 'U', ...o });
const F = (n, o) => ({ src: n, ...o });
const L = (n, o) => ({ src: n, ...o });
// The authored pose, enlivened.
const live = (n, src, life) => { const { src: _s, fn, t, ...rest } = DEFS[n]; return { ...rest, src, life }; };
// Performed, except on bodies for which `unless` holds.
const but = (n, unless, src, o, alt = 'life_sit', life = { k: 1.2, arms: 0.4 }) => L(c => (unless(c) ? null : src), { ...o, alt: { ...live(n, alt, life), was: DEFS[n], perf: true } });
const gown = c => c.skirt, bulk = c => c.heavy || c.skirt;
// A blow. Hands on the way to an opponent keep clear of the face-fitting that suits gestures.
const hit = (n, o) => ({ src: n, fight: true, fit: { head: 0, pair: 0.5, bend: 0 }, face: (u, t, c) => (Math.abs(u - c.h) < 0.15 ? ['shout', 0.7, 0.35] : ['angry', 0.8]), ...o });
const big = (u, t, c) => (u > c.h * 0.8 && u < c.h + 0.3 ? ['shout', 1, 0.7] : ['angry', 1]);
const ranged = c => c.grip === 'bow' || c.grip === 'gun';
const ouch = (n, o) => ({ src: n, hurt: true, lay: 'A', in: 0.02, out: 0.3, legs: 0.7, fit: false, face: ['pain'], ...o });
const down = (n, o) => ({ src: n, falls: true, nolook: true, fit: false, face: u => (u < 0.6 ? ['shock', 1, 0.5] : ['pain']), ...o });
// A special walk: performed on the move, authored when standing.
const walk = (n, o) => ({ gait: 'w_' + n, pace: DEFS[n].pace, keep: true, fit: { head: 0, bend: 0 }, ...o });
const ha = (u, t) => ['laugh', 1, 0.45 + 0.3 * S(t * 22)];

export const PERFORMED = {
  point: R(v('point'), { aim: 'R', lay: 'u' }),
  beckon: R(v('beckon')),
  dismiss: R(v('dismiss'), { face: ['bored', 0.8] }),
  gasp: U(v('gasp'), { in: 0.08, fit: { low: 0.25 }, face: ['shock', 1, 0.6] }),
  laugh: B(v('laugh'), { face: ha }),
  fist_pump: R(v('fist_pump'), { in: 0.08, face: ['grin', 1, 0.4] }),
  hands_out: B('hands_out'),
  shrug: B(v('shrug'), { amp: 1.3, face: ['confused', 0.6] }),
  facepalm: R(v('facepalm'), { lay: 'u', nolook: true, face: ['annoyed'] }),
  flex: B(v('flex'), { face: ['smug'] }),
  wave: R('wave', { face: ['smile'] }),
  scratch: R('scratch', { lay: 'u', face: ['confused', 0.8] }),
  fix_hair: R('fix_hair', { lay: 'u', face: ['smug', 0.6] }),
  yawn: U('yawn', { nolook: true, face: u => ['sleep', 0.8, bump(u, 0.1, 0.9)] }),
  stretch: U('stretch', { nolook: true, face: ['effort', 0.5] }),
  wipe_face: R('wipe_face', { lay: 'u', fit: { low: 0.3 }, nolook: true }),
  cover_ears: U('cover_ears', { face: ['pain'] }),
  cover_mouth: U('cover_mouth', { face: ['surprise'] }),
  blow_kiss: R('blow_kiss', { lay: 'u', face: u => [u < 0.4 ? 'pucker' : 'wink'] }),
  clutch: B('clutch', { face: ['worried'] }),
  present: R('present', { face: ['grin', 0.8] }),
  eat: R('eat', { lay: 'u', nolook: true, face: (u, t, c) => ['smile', 0.5, u < c.h ? 0.7 * sm(0.1, c.h, u) : 0.25 * Math.abs(S(u * 30))] }),
  snap: R('snap', { in: 0.1 }),
  scoff: A('scoff', { nolook: true, face: ['annoyed'] }),
  nod: A(v('nod'), { nolook: true, amp: 1.2 }),
  shake_head: A('shake_head', { nolook: true, amp: 1.2 }),
  look_around: A('look_around', { nolook: true }),
  sigh: A('sigh', { face: u => ['bored', 0.8, u > 0.4 ? 0.3 : 0] }),

  startle: F(v('startle'), { face: ['shock', 1, 0.6] }),
  recoil: F(v('recoil'), { face: ['disgust'] }),
  hop: F(v('hop'), { air: true }),
  pick_up: F(c => (c.skirt ? null : v('pick_up')), { nolook: true }),
  put_down: F(c => (c.skirt ? null : 'put_down'), { nolook: true }),
  give: R('give'), take: R('take'),
  grab: F(v('grab'), { fight: true }),
  toss: F(v('toss'), { face: ['effort'] }),
  lift: F('lift', { face: ['effort'] }),
  swat: R('swat', { in: 0.08 }),
  high_five: R('high_five', { face: ['grin'] }),
  bow: F(v('bow'), { nolook: true }),
  celebrate: F(v('celebrate'), { face: ['laugh', 1, 0.6] }),
  tantrum: F('tantrum', { nolook: true, face: ['shout', 1, 0.7] }),
  stomp_once: F(v('stomp_once'), { face: ['angry'] }),
  shush: R('shush', { lay: 'u', face: ['pucker', 0.6] }),
  whistle: U('whistle', { face: ['pucker'] }),
  blow: U('blow', { nolook: true, face: (u, t, c) => ['pucker', 1, 0.2 * sm(c.h, c.h + 0.1, u)] }),
  trip: F('trip', { nolook: true, face: ['shock'] }),
  curtsy: F('curtsy', { face: ['smile'] }),
  tag: R('tag', { in: 0.08 }),
  pluck: B('pluck'),
  spin: F('spin', { nolook: true, raw: true, face: ['grin'] }),
  yank: F(v('yank'), { face: (u, t, c) => [u > c.h ? 'surprise' : 'effort'] }),

  // stances
  guard_pose: L(v('guard', 3), { talk: 'still', face: ['determined', 0.6], fn: (p, u, t, c) => {
    if (c.grip === 'pole' || c.grip === 'upright') p.arm('R', 0.35, -0.45, 0.35, { b: [0, 1, 0], k: [0, 0, 1], g: 0.9 });
    else if (c.grip === 'weapon') p.arm('R', 0.3, -0.55, 0.4, { b: [0.05, 1, 0.25], k: [0, -0.2, 1], g: 0.9 });
    else if (!c.grip) p.both(s => p.mid(s, 0.15, -0.75, 0.15, { f: [-1, -0.3, 0], n: [0, 0, -1], g: 0.5 }));
  } }),
  cower: L(v('cower', 3), { nolook: true, face: ['fear'] }),
  struggle: L(v('struggle'), { over: 'legs', nolook: true, face: ['effort'] }),
  held_back: L('held_back', { over: 'legs', fit: { trunk: 0, pair: 0 }, face: ['angry'], fn: (p, u, t, c) => { if (c.heavy) p.both((s, d) => p.out(s, 0.45, -0.6, -0.35 + 0.06 * S(t * 5) * d, { g: 1, e: [1, 0, -0.6], w: 0.85 })); } }),
  pull: L(v('pull'), { over: 'legs', nolook: true, face: ['effort'] }),
  tug: L('tug', { nolook: true, face: ['effort'] }),
  shiver: L(v('shiver'), { over: true, face: (u, t) => ['worried', 0.8, 0.1 + 0.1 * S(t * 40)] }),
  cry: L('cry', { over: true, nolook: true, face: ['cry'] }),
  plead: L('plead', { over: true, talk: 'still', face: ['worried'] }),
  wave_loop: L('wave_loop', { over: true, face: ['grin'] }),
  laugh_loop: L(v('laugh_loop', 3), { over: true, nolook: true, face: ha }),
  sing: L('sing', { over: true, talk: 'still', face: (u, t) => ['dreamy', 0.8, 0.4 + 0.3 * S(t * 5)] }),
  search: L('search', { over: true, nolook: true }),
  hands_hips: but('hands_hips', c => c.heavy, v('hands_hips'), { over: true, talk: 'still' }, 'life_stand', { k: 1.3, arms: 0.2 }),
  arms_crossed: but('arms_crossed', c => c.g > 0.5, 'folded', { over: true, talk: 'still' }, 'life_stand', { k: 1.3, arms: 0.3 }),
  stir: live('stir', 'stir', { k: 1.2, arms: 0.5 }),
  scrub: but('scrub', gown, 'scrub', { nolook: true }),
  kneel: but('kneel', gown, 'kneel', { talk: 'still' }),
  sit_ground: but('sit_ground', bulk, v('sit_ground'), { seat: 0, floor: 'sit', talk: 'still' }),
  lie: but('lie', c => c.heavy, v('lie'), { lie: true, floor: 'lie', talk: 'still', fit: false }, 'life_calm', { k: 1.6, arms: 0.6, legs: 0.6 }),
  sleep: but('sleep', c => c.heavy, 'sleep', { lie: true, floor: 'lie', nolook: true, fit: false, face: (u, t) => ['sleep', 1, 0.15 + 0.15 * S(t * 1.6)] }, 'life_calm', { k: 1.6, arms: 0.4, legs: 0.5 }),
  lie_front: but('lie_front', c => c.heavy, 'lie_front', { lie: true, floor: 'front', nolook: true, fit: false }, 'life_calm', { k: 1.6, arms: 0.6, legs: 0.6 }),
  stargaze: live('stargaze', 'life_calm', { k: 1.6, arms: 0.5, legs: 0.6 }),
  ride: live('ride', 'life_ride', { k: 0.8, arms: 0.3 }),
  carry: live('carry', 'life_carry', { k: 1, arms: 0.3 }),
  hold_up: live('hold_up', 'life_work', { k: 1, arms: 0.3, hips: 0.5 }),
  carry_shoulder: live('carry_shoulder', 'life_stand', { k: 1.2, arms: 0.4 }),
  play_music: live('play_music', 'life_music', { k: 1.2, arms: 0.2, hips: 0.5 }),
  sit_edge: live('sit_edge', 'life_sit', { k: 1, arms: 0.3 }),
  bathe: live('bathe', 'life_calm', { k: 1.5, arms: 0.5 }),
  bound: live('bound', 'life_fret', { k: 1.2, arms: 0 }),
  offer: live('offer', 'life_stand', { k: 1.2, arms: 0.4 }),
  lean: live('lean', 'life_stand', { k: 1, arms: 0.3 }),
  look_up: live('look_up', 'life_stand', { k: 1, arms: 0.8 }),
  hover: live('hover', 'life_calm', { k: 1.5, arms: 1, legs: 1 }),
  swoon: live('swoon', 'life_sit', { k: 1, arms: 0.4 }),

  // fighting
  brawl_idle: L(c => (ranged(c) || c.grip === 'two' ? null : c.grip === 'weapon' ? v('armed', 3) : c.grip === 'pole' ? 'pole' : c.nimble ? 'stance' : v('brawl', 3)), { over: 'legs', own: true, fit: { head: 0 }, face: ['determined', 0.8] }),
  punch: hit(v('punch', 3)), punch2: hit(v('punch2', 3)),
  haymaker: hit(v('haymaker'), { face: big }),
  uppercut: hit('uppercut', { face: big }),
  chop: hit(v('chop', 4)),
  kick: hit(v('kick', 4)), kick_high: hit(v('kick_high', 3)), spin_kick: hit(v('spin_kick', 3), { face: big }), axe_kick: hit('axe_kick', { face: big }),
  sweep: hit(v('sweep'), { nolook: true, nowarp: true, face: big }),
  flurry: hit('flurry', { face: ['determined'] }),
  shove: hit(v('shove')),
  headbutt: hit(v('headbutt'), { nolook: true, face: big }),
  belly_bump: hit(v('belly_bump'), { face: big, fit: { trunk: 0, pair: 0, bend: 0 } }),
  clothesline: hit(v('clothesline'), { face: big }),
  ground_pound: hit(v('ground_pound'), { air: true, nowarp: true, face: big }),
  hurl: hit('hurl', { face: big }),
  thrust: hit(c => (ranged(c) ? null : c.grip === 'pole' ? v('thrust_pole') : v('thrust'))),
  swing_prop: hit(c => (c.grip === 'two' ? v('swing_two') : v('swing_prop', 3))),
  smash_prop: hit(c => (c.grip === 'two' ? 'smash_two' : v('smash_prop')), { face: big }),
  windup: hit(c => (ranged(c) ? null : c.grip === 'pole' ? 'windup_pole' : c.next === 'smash_prop' || c.grip === 'two' ? 'windup_over' : c.grip === 'weapon' ? 'windup_cut' : /kick|sweep/.test(c.next || '') ? 'windup_kick' : v('windup')), { raw: true, face: ['angry'] }),
  dodge: hit(v('dodge'), { face: null }),
  dash: hit('dash', { face: null }),
  taunt: F(c => (c.nimble ? null : c.heavy ? 'taunt' : ['taunt', 'taunt_old']), { face: (u, t, c) => (c.heavy ? ['shout', 0.8, 0.4] : ['smirk']) }),

  // taking blows
  hit: ouch(c => reaction(c)),
  hit_big: ouch(c => reaction(c, true), { other: 0.8, legs: 1, face: ['pain', 1, 0.5] }),
  stagger: ouch(v('stagger', 3), { other: 0.7, legs: 1, face: ['confused', 1, 0.3] }),
  bonk: F('bonk', { hurt: true, nolook: true, face: ['pain'], fn: (p, u) => p.squashBy(0.2 * bump(u, 0, 0.35)) }),
  dizzy: L(v('dizzy'), { nolook: true, face: ['confused', 1, 0.3] }),
  knockdown: down(felling),
  launched: down(c => (c.borne ? v('launched_air', 3) : v('launched', 3)), { face: u => (u < 0.8 ? ['shock', 1, 0.7] : ['pain']) }),
  slip: down(v('slip', 3), { raw: true }),
  slammed: down('slammed', { face: ['pain'], fn: (p, u) => p.squashBy(0.25 * bump(u, 0.15, 0.5)) }),
  collapse: down(v('collapse', 3), { face: ['pain', 0.7] }),
  faint: down('faint', { face: u => [u < 0.4 ? 'dreamy' : 'sleep'] }),
  knocked_out: L(c => (c.heavy ? v('ko', 4) : v('ko', 6)), { lie: true, nolook: true, fit: false, face: ['sleep'] }),
  get_up: F(rising, { rises: true, nolook: true, fit: false, face: ['effort', 0.6] }),

  // more ways to sit
  sit: L(c => (c.who === 'shrek' || c.who === 'wolf' ? v('lounge') : v('sit', 3)), { seat: true, talk: 'sitSay', fit: false }),
  sit_table: L(v('table'), { seat: true, talk: 'tableSay', fit: false }),

  // special walks
  sneak: walk('sneak'), strut: walk('strut'), stomp: walk('stomp', { face: ['angry', 0.7] }), tiptoe: walk('tiptoe'), march: walk('march'),
  trudge: walk('trudge'), limp: walk('limp'), skip: walk('skip'), balance: walk('balance', { face: ['worried', 0.6] }),
};
