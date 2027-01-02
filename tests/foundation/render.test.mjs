// The pure parts of the renderer: relief shells, landing-site plans, materials and quality tiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { prepare, unpack, hullShell, roundShell, SHELL_W, FREE, HULL, ROUND } from '../../games/foundation/core/relief.js';
import { describe, siteKey, changed, terrain, plan, LAND, FOOT } from '../../games/foundation/core/site.js';
import { atYear } from '../../games/foundation/core/sim.js';
import { SECTORS, BY_ID } from '../../games/foundation/core/galaxy.js';
import { T } from '../../games/foundation/core/tuning.js';
import { loadBook } from '../../games/foundation/core/story.js';
import { stageFor } from '../../games/foundation/core/chronicle.js';
import SOURCE from '../../games/foundation/core/book.js';
import { QUALITY } from '../../games/foundation/js/gfx/core.js';
import { BIOMES, skyLook, layersFor } from '../../games/foundation/js/gfx/looks.js';
import { SKIES } from '../../games/foundation/js/gfx/skies.js';
import { MEAN, DECAL, Materials, definesFor } from '../../games/foundation/js/gfx/pbr.js';
import { CLASSES } from '../../games/foundation/js/gfx/ships.js';
import { SiteView } from '../../games/foundation/js/gfx/site.js';
import { PLATES } from '../../games/foundation/js/gfx/plate.js';
import { unpackFigures, figure } from '../../games/foundation/js/gfx/figures.js';
import { PIECES } from '../../games/foundation/core/pieces.js';

const asset = f => new URL(`../../games/foundation/assets/${f}`, import.meta.url);
const pack = n => unpack(inflateRawSync(readFileSync(asset(n + '.bin'))));
const W = SHELL_W * 4;
const shellAt = (R, i) => R.shells.subarray(i * W, i * W + W);
const book = loadBook(SOURCE);
const stages = book.chapters.flatMap(c => c.beats.map(b => ({ part: c.part, st: stageFor(c, b) })));

// A flat-shaded box.
function box(sx, sy, sz) {
  const pos = [], nrm = [], idx = [], h = [sx / 2, sy / 2, sz / 2];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, o = pos.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * h[a]; p[u] = i * h[u]; p[v] = j * h[v]; n[a] = s; pos.push(...p); nrm.push(...n); }
    idx.push(...(s > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  }
  return { pos, nrm, idx };
}
// A capped cylinder or frustum about y, smooth on its side.
function frustum(r0, r1, H, n = 24) {
  const pos = [], nrm = [], idx = [], k = (r0 - r1) / H, l = Math.hypot(1, k);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * r0, 0, s * r0, c * r1, H, s * r1); nrm.push(c / l, k / l, s / l, c / l, k / l, s / l); }
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const [y, r, s] of [[0, r0, -1], [H, r1, 1]]) {
    const o = pos.length / 3; pos.push(0, y, 0); nrm.push(0, s, 0);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nrm.push(0, s, 0); }
    for (let i = 0; i < n; i++) { const a = o + 1 + i, b = o + 1 + (i + 1) % n; idx.push(...(s > 0 ? [o, b, a] : [o, a, b])); }
  }
  return { pos, nrm, idx };
}

test('a box becomes one six-plane hull shared by all its faces', () => {
  const R = prepare(box(2, 1, 4), { depth: 0.05 });
  assert.equal(R.stats.hull, 1); assert.equal(R.idx.length, 36);
  const sh = shellAt(R, 1); assert.equal(sh[24], HULL); assert.equal(sh[26], 6); assert.ok(Math.abs(sh[25] - 0.05) < 1e-6);
  for (let i = 0; i < R.info.length; i += 4) assert.equal(R.info[i], 1);
  const d = [0, 1, 2, 3, 4, 5].map(i => +sh[i * 4 + 3].toFixed(3)).sort();
  assert.deepEqual(d, [0.5, 0.5, 1, 1, 2, 2]);
});

test('relief never cuts through a thin part', () => {
  const R = prepare(box(4, 0.1, 4), { depth: 0.5 });
  assert.ok(shellAt(R, 1)[25] < 0.05);
  assert.equal(prepare(box(4, 0.01, 4), { depth: 0.5, least: 0.01 }).stats.hull, 0);
  assert.equal(prepare(box(1, 1, 1), { depth: 0 }).shells.length, W);
});

test('cylinders and cones become capped round shells', () => {
  for (const [r0, r1] of [[1, 1], [1, 0.5]]) {
    const R = prepare(frustum(r0, r1, 3), { depth: 0.05 });
    assert.equal(R.stats.round, 1);
    const sh = shellAt(R, 1);
    assert.equal(sh[24], ROUND); assert.ok(Math.abs(sh[3] - 3) < 1e-3); assert.ok(Math.abs(sh[5] - 1) < 1e-3);
    assert.ok(Math.abs(sh[7] - r0) < 0.02 && Math.abs(sh[11] - r1) < 0.02); assert.deepEqual([sh[12], sh[13]], [1, 1]);
  }
});

test('shell records pack as the shader reads them', () => {
  const h = hullShell([{ n: [0, 1, 0], d: 2 }], 0.1, 0.5);
  assert.deepEqual([...h.subarray(0, 4)], [0, 1, 0, 2]); assert.equal(h[7], 1e5); assert.deepEqual([...h.subarray(24, 28)].map(v => +v.toFixed(2)), [HULL, 0.1, 1, 0.5]);
  const r = roundShell([1, 2, 3], [0, 1, 0], 4, 5, 6, 0.2, 2);
  assert.deepEqual([...r.subarray(0, 8)], [1, 2, 3, 4, 0, 1, 0, 5]); assert.equal(r[11], 6); assert.deepEqual([r[12], r[13]], [0, 1]);
});

test('open curved sheets carry curvature for silhouette clipping', () => {
  const m = frustum(1, 1, 2); m.idx = m.idx.slice(0, 24 * 6);
  const R = prepare(m, { depth: 0.05, mode: () => 'free' });
  assert.ok(R.stats.free > 0); assert.equal(shellAt(R, 1)[24], FREE);
  assert.ok(Math.max(...R.curv) > 0.5 && Math.max(...R.curv) < 1.5);
});

test('every ship and a sample of the kit prepare into sound relief', () => {
  const kit = pack('port');
  const list = [...Object.keys(CLASSES).map(k => pack(k).models[k]), ...['crate', 'barrel', 'terminal', 'rock_a', 'obelisk'].map(k => kit.models[k])];
  for (const m of list) {
    const R = prepare(m, { depth: 0.04, least: 0.01 }), n = R.pos.length / 3, ns = R.shells.length / W;
    assert.ok(R.stats.hull + R.stats.round + R.stats.free > 0, m.name);
    assert.ok(R.idx.length >= m.idx.length * 0.98, m.name);
    for (const k of ['pos', 'nrm', 'tan', 'uv', 'curv', 'info', 'shells']) assert.ok(R[k].every(Number.isFinite), `${m.name}.${k}`);
    assert.ok(R.idx.every(i => i < n));
    for (let i = 0; i < n; i++) assert.ok(R.info[i * 4] < ns);
  }
});

test('a plan is repeatable and uses only pieces of the kit', () => {
  const kit = pack('port'), used = new Set(['strut']);
  const sims = [atYear(0), atYear(160), atYear(420)];
  const ds = sims.flatMap(s => SECTORS.filter((_, i) => i < 24 || i % 30 === 0).map(w => describe(s, w.i)));
  ds.push(...stages.filter(x => x.st.site).map(x => x.st.site), { realm: 'outsider', fort: 1, dev: 1, tech: 1 }, { realm: 'state', tech: 0.2, dev: 0.8, ruin: 0.6, unrest: 0.8, faith: 0.5, trade: 1 });
  assert.deepEqual(plan(ds[3]).items, plan(ds[3]).items);
  for (const d of ds) {
    const P = plan(d, 0.6);
    assert.ok(P.items.some(i => i.tag === 'hall'));
    for (const i of P.items) { assert.ok(kit.models[i.k], i.k); used.add(i.k); assert.ok([i.x, i.y, i.z, i.r, i.s].every(Number.isFinite) && i.s > 0, i.k); }
    for (const s of P.ships) assert.ok(CLASSES[s.k], s.k);
    for (const c of P.decals) assert.ok(c.c in DECAL, c.c);
    // the opening view is never walled off
    for (const i of P.items) if (FOOT[i.k] > 5 && i.tag !== 'far') assert.ok(Math.hypot(i.x - P.side * 12.6, i.z - 28) > 8, `${i.k} blocks the view`);
  }
  assert.deepEqual(Object.keys(kit.models).filter(k => !used.has(k)), []);
});

test('the surface follows the state of its sector', () => {
  const n = (P, ...ks) => P.items.filter(i => ks.includes(i.k)).length;
  const base = { kind: 'terra', seed: 5, realm: 'kingdom', dev: 0.6, tech: 0.7, trade: 0.8 };
  const calm = plan(base), goods = ['crate', 'crate_long', 'crate_small', 'barrel', 'container', 'canister', 'pallet'];
  assert.ok(n(plan({ ...base, ruin: 0.7 }), 'ruin', 'rubble') > n(calm, 'ruin', 'rubble'));
  assert.ok(n(plan({ ...base, fort: 1 }), 'rampart', 'bastion') > n(calm, 'rampart', 'bastion'));
  assert.ok(n(plan({ ...base, dev: 1 }), 'hab', 'block') > n(plan({ ...base, dev: 0.2 }), 'hab', 'block'));
  const cut = plan({ ...base, embargo: true, trade: 0 });
  assert.ok(n(cut, ...goods) < n(calm, ...goods)); assert.equal(n(cut, 'stall', 'kiosk'), 0); assert.equal(cut.ships.length, 1);
  assert.ok(n(plan({ ...base, faith: 0.8 }), 'pylon') > 0);
  assert.equal(plan({ ...base, realm: 'found' }).emblem, 'foundation');
  assert.ok(plan(base, 0.25).items.length < plan(base, 1).items.length * 0.6, 'lower tiers carry less clutter');
  const s = atYear(60), i = BY_ID.anacreon, a = describe(s, i);
  assert.equal(a.realm, 'kingdom'); assert.equal(siteKey(a), siteKey(describe(s, i)));
  s.dev[i] += 0.001; assert.ok(!changed(a, describe(s, i)));
  s.embargo[s.own[i]] = s.year + 10; assert.ok(changed(a, describe(s, i)));
});

test('terrain is level under the port and rises beyond it', () => {
  for (const k in LAND) {
    const L = terrain(k, 3);
    assert.equal(L.height(0, 0), 0); assert.equal(L.height(40, -50), 0);
    const far = [0, 1, 2, 3, 4, 5].map(a => L.height(Math.cos(a) * 1800, Math.sin(a) * 1800));
    assert.ok(far.every(Number.isFinite)); assert.equal(far.some(h => h > 10), k !== 'city');
  }
});

test('every material, sky and plate the renderer asks for exists', () => {
  const view = new SiteView({ w: 1280, h: 720, q: QUALITY.high }), kit = pack('port');
  for (const k in LAND) {
    const B = BIOMES[k]; assert.ok(B, k);
    const names = layersFor(B), lib = { names, layer: Object.fromEntries(names.map((n, i) => [n, i])) };
    for (const n of names) { assert.ok(MEAN[n], n); for (const c of 'cnm') assert.ok(existsSync(asset(`pbr/${n}_${c}.webp`)), n); }
    for (const sky of B.skies) assert.ok(SKIES[skyLook(sky).sky], sky);
    for (const realm of ['empire', 'found', 'kingdom', 'outsider']) {
      const { M, slot } = view.materials(lib, plan({ kind: k, realm }, 0.1), B, skyLook(B.skies[0]));
      assert.ok(M.t.n < M.t.max && M.t.data.every(Number.isFinite));
      for (const d of M.defs) if (d.tex) assert.ok(d.tex in lib.layer, `${k} lacks ${d.tex}`);
      for (const s of kit.slots) { assert.ok(s in M.ids || s + '0' in M.ids, s); assert.ok(M.defs[slot(s, '')]); }
    }
  }
  for (const s of [...Object.keys(SKIES), 'space']) assert.ok(existsSync(asset(`pbr/env_${s}.webp`)), s);
  for (const f of ['wear', 'decals']) assert.ok(existsSync(asset(`pbr/${f}.webp`)));
  const shown = new Set(stages.map(x => x.st.plate));
  for (const p of PLATES) assert.ok(shown.has(p), `${p} is never shown`);
  const M = new Materials({ names: ['hull'], layer: { hull: 0 } }, 2); M.add('a', {}); M.add('b', {}); assert.equal(M.add('c', {}), 1);
});

test('each part of the Chronicle goes down to the surface', () => {
  for (let p = 1; p <= 5; p++) assert.ok(stages.some(x => x.part === p && x.st.site), `part ${p}`);
  for (const { st } of stages) if (st.site) { assert.ok(LAND[st.site.kind]); assert.ok(st.key.startsWith('site:')); assert.ok(st.site.sky && skyLook(st.site.sky)); }
});

test('quality tiers scale every cost down for phones', () => {
  const tiers = ['min', 'low', 'medium', 'high', 'ultra'].map(k => QUALITY[k]);
  for (const k of ['pom', 'self', 'relief', 'tex', 'aniso', 'shadow', 'pcf', 'lights', 'decals', 'ao', 'contact', 'vol', 'dof', 'clutter', 'ground', 'bloom']) {
    for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i][k] >= tiers[i - 1][k], k);
    assert.ok(tiers[0][k] < tiers[3][k], k);
  }
  for (const k of ['pom', 'self', 'shadow', 'ao', 'contact', 'vol', 'dof', 'bloom']) assert.ok(QUALITY.medium[k] > 0, k);
  assert.ok(definesFor({ q: QUALITY.min, hdr: true }).POM > 0);
  assert.equal(definesFor({ q: QUALITY.low, hdr: false }).LDR, 1);
});

test('the landing camera keeps its bounds and settles in time', () => {
  const v = new SiteView({ w: 1280, h: 720, ph: 720, q: QUALITY.low });
  v.cur = { P: plan({ flip: 1 }, 0.1), anim: [], ships: [], lights: [], base: [] }; v.light = { u: { uTime: { value: 0 } }, setLights() {}, sync() {} }; v.t0 = 0; v.arrive();
  const run = s => { for (let i = 0; i < Math.round(s * 60); i++) v.update(1 / 60); };
  run(T.siteDropSec / 2); assert.ok(Math.abs(v.drop - 0.5) < 0.02); run(T.siteDropSec); assert.equal(v.drop, 0);
  v.orbit(-1e5, 1e5); v.zoom(1e-3);
  assert.equal(v.goal.pitch, T.sitePitchMax); assert.equal(v.goal.dist, T.siteMinDist); assert.ok(Math.abs(v.goal.yaw - (0.42 + T.siteYawRange)) < 1e-9);
  v.zoom(1e6); assert.equal(v.goal.dist, T.siteMaxDist);
  Object.assign(v.view, v.goal); v.home(); for (let i = 0; i < 10; i++) v.update(0.1 / T.camSmoothK); const left = (v.view.dist - v.goal.dist) / (T.siteMaxDist - v.goal.dist);
  assert.ok(Math.abs(left - Math.exp(-1)) < 0.02);
  v.fling(600, 0); run(3); assert.equal(v.spin, null);
  assert.ok(v.cam.position.y >= 1.2);
});

test('the close sets have every model, material and figure they use', () => {
  const src = readFileSync(new URL('../../games/foundation/js/gfx/diorama.js', import.meta.url), 'utf8'), props = pack('props');
  const names = re => [...src.matchAll(re)].map(m => m[1]);
  const used = names(/(?:this\.(?:put|many|geo)|kit\.get)\('(\w+)'/g); assert.ok(used.length > 10);
  for (const n of used) assert.ok(props.models[n], n);
  for (const n of Object.keys(props.models)) assert.ok(used.includes(n), `${n} is never used`);
  const mats = new Set(names(/M\.add\('(\w+)'/g));
  for (const m of Object.values(props.models)) for (const s of new Set(m.slot)) assert.ok(mats.has(props.slots[s]), `${m.name}: ${props.slots[s]}`);
  for (const n of names(/tex: '(\w+)'/g)) assert.ok(MEAN[n], n);
  for (const n of names(/sky: '(\w+)'/g)) assert.ok(SKIES[n], n);
  for (const n of names(/D\.add\('(\w+)'/g)) assert.ok(n in DECAL, n);
  for (const P of Object.values(PIECES)) if (P.stage?.dio) assert.match(src, new RegExp(`\\n  ${P.stage.dio}\\(C\\)`));
  const R = prepare(props.models.transmuter, { depth: 0.01, least: 0.004 }); assert.ok(R.stats.hull + R.stats.round > 10 && R.pos.every(Number.isFinite));

  for (const f of ['figures_c.webp', 'figures_n.webp']) assert.ok(existsSync(asset(f)), f);
  const raw = inflateRawSync(readFileSync(asset('figures.bin'))), figs = unpackFigures(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  for (const n of names(/(?:cast|this\.person)\('(\w+)'/g)) assert.ok(figs[n], n);
  for (const [n, F] of Object.entries(figs)) {
    assert.ok(F.idx.every(i => i < F.n) && F.uv.every(v => v >= 0 && v <= 1), n);
    for (const k of F.keys) {
      let top = -1, low = 9; for (let i = 1; i < k.pos.length; i += 3) { top = Math.max(top, k.pos[i]); low = Math.min(low, k.pos[i]); }
      assert.ok(top > 1.5 && top < 2.4 && Math.abs(low) < 0.15, `${n} stands ${low}..${top}`);
    }
  }
  assert.ok(figs.parma.attr.some((v, i) => i % 4 === 0 && v === 5), 'the hand carries its mark');
  const f = figure(figs.parma, null), [a, b] = [1, 2].map(k => figs.parma.keys[k].marks.hand);
  f.pose(1.5); assert.ok(Math.abs(f.mark('hand').y - (a[1] + b[1]) / 2) < 1e-6);
  f.pose(99); assert.ok(Math.abs(f.mark('hand').x - figs.parma.keys.at(-1).marks.hand[0]) < 1e-6);
});
