// Gameplay cues in the world: attack warnings, hazard rings, projectiles.
import * as THREE from '../vendor/three.module.min.js';

function markGeometry() {
  // An exclamation mark: a tapered bar over a diamond.
  const bar = new THREE.CylinderGeometry(0.09, 0.045, 0.3, 4).rotateY(Math.PI / 4).translate(0, 0.1, 0).toNonIndexed();
  const dot = new THREE.OctahedronGeometry(0.07).translate(0, -0.17, 0);
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) { const a = bar.attributes[k].array, b = dot.attributes[k].array, c = new Float32Array(a.length + b.length); c.set(a); c.set(b, a.length); g.setAttribute(k, new THREE.BufferAttribute(c, 3)); }
  return g;
}

export async function createPlayView(V) {
  const root = new THREE.Group(); V.scene.add(root);
  const ringGeo = new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), discGeo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  const markGeo = markGeometry();
  const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6).rotateX(Math.PI / 2), tipGeo = new THREE.ConeGeometry(0.05, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const fletchGeo = new THREE.BoxGeometry(0.14, 0.01, 0.2).translate(0, 0, -0.36), trailGeo = new THREE.CylinderGeometry(0.05, 0.005, 1.6, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -1.2);
  const flatMat = (color, opacity, add) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xffc030, toneMapped: false, fog: false }), edgeMat = new THREE.MeshBasicMaterial({ color: 0x3a1408, side: THREE.BackSide, toneMapped: false, fog: false });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.7 }), tipMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.8, roughness: 0.35 });
  const fletchMat = new THREE.MeshStandardMaterial({ color: 0xc83a2a, roughness: 0.8 }), trailMat = flatMat(0xffb070, 0.35, true);
  const ringMat = flatMat(0xff5a28, 0.95), discMat = flatMat(0xff7a28, 0.35), backMat = flatMat(0x401008, 0.25), footMat = flatMat(0xffb030, 0.8);
  const marks = new Map(), rings = new Map(), arrows = new Map(), cones = new Map();
  const makeCone = w => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24, -Math.PI / 2 - w.cone, w.cone * 2).rotateX(-Math.PI / 2), flatMat(0xffe9a0, 0.16)); m.renderOrder = 2; return m; };
  const sweep = (map, keep) => { for (const [k, o] of map) if (!keep.has(k)) { o.removeFromParent(); map.delete(k); } };
  const get = (map, k, make) => { let o = map.get(k); if (!o) { map.set(k, o = make()); root.add(o); } return o; };
  const group = (...kids) => { const o = new THREE.Group(); o.add(...kids); return o; };
  const makeMark = () => { const m = new THREE.Mesh(markGeo, warnMat), e = new THREE.Mesh(markGeo, edgeMat); e.scale.set(1.5, 1.15, 1.5); m.add(e); return group(m, new THREE.Mesh(ringGeo, footMat)); };
  const makeArrow = () => { const f2 = new THREE.Mesh(fletchGeo, fletchMat); f2.rotation.z = Math.PI / 2; return group(new THREE.Mesh(shaftGeo, shaftMat), new THREE.Mesh(tipGeo, tipMat), new THREE.Mesh(fletchGeo, fletchMat), f2, new THREE.Mesh(trailGeo, trailMat)); };
  return {
    event() {},
    update(g, dt) {
      const S = g.sys; if (!S) return;
      const warn = new Set(S.fighters.filter(f => f.up && f.side === 'foe' && f.f?.st === 'windup'));
      sweep(marks, warn);
      for (const f of warn) {
        const o = get(marks, f, makeMark), [m, r] = o.children, u = Math.min(1, f.f.t / (f.f.dur || 0.6)), pop = u < 0.15 ? 1 + (0.15 - u) * 4 : 1;
        o.position.fromArray(f.pos);
        m.position.y = f.h * f.size + 0.5; m.scale.setScalar((1.1 + 0.5 * u) * pop); m.rotation.y += dt * 8;
        r.position.y = 0.06; r.scale.setScalar((f.r + 0.9) * (1.3 - 0.6 * u));
      }
      sweep(rings, new Set(S.hazards));
      for (const h of S.hazards) {
        const r = get(rings, h, () => group(new THREE.Mesh(ringGeo, ringMat), new THREE.Mesh(discGeo, discMat), new THREE.Mesh(discGeo, backMat)));
        r.position.set(h.pos[0], h.pos[1] + 0.08, h.pos[2]); r.children[0].scale.setScalar(h.r); r.children[1].scale.setScalar(Math.max(0.01, h.r * h.t / h.dur)); r.children[1].position.y = 0.01; r.children[2].scale.setScalar(h.r);
      }
      sweep(cones, new Set(S.watchers || []));
      for (const w of S.watchers || []) { const m = get(cones, w, () => makeCone(w)); m.position.set(w.a.pos[0], w.a.pos[1] + 0.12, w.a.pos[2]); m.rotation.y = w.a.yaw; m.scale.setScalar(w.range); m.material.color.setRGB(1, 0.85 - w.alarm * 0.6, 0.55 - w.alarm * 0.45); m.material.opacity = 0.14 + w.alarm * 0.2; }
      sweep(arrows, new Set(S.shots));
      for (const s of S.shots) { const m = get(arrows, s, makeArrow); m.position.fromArray(s.pos); m.lookAt(s.pos[0] + s.vel[0], s.pos[1] + s.vel[1], s.pos[2] + s.vel[2]); }
    },
    clear() { for (const m of [marks, rings, arrows, cones]) sweep(m, new Set()); },
  };
}
