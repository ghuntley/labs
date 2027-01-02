// Shared by the inventory scripts: paths, asset decoding and one measured playthrough.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { load, steps } from '../compile.mjs';
import { CHAPTERS, SCENES } from '../../../games/red-rising/js/campaign.js';
import { Game } from '../../../games/red-rising/js/sim.js';
import { CROSSING } from '../../../games/red-rising/js/journey.js';
import { Bot } from '../../../games/red-rising/js/bot.js';
import { VOICES } from '../../../games/red-rising/js/voices.js';
import { dress, CROWDS } from '../../../games/red-rising/js/cast.js';
import { lookFor } from '../../../games/red-rising/js/looks.js';
import { decode, undelta, interleave } from '../../../games/red-rising/js/pack.js';
import { setRelief, RELIEF } from '../../../games/red-rising/js/world.js';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const GAME = path.join(REPO, 'games/red-rising');
export const OUT = path.join(HERE, 'inventory');
export const rel = f => path.relative(REPO, f).split(path.sep).join('/');
export const asset = f => path.join(GAME, 'assets', f);
export const source = f => fs.readFileSync(path.join(GAME, 'js', f), 'utf8');
export const isMain = url => process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(url);
export const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };

export const pack = f => decode(new Uint8Array(zlib.inflateSync(fs.readFileSync(asset(f)))));
export const list = (dir, ext = '.bin') => fs.readdirSync(asset(dir)).filter(f => f.endsWith(ext)).map(f => f.slice(0, -ext.length)).sort();
export const round = (v, n = 2) => { const k = 10 ** n; return Math.round(v * k) / k; };
export const hex = c => (c === undefined || c === null ? undefined : typeof c === 'string' ? c : '#' + c.toString(16).padStart(6, '0'));

// Plain data: functions dropped, numbers rounded.
export function plain(v, n = 2) {
  if (typeof v === 'number') return Number.isFinite(v) ? round(v, n) : null;
  if (Array.isArray(v)) return v.map(x => plain(x, n));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) if (x !== undefined && typeof x !== 'function') o[k] = plain(x, n); return o; }
  return v;
}

// JSON with one record per line inside top-level arrays and maps, so diffs stay readable.
export function write(name, data) {
  const f = path.join(OUT, name); fs.mkdirSync(path.dirname(f), { recursive: true });
  const one = v => JSON.stringify(v);
  let text;
  if (typeof data === 'string') text = data;
  else if (Array.isArray(data)) text = `[\n${data.map(one).join(',\n')}\n]\n`;
  else text = `{\n${Object.entries(data).map(([k, v]) => {
    const body = Array.isArray(v) && v.length && typeof v[0] === 'object' ? `[\n${v.map(one).join(',\n')}\n]`
      : v && typeof v === 'object' && !Array.isArray(v) && one(v).length > 200 ? `{\n${Object.entries(v).map(([a, b]) => `${one(a)}:${one(b)}`).join(',\n')}\n}` : one(v);
    return `${one(k)}:${body}`;
  }).join(',\n')}\n}\n`;
  fs.writeFileSync(f, text);
  console.log(`${rel(f)}  ${(text.length / 1024).toFixed(0)} KB`);
}

// Geometry of one model in assets/kit, decoded as gfx/kit.js does.
export function model(name) {
  const pk = pack(`kit/${name}.bin`), m = pk.meta;
  const parts = m.g.map(g => {
    const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = Float32Array.from(q, (v, i) => m.lo[i % 3] + v / 65535 * m.ext[i % 3]);
    const idx = g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array);
    return { mat: g.m, pos, nrm: Float32Array.from(interleave(pk.i8(g.nr), 3), v => v / 127), col: interleave(pk.u8(g.c), 4), idx, baked: !!g.l };
  });
  return { name, meta: m, parts, bounds: [...m.lo, ...m.lo.map((v, i) => v + m.ext[i])] };
}

export function relief() { if (!RELIEF.n) setRelief(pack('relief.bin')); }

let BOOK;
export const book = () => (BOOK ||= load());
// Every scene of the campaign, plus the shared siege.
export function scenes(withSiege = true) {
  const all = SCENES.map(s => ({ id: s.id, ch: s.ch.n, f: s.ch.f, chapter: s.ch.title, kind: s.kind, scene: book()[s.ci].scenes[s.si] }));
  if (withSiege) all.push({ id: 'cross', ch: 40, f: '', chapter: 'The shared siege', kind: 'ride', scene: CROSSING, coop: true });
  return all;
}
export { CHAPTERS, steps };

// Every line of a scene with the context it is heard in.
export function* sceneLines(list, ctx = 'talk') {
  for (const s of list) {
    if (s.t === 'say') yield [s, ctx];
    else if (s.t === 'explore') for (const p of s.spots) yield* sceneLines(p.steps, p.opt ? 'optional' : 'explore');
    else if (s.t === 'play') for (const b of s.barks) yield [b, 'bark'];
    else if (s.t === 'parley') {
      for (const r of s.rounds) { yield [r.q, 'parley']; for (const o of r.o) { if (o.say) yield [o.say, 'answer']; for (const l of o.r) yield [l, 'reply']; } }
      if (s.no) yield [s.no, 'reply'];
    }
  }
}

// Layouts built from the same set with different options can differ. Identical geometry shares a key.
const keys = new WeakMap();
export function layoutKey(L) {
  if (keys.has(L)) return keys.get(L);
  const base = L.course ? `course-${L.course.id}` : L.id;
  const sig = JSON.stringify(plain([L.items.map(i => [i.m, i.x, i.y, i.z, i.ry, i.s, i.w, i.h, i.d, i.tint]), L.solids, L.marks, L.lights, L.fx, L.extras, L.bounds, L.arena, L.sneak, L.cover, L.beasts, L.floors, !!L.snowy, L.ground, L.grass, L.water, L.cams, L.shots, L.course && [L.course.len, L.course.obs]]));
  const k = { base, sig: crypto.createHash('sha1').update(sig).digest('hex').slice(0, 8) };
  keys.set(L, k); return k;
}

export const CHOICE_S = 6; // time a player is assumed to spend weighing an answer

// Plays every scene with the autopilot and the recorded voice lengths, and records what is on screen.
let SURVEY;
export function survey() {
  if (SURVEY) return SURVEY;
  relief();
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const S = { total: 0, kinds: {}, looks: {}, layouts: new Map(), people: {}, bodies: {}, gear: {}, beasts: {}, poses: {}, acts: {}, moves: {}, crowds: {}, scenes: [], heard: {} };
  const person = w => (S.people[w] ||= { present: 0, speaking: 0, focus: 0, bodies: {}, scenes: new Set(), roles: new Set() });
  const body = b => (S.bodies[b] ||= { present: 0, speaking: 0, crowd: 0, who: new Set() });
  const beast = b => (S.beasts[b] ||= { present: 0, ridden: 0, scenes: new Set() });
  const dt = 1 / 30;
  for (const sc of scenes()) {
    const tab = VOICES[sc.f] || {};
    const g = new Game(sc.scene, { ch: sc.ch, dur: l => tab[l.id]?.[2] || 0 });
    const bot = new Bot(g, { talkS: 1e9 });
    const rec = { id: sc.id, title: sc.scene.title, set: sc.scene.set, mood: sc.scene.mood, kind: sc.kind, time: 0, layouts: {}, kinds: {} };
    let wait = 0, tick = 0;
    const enter = L => {
      const { base, sig } = layoutKey(L), id = `${base}@${sig}`;
      let e = S.layouts.get(id);
      if (!e) S.layouts.set(id, e = { id, base, sig, L, time: 0, kinds: {}, looks: {}, uses: [], spawns: [], spots: [], crowds: {}, moods: new Set() });
      let u = e.uses.find(u => u.scene === sc.id);
      if (!u) {
        e.uses.push(u = { scene: sc.id, title: sc.scene.title, mood: g.mood, time: 0, options: plain(L.o) });
        for (const a of g.actors) if (!a.temp && !L.course) e.spawns.push({ scene: sc.id, who: a.who, mark: a.at, x: a.x, y: a.y, z: a.z, yaw: a.yaw, pose: a.pose || undefined, hidden: a.hidden || undefined, horse: a.horse || undefined });
      }
      return [e, u];
    };
    let cur = null, e, u, mode = null;
    for (let i = 0; i < 30 * 1200 && !g.done; i++) {
      if (g.choice && (wait += dt) > CHOICE_S) { wait = 0; g.choose((g.choice.opts.find(o => o.g > 0) || g.choice.opts.at(-1)).i); }
      g.step(dt, bot.think(dt));
      for (const ev of g.events.splice(0)) {
        if (g.L !== cur) { cur = g.L; [e, u] = enter(cur); }
        if (ev.type === 'line' || ev.type === 'bark') { const a = ev.l.n || ev.l.fx ? null : g.who(ev.l.w); S.heard[ev.l.id] = !!(a && !a.hidden); }
        if (ev.type === 'explore') for (const s of g.explore.spots) e.spots.push({ scene: sc.id, label: s.label, mark: s.sp.at, who: s.sp.who, optional: s.opt || undefined, x: s.x, y: s.y, z: s.z });
        if (ev.type === 'play' && ev.m !== mode) {
          mode = ev.m;
          for (const a of [g.p, ...(mode.crew || [])]) e.spawns.push({ scene: sc.id, play: mode.k, role: a === g.p ? 'player' : a.role, who: a.who, x: a.x, y: a.y, z: a.z, yaw: a.yaw, gear: a.gear || undefined, horse: a.horse || undefined, beast: a.beast });
        }
      }
      if (g.L !== cur) { cur = g.L; [e, u] = enter(cur); }
      const kind = g.kind, look = (e.lookKey ||= {})[g.mood] ||= lookFor(g.mood, g.L).key;
      e.time += dt; u.time += dt; add(e.kinds, kind, dt); add(e.looks, look, dt); e.moods.add(g.mood);
      rec.time += dt; add(rec.layouts, e.id, dt); add(rec.kinds, kind, dt);
      if (sc.coop) continue; // rankings count the campaign only
      S.total += dt; add(S.kinds, kind, dt); add(S.looks, look, dt);
      if (tick++ % 6) continue;
      const T = dt * 6, line = g.talk?.l || g.bark;
      const speaker = g.talk ? g.speaker : g.bark && !g.bark.n && !g.bark.fx ? g.who(g.bark.w) : null;
      const focus = g.choice ? (g.parley?.s.remote ? g.p : g.who(g.parley?.s.with)) : g.talk ? g.speaker : null;
      for (const a of g.actors) {
        if (a.hidden) continue;
        if (a.beast) { const b = beast(a.beast); b.present += T; b.scenes.add(sc.id); continue; }
        const d = dress(a.who, a.body, g.ch, g.scene.set), P = person(a.who), B = body(d.body);
        P.present += T; B.present += T; add(P.bodies, d.body, T); P.scenes.add(sc.id); B.who.add(a.who);
        if (a.role) P.roles.add(a.boss ? 'boss' : a.role);
        if (a === speaker && line) { P.speaking += T; B.speaking += T; }
        if (a === focus) P.focus += T;
        if (a.gear) add(S.gear, a.gear, T);
        if (a.shield) add(S.gear, 'shield', T);
        if (a.horse) { const b = beast(a.horse); b.present += T; b.ridden += T; b.scenes.add(sc.id); }
        if (a.pose) add(S.poses, a.pose, T);
        if (a.act) add(S.acts, a.act, T);
        if ((a.act === 'strike' || a.act === 'wind') && a.move) add(S.moves, a.move, T);
        if (a.crouch) add(S.acts, 'crouch', T);
        if (a.jump) add(S.acts, 'jump', T);
        if (a.air) add(S.acts, 'airborne', T);
      }
      for (const b of g.L.beasts) { const B = beast(b.k); B.present += T; B.scenes.add(sc.id); }
      for (const pr of g.mode?.props || []) add(S.gear, pr.m, T);
      const C = g.scene.crowd && g.L.crowd.length ? CROWDS[g.scene.crowd] : null;
      if (C) { add(S.crowds, g.scene.crowd, T); add(e.crowds, g.scene.crowd, T); for (const b of C.bodies) body(b).crowd += T; }
    }
    if (!g.done) throw new Error(`scene ${sc.id} did not finish`);
    S.scenes.push(rec);
  }
  // Name variants: the most used keeps the bare name, later ones get a suffix in order of first use.
  const byBase = {};
  for (const e of S.layouts.values()) (byBase[e.base] ||= []).push(e);
  for (const [base, all] of Object.entries(byBase)) all.forEach((e, i) => { e.name = i ? `${base}-${i + 1}` : base; e.variants = all.length; });
  return (SURVEY = S);
}
export const secs = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v, 1)]));
