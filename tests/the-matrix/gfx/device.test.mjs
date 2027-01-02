// Device detection, quality fitting, governor behaviour on phones, and memory trimming.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { deviceClass, readCeiling, writeCeiling } from '../../../games/the-matrix/gfx/device.js';
import { Governor, TIERS, QUALITY, tierForGpu, autoTier, qualityFor, fitDevice } from '../../../games/the-matrix/gfx/tiers.js';
import { TUNE } from '../../../games/the-matrix/gfx/tuning.js';
import { lensFrame, widen } from '../../../games/the-matrix/gfx/frame.js';
import { viewFov } from '../../../games/the-matrix/core/layout.js';
import { pickVictims, evictable, forget, reloadable, collect, SetTextures } from '../../../games/the-matrix/gfx/residency.js';
import { createMaterials, keptSize } from '../../../games/the-matrix/gfx/materials.js';
import { createModelLoader } from '../../../games/the-matrix/gfx/model.js';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  pixel: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  tab: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
};
const caps = (gpu, o = {}) => ({ gpu, hdr: true, samples: 4, units: 16, maxTexture: 8192, ...o });
const dev = o => ({ memory: 0, cores: 6, coarse: true, ...deviceClass(o) });

test('phones and tablets are recognised, including iPads posing as Macs', () => {
  const iphone = dev({ ua: UA.iphone, touch: 5, coarse: true, w: 390, h: 844 });
  assert.ok(iphone.ios && iphone.phone);
  const ipad = dev({ ua: UA.mac, touch: 5, coarse: true, platform: 'MacIntel', w: 820, h: 1180 });
  assert.ok(ipad.ios && ipad.tablet);
  const mac = dev({ ua: UA.mac, touch: 0, platform: 'MacIntel', w: 1512, h: 982, coarse: false });
  assert.ok(!mac.ios && !mac.mobile);
  assert.ok(dev({ ua: UA.pixel, touch: 5, w: 412, h: 915 }).phone);
  assert.ok(dev({ ua: UA.tab, touch: 5, w: 800, h: 1280 }).tablet);
  assert.ok(!dev({ ua: UA.win, touch: 10, coarse: true, w: 1280, h: 800 }).mobile, 'touch laptops stay desktops');
  const hidden = fitDevice(dev({ ua: UA.linux, touch: 5, w: 800, h: 1280 }), caps('Adreno (TM) 740'));
  assert.ok(hidden.mobile && hidden.tablet);

  assert.equal(autoTier(caps('Apple GPU'), iphone), 'medium');
  assert.equal(autoTier(caps('Apple GPU'), ipad), 'medium');
  assert.equal(autoTier(caps('Apple GPU'), mac), 'high');
  assert.equal(autoTier(caps('Apple GPU'), ipad, 'low'), 'low', 'a remembered ceiling applies');
  assert.equal(autoTier(caps('Apple GPU'), mac, 'nonsense'), 'high');
  assert.equal(autoTier(caps('Apple GPU', { hdr: false }), iphone), 'low');
});

test('Android GPUs land on sensible tiers', () => {
  const t = (g, memory = 8) => tierForGpu(g, { mobile: true, memory, cores: 8 });
  for (const g of ['Adreno (TM) 740', 'ANGLE (Qualcomm, Adreno (TM) 660, OpenGL ES 3.2)', 'Adreno (TM) 830', 'Mali-G78', 'Mali-G710 MC10', 'Mali-G615 MC6', 'Immortalis-G715', 'ANGLE (Samsung Xclipse 920) on Vulkan 1.3']) assert.equal(t(g), 'medium', g);
  for (const g of ['Adreno (TM) 610', 'Adreno (TM) 506', 'Mali-G52 MC2', 'Mali-G57', 'Mali-G310', 'Mali-G510', 'Mali-T860', 'PowerVR Rogue GE8320', 'WebKit WebGL']) assert.equal(t(g), 'low', g);
  assert.equal(t('Adreno (TM) 740', 2), 'low');
  assert.equal(t('Mali-G710', 0), 'medium', 'missing deviceMemory is not a weak device');
  assert.equal(tierForGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', { mobile: false, coarse: true }), 'high');
});

test('handheld settings keep every effect and trim only memory', () => {
  for (const t of TIERS) {
    const d = qualityFor(t, caps('x')), m = qualityFor(t, caps('x'), { mobile: true });
    for (const k of Object.keys(QUALITY[t])) assert.equal(d[k], QUALITY[t][k], `${t}.${k} unchanged on desktop`);
    for (const k of ['scale', 'maxPixels', 'lights', 'particles', 'debris', 'cloth', 'crowd', 'post', 'detail', 'maxLights', 'cascades', 'ao', 'ssr', 'refl', 'vol', 'dof', 'mblur', 'bloom', 'gi']) assert.equal(m[k], d[k], `${t}.${k}`);
    assert.ok(m.texBudget <= d.texBudget && m.shadows <= d.shadows);
    const f = qualityFor(t, caps('x', { hdr: false, samples: 0 }));
    assert.ok(!f.env && !f.post && !f.msaa && !f.vol && !f.ao && !f.refl && f.ldr);
    assert.equal(f.detail, d.detail);
  }
  assert.equal(qualityFor('high', caps('x', { samples: 2 })).msaa, 2);
  assert.equal(qualityFor('high', caps('x', { samples: 0 })).msaa, 0);
});

test('a remembered ceiling expires', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } });
  try {
    writeCeiling('low', 1000);
    assert.equal(readCeiling(2000), 'low');
    assert.equal(readCeiling(1000 + 8 * 864e5), null);
    writeCeiling(null); assert.equal(readCeiling(2000), null);
  } finally { delete globalThis.localStorage; }
  assert.equal(readCeiling(), null);
});

const feed = (g, sec, dt) => { const seen = []; for (let t = 0; t < sec; t += dt) { const r = g.update(dt); if (r) seen.push(r); } return seen; };

test('governor accepts a 30 Hz cap instead of degrading', () => {
  const g = new Governor();
  const seen = feed(g, 60, 1 / 30);
  assert.ok(!seen.includes('drop'));
  assert.equal(g.scale, 1); assert.equal(g.capMs, TUNE.govCapMs);
  feed(g, 10, 1 / 15); assert.ok(g.scale < 1, 'still reacts when slower than the cap');
  feed(g, 60, 1 / 60); assert.equal(g.capMs, 0); assert.equal(g.scale, 1);
});

test('governor keeps lowering when that helps, and backs off after a relapse', () => {
  const g = new Governor();
  // frame cost follows resolution
  for (let t = 0; t < 40;) { const dt = Math.max(1 / 60, (1 / 30) * g.scale * g.scale); g.update(dt); t += dt; }
  assert.equal(g.capMs, 0); assert.ok(g.scale < 1);
  const h = new Governor(); feed(h, 4, 1 / 60);
  const until = dt => { let t = 0; while (!h.update(dt)) { t += dt; assert.ok(t < 60); } return t; };
  until(0.04); const first = until(1 / 60);
  until(0.04); assert.equal(h.strikes, 1);
  assert.ok(until(1 / 60) > first * 1.7, 'waits longer the second time');
});

test('lens effects follow the composed frame in portrait', () => {
  assert.deepEqual(lensFrame(1280, 720, 0.5), { tanY: 0.5, h: 720, k: 1 });
  for (const [w, h] of [[390, 844], [820, 1180], [844, 390], [1180, 820]]) {
    const fov = 50, drawn = viewFov(fov, w / h), tan = f => Math.tan((f * Math.PI) / 360);
    assert.ok(Math.abs(fov * widen(w / h) - drawn) < 1e-9, 'matches core/layout.js');
    const L = lensFrame(w, h, tan(drawn));
    assert.ok(Math.abs(L.tanY - tan(fov)) < 1e-9);
    assert.ok(L.h <= h && L.h > h * 0.4);
  }
});

test('shaders and scripts avoid what WebKit and mobile GPUs reject', () => {
  const dir = new URL('../../../games/the-matrix/gfx/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    for (const m of s.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) assert.ok(+m[1] < +m[2], `${f}: ${m[0]}`);
    assert.ok(!/\(\?<[=!]/.test(s), `${f}: regex lookbehind`);
    assert.ok(!/requestIdleCallback|\bisnan\(/.test(s.replace(/\/\/.*$/gm, '')), `${f}`);
    assert.ok(!/\b(x|c|ctx|g)\.filter\s*=/.test(s), `${f}: ctx.filter`);
  }
});

// ---------------------------------------------------------------- memory
test('victims are the stale, then the oldest over budget', () => {
  const it = (used, bytes, o = {}) => ({ used, bytes, ...o });
  const a = it(0, 10), b = it(2, 10), c = it(3, 10), d = it(0, 10, { pinned: true });
  assert.deepEqual(pickVictims([a, b, c, d], { epoch: 4, keep: 2 }), [a]);
  assert.deepEqual(pickVictims([a, b, c, d], { epoch: 4, keep: 2, budget: 25 }), [a, b]);
  assert.deepEqual(pickVictims([a, b, c, d], { epoch: 4, keep: 0, budget: 0 }), [a, b, c]);
  assert.ok(evictable('assets/finale/subway.glb'));
  for (const p of ['assets/cast/a.glb', 'assets/combat/w.glb', 'assets/fx/x.glb', 'assets/dress/kit.glb', '']) assert.ok(!evictable(p), p);
});

function fakeAssets() {
  const cache = new Map(), log = { loads: [], released: [] };
  const track = (k, make) => { if (!cache.has(k)) { log.loads.push(k); cache.set(k, Promise.resolve(make())); } return cache.get(k); };
  return {
    cache, log,
    release(p) { log.released.push(p); for (const k of [...cache.keys()]) if (k.includes(p)) cache.delete(k); },
    texture: (path, o = {}) => track(`t:${path}:${o.srgb ? 1 : 0}:${o.repeat ? 1 : 0}`, () => { const t = new THREE.Texture({ width: 512, height: 512 }); t.needsUpdate = true; return t; }),
    buffer: path => track('b:' + path, () => new ArrayBuffer(8)),
    gltf: path => track('g:' + path, () => {
      const scene = new THREE.Group(), g = new THREE.PlaneGeometry(2, 2); g.setAttribute('uv1', g.attributes.uv);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'lib_brick' })); m.userData.lm = 1; scene.add(m);
      scene.userData.lm = 'lm.webp';
      return { scene, animations: [] };
    }),
  };
}
const fakeR = (o = {}) => ({ assets: fakeAssets(), q: { ...qualityFor('medium'), ...o }, renderer: { capabilities: { getMaxAnisotropy: () => 4 } } });

test('library textures are evicted when stale and return on use', async () => {
  const R = fakeR(), lib = createMaterials(R);
  await lib.load(['brick']);
  const m = lib.material('brick'), copy = m.clone(), first = m.map;
  assert.equal(first.image.width, 512);
  assert.equal(R.assets.cache.size, 0, 'the shared cache does not pin library textures');
  assert.deepEqual(lib.trim(1), { textures: 0, materials: 0 });
  assert.deepEqual(lib.trim(1), { textures: 1, materials: 1 });
  assert.equal(lib.stats().texMB, 0);
  assert.equal(first.image.width, 2, 'holders see a stand-in');
  // a copy cached by someone else brings the maps back
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.PlaneGeometry(), copy));
  lib.touch(root); assert.ok(lib.pending);
  await lib.settle(); lib.rebind(copy);
  assert.equal(copy.map.image.width, 512); assert.notEqual(copy.map, first);
  assert.equal(lib.material('brick').map, copy.map);
  assert.equal(lib.trim(0, [root]).textures, 0, 'live sets keep their maps');
  // a map the author swapped in is left alone
  const mine = new THREE.Texture(); copy.map = mine; lib.trim(0); lib.rebind(copy); await lib.settle(); lib.rebind(copy);
  assert.equal(copy.map, mine);
  lib.dispose();
});

test('over budget, maps of earlier sets go first', async () => {
  const R = fakeR({ texBudget: 5 }), lib = createMaterials(R);
  lib.next(); const a = lib.material('brick'); await lib.settle();
  lib.next(); const b = lib.material('concrete'); await lib.settle();
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.PlaneGeometry(), b));
  assert.equal(lib.fit([root]), 1);
  assert.equal(a.map.image.width, 2); assert.equal(b.map.image.width, 512);
  assert.equal(keptSize(1024, qualityFor('medium')), 1024);
  assert.equal(keptSize(1024, qualityFor('medium', undefined, { mobile: true })), 768);
  assert.equal(keptSize(768, qualityFor('low')), 512);
});

test('models, lightmaps and baked clones are released and reload', async () => {
  const R = fakeR(), lib = createMaterials(R), load = createModelLoader(R, lib);
  const path = 'assets/act/room.glb';
  const root = await load(path), mesh = root.children[0], lm = mesh.material.lightMap;
  assert.ok(lm && mesh.material.userData.mxBaked);
  await load('assets/combat/gun.glb', { lightmap: false });
  await load.grid('assets/act/room.mxgi');
  assert.deepEqual(load.stats(), { models: 2, lightmaps: 1, baked: 1 });
  assert.deepEqual(load.trim(1), { models: 0, lightmaps: 0, baked: 0 });
  assert.deepEqual(load.trim(0, collect(root)), { models: 0, lightmaps: 0, baked: 0 }, 'held models stay');
  assert.deepEqual(load.trim(0), { models: 1, lightmaps: 1, baked: 1 });
  assert.deepEqual([...R.assets.cache.keys()], ['g:assets/combat/gun.glb']);
  assert.equal(lm.image.width, 512, 'a stray holder can still draw');
  const again = await load(path);
  assert.notEqual(again.children[0].material.lightMap, lm);
  assert.ok(again.children[0].material.lightMap);
  load.dispose();
});

test('preloaded glTFs nobody touched are evicted; dressed ones stay', async () => {
  const R = fakeR(), lib = createMaterials(R), orig = R.assets.gltf, load = createModelLoader(R, lib);
  await R.assets.gltf('assets/act/unvisited.glb');
  const dressed = await R.assets.gltf('assets/act/dressed.glb');
  dressed.scene.children[0].material = new THREE.MeshStandardMaterial();
  await R.assets.gltf('assets/cast/body.glb');
  await load('assets/act/kept.glb', { keep: true, lightmap: false });
  assert.equal(load.trim(0).models, 1);
  assert.deepEqual([...R.assets.cache.keys()].sort(), ['g:assets/act/dressed.glb', 'g:assets/act/kept.glb', 'g:assets/cast/body.glb']);
  load.dispose(); assert.equal(R.assets.gltf, orig);
});

test('only reloadable textures of finished sets are freed', () => {
  const img = new THREE.Texture({ width: 8, height: 8 }), rt = new THREE.WebGLRenderTarget(4, 4).texture, empty = new THREE.DataTexture(null, 4, 4);
  assert.ok(reloadable(img)); assert.ok(!reloadable(rt)); assert.ok(!reloadable(empty));
  let freed = 0; for (const t of [img, rt, empty]) t.addEventListener('dispose', () => freed++);
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map: img, normalMap: rt, aoMap: empty })));
  const S = new SetTextures(); S.note(root, 0);
  assert.equal(S.trim(1, 1), 0);
  assert.equal(S.trim(2, 1, new Set([img])), 0);
  assert.equal(S.trim(4, 1), 1); assert.equal(freed, 1);
  const A = fakeAssets(); A.texture('assets/a/b.png'); A.texture('assets/a/b.png2'); forget(A, 't', 'assets/a/b.png');
  assert.equal(A.cache.size, 1);
});
