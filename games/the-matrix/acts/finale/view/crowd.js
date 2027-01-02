// Background pedestrians walking along lanes. Drawn by the cast crowd when it is available,
// otherwise as one instanced mesh with a walk cycle in the vertex shader.
// lanes: [{a:[x,y,z], b:[x,y,z], w, n, still, wrap, dir, clip, only, keep}]
// o.cam culls people out of view and draws distant ones with simpler geometry; o.lod tunes that.
// o.flow makes people walk around cleared patches and o.blocks instead of being pushed out of them.
// api.wedge [cx, cz, tx, tz, w] keeps the line of sight from a camera open.
// o.ground(x, z) gives the height underfoot. Lanes with `only` show while api.group matches; `keep` floors the density, `rank` thins single people and `free` ignores cleared patches.
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../core/util.js';
import { simplify, viewer, shadowOnly } from './lod.js';
import { around, inWedge } from '../lib/city-crowd.js';

const COATS = [0x2c3034, 0x4a4038, 0x5a5e58, 0x6a2e2a, 0x2e3e52, 0x8a7c64, 0x3c4a3a, 0x7a7a78, 0x1e1e22, 0x8a5a3a];
const SKIN = [0xc8a088, 0xa87c60, 0x7a5440, 0xd8b098, 0x5a3c2c];

function body() {
  const parts = [];
  // part: 0 torso, 1 head, 2 hair, ±3 legs, ±4 arms, 5 bag
  const add = (g, x, y, z, part, sx = 1, sy = 1, sz = 1) => {
    g = g.index ? g.toNonIndexed() : g; g.scale(sx, sy, sz); g.translate(x, y, z); g.deleteAttribute('uv');
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); parts.push(g);
  };
  add(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 8), 0, 1.18, 0, 0, 1, 1, 0.62);
  add(new THREE.SphereGeometry(0.2, 8, 4, 0, 6.3, 0, 1.6), 0, 1.47, 0, 0, 1.1, 0.4, 0.62);
  add(new THREE.CylinderGeometry(0.17, 0.16, 0.16, 8), 0, 0.86, 0, 6, 1, 1, 0.65);
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 6), 0, 1.55, 0, 1);
  add(new THREE.SphereGeometry(0.105, 8, 6), 0, 1.66, 0.01, 1, 0.9, 1.12, 1);
  add(new THREE.SphereGeometry(0.115, 8, 4, 0, 6.3, 0, 1.7), 0, 1.68, -0.01, 2, 0.92, 1.05, 1.02);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.085, 0.055, 0.84, 6), s * 0.09, 0.45, 0, 3 * s);
    add(new THREE.BoxGeometry(0.1, 0.07, 0.24), s * 0.09, 0.035, 0.05, 3 * s);
    add(new THREE.CylinderGeometry(0.058, 0.042, 0.58, 6), s * 0.25, 1.18, 0, 4 * s);
    add(new THREE.SphereGeometry(0.045, 5, 4), s * 0.25, 0.86, 0, 7 * s);
  }
  add(new THREE.BoxGeometry(0.1, 0.3, 0.3), 0.3, 0.72, 0, 5);
  return mergeGeometries(parts);
}

export function crowd(lanes, o = {}) {
  const r = rng(o.seed || 21), scale = o.density ?? 1, P = [];
  for (const L of lanes) {
    if (L.rank > Math.max(scale, 0.5)) continue;
    const dx = L.b[0] - L.a[0], dz = L.b[2] - L.a[2], len = Math.hypot(dx, dz), n = Math.round(L.n * (L.keep ? Math.max(scale, L.keep) : scale));
    for (let i = 0; i < n; i++) {
      const dir = (r() < 0.5 ? 1 : -1) * (L.dir ? 0 : 1) || L.dir;
      P.push({ L, len, ux: dx / len, uz: dz / len, s: L.even ? ((i + r() * 0.7) / n) * len : r() * len, off: (r() - 0.5) * L.w, dir, v: L.still ? 0 : r.range(1.0, 1.6) * (L.pace || 1), h: r.range(0.92, 1.06), push: 0, ph: r() * 6.28, yaw: L.still ? (L.yaw ?? r() * 6.28) + r.range(-0.5, 0.5) : 0, clip0: L.clip });
    }
  }
  let ext = null;
  if (o.cast?.crowd && P.length) { try { ext = o.cast.crowd(P.length, { kind: o.kind || 'city', seed: o.seed || 21, shadow: !!o.shadow, ...(o.variants ? { variants: o.variants } : {}), ...(o.colors ? { colors: o.colors } : {}) }); if (!ext.anim) { ext.dispose?.(); ext = null; } } catch (e) { console.warn(e); ext = null; } }
  const own = ext ? null : ownMesh(P, r, o), pos = [0, 0, 0];
  let lod = null; if (ext && o.cam) { try { lod = culled(ext, P.length, o); } catch (e) { console.warn(e); lod = null; } }
  const api = {
    object: ext ? ext.object : own.mesh, panic: 0, gaze: null, clear: null, group: null, wedge: null, snap: false, people: P, dispose() { lod?.dispose(); ext?.dispose(); },
    update(dt, avoid) {
      const C0 = api.clear, patches = o.flow ? [...(o.blocks || []), ...(C0 ? (Array.isArray(C0[0]) ? C0 : [C0]) : [])] : null;
      const cam = o.lens && o.cam ? o.cam.position : null, W = api.wedge, off = [0, 0];
      if (lod) lod.begin();
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        if (p.L.only && p.L.only !== api.group) { if (ext && !lod) { pos[0] = 0; pos[1] = -500; pos[2] = 0; ext.set(i, pos, 0, 0); } else if (own) own.hide(i); continue; } let sp = p.v * (1 + api.panic * 1.8); if (api.gaze && p.x !== undefined && Math.hypot(p.x - api.gaze[0], p.z - api.gaze[2]) < 45) sp = 0;
        p.s += sp * p.dir * dt;
        if (p.L.wrap) p.s = ((p.s % p.len) + p.len) % p.len; else if (p.s > p.len) { p.s = p.len; p.dir = -1; } else if (p.s < 0) { p.s = 0; p.dir = 1; }
        let x = p.L.a[0] + p.ux * p.s - p.uz * (p.off + p.push), z = p.L.a[2] + p.uz * p.s + p.ux * (p.off + p.push);
        // step out of a cleared patch [x, z, r]
        const K = api.clear; let cx = 0, cz = 0;
        if (patches) {
          if (p.v) [cx, cz] = around(x, z, p.ux, p.uz, patches, off);
          else if (!p.L.free) for (const B of patches) { const dx = x - B[0], dz = z - B[1], d = Math.hypot(dx, dz) || 0.01; if (d < B[2]) { cx += dx / d * (B[2] - d); cz += dz / d * (B[2] - d); } }
        } else if (K) { const dx = x - K[0], dz = z - K[1], d = Math.hypot(dx, dz) || 0.01; if (d < K[2]) { cx = dx / d * (K[2] - d); cz = dz / d * (K[2] - d); } }
        const e = dt && !api.snap ? Math.min(1, dt * (patches ? 4 : 6)) : 1; p.cx = (p.cx || 0) + (cx - (p.cx || 0)) * e; p.cz = (p.cz || 0) + (cz - (p.cz || 0)) * e; x += p.cx; z += p.cz;
        let want = 0;
        if (avoid) for (const a of avoid) {
          const dx = x - a[0], dz = z - a[2], d = Math.hypot(dx, dz);
          if (d < 2.2) { const side = -dx * p.uz + dz * p.ux; want += (side >= 0 ? 1 : -1) * (2.2 - d) * 0.9; }
        }
        if (want) p.push = Math.max(-1.4, Math.min(1.4, p.push + want * Math.min(1, dt * 3))); else p.push *= 1 - Math.min(1, dt * 0.8);
        p.ph += sp * dt * 4.6;
        p.x = x; p.z = z; const gazing = api.gaze && !sp && Math.hypot(x - api.gaze[0], z - api.gaze[2]) < 45;
        if (p.v || gazing) { const t = gazing ? Math.atan2(api.gaze[0] - x, api.gaze[2] - z) : Math.atan2(p.ux * p.dir, p.uz * p.dir); let d = (t - p.yaw) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; p.yaw = dt ? p.yaw + d * Math.min(1, dt * 5) : t; }
        const y = o.ground ? o.ground(x, z) : p.L.a[1];
        // whoever stands in the line of sight at a cut sits the shot out; W[5] also turns away latecomers
        if (W !== p.W) { p.W = W; p.out = !!W && inWedge(W, x, z, 0.5); } else if (W && W[5] && !p.out) p.out = inWedge(W, x, z, 0.5);
        if (ext) {
          // drive the gait from walking speed alone, so sidestepping never reads as a sprint
          const clip = !sp ? (gazing ? 'idle' : p.clip0 || 'idle') : sp > 3 ? 'run' : 'walk'; if (clip !== p.clip) { p.clip = clip; if (!lod) ext.anim(i, clip); }
          p.cyc = ((p.cyc ?? p.ph / 6.2832) + (sp ? (sp * dt) / ((sp > 3 ? 2.6 : 1.45) * p.h) : dt * 0.25)) % 1;
          if (lod) { if (!p.out && (!cam || Math.hypot(x - cam.x, z - cam.z) > o.lens || cam.y > 4)) lod.put(i, p, x, y, z); } else { pos[0] = x; pos[1] = p.out ? -500 : y; pos[2] = z; ext.set(i, pos, p.yaw, p.cyc * 6.2832); }
        } else if (p.out) own.hide(i); else own.put(i, p, x, z, sp, y);
      }
      api.snap = false;
      if (lod) lod.flush(); else if (ext) ext.update(dt); else own.flush();
    },
  };
  api.update(0); return api;
}

// Detail allowances per quality tier.
export const crowdLod = q => [
  { near: 0, budget: 0, mid: 16, far: 70, reps: 3 }, { near: 8, budget: 6, mid: 22, far: 90, reps: 3 }, { near: 13, budget: 14, mid: 30, far: 120, reps: 4 },
  { near: 15, budget: 18, mid: 34, far: 140, reps: 5, shade: 22 }, { near: 22, budget: 36, mid: 45, far: 180, reps: 6 },
][q.detail] || {};

const CLIP = { idle: 0, walk: 1, run: 2, talk: 5 }, INST = ['iAnim', 'iTop', 'iLegs', 'iLook'];
const reduced = new WeakMap();
// Simplified index buffers for one crowd variant, shared by every crowd that uses it.
function levels(g, mid, far) {
  const key = g.attributes.position, id = mid + '/' + far; let c = reduced.get(key); if (!c) reduced.set(key, (c = {}));
  if (!c[id]) { const s = g.attributes.aSkin, lab = i => s.getW(i), a = simplify(key, g.index.array, mid, lab); c[id] = [new THREE.BufferAttribute(a, 1), new THREE.BufferAttribute(simplify(key, a, far, lab), 1)]; }
  return c[id];
}

// Drives the cast crowd's instance buffers directly. People outside the view are skipped, the nearest
// few keep full detail and the rest use reduced versions of a handful of representative builds.
function culled(ext, n, o) {
  const L = { near: 14, budget: 16, mid: 32, far: 140, reps: 4, tris: [420, 150], shade: 30, ...(o.lod || {}) };
  const meshes = ext.object.children.filter(m => m.isInstancedMesh);
  if (!meshes.length || !meshes.every(m => m.geometry.index && [...INST, 'aSkin'].every(k => m.geometry.attributes[k]))) return null;
  // learn which slot belongs to whom, and each person's build and gait
  const who = new Array(n), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const build = meshes.map(m => Array.from({ length: m.count }, (_, k) => { m.getMatrixAt(k, m4); m4.decompose(v, q, s); return [s.x, s.y]; }));
  for (let i = 0; i < n; i++) { ext.anim(i, 'walk'); ext.set(i, [i + 1, 0, 0], 0, 0); }
  ext.update(0);
  const G = meshes.map((m, gi) => {
    const A = m.geometry.attributes, g = { m, n: 0, A };
    for (let k = 0; k < m.count; k++) {
      const i = Math.round(m.instanceMatrix.array[k * 16 + 12]) - 1;
      who[i] = { g, gait: A.iAnim.getY(k), top: A.iTop.array.slice(k * 3, k * 3 + 3), legs: A.iLegs.array.slice(k * 3, k * 3 + 3), look: A.iLook.array.slice(k * 4, k * 4 + 4), w: build[gi][k][0], h: build[gi][k][1], x: 0, y: 0, z: 0, yaw: 0, cyc: 0, clip: 0, d: 0, full: false };
    }
    for (const k of INST) A[k].setUsage(THREE.DynamicDrawUsage);
    m.castShadow = false;
    // signature for matching builds: height and how much of each region shows
    const sig = new Float32Array(9), sk = A.aSkin, pos = A.position; let top = 0;
    for (let i = 0; i < sk.count; i++) { sig[Math.min(7, sk.getW(i))] += 1 / sk.count; top = Math.max(top, pos.getY(i)); }
    sig[8] = top * 3; g.sig = sig; g.size = m.count; g.top = top;
    return g;
  });
  for (let i = 0; i < n; i++) if (!who[i]) return null;
  const gap = (a, b) => { let d = 0; for (let i = 0; i < 9; i++) d += (a.sig[i] - b.sig[i]) ** 2; return d; };
  // representatives: the commonest build, then those least like the ones chosen
  const reps = [G.slice().sort((a, b) => b.size - a.size)[0]];
  while (reps.length < Math.min(L.reps, G.length)) { let best = null, bd = -1; for (const g of G) { if (reps.includes(g)) continue; const d = Math.min(...reps.map(r => gap(g, r))) * (0.5 + g.size / n); if (d > bd) { bd = d; best = g; } } reps.push(best); }
  const own = [];
  const batch = (g, index, cap) => {
    const geo = new THREE.BufferGeometry(); for (const k in g.A) if (!INST.includes(k)) geo.setAttribute(k, g.A[k]); geo.setIndex(index);
    for (const k of INST) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * g.A[k].itemSize), g.A[k].itemSize).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(geo, g.m.material, cap); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = g.m.receiveShadow; m.userData.noAO = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; ext.object.add(m); own.push(m); return { m, n: 0, A: geo.attributes };
  };
  for (const r of reps) { const [a, b] = levels(r.m.geometry, ...L.tris); r.mid = batch(r, a, n); r.low = b; }
  // the coarsest level shares two builds
  const coarse = reps.slice(0, 2); for (const r of coarse) r.far = batch(r, r.low, n);
  const nearest = (g, list) => list.reduce((a, b) => (gap(g, b) < gap(g, a) ? b : a));
  for (const g of G) { g.rep = nearest(g, reps); g.rep2 = nearest(g, coarse); }
  let shade = null;
  if (o.shadow) {
    const r = reps[0], b = batch(r, r.low, n), m = shadowOnly(b.m.geometry, n); b.m.removeFromParent(); own.pop();
    m.customDepthMaterial = r.m.customDepthMaterial; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; ext.object.add(m); own.push(m); shade = { m, n: 0, A: b.A };
  }
  const all = [...G, ...reps.map(r => r.mid), ...coarse.map(r => r.far), ...(shade ? [shade] : [])];
  const V = viewer(o.cam), seen = [], Y = new THREE.Vector3(0, 1, 0);
  const write = (b, w, k = 1) => {
    const i = b.n++; q.setFromAxisAngle(Y, w.yaw); m4.compose(v.set(w.x, w.y, w.z), q, s.set(w.w * k, w.h * k, w.w * k)); m4.toArray(b.m.instanceMatrix.array, i * 16);
    b.A.iAnim.array[i * 4] = w.cyc; b.A.iAnim.array[i * 4 + 1] = w.clip;
    b.A.iTop.array.set(w.top, i * 3); b.A.iLegs.array.set(w.legs, i * 3); b.A.iLook.array.set(w.look, i * 4);
  };
  let first = true;
  return {
    begin() { V.update(); },
    put(i, p, x, y, z) {
      const w = who[i]; w.x = x; w.y = y; w.z = z; w.yaw = p.yaw; w.cyc = p.cyc; w.clip = p.clip === 'walk' ? w.gait : CLIP[p.clip] ?? 0;
      if (first) return;
      if (shade && Math.abs(x - V.pos.x) < L.shade && Math.abs(z - V.pos.z) < L.shade) write(shade, w);
      if (!V.sees(x, y + 0.9, z, 1.3)) return;
      const d = V.dist(x, y + 0.9, z); if (d > L.far) return;
      w.d = w.full ? d * 0.9 : d; seen.push(w);
    },
    flush() {
      if (first) { first = false; for (const w of who) write(w.g, w); }
      else {
        seen.sort((a, b) => a.d - b.d);
        for (let i = 0; i < seen.length; i++) {
          const w = seen[i]; w.full = i < L.budget && w.d < L.near;
          if (w.full) write(w.g, w); else { const r = w.d < L.mid ? w.g.rep : w.g.rep2; write(w.d < L.mid ? r.mid : r.far, w, w.g.top / r.top); }
        }
        seen.length = 0;
      }
      for (const b of all) {
        b.m.count = b.n; b.m.visible = b.n > 0 || !b.used;
        if (b.n) { b.used = true; b.m.instanceMatrix.needsUpdate = true; for (const k of INST) b.A[k].needsUpdate = true; }
        b.n = 0;
      }
    },
    dispose() { for (const m of own) { m.dispose(); m.geometry.dispose(); } },
  };
}

function ownMesh(P, r, o) {
  const N = Math.max(1, P.length), g = body();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), coat = new Float32Array(N * 3), skin = new Float32Array(N * 3), c = new THREE.Color();
  P.forEach((p, i) => { c.setHex(r.pick(o.coats || COATS)).toArray(coat, i * 3); c.setHex(r.pick(SKIN)).toArray(skin, i * 3); anim.setXYZW(i, p.ph, p.v ? 1 : 0, r() < (o.bags ?? 0.4) ? 1 : 0, r()); });
  g.setAttribute('anim', anim); g.setAttribute('coat', new THREE.InstancedBufferAttribute(coat, 3)); g.setAttribute('skin', new THREE.InstancedBufferAttribute(skin, 3));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 }); mat.userData.finish = false;
  const patch = (sh, lit) => {
    sh.vertexShader = 'attribute float part; attribute vec4 anim; attribute vec3 coat; attribute vec3 skin; varying vec3 vCol;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position; float ap = abs(part), sd = sign(part); float sw = sin(anim.x) * anim.y;
      if (ap == 3. || ap == 4. || ap == 7. || ap == 5.) {
        float leg = ap == 3. ? 1. : 0.; float piv = leg > .5 ? .88 : 1.46; float a = (leg > .5 ? sw * .45 * sd : -sw * .4 * (ap == 5. ? 1. : sd));
        if (ap == 5. && anim.z < .5) transformed *= 0.;
        vec2 q = transformed.yz - vec2(piv, 0.); float cs = cos(a), sn = sin(a);
        if (!(ap == 5. && anim.z < .5)) transformed.yz = vec2(piv, 0.) + vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
      }
      transformed.y += abs(cos(anim.x)) * .03 * anim.y;
      vec3 legc = mix(vec3(.05,.05,.06), vec3(.16,.15,.13), step(.6, anim.w));
      vCol = ap == 0. || ap == 4. ? coat : ap == 1. || ap == 7. ? skin : ap == 2. ? mix(vec3(.03,.025,.02), vec3(.3,.22,.14), step(.75, fract(anim.w*7.))) : ap == 5. ? vec3(.35,.26,.16) : legc;`);
    if (lit) sh.fragmentShader = 'varying vec3 vCol;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vCol;');
  };
  mat.onBeforeCompile = sh => patch(sh, true); mat.customProgramCacheKey = () => 'fin-crowd';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = sh => patch(sh, false); depth.customProgramCacheKey = () => 'fin-crowd-d';
  const mesh = new THREE.InstancedMesh(g, mat, N); mesh.count = P.length; mesh.frustumCulled = false; mesh.castShadow = !!o.shadow; mesh.receiveShadow = false; mesh.customDepthMaterial = depth;
  mesh.userData.noAO = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    hide(i) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); },
    put(i, p, x, z, sp, y) { q.setFromAxisAngle(Y, p.yaw); m.compose(v.set(x, y, z), q, s.setScalar(p.h)); mesh.setMatrixAt(i, m); anim.setX(i, p.ph); anim.setY(i, sp ? 1 : 0); },
    flush() { mesh.instanceMatrix.needsUpdate = true; anim.needsUpdate = true; },
  };
}
