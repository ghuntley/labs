// The raft Resolution on the Cylindrical Sea. Local frame on the water; long
// crossings are compressed, and the view maps them back onto the real sea.
import { Mode, yawTo, fwd } from './base.js';
import { T } from '../tuning.js';
import { W, frame } from '../world.js';
import { clamp, damp, approach, wrap, lerp, smooth } from '../util.js';

// Real position on the sea for a point in the compressed play space.
export const COURSES = {
  trial: { a: 0.02, z: 19560, k: 1, start: [0, -30, -Math.PI / 2], gates: { a: [260, -60], b: [20, -30] } },
  cross: { a: 0.01, z: 19600, k: 3.4, start: [0, 0, 0], gates: { dock: [60, -980] }, via: [[-40, -250], [50, -500], [-20, -750]] },
  wave: { a: 0.3, z: 26000, k: 2, start: [0, 0, -Math.PI / 2], gates: { sound1: [150, -20], sound2: [330, 40], ride: [420, 40] } },
  flee: { a: 0.2, z: 22500, k: 3.2, start: [0, 0, Math.PI], gates: { star: [0, 90], sharks: [10, 220], home: [-40, 900] }, via: [[30, 450], [-30, 680]] },
};

export class Sail extends Mode {
  constructor(g) {
    super(g);
    const C = this.C = COURSES[this.kind];
    this.seq = true;
    const [x, z, yaw] = C.start;
    Object.assign(this.p, { x, z, yaw, v: 0, roll: 0, heave: 0 });
    this.thr = 0; this.turn = 0; this.via = (C.via || []).map(([x, z]) => ({ x, z, got: false }));
    for (const t of g.tasks) { const q = C.gates[t.id]; t.x = q[0]; t.y = 2; t.z = q[1]; }
    this.d0 = Math.hypot(g.tasks.at(-1).x - x, g.tasks.at(-1).z - z) || 1;
    this.wave = this.kind === 'wave' ? 1400 : 0; this.hit = 0; this.t = 0;
    this.star = { x: -3, y: -8, z: -30, on: 0 };
    this.place();
  }
  get pad() { return { act: this.near ? (this.near.id.startsWith('sound') ? 'Sound' : 'Act') : null, run: 'Full power', move: true }; }
  get hint() { return { trial: 'Steer out along the cliff and back.', cross: 'Cross to New York. Passing the buoys earns bonus points.', wave: 'Head for deep water and take soundings. Meet the wave bow on.', flee: 'Watch astern, then run for the northern shore.' }[this.kind]; }
  // Frame on the real sea beneath the raft.
  place() {
    const C = this.C, p = this.p;
    this.F = frame(C.a - p.x * C.k / W.seaR, W.seaR, clamp(C.z - p.z * C.k, W.sea0 + 25, W.sea1 - 25));
    this.depth = this.kind === 'wave' ? lerp(4, 40, smooth((p.x - 140) / 200)) : 30;
  }
  progress() { const e = this.g.tasks.at(-1); return this.kind === 'trial' ? this.g.tasks.filter(t => t.done).length / 2 : clamp(1 - Math.hypot(e.x - this.p.x, e.z - this.p.z) / this.d0, 0, 1); }
  idle(dt) { this.drive(dt, { mx: 0, my: 0 }); }
  save() { return { p: [this.p.x, this.p.z, this.p.yaw].map(v => Math.round(v * 100) / 100) }; }
  restore(s) {
    if (!Array.isArray(s.p) || s.p.length !== 3 || !s.p.every(Number.isFinite)) return;
    [this.p.x, this.p.z, this.p.yaw] = s.p;
    if (this.kind === 'wave') this.wave = Math.max(this.wave, this.p.x + 700);
    const e = this.g.tasks.at(-1), d = q => Math.hypot(e.x - q.x, e.z - q.z);
    for (const b of this.via) if (d(b) > d(this.p)) b.got = true;
    this.place();
  }
  drive(dt, inp) {
    const p = this.p, boost = inp.run || this.g.boost > 0;
    this.thr = damp(this.thr, inp.my, 3, dt); this.turn = damp(this.turn, inp.mx, 4, dt);
    const max = T.raftMaxMs * (boost ? 1.35 : 1) * (this.kind === 'trial' ? 0.8 : 1) * (this.kind === 'cross' ? this.g.pace : 1);
    p.v = approach(p.v, this.thr * (this.thr < 0 ? max * 0.3 : max), T.raftAccel * (boost ? 1.5 : 1) * dt);
    p.yaw = wrap(p.yaw - this.turn * T.raftTurnRadS * (0.5 + 0.5 * clamp(Math.abs(p.v) / 10, 0, 1)) * dt);
    const f = fwd(p.yaw); p.x += f[0] * p.v * dt; p.z += f[2] * p.v * dt;
    if (this.kind === 'trial' || this.kind === 'cross') { const lim = this.kind === 'trial' ? 15 : 10; if (p.z > lim) { p.z = lim; p.v *= 0.9; } }
    this.t += dt; this.hit = Math.max(0, this.hit - dt * 0.5);
    p.roll = damp(p.roll, -this.turn * 0.08 * clamp(p.v / 20, 0, 1) + Math.sin(this.t * 1.3) * 0.015 + Math.sin(this.t * 5) * this.hit * 0.2, 4, dt);
    p.heave = Math.sin(this.t * 1.1) * 0.06 + Math.sin(this.t * 3) * this.hit * 0.8;
    if (this.kind === 'flee') { this.star.on = Math.min(1, this.star.on + dt * 0.35); this.star.y = lerp(-8, 0, smooth(this.star.on)); this.lookBack = !this.g.task('sharks').done; }
    this.place();
    this.meters = [{ id: 'v', label: 'Speed', v: Math.abs(p.v) / (T.raftMaxMs * 1.35), text: `${Math.round(Math.abs(p.v) / T.raftMaxMs * T.raftShownKmh)} km/h` }];
    if (this.kind === 'wave') this.meters.push({ id: 'd', label: 'Depth', v: this.depth / 40, text: this.depth > 30 ? '30+ m' : `${Math.round(this.depth)} m`, warn: this.depth < T.waveHitDepthM });
  }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next;
    this.drive(dt, this.kind === 'flee' && (t?.id === 'star' || t?.id === 'sharks') ? { mx: 0, my: 0 } : inp);
    for (const b of this.via) if (!b.got && Math.hypot(b.x - p.x, b.z - p.z) < 22) { b.got = true; g.stats.perfect++; g.add(T.ptsPerfect, 'On course'); g.emit('gate'); }
    if (!t) return;
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    this.near = null; this.prompt = '';
    if (this.kind === 'wave') {
      if (t.id === 'ride') {
        // the wave closes in along -x
        this.wave = Math.min(this.wave, p.x + 700) - T.waveSpeedMs * dt;
        const f = fwd(p.yaw), bow = f[0];
        this.warn = bow > 0.8 ? 'Bow on. Hold her steady.' : 'Turn bow on to the wave!';
        t.x = this.wave; t.z = p.z;
        if (this.wave <= p.x) {
          if (this.depth < T.waveHitDepthM) { g.fail('Caught in the shallows. The wave broke over the baffle.'); return; }
          if (bow < 0.6 / g.ease) { g.fail('Taken beam on. Meet the wave bow first.'); return; }
          this.hit = 1; this.warn = ''; g.complete(t, { perfect: bow > 0.93 });
        }
        return;
      }
      this.wave = Math.max(p.x + 700, this.wave - 6 * dt);
      if (d < 45) { this.near = t; this.prompt = t.label; if (g.takeBuf()) g.complete(t); }
      return;
    }
    if (t.id === 'star' || t.id === 'sharks') {
      // look back at the thing astern
      t.x = this.star.x; t.z = this.star.z; t.y = 2;
      this.lookBack = true;
      if (g.playT > 2.5 && (t.id === 'star' || (this.sharkT = (this.sharkT || 0) + dt) > 2)) { this.near = t; this.prompt = t.label; if (g.takeBuf()) { g.complete(t); if (t.id === 'sharks') this.lookBack = false; } }
      return;
    }
    this.lookBack = false;
    if (d < 28) g.complete(t);
  }
  bot() {
    const t = this.g.next, p = this.p; if (!t) return {};
    if (this.near) return { actP: true };
    if (t.id === 'star' || t.id === 'sharks') return {};
    let tx = t.x, tz = t.z;
    if (t.id === 'ride') { tx = p.x + 100; tz = p.z; }
    else { const b = this.via.find(b => !b.got && Math.hypot(b.x - t.x, b.z - t.z) < Math.hypot(p.x - t.x, p.z - t.z)); if (b) { tx = b.x; tz = b.z; } }
    const e = wrap(yawTo(tx - p.x, tz - p.z) - p.yaw);
    return { mx: clamp(-e * 2.5, -1, 1), my: t.id === 'ride' ? 0.2 : Math.abs(e) > 1.5 ? 0.4 : 1, run: true };
  }
}
