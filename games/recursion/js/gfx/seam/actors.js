// The one place the game creates and drives people.
import * as THREE from '../three.js';
import { person, preload, lightPerson, dropPerson, receiver } from '../people.js';
import { loadBody, LIB } from '../actors.js';
import { instance } from '../models.js';
import { T } from '../../../core/tuning.js';

// Where idle motion takes its starting points from.
export const seedActors = rand => { LIB.rand = rand; };
// Loads the bodies behind a list of looks from core/cast.js.
export const loadActors = looks => preload(looks);
// Loads crowd bodies by name.
export const loadBodies = bodies => Promise.all([...new Set(bodies)].map(loadBody));

// look: a key of core/cast.js. extra: { body, dye, dyeK, h, holo } where holo is the colour of a ghost.
export const createActor = async (look, extra) => new Actor(await person(look, extra));

class Actor {
  constructor(f) { this.f = f; this.id = f.id; this.root = f.root; this.ghost = !!f.look.holo; this.voice = null; this.keyed = false; }
  // Has been posed at least once.
  get posed() { return this.f.init; }
  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; }

  // s: { x, y, z, yaw, speed, st: 'move'|'use', pose, floor, clip, clipT, talk, mouth: {open, wide},
  //      voice: { id, t } (the voiced line and seconds into it), look, lookP, phone, sneak, hands }
  // dt 0 settles the pose where it stands.
  update(dt, s) {
    this.voice = s.voice || null;
    if (s.phone) receiver(this.f);
    this.f.update(dt, s);
  }
  // World position of the head. `settle` brings it up to date after an update.
  head(out = new THREE.Vector3(), settle = false) { if (settle) this.root.updateMatrixWorld(true); return this.f.bone('head').getWorldPosition(out); }
  // Light falling on the body, linear rgb.
  light(c) { lightPerson(this.f, c); }
  // Direction toward the main light, its length the weight. Eases there over dt; dt null jumps.
  aim(dir, dt) { const k = this.f.u.uKey.value; if (!this.keyed || dt === null) { k.copy(dir); this.keyed = true; } else k.lerp(dir, 1 - Math.exp(-6 * dt)); }
  // 0 gone .. 1 solid.
  opacity(a) { this.f.u.uAlpha.value = a; }
  // Holds the mouth open for a still portrait.
  mouth(o) { this.f.u.uFace.value.set(o * T.jawOpenRad * 1.3, 0, o * 0.5, o * 0.4); }
  // An umbrella over a passer-by.
  umbrella() { const u = instance('brolly', { shadow: false }); u.position.set(0.15, 1.15, 0.1); this.root.add(u); this.f.gear.push(u); }
  dispose() { dropPerson(this.f); }
}
