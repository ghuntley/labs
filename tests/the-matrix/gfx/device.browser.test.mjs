// Trimming, rotation, context loss and the no-HDR fallback in a real browser.
//   node --test tests/the-matrix/gfx/device.browser.test.mjs     (MX_BROWSER=webkit for WebKit)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { open } from './shoot.mjs';
import { fixture } from './fixture.mjs';

const skip = !existsSync(process.env.CHROME || '/usr/local/bin/google-chrome') && !process.env.MX_BROWSER && 'no chrome';
const q = process.env.MX_Q || 'medium';
let B;
const HELPERS = () => {
  window.shot = () => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d');
    x.drawImage(L.R.canvas, 0, 0, 32, 18); return Array.from(x.getImageData(0, 0, 32, 18).data);
  };
  window.diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  window.lum = a => a.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) / (a.length * 0.75);
  window.sweep = () => { L.g.stop(); L.V.sweep(); };
};
before(async () => { if (!skip) { B = await open({ q, size: '320x180', args: 'gfx=nograin', extra: { '/games/the-matrix/assets/_mount/': fixture() } }); await B.page.evaluate(HELPERS); } });
after(async () => { await B?.close(); });
const run = (fn, arg) => B.page.evaluate(fn, arg);

test('trim releases models, lightmaps and textures, and they come back', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, o = { glb: 'assets/_mount/room.gltf', frames: 3 };
    const mesh = () => { let m; __model.traverse(n => { if (n.isMesh) m = n; }); return m; };
    await L.load('glb', o);
    const a = shot(), held = mesh().material.clone(), before = R.memory(), src = __model.userData.gltf;
    const live = R.trim(0);
    sweep();
    const gone = R.trim(0), empty = R.memory();
    globalThis.__model = null;
    await L.load('glb', o);
    const b = shot(), fresh = __model.userData.gltf !== src;
    // a material somebody cached across chapters
    sweep(); R.trim(0);
    const T = R.THREE, root = new T.Group(); R.scene.add(root);
    R.beginSet({ id: 'held', look: 'matrix-day' });
    const stale = held.map.image.width;
    root.add(new T.Mesh(new T.PlaneGeometry(4, 4), held));
    await R.endSet({ id: 'held', look: 'matrix-day' }, root);
    const back = held.map.image.width;
    R.render({ dt: 0.016, rdt: 0.016, post: {} });
    root.removeFromParent(); R.clearSet(root);
    return { before, live, gone, empty, fresh, stale, back, d: diff(a, b), l: lum(a) };
  });
  assert.equal(r.before.models, 1); assert.equal(r.before.lightmaps, 1); assert.equal(r.before.baked, 1);
  assert.equal(r.live.models + r.live.lightmaps + r.live.textures, 0, 'nothing live is trimmed');
  assert.equal(r.gone.models, 1); assert.equal(r.gone.lightmaps, 1); assert.equal(r.gone.baked, 1); assert.ok(r.gone.textures >= 1);
  assert.equal(r.empty.texMB, 0); assert.equal(r.empty.models, 0);
  assert.ok(r.fresh, 'the glTF left the asset cache');
  assert.ok(r.l > 5 && r.d < 4, `same picture after reload (${r.l}, ${r.d})`);
  assert.equal(r.stale, 2); assert.ok(r.back >= 256);
});

test('repeated chapters do not accumulate GPU textures', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, T = R.THREE, seen = [];
    for (let i = 0; i < 4; i++) {
      sweep();
      await L.load(i % 2 ? 'home' : 'office', { frames: 1 });
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) }));
      R.camera.getWorldPosition(m.position); m.position.add(R.camera.getWorldDirection(new T.Vector3()).multiplyScalar(2)); m.lookAt(R.camera.position);
      L.V.root.add(m); await L.step(1);
      seen.push(R.stats().textures);
    }
    return seen;
  });
  assert.ok(r[3] <= r[1] + 2, r.join(','));
});

test('a set over the texture budget is squeezed and recovers', { skip: skip || (q === 'min' && 'no squeezing on min') }, async () => {
  const r = await run(async () => {
    const R = L.R, keep = { texBudget: R.q.texBudget, texSqueeze: R.q.texSqueeze };
    if (L.g) sweep(); R.trim(0);
    await L.load('swatch', { mat: 'concrete', frames: 2 });
    const m = R.material('concrete'), full = R.memory().texMB, w0 = m.roughnessMap.image.width, a = shot();
    Object.assign(R.q, { texBudget: 0.1, texSqueeze: true });
    R.sys.lib.fit([L.V.root]); await L.step(2);
    const small = R.memory().texMB, w1 = m.roughnessMap.image.width, d = diff(a, shot());
    Object.assign(R.q, keep);
    R.sys.lib.fit([L.V.root]); await R.sys.lib.settle(); await L.step(2);
    return { full, small, w0, w1, w2: m.roughnessMap.image.width, d, d2: diff(a, shot()), err: R.renderer.getContext().getError() };
  });
  assert.ok(r.small < r.full && r.w1 < r.w0, JSON.stringify(r));
  assert.equal(r.w2, r.w0); assert.equal(r.err, 0);
  assert.ok(r.d < 12 && r.d2 < 6, JSON.stringify(r));
});

test('rotation and portrait sizes', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, out = [];
    await L.load('lobby', { aperture: 0.8, frames: 2 });
    for (const [w, h] of [[195, 422], [422, 195], [205, 295], [295, 205], [320, 180]]) {
      R.resize(w, h); R.resize(w, h); R.resize(0, 0);
      await L.step(3);
      const s = R.stats(); out.push({ w, h, size: s.size, aspect: R.camera.aspect, l: lum(shot()), err: R.renderer.getContext().getError() });
    }
    return out;
  });
  for (const o of r) { assert.deepEqual(o.size, [o.w, o.h]); assert.ok(Math.abs(o.aspect - o.w / o.h) < 1e-6); assert.ok(o.l > 5); assert.equal(o.err, 0); }
});

test('characters cost less in shadows and reflections, and objects can opt out of reflections', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, T = R.THREE, r3 = R.renderer;
    await L.load('roof', { frames: 3, env: { reflectors: [{ y: 0, strength: 1 }] } });
    const box = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()); box.position.set(1, 0.5, -4); box.castShadow = true; R.scene.add(box);
    const roots = new Set([...L.V.figs.values()].map(f => f.fig.root));
    const mine = o => { for (let p = o; p; p = p.parent) if (roots.has(p)) return true; return false; };
    const draw = r3.renderBufferDirect;
    const count = async () => {
      const c = { main: 0, shadow: 0, refl: 0, box: [] };
      r3.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) {
        const pass = r3.getRenderTarget()?.texture?.name === 'mx:shadowAtlas' ? 'shadow' : cam === R.sys.refl.cam ? 'refl' : cam === R.camera ? 'main' : '';
        const t0 = r3.info.render.triangles; draw.call(this, cam, scene, geo, mat, obj, grp);
        if (obj === box) c.box.push(pass); else if (pass && mine(obj)) c[pass] += r3.info.render.triangles - t0;
      };
      try { L.g.cam.cuts++; await L.step(1); } finally { r3.renderBufferDirect = draw; }
      return c;
    };
    R.debug.nofig = true; const full = await count(), a = shot();
    R.debug.nofig = false; const lean = await count(), b = shot();
    box.userData.noReflect = true; const out = await count();
    const visible = box.visible; box.removeFromParent();
    return { full, lean, out, visible, d: diff(a, b), on: !!R.q.leanFigures, refl: !!R.q.refl, shadows: !!R.q.shadows, lods: [...L.V.figs.values()].some(f => f.fig.headPart?.idx?.length > 1) };
  });
  if (r.refl) {
    assert.ok(r.lean.box.includes('refl'), JSON.stringify(r));
    assert.ok(!r.out.box.includes('refl') && r.out.box.includes('main') && r.visible, JSON.stringify(r.out));
    if (r.shadows) assert.ok(r.out.box.includes('shadow'), 'an object kept out of reflections still casts');
  }
  if (r.on && r.lods) {
    assert.ok(r.lean.shadow > 0 && r.lean.shadow < r.full.shadow * 0.7, JSON.stringify(r));
    if (r.refl) assert.ok(r.lean.refl > 0 && r.lean.refl < r.full.refl * 0.7, JSON.stringify(r));
    assert.ok(Math.abs(r.lean.main - r.full.main) < r.full.main * 0.02, 'the main view keeps its detail');
  } else if (!r.on) assert.ok(Math.abs(r.lean.shadow - r.full.shadow) < r.full.shadow * 0.02 + 1, JSON.stringify(r));
  assert.ok(r.d < 4, `picture holds (${r.d})`);
  assert.deepEqual(B.errors, []);
});

test('lights on stacked floors reach the picture', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, S = R.sys.lights;
    await L.load('bare', { frames: 2, cast: '', env: { autoLight: false, gi: false } });
    R.setLook('matrix-interior', { fill: false, vol: false, fog: false, bloom: 0, ev: [0, 0.01] }, 0);
    for (const l of [...S.list]) l.remove();
    const n = R.q.perCell;
    for (let i = 0; i < n; i++) R.addLight({ pos: [(i % 3) - 1, 2.6, (i / 3 | 0) - 1], intensity: 1.5, range: 9, color: '#ff4020' });
    for (let i = 0; i < n; i++) R.addLight({ pos: [(i % 3) - 1, 40, (i / 3 | 0) - 1], intensity: 1.5, range: 9, color: '#2040ff' });
    const frame = async off => { R.debug.noshare = off; S.cutN = -1; L.g.cam.cuts++; await L.step(3); const s = shot(); let red = 0, blue = 0; for (let i = 0; i < s.length; i += 4) { red += s[i]; blue += s[i + 2]; } return { red: red / 576, blue: blue / 576, info: S.trimInfo, kept: Math.min(...S.active.map(i => i.r / i.r0)) }; };
    const plain = await frame(true), shared = await frame(false);
    return { plain, shared, on: !!R.q.shareTrim };
  });
  if (r.on) {
    assert.ok(r.shared.info?.layers > 1 && r.shared.kept === 1 && r.plain.kept < 1, JSON.stringify(r));
    assert.ok(r.shared.red > r.plain.red + 3, JSON.stringify(r));
    assert.ok(r.shared.red > r.shared.blue, 'the lower floor reads its own lights');
  } else assert.equal(r.shared.info, null);
  assert.deepEqual(B.errors, []);
});

test('a lost context is survived and restored', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R; await L.load('street', { frames: 3 });
    const a = shot(), ext = R.renderer.getContext().getExtension('WEBGL_lose_context');
    if (!ext) return null;
    const once = n => new Promise(res => R.canvas.addEventListener(n, () => setTimeout(res, 50), { once: true }));
    let p = once('webglcontextlost'); ext.loseContext(); await p;
    const lost = R.contextLost; R.render({ dt: 0.016, rdt: 0.016, post: {} }); R.trim();
    p = once('webglcontextrestored'); ext.restoreContext(); await p;
    const drawn = lum(shot());
    await L.step(3);
    const s = R.sys.shadows;
    return { lost, back: !R.contextLost, drawn, d: diff(a, shot()), shadows: !R.q.shadows || (s.sun.length > 0 && s.sun.every(t => t.drawn)), env: !R.q.env || !!R.scene.environment };
  });
  if (!r) return;
  assert.ok(r.lost && r.back && r.shadows && r.env, JSON.stringify(r));
  assert.ok(r.drawn > 5 && r.d < 8, JSON.stringify(r));
  assert.deepEqual(B.errors, []);
});

test('without float targets the fallback still draws', { skip }, async () => {
  const F = await open({ q: 'low', size: '320x180', args: 'gfx=nohdr,handheld' });
  try {
    await F.page.evaluate(HELPERS);
    const r = await F.page.evaluate(async () => {
      const R = L.R, out = { hdr: R.hdr, env: !!R.scene.environment, handheld: R.q.handheld, l: [] };
      for (const s of ['lobby', 'street']) { await L.load(s, { frames: 2 }); out.l.push(lum(shot())); }
      R.getSceneBuffers(); L.g.post.code = 1; await L.step(2); out.l.push(lum(shot()));
      out.err = R.renderer.getContext().getError();
      R.dispose(); R.dispose(); R.render({});
      return out;
    });
    assert.ok(!r.hdr && !r.env && r.handheld); assert.equal(r.err, 0);
    for (const l of r.l) assert.ok(l > 5 && l < 250, r.l.join(','));
    assert.deepEqual(F.errors, []);
  } finally { await F.close(); }
});
