// Performed motion (assets/anim/acts.bin, built by tests/shrek/anim/perform.py) in place of authored clips.
// Fields as in clips.js, plus:
//   lay   how a gesture rides on the body: 'R' right arm, 'B' both arms, 'A' none (all added on),
//         'U' whole upper body, 'u' trunk and right arm. Whatever isn't replaced adds its change.
//   amp   scale of what is added.  legs  share of leg motion kept when standing.  fit  see fit.js.
//   face  [expression, weight, mouth] or (u, t, c) => that.
// Sources ending in F serve feminine bodies and those ending in H heavy ones.
import { sm, env, bump } from './poser.js';

const S = Math.sin;
const v = (n, k = 2) => [n, ...Array.from({ length: k - 1 }, (_, i) => `${n}_${i + 2}`)];
const R = (n, o) => ({ src: n, lay: 'R', in: 0.12, out: 0.22, ...o });
const B = (n, o) => R(n, { lay: 'B', ...o });
const A = (n, o) => R(n, { lay: 'A', ...o });
const U = (n, o) => R(n, { lay: 'U', ...o });
const F = (n, o) => ({ src: n, ...o });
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
};
