// Drives the bounce-light volume for the current set.
import * as THREE from '../vendor/three.module.min.js';
import { U } from './shared.js';
import { makeGrid, splat, splatTri, baker, through } from './gi.js';
import { LIBRARY } from './library.js';
import { TUNE } from './tune.js';

const vol = (data, n) => { const t = new THREE.Data3DTexture(data, n[0], n[1], n[2]); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

export function albedoOf(m) {
  if (!m) return [.3, .3, .3];
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [.5, .5, .5];
  const L = LIBRARY[m.userData?.lib];
  if (L) { const a = new THREE.Color(L.avg); return [a.r * c[0], a.g * c[1], a.b * c[2]].map(v => Math.min(.9, v)); }
  if (m.userData?.albedo) { const a = new THREE.Color(m.userData.albedo); return [a.r, a.g, a.b]; }
  return m.map ? c.map(v => v * .35) : c.map(v => Math.min(.9, v));
}

export function createBounce(R) {
  const empty = vol(new Uint8Array([0, 0, 0, 255]), [1, 1, 1]);
  U.gGiA.value = U.gGiB.value = empty;
  let out = null, grid = null, job = null, texA = null, texB = null, fade = 0, goal = 0, probes = [], occl = .6, gain = 1;

  function voxelise(root, def, world) {
    grid = null;
    const b = def.bounds || [-30, -5, -30, 30, 20, 30], env = def.env || {};
    if (env.gi === false || R.q.level < 1 || !TUNE.on.gi) return;
    const interior = !!R.look?.interior;
    let box = env.gi?.box;
    if (!box) {
      // cover the playable core
      const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, lim = interior ? 40 : 48;
      const hx = Math.min(lim, (b[3] - b[0]) / 2 + 2), hz = Math.min(lim, (b[5] - b[2]) / 2 + 2);
      let y0 = b[1], y1 = b[4];
      if (world?.terrain) { let lo = 1e9, hi = -1e9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const h = world.terrain.height(cx - hx + hx * i / 4, cz - hz + hz * j / 4); lo = Math.min(lo, h); hi = Math.max(hi, h); } y0 = lo - 2; y1 = Math.min(hi + 16, lo + 40); }
      else { y0 = Math.max(b[1], (def.floor ?? b[1]) - 1); y1 = Math.min(b[4] + 1, y0 + (interior ? 30 : 24)); }
      box = [cx - hx, y0, cz - hz, cx + hx, y1, cz + hz];
    }
    const ext = [box[3] - box[0], box[4] - box[1], box[5] - box[2]], budget = [0, 3000, 6000, 12000, 16000][R.q.level];
    const cell = Math.max(.5, Math.cbrt(ext[0] * ext[1] * ext[2] / budget));
    const n = ext.map((e, i) => Math.max(4, Math.min(i === 1 ? 20 : 48, Math.round(e / cell))));
    const G = makeGrid(box.slice(0, 3), box.slice(3), n);
    root.updateMatrixWorld(true);
    const a = new THREE.Vector3(), bb = new THREE.Vector3(), c = new THREE.Vector3(), m4 = new THREE.Matrix4(), gbox = new THREE.Box3(new THREE.Vector3(...box.slice(0, 3)), new THREE.Vector3(...box.slice(3))), ob = new THREE.Box3();
    let tris = 0; const meshes = [];
    root.traverseVisible(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.noGi || !o.geometry?.attributes.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial) return;
      meshes.push(o); tris += (Math.min(o.geometry.drawRange.count, o.geometry.index?.count || o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? Math.min(o.count, 200) : 1);
    });
    const cap = 60000, keep = Math.min(1, cap / Math.max(1, tris));
    for (const o of meshes) {
      const g = o.geometry, P = g.attributes.position, I = g.index, m = Array.isArray(o.material) ? o.material[0] : o.material;
      const col = albedoOf(m), w = o.userData.giWeight ?? (m.alphaTest > 0 ? .25 : 1), nt = (Math.min(g.drawRange.count, I ? I.count : P.count) / 3) | 0;
      if (!g.boundingBox) g.computeBoundingBox();
      const inst = o.isInstancedMesh ? o.count : 1, istep = Math.max(1, Math.ceil(inst / 200));
      // big structural meshes are always kept whole
      const stride = nt < 200 ? 1 : Math.max(1, Math.round(1 / keep));
      for (let k = 0; k < inst; k += istep) {
        if (o.isInstancedMesh) { o.getMatrixAt(k, m4); m4.premultiply(o.matrixWorld); } else m4.copy(o.matrixWorld);
        if (!ob.copy(g.boundingBox).applyMatrix4(m4).intersectsBox(gbox)) continue;
        for (let t = 0; t < nt; t += stride) {
          const i0 = I ? I.getX(t * 3) : t * 3, i1 = I ? I.getX(t * 3 + 1) : t * 3 + 1, i2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
          a.fromBufferAttribute(P, i0).applyMatrix4(m4); bb.fromBufferAttribute(P, i1).applyMatrix4(m4); c.fromBufferAttribute(P, i2).applyMatrix4(m4);
          splatTri(G, a.toArray(), bb.toArray(), c.toArray(), col, Math.min(1, w * (stride > 1 ? 1.5 : 1)));
        }
      }
    }
    if (world?.terrain) {
      const col = albedoOf({ color: new THREE.Color(1, 1, 1), userData: { lib: R.groundLib || 'grass' } });
      for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) {
        const x = G.min[0] + (i + .5) / n[0] * G.size[0], z = G.min[2] + (k + .5) / n[2] * G.size[2], h = world.terrain.height(x, z);
        for (let y = h - .01; y > G.min[1]; y -= G.size[1] / n[1]) splat(G, x, y, z, col[0], col[1], col[2], 1);
      }
    }
    grid = G; occl = env.gi?.occlusion ?? (interior ? .45 : .6); gain = env.gi?.intensity ?? 1;
  }

  function bake(light, now) {
    if (!grid) return;
    job = baker(grid, { ...light, probes: probes.map(p => ({ pos: p.pos, col: p.col, r: p.r })) }, R.q.level >= 3 ? 20 : 14);
    if (now) { job.step(); finish(true); }
  }
  function finish(now) {
    texA?.dispose(); texB?.dispose();
    texA = vol(job.A, grid.n); texB = vol(job.B, grid.n); out = job.out; job = null;
    U.gGiA.value = texA; U.gGiB.value = texB;
    U.gGiMin.value.set(grid.min[0], grid.min[1], grid.min[2], 0); U.gGiInv.value.set(1 / grid.size[0], 1 / grid.size[1], 1 / grid.size[2], occl);
    goal = gain; if (now) fade = 1;
  }
  return {
    voxelise, bake, probes,
    get ready() { return !job; },
    get grid() { return grid; },
    // Light at a world point as the shader sees it: { b: bounce irradiance, vis, dir }.
    sample(p) {
      const r = { b: [0, 0, 0], vis: 1, dir: [0, 0, 0] };
      if (!grid || !out || !TUNE.on.gi) return r;
      const n = grid.n, c = [0, 1, 2].map(i => (p[i] - grid.min[i]) / grid.size[i]);
      if (c.some(v => v < 0 || v >= 1)) return r;
      const o = ((Math.floor(c[2] * n[2]) * n[1] + Math.floor(c[1] * n[1])) * n[0] + Math.floor(c[0] * n[0])) * 8;
      r.b = [0, 1, 2].map(i => Math.min(4, out[o + i]) * .62 * goal); r.vis = 1 + (out[o + 3] - 1) * occl; r.dir = [out[o + 4], out[o + 5], out[o + 6]];
      return r;
    },
    through(p, d, len) { return grid ? through(grid, p, d, len) : 1; },
    update(dt) { if (job && job.step(700)) finish(false); fade = Math.min(1, fade + dt * 1.5); U.gGiMin.value.w = texA && TUNE.on.gi ? Math.max(1e-4, goal * fade) : 0; },
    flush() { if (job) { job.step(); finish(true); } },
    clear() { grid = job = out = null; texA?.dispose(); texB?.dispose(); texA = texB = null; U.gGiA.value = U.gGiB.value = empty; U.gGiMin.value.w = 0; fade = 0; probes = []; this.probes = probes; },
  };
}

// Typical albedo (luminance) of a set's surfaces, weighted by area. Null when there is too little to judge.
export function setAlbedo(root) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0, area = 0;
  root.updateMatrixWorld(true);
  root.traverseVisible(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.noGi) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry, P = g?.attributes.position;
    if (!P || !m?.isMeshStandardMaterial || m.transparent || m.alphaTest > 0) return;
    if (!m.emissiveMap && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > .5 && m.color.r + m.color.g + m.color.b < .1) return;
    const al = albedoOf(m), l = al[0] * .2126 + al[1] * .7152 + al[2] * .0722, I = g.index, C = m.vertexColors ? g.attributes.color : null;
    const n = (Math.min(g.drawRange.count, I ? I.count : P.count) / 3) | 0, st = Math.max(1, Math.floor(n / 1500));
    for (let t = 0; t < n; t += st) {
      const i0 = I ? I.getX(t * 3) : t * 3, i1 = I ? I.getX(t * 3 + 1) : t * 3 + 1, i2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(P, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, i2).applyMatrix4(o.matrixWorld);
      const w = b.sub(a).cross(c.sub(a)).length() * .5 * st;
      const v = C ? C.getX(i0) * .2126 + C.getY(i0) * .7152 + C.getZ(i0) * .0722 : 1;
      // averaged in log space so one pale prop does not dominate
      sum += w * Math.log(Math.max(.005, l * v)); area += w;
    }
  });
  return area > 20 ? Math.exp(sum / area) : null;
}
