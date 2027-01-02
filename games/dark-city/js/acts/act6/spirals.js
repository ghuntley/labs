// White spirals drawn by hand, turning on black.
import * as THREE from '../../vendor/three.js';
import { noise as wob } from '../act3/geo.js';
import { shader, U } from './kit.js';
import { T } from './tuning.js';

export const look = ['void', { sky: 'none', fog: 0, fogMax: 0, fogCol: [0, 0, 0], sunI: 0, haze: 0, vol: 0, exp: 1, bloom: 0.25, sat: 0, con: 1.1, tint: [1, 1, 1], shadow: [1, 1, 1], mid: [1, 1, 1], high: [1, 1, 1], lift: [0, 0, 0], vig: 0.5, grain: 0.03, toe: 0, olive: 0, knee: 0.2, ao: 0 }];

const TAU = Math.PI * 2;

// Kinds of spiral. Each gives the centre line and half width at s in 0..1, within a unit circle.
const KINDS = {
  // many close turns, like a gramophone record
  coil: (r) => { const n = r.range(7, 10), sd = r() * 9; return { n, f: s => [0.04 + 0.94 * s, s * n * TAU, 0.5 / n * 0.55 * (0.8 + 0.3 * wob(s * 30, sd))], wob: 0.025 }; },
  // a loose, wandering scribble
  loose: (r) => { const n = r.range(3, 4.5); return { n, f: s => [0.06 + 0.86 * s ** 0.9, s * n * TAU, 0.035 + 0.02 * Math.sin(s * 9)], wob: 0.09, twice: true }; },
  // a brush stroke that swells
  brush: (r) => { const n = r.range(1.8, 2.6); return { n, f: s => [0.08 + 0.8 * s, s * n * TAU, 0.02 + 0.11 * Math.sin(Math.PI * Math.min(1, s * 1.05)) ** 0.8], wob: 0.03 }; },
  // thorns along the outside
  thorn: (r) => { const n = r.range(2.6, 3.4), k = Math.round(n * 26); return { n, f: s => [0.05 + 0.85 * s, s * n * TAU, 0.02 + 0.03 * s], wob: 0.02, thorns: k }; },
  // a broken, chalky ring of turns
  chalk: (r) => { const n = r.range(4.5, 6); return { n, f: s => [0.05 + 0.9 * s, s * n * TAU, 0.022], wob: 0.05, twice: true, dash: true }; },
  // two arms chasing
  twin: (r) => { const n = r.range(1.3, 1.8); return { n, arms: 2, f: s => [0.05 + 0.9 * s, s * n * TAU, 0.015 + 0.07 * Math.sin(Math.PI * s)], wob: 0.02 }; },
};

export function build(P) {
  const { D, r } = P;
  const pos = [], cen = [], par = [], idx = [];
  let nv = 0;
  const count = [10, 13, 16, 18, 20][D.lv];
  const names = Object.keys(KINDS);
  // spread over a square field; the shader fits it to the screen
  const spots = [];
  for (let i = 0; i < count; i++) {
    let best = null, bd = -1;
    for (let k = 0; k < 12; k++) { const c = [r.range(-1, 1), r.range(-1, 1)]; const d = Math.min(9, ...spots.map(s => Math.hypot(s[0] - c[0], s[1] - c[1]))); if (d > bd) { bd = d; best = c; } }
    spots.push(best);
  }
  spots.forEach(([cx, cy], i) => {
    const K = KINDS[names[i % names.length]](r);
    const depth = i < 3 ? r.range(0.4, 0.6) : r() ** 0.8;           // 1 is near
    const size = 0.18 + depth * depth * 0.55 + r() * 0.08;
    const start = i < 2 ? i * 0.4 : r.range(0.6, 2.4);
    const spin = (r() < 0.5 ? -1 : 1) * r.range(0.6, 1.4) * T.spiralRadPerSec, flip = spin > 0 ? 1 : -1, a0 = r() * TAU;
    const bright = 0.12 + 0.5 * depth;
    const soft = depth < 0.5 || depth > 0.9 ? 1 : 0.75;
    const vert = (x, y, across, s, al) => { pos.push(x, y, across, s); cen.push(cx, cy, size, start); par.push(spin, bright * al, soft, i * 1.37); return nv++; };
    const passes = K.twice && !D.min ? 2 : 1;
    for (let arm = 0; arm < (K.arms || 1); arm++) for (let p = 0; p < passes; p++) {
      const steps = Math.round(K.n * (D.lo ? 28 : 44)), sd = r() * 50, off = arm * Math.PI + a0;
      const at = s => { const [rad, an, w] = K.f(s); const a = an + off, q = rad + wob(an * 0.8, sd, 1) * K.wob * (0.4 + s) + p * 0.012; return [Math.cos(a) * q + wob(s * 3, sd) * K.wob, Math.sin(a) * q * flip, w * (p ? 0.6 : 1), a]; };
      let prev = -1;
      for (let j = 0; j <= steps; j++) {
        const s = j / steps, [x, y, w] = at(s), [x2, y2] = at(Math.min(1, s + 0.002)), [x1, y1] = at(Math.max(0, s - 0.002));
        let nx = -(y2 - y1), ny = x2 - x1; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const taper = Math.min(1, s * 12, (1 - s) * 10) * 0.8 + 0.2, hw = Math.max(0.012, w * taper * (0.85 + 0.45 * wob(s * 40, sd, 2))) + soft * (depth < 0.5 || depth > 0.9 ? 0.05 : 0.02);
        const al = (K.dash ? 0.55 + 0.45 * Math.max(0, wob(s * 60, sd, 3) + 0.4) : 1) * (p ? 0.6 : 1);
        const v = vert(x - nx * hw, y - ny * hw, -1, s, al); vert(x + nx * hw, y + ny * hw, 1, s, al);
        if (prev >= 0) idx.push(prev, prev + 1, v + 1, prev, v + 1, v);
        prev = v;
      }
      if (K.thorns) for (let j = 4; j < K.thorns; j++) {
        const s = j / K.thorns, [x, y, w] = at(s), l = Math.hypot(x, y) || 1, ox = x / l, oy = y / l, tx = -oy, ty = ox, len = 0.05 + 0.08 * s * r.range(0.6, 1.2), b = 0.022;
        const v = vert(x - tx * b, y - ty * b, -0.6, s, 1); vert(x + tx * b, y + ty * b, 0.6, s, 1); vert(x + ox * (w + len) + tx * 0.03 * flip, y + oy * (w + len) + ty * 0.03 * flip, 0, s, 1);
        idx.push(v, v + 1, v + 2);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  g.setAttribute('pt', new THREE.Float32BufferAttribute(pos, 4));
  g.setAttribute('cen', new THREE.Float32BufferAttribute(cen, 4));
  g.setAttribute('par', new THREE.Float32BufferAttribute(par, 4));
  g.setIndex(idx);
  const u = { uT: U(0), uAsp: U(1.78), uSpin: U(1), uBoil: U(1) };
  P.mesh(g, shader(D, {
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
    vertexShader: `uniform float uT, uAsp, uSpin, uBoil; attribute vec4 pt, cen, par; varying vec3 vS; varying float vA;
      void main(){ float age = uT - cen.w; float grow = clamp(age / ${T.spiralDrawSec.toFixed(2)}, 0.0, 1.0);
        float an = par.x * uT * uSpin; float c = cos(an), s = sin(an);
        float fr = floor(uT * ${T.spiralBoilHz.toFixed(1)}) * uBoil;
        vec2 p = pt.xy + 0.008 * uBoil * vec2(sin(pt.w * 40.0 + fr * 1.7 + par.w), cos(pt.w * 33.0 + fr * 2.3));
        p = mat2(c, s, -s, c) * p;
        float sc = cen.z * (0.85 + 0.15 * grow + 0.06 * age * uSpin);
        vec2 field = uAsp > 1.0 ? vec2(uAsp, 1.0) : vec2(1.0, 1.0 / uAsp);
        vec2 mid = cen.xy * field * (1.0 + 0.05 * uT * cen.z * uSpin);
        vec2 q = (mid + p * sc) / field;
        float life = smoothstep(0.0, 0.3, age) * (1.0 - smoothstep(${(T.spiralsSec - 1.6).toFixed(2)}, ${(T.spiralsSec - 0.2).toFixed(2)}, uT + fract(par.w * 0.37) * 0.8 - 0.4));
        vS = vec3(pt.z, pt.w - grow * 1.05, par.z); vA = par.y * life;
        gl_Position = vec4(q, 0.0, 1.0); }`,
    fragmentShader: `varying vec3 vS; varying float vA;
      void main(){ if (vS.y > 0.0) discard; float e = 1.0 - smoothstep(1.0 - vS.z, 1.0, abs(vS.x));
        float head = smoothstep(0.0, -0.04, vS.y);
        gl_FragColor = vec4(vec3(0.95, 0.95, 0.93) * e * vA * head * ${(D.min ? 0.4 : 0.3).toFixed(2)}, 1.0); OUT; }`,
  }), { always: true, order: 5 });
  P.mesh(new THREE.PlaneGeometry(2, 2), shader(D, { depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' }), { always: true, order: -5 });
  P.tick((t, k) => {
    const m = D.R.settings?.motion ?? 1;
    u.uT.value = k; u.uAsp.value = D.R.camera.aspect; u.uSpin.value = T.calmMotion + (1 - T.calmMotion) * m; u.uBoil.value = m > 0.3 ? 1 : 0;
  });
}
