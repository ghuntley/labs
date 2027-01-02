// Vehicles, creatures, items, shared models, effects and loose physics. PLACEHOLDER.
import * as THREE from '../../vendor/three.js';
import { VEHICLES, CREATURES, ITEMS, MODELS } from '../core/catalog.js';

const PAINT = { classic: 0xc8ccd0, cruiser: 0x18181c, suv: 0x101012, van: 0xe8e8e8, taxi: 0xe0b020, luxury: 0x202830 };
const box = (s, c, y = s[1] / 2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };

export async function createProps(R) {
  const live = [];
  const puffGeo = new THREE.SphereGeometry(0.15, 8, 6);
  return {
    async load(ids = []) {},
    has: id => !!(VEHICLES[id] || CREATURES[id] || ITEMS.includes(id) || MODELS.includes(id) || id === 'snapshot'),
    // A vehicle or model for a Thing. Returns { root, update(dt, thing), dispose() } or null if unknown.
    // The caller sets root.position and rotation.
    create(thing) {
      const id = thing.model; if (!this.has(id)) return null;
      const root = new THREE.Group(), [w, h, l] = thing.size;
      if (VEHICLES[id]) { root.add(box([w, h * 0.55, l], PAINT[id] ?? 0x707880, h * 0.4)); const cab = box([w * 0.85, h * 0.4, l * 0.45], 0x303840, h * 0.8); cab.visible = id !== 'classic'; root.add(cab); }
      else root.add(box(thing.size, id === 'snapshot' ? 0xffffff : 0x8a7058));
      return { root, update(dt, t) {}, dispose() { root.removeFromParent(); } };
    },
    // A held item, origin at the grip.
    item(id) { if (!ITEMS.includes(id)) return null; const g = new THREE.Group(); g.add(box([0.06, 0.14, 0.06], 0xb0a080, 0)); return g; },
    // A creature, driven like a person. Same shape as a people figure.
    creature(actor) {
      const s = CREATURES[actor.creature].size, root = new THREE.Group();
      root.add(box(s, { tiger: 0xd8782a, chicken: 0xf0ece0, baby: 0xa8c8e8 }[actor.creature]));
      return { root, height: s[1], socket: () => root, update(dt, a, ctx) {}, reset() {}, dispose() { root.removeFromParent(); } };
    },
    // ---- effects
    setPlace(def, g) {},
    burst(name, o = {}) {
      if (!o.pos) return; const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: o.color ?? 0xffe0a0, transparent: true }));
      m.position.set(o.pos[0], o.pos[1] + 0.5, o.pos[2]); R.scene.add(m); live.push({ m, t: 0 });
    },
    loop(name, o = {}) { return { set(o) {}, stop() {} }; },
    // Loose rigid bodies for debris and knockable clutter. Returns a handle { obj, push(v), remove() }.
    debris(obj, o = {}) { return { obj, push() {}, remove() { obj.removeFromParent(); } }; },
    shatter(obj, o = {}) { obj.visible = false; },
    decal(kind, pos, normal, o = {}) {},
    update(dt, camera) { for (let i = live.length - 1; i >= 0; i--) { const p = live[i]; p.t += dt; p.m.scale.setScalar(1 + p.t * 4); p.m.material.opacity = 1 - p.t * 2; if (p.t > 0.5) { p.m.removeFromParent(); p.m.material.dispose(); live.splice(i, 1); } } },
    clear() { for (const p of live.splice(0)) p.m.removeFromParent(); },
    trim() {},
  };
}
