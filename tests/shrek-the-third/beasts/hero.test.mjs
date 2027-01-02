// Baked hero models driven by the shared animation runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import { CAST, CLIPS, FACES, BODY_FX } from '../../../games/shrek-the-third/core/vocab.js';
import { SOCKETS } from '../../../games/shrek-the-third/core/rig.js';
import { LOCO } from '../../../games/shrek-the-third/beasts/rt/clips.js';
import { EXPR } from '../../../games/shrek-the-third/beasts/rt/face.js';
import { LOOKS, SKELS } from '../../../games/shrek-the-third/beasts/hero/looks.js';
import { FIT } from '../../../games/shrek-the-third/beasts/hero/fit.js';
import { heroLooks, hasHero } from '../../../games/shrek-the-third/beasts/hero/index.js';
import { TUNE as HT } from '../../../games/shrek-the-third/beasts/hero/tuning.js';
import { buildModel } from '../../../games/shrek-the-third/beasts/build/index.js';
import { spawn, play, finite, dirOf, sockAt, makeHeroCast } from './harness.mjs';

const G = new URL('../../../games/shrek-the-third/', import.meta.url);
// Drafts are characters still being built; the game never shows them.
const looks = heroLooks().filter(k => !LOOKS[k].draft), ids = [...new Set(looks.map(k => k.split(':')[0]))];
const first = id => looks.find(k => k.startsWith(id + ':'));
const K = await makeHeroCast(3);
await K.preload(looks);
const still = o => ({ still: true, ...o });
const bonesOk = f => f.hero.body.skeleton.bones.every(b => Number.isFinite(b.position.x + b.position.y + b.position.z + b.quaternion.x + b.quaternion.y + b.quaternion.z + b.quaternion.w));
const shape = (f, k) => f.hero.body.face.out[k] || 0;

test('every hero look is fitted, complete and within budget', () => {
  assert.ok(looks.length > 0);
  assert.deepEqual(Object.keys(LOOKS).filter(k => !FIT[k]), [], 'run tests/shrek-the-third/beasts/hero/fit.mjs');
  for (const k of looks) {
    const [id, c] = k.split(':'); assert.ok(CAST[id]?.[3].includes(c), k);
    assert.deepEqual(CAST[id][3].filter(x => !hasHero(id, x)), [], `${id} would switch styles between costumes`);
    for (const p of LOOKS[k].parts) assert.ok(existsSync(new URL(`assets/${CAST[id][4]}/${p.split('/')[0]}.glb`, G)), p);
    assert.ok(SKELS[LOOKS[k].b].length > 20);
  }
  let bytes = 0;
  for (const d of ['beasts', 'people']) {
    const dir = new URL(`assets/${d}/`, G); for (const f of readdirSync(dir)) bytes += statSync(new URL(f, dir)).size;
    assert.match(readFileSync(new URL('CREDITS.md', dir), 'utf8'), /Shrek 2/);
  }
  assert.ok(bytes < 36e6, `${(bytes / 1e6).toFixed(1)} MB of cast assets`);
});

test('hero looks load with meshes, sockets and three levels of detail', () => {
  for (const k of looks) {
    const s = spawn(K, k); s.step(0.1);
    assert.ok(s.f.hero?.body.loaded, k); assert.ok(finite(s.f) && bonesOk(s.f), k);
    for (const n of SOCKETS) assert.ok(s.f.model.sockets[n] && s.f.socket(n).isObject3D, `${k} ${n}`);
    const H = CAST[k.split(':')[0]][1];
    assert.ok(Math.abs(s.f.height - H) < 1e-6);
    const t = [0, 1, 2].map(l => { s.f.setLod(l); s.step(); return s.f.stats().tris; });
    assert.ok(t[0] > 5000 && t[0] < 60000, `${k}: ${t[0]} triangles`); assert.ok(t[1] < t[0] * 0.8 && t[2] < t[1], `${k}: ${t}`);
    // feet on the ground, head near the nominal height
    const box = new THREE.Box3(); for (const m of s.f.hero.body.meshes) if (!m.userData.fur && !m.userData.piece) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); }
    assert.ok(Math.abs(box.min.y) < H * 0.06, `${k}: feet at ${box.min.y}`); assert.ok(box.max.y > H * 0.85 && box.max.y < H * 1.35, `${k}: top at ${box.max.y}`);
    s.f.dispose();
  }
});

test('eyes and sockets stay near the staged positions', () => {
  for (const id of ids) {
    const k = first(id), [c] = k.split(':').slice(1), H = CAST[id][1], old = buildModel(id, c, { detail: 0.5 }), F = FIT[k];
    const lim = H * (CAST[id][2] === 'quad' ? 0.12 : 0.06);
    assert.ok(Math.abs(F.info.eyeY - old.info.eyeY) < lim, `${k}: eyes moved from ${old.info.eyeY} to ${F.info.eyeY}`);
    for (const n of ['seat', 'carry', 'head', 'mouth']) assert.ok(Math.hypot(...F.sockets[n][1].map((v, i) => v - old.sockets[n].p[i])) < lim * 1.6, `${k}: ${n} socket moved`);
  }
});

for (const id of ids) test(`${id} plays every clip on the hero body`, () => {
  const s = spawn(K, first(id)); s.f.setLod(1); s.step(0.1);
  const lim = Math.max(s.f.height, s.f.extent) * 2.5;
  for (const [n, m] of Object.entries(CLIPS)) {
    if (m.loop) { s.a.base = n; s.a.speed = LOCO[n] ? 2 : 0; s.step(0.2, 0.1); }
    else { s.a.base = 'idle'; s.a.speed = 0; play(s.a, n, { hold: true }); s.step(m.dur, Math.max(m.dur / 4, 0.05)); }
    assert.ok(finite(s.f) && bonesOk(s.f), `${n} produced NaN`);
    assert.ok(s.at('hips').length() < lim, `${n} threw the body away`);
    s.a.act = null;
  }
  s.f.dispose();
});

test('the hero skeleton follows the solver', () => {
  for (const id of ids) {
    const s = spawn(K, first(id), { speed: 2 }); s.step(0.4);
    for (const n of ['head', 'handR', 'footL', 'frontFootL', 'chest']) if (s.f.bones[n]) assert.ok(s.at(n).distanceTo(s.f.S.wp[s.f.S.i(n)]) < 1e-4, `${id} ${n}`);
    s.f.dispose();
  }
});

test('faces, visemes and effects reach the hero body', () => {
  for (const id of ids) {
    const s = spawn(K, first(id)); s.step(0.1); const F = s.f.hero.body.face;
    for (const n of [...FACES, ...Object.keys(EXPR)]) { assert.ok(F.recipe(n), n); s.a.face = n; s.step(0.1, 0.05); }
    s.a.face = 'smile'; s.step(0.6); assert.ok(shape(s.f, 'smileL') > 0.4, id);
    s.a.face = 'sleep'; s.step(0.8); assert.ok(shape(s.f, 'blinkL') > 0.9, id);
    s.a.face = 'neutral'; s.step(0.6);
    s.a.speaking = { t: 0.5, dur: 3, emo: 'neutral', int: 0.6, text: 'aaaa', viseme: 'A' }; s.a.talk = 1; s.step(0.4); assert.ok(shape(s.f, 'jawOpen') > 0.3, `${id} jaw`);
    s.a.speaking.viseme = 'O'; s.step(0.4); assert.ok(shape(s.f, 'funnel') > 0.3, `${id} funnel`);
    s.a.speaking.viseme = 'M'; s.a.talk = 0; s.step(0.4); assert.ok(shape(s.f, 'jawOpen') < 0.2, `${id} closed`);
    s.a.speaking = null;
    const U = s.f.hero.body.U;
    for (const fx of BODY_FX) { s.a.fx = { [fx]: 1 }; s.step(0.2, 0.1); assert.ok(finite(s.f), fx); }
    s.a.fx = { mud: 1, glow: 1 }; s.step(1); assert.ok(U.uFxB.value.y > 0.9 && U.uFxA.value.x > 0.9);
    assert.ok(s.f.hero.body.meshes.some(m => 'CAST_FX' in m.material.defines));
    s.a.fx = { poof: 1 }; s.step(0.5); assert.equal(s.f.mesh.visible, false); s.a.fx = {}; s.step(0.6); assert.equal(s.f.mesh.visible, true);
    s.f.dispose();
  }
});

test('seats, grips, carries and hand IK', () => {
  for (const id of ids.filter(i => CAST[i][2] !== 'quad')) {
    const H = CAST[id][1]; let s = spawn(K, first(id), { base: 'sit', data: still({ seat: H * 0.3 }) }); s.step(0.4);
    assert.ok(Math.abs(s.at('hips').y - H * 0.36) < H * 0.08, `${id} sits at ${s.at('hips').y}`); s.f.dispose();
    s = spawn(K, first(id), { held: { handR: 'mug' } }); s.step(0.6); assert.ok(dirOf(s.f).y > 0.95, `${id} mug`);
    s.a.held = { handR: 'sword' }; s.a.base = 'fight_idle'; s.step(0.6);
    const act = play(s.a, 'slash'); while (act.t < act.hits[0] - 1e-6) s.step(0.01, 0.01); assert.ok(dirOf(s.f).z > 0.7, `${id} slash`); s.f.dispose();
    s = spawn(K, first(id)); const sh = s.f.S.rest[s.f.S.i('upperArmR')], A = s.f.info.armLen, tgt = new THREE.Vector3(sh.x, sh.y - A * 0.3, sh.z + A * 0.7);
    s.a.ik = { handR: tgt.toArray() }; s.step(0.4); assert.ok(s.at('handR').distanceTo(tgt) < A * 0.08, `${id} ik`); s.f.dispose();
  }
  if (ids.includes('shrek')) {
    const g = { actors: new Map() }, V = { figs: new Map() };
    const add = (id, o) => { const s = spawn(K, id, { ...o, ctx: { g, V } }); g.actors.set(s.a.id, s.a); V.figs.set(s.a, { fig: s.f }); return s; };
    const host = add('shrek', {}), load = add('baby', { base: 'carried', mode: 'fixed', pos: [0, 1.2, 0.8], mount: { on: host.a, off: [0, 1.2, 0.8], socket: null, yaw: 0 } });
    for (let i = 0; i < 30; i++) { host.step(); load.step(); }
    assert.ok(host.at('handR').z > 0.4); assert.ok(load.f.root.position.distanceTo(sockAt(host.f, 'carry')) < 0.3);
  }
});

test('lower tiers and busy scenes use coarser meshes', async () => {
  const k = looks[0];
  for (const [q, min] of [[0, 2], [1, 1]]) {
    const L = await makeHeroCast(q); await L.preload([k]); const s = spawn(L, k); s.f.setLod(-1); s.step(); assert.ok(s.f.curLod >= min); s.f.dispose();
  }
  const s = spawn(K, k); s.f.setLod(-1); s.step(); assert.equal(s.f.curLod, 0);
  s.ctx.V = { figs: new Map(Array.from({ length: HT.busyLod + 1 }, (_, i) => [i, {}])) }; s.step(); assert.equal(s.f.curLod, 1); s.f.dispose();
});

test('a missed preload animates at once and fills in; a failed one falls back', async () => {
  const k = looks[0], L = await makeHeroCast(1);
  const s = spawn(L, k); s.step(0.1); assert.ok(s.f.hero && !s.f.hero.body.loaded && finite(s.f));
  const o = new THREE.Group(); s.f.attach('handR', o);
  await L.ready(); assert.ok(s.f.hero.body.loaded && s.f.stats().tris > 0); s.step(); assert.ok(finite(s.f));
  // trim keeps what is alive and what the last chapter used
  L.trim(); L.trim(); assert.equal(L.beasts.sys.heroes.lib.size, 1);
  s.f.dispose(); L.trim(); assert.equal(L.beasts.sys.heroes.lib.size, 1); L.trim(); assert.equal(L.beasts.sys.heroes.lib.size, 0);
  const warn = console.warn; console.warn = () => {};
  try {
    const B = await makeHeroCast(0, { fail: p => p.endsWith('.glb') });
    const b = spawn(B, k); const item = new THREE.Group(); b.f.attach('handR', item); b.step(); await B.ready(); await new Promise(r => setTimeout(r, 0));
    assert.ok(!b.f.hero && b.f.mesh?.isSkinnedMesh, 'generated fallback'); assert.equal(item.parent, b.f.socket('handR')); b.step(); assert.ok(finite(b.f));
    await B.preload([k]);
  } finally { console.warn = warn; }
});

test('motion hooks run on hero figures and their edits reach the bones', async () => {
  const { HOOKS } = await import('../../../games/shrek-the-third/app/hooks.js');
  const seen = new Set();
  for (const h of ['mount', 'unmount', 'teleport', 'clip', 'loco', 'pose', 'solve', 'face', 'post']) HOOKS[h] = (f, x) => { seen.add(h); if (h === 'face') assert.ok('lips' in x && 'line' in x); if (h === 'post') { const i = f.S.i('head'); f.S.p[i].y += 0.1; f.S.fkAll(); } };
  try {
    const s = spawn(K, first(ids[0]), { speed: 2 }); s.step(0.3); s.f.teleport();
    assert.ok(s.at('head').distanceTo(s.f.S.wp[s.f.S.i('head')]) < 1e-4); s.f.dispose();
    for (const h of ['mount', 'unmount', 'teleport', 'clip', 'loco', 'pose', 'solve', 'face', 'post']) assert.ok(seen.has(h), h);
  } finally { for (const h in HOOKS) delete HOOKS[h]; }
});

test('the body proxy follows the posed surface of hero and generated figures', async () => {
  const { makeCast } = await import('./harness.mjs'); const O = await makeCast(0);
  for (const [C, id] of [...ids.map(i => [K, first(i)]), [O, 'shrek'], [O, 'donkey'], [O, 'charming']]) {
    const s = spawn(C, id, { speed: 1.5 }); s.step(0.4); const B = s.f.body.update(), H = s.f.height;
    for (const n of ['hips', 'chest', 'head']) {
      const p = B.part(n); assert.ok(p && p.r > H * 0.02 && p.r < H * 0.4, `${id} ${n} radius ${p?.r}`);
      const mid = p.a.clone().lerp(p.b, 0.5); assert.ok(B.dist(n, mid) < 0, `${id} ${n} inside`);
      assert.ok(B.push(mid, 0.01) && B.nearest(mid).d > -0.01, `${id} ${n} push`);
    }
    assert.ok(B.nearest(new THREE.Vector3(H * 3, 1, 0)).d > H);
    assert.ok(B.toLocal(B.toWorld(new THREE.Vector3(0.1, 0.5, 0.2))).distanceTo(new THREE.Vector3(0.1, 0.5, 0.2)) < 1e-6);
    s.f.dispose();
  }
});

test('close-up faces carry skin maps, strand brows and lids the eyes follow', () => {
  const compile = m => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(sh); return sh; };
  for (const id of ids) {
    const s = spawn(K, first(id)); s.step(0.1); const B = s.f.hero.body;
    const skin = B.meshes.find(m => 'CAST_SKIN' in m.material.defines), soft = B.meshes.find(m => 'CAST_SOFT' in m.material.defines);
    assert.ok(skin, `${id} has no skin material`); assert.ok(soft && soft.geometry.attributes.aCol && soft.material.transparent && !soft.castShadow, `${id} has no strand brows`);
    for (const m of [...B.meshes, ...B.eyes.map(e => e.mesh)]) {
      const f = compile(m.material).fragmentShader;
      assert.match(f, /#define RE_Direct RE_Direct_(Cast|Eye)/); assert.ok(!f.includes('#include <lights_fragment_begin>'));
      // effects must land before the light is summed
      const post = f.lastIndexOf('uFxC.x'), sum = f.indexOf('vec3 totalDiffuse'); assert.ok(post > 0 && post < sum, `${m.name}: late effects`);
    }
    const E = B.def.eyes; assert.equal(E.lids.up.length, 9); assert.ok(E.lids.up[4] > E.lids.lo[4]);
    const u = B.eyes[0].mesh.material.userData.cast; assert.ok(u.uLid.value.x < 0.3);
    s.a.face = 'sleep'; s.step(1); assert.ok(u.uLid.value.x > 0.9, 'lid shadow follows the blink');
    s.f.dispose();
  }
});

test('groomed hair grows real strands in close-up on high tiers only', async () => {
  const k = heroLooks().find(k => LOOKS[k].parts.some(p => p.endsWith('_guides')));
  if (!k) return;
  globalThis.S3_HERO_PREVIEW = true;
  try {
    await K.preload([k]); const s = spawn(K, k); s.step(0.1); const B = s.f.hero.body;
    const cards = B.meshes.find(m => m.userData.piece === 'strands'); assert.ok(cards && cards.geometry.attributes.aTan, 'strand cards');
    assert.ok(cards.userData.ranges[1][1] < cards.userData.ranges[0][1], 'cards thin out with distance');
    const fm = B.fibres[0]; assert.ok(fm?.visible && !fm.castShadow);
    const P = fm.geometry.attributes.position.array; assert.ok(P.every(Number.isFinite));
    fm.geometry.computeBoundingBox(); cards.geometry.computeBoundingBox();
    assert.ok(cards.geometry.boundingBox.clone().expandByScalar(0.08).containsBox(fm.geometry.boundingBox), 'strands stay on the groom');
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; fm.material.onBeforeCompile(sh);
    assert.match(sh.vertexShader, /#include <project_vertex>\n[\s\S]*vFibre =/);
    const all = fm.geometry.drawRange.count; assert.ok(all > 0 && s.f.stats().fur === all / 3);
    s.f.setLod(-1); s.ctx.dist = s.f.height * (HT.fibres.near + HT.fibres.far) / 2 * 1.15; s.step(); assert.ok(fm.geometry.drawRange.count < all);
    s.ctx.dist = s.f.height * HT.fibres.far * 1.2; s.step(); assert.equal(fm.visible, false);
    s.f.dispose();
    const L = await makeHeroCast(2); await L.preload([k]); const l = spawn(L, k); l.step(); assert.equal(l.f.hero.body.fibres.length, 0); l.f.dispose();
  } finally { delete globalThis.S3_HERO_PREVIEW; }
});
