// Generated scenery, figures, sound and score.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { buildLevels } from '../../games/inception/js/levels.js';
import { buildCity } from '../../games/inception/js/gfx/city.js';
import { buildHotel, chandelierMesh, floaterMesh } from '../../games/inception/js/gfx/hotel.js';
import { buildCitadel, buildLimbo, wheelMesh } from '../../games/inception/js/gfx/citadel.js';
import { propMeshes } from '../../games/inception/js/gfx/props.js';
import { LOOKS, civLook, winterize, buildFigure, Figure } from '../../games/inception/js/gfx/actors.js';
import { rgb } from '../../games/inception/js/gfx/mesh.js';
import { SFX, BEDS, SR, SONG_NAMES, renderSong } from '../../games/inception/js/synth.js';
import { Cues } from '../../games/inception/js/cues.js';
import { Game } from '../../games/inception/js/game.js';
import { Pilot } from '../../games/inception/js/pilot.js';
import { stage } from '../../games/inception/js/trailer.js';
import { ROLES, FOE_IDS } from '../../games/inception/js/tuning.js';

const dir = new URL('../../games/inception/', import.meta.url);
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };

function check(m, what) {
  assert.ok(m.n > 0 && m.idx.length % 3 === 0, what);
  for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) if (!Number.isFinite(m.f[i * 6 + k])) assert.fail(`${what} has a bad vertex`);
  for (const i of m.idx) if (!(i >= 0 && i < m.n)) assert.fail(`${what} has a bad index`);
  return m.idx.length / 3;
}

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
    assert.ok(nix.includes(`games/inception/js/${name}`), name);
    const src = readFileSync(new URL(`js/${name}`, dir), 'utf8');
    assert.doesNotMatch(src, /\b(document|window|localStorage)\./, name);
    for (const [, dep] of src.matchAll(/from '\.\/([^']+)'/g)) visit(dep);
  };
  for (const [, m] of readFileSync(new URL('../../services/realtime/inception.mjs', import.meta.url), 'utf8').matchAll(/inception\/js\/([^']+)'/g)) visit(m);
});

test('every dream builds within budget and dresses each switchable group', () => {
  const build = [buildCity, buildHotel, buildCitadel, buildLimbo];
  for (const [c, det] of [[0, 2], [1, 0], [2, 1]]) buildLevels(c).forEach((L, i) => {
    const S = build[i](L, det, c), what = `level ${i} of ${c}`;
    let tris = 0;
    for (const m of [...S.chunks.map.values(), ...(S.backdrop || []), ...(S.fold?.tiles || []), ...(S.towers || []).map(t => t.mesh)]) if (m.n) tris += check(m, what);
    assert.ok(tris > 5000 && tris < 900000, `${what}: ${tris} triangles`);
    assert.deepEqual(S.dyn.map(d => d.g).sort((a, b) => a - b), L.groups.map(g => g.id), what);
    for (const d of S.dyn) for (const p of d.parts) { check(p.mesh, what); for (const t of [0, 0.3, 0.7, 1]) { const M = p.pose(t); if (M) assert.ok(M.every(Number.isFinite)); } }
    for (const l of [...S.lights, ...S.glows]) assert.ok(l.every(Number.isFinite), what);
  });
});

test('props and figures are sound in every pose', () => {
  assert.deepEqual(rgb('#f80'), [255, 136, 0]);
  const P = propMeshes();
  for (const [k, m] of Object.entries(P)) check(m, k);
  for (const L of buildLevels(0)) for (const o of L.objs) assert.ok(P[o.type], o.type);
  [chandelierMesh(1), wheelMesh(), ...[0, 1, 2, 3].map(floaterMesh)].forEach(m => check(m, 'scenery'));
  const looks = [...ROLES.map(r => LOOKS[r.id]), ...FOE_IDS.filter(k => k !== 'civ').map(k => LOOKS[k]), winterize(LOOKS.agent), winterize(LOOKS.brute), ...[0, 1, 2, 3, 4, 5].map(civLook)];
  for (const look of looks) {
    assert.ok(look);
    const def = buildFigure(look); check(def.mesh, 'figure');
    for (let i = 0; i < def.mesh.n; i++) assert.ok(def.mesh.u8[i * 24 + 23] < def.off.length);
    const f = new Figure(def, null);
    for (const st of ['move', 'strike', 'dash', 'hurt', 'cast', 'use', 'dead', 'wind', 'act', 'rec', 'stun', 'held', 'float'])
      for (const mode of ['melee', 'shoot', 'lunge', 'knives', 'rain']) {
        f.update(0.1, { x: 1, y: 2, z: 0, g: 1, face: -1, speed: 6, vy: 3, ground: mode !== 'rain', st, stT: 0.1, act: 2, role: 3, wind: 0.5, mode, combat: true, umbrella: true });
        assert.ok(f.bones.every(Number.isFinite), st);
      }
  }
});

test('sound effects and beds are finite, audible and unclipped', () => {
  for (const [k, make] of Object.entries({ ...SFX, ...BEDS })) {
    const b = make(); let peak = 0;
    for (const v of b) { if (!Number.isFinite(v)) assert.fail(k); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(peak <= 1.0001 && rms(b) > 0.005, `${k} peak ${peak} rms ${rms(b)}`);
  }
});

test('the score covers every level and mood', () => {
  for (const n of ['title', 'city', 'hotel', 'citadel', 'boss', 'escape', 'cue', 'limbo', 'won']) assert.ok(SONG_NAMES.includes(n), n);
  const r = renderSong('cue');
  assert.ok(Math.abs(r.base.length / SR - (4 * 240) / 100) < 0.01);
  assert.ok(rms(r.base) > 0.05 && r.base.every(v => Math.abs(v) <= 1));
});

test('every cue names a real effect', () => {
  const src = readFileSync(new URL('js/cues.js', dir), 'utf8') + readFileSync(new URL('js/main.js', dir), 'utf8');
  for (const [, n] of src.matchAll(/(?:add|sound\.play)\('(\w+)'/g)) assert.ok(SFX[n] || n === 'swing' || n === 'hit', n);
  const names = new Set();
  const A = buildLevels(0)[2].arena;
  for (const where of [{}, { lvl: 1, x: 45 }, { lvl: 2, x: 25 }, { lvl: 2, x: A.x0 + 4 }]) {
    const g = stage(new Game({ seed: 3, quick: true, opts: { god: true } }), where), p = new Pilot(), c = new Cues();
    for (let i = 0; i < 60 * 45 && !g.ended; i++) {
      g.update(1 / 60, p.input(g, 1 / 60));
      for (const q of c.frame(g, g.events.splice(0), 1 / 60)) { assert.ok(SFX[q.name], q.name); assert.ok(q.vol >= 0 && (q.rate ?? 1) > 0.3 && Math.abs(q.pan ?? 0) <= 1, q.name); names.add(q.name); }
    }
  }
  for (const n of ['swing0', 'hit2', 'fold', 'totem', 'whisper', 'roll', 'quake', 'shatter', 'boss', 'planted', 'riser', 'kickHit']) assert.ok(names.has(n), n);
});
