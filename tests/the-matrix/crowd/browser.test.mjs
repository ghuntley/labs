// Browser smoke test: crowds draw at every level of detail, stay cheap, and appear in the game's own sets.
//   node --test tests/the-matrix/crowd/browser.test.mjs      MX_Q=medium   MX_BROWSER=webkit   MX_ARGS=gfx=handheld
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, playwright, chromePath } from '../dress/harness.mjs';

const skip = (!playwright() || (!chromePath() && process.env.MX_BROWSER !== 'webkit')) && 'needs playwright-core and Chrome';
const q = process.env.MX_Q || 'medium';
let H;
const mine = () => H.errors.filter(e => /crowd|Shader Error|VALIDATE_STATUS|GL_INVALID|INVALID_/i.test(e));

before(async () => {
  if (skip) return;
  H = await launch({ q, size: [480, 270], args: process.env.MX_ARGS || '', quiet: true });
  await H.page.evaluate(() => {
    const T = window.__TRAILER__;
    window.grab = () => { T.draw(); const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d'); x.drawImage(T.V.R.canvas, 0, 0, 96, 54); return Array.from(x.getImageData(0, 0, 96, 54).data); };
    window.diff = (a, b) => a.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : Math.abs(v - b[i])), 0) / (a.length * 0.75);
  });
});
after(() => H?.close());

test('crowds draw at every level in a few calls', { skip }, async () => {
  const r = await H.page.evaluate(async () => {
    const T = window.__TRAILER__, V = T.V; await T.sandbox('greybox', { cast: '' });
    const { SETS } = await import('./core/registry.js'), g = T.app.g;
    const def = { id: 'stage', look: 'neutral', bounds: [-100, -2, -100, 100, 30, 100], floor: 0, colliders: [], anchors: { start: [0, 0, 0, 0] },
      env: { interior: false, sky: 'overcast', sun: { dir: [0.5, 0.75, 0.6], intensity: 3 }, fog: false, dress: { auto: false }, dof: 0, grain: 0, crowd: { kind: 'city', n: 12, area: [-4, -8, 4, -4], anim: 'idle', props: { umbrella: 0.5, briefcase: 0.5 } } },
      view: async () => ({ build({ R, THREE, root }) { const f = new THREE.Mesh(new THREE.BoxGeometry(200, 0.2, 200), R.material('concrete')); f.position.y = -0.1; f.receiveShadow = true; root.add(f); return {}; } }) };
    g.env.sets.stage = def; SETS.stage = def; await g.stage('stage'); await T.skip(0.2, 0.1);
    T.camera([0, 1.6, 2], [0, 1, -6], 50, { aperture: 0 }); await T.settle?.(); await T.step(1 / 30, 3);
    const C = V.crowds.list[0], out = { n: C?.count, levels: [] };
    C.object.visible = false; await T.step(1 / 30, 2); const empty = grab(); out.hidden = V.crowds.stats().drawn;
    C.object.visible = true;
    for (let l = 0; l < 4; l++) {
      for (let i = 0; i < C.count; i++) C.edit(i, { lod: l });
      await T.step(1 / 30, 2); const img = grab(); out.levels.push({ d: diff(img, empty), st: V.crowds.stats() });
    }
    for (let i = 0; i < C.count; i++) C.edit(i, { lod: null });
    const D = V.crowds.create(200, { kind: 'business', lanes: [{ a: [0, 0, -90], b: [0, 0, 0], w: 12 }] }); V.root.add(D.object); await D.ready; await V.crowds.settle();
    await T.step(1 / 30, 3); out.big = V.crowds.stats(); out.tier = V.crowds.tier;
    D.panic([0, 0, -10]); await T.step(1 / 15, 10); D.dispose();
    out.gl = V.R.renderer.getContext().getError();
    return out;
  });
  assert.equal(r.n, 12); assert.equal(r.hidden, 0);
  r.levels.forEach((l, i) => { assert.equal(l.st.lod[i], 12, `level ${i}`); assert.ok(l.d > 1, `level ${i} changes the picture (${l.d})`); });
  assert.ok(r.big.drawn > 100 && r.big.calls <= 6, JSON.stringify(r.big));
  for (let l = 0; l < 3; l++) assert.ok(r.big.lod[l] <= r.tier.max[l]);
  assert.equal(r.gl, 0);
  assert.deepEqual(mine(), []);
});

for (const [ch, beat, at] of [['red-dress', 0, 1], ['chase', 3, 4], ['white-rabbit', 3, 1], ['flight', 1, 2], ['metacortex', 6, 1], ['back-in', 4, 2]]) {
  test(`${ch}: the set's crowd is drawn`, { skip }, async () => {
    const r = await H.page.evaluate(async ([ch, beat, at]) => {
      const T = window.__TRAILER__; await T.load(ch, beat); await T.skip(at, 0.5); await T.step(1 / 30, 3);
      const st = T.state(); return { st: T.V.crowds.stats(), err: st.error, faults: st.faults || [] };
    }, [ch, beat, at]);
    assert.ok(!r.err, r.err); assert.deepEqual(r.faults, []);
    if (q === 'min' && ch === 'white-rabbit') return; // the club draws its own figures there
    assert.ok(r.st.crowds > 0 && r.st.people > 0, JSON.stringify(r.st));
    assert.deepEqual(mine(), []);
  });
}
