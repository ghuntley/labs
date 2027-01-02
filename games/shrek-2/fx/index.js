// Effects, cosmetic physics and shared models. PLACEHOLDER: the fx owner replaces it.
import * as THREE from '../vendor/three.module.min.js';
import { MODELS } from '../core/ids.js';

const hue = n => (/fire|explo|lava|ember|torch|candle/.test(n) ? 0xff8030 : /magic|sparkle|wand|transform|conjure|fairy|glitter|spell|dispel|reflect/.test(n) ? 0xd890ff : /splash|water|rain|ripple|wave|tear/.test(n) ? 0x90c8ff : /heart|petal|rose/.test(n) ? 0xff6090 : /stink|potion|leaves/.test(n) ? 0x80d040 : /coin|star|pickup/.test(n) ? 0xffd040 : 0xd8d0c0);
const SIZES = { onion_carriage: [2.6, 3, 3.4], royal_carriage: [2.2, 2.8, 4], fairy_carriage: [2.2, 2.6, 4.5], coach: [2, 2.6, 3.6], limo_coach: [2, 2.4, 8], prison_wagon: [2.2, 2.8, 4], cart: [1.6, 1.2, 2.4], catapult: [3, 4, 5], cauldron: [1.6, 1.2, 1.6], table: [2, 0.9, 1], chair: [0.5, 1, 0.5], throne: [1, 2, 0.9], oak: [1.2, 10, 1.2], pine: [1, 12, 1], palm: [0.5, 10, 0.5], willow: [1.2, 9, 1.2], dead_tree: [1, 8, 1], palace_far: [120, 80, 60], castle_far: [80, 70, 60], farfaraway_sign: [80, 14, 2] };

export async function createFx(R) {
  const N = 3000, pos = new Float32Array(N * 3).fill(-1e5), col = new Float32Array(N * 3), P = Array.from({ length: N }, () => ({ life: 0, v: [0, 0, 0] }));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; R.scene.add(pts);
  let i = 0; const c = new THREE.Color(), ems = new Set();
  const burst = (p, color, n, sp = 3, life = 0.8, spread = 0.1) => { c.set(color); for (let k = 0; k < n; k++) { i = (i + 1) % N; const q = P[i]; q.life = life * (0.5 + Math.random() * 0.5); for (let a = 0; a < 3; a++) { pos[i * 3 + a] = p[a] + (Math.random() - 0.5) * spread; q.v[a] = (Math.random() - 0.5) * sp * (a === 1 ? 1.5 : 1) + (a === 1 ? sp * 0.3 : 0); } c.toArray(col, i * 3); } };
  const at = o => (o.onActor && o.actor ? o.actor.chest : o.pos || [0, 1, 0]);
  return {
    async preload(names) {},
    setWorld(world, def) {},
    // o: { pos, actor, fig, dir, normal, to, surface, scale, color, dur, radius, count, size }
    spawn(name, o = {}) { const s = o.scale || 1, color = o.color || hue(name); if (o.to) for (let k = 0; k <= 12; k++) burst(at(o).map((v, a) => v + (o.to[a] - v) * (k / 12)), color, 3, 0.5, 0.4); else burst(at(o), color, Math.round(24 * Math.min(3, s)), 3 * s, o.dur ? Math.min(o.dur, 2) : 0.8, 0.3 * s); if (/explo|fire|magic|transform|flash|firework/.test(name)) R.flash(at(o), color, 20, 0.4); },
    // o: { pos, actor (follow), offset, size, scale, color, rate }
    emit(name, o = {}) { const e = { name, o: { ...o }, object: new THREE.Object3D(), set(p) { Object.assign(e.o, p); }, stop() { ems.delete(e); } }; ems.add(e); return e; },
    // Break an object into physical pieces. restore(obj) puts it back.
    shatter(obj, o = {}) { obj.visible = false; }, restore(obj) { obj.visible = true; },
    // Simulated rope between two points -> { set(a, b), remove() }
    rope(o) { return { set() {}, remove() {} }; },
    // Simulated cloth (flags, curtains, capes) -> { object, remove() }
    cloth(o) { return { object: new THREE.Group(), remove() {} }; },
    // Loose rigid bodies for smashing and knocking about -> { add(obj, o), push(pos, radius, force), clear() }
    physics: { add(obj, o) { return { obj }; }, push() {}, clear() {} },
    // A big soap bubble -> { object, pop(), remove() }
    bubble(o = {}) { const m = new THREE.Mesh(new THREE.SphereGeometry(o.radius || 1.2, 24, 16), new THREE.MeshStandardMaterial({ color: 0xc0e0ff, transparent: true, opacity: 0.25, roughness: 0 })); return { object: m, pop() { m.visible = false; }, remove() { m.removeFromParent(); } }; },
    hasModel: id => MODELS.includes(id),
    // Shared model, origin at base centre, facing +Z. Optional obj.userData.update(dt, data, prop).
    async model(id, p = {}) {
      const s = p.size3 || p.size || SIZES[id] || [0.8, 1, 0.8], g = new THREE.Group(), tree = /oak|pine|palm|willow|dead_tree/.test(id);
      const m = new THREE.Mesh(id === 'onion_carriage' ? new THREE.SphereGeometry(1.5, 16, 12) : new THREE.BoxGeometry(...s), R.material(tree ? 'bark' : /far|sign/.test(id) ? 'stone_castle' : 'wood_light', id === 'onion_carriage' ? { tint: '#d8b060' } : id === 'fairy_carriage' ? { tint: '#f0a0c0' } : {}));
      m.position.y = s[1] / 2; m.castShadow = m.receiveShadow = true; g.add(m);
      if (tree && id !== 'dead_tree') { const f = new THREE.Mesh(new THREE.SphereGeometry(id === 'palm' ? 2 : 3.5, 10, 8), R.material('foliage')); f.position.y = s[1] * 0.85; f.castShadow = true; g.add(f); }
      return g;
    },
    update(dt, rdt, camera) {
      for (const e of ems) { if (Math.random() > dt * 20) continue; const o = e.o; let p = o.actor ? o.actor.pos : o.pos || [camera.position.x, camera.position.y, camera.position.z]; if (o.offset) p = p.map((v, a) => v + o.offset[a]); const weather = /rain|snow|blizzard|confetti|leaves|petals/.test(e.name); burst(weather ? [p[0], p[1] + 6, p[2]] : p, o.color || hue(e.name), weather ? 12 : 2, weather ? 1 : 0.8, 1.2, weather ? 16 : (Array.isArray(o.size) ? o.size[0] : o.size) || 0.6); }
      for (let k = 0; k < N; k++) { const q = P[k]; if (q.life <= 0) continue; q.life -= dt; if (q.life <= 0) { pos[k * 3 + 1] = -1e5; continue; } q.v[1] -= 2 * dt; for (let a = 0; a < 3; a++) pos[k * 3 + a] += q.v[a] * dt; }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
    clear() { ems.clear(); for (let k = 0; k < N; k++) { P[k].life = 0; pos[k * 3 + 1] = -1e5; } },
    trim() {},
  };
}
