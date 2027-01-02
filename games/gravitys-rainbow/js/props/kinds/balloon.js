// The balloon: sunlit translucent envelope and a roaring burner.
import * as THREE from '../../gfx/three.js';
import { uniform, vec2, vec3, vec4, float, mix, texture, uv, smoothstep, positionGeometry, varying, sin, abs, dot, normalView, positionViewDirection, faceDirection } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, noise1 } from '../util.js';
import { SH, overlay, glowSprite, dynLight, addFx } from '../mat.js';

function flame(U) {
  // nested open cones, eroded by rising noise
  const g = new THREE.CylinderGeometry(0.5, 0.12, 1, 20, 12, true).translate(0, 0.5, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), k = Math.sin(Math.min(1, y * 1.25 + 0.12) * Math.PI) * 0.9 + 0.25; const r = Math.hypot(pos.getX(i), pos.getZ(i)); pos.setX(i, pos.getX(i) / r * 0.32 * k); pos.setZ(i, pos.getZ(i) / r * 0.32 * k); }
  g.computeVertexNormals();
  const grp = new THREE.Group();
  for (const [sc, heat, seed] of [[1.5, 0.0, 0], [1.0, 0.2, 0.61], [0.6, 0.5, 0.37]]) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const st = uv(), h = positionGeometry.y;
    const n1 = texture(SH.noise, vec2(st.x.mul(2).add(seed), h.mul(0.7).sub(U.time.mul(2.6)))).r;
    const n2 = texture(SH.noise, vec2(st.x.mul(3).add(seed), h.mul(1.6).sub(U.time.mul(4.1)))).g;
    const hv = varying(h), face = abs(dot(normalView, positionViewDirection));
    const n = n1.mul(0.65).add(n2.mul(0.35));
    const dens = smoothstep(0.0, 0.45, float(1.05).sub(hv).mul(1.5).sub(n.mul(hv.mul(1.4).add(0.35))));
    const body = dens.mul(face.pow(0.8).mul(0.8).add(0.2)).mul(smoothstep(0, 0.04, hv));
    const temp = dens.mul(0.8).add(heat).sub(hv.mul(0.6)).add(n2.sub(0.5).mul(0.5)).clamp(0, 1.5);
    let col = mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.55, 0.12), smoothstep(0.1, 0.6, temp));
    col = mix(col, vec3(1.0, 0.9, 0.65), smoothstep(0.6, 1.2, temp));
    col = mix(vec3(0.2, 0.35, 1.0), col, smoothstep(0.0, 0.07, hv));
    m.colorNode = vec4(col.mul(body).mul(U.burn).mul(7), 1); overlay(m);
    m.positionNode = positionGeometry.add(vec3(sin(U.time.mul(13).add(h.mul(5))).mul(h).mul(0.06), 0, sin(U.time.mul(11).add(h.mul(4))).mul(h).mul(0.06)));
    const o = new THREE.Mesh(g, m); o.scale.set(sc * 1.3, 0.55 + sc * 0.3, sc * 1.3); o.frustumCulled = false; o.renderOrder = 5; grp.add(o);
  }
  return grp;
}

export default {
  own: true, noise: true, lightY: 1.5, reach: 1.1, lodK: 3, minLod: [1, 0, 0, 0, 0],
  pre(p) { p.U = { burn: uniform(0), time: uniform(0) }; },
  mat: {
    env(s, { own, man }) {
      const U = own.U, tr = s.ao; s.ao = float(1);
      const P = varying(positionGeometry), inside = faceDirection.lessThan(0).select(float(1), float(0));
      const near = float(1).sub(smoothstep(man.mouth, man.mouth + 13, P.y));
      // cloth seen from within is dimmer and richer
      s.ext.trans = s.col.mul(s.col.mul(0.6).add(0.4)).mul(tr).mul(1.3);
      const fire = vec3(1.0, 0.5, 0.16).mul(s.col).mul(tr.mul(0.8).add(0.2));
      s.emit = fire.mul(U.burn).mul(near.mul(near).mul(2.2).add(0.12)).mul(mix(float(0.45), float(1.6), inside));
      s.col = s.col.mul(mix(float(1), float(0.55), inside));
      s.m.userData.noShadow = true;
    },
    wicker(s) { s.ext.rim = vec3(0.15); },
  },
  init(p) {
    const at = p.parts.burner, U = p.U; let burn = 0, target = 0;
    const f = SH.noise ? addFx(p, flame(U), at) : null;
    const halo = addFx(p, glowSprite(0xff8a30, 3, 0), at); halo.position.y = 1.0;
    const L = dynLight(p, 0xff9040, 14);
    const env = p.parts.env;
    return {
      set(k, v) { if (k === 'burn') target = clamp(num(v)); },
      play(c) { if (c === 'burn') target = 1; else if (c === 'idle') target = 0; },
      update(dt) {
        burn = damp(burn, target, target > burn ? PT.burnUpK : PT.burnDownK, dt);
        const fl = 0.85 + 0.15 * noise1(p.t * 18, 3) * (0.3 + 0.7 * (p.engine.comfort?.flash ?? 1));
        U.burn.value = burn * fl; U.time.value = p.t;
        if (f) { f.visible = burn > 0.02; f.scale.set(0.6 + burn * 0.6, Math.max(0.01, PT.burnFlameM * burn * (0.92 + 0.08 * fl)), 0.6 + burn * 0.6); }
        halo.set(burn * fl * 0.35); L.set(burn * fl * PT.burnLight, at);
        const mo = p.engine.comfort?.motion ?? 1, w = p.t * PT.swayHz * 6.283;
        if (env) { env.rotation.set(Math.sin(w) * PT.swayRad * mo, 0, Math.sin(w * 0.73 + 1) * PT.swayRad * mo); const b = 1 + Math.sin(w * 1.7) * 0.004 + burn * 0.006; env.scale.set(b, 1, b); }
      },
      dispose() { L.stop(); },
    };
  },
};
