// Records where play happens in every set, so dressing keeps clear of it.
//   node tests/the-matrix/dress/trace.mjs [--out games/the-matrix/dress/traces.js] [--only chapter]
// Plays every chapter on autopilot (full speed, two seeds, plus a cold start of each beat) and
// collects per set:
//   w  cells actors walked through or stood in           (0.5 m grid)
//   l  cells under actors lying, sitting on the floor or dead
//   f  cells actors fought in                            (1 m grid)
//   c  scripted camera positions and what they looked at
//   i  interaction and objective points
//   p  boxes swept by temporary and moving props
//   m  ids of set props that move, change state or break
// Coordinates are stored as integer decimetres (or grid cells) in a compact string.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { encodeInts, CELL, FIGHT_CELL } from '../../../games/the-matrix/dress/trace.js';
import { propBox, roamer } from '../../../games/the-matrix/dress/util.js';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const out = opt('out', resolve(import.meta.dirname, '../../../games/the-matrix/dress/traces.js'));
const only = opt('only');
const SKIP = new Set(['void', 'awk-code', 'construct', 'tr-pods', 'tr-drain', 'tr-fields', 'sewer', 'btr-drive', 'fin-city', 'gov-shaft', 'dojo', 'awk-interrogation']);

const sets = {};
const S = id => (sets[id] ||= { w: new Map(), l: new Map(), f: new Map(), c: new Map(), i: new Map(), p: new Map(), m: new Set() });
const ok = p => Array.isArray(p) && p.length >= 3 && p.slice(0, 3).every(Number.isFinite);
const dm = v => Math.round(v * 10);

function cell(map, p, s, ys = 0.5) {
  const i = Math.floor(p[0] / s), j = Math.floor(p[2] / s), k = Math.round(p[1] / ys);
  map.set(`${i},${k},${j}`, [i, k, j]);
}
function line(map, a, b, s, ys) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (d > 12) { cell(map, b, s, ys); return; }
  const n = Math.max(1, Math.ceil(d / (s * 0.6)));
  for (let t = 1; t <= n; t++) cell(map, [a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n, a[2] + (b[2] - a[2]) * t / n], s, ys);
}
const LYING = /^(lie|dead|down|sit_floor|meditate|crawl|sleep|prone|fall|knock)/;

function sweep(T, key, p) {
  if (!ok(p.pos) || roamer(p) || p.hidden3d) return;
  // split long sweeps into 4 m pieces
  const k = `${key}:${Math.floor(p.pos[0] / 4)},${Math.floor(p.pos[1] / 4)},${Math.floor(p.pos[2] / 4)}`;
  const b = propBox(p);
  if (!b.every(Number.isFinite)) return;
  const o = T.p.get(k);
  if (!o) T.p.set(k, b); else for (let i = 0; i < 3; i++) { o[i] = Math.min(o[i], b[i]); o[i + 3] = Math.max(o[i + 3], b[i + 3]); }
}

async function run(ch, o) {
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, retries: 2, ...o });
  const last = new Map();
  const here = () => (g.setId && !SKIP.has(g.setId) ? S(g.setId) : null);
  const mark = (t, r = 1) => {
    const T = here(); if (!T || t == null) return;
    let w; try { w = g.where(t); } catch { return; }
    if (!w || w.actor || !ok(w.pos)) return;
    const q = [dm(w.pos[0]), dm(w.pos[1]), dm(w.pos[2]), dm(r)];
    T.i.set(q.slice(0, 3).map(v => Math.round(v / 4)).join(','), q);
  };
  const wrap = (name, fn) => { const f = g[name].bind(g); g[name] = (...a) => { try { fn(...a); } catch {} return f(...a); }; };
  wrap('interact', (t, l, o2) => mark(t, 1));
  wrap('reach', t => mark(t, 0.8));
  wrap('objective', (t, target) => mark(target, 0.8));
  wrap('interactAny', map => { for (const k in map) mark(map[k].at, 1); });
  let lastCam = null;
  const cam = (force) => {
    const T = here(), c = g.cam; if (!T || c.mode === 'follow' || !ok(c.pos) || !ok(c.look)) return;
    if (!force && lastCam && Math.hypot(c.pos[0] - lastCam[0], c.pos[1] - lastCam[1], c.pos[2] - lastCam[2]) < 0.4 && Math.hypot(c.look[0] - lastCam[3], c.look[1] - lastCam[4], c.look[2] - lastCam[5]) < 0.8) return;
    let d = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]]; const L = Math.hypot(...d); if (L < 0.05) return;
    const len = Math.min(L, 14), e = [c.pos[0] + d[0] / L * len, c.pos[1] + d[1] / L * len, c.pos[2] + d[2] / L * len];
    lastCam = [...c.pos, ...c.look];
    const q = [...c.pos, ...e].map(dm);
    T.c.set(q.map((v, i) => Math.round(v / (i < 3 ? 5 : 10))).join(','), q);
  };
  for (const name of ['shot', 'frame', 'orbit']) { const f = g.cam[name].bind(g.cam); g.cam[name] = (...a) => { const r = f(...a); try { cam(true); } catch {} return r; }; }
  g.tap = e => {
    const T = here(); if (!T) return;
    if (e.type === 'spawn' && ok(e.actor.pos)) { cell(T.w, e.actor.pos, CELL); last.set(e.actor, [...e.actor.pos]); }
    else if (e.type === 'stage') { last.clear(); lastCam = null; }
    else if (e.type === 'propAdd') sweep(T, e.prop.id, e.prop);
    else if (e.type === 'break') T.m.add(e.prop.id);
    else if (e.type === 'emit' && !e.o.persistent && ok(e.o.pos) && /fire|flame|spark|steam|smoke|drip|water/.test(e.name)) {
      const q = [...e.o.pos.map(dm), 6]; T.i.set(q.slice(0, 3).map(v => Math.round(v / 4)).join(','), q);
    }
  };
  await g.start(ch, o.beat || 0);
  const dt = 1 / 30; let cur = g.beat, t0 = 0, n = 0;
  while (g.state === 'play' || (g.state === 'failed' && g.stats.deaths <= 2)) {
    if (g.state === 'failed') { g.retry(); await flush(); }
    g.step(dt); await flush();
    if (g.beat !== cur) { cur = g.beat; t0 = g.realTime; last.clear(); if (o.single) break; }
    if (g.realTime - t0 > 400) break;
    const T = here(); if (!T || (n++ % 3)) continue;
    const fight = !!g.combat?.enc;
    for (const a of g.actors.values()) {
      if (!a.visible || !ok(a.pos)) continue;
      const prev = last.get(a);
      const lying = !a.alive || a.ragdoll || LYING.test(a.base || '') || (a.act && LYING.test(a.act.clip || ''));
      if (lying) {
        const f = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
        for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) cell(T.l, [a.pos[0] + f[0] * s, a.pos[1], a.pos[2] + f[2] * s], CELL);
      }
      if (fight) cell(T.f, a.pos, FIGHT_CELL, 1);
      else if (prev) line(T.w, prev, a.pos, CELL); else cell(T.w, a.pos, CELL);
      if (fight && !prev) cell(T.w, a.pos, CELL);
      last.set(a, [...a.pos]);
    }
    cam(false);
    if (n % 9 === 1) {
      for (const m of [g.ui.marker, ...(g.ui.markers || [])]) if (m?.target != null) mark(m.target, 0.8);
      for (const p of g.props.values()) {
        if (!p.visible) continue;
        if (p.temp) { sweep(T, p.id, p); continue; }
        const moved = Math.hypot(p.pos[0] - p.home.pos[0], p.pos[1] - p.home.pos[1], p.pos[2] - p.home.pos[2]) > 0.05;
        if (moved) sweep(T, p.id, p);
        if (moved || p.state !== p.home.state || p.rot[1] !== p.home.rot[1] || p.broken) T.m.add(p.id);
      }
    }
  }
  return g.state;
}

const ids = CHAPTERS.map(c => c.id).filter(id => !only || id === only);
for (const id of ids) {
  const ch = await loadChapter(id), t = Date.now();
  const st = await run(ch, { seed: 1 });
  await run(ch, { seed: 7 });
  for (let b = 1; b < ch.beats.length; b++) await run(ch, { seed: 3, beat: b, single: true, quick: true });
  console.log(id, st, Date.now() - t, 'ms');
}

// Cells sorted so that deltas stay small.
const cells = m => encodeInts([...m.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]).flat(), 3);
const rows = (m, k) => encodeInts([...m.values()].flat().map(Math.round), k);
let src = '// Generated by tests/the-matrix/dress/trace.mjs. Where actors walk, fight and lie, where scripted\n// cameras look, interaction points and moving props, per set. Decoded by trace.js.\nexport const TRACES = {\n';
for (const id of Object.keys(sets).sort()) {
  const T = sets[id];
  const e = { w: cells(T.w), l: cells(T.l), f: cells(T.f), c: rows(T.c, 6), i: rows(T.i, 4), p: rows(new Map([...T.p].map(([k, b]) => [k, b.map(dm)])), 6) };
  for (const k in e) if (!e[k]) delete e[k];
  if (T.m.size) e.m = [...T.m].sort().join(' ');
  src += `  ${JSON.stringify(id)}: ${JSON.stringify(e)},\n`;
  console.log(id, `walk ${T.w.size} lie ${T.l.size} fight ${T.f.size} cams ${T.c.size} use ${T.i.size} props ${T.p.size} moving ${T.m.size}`);
}
writeFileSync(out, src + '};\n');
console.log('wrote', out, (src.length / 1024).toFixed(0), 'KiB');
process.exit(0);
