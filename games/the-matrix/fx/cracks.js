// Fissures of light that split a body from the inside. The pattern is laid out once over the
// body's bind pose and drawn on a second skin that follows the same skeleton.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags } from './batch.js';
import { makeRng, clamp } from './util.js';

const N = 512, SPAN = 2.2, RANGE = 0.07; // texels, metres covered, metres of distance stored

// Routes of the main fissures through the joints, in the order they open.
// Each stop is [joint, dx, dy] in metres on a 1.8 m body. `w` scales the width, `t` is when it starts.
const ROUTES = [
  { t: 0, w: 1.15, p: [['heart', 0.01, -0.1], ['heart', -0.015, 0.04], ['neck', 0.012, 0.0], ['head', 0.04, 0.0], ['head', 0.012, 0.09], ['head', -0.01, 0.22]] },
  { t: 0.1, w: 1.2, limb: 1, p: [['heart', 0, 0.0], ['upperArmL', -0.08, -0.02], ['upperArmL', 0.0, -0.015], ['foreArmL', 0, 0.008], ['handL', 0, 0]] },
  { t: 0.18, w: 1.15, limb: 1, p: [['heart', 0, 0.02], ['upperArmR', 0.07, -0.04], ['upperArmR', -0.01, -0.01], ['foreArmR', 0, -0.008], ['handR', 0, 0]] },
  { t: 0.22, w: 1.1, p: [['heart', 0.02, -0.03], ['chest', 0.1, 0.03], ['spine', 0.08, -0.02], ['hips', 0.12, -0.02], ['thighL', 0.01, -0.2], ['shinL', 0, 0], ['footL', 0, 0.15]] },
  { t: 0.3, w: 1.0, p: [['heart', -0.02, -0.04], ['chest', -0.11, 0.05], ['spine', -0.12, 0.0], ['hips', -0.08, -0.04], ['thighR', -0.01, -0.25], ['shinR', 0.01, 0]] },
  { t: 0.35, w: 0.7, p: [['head', 0.03, 0.05], ['head', -0.02, 0.065], ['head', -0.1, 0.03]] },
  { t: 0.45, w: 0.8, p: [['heart', 0.0, -0.08], ['chest', -0.01, -0.02], ['spine', 0.02, -0.04], ['hips', -0.01, -0.06]] },
  { t: 0.4, w: 0.75, p: [['heart', 0.03, -0.06], ['chest', 0.17, 0.1]] },
  { t: 0.45, w: 0.75, p: [['heart', -0.03, -0.1], ['chest', -0.17, -0.04]] },
  { t: 0.5, w: 0.65, p: [['upperArmL', -0.08, -0.02], ['upperArmL', -0.06, -0.2]] },
  { t: 0.55, w: 0.65, p: [['upperArmR', 0.07, -0.04], ['upperArmR', 0.05, -0.22]] },
  { t: 0.6, w: 0.55, p: [['head', 0.035, 0.0], ['head', 0.06, -0.06], ['head', 0.03, -0.11]] },
];

// A fracture: straight runs broken by sharp kinks of uneven length.
function jag(a, b, R, amp, out, step = 0.035) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l, ny = dx / l;
  let u = 0, o = 0, drift = R.sym(0.5);
  for (;;) {
    u += (step * R.range(0.5, 1.8)) / l; if (u > 0.97) break;
    if (R() < 0.35) drift = R.sym(1.4);
    o = o * 0.8 + (drift * 0.5 + R.sym(0.6)) * step * 0.45;
    const lim = Math.min(l * amp, 0.05 * (step / 0.035)) * Math.sin(Math.PI * u) ** 0.5; o = clamp(o, -lim, lim);
    out.push([a[0] + dx * u + nx * o, a[1] + dy * u + ny * o]);
  }
  out.push(b);
}

// The middle of the chest, a hand below the shoulders. Rigs differ in where the spine joints sit.
export function heartOf(J, k = 1) {
  const c = J.upperChest || J.chest, a = J.upperArmL || J.upperArmR;
  return [c[0], a ? Math.max(c[1], a[1] - 0.15 * k) : c[1]];
}

// J: name -> [x, y] in bind space. Returns polylines [{pts, w, t0, t1}].
export function crackLayout(J0, k = 1, seed = 7) {
  const R = makeRng(seed), lines = [], J = { ...J0, heart: heartOf(J0, k) };
  const branch = (L, n, len, depth) => {
    for (let i = 0; i < n; i++) {
      const u = R.range(0.25, 0.85), s = Math.floor(u * (L.pts.length - 2)), a = L.pts[s], b = L.pts[Math.min(L.pts.length - 1, s + 2)];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + (i % 2 ? 1 : -1) * R.range(0.45, 1.2), l = len * R.range(0.5, 1.3);
      const bp = [a]; jag(a, [a[0] + Math.cos(ang) * l, a[1] + Math.sin(ang) * l], R, 0.3, bp, 0.025 * k);
      const t0 = Math.min(0.9, L.t0 + (L.t1 - L.t0) * u + 0.05), B = { pts: bp, w: L.w * 0.6, t0, t1: Math.min(1, t0 + 0.2) };
      lines.push(B); if (depth > 2 && R() < 0.6) branch(B, 1, len * 0.5, 2);
    }
  };
  for (const r of ROUTES) {
    const stops = r.p.filter(s => J[s[0]]).map(([j, x, y]) => {
      let p = [J[j][0] + x * k, J[j][1] + y * k];
      // sleeves hang a little below the bone
      const s = r.limb && /foreArm|hand/.test(j) ? j.slice(-1) : null, a = s && J['upperArm' + s], b = s && J['hand' + s];
      if (a && b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, sg = dx > 0 ? -1 : 1; p = [p[0] - (dy / l) * sg * 0.018 * k, p[1] + (dx / l) * sg * 0.018 * k]; }
      return p;
    });
    if (stops.length < 2) continue;
    const pts = [stops[0]]; let total = 0;
    for (let i = 1; i < stops.length; i++) { const l = Math.hypot(stops[i][0] - stops[i - 1][0], stops[i][1] - stops[i - 1][1]) / k; total += l; jag(stops[i - 1], stops[i], R, r.limb && i > 2 ? 0.08 : 0.22, pts, (r.p[i][0] === 'head' ? 0.022 : 0.04) * k); }
    const L = { pts, w: r.w, t0: r.t, t1: Math.min(1, r.t + 0.35), main: true, taper: r.limb ? 0.2 : 0.5 };
    lines.push(L); if (r.limb) branch(L, 2, 0.06 * k, 2); else branch(L, Math.round(total * 3.5), 0.13 * k, 3);
  }
  return lines;
}

// R: distance to the nearest fissure, G: when it opens, B: its width.
export function crackField(lines, k = 1, neck = 1e9) {
  const M = N * N, D = new Float32Array(M).fill(1e9), T = new Float32Array(M), W = new Float32Array(M), SX = new Float32Array(M), SY = new Float32Array(M);
  const px = (SPAN * k) / N, x0 = -SPAN * k / 2, y0 = -0.1 * k, reach = (RANGE * k) / px;
  // seed the texels each fissure crosses
  for (const L of lines) {
    const n = L.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = L.pts[i], b = L.pts[i + 1], u = i / n, t = L.t0 + (L.t1 - L.t0) * u, w = L.w * (1 - 0.45 * clamp((a[1] - neck) / (0.06 * k) + 0.5)) * (1 - (L.taper ?? 0.5) * u * u);
      const ax = (a[0] - x0) / px, ay = (a[1] - y0) / px, ex = (b[0] - a[0]) / px, ey = (b[1] - a[1]) / px, steps = Math.max(1, Math.ceil(Math.hypot(ex, ey) * 2));
      for (let s = 0; s <= steps; s++) {
        const x = ax + (ex * s) / steps, y = ay + (ey * s) / steps, q = Math.floor(x), j = Math.floor(y);
        if (q < 1 || j < 1 || q >= N - 1 || j >= N - 1) continue;
        const o = j * N + q, d = (q + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2;
        if (d < D[o]) { D[o] = d; T[o] = t; W[o] = w; SX[o] = x; SY[o] = y; }
      }
    }
  }
  // then carry the nearest seed outward in two sweeps
  const lim = reach * reach * 1.2;
  const sweep = (dir) => {
    const j0 = dir > 0 ? 1 : N - 2, j1 = dir > 0 ? N - 1 : 0, row = dir * N;
    for (let j = j0; j !== j1; j += dir) {
      const y = j + 0.5;
      for (let pass = 0; pass < 2; pass++) {
        const st = pass ? -dir : dir, q0 = st > 0 ? 1 : N - 2, q1 = st > 0 ? N - 1 : 0;
        for (let q = q0; q !== q1; q += st) {
          const o = j * N + q, x = q + 0.5; let best = D[o], from = -1;
          for (let c = 0; c < (pass ? 1 : 4); c++) {
            const f = c === 0 ? o - st : c === 1 ? o - row : c === 2 ? o - row - 1 : o - row + 1;
            if (D[f] > lim) continue;
            const dx = SX[f] - x, dy = SY[f] - y, d = dx * dx + dy * dy;
            if (d < best) { best = d; from = f; }
          }
          if (from >= 0) { D[o] = best; SX[o] = SX[from]; SY[o] = SY[from]; T[o] = T[from]; W[o] = W[from]; }
        }
      }
    }
  };
  sweep(1); sweep(-1);
  const out = new Uint8Array(M * 4);
  for (let o = 0; o < M; o++) {
    if (D[o] > lim) { out[o * 4] = 255; out[o * 4 + 3] = 255; continue; }
    out[o * 4] = Math.round(clamp(Math.sqrt(D[o]) / reach) * 255); out[o * 4 + 1] = Math.round(clamp(T[o]) * 255); out[o * 4 + 2] = Math.round(clamp(W[o] / 1.6) * 255); out[o * 4 + 3] = 255;
  }
  return out;
}

const VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform vec4 uMap; uniform float uLift;
varying vec3 vB; varying vec3 vN; varying vec3 vV; varying float vF;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  vB = vec3((position.xy - uMap.xy) / uMap.z, position.z / uMap.w); vF = abs(normal.z);
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vN = normalize(normalMatrix * objectNormal + vec3(0.0, 0.0, 1e-5)); vV = -mv.xyz;
  // sit just in front of the skin, also where the body ripples
  mv.xyz -= normalize(mv.xyz) * uLift;
  gl_Position = projectionMatrix * mv;
}`;

const fields = new Map();
function fieldFor(J, k) {
  const key = Object.values(J).map(p => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50)).join(';');
  let f = fields.get(key); if (f) return f;
  const lines = crackLayout(J, k), tex = new THREE.DataTexture(crackField(lines, k, J.neck ? J.neck[1] : 1e9), N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  f = { lines, tex }; fields.set(key, f);
  if (fields.size > 4) { const [k0, f0] = fields.entries().next().value; f0.tex.dispose(); fields.delete(k0); }
  return f;
}
export function dropCrackFields() { for (const f of fields.values()) f.tex.dispose(); fields.clear(); }

const SKIP = /mouth|eye|teeth|tongue|lash|glass|lens|hair2|brow/i;
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// A second skin over a skinned figure. `shade` is GLSL defining `vec4 crackShade(...)`.
// Returns null when the figure has no usable skeleton.
export function bodySkin(ctx, fig, shade, uniforms) {
  if (!fig?.root || !fig.bones) return null;
  const src = [];
  fig.root.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton || SKIP.test(o.name) || o.userData.fx === true) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
    if (!m || m.transparent || m.alphaTest > 0 || !g?.attributes?.normal || !g.attributes.skinIndex || !g.attributes.position) return;
    src.push(o);
  });
  if (!src.length) return null;
  const sk = src[0].skeleton, J = {}, bind = {}, toGeo = src[0].bindMatrix.clone().invert();
  for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']) {
    const i = sk.bones.indexOf(fig.bones[n]); if (i < 0) continue;
    _m.copy(sk.boneInverses[i]).invert().premultiply(toGeo);
    _v.setFromMatrixPosition(_m); bind[n] = [_v.x, _v.y, _v.z]; J[n] = [_v.x, _v.y];
  }
  if (!J.chest || !J.upperChest || !J.head || !J.hips) return null;
  const k = (J.head[1] - J.hips[1]) / 0.63;
  if (!(k > 0.3 && k < 4) || Math.abs(J.head[0]) > 0.3 * k) return null;
  const F = fieldFor(J, k), H = heartOf(J, k);
  const U = { ...uniforms, uField: { value: F.tex }, uMap: { value: new THREE.Vector4(-SPAN * k / 2, -0.1 * k, SPAN * k, k) }, uLift: { value: 0.012 }, uHeart: { value: new THREE.Vector3((H[0] + SPAN * k / 2) / (SPAN * k), (H[1] - 0.03 * k + 0.1 * k) / (SPAN * k), k) } };
  const mat = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.DoubleSide, uniforms: U, vertexShader: VS,
    fragmentShader: `uniform sampler2D uField; uniform vec3 uHeart; varying vec3 vB; varying vec3 vN; varying vec3 vV; varying float vF;
      ${shade}
      void main() {
        vec3 f = texture2D(uField, vB.xy).rgb;
        // Filtering an unsigned distance never quite reaches zero between texels; take that off so thin fissures stay unbroken.
        // Where the projection grazes the surface, fissures widen a little.
        gl_FragColor = crackShade(max(f.r * ${RANGE.toFixed(3)} - ${((0.6 * SPAN) / N).toFixed(4)}, 0.0), f.g, f.b * 1.6 * (1.0 + 0.8 * (1.0 - smoothstep(0.1, 0.5, vF))), (vB.xy - uHeart.xy) * ${SPAN.toFixed(2)}, vB.xy * ${SPAN.toFixed(2)}, normalize(vN), normalize(vV));
      }`,
  });
  ctx.exposure.bind(mat);
  // Clothing is layered. Lay down depth first so only the outermost layer is shaded.
  const pre = new THREE.ShaderMaterial({ transparent: true, forceSinglePass: true, side: THREE.DoubleSide, colorWrite: false, depthWrite: true, uniforms: U, vertexShader: VS, fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }' });
  const list = [];
  for (const o of src) for (const [m, order] of [[pre, 8.5], [mat, 9]]) {
    const s = new THREE.SkinnedMesh(o.geometry, m); s.bindMode = o.bindMode; s.bind(o.skeleton, o.bindMatrix);
    s.matrixAutoUpdate = false; s.matrixWorldAutoUpdate = false; s.frustumCulled = false; s.renderOrder = order; s.name = 'fx:skin'; fxFlags(s);
    s.onBeforeRender = (r, scene) => { const ok = !scene?.overrideMaterial; if (m === pre) pre.depthWrite = ok; else mat.colorWrite = ok; };
    ctx.group.add(s); list.push([o, s]);
  }
  // Points along the fissures, carried by their nearest bone.
  const names = Object.keys(bind);
  const anchors = [];
  F.lines.forEach(L => {
    if (!L.main) return; const n = L.pts.length, cnt = L.w > 0.9 ? 5 : 2;
    for (let i = 0; i < cnt; i++) {
      const u = (i + 0.5) / cnt, p = L.pts[Math.floor(u * (n - 1))];
      let best = names[0], bd = 1e9; for (const nm of names) { const d = Math.hypot(bind[nm][0] - p[0], bind[nm][1] - p[1]); if (d < bd) { bd = d; best = nm; } }
      const b = fig.bones[best], inv = sk.boneInverses[sk.bones.indexOf(b)];
      const loc = new THREE.Vector3(p[0], p[1], bind[best][2]).applyMatrix4(src[0].bindMatrix).applyMatrix4(inv);
      anchors.push({ b, loc, t: L.t0 + (L.t1 - L.t0) * u });
    }
  });
  const sync = () => {
    for (const [o, s] of list) {
      let vis = !!o.parent; for (let q = o; q && vis; q = q.parent) vis = q.visible;
      s.visible = vis; if (!vis) continue;
      s.geometry = o.geometry; s.matrixWorld.copy(o.matrixWorld); s.bindMatrixInverse.copy(o.bindMatrixInverse);
    }
  };
  sync();
  return {
    U, anchors, sync,
    at(a, out = [0, 0, 0]) { _v.copy(a.loc).applyMatrix4(a.b.matrixWorld); out[0] = _v.x; out[1] = _v.y; out[2] = _v.z; return out; },
    dispose() { for (const [, s] of list) s.removeFromParent(); mat.dispose(); pre.dispose(); },
  };
}
