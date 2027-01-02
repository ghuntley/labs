// Effects and cosmetic physics. PLACEHOLDER: the fx owner replaces this.
import * as THREE from '../vendor/three.module.min.js';

const hue = n => (/fire|ember|explo|lava|torch|candle|hearth|campfire|spark/.test(n) ? 0xff8a30 : /magic|transform|fairy|sparkle|glint|twinkle|gold/.test(n) ? 0xffe080 : /splash|ripple|drop|water|rain|bubble|tear/.test(n) ? 0xa8d0ff : /leaf|leaves|stink/.test(n) ? 0x80b040 : /mud/.test(n) ? 0x5a3c20 : /heart|petal/.test(n) ? 0xff80a0 : 0xd8d0c0);

export async function createFx(R) {
  const root = new THREE.Group(); root.name = 'fx'; R.scene.add(root);
  const live = [], geo = new THREE.IcosahedronGeometry(0.5, 1);
  const blob = (name, pos, s, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: o.color ?? hue(name), transparent: true, opacity: 0.7, depthWrite: false })); m.position.fromArray(pos); m.scale.setScalar(s); root.add(m); return m; };
  const handle = obj => { root.add(obj); return { object: obj, set() {}, remove() { obj.removeFromParent(); } }; };
  const F = {
    root, world: null,
    async preload(names) {},
    setWorld(world, def) { F.world = world; },
    // One shot. o: { pos, dir, to, normal, scale, color, surface, actor, figure }
    spawn(name, o = {}) { if (!o.pos) return; const s = (o.scale || 1) * (/explo|shockwave|burst|roar/.test(name) ? 1.6 : 0.4); live.push({ m: blob(name, o.pos, s, o), t: 0, dur: 0.45, s }); },
    // Lasting. o: { pos, dir, to, size, scale, color, rate }. Returns { object, set(o), stop() }.
    emit(name, o = {}) { const m = blob(name, o.pos || [0, 0, 0], 0.3 * (o.scale || 1), o); if (/motes|fireflies|mist|fog|leaves|rain|sunbeams|pollen/.test(name)) m.visible = false; return { object: m, set(p) { if (p.pos) m.position.fromArray(p.pos); }, stop() { m.removeFromParent(); m.material.dispose(); } }; },
    // Break into physical pieces. o: { dir, force, surface, point }
    shatter(obj, o = {}) { obj.visible = false; },
    restore(obj) { obj.visible = true; },
    // Cosmetic rigid body. o: { vel, spin, mass, bounce, life }
    body(obj, o = {}) { return { object: obj, vel: o.vel || [0, 0, 0], push() {}, remove() {} }; },
    // o: { from, to, kind: 'rope'|'chain'|'vine', sag, width }
    rope(o = {}) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x6a5030 })); l.frustumCulled = false; const h = handle(l); h.set = (a, b) => g.setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]); if (o.from && o.to) h.set(o.from, o.to); return h; },
    // o: { kind: 'flag'|'banner'|'curtain'|'cape'|'sail'|'sheet', w, h, pos, yaw, color, material, pin }
    cloth(o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 1, o.h || 1.5), o.material || new THREE.MeshStandardMaterial({ color: o.color ?? 0x9a2020, side: THREE.DoubleSide, roughness: 0.9 })); if (o.pos) m.position.fromArray(o.pos); m.rotation.y = o.yaw || 0; return handle(m); },
    // Rope bridge. o: { from, to, width, sag } -> { object, heightAt(u), sway(amount), burn(u), drop(), remove() }
    bridge(o = {}) { const a = new THREE.Vector3(...o.from), b = new THREE.Vector3(...o.to), m = new THREE.Mesh(new THREE.BoxGeometry(o.width || 2, 0.1, a.distanceTo(b)), new THREE.MeshStandardMaterial({ color: 0x7a5a3a })); m.position.lerpVectors(a, b, 0.5); m.lookAt(b); return { ...handle(m), heightAt: u => a.y + (b.y - a.y) * u, sway() {}, burn() {}, drop() {} }; },
    // o: { y, area | disc }
    lava(o = {}) { const geo = o.disc ? new THREE.CircleGeometry(o.disc[2], 48) : new THREE.PlaneGeometry(o.area[2] - o.area[0], o.area[3] - o.area[1]); const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x401000, emissive: 0xff4a10, emissiveIntensity: 2 })); m.position.set(o.disc ? o.disc[0] : (o.area[0] + o.area[2]) / 2, o.y || 0, o.disc ? o.disc[1] : (o.area[1] + o.area[3]) / 2); return handle(m); },
    decal(kind, pos, normal, o = {}) {},
    update(dt, rdt, camera) { for (let i = live.length - 1; i >= 0; i--) { const p = live[i], u = (p.t += dt) / p.dur; if (u >= 1) { p.m.removeFromParent(); p.m.material.dispose(); live.splice(i, 1); } else { p.m.scale.setScalar(p.s * (0.5 + u)); p.m.material.opacity = 0.7 * (1 - u); } } },
    // Remove transient effects between scenes. Lasting handles made by a set view survive until removed.
    clear() { for (const p of live) { p.m.removeFromParent(); p.m.material.dispose(); } live.length = 0; },
    clearSet() { F.clear(); root.clear(); },
    trim() {},
  };
  return F;
}
