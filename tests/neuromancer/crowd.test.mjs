// The people in the background.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';
import { Crowd, LIFE } from '../../games/neuromancer/js/gfx/crowd.js';
import { StreetLife, seats } from '../../games/neuromancer/js/gfx/streetlife.js';
import { takeStands } from '../../games/neuromancer/js/gfx/world/parts.js';
import { decodeGeo, decodeLight } from '../../games/neuromancer/js/gfx/world/codec.js';
import { parsePack } from '../../games/neuromancer/js/gfx/assets.js';
import { makeNoise, LITE } from '../../games/neuromancer/js/gfx/materials.js';
import { QUALITY } from '../../games/neuromancer/js/gfx/quality.js';
import { LAYOUTS, blocked, free } from '../../games/neuromancer/core/layouts.js';
import { T } from '../../games/neuromancer/core/tuning.js';
import { rng } from '../../games/neuromancer/core/util.js';

const root = new URL('../../games/neuromancer/', import.meta.url);
const pack = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
globalThis.fetch = async url => new Response(readFileSync(fileURLToPath(String(url).split('?')[0])));
globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} });
makeNoise();

const sets = readdirSync(new URL('assets/world/set/', root)).filter(f => f.endsWith('.lit.bin') && !f.startsWith('t_')).map(f => {
  const [id, v = ''] = f.slice(0, -8).split('-'), m = pack(`world/set/${f}`).meta.meta; return { id, v, m };
}).filter(s => s.m.crowd > 0);
const make = (s, k = 1) => { const L = LAYOUTS[s.id], st = L.marks.start; return new Crowd({ id: s.id, v: s.v, L, n: Crowd.size(s.id, s.v, s.m.crowd, k), fixed: s.m.crowdAt || [], more: s.m.crowdMore, panic: s.m.panic, umbrellas: s.m.umbrellas, focus: { x: st[0], z: st[1] } }); };

test('every busy place is peopled on every tier, clear of walls and story marks', () => {
  assert.ok(sets.length >= 10);
  for (const s of sets) for (const q of ['min', 'high']) {
    const C = make(s, QUALITY[q].crowd), L = LAYOUTS[s.id];
    assert.ok(C.list.length > 0, `${s.id}:${s.v} ${q}`);
    for (const c of C.list) {
      if (c.fixed) continue;
      if (!c.walk) { assert.ok(free(L, c.x, c.z, 0.2), `${s.id} bystander in the way`); for (const m of Object.values(L.marks)) assert.ok(Math.hypot(m[0] - c.x, m[1] - c.z) > 1, `${s.id} bystander on a mark`); }
    }
  }
});

test('crowds move sensibly and stay near the player', () => {
  for (const s of sets) {
    const C = make(s, 0.8), L = LAYOUTS[s.id], A = L.areas[0], p = { x: L.marks.start[0], z: L.marks.start[1] };
    C.gather(p.x, p.z, -1);
    let stuck = 0, n = 0;
    for (let i = 0; i < 600; i++) {
      if (L.street) p.z = Math.max(A[1] + 2, p.z - 2 / 20);
      C.update(1 / 20, { p, others: [p], excite: 0.5, fight: i > 400 && i < 500 });
      if (i % 20) continue;
      for (const c of C.list) { assert.ok(Number.isFinite(c.x + c.z + c.yaw + c.speed + c.look)); if (!c.fixed && c.z > A[1] && c.z < A[3]) { n++; if (blocked(L, c.x, c.z, 0)) stuck++; } }
    }
    assert.ok(stuck <= n * 0.01, `${s.id}:${s.v} ${stuck}/${n} inside obstacles`);
    if (L.street && C.list.length > 15) assert.ok(C.list.filter(c => Math.abs(c.z - p.z) < T.crowdSpanM).length > C.list.length * 0.7);
  }
});

test('groups take turns talking and spectators rise for a finish', () => {
  const C = make(sets.find(s => s.id === 'bazaar'));
  const g = C.groups[0]; assert.ok(g); const was = g.who; C.turn(g); assert.notEqual(g.who, was); assert.equal(g.m.filter(c => c.talk).length, 1);
  const D = make(sets.find(s => s.id === 'dome')), cheering = () => D.list.filter(c => c.clip).length;
  for (let i = 0; i < 300; i++) D.update(1 / 30, { excite: 0 });
  const calm = cheering(); D.roar(); for (let i = 0; i < 60; i++) D.update(1 / 30, { excite: 1 });
  assert.ok(cheering() > calm + 5);
  assert.ok(LIFE.dome);
});

test('painted spectators give way to rows of seats', () => {
  const gp = pack('world/set/dome.bin'), lp = pack('world/set/dome.lit.bin'), g = decodeGeo(gp, gp.meta.vl);
  const cut = takeStands(g, Object.keys(gp.meta.tex), g.I, decodeLight(lp, lp.meta.vl));
  assert.ok(cut.strips.length > 100 && cut.rest.length < g.I.length);
  const S = seats(cut.strips, 1, rng(1)); assert.ok(S.length > 300 && S.length < 2000);
  for (const s of S) { const r = Math.hypot(s.x, s.z); assert.ok(r > 16 && Math.sin(s.yaw) * -s.x + Math.cos(s.yaw) * -s.z > 0, 'faces the ring'); }
});

test('the crowd is drawn only where the camera looks', async () => {
  LITE.on = false;
  const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 500); cam.position.set(0, 2, 12); cam.lookAt(0, 1.5, 0); cam.updateMatrixWorld();
  const v = { R: { q: QUALITY.medium, cam, r: { getRenderTarget: () => null, getClearColor: c => c, getClearAlpha: () => 1, setRenderTarget() {}, setClearColor() {}, clear() {}, render() {} } }, mode: 'play', g: { p: { x: 0, z: 10, yaw: Math.PI }, actors: new Map(), mode: 'play' }, stage: { s: {} }, t: 0, frame: 0, shade() {}, fx: { shadow() {} } };
  const K = { id: 'ninsei', v: '', L: LAYOUTS.ninsei, crowd: 24, umbrellas: true, group: new THREE.Group(), W: { meta: {} }, floorAt: () => 0 };
  const life = await new StreetLife(v, K).build(() => true); life.enter(v.g.p);
  for (let i = 0; i < 30; i++) { v.frame++; life.update(1 / 30); }
  const seen = life.list.filter(c => c.f.root.visible).length; assert.ok(seen > 5);
  assert.ok(life.list.some(c => c.umb));
  cam.lookAt(0, 1.5, 30); cam.updateMatrixWorld(); life.update(1 / 30);
  assert.ok(life.list.filter(c => c.f.root.visible).length < seen);
  life.dispose(); assert.equal(K.group.children.length, 0);
  const K2 = { ...K, id: 'dome', L: LAYOUTS.dome, crowd: 0, W: { meta: {}, u: {}, stands: [{ a: [17, -2], b: [17, 2], y: 0.5, n: [-1, 0], e: [3, 3, 3] }] } };
  const l2 = await new StreetLife(v, K2).build(() => true); l2.roar(); l2.update(0.1); assert.ok(l2.stands.userData.count > 3); l2.dispose();
});

test('the cheapest tier carries umbrellas only', async () => {
  LITE.on = true;
  const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 500); cam.position.set(0, 2, 12); cam.lookAt(0, 1.5, 0);
  const v = { R: { q: QUALITY.min, cam }, mode: 'menu', stage: { s: {} }, t: 0, frame: 0, shade() {}, fx: { shadow() {} } };
  const K = { id: 'ninsei', v: '', L: LAYOUTS.ninsei, crowd: 24, umbrellas: true, group: new THREE.Group(), W: { meta: {} }, floorAt: () => 0 };
  const life = await new StreetLife(v, K).build(() => true); life.update(1 / 30);
  assert.ok(life.list.length && life.list.every(c => !c.bag)); life.dispose(); LITE.on = false;
});
