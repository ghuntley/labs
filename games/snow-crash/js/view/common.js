// Shared pieces for on-foot views: crowds, other players, camera helpers.
import * as THREE from '../gfx/three.js';
import { disposeTree } from '../gfx/kit.js';
import { person, who, arm, Hound, hasActor } from '../world/cast.js';
import { NEON } from '../gfx/scenery.js';
import { clamp, damp, dampAngle, wrap, rng } from '../../core/util.js';

export const bodyOf = (id, set) => who(id, set).body;
export const peerBody = g => (g.pov === 'yt' ? 'kourier' : 'clint');

export class FootView {
  constructor(V, g, S) {
    this.V = V; this.g = g; this.S = S; this.fx = V.fx; this.t = 0;
    this.root = new THREE.Group(); S.group.add(this.root);
    this.actors = []; this.peerV = new Map(); this.snap = true; this.R = rng(g.seed + 7);
    this.crowd = S.crowd.map((c, i) => {
      const a = this.add({ id: c.body, body: c.body, names: [], o: {} }, { seed: i * 1.37, shadow: V.R.q.detail > 0 && i < 12, idle: c.clip });
      a.root.position.set(c.x, c.y || 0, c.z); a.root.rotation.y = c.a; a.c = c; a.hx = c.x; a.hz = c.z; a.skip = i;
      if (c.wander && i % 2) { a.walk = 1.3 + (i % 3) * 0.2; a.dir = i % 4 === 1 ? 1 : -1; a.root.rotation.y = a.dir > 0 ? 0 : Math.PI; }
      return a;
    });
    // soft fill that follows the action in dark places
    this.fill = { x: 0, y: 3, z: 0, c: new THREE.Color(0xffe8d8), r: 9, k: 1, p: S.night ? 10 : 0 };
  }
  add(id, o) { const a = person(id, this.g.set, o); this.root.add(a.root); this.actors.push(a); return a; }
  hero(id = this.g.pov, o) { return arm(this.add(id, o)); }

  updateCrowd(dt) {
    const cam = this.V.camPos, f = this.V.R.focus, far = this.V.R.q.detail ? 70 : 45;
    this.frame = (this.frame || 0) + 1;
    for (const a of this.crowd) {
      const p = a.root.position, d = Math.hypot(p.x - cam.x, p.z - cam.z);
      a.root.visible = d < far && d > 0.9;
      if (a.walk) {
        p.z += a.dir * a.walk * dt; a.speed = a.walk;
        if (Math.abs(p.z - a.hz) > 14 || (this.g.L && Math.abs(p.z) > this.g.L.hl - 1)) { a.dir *= -1; p.z += a.dir * 0.2; }
        a.root.rotation.y = dampAngle(a.root.rotation.y, a.dir > 0 ? 0 : Math.PI, 4, dt);
      }
      if (!a.root.visible) continue;
      a.acc += dt;
      const every = d < 15 ? 1 : d < 35 ? 2 : 4;
      if ((this.frame + a.skip) % every === 0 || this.snap) { a.update(Math.min(a.acc, 0.4)); a.acc = 0; }
    }
    if (this.fill.p) { this.fill.x = lerpN(cam.x, f.x, 0.6) + 1; this.fill.z = lerpN(cam.z, f.z, 0.6); this.fill.y = Math.max(this.fill.lift || 2.6, f.y + 2.6); this.V.lights.push(this.fill); }
  }

  updatePeers(dt) {
    const g = this.g;
    for (const [id, v] of this.peerV) if (!g.peers.has(id)) { v.dispose ? v.dispose() : v.root.removeFromParent(); this.peerV.delete(id); }
    for (const [id, p] of g.peers) {
      let v = this.peerV.get(id);
      if (!v) {
        const c = new THREE.Color(NEON[(p.slot ?? 0) % NEON.length]);
        if (g.hound) v = new Hound(1.2); else if (!hasActor(peerBody(g))) continue; else { v = person(peerBody(g), g.set, { tint: [0.6 + c.r * 0.6, 0.6 + c.g * 0.6, 0.6 + c.b * 0.6] }); }
        v.col = c; this.root.add(v.root); this.peerV.set(id, v);
      }
      const [x, , z, a, sp] = p.p; p.obj = v.root;
      v.root.position.set(x, 0, z); v.root.rotation.y = dampAngle(v.root.rotation.y, a, 12, dt);
      if (g.hound) v.update(dt, sp); else { v.speed = sp; if (p.act && p.act !== v.lastAct) v.play(g.mode === 'duel' ? 'cutA' : 'jab', { dur: 0.4 }); v.lastAct = p.act; v.update(dt); }
      this.fx.decal(x, 0, z, 0.6, v.col, { a: 0.8 });
    }
  }

  // Soft shadows where feet meet the floor.
  contacts(C) {
    if (this.S.car || this.g.set === 'liferaft') return;
    const one = a => {
      const r = a.root; if (!r.visible || !r.parent || a.o?.ghost) return;
      const p = r.position;
      if (a instanceof Hound) C.add(p.x, 0, p.z, 0.3, 0.8, r.rotation.y, 0.45, 0.6);
      else if (a.ghost < 0.5) C.add(p.x, p.y, p.z, 0.2, 0.2, 0, 0.5, 0.65);
    };
    for (const a of this.actors) one(a);
    for (const a of this.peerV.values()) one(a);
    if (this.dog) one(this.dog);
    if (this.cargo) one(this.cargo);
  }

  // Keep the camera inside rooms.
  clampCam(p, m = 0.35) {
    const b = this.S.indoors; if (!b) return p;
    p.x = clamp(p.x, -b[0] + m, b[0] - m); p.z = clamp(p.z, -b[1] + m, b[1] - m); p.y = Math.min(p.y, b[2] - 0.3);
    return p;
  }
  dispose() { for (const a of this.actors) a.dispose(); for (const v of this.peerV.values()) v.dispose?.(); disposeTree(this.root); }
}
const lerpN = (a, b, t) => a + (b - a) * t;

// Signed speed along facing, so backing up plays the walk in reverse.
export function gait(a, vx, vz, face) {
  const v = Math.hypot(vx, vz); if (v < 0.05) { a.speed = 0; return; }
  const along = (vx * Math.sin(face) + vz * Math.cos(face)) / v;
  a.speed = along < -0.3 ? -v : v;
}
export function place(a, o, dt, k = 18, snap) {
  a.root.position.x = o.x; a.root.position.z = o.z;
  a.root.rotation.y = snap ? o.a : dampAngle(a.root.rotation.y, o.a, k, dt);
}
export { clamp, damp, dampAngle, wrap };

// The recorded line sounding in a simulation: { id: 'chapter.beat.line', who, t } or null.
export function spokenLine(g) {
  const N = g.narr, l = N?.cur;
  if (!l || !N.speaking || l.i === undefined) return null;
  // Capture may delay a line or borrow one from another scene.
  const t = (g.voiceT ?? N.t) - (N.lead || 0);
  return t < 0 ? null : { id: l.id || `${g.ch}.${g.bi}.${l.i}`, who: l.who, t };
}
