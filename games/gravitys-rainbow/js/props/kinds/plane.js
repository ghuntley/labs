// The Major's spotter plane: spinning propeller, working control surfaces, accumulating custard.
import * as THREE from '../../gfx/three.js';
import { uniform, uniformArray, vec2, vec3, vec4, float, mix, max, abs, step, select, texture, uv, smoothstep, positionGeometry, varying, length, Fn, sin, atan, normalMap } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, Spring, noise1 } from '../util.js';
import { SH, addFx, overlay, bump } from '../mat.js';

// Custard at a model-space point: x coverage, y thickness, z crumbs. Each hit projects one of four splash shapes.
function custard(U, list, T) {
  const P = varying(positionGeometry);
  return Fn(() => {
    const acc = vec3(0).toVar();
    list.forEach((s, i) => {
      const k = U.k.element(i), ax = s[4] ?? 1, d = P.sub(vec3(s[0], s[1], s[2]));
      // blown aft and sagging, so the shape stretches along -z and down
      const st = (v, f) => v.mul(select(v.lessThan(0), float(f), float(1)));
      const q = ax === 0 ? vec2(st(d.z, 0.75), st(d.y, 0.85)) : ax === 1 ? vec2(d.x, st(d.z, 0.8)) : vec2(d.x, st(d.y, 0.85));
      const depth = ax === 0 ? d.x : ax === 1 ? d.y : d.z, reach = ax === 2 ? 0.7 : ax === 0 ? (s[0] === 0 ? 1.2 : 0.5) : 0.45;
      const ang = i * 2.4, c = Math.cos(ang), sn = Math.sin(ang);
      const r = vec2(q.x.mul(c).sub(q.y.mul(sn)), q.x.mul(sn).add(q.y.mul(c))).div(k.mul(s[3] * 0.8).max(1e-3));
      const inside = step(max(abs(r.x), abs(r.y)), 0.98).mul(step(abs(depth), reach)).mul(step(0.001, k));
      const cell = vec2((i % 2) * 0.5, ((i >> 1) % 2) * 0.5);
      const t = texture(T, r.clamp(-1, 1).mul(0.25).add(0.25).add(cell)).level(0).rgb.mul(inside);
      acc.assign(max(acc, t));
    });
    return acc;
  })().toVar();
}

export default {
  own: true, noise: true, jump: 10, lightY: 0, lodK: 2.5, reach: 1.1,
  pre(p) { const n = p.man.splats.length; p.U = { k: uniformArray(new Array(n).fill(0), 'float'), hit: uniform(0) }; },
  mat: {
    body(s, { own, man, extra, q }) {
      if (!SH.noise || !extra.splat) return;
      const c = custard(own.U, man.splats, extra.splat), P = varying(positionGeometry), m = smoothstep(0.35, 0.65, c.x);
      const nz = texture(SH.noise, P.xz.mul(1.7).add(P.y.mul(1.3)));
      const col = mix(mix(vec3(0.62, 0.40, 0.10), vec3(0.78, 0.66, 0.40), smoothstep(0.2, 0.9, c.y.add(nz.r.sub(0.5).mul(0.5)))), vec3(0.36, 0.16, 0.04), c.z);
      s.col = mix(s.col, col, m); s.rough = mix(s.rough, mix(float(0.28), float(0.7), c.z), m); s.metal = mix(s.metal, float(0), m);
      if (s.nrm) {
        // relief from the slope of the thickness
        const h = c.y.mul(0.05).add(nz.g.mul(0.01)).mul(m);
        const base = normalMap(mix(s.nrm, vec3(0.5, 0.5, 1), m), vec2(1, -1));
        s.normal = q.level > 1 ? bump(base, h) : base;
      }
    },
    glass(s, { own, man, extra }) {
      if (!extra.splat) return;
      const c = custard(own.U, man.splats, extra.splat), m = smoothstep(0.35, 0.65, c.x);
      s.col = mix(s.col, vec3(0.8, 0.62, 0.3), m); s.alpha = mix(s.alpha, float(1), m); s.rough = mix(s.rough, float(0.3), m);
    },
  },
  init(p) {
    const B = p.parts, n = p.man.splats.length, ks = p.U.k.array, goal = new Array(n).fill(0);
    let bank = 0, bankT = 0, level = 0, wob = 0; const kick = new Spring(2.5, 0.3);
    // propeller blur disc
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const c = uv().sub(0.5).mul(2), r = length(c), a = atan(c.y, c.x), spin = uniform(0);
    const blade = smoothstep(0.3, 1.0, sin(a.mul(2).add(spin)).mul(0.5).add(0.5)).mul(0.7).add(smoothstep(0.6, 1.0, sin(a.mul(6).sub(spin.mul(0.7))).mul(0.5).add(0.5)).mul(0.3));
    const tipm = smoothstep(0.82, 0.88, r);
    const cover = mix(float(0.22), float(0.05), smoothstep(0.1, 0.8, r));
    m.colorNode = vec4(mix(vec3(0.07, 0.045, 0.03), vec3(0.3, 0.22, 0.06), tipm), cover.add(blade.mul(0.1)).add(tipm.mul(0.04)).mul(smoothstep(0.94, 1, r).oneMinus()).mul(smoothstep(0.06, 0.15, r)));
    overlay(m); const disc = addFx(p, new THREE.Mesh(new THREE.CircleGeometry(0.96, 40), m), B.hub); disc.renderOrder = 2;
    return {
      set(k, v) {
        if (k === 'bank') bankT = clamp(num(v), -1, 1);
        if (k === 'splat') {
          v = clamp(num(v)); const cnt = v * n;
          for (let i = 0; i < n; i++) { goal[i] = clamp(cnt - i); if (v === 0) ks[i] = 0; }
          if (v > level) { wob = 1; kick.kick((Math.round(cnt) % 2 ? 1 : -1) * 2.5); }
          level = v;
        }
      },
      update(dt) {
        const t = p.t;
        for (let i = 0; i < n; i++) if (ks[i] !== goal[i]) ks[i] = goal[i] > ks[i] ? Math.min(goal[i], ks[i] + dt / PT.splatPopS) : goal[i];
        bank = damp(bank, bankT, PT.ctlK, dt);
        B.prop.rotation.z += dt * PT.propRadS; spin.value = t * 9;
        B.prop.scale.setScalar(p.engine.q.level > 0 && Math.floor(t * 24) % 4 === 0 ? 1 : 0.001);   // a glimpse of blade now and then
        const jit = noise1(t * 1.3, 4) * 0.3;
        B.ailL.rotation.x = (bank + jit * 0.3) * PT.aileronRad; B.ailR.rotation.x = -(bank + jit * 0.3) * PT.aileronRad;
        B.rudder.rotation.y = -bank * 0.3 + jit * 0.1;
        B.elev.rotation.x = clamp(-p.vel.y * 0.04, -0.3, 0.3) + Math.abs(bank) * -0.1;
        wob = Math.max(0, wob - dt / PT.hitWobbleS);
        const mo = 0.4 + 0.6 * (p.engine.comfort?.motion ?? 1);
        p.body.rotation.z = (kick.step(0, dt) * PT.hitWobbleRad * 3 + Math.sin(t * 23) * wob * 0.04) * mo;
        p.body.rotation.x = Math.sin(t * 17) * wob * 0.03 * mo + noise1(t * 0.8, 9) * 0.01;
        if (B.pilot) { B.pilot.rotation.y = noise1(t * 0.7, 2) * 0.12; B.pilot.rotation.z = -bank * 0.08; }
      },
    };
  },
};
