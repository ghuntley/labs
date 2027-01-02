// Where a building is meant to go. The intended roofline is drawn in the world like a surveyor's
// datum: a fine broken line with ticks at its corners, standing just off the masonry so that it lies
// on the faces one can see and is hidden by whatever stands in front. Threads between the roof as it
// is and the roof as it should be show which way it has to travel.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_WORLD } from './env.js';
import { clamp, damp, mixc } from './util.js';

const VS = /* glsl */`
attribute vec3 aDir; attribute vec4 aInfo; // aInfo: side -1..1, along (m), kind, strength
uniform float gW;
varying vec4 vI; varying vec3 vW; varying float vZ;
void main() {
  vI = aInfo; vW = position;
  vec3 w = position;
  if (aInfo.z < 2.5) { // a line of steady width on screen
    vec3 toC = cameraPosition - position; float d = length(toC);
    vec3 n = normalize(cross(aDir, toC) + vec3(1e-6));
    float px = d / projectionMatrix[1][1] * 2.0 / 720.0;
    w += n * aInfo.x * max(px * gW, 0.04) * (aInfo.z > 1.5 ? 0.8 : 1.0);
  }
  vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform vec3 gC, gLo, gHi; uniform vec4 gP; // time, strength, reached, scale
uniform mat4 gInv;
varying vec4 vI; varying vec3 vW; varying float vZ;
${GLSL_DEPTH}
${GLSL_WORLD}
void main() {
  float x = abs(vI.x), s = vI.y / gP.w, kind = vI.z, t = gP.x;
  float n = texture2D(fxNoise, vec2(s * 0.05, kind * 0.37 + 0.1)).r;
  float core = 0.0, halo = 0.0;
  if (kind < 0.5) {            // the datum: long strokes with short breaks, a slow light running along it
    float dash = fract(s / 4.0 + n * 2.0);
    float on = mix(0.45 + 0.55 * smoothstep(0.0, 0.08, dash) * smoothstep(1.0, 0.8, dash), 1.0, gP.z);
    float run = 0.85 + 0.5 * pow(0.5 + 0.5 * sin(s * 0.3 - t * 2.0), 6.0);
    core = exp(-x * x * 11.0) * on * run * 1.1; halo = exp(-x * x * 3.5) * (0.4 + 0.6 * on);
  } else if (kind < 1.5) {     // corner ticks
    core = exp(-x * x * 8.0) * 1.4; halo = exp(-x * x * 3.0);
  } else if (kind < 2.5) {     // threads of travel: beads of light moving toward the goal
    float ph = fract(s / 5.0 - t * 0.6 + vI.w * 7.0);
    float bead = smoothstep(0.6, 0.96, ph) * smoothstep(1.0, 0.96, ph);
    core = exp(-x * x * 12.0) * (0.2 + bead * 1.2); halo = exp(-x * x * 3.0) * bead * 0.5;
  } else if (kind < 3.5) {     // a veil over the stretch still to travel, fading away from the datum
    float f = vI.x;            // 0 at the datum, 1 at the present edge
    float fl = texture2D(fxFlow, vec2(s * 0.05, f * 0.3 + t * 0.08)).b;
    float fall = (1.0 - f) * (1.0 - f); fall *= fall;
    core = fall * (0.05 + smoothstep(0.4, 0.9, fl) * 0.09) + exp(-f * 16.0) * 0.14;
  } else if (kind > 4.5) {     // the intended roof itself, faint, stronger toward its rim
    vec2 e = 1.0 - abs(vec2(vI.x, vI.y));
    float rim = exp(-min(e.x, e.y) * 6.0);
    core = 0.025 + rim * 0.1 * (0.7 + 0.6 * texture2D(fxFlow, vec2(vI.x, vI.y) * 0.5 + t * 0.03).b);
  } else {                     // chevrons walking toward the datum
    float u = vI.x, v = vI.y;
    float ph = fract((v / gP.w + abs(u) * 0.7) / 1.6 - t * 0.9);
    float ch = smoothstep(0.0, 0.1, ph) * smoothstep(0.32, 0.1, ph);
    float brk = 0.6 + 0.6 * texture2D(fxFlow, vec2(u * 0.2, v / gP.w * 0.2 - t * 0.2)).b;
    float side = smoothstep(1.0, 0.55, abs(u));
    core = ch * side * brk * 0.9; halo = ch * side * 0.5;
  }
  float k = (kind > 1.5 && kind < 2.5 ? 1.0 : vI.w) * gP.y;
  float vis = 1.0;
  #ifdef FX_DEEP
  if (fxGrab.w > 0.5) {
    vec2 uv = gl_FragCoord.xy * fxGrab.xy; float d = texture2D(fxDepth, uv).x;
    float sz = fxLin(d);
    if (sz < vZ - 0.15) {
      // Hidden. Only what the building's own cornices and parapets cover shows through, and faintly.
      vec3 o = (gInv * vec4(fxWorldAt(uv, d), 1.0)).xyz;
      bool own = all(greaterThan(o, gLo)) && all(lessThan(o, gHi));
      // A parapet or railing close in front of it dims the line without losing it.
      bool lip = vZ - sz < 3.0 + 3.0 * gP.w;
      vis = kind < 1.5 ? (lip ? 0.6 : own ? 0.35 * step(0.5, fract(s * 1.2)) : 0.0) : lip && kind > 3.5 && kind < 4.5 ? 0.5 : 0.0;
      if (vis <= 0.0) discard;
    }
  }
  #endif
  float a = clamp(core, 0.0, 2.0) * k * vis;
  // a dark under-stroke keeps the line legible against lit windows and bright sky
  float under = clamp(halo * 0.55 * k * vis, 0.0, 0.65);
  gl_FragColor = vec4(gC * (a * 1.5 + halo * 0.16 * k * vis) * fxGlow, under);
}`;

const MAXV = 6000, _t = new THREE.Matrix4();

export function goalMark(fx) {
  const deep = fx.level >= 1;
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(MAXV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const dir = new THREE.BufferAttribute(new Float32Array(MAXV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const info = new THREE.BufferAttribute(new Float32Array(MAXV * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('aDir', dir); g.setAttribute('aInfo', info);
  const u = { gC: { value: new THREE.Vector3() }, gP: { value: new THREE.Vector4() }, gW: { value: 7 }, gLo: { value: new THREE.Vector3() }, gHi: { value: new THREE.Vector3() }, gInv: { value: new THREE.Matrix4() } };
  const fs = 'uniform sampler2D fxFlow, fxForce;\n' + FS;
  const mat = fx.env.material({ vs: VS, fs, u, blend: 'premul', fog: false, side: THREE.DoubleSide, depthTest: !deep, defines: deep ? { FX_DEEP: 1 } : {}, name: 'fxGoal' });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 25; m.name = 'fxGoal'; m.userData.own = true; m.userData.fx = true; m.raycast = () => {};
  mat.addEventListener('dispose', () => fx.env.mats.delete(mat));

  let n = 0;
  const P = pos.array, Dd = dir.array, I = info.array;
  const v = (p, d, side, s, kind, k) => { P[n * 3] = p[0]; P[n * 3 + 1] = p[1]; P[n * 3 + 2] = p[2]; Dd[n * 3] = d[0]; Dd[n * 3 + 1] = d[1]; Dd[n * 3 + 2] = d[2]; I[n * 4] = side; I[n * 4 + 1] = s; I[n * 4 + 2] = kind; I[n * 4 + 3] = k; n++; };
  const line = (a, b, kind, k = 1, s0 = 0, k1 = k) => {
    if (n + 6 > MAXV) return;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-3) return;
    d[0] /= L; d[1] /= L; d[2] /= L;
    v(a, d, -1, s0, kind, k); v(a, d, 1, s0, kind, k); v(b, d, 1, s0 + L, kind, k1);
    v(a, d, -1, s0, kind, k); v(b, d, 1, s0 + L, kind, k1); v(b, d, -1, s0 + L, kind, k1);
  };
  const Z3 = [0, 1, 0];
  const veil = (a, b, c, d, k, s0 = 0) => { // a-b on the datum, d-c on the present edge
    if (n + 6 > MAXV) return;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    v(a, Z3, 0, s0, 3, k); v(b, Z3, 0, s0 + L, 3, k); v(c, Z3, 1, s0 + L, 3, k);
    v(a, Z3, 0, s0, 3, k); v(c, Z3, 1, s0 + L, 3, k); v(d, Z3, 1, s0, 3, k);
  };

  const st = { last: -1, k: 0, ok: 0, id: null, acc: 0 };
  const IDLE = [1.0, 0.74, 0.42], DONE = [0.6, 1.0, 0.75];
  // chevrons in a strip from `a` up to `b`, `r` being the half width as a vector
  const chev = (a, b, r, k) => {
    if (n + 12 > MAXV) return;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const A = [a[0] - r[0], a[1] - r[1], a[2] - r[2]], B = [a[0] + r[0], a[1] + r[1], a[2] + r[2]], C = [b[0] + r[0], b[1] + r[1], b[2] + r[2]], D = [b[0] - r[0], b[1] - r[1], b[2] - r[2]];
    const M0 = [A[0] + (D[0] - A[0]) * 0.5, A[1] + (D[1] - A[1]) * 0.5, A[2] + (D[2] - A[2]) * 0.5], M1 = [B[0] + (C[0] - B[0]) * 0.5, B[1] + (C[1] - B[1]) * 0.5, B[2] + (C[2] - B[2]) * 0.5];
    const quad = (p, q, s, t2, v0, v1, k0, k1) => { v(p, Z3, -1, v0, 4, k0); v(q, Z3, 1, v0, 4, k0); v(s, Z3, 1, v1, 4, k1); v(p, Z3, -1, v0, 4, k0); v(s, Z3, 1, v1, 4, k1); v(t2, Z3, -1, v1, 4, k1); };
    quad(A, B, M1, M0, -L, -L / 2, 0, k); quad(M0, M1, C, D, -L / 2, 0, k, k * 0.8);
  };

  m.userData.show = (h, t, held) => {
    const b = h.b, to = h.spec.to, key = h.key || 'h';
    const dt = st.last < 0 || t < st.last ? 0 : Math.min(0.1, t - st.last);
    if (st.id !== h || t - st.last > 0.5) { st.id = h; st.k = 0; st.ok = h.ok ? 1 : 0; }
    st.last = t;
    st.k = damp(st.k, 1, 10, dt || 0.016); st.ok = damp(st.ok, h.ok ? 1 : 0, 10, dt);
    const G = { x: b.x, y: b.y || 0, z: b.z, w: b.w, h: b.h, d: b.d, yaw: b.yaw || 0, [key]: to };
    const off = fx.T.goalOffM;
    const frame = (o, pad) => { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), hw = o.w / 2 + pad, hd = o.d / 2 + pad; return (i, y) => { const lx = (i === 0 || i === 3 ? -1 : 1) * hw, lz = (i < 2 ? -1 : 1) * hd; return [o.x + lx * c + lz * s, y, o.z - lx * s + lz * c]; }; };
    const cam = fx.camPos, dist = Math.hypot(G.x - cam[0], G.y + G.h - cam[1], G.z - cam[2]);
    const scale = clamp(dist / 25, 0.6, 5);
    const cg = frame(G, off), cb = frame(b, off);
    const top = G.y + Math.max(0.15, G.h) + 0.15 * scale, now = (b.y || 0) + b.h;
    const vertical = key === 'h' || key === 'y';
    const lerp3 = (a, c, f) => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, a[2] + (c[2] - a[2]) * f];
    n = 0;

    // the datum around the intended roof
    let s = 0;
    const tick = clamp(Math.max(Math.min(G.w, G.d) * 0.14, 1.2 * scale), 0.5, 8);
    for (let i = 0; i < 4; i++) {
      const a = cg(i, top), c = cg((i + 1) % 4, top), L = Math.hypot(c[0] - a[0], c[2] - a[2]);
      line(a, c, 0, 1, s);
      const f = Math.min(0.3, tick / L);
      line(a, lerp3(a, c, f), 1, 0.9); line(c, lerp3(c, a, f), 1, 0.9);
      s += L;
    }
    if (n + 6 <= MAXV) { // the plane of the intended roof
      const q = [0, 1, 2, 3].map(i => cg(i, top)), uvq = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const i of [0, 1, 2, 0, 2, 3]) v(q[i], Z3, uvq[i][0], uvq[i][1], 5, 1);
    }
    const travel = vertical ? top - now : Math.hypot(G.x - b.x, G.z - b.z);
    const far = Math.abs(travel);
    if (vertical) {
      const way = Math.sign(travel) || 1;
      for (let i = 0; i < 4; i++) {
        const a = cg(i, top);
        // ticks point back toward where the roof is now
        line(a, [a[0], top - way * Math.min(tick * 1.2, Math.max(far, 0.4)), a[2]], 1, 0.9, 0, 0.2);
        line(a, [a[0], top + way * tick * 0.35, a[2]], 1, 0.6, 0, 0);
      }
      if (far > 0.3 && !h.ok) {
        const reach = Math.min(far, 6 * scale), from = top - way * reach;
        s = 0;
        for (let i = 0; i < 4; i++) {
          const a = cg(i, top), c = cg((i + 1) % 4, top), L = Math.hypot(c[0] - a[0], c[2] - a[2]);
          veil(a, c, [c[0], from, c[2]], [a[0], from, a[2]], way > 0 ? 1 : 0.7, s); s += L;
          line([a[0], top - way * far, a[2]], a, 2, ((i * 7 + 3) % 11) / 11);
          if (far > 1.2 * scale) {
            const hw = Math.min(L * 0.2, 0.9 * scale), len = Math.min(far, 5 * scale), m0 = lerp3(a, c, 0.5);
            chev([m0[0], top - way * len, m0[2]], m0, [((c[0] - a[0]) / L) * hw, 0, ((c[2] - a[2]) / L) * hw], 1);
          }
        }
      }
      // sunk to the street: mark the ground it will leave clear
      if (G.h < 1.5) { const q = frame(G, off + 0.8); for (let i = 0; i < 4; i++) line(q(i, G.y + 0.1), q((i + 1) % 4, G.y + 0.1), 0, 0.4, i * 5); }
    } else {
      // moved or turned: the footprint and the uprights of where it will stand, and the path across
      const foot = Math.max(G.y, Math.min(top - 1, Math.max(G.y, cam[1] - 12 * scale)));
      for (let i = 0; i < 4; i++) {
        const a = cg(i, top), c = cg((i + 1) % 4, top);
        line([a[0], Math.max(G.y, top - tick * 3), a[2]], a, 1, 0.2, 0, 1);
        if (foot <= G.y + 0.01) line(cg(i, G.y + 0.1), cg((i + 1) % 4, G.y + 0.1), 0, 0.6, i * 9);
        if (!h.ok && far + Math.abs((G.yaw || 0) - (b.yaw || 0)) * 10 > 0.3) {
          const p = cb(i, now);
          line(p, a, 2, i / 4 + 0.1);
          const q = cb((i + 1) % 4, now);
          // only the leading faces carry a veil
          const mx = (a[0] + c[0]) / 2 - G.x, mz = (a[2] + c[2]) / 2 - G.z;
          if (mx * (G.x - b.x) + mz * (G.z - b.z) > 0.1 || !far) veil(a, c, q, p, 0.8, i * 10);
          for (let j = 1; j < 3; j++) if (mx * (G.x - b.x) + mz * (G.z - b.z) > 0.1) line(lerp3(p, q, j / 3), lerp3(a, c, j / 3), 2, (i + j * 0.37) / 4);
        }
      }
    }
    g.setDrawRange(0, n);
    for (const [A, w] of [[pos, 3], [dir, 3], [info, 4]]) { A.clearUpdateRanges(); A.addUpdateRange(0, n * w); A.needsUpdate = true; }

    const c = mixc(IDLE, DONE, st.ok);
    u.gC.value.set(c[0], c[1], c[2]);
    u.gP.value.set(t, st.k * fx.T.goalGain * ((held ? 1.2 : 1.05) + 0.1 * Math.sin(t * 3) + st.ok * 0.4), st.ok, scale);
    u.gW.value = fx.T.goalWidthPx * (1 + st.ok * 0.3);
    u.gInv.value.makeRotationY(-(b.yaw || 0)).multiply(_t.makeTranslation(-b.x, -(b.y || 0), -b.z));
    u.gLo.value.set(-b.w / 2 - 1.5, -1, -b.d / 2 - 1.5); u.gHi.value.set(b.w / 2 + 1.5, b.h + 6, b.d / 2 + 1.5);
    if (deep) { fx.wantsGrab = true; const G0 = fx.env.grab; mat.depthTest = !!G0.checked && !G0.okDepth; }

    // dust drifting the way the mass must go
    if (dt > 0 && !h.ok && fx.level > 0 && far > 0.5) {
      const R = fx.rand; st.acc += dt * 10 * fx.pk;
      while (st.acc >= 1) {
        st.acc--;
        const i = R.int(4), p = lerp3(cg(i, top), cg((i + 1) % 4, top), R());
        let q;
        if (vertical) q = [p[0], top - Math.sign(travel) * Math.min(far, 10) * R.range(0.4, 1), p[2]];
        else q = lerp3(cb(i, now), p, R() * 0.5);
        const sz = Math.max(0.06, dist * 0.004), life = R.range(1, 1.8);
        const mo = fx.W.mote(q[0], q[1], q[2], sz, life, c, 0.8);
        mo.vx = (p[0] - q[0]) / life; mo.vy = (p[1] - q[1]) / life; mo.vz = (p[2] - q[2]) / life;
      }
    }
  };
  return m;
}
