// The rolling tumbleweed, the gusts that carry it and the dust it raises.
import { chapter, THREE, propMesh, loadProps, glow, canvasTex, rng } from './common.js';

export default chapter((S, g, B) => {
  let t = 0, streak, dustT = 0, wind;
  const fill = S.v.addLight([0, 0, 0], '#ffd0a0', 0, 8, 'fill'); fill.off = true;
  const axis = new THREE.Vector3(), q = new THREE.Quaternion();
  const night = !!S.v.look.night;
  return {
    async load() {
      await loadProps(['early_weed']);
      streak = canvasTex(256, 64, (c, w, h) => {
        const r = rng(5); c.lineCap = 'round';
        for (let i = 0; i < 7; i++) { const y = 10 + r() * 44, x = r() * 80, L = 80 + r() * 90; const gr = c.createLinearGradient(x, 0, x + L, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.strokeStyle = gr; c.lineWidth = 2 + r() * 3; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + L * 0.3, y - 8, x + L * 0.7, y + 8, x + L, y); c.stroke(); }
      });
      streak.wrapS = THREE.RepeatWrapping;
      // loose streaks of wind around the weed
      wind = B.add(new THREE.Group());
      const wm = new THREE.MeshBasicMaterial({ map: streak, color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(night ? 0.12 : 0.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const r = rng(9), geo = new THREE.PlaneGeometry(4, 0.5, 8, 1), P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 1.5) * 0.25);
      geo.rotateY(Math.PI / 2);
      for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(geo, wm); m.rotation.z = r() * 3; m.userData.o = [(r() < 0.5 ? -1 : 1) * (1.5 + r() * 4), 0.3 + r() * 2, r() * 30, 6 + r() * 6]; wind.add(m); }
      wind.userData.m = wm;
    },
    build: {
      weed() {
        const G = new THREE.Group(), spin = new THREE.Group(); spin.add(propMesh('early_weed')); G.add(spin);
        const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, c => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false }));
        shade.renderOrder = 2; B.add(shade);
        let last = null;
        G.userData.update = (dt, p) => {
          if (last && dt) {
            const dx = p.x - last[0], dz = p.z - last[1], d = Math.hypot(dx, dz);
            if (d > 1e-4 && d < 5) { axis.set(dz / d, 0, -dx / d); q.setFromAxisAngle(axis, d / (0.45 * p.s)); spin.quaternion.premultiply(q); }
          }
          last = [p.x, p.z];
          const k = p.data.squash || 0; G.scale.set(p.s * (1 + k * 0.15), p.s * (1 - k * 0.2), p.s * (1 + k * 0.15));
          const gy = p.data.gy ?? p.y - 0.45, h = Math.max(0, p.y - gy - 0.45);
          shade.visible = !p.hidden && !p.data.air; shade.position.set(p.x, gy + 0.08, p.z); shade.material.opacity = Math.max(0.2, 1 - h / 2.5); shade.scale.setScalar(p.s * (1 + h * 0.3));
        };
        return G;
      },
      gust(p) {
        const G = new THREE.Group(), c = new THREE.Color(night ? '#9ad0ff' : '#ffd890');
        const mat = new THREE.MeshBasicMaterial({ map: streak, color: c.clone().multiplyScalar(night ? 0.9 : 1.0), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const sw = new THREE.Group(); G.add(sw);
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9 - i * 0.2, 0.4 + i * 0.1, 0.5, 20, 1, true), mat); m.position.y = 0.35 + i * 0.45; sw.add(m); }
        const h = glow(night ? '#9ad0ff' : '#ffc870', 2.4, 0.22); h.position.y = 0.8; G.add(h);
        G.userData.update = (dt, p) => { sw.children.forEach((m, i) => { m.rotation.y = t * (4 + i) + i * 2 + p.z; }); sw.position.y = Math.sin(t * 3 + p.z) * 0.1; };
        return B.keep(G);
      },
    },
    update(dt) {
      t += dt; streak.offset.x -= dt * 1.5;
      const w = g.props.weed; if (!w) return;
      fill.off = w.hidden; const c = S.v.cam.position; fill.p = [w.x + (c.x - w.x) * 0.4 + 0.8, w.y + 2.0, w.z + (c.z - w.z) * 0.4]; fill.i = g.vars.weedLight ?? (night ? 0.35 : 0.15); fill.r = 7;
      const W = g.vars.weed;
      wind.visible = !!W && !w.hidden;
      if (W) {
        wind.position.set(w.x, W.y, w.z); wind.rotation.y = w.data.ry || 0;
        wind.userData.m.opacity += ((W.gust > 0 ? 0.8 : 0.15) - wind.userData.m.opacity) * Math.min(1, dt * 4);
        for (const m of wind.children) { const o = m.userData.o; o[2] += o[3] * dt * (W.gust > 0 ? 2 : 1); if (o[2] > 30) o[2] -= 30; m.position.set(o[0], o[1], o[2] - 8); }
        if (W.grounded && (dustT -= dt) <= 0 && W.v > 3) {
          dustT = 0.12; const a = S.v.fx.amb;
          if (g.vars.dusty) S.v.fx.alpha.spawn({ x: w.x, y: W.y + 0.15, z: w.z, vx: (Math.random() - 0.5) * 0.8, vy: 0.4, vz: (Math.random() - 0.5) * 0.8, s: 0.3, s2: 1.3, c: [0.5 * a + 0.03, 0.42 * a + 0.03, 0.32 * a + 0.03], a: 0.22, drag: 2, life: 1.2 });
        }
      }
    },
    after() { const w = g.props.weed; if (w && g.vars.weed) S.v.focus.set(w.x, w.y, w.z); },
  };
});
