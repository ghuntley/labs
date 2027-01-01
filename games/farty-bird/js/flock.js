// One heat of Flock Battle: shared clock, rival birds, standings.
// Runs the same with local rivals or live ones.
import { T, clamp, damp } from './tuning.js';
import { World, makeBird, xAt } from './sim.js';
import { Bot } from './bot.js';
import { rng, BIOMES } from './course.js';
import { BIRDS, HATS, RIVALS } from './content.js';

export const F = { dead: 1, rip: 2, fire: 4, shield: 8, gassed: 16, mercy: 32 };
export const biomeFor = seed => (seed >>> 3) % BIOMES;

export class Heat {
  // clock() returns seconds relative to the start of flight (negative in countdown).
  constructor({ seed, look = { skin: 0, hat: 0 }, elapsed = -T.countdownSec, id = 0, rivals = T.flockSize - 1, now = () => performance.now() }) {
    this.seed = seed >>> 0;
    this.id = id;
    this.now = now;
    this.t0 = now() - elapsed * 1000;
    this.world = new World({ seed: this.seed, battle: true, biome0: biomeFor(this.seed) });
    this.world.frozen = true;
    this.me = this.world.add(makeBird('me', { ...look, name: 'You', color: 0, slot: 0 }));
    this.bots = [];
    this.peers = new Map();
    this.over = false;
    this.claim = 0;
    this.extra = [];
    this.tootBase = this.dustBase = 0;
    this.seat = 0;
    const r = rng(this.seed ^ 0x51ed);
    const names = [...RIVALS];
    for (let i = names.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [names[i], names[j]] = [names[j], names[i]]; }
    for (let i = 0; i < rivals; i++) this.addRival(names[i], i, r);
    if (elapsed > 0) this.dropIn(elapsed);
  }

  get elapsed() { return (this.now() - this.t0) / 1000; }
  sync(startInMs) { // shift so that our clock matches the hub's
    const t0 = this.now() + startInMs;
    if (Math.abs(t0 - this.t0) > 120) this.t0 = t0;
  }

  addRival(name, i, r) {
    const skins = BIRDS.map((_, k) => k).filter(k => k !== this.me.skin);
    const b = this.world.add(makeBird('bot' + i, {
      name, bot: true, skin: skins[(i + (this.seed % skins.length)) % skins.length], hat: (r() * HATS.length) | 0,
      color: i + 1, slot: i + 1, seed: i * 3 + 1,
    }));
    b.y = b.py = T.startYU + [-110, 100, -10][i % 3] - 30;
    const skill = [0.75, 0.55, 0.4][i % 3];
    const bot = new Bot(this.world, b, { skill, greed: [0.75, 0.55, 0.4][i % 3], mortal: [0.025, 0.05, 0.08][i % 3], seed: this.seed + i, dusty: i < 2 });
    bot.lane = [-0.8, 0.7, 0.1][i % 3];
    this.bots.push(bot);
    return b;
  }

  dropRivals() {
    for (const bot of this.bots) this.world.remove(bot.b);
    this.bots = [];
  }

  sit(seat) {
    if (this.seat === seat) return;
    this.seat = seat;
    this.me.slot = seat;
    if (this.world.frozen && !this.bots.length) this.me.home = this.me.y = this.me.py = T.startYU + [0, -90, 90, -45, 45, 135, -135, 20][seat % 8];
  }
  // With company, the hub decides who got each golden bean.
  get contested() { return !!this.world.claimGold; }
  contest(on) {
    this.world.claimGold = on ? (b, n) => { if (b === this.me) this.claim = n + 1; } : null;
  }
  clearPeers() {
    this.contest(false);
    for (const id of [...this.peers.keys()]) this.removePeer(id);
  }

  // Join a heat already under way.
  dropIn(t) {
    const w = this.world;
    this.dropped = true;
    w.t = Math.min(t, T.heatSec);
    w.frozen = false;
    for (const b of w.birds) {
      w.respawn(b);
      b.lead = b.leadKick = 0;
      w.place(b);
      b.y = b.py = w.safeY(b.x) + (b === this.me ? 0 : ((b.slot % 3) - 1) * 30);
    }
    w.events.length = 0;
    // Credit rivals for the flying we missed.
    for (const bot of this.bots) { bot.b.score = Math.round(w.t * 22 * (0.6 + bot.skill * 0.6)); bot.b.gates = bot.b.next; }
  }

  // Advance to the shared clock. Returns false once the heat is over.
  advance(maxSteps = 30) {
    const w = this.world, target = Math.min(this.elapsed, T.heatSec);
    if (this.over) return;
    if (target < 0) {
      for (const b of w.birds) if (!b.remote) { b.lead = w.targetLead(b) * 0.8; b.x = b.px = xAt(0) + b.lead; b.py = b.y; }
      return;
    }
    if (w.frozen) {
      w.frozen = false;
      for (const b of w.birds) { b.buffer = -1; if (!b.remote) { b.ripLock = b.held; b.vy = -300; } }
      w.emit('go', this.me);
    }
    if (target - w.t > 1) { // tab stalled: skip ahead rather than spiral
      w.t = target - T.stepSec;
      for (const b of w.birds) if (!b.remote) { const keep = b.score; w.clearInput(b); w.respawn(b); b.score = keep; }
    }
    let n = 0;
    while (w.t + T.stepSec <= target + 1e-9 && n++ < Math.max(maxSteps, 130)) {
      for (const bot of this.bots) bot.update(T.stepSec);
      w.step(T.stepSec);
    }
    if (this.elapsed >= T.heatSec) {
      this.over = true;
      for (const b of w.birds) if (!b.remote) w.clearInput(b);
      w.emit('finish', this.me);
    }
  }

  standings() {
    const rows = this.world.birds.map(b => ({ id: b.id, name: b.name, score: b.score, skin: b.skin, hat: b.hat, color: b.color, me: b === this.me, bot: !!b.bot }));
    for (const x of this.extra) if (!rows.some(r => r.id === x.id)) rows.push(x);
    return rows.sort((a, b) => b.score - a.score || (a.me ? -1 : b.me ? 1 : 0));
  }

  // ---- wire ----
  encode(propose = false) {
    const b = this.me;
    const f = (b.alive ? 0 : F.dead) | (b.ripping ? F.rip : 0) | (b.inferno > 0 ? F.fire : 0) | (b.shield ? F.shield : 0) |
      (b.wobble > 0 ? F.gassed : 0) | (b.mercy > 0 ? F.mercy : 0);
    const by = typeof b.dustedBy === 'number' ? b.dustedBy : 0;
    return {
      h: this.id, y: Math.round(clamp(b.y, -200, 900)), v: Math.round(clamp(b.vy, -2000, 2000)), l: Math.round(clamp(b.lead, -200, 200)),
      f, n: this.tootBase + b.toots, s: Math.min(200_000, b.score), k: (b.skin & 15) * 16 + (b.hat & 15),
      g: Math.min(16, this.claim), d: this.dustBase + (b.dustedN ?? 0), b: by, p: this.seed,
      e: propose ? Math.round(clamp(this.elapsed * 1000, -4000, 40000)) + 10000 : 0,
    };
  }

  peer(id, name, s) {
    let p = this.peers.get(id);
    const fresh = !p;
    if (fresh) {
      const used = new Set(this.world.birds.map(b => b.color));
      let color = 1; while (used.has(color) && color < 7) color++;
      p = this.world.add(makeBird(id, { remote: true, name, color, seed: id, slot: id }));
      p.y = p.py = s.y; p.lead = s.l; p.x = p.px = xAt(Math.max(0, this.world.t)) + s.l;
      p.seenN = s.n; p.seenD = s.d; p.ty = s.y; p.tl = s.l; p.at = this.now();
      this.peers.set(id, p);
    }
    p.skin = Math.min(BIRDS.length - 1, s.k >> 4); p.hat = Math.min(HATS.length - 1, s.k & 15);
    const wasAlive = p.alive, wasRip = p.ripping, w = this.world;
    p.alive = !(s.f & F.dead); p.ripping = !!(s.f & F.rip) && p.alive; p.inferno = s.f & F.fire ? 3 : 0;
    p.shield = !!(s.f & F.shield); p.wobble = s.f & F.gassed ? 0.5 : 0; p.mercy = s.f & F.mercy ? 0.5 : 0;
    p.score = s.s; p.ty = s.y; p.vy = s.v; p.tl = s.l; p.at = this.now();
    if (!fresh) {
      if (s.n > p.seenN && p.alive) w.emit('toot', p, { n: s.n });
      if (wasAlive && !p.alive) { w.emit('crash', p, { cause: 'top' }); w.cloud(p, 30, 0); }
      if (!wasAlive && p.alive) { p.y = p.py = s.y; w.emit('respawn', p); }
      if (!wasRip && p.ripping) { w.emit('ripStart', p); w.cloud(p, 34, -12, T.blastRadiusU); }
      if (s.d > p.seenD) {
        w.emit('gassed', p, { by: s.b });
        if (s.b === this.seat && !this.over) w.credit(this.me, p);
      }
    }
    p.seenN = s.n; p.seenD = s.d;
    p.landed = !p.alive && s.y > T.skyU - 30;
    return p;
  }
  removePeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    this.world.remove(p);
  }

  // Smooth remote birds every frame.
  follow(dt) {
    const w = this.world, now = this.now();
    for (const p of this.peers.values()) {
      const age = Math.min(0.25, (now - p.at) / 1000);
      let ty = p.ty;
      if (!w.frozen && !this.over) ty = p.alive && !p.ripping ? p.ty + p.vy * age + 900 * age * age : p.ty + p.vy * age;
      ty = clamp(ty, T.ceilingU, T.skyU - 16);
      p.y += (ty - p.y) * damp(14, dt);
      p.lead += (p.tl - p.lead) * damp(6, dt);
      p.x = xAt(Math.max(0, w.t)) + p.lead;
      p.px = p.x; p.py = p.y;
      if (p.ripping && !this.over && now - p.at < 1000) {
        p.dustClock -= dt;
        if (p.dustClock <= 0) { p.dustClock = T.dustEverySec; w.cloud(p); }
      }
    }
  }

  golds(list) {
    list.forEach((owner, n) => {
      if (!owner || this.world.goldOwner.has(n)) return;
      if (owner === this.seat) this.world.grantGold(this.me, n);
      else {
        const p = this.peers.get(owner);
        this.world.goldOwner.set(n, owner);
        const it = this.world.course.golds[n];
        if (p && it && Math.abs(it.x - p.x) < 400) this.world.emit('gold', p, { x: it.x, y: it.y, pts: 0 });
      }
    });
  }
}
