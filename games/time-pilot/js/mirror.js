// Client view of the hub's squadron world. Same surface as World, so Game
// flies against either. Hits are predicted here and confirmed by the hub.
import { T, wrapAngle, ease, clamp } from './tuning.js';
import { PHASES, EVENTS, BOSS_ID, stepShot } from './world.js';
import { eraOf, specOf, SHOTS, KIND } from './eras.js';
import { OP, packOp, MAX_AMT } from './squad.js';

function decode(w) {
  const { ax, ay } = w;
  const en = new Map(), sh = new Map(), ch = new Map();
  for (let i = 0; i < w.e.length; i += 7) {
    const f = w.e[i + 6];
    en.set(w.e[i], { id: w.e[i], k: w.e[i + 1], x: w.e[i + 2] + ax, y: w.e[i + 3] + ay, a: w.e[i + 4] / 100, hp: w.e[i + 5],
      wind: f & 1 ? 0.2 : 0, flee: !!(f & 2), face: f & 4 ? -1 : 1, squad: f & 8 ? 1 : 0 });
  }
  for (let i = 0; i < w.s.length; i += 6)
    sh.set(w.s[i], { id: w.s[i], k: w.s[i + 1], x: w.s[i + 2] + ax, y: w.s[i + 3] + ay, vx: w.s[i + 4], vy: w.s[i + 5] });
  for (let i = 0; i < w.c.length; i += 4) ch.set(w.c[i], { id: w.c[i], x: w.c[i + 1] + ax, y: w.c[i + 2] + ay, owner: w.c[i + 3] });
  const b = w.b ? { id: BOSS_ID, x: w.b[0] + ax, y: w.b[1] + ay, face: w.b[2], a: w.b[2] > 0 ? 0 : Math.PI, hp: w.b[3], max: w.b[4],
    wind: w.b[5] & 1 ? 0.4 : 0, enraged: !!(w.b[5] & 2), atk: w.b[6], vx: w.b[7], vy: w.b[8] } : null;
  return { t: w.t, raw: w, en, sh, ch, b };
}

export class Mirror {
  constructor(w, me) {
    this.mirror = true;
    this.coop = true;
    this.me = me;
    this.g = w.g;
    this.pilots = new Map();
    this.enemies = []; this.shots = []; this.chutes = [];
    this.eMap = new Map(); this.sMap = new Map(); this.cMap = new Map();
    this.boss = null;
    this.anchor = { x: w.ax, y: w.ay };
    this.events = [];
    this.evSeq = w.n;
    this.buf = [];
    this.ops = []; // { seq?, type, id, amt }
    this.predicted = [];
    this.local = [];
    this.clock = w.t - T.interpDelayMs;
    this.time = 0;
    this.push(w);
    this.step(0);
  }

  push(w) {
    for (const [id, coat, score, saves, st] of w.crew) {
      let p = this.pilots.get(id);
      if (!p) this.pilots.set(id, (p = { id, x: w.ax, y: w.ay, a: 0, vx: 0, vy: 0 }));
      Object.assign(p, { coat, score, saves, alive: st === 1, out: st === 2 });
    }
    for (const id of this.pilots.keys()) if (!w.crew.some(c => c[0] === id)) this.pilots.delete(id);
    const last = this.buf[this.buf.length - 1];
    if (last && w.t < last.t) return;
    const snap = decode(w);
    if (last && w.t === last.t) this.buf[this.buf.length - 1] = snap; else this.buf.push(snap);
    if (this.buf.length > 8) this.buf.shift();
    // Discrete state applies at once.
    const stageChanged = this.stage !== undefined && this.stage !== w.st;
    this.stage = w.st; this.phase = PHASES[w.ph]; this.kills = w.k; this.quota = w.q;
    const pt = w.pt / 100;
    if (this.phaseT === undefined || Math.abs(pt - this.phaseT) > 0.3 || this.shownPhase !== this.phase) this.phaseT = pt;
    this.shownPhase = this.phase;
    if (stageChanged) { this.buf = [snap]; this.clock = w.t - T.interpDelayMs; }
    for (const v of w.v) {
      if (v[0] <= this.evSeq) continue;
      this.evSeq = v[0];
      const e = { n: v[0], type: EVENTS[v[1]], x: v[2] + w.ax, y: v[3] + w.ay, by: v[4], v: v[5], k: v[6] };
      if (e.type === 'kill' || e.type === 'pop') {
        const i = this.predicted.findIndex(q => q.type === e.type && Math.hypot(q.x - e.x, q.y - e.y) < 160);
        if (i >= 0) { this.predicted.splice(i, 1); e.quiet = true; }
      }
      this.events.push(e);
    }
    if (this.events.length > 64) this.events.splice(0, this.events.length - 64);
    // Remove confirmed-dead entities promptly rather than after the delay.
    this.latest = snap;
  }

  // ---- outgoing ops -------------------------------------------------------
  queue(type, id = 0, amt = 1) {
    if (type === OP.hit || type === OP.boss) {
      const o = this.ops.find(o => !o.seq && o.type === type && o.id === id && o.amt + amt <= MAX_AMT);
      if (o) { o.amt += amt; return o; }
    }
    if (this.ops.length > 60 && type !== OP.down && type !== OP.up) return null;
    const o = { type, id, amt, seq: 0 };
    this.ops.push(o);
    return o;
  }
  // Stamp and return the ops for the next packet.
  drain(n) {
    const out = [];
    for (const o of this.ops) {
      if (out.length >= T.maxOpsPerPacket) break;
      if (!o.seq) o.seq = ++n;
      out.push(packOp(o.type, o.id, o.amt));
    }
    return { n, o: out };
  }
  ack(n) {
    this.ops = this.ops.filter(o => !o.seq || o.seq > n);
  }
  owed(id) {
    let d = 0;
    for (const o of this.ops) if (o.type === OP.hit && o.id === id) d += o.amt;
    return d;
  }

  hit(by, id, dmg) {
    if (id === BOSS_ID) { this.queue(OP.boss, 0, dmg); return true; }
    const e = this.eMap.get(id);
    if (!e || e.hidden) return false;
    if (!this.queue(OP.hit, id, Math.min(dmg, MAX_AMT))) return false;
    if (e.hp - this.owed(id) <= 0) {
      e.hidden = true; e.hiddenAt = this.time;
      const spec = specOf(this.stage, e.k);
      const v = e.k === KIND.heavy ? T.ptsHeavy : e.k === KIND.rock ? T.ptsRock : spec.pts || T.ptsFighter;
      this.predict({ type: 'kill', x: e.x, y: e.y, by, v, k: e.k });
    }
    return true;
  }
  predict(e) {
    e.at = this.time; e.predicted = true;
    this.predicted.push(e);
    this.local.push(e);
  }
  popShot(by, id) {
    const s = this.sMap.get(id);
    if (!s || s.hidden) return false;
    s.hidden = true; s.hiddenAt = this.time;
    this.queue(OP.pop, id);
    this.predict({ type: 'pop', x: s.x, y: s.y, by, v: SHOTS[s.k].pts ?? T.ptsOrdnance, k: 10 + s.k });
    return true;
  }
  rescue(by, id) {
    const c = this.cMap.get(id);
    if (!c || c.hidden) return false;
    c.hidden = true; c.hiddenAt = this.time;
    this.queue(OP.rescue, id);
    return true;
  }
  down(by, out) { this.queue(OP.down, 0, out ? 2 : 1); }
  up() { this.queue(OP.up); }

  // ---- playback -----------------------------------------------------------
  step(dt) {
    this.time += dt;
    this.phaseT += dt;
    const latest = this.latest;
    this.clock += dt * 1000;
    const target = latest.t - T.interpDelayMs;
    const err = target - this.clock;
    if (Math.abs(err) > 500) this.clock = target; else this.clock += err * Math.min(1, dt * 2);
    let A = this.buf[0], B = latest;
    for (let i = this.buf.length - 1; i >= 0; i--) if (this.buf[i].t <= this.clock) { A = this.buf[i]; B = this.buf[i + 1] || A; break; }
    const span = (B.t - A.t) / 1000;
    const u = span > 0 ? clamp((this.clock - A.t) / 1000 / span, 0, 1) : 0;
    const ahead = span > 0 ? 0 : clamp((this.clock - A.t) / 1000, 0, 0.25);

    const k = dt ? ease(8, dt) : 1;
    const tx = A.raw.ax + (B.raw.ax - A.raw.ax) * u, ty = A.raw.ay + (B.raw.ay - A.raw.ay) * u;
    this.anchor.x += (tx - this.anchor.x) * k; this.anchor.y += (ty - this.anchor.y) * k;

    this.enemies = this.blend(this.eMap, A.en, B.en, latest.en, u, span, ahead, dt, (m, s) => {
      const spec = specOf(this.stage, s.k);
      m.r = spec.r; m.len = spec.len || 0; m.max = Math.max(spec.hp, s.hp);
    });
    this.shots = this.blend(this.sMap, A.sh, B.sh, latest.sh, u, span, ahead, dt, null, true);
    this.chutes = this.blend(this.cMap, A.ch, B.ch, latest.ch, u, span, 0, dt, m => { m.ph = m.id; });

    if (latest.b) {
      const a = A.b || latest.b, b = B.b || latest.b;
      if (!this.boss) {
        const def = eraOf(this.stage).boss;
        this.boss = { ...latest.b, r: def.r, len: def.len, t: 0 };
      }
      const keep = { flash: this.boss.flash, t: this.boss.t + dt, flip: this.boss.flip };
      Object.assign(this.boss, latest.b, keep);
      this.boss.x = a.x + (b.x - a.x) * u + a.vx * ahead;
      this.boss.y = a.y + (b.y - a.y) * u + a.vy * ahead;
    } else this.boss = null;
    if (this.predicted.length) this.predicted = this.predicted.filter(q => this.time - q.at < 1.5);
  }

  blend(map, A, B, L, u, span, ahead, dt, init, ballistic) {
    const out = [];
    for (const [id, a] of A) {
      const l = L.get(id);
      if (!l) continue; // already gone on the hub
      let m = map.get(id);
      if (!m) { m = { ...a, t: 0, vx: a.vx || 0, vy: a.vy || 0 }; init?.(m, a); map.set(id, m); }
      const b = B.get(id) || a;
      m.t += dt;
      if (ballistic) {
        m.vx = a.vx + (b.vx - a.vx) * u; m.vy = a.vy + (b.vy - a.vy) * u;
        if (ahead > 0) { m.x = a.x; m.y = a.y; const t = m.t; stepShot(m, ahead, null); m.t = t; }
        else { m.x = a.x + (b.x - a.x) * u; m.y = a.y + (b.y - a.y) * u; }
      } else {
        if (span > 0 && b !== a) { m.vx = (b.x - a.x) / span; m.vy = (b.y - a.y) / span; }
        m.x = a.x + (b.x - a.x) * u + m.vx * ahead;
        m.y = a.y + (b.y - a.y) * u + m.vy * ahead;
        if (a.a !== undefined) {
          m.a = a.a + wrapAngle(b.a - a.a) * u;
          m.hp = l.hp; m.wind = l.wind; m.flee = l.flee; m.face = b.face; m.squad = l.squad;
        }
      }
      // A prediction the hub never confirmed expires.
      if (m.hidden && m.hiddenAt !== undefined && this.time - m.hiddenAt > 1.2) { m.hidden = false; m.hiddenAt = undefined; }
      out.push(m);
    }
    for (const id of map.keys()) if (!L.has(id)) map.delete(id);
    return out;
  }
}
