// Loads articulated models written by tests/spaceballs/fleet/mk.py.
import * as THREE from '../gfx/three.js';
import { pack } from '../app/assets.js';
import { undelta, interleave } from '../core/pack.js';
import { loadPack, loadScans, surface, geometry, tier } from './surf.js';
import { Atlas, Quads, decalMaterial, loadFonts } from './decal.js';
import { glows } from './glow.js';
import { F, ON } from './feel.js';

export function decodeMesh(pk, m) {
  const n = m.n, q = undelta(pk.i16(m.p), 3, Uint16Array), P = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { const k = i % 3; P[i] = m.lo[k] + q[i] / 65535 * m.ext[k]; }
  const nr = interleave(pk.i8(m.nr), 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) N[i] = nr[i] / 127;
  const uv = undelta(pk.i16(m.uv), 2), UV = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) UV[i] = uv[i] / m.us;
  const e = undelta(pk.i16(m.e), 4, Uint16Array), E = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) E[i] = e[i] === 65535 ? 1e4 : e[i] * m.es;
  let I;
  if (m.big) { const d = new Int32Array(pk.u32(m.i).buffer); I = new Uint32Array(d.length); let v = 0; for (let i = 0; i < d.length; i++) I[i] = v += d[i]; }
  else I = undelta(pk.i16(m.i), 1, Uint16Array);
  return { P, N, UV, E, I, C: interleave(pk.u8(m.c), 4), A: interleave(pk.u8(m.a), 4), F: interleave(pk.u8(m.f), 4) };
}

const cache = new Map();
// Resolves to { meta, geo(name, lod), lib(key, lod), raw(name) }.
export function loadModel(path) {
  if (!cache.has(path)) cache.set(path, pack(path + '.bin').then(pk => {
    const meta = pk.meta, G = new Map(), R = new Map();
    const get = (k, m) => { if (!m) return null; if (!G.has(k)) G.set(k, geometry(decodeMesh(pk, m))); return G.get(k); };
    const pick = (l, i) => { for (let j = Math.min(i, l.length - 1); j >= 0; j--) if (l[j]) return j; return -1; };
    const md = {
      path, meta, pk,
      geo(name, lod = 0) { const l = meta.parts[name].lod; if (lod && !l[lod] && meta.parts[name].drop) return null; const j = pick(l, lod); return j < 0 ? null : get(name + j, l[j]); },
      raw(name, lod = 0) { const k = name + lod; if (!R.has(k)) { const l = meta.parts[name].lod, j = pick(l, lod); R.set(k, j < 0 ? null : decodeMesh(pk, l[j])); } return R.get(k); },
      lib(key, lod = 0) { const l = meta.lib[key]; return get('lib:' + key + lod, l[Math.min(lod, l.length - 1)]); },
      // absolute rest position of a part's pivot
      origin(name) { const o = new THREE.Vector3(); for (let p = meta.parts[name]; p; p = meta.parts[p.parent]) o.add(new THREE.Vector3(...p.at)); return o; },
    };
    md.size = new THREE.Vector3(...meta.hi).sub(new THREE.Vector3(...meta.lo)); md.radius = md.size.length() / 2;
    return md;
  }).catch(e => { cache.delete(path); throw e; }));
  return cache.get(path);
}

// One atlas shared by every fleet model.
let atlas = null;
export const fleetAtlas = () => (atlas ||= new Atlas(tier().detail ? 2048 : 1024));

const sharedMats = new Map();
function cutShadow(mesh) {
  const d = mesh.material.userData.depth, g = mesh.geometry; if (!d) return;
  if (g.userData.cut === undefined) { const F = g.attributes.aFx.array; g.userData.cut = false; for (let i = 3; i < F.length; i += 4) if (F[i] === 9) { g.userData.cut = true; break; } }
  if (g.userData.cut) mesh.customDepthMaterial = d;
}

// Build an instance. o: { surf, decals: {key: draw | {draw, px, glow}}, own, lod, shadow, V }
export async function rig(path, o = {}) {
  const [md, pk] = await Promise.all([loadModel(path), o.pack || loadPack(), o.decals ? loadFonts() : null]);
  const T = tier();
  let mat = o.mat;
  if (!mat) {
    const so = md.meta.scan ? { ...o.surf, scan: await loadScans(path, md.meta.scan) } : o.surf;
    if (o.own) mat = surface(pk, so);
    else { const k = path + '|' + JSON.stringify(o.surf || {}) + T.detail + T.maps + T.pom; if (!sharedMats.has(k)) sharedMats.set(k, surface(pk, so)); mat = sharedMats.get(k); }
  }
  const root = new THREE.Group(), parts = {}, levels = [], trash = [];
  const base = o.lod ?? (T.maps ? (T.detail ? 0 : 1) : 1);
  const nl = md.meta.lods || 1;
  for (const [name, p] of Object.entries(md.meta.parts)) {
    const g = new THREE.Group(); g.name = name; g.position.set(...p.at); g.userData.rest = g.position.clone(); g.userData.meta = p; parts[name] = g;
  }
  for (const [name, p] of Object.entries(md.meta.parts)) {
    const g = parts[name]; (p.parent ? parts[p.parent] : root).add(g);
    const geo = md.geo(name, base);
    if (geo || p.lod.some(Boolean)) {
      const mesh = new THREE.Mesh(geo || md.geo(name, 0), (o.matFor && o.matFor(name, pk)) || mat);
      mesh.castShadow = o.shadow !== false && !p.noshadow; mesh.receiveShadow = true; mesh.visible = !!geo;
      cutShadow(mesh);
      g.add(mesh); g.userData.mesh = mesh; levels.push({ mesh, name });
    }
  }
  // instanced detail, split into cells along long hulls so each cell culls and changes detail on its own
  const inst = [], cells = new Map();
  for (const it of md.meta.inst || []) {
    const geo = md.lib(it.k, it.lod); if (!geo || it.lod < base) continue;
    const a = md.pk.f32(it.m), groups = new Map(), cs = o.cell || Infinity;
    for (let i = 0; i < it.n; i++) { const k = cs === Infinity ? 0 : Math.floor(a[i * 15 + 11] / cs); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
    for (const [k, ids] of groups) {
      const im = new THREE.InstancedMesh(geo, mat, ids.length), M = new THREE.Matrix4(), c = new THREE.Color();
      ids.forEach((i, j) => {
        const q = a.subarray(i * 15, i * 15 + 15);
        M.set(q[0], q[3], q[6], q[9], q[1], q[4], q[7], q[10], q[2], q[5], q[8], q[11], 0, 0, 0, 1);
        im.setMatrixAt(j, M); im.setColorAt(j, c.setRGB(q[12], q[13], q[14]));
      });
      im.castShadow = o.shadow !== false && !!o.instShadow; im.receiveShadow = true; im.computeBoundingSphere();
      cutShadow(im); im.name = it.k;
      im.userData.lod = it.lod; parts[it.part].add(im); inst.push(im); trash.push(im);
      if (cs !== Infinity) { const ck = it.part + k; if (!cells.has(ck)) cells.set(ck, { part: parts[it.part], c: new THREE.Vector3(0, 0, (k + 0.5) * cs), list: [] }); cells.get(ck).list.push(im); }
    }
  }
  // markings
  let dmat = null;
  if (o.decals && md.meta.decals?.length) {
    const A = fleetAtlas(), by = {};
    for (const d of md.meta.decals) {
      let def = o.decals[d.k]; if (!def) continue; if (typeof def === 'function') def = { draw: def };
      const x = new THREE.Vector3(...d.x), y = new THREE.Vector3(...d.y), w = x.length(), h = y.length();
      const cell = A.add(path + ':' + d.k, w / h, def.draw, (def.px || 256) * A.size / 2048);
      const p = new THREE.Vector3(...d.p).sub(md.origin(d.part));
      (by[d.part + '|' + (d.g || '')] ||= { part: d.part, g: d.g, q: new Quads() }).q.add(cell, p, x.multiplyScalar(0.5), y.multiplyScalar(0.5), { glow: d.glow ?? def.glow ?? 0, lift: md.radius * 0.0015 });
    }
    dmat = decalMaterial(A.tex, { rough: 0.5 }); trash.push(dmat);
    for (const b of Object.values(by)) {
      const mesh = new THREE.Mesh(b.q.geometry(), dmat); mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.name = 'decal:' + (b.g || '');
      parts[b.part].add(mesh); trash.push(mesh.geometry);
      if (b.g) (root.userData.groups ||= {})[b.g] = [...(root.userData.groups[b.g] || []), mesh];
    }
  }
  // glows share one channel array with the surface
  const chan = mat.userData.chan, gl = [];
  const byPart = {};
  for (const l of [...(md.meta.glows || []), ...(o.glows || [])]) (byPart[l.part || 'body'] ||= []).push(l);
  for (const [name, list] of Object.entries(byPart)) {
    const org = md.origin(name), g = glows(list.map(l => ({ ...l, p: [l.p[0] - org.x, l.p[1] - org.y, l.p[2] - org.z] })));
    g.userData.u.uChan.value = chan; parts[name].add(g); gl.push(g); trash.push(g.geometry, g.material);
  }
  let cur = -1;
  const setLod = l => {
    l = Math.min(l, nl - 1); if (l === cur) return; cur = l;
    for (const { mesh, name } of levels) { const g = md.geo(name, l); mesh.visible = !!g; if (g) mesh.geometry = g; }
    for (const im of inst) im.visible = im.userData.lod === l;
    for (const c of cells.values()) c.l = l;
  };
  setLod(base);
  const wp = new THREE.Vector3();
  const R = {
    root, parts, md, mat, u: mat.userData.u, chan, glows: gl, dmat, setLod, trash,
    group: (g, on) => { for (const m of root.userData.groups?.[g] || []) m.visible = on; },
    glow(k, len = 1) { for (const g of gl) { g.userData.u.uG.value.x = k; g.userData.u.uG.value.y = len; } },
    // automatic level of detail by distance
    lod(V, prop) {
      if (!ON.lod || nl < 2 || o.lod !== undefined || !V) return;
      root.getWorldPosition(wp);
      const d = wp.distanceTo(V.R.cam.position) / (md.radius * (prop?.scale || 1)), lim = (o.lodK || F.lodRadii) * (cur > base ? 1 - F.lodHystK : 1);
      setLod(d > lim ? nl - 1 : base);
      if (cells.size && cur === base && base < nl - 1) for (const c of cells.values()) {
        wp.copy(c.c).applyMatrix4(c.part.matrixWorld);
        const far = wp.distanceTo(V.R.cam.position) > (o.cellFar || o.cell * 3) * (prop?.scale || 1) * (c.l > base ? 0.9 : 1), l = far ? nl - 1 : base;
        if (l !== c.l) { c.l = l; for (const im of c.list) im.visible = im.userData.lod === l; }
      }
    },
    dispose() { for (const t of trash) t.dispose(); if (o.own && !o.mat) mat.dispose(); },
  };
  return R;
}
