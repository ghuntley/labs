// The look of the courses: composed cyberspace sectors and what they cost to draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Course, COURSES } from '../../games/neuromancer/core/course.js';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';
import { makeNoise, LITE } from '../../games/neuromancer/js/gfx/materials.js';
import { QUALITY } from '../../games/neuromancer/js/gfx/quality.js';
import { Renderer } from '../../games/neuromancer/js/gfx/renderer.js';
import { Fx } from '../../games/neuromancer/js/gfx/fx.js';
import { CourseView } from '../../games/neuromancer/js/gfx/course.js';
import { THEMES } from '../../games/neuromancer/js/gfx/course/matrix.js';
import * as M from '../../games/neuromancer/js/gfx/course/monuments.js';

// A browser just real enough for the loaders.
const missing = [];
globalThis.fetch = async url => {
  const f = fileURLToPath(String(url).split('?')[0]);
  if (!existsSync(f)) { missing.push(f); return new Response('', { status: 404 }); }
  return new Response(readFileSync(f));
};
globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} });
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
makeNoise();

function stub(tier = 'min') {
  const R = Object.create(Renderer.prototype), q = { ...QUALITY[tier] };
  LITE.on = !!q.lite;
  const r = { capabilities: { getMaxAnisotropy: () => 4 }, autoClear: true, coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, setRenderTarget() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, render() {}, clear() {}, shadowMap: {} };
  Object.assign(R, { tier, q, r, post: { type: THREE.HalfFloatType, env: null }, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1500), sun: new THREE.DirectionalLight(), lights: [],
    grade: {}, fx: {}, sunDir: new THREE.Vector3(0, 1, 0), lamps: [], extra: [], env: async () => null });
  return R;
}

const build = async (id, tier = 'medium') => { const R = stub(tier), c = new Course(id); return new CourseView(R, new Fx(R.scene, 0.5)).load(c); };
const tris = g => { let n = 0; g.traverseVisible(o => { if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : o.geometry.isInstancedBufferGeometry ? o.geometry.instanceCount : 1); }); return n; };
const sectors = () => { const seen = new Map(); for (const [id, d] of Object.entries(COURSES)) if (d.kind === 'matrix' && !seen.has(d.raid ? 'raid' : d.theme)) seen.set(d.raid ? 'raid' : d.theme, id); return [...seen.values()]; };

test('monuments are sound geometry', () => {
  for (const [name, f] of Object.entries(M)) {
    const g = f(1), P = g.attributes.position.array, N = g.attributes.normal.array;
    assert.ok(P.length > 0 && P.every(Number.isFinite) && N.every(Number.isFinite), name);
    assert.ok(g.index.count / 3 < 20000, `${name}: ${g.index.count / 3} triangles`);
  }
});

test('every sector of cyberspace has a monument and a restrained palette', async () => {
  const chroma = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return Math.max(...v) - Math.min(...v); };
  for (const [k, th] of Object.entries(THEMES)) for (const c of th.cols) assert.ok(chroma(c) < 0.75, `${k}: ${c}`);
  for (const id of sectors()) {
    const cv = await build(id);
    assert.ok(cv.heroes.length > 0, id);
    let worst = 0;
    for (let f = 0; f <= 1; f += 0.25) { cv.c.s = Math.min(cv.c.len, 1600) * f; cv.update(0.016, { snap: true }); worst = Math.max(worst, tris(cv.group)); }
    assert.ok(worst < 160000, `${id}: ${worst} triangles on medium`);
    cv.dispose();
  }
  assert.deepEqual(missing, []);
});

test('rebuilt craft keep their fittings and stay within budget', async () => {
  const { Kit } = await import('../../games/neuromancer/js/gfx/course/kit.js');
  const want = { c_icebreaker: ['eng0', 'trail0', 'trail1', 'gun0', 'gun1'], c_kuang: ['eng0', 'trail0', 'gun0'], c_nightwing: ['trail0', 'trail1'], c_scooter: ['eng0'], c_trike: ['seat0', 'seat1', 'exh0', 'exh1'], c_cart: ['seat0', 'seat1', 'spark'], c_trike2: [] };
  const kit = await Kit.load(stub('high'), Object.keys(want));
  for (const [n, marks] of Object.entries(want)) {
    for (const m of marks) assert.ok(kit.mark(n, m, null), `${n}: ${m}`);
    assert.ok(kit.models[n].tris > 5000 && kit.models[n].tris < 30000, `${n}: ${kit.models[n].tris}`);
  }
  for (const n of ['c_trike', 'c_cart']) assert.ok(Math.abs(kit.models[n].box.min.y) < 0.02, `${n} stands on the ground`);
  kit.dispose();
});
