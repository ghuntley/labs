// Vehicles, creatures, items, shared models, effects and loose physics. See README.md.
import * as THREE from '../../vendor/three.js';
import { VEHICLES, CREATURES, ITEMS, MODELS } from '../core/catalog.js';
import { Mats } from './mats.js';
import { Store } from './store.js';
import { Vehicles } from './vehicles.js';
import { Creatures } from './creatures.js';
import { Models } from './models.js';
import { ITEM_DATA } from './itemdata.js';
import { Effects } from './fx.js';
import { Physics } from './physics.js';
import { shatter } from './shatter.js';


export async function createProps(R) {
  const mats = new Mats(R), store = new Store(R, mats); store.track(mats.ready);
  const veh = new Vehicles(R, store, mats), cre = new Creatures(R, store, mats), mod = new Models(R, store, mats);
  const fx = new Effects(R), phys = new Physics(R);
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
      if (ITEMS.includes(id)) { // a hand item stood in the world
        const root = new THREE.Group(), it = mod.item(id); it.position.y = -ITEM_DATA[id][3]; root.add(it);
        return { root, update() {}, dispose() { it.userData.dispose(); root.removeFromParent(); } };
      }
      if (CREATURES[id]) {
        const a = { creature: id, pose: thing.state || 'idle', pos: thing.pos, speed: 0, seed: 1 }, fig = cre.create(a);
        return { root: fig.root, update(dt, t) { a.pose = t?.state || 'idle'; a.speed = t?.speed || 0; fig.update(dt, a, {}); }, dispose: () => fig.dispose() };
      }
      return mod.create(thing);
    },
    // A held item, origin at the grip.
    item(id) { return ITEMS.includes(id) ? mod.item(id) : null; },
    // A creature, driven like a person. Same shape as a people figure.
    creature(actor) { return cre.create(actor); },
    // ---- effects
    setPlace(def, g) { mod.g = g; fx.setPlace(def, g); phys.setPlace(def, g); },
    // o: { pos, dir, scale, color }
    burst(name, o = {}) { fx.burst(name, o); },
    // o: { pos, scale, color, dir, radius, follow, off }. Returns { set(o), stop() }.
    loop(name, o = {}) { return fx.loop(name, o); },
    // Loose rigid bodies for debris and knockable clutter. Returns a handle { obj, push(v, at), spin(w), remove() }.
    debris(obj, o = {}) {
      if (o.breakAt && !o.onBreak) o = { ...o, onBreak: h => shatter(fx, phys, h.obj, { vel: h.vel.clone().multiplyScalar(0.5), stuff: o.stuff }) };
      return phys.add(obj, o);
    },
    // o: { vel, at, force, stuff, color, pieces, life }. Returns handles of the larger pieces.
    shatter(obj, o = {}) { return shatter(fx, phys, obj, o); },
    decal(kind, pos, normal, o = {}) { return R.decal?.(kind, pos, normal, o); },
    update(dt, camera, g) { camera ||= R.camera; veh.frame(camera, g, dt); mod.frame(dt, g); phys.update(dt); fx.update(dt, camera, g); },
    clear() { fx.clear(); phys.clear(); },
    trim() { store.trim(); },
    fx, physics: phys,
  };
}
