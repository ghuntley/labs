// People and drones who walk the halls.
import * as THREE from './three.js';
import { Person, loadPeople, loadSkin } from './people.js';
import { CAST, RIVALS } from './cast.js';
import { mesh } from './models.js';
import { blob } from './decals.js';
import { halo } from './fx.js';
import { T } from '../tuning.js';

const DRONES = { flere: ['drone', 0xc5e05a, 0.8], flereTrue: ['disc', 0xc5e05a, 1.5], ship: ['remote', 0x9fc4ff, 0.9] };
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
let ready = null;
export const loadCast = () => (ready ||= loadPeople().then(() => Promise.all(['dark', 'pale', 'old', 'tan', 'pale2'].map(loadSkin))).then(() => true, e => { console.warn('cast unavailable', e); return false; }));

export function lookFor(who, i = 0) { return CAST[who] ? who : RIVALS[i % RIVALS.length]; }

export class Actor {
  constructor(who, { lo = false, tint, i = 0 } = {}) {
    this.who = who; this.root = new THREE.Group(); this.pos = this.root.position; this.yaw = 0; this.vel = new THREE.Vector3(); this.goal = null; this.t = Math.random() * 10; this.idle = 'idle'; this.speed = 2.2;
    const d = DRONES[who];
    if (d) {
      this.drone = mesh(d[0], { tint: d[1] }); this.drone.scale.setScalar(d[2]); this.drone.position.y = 1.75; this.root.add(this.drone); this.height = 1.9;
      this.aura = halo(d[1], 0.6, 0.2); this.drone.add(this.aura);
    } else {
      const look = { ...CAST[lookFor(who, i)] };
      if (tint && (!CAST[who] || who.startsWith('rival'))) look.c1 = '#' + new THREE.Color(tint).multiplyScalar(0.45).getHexString();
      this.p = new Person(look, { lo, shadow: !lo }); this.root.add(this.p.root, blob(0.55)); this.height = this.p.height;
      this.idle = ['idle', 'behind', 'clasp', 'ponder', 'idle2'][Math.floor(Math.random() * 5)];
      this.p.play(this.idle, 0);
    }
  }
  place(x, y, z, yaw = this.yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.root.rotation.y = yaw; this.goal = null; this.vel.set(0, 0, 0); return this; }
  faceTo(x, z, now) { this.want = Math.atan2(x - this.pos.x, z - this.pos.z); if (now) { this.yaw = this.want; this.root.rotation.y = this.yaw; } }
  go(x, z, speed = 2.2) { this.goal = { x, z }; this.speed = speed; }
  pose(clip) { this.idle = clip; this.still = true; this.acting = null; this.p?.play(clip, 0.3, true); }
  unpose(clip = 'idle') { this.still = false; this.rest(clip); }
  act(clip, hold = 0) { if (!this.p) return; this.p.play(clip, 0.25, true); this.acting = clip; this.hold = Math.abs(hold); this.timed = hold < 0; }
  rest(clip) { this.idle = clip; this.acting = null; this.p?.play(clip, 0.4); }
  talk(on, level) { this.talking = on; if (this.p) { this.p.talking = on; this.p.level = on ? level ?? null : null; } }
  look(v) { if (this.p) this.p.lookAt = v; }

  update(dt, ground) {
    this.t += dt;
    if (this.goal) {
      const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { this.goal = null; this.vel.set(0, 0, 0); }
      else { const s = Math.min(this.speed, d * 3 + 0.4); this.vel.set((dx / d) * s, 0, (dz / d) * s); this.pos.addScaledVector(this.vel, dt); this.want = Math.atan2(dx, dz); }
    }
    if (ground) { const y = ground(this.pos.x, this.pos.z); this.pos.y += (y - this.pos.y) * (1 - Math.exp(-T.stepEasePerS * dt)); }
    if (this.want !== undefined) this.yaw += angDiff(this.yaw, this.want) * (1 - Math.exp(-(this.manual ? T.turnEasePerS : 5) * dt));
    this.root.rotation.y = this.yaw;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (this.drone) {
      this.drone.position.y = 1.75 + Math.sin(this.t * 1.6) * 0.06; this.drone.rotation.z = Math.sin(this.t * 1.1) * 0.05; this.drone.rotation.x = Math.min(0.3, sp * 0.06);
      const k = this.talking ? 1 + Math.sin(this.t * 18) * 0.5 + 0.6 : 0.6;
      this.drone.material.userData.u.uEmit.value = 0.8 + k; this.aura.material.uniforms.uA.value = 0.1 + k * 0.16;
      return;
    }
    const p = this.p;
    if (sp > 0.4) { this.acting = null; p.play(sp > 4.6 ? 'run' : 'walk', 0.2); p.speed = sp > 4.6 ? sp / 5.5 : Math.max(0.6, sp / 1.7); }
    else {
      p.speed = 1;
      if (this.acting) { this.hold -= dt; if (this.hold <= 0 && (p.done || this.timed)) this.acting = null; }
      if (!this.acting) p.play(this.talking && !this.still ? this.talkClip || 'talk' : this.idle, 0.35);
    }
    if (this.root.visible) p.update(dt);
  }
  dispose() { this.p?.dispose(); if (this.drone) { this.drone.material.dispose(); this.aura.material.dispose(); } this.root.removeFromParent(); }
}
