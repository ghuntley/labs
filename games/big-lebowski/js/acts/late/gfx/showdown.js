// City lights swimming beyond the diner glass, a bandaged foot, syrup, and a key light for the night.
import { bag, rnd, glow, keyLight, carLamps, V3 } from './common.js';
import { loadPoses } from './poses.js';

export default function (S, g) {
  const { THREE, lit } = S.kit, B = bag(S), lights = [], a = V3(), b = V3(), UP = V3(0, 1, 0), q = new THREE.Quaternion();
  let pool = null, stream = null;
  return {
    async load() {
      await loadPoses(S);
      if (g.sc.set !== 'diner') return;
      const cols = ['#ffb050', '#ff4030', '#60c0ff', '#ffe0a0', '#ff60a0', '#80ff90'];
      for (let i = 0; i < (S.v.q.mat > 1 ? 36 : 14); i++) {
        const s = B.add(glow(cols[i % cols.length], 0.5 + Math.random() * 1.1, 0.25 + Math.random() * 0.4));
        s.position.set(rnd(14), 0.6 + Math.random() * 3, 14 + Math.random() * 14); s.userData.v = i % 3 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4); lights.push(s);
      }
      const p = g.props.p1;
      if (p) {
        const m = lit('#8a3c08', { roughness: 0.08, metalness: 0.1, emissive: new THREE.Color(0.06, 0.02, 0) });
        pool = B.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.006, 20), m)); pool.position.set(p.x, p.y + 0.014, p.z); pool.visible = false;
        stream = B.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.3, 6), m)); stream.position.set(p.x, p.y + 0.24, p.z);
        const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.14, 12), m); jug.position.set(0.05, 0.2, 0); jug.rotation.z = 1.9; stream.add(jug); stream.visible = false;
      }
    },
    update(dt) {
      for (const s of lights) { s.position.x += s.userData.v * dt; if (Math.abs(s.position.x) > 20) s.position.x *= -0.95; }
      if (g.props.van) carLamps(S, 'van', g.props.van.v > 0.5 || g.markAt < 0);
      // the bandage rides on the ankle it belongs to
      const f = S.obj('foot'), F = S.figs.franziska;
      if (f && F?.posed && F.f.an) {
        F.f.bonePos('footL', a); F.f.bonePos('shinL', b);
        // the cast's ankle sits 7 cm behind its origin; lean it along the shin
        const ry = F.a.ry + 0.6, k = f.scale.x; f.rotation.set(0, ry, 0);
        b.sub(a).normalize(); b.y = Math.max(b.y, 0.93); b.normalize();
        q.setFromUnitVectors(UP, b); f.quaternion.premultiply(q);
        b.set(0, -0.1 * k, 0.07 * k).applyQuaternion(f.quaternion);
        f.position.copy(a).add(b); f.position.y = Math.min(f.position.y, F.a.y);
      }
      if (pool) {
        const k = g.vars.syrup || 0, r = 0.07 + k * 0.07; pool.visible = k > 0.05; pool.scale.set(r, 1, r * 0.9);
        stream.visible = g.game?.kind === 'charge' && g.time - (g.vars.pouring ?? -9) < 0.1;
      }
    },
    after() { keyLight(S, g); },
    dispose() { B.free(); },
  };
}
