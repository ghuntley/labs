// The playable tasks. Each owns its state, reads one input per step and reports through the game `g`.
// Input: { mx, my, act, actHeld, alt, altHeld, dash, run, pick, lane, dir:[x,y] pressed this step, aim:{x,y,z}|null }
import { T, FEEL } from './tuning.js';
import { clamp, damp, dampAngle, wrap, dist, approach, rng, lerp } from './util.js';
import { CLUES, SONGS } from './clues.js';

export class Task {
  constructor(g, d) {
    this.g = g; this.d = d; this.kind = d.k; this.t = 0; this.done = false; this.failed = null; this.cues = [...(d.cues || [])];
    this.R = rng(`${g.sceneKey}:${d.k}:${d.goal}`); this.walks = true; this.targets = []; this.focus = null; this.idle = 0;
    this.easy = (g.assist ? 1.35 : 1) * (FEEL.ease ? 1 + Math.min(0.3, (g.fails || 0) * 0.1) : 1);
    this.nerve = this.maxNerve = 0; this.mercy = 0; this.ctl = { act: 'Use', alt: 'Suspect' };
  }
  get progress() { return this.done ? 1 : 0; }
  get count() { return ''; }
  step(dt, I) {
    this.t += dt; this.idle += dt; this.mercy = Math.max(0, this.mercy - dt);
    if (this.stroll) I = this.approach(I);
    if (this.walks) this.g.walk(dt, I, this.speed?.(I));
    this.tick(dt, I);
    while (this.cues.length && this.progress >= this.cues[0].at) this.g.bark({ ...this.cues.shift(), cue: true });
  }
  tick() {}
  // A tap on something out of reach walks up to it and uses it; any steering cancels.
  approach(I) {
    const { o, route } = this.stroll, p = this.g.p;
    if (I.mx || I.my || o.off || !route.length) { this.stroll = null; return I; }
    if (dist(p, o) < (o.reach || T.reachM) * 0.8) { this.stroll = null; return { ...I, pick: o.id }; }
    while (route.length > 1 && dist(p, route[0]) < 0.3) route.shift();
    const q = route[0], d = dist(p, q);
    if (d < 0.1) { this.stroll = null; return { ...I, pick: o.id }; }
    if (!I.looked) this.g.face(o);
    return { ...I, wx: (q.x - p.x) / d, wz: (q.z - p.z) / d };
  }
  arm(n = T.nerve) { this.nerve = this.maxNerve = n + (this.g.assist ? 2 : 0); }
  hurt(why) {
    if (this.mercy > 0 || this.done || this.failed) return false;
    this.nerve--; this.mercy = T.mercyS; this.g.emit('hurt', { why });
    if (this.nerve <= 0) { if (this.g.assist) this.nerve = 1; else this.fail(why); }
    return true;
  }
  win(bonus = 0) { if (this.done) return; this.done = true; this.g.score(T.ptsTask + bonus); this.g.emit('taskDone', { kind: this.kind }); }
  fail(why) { if (!this.failed && !this.done) { this.failed = why; this.g.emit('fail', { why }); } }
  goalPoint() { return null; }
  prompt() { return this.focus ? this.focus.label : ''; }

  // Chooses the target the player means: the one tapped, else the one nearest the centre of view.
  choose(I, list, { reach = T.reachM, cone = T.aimConeRad, cycle = false } = {}) {
    const live = list.filter(o => !o.off);
    if (I.pick != null) { const o = live.find(o => o.id === I.pick); if (o && this.inReach(o, reach)) { this.focus = o; return o; } if (o) { if (FEEL.approach && this.walks && dist(this.g.p, o) < 14) this.stroll = { o, route: this.g.world.path(this.g.p.x, this.g.p.z, o.x, o.z) || [] }; else this.g.emit('far', { o }); } }
    if (cycle && I.dir && (I.dir[0] || I.dir[1]) && live.length) {
      const order = live.slice().sort((a, b) => this.bearing(b) - this.bearing(a));
      let i = order.indexOf(this.focus); i = (i + (I.dir[0] || I.dir[1]) + order.length) % order.length;
      this.focus = order[i]; this.held = true; this.g.emit('focus', { o: this.focus }); this.g.face(this.focus); return null;
    }
    if (this.held && this.focus && !this.focus.off && !I.looked) return I.act ? this.focus : null;
    this.held = false;
    let best = null, bs = 1e9; const p = this.g.p;
    for (const o of live) {
      if (!this.inReach(o, reach)) continue;
      const a = this.g.angleTo(o), d = dist(p, o), lim = (o.cone || cone) + Math.min(0.5, 0.5 / Math.max(d, 0.5));
      if (a > lim) continue;
      const s = a + d * 0.03; if (s < bs) { bs = s; best = o; }
    }
    this.focus = best;
    return I.act ? best : null;
  }
  bearing(o) { return wrap(Math.atan2(o.x - this.g.p.x, o.z - this.g.p.z) - this.g.p.yaw); }
  inReach(o, reach) { return dist(this.g.p, o) <= (o.reach || reach) + T.reachSlackM; }
}

// ------------------------------------------------------------------ go
class Go extends Task {
  constructor(g, d) { super(g, d); this.to = g.world.mark(d.at); this.d0 = Math.max(1, dist(g.p, this.to)); this.ctl = { alt: 'Suspect' }; }
  get progress() { return this.done ? 1 : clamp(1 - dist(this.g.p, this.to) / this.d0, 0, 0.99); }
  goalPoint() { return this.to; }
  tick() { if (dist(this.g.p, this.to) < T.arriveM) this.win(); }
}

// ------------------------------------------------------------------ find
class Find extends Task {
  constructor(g, d) {
    super(g, d);
    this.targets = d.items.map((it, i) => {
      const m = g.world.mark(it.at), far = d.look || it.watch;
      return { id: i, key: it.at, label: it.label, it, x: m.x, y: it.watch ? m.y + (m.y < 0.5 ? 1.5 : 0) : m.y, z: m.z, yaw: m.yaw, reach: far ? (d.look ? 1e9 : T.watchNearM) : T.reachM, cone: d.look ? T.lookConeRad : it.watch ? 0.16 : 0, seen: !d.sense, hold: 0 };
    });
    this.ctl = d.look ? { act: 'Look' } : { act: d.take ? 'Take' : 'Inspect', alt: 'Suspect' };
    if (d.sense) g.hint('Hold Suspect to see what others miss.');
  }
  get n() { return this.targets.filter(o => o.off).length; }
  get progress() { return this.n / this.targets.length; }
  get count() { return this.targets.length > 1 ? `${this.n}/${this.targets.length}` : ''; }
  goalPoint() { if (this.d.sense && this.idle < T.hintAfterS) return null; let b = null; for (const o of this.targets) if (!o.off && (!b || dist(this.g.p, o) < dist(this.g.p, b))) b = o; return b; }
  tick(dt, I) {
    const g = this.g;
    for (const o of this.targets) if (!o.seen && !o.off && (g.suspect > 0.5 || this.idle > T.hintAfterS * 1.6) && (o.it.watch ? g.angleTo(o) < 0.9 || g.suspect > 0.5 : dist(g.p, o) < 16)) { o.seen = true; g.emit('reveal', { o }); }
    const live = this.targets.filter(o => o.seen);
    if (this.d.look) {
      this.choose({ ...I, act: false }, live);
      const o = (I.pick != null && live.find(o => o.id === I.pick && !o.off)) || this.focus;
      for (const q of live) if (q !== o) q.hold = Math.max(0, q.hold - dt);
      if (o) { o.hold += dt * (I.actHeld ? 2 : 1); if (o.hold >= T.lookHoldS || I.pick != null) this.take(o); }
      return;
    }
    const o = this.choose(I, live);
    if (o) this.take(o); else if (I.act) g.emit('nope');
  }
  take(o) {
    o.off = true; this.focus = null; this.idle = 0;
    this.g.score(T.ptsItem); if (this.d.take) this.g.flags.add('took:' + o.key); this.g.emit('take', { o, take: this.d.take });
    this.g.say(o.it.say);
    if (this.n === this.targets.length) this.win();
  }
}

// ------------------------------------------------------------------ link
class Link extends Task {
  constructor(g, d) {
    super(g, d);
    const names = CLUES[g.scene.set] || {};
    this.pairs = d.items.map(it => ({ ab: it.at.split('>'), it, on: false }));
    const keys = [...new Set(this.pairs.flatMap(p => p.ab))];
    this.targets = keys.map((k, i) => ({ id: i, key: k, label: names[k] || k, ...g.world.mark(k), reach: 60, cone: 0.2, seen: true }));
    this.from = null; this.wrong = 0; this.threads = [];
    this.ctl = { act: d.free ? 'Cut' : 'Tie', alt: 'Let go' }; this.ownAlt = true;
    g.suspectLock = true;
    g.hint(d.free ? 'Choose both ends of a thread to cut it.' : 'Choose one clue, then the clue it connects to.');
  }
  get n() { return this.pairs.filter(p => p.on).length; }
  get progress() { return this.n / this.pairs.length; }
  get count() { return `${this.n}/${this.pairs.length}`; }
  prompt() { return !this.focus ? '' : this.from ? (this.from === this.focus ? 'Let go' : `${this.from.label} → ${this.focus.label}`) : this.focus.label; }
  goalPoint() { if (this.idle < T.hintAfterS && this.wrong < T.hintFails) return null; const p = this.pairs.find(p => !p.on); if (!p) return null; const k = this.from && p.ab.includes(this.from.key) ? p.ab.find(k => k !== this.from.key) : p.ab[0]; return this.targets.find(o => o.key === k); }
  tick(dt, I) {
    const g = this.g;
    if (I.alt && this.from) { this.from = null; g.emit('untie'); }
    const o = this.choose(I, this.targets, { cycle: !!I.keysCycle });
    if (!o) { if (I.act) g.emit('nope'); return; }
    if (!this.from) { this.from = o; g.emit('tie', { o }); return; }
    if (this.from === o) { this.from = null; g.emit('untie'); return; }
    const a = this.from; this.from = null;
    const p = this.pairs.find(p => !p.on && p.ab.includes(a.key) && p.ab.includes(o.key));
    if (p) {
      p.on = true; this.idle = 0; this.threads.push([a, o]);
      for (const q of [a, o]) if (!this.pairs.some(r => !r.on && r.ab.includes(q.key))) q.off = true;
      g.calm(T.paranoiaRight); g.score(T.ptsLink); g.emit(this.d.free ? 'cut' : 'link', { a, b: o }); g.say(p.it.say); if (!p.it.say.length) g.quip('right');
      if (this.n === this.pairs.length) this.win(Math.max(0, 300 - this.wrong * 100));
    } else { this.wrong++; g.unsettle(T.paranoiaWrong); g.emit('wrong', { a, b: o }); g.quip('wrong'); }
  }
  end() { this.g.suspectLock = false; }
}

// ------------------------------------------------------------------ song
class Song extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.ctl = { lanes: 3 };
    const S = this.S = g.charts?.[d.song] || SONGS[d.song] || SONGS.banana, spb = this.spb = 60 / S.bpm;
    this.notes = []; this.lines = []; let t = T.songLeadS + spb * 2;
    d.items.forEach((it, i) => {
      const l = it.say[0], len = l ? g.lineLen(l) : 3, beats = Math.max(S.beats, Math.ceil((len + T.songGapS) / spb / 2) * 2);
      this.lines.push({ t, l, i });
      for (let b0 = 0; b0 < beats; b0 += S.beats) for (const [b, lane] of S.pat) if (b0 + b < beats - 0.5) this.notes.push({ t: t + (b0 + b) * spb, lane: (lane + (i % 2 && S.beats > 6 ? 1 : 0)) % 3, hit: 0 });
      t += beats * spb;
    });
    this.len = t + 0.8; this.combo = 0; this.best = 0; this.score = 0; this.li = 0; this.stage = g.world.mark('stage');
    g.emit('song', { name: d.song, bpm: S.bpm });
  }
  get progress() { return clamp(this.t / this.len, 0, 1); }
  get count() { return this.combo > 2 ? `${this.combo} in a row` : ''; }
  tick(dt, I) {
    const g = this.g, good = T.songGoodS * this.easy;
    while (this.li < this.lines.length && this.t >= this.lines[this.li].t) { const L = this.lines[this.li++]; if (L.l) g.bark(L.l, true); }
    let lane = I.lane ?? -1;
    if (lane < 0 && I.dir) lane = I.dir[0] < 0 ? 0 : I.dir[0] > 0 ? 2 : I.dir[1] ? 1 : -1;
    if (lane < 0 && I.act) { const n = this.notes.find(n => !n.hit && Math.abs(n.t - this.t) <= good); lane = n && (g.assist || I.anyLane) ? n.lane : -1; if (lane < 0 && I.anyLane) lane = 1; }
    if (lane >= 0) {
      let n = null; for (const q of this.notes) if (!q.hit && q.lane === lane && Math.abs(q.t - this.t) <= good && (!n || Math.abs(q.t - this.t) < Math.abs(n.t - this.t))) n = q;
      if (n) {
        const perfect = Math.abs(n.t - this.t) <= T.songPerfectS * this.easy; n.hit = perfect ? 2 : 1; this.combo++; this.best = Math.max(this.best, this.combo); this.score += perfect ? 1 : 0.7;
        g.score(perfect ? T.ptsPerfect : T.ptsGood); g.emit('note', { lane, perfect, combo: this.combo });
      } else { g.emit('strum', { lane }); }
    }
    for (const n of this.notes) if (!n.hit && this.t - n.t > good) { n.hit = -1; this.combo = 0; g.emit('miss', { lane: n.lane }); }
    // A song is never lost; a ragged chorus only scores less.
    if (this.t >= this.len) { this.grade = this.score / this.notes.length; this.win(Math.round(this.grade * 500)); }
  }
  end() { this.g.emit('songEnd'); }
}

// ------------------------------------------------------------------ sneak
export class Watcher {
  constructor(path, R, k = 0) {
    this.path = path.map(([x, z]) => ({ x, z })); this.i = k % this.path.length; Object.assign(this, this.path[this.i]);
    this.j = (this.i + 1) % this.path.length; this.wait = R() * T.watchPauseS; this.yaw = this.toward(); this.base = this.yaw; this.speed = 0; this.sees = false; this.scan = R() * 6;
  }
  toward() { const q = this.path[this.j]; return Math.atan2(q.x - this.x, q.z - this.z); }
  step(dt, k = 1) {
    this.scan += dt;
    if (this.path.length < 2) { this.yaw = this.base + Math.sin(this.scan * 0.7) * 1.1; return; }
    if (this.wait > 0) { this.wait -= dt; this.speed = 0; this.yaw += Math.sin(this.scan * 1.8) * 0.9 * dt; return; }
    const want = this.toward(), diff = wrap(want - this.yaw);
    this.yaw += clamp(diff, -T.watchTurnRadS * dt, T.watchTurnRadS * dt);
    if (Math.abs(diff) > 0.5) { this.speed = 0; return; }
    const q = this.path[this.j], d = dist(this, q), s = T.watchMps * k * dt; this.speed = T.watchMps * k;
    if (d <= s) { this.x = q.x; this.z = q.z; this.i = this.j; this.j = (this.j + 1) % this.path.length; this.wait = T.watchPauseS; }
    else { this.x += (q.x - this.x) / d * s; this.z += (q.z - this.z) / d * s; }
  }
  // 0..1 how strongly this watcher notices p
  notice(p, world, range = T.watchRangeM) {
    const d = dist(this, p); if (d > range) return 0;
    const a = Math.abs(wrap(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw));
    if (a > T.watchHalfRad && d > T.nearSenseM) return 0;
    if (!world.sees(this.x, this.z, p.x, p.z)) return 0;
    return d < T.nearSenseM ? 1.5 : 1.25 - d / range;
  }
}

class Sneak extends Task {
  constructor(g, d) {
    super(g, d); this.to = g.world.mark(d.to); this.ctl = { act: 'Toss coin', alt: 'Suspect', dash: 'Dash' }; this.alert = 0; this.peak = 0; this.decoy = 0;
    const route = [{ x: g.p.x, z: g.p.z }, ...(g.world.path(g.p.x, g.p.z, this.to.x, this.to.z) || [this.to])];
    this.d0 = Math.max(1, route.slice(1).reduce((s, q, i) => s + dist(route[i], q), 0)); this.left = this.d0;
    // watchers nearest the route, never on top of the start
    const near = w => Math.min(...w.map(([x, z]) => segDist({ x, z }, route)));
    const all = (g.world.L.patrols || []).filter(w => Math.hypot(w[0][0] - g.p.x, w[0][1] - g.p.z) > 5).sort((a, b) => near(a) - near(b));
    this.watchers = all.slice(0, d.n || 3).map((w, i) => new Watcher(w, this.R, i));
    this.range = T.watchRangeM / this.easy;
    g.hint('Keep out of the watchers’ sight. Suspect shows where they look. Toss a coin to turn their heads.');
    g.canDash = true;
  }
  speed(I) { return I.run ? T.runMps * 0.85 : T.sneakMps; }
  get progress() { return this.done ? 1 : clamp(1 - this.left / this.d0, 0, 0.99); }
  goalPoint() { return this.to; }
  get meter() { return { label: 'Suspicion', v: this.alert, danger: true }; }
  tick(dt, I) {
    const g = this.g; let seen = 0;
    this.decoy = Math.max(0, this.decoy - dt);
    if (I.act) {
      const w = this.watchers.filter(w => dist(w, g.p) < 16).sort((a, b) => dist(a, g.p) - dist(b, g.p))[0];
      if (this.decoy > 0 || !w) g.emit('nope');
      else {
        // the coin lands on the far side of the nearest watcher
        const a = Math.atan2(w.x - g.p.x, w.z - g.p.z) + 0.5; this.coin = { x: w.x + Math.sin(a) * 4, z: w.z + Math.cos(a) * 4 };
        for (const q of this.watchers) if (dist(q, this.coin) < 9) q.lure = T.decoyS * this.easy;
        this.decoy = T.decoyCoolS / this.easy; g.emit('decoy', { o: this.coin });
      }
    }
    for (const w of this.watchers) {
      const n = w.notice(g.p, g.world, this.range * (I.run && g.p.speed > 3.5 ? 1.2 : 1)); w.sees = n > 0; seen = Math.max(seen, n);
      if (w.lure > 0) { w.lure -= dt; w.speed = 0; w.yaw = dampAngle(w.yaw, Math.atan2(this.coin.x - w.x, this.coin.z - w.z), 5, dt); }
      else if (n > 0 && this.alert > 0.3) { w.speed = 0; w.yaw = dampAngle(w.yaw, Math.atan2(g.p.x - w.x, g.p.z - w.z), 5, dt); } else w.step(dt);
    }
    const was = this.alert;
    this.alert = clamp(this.alert + (seen ? seen * T.alertUpPerS * (g.aidT > 0 ? 0.5 : 1) : -T.alertDownPerS) * dt, 0, 1); this.peak = Math.max(this.peak, this.alert);
    if (was < 0.25 && this.alert >= 0.25) { g.emit('noticed'); g.quip('watched'); }
    if ((this.re = (this.re || 0) - dt) <= 0) { this.re = 0.5; const r = g.world.path(g.p.x, g.p.z, this.to.x, this.to.z); if (r) { let s = 0, a = g.p; for (const q of r) { s += dist(a, q); a = q; } this.left = Math.min(this.left, s); } }
    if (this.alert >= 1) { g.quip('caught'); if (g.assist) { this.alert = 0.4; g.emit('hurt', {}); } else return this.fail('A watcher got a good look at you. Wait for them to turn away, and keep to cover.'); }
    if (dist(g.p, this.to) < T.arriveM) this.win(Math.round((1 - this.peak) * 300));
  }
  end() { this.g.canDash = false; }
}
function segDist(p, route) {
  let m = 1e9;
  for (let i = 1; i < route.length; i++) { const a = route[i - 1], b = route[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, 0, 1); m = Math.min(m, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)); }
  return m;
}

// ------------------------------------------------------------------ grid
// Strikes fall at random over Roger's map. Plot each before the report goes stale.
class Grid extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.N = T.gridN; this.total = d.n || 20; this.c = g.world.mark('grid');
    this.cells = new Array(this.N * this.N).fill(0); this.live = []; this.spawned = 0; this.plotted = 0; this.missed = 0; this.next = 1; this.cur = [4, 4]; this.uid = 0;
    this.ctl = { act: 'Plot', cursor: true }; this.after = 0;
    g.hint('Plot each strike as it is reported. The pattern is pure chance.');
  }
  get progress() { return (this.plotted + this.missed) / this.total; }
  get count() { return `${this.plotted}/${this.total}`; }
  at(i) { const s = 1.8 / this.N; return { x: this.c.x + ((i % this.N) - this.N / 2 + 0.5) * s * 1.4, y: this.c.y, z: this.c.z + (((i / this.N) | 0) - this.N / 2 + 0.5) * s }; }
  tick(dt, I) {
    const g = this.g;
    if (this.plotted + this.missed >= this.total) { this.after += dt; if (this.after > 2.5 || (I.act && this.after > 0.5)) this.win(this.plotted * 10); return; }
    this.next -= dt;
    if (this.next <= 0 && this.spawned < this.total) {
      // Poisson arrivals: exponential gaps, uniform places
      let i; do i = this.R.int(this.cells.length); while (this.live.some(l => l.i === i));
      const l = { id: this.uid++, i, t: 0, life: T.gridLifeS * this.easy, ...this.at(i) }; this.live.push(l); this.spawned++;
      this.next = clamp(-Math.log(1 - this.R() * 0.98) * T.gridEveryS, 0.35, 2.2) * (this.spawned < 4 ? 1.5 : 1) * this.easy;
      g.emit('strikeMark', { o: l });
    }
    if (I.dir && (I.dir[0] || I.dir[1])) {
      // hop the cursor to the nearest live report in that direction
      const [cx, cz] = this.cur; let best = null, bs = 1e9;
      for (const l of this.live) { const dx = (l.i % this.N) - cx, dz = ((l.i / this.N) | 0) - cz, f = dx * I.dir[0] + dz * I.dir[1]; if (f <= 0) continue; const s = Math.hypot(dx, dz) - f * 0.5; if (s < bs) { bs = s; best = l; } }
      if (best) this.cur = [best.i % this.N, (best.i / this.N) | 0]; else this.cur = [clamp(cx + I.dir[0], 0, this.N - 1), clamp(cz + I.dir[1], 0, this.N - 1)];
      this.manual = true;
    }
    let hit = null;
    if (I.pick != null) hit = this.live.find(l => l.id === I.pick);
    else if (I.act) { hit = this.live.find(l => l.i === this.cur[1] * this.N + this.cur[0]) || (!this.manual || g.assist ? this.live[0] : null); if (!hit) g.emit('nope'); }
    if (!this.manual && this.live[0]) this.cur = [this.live[0].i % this.N, (this.live[0].i / this.N) | 0];
    if (hit) { this.live.splice(this.live.indexOf(hit), 1); this.cells[hit.i]++; this.plotted++; this.cur = [hit.i % this.N, (hit.i / this.N) | 0]; this.manual = false; g.score(20 + Math.round(20 * (1 - hit.t / hit.life))); g.emit('plot', { o: hit }); }
    for (const l of [...this.live]) if ((l.t += dt) > l.life) {
      this.live.splice(this.live.indexOf(l), 1); this.cells[l.i]++; this.missed++; g.emit('miss', { o: l });
      if (this.missed > T.gridMissMax && !g.assist) return this.fail('Too many reports went stale. Plot the oldest strike first.');
    }
    if (this.plotted + this.missed >= this.total) { this.hist = [0, 1, 2, 3].map(k => this.cells.filter(c => (k < 3 ? c === k : c >= 3)).length); g.emit('histogram', { hist: this.hist }); }
  }
}

// ------------------------------------------------------------------ seance
class Seance extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.n = d.n || 5; this.got = 0; this.v = 0.5; this.vel = 0; this.fill = 0; this.ctl = { act: 'Listen', hold: true };
    this.c = g.world.mark('seance'); this.retune(); g.hint('Hold to draw the needle up, release to let it fall. Keep it inside the voice.');
  }
  retune() { this.ph = this.R() * 6; this.rate = (0.5 + this.got * 0.13) / this.easy; this.amp = 0.18 + this.got * 0.035; this.mid = this.R.range(0.38, 0.62); }
  get band() { return T.seanceBand * this.easy * (1 - this.got * 0.06); }
  get centre() { return clamp(this.mid + Math.sin(this.t * this.rate + this.ph) * this.amp + Math.sin(this.t * this.rate * 2.3) * 0.04, 0.15, 0.85); }
  get progress() { return (this.got + Math.min(1, this.fill) * 0.99) / this.n; }
  get count() { return `${this.got}/${this.n}`; }
  tick(dt, I) {
    const push = I.actHeld || I.my > 0.3 ? 1 : 0;
    if (I.aimY != null) this.v = damp(this.v, I.aimY, 8, dt);
    else { this.vel = damp(this.vel, push ? 0.55 : -0.45, 7, dt); this.v = clamp(this.v + this.vel * dt * (I.my < -0.3 ? 1.5 : 1), 0, 1); }
    this.inside = Math.abs(this.v - this.centre) < this.band;
    this.fill = clamp(this.fill + (this.inside ? T.seanceFillPerS : -0.12) * dt, 0, 1);
    if (this.fill >= 1) { this.got++; this.fill = 0; this.g.score(80); this.g.emit('attune', { n: this.got }); if (this.got >= this.n) this.win(); else this.retune(); }
  }
}

// ------------------------------------------------------------------ lure
class Lure extends Task {
  constructor(g, d) {
    super(g, d); this.arm(); g.canDash = true; this.ctl = { act: 'Dangle crab', hold: true, dash: 'Dodge' };
    const A = this.A = g.world.L.arena || [g.world.x0, g.world.z0, g.world.x1, g.world.z1], o = g.world.mark('octopus');
    const w = A[2] - A[0], h = A[3] - A[1], P = (u, v) => g.world.nearest(A[0] + w * u, A[1] + h * v);
    this.o = { x: o.x, z: Math.min(o.z, A[3] - 1), yaw: Math.PI, state: 'prowl', t: 0, cool: 2, speed: 0 };
    this.route = [P(0.2, 0.45), P(0.75, 0.4), P(0.5, 0.95)]; this.leg = 0;
    g.hint('Hold to dangle the crab and lead Grigori to each marker. Dodge when he rears up.');
  }
  get progress() { return this.leg / this.route.length; }
  get count() { return `${this.leg}/${this.route.length}`; }
  goalPoint() { return this.route[this.leg]; }
  tick(dt, I) {
    const g = this.g, o = this.o, p = g.p, d = dist(o, p), toP = Math.atan2(p.x - o.x, p.z - o.z);
    this.dangle = !!(I.actHeld || I.act); o.t += dt; o.cool -= dt; o.speed = 0;
    const go = (yaw, s) => { o.yaw = dampAngle(o.yaw, yaw, 4, dt); o.speed = s; o.x = clamp(o.x + Math.sin(o.yaw) * s * dt, this.A[0] - 1, this.A[2] + 1); o.z = clamp(o.z + Math.cos(o.yaw) * s * dt, this.A[1] - 1, this.A[3] + 6); };
    if (o.state === 'prowl' || o.state === 'follow') {
      const lured = this.dangle && d < T.lureFollowM * (g.assist ? 1.3 : 1);
      if (lured && o.state !== 'follow') g.emit('lured');
      o.state = lured ? 'follow' : 'prowl';
      if (lured) { if (d > T.lureKeepM * 0.8) go(toP, T.lureSpeedMps * (d > 6 ? 1.25 : 1)); else o.yaw = dampAngle(o.yaw, toP, 4, dt); }
      else if (d > 5) go(toP, 1.1); else o.yaw = dampAngle(o.yaw, toP, 2, dt);
      // he strikes when crowded, and now and then regardless
      if (o.cool <= 0 && (d < T.lungeM || (o.t > 6 && d < 5.5))) { o.state = 'warn'; o.t = 0; o.aim = { x: p.x, z: p.z }; o.from = { x: o.x, z: o.z }; g.emit('warn', { o }); }
    } else if (o.state === 'warn') {
      o.yaw = dampAngle(o.yaw, Math.atan2(o.aim.x - o.x, o.aim.z - o.z), 8, dt);
      if (o.t < T.lungeWarnS * 0.5) { o.aim.x = damp(o.aim.x, p.x, 6, dt); o.aim.z = damp(o.aim.z, p.z, 6, dt); }
      if (o.t >= T.lungeWarnS * this.easy) { o.state = 'lunge'; o.t = 0; g.emit('lunge', { o }); if (dist(p, o.aim) < 1.7 && !(p.dashT > 0)) this.hurt('Grigori caught you. When he rears up, dash out of the marked water.'); }
    } else if (o.state === 'lunge') {
      const k = Math.min(1, o.t / 0.25); o.x = lerp(o.from.x, lerp(o.from.x, o.aim.x, 0.7), k); o.z = lerp(o.from.z, lerp(o.from.z, o.aim.z, 0.7), k);
      if (o.t > 0.9) { o.state = 'prowl'; o.t = 0; o.cool = T.lungeCoolS * this.easy * 1.5; }
    }
    const goal = this.route[this.leg];
    if (goal && dist(o, goal) < T.lureGoalM) { this.leg++; g.score(150); g.emit('leg', { n: this.leg }); if (this.leg >= this.route.length) this.win(this.nerve * 50); }
  }
  end() { this.g.canDash = false; }
}

// ------------------------------------------------------------------ ride
class Ride extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.arm(); const r = g.world.L.ride || { length: 900, lanes: [-3, 0, 3] };
    this.len = g.quick ? 300 : r.length; this.lanes = r.lanes; this.lane = 1; this.x = 0; this.s = 0; this.v = T.rideMps * 0.6; this.duck = 0; this.obs = []; this.got = 0;
    this.ctl = { act: 'Duck', lanes: 0, steer: true };
    let s = 60, safe = 1, n = 0;
    while (s < this.len - 30) {
      const k = s / this.len; n++;
      if (n > 3 && this.R() < 0.22) { for (let l = 0; l < 3; l++) this.obs.push({ s, lane: l, kind: 'beam' }); }
      else {
        safe = clamp(safe + this.R.int(3) - 1, 0, 2);
        const others = [0, 1, 2].filter(l => l !== safe); const two = n > 4 && this.R() < 0.45 + k * 0.3;
        for (const l of two ? others : [this.R.pick(others)]) this.obs.push({ s, lane: l, kind: this.R() < 0.5 ? 'buffer' : 'crates' });
        for (let i = 1; i <= 3; i++) if (this.R() < 0.8) this.obs.push({ s: s + i * 4 - 2, lane: safe, kind: 'paper' });
      }
      s += T.rideGapM * (1.25 - k * 0.35) * (this.g.assist ? 1.3 : 1) + 8;
    }
    g.hint('Steer between the tracks. Duck under the beams.');
  }
  get progress() { return clamp(this.s / this.len, 0, 1); }
  get count() { return `${Math.max(0, Math.ceil(this.len - this.s))} m`; }
  tick(dt, I) {
    const g = this.g, top = lerp(T.rideMps, T.rideMaxMps, this.progress) / (g.assist ? 1.25 : 1);
    this.v = approach(this.v, top, (this.v < top ? 6 : 20) * dt); const s0 = this.s; this.s += this.v * dt;
    // travelling toward -z, screen right is +x
    if (I.dir?.[0]) { const l = clamp(this.lane + I.dir[0], 0, 2); if (l !== this.lane) { this.lane = l; g.emit('switch'); } else g.emit('nope'); }
    if (I.act || I.dash || I.dir?.[1] > 0) { if (this.duck <= 0.25) { this.duck = T.duckS; g.emit('duck'); } }
    this.duck = Math.max(0, this.duck - dt);
    this.x = damp(this.x, this.lanes[this.lane], T.rideLaneK, dt);
    for (const o of this.obs) {
      if (o.gone || o.s > this.s + 0.6 || o.s < s0 - 0.6) continue;
      if (Math.abs(this.lanes[o.lane] - this.x) > T.rideHitM) continue;
      if (o.kind === 'paper') { o.gone = true; this.got++; g.score(15); g.emit('pickup', { o, n: this.got }); continue; }
      if (o.kind === 'beam' && this.duck > 0) { o.gone = true; g.score(25); g.emit('near', { o }); continue; }
      o.gone = o.hit = true;
      if (this.hurt(o.kind === 'beam' ? 'A low beam caught you. Duck just before you reach one.' : 'The cart hit an obstacle. Watch further down the line and change track early.')) this.v *= 0.55;
    }
    g.p.x = this.x; g.p.z = -this.s;
    if (this.s >= this.len) this.win(this.nerve * 75);
  }
}

// ------------------------------------------------------------------ fling
class Fling extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.arm(); this.n = d.n || 8; this.hits = 0; this.pies = []; this.cool = 0; this.thrown = 0;
    this.pl = { a: 2.6, x: 0, y: 4, z: -30, vx: 0, vy: 0, vz: 0, state: 'orbit', t: 0, next: 3.5, side: 0, lift: 0 };
    this.lean = 0; this.ctl = { act: 'Throw pie', dash: 'Duck' }; this.fly(0);
    g.hint('Aim a little ahead of the aeroplane and throw. Duck when it dives at you.');
  }
  get progress() { return this.hits / this.n; }
  get count() { return `${this.hits}/${this.n}`; }
  get meter() { return this.pl.state === 'warn' ? { label: 'Incoming! Duck!', v: this.pl.t / (T.strafeWarnS * this.easy), danger: true } : null; }
  fly(dt) {
    const p = this.pl, R = T.planeOrbitM, ox = p.x, oy = p.y, oz = p.z;
    p.lift = damp(p.lift || 0, this.hits % 3 === 1 ? 7 : this.hits % 3 === 2 ? -5 : 0, 1.2, dt);
    let r = R, y = 5 + Math.sin(this.t * 0.7) * 4 + p.lift;
    if (p.state === 'orbit') p.a += dt * (0.42 + (this.stagger > 0 ? 0.5 : 0)) / Math.sqrt(this.easy);
    else if (p.state === 'warn') { const k = p.t / (T.strafeWarnS * this.easy); r = R + 6 * k; y = lerp(y, 9, k); }
    else if (p.state === 'pass') { const k = p.t / 1.6; r = lerp(R + 6, -R, k); y = lerp(9, 2.5, Math.sin(Math.min(1, k) * Math.PI)) ; if (k > 0.5) y = lerp(2.5, 5, (k - 0.5) * 2); }
    // sweep back and forth across the forward half so the target stays findable
    const ang = Math.PI + Math.sin(p.a) * 1.25;
    p.x = Math.sin(ang) * r; p.z = Math.cos(ang) * r; p.y = y;
    if (dt > 0) { p.vx = damp(p.vx, (p.x - ox) / dt, 10, dt); p.vy = damp(p.vy, (p.y - oy) / dt, 10, dt); p.vz = damp(p.vz, (p.z - oz) / dt, 10, dt); }
  }
  // launch velocity that meets the plane
  lead() {
    const p = this.pl, e = this.g.eye(); let t = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) / T.pieMps;
    for (let i = 0; i < 3; i++) t = Math.hypot(p.x + p.vx * t - e.x, p.y + p.vy * t - e.y, p.z + p.vz * t - e.z) / T.pieMps;
    return { x: p.x + p.vx * t, y: p.y + p.vy * t + 0.5 * T.pieGravity * t * t, z: p.z + p.vz * t };
  }
  tick(dt, I) {
    const g = this.g, p = this.pl; p.t += dt; this.cool -= dt; this.stagger = (this.stagger || 0) - dt; this.lean = Math.max(0, this.lean - dt);
    if (p.state === 'orbit' && (p.next -= dt) <= 0 && this.hits < this.n) { p.state = 'warn'; p.t = 0; g.emit('warn', { o: p }); }
    else if (p.state === 'warn' && p.t >= T.strafeWarnS * this.easy) { p.state = 'pass'; p.t = 0; p.struck = false; g.emit('strafe'); }
    else if (p.state === 'pass') {
      if (!p.struck && p.t > 0.8) { p.struck = true; if (this.lean > 0) { g.score(50); g.emit('near', {}); } else this.hurt('The Major’s wing clipped the basket. Duck while he dives.'); }
      if (p.t >= 1.6) { p.state = 'orbit'; p.t = 0; p.a += Math.PI; p.next = T.strafeEveryS * this.easy; this.fly(0); p.vx = p.vy = p.vz = 0; }
    }
    this.fly(dt);
    if ((I.dash || I.alt || I.dir?.[1] > 0) && this.lean <= 0.3) { this.lean = 1.3; g.emit('duck'); }
    if (I.act) this.queued = FEEL.buffer ? T.bufferS : 1e-3; else this.queued = (this.queued || 0) - dt;
    if (this.queued > 0 && this.cool <= 0) {
      this.queued = 0; this.cool = T.pieCoolS; this.thrown++;
      const e = g.eye(); let dir = I.aim || g.forward(); const L = this.lead(); let lx = L.x - e.x, ly = L.y - e.y, lz = L.z - e.z; const ll = Math.hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
      const tx = p.x - e.x, ty = p.y - e.y, tz = p.z - e.z, tl = Math.hypot(tx, ty, tz);
      const off = Math.min(Math.acos(clamp(dir.x * lx + dir.y * ly + dir.z * lz, -1, 1)), Math.acos(clamp((dir.x * tx + dir.y * ty + dir.z * tz) / tl, -1, 1)));
      if (FEEL.assist && (I.assist || g.assist || g.autoAim) && off < T.aimAssistRad * (I.assist ? 2.2 : 1.3) * this.easy) dir = { x: lx, y: ly, z: lz };
      else if (I.assist || !I.mouse) { if (off < T.aimAssistRad) dir = { x: lx, y: ly, z: lz }; }
      this.pies.push({ x: e.x, y: e.y - 0.2, z: e.z, vx: dir.x * T.pieMps, vy: dir.y * T.pieMps, vz: dir.z * T.pieMps, t: 0 });
      g.emit('throw');
    }
    for (const q of this.pies) {
      q.t += dt; q.vy -= T.pieGravity * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < T.planeHitM * Math.sqrt(this.easy) && this.hits < this.n && !(this.stagger > 0)) { q.dead = true; this.hits++; this.stagger = T.pieStaggerS; this.swerve = (this.hits % 2 ? 1 : -1); g.score(100); g.emit('splat', { o: { x: p.x, y: p.y, z: p.z }, n: this.hits / this.n }); }
    }
    this.pies = this.pies.filter(q => !q.dead && q.t < 3);
    if (this.hits >= this.n) this.win(Math.round(300 * this.n / Math.max(this.n, this.thrown)));
  }
}

// ------------------------------------------------------------------ circuit
class Circuit extends Task {
  constructor(g, d) {
    super(g, d); this.walks = false; this.ctl = { act: 'Hop', cursor: true };
    const S = g.world.L.sockets || [[0, 2, 0], [4, 2, 0], [8, 3, 0], [4, 5, 2]];
    this.nodes = S.map(([x, y, z], i) => ({ id: i, x, y, z, lit: false, want: false, nb: [] }));
    const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); this.D = D;
    const join = (a, b) => { if (a !== b && !a.nb.includes(b)) { a.nb.push(b); b.nb.push(a); } };
    for (const [a, b] of g.world.L.wires || []) if (this.nodes[a] && this.nodes[b]) join(this.nodes[a], this.nodes[b]);
    if (!g.world.L.wires) for (const a of this.nodes) { const near = this.nodes.filter(b => b !== a).sort((p, q) => D(a, p) - D(a, q)); near.forEach((b, i) => { if (i < 2 || (i < 4 && D(a, b) < T.hopRangeM)) join(a, b); }); }
    // make sure the whole network hangs together
    for (;;) { const seen = new Set([this.nodes[0]]), st = [this.nodes[0]]; while (st.length) for (const b of st.pop().nb) if (!seen.has(b)) { seen.add(b); st.push(b); } if (seen.size === this.nodes.length) break; let best = null; for (const a of seen) for (const b of this.nodes) if (!seen.has(b) && (!best || D(a, b) < best[0])) best = [D(a, b), a, b]; join(best[1], best[2]); }
    this.at = this.nodes[0]; this.at.lit = true; this.hop = null; this.queue = null;
    this.n = Math.min(d.n || 6, this.nodes.length - 2); this.got = 0;
    const order = this.nodes.slice(1).map(n => [this.R(), n]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    this.order = order; for (let i = 0; i < Math.min(3, this.n); i++) order[i].want = true; this.dealt = Math.min(3, this.n);
    if (d.flee) { this.arm(3); const far = this.nodes.slice().sort((a, b) => D(b, this.at) - D(a, this.at))[0]; this.insp = { at: far, from: far, t: -T.inspectorStartS, k: 1 }; }
    g.hint(d.flee ? 'Hop along the wires to the dark sockets. Keep ahead of the inspector.' : 'Hop along the wires and light the waiting sockets.');
  }
  get progress() { return this.got / this.n; }
  get count() { return `${this.got}/${this.n}`; }
  get pos() { if (!this.hop) return this.at; const k = this.hop.t / T.hopS; return { x: lerp(this.hop.a.x, this.hop.b.x, k), y: lerp(this.hop.a.y, this.hop.b.y, k) - Math.sin(k * Math.PI) * 0.4, z: lerp(this.hop.a.z, this.hop.b.z, k) }; }
  steps(from) { const m = new Map([[from, 0]]), q = [from]; while (q.length) { const a = q.shift(); for (const b of a.nb) if (!m.has(b)) { m.set(b, m.get(a) + 1); q.push(b); } } return m; }
  toward(from, to) { const m = this.steps(to); return from.nb.slice().sort((a, b) => m.get(a) - m.get(b))[0]; }
  go(n) { if (!n) return; if (this.hop) { this.queue = n; return; } const nx = this.at.nb.includes(n) ? n : this.toward(this.at, n); this.dest = n === nx ? null : n; this.hop = { a: this.at, b: nx, t: 0 }; this.g.emit('hop', { a: this.at, b: nx }); }
  tick(dt, I) {
    const g = this.g, here = this.hop ? this.hop.b : this.at;
    if (I.pick != null && this.nodes[I.pick]) this.go(this.nodes[I.pick]);
    else if (I.dir && (I.dir[0] || I.dir[1])) {
      let best = null, bs = 0.3;
      for (const b of here.nb) { const dx = b.x - here.x, dy = -(b.y - here.y) + (b.z - here.z) * 0.5, l = Math.hypot(dx, dy) || 1, s = (dx * I.dir[0] + dy * I.dir[1]) / l; if (s > bs) { bs = s; best = b; } }
      if (best) this.go(best); else g.emit('nope');
    } else if (I.act) {
      // a plain press follows the wire toward the nearest waiting socket, at a cost in haste when hunted
      const m = this.steps(here), w = this.nodes.filter(n => n.want).sort((a, b) => m.get(a) - m.get(b))[0];
      if (w && !this.hop) { this.go(this.toward(here, w)); if (this.insp && !g.assist) this.insp.t += 0.15; }
    }
    if (this.hop && (this.hop.t += dt) >= T.hopS) {
      this.at = this.hop.b; this.hop = null;
      if (this.at.want) {
        this.at.want = false; this.at.lit = true; this.got++; g.score(100); g.emit('light', { o: this.at });
        if (this.dealt < this.n) this.order[this.dealt++].want = true;
        if (this.got >= this.n) return this.win(this.nerve * 75);
      }
      const q = this.queue || this.dest; this.queue = this.dest = null; if (q && q !== this.at) this.go(q);
    }
    const I2 = this.insp;
    if (I2) {
      I2.t += dt; const per = T.inspectorEveryS * this.easy * (1 - this.progress * 0.2);
      if (I2.t >= per) { I2.t = 0; I2.from = I2.at; I2.at = this.toward(I2.at, this.at); g.emit('inspect', { o: I2.at }); }
      I2.k = clamp(I2.t / 0.35, 0, 1);
      if (I2.at === this.at && !this.hop && this.hurt('The inspector unscrewed you. Keep moving and never wait next to it.')) {
        const far = this.nodes.slice().sort((a, b) => this.D(b, this.at) - this.D(a, this.at))[0]; I2.at = I2.from = far; I2.t = -1;
      }
    }
  }
}

// ------------------------------------------------------------------ dodge
class Dodge extends Task {
  constructor(g, d) {
    super(g, d); this.arm(); g.canDash = true; this.n = (d.n || 6) + (d.kind === 'search' ? 0 : 4); this.k = 0; this.fell = 0; this.haz = []; this.next = 1.2; this.uid = 0;
    this.ctl = { dash: 'Dash' }; this.search = d.kind === 'search';
    if (this.search) { this.home = g.world.mark('street'); this.ctl.alt = 'Suspect'; }
    g.hint(this.search ? 'Run for the cellar door and stay out of the searchlights.' : 'Step or dash out of each marked patch before the masonry lands.');
  }
  get progress() { return this.search ? clamp(Math.max(this.fell / (this.n * 2), 1 - dist(this.g.p, this.home) / (this.d0 ||= Math.max(1, dist(this.g.p, this.home)))), 0, 1) : this.fell / this.n; }
  get count() { return this.search ? '' : `${this.fell}/${this.n}`; }
  goalPoint() { return this.search ? this.home : null; }
  speed(I) { return this.search ? T.runMps * 0.9 : undefined; }
  tick(dt) {
    const g = this.g, p = g.p; this.next -= dt;
    if (this.next <= 0 && (this.search || this.k < this.n)) {
      const many = this.k > 2 && this.R() < 0.4 ? 2 : 1;
      for (let i = 0; i < many && (this.search || this.k < this.n); i++) {
        const lead = i ? 0 : 0.5, a = this.R() * 6.28, r = i ? 2.6 : this.k === 0 ? 0 : this.R() * 0.8;
        let x = p.x + p.vx * lead + Math.cos(a) * r, z = p.z + p.vz * lead + Math.sin(a) * r;
        if (this.k === 0) { x = p.x + Math.sin(p.yaw) * 3; z = p.z + Math.cos(p.yaw) * 3; } // the first one is a lesson, just ahead
        this.haz.push({ id: this.uid++, x, z, t: 0, warn: T.dodgeWarnS * this.easy * (this.k === 0 ? 1.3 : 1), r: T.dodgeRadiusM }); this.k++; g.emit('warn', { o: this.haz.at(-1) });
      }
      this.next = T.dodgeEveryS * this.easy * (this.search ? 1.1 : 1.2);
    }
    for (const h of this.haz) {
      h.t += dt;
      if (this.search && h.t < h.warn * 0.6) { h.x = damp(h.x, p.x, 1.5, dt); h.z = damp(h.z, p.z, 1.5, dt); }
      if (!h.hit && h.t >= h.warn) { h.hit = true; this.fell++; g.emit('impact', { o: h, search: this.search }); if (dist(p, h) < h.r * 0.85) this.hurt(this.search ? 'A searchlight pinned you down. Keep moving across its path.' : 'Falling masonry. Leave the marked ground as soon as it appears.'); else if (dist(p, h) < h.r * 1.6) { g.score(40); g.emit('near', { o: h }); } }
    }
    this.haz = this.haz.filter(h => h.t < h.warn + 0.6);
    if (this.search ? dist(p, this.home) < 2.5 || this.fell >= this.n * 2 : this.fell >= this.n) this.win(this.nerve * 60);
  }
  end() { this.g.canDash = false; }
}

export const TASKS = { go: Go, find: Find, link: Link, song: Song, sneak: Sneak, grid: Grid, seance: Seance, lure: Lure, ride: Ride, fling: Fling, circuit: Circuit, dodge: Dodge };
export const makeTask = (g, d) => new TASKS[d.k](g, d);
