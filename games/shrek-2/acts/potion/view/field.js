// A coarse volume of light laid over a whole interior. It carries what the handful of live lamps cannot:
// the coloured spill of every vat and sconce, pools where the key light falls, and the gloom under a high roof.
// Builders record sources with `spill` (see craft.py); the volume itself is filled here when the stage loads.
import * as THREE from '../../../vendor/three.module.min.js';
import { extend, cloneMat } from './mats.js';
import { MATDEFS } from './matdefs.js';

const MAX = 4; // brightest spill the volume holds

const CODE = {
  fpars: `uniform vec4 potGP, potGC; uniform highp sampler3D potFA, potFB; uniform vec3 potF0, potF1; uniform vec4 potFK; uniform vec3 potFT;
vec4 potLa = vec4(0., 0., 0., 1.); vec4 potLb = vec4(0., 0., 0., 1.);`,
  emit: `{
    vec3 gn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    vec3 q = (vS2W + gn * potFK.w - potF0) * potF1;
    potLa = texture(potFA, q); potLb = texture(potFB, q);
    potLa.rgb *= potLa.rgb * ${MAX.toFixed(1)}; potLb.xyz = potLb.xyz * 2. - 1.;
  }`,
  sunHook: 'directLight.color *= mix(1., potLa.a * 2., potFK.y);',
  light: `{
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    float amb = mix(1., potLb.a * 2., potFK.z);
    reflectedLight.indirectDiffuse *= amb; reflectedLight.indirectSpecular *= amb;
    float dl = length(potLb.xyz); vec3 ld = potLb.xyz / max(dl, 1e-3);
    float face = mix(.75, .15 + 1.25 * saturate(dot(wn, ld) * .8 + .2), saturate(dl));
    vec3 sp = potLa.rgb * potFT * potFK.x * s2Occ;
    reflectedLight.indirectDiffuse += material.diffuseColor * sp * face;
    vec3 lv = (viewMatrix * vec4(ld, 0.)).xyz;
    float sh = pow(saturate(dot(normal, normalize(lv + geometryViewDir))), mix(60., 6., material.roughness));
    reflectedLight.indirectSpecular += sp * sh * (1. - material.roughness) * (material.specularColor * 3. + .04) * saturate(dl);
    if (potGP.w > 0.) {
      vec3 gd = potGP.xyz - vS2W; float gl = length(gd), gf = saturate(1. - gl / potGP.w); gf *= gf * potGC.a;
      vec3 gn = gd / max(gl, .01); vec3 gc = potGC.rgb * gf * s2Occ;
      reflectedLight.indirectDiffuse += material.diffuseColor * gc * (.2 + .9 * saturate(dot(wn, gn) * .8 + .2));
      reflectedLight.indirectSpecular += gc * pow(saturate(dot(normal, normalize((viewMatrix * vec4(gn, 0.)).xyz + geometryViewDir))), mix(50., 6., material.roughness)) * (1. - material.roughness) * (material.specularColor * 3. + .04);
    }
  }`,
};

/* o: { box: [x0,y0,z0,x1,y1,z1], cell, sources: [{pos, color, power, range, to}],
       key(x,y,z) -> 0..2 multiplier on the key light, amb(x,y,z) -> 0..2 on ambient,
       blocks: [[x0,y0,z0,x1,y1,z1]] that stop spill, gain, keyK, ambK, tint,
       glow: { pos, range, color, power } one live source, driven through F.glow (rgb, power) } */
export function lightField(S, o) {
  if (!S.R.extend || S.level < 1) return null;
  const [x0, y0, z0, x1, y1, z1] = o.box, cell = (o.cell || 1) * (S.level < 2 ? 1.5 : 1);
  const nx = Math.max(2, Math.ceil((x1 - x0) / cell)), ny = Math.max(2, Math.ceil((y1 - y0) / cell)), nz = Math.max(2, Math.ceil((z1 - z0) / cell));
  const cx = (x1 - x0) / nx, cy = (y1 - y0) / ny, cz = (z1 - z0) / nz, n = nx * ny * nz;
  const L = new Float32Array(n * 3), D = new Float32Array(n * 3), W = new Float32Array(n);
  const idx = (i, j, k) => (k * ny + j) * nx + i;
  const col = new THREE.Color();
  const blocks = o.blocks || [];
  const blocked = (ax, ay, az, bx, by, bz) => {
    for (const b of blocks) {
      let t0 = 0, t1 = 1; const a = [ax, ay, az], d = [bx - ax, by - ay, bz - az];
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        if (Math.abs(d[i]) < 1e-6) { if (a[i] < b[i] || a[i] > b[i + 3]) t0 = 2; continue; }
        let u = (b[i] - a[i]) / d[i], v = (b[i + 3] - a[i]) / d[i]; if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      }
      if (t0 <= t1 && t1 < 1) return true;
    }
    return false;
  };
  for (const s of o.sources || []) {
    const [px, py, pz] = s.pos, R = s.range || 8, P = s.power ?? 1, e = s.to || s.pos;
    col.set(s.color || '#ffc080');
    const ex = e[0] - px, ey = e[1] - py, ez = e[2] - pz, el = ex * ex + ey * ey + ez * ez;
    const lo = (a, b, o0, c) => Math.max(0, Math.floor((Math.min(a, b) - R - o0) / c)), hi = (a, b, o0, c, m) => Math.min(m - 1, Math.ceil((Math.max(a, b) + R - o0) / c));
    for (let k = lo(pz, e[2], z0, cz); k <= hi(pz, e[2], z0, cz, nz); k++) for (let j = lo(py, e[1], y0, cy); j <= hi(py, e[1], y0, cy, ny); j++) for (let i = lo(px, e[0], x0, cx); i <= hi(px, e[0], x0, cx, nx); i++) {
      const x = x0 + (i + 0.5) * cx, y = y0 + (j + 0.5) * cy, z = z0 + (k + 0.5) * cz;
      const t = el ? Math.min(1, Math.max(0, ((x - px) * ex + (y - py) * ey + (z - pz) * ez) / el)) : 0;
      const sx = px + ex * t, sy = py + ey * t, sz = pz + ez * t, dx = sx - x, dy = sy - y, dz = sz - z, d = Math.hypot(dx, dy, dz);
      if (d >= R) continue;
      if (blocks.length && !s.through && blocked(sx, sy, sz, x, y, z)) continue;
      const f = 1 - d / R, w = P * f * f * (s.soft ? 1 : 1 / (0.35 + 2.5 * (d / R) * (d / R)) * 0.6), q = idx(i, j, k), l = w * (0.3 * col.r + 0.6 * col.g + 0.1 * col.b + 0.2);
      L[q * 3] += col.r * w; L[q * 3 + 1] += col.g * w; L[q * 3 + 2] += col.b * w;
      const inv = l / Math.max(d, 0.3); D[q * 3] += dx * inv; D[q * 3 + 1] += dy * inv; D[q * 3 + 2] += dz * inv; W[q] += l;
    }
  }
  const A = new Uint8Array(n * 4), B = new Uint8Array(n * 4), b8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = idx(i, j, k), x = x0 + (i + 0.5) * cx, y = y0 + (j + 0.5) * cy, z = z0 + (k + 0.5) * cz;
    for (let c = 0; c < 3; c++) { A[q * 4 + c] = b8(Math.sqrt(Math.min(1, L[q * 3 + c] / MAX))); B[q * 4 + c] = b8(0.5 + 0.5 * (W[q] > 1e-5 ? D[q * 3 + c] / W[q] : 0)); }
    A[q * 4 + 3] = b8((o.key ? o.key(x, y, z) : 1) / 2); B[q * 4 + 3] = b8((o.amb ? o.amb(x, y, z) : 1) / 2);
  }
  const vol = data => { const t = new THREE.Data3DTexture(data, nx, ny, nz); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const U = {
    potFA: { value: vol(A) }, potFB: { value: vol(B) },
    potF0: { value: new THREE.Vector3(x0, y0, z0) }, potF1: { value: new THREE.Vector3(1 / (x1 - x0), 1 / (y1 - y0), 1 / (z1 - z0)) },
    potFK: { value: new THREE.Vector4(o.gain ?? 1, o.keyK ?? 1, o.ambK ?? 1, cell * 0.6) }, potFT: { value: new THREE.Color(o.tint ?? 0xffffff) },
    potGP: { value: new THREE.Vector4(...(o.glow?.pos || [0, 0, 0]), o.glow?.range || 0) }, potGC: { value: new THREE.Vector4(0, 0, 0, o.glow?.power || 0) },
  };
  if (o.glow) { col.set(o.glow.color || '#ffffff'); Object.assign(U.potGC.value, { x: col.r, y: col.g, z: col.b }); }
  const made = new Map();
  const F = {
    U, gain: U.potFK.value, tint: U.potFT.value, glow: U.potGC.value,
    apply(root) {
      root.traverse(m => {
        if (!m.isMesh || !m.material?.isMeshStandardMaterial) return;
        const part = m.userData.part, d = MATDEFS[part];
        if (!part || d?.clear || m.material.userData.potField || o.skip?.includes(part)) return;
        let c = made.get(m.material);
        if (!c) { c = extend(cloneMat(m.material), CODE, U); c.userData.potField = true; made.set(m.material, c); }
        m.material = c;
      });
      return F;
    },
  };
  S.onEnd(() => { U.potFA.value.dispose(); U.potFB.value.dispose(); for (const c of made.values()) c.dispose(); });
  return F.apply(S.root);
}
