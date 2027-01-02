// Browser smoke test: the authoring API, rendering, release, and a pass over some sets.
//   node --test tests/the-matrix/dress/browser.test.mjs
//   MX_Q=medium (default)   MX_BROWSER=webkit
//   The sweep covers a few representative sets. MX_SETS=all sweeps every set, MX_SETS=btr-alley,finale
//   picks some, MX_SETS=none skips it.
//   MX_REPORT=file.json keeps what the sweep measured
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { launch, allSets, playwright, chromePath } from './harness.mjs';
import { pickSets, surveySet } from './survey.mjs';
import { SETS as TABLE } from '../../../games/the-matrix/dress/sets.js';
import { LEVELS } from '../../../games/the-matrix/dress/tuning.js';

const skip = (!playwright() || (!chromePath() && process.env.MX_BROWSER !== 'webkit')) && 'needs playwright-core and Chrome';
const q = process.env.MX_Q || 'medium';
const lv = LEVELS[{ min: 0, low: 1, medium: 2, high: 3, ultra: 4 }[q]];
let H;
// Outdoors, the ship, a variant without its set's fight, one with it, an aftermath and a set left bare.
const SAMPLE = 'btr-alley,neb-quarters,lafayette:night,lafayette:bricked,gov-lobby:wrecked,construct';
const mine = () => H.errors.filter(e => /dress|Shader Error|VALIDATE_STATUS|GL_INVALID/i.test(e));

const HELPERS = () => {
  const T = window.__TRAILER__, V = T.V;
  window.grab = () => {
    T.draw();
    const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d');
    x.drawImage(V.R.canvas, 0, 0, 96, 54); return Array.from(x.getImageData(0, 0, 96, 54).data);
  };
  window.diff = (a, b) => a.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : Math.abs(v - b[i])), 0) / (a.length * 0.75);
  // A plain room built through the public API.
  window.room = async (id, dress, build) => {
    const { SETS } = await import('./core/registry.js');
    const g = T.app.g;
    const def = { id, look: 'neutral', bounds: [-8, -1, -8, 8, 5, 8], floor: 0, colliders: [], anchors: { start: [0, 0, 5, 0], far: [0, 0, -4, 0] },
      env: { interior: true, dress, dof: 0, grain: 0 },
      view: async () => ({ build(ctx) {
        const { R, THREE, root } = ctx;
        const add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), R.material(m)); o.position.set(x, y, z); o.receiveShadow = true; root.add(o); return o; };
        add(16, 0.2, 16, 0, -0.1, 0, 'concrete'); add(16, 0.2, 16, 0, 4.1, 0, 'concrete');
        add(16, 4, 0.2, 0, 2, -8.1, 'brick'); add(16, 4, 0.2, 0, 2, 8.1, 'plaster'); add(0.2, 4, 16, -8.1, 2, 0, 'plaster'); add(0.2, 4, 16, 8.1, 2, 0, 'concrete');
        R.addLight({ type: 'point', pos: [0, 3.4, 0], color: '#ffffff', intensity: 30, range: 20 });
        build?.(ctx);
        return {};
      } }) };
    g.env.sets[id] = def; SETS[id] = def;
    await g.stage(id); await T.skip(0.3, 0.1);
    return V.dressed;
  };
};

before(async () => {
  if (skip) return;
  H = await launch({ q, size: [320, 180], quiet: true, args: 'gfx=nograin' });
  await H.page.evaluate(() => window.__TRAILER__.sandbox('greybox', { cast: '' }));
  await H.page.evaluate(HELPERS);
});
after(async () => { await H?.close(); });
const run = (fn, arg) => H.page.evaluate(fn, arg);

test('the API is present', { skip }, async () => {
  const missing = await run(() => ['apply', 'trim', 'config', 'disable', 'keepOut', 'decal', 'prop', 'scatter', 'cable', 'pipe', 'model', 'geo', 'find', 'themes', 'decals', 'props'].filter(k => !(k in window.__TRAILER__.V.dress)));
  assert.deepEqual(missing, []);
});

test('a room is dressed, drawn and released', { skip }, async () => {
  const r = await run(async () => {
    const T = window.__TRAILER__, V = T.V;
    const D = await room('dress-test-a', { theme: 'industrial', density: 1.5 });
    const s = D.stats;
    const it = D.items.find(i => !i.isDecal && i.shadow) || D.items.find(i => !i.isDecal);
    const c = it.c, l = Math.hypot(c[0], c[2]) || 1;
    T.camera([c[0] - c[0] / l * 3, 1.6, c[2] - c[2] / l * 3], c, 60, { aperture: 0 }); await T.step(1 / 30, 3);
    const on = grab(); D.show(false); T.app.g.cam.cuts++; await T.step(1 / 30, 2); const off = grab(); D.show(true);
    const meshes = D.root.children.map(m => ({ name: m.name, shadow: m.castShadow }));
    const small = D.items.filter(i => !i.isDecal && i.size < 0.4 && i.batch.mesh.castShadow).length;
    let freed = 0; const n = D.root.children.length; for (const m of D.root.children) m.geometry.addEventListener('dispose', () => freed++);
    const root = D.root;
    await room('dress-test-b', false);
    return { s, d: diff(on, off), meshes, small, freed, n, gone: !root.parent, none: V.dressed };
  });
  assert.ok(r.s.props > 5 && r.s.decals > 5, JSON.stringify(r.s));
  assert.ok(r.s.batches <= 6 && r.s.tris <= lv.tris);
  assert.ok(r.d > 0.2, `dressing changes the picture (${r.d})`);
  assert.equal(r.small, 0);
  assert.ok(r.meshes.filter(m => /decals/.test(m.name)).every(m => !m.shadow));
  assert.equal(r.freed, r.n); assert.ok(r.gone); assert.equal(r.none, null);
  assert.deepEqual(mine(), []);
});

test('calls during build and afterwards', { skip }, async () => {
  const r = await run(async () => {
    const T = window.__TRAILER__, V = T.V; let h = {};
    const D = await room('dress-test-c', { auto: false }, ({ dress }) => {
      h.d = dress.decal('poster1', [0, 1.8, -7.9], { normal: '+z' });
      h.s = dress.decal('crack1', [2, 0, 0], { normal: 'up' });
      h.o = dress.decal('oil', [-2, 0, 0], { normal: 'up' });
      h.m = dress.decal('manhole', [0, 0, 2]);
      h.v = dress.decal('vent1', [-4, 2, -8], { normal: [0, 0, 1] });
      h.p = dress.prop('crate', [3, 0, -3], { yaw: 0.4, tag: 'stuff' });
      h.c = dress.cable([-6, 3.5, 0], [6, 3.5, 0], { sag: 0.4 });
      h.l = dress.pipe([[7.9, 0, -6], [7.9, 3, -6], [7.9, 3, 6]]);
      h.x = dress.scatter('can1_down cup_down', { at: [-4, 0, 3], r: 1.5, count: 8, exact: true });
    });
    await Promise.all(Object.values(h).map(x => x.ready));
    const placed = Object.fromEntries(Object.entries(h).map(([k, x]) => [k, x.items.length]));
    T.camera([0, 2, 6], [0, 1, -4], 70, { aperture: 0 }); await T.step(1 / 30, 2);
    const t0 = D.stats.shownTris; D.tag('stuff', false); const t1 = D.stats.shownTris; D.tag('stuff', true);
    h.p.remove(); const t2 = D.stats.shownTris;
    const late = await V.dress.prop('drum', [-3, 0, -3]).ready;
    const late2 = await V.dress.decal('stain', [1, 0, -2]).ready;
    const m = await V.dress.model('mug'); V.root.add(m); T.draw(); m.userData.dispose();
    const g = V.dress.geo.panels(2, 2); const gm = new V.THREE.Mesh(g, V.R.material('metal_dark')); gm.position.set(5, 1.5, -7.9); V.root.add(gm); T.draw();
    return { placed, t0, t1, t2, late: late.placed, late2: late2.placed, model: m.geometry.attributes.position.count };
  });
  for (const [k, n] of Object.entries(r.placed)) assert.ok(n > 0, k);
  assert.equal(r.placed.x, 8);
  assert.ok(r.t1 < r.t0); assert.equal(r.t2, r.t1);
  assert.ok(r.late && r.late2 && r.model > 0);
  assert.deepEqual(mine(), []);
});

test('late placement works on a set that had no dressing', { skip }, async () => {
  const r = await run(async () => {
    const T = window.__TRAILER__, V = T.V;
    await room('dress-test-d', false);
    const h = await V.dress.prop('crate', [0, 0, 0]).ready;
    const cur = V.dress.current; T.draw();
    const n = cur?.stats.props;
    await room('dress-test-e', false);
    return { placed: h.placed, n, gone: !cur.root.parent };
  });
  assert.ok(r.placed && r.n === 1 && r.gone);
});

test('the live guard hides clutter an actor walks into', { skip }, async () => {
  const r = await run(async () => {
    const T = window.__TRAILER__;
    const D = await room('dress-test-f', { theme: 'industrial', density: 1.5, decals: false });
    const it = D.items.find(i => !i.isDecal && i.on === 'floor' && !i.flat && !i.gen && i.box[4] - i.box[1] > 0.4);
    const g = { gen: 1, actors: new Map([['a', { visible: true, alive: true, pos: [it.c[0], 0, it.c[2]], height: 1.8 }]]), cam: { mode: 'follow', cuts: 0 }, props: new Map() };
    D.update(0.2, 0.2, g); const hit = !!it.blocked && !it.shown;
    g.actors.clear(); g.gen = 2; D.update(0.2, 0.2, g);
    return { hit, back: !it.blocked };
  });
  assert.ok(r.hit && r.back);
});

test('trim releases shared resources', { skip }, async () => {
  const r = await run(async () => {
    const T = window.__TRAILER__, V = T.V;
    const held = V.dress.memory().held.length;
    T.app.g.stop(); V.sweep(); V.dress.trim(0);
    return { held, after: V.dress.memory() };
  });
  assert.ok(r.held > 0); assert.deepEqual(r.after.held, []); assert.equal(r.after.texMB, 0);
});

test('the default table keeps off cars and stalls without the owner\'s settings', { skip: skip || (process.env.MX_SETS === 'none' && 'skipped'), timeout: 180000 }, async () => {
  await H.open('dress=debug');
  const r = await run(async () => {
    const T = window.__TRAILER__, V = T.V, D = V.dress, apply = D.apply;
    D.apply = (ctx, s) => { const base = ctx.g.env.sets[ctx.def.id]; base.env = { ...base.env, dress: undefined }; ctx.def = { ...ctx.def, env: { ...ctx.def.env, dress: undefined } }; return apply(ctx, s); };
    await T.sandbox('fin-street', { cast: '' });
    D.apply = apply;
    const { safe, L } = V.dressed.debug, S = L.soup;
    const over = p => safe.things.some(({ c }) => { const x = p[0] - c.x, z = p[2] - c.z; return Math.abs(x * c.cos - z * c.sin) < c.hx && Math.abs(x * c.sin + z * c.cos) < c.hz && p[1] > c.y0 + 0.1 && p[1] < c.y1 + 1; });
    const stall = T.app.g.setDef.colliders.find(c => c.tag === 'cover' && c.mat === 'wood' && c.box[0] > 14);
    const hit = S.below(stall.box[0], 4, stall.box[2], 4);
    return { things: safe.things.length, keep: V.dressed.config.keepOut.length, bad: V.dressed.items.filter(i => !i.owner && over(i.isDecal ? i.c : i.pivot)).map(i => i.id || i.d.id), stall: hit ? hit.y : 0, n: V.dressed.items.length };
  });
  assert.equal(r.keep, 0); assert.ok(r.things > 20 && r.n > 50);
  assert.ok(r.stall > 0.6, 'stall geometry was collected');
  assert.deepEqual(r.bad, []);
});

test(process.env.MX_SETS === 'all' ? 'every set dresses within budget' : 'sampled sets dress within budget', { skip: skip || (process.env.MX_SETS === 'none' && 'skipped'), timeout: 1800000 }, async t => {
  const sets = pickSets(await allSets(), process.env.MX_SETS || SAMPLE);
  if (!process.env.MX_SETS) assert.equal(sets.length, SAMPLE.split(',').length);
  const bad = [], seen = []; let n = 0, dressed = 0;
  await H.open();
  for (const s of sets) {
    if (++n % 12 === 0) await H.open();
    const before = H.errors.length;
    const r = await surveySet(H.page, s.id, s.variant); seen.push(r);
    const errs = H.errors.slice(before).filter(e => /dress/i.test(e)).concat(r.faults.filter(f => /dress/.test(f)));
    if (errs.length) bad.push(`${s.id}: ${errs[0].slice(0, 200)}`);
    const own = s.def?.env?.dress, want = own === false ? false : own && TABLE[s.id] === false ? own : TABLE[s.id];
    if (want === false && r.stats) bad.push(`${s.id}: should be left alone`);
    if (!r.stats) { if (want && want.theme !== 'fine' && !own) bad.push(`${s.id}: not dressed`); continue; }
    dressed++;
    const st = r.stats;
    if (r.bad) bad.push(`${s.id}: non-finite geometry`);
    if (st.batches > 15) bad.push(`${s.id}: ${st.batches} draw calls`);
    if (st.tris + st.decalTris > (lv.tris + lv.dtris) * 1.05) bad.push(`${s.id}: ${st.tris + st.decalTris} triangles`);
    if (st.unsafe) bad.push(`${s.id}: ${st.unsafe} items on anchors`);
    if (st.inArena) bad.push(`${s.id}: ${st.inArena} items where fights happen`);
    if ((s.id === 'gov-roof' || s.variant === 'bricked') && !st.arenas) bad.push(`${s.id}: no fighting floor`);
    if (s.id === 'lafayette' && s.variant === 'night' && st.arenas) bad.push('lafayette:night took another variant\'s fight');
    if (s.id === 'gov-lobby' && s.variant === 'wrecked') {
      if (st.tris + st.decalTris > (lv.tris + lv.dtris) * 0.55) bad.push(`gov-lobby:wrecked costs ${st.tris + st.decalTris} triangles`);
      if (!r.layers['d:soot'] || !r.layers.litter) bad.push('gov-lobby:wrecked lacks soot or debris');
    }
  }
  t.diagnostic(`${dressed} of ${sets.length} sets dressed`);
  if (process.env.MX_REPORT) writeFileSync(process.env.MX_REPORT, JSON.stringify(seen, null, 1));
  assert.deepEqual(bad, []);
});
