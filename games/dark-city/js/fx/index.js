// Effects and loose physics. Placeholder.
export async function createFx(R) {
  const { THREE } = R, live = [];
  const none = { set() {}, stop() {}, remove() {}, obj: null };
  return {
    async preload() {},
    burst(name, o = {}) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3 * (o.scale || 1), 10, 8), new THREE.MeshBasicMaterial({ color: o.color || 0x99ccff, transparent: true, opacity: 0.6, wireframe: true }));
      m.position.set(...(o.pos || [0, 0, 0])); R.scene.add(m); live.push({ m, t: 0 });
    },
    emit() { return none; },
    beam() { return none; },
    aura() { return none; },
    debris() {},
    shatter() {},
    water(o = {}) {
      const [w, d] = o.size || [10, 10];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1a20, roughness: 0.1, metalness: 0.5 }));
      m.position.set(...(o.pos || [0, 0, 0])); (o.parent || R.world).add(m);
      return { obj: m, set(p) { if (p.level !== undefined) m.position.y = p.level; }, ripple() {}, remove() { m.removeFromParent(); } };
    },
    weather() {},
    setGround() {},
    update(dt) { for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; e.t += dt; e.m.scale.setScalar(1 + e.t * 4); e.m.material.opacity = 0.6 * (1 - e.t * 2); if (e.t > 0.5) { e.m.removeFromParent(); live.splice(i, 1); } } },
    clear() { for (const e of live) e.m.removeFromParent(); live.length = 0; },
    dispose() {},
  };
}
