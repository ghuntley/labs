// Relief shaders compile and change the picture in headless Chrome.
//   node --test tests/the-matrix/relief/browser.test.mjs     (MX_BROWSER=webkit for WebKit)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { open } from './shoot.mjs';

const skip = !process.env.MX_BROWSER && !existsSync(process.env.CHROME || '/usr/local/bin/google-chrome') && 'no chrome';
let B;
before(async () => { if (!skip) B = await open({ q: process.env.MX_Q || 'medium', size: '320x180' }); });
after(async () => { await B?.close(); });

const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const pair = (name, o = {}, k = 'pom') => B.page.evaluate(async ([name, o, k]) => {
  const B = window.B; await B.load(name, o);
  B.set({ [k]: 0 }); B.step(2); const off = B.pixels();
  B.set({ [k]: 1 }); B.step(2); const on = B.pixels();
  return { off, on };
}, [name, o, k]);

test('library and custom materials march', { skip }, async () => {
  for (const [n, o] of [['lamp', {}], ['custom', {}], ['ground', { mat: 'rock' }], ['wet', {}]]) {
    const { off, on } = await pair(n, o);
    assert.ok(diff(off, on) > (n === 'wet' ? 0.05 : 0.3), `${n}: relief changed nothing (${diff(off, on)})`);
  }
  assert.deepEqual(B.errors, []);
});

test('opt-outs hold', { skip }, async () => {
  const r = await B.page.evaluate(async () => {
    const { R, THREE } = window.B;
    window.B.SCENES.optout = { cam: [0, 1, 2, 0, 0.5, 0, 50], build(K) {
      const a = K.box('brick', -0.6, 0, 0, 1, 1, 1, { p: { pom: false } }), b = K.box('brick', 0.6, 0, 0, 1, 1, 1);
      b.userData.pom = false; window.B.opt = [a, b];
    } };
    await window.B.load('optout');
    window.B.set({ pom: 0 }); window.B.step(2); const off = window.B.pixels();
    window.B.set({ pom: 1 }); window.B.step(2); const on = window.B.pixels();
    return { off, on, info: R.ext.info(window.B.opt[0].material), other: !!R.ext.info(window.B.opt[1].material) };
  });
  assert.equal(r.info, null); assert.ok(r.other);
  assert.ok(diff(r.off, r.on) < 0.2, `opted-out meshes changed (${diff(r.off, r.on)})`);
});

test('silhouettes are cut on edges, bevels and curves', { skip }, async () => {
  for (const [n, o] of [['edge', {}], ['edge', { shape: 'chamfer' }], ['round', {}], ['edge', { mat: 'rock' }]]) {
    const { off, on } = await pair(n, o, 'cut');
    assert.ok(diff(off, on) > 0.02, `${n} ${JSON.stringify(o)}: nothing cut (${diff(off, on)})`);
    const st = await B.page.evaluate(() => window.B.R.ext.stats());
    assert.ok(st.cutDraws > 0, `${n}: no clipping draw`);
  }
  assert.deepEqual(B.errors, []);
});

test('clipping stays out of distant and opted-out draws', { skip }, async () => {
  const r = await B.page.evaluate(async () => {
    const B = window.B, X = B.R.ext;
    await B.load('edge', { cam: [0, 3, 40, 0, 0.5, 0, 40] });
    const far = X.stats().cutDraws;
    B.SCENES.whole = { cam: B.SCENES.edge.cam, build(K) { K.add(B.metreBox(1, 1, 1), B.custom({ pom: { depth: 0.04, silhouette: false } }), 0, 0.5, 0); } };
    await B.load('whole');
    return { far, whole: X.stats().cutDraws };
  });
  assert.deepEqual(r, { far: 0, whole: 0 });
});

test('finish and scattering show', { skip }, async () => {
  for (const [n, o, k] of [['finish', {}, 'finish'], ['finish', { custom: 1 }, 'finish'], ['sss', {}, 'sss'], ['ssslamp', {}, 'sss'], ['ssslamp', { lib: 1 }, 'sss']]) {
    const { off, on } = await pair(n, o, k);
    assert.ok(diff(off, on) > 0.2, `${n} ${JSON.stringify(o)}: ${k} changed nothing (${diff(off, on)})`);
  }
  const { off, on } = await pair('finish', { custom: 1, env: { finish: false } }, 'finish');
  assert.ok(diff(off, on) < 0.1, `env.finish = false still changed the picture (${diff(off, on)})`);
  assert.deepEqual(B.errors, []);
});

test('source geometry is untouched and edits are respected', { skip }, async () => {
  const r = await B.page.evaluate(async () => {
    const B = window.B, X = B.R.ext;
    await B.load('edge', { shape: 'round' });
    const o = B.root.children[1], g = o.geometry, had = !!X.geometry(o), attrs = Object.keys(g.attributes).sort().join();
    g.attributes.position.needsUpdate = true; B.step(2);
    const after = !!X.geometry(o);
    B.R.clearSet();
    return { had, attrs, after };
  });
  assert.deepEqual(r, { had: true, attrs: 'normal,position,uv', after: false });
  assert.deepEqual(B.errors, []);
});

test('authored shader hooks and shared programs coexist', { skip }, async () => {
  await B.page.evaluate(async () => {
    const B = window.B, { THREE, R } = B;
    B.SCENES.hooks = { cam: [0, 1.2, 3, 0, 0.5, 0, 50], build(K) {
      K.floor('concrete', 0, 0, 0, 10, 10);
      const hook = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\ndiffuseColor.rgb *= 0.9;'); }; m.customProgramCacheKey = () => 'bench-hook'; return m; };
      K.add(B.metreBox(0.8, 0.8, 0.8), hook(B.custom()), -1, 0.4, 0);
      const g = new THREE.BoxGeometry(0.8, 0.8, 0.8); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(0.5), 3));
      K.add(g, hook(B.plain('pal_metal', '#fff', 0.4, 1, undefined, { vertexColors: true })), 0, 0.4, 0);
      K.add(new THREE.SphereGeometry(0.3), B.plain('film', '#a33', 0.3, 0, { sss: 0.8 }, { transparent: true, opacity: 0.7 }), 1, 0.5, 0);
      K.box('emissive', 1, 1, 0, 0.2, 0.2, 0.2); K.box('mirror', -1, 1, 0, 0.3, 0.3, 0.05); K.box('chrome', 0, 1, 0, 0.3, 0.3, 0.3, { p: { pom: 0.01 } });
      K.box('brick', 0, 0, -1.5, 3, 2, 0.2, { p: { uv: 'world', rot: 0.4, finish: { wear: 1 } } });
      const flat = B.custom({ mat: { flatShading: true, side: THREE.DoubleSide } }); K.add(new THREE.SphereGeometry(0.3, 12, 8), flat, 0, 1.6, 0);
      const m = R.cloneMaterial(R.material('rock')); K.box(m, 1.6, 0, -0.5, 0.5, 0.5, 0.5);
    } };
    await B.load('hooks');
    const m = B.root.children[1].material; m.userData.pom = { depth: 0.02 }; R.ext.refresh(m); B.step(2);
    R.trim(); B.step(1);
  });
  assert.deepEqual(B.errors, []);
});

test('every tier compiles', { skip }, async () => {
  await B.page.evaluate(async () => {
    const B = window.B; await B.load('custom');
    for (const t of ['low', 'high', 'min', 'medium']) { B.R.setTier(t); B.step(1); }
    await B.load('lamp');
    for (const t of ['low', 'high', 'ultra', 'medium']) { B.R.setTier(t); B.step(1); }
    await B.load('round');
    for (const t of ['low', 'high', 'medium']) { B.R.setTier(t); B.step(1); }
    await B.load('ssslamp');
    for (const t of ['low', 'medium']) { B.R.setTier(t); B.step(1); }
  });
  assert.deepEqual(B.errors, []);
});

test('the geometry worker starts and answers', { skip }, async () => {
  const r = await B.page.evaluate(async () => {
    const B = window.B, base = '/games/the-matrix/relief/';
    const { stampedWorker, arrays } = await import(base + 'meshes.js'), { frameFrom } = await import(base + 'study.js');
    const { worker, free } = await stampedWorker(new URL(base + 'worker.js', location.href).href);
    const F = frameFrom(new B.THREE.Matrix4().elements), a = arrays(new B.THREE.BoxGeometry(1, 1, 1));
    const got = await new Promise((ok, no) => {
      worker.onmessage = ({ data }) => { if (data.filled === undefined) ok(data); };
      worker.onerror = e => no(new Error(e.message || 'worker failed'));
      worker.postMessage({ batch: 1, box: [-5, -5, -5, 5, 5, 5], solid: [{ P: a.P, I: a.I, M: [new B.THREE.Matrix4().elements.slice()] }], jobs: [{ ...a, F, many: false, others: [], cut: true, depth: 0.02 }] });
    });
    worker.terminate(); free();
    return got.error || got.r.stats.cut;
  });
  assert.equal(r, 24);
});
