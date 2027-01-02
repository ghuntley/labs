// Dense grass around the camera. Blades live in world-anchored tiles and are shaped on the GPU.
import * as THREE from '../three.js';
import { rng, rgb, dataTex, clamp } from './util.js';
import { coverageMips } from './mips.js';
import { macroNoise } from './noise.js';

// Patch of `n` blades inside a unit tile. position = (side -1..1, t 0..1, 0); gRoot = (x, z, r1, r2).
function patch(n, segs, cards, seed) {
  const r = rng(seed), P = [], R = [], I = []; let v = 0;
  // blades grow in tufts that share a facing and a height
  const tufts = Array.from({ length: Math.max(4, Math.round(n / 9)) }, () => [r(), r(), r(), r()]);
  for (let i = 0; i < n; i++) {
    let root = [r(), r(), r(), r()];
    if (!cards && r() < 0.7) { const t = tufts[i % tufts.length], g = () => (r() + r() - 1) * 0.09; root = [(t[0] + g() + 1) % 1, (t[1] + g() + 1) % 1, (t[2] + (r() - 0.5) * 0.5 + 1) % 1, clamp(t[3] + (r() - 0.5) * 0.5)]; }
    if (cards) {
      for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, 0); R.push(...root); }
      I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; continue;
    }
    for (let s = 0; s < segs; s++) { const t = s / segs; P.push(-1, t, 0, 1, t, 0); R.push(...root, ...root); }
    P.push(0, 1, 0); R.push(...root);
    for (let s = 0; s < segs - 1; s++) { const a = v + s * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    I.push(v + segs * 2 - 2, v + segs * 2 - 1, v + segs * 2); v += segs * 2 + 1;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('gRoot', new THREE.BufferAttribute(new Float32Array(R), 4));
  g.setIndex(I); g.instanceCount = 0;
  return g;
}

let tuftTex = null;
function tuft() {
  if (tuftTex) return tuftTex;
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(9);
  for (let i = 0; i < n * n; i++) d.set([200, 200, 200, 0], i * 4);
  for (let b = 0; b < 150; b++) {
    const x0 = 30 + r() * 196, env = 1 - Math.abs(x0 - 128) / 150, h = (70 + r() * 180) * (0.55 + 0.45 * env), lean = (r() - 0.5) * 90 + (x0 - 128) * 0.3, w = 2.5 + r() * 3, s = 0.6 + r() * 0.4;
    for (let y = 0; y < h; y++) { const t = y / h, cx = x0 + lean * t * t, ww = w * (1 - t * 0.9) + 0.5; for (let x = Math.floor(cx - ww); x <= cx + ww; x++) if (x >= 2 && x < n - 2) { const c = 255 * s * (0.6 + 0.4 * t); d.set([c, c, c, 255], ((n - 1 - y) * n + x) * 4); } }
  }
  const mips = coverageMips(d, n, n);
  tuftTex = new THREE.DataTexture(mips[0].data, n, n); tuftTex.mipmaps = mips; tuftTex.minFilter = THREE.LinearMipmapLinearFilter; tuftTex.magFilter = THREE.LinearFilter; tuftTex.generateMipmaps = false; tuftTex.needsUpdate = true;
  return tuftTex;
}

export function createGrass(ctx, land, o, parent) {
  const C = land.control.near, U = land.uniforms || {};
  const color = rgb(o.color, [0.075, 0.115, 0.028]), dry = rgb(o.dryColor, [0.2, 0.17, 0.07]);
  // r density, g height, b dryness, a sun visibility
  const res = Math.min(512, C.res), data = new Uint8Array(res * res * 4), st = C.res / res, base = new Float32Array(res * res);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const k = (Math.floor(j * st) * C.res + Math.floor(i * st)) * 4, x = C.x0 + (i + 0.5) / res * C.size, z = C.z0 + (j + 0.5) / res * C.size, q = (j * res + i) * 4;
    let d = o.override ? 1 - Math.max(C.L[0][k + 2], C.L[1][k + 1], C.L[0][k + 1], C.L[1][k]) / 255 : C.L[1][k + 3] / 255;
    if (o.mask) d *= o.mask(x, z);
    if (o.exclude) d *= 1 - o.exclude(x, z);
    const can = C.L[3][k] / 255, moist = C.L[3][k + 2] / 255;
    d *= 1 - can * (1 - (o.underTrees ?? 0.3));
    base[j * res + i] = d;
    data[q] = clamp(d) * 255; data[q + 1] = clamp(0.35 + moist * 0.6 + (o.heightMask ? o.heightMask(x, z) : 0)) * 255;
    data[q + 2] = clamp((o.dry ?? 0.25) + (0.5 - moist) * 0.5) * 255; data[q + 3] = C.L[2][k + 3];
  }
  const map = dataTex(data, res, res);
  if (U.uGrass) { U.uGrass.value.set(...color); U.uGDry?.value.set(...dry, o.dry ?? 0.25); }

  const group = new THREE.Group(); group.name = 'nature-grass'; parent.add(group);
  let rings = [], radius = 0; const last = new THREE.Vector3(1e9, 0, 0), cam = new THREE.Vector3(), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), lastDir = new THREE.Vector3(), dir = new THREE.Vector3();
  const densAt = (x, z) => { const i = ((x - C.x0) / C.size * res) | 0, j = ((z - C.z0) / C.size * res) | 0; return i < 0 || j < 0 || i >= res || j >= res ? 0 : base[j * res + i]; };

  function clear() { for (const R of rings) { group.remove(R.mesh); R.mesh.geometry.dispose(); R.mesh.material.dispose(); } rings = []; }
  function rebuild() {
    clear(); last.x = 1e9;
    const Q = ctx.tier; radius = Math.min(o.radiusM ?? Q.grassRadiusM, Q.grassRadiusM * 1.5);
    const reach = Q.grassBlades ? radius * (Q.grassCards ? 1 : 1.7) : 0;
    if (U.uGrassP) { U.uGrassP.value.x = Math.max(reach, 1); U.uGrassP.value.y = clamp((o.density ?? 1) * 1.2) * (o.underlay ?? 1); }
    if (!ctx.bridge || !Q.grassBlades || radius <= 0) return;
    const dk = clamp(o.density ?? 1, 0.05, 2), total = Q.grassBlades * dk;
    // rings of growing tiles; each holds a share of the budget. [from, to, tile, count, cards]
    const spec = Q.grassCards ? [[0, 0.45, 4, total * 0.14, 1], [0.45, 1, 8, total * 0.14, 1]]
      : [[0, 0.25, 2, total * 0.5, 0], [0.25, 0.55, 4, total * 0.32, 0], [0.55, 1, 8, total * 0.18, 0], [0.8, 1.7, 16, (Q.grassFar || 0) * dk, 1]].filter(s => s[3] > 0);
    spec.forEach(([a, b, tile, count, cd], ri) => {
      const cards = !!cd, r0 = a * radius, r1 = b * radius, areaM = Math.PI * (r1 * r1 - r0 * r0);
      // only about 40% of the disc is in view, so spend the budget there
      const per = Math.max(4, Math.round(count / (areaM * 0.45) * tile * tile));
      const n = Math.min(per, cards ? 500 : 2400), g = patch(n, ri === 0 ? 4 : ri === 1 ? 3 : 2, cards, 17 + ri);
      const cap = Math.ceil(areaM / (tile * tile) * 1.6) + 16;
      const ia = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); ia.setUsage(THREE.DynamicDrawUsage); g.setAttribute('gTile', ia);
      const mat = ctx.gfx.grassMaterial(ctx, { cards, tuft: cards ? tuft() : null, map, height: land.heightTexture, noise: macroNoise(), bounds: [C.x0, C.z0, C.size], color, dry, o, ring: [r0, r1, reach, tile], width: (o.widthM ?? 0.011) * [1, 1.8, 3.2, 3][ri], outer: ri === spec.length - 1 });
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.kit = { noShadow: true, noReflect: true };
      group.add(mesh); rings.push({ mesh, ia, cap, r0, r1, tile, n });
    });
  }
  function update() {
    if (!rings.length) return;
    const c = ctx.engine.camera; c.getWorldPosition(cam); c.getWorldDirection(dir);
    if (cam.distanceToSquared(last) < 1 && dir.dot(lastDir) > 0.995) return;
    last.copy(cam); lastDir.copy(dir);
    fr.setFromProjectionMatrix(pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    for (const R of rings) {
      const t = R.tile, n = Math.ceil(R.r1 / t) + 1, ci = Math.floor(cam.x / t), cj = Math.floor(cam.z / t); let k = 0;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const x = (ci + i) * t, z = (cj + j) * t;
        const dx = Math.max(x - cam.x, 0, cam.x - x - t), dz = Math.max(z - cam.z, 0, cam.z - z - t), dn = Math.hypot(dx, dz);
        const dfar = Math.hypot(Math.max(Math.abs(x - cam.x), Math.abs(x + t - cam.x)), Math.max(Math.abs(z - cam.z), Math.abs(z + t - cam.z)));
        if (dn > R.r1 || dfar < R.r0) continue;
        if (!(densAt(x + t / 2, z + t / 2) + densAt(x, z) + densAt(x + t, z) + densAt(x, z + t) + densAt(x + t, z + t) > 0.02)) continue;
        sph.center.set(x + t / 2, land.heightAt(x + t / 2, z + t / 2), z + t / 2); sph.radius = t;
        if (!fr.intersectsSphere(sph) || k >= R.cap) continue;
        R.ia.array.set([x, z, t, ((ci + i) * 7.13 + (cj + j) * 3.71) % 1], k * 4); k++;
      }
      R.mesh.geometry.instanceCount = k; R.mesh.visible = k > 0; R.ia.clearUpdateRanges(); R.ia.addUpdateRange(0, Math.max(1, k) * 4); R.ia.needsUpdate = true;
    }
  }
  rebuild();
  return { update, rebuild, group, count: () => rings.reduce((s, R) => s + R.n * R.mesh.geometry.instanceCount, 0), dispose() { clear(); map.dispose(); parent.remove(group); if (U.uGrassP) U.uGrassP.value.y = 0; } };
}
