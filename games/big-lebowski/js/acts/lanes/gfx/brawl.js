// The brawl on screen: the swinging bag, warnings painted on the asphalt, and a car well alight.
import { chapter, THREE, propMesh, canvasTex } from './common.js';
import { K } from '../tuning.js';

const B = K.brawl, UP = new THREE.Vector3(0, 1, 0);

function decal(geo, color, o = 0.4) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  m.renderOrder = 5; m.frustumCulled = false; return m;
}
// A wedge on the ground opening toward +Z.
function wedge(r, c, r0 = 0.2) { const g = new THREE.RingGeometry(r0, r, 24, 1, -Math.PI / 2 - c, c * 2); g.rotateX(-Math.PI / 2); return g; }
function strip(w, l) { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); g.translate(0, 0, l / 2); return g; }

export default chapter((S, g, K_) => {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3();
  let bag, openRing, fire, t = 0; const warn = {};

  return {
    need: ['bag'],
    load() {
      // the bag hangs from its handle
      const m = propMesh('bag'); m.position.y = -0.31;
      bag = K_.add(K_.group(m)); bag.scale.setScalar(1.25); bag.visible = false;

      const mk = (kind, geo, col) => { const G = K_.add(new THREE.Group()), edge = decal(geo(), col, 0.12), fill = decal(geo(), col, 0.4); G.add(edge, fill); G.visible = false; warn[kind] = { G, fill, edge }; };
      mk('kick', () => wedge(B.kickReachM, B.kickConeRad), '#ffb020');
      mk('high', () => wedge(B.highReachM, B.highConeRad), '#ff7a20');
      mk('fly', () => strip(B.flyWidthM * 2, B.flyDistM + 0.5), '#ff4a20');
      const rg = new THREE.RingGeometry(0.5, 0.62, 32); rg.rotateX(-Math.PI / 2);
      openRing = K_.add(decal(rg, '#7ad0a0', 0.35)); openRing.visible = false;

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
      if (fire) {
        const k = g.vars.fireK ?? 1, calm = S.opts.flash ?? 1;
        fire.userData.s.forEach((sp, i) => sp.scale.setScalar(sp.userData.s * (1 + (Math.sin(t * 7 + i * 2) * 0.05 + Math.sin(t * 13 + i) * 0.03) * calm) * (0.6 + 0.4 * k)));
        fire.userData.mat.opacity = 0.35 * k;
      }
      if (!bag) return;
      const W = g.state.brawl, f = S.fig('me');
      bag.visible = !!(W && f);
      for (const k in warn) warn[k].G.visible = false;
      openRing.visible = false;
      if (!W || !f) return;

      // hang the bag from the hands, along the line of the swing
      f.bonePos('handR', a); f.bonePos('handL', b); a.lerp(b, 0.5);
      c.set(W.bag.x, W.bag.y, W.bag.z);
      d.set(W.me.x, B.pivotM + 0.1, W.me.z).sub(c).normalize();
      bag.position.copy(a); bag.quaternion.setFromUnitVectors(UP, d); bag.rotateY(W.me.ry);

      const F = W.foe;
      if (F.st === 'warn') {
        const w = warn[F.kind], u = Math.min(1, F.t / F.warn);
        w.G.visible = true; w.G.position.set(F.x, 0.04, F.z); w.G.rotation.y = F.ry;
        if (F.kind === 'fly') w.fill.scale.set(1, 1, Math.max(0.02, u)); else w.fill.scale.set(Math.max(0.05, u), 1, Math.max(0.05, u));
        w.fill.material.opacity = 0.18 + 0.22 * u;
      } else if (W.open && F.n > 0 && !W.over) {
        openRing.visible = true; openRing.position.set(F.x, 0.04, F.z); openRing.scale.setScalar(1 + Math.sin(t * 10) * 0.08);
      }
    },
    dispose() { if (fire) { fire.userData.mat.dispose(); fire.userData.tex.dispose(); } },
  };
});
