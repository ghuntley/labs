// What travels between seats, and how a remote seat replays it.
// Mirrors services/realtime/hands-on.mjs.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T } from './tuning.js';
import { ARENA } from './drone.js';
import { TABLE_Y } from './layout.js';

export const ACTS = [null, 'pad', 'mug', 'ball', 'drawer', 'lamp', 'wave', 'cheer'];
export const GRADES = [null, 'good', 'perfect', 'miss'];
export const F = { lamp: 1, drawer: 2, slow: 4, down: 8 };
const MAX = 1_000_000;
const AXES = ['lx', 'ly', 'rx', 'ry', 'lt', 'rt'];
const q = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v) || 0));
const bump = n => Math.min(MAX, n + 1);

/** Accumulates the local actor's doings into a snapshot. */
export class Encoder {
  constructor() { this.n = 0; this.k = 0; this.v = 0; this.p = 0; this.w = 0; this.btn = 0; this.grade = 0; this.act = 0; }
  onEvent(e, actor) {
    switch (e.type) {
      case 'start':
        this.n = bump(this.n); this.act = Math.max(0, ACTS.indexOf(e.obj));
        // for toggles, announce where they will end up
        if (e.obj === 'drawer') this.btn = actor.drawerOpen ? 0 : 1;
        if (e.obj === 'lamp') this.btn = actor.lampOn ? 0 : 1;
        break;
      case 'sipStart': case 'windup': this.k = bump(this.k); break;
      case 'button': this.k = bump(this.k); this.btn = e.id & 3; break;
      case 'verdict': this.v = bump(this.v); this.grade = Math.max(0, GRADES.indexOf(e.grade)); break;
    }
  }
  credit(n) { this.p = Math.min(MAX, this.p + n); }
  encode(a, { score = 0, goals = 0, slow = false, tone = 0 } = {}) {
    const cur = a.task ? Math.max(0, ACTS.indexOf(a.current)) : 0;
    const down = cur >= 1 && cur <= 3 && (a.release || a.phase === 'lower' || a.phase === 'drop');
    const f = (a.lampOn ? F.lamp : 0) | (a.drawerOpen ? F.drawer : 0) | (slow ? F.slow : 0) | (down ? F.down : 0);
    const d = a.drone.pos;
    return {
      a: cur, n: this.n, k: this.k, v: this.v, b: this.btn | (this.grade << 2), f, c: q(a.coffee, 0, 4),
      i: AXES.map((k, j) => q(a.pad[k] * 9, j < 4 ? -9 : 0, 9)),
      d: [q((d.x - ARENA.x) * 100, -100, 100), q((d.y - TABLE_Y) * 100, -100, 100), q((d.z - ARENA.z) * 100, -100, 100)],
      s: q(score, 0, T.maxScore), g: q(goals, 0, 9), p: this.p, w: this.w, t: q(tone, 0, 3),
    };
  }
}

const holdable = act => act === 'pad' || act === 'mug' || act === 'ball';

/** Replays snapshots on a local Actor. */
export class Puppet {
  constructor(actor) {
    this.a = actor; actor.isRemote = true;
    actor.drone.remote = { pos: actor.drone.home.clone() };
    this.s = null; this.todo = 0; this.verdicts = []; this.want = null; this.slow = false;
  }
  receive(s) {
    const a = this.a, prev = this.s; this.s = s;
    this.slow = !!(s.f & F.slow);
    a.drone.remote.pos.set(ARENA.x + s.d[0] / 100, TABLE_Y + s.d[1] / 100, ARENA.z + s.d[2] / 100);
    AXES.forEach((k, j) => { a.input[k] = s.i[j] / 9; });
    const act = ACTS[s.a];
    if (!prev) { // baseline: never replay old actions
      a.setTable({ lamp: !!(s.f & F.lamp), drawer: !!(s.f & F.drawer), coffee: s.c });
      a.drone.pos.copy(a.drone.remote.pos);
      if (holdable(act) && !(s.f & F.down)) { this.want = { act, btn: s.b & 3 }; this.catchUp = 2.2; }
      return;
    }
    if (s.n > prev.n && act) { this.want = { act, btn: s.b & 3 }; this.todo = 0; this.verdicts = []; a.verdict = null; }
    if (s.k > prev.k) this.todo = Math.min(2, this.todo + (s.k - prev.k));
    if (s.v > prev.v) { this.verdicts.push(GRADES[s.b >> 2] || 'good'); if (this.verdicts.length > 2) this.verdicts.shift(); }
  }
  update(dt) {
    const a = this.a, s = this.s;
    if (!s) return a.update(dt);
    const act = ACTS[s.a];
    if (this.want) {
      if (!a.task) {
        const w = this.want; this.want = null;
        if (w.act === 'drawer' && a.drawerOpen === !!w.btn) a.setTable({ drawer: !w.btn });
        if (w.act === 'lamp' && a.lampOn === !!w.btn) a.setTable({ lamp: !w.btn });
        if (w.act === 'mug') a.coffee = Math.min(T.sipsPerMug, Math.max(1, s.c));
        a.use(w.act);
      } else if (a.holding) a.putDown();
    } else if (a.holding && !this.todo && (act !== a.holding || (s.f & F.down))) {
      if (!(a.holding === 'ball' && a.phase === 'toss')) a.putDown();
    } else if (!a.task) {
      this.todo = 0; this.verdicts = []; a.verdict = null;
      const lamp = !!(s.f & F.lamp), drawer = !!(s.f & F.drawer);
      if (lamp !== a.lampOn || drawer !== a.drawerOpen) a.setTable({ lamp, drawer });
      a.coffee = s.c;
    }
    if (!this.want && this.todo && a.holding) {
      if (a.holding === 'pad' && a.ready) { if (a.press(s.b & 3)) this.todo--; }
      else if (a.holding === 'mug' && a.ready) { if (a.coffee < 1) a.coffee = 1; a.primary(); this.todo--; }
      else if (a.holding === 'ball' && (a.ready || (a.phase === 'toss' && a.ballState === 'held' && a.tossT > 0))) { a.primary(); this.todo--; }
    }
    if (a.holding === 'ball' && a.phase === 'toss' && !a.verdict && !a.locked && this.verdicts.length) a.verdict = this.verdicts.shift();
    // run a little fast when behind, and at the owner's pace in slow motion
    let steps = 1;
    if (this.catchUp > 0) { this.catchUp -= dt * 8; steps = 8; }
    else if (this.slow) { this.acc = (this.acc || 0) + T.slowMoScale; if (this.acc < 1) return; this.acc -= 1; }
    else if (this.want || this.todo || (a.holding && !a.ready && a.phase !== 'toss' && a.phase !== 'sip')) { this.acc = (this.acc || 0) + 0.5; if (this.acc >= 1) { this.acc -= 1; steps = 2; } }
    for (let i = 0; i < steps; i++) a.update(dt);
  }
}

// ---------------------------------------------------------------- shared table
/** Canonical table position (cm) -> this viewer's seat space. */
export function starToSeat(star, chair, out = new THREE.Vector3()) {
  const ang = (-chair * Math.PI * 2) / 3, c = Math.cos(ang), s = Math.sin(ang), x = star.x / 100, z = star.z / 100;
  return out.set(ARENA.x + x * c + z * s, TABLE_Y + star.y / 100, ARENA.z - x * s + z * c);
}

/** Offline stand-in for the hub's shared reducer. */
export class LocalTable {
  constructor(rand = Math.random) {
    this.rand = rand; this.glow = 0; this.rounds = 0; this.left = 0; this.next = T.starEverySec * 0.6;
    this.star = { n: 0, live: false, x: 0, y: 30, z: 0, by: 0 };
  }
  credit(n) {
    if (this.left > 0 || n <= 0) return;
    this.glow = Math.min(T.glowGoal, this.glow + n);
    if (this.glow >= T.glowGoal) { this.rounds++; this.left = T.glowSec; }
  }
  claim(by) {
    if (!this.star.live) return false;
    this.star = { ...this.star, live: false, by }; this.next = T.starEverySec; this.credit(4);
    return true;
  }
  spawn() {
    const ang = this.rand() * Math.PI * 2, r = 8 + this.rand() * 16;
    this.star = { n: this.star.n + 1, live: true, x: Math.round(Math.sin(ang) * r), y: Math.round(18 + this.rand() * 22), z: Math.round(Math.cos(ang) * r), by: 0 };
    this.next = 30;
  }
  update(dt) {
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.glow = 0; } }
    this.next -= dt;
    if (this.next <= 0) {
      if (this.star.live) { this.star = { ...this.star, live: false, by: 0 }; this.next = T.starEverySec / 2; } else this.spawn();
    }
  }
}
