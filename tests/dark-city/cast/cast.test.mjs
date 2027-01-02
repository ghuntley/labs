// node --test tests/dark-city/cast/cast.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import { CAST, POSES, ACTS, GAITS, MOODS as MOOD_IDS, HELD } from '../../../games/dark-city/js/core/vocab.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';
import { createCast, TUNE } from '../../../games/dark-city/js/cast/index.js';
import { lensScale } from '../../../games/dark-city/js/cast/figure.js';
import { MOODS, CARRIAGE } from '../../../games/dark-city/js/perform/moods.js';
import { GRIPS, IMPLIED } from '../../../games/dark-city/js/perform/held.js';

globalThis.fetch = async (u) => { const p = fileURLToPath(String(u).split('?')[0]); return existsSync(p) ? new Response(readFileSync(p)) : new Response('', { status: 404 }); };
const A = new URL('../../../games/dark-city/assets/cast/', import.meta.url);
const kit = JSON.parse(readFileSync(new URL('kit.json', A)));
const R = { THREE, q: tier('min'), capture: true, settings: { shake: 1, flash: 1, motion: 1 }, camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene() };
const cast = await createCast(R, { props: false });
const run = (f, s, secs = 1) => { for (let i = 0; i < secs * 30; i++) f.update(1 / 30, s); return f; };
const make = async (id, s = {}, o = {}) => { const f = await cast.create(id, { state: s, ...o }); R.scene.add(f.root); return run(f, s, 0.5); };
const finite = (f, what) => { for (const b of f.bones) assert.ok(b.quaternion.toArray().every(Number.isFinite) && b.position.toArray().every(Number.isFinite), `${what}: ${b.name}`); };

test('every character in the vocabulary is built, with all its parts', () => {
  for (const id of Object.keys(CAST)) assert.ok(cast.has(id), `no ${id}`);
  for (const [id, c] of Object.entries(kit.cast)) {
    const face = kit.faces[c.face]; assert.ok(face, id);
    for (const [w] of c.wear) assert.equal(kit.wear[w]?.fr, face.fr, `${id}: ${w}`);
    if (c.hair) assert.ok(kit.hair[c.hair[0]] && c.hair[0][0] === face.fr, `${id}: ${c.hair[0]}`);
  }
  const need = (p) => assert.ok(existsSync(new URL(p, A)), p);
  for (const f of Object.keys(kit.faces)) for (const x of ['.bin', '.webp', '_n.webp']) need(`f/${f}${x}`);
  for (const w of Object.keys(kit.wear)) for (const x of ['.bin', '.webp', '_n.webp']) need(`g/${w}${x}`);
  for (const [h, t] of Object.entries(kit.hair)) { need(`h/${h}.bin`); need(`h/${t}.webp`); }
  need('CREDITS.md');
});

test('assets stay within 40 MB', () => {
  const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(A) < 40e6, `${(size(A) / 1e6).toFixed(1)} MB`);
});

test('every pose, act, gait, mood and held thing is known', async () => {
  for (const id of ['john', 'emma']) {
    const f = await make(id);
    for (const p of POSES) { assert.ok(f.clip(p), p); run(f, { pose: p }, 0.2); finite(f, p); }
    for (const a of ACTS) { assert.ok(f.duration(a) > 0, a); f.act(a, { hold: false }); run(f, {}, 0.3); finite(f, a); f.stop(); }
    for (const g of GAITS) { assert.ok(f.clip(g, 'gait')?.speed > 0, g); run(f, { gait: g, speed: 1.5 }, 0.3); finite(f, g); }
    f.dispose();
  }
  for (const m of MOOD_IDS) { assert.ok(MOODS[m], m); for (const k in MOODS[m]) assert.ok(kit.shapes.includes(k) || CARRIAGE.includes(k), `${m}: ${k}`); }
  for (const h of [...HELD, ...Object.values(IMPLIED)]) assert.ok(GRIPS[h], h);
});

test('everyone can be made', async () => {
  for (const id of cast.ids()) { const f = await cast.create(id); f.update(1 / 30, { speed: 1 }); finite(f, id); assert.ok(f.bone('head').y > f.height * 0.7, id); f.dispose(); }
  const x = await cast.create('nobody_at_all'); assert.ok(x.root); x.dispose();
  cast.trim();
});

test('sitters meet a 0.45 m seat and the lying lie along Z', async () => {
  for (const id of ['john', 'emma', 'schreber', 'bumstead']) {
    const f = await make(id, { pose: 'sit' }); const h = f.bone('hips');
    assert.ok(h.y > 0.45 && h.y < 0.68, `${id} hips at ${h.y}`); f.dispose();
  }
  const f = await make('john', { pose: 'lie' }); const h = f.bone('head'), ft = f.bone('footL');
  assert.ok(h.y < 0.4 && h.z < -0.4 && ft.z > 0.4, 'lies head to -Z'); f.dispose();
});

test('acts hold only when asked', async () => {
  const f = await make('wall');
  const d = f.act('knockdown', { hold: true }); run(f, {}, d + 1);
  assert.ok(f.bone('head').y < 0.6, 'stays down');
  run(f, { pose: 'idle2' }, 2); assert.ok(f.bone('head').y > 1.2, 'rises for the next pose');
  f.act('knockdown', { hold: false }); run(f, { pose: 'idle2' }, d + 1.5);
  assert.ok(f.bone('head').y > 1.2, 'recovers');
  f.act('knockdown', { hold: true }); run(f, { pose: 'lie' }, d + 1.5);
  assert.ok(f.bone('head').y < 0.6 && !f.acting, 'flows into lying');
  f.dispose();
});

test('fade, gaze and speech', async () => {
  const f = await make('stray', { fade: 0.45 });
  assert.ok(f.ghost && f.cloth.material.transparent && f.U.uCFx.value.w === 1);
  run(f, { fade: 1 }, 0.1); assert.equal(f.body.visible, false);
  run(f, {}, 0.1); assert.ok(f.body.visible && !f.cloth.material.transparent);
  const me = await make('john', { fade: 0.5 }, { hero: true }); assert.equal(me.U.uCFx.value.w, 0); me.dispose();
  run(f, { look: [3, 1.6, 3] }, 1.5); assert.ok(f.lookYaw > 0.5);
  run(f, { lips: { open: 1, round: 0, wide: 0, stress: 0 } }, 0.5); assert.ok(f.wOut[f.kit.S.aa] > 0.4);
  f.dispose();
});

test('held things and those a pose implies', async () => {
  const f = await make('john');
  run(f, { overlay: 'holdPhone' }, 1); assert.equal(f.slots.implied?.id, 'phone');
  const p = f.slots.implied.pivot.getWorldPosition(new THREE.Vector3()); assert.ok(p.distanceTo(f.bone('head')) < 0.2);
  f.hold('suitcase'); run(f, { overlay: 'holdPhone' }, 0.2); assert.ok(!f.slots.implied && f.slots.handR);
  for (const h of HELD) { f.hold(h); for (const pose of [null, 'read', 'sweep', 'sit', 'aim', 'playAccordion']) { run(f, { pose }, 0.4); finite(f, h); assert.ok(Number.isFinite(f.slots.handR.pivot.position.x), h); } }
  f.hold(null); assert.equal(Object.keys(f.slots).length, 0); f.dispose();
});

test('crowds walk and fall asleep', async () => {
  const c = await cast.crowd(6, { area: [-5, -5, 5, 5], seed: 2, still: 0 }); R.scene.add(c.root);
  assert.equal(c.figures.length, 4);
  const at = c.figures.map((f) => f.root.position.clone());
  for (let i = 0; i < 60; i++) c.update(1 / 30, {});
  assert.ok(c.figures.some((f, i) => f.root.position.distanceTo(at[i]) > 0.3));
  for (let i = 0; i < 90; i++) c.update(1 / 30, { frozen: true });
  assert.ok(c.figures.every((f) => f.state.asleep && /^sleep/.test(f.curName)));
  c.dispose();
});

test('bodies carried keep their pose on the move, and pairs close in to embrace', async () => {
  const f = await make('man', { pose: 'carried' }); run(f, { pose: 'carried', speed: 1.2 }, 0.5);
  assert.equal(f.curName, 'carried');
  run(f, { pose: 'carried', asleep: true, speed: 1.2 }, 0.5); assert.equal(f.curName, 'carried', 'asleep too');
  run(f, { pose: 'carryBody', speed: 1.2, gait: 'carry' }, 1); assert.ok(f.moveW > 0.9 && f.gaitNow === 'carry', 'the carrier walks');
  assert.ok(f.bone('handL').z > 0.25 && f.bone('handL').y > 1, 'arms stay up'); f.dispose();
  const a = await make('john'), b = await make('emma');
  b.root.position.z = 0.6; b.root.rotation.y = Math.PI;
  for (let i = 0; i < 45; i++) { a.update(1 / 30, { pose: 'embrace' }); b.update(1 / 30, { pose: 'embrace' }); }
  assert.ok(a.bone('hips').distanceTo(b.bone('hips')) < 0.5);
  run(a, {}, 1); assert.ok(Math.abs(a.bone('hips').z) < 0.08);
  a.dispose(); b.dispose();
});

test('writers get a notebook and accordion players stand or sit as staged', async () => {
  const f = await make('walenski', { pose: 'write' });
  assert.equal(f.slots.pad?.id, 'pad'); run(f, {}, 0.5); assert.equal(Object.keys(f.slots).length, 0);
  f.hold('accordion');
  run(f, { pose: 'playAccordion' }, 1); assert.equal(f.curName, 'playAccordion');
  for (const s of [{ pose: 'sitDrive' }, { pose: 'sit', overlay: 'playAccordion' }, { pose: 'sitTalk', overlay: 'playAccordion' }]) { run(f, s, 1); assert.equal(f.curName, 'sitAccordion'); assert.equal(f.overW, 0); finite(f, s.pose); }
  run(f, { pose: 'sit' }, 1); assert.equal(f.curName, 'sit');
  f.dispose();
});

test('a knife held close behind a hostage comes to their throat', async () => {
  const e = await make('emma', { pose: 'hostage' }), h = await make('hand');
  h.root.position.set(0.2, 0, -0.55); h.hold('knife');
  const both = (s) => { for (let i = 0; i < 45; i++) { e.update(1 / 30, { pose: 'hostage' }); h.update(1 / 30, s); } };
  both({ pose: 'talk' }); finite(h, 'captor');
  assert.ok(h.bone('handR').distanceTo(e.bone('neck')) < 0.4, 'blade at the throat');
  assert.ok(h.bone('handL').distanceTo(e.bone('upperArmL')) < 0.2, 'hand on the shoulder');
  both({ pose: 'command' }); assert.ok(!h.captive && h.bone('hips').distanceTo(h.root.position.clone().setY(h.bone('hips').y)) < 0.15, 'lets go');
  e.dispose(); h.dispose();
});

test('riders fit their car and keep hold of the oars', async () => {
  const host = new THREE.Group(); R.scene.add(host);
  const thing = (kind, size, seats) => { const g = new THREE.Group(), car = new THREE.Group(); g.userData.dynamic = true; Object.assign(car.userData, { kind, size, seats }); g.add(car); host.add(g); return car; };
  const seat = async (id, pose, at, yaw = 0) => { const f = await cast.create(id); host.add(f.root); f.root.position.set(...at); f.root.rotation.y = yaw; f.teleport(); return run(f, { pose }, 1); };
  thing('police', [1.9, 1.66, 4.95], [[0.4, 0.56, 0.1], [-0.4, 0.56, 0.1]]);
  const d = await seat('bumstead', 'sitDrive', [0.4, 0.08, 0.1]);
  assert.equal(d.ride?.kind, 'police'); finite(d, 'driver');
  assert.ok(d.bone('footL').y > 0.3, 'feet above the floor');
  assert.ok(d.bone('handL').distanceTo(new THREE.Vector3(0.4, 1.0, 0.52)) < 0.3, 'hands on the wheel');
  const boat = thing('boat', [1.45, 0.8, 3.9], [[0, 0.4, 0.1]]); boat.parent.position.x = 20;
  boat.userData.parts = {};
  for (const sd of [1, -1]) { const o = new THREE.Group(); o.position.set(sd * 0.72, 0.7, -0.25); o.userData.part = { kind: 'oar', side: sd }; boat.add(o); boat.userData.parts['oar' + sd] = o; }
  const r = await seat('bumstead', 'row', [20, -0.1, 0.1], Math.PI);
  assert.equal(r.ride?.oars?.length, 2); finite(r, 'rower');
  for (const o of r.ride.oars) { const g = o.o.localToWorld(o.grip.clone()); assert.ok(Math.min(r.bone('handL').distanceTo(g), r.bone('handR').distanceTo(g)) < 0.08); }
  const away = await seat('john', 'sit', [10, 0, 0]); assert.equal(away.ride, null);
  for (const f of [d, r, away]) f.dispose();
  host.removeFromParent();
});

test('on low only a few figures are drawn in full, and hair keeps its coarser mesh under a hat', async () => {
  const c = await cast.crowd(1, { kind: 'woman', area: [0, 0, 1, 1] });
  const hg = c.figures[0].hair.geometry; assert.ok(hg.userData.lod[1] > 0 && hg.drawRange.start === hg.userData.lod[0]); c.dispose();
  R.camera.position.set(0, 1.6, 0); R.camera.updateMatrixWorld();
  const F = []; for (let i = 0; i < 5; i++) { const f = await cast.create('man'); R.scene.add(f.root); f.root.position.set(i - 2, 0, -3 - i); F.push(f); }
  const inner = F[0].cast, was = { thrifty: inner.thrifty, lodBudget: inner.lodBudget, lodK: inner.lodK };
  Object.assign(inner, { thrifty: true, lodBudget: 2, lodK: 0.55 });
  const tick = (st = {}) => { for (let k = 0; k < 3; k++) F.forEach((f, i) => f.update(1 / 30, st[i] || {})); return F.map((f) => f.lod).join(''); };
  assert.equal(tick(), '00111');
  assert.equal(tick({ 3: { talk: 1 } })[3], '0', 'whoever speaks is drawn in full');
  F[4].root.position.z = -40; tick(); assert.equal(F[4].lod, 1); assert.equal(F[4].casting, false);
  for (const f of F) f.dispose();
  Object.assign(inner, was); R.camera.position.set(0, 0, 0); R.camera.updateMatrixWorld();
});

test('every viseme and one-sided shape moves the face', async () => {
  const f = await make('john'), S = f.kit.S, P = f.headGeo.attributes.position.array, base = f.asset.face.pos;
  const moved = (o) => { const w = new Float32Array(f.kit.shapes.length); for (const k in o) { assert.ok(S[k] != null, k); w[S[k]] = o[k]; } f.showFace(w); let m = 0, x = 0, n = 0; for (let i = 0; i < P.length; i += 3) { const d = Math.hypot(P[i] - base[i], P[i + 1] - base[i + 1], P[i + 2] - base[i + 2]); if (d > m) m = d; x += base[i] * d; n += d; } return { m, x: x / (n || 1) }; };
  for (const v of ['PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U']) assert.ok(moved({ [v]: 1 }).m > 0.002, v);
  for (const n of ['blink', 'aa', 'oh', 'oo', 'ee', 'ff', 'jaw', 'smileL', 'smileR', 'frown', 'press', 'stretch', 'sneer', 'sneerL', 'browDown', 'browIn', 'browUpL', 'browUpR', 'wide', 'squint', 'lookDown', 'lookUp']) assert.ok(moved({ [n]: 1 }).m > 0.001, n);
  for (const n of ['blink', 'frown', 'browDown', 'squint', 'cheek', 'lipUp']) { assert.ok(moved({ [n + 'L']: 1 }).x > 0.005, n); assert.ok(moved({ [n + 'R']: 1 }).x < -0.005, n); }
  assert.ok(moved({ aa: 1, PP: 1 }).m < moved({ aa: 1 }).m * 0.6, 'PP seals the lips');
  f.dispose();
});

test('the body proxy follows the dressed body', async () => {
  const f = await make('john', { pose: 'still' }), P = f.proxy, v = (x, y, z) => new THREE.Vector3(x, y, z);
  assert.equal(P.capsules.length, 17);
  const mid = P.at('chest').lerp(P.at('back'), 0.5); assert.ok(P.distance(mid) < -0.05 && P.distance(v(0, 1.2, 1)) > 0.6);
  const hit = P.raycast(v(0, 1.3, 2), v(0, 0, -1)); assert.ok(hit && /chest|belly/.test(hit.part) && hit.point.z > 0.08 && hit.point.z < 0.3 && hit.normal.z > 0.7);
  const k = await make('karl', { pose: 'still' }); assert.ok(k.proxy.by.belly.rz > P.by.belly.rz, 'girth shows'); k.dispose();
  const q = P.push(mid.clone().add(v(0, 0, 0.05)), 0.02, 'torso'); assert.ok(P.distance(q, 'torso') > 0.015);
  run(f, { pose: 'sit' }, 2); const low = P.lowest('torso').point.y; assert.ok(low > 0.38 && low < 0.52, `seat at ${low}`);
  f.root.position.set(5, 0, 5); assert.ok(P.at('crown').x > 4.5); P.space = 'body'; assert.ok(Math.abs(P.at('crown').x) < 0.3);
  f.dispose();
});

test('a long lens keeps detail and moving faces on every tier', async () => {
  const f = await make('man'), inner = f.cast, was = { thrifty: inner.thrifty, lodBudget: inner.lodBudget, lodK: inner.lodK }, cam = R.camera, keep = [cam.fov, cam.aspect];
  cam.position.set(0, 1.6, 0); cam.aspect = 16 / 9; cam.updateMatrixWorld();
  TUNE.lodScale.forEach((k, l) => {
    Object.assign(inner, { thrifty: l === 1, lodBudget: TUNE.lodBudget[l], lodK: k });
    f.root.position.set(0, 0, -TUNE.lodM * k * 2);
    cam.fov = 55; run(f, {}, 0.2); assert.equal(f.lod, 1, `tier ${l}`); assert.equal(f.dist, f.range);
    cam.fov = 16; f.wLast.fill(-1); run(f, { mood: 'angry' }, 0.5);
    assert.equal(f.lod, 0, `tier ${l} through a long lens`); assert.ok(f.dist < TUNE.faceM && f.dist < f.range * 0.4); assert.ok(f.wLast[0] >= 0, 'the face moves');
  });
  assert.ok(Math.abs(lensScale({ fov: 20 * (1 + 0.8 * 0.75), aspect: 0.5 }) - lensScale({ fov: 20, aspect: 1.78 })) < 1e-6);
  f.dispose(); Object.assign(inner, was); [cam.fov, cam.aspect] = keep; cam.position.set(0, 0, 0); cam.updateMatrixWorld();
});

test('scanned heads carry their maps and fit their topology', async () => {
  const ids = Object.keys(kit.faces).filter((n) => kit.faces[n].g);
  for (const n of ['john', 'schreber']) assert.ok(ids.includes(n), n);
  for (const p of ['head_g.bin', 'gparts.webp', 'gpores.webp', 'gcrease.webp']) assert.ok(existsSync(new URL(p, A)), p);
  for (const n of ids) {
    const m = kit.faces[n]; assert.ok(existsSync(new URL(`f/${n}_m.webp`, A)), n); assert.equal(m.open.length, 4); assert.ok(m.open[2] > m.open[3], n);
    assert.ok(!['johnny', 'johnny2', 'girl', 'jane', 'matthew', 'sleep'].includes(n), `${n} stays parametric`);
  }
  const f = await make('john'), face = f.asset.face, h = face.head;
  assert.ok(h.g && face.pos.length === h.n * 3);
  let worst = 0; const P = face.pos;
  for (let t = 0; t < h.idx.length; t += 3) { const a = h.idx[t] * 3, b = h.idx[t + 1] * 3; worst = Math.max(worst, Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); }
  assert.ok(worst < 0.08, `edge of ${worst} m`);
  f.dispose();
});

test('groomed hair grows strands for the nearest few and falls back to cards', async () => {
  const { strandGeometry } = await import('../../../games/dark-city/js/cast/strands.js');
  const { fitGroom } = await import('../../../games/dark-city/js/cast/build.js');
  const { strandsMaterial } = await import('../../../games/dark-city/js/cast/shade.js');
  const cam = R.camera; cam.position.set(0, 1.7, 0.8); cam.lookAt(0, 1.7, 0); cam.updateMatrixWorld();
  const F = [];
  for (const id of ['john', 'schreber', 'schreber_post']) {
    const f = await make(id), G = f.asset.groom, g = f.hair.geometry; assert.ok(G && G.cap > 0 && G.pos.every(Number.isFinite), id);
    const hat = f.def.wear.map(([w]) => kit.wear[w].hat).find(Boolean), { pos, keep } = fitGroom(G, f.asset.face, hat);
    const geo = strandGeometry(G, pos, 500, f.B.head, keep); assert.ok(geo.index.count > 1000 && geo.attributes.position.array.every(Number.isFinite), id);
    assert.ok(strandsMaterial(R, new THREE.Color(0x221100), f.U, G).isMaterial);
    f.asset.strands = () => geo; f.asset.strandGeo = geo; g.userData.cap = Math.min(G.cap, g.userData.lod[0]); f.cast.strandMax = 2; F.push(f);
  }
  F.forEach((f, i) => { f.root.position.z = -i * 0.5; f.root.updateMatrixWorld(true); f.update(1 / 30, {}); });
  assert.deepEqual(F.map((f) => !!f.stranded), [true, true, false]);
  assert.equal(F[0].hair.geometry.drawRange.count, F[0].hair.geometry.userData.cap);
  F[0].root.visible = false; F[2].update(1 / 30, {}); assert.ok(F[2].stranded && !F[0].stranded, 'a hidden figure gives up its place');
  run(F[1], { fade: 0.5 }, 0.1); assert.ok(!F[1].stranded);
  cam.position.z = 20; cam.updateMatrixWorld(); F[2].update(1 / 30, {}); assert.ok(!F[2].stranded); assert.equal(F[2].hair.geometry.drawRange.count, F[2].hair.geometry.userData.lod[F[2].lod]);
  for (const f of F) f.dispose();
  F[0].cast.strandMax = 0; cam.position.set(0, 0, 0); cam.updateMatrixWorld();
});

test('the parts of a crowd figure can be loaded and spawned', async () => {
  const a = await cast.load('man', { crowd: true }); assert.ok(a.shared && a.geo && a.headGeo && a.mats.cloth && cast.kit.bones.length);
  const f = cast.spawn('man', a, {}); assert.ok(f.root); f.dispose();
  cast.trim(); assert.equal(await cast.load('man', { crowd: true }), a, 'kept while held');
  cast.unload(a); cast.unload(a); cast.trim(); assert.notEqual(await cast.load('man', { crowd: true }), a);
});

test('speech opens the scanned mouths as far as perform expects', async () => {
  const { lipsOf } = await import('./lips.mjs');
  for (const id of ['john', 'schreber']) {
    const f = await make(id), L = lipsOf(f), aa = L.of('aa');
    assert.ok(aa > 17 && aa < 25, `${id} aa ${aa}`);
    assert.ok(L.of('O') < aa && L.of('E') < aa && L.of('E') > L.of('I') && L.of('I') > L.of('SS'), id);
    assert.ok(L.of('PP') < 0.5 && L.of('FF') < 5, id);
    f.dispose();
  }
});

test('lashes and the glass of spectacles can be drawn apart from the head', async () => {
  const { lashGeometry, headGeometry } = await import('../../../games/dark-city/js/cast/build.js');
  const { lensGeometry } = await import('../../../games/dark-city/js/cast/lens.js');
  const { glassMaterial, lashesMaterial } = await import('../../../games/dark-city/js/cast/shade.js');
  const f = await make('schreber'), face = { ...f.asset.face, map: new THREE.Texture(), parts: { parts: new THREE.Texture() } };
  const g = headGeometry(face, face.head), n = g.userData.lod[0], l = lashGeometry(g, face);
  assert.ok(l && l.drawRange.count > 100 && l.drawRange.start + l.drawRange.count === n && g.drawRange.count === l.drawRange.start);
  assert.ok(lashesMaterial(R, face, f.U, {}).transparent && glassMaterial(R, f.U).transparent);
  const lens = lensGeometry(f.asset.lens, f.rest[f.B.head]); lens.computeBoundingBox();
  const eye = f.rest[f.B.eyeL].clone().sub(f.rest[f.B.head]), b = lens.boundingBox;
  assert.ok(b.min.z > eye.z && b.min.z < eye.z + 0.05 && b.min.y < eye.y && b.max.y > eye.y && b.max.x > eye.x, 'lenses stand before the eyes');
  f.dispose();
});
