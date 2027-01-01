import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { inflate, decodeTerrain, WX, WZ } from '../../games/afterburner/js/gfx/terrain.js';
import { ENVS } from '../../games/afterburner/js/gfx/envs.js';
import { Course } from '../../games/afterburner/js/course.js';
import { heroJet } from '../../games/afterburner/js/gfx/models.js';
import * as Fleet from '../../games/afterburner/js/gfx/fleet.js';
import { STRIDE } from '../../games/afterburner/js/gfx/mesh.js';
import { SFX, SR, SONGS, renderSong } from '../../games/afterburner/js/synth.js';
import { Cues, scoreFor, STAGE_SONG } from '../../games/afterburner/js/cues.js';
import { Game } from '../../games/afterburner/js/sim.js';
import { Autopilot } from '../../games/afterburner/js/pilot.js';
import { STAGES, rng } from '../../games/afterburner/js/rules.js';
import { T } from '../../games/afterburner/js/tuning.js';

const dir = new URL('../../games/afterburner/', import.meta.url);

test('shipped assets stay small', () => {
  const size = u => readdirSync(u, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? size(new URL(d.name + '/', u)) : statSync(new URL(d.name, u)).size), 0);
  assert.ok(size(dir) < 4e6);
});

test('every rail clears its terrain across the whole flight envelope', async () => {
  assert.equal(ENVS.length, STAGES.length);
  for (const [i, env] of ENVS.entries()) {
    assert.equal(env.id, STAGES[i].id);
    if (!env.kind) { assert.ok(new Course(i).sky); continue; }
    const d = decodeTerrain(await inflate(readFileSync(new URL(`assets/${env.kind}.bin`, dir))));
    const at = (x, z) => d.h[(((Math.floor((z / WZ) * d.nz) % d.nz) + d.nz) % d.nz) * d.nx + Math.min(d.nx - 1, Math.max(0, Math.floor((x / WX + 0.5) * d.nx)))];
    const c = new Course(i, at);
    let low = 1e9;
    for (let s = 0; s < WZ; s += 32) for (const x of [-T.boxHalfWidthM, 0, T.boxHalfWidthM]) low = Math.min(low, c.railY(s) - T.boxHalfHeightM - Math.max(0, c.floor(x, s)));
    assert.ok(low > 8, `${env.id}: clearance ${low}`);
    assert.ok(Math.abs(c.railY(0) - c.railY(WZ - 1)) < 1, 'rail loops seamlessly');
    const w = c.toWorld(100, 5, 3, 50);
    assert.equal(w[2], -150);
  }
  assert.throws(() => decodeTerrain(new Uint8Array(32)));
});

test('procedural models are finite, indexed in range and within budget', () => {
  const models = { hero: heroJet(0.6), ...Object.fromEntries(Object.entries(Fleet).map(([k, f]) => [k, f(0.4)])) };
  for (const [k, m] of Object.entries(models)) {
    const n = m.vertices.length / STRIDE;
    assert.ok(n > 8 && Number.isInteger(n), k);
    assert.ok(m.vertices.every(Number.isFinite), `${k} has NaN`);
    assert.ok(m.indices.every(i => i < n), k);
    assert.ok(m.indices.length / 3 < (k === 'fortress' ? 80000 : 40000), `${k}: ${m.indices.length / 3} triangles`);
  }
  assert.equal(models.hero.nozzles.length, 2);
});

const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };

test('sound effects are finite, audible and unclipped', () => {
  for (const [k, make] of Object.entries(SFX)) {
    const b = make();
    let peak = 0;
    for (const v of b) { assert.ok(Number.isFinite(v), k); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(peak <= 1.0001 && rms(b) > 0.01, `${k} peak ${peak}`);
    assert.ok(b.length < SR * 12, k);
  }
});

test('score stems loop on whole bars', () => {
  const r = renderSong('sortie', { transpose: 2 });
  assert.ok(Math.abs(r.stems.base.length / r.rate - (r.bars * 240) / r.bpm) < 0.01);
  for (const s of Object.values(r.stems)) { assert.equal(s.length, r.stems.base.length); assert.ok(rms(s) > 0.03); }
  for (const [song] of STAGE_SONG) assert.ok(SONGS[song]);
});

test('every cue names a real effect and the score follows the fight', () => {
  const g = new Game({ seed: 3, stage: 4, opts: { god: true } }), a = new Autopilot(), c = new Cues(rng(1));
  const names = new Set(), songs = new Set([scoreFor(null).song]);
  for (let i = 0; i < 30 * 150 && !g.over; i++) {
    g.step(1 / 30, a.input(g, 1 / 30));
    for (const q of c.frame(g, g.events.splice(0), 1 / 30)) {
      assert.ok(SFX[q.name], q.name);
      assert.ok(q.gain > 0 && q.rate > 0.3 && Math.abs(q.pan) <= 1);
      names.add(q.name);
    }
    songs.add(scoreFor(g).song);
  }
  for (const n of ['lock', 'boss', 'bigboom', 'gun0']) assert.ok(names.has(n), n);
  assert.ok(songs.has('boss') && songs.has('menu'));
});
