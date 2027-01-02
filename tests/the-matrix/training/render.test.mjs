// Rendering setup of the training sets: relief maps, surface finish, dressing and lighting switches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { MeshoptDecoder } from '../../../games/the-matrix/vendor/addons/libs/meshopt_decoder.module.js';
import { sets } from '../../../games/the-matrix/acts/training/index.js';
import { PBR_KINDS, hasRelief, maps, surface, scatter, useRenderer } from '../../../games/the-matrix/acts/training/view/pbr.js';
import { spots } from './spots.mjs';

await MeshoptDecoder.ready;
const GAME = new URL('../../../games/the-matrix/', import.meta.url);
const ASSETS = new URL('assets/training/', GAME);

function glb(id) {
  const buf = readFileSync(new URL(id + '.glb', ASSETS)), jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl));
  const bin = new Uint8Array(buf.buffer, buf.byteOffset + 28 + jl, buf.readUInt32LE(20 + jl));
  const read = i => {
    const A = J.accessors[i], e = J.bufferViews[A.bufferView].extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
    return new ({ 5126: Float32Array, 5120: Int8Array, 5123: Uint16Array, 5125: Uint32Array })[A.componentType](out.buffer);
  };
  const nodes = J.nodes.filter(n => n.mesh !== undefined).map(n => ({ name: n.name, extras: n.extras || {}, at: n.translation || [0, 0, 0],
    prims: J.meshes[n.mesh].primitives.map(p => ({ mat: J.materials[p.material]?.name || '', tris: J.accessors[p.indices].count / 3, pos: () => read(p.attributes.POSITION), nrm: () => read(p.attributes.NORMAL), idx: () => read(p.indices) })) }));
  return { nodes, bytes: buf.length };
}
const MODELS = Object.fromEntries(Object.keys(sets).map(id => [id, glb(id)]));

// What a material's hook makes of the stock shader.
function compile(m) {
  const L = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader };
  m.onBeforeCompile(sh); return sh;
}

test('relief surfaces pack height into the normal map and keep the chunks parallax needs', () => {
  useRenderer(null, {});
  for (const kind of PBR_KINDS) {
    const T = maps(kind, 0), B = T.nrm.image.data, C = T.orm.image.data;
    let lo = 255, hi = 0, rlo = 255, rhi = 0;
    for (let i = 0; i < B.length; i += 4) { lo = Math.min(lo, B[i + 2]); hi = Math.max(hi, B[i + 2]); rlo = Math.min(rlo, C[i + 1]); rhi = Math.max(rhi, C[i + 1]); }
    assert.ok(rhi - rlo > 10, `${kind}: roughness varies`);
    if (!hasRelief(kind)) { assert.ok(lo > 100, `${kind}: plain normals`); continue; }
    assert.ok(lo < 10 && hi > 245, `${kind}: height spans the range`);
    const m = surface(kind, { tile: 2, detail: 2, hook: { key: 't', surf: 'roughnessFactor*=.9;', normal: 'normal=normalize(normal);' } });
    assert.ok(m.userData.pom.depth > 0.004 && m.userData.pom.depth < 0.2, `${kind}: depth ${m.userData.pom.depth}`);
    assert.deepEqual(JSON.parse(JSON.stringify(m.userData.pom)), m.userData.pom);
    for (const t of [m.map, m.roughnessMap, m.aoMap]) assert.ok(t.repeat.equals(m.normalMap.repeat), `${kind}: maps share UVs`);
    const f = compile(m).fragmentShader;
    for (const c of ['map_fragment', 'normal_fragment_begin', 'normal_fragment_maps', 'lights_fragment_begin']) assert.ok(f.includes(`#include <${c}>`), `${kind}: ${c}`);
    // Without marching the packed channel is still read as height.
    const off = surface(kind, { tile: 2, detail: 0 });
    assert.equal(off.userData.pom, undefined); assert.match(compile(off).fragmentShader, /mapN\.z = sqrt/);
  }
  assert.ok(surface('chitin', { detail: 2 }).normalMap && surface('chitin', { detail: 2 }).roughnessMap, 'medium keeps its maps');
  assert.equal(surface('chitin', { cut: false, tile: 2 }).userData.pom.silhouette, false);
});

test('scattering is left to the shared finish when the renderer has it', () => {
  const own = m => compile(m).fragmentShader.includes('uniform vec4 pbSss');
  const hook = { key: 'h', emit: 'pbSSS=.5;' };
  useRenderer({ ext: {} }, {});
  const a = surface('leaf', { finish: { sss: 0.8 }, hook });
  assert.ok(own(a)); assert.equal(a.userData.finish.sss, 0.8);
  assert.match(compile(surface('leaf', { finish: { sss: 0.8 }, hook, detail: 0 })).fragmentShader, /float pbSSS/);
  useRenderer({ ext: { finish() {}, live: { sss: 1 } } }, {});
  const b = surface('leaf', { finish: { sss: 0.8, thin: 1 }, gain: 1.2, hook });
  assert.ok(!own(b)); assert.equal(b.userData.finish.sss, 0.96); assert.equal(b.userData.finish.thin, 1);
  assert.match(compile(b).fragmentShader, /float pbSSS/);
  const c = scatter(new THREE.MeshStandardMaterial(), 0.9, { gain: 2 });
  assert.equal(c.userData.finish.sss, 1); assert.ok(own(c), 'strength beyond 1 is added');
  assert.equal(surface('ripple').userData.finish, false);
  useRenderer(null, { handheld: true });
  assert.equal(maps('hose', 2, true).map.image.width, 256, 'phones bake smaller maps');
  useRenderer(null, {});
});

test('every set scales its surface finish and keeps the shared lighting on', () => {
  for (const [id, d] of Object.entries(sets)) {
    const e = d.env, f = e.finish;
    for (const k of ['imperfect', 'weather', 'wear']) assert.ok(f?.[k] >= 0 && f[k] <= 2, `${id}: finish.${k}`);
    for (const k of ['fog', 'gi', 'ao', 'vol', 'fill', 'bloom', 'dof', 'contact', 'hdri']) assert.ok(e[k] !== false && e[k] !== 0, `${id} switches ${k} off`);
    assert.ok(!(e.bloom > 0.15), `${id}: bloom stays subtle`);
  }
  assert.ok(sets['neb-core'].env.finish.weather > 1 && sets.construct.env.finish.weather < 0.5);
});

test('sets carry decals and clutter, and detail scales with the tier', () => {
  for (const f of readdirSync(ASSETS).filter(f => f.startsWith('decal_'))) assert.equal(readFileSync(new URL(f, ASSETS)).subarray(8, 12).toString(), 'WEBP');
  for (const [id, { nodes, bytes }] of Object.entries(MODELS)) {
    assert.ok(bytes < 2.5e6, `${id} is ${bytes} bytes`);
    const prims = nodes.flatMap(n => n.prims);
    for (const p of prims) if (p.mat.startsWith('rt_decal_')) for (const s of ['', '_n']) assert.ok(statSync(new URL(`${p.mat.slice(3)}${s}.webp`, ASSETS)).size > 0);
    for (const n of nodes) if (/^(fine|clutter)\d/.test(n.name)) {
      assert.equal(n.extras.mx_detail, +n.name.match(/\d/)[0], `${id}/${n.name}`); assert.ok(n.extras.nogi);
    }
    if (id === 'construct') continue;   // an empty void with a few pieces of furniture
    assert.ok(prims.some(p => p.mat.startsWith('rt_decal_')) || id === 'tr-pods', `${id} has decals`);
    assert.ok(nodes.some(n => n.name.startsWith('clutter') || n.name === 'litter'), `${id} has clutter`);
  }
});

test('clutter stays off anchors and props', () => {
  const S = spots();
  assert.deepEqual(JSON.parse(readFileSync(new URL('spots.json', import.meta.url), 'utf8')), S, 'run spots.mjs and rebuild');
  const bad = new Set();
  for (const [id, { nodes }] of Object.entries(MODELS)) {
    const gap = id === 'neb-cockpit' ? 0.4 : 0.5;
    for (const n of nodes) if (n.name.startsWith('clutter')) for (const p of n.prims) {
      const P = p.pos();
      for (const [x, y, z] of S[id]) for (let i = 0; i < P.length; i += 3) {
        const px = P[i] + n.at[0], py = P[i + 1] + n.at[1], pz = P[i + 2] + n.at[2];
        if (py < y - 0.5 || py > y + 2.2) continue;
        if (Math.hypot(px - x, pz - z) < gap) { bad.add(`${id}/${n.name}: clutter at ${px.toFixed(2)}, ${pz.toFixed(2)} crowds ${x}, ${z}`); break; }
      }
    }
  }
  assert.deepEqual([...bad], []);
});

test('flat walls and floors keep flat normals beside bevelled edges', () => {
  // Custom normals on bevels once made the exporter smooth every plain box in the same mesh.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (const id of ['construct', 'dojo', 'neb-core', 'neb-mess', 'neb-quarters', 'tr-infirmary', 'tr-jump', 'tr-restaurant', 'tr-street']) {
    let all = 0, bent = 0;
    for (const p of MODELS[id].nodes.flatMap(m => m.prims)) {
      const P = p.pos(), N = p.nrm(), I = p.idx();   // normals are four signed bytes per vertex
      for (let t = 0; t < I.length; t += 3) {
        a.fromArray(P, I[t] * 3); b.fromArray(P, I[t + 1] * 3).sub(a); c.fromArray(P, I[t + 2] * 3).sub(a);
        n.crossVectors(b, c); const area = n.length() / 2; if (area < 0.25) continue;
        n.normalize(); if (Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) < 0.999) continue;
        all += area;
        for (let k = 0; k < 3; k++) { const o = I[t + k] * 4; if ((n.x * N[o] + n.y * N[o + 1] + n.z * N[o + 2]) / 127 < 0.95) { bent += area; break; } }
      }
    }
    assert.ok(all > 0 && bent / all < 0.02, `${id}: ${(100 * bent / all).toFixed(1)}% of flat surface has bent normals`);
  }
});

test('scanned surfaces named by the models ship with their maps and credits', async () => {
  const { SCANS, scanFiles, scanId, scanCaps, scanMat } = await import('../../../games/the-matrix/acts/training/view/scans.js');
  const credits = readFileSync(new URL('CREDITS.md', ASSETS), 'utf8'), used = new Set();
  for (const [id, { nodes }] of Object.entries(MODELS)) for (const n of nodes) for (const p of n.prims) {
    const s = scanId(p.mat); if (!s) continue; used.add(s);
    assert.ok(SCANS[s], `${id}: ${s} is not packed (run scans.py --sync)`);
  }
  for (const f of readdirSync(new URL('acts/training/view/', GAME))) for (const m of readFileSync(new URL('acts/training/view/' + f, GAME), 'utf8').matchAll(/S\.scans\(\[([^\]]*)\]/g)) for (const [, s] of m[1].matchAll(/'(\w+)'/g)) { used.add(s); assert.ok(SCANS[s], `${f}: ${s}`); }
  for (const [id, K] of Object.entries(SCANS)) {
    assert.ok(used.has(id), `${id} ships unused`);
    assert.ok(credits.includes('polyhaven.com/a/' + K.src), `${id} is credited`);
    for (const f of scanFiles(id)) assert.equal(readFileSync(new URL(f, GAME)).subarray(8, 12).toString(), 'WEBP');
    const t = () => new THREE.Texture(), m = scanMat(id, { c: t(), n: t(), o: t() }, { macro: 0.3 }, { detail: 3 });
    assert.ok(m.map.repeat.equals(m.normalMap.repeat)); assert.match(compile(m).fragmentShader, /scMacro/);
    assert.ok(scanMat(id, null).color.r > 0, 'a flat stand-in when maps fail');
  }
  assert.ok(scanCaps({ detail: 2, handheld: true })[0] <= 512 && scanCaps({ detail: 0 })[1] === 0, 'phones and min hold less');
});

test('the main deck keeps its handheld geometry near the first release', () => {
  const at = tier => MODELS['neb-core'].nodes.filter(n => !(n.extras.mx_detail > tier) && !(n.extras.tr_below <= tier)).reduce((s, n) => s + n.prims.reduce((a, p) => a + p.tris, 0), 0);
  assert.ok(at(2) < 150000, `medium ${at(2)}`); assert.ok(at(3) > at(2));
});

test('scanned props and hung pictures ship with their maps and credits', async () => {
  const { propFiles, propId } = await import('../../../games/the-matrix/acts/training/view/scans.js');
  const credits = readFileSync(new URL('CREDITS.md', ASSETS), 'utf8'), webp = f => readFileSync(new URL(f, GAME)).subarray(8, 12).toString();
  const used = new Set();
  for (const { nodes } of Object.values(MODELS)) for (const n of nodes) for (const p of n.prims) if (propId(p.mat)) used.add(propId(p.mat));
  assert.ok(used.has('dojo'));
  for (const id of used) { for (const f of propFiles(id)) assert.equal(webp(f), 'WEBP', f); assert.ok(credits.includes(`props_${id}`), `${id} props are credited`); }
  for (const f of readdirSync(new URL('acts/training/view/', GAME))) for (const [, id] of readFileSync(new URL('acts/training/view/' + f, GAME), 'utf8').matchAll(/S\.art\('(\w+)'\)/g)) assert.equal(webp(`assets/training/art_${id}.webp`), 'WEBP');
  assert.match(credits, /<!-- art -->[\s\S]*CC0[\s\S]*<!-- \/art -->/);
});

test('the dojo keeps its handheld geometry near the first release', () => {
  const at = tier => MODELS.dojo.nodes.filter(n => !(n.extras.mx_detail > tier) && !(n.extras.tr_below <= tier)).reduce((s, n) => s + n.prims.reduce((a, p) => a + p.tris, 0), 0);
  assert.ok(at(2) < 52000, `medium ${at(2)}`); assert.ok(at(3) > at(2));
});
