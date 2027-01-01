import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as MD from '../../games/flickerbeams/js/gfx/models.js';
import { Rig } from '../../games/flickerbeams/js/gfx/rig.js';
import { STRIDE } from '../../games/flickerbeams/js/gfx/mesh.js';
import { posePrincess, poseFoe } from '../../games/flickerbeams/js/gfx/anim.js';
import { buildLevel, buildStage, LOOKS } from '../../games/flickerbeams/js/gfx/level.js';
import { traceCoast } from '../../games/flickerbeams/js/gfx/coast.js';
import { SFX, SR, SONG_NAMES, renderSong } from '../../games/flickerbeams/js/synth.js';
import { Cues, songFor, REGION_SONG } from '../../games/flickerbeams/js/cues.js';
import { Game } from '../../games/flickerbeams/js/game.js';
import { Pilot, Echo } from '../../games/flickerbeams/js/pilot.js';
import { KINDS } from '../../games/flickerbeams/js/tuning.js';
import { world, REGIONS } from '../../games/flickerbeams/js/world.js';
import { MEMORIES, HINTS, BOSS_LINES } from '../../games/flickerbeams/js/story.js';
import { ST } from '../../games/flickerbeams/js/realm.js';
import { PST } from '../../games/flickerbeams/js/wire.js';

const dir = new URL('../../games/flickerbeams/', import.meta.url);
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };

test('shipped files stay small and every import resolves', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 2e6);
  for (const f of files.filter(f => f.pathname.endsWith('.js')))
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
});

test('the hub package carries every module the shared rules import', () => {
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8');
  const seen = new Set();
  const visit = name => {
    if (seen.has(name)) return; seen.add(name);
    assert.ok(nix.includes(`games/flickerbeams/js/${name}`), name);
    for (const [, dep] of readFileSync(new URL(`js/${name}`, dir), 'utf8').matchAll(/from '\.\/([^']+)'/g)) visit(dep);
  };
  for (const [, m] of readFileSync(new URL('../../services/realtime/flickerbeams.mjs', import.meta.url), 'utf8').matchAll(/flickerbeams\/js\/([^']+)'/g)) visit(m);
});

test('models are finite, rigged in range and pose cleanly', () => {
  const defs = { ...Object.fromEntries(KINDS.map(k => [k, MD[k]()])), ...Object.fromEntries(Object.entries(MD.ITEMS).map(([k, f]) => [k, f()])), keeper: MD.keeper(), mote: MD.mote() };
  MD.LOOKS_P.forEach((_, i) => { defs['p' + i] = MD.princess(i); });
  for (const [k, d] of Object.entries(defs)) {
    const v = d.m.v; assert.ok(v.length > 0 && v.length / STRIDE < 30000, k);
    for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) assert.fail(`${k} has NaN`);
    for (let i = 13; i < v.length; i += STRIDE) assert.ok(v[i] < d.bones.length, k);
    const r = new Rig(d);
    const check = () => { r.place(1, 0, 2, 0.5).solve(); assert.ok(r.out.every(Number.isFinite), k); };
    if (KINDS.includes(k)) for (const st of ST) for (const atk of [undefined, 'slam', 'charge', 'sweep', 'fan', 'rend', 'crescent', 'eclipse']) { poseFoe(r, k, { t: 1, ph: 1, k: 1, st, stT: 0.3, w: 0.6, atk, spin: 1, phase: 1 }); check(); }
    if (/^p\d/.test(k)) for (const st of [...PST, 'cheer', 'title']) for (let n = 0; n < 5; n++) { posePrincess(r, { t: 1, ph: 1, k: n % 2, st, stT: 0.1, n, idle: 11, charge: n === 4 ? 1 : 0 }); check(); }
  }
});

test('the level builds within budget', () => {
  let tris = 0;
  const R = { mesh: d => { assert.ok(d.every(Number.isFinite)); tris += d.length / STRIDE / 3; return { n: d.length / STRIDE }; }, tex2d: (w, h, d) => { assert.equal(d.length, w * h * 4); return {}; } };
  assert.ok(buildLevel(R).length > 10); buildStage(R);
  assert.ok(tris > 20000 && tris < 600000, `${tris} triangles`);
  assert.equal(LOOKS.length, REGIONS.length);
});

test('stair-stepped coastlines straighten without losing floor', () => {
  const disc = (i, j) => Math.hypot(i - 20, j - 20) < 12;
  const { loops, fills } = traceCoast(40, 40, disc);
  assert.equal(loops.length, 1); assert.ok(fills.length > 8);
  for (const f of fills) { const cx = (f.a[0] + f.k[0] + f.b[0]) / 3, cz = (f.a[1] + f.k[1] + f.b[1]) / 3; assert.ok(!disc(Math.floor(cx), Math.floor(cz))); }
  assert.equal(traceCoast(10, 10, (i, j) => i > 2 && i < 7 && j > 2 && j < 7).fills.length, 0);
});

test('story covers the world', () => {
  assert.equal(MEMORIES.length, world.memories.length);
  for (const h of world.hints) assert.ok(HINTS[h.id], h.id);
  for (const e of world.encs) if (e.boss) assert.ok(BOSS_LINES[e.boss]);
});

test('sound effects are finite, audible and unclipped', () => {
  for (const [k, make] of Object.entries(SFX)) {
    const b = make(); let peak = 0;
    for (const v of b) { if (!Number.isFinite(v)) assert.fail(k); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(peak <= 1 && rms(b) > 0.01, `${k} peak ${peak}`);
  }
});

test('score stems loop on whole bars', () => {
  for (const n of [...REGION_SONG, 'title', 'boss', 'queen', 'dawn']) assert.ok(SONG_NAMES.includes(n));
  const r = renderSong('salt');
  assert.ok(Math.abs(r.base.length / SR - (8 * 240) / r.bpm) < 0.01);
  assert.equal(r.drive.length, r.base.length);
  assert.ok(rms(r.base) > 0.05 && rms(r.drive) > 0.05);
});

test('every cue names a real effect and the score follows the fight', () => {
  const g = new Game({ seed: 3, save: { gun: 1, sw: 1, keys: 63, clr: 1 }, opts: { god: true } }), p = new Pilot(), c = new Cues();
  new Echo(g); g.realm.hpScale = 0.3; g.warp(46, 95);
  const names = new Set(), songs = new Set();
  for (let i = 0; i < 60 * 60; i++) {
    g.update(1 / 60, p.input(g, 1 / 60));
    for (const q of c.frame(g, g.events.splice(0), 1 / 60)) { assert.ok(SFX[q.name], q.name); assert.ok(q.vol > 0 && q.rate > 0.3 && Math.abs(q.pan) <= 1); names.add(q.name); }
    songs.add(songFor(g));
  }
  for (const n of ['slash0', 'hit', 'dash', 'roar', 'boom', 'clear']) assert.ok(names.has(n), n);
  assert.ok(songs.has('boss') && songs.has('salt'));
});
