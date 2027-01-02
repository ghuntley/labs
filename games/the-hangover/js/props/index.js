// Vehicles, creatures, items, shared models, effects and loose physics. See README.md.
import * as THREE from '../../vendor/three.js';
import { VEHICLES, CREATURES, ITEMS, MODELS } from '../core/catalog.js';
import { Mats } from './mats.js';
import { Store } from './store.js';
import { Vehicles } from './vehicles.js';
import { Creatures } from './creatures.js';
import { Models } from './models.js';

const box = (s, c, y = s[1] / 2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };

export async function createProps(R) {
  const mats = new Mats(R), store = new Store(R, mats); store.track(mats.ready);
  const veh = new Vehicles(R, store, mats), cre = new Creatures(R, store, mats), mod = new Models(R, store, mats);
  const live = [];
  const puffGeo = new THREE.SphereGeometry(0.15, 8, 6);
  return {
    // Preload vehicles, creatures, items and models so that they appear at once.
    // Hand items always come along, since stories hand them out freely.
    async load(ids = []) { await Promise.all([mats.ready, mod.load('phone'), ...ids.map(i => String(i).split(':')[0]).map(i => (VEHICLES[i] ? veh.load(i) : CREATURES[i] ? cre.load(i) : mod.load(i)))]); },
    has: id => !!(VEHICLES[id] || CREATURES[id] || ITEMS.includes(id) || MODELS.includes(id) || id === 'snapshot'),
    // A vehicle or model for a Thing. Returns { root, update(dt, thing), dispose() } or null if unknown.
    // The caller sets root.position and rotation.
    create(thing) {
      const id = thing.model; if (!this.has(id)) return null;
      if (VEHICLES[id]) return veh.create(thing);
      const root = new THREE.Group();
      root.add(box(thing.size || [0.5, 0.5, 0.5], id === 'snapshot' ? 0xffffff : 0x8a7058));
      return { root, update(dt, t) {}, dispose() { root.removeFromParent(); } };
    },
    // A held item, origin at the grip.
    item(id) { return ITEMS.includes(id) ? mod.item(id) : null; },
    // A creature, driven like a person. Same shape as a people figure.
    creature(actor) { return cre.create(actor); },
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
    decal(kind, pos, normal, o = {}) { return R.decal?.(kind, pos, normal, o); },
    update(dt, camera) { veh.frame(camera || R.camera); for (let i = live.length - 1; i >= 0; i--) { const p = live[i]; p.t += dt; p.m.scale.setScalar(1 + p.t * 4); p.m.material.opacity = 1 - p.t * 2; if (p.t > 0.5) { p.m.removeFromParent(); p.m.material.dispose(); live.splice(i, 1); } } },
    clear() { for (const p of live.splice(0)) p.m.removeFromParent(); },
    trim() { store.trim(); },
  };
}
