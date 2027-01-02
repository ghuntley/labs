// Surfaces, relief, light shafts and how their cost scales.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { sets } from '../../../games/the-matrix/acts/finale/index.js';
import { TEX } from '../../../games/the-matrix/acts/finale/view/tex.js';
import { SURFACE, TILE, surfaceOf, reliefOn, isDetail, fitTextures, texBudgetMB, dressOf } from '../../../games/the-matrix/acts/finale/view/surface.js';
import { isAtlas } from '../../../games/the-matrix/acts/finale/view/extra/index.js';
import { projectUV } from '../../../games/the-matrix/acts/finale/view/project.js';
import { beams, beamBudget } from '../../../games/the-matrix/acts/finale/view/beams.js';

const A = new URL('../../../games/the-matrix/assets/finale/', import.meta.url);
const KINDS = 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split(' ');
const glb = n => { const b = readFileSync(new URL(n, A)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const models = readdirSync(A).filter(f => f.endsWith('.glb')).map(f => [f, glb(f)]);
const tier = (detail, o = {}) => ({ detail, vol: detail ? 12 : 0, handheld: false, ...o });

test('the manifest matches the shipped maps and marks packed height', () => {
  const seen = {};
  for (const f of readdirSync(new URL('tex/', A)).sort()) {
    const [, n, s] = /^(.*)_(\w)\.webp$/.exec(f), lossless = readFileSync(new URL('tex/' + f, A)).subarray(12, 16).toString() === 'VP8L';
    (seen[n] ||= []).push(...(s === 'n' && lossless ? 'np' : s));
  }
  assert.deepEqual(Object.keys(TEX).sort(), Object.keys(seen).sort());
  for (const n in seen) assert.equal([...TEX[n]].sort().join(''), seen[n].sort().join(''), n);
});

test('every packed surface has a plausible depth and every surface a known kind', () => {
  for (const n in TEX) if (TEX[n].includes('p')) {
    const s = SURFACE[n]; assert.ok(s, `${n} has no surface entry`);
    assert.ok(s.depth >= 0.003 && s.depth <= 0.5, `${n} depth ${s.depth}`);
    assert.ok(TEX[n].includes('c') && TEX[n].includes('o'), n);
  }
  for (const [n, s] of Object.entries(SURFACE)) {
    assert.ok(TEX[n], `${n} is not shipped`); assert.ok(KINDS.includes(s.kind), n);
    if (s.depth) assert.ok(TEX[n].includes('p'), `${n} has depth but no packed height`);
  }
  for (const n of ['brick', 'block', 'tile', 'board', 'pave', 'cobble', 'rock', 'cavern', 'peel', 'corr', 'shutter', 'plate', 'hull']) assert.ok(TEX[n].includes('p'), n);
  for (const n of ['fac1', 'fac2', 'fac3', 'fac4']) assert.ok(TEX[n].includes('n'), n);
  for (const n in TILE) assert.ok(TEX[n].includes('n') && TEX[n].includes('o') && SURFACE[n], n);
});

test('packed maps stay marked on every tier while shallow relief is dropped on lower ones', () => {
  for (let d = 0; d <= 4; d++) for (const n in SURFACE) if (TEX[n].includes('p')) {
    const s = surfaceOf(n, {}, tier(d), true); assert.ok(s.pom && s.pom.depth > 0, n);
    assert.deepEqual(JSON.parse(JSON.stringify(s.pom)), s.pom);
  }
  const count = q => Object.keys(SURFACE).filter(n => TEX[n].includes('p') && surfaceOf(n, {}, q, true).march).length;
  for (let d = 1; d <= 4; d++) assert.ok(count(tier(d)) >= count(tier(d - 1)));
  assert.equal(count(tier(0)), 0);
  assert.ok(count(tier(2, { handheld: true })) <= count(tier(2)));
  assert.ok(reliefOn(0.018, tier(1)) && !reliefOn(0.004, tier(1)));
  const off = surfaceOf('brick', { relief: 0 }, tier(4), true); assert.ok(off.pom); assert.equal(off.march, false);
  assert.equal(surfaceOf('brick', { whole: 1 }, tier(4), true).pom.silhouette, false);
});

test('leaves, awnings and curtains scatter light', () => {
  for (const n of ['leaves', 'awning', 'dcanvas']) assert.ok(surfaceOf(n, {}, tier(2), false).finish.sss > 0, n);
  const curt = models.find(m => m[0] === 'tenement.glb')[1];
  assert.ok(curt.materials.some(m => m.extras?.tex === 'cloth' && m.extras.sss > 0));
  for (const d of Object.values(sets)) for (const k of ['imperfect', 'weather', 'wear']) assert.ok(d.env.finish?.[k] > 0, `${d.id} ${k}`);
});

test('models use shipped textures and keep flat colour to the far skyline and small trim', () => {
  for (const [f, J] of models) {
    for (const m of J.materials) if (m.name.startsWith('tx_')) assert.ok(TEX[m.extras.tex], `${f}: ${m.name}`);
    for (const mesh of J.meshes) for (const p of mesh.primitives) {
      const name = J.materials[p.material].name;
      if (name.startsWith('pal_')) assert.ok(/skyline|head_lo/.test(mesh.name) || name === 'pal_chrome', `${f}: ${mesh.name} ${name}`);
      if (name.startsWith('tx_')) assert.equal(p.attributes.TEXCOORD_0 === undefined, isDetail(J.materials[p.material].extras.tex), `${f}: ${name}`);
    }
  }
});

test('projected coordinates cover every triangle without smearing', () => {
  const g = new THREE.SphereGeometry(1, 16, 10); g.deleteAttribute('uv');
  const before = g.toNonIndexed().attributes.position.array.slice();
  projectUV(g, 0.5);
  const P = g.toNonIndexed().attributes.position.array, U = g.toNonIndexed().attributes.uv.array;
  assert.deepEqual(P, before);
  for (let t = 0; t < P.length / 9; t++) for (let e = 0; e < 3; e++) {
    const a = t * 3 + e, b = t * 3 + (e + 1) % 3;
    const len = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    assert.ok(Math.hypot(U[a * 2] - U[b * 2], U[a * 2 + 1] - U[b * 2 + 1]) <= len * 0.5 + 1e-4);
  }
  // grain follows the long side of a rail
  const rail = new THREE.BoxGeometry(4, 0.1, 0.1); rail.deleteAttribute('uv'); projectUV(rail, 1, true);
  const uv = rail.attributes.uv; let du = 0, dv = 0;
  for (let i = 0; i < uv.count; i++) { du = Math.max(du, Math.abs(uv.getX(i))); dv = Math.max(dv, Math.abs(uv.getY(i))); }
  assert.ok(dv > 1.9 && du < 0.1);
});

test('no legacy shading is left in the act', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(new URL(e.name + '/', d)) : e.name.endsWith('.js') ? [new URL(e.name, d)] : []));
  for (const f of walk(new URL('../../../games/the-matrix/acts/finale/', import.meta.url))) assert.doesNotMatch(readFileSync(f, 'utf8'), /Mesh(Lambert|Phong|Toon|Matcap)Material/, f.pathname);
});

test('light shafts keep to the tier budget and follow their stand-in', () => {
  assert.equal(beamBudget(tier(0)), 0);
  for (let d = 2; d <= 4; d++) assert.ok(beamBudget(tier(d)) > beamBudget(tier(d - 1)));
  assert.ok(beamBudget(tier(2, { handheld: true })) < beamBudget(tier(2)));
  const made = [], R = { stashSet() {}, q: tier(2), camera: new THREE.PerspectiveCamera(), addVolume(d) { const v = { d, intensity: d.intensity, enabled: true, remove() { v.gone = true; } }; made.push(v); return v; } };
  const root = new THREE.Group(), B = beams({ R, root, q: R.q });
  const all = Array.from({ length: 12 }, (_, i) => B.add({ pos: [0, 3, i * 5], target: [0, 0, i * 5], intensity: 0.5, rank: i ? 1 : 0 }));
  B.update(0.1);
  const lit = () => made.filter(v => v.enabled).length;
  assert.equal(lit(), beamBudget(R.q));
  assert.ok(all[0].object.parent === root && all[0].object.material && all[0].object.userData.L > 0);
  all[0].object.visible = false; B.update(0.1); assert.equal(all[0].v.enabled, false);
  all[0].object.visible = true; B.update(0.1); assert.equal(all[0].v.enabled, true);
  all[0].set(0.5); assert.equal(all[0].v.intensity, 0.25);
  R.camera.position.z = 55; B.update(0.1); assert.ok(all[11].v?.enabled && !all[2].v.enabled);
  B.dispose(); assert.ok(made.every(v => v.gone));
});

// Pixel size from a WebP header.
function webp(b) {
  const kind = b.subarray(12, 16).toString();
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
test('phones and the low tier hold each model\'s textures to a memory budget', () => {
  assert.equal(texBudgetMB(tier(2)), Infinity); assert.equal(texBudgetMB(tier(3)), Infinity);
  for (const [q, tc, td] of [[tier(2, { handheld: true }), 768, 512], [tier(1), 512, 512], [tier(1, { handheld: true }), 512, 512]]) for (const [f, J] of models) {
    const maps = [];
    for (const name of new Set(J.materials.map(m => m.extras?.tex).filter(Boolean))) for (const slot of TEX[name].replace('p', '')) {
      const [w, h] = webp(readFileSync(new URL(`tex/${name}_${slot}.webp`, A))), atlas = isAtlas(name);
      maps.push({ name, slot, size: Math.min(Math.max(w, h), (slot === 'n' || slot === 'o' ? td : tc) * (atlas ? 2 : 1)), aspect: Math.min(w, h) / Math.max(w, h) });
    }
    const size = fitTextures(maps, texBudgetMB(q)), mb = size.reduce((s, v, i) => s + v * v * maps[i].aspect * 16 / 3, 0) / 1e6;
    assert.ok(mb <= texBudgetMB(q), `${f} holds ${mb.toFixed(0)} MB`);
    maps.forEach((m, i) => { if (m.slot === 'c' && (m.name === 'decal' || m.name === 'signs')) assert.equal(size[i], m.size, 'lettering stays sharp'); });
  }
});

test('shared dressing is kept off staged action', () => {
  const dressed = ['fin-subway', 'fin-street', 'fin-tenement', 'hotel'];
  const boxes = d => [...(d.env.dress?.keepOut || []), ...Object.values(d.variants || {}).flatMap(v => v.env?.dress?.keepOut || [])].map(k => k.box || k);
  for (const id of dressed) {
    const d = sets[id]; assert.ok(boxes(d).length, id);
    assert.deepEqual(JSON.parse(JSON.stringify(d.env.dress)), d.env.dress);
    for (const b of boxes(d)) assert.ok(b.length === 6 && b.every(Number.isFinite) && b[0] < b[3] && b[1] < b[4] && b[2] < b[5], `${id} ${b}`);
  }
  const kept = (id, [x, y, z]) => boxes(sets[id]).some(b => x > b[0] && x < b[3] && y >= b[1] && y < b[4] && z > b[2] && z < b[5]);
  for (const [id, ...names] of [['fin-subway', 'mid', 'duel_neo', 'wall_a', 'wall_b', 'track', 'exit'], ['fin-street', 'suit', 'door', 'yard'], ['fin-tenement', 'hall', 'doors', 'kitchen', 'ledge', 'heap', 'alley1'], ['hotel', 'hall_mid', 'window', 'alley_mid', 'esc_mid']])
    for (const n of names) assert.ok(kept(id, sets[id].anchors[n] || sets[id].variants.escape.anchors[n]), `${id} ${n}`);
  assert.ok(kept('fin-street', [-40, 0.12, 11]), 'the run after the phone snatch');
  for (const n in TEX) { const k = dressOf(n)?.kind; if (k) assert.ok('asphalt paving carpet lino paper roof facade wood rock plastic glass'.split(' ').includes(k), n); }
});

test('every set view loads', async () => {
  for (const d of Object.values(sets)) assert.equal(typeof (await d.view()).build, 'function', d.id);
});
