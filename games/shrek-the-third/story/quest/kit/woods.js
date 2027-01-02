// Woodland built from scans: ground that blends scanned earth and turf, fractured rock, and trees whose crowns are
// made of scanned leaves (assets/quest/hero/leaves.webp, composed by tests/shrek-the-third/quest/build/leaves.py).
// Everything takes the set's light rig.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng, noise2, clamp, lerp, smooth, add, sub, mul, madd, cross, norm, mix3, spline } from '../../../core/math.js';
import { surfMaps, surface, surfGeo } from './hero.js';
import { Geo } from './geo.js';
import { MATS } from './mats.js';

const TAU = Math.PI * 2;
const tier = S => S.q?.detail ?? 3;
const lin = (c, k = 1) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
const vec = (c, k = 1) => new THREE.Vector3(...lin(c, k));
const rigOf = (S, o) => (o.rig === false ? null : S.rig || null);
const rigIn = R => (R ? R.body + R.pre : '');

// Maps of a hero surface, or of a library surface when `surf` is absent. -> {a, n uniforms, tile, mean}
async function mapsOf(S, l) {
  if (l.surf) { const m = await surfMaps(S.R, l.surf, { cap: l.cap }); return { a: { value: m.a }, n: { value: m.n }, tile: m.tile, mean: m.mean }; }
  const m = S.R.maps(MATS[l.id]?.id || l.id); return { a: m.a, n: m.n, tile: m.tile, mean: m.mean };
}
const gain = (mean, tint, k = 1) => { if (!tint) return new THREE.Vector3(k, k, k); const t = lin(tint); return new THREE.Vector3(t[0] / mean[0] * k, t[1] / mean[1] * k, t[2] / mean[2] * k); };

// Foliage and thin things between the lens and the player dissolve.
const SEE = `if (uSee.w > 0.) { vec3 ax = uSee.xyz - cameraPosition; float al = length(ax); ax /= max(al, 1e-3); vec3 rel = vW - cameraPosition; float along = dot(rel, ax);
  if (along < al - .8) { float rad = length(rel - ax * along); float k = max((1. - smoothstep(.8, 1.8, rad)) * (1. - smoothstep(al - 2., al - .8, along)), 1. - smoothstep(.5, 1.5, along)); if (k > ign(gl_FragCoord.xy)) discard; } }`;

// ------------------------------------------------------------------ ground
// Sample positions along one axis, closer together inside `fine` spans [[a, b, step]].
function axis(a, b, step, fine = []) {
  const out = [a]; let v = a;
  while (v < b - 1e-6) {
    let s = step;
    for (const [f0, f1, fs] of fine) { const d = v < f0 ? f0 - v : v > f1 ? v - f1 : 0; s = Math.min(s, fs + d * 0.25); }
    v = Math.min(b, v + s); if (b - v < s * 0.4) v = b; out.push(v);
  }
  return out;
}

// o: {bounds, step, fine:{x:[[a,b,s]], z}, height, layers:[{surf|id, tint, k, scale, rough, bump, tri}] (up to 4),
//     splat(x,z,y,slope)->weights, tint(x,z,y)->[r,g,b], map:{bounds, res} for a finer splat texture, water, glsl}
export async function ground(S, o) {
  const R = S.R, H = o.height || S.def.terrain, [x0, z0, x1, z1] = o.bounds, q = [2.4, 1.6, 1.4, 1, 1][tier(S)] ?? 1;
  const sc = l => (l || []).map(([a, b, s]) => [a, b, s * q]);
  const X = axis(x0, x1, (o.step || 2) * q, sc(o.fine?.x)), Z = axis(z0, z1, (o.step || 2) * q, sc(o.fine?.z)), nx = X.length, nz = Z.length, cnt = nx * nz;
  const P = new Float32Array(cnt * 3), N = new Float32Array(cnt * 3), W = new Float32Array(cnt * 4), C = new Float32Array(cnt * 3), I = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; P[k] = X[i]; P[k + 1] = H(X[i], Z[j]); P[k + 2] = Z[j]; }
  const yAt = (i, j) => P[(clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)) * 3 + 1];
  const put = (arr, k, w) => { let s = 0; for (let c = 0; c < 4; c++) s += w[c] || 0; for (let c = 0; c < 4; c++) arr[k * 4 + c] = (w[c] || 0) / (s || 1); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
    const n = norm([(yAt(i0, j) - yAt(i1, j)) / (X[i1] - X[i0]), 1, (yAt(i, j0) - yAt(i, j1)) / (Z[j1] - Z[j0])]); N.set(n, k * 3);
    const x = X[i], z = Z[j], y = P[k * 3 + 1];
    put(W, k, o.splat(x, z, y, 1 - n[1])); C.set(o.tint ? o.tint(x, z, y) : [1, 1, 1], k * 3);
  }
  let t = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; I[t++] = a; I[t++] = a + nx; I[t++] = a + 1; I[t++] = a + 1; I[t++] = a + nx; I[t++] = a + nx + 1; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('splat', new THREE.BufferAttribute(W, 4)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere();
  const layers = o.layers.slice(0, 4), nl = layers.length;
  let mat;
  if (R.patch && R.maps) {
    const maps = await Promise.all(layers.map(l => mapsOf(S, l))), rig = rigOf(S, o), U = { ...(rig?.u || {}) }, idx = [...Array(nl).keys()];
    layers.forEach((l, i) => {
      const m = maps[i], g = gain(m.mean, l.tint, l.k ?? 1);
      U['tA' + i] = m.a; U['tN' + i] = m.n; U['uL' + i] = { value: new THREE.Vector4(g.x, g.y, g.z, 1 / (m.tile * (l.scale || 1))) };
      U['uK' + i] = { value: new THREE.Vector4(l.rough ?? 0.9, l.bump ?? 1.2, l.lift || 0, 0) };
    });
    let fine = '';
    if (o.map && tier(S) > 0) {
      const [a, b, c, d] = o.map.bounds, res = Math.round((o.map.res || 256) * (tier(S) < 2 ? 0.5 : 1)), rz = Math.round(res * (d - b) / (c - a)), D = new Uint8Array(res * rz * 4), w4 = [0, 0, 0, 0];
      for (let j = 0; j < rz; j++) for (let i = 0; i < res; i++) {
        const x = a + (i + 0.5) / res * (c - a), z = b + (j + 0.5) / rz * (d - b), y = H(x, z), e = 0.6, sl = 1 - 1 / Math.hypot(1, (H(x + e, z) - y) / e, (H(x, z + e) - y) / e);
        put(w4, 0, o.splat(x, z, y, sl)); for (let k = 0; k < 4; k++) D[(j * res + i) * 4 + k] = w4[k] * 255;
      }
      const tx = new THREE.DataTexture(D, res, rz); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; S.trash.push(tx);
      U.tSplat = { value: tx }; U.uSplat = { value: new THREE.Vector4(a, b, 1 / (c - a), 1 / (d - b)) };
      fine = '{ vec2 su = (wp - uSplat.xy) * uSplat.zw; vec2 e = min(su, 1. - su); w = mix(w, texture2D(tSplat, su), smoothstep(0., .04, min(e.x, e.y))); }';
    }
    const top = nl > 2 ? `max(max(hh.x, hh.y), ${nl > 3 ? 'max(hh.z, hh.w)' : 'hh.z'})` : 'max(hh.x, hh.y)';
    mat = R.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
      key: `qground${nl}${fine ? 'm' : ''}${rig?.key || ''}${o.key || ''}`, uniforms: U,
      vHead: 'attribute vec4 splat; varying vec4 vSplat;', vBegin: 'vSplat = splat;',
      fHead: `varying vec4 vSplat; ${idx.map(i => `uniform sampler2D tA${i}, tN${i}; uniform vec4 uL${i}, uK${i};`).join('\n')} ${fine ? 'uniform sampler2D tSplat; uniform vec4 uSplat;' : ''}
        vec3 grN; float grR; ${rig?.head || ''} ${o.head || ''}`,
      fMap: `{
        vec2 wp = vW.xz; float dist = length(vW - cameraPosition), far = smoothstep(12., 60., dist);
        vec3 n1 = texture2D(tNoise, wp * .021).rgb, n2 = texture2D(tNoise, wp * .13 + .3).rgb, n3 = texture2D(tNoise, wp * .71 + .6).rgb;
        vec4 w = vSplat; ${fine}
        w = max(w + (vec4(n2.r, n2.g, n3.r, n3.g) - .5) * .5 * step(.01, w) * step(w, vec4(.99)), 0.);
        vec2 gx = dFdx(wp), gy = dFdy(wp);
        float sw = smoothstep(.38, .58, n1.g);   // two layings of each scan, swapped in broad patches to hide the repeat
        const mat2 ROT = mat2(.8, .6, -.6, .8);
        vec3 A[${nl}]; vec3 Nn[${nl}]; vec4 hh = vec4(-1.);
        ${idx.map(i => `A[${i}] = vec3(0.); Nn[${i}] = vec3(0., 0., .5);
        if (w[${i}] > .004) {
          float k = uL${i}.w; vec2 q = wp * k, dx = gx * k, dy = gy * k;
          ${layers[i].tri ? `if (gWN.y < .72) { q = (abs(gWN.x) > abs(gWN.z) ? vW.zy : vW.xy) * vec2(k, -k); dx = dFdx(q); dy = dFdy(q); }` : ''}
          #if S3Q > 0
          vec2 q2 = ROT * q * .83 + .37, dx2 = ROT * dx * .83, dy2 = ROT * dy * .83;
          vec3 c = mix(textureGrad(tA${i}, q, dx, dy).rgb, textureGrad(tA${i}, q2, dx2, dy2).rgb, sw);
          vec3 m1 = textureGrad(tN${i}, q, dx, dy).rgb, m2 = textureGrad(tN${i}, q2, dx2, dy2).rgb;
          vec2 a1 = m1.xy * 2. - 1., a2 = (m2.xy * 2. - 1.) * vec2(1., -1.); a2 = (transpose(ROT) * a2) * vec2(1., -1.);
          vec3 nm = vec3(mix(a1, a2, sw) * uK${i}.y, mix(m1.b, m2.b, sw));
          c = mix(c, textureGrad(tA${i}, q * .21 + .11, dx * .21, dy * .21).rgb, .15 + far * .45);
          #else
          vec3 c = textureGrad(tA${i}, q, dx, dy).rgb; vec3 nm = vec3(0., 0., .5);
          #endif
          A[${i}] = c * uL${i}.rgb; Nn[${i}] = nm; hh[${i}] = w[${i}] + nm.z * .55 + uK${i}.z;
        }`).join('\n')}
        float top = ${top} - .22, tot = 0., hgt = 0.; vec3 acc = vec3(0.); vec2 nacc = vec2(0.); grR = 0.;
        ${idx.map(i => `{ float k = max(hh[${i}] - top, 0.) * min(1., w[${i}] * 6.); acc += A[${i}] * k; nacc += Nn[${i}].xy * k; hgt += Nn[${i}].z * k; grR += uK${i}.x * k; tot += k; }`).join('\n')}
        tot = max(tot, 1e-4); acc /= tot; nacc /= tot; hgt /= tot; grR = grR / tot + (.5 - hgt) * .15;
        acc *= (.84 + .34 * n1.r) * (.92 + .16 * n3.g);
        ${o.glsl || ''}
        ${o.water !== undefined ? `{ float wet = 1. - smoothstep(.05, .7, vW.y - ${(o.water).toFixed(2)} + (n2.r - .5) * .4); acc *= 1. - wet * .45; grR = mix(grR, .25, wet); nacc *= 1. - wet * .6; }` : ''}
        diffuseColor.rgb *= acc;
        grN = normalize(gWN + vec3(nacc.x, 0., -nacc.y) * (1. - far * .6));
        gAO = mix(.62, 1., smoothstep(.05, .6, hgt)); gRim = 0.;
      }
      ${rigIn(rig)}`,
      fRough: 'float roughnessFactor = clamp(grR - uWet * .45, .1, 1.); diffuseColor.rgb *= 1. - uWet * .3;',
      fNormal: 'normal = normalize((viewMatrix * vec4(grN, 0.)).xyz);',
      fPre: rig ? rig.post : '',
      fLight: 'reflectedLight.indirectSpecular *= .6;',
    });
  } else mat = new THREE.MeshStandardMaterial({ color: layers[0].tint || '#6a6a40', vertexColors: true, roughness: 1 });
  mat.userData.qrig = true;
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = !!o.shadow; m.name = 'ground';
  S.trash.push(geo, mat); S.root.add(m);
  return m;
}

// ------------------------------------------------------------------ rock
// Scanned rock laid on from three sides, with bedding, lichen and moss. Vertex colour multiplies; aO is occlusion.
export async function rockMat(S, o = {}) {
  const R = S.R, rig = rigOf(S, o);
  if (!R.patch) { const m = new THREE.MeshStandardMaterial({ color: o.tint || '#857a6e', vertexColors: true, roughness: 0.9 }); S.trash.push(m); return m; }
  const mp = await mapsOf(S, { surf: o.surf || 'crag' }), g = gain(mp.mean, o.tint, o.k ?? 1);
  const m = R.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
    key: 'qrock' + (rig?.key || ''), uniforms: { ...(rig?.u || {}), tRa: mp.a, tRn: mp.n, uRg: { value: new THREE.Vector4(g.x, g.y, g.z, 1 / (mp.tile * (o.scale || 1))) }, uRm: { value: vec(o.mossCol || '#5a5a24') }, uRp: { value: new THREE.Vector4(o.moss ?? 0.4, o.bump ?? 1.3, o.wet || 0, o.water ?? -1000) } },
    vHead: 'attribute float aO; varying float vRo;', vBegin: 'vRo = aO;',
    fHead: `uniform sampler2D tRa, tRn; uniform vec4 uRg, uRp; uniform vec3 uRm; varying float vRo; vec3 rkN; float rkR; ${rig?.head || ''}`,
    fMap: `{
      vec3 bw = pow(abs(gWN), vec3(5.)); bw /= bw.x + bw.y + bw.z;
      vec3 p = vW * uRg.w; vec2 ux = vec2(p.z, -p.y), uy = p.xz, uz = vec2(p.x, -p.y);
      vec3 c = texture2D(tRa, ux).rgb * bw.x + texture2D(tRa, uy).rgb * bw.y + texture2D(tRa, uz).rgb * bw.z;
      vec3 nx = texture2D(tRn, ux).rgb, ny = texture2D(tRn, uy).rgb, nz = texture2D(tRn, uz).rgb;
      float h = nx.b * bw.x + ny.b * bw.y + nz.b * bw.z;
      vec2 ax = nx.xy * 2. - 1., ay = ny.xy * 2. - 1., az = nz.xy * 2. - 1.;
      vec3 dn = vec3(0., ax.y, ax.x) * bw.x + vec3(ay.x, 0., -ay.y) * bw.y + vec3(az.x, az.y, 0.) * bw.z;
      c *= uRg.rgb;
      vec2 wq = vec2(vW.x + vW.z * .6, vW.y + vW.z * .4);
      vec3 n1 = texture2D(tNoise, wq * .09).rgb, n2 = texture2D(tNoise, wq * .6 + .2).rgb;
      #if S3Q > 0
      // broad variation and tilted bedding
      float bed = sin(dot(vW, vec3(.35, 1., .2)) * 2.3 + n1.r * 7.) * .5 + .5;
      c *= (.8 + .4 * n1.g) * (.9 + .18 * smoothstep(.3, .7, bed));
      c = mix(c, c * vec3(1.12, 1., .86), smoothstep(.4, .7, n1.r));
      // streaks washed down the faces
      float st = texture2D(tNoise, vec2((vW.x + vW.z) * .5, vW.y * .06)).g; c *= mix(.82, 1.05, smoothstep(.3, .7, st));
      float lich = smoothstep(.62, .7, n2.r) * smoothstep(.4, .6, n1.g) * smoothstep(.3, .6, h); c = mix(c, vec3(.32, .3, .22), lich * .35);
      float mk = smoothstep(.62, .8, gWN.y * .5 + n1.r * .45 + n2.g * .35 + (uRp.x - .5) * .8 - h * .15) * step(.001, uRp.x);
      c = mix(c, uRm * (.6 + .9 * n2.r), mk); dn *= 1. - mk * .5;
      #else
      float mk = 0.;
      #endif
      rkR = mix(.95 - h * .2, 1., mk);
      float wet = max(uRp.z, 1. - smoothstep(.1, 1.4, vW.y - uRp.w + (n2.r - .5)));
      c *= 1. - wet * .45; rkR = mix(rkR, .35, wet);
      diffuseColor.rgb = c; rkN = normalize(gWN + dn * uRp.y);
      gAO = vRo * mix(.6, 1., smoothstep(.05, .55, h)); gRim = .08;
    }`,
    fSurf: rigIn(rig),
    fRough: 'float roughnessFactor = rkR;', fNormal: 'normal = normalize((viewMatrix * vec4(rkN, 0.)).xyz);', fPre: rig ? rig.post : '',
  });
  m.userData.qrig = true; S.trash.push(m); return m;
}

const n3 = (x, y, z, s = 0) => (noise2(x + z * 0.71, y - z * 0.53, s) + noise2(z * 1.1 - y * 0.4 + 31, x * 0.9 + y * 0.6, s + 7)) * 0.5;

// Collects rock shapes into one mesh.
export class Rocks {
  constructor(S) { this.S = S; this.P = []; this.N = []; this.C = []; this.O = []; this.I = []; }
  // A fractured mass. o: {seed, lean:[x,z], taper (0 block .. 1 spire), flat (depth/width), yaw, col, det, cuts, rough, sink}
  // Stands on (x, y, z), r across and h tall.
  add(x, y, z, r, h, o = {}) {
    const rnd = rng((o.seed || 1) * 977 + 13), seed = (o.seed || 1) * 3.7, det = o.det ? Math.max(2, Math.round(o.det * ([0.5, 1, 0.7, 1, 1.2][tier(this.S)] ?? 1))) : [3, 5, 6, 10, 14][tier(this.S)];
    const ico = new THREE.IcosahedronGeometry(1, det), src = ico.attributes.position, map = new Map(), V = [], T = [];
    for (let i = 0; i < src.count; i++) { const k = `${Math.round(src.getX(i) * 1e4)},${Math.round(src.getY(i) * 1e4)},${Math.round(src.getZ(i) * 1e4)}`; let id = map.get(k); if (id === undefined) { map.set(k, id = V.length); V.push([src.getX(i), src.getY(i), src.getZ(i)]); } T.push(id); }
    ico.dispose();
    const taper = o.taper ?? 0.7, flat = o.flat ?? 0.75, [lx, lz] = o.lean || [0, 0], yaw = o.yaw ?? rnd() * TAU, cy = Math.cos(yaw), sy = Math.sin(yaw), rough = o.rough ?? 1, sink = o.sink ?? 0.15;
    const planes = []; for (let i = 0; i < (o.cuts ?? 9); i++) { const a = rnd() * TAU, e = rnd.range(-0.2, 0.9), c = Math.cos(e); planes.push([[Math.cos(a) * c, Math.sin(e), Math.sin(a) * c], rnd.range(0.62, 0.9)]); }
    const bed = norm([rnd.range(-0.5, 0.5), 1, rnd.range(-0.5, 0.5)]), bedF = rnd.range(1.2, 2.2);
    const base = this.P.length / 3, col = o.col ? lin(o.col) : [1, 1, 1], tint = Array.isArray(o.mul) ? o.mul : col, size = Math.min(r * 2, h);
    const out = V.map(v => {
      let q = v.map(c => Math.sign(c) * Math.abs(c) ** 0.8);
      for (const [n, d] of planes) { const e = q[0] * n[0] + q[1] * n[1] + q[2] * n[2] - d; if (e > 0) q = madd(q, n, -e * 0.9); }
      const t = clamp((q[1] + 1) / 2), k = lerp(1, 1 - 0.85 * t ** 1.3, taper) * (1 + 0.25 * (1 - t) ** 3);
      let px = q[0] * r * k, pz = q[2] * r * flat * k, py = (t - sink) / (1 - sink) * h;
      // bedding ledges and broken faces
      const b = (px * bed[0] + py * bed[1] + pz * bed[2]) / Math.max(0.6, size) * bedF * 2, ledge = (b - Math.floor(b)) - 0.5;
      const f = 2.2 / size, big = n3(px * f + seed, py * f, pz * f, 3), mid = n3(px * f * 3 + seed, py * f * 3, pz * f * 3, 5), ridge = 1 - Math.abs(n3(px * f * 1.7, py * f * 1.2 + seed, pz * f * 1.7, 9)) * 3;
      const d = (big * 0.22 + mid * 0.07 + ridge * 0.05 + ledge * 0.05) * size * rough;
      px += v[0] * d; py += v[1] * d * 0.6; pz += v[2] * d;
      const wx = px * cy + pz * sy + lx * t ** 1.4, wz = -px * sy + pz * cy + lz * t ** 1.4;
      return [x + wx, y + py, z + wz, t, d / size];
    });
    const N = out.map(() => [0, 0, 0]);
    for (let i = 0; i < T.length; i += 3) { const a = out[T[i]], b = out[T[i + 1]], c = out[T[i + 2]], n = cross(sub(b, a), sub(c, a)); for (let j = 0; j < 3; j++) { const m = N[T[i + j]]; m[0] += n[0]; m[1] += n[1]; m[2] += n[2]; } }
    out.forEach((p, i) => { this.P.push(p[0], p[1], p[2]); this.N.push(...norm(N[i])); const k = 0.9 + 0.2 * p[3]; this.C.push(tint[0] * k, tint[1] * k, tint[2] * k); this.O.push(clamp(0.45 + 0.55 * smooth(p[3] / 0.45) + p[4] * 2, 0.3, 1)); });
    for (let i = 0; i < T.length; i += 3) { if (o.keepUnder || out[T[i]][3] > sink * 0.8 || out[T[i + 1]][3] > sink * 0.8 || out[T[i + 2]][3] > sink * 0.8) this.I.push(base + T[i], base + T[i + 1], base + T[i + 2]); }
    return this;
  }
  build(mat, o = {}) {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(this.O, 1));
    g.setIndex(this.I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.name = 'rocks'; this.S.trash.push(g); this.S.root.add(m); return m;
  }
}

// ------------------------------------------------------------------ leaves
// Atlas cells: 0 dense crown, 1 feathery crown, 2 loose spray, 3 maple crown, 4 grass, 5 fern, 6 fallen leaves, 7 shrub.
export const LEAF = { dense: 0, feather: 1, spray: 2, maple: 3, grass: 4, fern: 5, litter: 6, shrub: 7 };
export async function leafAtlas(S) {
  const path = 'assets/quest/hero/leaves.webp', cap = [512, 1024, 1024, 2048, 2048][tier(S)] || 1024;
  if (S.R.texture) return S.R.texture(path, { srgb: false, clamp: true, cap });
  const t = (await S.R.assets.texture(path, { srgb: false })).clone(); t.flipY = false; t.needsUpdate = true; S.trash.push(t); return t;
}

// o: {wind, see, fade:[from,to], glow (translucency), rough, tag}
export function leafMat(S, tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: o.rough ?? 0.62 });
  S.trash.push(m); m.userData.qrig = true; m.name = 'leaves';
  if (!S.R.patch) { m.color.setScalar(1); return m; }
  const rig = rigOf(S, o), fade = o.fade;
  if (S.q.msaa && !S.R.taa) m.alphaToCoverage = true;
  S.R.patch(m, {
    key: `qwood${rig?.key || ''}${o.see ? 's' : ''}${fade ? 'f' : ''}${o.wind === 0 ? 'n' : ''}`,
    uniforms: { ...(rig?.u || {}), uLf: { value: new THREE.Vector4(o.wind ?? 1, o.glow ?? 1, fade?.[0] || 0, fade?.[1] || 1) } },
    vHead: 'attribute vec4 aL; attribute vec3 aL2; uniform vec4 uLf; varying vec4 vLf; varying vec3 vL2;',
    vWorld: `vLf = aL; vL2 = aL2; ${o.wind === 0 ? '' : `float sw = aL.x * uLf.x; s3w.xyz += windAt(s3w.xyz, sw);
      s3w.xyz += vec3(sin(uTime * 4.1 + aL.w * 40.), sin(uTime * 5.3 + aL.w * 70.), cos(uTime * 3.7 + aL.w * 50.)) * .025 * sw * uWind.z;`}`,
    fHead: `uniform vec4 uLf; varying vec4 vLf; varying vec3 vL2; ${rig?.head || ''}`,
    fMap: `${o.see ? SEE : ''}
      vec4 lt = texture2D(map, vMapUv);
      // keep crowns full as the mips thin them out
      vec2 lq = vMapUv * vec2(textureSize(map, 0)); float lod = max(0., .5 * log2(max(dot(dFdx(lq), dFdx(lq)), dot(dFdy(lq), dFdy(lq)))));
      float la = lt.a * (1. + lod * .28);
      // cards seen edge-on thin away
      vec3 fn = cross(dFdx(vW), dFdy(vW)); float edge = abs(dot(fn, normalize(cameraPosition - vW))) / max(length(fn), 1e-12);
      la *= mix(1., smoothstep(.05, .4, edge), vLf.x > 0. ? 1. : 0.);
      ${fade ? 'la *= 1. - smoothstep(uLf.z, uLf.w, length(vW - cameraPosition) + vLf.w * 6.);' : ''}
      #ifdef DOUBLE_SIDED
      gWN = transformDirectionByInverseViewMatrix(normalize(vNormal), viewMatrix);
      #endif
      float leaf = smoothstep(.03, .09, lt.b);
      vec3 lc = mix(vColor.rgb, vL2, smoothstep(.25, .95, fract(lt.b * 1.7 + vLf.w)));
      lc *= mix(vec3(.95, 1.02, 1.04), vec3(1.06, .99, .94), lt.g);
      float lb = lt.r / .55; lb = mix(lb, lb * lb, .35);
      diffuseColor = vec4(mix(vec3(.07, .05, .035), lc * lb, leaf), la);
      gAO = vLf.y; gSss = .8 * uLf.y * leaf; gThin = .9 * uLf.y * leaf; gSssC = vec3(1.1, 1.05, .95); gRim = .12; gSheen = .08;`,
    fColor: '',
    fSurf: `${rigIn(rig)} gSun *= vLf.z;`,
    fNormal: `{ // each leaf tilts its own way
      vec3 j = vec3(fract(lt.b * 7.3), fract(lt.b * 13.1), fract(lt.b * 3.7)) - .5;
      normal = normalize((viewMatrix * vec4(normalize(gWN + j * .5), 0.)).xyz); nonPerturbedNormal = normal; }`,
    fPre: rig ? rig.post : '',
    fLight: `reflectedLight.directSpecular *= .4; reflectedLight.indirectSpecular *= .4;
      // light scattered through the crown fills what the shadow map cuts too hard
      reflectedLight.indirectDiffuse += material.diffuseColor * uSunC * (.05 * uLf.y) * gAO * vLf.z * (.4 + .6 * sat(dot(gWN, uSunD) * .5 + .5))${rig ? ' * qKey' : ''};`,
  });
  return m;
}

class LeafBuf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.c2 = []; this.l = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, c, c2, l) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.c2.push(c2[0], c2[1], c2[2]); this.l.push(l[0], l[1], l[2], l[3]); return this.p.length / 3 - 1; }
  // A card centred on C with half axes A (right) and B (up). f(p, s, t) -> {n, c, c2, l}
  card(C, A, B, cell, f, flip = false, rows = 1) {
    const u0 = (cell % 4) / 4, v0 = Math.floor(cell / 4) / 2, e = 0.006, b = this.count;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1, t = j / rows * 2 - 1, p = [C[0] + A[0] * s + B[0] * t, C[1] + A[1] * s + B[1] * t, C[2] + A[2] * s + B[2] * t], q = f(p, s, t);
      this.vert(p, q.n, u0 + (e + ((flip ? 1 - i : i)) * (1 - 2 * e)) / 4, v0 + (e + (1 - j / rows) * (1 - 2 * e)) / 2, q.c, q.c2 || q.c, q.l);
    }
    for (let j = 0; j < rows; j++) { const a = b + j * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aL2', new THREE.Float32BufferAttribute(this.c2, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(this.l, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const cellUv = (cell, s, t) => [(cell % 4 + 0.006 + s * 0.988) / 4, (Math.floor(cell / 4) + 0.006 + (1 - t) * 0.988) / 2];

// ------------------------------------------------------------------ trees
// Species of Merlin's woods. cols: [main, second] pairs.
export const SPECIES = {
  // low, rounded crimson crowns
  maple: { h: 8.5, fork: 0.28, girth: 0.034, spread: 0.46, depth: 0.38, lobes: 11, cell: LEAF.maple, alt: LEAF.dense, card: 0.105, cols: [['#7a4438', '#9a5e44'], ['#844a38', '#a86a48'], ['#74444a', '#945c58'], ['#8a543a', '#aa764c']] },
  // golden umbrellas high on slim trunks
  umbrella: { h: 11.5, fork: 0.66, girth: 0.02, spread: 0.38, depth: 0.15, lobes: 9, cell: LEAF.feather, alt: LEAF.dense, card: 0.085, flat: true, cols: [['#9a7a48', '#b8965a'], ['#a4824c', '#c0a060'], ['#8e7044', '#aa8a54'], ['#8a7c4c', '#a89a5e']] },
  oak: { h: 10, fork: 0.36, girth: 0.045, spread: 0.45, depth: 0.3, lobes: 11, cell: LEAF.dense, alt: LEAF.maple, card: 0.1, cols: [['#86664a', '#a48458'], ['#7c7048', '#9c8c5c']] },
  green: { h: 9, fork: 0.34, girth: 0.04, spread: 0.45, depth: 0.32, lobes: 11, cell: LEAF.dense, alt: LEAF.maple, card: 0.1, cols: [['#4a6a28', '#6e8a34'], ['#3e5e26', '#5e7e30']] },
};

// Gathers trees, shrubs and litter into a few merged meshes.
export class Woods {
  constructor(S, tex, bark, o = {}) { this.S = S; this.tex = tex; this.bark = bark; this.o = o; this.cells = new Map(); this.r = rng(o.seed || 5); this.lod = [0.3, 0.5, 0.6, 1, 1.2][tier(S)] ?? 1; this.trees = []; }
  cell(x, z, far) {
    const C = far ? 400 : this.o.chunk || 70, k = (far ? 'f' : 'n') + Math.floor(x / C) + ',' + Math.floor(z / C);
    let c = this.cells.get(k); if (!c) this.cells.set(k, c = { far, L: new LeafBuf(), G: new Geo({ seed: 3, lod: 1 }) });
    return c;
  }

  // A limb along points, flaring at its foot. flare adds root buttresses.
  limb(G, pts, r0, r1, o = {}) {
    const n = o.n || 6, seg = o.seg || 6, P = []; for (let i = 0; i <= n; i++) P.push(spline(pts, i / n));
    const circ = Math.max(0.3, TAU * r0 * 0.8), seed = o.seed || 0, fl = o.flare || 0, tone = o.tone ?? 0.5;
    let len = 0; const Ls = [0]; for (let i = 1; i <= n; i++) Ls.push(len += Math.hypot(...sub(P[i], P[i - 1])));
    G.use('bark', '#808080'); G.vary = 0; G.piece(); G.curv = 0;
    let N = [1, 0, 0]; const base = G.b.count;
    for (let i = 0; i <= n; i++) {
      const t = i / n, T = norm(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]));
      N = norm(madd(N, T, -(N[0] * T[0] + N[1] * T[1] + N[2] * T[2]))); if (!N[0] && !N[1] && !N[2]) N = [0, 0, 1];
      const B = cross(T, N), r = lerp(r0, r1, t) * (1 + 0.06 * Math.sin(t * 11 + seed)), foot = fl ? Math.max(0, 1 - Ls[i] / (r0 * 5)) ** 2 : 0;
      const occ = (o.occ0 ?? 0.75) + ((o.occ1 ?? 0.5) - (o.occ0 ?? 0.75)) * t, k = Math.round(255 * tone);
      G.pc = [k, k, k, 255];
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a), d = [N[0] * c + B[0] * s, N[1] * c + B[1] * s, N[2] * c + B[2] * s];
        const w = r * (1 + foot * fl * (0.5 + 0.9 * Math.max(0, Math.sin(a * 5 + seed))));
        G.vert(P[i][0] + d[0] * w, P[i][1] + d[1] * w, P[i][2] + d[2] * w, d[0], d[1], d[2], j / seg * circ, Ls[i], occ);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; G.quadI(q, q + 1, q + seg + 2, q + seg + 1); }
    return P;
  }

  // One lobe of foliage. crown: {c, rx, ry} of the whole crown, for shading.
  lobe(L, r, c, rx, ry, n, size, K) {
    const core = K.core ? Math.min(4, Math.floor(n / 6)) : 0, a0 = r() * TAU;
    for (let i = 0; i < n; i++) {
      // spread evenly over the shell, with a few large dim cards filling the heart
      const inner = i < core, u = (i - core + 0.5) / Math.max(1, n - core), a = a0 + i * 2.4 + r.range(-0.4, 0.4);
      const y = inner ? r.range(-0.3, 0.3) : clamp(lerp(K.flat ? -0.5 : -0.8, 1, u) + r.range(-0.12, 0.12), -1, 1), q = Math.sqrt(1 - y * y), d = inner ? 0.35 : r.range(0.68, 1.02);
      const dir = [Math.cos(a) * q, y, Math.sin(a) * q], P = [c[0] + dir[0] * rx * d, c[1] + dir[1] * ry * d, c[2] + dir[2] * rx * d];
      const spray = K.sprays && !inner && i % 7 === 4, cell = spray ? LEAF.spray : r() < 0.7 ? K.cell : K.alt;
      let f = inner ? norm([Math.cos(a0 + i * 2.1), i === 2 ? 1.2 : 0.15, Math.sin(a0 + i * 2.1)]) : norm([dir[0] + r.range(-0.9, 0.9), dir[1] * (K.flat ? 1.4 : 1) + r.range(-0.6, 0.8), dir[2] + r.range(-0.9, 0.9)]);
      let A, B; const s = inner ? Math.max(size, Math.min(size * 1.3, Math.min(rx, ry * 1.3) * 0.8)) : size * r.range(0.8, 1.25);
      if (spray) { // a loose twig reaching out of the mass
        const out = norm([dir[0], dir[1] * 0.6 + 0.1, dir[2]]); A = norm(cross(out, [r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)])); if (!A[0] && !A[1] && !A[2]) A = [1, 0, 0]; B = mul(out, s * 1.1); A = mul(A, s * 1.1);
      } else {
        A = norm(cross(f, Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])); B = cross(f, A);
        const roll = r() * TAU, cr = Math.cos(roll), sr = Math.sin(roll); [A, B] = [add(mul(A, cr * s), mul(B, sr * s)), add(mul(B, cr * s), mul(A, -sr * s))];
      }
      const at = spray ? madd(P, B, 0.5) : P, seed = r(), tone = r.range(0.9, 1.1) * (K.tone || 1) * (inner ? 0.8 : 1), mixk = r();
      const c1 = mix3(K.c1, K.c2, mixk * 0.5), c2 = mix3(K.c2, K.c1, r() * 0.4);
      L.card(at, A, B, cell, p => {
        const o = [(p[0] - K.c[0]) / K.rx, (p[1] - K.c[1]) / K.ry, (p[2] - K.c[2]) / K.rx], l = [(p[0] - c[0]) / rx, (p[1] - c[1]) / ry, (p[2] - c[2]) / rx];
        const depth = clamp(Math.hypot(...o)), up = clamp(o[1] * 0.5 + 0.5);
        const nn = norm(add(add(mul(norm(o), 0.7), mul(norm(l), inner ? 0.1 : 0.4)), [0, 0.25, 0]));
        const ao = clamp(0.42 + 0.4 * smooth((depth - 0.3) / 0.7) + 0.22 * up + 0.1 * (d - 0.6), 0.35, 1);
        const k = tone * (0.75 + 0.35 * up);
        return { n: nn, c: mul(c1, k), c2: mul(c2, k), l: [(K.wind ?? 0.6) * (0.5 + depth * 0.7), ao, 0.7 + 0.3 * smooth(up + depth * 0.3 - 0.2), seed] };
      }, r() < 0.5);
    }
  }

  // Plant a tree. o: {h, s, cols, far, lean:[x,z], spread, wind}
  tree(kind, x, y, z, o = {}) {
    const D = { ...SPECIES[kind], ...o }, r = this.r, far = !!o.far, { L, G } = this.cell(x, z, far), lod = far ? 0.12 : this.lod * (o.lod || 1);
    const H = D.h * (o.s || 1), R = H * D.spread, RY = H * D.depth, g = H * D.girth, [c1, c2] = (o.cols || r.pick(D.cols)).map(c => lin(c, o.k ?? 1));
    const lean = o.lean || [r.range(-0.08, 0.08) * H, r.range(-0.08, 0.08) * H], seed = r() * 10;
    const at = t => [x + lean[0] * t * t + Math.sin(t * 5 + seed) * g * 0.8 * t, y + H * t, z + lean[1] * t * t + Math.cos(t * 4 + seed) * g * 0.8 * t];
    const fork = at(D.fork), cc = at(D.flat ? 0.86 : 1 - D.depth * 0.95);
    const K = { c: cc, rx: R, ry: RY, c1, c2, cell: D.cell, alt: D.alt, flat: D.flat, sprays: lod > 0.6, wind: o.wind ?? 0.6, core: true };
    const near = lod > 0.6;
    this.limb(G, [[x, y - 0.6, z], at(0.08), at(D.fork * 0.6), fork, mix3(fork, cc, 0.8)], g * 1.1, g * 0.3, { n: far ? 2 : near ? 9 : 5, seg: far ? 4 : near ? 10 : 6, flare: far ? 0 : 0.9, seed, occ0: 0.8, occ1: 0.45, tone: 0.47 + r() * 0.08 });
    const lobes = far ? 3 : Math.max(4, Math.round(D.lobes * Math.min(1, 0.4 + lod * 0.6)));
    const per = Math.max(4, Math.round((D.flat ? 34 : 36) * lod * (D.lobes / lobes))), size = H * D.card * (far ? 2.3 : 1 / Math.sqrt(Math.max(0.3, Math.min(1, lod))));
    const a0 = r() * TAU;
    for (let i = 0; i < lobes; i++) {
      const top = i === 0, a = a0 + i * 2.4 + r.range(-0.3, 0.3), u = i / lobes;
      const el = top ? 1.4 : D.flat ? r.range(-0.1, 0.5) : Math.asin(lerp(-0.45, 0.85, u)) + r.range(-0.1, 0.1), d = top ? 0.15 : r.range(0.62, 0.74);
      const c = [cc[0] + Math.cos(a) * Math.cos(el) * R * d, cc[1] + Math.sin(el) * RY * (top ? 0.6 : d), cc[2] + Math.sin(a) * Math.cos(el) * R * d];
      const lr = R * (far ? 0.7 : r.range(0.42, 0.52)), ly = D.flat ? RY * r.range(0.75, 1) : Math.min(lr * 0.9, RY * 0.62);
      if (!far && !top && (D.flat ? i % 3 === 1 : i % 2 || lobes < 7)) {
        const s0 = at(D.fork + (D.flat ? 0.1 : 0.22) * u * r()), mid = add(mix3(s0, c, 0.5), [r.range(-0.4, 0.4), H * (D.flat ? 0.02 : 0.04), r.range(-0.4, 0.4)]);
        this.limb(G, [s0, mid, c], g * (D.flat ? 0.45 : 0.55), g * 0.12, { n: near ? 5 : 3, seg: near ? 6 : 4, seed: i, occ0: 0.6, occ1: 0.4 });
        if (near) for (let k = 0; k < 2; k++) { const b = a + (k ? 0.7 : -0.7), e = [c[0] + Math.cos(b) * lr * 0.6, c[1] + ly * r.range(-0.3, 0.4), c[2] + Math.sin(b) * lr * 0.6]; this.limb(G, [mix3(mid, c, 0.4 + k * 0.3), mix3(c, e, 0.3), e], g * 0.22, g * 0.05, { n: 3, seg: 4, occ0: 0.45, occ1: 0.4 }); }
      }
      this.lobe(L, r, c, lr, ly, per, size, K);
    }
    if (!far) this.trees.push([x, z, R, cc[1]]);
    return { c: cc, r: R };
  }

  // A shrub.
  bush(x, y, z, s = 1, o = {}) {
    const r = this.r, { L } = this.cell(x, z, false), [c1, c2] = (o.cols || ['#5e6a2a', '#8a8a34']).map(c => lin(c, o.k ?? 1)), lod = Math.min(1, this.lod);
    const K = { c: [x, y + s * 0.45, z], rx: s, ry: s * 0.7, c1, c2, cell: o.cell ?? LEAF.shrub, alt: LEAF.dense, wind: 0.35, sprays: lod > 0.6, core: true };
    const n = 4; for (let i = 0; i < n; i++) { const a = i * 2.1 + r(), d = i ? s * 0.5 : 0; this.lobe(L, r, [x + Math.cos(a) * d, y + s * (i ? 0.4 : 0.65), z + Math.sin(a) * d], s * 0.6, s * 0.5, Math.max(4, Math.round(13 * lod)), s * 0.36 / Math.sqrt(lod), K); }
  }

  // A fern of arching fronds.
  fern(x, y, z, s = 1, o = {}) {
    const r = this.r, { L } = this.cell(x, z, false), [c1, c2] = (o.cols || ['#5a6a26', '#8a7a2c']).map(c => lin(c)), n = this.lod > 0.6 ? 8 : 5, a0 = r() * TAU, seed = r();
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 2.4, dx = Math.cos(a), dz = Math.sin(a), len = s * r.range(0.75, 1.15), w = len * 0.42, el = 1.3 - 0.7 * (i / n), b = L.count, rows = 3;
      for (let j = 0; j <= rows; j++) {
        const t = j / rows, d = Math.cos(el) * len * 1.2 * t + 0.1 * len * t, h = Math.sin(el) * len * (1.5 * t - 0.9 * t * t);
        for (const sd of [-1, 1]) { const [u, v] = cellUv(LEAF.fern, 0.5 + sd * 0.45, t); L.vert([x + dx * d - dz * w * sd, y + h, z + dz * d + dx * w * sd], norm([dx * 0.5, 1, dz * 0.5]), u, v, mul(c1, 0.7 + 0.4 * t), c2, [t * 0.5, 0.5 + 0.5 * t, 1, seed]); }
        if (j) { const q = b + j * 2; L.i.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
      }
    }
  }

  // A tuft of tall grass.
  tuft(x, y, z, s = 0.6, o = {}) {
    const r = this.r, { L } = this.cell(x, z, false), [c1, c2] = (o.cols || ['#7c7448', '#a09060']).map(c => lin(c)), a0 = r() * TAU, seed = r();
    for (let i = 0; i < 3; i++) { const a = a0 + i * 1.05, A = [Math.cos(a) * s * 0.7, 0, Math.sin(a) * s * 0.7]; L.card([x, y + s * 0.45, z], A, [r.range(-0.1, 0.1) * s, s * 0.5, r.range(-0.1, 0.1) * s], LEAF.grass, (p, u, t) => ({ n: norm([u * 0.3 * A[0], 1, u * 0.3 * A[2]]), c: mul(c1, 1.5), c2: mul(c2, 1.5), l: [t > 0 ? 0.8 : 0, t > 0 ? 1 : 0.55, 1, seed] }), i % 2 === 0); }
  }

  // Fallen leaves lying on the ground.
  litter(x, z, s, H, o = {}) {
    const r = this.r, { L } = this.cell(x, z, false), [c1, c2] = (o.cols || ['#7a5a40', '#9a7c58']).map(c => lin(c, o.k ?? 0.9)), a = r() * TAU, ca = Math.cos(a) * s, sa = Math.sin(a) * s, b = L.count, seed = r();
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = x + ca * i - sa * j, pz = z + sa * i + ca * j, [u, v] = cellUv(LEAF.litter, i * 0.5 + 0.5, j * 0.5 + 0.5); L.vert([px, H(px, pz) + 0.03, pz], [0, 1, 0], u, v, c1, c2, [0, 0.9, 1, seed]); }
    L.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }

  // A heap of raked leaves as its own geometry.
  heap(s = 0.8, cols = ['#8a5c40', '#a88458']) {
    const r = rng(17), L = new LeafBuf(), [c1, c2] = cols.map(c => lin(c));
    const K = { c: [0, 0, 0], rx: s, ry: s * 0.6, c1, c2, cell: LEAF.litter, alt: LEAF.maple, wind: 0, flat: true };
    this.lobe(L, r, [0, s * 0.15, 0], s * 0.85, s * 0.45, Math.round(40 * Math.max(0.4, this.lod)), s * 0.42, K);
    const g = L.geometry(); this.S.trash.push(g); return g;
  }
  // A leafy bough along +Z at height y, as its own object.
  bough(len = 4, y = 1.7, cols = SPECIES.maple.cols[0]) {
    const r = rng(23), L = new LeafBuf(), G = new Geo({ seed: 3, lod: 1 }), [c1, c2] = cols.map(c => lin(c));
    this.limb(G, [[0, y - 0.1, -len / 2], [0.1, y + 0.1, 0], [0, y, len / 2]], 0.1, 0.03, { n: 8, seg: 7, occ0: 1, occ1: 0.8 });
    const K = { c: [0, y, len * 0.15], rx: 1, ry: 0.6, c1, c2, cell: LEAF.maple, alt: LEAF.dense, wind: 0.3, sprays: true };
    for (let i = 0; i < 5; i++) { const c = [Math.sin(i * 2) * 0.3, y + 0.1 + Math.cos(i) * 0.15, -0.5 + i * 0.6]; this.limb(G, [[0, y, c[2] - 0.4], c], 0.03, 0.01, { n: 2, seg: 4 }); this.lobe(L, r, c, 0.4, 0.3, 10, 0.3, { ...K, c }); }
    const grp = new THREE.Group(); for (const g of surfGeo(this.S, G)) { const m = new THREE.Mesh(g, this.bark); m.castShadow = m.receiveShadow = true; grp.add(m); }
    const g = L.geometry(); this.S.trash.push(g); grp.add(this.leafMesh(g)); return grp;
  }

  leafMesh(g, o = {}) {
    this.mat ||= leafMat(this.S, this.tex, { see: true, glow: this.o.glow, wind: this.o.wind });
    this.depth ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex, alphaTest: 0.4 });
    const m = new THREE.Mesh(g, this.mat); m.customDepthMaterial = this.depth; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.name = 'leaves'; return m;
  }
  build() {
    for (const c of this.cells.values()) {
      if (c.L.count) { const g = c.L.geometry(); this.S.trash.push(g); const m = this.leafMesh(g, { shadow: !c.far && this.o.shadow !== false }); if (c.far) m.receiveShadow = false; this.S.root.add(m); }
      for (const g of surfGeo(this.S, c.G)) { const m = new THREE.Mesh(g, this.bark); m.castShadow = !c.far && this.o.shadow !== false; m.receiveShadow = true; m.name = 'trunks'; this.S.root.add(m); }
    }
    if (this.depth) this.S.trash.push(this.depth);
    this.cells.clear();
    return this;
  }
}

export async function woods(S, o = {}) {
  const [tex, bark] = await Promise.all([leafAtlas(S), surface(S, o.bark || 'oakbark', { vcol: true, carve: false, pom: false, grime: 0.2, moss: o.moss ?? 0.25, mul: o.barkMul ?? 1, macro: 0.6 })]);
  return new Woods(S, tex, bark, o);
}

// Bring streamed grass of the shared kit under the set's light rig.
export function rigGrass(S, g) {
  if (!S.rig || !g) return g;
  const fix = m => { if (m?.isMesh) m.material = S.rig.wrap(m.material, true); };
  g.children.forEach(fix); g.addEventListener('childadded', e => fix(e.object));
  return g;
}
