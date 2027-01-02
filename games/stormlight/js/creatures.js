// Creatures. Sculpted, skinned ones (beasts.js) load when first met; until then, and on the lowest tier,
// the light rigid-part models stand in.
import * as THREE from './three.js';
import { lib, model, cached } from './models.js';
import { BEASTS, Beast, beastNow, beastsOn, beastsReady, loadBeast } from './beasts.js';

export const creaturesReady = beastsReady;
/** Loads every creature up front, so that captures never catch one half way. */
export const preloadCreatures = () => Promise.all(BEASTS.map(loadBeast));

export class Creature {
  constructor(name, scale = 1, tint) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.body.scale.setScalar(scale); this.root.add(this.body); this.name = name; this.t = Math.random() * 10; this.atk = 0; this.walk = 0; this.die = 0;
    const M = model(name); this.height = (M.min[1] + M.size[1]) * scale; this.biped = name === 'thunderclast'; this.parts = [];
    const now = beastNow(name);
    if (now) { this.wear(now, scale, tint); this.ready = Promise.resolve(); return; }
    this.ready = beastsOn() && BEASTS.includes(name) ? loadBeast(name).then(B => { if (B && !this.gone) this.wear(B, scale, tint); }) : Promise.resolve();
    const rig = lib.P.rigs[name], t = tint ? Object.assign(new THREE.Color(tint), { all: true }) : null;
    this.parts = rig.map((r, i) => {
      const g = new THREE.Group(), par = r.p >= 0 ? rig[r.p].o : [0, 0, 0]; g.position.set(r.o[0] - par[0], r.o[1] - par[1], r.o[2] - par[2]);
      const m = cached(name, ':' + i + (tint || ''), (v, M) => M.part[v] === i, t).clone(); m.position.set(-r.o[0], -r.o[1], -r.o[2]); m.traverse(o => { o.matrixAutoUpdate = true; }); g.add(m);
      return { g, r, home: g.position.clone() };
    });
    this.parts.forEach(p => (p.r.p >= 0 ? this.parts[p.r.p].g : this.body).add(p.g));
  }
  wear(B, scale, tint) { this.body.clear(); this.parts = []; this.beast = new Beast(B, scale, tint); this.root.add(this.beast.group); this.beast.update(0, this.t, 0, 0, false, this.root); }
  reset() { this.beast?.rig.reset(); }
  update(dt, speed, windup, dead) {
    this.t += dt;
    if (this.beast) { this.beast.update(dt, this.t, speed, windup, dead, this.root); return; }
    this.walk = damp1(this.walk, Math.min(speed / 3, 1.2), 6, dt); this.ph = (this.ph || 0) + dt * (this.biped ? 3 : 7) * (0.4 + this.walk);
    this.atk = damp1(this.atk, windup, windup > this.atk ? 5 : 18, dt); if (dead) this.die = Math.min(1, this.die + dt * 1.5);
    const T = this.t, A = this.atk, W = this.walk;
    for (const { g, r, home } of this.parts) {
      const i = r.i || 0, side = i % 2 ? 1 : -1, ph = this.ph + (this.biped ? i * Math.PI : (i % 2) * Math.PI + Math.floor(i / 2) * 1.9);
      g.rotation.set(0, 0, 0);
      switch (r.role) {
        case 'body': g.position.y = home.y + Math.sin(T * 1.5) * 0.03 * home.y + Math.abs(Math.sin(this.ph)) * 0.04 * home.y * W - this.die * home.y * 0.6; g.rotation.x = -A * 0.12 + this.die * 0.2; g.rotation.z = this.die * (this.biped ? 0.2 : 0.25); break;
        case 'chest': g.rotation.x = 0.15 - A * 0.35 + Math.sin(T) * 0.03 + this.die * 0.9; g.rotation.y = Math.sin(this.ph) * 0.12 * W; break;
        case 'head': g.rotation.x = Math.sin(T * 1.3) * 0.05 - A * 0.3; g.rotation.y = Math.sin(T * 0.7) * 0.15; break;
        case 'tail': g.rotation.y = Math.sin(T * 1.6 - i * 0.7) * 0.12; g.rotation.x = -A * 0.08; break;
        case 'leg': if (this.biped || home.y < 2.2 && Math.abs(home.x) < 1) { g.rotation.x = Math.sin(ph) * 0.5 * W; } else { g.rotation.y = Math.sin(ph) * 0.3 * W; g.rotation.z = side * Math.max(0, Math.cos(ph)) * 0.25 * W - side * this.die * 0.3; } break;
        case 'shin': g.rotation.x = this.biped || Math.abs(home.x) < 1 ? Math.max(0, -Math.cos(ph)) * 0.6 * W : 0; break;
        case 'arm': if (this.biped) { g.rotation.x = -Math.sin(ph) * 0.4 * W - A * 2.2; g.rotation.z = side * 0.1; } else { g.rotation.x = -A * 0.7 + Math.sin(T * 2 + i) * 0.06; g.rotation.y = side * A * 0.4; } break;
        case 'claw': g.rotation.x = this.biped ? -0.3 - A * 0.5 : A * 0.5 + Math.sin(T * 2.3 + i) * 0.08; break;
        case 'tendril': g.rotation.y = Math.sin(T * 1.2 + i * 1.7) * 0.35; g.rotation.z = Math.sin(T * 1.7 + i) * 0.2 + A * 0.3; g.rotation.x = Math.cos(T * 1.4 + i * 2) * 0.2; break;
        case 'wing': g.rotation.z = side * Math.sin(T * 28) * 0.7; break;
      }
    }
  }
  dispose() { this.gone = true; this.beast?.dispose(); this.root.removeFromParent(); }
}
const damp1 = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
