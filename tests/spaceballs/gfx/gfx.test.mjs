// The rendering modules keep every promise of the baseline, find all their textures and build without a browser.
//   node --test tests/spaceballs/gfx/gfx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Stand-ins for images and canvases: an image loads when its file exists, and drawing is swallowed.
const missing = [];
globalThis.Image = class { width = 512; height = 512; set src(u) { const f = fileURLToPath(u.split('?')[0]); queueMicrotask(() => { if (existsSync(f)) this.onload(); else { missing.push(f); this.onerror(); } }); } };
const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
const grad = { addColorStop() {} };
function context(canvas) {
  const own = { canvas, measureText: t => ({ width: String(t).length * 10, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }), getImageData: (x, y, w, h) => pixels(w, h), createImageData: (w, h) => pixels(w, h),
    createLinearGradient: () => grad, createRadialGradient: () => grad, createConicGradient: () => grad, createPattern: () => ({ setTransform() {} }), getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), isPointInPath: () => false, getLineDash: () => [] };
  return new Proxy(own, { get: (o, k) => (k in o ? o[k] : typeof k === 'symbol' ? undefined : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
globalThis.document = { createElement: () => { const c = { width: 300, height: 150, style: {}, addEventListener() {} }; c.getContext = () => (c.ctx ||= context(c)); return c; } };

const G = new URL('../../../games/spaceballs/js/gfx/', import.meta.url).href, A = new URL('../../../games/spaceballs/assets/gfx/', import.meta.url);
const load = f => import(G + f);
const base = JSON.parse(readFileSync(new URL('./baseline.json', import.meta.url)));
const THREE = await load('three.js'), M = await load('materials.js'), { Builder, ALL_DECALS, PROFILES, FONTS } = await load('build.js');
const { LOOKS, resolveLook } = await load('looks.js'), { SKIES } = await load('baked.js'), { QUALITY, LEVELS } = await load('renderer.js'), { Post } = await load('post.js');
const { LIB, ALIAS, canon } = await load('library.js'), { Sky } = await load('sky.js'), { greybox } = await load('greybox.js');
const { rooms } = await import('./gallery.js');

const tier = l => { const q = QUALITY[l]; Object.assign(M.settings, { detail: !!q.detail, maps: l !== 'min', msaa: q.msaa > 0, mirror: q.mirror }); M.setRelief(q.pom); return q; };
const builder = (def, id, l = 'high') => { const q = tier(l), look = resolveLook(def.look); return new Builder({ R: { q, cam: new THREE.PerspectiveCamera(), sunDir: new THREE.Vector3(0, 1, 0), sun: new THREE.DirectionalLight(), stages: new Set(), lights: [] }, look }, def, id, look); };
function sound(B, what) {
  let n = 0;
  B.root.traverse(o => {
    const p = o.geometry?.attributes?.position; if (!p) return; n++;
    for (const [k, a] of Object.entries(o.geometry.attributes)) for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i])) assert.fail(`${what}: ${o.name || o.material?.type} has a bad ${k}`);
  });
  for (const l of B.lights) assert.ok(Number.isFinite(l.pos.x + l.pos.y + l.pos.z + l.i + l.range), `${what}: bad light`);
  return n;
}

test('baseline exports, methods, uniforms and names survive', async () => {
  for (const [f, names] of Object.entries(base.exports)) { const m = await load(f); for (const n of names) assert.ok(n in m, `${f} ${n}`); }
  for (const [k, names] of Object.entries(base.methods)) { const [f, c] = k.split(':'), m = await load(f); for (const n of names) assert.ok(n in m[c].prototype, `${c}.${n}`); }
  for (const n of base.U) assert.ok(M.U[n], n);
  for (const n of base.look) assert.ok(M.look[n], n);
  for (const n of base.settings) assert.ok(n in M.settings, n);
  for (const n of base.materials) assert.ok(M.MATERIALS.includes(n), n);
  for (const n of base.skies) assert.ok(SKIES[n], n);
  for (const n of base.looks) assert.ok(LOOKS[n], n);
  for (const n of base.decals) assert.ok(ALL_DECALS.includes(n), n);
  assert.deepEqual(LEVELS, base.levels);
  for (const l of LEVELS) for (const n of base.quality) assert.ok(n in QUALITY[l], `${l}.${n}`);
  const P = new Post({}, QUALITY.high); for (const n of base.grade) assert.ok(P.grade[n], n); P.dispose();
});

test('every surface builds on every tier', async () => {
  for (const l of ['high', 'low', 'min']) {
    tier(l);
    for (const n of [...M.MATERIALS, ...Object.keys(ALIAS)]) {
      const m = await M.material(n); assert.ok(m?.isMaterial, n);
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
      m.onBeforeCompile(sh, {});
      assert.doesNotMatch(sh.fragmentShader + sh.vertexShader, /undefined|NaN|\[object/, n);
    }
  }
  for (const n of Object.keys(LIB)) assert.ok(M.isTex(n), n);
  for (const a of Object.keys(ALIAS)) assert.ok(M.MATERIALS.includes(canon(a)), a);
  assert.deepEqual(missing, []);
});

test('every look resolves and has its sky', async () => {
  const sky = new Sky();
  for (const [id, L] of Object.entries(LOOKS)) {
    for (const s of [L.sky, L.ibl]) if (s && !['space', 'grad', 'cyber'].includes(s)) assert.ok(SKIES[s], `${id}: ${s}`);
    const r = await sky.set(resolveLook(id));
    assert.ok(Number.isFinite(r.power + r.dir.x + r.dir.y + r.sun.r + r.zen.g + r.hor.b), id);
  }
  assert.equal(resolveLook({ base: 'rv', exp: 3 }).exp, 3);
  assert.equal(resolveLook('nowhere').id, 'studio');
  assert.deepEqual(missing, []);
});

test('fonts and credits ship', () => {
  for (const f of [...Object.keys(FONTS).map(n => `fonts/${n}.woff2`), 'fonts/OFL.txt', 'CREDITS.md']) assert.ok(existsSync(new URL(f, A)), f);
});

test('every dressing tool builds sound geometry', async () => {
  for (const l of ['high', 'min']) {
    const B = builder({ look: 'bridge', room: [-10, 0, -10, 10, 6, 10], marks: {} }, 'all', l), path = [[0, 1, 0], [2, 1, 0], [2, 3, 1]], sq = [[0, 0], [1, 0], [1, 1], [0, 1]], area = [-8, -8, 8, 8];
    B.room(20, 6, 20, { floor: 'deckplate', wall: 'panel', ceil: 'ceiling', trim: true, mirror: true });
    B.frame(1, 0, 1, { yaw: 0.5, rx: 0.2 }, () => B.box('hull', 0, 0, 0, 1, 1, 1));
    B.beam('steel', path[0], path[1]); B.beam('steel', path[0], path[2], 0.1, 0xffffff, { w: 0.2, d: 0.1 }); B.tube('steel', path); B.tube('steel', path, 0.1, undefined, { hard: true });
    B.torus('gold', 0, 1, 0, 1, 0.1); B.torus('gold', 0, 1, 0, 1, 0.1, undefined, { upright: true, arc: 3 }); B.lathe('brass', 0, 0, 0, [[0, 0], [0.5, 0], [0.3, 1], [0, 1]]);
    B.extrude('paint', 0, 0, 0, sq, 0.2, undefined, { holes: [[[0.4, 0.4], [0.6, 0.4], [0.6, 0.6]]], bevel: 0.02 }); B.wedge('paint', 0, 0, 0, 1, 1, 2); B.cushion('vinyl', 0, 0, 0, 1, 0.3, 1);
    B.surface('fabric', 4, 4, (u, v) => [u, Math.sin(u * 3) * 0.1, v]); B.sweep('paint', path, sq); B.arch('ivory', 0, 0, 0, 1, 0.2, 0.3); B.stairs('concrete', 0, 0, 0, 2, 1, 2, 5);
    for (const profile of Object.keys(PROFILES)) B.trim('paint', [[0, 0, 0], [3, 0, 0], [3, 0, 3]], { profile });
    B.moulding('paint', 10, 10, 0); B.border('gold', 0, 2, 0, 0, 2, 1); B.panels('panel', 0, 0, 0, 0, 6, 3, { inset: 0.02, jitter: 0.02 });
    B.seam(path[0], path[1]); B.seams(0, 1, 0, 0, 4, 2); B.bolts(path[0], path[1]); B.ribs('paint', 10, 5, 12, { knee: 1 }); B.railing([0, 0, 0], [5, 0, 0]);
    B.pipe(path, 0.1, { valve: true, wall: [0, 0, -0.2], band: 0xff0000 }); B.pipes(path); B.cable(path[0], path[2], { ribs: 10 }); B.cable(path, null); B.cables(path[0], path[2]); B.floorCable([0, 0], [4, 3]); B.duct(path);
    B.vent(0, 2, 0, 0, 1, 1, { glow: 0xff8000 }); B.hatch(0, 2, 0, 0, 1, 1, { label: 'HATCH' }); B.junction(0, 2, 0, 0, { down: 1 }); B.greebles(0, 2, 0, 0, 4, 2); B.greebles(0, 0, 0, 0, 4, 2, { rx: -Math.PI / 2 });
    for (const kind of ['desk', 'stand', 'wall', 'bank']) B.console(0, 0, 0, 0, { kind, light: true });
    for (const kind of ['cargo', 'wood', 'case']) B.crate(0, 0, 0, 1, { kind });
    B.crates(0, 0, 0); B.barrel(0, 0, 0); B.barrel(0, 0, 0, { lying: true }); B.canister(0, 0, 0); B.shelf(0, 0, 0);
    for (const kind of ['office', 'galley', 'tech', 'royal', 'bar']) B.tabletop(0, 1, 0, 1, 0.5, { kind });
    for (const kind of ['boulder', 'slab', 'spire', 'shard', 'asteroid']) B.rock(0, 0, 0, 1, { kind });
    for (const kind of ['bush', 'dry', 'tuft']) B.bush(0, 0, 0, 1, { kind });
    B.rocks(5, area); B.scrub(5, area); B.grime(area);
    for (const t of ['hangar', 'cargo', 'workshop', 'camp', 'desert', 'rubble']) B.clutter(t, area, 6);
    B.curtain(0, 3, 0, 0, 3, 3, { gather: 0.5 }); B.rug(0, 0, 3, 2);
    for (const k of ALL_DECALS) { B.decal(k, 1, 1); B.wallDecal(k, 1, 2, 10, Math.PI); }
    for (const style of ['stencil', 'paint', 'hull', 'label', 'warning', 'danger', 'plate', 'brass', 'tape', 'readout', 'lit']) B.stencil('DECK ' + style, 0, 2, 0, 0, 1, { style });
    B.stencil('FLOOR', 0, 0, 0, 0, 2, { flat: true }); B.hazard([0, 0, 0], [3, 0, 0]);
    for (const k of ['pool', 'rect', 'wash', 'halo', 'cone']) B.card(k, 0, 1, 0, 0, 1, 1, 0xffffff, 0.3, { flicker: 'faulty' });
    B.halo(0, 1, 0); B.pool(0, 0); B.lightStrip([0, 1, 0], [3, 1, 0]);
    for (const k of ['panel', 'strip', 'dome', 'pendant', 'cage', 'chandelier', 'sconce', 'bulkhead', 'tube', 'beacon', 'floor', 'post', 'bollard', 'brazier', 'desk']) B.fixture(k, 0, 3, 0, { floor: 0 });
    for (const style of ['neon', 'lightbox', 'plaque', 'marquee', 'screen']) B.sign(['OPEN', 'LATE'], 0, 2, 0, 2, 1, { style });
    B.sign('PLAIN', 0, 2, 0, 2, 1, { font: 'bold {s}px serif', border: '#fff' }); B.monitor('m', 0, 2, 0, 2, 1);
    B.light(0, 3, 0, 0xffffff, 5, 10, false, { pulse: 2, pri: 1 }); B.shaft([0, 5, 0], [0, 0, 0]); B.lighting({ key: 0.8 });
    await B.finish();
    assert.ok(sound(B, l) > 10);
    assert.ok(B.stageInfo().room && B.stageInfo().ground);
    for (const t of B.ticks) t(0.016, {});
    B.dispose();
  }
});

test('showrooms and the greybox build', async () => {
  for (const [id, R] of Object.entries(rooms)) { const B = builder(R.def, id, 'medium'); await R.build(B, R.def); await B.finish(); assert.ok(sound(B, id) > 0, id); B.dispose(); }
  const def = { look: 'office', room: [-5, 0, -5, 5, 4, 5], bounds: [-5, -5, 5, 5], marks: {} }, B = builder(def, 'grey', 'low');
  await greybox(B, def); await B.finish(); assert.ok(sound(B, 'greybox') > 0); B.dispose();
});
