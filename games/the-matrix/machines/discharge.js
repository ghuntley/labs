// Electromagnetic discharge of the hover pads: a turbulent sheath of plasma around every rim, thick
// tendrils that crawl over it and are thrown off into the air, long forked bolts between pads and
// over the hull, and a crackling wake behind the stern in flight. Two draws for the whole ship.
import * as THREE from '../vendor/three.module.min.js';
import { ENV } from './material.js';
import { FOG } from './fx.js';
import { rng } from './chain.js';
import { TUNE } from './tuning.js';

let NOISE = null;
/** Tiling fractal noise. r, g, b: three independent fields. a: ridged filaments. */
export function noiseTex() {
  if (NOISE) return NOISE;
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(99), f = new Float32Array(N * N);
  const field = (base, oct) => {
    f.fill(0); let amp = 1;
    for (let o = 0, n = base; o < oct; o++, n *= 2, amp *= 0.5) {
      const L = Float32Array.from({ length: n * n }, r);
      for (let y = 0; y < N; y++) {
        const fy = y / N * n, y0 = fy | 0, y1 = (y0 + 1) % n; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < N; x++) {
          const fx = x / N * n, x0 = fx | 0, x1 = (x0 + 1) % n; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
          const a = L[y0 * n + x0] + (L[y0 * n + x1] - L[y0 * n + x0]) * tx, b = L[y1 * n + x0] + (L[y1 * n + x1] - L[y1 * n + x0]) * tx;
          f[y * N + x] += (a + (b - a) * ty) * amp;
        }
      }
    }
    let lo = 9, hi = -9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return Float32Array.from(f, v => (v - lo) / (hi - lo));
  };
  const ch = [field(4, 5), field(6, 4), field(8, 4), field(5, 4).map(v => 1 - Math.abs(v * 2 - 1))];
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.round(ch[c][i] * 255);
  NOISE = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.magFilter = THREE.LinearFilter; NOISE.minFilter = THREE.LinearMipmapLinearFilter; NOISE.generateMipmaps = true; NOISE.needsUpdate = true;
  return NOISE;
}

/** Where the current runs strongest, in hull space, so emitters and their glow agree. */
export const SURGE = /* glsl */`
float mSurge(vec3 p, float t) {
  float s = sign(p.x);
  float w = sin(p.z * 0.9 + p.y * 0.7 + t * 2.3 + s * 2.0) * 0.6 + sin(p.y * 1.3 - p.z * 0.5 - t * 1.7 + abs(p.x) * 0.8) * 0.5;
  return smoothstep(-0.5, 0.8, w);
}
`;

const HASH = /* glsl */`
float dh(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
vec3 dh3(float n) { vec3 p = fract(vec3(n) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float dn(float x) { float i = floor(x), f = fract(x); return mix(dh(i), dh(i + 1.0), f * f * (3.0 - 2.0 * f)); }
vec3 vn(float x, float id) { float i = floor(x), f = fract(x); return mix(dh3(id + i * 1.7), dh3(id + i * 1.7 + 1.7), f) - 0.5; }
vec3 vs(float x, float id) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(dh3(id + i * 1.7), dh3(id + i * 1.7 + 1.7), f) - 0.5; }
`;
const LEVEL = 'float lvl(float g) { return g < 0.5 ? uK.x : g < 1.5 ? uK.y : uK.z; }\n';

function basis(d) {
  const y = new THREE.Vector3(d[0], d[1], d[2]).normalize();
  const x = new THREE.Vector3().crossVectors(y, Math.abs(y.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize();
  return [x, y, new THREE.Vector3().crossVectors(x, y)];
}

/**
 * pads: [[x, y, z, dx, dy, dz, radius, group]] in the parent's space. group 0 follows power, 1 charge, 2 flight (a cloud).
 * o.links: [[ax, ay, az, bx, by, bz, nx, ny, nz, group]] long bolts bowing out along n.
 * o.wake: [[x, y, z, length]] roots of tendrils streaming astern.
 */
export function discharge(pads, o = {}) {
  const group = new THREE.Group(); group.name = 'discharge';
  const U = { uT: { value: 0 }, uK: { value: new THREE.Vector3(1, 0, 0) }, uCol: { value: new THREE.Color(...(o.color || [0.12, 0.5, 1.0])) }, uExpo: ENV.uExpo, uFog: FOG, uFlash: { value: 1 },
    uGain: { value: new THREE.Vector3(TUNE.padVolumeGain, TUNE.padArcGain, TUNE.padBoltGain) }, uNoise: { value: noiseTex() }, uWind: { value: new THREE.Vector3(0, 0, -1) } };
  const mats = [], geos = [];
  const add = (g, m, order) => { m.userData.atmosphere = false; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; Object.assign(mesh.userData, { noAO: true, noGI: true, fx: true }); group.add(mesh); mats.push(m); geos.push(g); return mesh; };

  // ---- volume: each pad owns a box; fragments march the view ray through the glow inside it
  {
    const P = [], C = [], X = [], Y = [], I = [], steps = o.steps || 8;
    const bx = new THREE.BoxGeometry(3.2, 2.0, 3.2).translate(0, 0.7, 0), bp = bx.attributes.position, bi = bx.index.array;
    pads.forEach((p, i) => {
      const [x, y, z] = basis(p.slice(3, 6)), r = p[6], c = new THREE.Vector3(p[0], p[1], p[2]), v = new THREE.Vector3();
      for (let k = 0; k < bp.count; k++) {
        v.copy(c).addScaledVector(x, bp.getX(k) * r).addScaledVector(y, bp.getY(k) * r).addScaledVector(z, bp.getZ(k) * r);
        P.push(v.x, v.y, v.z); C.push(c.x, c.y, c.z, r); X.push(x.x, x.y, x.z, (i * 0.618) % 1); Y.push(y.x, y.y, y.z, p[7] || 0);
      }
      for (const f of bi) I.push(i * bp.count + f);
    });
    bx.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('dc', new THREE.Float32BufferAttribute(C, 4));
    g.setAttribute('dx', new THREE.Float32BufferAttribute(X, 4)); g.setAttribute('dy', new THREE.Float32BufferAttribute(Y, 4)); g.setIndex(I);
    add(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      vertexShader: /* glsl */`
        attribute vec4 dc, dx, dy; uniform float uT, uFlash; uniform vec3 uK;
        varying vec3 vL; varying vec3 vO; varying vec4 vS; varying vec3 vP; varying vec3 vD;
        ${HASH}${LEVEL}
        void main() {
          vec3 X = dx.xyz, Y = dy.xyz, Z = cross(X, Y);
          mat3 B = mat3(X.x, Y.x, Z.x, X.y, Y.y, Z.y, X.z, Y.z, Z.z);
          vec3 cam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          vL = B * (position - dc.xyz) / dc.w; vO = B * (cam - dc.xyz) / dc.w;
          vP = position; vD = (position - cam) / dc.w;
          float k = lvl(dy.w);
          float fl = mix(1.0, 0.8 + 0.4 * dn(uT * 9.0 + dx.w * 130.0) + 0.35 * step(0.94, dh(floor(uT * 14.0) + dx.w * 10.0)), uFlash);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // seen from behind, the pad and the hull hide most of it
          if (dy.w < 0.5) k *= mix(0.15, 1.0, smoothstep(-0.5, 0.1, normalize(vO).y));
          vS = vec4(k * fl, dx.w, -mv.z, dy.w);
          gl_Position = k > 0.005 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCol; uniform float uT, uExpo, uFog; uniform vec3 uGain; uniform sampler2D uNoise;
        varying vec3 vL; varying vec3 vO; varying vec4 vS; varying vec3 vP; varying vec3 vD;
        ${SURGE}
        void main() {
          vec3 rd = normalize(vL - vO), ro = vL, hd = vD / max(length(vL - vO), 1e-4);
          vec3 inv = 1.0 / (rd + 1e-5);
          vec3 t0 = (vec3(-1.6, -0.3, -1.6) - ro) * inv, t1 = (vec3(1.6, 1.7, 1.6) - ro) * inv;
          vec3 tf = max(t0, t1); float len = min(min(tf.x, tf.y), tf.z);
          bool wake = vS.w > 1.5;
          if (!wake && rd.y < 0.0) { float th = (0.05 - ro.y) * inv.y; if (th > 0.0 && length((ro + rd * th).xz) < 1.05) len = min(len, th); }
          float dt = max(len, 0.0) / ${steps}.0, acc = 0.0, hot = 0.0;
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          for (int i = 0; i < ${steps}; i++) {
            float tt = (float(i) + j) * dt;
            vec3 p = ro + rd * tt;
            float r = length(p.xz), h = p.y;
            float edge = smoothstep(1.6, 1.1, r) * smoothstep(1.7, 1.1, h) * smoothstep(-0.3, 0.0, h);
            if (wake) {
              vec3 q = p - vec3(0.0, 0.6, 0.0); float d = length(q * vec3(1.0, 0.8, 1.0));
              vec4 n = textureLod(uNoise, q.xz * 0.35 + vec2(q.y * 0.3 - uT * 0.5, uT * 0.2), 0.0);
              float body = exp(-d * d * 2.2) * edge;
              acc += body * (0.1 + 1.2 * n.r * n.g);
              hot += body * pow(n.a, 8.0) * 3.0 + exp(-d * d * 12.0) * 0.8;
              continue;
            }
            vec2 dir = p.xz / max(r, 1e-3);
            float cr = mSurge(vP + hd * tt, uT);
            vec4 n = textureLod(uNoise, dir * 0.22 + vec2(vS.y * 3.1 + uT * 0.07, h * 0.35 - uT * 0.45 + r * 0.2), 0.0);
            // a sheath hugging the rim, swelling where the current runs strongest
            float w = 0.06 + 0.08 * cr + max(h, 0.0) * 0.1;
            float rr = r - 0.84 - (n.r - 0.5) * 0.25 - max(h, 0.0) * 0.12;
            float sheath = exp(-rr * rr / (w * w)) * exp(-max(h - 0.05, 0.0) * (6.0 - 3.0 * cr)) * smoothstep(-0.25, 0.0, h);
            float turb = smoothstep(0.35, 0.75, n.g + cr * 0.2);
            float fil = pow(n.a, 10.0);
            acc += (sheath * (0.4 + 1.0 * turb) * (0.4 + 1.0 * cr) + exp(-r * r * 1.3) * exp(-abs(h) * 3.0) * 0.05) * edge;
            hot += sheath * (cr * turb * 2.5 + fil * 3.0) * edge;
          }
          acc *= dt; hot *= dt;
          vec3 c = (uCol * acc * 1.5 + mix(uCol, vec3(1.0), 0.55) * hot * 2.0) * vS.x * uGain.x * uExpo * exp(-uFog * vS.z);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }), 5);
  }

  // ---- strands
  const SEG = o.seg || 16, P = [], A = [], B = [], C = [], Q = [], I = [], r = rng(21); let n = 0;
  const strand = (a, b, c, kind, forks) => {
    for (let f = 0; f < forks; f++) {
      for (let s = 0; s <= SEG; s++) for (const e of [-1, 1]) { P.push(a[0], a[1], a[2]); A.push(...a); B.push(...b); C.push(...c); Q.push(s / SEG, e, kind, f); }
      for (let s = 0; s < SEG; s++) { const v = n + s * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
      n += (SEG + 1) * 2;
    }
  };
  const per = o.arcs ?? 3, forks = o.forks ?? 3;
  pads.forEach(p => {
    if (p[7] === 2) return;
    const [x, y] = basis(p.slice(3, 6)), cnt = Math.round(per * (p[7] ? 2 : 1));
    for (let a = 0; a < cnt; a++) {
      const kind = [0, 1, 0, 1, 2, 0][a % 6];
      strand([p[0], p[1], p[2], r() * 100 + 1], [x.x, x.y, x.z, p[6]], [y.x, y.y, y.z, p[7] || 0], kind, kind === 1 ? Math.min(forks, 3) : kind === 0 ? Math.min(forks, 2) : 1);
    }
  });
  for (const l of o.links || []) strand([l[0], l[1], l[2], r() * 100 + 1], [l[3], l[4], l[5], 0], [l[6], l[7], l[8], l[9] || 0], 3, forks);
  for (const w of o.wake || []) strand([w[0], w[1], w[2], r() * 100 + 1], [0, 0, -1, w[3]], [0, 1, 0, 2], 4, Math.min(forks, 2));

  if (n) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('da', new THREE.Float32BufferAttribute(A, 4));
    g.setAttribute('db', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('dc', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('dq', new THREE.Float32BufferAttribute(Q, 4)); g.setIndex(I);
    add(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: /* glsl */`
        attribute vec4 da, db, dc, dq; uniform float uT, uFlash, uFog; uniform vec3 uK, uWind;
        varying vec3 vQ; varying float vI;
        ${HASH}${LEVEL}
        const float STEP = 1.0 / ${SEG}.0;
        vec3 H1, H2; float ID, LIFE, LEN, JIT; mat3 BM;
        // broad wander, tighter kinks and a fine crackle that is redrawn faster
        vec3 jag(float t, float id) { return vs(t * 3.0, id) * 0.2 + vn(t * 8.0, id + 3.0) * 0.11 + (dh3(JIT + id + floor(t * ${SEG}.0 + 0.5) * 2.3) - 0.5) * 0.04; }
        vec3 trunk(float t) {
          float kind = dq.z, env = max(sin(clamp(t, 0.0, 1.0) * 3.1416), 0.0);
          if (kind < 0.5) {        // a loop riding along the rim
            float a0 = H1.x * 6.2831 + LIFE * 0.5, a = a0 + t * (0.8 + H1.y * 1.3);
            float rr = 0.92 + env * (0.15 + H1.z * 0.35);
            vec3 p = vec3(cos(a) * rr, 0.12 + env * (0.1 + H2.x * 0.45), sin(a) * rr) + jag(t, ID) * 1.6 * env;
            return da.xyz + BM * p * db.w;
          } else if (kind < 1.5) { // thrown off the rim and swept astern
            float a = H1.x * 6.2831; vec3 o = vec3(cos(a), 0.0, sin(a));
            vec3 root = da.xyz + BM * (o * 0.95 + vec3(0.0, 0.15, 0.0)) * db.w;
            vec3 dir = normalize(BM * (o * 0.8 + vec3(0.0, 0.4 + H1.y * 0.8, 0.0)) + uWind * 0.7);
            return root + (dir * t + uWind * t * t * 0.5 + jag(t, ID) * 1.5 * sqrt(t)) * LEN;
          } else if (kind < 2.5) { // across the face
            float a0 = H1.x * 6.2831, a1 = a0 + 1.2 + H1.y * 2.0;
            vec3 p = mix(vec3(cos(a0) * 0.85, 0.25, sin(a0) * 0.85), vec3(cos(a1) * 0.85, 0.25, sin(a1) * 0.85), t) + vec3(0.0, 0.35 * env, 0.0) + jag(t, ID) * 1.2 * env;
            return da.xyz + BM * p * db.w;
          } else if (kind < 3.5) {
            return mix(da.xyz, db.xyz, t) + dc.xyz * env * LEN * (0.08 + 0.14 * H1.x) + jag(t, ID) * LEN * sqrt(env);
          }
          vec3 dir = normalize(uWind + (H1 - 0.5) * 1.2);
          return da.xyz + (dir * t + uWind * t * t * 0.6 + jag(t, ID) * 1.3 * sqrt(t)) * LEN;
        }
        vec3 at(float t) {
          float f = dq.w;
          if (f < 0.5) return trunk(t);
          float t0 = floor((0.15 + 0.55 * dh(ID + f * 5.1)) * ${SEG}.0) * STEP;
          vec3 o = trunk(t0), fw = normalize(trunk(t0 + STEP) - o + 1e-4);
          vec3 dir = normalize(fw * 0.7 + (dh3(ID + f * 2.3) - 0.5) * 1.8 + uWind * 0.3);
          float L = LEN * (0.3 + 0.3 * dh(ID + f * 9.0));
          return o + (dir * t + jag(t, ID + f * 11.0) * 1.4 * sqrt(t)) * L;
        }
        void main() {
          float kind = dq.z, k = lvl(dc.w);
          bool link = kind > 2.5 && kind < 3.5;
          float rate = link ? 2.5 + dh(da.w) * 2.5 : 4.0 + dh(da.w) * 5.0;
          float ph = uT * rate + da.w, cyc = floor(ph); LIFE = fract(ph);
          ID = mod(cyc, 512.0) * 1.91 + da.w * 13.0;
          float duty = (kind < 0.5 ? 0.6 : kind < 1.5 ? 0.45 : kind < 2.5 ? 0.35 : link ? (dc.w > 0.5 ? 0.6 : 0.35) : 0.8) * clamp(k, 0.0, 1.0);
          float span = link ? 0.6 : 0.85;
          if (k < 0.05 || dh(ID + 3.3) > duty || LIFE > span) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec3(0.0); vI = 0.0; return; }
          LIFE /= span;
          H1 = dh3(ID); H2 = dh3(ID + 7.7); JIT = floor(LIFE * 5.0) * 17.0;
          BM = mat3(db.xyz, dc.xyz, cross(db.xyz, dc.xyz));
          LEN = kind < 0.5 ? db.w * 1.6 : kind < 1.5 ? db.w * (0.9 + H2.y * 1.3) : kind < 2.5 ? db.w * 1.5 : link ? length(db.xyz - da.xyz) : db.w * (0.5 + H2.y);
          float t = dq.x;
          vec4 a = modelViewMatrix * vec4(at(t), 1.0);
          vec4 b = modelViewMatrix * vec4(at(min(t + STEP, 1.0)), 1.0), c = modelViewMatrix * vec4(at(max(t - STEP, 0.0)), 1.0);
          vec2 d = b.xy / max(-b.z, 0.1) - c.xy / max(-c.z, 0.1); d = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
          float env = max(sin(t * 3.1416), 0.0);
          bool free_ = (kind > 0.5 && kind < 1.5) || kind > 3.5 || dq.w > 0.5;
          // thick at the root, thinning to nothing at a free end
          float prof = free_ ? pow(max(1.0 - t, 0.0), 0.8) : 0.45 + 0.55 * sqrt(env);
          float base = (kind < 0.5 ? 0.15 * db.w : kind < 1.5 ? 0.2 * db.w : kind < 2.5 ? 0.09 * db.w : link ? 0.42 : 0.8) * (0.6 + 0.7 * H2.z);
          if (dq.w > 0.5) base *= 0.5;
          float s = length(modelMatrix[0].xyz) * base * prof * (0.75 + 0.5 * dn(t * 7.0 + ID));
          float w = max(s, -a.z * 0.006 * (0.3 + 0.7 * prof));
          a.xy += vec2(-d.y, d.x) * dq.y * w;
          vQ = vec3(t, dq.y, link ? 1.0 : 0.0);
          float fl = 0.65 + 0.35 * dh(JIT + ID + 1.0);
          vI = k * fl * smoothstep(0.0, 0.08, LIFE) * (1.0 - LIFE * 0.6) * min(1.0, s / max(w, 1e-5) * 1.6) * (free_ ? 1.0 - t * 0.8 : 1.0) * (dq.w > 0.5 ? 0.75 : 1.0) * mix(0.4, 1.0, uFlash) * exp(-uFog * -a.z);
          gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCol; uniform float uExpo; uniform vec3 uGain; varying vec3 vQ; varying float vI;
        void main() {
          float x = abs(vQ.y);
          float core = exp(-x * x * mix(22.0, 45.0, vQ.z)), glow = exp(-x * x * 5.0) * (1.0 - x);
          vec3 c = mix(uCol, vec3(0.9, 0.97, 1.0), 0.7) * core * 2.2 + uCol * glow * 0.6;
          gl_FragColor = vec4(c * vI * mix(uGain.y, uGain.z, vQ.z) * uExpo, 1.0);
        }`,
    }), 6);
  }
  return {
    group, U,
    set(t, power, charge, flash = 1, wake = 0) { U.uT.value = t; U.uK.value.set(power, charge, wake); U.uFlash.value = flash; group.visible = power > 0.005 || charge > 0.005 || wake > 0.005; },
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); group.removeFromParent(); },
  };
}
