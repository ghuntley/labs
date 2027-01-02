// Records where play happens in every set, so dressing keeps clear of it.
//   node tests/the-matrix/dress/trace.mjs [--out games/the-matrix/dress/traces.js] [--only chapter] [--fights dump.json]
// Plays every chapter on autopilot (full speed, two seeds, plus a cold start of each beat) and
// collects per set:
//   w  cells actors walked through or stood in           (0.5 m grid)
//   l  cells under actors lying, sitting on the floor or dead
//   f  cells actors fought in                            (1 m grid)
//   a  outline of the floor each fight covered, from the autopilot and several simulated players
//   v  the same two per variant, {variant: {f, a}}, for sets staged in more than one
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
import { encodeInts, encodeArena, CELL, FIGHT_CELL } from '../../../games/the-matrix/dress/trace.js';
import { propBox, roamer } from '../../../games/the-matrix/dress/util.js';
import { arenasOf, mergeArenas, hull, hullBox } from '../../../games/the-matrix/dress/arena.js';
// Simulated players wander further than the autopilot. Optional.
let players = null; try { players = await import('../combat/players.mjs'); } catch { /* autopilot only */ }

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
const out = opt('out', resolve(import.meta.dirname, '../../../games/the-matrix/dress/traces.js'));
const only = opt('only');
const SKIP = new Set(['void', 'awk-code', 'construct', 'tr-pods', 'tr-drain', 'tr-fields', 'sewer', 'btr-drive', 'fin-city', 'gov-shaft', 'dojo', 'awk-interrogation']);

const sets = {};
const S = id => (sets[id] ||= { w: new Map(), l: new Map(), f: new Map(), c: new Map(), i: new Map(), p: new Map(), m: new Set(), a: new Map(), v: new Map() });
// fight cells of one variant of a set
const F = (T, g) => { const k = g.variant || ''; let m = T.v.get(k); if (!m) T.v.set(k, m = new Map()); return m; };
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

// Where the fighters of each encounter go. Encounters are matched across runs by beat and title.
const fought = new Map(); // chapter -> Set(beats)
function fightWatch(ch) {
  let cur = null, nth = 0, beat = -1, A = null, T = null, seen = new Set();
  return (g, peek) => {
    const enc = g.combat?.enc; if (!enc || !g.setId || SKIP.has(g.setId)) return null;
    if (g.beat !== beat) { beat = g.beat; nth = 0; }
    if (enc !== cur) {
      cur = enc; nth++; seen = new Set();
      if (!fought.has(ch)) fought.set(ch, new Set()); fought.get(ch).add(g.beat);
      T = S(g.setId);
      const key = `${ch}:${g.beat}:${enc.spec?.id || enc.spec?.text || nth}${g.variant ? '@' + g.variant : ''}`;
      A = T.a.get(key); if (!A) T.a.set(key, A = { key, variant: g.variant || '', cells: new Map(), fixed: [] });
      // a ring the chapter declared
      const ring = enc.spec?.ring, box = Array.isArray(ring) && ring.length === 4 ? ring : ring?.box;
      if (box && g.player) A.fixed.push({ y: g.player.pos[1], hull: hull([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]) });
    }
    if (peek) return A;
    const put = p => {
      const gr = g.world.ground(p[0], p[1] + 0.3, p[2], 0.5);
      if (!gr || p[1] - gr.y > 3) return;   // in mid-air
      const q = [p[0], gr.y, p[2]];
      cell(A.cells, q, FIGHT_CELL, 1); cell(T.f, q, FIGHT_CELL, 1); cell(F(T, g), q, FIGHT_CELL, 1);
    };
    const hero = g.player;
    if (hero?.visible && ok(hero.pos) && hero.mode !== 'fly') put(hero.pos);
    for (const a of g.combat.fighters || enc.list || []) {
      if (a === hero || !a.visible || !a.alive || a.removed || !ok(a.pos) || a.team === 'neutral') continue;
      if (a.mode === 'fly' || a.mode === 'fixed' || a.f?.def?.turret) continue;
      put(a.pos);
    }
    const r = g.combat.ring;
    if (r?.on && r.home && !seen.has(r.home)) {
      seen.add(r.home);
      if (r.box) A.fixed.push({ y: r.home[1], hull: hull([[r.box[0], r.box[1]], [r.box[2], r.box[1]], [r.box[2], r.box[3]], [r.box[0], r.box[3]]]) });
      else for (let i = 0; i < 12; i++) { const x = r.home[0] + Math.sin(i * 0.5236) * r.r, z = r.home[2] + Math.cos(i * 0.5236) * r.r; if (!r.at || r.at(x, z) >= 0) put([x, r.home[1], z]); }
    }
    return A;
  };
}

// A restless player who keeps breaking off to run somewhere else in sight of the fight, dragging
// it across the open floor around where the other players fought. Kept alive so every wave is seen.
async function roamRun(ch, beat, who, seed, reach) {
  let s = (seed * 2654435761) >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = new Game(makeEnv(), { headless: true, quiet: true, seed, difficulty: 1, auto: true, autoSkip: true });
  const step = players.makePlayer(g, who, seed), watch = fightWatch(ch.id);
  let enc = null, home = null, goal = null, t = 0, rest = 0, k = seed, env = null;
  const dt = 1 / 30;
  const roam = A => {
    const c = g.combat, p = g.player, e = c.enc;
    if (!A || !p?.alive || !g.free) return;
    if (p.hp < p.maxHp * 0.6) p.hp = p.maxHp;
    if (g.tasks.some(q => q.kind === 'reach' || q.kind === 'interact')) return;
    if (e !== enc) { enc = e; home = [...p.pos]; goal = null; rest = 0.5; env = A.env; }
    t -= dt; rest -= dt;
    if (!goal) {
      if (rest > 0) return;
      const foes = c.foes(p).filter(a => a.visible);
      const mid = foes.length ? foes.reduce((m, a) => [m[0] + a.pos[0] / foes.length, m[1], m[2] + a.pos[2] / foes.length], [0, home[1], 0]) : home;
      const ctr = [p.pos[0] * 0.5 + mid[0] * 0.5, p.pos[1], p.pos[2] * 0.5 + mid[2] * 0.5], B = g.setDef?.bounds;
      for (let i = 0; i < 12 && !goal; i++) {
        const a = (k++ * 2.4) + R(), d = reach * (0.5 + 0.5 * R()) * (1 - i * 0.06);
        const q = [ctr[0] + Math.sin(a) * d, p.pos[1], ctr[2] + Math.cos(a) * d];
        if (env && (q[0] < env[0] - 4 || q[0] > env[2] + 4 || q[2] < env[1] - 4 || q[2] > env[3] + 4)) continue;
        if (B && (q[0] < B[0] + 1 || q[0] > B[3] - 1 || q[2] < B[2] + 1 || q[2] > B[5] - 1)) continue;
        const gr = g.world.ground(q[0], q[1] + 0.5, q[2], 0.5);
        if (!gr || Math.abs(gr.y - p.pos[1]) > 1.2) continue;
        q[1] = gr.y;
        if (g.world.collide([...q], 0.4) || !g.world.walkable(p.pos, q, 0.3)) continue;
        goal = q; t = 3;
      }
      if (!goal) { rest = 1; return; }
    }
    const dx = goal[0] - p.pos[0], dz = goal[2] - p.pos[2], l = Math.hypot(dx, dz);
    if (t <= 0 || l < 0.6) { goal = null; rest = 1.2 + R() * 2; return; }
    g.setMove(dx / l, dz / l); g.input.press('sprint');
  };
  await g.start(ch, beat);
  let n = 0;
  while (g.state === 'play' && g.beat === beat && g.realTime < 150) {
    g.auto = !g.combat.enc;
    if (!g.auto) { step(dt); for (const q of [...g.tasks]) if (q.bot && q.kind !== 'fight') q.bot(g.input, q); if (g.cine) g.skip(); roam(watch(g, n % 3 !== 0)); }
    g.step(dt); await flush(); n++;
  }
}

async function run(ch, o) {
  const watch = fightWatch(ch.id);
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
    const fight = !!g.combat?.enc, fc = F(T, g);
    if (fight) watch(g);
    for (const a of g.actors.values()) {
      if (!a.visible || !ok(a.pos)) continue;
      const prev = last.get(a);
      const lying = !a.alive || a.ragdoll || LYING.test(a.base || '') || (a.act && LYING.test(a.act.clip || ''));
      if (lying) {
        const f = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
        for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) cell(T.l, [a.pos[0] + f[0] * s, a.pos[1], a.pos[2] + f[2] * s], CELL);
      }
      if (fight) { if (a !== g.player && !a.f) cell(T.w, a.pos, CELL); else if (!a.alive || a.f?.def?.turret) { cell(T.f, a.pos, FIGHT_CELL, 1); cell(fc, a.pos, FIGHT_CELL, 1); } }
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
  for (const b of fought.get(id) || []) {
    await run(ch, { seed: 21, beat: b, single: true, difficulty: 2 });
    await run(ch, { seed: 22, beat: b, single: true, difficulty: 0 });
    if (players) for (const [i, who] of ['novice', 'cautious', 'aggressive', 'expert', 'guns', 'melee', 'average', 'hider'].entries()) {
      if (!players.PERSONAS[who]) continue;
      const watch = fightWatch(id); let n = 0;
      try { await players.play(ch, who, { seed: 30 + i, difficulty: i % 3, beat: b, single: true, story: true, limit: 240, each: g => { if (n++ % 3 === 0) watch(g); } }); } catch (e) { console.log(id, b, who, 'failed:', e.message); }
    }
    for (const T of Object.values(sets)) for (const A of T.a.values()) if (!A.env && A.cells.size) A.env = hullBox([...A.cells.values()].map(([i, , j]) => [i + 0.5, j + 0.5]));
    if (players) for (const [i, reach] of [6, 9, 12].entries()) {
      try { await roamRun(ch, b, i === 1 ? 'melee' : 'cautious', 50 + i, reach); } catch (e) { console.log(id, b, 'roam', 'failed:', e.message); }
    }
  }
  console.log(id, st, Date.now() - t, 'ms');
}

// Cells sorted so that deltas stay small.
const cells = m => encodeInts([...m.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]).flat(), 3);
const rows = (m, k) => encodeInts([...m.values()].flat().map(Math.round), k);
const dump = {};
let src = '// Generated by tests/the-matrix/dress/trace.mjs. Where actors walk, fight and lie, where scripted\n// cameras look, interaction points and moving props, per set. Decoded by trace.js.\nexport const TRACES = {\n';
for (const id of Object.keys(sets).sort()) {
  const T = sets[id];
  const e = { w: cells(T.w), l: cells(T.l), f: cells(T.f), c: rows(T.c, 6), i: rows(T.i, 4), p: rows(new Map([...T.p].map(([k, b]) => [k, b.map(dm)])), 6) };
  for (const k in e) if (!e[k]) delete e[k];
  const outline = (list, name) => {
    const arenas = mergeArenas(list.flatMap(A => [...A.fixed, ...arenasOf([...A.cells.values()].map(([i, y, j]) => [i + 0.5, y, j + 0.5])).filter(a => a.n >= 3)]));
    if (arenas.length) console.log('  arenas', name, arenas.map(a => `y${a.y} [${hullBox(a.hull).join(' ')}]`).join(' '));
    return arenas.map(encodeArena);
  };
  const all = [...T.a.values()];
  if ((T.f.size || all.length) && [...T.v.keys()].some(Boolean)) {
    delete e.f; e.v = {};
    for (const k of [...T.v.keys()].sort()) {
      const one = {}, f = cells(T.v.get(k)), a = outline(all.filter(A => A.variant === k), `${id}:${k}`);
      if (f) one.f = f; if (a.length) one.a = a;
      if (f || a.length) e.v[k] = one;
    }
  } else { const a = outline(all, id); if (a.length) e.a = a; }
  if (T.a.size) dump[id] = [...T.a.values()].map(A => ({ key: A.key, variant: A.variant, cells: [...A.cells.values()] }));
  if (T.m.size) e.m = [...T.m].sort().join(' ');
  src += `  ${JSON.stringify(id)}: ${JSON.stringify(e)},\n`;
  console.log(id, `walk ${T.w.size} lie ${T.l.size} fight ${T.f.size} cams ${T.c.size} use ${T.i.size} props ${T.p.size} moving ${T.m.size}`);
}
writeFileSync(out, src + '};\n');
if (opt('fights')) writeFileSync(opt('fights'), JSON.stringify(dump));
console.log('wrote', out, (src.length / 1024).toFixed(0), 'KiB');
process.exit(0);
