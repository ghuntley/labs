// Builds every friday and morning place, in each variant and at three detail levels, against a stub renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const G = new URL('../../../games/the-hangover/', import.meta.url);
const THREE = await import(new URL('vendor/three.js', G));
const { PLACES, MODELS, loadChapter } = await import(new URL('js/core/registry.js', G));
const { CHAPTERS } = await import(new URL('js/core/chapters.js', G));
const { SURFACES } = await import(new URL('js/core/catalog.js', G));
const { Kit } = await import(new URL('js/story/morning/arch/kit.js', G));
const own = { ...(await import(new URL('js/story/friday/places.js', G))).places, ...(await import(new URL('js/story/morning/places.js', G))).places };

// A canvas that accepts anything.
const grad = { addColorStop() {} };
const ctx2d = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) }) : /Gradient|Pattern/.test(k) ? () => grad : k === 'measureText' ? s => ({ width: String(s).length * 8 }) : () => {}, set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => ctx2d }) };

// Stand-in pieces with the names and material slots of the real kit.
const glb = readFileSync(new URL('assets/morning/kit.glb', G)), J = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
const scene = new THREE.Group(), tri = new THREE.PlaneGeometry(0.5, 0.5);
for (const i of J.scenes[0].nodes) {
  const n = J.nodes[i], node = new THREE.Group(); node.name = n.name; scene.add(node);
  const walk = nd => { if (nd.mesh !== undefined) for (const p of J.meshes[nd.mesh].primitives) node.add(new THREE.Mesh(tri, Object.assign(new THREE.MeshStandardMaterial(), { name: J.materials[p.material].name }))); for (const c of nd.children || []) walk(J.nodes[c]); };
  walk(n);
}
const assets = { gltf: async () => ({ scene }) };

const EXTRA = 'lampshade skin wax ceramic lacquer copper frosted_glass tinted_glass pool_water neon'.split(' ');
const handle = () => ({ obj: new THREE.Object3D(), set() {}, remove() {} });
const finite = (v, what) => assert.ok(v.every(Number.isFinite), `${what} is not finite: ${v}`);
function renderer(detail) {
  const mats = new Map();
  return {
    q: { detail }, camera: new THREE.PerspectiveCamera(), setEnv() {},
    surface(id, p = {}) { assert.ok(SURFACES.includes(id) || EXTRA.includes(id), `unknown surface ${id}`); const k = id + JSON.stringify(p); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: p.color || '#888888' })); return mats.get(k); },
    treat: m => m, light(l) { finite(l.pos, 'light'); return handle(); }, shaft(s) { finite([...s.from, ...s.to], 'shaft'); return handle(); },
    decal(kind, pos, n) { finite([...pos, ...n], `decal ${kind}`); return handle(); }, clutter: () => handle(), haze: () => handle(),
  };
}
const props = { has: () => false, create: () => null, item: () => null };
const people = { crowd: () => ({ root: new THREE.Group(), update() {}, dispose() {} }) };

const missing = new Set(), piece = Kit.prototype.piece;
Kit.prototype.piece = function (name, ...a) { const ok = piece.call(this, name, ...a); if (!ok && this.d > 0) missing.add(name); return ok; };

for (const id of Object.keys(own)) test(`${id} builds`, async () => {
  const base = PLACES[id], mod = await base.view();
  for (const variant of ['', ...Object.keys(base.variants || {})]) for (const detail of variant ? [2] : [0, 1, 2]) {
    const v = base.variants?.[variant] || {}, def = { ...base, ...v, variant, env: { ...base.env, ...v.env } };
    const R = renderer(detail), root = new THREE.Group(), V = { R, q: R.q, props, THREE };
    const api = await mod.build({ V, R, THREE, root, def, variant, g: { lookId: def.look }, q: R.q, assets, people, props });
    let n = 0;
    root.traverse(o => { if (!o.isMesh) return; n++; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 97) if (!Number.isFinite(p[i])) assert.fail(`${o.name} has broken geometry`); });
    assert.ok(n > 0, 'nothing was built');
    for (const c of Object.values(api.cues)) c(1);
    api.update(0.1, {}); api.update(0.1, {});
    api.dispose();
  }
  assert.deepEqual([...missing], [], 'pieces missing from kit.glb');
});

test('movable models build', async () => {
  const R = renderer(2), V = { R, q: R.q, props, THREE };
  for (const [name, load] of Object.entries(MODELS)) if (/^(mor|fri)-/.test(name)) {
    const o = (await load())(V, { size: [1, 2, 0.1], data: { double: true, style: 'villa' } });
    o.userData.update?.(0.1, { open: 0.5 }); o.userData.dispose?.();
  }
});

test('every photo has its picture', async () => {
  for (const c of CHAPTERS.filter(c => c.act === 'morning')) for (const p of (await loadChapter(c.id)).photos || []) assert.ok(p.art && existsSync(new URL(p.art, G)), `${c.id}/${p.id}`);
});
