// Scenery, figures, textures, quality tiers, sound and score.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { buildLevels } from '../../games/inception/js/levels.js';
import { buildCity } from '../../games/inception/js/gfx/city.js';
import { buildHotel, chandelierMesh, floaterMesh } from '../../games/inception/js/gfx/hotel.js';
import { buildCitadel, buildLimbo, wheelMesh } from '../../games/inception/js/gfx/citadel.js';
import { propMeshes } from '../../games/inception/js/gfx/props.js';
import { handProps, drawHeld } from '../../games/inception/js/gfx/held.js';
import { LIB, LOOKS, BODIES, lookFor, bodiesFor, setClips, bodyDef, Figure } from '../../games/inception/js/gfx/actors.js';
import { parsePack } from '../../games/inception/js/gfx/assets.js';
import { decodeKit } from '../../games/inception/js/gfx/kit.js';
import { NMAT, materialSet } from '../../games/inception/js/gfx/materials.js';
import { ENVS, KITS } from '../../games/inception/js/gfx/manifest.js';
import { QUALITY, TIERS, autoQuality, lowerTier, Governor } from '../../games/inception/js/gfx/quality.js';
import { rgb, MAT, Mesh } from '../../games/inception/js/gfx/mesh.js';
import { stamped } from './stamp.mjs';
import { loadPrefs } from '../../games/inception/js/ui.js';
import { SFX, BEDS, SR, SONG_NAMES, renderSong } from '../../games/inception/js/synth.js';
import { Cues } from '../../games/inception/js/cues.js';
import { Game } from '../../games/inception/js/game.js';
import { Pilot } from '../../games/inception/js/pilot.js';
import { stage } from '../../games/inception/js/trailer.js';
import { ROLES, FOE_IDS } from '../../games/inception/js/tuning.js';

const dir = new URL('../../games/inception/', import.meta.url);
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };
const asset = p => new URL('assets/' + p, dir);
const pack = p => { const b = inflateSync(readFileSync(asset(p))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const SETS = ['city', 'hotel', 'snow', 'limbo'];
for (const s of SETS) decodeKit(s, pack(`kit/${s}.bin`));
setClips(pack('anim.bin'));
const scan = (m, u = new Set()) => { if (m) for (let i = 0; i < m.n; i++) u.add(m.u8[i * 24 + 20]); return u; };

function check(m, what) {
  assert.ok(m.n > 0 && m.idx.length % 3 === 0, what);
  for (let i = 0; i < m.n; i++) {
    for (let k = 0; k < 3; k++) if (!Number.isFinite(m.f[i * 6 + k])) assert.fail(`${what} has a bad vertex`);
    if (m.u8[i * 24 + 20] >= NMAT) assert.fail(`${what} has a bad material`);
    if (m.uv && !(Number.isFinite(m.uv[i * 2]) && Number.isFinite(m.uv[i * 2 + 1]))) assert.fail(`${what} has a bad texture coordinate`);
  }
  for (const i of m.idx) if (!(i >= 0 && i < m.n)) assert.fail(`${what} has a bad index`);
  return m.idx.length / 3;
}

test('shipped files stay small and every import resolves', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  const size = list => list.reduce((n, f) => n + statSync(f).size, 0);
  assert.ok(size(files) < 18e6, 'whole game');
  assert.ok(size(files.filter(f => !f.pathname.includes('/assets/'))) < 1.5e6, 'code');
  for (const f of files) assert.doesNotMatch(f.pathname, /\.(mp4|webm|jpe?g|png|mov|exe|wasm)$/i);
  for (const f of files.filter(f => f.pathname.endsWith('.js')))
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
});

test('scripts, styles and assets carry fresh cache stamps', () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/inception/stamp.mjs`);
});

test('third-party assets are credited', () => {
  const c = readFileSync(asset('CREDITS.txt'), 'utf8');
  for (const s of ['Rocketbox', 'Quaternius', 'mocap.cs.cmu.edu', 'Poly Haven', 'ambientCG', 'Open Government']) assert.ok(c.includes(s), s);
  assert.match(readFileSync(asset('MIT-rocketbox.txt'), 'utf8'), /Copyright \(c\) 2020 Microsoft/);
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

test('every dream builds within budget, dresses each switchable group and finds its textures', () => {
  const build = [buildCity, buildHotel, buildCitadel, buildLimbo];
  const shared = new Set([MAT.plain]);
  for (const m of [...Object.values(propMeshes()), ...Object.values(handProps())]) scan(m, shared);
  const used = new Set();
  for (const [c, det] of [[0, 2], [1, 0], [2, 1], [1, 2], [2, 2]]) buildLevels(c).forEach((L, i) => {
    Mesh.flat = det < 2;
    const S = build[i](L, det, c), what = `level ${i} of ${c} at ${det}`;
    Mesh.flat = false;
    const extra = i === 1 ? [chandelierMesh(1), ...[0, 1, 2, 3].map(floaterMesh)] : i === 2 ? [wheelMesh()] : S.extraMeshes || [];
    const meshes = [...new Set([...S.chunks.map.values(), ...(S.backdrop || []), ...(S.fold?.tiles || []), ...(S.towers || []).map(t => t.mesh), S.tower?.mesh, ...extra].filter(Boolean))];
    let tris = 0; const u = new Set(shared);
    for (const m of meshes) if (m.n) { tris += check(m, what); scan(m, u); }
    assert.ok(tris > 5000 && tris < 600000, `${what}: ${tris} triangles`);
    assert.deepEqual(S.dyn.map(d => d.g).sort((a, b) => a - b), L.groups.map(g => g.id), what);
    for (const d of S.dyn) for (const p of d.parts) { check(p.mesh, what); scan(p.mesh, u); for (const t of [0, 0.3, 0.7, 1]) { const M = p.pose(t); if (M) assert.ok(M.every(Number.isFinite)); } }
    for (const l of [...S.lights, ...S.glows, ...(S.blobs || []), ...(S.cones || []), ...(S.washes || [])]) assert.ok(l.every(Number.isFinite), what);
    for (const q of S.movers || []) for (const t of [0, 1.5, 9]) { const M = q.pose(t); if (M) assert.ok(M.every(Number.isFinite)); }
    for (const q of [...(S.traffic || []), ...(S.crowd || [])]) assert.ok(q.x1 > q.x0 && Number.isFinite(q.y + q.z), what);
    const set = materialSet(SETS[i], u);
    assert.ok(set.layers.length <= 20, `${what}: ${set.layers.length} texture layers`);
    for (const l of set.layers) { used.add(l); assert.ok(existsSync(asset(`mat/${l}.webp`)) && existsSync(asset(`mat/${l}_n.webp`)), `${what} needs ${l}`); }
    assert.ok(ENVS[S.env.env], what);
    if (S.floorAt) for (let x = L.bounds.x0; x < L.bounds.x1; x += 7) { const y = S.floorAt(x, 0); assert.ok(y === null || Number.isFinite(y)); }
  });
  for (const f of readdirSync(asset('mat/'))) assert.ok(used.has(f.replace(/(_n)?\.webp$/, '')), `${f} is never used`);
});

test('light probes and atlases are complete', () => {
  for (const [n, E] of Object.entries(ENVS)) {
    assert.equal(E.sh.flat().length, 27);
    assert.ok(existsSync(asset(`env/${n}_e.webp`)));
    if (E.sr) assert.ok(existsSync(asset(`env/${n}_s.webp`)));
    if (E.vr) assert.ok(existsSync(asset(`env/${n}_v.webp`)));
    if (E.pr) assert.ok(existsSync(asset(`env/${n}_p.webp`)));
  }
  for (const n of SETS) {
    const K = decodeKit(n, pack(`kit/${n}.bin`));
    assert.ok(existsSync(asset(`kit/${n}.webp`)) && existsSync(asset(`kit/${n}_n.webp`)));
    assert.deepEqual(Object.keys(K.models).sort(), Object.keys(KITS[n].models).sort());
    for (const [k, M] of Object.entries(K.models)) { assert.ok(M.idx.length > 0); for (const i of M.idx) if (i >= M.n) assert.fail(k); }
  }
});

test('props and figures are sound in every pose', () => {
  assert.deepEqual(rgb('#f80'), [255, 136, 0]);
  const P = propMeshes(), H = handProps();
  for (const [k, m] of Object.entries({ ...P, ...H })) check(m, k);
  for (const L of buildLevels(0)) for (const o of L.objs) assert.ok(P[o.type], o.type);
  [chandelierMesh(1), wheelMesh(), ...[0, 1, 2, 3].map(floaterMesh)].forEach(m => check(m, 'scenery'));
  const defs = {};
  for (const b of BODIES) {
    const pk = pack(`cast/${b}.bin`), m = pk.meta, v = pk.u8(m.v), idx = pk.u16(m.i);
    assert.ok(existsSync(asset(`cast/${b}.webp`)) && existsSync(asset(`cast/${b}_n.webp`)), b);
    assert.equal(m.r.reduce((a, c) => a + c, 0), idx.length, b);
    assert.ok(m.r[2] < m.r[0], 'the distant figure is cheaper');
    for (const i of idx) if (i >= m.n) assert.fail(b);
    for (let i = 0; i < m.n; i++) for (let k = 0; k < 4; k++) if (v[i * 24 + 20 + k] && v[i * 24 + 16 + k] >= 26) assert.fail(`${b} joint`);
    defs[b] = bodyDef(b, pk);
  }
  for (let l = 0; l < 4; l++) for (const b of bodiesFor(l)) assert.ok(defs[b]);
  const keys = [...ROLES.map(r => r.id), ...FOE_IDS.filter(k => k !== 'civ')];
  for (const k of keys) assert.ok(LOOKS[k], k);
  const looks = [...keys, ...keys.map(k => 'w:' + k), ...[0, 1, 2, 3, 4, 5].flatMap(i => ['civ' + i, 'in:' + i])].map(lookFor);
  for (const [n, c] of Object.entries(LIB.clips)) { assert.ok(c.n >= 2 && c.d > 0, n); if (c.h !== undefined) assert.ok(c.h > 0 && c.h < c.d, n); }
  const R = { draw(m, M) { assert.ok(m && M.every(Number.isFinite)); } };
  looks.forEach((look, j) => {
    for (const n of [...look.moves, look.guard, look.walk, look.idle].filter(Boolean)) assert.ok(LIB.clips[n], n);
    const f = new Figure(defs[look.body], look);
    for (const st of ['move', 'strike', 'dash', 'hurt', 'cast', 'use', 'dead', 'wind', 'act', 'rec', 'stun', 'held', 'float', 'sit'])
      for (const mode of j % 4 ? ['melee', 'shoot'] : ['melee', 'shoot', 'lunge', 'knives', 'rain']) {
        for (const t of [0.05, 0.45]) f.update(0.1, { x: 1, y: 2, z: 0, g: 1, face: -1, speed: 6, vy: 3, ground: mode !== 'rain', st, stT: t, act: 2, role: j % 4, wind: 0.5, mode, combat: true, umbrella: true, stunFor: 3, aimUp: 0.4 });
        assert.ok(f.bones.every(Number.isFinite), st);
        assert.ok(f.joint('head').every(Number.isFinite));
        if (look.prop) drawHeld(R, H, f, {});
      }
  });
});

test('a standing figure keeps its feet on the floor and its head up', () => {
  const look = lookFor('extractor'), f = new Figure(bodyDef('vale', pack('cast/vale.bin')), look);
  for (let i = 0; i < 30; i++) f.update(1 / 60, { x: 10, y: 0.85, z: 0, g: 0, face: 1, speed: 0, vy: 0, ground: true, st: 'move' });
  const head = f.joint('head'), foot = f.joint('ftL');
  assert.ok(head[1] > 1.4 && head[1] < 1.9, `head ${head[1]}`);
  assert.ok(foot[1] > -0.05 && foot[1] < 0.25, `foot ${foot[1]}`);
  // on a wall the body stands out from it
  for (let i = 0; i < 90; i++) f.update(1 / 60, { x: 10, y: 5, z: 0, g: 1, face: 1, speed: 0, vy: 0, ground: true, st: 'move' });
  assert.ok(Math.abs(f.joint('head')[0] - 10) > 0.5 && Math.abs(f.joint('head')[1] - 5) < 0.5);
});

test('quality tiers rise in cost and phones start low', () => {
  for (let i = 1; i < TIERS.length; i++) { const a = QUALITY[TIERS[i - 1]], b = QUALITY[TIERS[i]]; assert.ok(b.maxPx > a.maxPx && b.lights > a.lights && b.shadow >= a.shadow && b.tex >= a.tex); }
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true }), 'low');
  assert.equal(autoQuality({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }), 'min');
  assert.equal(autoQuality({ gpu: 'ANGLE (NVIDIA GeForce RTX 3070)', cores: 12 }), 'high');
  assert.equal(autoQuality({ gpu: 'ANGLE (Intel(R) UHD Graphics 620)', cores: 8 }), 'medium');
  assert.equal(autoQuality({ gpu: 'NVIDIA', cores: 8, cap: 'medium' }), 'medium');
  assert.equal(lowerTier('high'), 'medium'); assert.equal(lowerTier('low'), 'low'); assert.equal(lowerTier('low', true), 'min'); assert.equal(lowerTier('min', true), 'min');
  assert.equal(loadPrefs({ quality: 'ultra' }).quality, 'ultra');
  assert.equal(loadPrefs({ quality: 'bogus' }).quality, 'auto');
  const g = new Governor(), seen = new Set();
  for (let i = 0; i < 2000 && !seen.has('lower'); i++) seen.add(g.sample(1 / 15));
  assert.ok(seen.has('resize') && seen.has('lower') && g.dyn === 0.6);
  const ok = new Governor(); for (let i = 0; i < 1200; i++) assert.equal(ok.sample(1 / 60), null);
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
