// Where conversations happen. People take the chairs, sofas and firesides a set already has,
// or gather in a loose circle; work waits on a fitting surface for the place.
import { free, blocked } from '../../../core/nav.js';
import { wrapAngle, clamp } from '../../../core/util.js';
import { linesOf, heardFrom, speaker } from '../../../core/voice.js';
import { T } from '../../../core/tuning.js';
import { toWorld, overTable } from './furniture.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const off = (a, yaw, d) => ({ x: a.x + Math.sin(yaw) * d, z: a.z + Math.cos(yaw) * d });

// places where people sit down to talk, and how readily
const SITTING = { study: 1, house: 1, hotel: 0.8, bar: 1, cabinwood: 1, castle: 1, office: 0.8, hut: 0.6, lab: 0.6, tokyo: 1, jail: 1, plane: 1, hall: 0.5, jungle: 0.8, hold: 0.6 };
const HURRY = new Set(['field', 'drive']);
const HOT = new Set(['shout', 'urgent', 'fear']);

// Everyone present in a station's passages, most talkative first, and whether the talk is hurried.
export function company(st, hero) {
  const n = new Map(); let hot = 0, all = 0;
  for (const s of st.steps) for (const [who, mood] of linesOf(s) || []) {
    if (!who || heardFrom(s.page, who)) continue;
    all++; if (HOT.has(mood)) hot++;
    const name = speaker(who); if (name !== hero) n.set(name, (n.get(name) || 0) + 1);
  }
  return { names: [...n.keys()].sort((a, b) => n.get(b) - n.get(a)), hot: all > 0 && hot / all > 0.4 };
}

export function willSit(S, sc, st, co) {
  const k = S.v?.kind; let w = SITTING[S.name] || 0;
  if (k === 'palace' || k === 'meet') w = 1;
  if (k === 'lobby' || k === 'air' && S.name === 'hall') w = 0;
  if (S.name === 'jungle' && k !== 'mission') w = 0;
  if (S.name === 'hold' && k !== 'cellar') w = 0;
  if (S.name === 'jail' && k !== 'room') w = 0;
  if (S.name === 'plane' && !['air', 'first', 'train'].includes(k)) w = 0;
  if (HURRY.has(st.mission?.mode) || co.hot || S.v?.burn) return false;
  if (st.steps[0]?.t === 'm') return false;
  // a passing word at a desk or in a hut is had standing
  return w >= 0.8 || (w > 0 && (co.names.length > 1 || st.i % 2 === 0));
}

export const posture = q => (q.floor ? 'squat' : q.table && q.table.h > 0.66 && q.table.h < 0.92 && q.gap < 0.45 ? 'table' : 'seat');
const mark = q => ({ x: q.x, z: q.z, yaw: q.yaw, seat: q, pose: posture(q), stand: q.stand });

// Seats that belong together: around one table, or a cluster of armchairs.
export function circles(F) {
  const out = [], used = new Set();
  for (const t of F.tables) if (t.seats.length > 1) { out.push({ seats: t.seats, table: t, c: t }); t.seats.forEach(q => used.add(q)); }
  const rest = F.seats.filter(q => !used.has(q));
  for (const q of rest) {
    if (used.has(q)) continue;
    const g = rest.filter(o => !used.has(o) && dist(o, q) < 4.2);
    g.forEach(o => used.add(o));
    out.push({ seats: g, table: q.table || null, c: { x: g.reduce((s, o) => s + o.x, 0) / g.length, z: g.reduce((s, o) => s + o.z, 0) / g.length } });
  }
  return out;
}

// How well two seated people can see each other; lower is better.
export function pairing(a, b) {
  const d = dist(a, b); if (d < 0.6 || d > 4.5) return 1e9;
  const ta = Math.abs(wrapAngle(toward(a, b) - a.yaw)), tb = Math.abs(wrapAngle(toward(b, a) - b.yaw));
  if (Math.max(ta, tb) > 1.9) return 1e9;
  return Math.abs(d - 2) + (ta + tb) * 0.8;
}

function seatPlan(S, g, n, taken) {
  const seats = g.seats.filter(q => !taken.has(q)); if (!seats.length) return null;
  // the hero takes the side nearer the door
  let best = null;
  for (const me of seats) for (const host of seats) {
    if (me === host) continue;
    const k = pairing(me, host) + (dist(me, S.spawn) - dist(host, S.spawn)) * 0.3;
    if (k < 1e8 && (!best || k < best.k)) best = { me, host, k };
  }
  if (!best) {
    // one chair: the host sits and the visitor stands before it
    const host = seats[0]; let stand = null;
    for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) { const p = off(host, host.yaw + a, 1.8); if (free(S, p.x, p.z, 0.45) && S.nav.reach[S.nav.idx(p.x, p.z)] && !blocked(S, host.x, host.z, p.x, p.z)) { stand = p; break; } }
    return stand ? { kind: 'seats', me: { ...stand, yaw: toward(stand, host) }, marks: [mark(host)], c: host, table: g.table } : null;
  }
  const marks = [best.host], left = seats.filter(q => q !== best.me && q !== best.host);
  while (marks.length < Math.max(n, 4) && left.length) {
    left.sort((a, b) => pairing(best.me, a) - pairing(best.me, b));
    const q = left.shift(); if (pairing(best.me, q) > 1e8) break;
    marks.push(q);
  }
  return { kind: 'seats', me: mark(best.me), marks: marks.map(mark), c: g.c, table: g.table };
}

// Places around a middle point, starting with the one facing `from`.
export function ring(S, c, r, n, from, { pose = '', avoid = [] } = {}) {
  // gather on one side, so nobody is hidden behind the flames
  const a0 = toward(c, from), out = [], step = 1.3 / r;
  const ok = p => free(S, p.x, p.z, 0.4) && S.nav.reach[S.nav.idx(p.x, p.z)] && !out.some(o => dist(o, p) < 0.9) && !avoid.some(o => dist(o, p) < 0.9);
  for (let i = 1; i < 24 && out.length < n; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * (0.5 + Math.ceil(i / 2)) * step * (i > 12 ? 0.5 : 1) + (i > 12 ? 0.3 : 0);
    for (const k of [1, 1.2, 0.85]) { const p = off(c, a, r * k); if (ok(p)) { out.push({ ...p, yaw: toward(p, c), pose }); break; } }
  }
  return out;
}

// ---------------------------------------------------------------- work surfaces
const KIT = {
  cipher: { rotor: 'enigma', morse: 'morsekey', huff: 'morsekey', cards: 'deck', numeric: 'abacus', phreak: 'phone', baudot: 'typewriter', traffic: 'typewriter', bell: 'typewriter' },
};
// What stands at a station with work to do. Each piece: [model, x, y, z, turn, scale, tilt].
export function kitFor(S, m, era, theme) {
  const modern = era === 90, mode = m?.mode || 'none', kind = m?.kind;
  const item = mode === 'haven' || (modern && (mode === 'cipher' || kind === 'sonar')) ? 'laptop' : mode === 'cipher' ? KIT.cipher[kind] || 'papers' : 'papers';
  const sc = item === 'laptop' ? 0.65 : 1, top = [item, sc];
  const desk = mode === 'cipher' || mode === 'haven' || kind === 'sonar';
  const stack = (n, h, k, s = 1) => Array.from({ length: k }, (_, i) => [n, 0, i * h * s, 0, i % 2 ? 0.08 : 0, s]);
  if (theme === 'none' || S.name === 'dive') return null;
  if (mode === 'field' && (kind === 'brawl' || kind === 'escape')) return null;
  if (theme === 'cabin' || theme === 'church' || theme === 'jail') return { top, only: true };
  const inside = S.indoor && !['cave', 'hold', 'hull'].includes(theme);
  if (inside) {
    if (desk) { const d = modern ? 'desk' : 'desk40'; return { top, h: 0.79, r: 1, pieces: [[d, 0, 0, 0, 0, 1], [modern ? 'chair' : 'chair40', 0, 0, -0.85, 0, 1], ...(modern ? [] : [['desklamp', -0.6, 0.79, -0.2, 0.4, 1]])] }; }
    if (mode === 'field') return { top: null, h: 0.78, r: 0.6, pieces: stack('mcrate', 0.26, 3) };
    return { top, h: 0.83, r: 0.8, pieces: [['table', 0, 0, 0, 0, 1]] };
  }
  // out of doors and below decks
  const camp = ['camp', 'mission', 'range'].includes(S.v?.kind) || S.name === 'command';
  const quay = ['quay', 'deck', 'boat', 'hull', 'hold'].includes(theme);
  const street = theme === 'street' || theme === 'lawn';
  if (desk && (camp || S.indoor)) return { top, h: 0.83, r: 0.8, pieces: [['table', 0, 0, 0, 0, 1], ...(modern ? [] : [['lantern', -0.45, 0.83, -0.1, 0, 0.8]])] };
  if (desk) return { top, h: 0.68, r: 0.8, pieces: [['trunk', 0, 0, 0, 0, 1.2]] };
  if (mode === 'tunnel') return { top: null, h: 0.5, r: 0.7, pieces: [['mcrate', 0, 0, 0, 0.2, 1], ['lantern', 0.1, 0.26, 0, 0, 0.8], ['shovel', 0.6, 0.45, 0, 0.5, 1, 0.12]] };
  if (mode === 'field') return { top: null, h: 0.78, r: 0.7, pieces: [...stack('mcrate', 0.26, 3), modern ? ['jerrycan', 0.7, 0, 0.1, 0.4, 1] : ['helmet', 0.1, 0.78, 0, 0.6, 1.1]] };
  if (kind === 'survey') return { top: null, h: 1.5, r: 0.6, pieces: [['tripod', 0, 0, 0, 0, 1]] };
  if (kind === 'bike') return { top: null, h: 1, r: 0.9, pieces: [['bicycle', 0, 0, 0, 1.57, 1, 0.12]] };
  if (mode === 'drive' && ['truck', 'jeep', 'car', 'plane'].includes(kind)) return { top: null, h: 0.5, r: 0.5, pieces: [['jerrycan', 0, 0, 0, 0.3, 1], ['jerrycan', 0.1, 0, 0.25, 0.1, 1]] };
  if (quay) return { top, h: 0.88, r: 0.6, pieces: [[modern ? 'barrel' : 'wbarrel', 0, 0, 0, 0, 1]] };
  if (street) return mode === 'none' ? null : { top: null, h: 0.56, r: 0.5, pieces: [['case', 0, 0, 0, 0.3, 0.9]] };
  if (mode === 'none' || mode === 'hunt' || mode === 'drive') return mode === 'none' ? null : { top: null, h: 0.4, r: 0.6, pieces: [['sack', 0, 0, 0, 1.2, 1.4], ['sack', 0.05, 0.22, 0.02, 1.5, 1.25], ['lantern', 0.75, 0, 0.1, 0, 1.1]] };
  return { top, h: 0.7, r: 0.7, pieces: [...stack('crate', 0.35, 2), ['crate', 0, 0, -0.42, 0, 1]] };
}

// A clear spot on a table for something of radius r, near `by`.
export function clearSpot(t, by, r = 0.25, sitters = []) {
  let best = null;
  const ex = Math.max(0, t.hw - r), ez = Math.max(0, t.hd - r);
  for (let x = -ex; x <= ex + 1e-6; x += 0.15) for (let z = -ez; z <= ez + 1e-6; z += 0.15) {
    const p = toWorld(t, x, z); if (!overTable(t, p.x, p.z, -r * 0.8)) continue;
    if ((t.on || []).some(o => o.h > 0.05 && dist(o, p) < o.r + r)) continue;
    if (sitters.some(o => dist(off(o, o.yaw, 0.4), p) < 0.45)) continue;
    const k = dist(p, by); if (!best || k < best.k) best = { ...p, k };
  }
  return best;
}
// Somewhere to stand at the edge of a table.
function beside(S, t, from) {
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2; let p = null;
    for (let d = 0.3; d < 4; d += 0.1) { const q = off(t, a, d); if (!overTable(t, q.x, q.z, 0.6)) { p = q; break; } }
    if (!p || !free(S, p.x, p.z, 0.4) || !S.nav.reach[S.nav.idx(p.x, p.z)]) continue;
    const k = dist(p, from) + (t.seats.some(q => dist(q, p) < 0.8) ? 5 : 0); if (!best || k < best.k) best = { ...p, k };
  }
  return best;
}

// Plans for every station of a scene. pts: where each would otherwise stand.
// -> [{ x, z, host, names, kind, me, marks, c, kit }]
export function plan(S, F, sc, pts, { hero, era, theme, tight }) {
  const groups = circles(F), taken = new Set(), usedKit = new Set(), fires = new Set(), plans = [];
  const reachD = S.indoor ? 14 : 10;
  sc.stations.forEach((st, i) => {
    const co = company(st, hero), at = pts[i];
    // whoever has most to say here receives the visitor
    const host = st.who && co.names.length && !co.names.includes(st.who) ? co.names[0] : st.who;
    const names = host ? [host, ...co.names.filter(n => n !== host)] : [];
    const P = { x: at.x, z: at.z, host: st.who ? host : null, names, kind: 'stand', marks: [], me: null, c: { x: at.x, z: at.z }, kit: null };
    plans.push(P);
    if (S.swim) return;
    const mode = st.mission?.mode, prev = plans.slice(0, i);
    const crowd = p => prev.reduce((s, o) => s + Math.max(0, 4 - dist(o, p)), 0);

    if (names.length && willSit(S, sc, st, co)) {
      let best = null;
      for (const g of groups) {
        const sp = seatPlan(S, g, names.length, taken); if (!sp) continue;
        if (!sp.me.seat && names.length > 1) continue;
        const d = dist(sp.marks[0], at); if (d > reachD) continue;
        const k = d * 0.5 + (sp.me.seat ? 0 : 6) + Math.max(0, names.length - sp.marks.length) * 3 + crowd(sp.me) + (g.table ? 0 : 1);
        if (!best || k < best.k) best = { sp, k };
      }
      // a long meeting carries on at the same table
      const last = prev.filter(o => o.me?.seat).pop();
      if ((!best || best.k > 6) && last && last.marks.length >= names.length) best = { sp: { kind: 'seats', me: last.me, marks: last.marks, c: last.c, table: last.table } };
      if (best) {
        const { sp } = best; Object.assign(P, sp);
        const s = sp.me.stand || sp.me; P.x = s.x; P.z = s.z;
        if (sp.me.seat) taken.add(sp.me.seat);
        sp.marks.slice(0, names.length).forEach(m => taken.add(m.seat));
      }
    }
    if (P.kind === 'stand' && names.length && !HURRY.has(mode) && !co.hot) {
      const f = F.fires.find(f => !fires.has(f) && dist(f, at) < 16);
      if (f) {
        const r = f.r + 1.4, a0 = toward(f, S.spawn);
        for (const da of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3]) {
          const me = off(f, a0 + da, r); if (!free(S, me.x, me.z, 0.45) || !S.nav.reach[S.nav.idx(me.x, me.z)]) continue;
          const marks = ring(S, f, r, Math.max(names.length, 3), me, { pose: 'squat' });
          if (marks.length < names.length) continue;
          fires.add(f); Object.assign(P, { kind: 'fire', x: me.x, z: me.z, c: f, me: { ...me, yaw: toward(me, f), pose: 'squat' }, marks }); break;
        }
      }
    }
    // work laid out
    if (tight || (st.who && !st.mission)) return;
    const kit = kitFor(S, st.mission, era, theme); if (!kit) return;
    if (P.kind !== 'stand') {
      if (kit.top && P.table) { const q = clearSpot(P.table, P.me, 0.25, [P.me, ...P.marks.slice(0, names.length)]); if (q) P.kit = { on: P.table, pieces: [[kit.top[0], q.x, P.table.h, q.z, toward(q, P.me), kit.top[1]]] }; }
      return;
    }
    if (kit.top) {
      const ts = F.tables.filter(t => !usedKit.has(t) && t.h > 0.6 && t.h < 1.2 && dist(t, at) < (S.indoor ? 9 : 8) + Math.max(t.hw, t.hd) * 0.5).sort((a, b) => dist(a, at) + crowd(a) - dist(b, at) - crowd(b));
      for (const t of ts) {
        const s = beside(S, t, at); if (!s || crowd(s) > 1.5) continue;
        const q = clearSpot(t, s); if (!q || dist(q, s) > 2) continue;
        usedKit.add(t); P.x = s.x; P.z = s.z; P.c = s;
        P.kit = { on: t, pieces: [[kit.top[0], q.x, t.h, q.z, toward(q, s), kit.top[1]]] };
        return;
      }
    }
    if (kit.only) return;
    const a0 = toward(S.spawn, at);
    for (let k = 0; k < 8; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.8, p = off(at, a, kit.r + 0.35);
      if (!free(S, p.x, p.z, kit.r * 0.8) || prev.some(o => dist(o, p) < 2)) continue;
      const ry = a + Math.PI, c = Math.cos(ry), s = Math.sin(ry);
      const pieces = kit.pieces.concat(kit.top ? [[kit.top[0], 0, kit.h, 0.05, 0, kit.top[1]]] : []);
      P.kit = { at: p, pieces: pieces.map(([n, x, y, z, t, sc, tilt]) => [n, p.x + x * c + z * s, y, p.z - x * s + z * c, ry + t, sc, tilt]) };
      return;
    }
  });
  return plans;
}

// A standing circle for `n` others around the line between the visitor and the host.
// Returns marks for the others; the visitor stays where they are.
export function huddle(S, me, host, n, avoid = []) {
  const d = dist(me, host), a = toward(me, host);
  const r = clamp(0.75 + 0.22 * n, 0.95, 1.7), c = off(me, a, r), out = [];
  const taken = [me, host, ...avoid];
  const gap = Math.min(Math.PI * 0.9, 1.25 / r);
  for (let i = 0; i < 40 && out.length < n; i++) {
    const j = i % 10, lap = (i / 10) | 0, ang = a + (j % 2 ? -1 : 1) * (gap * (1 + (j >> 1)) + (lap % 2) * gap * 0.5);
    const p = off(c, ang, r * (lap > 1 ? 1.35 : 1));
    if (!free(S, p.x, p.z, 0.4) || !S.nav.reach[S.nav.idx(p.x, p.z)] || taken.some(o => dist(o, p) < 1.0) || blocked(S, me.x, me.z, p.x, p.z)) continue;
    // bodies open toward the middle of the group
    const m = { ...p, yaw: toward(p, c) }; out.push(m); taken.push(m);
  }
  while (out.length < n) { const q = off(me, a + 1 + out.length * 0.7, 2.2), p = S.nav.snap(q.x, q.z); out.push({ ...p, yaw: toward(p, me) }); }
  return out;
}

// The turn of someone in a group: mostly toward the person addressed, partly toward the group.
export function facing(o, t, c, k = T.stageOpenK) {
  const a = toward(o, t); if (!c || dist(o, c) < 0.2) return a;
  return a + clamp(wrapAngle(toward(o, c) - a), -1.2, 1.2) * k;
}
// How far a seated body turns in its chair.
export const twist = (seat, a) => seat.yaw + clamp(wrapAngle(a - seat.yaw), -T.seatTwistRad, T.seatTwistRad) * (seat.pose === 'table' ? 0.5 : 1);
