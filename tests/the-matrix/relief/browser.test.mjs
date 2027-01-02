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

test('every tier compiles', { skip }, async () => {
  await B.page.evaluate(async () => {
    const B = window.B; await B.load('custom');
    for (const t of ['low', 'high', 'min', 'medium']) { B.R.setTier(t); B.step(1); }
    await B.load('lamp');
    for (const t of ['low', 'high', 'ultra', 'medium']) { B.R.setTier(t); B.step(1); }
  });
  assert.deepEqual(B.errors, []);
});
