// Background pedestrians walking along lanes. Drawn by the cast crowd when it is available,
// otherwise as one instanced mesh with a walk cycle in the vertex shader.
// lanes: [{a:[x,y,z], b:[x,y,z], w, n, still}]
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../core/util.js';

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
    const dx = L.b[0] - L.a[0], dz = L.b[2] - L.a[2], len = Math.hypot(dx, dz), n = Math.round(L.n * scale);
    for (let i = 0; i < n; i++) {
      const dir = r() < 0.5 ? 1 : -1;
      P.push({ L, len, ux: dx / len, uz: dz / len, s: r() * len, off: (r() - 0.5) * L.w, dir, v: L.still ? 0 : r.range(1.0, 1.6), h: r.range(0.92, 1.06), push: 0, ph: r() * 6.28, yaw: L.still ? (L.yaw ?? r() * 6.28) + r.range(-0.5, 0.5) : 0 });
    }
  }
  let ext = null;
  if (o.cast?.crowd && P.length) { try { ext = o.cast.crowd(P.length, { kind: o.kind || 'city', seed: o.seed || 21, shadow: !!o.shadow }); if (!ext.anim) { ext.dispose?.(); ext = null; } } catch (e) { console.warn(e); ext = null; } }
  const own = ext ? null : ownMesh(P, r, o), pos = [0, 0, 0];
  const api = {
    object: ext ? ext.object : own.mesh, panic: 0, gaze: null, clear: null, dispose() { ext?.dispose(); },
    update(dt, avoid) {
      for (let i = 0; i < P.length; i++) {
        const p = P[i]; let sp = p.v * (1 + api.panic * 1.8); if (api.gaze && p.x !== undefined && Math.hypot(p.x - api.gaze[0], p.z - api.gaze[2]) < 45) sp = 0;
        p.s += sp * p.dir * dt; if (p.s > p.len) { p.s = p.len; p.dir = -1; } if (p.s < 0) { p.s = 0; p.dir = 1; }
        let x = p.L.a[0] + p.ux * p.s - p.uz * (p.off + p.push), z = p.L.a[2] + p.uz * p.s + p.ux * (p.off + p.push);
        // step out of a cleared patch [x, z, r]
        const K = api.clear; let cx = 0, cz = 0;
        if (K) { const dx = x - K[0], dz = z - K[1], d = Math.hypot(dx, dz) || 0.01; if (d < K[2]) { cx = dx / d * (K[2] - d); cz = dz / d * (K[2] - d); } }
        const e = dt ? Math.min(1, dt * 6) : 1; p.cx = (p.cx || 0) + (cx - (p.cx || 0)) * e; p.cz = (p.cz || 0) + (cz - (p.cz || 0)) * e; x += p.cx; z += p.cz;
        let want = 0;
        if (avoid) for (const a of avoid) {
          const dx = x - a[0], dz = z - a[2], d = Math.hypot(dx, dz);
          if (d < 2.2) { const side = -dx * p.uz + dz * p.ux; want += (side >= 0 ? 1 : -1) * (2.2 - d) * 0.9; }
        }
        if (want) p.push = Math.max(-1.4, Math.min(1.4, p.push + want * Math.min(1, dt * 3))); else p.push *= 1 - Math.min(1, dt * 0.8);
        p.ph += sp * dt * 4.6;
        p.x = x; p.z = z; const gazing = api.gaze && !sp && Math.hypot(x - api.gaze[0], z - api.gaze[2]) < 45;
        if (p.v || gazing) { const t = gazing ? Math.atan2(api.gaze[0] - x, api.gaze[2] - z) : Math.atan2(p.ux * p.dir, p.uz * p.dir); let d = (t - p.yaw) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; p.yaw = dt ? p.yaw + d * Math.min(1, dt * 5) : t; }
        if (ext) {
          // drive the gait from walking speed alone, so sidestepping never reads as a sprint
          const clip = !sp ? 'idle' : sp > 3 ? 'run' : 'walk'; if (clip !== p.clip) { p.clip = clip; ext.anim(i, clip); }
          p.cyc = ((p.cyc ?? p.ph / 6.2832) + (sp ? (sp * dt) / ((sp > 3 ? 2.6 : 1.45) * p.h) : dt * 0.25)) % 1;
          pos[0] = x; pos[1] = p.L.a[1]; pos[2] = z; ext.set(i, pos, p.yaw, p.cyc * 6.2832);
        } else own.put(i, p, x, z, sp);
      }
      if (ext) ext.update(dt); else own.flush();
    },
  };
  api.update(0); return api;
}

function ownMesh(P, r, o) {
  const N = Math.max(1, P.length), g = body();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), coat = new Float32Array(N * 3), skin = new Float32Array(N * 3), c = new THREE.Color();
  P.forEach((p, i) => { c.setHex(r.pick(o.coats || COATS)).toArray(coat, i * 3); c.setHex(r.pick(SKIN)).toArray(skin, i * 3); anim.setXYZW(i, p.ph, p.v ? 1 : 0, r() < (o.bags ?? 0.4) ? 1 : 0, r()); });
  g.setAttribute('anim', anim); g.setAttribute('coat', new THREE.InstancedBufferAttribute(coat, 3)); g.setAttribute('skin', new THREE.InstancedBufferAttribute(skin, 3));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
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
    put(i, p, x, z, sp) { q.setFromAxisAngle(Y, p.yaw); m.compose(v.set(x, p.L.a[1], z), q, s.setScalar(p.h)); mesh.setMatrixAt(i, m); anim.setX(i, p.ph); anim.setY(i, sp ? 1 : 0); },
    flush() { mesh.instanceMatrix.needsUpdate = true; anim.needsUpdate = true; },
  };
}
