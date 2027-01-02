// Background crowds: every figure of a crowd shares one skinned mesh per level of detail.
// Poses are solved on the CPU and reach the vertex shader through a small float texture.
import * as THREE from '../vendor/three.module.min.js';
import { loadModel, bodyMaterial, figureUniforms, palette } from '../heroes/shared/index.js';
import { random, hash, clamp, mix } from '../engine/math.js';
import { TUNE } from './tune.js';

const FILE = 'assets/folk/crowd.glb';
const NB = 12, ROW = NB * 3 + 8;
const HIPS = 0, CHEST = 1, HEAD = 2, JAW = 3, ARM = 4, LEG = 8;
const PARENT = [-1, 0, 1, 2, 1, 4, 1, 6, 0, 8, 0, 10];

// ------------------------------------------------------------------ who turns up
const SKINS = ['#e0b098', '#d8a488', '#d4a088', '#c89678', '#b08468', '#98705a', '#dcae96', '#d2a48c'];
const HAIRS = ['#3a281c', '#5a3a22', '#6e4a2a', '#2a201a', '#7a5a34', '#6a3a20', '#a08050', '#4a3426', '#8a8478'];
const EARTH = ['#8c7e64', '#76564a', '#6e6e52', '#6e604e', '#62666c', '#806650', '#a09478', '#5e5648', '#7a6e58'];
const DULL = ['#5a4a36', '#4a4436', '#4e4030', '#5e5644', '#3e3a34', '#6a5a40', '#8a8070'];
const HIDE = ['#5a3c26', '#3e3024', '#6a4a2a', '#4a3a2c', '#5a3024'];
const MUTED = ['#7a4034', '#4e603e', '#8a6c34', '#44546a', '#5a4a40', '#6a4e64', '#9a8a6a'];
const TOWN = ['#44587a', '#8a4438', '#56684a', '#a08448', '#6e4a62', '#4a6a68', '#9a6844', '#5a5674', '#94866e', '#7a6478', '#6a5a48', '#a89c84'];
const FINE = ['#6a2e38', '#34466e', '#3e5e48', '#6a5278', '#94743e', '#7e3e48', '#4a6a76', '#9a7a88', '#a89a7c', '#56628a', '#6e7a56', '#5a4a44'];
const PALE = ['#c8bea6', '#bcae8c', '#cfc6b0', '#b0a07e'];
const GOLD = ['#a88a48', '#b0a080', '#8a8478', '#6a5440'];
const HERALD = [['#2a4a8a', '#9a2420', '#c02a20', '#e0c060'], ['#2e7a78', '#d8d8d0', '#e8e8e0', '#e8e0c8'], ['#7a1e1a', '#2a2a2e', '#c02a20', '#d0b060'], ['#3a6a3a', '#c8a040', '#e0c060', '#f0e8d0'], ['#5a3a7a', '#c8c8c0', '#c8c8c0', '#e0c060'], ['#c8c4b8', '#2a4a8a', '#2a4a8a', '#b02a20']];
const DWARF = ['#62703a', '#84483a', '#4a6280', '#96803c', '#56705e', '#6e5670', '#80644a', '#94482c'];
const MERRY = ['#5c6e44', '#56683c', '#6a6e40', '#4a5c44'];

const maybe = (r, p, a) => (r() < p ? a : null);
const face = r => ({ 1: r.pick(SKINS), 2: r.pick(HAIRS) });
const two = (r, l) => { const a = r.int(0, l.length - 1); return [l[a], l[(a + r.int(1, l.length - 1)) % l.length]]; };
const whiskers = r => r.pick(['beard', 'tache', null, null]);
const male = (r, p = 0.25) => (r() < p ? 'stout' : 'man');

const LOOKS = {
  peasant: r => { const h = r.pick(['hair', 'hair', 'bob', 'bald', 'hood', 'felt', 'straw', 'kettle']); return { body: male(r), opts: [h, h === 'felt' || h === 'straw' || h === 'kettle' ? 'hair' : null, whiskers(r), h !== 'hood' && maybe(r, 0.6, r.pick(['vest', 'vest', 'cowl']))], pal: { ...face(r), 3: r.pick([...EARTH, ...MUTED]), 4: r.pick(DULL), 5: r.pick([...HIDE, ...MUTED]), 6: r.pick(DULL), 7: r.pick(PALE) } }; },
  goodwife: r => ({ body: 'woman', opts: [r.pick(['long', 'bun', 'braid', 'coif', 'coif']), maybe(r, 0.7, 'apron'), r.pick(['bodice', 'shawl', null])], pal: { ...face(r), 3: r.pick([...EARTH, ...MUTED]), 4: r.pick(DULL), 5: r.pick([...HIDE, ...MUTED]), 6: r.pick(DULL), 7: r.pick(['#cfc4a8', '#c8bca0', '#b8ac90']) } }),
  townsman: r => { const [a, b] = two(r, TOWN), h = r.pick(['hair', 'bob', 'bob', 'beret', 'chaperon', 'felt']); return { body: male(r), opts: [h, /beret|chaperon|felt/.test(h) ? 'hair' : null, maybe(r, 0.35, 'tache'), r.pick(['collar', 'vest', null, 'puff'])], pal: { ...face(r), 3: a, 4: r.pick(['#4a3a30', '#3a3a4a', '#6a5a4a', '#8a7e68', '#5a4a40']), 5: b, 6: r.pick(GOLD), 7: r.pick(PALE) } }; },
  townswoman: r => { const [a, b] = two(r, TOWN); return { body: 'woman', opts: [r.pick(['long', 'bun', 'braid', 'bob', 'coif']), r.pick(['bodice', 'sash', 'puff', 'apron'])], pal: { ...face(r), 3: a, 4: r.pick(DULL), 5: b, 6: r.pick([...GOLD, b]), 7: r.pick(PALE) } }; },
  lord: r => { const [a, b] = two(r, FINE), h = r.pick(['feather', 'beret', 'chaperon', 'bob', 'hair']); return { body: male(r, 0.3), opts: [h, /beret|chaperon|feather/.test(h) ? 'bob' : null, maybe(r, 0.4, whiskers(r)), 'puff', r.pick(['cape', 'collar', null])], pal: { ...face(r), 3: a, 4: r.pick(['#3a3040', '#4a3a30', '#8a7e68', '#5a5048']), 5: b, 6: r.pick(GOLD), 7: r.pick(PALE) } }; },
  lady: r => { const [a, b] = two(r, FINE); return { body: 'woman', opts: [r.pick(['hennin', 'hennin', 'bun', 'long', 'braid']), 'circlet', r.pick(['puff', 'bodice']), 'sash'], pal: { ...face(r), 3: a, 4: r.pick(DULL), 5: b, 6: r.pick(GOLD), 7: r.pick(PALE) } }; },
  knight: r => { const [a, b, c, d] = r.pick(HERALD); return { body: 'knight', opts: [maybe(r, 0.85, 'tabard'), maybe(r, 0.6, 'plume'), maybe(r, 0.3, 'cape'), maybe(r, 0.4, 'spear')], pal: { 3: a, 4: b, 5: c, 6: d } }; },
  dwarf: r => { const [a, b] = two(r, DWARF); return { body: 'dwarf', opts: ['cap', maybe(r, 0.5, 'vest')], pal: { 1: r.pick(SKINS.slice(0, 4)), 2: r.pick(['#c8c4bc', '#a8a49c', '#6a4a2a', '#8a5a2a', '#a07040']), 3: a, 4: r.pick(DULL), 5: b, 6: r.pick(HIDE) } }; },
  witch: r => ({ body: 'woman', opts: ['witch', 'long', maybe(r, 0.5, 'bodice')], pal: { 1: r.pick(['#c0b49a', '#c8aa94', '#b4b49a']), 2: r.pick(['#2a2428', '#6a6a68', '#5a3a2a']), 3: r.pick(['#2e2a34', '#2a3028', '#342a2a', '#26282e']), 4: '#2a2a2a', 5: r.pick(['#5a3a6a', '#3a5a3a', '#6a2a2a', '#7a5a2a']), 6: '#3a3440' } }),
  pig: r => ({ body: 'pig', opts: [maybe(r, 0.6, 'vest'), r.pick(['hat', 'cap', null, null])], pal: { 3: r.pick(DWARF), 5: r.pick([...HIDE, ...DWARF]) } }),
  bear: r => ({ body: 'bear', opts: [r.pick(['vest', 'dress', null])], pal: { 3: r.pick(MUTED), 7: r.pick(PALE) }, size: r.range(0.75, 1.15) }),
  merry: r => ({ body: male(r, 0.2), opts: ['felt', 'hair', 'vest', maybe(r, 0.4, 'tache')], pal: { ...face(r), 3: r.pick(MERRY), 4: r.pick(['#6a5a44', '#4e5a3a', '#5a5040']), 5: r.pick(['#5c5040', '#4e5a3a', '#6a5a40']), 6: '#5a4a30' } }),
  elf: r => { const [a, b] = two(r, DWARF); return { body: 'man', size: r.range(0.62, 0.72), opts: ['felt', 'bob', 'collar'], pal: { ...face(r), 3: a, 4: b, 5: b, 6: r.pick(GOLD), 7: r.pick(PALE) } }; },
  belle: r => { const [a, b] = two(r, ['#b08c40', '#566e98', '#a05a64', '#4e7458', '#84709a', '#b8b0a0']); return { body: 'woman', opts: [r.pick(['long', 'bun', 'braid']), r.pick(['flowers', 'circlet']), 'puff', 'sash'], pal: { ...face(r), 3: a, 4: r.pick(DULL), 5: b, 6: r.pick(GOLD), 7: r.pick(PALE) } }; },
};
export const KINDS = {
  duloc: { townsman: 5, townswoman: 5 },
  wedding: { lord: 4, lady: 4, townsman: 1.5, townswoman: 1.5 },
  village: { peasant: 6, goodwife: 4 },
  knights: { knight: 1 },
  fairytale: { dwarf: 5, witch: 2, pig: 1.5, bear: 1, elf: 2.5, belle: 1, peasant: 1 },
  party: { dwarf: 3, merry: 3, belle: 2, pig: 1.5, bear: 1, peasant: 1.5, goodwife: 1.5, witch: 0.7, elf: 1, knight: 0.6 },
};

// ------------------------------------------------------------------ poses
// Channels of a pose. Offsets are in leg lengths, hand targets in arm lengths from the shoulder (x outward).
const PX = 0, PY = 1, PZ = 2, YAW = 3, PITCH = 4, ROLL = 5, CP = 6, CY = 7, CR = 8, HP = 9, HY = 10, HR = 11, OPEN = 12, SIT = 13, HOP = 14, HAND = 15, ELB = 21, FOOT = 27, NC = 33;
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise1 = (t, s) => S(t + s * 12.9) * 0.6 + S(t * 2.3 + s * 78.2) * 0.4;

function hand(p, i, x, y, z) { const o = HAND + i * 3; p[o] = x; p[o + 1] = y; p[o + 2] = z; }
function elbow(p, i, x, y, z) { const o = ELB + i * 3; p[o] = x; p[o + 1] = y; p[o + 2] = z; }
function foot(p, i, x, y, z) { const o = FOOT + i * 3; p[o] = x; p[o + 1] = y; p[o + 2] = z; }
function both(p, x, y, z) { hand(p, 0, x, y, z); hand(p, 1, x, y, z); }

function rest(p, B) {
  p.fill(0);
  both(p, 0.16 + B.wide, -0.93, 0.06); elbow(p, 0, 0.5, -0.2, -1); elbow(p, 1, 0.5, -0.2, -1);
  foot(p, 0, 0.03, 0, 0); foot(p, 1, 0.03, 0, 0);
}
function seated(p, B) {
  p[SIT] = 1; p[CP] = 0.05;
  both(p, -0.08, -0.72, 0.42 + B.deep * 0.5); elbow(p, 0, 0.6, -0.3, -1); elbow(p, 1, 0.6, -0.3, -1);
}
function glance(p, t, s, amt = 1) { p[HY] += noise1(t * 0.35, s) * 0.45 * amt; p[HP] += noise1(t * 0.27, s + 3) * 0.08 * amt; }

function idle(p, t, f, B) {
  const s = f.s, v = f.v;
  p[PX] = S(t * 0.5 + s * 9) * 0.025; p[ROLL] = -p[PX] * 0.6; p[CP] = 0.03 + S(t * 1.6 + s * 5) * 0.015; glance(p, t, s);
  if (v < 0.2) { both(p, 0.12 + B.wide, -0.62, -0.02); elbow(p, 0, 1, 0.2, -0.4); elbow(p, 1, 1, 0.2, -0.4); }                       // hands on hips
  else if (v < 0.38) { both(p, -B.mid + 0.08, -0.78, 0.3 + B.deep); }                                                              // clasped
  else if (v < 0.52) { hand(p, 0, -B.mid * 1.5, -0.42, 0.36 + B.deep); hand(p, 1, -B.mid * 1.5, -0.36, 0.4 + B.deep); elbow(p, 0, 0.6, -1, 0.3); elbow(p, 1, 0.6, -1, 0.3); } // folded
  else if (v < 0.62) { hand(p, 1, 0.12 + B.wide, -0.62, -0.02); elbow(p, 1, 1, 0.2, -0.4); }
  else if (v < 0.72) { const g = 0.5 + 0.5 * S(t * 2.2 + s * 7); hand(p, 1, 0.1 + 0.15 * g, -0.5 + 0.15 * g, 0.5); p[OPEN] = 0.25 * Math.max(0, S(t * 9 + s)) * sm(0.2, 0.6, S(t * 0.7 + s * 4)); p[HY] *= 1.6; } // chatting
}
function clap(p, t, f, B, k = 1) {
  const a = 0.5 + 0.5 * C(t * TAU * TUNE.crowdClapHz * f.rate + f.s * 20), gap = 0.07 + 0.3 * a * k;
  both(p, -B.mid + gap, -0.38, 0.58 + B.deep); elbow(p, 0, 0.8, -1, 0); elbow(p, 1, 0.8, -1, 0);
}
function cheer(p, t, f, B) {
  const s = f.s, v = f.v, ph = t * TAU * TUNE.crowdCheerHz * f.rate + s * 30, b = S(ph), up = Math.max(0, b);
  p[OPEN] = 0.6 + 0.3 * b; p[HP] = -0.15; p[CP] = -0.06;
  if (f.polite || v < 0.3) { clap(p, t, f, B); p[OPEN] = 0.35 + 0.2 * b; p[HP] = -0.05 + 0.04 * b; p[PY] = -0.015 * up; return; }
  p[HOP] = v > 0.6 ? up * TUNE.crowdHopM : 0; p[PY] = -0.06 * Math.max(0, -b);
  if (v < 0.55) { hand(p, 1, 0.3, 0.7 + 0.25 * b, 0.15); elbow(p, 1, 1, -0.5, 0); hand(p, 0, 0.2 + B.wide, -0.6, 0.3); p[CR] = -0.06; }   // one fist pumping
  else if (v < 0.8) { both(p, 0.45, 0.72 + 0.18 * b, 0.12); elbow(p, 0, 1, -0.4, 0); elbow(p, 1, 1, -0.4, 0); }                           // both arms up
  else { const w = S(ph * 0.6); hand(p, 0, 0.5 + 0.25 * w, 0.8, 0.1); hand(p, 1, 0.5 - 0.25 * w, 0.8, 0.1); elbow(p, 0, 1, -0.4, 0); elbow(p, 1, 1, -0.4, 0); p[CR] = 0.08 * w; }
}
function laugh(p, t, f, B) {
  const s = f.s, burst = 0.55 + 0.45 * S(t * 1.3 + s * 11), k = S(t * 26 * f.rate + s * 9) * burst;
  p[OPEN] = 0.55 + 0.35 * k; p[CP] = (f.v < 0.5 ? -0.14 : 0.22) + 0.05 * k; p[HP] = (f.v < 0.5 ? -0.3 : -0.1) + 0.06 * k; p[PY] = -0.02 - 0.015 * k;
  if (f.v < 0.4) both(p, -B.mid * 0.6, -0.68, 0.28 + B.deep);
  else if (f.v < 0.75) { hand(p, 0, -B.mid * 0.6, -0.68, 0.28 + B.deep); hand(p, 1, -0.05, -0.05 + 0.05 * k, 0.95); }   // pointing
  else { both(p, 0.05, -0.85, 0.25); p[CP] = 0.4 + 0.05 * k; p[HP] = -0.3; }
}
function gasp(p, t, f, B) {
  const k = S(t * 1.5 + f.s * 8) * 0.02;
  p[OPEN] = 0.8; p[CP] = -0.14 + k; p[HP] = -0.08; p[PZ] = -0.05;
  if (f.v < 0.55) { both(p, -B.mid + 0.16, 0.12 + B.neck, 0.3); elbow(p, 0, 0.5, -1, 0.2); elbow(p, 1, 0.5, -1, 0.2); }
  else if (f.v < 0.8) { hand(p, 1, -B.mid + 0.05, 0.1 + B.neck, 0.36); elbow(p, 1, 0.5, -1, 0.2); hand(p, 0, 0.4, -0.5, 0.4); }
  else { both(p, 0.45, -0.15, 0.45); elbow(p, 0, 0.8, -1, 0); elbow(p, 1, 0.8, -1, 0); }
}
function sit(p, t, f, B) {
  seated(p, B); glance(p, t, f.s, 0.6); p[CP] += S(t * 1.4 + f.s * 5) * 0.015 + (f.v - 0.5) * 0.12;
  if (f.v < 0.3) both(p, -B.mid + 0.1, -0.7, 0.4 + B.deep * 0.6);
}
function dance(p, t, f, B) {
  const ph = t * TAU * TUNE.crowdDanceHz + (f.s - 0.5) * 0.8, a = S(ph), b = Math.abs(S(ph)), v = f.v;
  p[OPEN] = 0.3; p[PY] = -0.08 + 0.06 * b; p[PX] = 0.08 * a; p[CR] = -0.1 * a; p[HR] = 0.12 * a;
  foot(p, 0, 0.1, Math.max(0, -a) * 0.1, 0); foot(p, 1, 0.1, Math.max(0, a) * 0.1, 0);
  if (v < 0.25) { hand(p, 0, 0.5, 0.3 + 0.5 * a, 0.3); hand(p, 1, 0.5, 0.3 - 0.5 * a, 0.3); p[CY] = 0.3 * a; }
  else if (v < 0.5) { both(p, 0.12 + B.wide, -0.62, -0.02); elbow(p, 0, 1, 0.2, -0.4); elbow(p, 1, 1, 0.2, -0.4); p[YAW] = 0.5 * a; foot(p, 0, 0.1, Math.max(0, a) * 0.2, Math.max(0, a) * 0.35); foot(p, 1, 0.1, Math.max(0, -a) * 0.2, Math.max(0, -a) * 0.35); }
  else if (v < 0.7) { both(p, 0.5 + 0.2 * a, 0.75, 0.1); elbow(p, 0, 1, -0.4, 0); elbow(p, 1, 1, -0.4, 0); p[HOP] = b * 0.06; p[YAW] = 0.4 * S(ph * 0.5); }
  else if (v < 0.85) { clap(p, t * 0.7, f, B); p[CY] = 0.25 * a; }
  else { hand(p, 0, 0.1, -0.45, 0.45 + 0.2 * a); hand(p, 1, 0.1, -0.45, 0.45 - 0.2 * a); p[CY] = -0.35 * a; p[CP] = 0.1; }
}
function walk(p, t, f, B) {
  const ph = t * TAU * TUNE.crowdWalkHz * f.rate + f.s * 20, a = S(ph), c = C(ph);
  foot(p, 0, 0, Math.max(0, c) * 0.12, a * 0.32); foot(p, 1, 0, Math.max(0, -c) * 0.12, -a * 0.32);
  p[PY] = -0.05 + 0.03 * Math.abs(c); p[CY] = -0.12 * a; p[YAW] = 0.06 * a; p[CP] = 0.06;
  hand(p, 0, 0.16 + B.wide, -0.88, 0.08 - a * 0.35); hand(p, 1, 0.16 + B.wide, -0.88, 0.08 + a * 0.35);
}
function boo(p, t, f, B) {
  const k = S(t * 14 * f.rate + f.s * 20); p[OPEN] = 0.7; p[CP] = 0.15; p[HP] = -0.1;
  hand(p, 1, 0.25, 0.55 + 0.12 * k, 0.45); elbow(p, 1, 1, -0.6, 0);
  if (f.v < 0.5) { hand(p, 0, 0.25, 0.5 - 0.12 * k, 0.45); elbow(p, 0, 1, -0.6, 0); } else hand(p, 0, 0.12 + B.wide, -0.62, 0);
}
function aww(p, t, f, B) {
  const k = S(t * 1.2 + f.s * 6); p[HR] = 0.22 * (f.v < 0.5 ? 1 : -1) + 0.05 * k; p[CR] = 0.05 * k; p[HP] = -0.05;
  both(p, -B.mid + 0.07, -0.3, 0.32 + B.deep); elbow(p, 0, 0.6, -1, 0); elbow(p, 1, 0.6, -1, 0);
}
function cower(p, t, f, B) {
  const k = S(t * 30 + f.s * 40) * 0.012; p[PY] = -0.3; p[CP] = 0.45; p[HP] = 0.1; p[PX] = k; p[OPEN] = 0.4;
  both(p, -B.mid * 0.5, 0.3 + B.neck, 0.3); elbow(p, 0, 0.6, -0.5, 1); elbow(p, 1, 0.6, -0.5, 1);
}
const onSeat = fn => (p, t, f, B) => { fn(p, t, f, B); p[SIT] = 1; p[HOP] = 0; p[PX] = p[PY] = p[PZ] = p[YAW] = p[ROLL] = 0; p[FOOT + 1] = p[FOOT + 4] = p[FOOT + 2] = p[FOOT + 5] = 0; };

export const MOODS = { idle, cheer, laugh, gasp, sit, dance, walk, clap: (p, t, f, B) => { clap(p, t, f, B); p[OPEN] = 0.25; }, boo, aww, cower,
  sit_cheer: onSeat(cheer), sit_clap: onSeat((p, t, f, B) => clap(p, t, f, B)), sit_laugh: onSeat(laugh), sit_gasp: onSeat(gasp), sit_aww: onSeat(aww), sit_boo: onSeat(boo) };
const ALIAS = { applause: 'clap', applaud: 'clap', stand: 'idle', hush: 'idle', silent: 'idle', shock: 'gasp', surprise: 'gasp', fear: 'cower', panic: 'cower', sigh: 'aww', swoon: 'aww', celebrate: 'cheer', party: 'dance', run: 'walk', march: 'walk', sit_idle: 'sit' };
const moodOf = m => (MOODS[m] ? m : ALIAS[m] || 'idle');

// ------------------------------------------------------------------ solver
const Q = Array.from({ length: NB }, () => new THREE.Quaternion()), P = Array.from({ length: NB }, () => new THREE.Vector3());
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), root = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3(), ve = new THREE.Vector3(), base = new THREE.Vector3();
const ma = new THREE.Matrix4(), mb = new THREE.Matrix4();
const eul = (q, x, y, z) => q.setFromEuler(E.set(x, y, z, 'YXZ'));

function rigOf(name, d) {
  const J = d.j.map(j => new THREE.Vector3(...j)), W = new THREE.Vector3(...d.hand);
  const B = { name, J, h: d.h, hr: d.hr, opts: d.opts, limbs: [] };
  for (let i = 0; i < 4; i++) {
    const b = ARM + i * 2, s = i % 2 ? -1 : 1, end = i < 2 ? new THREE.Vector3(W.x * s, W.y, W.z) : new THREE.Vector3(J[b].x, 0.07 * d.h / 1.75, 0);
    const u = J[b + 1].clone().sub(J[b]), l = end.clone().sub(J[b + 1]);
    const pole = new THREE.Vector3(0, 0, i < 2 ? -1 : 1);
    B.limbs.push({ b, s, end, lu: u.length(), ll: l.length(), iu: frameOf(new THREE.Matrix4(), u, pole).invert(), il: frameOf(new THREE.Matrix4(), l, pole).invert() });
  }
  const A = B.limbs[0].lu + B.limbs[0].ll;
  Object.assign(B, { arm: A, leg: J[0].y, mid: J[ARM].x / A, deep: Math.max(0, d.girth[1] - 0.12 * d.h / 1.75) / A * 1.2, wide: Math.max(0, d.girth[0] - J[ARM].x * 0.85) / A, neck: (J[HEAD].y - J[ARM].y) / A });
  return B;
}
// A frame whose Y runs along `dir` and whose Z leans toward `pole`.
const fx = new THREE.Vector3(), fy = new THREE.Vector3(), fz = new THREE.Vector3();
function frameOf(m, dir, pole) {
  fy.copy(dir).normalize(); fx.crossVectors(fy, pole); if (fx.lengthSq() < 1e-8) fx.set(1, 0, 0); fx.normalize(); fz.crossVectors(fx, fy);
  return m.makeBasis(fx, fy, fz);
}
function child(B, b) { const a = PARENT[b]; P[b].subVectors(B.J[b], B.J[a]).applyQuaternion(Q[a]).add(P[a]); }

// Two-bone reach. target and pole in figure space.
function reach(L, target, pole) {
  const b = L.b, o = P[b];
  va.subVectors(target, o); let d = va.length(); const max = (L.lu + L.ll) * 0.999;
  if (d < 1e-5) { va.set(0, -1, 0); d = 1e-3; } else va.divideScalar(d);
  d = clamp(d, Math.abs(L.lu - L.ll) + 0.02, max);
  const along = (L.lu * L.lu - L.ll * L.ll + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L.lu * L.lu - along * along));
  vb.copy(pole).addScaledVector(va, -pole.dot(va)); if (vb.lengthSq() < 1e-6) vb.set(L.s, 0, 0).addScaledVector(va, -va.x * L.s); vb.normalize();
  P[b + 1].copy(o).addScaledVector(va, along).addScaledVector(vb, h);
  vc.copy(o).addScaledVector(va, d);
  vd.subVectors(P[b + 1], o); Q[b].setFromRotationMatrix(frameOf(ma, vd, vb).multiply(L.iu));
  vd.subVectors(vc, P[b + 1]); Q[b + 1].setFromRotationMatrix(frameOf(ma, vd, vb).multiply(L.il));
}

const tgt = new THREE.Vector3(), pol = new THREE.Vector3();
function solve(B, p, f, seat, out, o) {
  const k = f.size, leg = B.leg, sitW = p[SIT], L0 = B.limbs[2];
  const seatY = seat / k + 0.1 * leg;
  const standY = leg * (1 + p[PY]) - 0.01 * leg + p[HOP] / k;
  // stepping clear of the bench when a seated crowd stands
  const fwd = f.bench ? (1 - sitW) * TUNE.crowdStepM / k : 0;
  eul(Q[HIPS], p[PITCH], p[YAW], p[ROLL]);
  P[HIPS].set(p[PX] * leg, mix(standY, seatY, sitW), p[PZ] * leg + fwd - 0.05 * sitW);
  child(B, CHEST); Q[CHEST].copy(Q[HIPS]).multiply(eul(qa, p[CP], p[CY], p[CR]));
  child(B, HEAD); Q[HEAD].copy(Q[CHEST]).multiply(eul(qa, p[HP] + f.lookP, p[HY] + f.lookY, p[HR]));
  child(B, JAW); Q[JAW].copy(Q[HEAD]).multiply(eul(qa, p[OPEN] * 0.22, 0, 0));
  for (let i = 0; i < 2; i++) {
    const L = B.limbs[i], h = HAND + i * 3, e = ELB + i * 3; child(B, L.b);
    tgt.set(p[h] * L.s * B.arm, p[h + 1] * B.arm, p[h + 2] * B.arm).applyQuaternion(Q[CHEST]).add(P[L.b]);
    pol.set(p[e] * L.s, p[e + 1], p[e + 2]).applyQuaternion(Q[CHEST]);
    reach(L, tgt, pol);
  }
  for (let i = 0; i < 2; i++) {
    const L = B.limbs[2 + i], h = FOOT + i * 3; child(B, L.b);
    const sx = L.end.x + L.s * p[h] * leg, sy = L.end.y + p[h + 1] * leg + p[HOP] / k, sz = p[h + 2] * leg + fwd;
    // seated: knees forward, feet on the floor if they reach
    const ky = Math.max(L.end.y, seatY - L0.ll * 0.98), kz = L0.lu * 0.95 - 0.05;
    tgt.set(mix(sx, L.end.x + L.s * 0.03 * leg, sitW), mix(sy, ky, sitW), mix(sz, kz, sitW));
    pol.set(L.s * 0.08, 0.3 * sitW + 0.05, 1);
    reach(L, tgt, pol);
  }
  eul(root, 0, f.yaw, 0); base.set(f.x, f.y, f.z);
  for (let b = 0; b < NB; b++) {
    qb.copy(root).multiply(Q[b]);
    ve.copy(B.J[b]).applyQuaternion(qb).multiplyScalar(-k);
    vd.copy(P[b]).applyQuaternion(root).multiplyScalar(k).add(base).add(ve);
    const m = mb.makeRotationFromQuaternion(qb).elements;
    out[o] = m[0] * k; out[o + 1] = m[4] * k; out[o + 2] = m[8] * k; out[o + 3] = vd.x;
    out[o + 4] = m[1] * k; out[o + 5] = m[5] * k; out[o + 6] = m[9] * k; out[o + 7] = vd.y;
    out[o + 8] = m[2] * k; out[o + 9] = m[6] * k; out[o + 10] = m[10] * k; out[o + 11] = vd.z;
    o += 12;
  }
}

// ------------------------------------------------------------------ shading
const RIG_PARS = /* glsl */`
uniform highp sampler2D uCrowd;
attribute vec4 cBone; attribute vec4 cWgt;
mat4 cSkinM; int cRow;
mat4 cBoneM(float b) {
  int x = int(b + 0.5) * 3;
  vec4 a = texelFetch(uCrowd, ivec2(x, cRow), 0), c = texelFetch(uCrowd, ivec2(x + 1, cRow), 0), d = texelFetch(uCrowd, ivec2(x + 2, cRow), 0);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0);
}
void cSkin() {
  cRow = int(cBone.w + 0.5);
  cSkinM = cBoneM(cBone.x) * cWgt.x;
  if (cWgt.y > 0.0) cSkinM += cBoneM(cBone.y) * cWgt.y;
  if (cWgt.z > 0.0) cSkinM += cBoneM(cBone.z) * cWgt.z;
}
`;
const rigVertex = src => src
  .replace('#include <common>', '#include <common>\n' + RIG_PARS)
  .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\ncSkin(); objectNormal = normalize(mat3(cSkinM) * objectNormal);')
  .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (cSkinM * vec4(transformed, 1.0)).xyz;')
  .replace('vec4 t = uTint[slot];', `vec4 t = texelFetch(uCrowd, ivec2(${NB * 3} + slot, cRow), 0);`);

function depthMaterial(uniforms) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + RIG_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\ncSkin(); transformed = (cSkinM * vec4(transformed, 1.0)).xyz;');
  };
  m.customProgramCacheKey = () => 'crowdDepth1';
  return m;
}

// The triangles of one body at one level with only the chosen pieces.
function cut(part, keep) {
  const key = keep.join(','); part.cuts ||= new Map();
  if (part.cuts.has(key)) return part.cuts.get(key);
  const on = new Set([0, ...keep]), map = new Int32Array(part.nv).fill(-1), idx = [], src = [];
  for (let i = 0; i < part.index.length; i += 3) {
    if (!on.has(part.surf[part.index[i] * 4 + 3] >> 3)) continue;
    for (let j = 0; j < 3; j++) { const v = part.index[i + j]; if (map[v] < 0) { map[v] = src.length; src.push(v); } idx.push(map[v]); }
  }
  const c = { src, idx }; part.cuts.set(key, c); return c;
}

function assemble(figs, parts, level) {
  const cuts = figs.map(f => cut(parts[f.B.name + level], f.keep));
  let nv = 0, ni = 0; for (const c of cuts) { nv += c.src.length; ni += c.idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), surf = new Uint8Array(nv * 4), bone = new Uint16Array(nv * 4), wgt = new Uint8Array(nv * 4);
  const index = new Uint32Array(ni), ranges = []; let v0 = 0, i0 = 0;
  figs.forEach((f, n) => {
    const p = parts[f.B.name + level], c = cuts[n];
    for (let i = 0; i < c.src.length; i++) {
      const s = c.src[i], d = v0 + i;
      for (let k = 0; k < 3; k++) { pos[d * 3 + k] = p.pos[s * 3 + k]; nrm[d * 4 + k] = Math.round(p.nrm[s * 3 + k] * 127); }
      for (let k = 0; k < 4; k++) { col[d * 4 + k] = p.col[s * 4 + k]; surf[d * 4 + k] = p.surf[s * 4 + k]; }
      surf[d * 4 + 3] &= 7; surf[d * 4] |= 64;
      const w0 = p.weights[s * 4], w1 = p.weights[s * 4 + 1], w2 = p.weights[s * 4 + 2], t = (w0 + w1 + w2) || 1;
      bone[d * 4] = p.joints[s * 4]; bone[d * 4 + 1] = p.joints[s * 4 + 1]; bone[d * 4 + 2] = p.joints[s * 4 + 2]; bone[d * 4 + 3] = n;
      wgt[d * 4] = Math.round(w0 / t * 255); wgt[d * 4 + 1] = Math.round(w1 / t * 255); wgt[d * 4 + 2] = Math.max(0, 255 - wgt[d * 4] - wgt[d * 4 + 1]);
    }
    for (let i = 0; i < c.idx.length; i++) index[i0 + i] = c.idx[i] + v0;
    ranges.push([i0, c.idx.length]); v0 += c.src.length; i0 += c.idx.length;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('cCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('cSurf', new THREE.BufferAttribute(surf, 4, false));
  g.setAttribute('cBone', new THREE.BufferAttribute(bone, 4, false)); g.setAttribute('cWgt', new THREE.BufferAttribute(wgt, 4, true));
  const live = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(live); g.setDrawRange(0, 0);
  return { g, index, live, ranges };
}

// ------------------------------------------------------------------ crowds
export function createCrowds(R) {
  let lib = null, ready = null; const waiting = [];
  const lvl = R.q?.level ?? 3;
  function load() {
    if (ready) return ready;
    const e = loadModel(R, FILE); e.refs++;
    ready = e.ready.then(m => {
      lib = { parts: Object.fromEntries(m.parts.map(p => [p.name, p])), bodies: Object.fromEntries(Object.entries(m.meta.bodies).map(([k, d]) => [k, rigOf(k, d)])), classes: m.meta.classes };
      for (const f of waiting.splice(0)) f();
    }, () => { waiting.length = 0; });
    return ready;
  }

  // o: { kind, area: [x0, z0, x1, z1], y, mood, seed, seat, seated, face: [x, z], yaw, scale, each, gap, shadows }
  function make(count, o = {}) {
    count = Math.max(0, Math.floor(count) || 0);
    // `each` gathers a small group round every placed spot
    const each = clamp(Math.round((o.each || 1) * (lvl < 2 && o.each > 1 ? 0.6 : 1)), 1, 6), gap = o.gap || TUNE.crowdGapM, n = count * each;
    const kind = KINDS[o.kind] ? o.kind : 'village', r = random(hash(kind) + (typeof o.seed === 'number' ? o.seed : hash(String(o.seed ?? n))));
    const table = Object.entries(KINDS[kind]), total = table.reduce((a, [, w]) => a + w, 0);
    const seat = o.seat ?? TUNE.crowdSeatM, home = moodOf(o.mood || 'idle'), bench = o.seated ?? home.startsWith('sit');
    const object = new THREE.Group(); object.name = 'crowd_' + kind;
    object.userData.update = () => {};   // moving scenery: the camera's obstruction map skips it
    const data = new Float32Array(Math.max(1, n) * ROW * 4);
    const tex = new THREE.DataTexture(data, ROW, Math.max(1, n), THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    const uniforms = { uCrowd: { value: tex } };
    const figs = [];
    // deal looks evenly so small crowds stay mixed
    const bag = []; for (const [k, w] of table) for (let i = 0; i < Math.max(1, Math.round(w * 4 / total * 5)); i++) bag.push(k);
    for (let i = bag.length - 1; i > 0; i--) { const j = r.int(0, i); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    for (let i = 0; i < n; i++) {
      const look = LOOKS[bag[i % bag.length]](r);
      const f = { look, x: 0, y: o.y || 0, z: 0, yaw: 0, placed: false, s: r(), v: r(), rate: r.range(0.85, 1.15), size: (look.size || 1) * (o.scale || 1) * (1 + r.range(-1, 1) * TUNE.crowdScaleJitter),
        turn: r.range(-1, 1) * TUNE.crowdYawJitterRad * (bench ? 0.4 : 1), mood: home, prev: home, t: 1, delay: r() * TUNE.crowdStaggerSec, since: 0, lod: -1, lookY: 0, lookP: 0,
        bench, polite: kind === 'wedding', spear: look.opts.includes('spear') };
      const j = i % each; f.ox = j ? (j % 2 ? 1 : -1) * Math.ceil(j / 2) * gap + r.range(-0.15, 0.15) * gap : 0; f.oz = j ? r.range(-0.3, 0.3) * gap : 0;
      figs.push(f);
      const tints = palette(look.pal);
      for (let s = 0; s < 8; s++) data.set(tints[s] || [1, 1, 1, 0], (i * ROW + NB * 3 + s) * 4);
    }
    const levels = [null, null, null], pa = new Float32Array(NC), pb = new Float32Array(NC);
    const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), cam = new THREE.Vector3(), lastCam = new THREE.Vector3(1e9, 0, 0), lastDir = new THREE.Vector3(), dir = new THREE.Vector3();
    let mat = null, depth = null, time = r() * 10, built = false, dead = false, dirty = true, fresh = true, resort = 0, frame = 0, gaze = null, mood = home;
    const floor = lvl === 0 ? 2 : lvl === 1 ? 1 : 0, reachK = (lvl === 2 ? 0.75 : lvl >= 4 ? 1.3 : 1) * (n > TUNE.crowdNearCrowdMax ? 0.6 : 1);
    const shadows = (o.shadows ?? true) && lvl >= 2;

    function build() {
      if (dead || !n) return;
      for (const f of figs) { f.B = lib.bodies[f.look.body]; f.keep = f.look.opts.map(k => f.B.opts.indexOf(k) + 1).filter(k => k > 0).sort((a, b) => a - b); }
      mat = bodyMaterial(R, figureUniforms({ height: 1.75, rim: 0.2 }), { classes: lib.classes, rig: { key: 'crowd', uniforms, vertex: rigVertex } });
      if (shadows) depth = depthMaterial(uniforms);
      built = true; dirty = true; fresh = true; update(0);
    }
    function level(l) {
      if (levels[l]) return levels[l];
      const L = levels[l] = assemble(figs, lib.parts, l), m = L.mesh = new THREE.Mesh(L.g, mat);
      m.name = `crowd${l}`; m.frustumCulled = false; m.userData.noGi = true; m.castShadow = shadows && l < 2; m.receiveShadow = lvl > 1;
      if (depth) m.customDepthMaterial = depth;
      m.raycast = () => {};
      object.add(m); return L;
    }
    function sort() {
      const c = R.camera; let useCam = !!c;
      if (useCam) { c.updateMatrixWorld(); pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); cam.setFromMatrixPosition(c.matrixWorld); object.worldToLocal(cam); }
      const fill = [0, 0, 0]; let near = 0;
      for (let i = 0; i < n; i++) {
        const f = figs[i]; let l = -1;
        // spots authored at height 0 on open terrain settle onto it
        if (f.flat && f.placed && R.world?.terrain) { const h = R.world.terrain.height(f.x, f.z); if (Math.abs(h) < 3) { f.y = h; f.stale = true; } f.flat = false; }
        if (f.placed && !f.hidden) {
          if (!useCam) l = Math.max(floor, 1);
          else {
            const d = Math.hypot(f.x - cam.x, f.y + 1 - cam.y, f.z - cam.z);
            sph.center.set(f.x, f.y + 1, f.z).applyMatrix4(object.matrixWorld); sph.radius = TUNE.crowdCullPadM + (shadows ? 4 : 0);
            if (frustum.intersectsSphere(sph)) {
              const hy = f.lod === 0 ? 1.1 : 1;
              l = o.lod ?? Math.max(floor, d < TUNE.crowdLod1M * reachK * hy ? 0 : d < TUNE.crowdLod2M * reachK ? 1 : 2);
              if (l === 0 && o.lod === undefined && (++near > TUNE.crowdNearMax || n > TUNE.crowdNearCrowdMax)) l = 1;
            }
          }
        }
        if (l >= 0 && f.lod < 0) f.stale = true;
        f.lod = l;
        if (l < 0) continue;
        const L = level(l), [s0, cnt] = L.ranges[i];
        L.live.array.set(L.index.subarray(s0, s0 + cnt), fill[l]); fill[l] += cnt;
      }
      levels.forEach((L, l) => { if (!L) return; L.g.setDrawRange(0, fill[l]); L.mesh.visible = fill[l] > 0; if (fill[l]) { L.live.clearUpdateRanges(); L.live.addUpdateRange(0, fill[l]); L.live.needsUpdate = true; } });
    }
    function pose(p, m, f) {
      rest(p, f.B); MOODS[m](p, time, f, f.B);
      if (f.spear) { hand(p, 1, 0.25, -0.42, 0.45); elbow(p, 1, 0.5, -0.5, -1); }
    }
    function update(dt) {
      if (!built || dead) return;
      dt = Math.min(Math.max(dt || 0, 0), 0.25); time += dt; frame++; resort -= dt;
      if (!object.visible) return;
      const c = R.camera;
      if (c) {
        c.getWorldDirection(dir);
        if (c.position.distanceToSquared(lastCam) > 0.25 || dir.dot(lastDir) < 0.995) { if (resort <= 0 || c.position.distanceToSquared(lastCam) > 9 || dir.dot(lastDir) < 0.9) { dirty = true; lastCam.copy(c.position); lastDir.copy(dir); } }
      }
      if (dirty) { object.updateWorldMatrix(true, false); sort(); dirty = false; resort = TUNE.crowdResortSec; }
      let any = false;
      for (let i = 0; i < n; i++) {
        const f = figs[i];
        if (f.t < 1) { f.since += dt; if (f.since > f.delay) f.t = Math.min(1, f.t + dt / TUNE.crowdBlendSec); }
        if (f.lod < 0) continue;
        // distant figures move at a lower rate
        if (!fresh && !f.stale && dt > 0 && f.lod > 0 && (frame + i) % (f.lod === 2 ? 3 : lvl < 3 ? 2 : 1)) continue;
        f.stale = false; any = true;
        pose(pa, f.mood, f);
        if (f.t < 1) { pose(pb, f.prev, f); const w = f.t * f.t * (3 - 2 * f.t); for (let k = 0; k < NC; k++) pa[k] = pb[k] + (pa[k] - pb[k]) * w; }
        let gy = 0;
        if (gaze) { const a = Math.atan2(gaze[0] - f.x, gaze[2] - f.z) - f.yaw; gy = clamp(Math.atan2(S(a), C(a)), -1.1, 1.1); pa[HY] *= 0.3; }
        f.lookY = fresh ? gy : f.lookY + (gy - f.lookY) * (1 - Math.exp(-5 * Math.max(dt, 1 / 60)));
        solve(f.B, pa, f, seat, data, i * ROW * 4);
      }
      if (any) tex.needsUpdate = true;
      fresh = false;
    }
    const change = (f, m) => { if (f.mood === m) return; f.prev = f.t < 0.5 ? f.prev : f.mood; f.mood = m; f.since = 0; f.t = fresh || !built ? 1 : 0; };

    const api = {
      object, count, kind, data, figures: figs,
      get current() { return mood; },
      // Place figure i with its feet (or the floor under its seat) at p.
      set(i, p, yaw = 0) {
        if (!p || i < 0 || i >= count) return;
        const c = C(yaw), s = S(yaw);
        for (let j = 0; j < each; j++) {
          const f = figs[i * each + j]; f.x = p[0] + f.ox * c + f.oz * s; f.y = p[1] || 0; f.z = p[2] - f.ox * s + f.oz * c; f.flat = !p[1] && o.ground !== false; f.yaw = yaw + f.turn; f.stale = true;
          if (!f.placed || Math.abs(f.x - f.sx) + Math.abs(f.z - f.sz) > 1) { f.placed = true; f.sx = f.x; f.sz = f.z; dirty = true; }
        }
      },
      // Change everyone's mood, or one figure's.
      mood(m, i) {
        m = moodOf(m);
        if (i !== undefined) { for (let j = 0; j < each; j++) if (figs[i * each + j]) change(figs[i * each + j], m); return; }
        if (fresh && o.seated === undefined && m.startsWith('sit')) for (const f of figs) f.bench = true;
        mood = m; for (const f of figs) change(f, m);
      },
      show(i, on = true) { for (let j = 0; j < each; j++) if (figs[i * each + j]) { figs[i * each + j].hidden = !on; dirty = true; } },
      // Turn heads toward a point, or release them with null.
      look(p) { gaze = p || null; },
      update,
      dispose() {
        dead = true; object.removeFromParent(); object.clear();
        for (const L of levels) L?.g.dispose();
        mat?.dispose(); depth?.dispose(); tex.dispose();
      },
    };
    if (o.area) for (let i = 0; i < count; i++) {
      const x = r.range(o.area[0], o.area[2]), z = r.range(o.area[1], o.area[3]);
      api.set(i, [x, o.y || 0, z], o.face ? Math.atan2(o.face[0] - x, o.face[1] - z) : o.yaw ?? r() * TAU);
    }
    load(); if (lib) build(); else waiting.push(build);
    return api;
  }
  return { make, load };
}
