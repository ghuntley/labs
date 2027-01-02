// The balloon: sunlit translucent envelope and a roaring burner.
import * as THREE from '../../gfx/three.js';
import { Fn, Loop, uniform, vec2, vec3, vec4, float, mix, max, texture, uv, smoothstep, positionGeometry, cameraPosition, modelWorldMatrixInverse,
  varying, sin, dot, length, normalize, faceDirection, screenCoordinate, fract, exp } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, noise1 } from '../util.js';
import { SH, overlay, glowSprite, dynLight, addFx } from '../mat.js';

// Colour of burning gas from cool red tips to a white-hot core.
const fire = k => mix(mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.0, 0.5, k)), vec3(1.0, 0.78, 0.45), smoothstep(0.5, 1.1, k));

// A jet of flame marched through a bounding cylinder of unit height and radius 0.5.
function flame(U, q) {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1).translate(0, 0.5, 0);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const steps = q.level >= 3 ? 20 : q.level >= 1 ? 12 : 6;
  const N = (x, y) => texture(SH.noise, vec2(x, y)).level(0);
  m.colorNode = Fn(() => {
    const ro = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.toVar();
    const pe = positionGeometry.toVar(), rd = normalize(pe.sub(ro)).toVar();
    // entry point of the ray into the cylinder
    const a = max(dot(rd.xz, rd.xz), 1e-6), b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz).sub(0.25);
    const tc = b.negate().sub(max(b.mul(b).sub(a.mul(c)), 0).sqrt()).div(a);
    const ty = float(0.5).sub(rd.y.sign().mul(0.5)).sub(ro.y).div(rd.y.add(1e-6));
    const t1 = length(pe.sub(ro)), t0 = max(max(tc, ty), 0).toVar();
    const dt = max(t1.sub(t0), 0).div(steps).toVar();
    const jit = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453));
    const t = t0.add(dt.mul(jit)).toVar(), acc = vec3(0).toVar(), tr = float(1).toVar();
    Loop(steps, () => {
      const P = ro.add(rd.mul(t)).toVar(), h = P.y.clamp(0, 1);
      const sway = vec2(sin(U.time.mul(7).add(h.mul(4))), sin(U.time.mul(5.3).add(h.mul(3)))).mul(h.mul(h).mul(0.06));
      const xz = P.xz.sub(sway);
      const n1 = N(xz.x.mul(2.2).add(xz.y.mul(1.3)), h.mul(1.6).sub(U.time.mul(3.2))).r;
      const n2 = N(xz.y.mul(3.4).sub(xz.x.mul(1.7)).add(0.3), h.mul(2.6).sub(U.time.mul(4.5))).g;
      const n = n1.mul(0.65).add(n2.mul(0.35));
      // narrow at the nozzle, swelling, then torn apart
      const R = float(0.08).add(h.sqrt().mul(0.3)).mul(float(1).sub(h.mul(h).mul(0.5)));
      const r = length(xz).div(R);
      const d = smoothstep(0.0, 0.35, float(1.1).sub(r).sub(n.sub(0.42).mul(h.mul(4.0).add(0.6))).sub(smoothstep(0.5, 1.0, h))).mul(smoothstep(0, 0.03, h)).toVar();
      const heat = float(1.1).sub(r.mul(0.6)).sub(h.mul(0.7)).add(n2.sub(0.5).mul(0.8)).max(0);
      const blue = smoothstep(0.02, 0.16, h).oneMinus().mul(smoothstep(0.2, 0.9, r));
      const col = mix(fire(heat), vec3(0.15, 0.3, 1.0), blue.mul(0.5));
      const e = d.mul(dt).mul(10);
      acc.addAssign(col.mul(e).mul(heat.max(0.1)).mul(tr));
      tr.mulAssign(exp(e.mul(-0.6)));
      t.addAssign(dt);
    });
    return vec4(acc.mul(U.burn).mul(PT.burnFlameK), tr.oneMinus().mul(0.6).mul(U.burn));
  })();
  overlay(m);
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}

export default {
  own: true, noise: true, lightY: 1.5, reach: 1.1, lodK: 3, minLod: [1, 0, 0, 0, 0],
  pre(p) { p.U = { burn: uniform(0), time: uniform(0) }; },
  mat: {
    env(s, { own, man, q }) {
      const U = own.U, tr = s.ao; s.ao = float(1);
      const P = varying(positionGeometry), inside = faceDirection.lessThan(0).select(float(1), float(0));
      const near = float(1).sub(smoothstep(man.mouth, man.mouth + 12, P.y));
      let col = s.col;
      if (SH.noise && q.level > 0) { // weave and creases finer than the atlas holds
        const w = texture(SH.noise, uv().mul(vec2(60, 30))).r; col = col.mul(w.mul(0.12).add(0.94));
      }
      // light through dyed cloth comes out deeper in colour
      const deep = col.mul(col.mul(1.6).add(0.25));
      s.ext.trans = deep.mul(tr).mul(mix(float(0.8), float(0.9), inside));
      const fl = vec3(1.0, 0.48, 0.15).mul(col.mul(0.8).add(0.08)).mul(tr.mul(0.8).add(0.2));
      s.emit = fl.mul(U.burn).mul(near.mul(near).mul(1.6).add(0.1)).mul(mix(float(0.35), float(1.0), inside));
      s.col = col.mul(mix(float(1), float(0.3), inside));
      s.m.userData.noShadow = true; s.m.userData.receiveShadow = false; s.m.userData.rim = 0.3; s.m.userData.ssr = false;
    },
    wicker(s) {
      if (!SH.noise) return;
      const P = varying(positionGeometry), n = texture(SH.noise, vec2(P.x.add(P.z).mul(0.37), P.y.mul(0.5).add(P.x.mul(0.2))));
      s.col = s.col.mul(n.r.mul(0.4).add(0.9)).mul(mix(float(0.8), float(1), smoothstep(0.0, 0.5, P.y.add(n.g.mul(0.2)))));
      s.rough = s.rough.add(n.g.sub(0.5).mul(0.2));
    },
  },
  init(p) {
    const at = p.parts.burner, U = p.U; let burn = 0, target = 0;
    const f = SH.noise ? addFx(p, flame(U, p.engine.q), at) : null;
    const halo = addFx(p, glowSprite(0xff8a30, 2.2, 0), at); halo.position.y = 0.8;
    const L = dynLight(p, 0xff9040, 14, { radius: 0.4, vol: 0.5 });
    const lp = new THREE.Object3D(); lp.position.y = 0.6; at.add(lp);
    const env = p.parts.env;
    return {
      set(k, v) { if (k === 'burn') target = clamp(num(v)); },
      play(c) { if (c === 'burn') target = 1; else if (c === 'idle') target = 0; },
      update(dt) {
        burn = damp(burn, target, target > burn ? PT.burnUpK : PT.burnDownK, dt);
        const fl = 0.88 + 0.12 * noise1(p.t * 14, 3) * (0.3 + 0.7 * (p.engine.comfort?.flash ?? 1));
        U.burn.value = burn * fl; U.time.value = p.t;
        if (f) { f.visible = burn > 0.02; const w = 1.3 + burn * 0.9; f.scale.set(w, Math.max(0.05, PT.burnFlameM * (0.3 + 0.7 * burn)), w); }
        halo.set(burn * fl * 0.18); L.set(burn * fl * PT.burnLight, lp);
        const mo = p.engine.comfort?.motion ?? 1, w = p.t * PT.swayHz * 6.283;
        if (env) { env.rotation.set(Math.sin(w) * PT.swayRad * mo, 0, Math.sin(w * 0.73 + 1) * PT.swayRad * mo); const b = 1 + Math.sin(w * 1.7) * 0.004 + burn * 0.006; env.scale.set(b, 1, b); }
      },
      dispose() { L.stop(); },
    };
  },
};
