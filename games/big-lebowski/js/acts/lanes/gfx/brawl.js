// The brawl on screen: the swinging bag and its smear, warnings painted on the asphalt, and a car well alight.
import { chapter, THREE, propMesh, canvasTex } from './common.js';
import { K } from '../tuning.js';

const B = K.brawl, UP = new THREE.Vector3(0, 1, 0);

// A flat shape on the ground with a soft falloff. `at(u, v)` gives [x, z] for u across (0..1) and v outward (0..1).
function patchGeo(at, nu, nv, alpha) {
  const pos = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, [x, z] = at(u, v), a = alpha(u, v);
    pos.push(x, 0, z); col.push(a, a, a, 1);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  return g;
}
const edge = (t, w) => Math.max(0, 1 - Math.min(t, 1 - t) / w);
const wedgeAt = (r, c, r0 = 0.3) => (u, v) => { const a = (u * 2 - 1) * c, d = r0 + (r - r0) * v; return [Math.sin(a) * d, Math.cos(a) * d]; };
const stripAt = (w, l) => (u, v) => [(u * 2 - 1) * w, v * l];

function decal(geo, color, gain) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  m.renderOrder = 5; m.frustumCulled = false; return m;
}

export default chapter((S, g, K_) => {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3(), M4 = new THREE.Matrix4();
  let bag, openRing, fire, smear, t = 0; const warn = {}, trail = [];
  const N = 10;

  return {
    need: ['bag'],
    load() {
      // the bag hangs from its handle
      const m = propMesh('bag'); m.position.y = -0.31;
      bag = K_.add(K_.group(m)); bag.scale.setScalar(1.2); bag.visible = false;

      // a faint smear behind a fast swing
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      const si = []; for (let i = 0; i < N - 1; i++) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); sg.setIndex(si);
      smear = K_.add(decal(sg, '#ffb070', 0.5)); smear.visible = false;

      // warnings: a thin rim and a fill that runs outward as the kick comes
      const rim = (u, v) => Math.max(Math.max(0, (v - 0.9) / 0.1), edge(u, 0.06)) * Math.min(1, v * 3) + 0.06 * v;
      const fill = (u, v) => 0.1 + 0.9 * v * v * (1 - edge(u, 0.2) * 0.6);
      const mk = (kind, at, col) => { const G = K_.add(new THREE.Group()), e = decal(patchGeo(at, 24, 12, rim), col, 0.45), f = decal(patchGeo(at, 16, 10, fill), col, 0.3); G.add(e, f); G.visible = false; warn[kind] = { G, fill: f, edge: e }; };
      mk('kick', wedgeAt(B.kickReachM, B.kickConeRad), '#ffb020');
      mk('high', wedgeAt(B.highReachM, B.highConeRad), '#ff7a20');
      mk('fly', stripAt(B.flyWidthM, B.flyDistM + 0.5), '#ff4a20');
      openRing = K_.add(decal(patchGeo((u, v) => { const q = u * Math.PI * 2, r = 0.42 + v * 0.3; return [Math.sin(q) * r, Math.cos(q) * r]; }, 40, 6, (u, v) => Math.sin(v * Math.PI) ** 2 * (0.55 + 0.45 * Math.cos(u * Math.PI * 12))), '#7ad0a0', 0.5)); openRing.visible = false;

      // a bed of glow and extra tongues of flame over the car
      if (g.vars.fire) {
        const tex = canvasTex(128, 128, (x, w, h) => { const q = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(255,170,70,1)'); q.addColorStop(0.35, 'rgba(255,100,30,.45)'); q.addColorStop(1, 'rgba(255,60,10,0)'); x.fillStyle = q; x.fillRect(0, 0, w, h); });
        const mat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.6, 0.9, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        fire = K_.add(new THREE.Group());
        const [x, z, ry] = g.vars.fire; fire.position.set(x, 0, z); fire.rotation.y = ry;
        fire.userData.s = [];
        for (const [lz, y, s] of [[-0.3, 1.6, 3.6], [1.4, 1.2, 2.4], [-1.6, 1.2, 2.2]]) { const sp = new THREE.Sprite(mat); sp.position.set(0, y, lz); sp.scale.setScalar(s); sp.userData.s = s; sp.renderOrder = 6; fire.add(sp); fire.userData.s.push(sp); }
        const pg = new THREE.PlaneGeometry(11, 13); pg.rotateX(-Math.PI / 2);
        const pool = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.1, 0.07, 0.04), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        pool.position.y = 0.03; pool.renderOrder = 4; fire.add(pool);
        fire.userData.mat = mat; fire.userData.tex = tex;
      }
    },
    after(dt, S, g) {
      t += dt;
      const calm = S.opts.flash ?? 1;
      if (fire) {
        const k = g.vars.fireK ?? 1;
        fire.userData.s.forEach((sp, i) => sp.scale.setScalar(sp.userData.s * (1 + (Math.sin(t * 7 + i * 2) * 0.05 + Math.sin(t * 13 + i) * 0.03) * calm) * (0.6 + 0.4 * k)));
        fire.userData.mat.opacity = 0.35 * k;
      }
      // Walter's hands find Donny
      const cr = g.vars.cradle;
      if (cr) {
        const A = g.who(cr[0]), F = S.fig(cr[0]), H = S.fig(cr[1]);
        if (A && F && H && !H.animal) {
          const loc = n => { H.bonePos(n, a); F.root.worldToLocal(a); return [a.x, a.y, a.z]; };
          try { A.v.hold = loc('head'); A.v.chest = loc('chest'); } catch { /* stand-in rig */ }
        }
      }
      if (!bag) return;
      const W = g.state.brawl, f = S.fig('me');
      bag.visible = !!(W && f);
      for (const k in warn) warn[k].G.visible = false;
      openRing.visible = false; smear.visible = false;
      if (!W || !f) { trail.length = 0; return; }

      // hang the bag from the hands, along the line of the swing, its broad side across the arc
      f.bonePos('handR', a); f.bonePos('handL', b); a.lerp(b, 0.5);
      c.set(W.bag.x, W.bag.y, W.bag.z);
      d.set(W.me.x, B.pivotM + 0.1, W.me.z).sub(c).normalize();
      side.crossVectors(UP, d); if (side.lengthSq() < 1e-4) side.set(Math.cos(W.me.ry), 0, -Math.sin(W.me.ry)); side.normalize();
      fwd.crossVectors(side, d);
      bag.position.copy(a); bag.quaternion.setFromRotationMatrix(M4.makeBasis(side, d, fwd));

      if (dt > 0) {
        const k = Math.min(1, Math.max(0, (W.bag.speed - 3) / 6));
        trail.unshift([a.x - d.x * 0.22, a.y - d.y * 0.22, a.z - d.z * 0.22, a.x - d.x * 0.38, a.y - d.y * 0.38, a.z - d.z * 0.38, k]);
        if (trail.length > N) trail.length = N;
      }
      if (trail.length === N && trail.some(p => p[6] > 0.05) && (S.opts.motion ?? 1) > 0) {
        const P = smear.geometry.attributes.position, C = smear.geometry.attributes.color;
        trail.forEach((p, i) => { const v = p[6] * (1 - i / (N - 1)) * 0.5; P.setXYZ(i * 2, p[0], p[1], p[2]); P.setXYZ(i * 2 + 1, p[3], p[4], p[5]); C.setXYZ(i * 2, v * 0.3, v * 0.3, v * 0.3); C.setXYZ(i * 2 + 1, v, v, v); });
        P.needsUpdate = C.needsUpdate = true; smear.visible = true;
      }

      const F = W.foe;
      if (F.st === 'warn') {
        const w = warn[F.kind], u = Math.min(1, F.t / F.warn);
        w.G.visible = true; w.G.position.set(F.x, 0.04, F.z); w.G.rotation.y = F.ry;
        if (F.kind === 'fly') w.fill.scale.set(1, 1, Math.max(0.02, u)); else w.fill.scale.set(Math.max(0.05, u), 1, Math.max(0.05, u));
        w.fill.material.opacity = 0.5 + 0.5 * u;
        w.edge.material.opacity = u > B.trackUntil ? 1 : 0.6 + 0.2 * Math.sin(t * 18) * calm;
      } else if (W.open && F.n > 0 && !W.over) {
        openRing.visible = true; openRing.position.set(F.x, 0.04, F.z); openRing.rotation.y = t * 2; openRing.scale.setScalar(1 + Math.sin(t * 10) * 0.06);
      }
    },
    dispose() { if (fire) { fire.userData.mat.dispose(); fire.userData.tex.dispose(); } },
  };
});
