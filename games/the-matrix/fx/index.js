// Effects and cosmetic physics. PLACEHOLDER implementation of the contract; the fx owner replaces it.
import * as THREE from '../vendor/three.module.min.js';

export async function createFx(R) {
  const group = new THREE.Group(); R.scene.add(group);
  const live = [], geo = new THREE.SphereGeometry(0.5, 8, 6), bgeo = new THREE.SphereGeometry(0.03, 6, 4), bmat = new THREE.MeshBasicMaterial({ color: 0xffdd88 });
  const COL = { blood: 0x880000, explosion: 0xff7722, muzzle: 0xffcc66, sparks: 0xffbb55, code_burst: 0x33ff66, emp: 0x88bbff, glitch: 0x44ff88 };
  const bullets = new Map();
  const F = {
    group, world: null,
    async preload(names) {},
    setWorld(world, def) { F.world = world; },
    // One-shot. o: {pos, dir, normal, to, surface, scale, color, actor, figure, size}
    spawn(name, o = {}) {
      if (!o.pos) return;
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: o.color ?? COL[name] ?? 0xaaaaaa, transparent: true, opacity: 0.8, depthWrite: false }));
      m.position.fromArray(o.pos); const s = (o.scale || 1) * (/explosion|emp|shockwave/.test(name) ? 4 : 0.25); group.add(m); live.push({ m, t: 0, dur: 0.35, s });
    },
    // Persistent. Returns {set(o), stop(), object}.
    emit(name, o = {}) { const g = new THREE.Object3D(); if (o.pos) g.position.fromArray(o.pos); group.add(g); return { object: g, set(p) { if (p.pos) g.position.fromArray(p.pos); }, stop() { g.removeFromParent(); } }; },
    // Mirror simulated projectiles: [{pos, vel, from, t, frozen, hostile}]
    bullets(list) {
      const seen = new Set(list);
      for (const [b, m] of bullets) if (!seen.has(b)) { m.removeFromParent(); bullets.delete(b); }
      for (const b of list) { let m = bullets.get(b); if (!m) { m = new THREE.Mesh(bgeo, bmat); group.add(m); bullets.set(b, m); } m.position.fromArray(b.pos); }
    },
    // Break an object into physical pieces. o: {dir, point, force, surface}
    shatter(obj, o = {}) { obj.visible = false; const p = obj.getWorldPosition(new THREE.Vector3()); F.spawn('debris', { pos: [p.x, p.y + 0.5, p.z], scale: 3 }); },
    // Cosmetic rigid bodies, ropes and cloth for set pieces.
    body(obj, o = {}) { return { obj, vel: o.vel || [0, 0, 0], remove() {} }; },
    rope(o = {}) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x222222 })); l.frustumCulled = false; group.add(l); return { object: l, set(a, b) { g.setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]); }, remove() { l.removeFromParent(); } }; },
    cloth(o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 1, o.h || 1), o.material || new THREE.MeshStandardMaterial({ side: 2 })); if (o.pos) m.position.fromArray(o.pos); group.add(m); return { object: m, remove() { m.removeFromParent(); } }; },
    decal(kind, pos, normal, o = {}) {},
    // Full-screen or set-wide helpers.
    codeRain(o = {}) { return { object: new THREE.Group(), material: new THREE.MeshBasicMaterial({ color: 0x22ff66 }), set() {}, dispose() {} }; },
    update(dt, rdt, cam) { for (let i = live.length - 1; i >= 0; i--) { const p = live[i]; p.t += dt; const u = p.t / p.dur; if (u >= 1) { p.m.removeFromParent(); p.m.material.dispose(); live.splice(i, 1); continue; } p.m.scale.setScalar(p.s * (0.5 + u)); p.m.material.opacity = 0.8 * (1 - u); } },
    clear() { for (const p of live) p.m.removeFromParent(); live.length = 0; F.bullets([]); },
    dispose() { F.clear(); group.removeFromParent(); },
  };
  return F;
}
