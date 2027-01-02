// The Major's spotter plane: spinning propeller, working control surfaces, accumulating custard.
import * as THREE from '../../gfx/three.js';
import { uniform, uniformArray, vec2, vec3, vec4, float, mix, max, texture, uv, smoothstep, positionGeometry, varying, length, Fn, sin, atan } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, Spring, noise1 } from '../util.js';
import { SH, addFx, overlay } from '../mat.js';

// Coverage of custard at a model-space point: x = mask, y = thickness.
function custard(U, list) {
  const P = varying(positionGeometry);
  const N = SH.noise;
  const nz = texture(N, P.xy.mul(0.35).add(P.z.mul(0.21))), nz2 = texture(N, P.zy.mul(1.3).add(P.x.mul(0.4)));
  // streaks blown aft along -z and sagging down
  const streak = texture(N, vec2(P.x.mul(1.7).add(P.y.mul(1.3)), P.z.mul(0.12).add(P.y.mul(0.2)))).g;
  return Fn(() => {
    const acc = float(0).toVar();
    list.forEach((s, i) => {
      const k = U.k.element(i), d = P.sub(vec3(s[0], s[1], s[2]));
      const aft = d.z.negate().max(0);
      const q = vec3(d.x, d.y.mul(mix(float(1), float(0.6), d.y.lessThan(0).select(float(1), float(0)))), d.z.mul(d.z.lessThan(0).select(float(0.6), float(1.1))));
      const r = length(q).div(k.mul(s[3] * 0.85).max(1e-3));
      const edge = r.add(nz.r.sub(0.5).mul(1.3)).add(nz2.g.sub(0.5).mul(0.5)).sub(smoothstep(0.55, 0.8, streak).mul(aft.min(2)).mul(0.35));
      acc.assign(max(acc, float(1).sub(edge).mul(k.greaterThan(0.001).select(float(1), float(0)))));
    });
    return vec2(smoothstep(0.0, 0.06, acc), smoothstep(0.0, 0.6, acc).mul(nz2.r.mul(0.8).add(0.4)));
  })().toVar();
}

export default {
  own: true, noise: true, jump: 10, lightY: 0, lodK: 2.5, reach: 1.1,
  pre(p) { const n = p.man.splats.length; p.U = { k: uniformArray(new Array(n).fill(0), 'float'), hit: uniform(0) }; },
  mat: {
    body(s, { own, man }) {
      if (!SH.noise) return;
      const c = custard(own.U, man.splats), P = varying(positionGeometry);
      const crumb = smoothstep(0.12, 0.05, texture(SH.noise, P.xz.mul(0.9).add(P.y)).b).mul(smoothstep(0.3, 0.6, c.y));
      const col = mix(mix(vec3(0.78, 0.6, 0.26), vec3(0.95, 0.88, 0.68), c.y), vec3(0.45, 0.22, 0.06), crumb);
      s.col = mix(s.col, col, c.x); s.rough = mix(s.rough, mix(float(0.22), float(0.6), crumb), c.x); s.metal = mix(s.metal, float(0), c.x);
      if (s.nrm) s.nrm = mix(s.nrm, vec3(0.5, 0.5, 1).add(vec3(texture(SH.noise, P.xy.mul(2.1)).rg.sub(0.5).mul(0.5), 0)), c.x);
    },
    glass(s, { own, man }) {
      if (!SH.noise) return;
      const c = custard(own.U, man.splats);
      s.col = mix(s.col, vec3(0.9, 0.8, 0.55), c.x); s.alpha = mix(s.alpha, float(1), c.x); s.rough = mix(s.rough, float(0.3), c.x);
      s.emit = vec3(0.25, 0.2, 0.12).mul(c.x);
    },
  },
  init(p) {
    const B = p.parts, n = p.man.splats.length, ks = p.U.k.array, goal = new Array(n).fill(0);
    let bank = 0, bankT = 0, level = 0, wob = 0; const kick = new Spring(2.5, 0.3);
    // propeller blur disc
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const c = uv().sub(0.5).mul(2), r = length(c), a = atan(c.y, c.x), spin = uniform(0);
    const blade = smoothstep(0.55, 1.0, sin(a.mul(2).add(spin)).mul(0.5).add(0.5));
    const tipm = smoothstep(0.8, 0.84, r);
    m.colorNode = vec4(mix(vec3(0.08, 0.05, 0.03), vec3(0.5, 0.38, 0.08), tipm), float(0.10).add(blade.mul(0.16)).mul(smoothstep(1, 0.93, r)).mul(smoothstep(0.12, 0.25, r)));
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
        B.prop.visible = p.engine.q.level === 0 ? false : (Math.floor(t * 30) % 3 === 0);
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
