// One player's run: the body, its needs, hazards applied to it, scoring,
// and (offline) the nestmates that share the colony.
import { T, F, MOLTS, clamp, rng } from './tuning.js';
import { Colony } from './colony.js';
import { Roach, noInput } from './roach.js';
import { sweepAt, inSweep, groundAt, HABITATS } from './layout.js';
import { Bot } from './bot.js';

export const BOT_NAMES = ['Nib', 'Sable', 'Pip', 'Juniper', 'Moss'];
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Game {
  constructor(opts = {}) {
    this.opts = opts;
    this.rand = rng((opts.seed ?? (Math.random() * 1e9)) + 17);
    this.me = 1;
    this.p = new Roach(1);
    this.p.assist.tough = !!opts.tough;
    this.p.shell = this.p.maxShell;
    this.fx = [];
    this.time = 0;
    this.stats = { crumbs: 0, banked: 0, feasts: 0, dodges: 0, perfects: 0, revives: 0, secrets: 0, cleared: 0, downs: 0, bestCombo: 0 };
    this.bankScore = 0; // score carried across colony hand-overs
    this.peers = new Map();
    this.bots = [];
    this.over = false; this.won = false; this.cause = '';
    this.combo = 0; this.comboT = 0;
    this.secrets = new Set();
    this.colony = new Colony({ seed: opts.seed ?? Math.floor(this.rand() * 1e9), stage: opts.stage ?? 0, goalMul: opts.goalMul ?? 1, calm: opts.calm, quick: opts.quick });
    this.colony.add(this.me, { coat: 0 });
    this.colony.goal = this.colony.goalFor(this.colony.stage);
    this.makeBots(opts.bots ?? T.botCount);
    this.enterStage();
    this.seen = this.colony.evSeq;
  }

  get L() { return this.colony.L; }
  get self() { return this.colony.members.get(this.me); }
  get coop() { return !!this.colony.mirror; }
  // Can anyone still come to help?
  get rescuable() { return this.coop ? this.peers.size > 0 : this.bots.length > 0 && this.botSaves < T.botRescuesPerStage; }
  get score() { return Math.min(T.maxScore, Math.round(this.bankScore + (this.self?.score ?? this.lastScore ?? 0))); }
  emit(type, data) { this.fx.push({ type, ...(data && typeof data === 'object' ? data : { v: data }) }); if (this.fx.length > 200) this.fx.shift(); }

  makeBots(n) {
    this.bots = [];
    for (let i = 0; i < n; i++) {
      const id = 100 + i;
      this.colony.add(id, { coat: i + 1, bot: true });
      const r = new Roach(id);
      r.name = BOT_NAMES[i % BOT_NAMES.length]; r.coat = (i % 5) + 1;
      this.bots.push({ r, ai: new Bot(31 + i * 7, { skill: 0.6 }) });
    }
  }

  spawnPoint(k) {
    const n = this.L.nest, a = k * 2.1;
    const x = n.x + Math.cos(a) * (k ? 4 : 0), z = n.z + Math.sin(a) * (k ? 4 : 0) - 2;
    return { x, z, y: groundAt(this.L, x, z, 6, 0) };
  }

  enterStage() {
    const c = this.colony;
    this.stage = c.stage;
    const s = this.spawnPoint(this.coop ? (this.self?.coat ?? 0) + 1 : 0);
    const yaw = Math.atan2(this.L.exit.x - s.x, this.L.exit.z - s.z);
    const keepGrit = this.p.grit;
    this.p.reset(s.x, s.y, s.z, yaw);
    this.p.grit = keepGrit;
    this.p.shell = this.p.maxShell; this.p.full = 1; this.p.breath = 1; this.p.stamina = 1;
    this.bots.forEach((b, i) => { const q = this.spawnPoint(i + 1); b.r.reset(q.x, q.y, q.z, yaw); b.r.shell = 3; b.ai.reset(); b.ai.idle = 1.5 + i; });
    this.drops = this.L.drops.map(d => ({ ...d, wait: 0 }));
    this.hitBy = new Set();
    this.loose = [];
    this.combo = 0;
    this.offer = null;
    this.chosen = false;
    this.botSaves = 0;
    this.sync(this.p);
    for (const b of this.bots) this.sync(b.r);
    this.emit('stage', { v: c.stage });
  }

  sync(r) {
    this.colony.pose(r.id, r.x, r.y, r.z, r.yaw, { down: r.down, out: r.out, strong: r.has('hauler'), royal: r.has('scent') });
    if (r === this.p && !this.coop && this.self) this.self.noBotSave = !this.rescuable;
  }

  // ---------------------------------------------------------------- hand-over
  attach(mirror, me) {
    this.bankScore = this.score;
    // Resuming the same seat: the hub still holds points we already banked.
    if (this.held && this.held.gen === mirror.gen && this.held.me === me) this.bankScore = Math.max(0, this.bankScore - Math.min(this.held.score, mirror.members.get(me)?.score ?? 0));
    this.held = null;
    this.colony = mirror; this.me = me; this.p.id = me; this.bots = []; this.peers.clear();
    this.lastScore = 0;
    this.seen = mirror.evSeq; this.wasHauling = false; this.fullWarned = false;
    const sameStage = mirror.stage === this.stage;
    if (sameStage) {
      // Stay where we are; only the shared larder changes hands.
      this.p.down = false; this.p.out = false; this.p.shell = Math.max(this.p.shell, 2); this.p.mercy = 2;
      this.hitBy = new Set(); this.loose = []; this.offer = null; this.chosen = false;
      this.sync(this.p);
    } else this.enterStage();
    this.emit('joined');
  }
  detach() {
    if (!this.coop) return;
    const old = this.colony;
    this.held = { gen: old.gen, me: this.me, score: this.self?.score ?? this.lastScore ?? 0 };
    this.bankScore = this.score; this.lastScore = 0;
    const stage = old.phase === 'forage' ? old.stage : Math.min(HABITATS.length - 1, old.stage + (old.phase === 'won' ? 0 : 1));
    this.colony = new Colony({ seed: Math.floor(this.rand() * 1e9), stage, goalMul: this.opts.goalMul ?? 1, quick: this.opts.quick });
    this.colony.cleared = old.cleared; this.colony.total = old.total;
    this.me = 1; this.p.id = 1; this.peers.clear();
    this.colony.add(1, { coat: 0 });
    if (old.phase === 'forage') this.colony.stock = Math.min(this.colony.goal - 1, Math.round((old.stock / old.goal) * this.colony.goal));
    this.makeBots(this.opts.bots ?? T.botCount);
    this.seen = this.colony.evSeq;
    if (stage === this.stage && old.phase === 'forage') {
      this.bots.forEach((b, i) => { const q = this.spawnPoint(i + 1); b.r.reset(q.x, q.y, q.z, Math.PI); b.r.shell = 3; });
      this.hitBy = new Set();
      this.sync(this.p);
    } else this.enterStage();
    this.emit('left');
  }

  clearInput() { this.p.clearInput(); }

  // ---------------------------------------------------------------- molting
  moltOffer() {
    if (this.offer) return this.offer;
    const pool = MOLTS.filter(m => !this.p.has(m.id));
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
    return (this.offer = out);
  }
  choose(i) {
    if (this.colony.phase !== 'molt' || this.chosen) return false;
    const m = this.moltOffer()[i];
    if (m) this.p.molts.add(m.id);
    this.p.grit = Math.min(T.gritMax, this.p.grit + (this.colony.success ? 1 : 0));
    this.chosen = true;
    this.colony.ready(this.me);
    this.emit('molt', { id: m?.id });
    return true;
  }

  award(pts) { if (pts > 0) this.colony.award(this.me, Math.round(pts)); }

  // ---------------------------------------------------------------- context action
  context() {
    const p = this.p, c = this.colony, me = this.self;
    if (!me) return { kind: 'none' };
    if (p.down) return { kind: p.grit > 0 ? 'struggle' : 'wait' };
    for (const m of this.others()) if (m.down && !m.out && d2(m, p) < T.reviveRadiusCm) return { kind: 'revive', m };
    if (me.haul >= 0) return { kind: 'drop', f: c.feasts[me.haul] };
    if (c.phase === 'forage') {
      let best = null, bd = T.actRadiusCm + T.feastRadiusCm;
      for (const f of c.feasts) if (f.on && Math.abs(f.y - p.y) < 6) { const d = d2(f, p); if (d < bd) { bd = d; best = f; } }
      if (best) return { kind: best.haulers.length ? 'help' : 'grab', f: best };
    }
    return { kind: 'hiss', ready: p.hissCd <= 0 };
  }
  *others() {
    if (this.coop) { for (const q of this.peers.values()) yield q; }
    else for (const b of this.bots) yield b.r;
  }

  act() {
    const p = this.p, c = this.colony, k = this.context();
    switch (k.kind) {
      case 'grab': case 'help':
        if (c.grab(this.me, k.f.i)) this.emit('grab', { x: k.f.x, y: k.f.y, z: k.f.z, help: k.kind === 'help' });
        else this.emit('refuse', 'grab');
        break;
      case 'drop': c.drop(this.me); this.emit('drop'); break;
      case 'revive': break;
      case 'hiss':
        if (p.hissCd > 0) { this.emit('refuse', 'hiss'); break; }
        p.hissCd = T.hissCooldownSec * (p.has('hiss') ? 0.5 : 1);
        c.hiss(this.me, p.has('hiss'));
        this.emit('hiss', { x: p.x, y: p.y, z: p.z, strong: p.has('hiss') });
        break;
    }
  }

  // ---------------------------------------------------------------- step
  step(dt, inp = noInput()) {
    if (this.over) return;
    const c = this.colony, p = this.p;
    this.time += dt;
    if (c.stage !== this.stage) this.enterStage();

    if (c.phase === 'molt') {
      if (!this.coop && !this.offer) this.moltOffer();
      // A live intermission can run out; take the first adaptation.
      if (this.coop && !this.chosen && c.phaseT > T.moltSec - 0.6) this.choose(0);
      c.step(dt);
      this.drain();
      if (c.stage !== this.stage) this.enterStage();
      return;
    }
    if (c.phase === 'won') { this.finish(true); return; }

    const me = this.self;
    if (!me) { c.step(dt); return; }
    this.lastScore = me.score;

    // Body
    const env = this.envFor(p, me);
    env.emit = (type, v) => this.emit(type, { v, x: p.x, y: p.y, z: p.z });
    if (p.down) this.stepDown(dt, inp);
    else if (p.out) {
      if (p.outT > T.rebornSec) this.reborn();
    } else if (inp.act) this.act();
    const frozen = me.exited && c.phase === 'migrate';
    p.step(dt, frozen ? noInput() : inp, env);
    this.leash(p, me);
    this.sync(p);

    if (!p.down && !p.out) {
      this.forage(dt, me);
      this.needs(dt);
      this.hazards(p, dt, true);
    }
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;

    for (const b of this.bots) this.stepBot(b, dt);
    for (const d of this.drops) if (d.wait > 0) d.wait -= dt;

    c.step(dt);
    this.drain();
  }

  envFor(r, m) {
    const c = this.colony, L = this.L;
    const f = m && m.haul >= 0 ? c.feasts[m.haul] : null;
    let swarm = false;
    const aura = r.has('scent') ? 2 : 1;
    for (const o of c.members.values()) {
      if (o.id === r.id || o.down || o.out || !o.placed) continue;
      if (d2(o, r) < T.swarmRadiusCm * (o.royal ? 2 : aura)) { swarm = true; break; }
    }
    let pushX = 0, pushZ = 0;
    L.lanes.forEach((lane, i) => {
      if (!lane.push) return;
      const sw = sweepAt(lane, c.t, i);
      if (inSweep(lane, sw, r.x, r.z) && !r.hidden) { if (lane.axis === 'x') pushX += sw.dir * 26; else pushZ += sw.dir * 26; }
    });
    if (r === this.p) { this.swarm = swarm; this.pushed = !!(pushX || pushZ); }
    return { L, haulMul: f ? c.haulMul(f) : 0, swarm, frenzy: c.frenzy > 0, carry: m?.carry ?? 0, pushX, pushZ, emit: () => {} };
  }

  leash(r, m) {
    if (!m || m.haul < 0) return;
    const f = this.colony.feasts[m.haul];
    const dx = r.x - f.x, dz = r.z - f.z, d = Math.hypot(dx, dz), max = T.haulLeashCm + 2.5;
    if (d > max) { r.x = f.x + (dx / d) * max; r.z = f.z + (dz / d) * max; }
  }

  forage(dt, me) {
    const c = this.colony, p = this.p, L = this.L;
    const reach = T.pickupRadiusCm * (p.has('scent') ? 3.2 : 1) * (c.frenzy > 0 ? 1.6 : 1);
    if (me.carry < p.cap) {
      for (let i = 0; i < c.crumbs.length; i++) {
        const k = c.crumbs[i];
        if (k.wait > 0) continue;
        const s = L.spots[k.spot];
        if (Math.abs(s.y - p.y) > 4.5 || d2(s, p) > reach) continue;
        const v = c.take(this.me, i);
        if (v) this.eat(v, s);
      }
    } else if (!this.fullWarned) {
      for (const k of c.crumbs) if (k.wait <= 0 && d2(L.spots[k.spot], p) < T.pickupRadiusCm) { this.fullWarned = true; this.emit('full'); break; }
    }
    for (const l of this.loose) {
      l.t += dt;
      if (!l.got && l.t > 0.8 && d2(l, p) < T.pickupRadiusCm + 1) { l.got = true; this.award(l.v * T.ptsBank); this.emit('recover', { x: l.x, y: l.y, z: l.z, v: l.v }); }
    }
    this.loose = this.loose.filter(l => !l.got && l.t < 15);

    if (me.carry > 0 && d2(p, L.nest) < T.nestRadiusCm) {
      const v = c.bank(this.me);
      if (v) { this.stats.banked += v; this.fullWarned = false; p.full = Math.min(1, p.full + 0.3); this.emit('bank', { v, x: p.x, y: p.y, z: p.z }); }
    }
    for (const d of this.drops) {
      if (d.wait > 0 || d2(d, p) > T.pickupRadiusCm + 1.5 || Math.abs(d.y - p.y) > 6) continue;
      if (L.swim) { if (p.breath > 0.85 && p.stamina > 0.8) continue; p.breath = 1; }
      else if (p.stamina > 0.9 && p.full > 0.8 && p.shell >= p.maxShell) continue;
      d.wait = T.dropRespawnSec;
      p.stamina = 1; p.full = Math.min(1, p.full + 0.25);
      if (!L.swim && p.shell < p.maxShell) p.shell++;
      this.emit('drink', { x: d.x, y: d.y, z: d.z });
    }
    const s = L.secret;
    if (!this.secrets.has(c.stage) && d2(s, p) < 5 && Math.abs(s.y - p.y) < 4) {
      this.secrets.add(c.stage); this.stats.secrets++;
      this.award(T.ptsSecret);
      p.grit = Math.min(T.gritMax, p.grit + 1);
      this.emit('secret', { x: s.x, y: s.y, z: s.z });
    }
    if (c.phase === 'migrate' && !me.exited && d2(p, L.exit) < T.exitRadiusCm) {
      if (c.leaveBy(this.me)) this.emit('exit', { x: p.x, y: p.y, z: p.z });
    }
  }

  eat(v, s) {
    const p = this.p;
    this.stats.crumbs += v;
    this.combo = Math.min(99, this.combo + 1); this.comboT = T.comboWindowSec;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    const mul = Math.min(T.comboMax, 1 + Math.floor(this.combo / 3));
    if (mul > 1) this.award((mul - 1) * T.ptsCrumb);
    p.full = Math.min(1, p.full + T.crumbFood * v);
    p.eaten += v;
    if (p.has('gut') && p.eaten >= 10) { p.eaten = 0; if (p.shell < p.maxShell) { p.shell++; this.emit('heal'); } }
    this.emit('crumb', { x: s.x, y: s.y, z: s.z, v, combo: this.combo, mul });
  }
  get mult() { return Math.min(T.comboMax, 1 + Math.floor(this.combo / 3)); }

  needs(dt) {
    const p = this.p, L = this.L, slow = p.has('gut') ? 0.5 : 1;
    const home = d2(p, L.nest) < T.nestRadiusCm + 2;
    if (this.colony.phase === 'forage' && !this.opts.calm) p.full = Math.max(0, p.full - (dt * slow) / T.fullnessDrainSec);
    if (p.full <= 0 && (p.starveT += dt) > T.starveEverySec) { p.starveT = 0; if (p.shell > 1) { p.shell--; this.emit('starve'); } }
    if (L.swim) {
      if (home) p.breath = Math.min(1, p.breath + dt * T.breathRefillPerSec);
      else if (this.colony.phase === 'forage') p.breath = Math.max(0, p.breath - (dt * slow) / T.breathSec);
      if (p.breath <= 0 && (p.drownT += dt) > T.drownEverySec) { p.drownT = 0; this.hurt(p, 1, 'drowning', null, true); }
    }
    if (home && p.shell < p.maxShell && (p.healT += dt) > T.nestHealEverySec) { p.healT = 0; p.shell++; this.emit('heal'); }
  }

  // ---------------------------------------------------------------- hazards
  hazards(r, dt, mine) {
    const c = this.colony, L = this.L;
    const seen = mine ? this.hitBy : (r.hitBy ||= new Set());
    for (const s of c.slams) {
      const key = 's' + s.id;
      if (s.t < s.warn || seen.has(key)) continue;
      seen.add(key);
      if (s.t > s.warn + 0.25) continue;
      const d = d2(s, r) - T.hurtRadiusCm * 0.5;
      if (r.y > s.y + 14) continue;
      if (d < s.r) {
        if (r.hidden && this.roofed(r)) { if (mine) this.emit('sheltered'); continue; }
        if (r.dodging && mine) { this.dodge(true, s); continue; }
        this.hurt(r, r.has('iron') ? 1 : T.slamDamage, L.slam, s);
      } else if (mine && d < s.r + T.nearMissCm) this.dodge(r.sinceDash < T.perfectDodgeSec + T.dashSec, s);
    }
    for (const h of c.hunters) {
      // Snapshots can straddle a short lunge, so live play also tests its path.
      const late = this.coop && h.state === 'rest' && h.st < 0.15;
      if (h.state !== 'lunge' && !late) continue;
      const key = 'h' + h.i + ':' + Math.round(h.lx) + ':' + Math.round(h.lz);
      if (seen.has(key)) continue;
      let reach = d2(h, r);
      if (this.coop) {
        const bx = h.x - Math.sin(h.yaw) * 7, bz = h.z - Math.cos(h.yaw) * 7, sx = h.lx - bx, sz = h.lz - bz;
        const u = clamp(((r.x - bx) * sx + (r.z - bz) * sz) / (sx * sx + sz * sz || 1), 0, 1);
        reach = Math.min(reach, Math.hypot(r.x - bx - sx * u, r.z - bz - sz * u));
      }
      if (reach < T.hunterHitCm + T.hurtRadiusCm && Math.abs(h.y - r.y) < 6) {
        seen.add(key);
        if (r.dodging) { if (mine) this.dodge(true, h); continue; }
        this.hurt(r, T.hunterDamage + (c.stage >= 2 && L.hunter === 'crab' ? 1 : 0), L.hunter, h);
      } else if (mine && h.target === this.me && (late || h.st > T.hunterLungeSec * 0.8) && d2(h, r) < 12) { seen.add(key); this.dodge(r.sinceDash < 0.6, h); }
    }
    L.lanes.forEach((lane, i) => {
      if (lane.push) return;
      const sw = sweepAt(lane, c.t, i);
      if (!sw || !sw.live) return;
      const key = 'w' + i + ':' + sw.n;
      if (seen.has(key) || r.y > L.base(r.x, r.z) + 8) return;
      if (inSweep(lane, sw, r.x, r.z, -1)) {
        seen.add(key);
        const src = lane.axis === 'z' ? { x: lane.at + (r.x < lane.at ? 3 : -3), z: r.z } : { x: r.x, z: lane.at + (r.z < lane.at ? 3 : -3) };
        this.hurt(r, 2, L.sweep, src);
      } else if (mine && inSweep(lane, sw, r.x, r.z, T.nearMissCm + 2) && ((lane.axis === 'z' ? r.z : r.x) - sw.pos) * sw.dir < 6 - (lane.len ?? 14)) {
        seen.add(key); this.dodge(r.sinceDash < 0.8, r);
      }
    });
    if (seen.size > 200) { const keep = [...seen].slice(-50); seen.clear(); keep.forEach(k => seen.add(k)); }
  }
  roofed(r) {
    // Only solid roofs stop a blow from above; foliage just hides you.
    return d2(r, this.L.nest) < T.nestRadiusCm + 3 || this.L.solids.some(s => s.y0 >= r.y + 2 && (s.shape === 'cyl' ? Math.hypot(r.x - s.x, r.z - s.z) < s.r : Math.abs(r.x - s.x) < s.hw && Math.abs(r.z - s.z) < s.hd));
  }

  dodge(perfect, src) {
    const p = this.p;
    this.stats.dodges++;
    if (perfect) this.stats.perfects++;
    this.award(perfect ? T.ptsPerfect : T.ptsNearMiss);
    p.stamina = Math.min(1, p.stamina + (p.has('sprinter') ? 1 : perfect ? 0.5 : 0.25));
    if (p.has('sprinter') && p.shell < p.maxShell) p.shell++;
    this.emit(perfect ? 'perfect' : 'nearmiss', { x: p.x, y: p.y, z: p.z });
  }

  hurt(r, dmg, cause, src, force = false) {
    const mine = r === this.p;
    if (r.down || r.out) return false;
    if (!force && r.mercy > 0) return false;
    if (mine && this.opts.god) return false;
    const m = this.colony.members.get(r.id);
    if (!force && (this.colony.frenzy > 0 || (m && m.shieldT > 0))) { if (mine) this.emit('blocked'); r.mercy = 0.5; return false; }
    if (mine && !force && F.lastStand && dmg >= r.shell && r.shell > r.maxShell / 2) dmg = r.shell - 1;
    if (!mine) dmg = 1;
    r.shell = Math.max(0, r.shell - dmg);
    r.mercy = F.mercy ? T.mercySec : 0.2;
    if (src) {
      const dx = r.x - src.x, dz = r.z - src.z, d = Math.hypot(dx, dz) || 1;
      r.kx = (dx / d) * T.knockbackCmS * 1.5; r.kz = (dz / d) * T.knockbackCmS * 1.5;
      if (r.climb) r.unclimb();
    }
    if (m && m.haul >= 0) this.colony.drop(r.id);
    if (mine) { this.combo = 0; this.cause = cause; this.emit('hurt', { v: dmg, cause, x: r.x, y: r.y, z: r.z, sx: src?.x, sz: src?.z }); }
    if (r.shell <= 0) {
      const carried = m?.carry ?? 0;
      r.down = true; r.downT = 0; r.struggle = 0; r.gliding = false; r.dashT = 0;
      if (r.climb) r.unclimb();
      r.clearInput();
      this.sync(r);
      if (mine) {
        this.stats.downs++;
        const lost = Math.ceil(carried / 2);
        if (lost) for (let i = 0; i < Math.min(lost, 6); i++) {
          const a = (i / 6) * 6.283;
          const x = clamp(r.x + Math.cos(a) * 9, -105, 105), z = clamp(r.z + Math.sin(a) * 9, -105, 105);
          this.loose.push({ x, z, y: groundAt(this.L, x, z, r.y + 2), v: Math.ceil(lost / Math.min(lost, 6)), t: 0 });
        }
        this.emit('down', { cause, x: r.x, y: r.y, z: r.z });
      }
    }
    return true;
  }

  stepDown(dt, inp) {
    const p = this.p;
    if (this.colony.phase !== 'forage') { this.rise(2); return; }
    const trying = inp.actHeld || inp.leapHeld || inp.act || inp.leap;
    if (p.grit > 0 && p.downT > 0.6) {
      if (trying || this.opts.autoStruggle) p.struggle += dt / T.struggleSec;
      if (inp.act || inp.leap) p.struggle += 0.2;
    }
    if (p.grit > 0 && (p.struggle >= 1 || p.downT > T.downedSec)) {
      p.grit--; this.rise(this.p.maxShell); this.emit('struggle');
      return;
    }
    if (p.grit <= 0 && p.downT > (this.rescuable || this.coop ? T.downedSec : 2.5)) {
      // Hold on a little longer while someone is on the way.
      const coming = this.rescuable && [...this.others()].some(o => !o.down && !o.out && d2(o, p) < 40);
      if (coming && p.downT < T.downedSec + 5) return;
      if (this.coop && this.peers.size > 0) { p.down = false; p.out = true; p.outT = 0; this.sync(p); this.emit('out'); }
      else this.finish(false);
    }
  }
  rise(shell) {
    const p = this.p;
    p.down = false; p.out = false; p.shell = Math.min(p.maxShell, shell); p.mercy = 2.2; p.struggle = 0;
    p.full = Math.max(p.full, 0.5); p.breath = Math.max(p.breath, 0.6); p.stamina = 1;
    this.sync(p);
  }
  reborn() {
    const s = this.spawnPoint(1), p = this.p;
    p.reset(s.x, s.y, s.z, Math.PI);
    p.grit = 1;
    this.rise(p.maxShell);
    this.emit('reborn');
  }

  finish(won) {
    if (this.over) return;
    this.lastScore = this.self?.score ?? this.lastScore ?? 0;
    this.over = true; this.won = won;
    this.emit(won ? 'won' : 'over', { cause: this.cause });
  }

  // ---------------------------------------------------------------- colony events
  drain() {
    const c = this.colony;
    for (const e of c.events) {
      if (e.n <= this.seen) continue;
      this.seen = e.n;
      const mine = e.by === this.me;
      switch (e.type) {
        case 'revive':
          if (mine && this.p.down) { if (!this.coop) this.botSaves++; this.rise(Math.ceil(this.p.maxShell / 2)); this.emit('revived', { by: this.nameOf(e.v) }); }
          else {
            const b = this.bots.find(b => b.r.id === e.by);
            if (b) { b.r.down = false; b.r.shell = 3; b.r.mercy = 2; }
            if (e.v === this.me) { this.stats.revives++; this.emit('rescued', { name: this.nameOf(e.by), x: e.x, z: e.z }); }
          }
          break;
        case 'deliver':
          if (mine || this.wasHauling) { const food = T.feastValue + (e.v > 1 ? 4 : 0); this.stats.feasts++; this.stats.banked += food; this.emit('deliver', { v: food, n: e.v, x: e.x, z: e.z }); }
          else this.emit('allyDeliver', { name: this.nameOf(e.by), x: e.x, z: e.z });
          break;
        case 'clear': this.stats.cleared++; this.emit('clear', { v: e.v }); break;
        case 'bank': if (!mine) this.emit('allyBank', { v: e.v, x: e.x, z: e.z }); break;
        case 'hiss': if (!mine) this.emit('allyHiss', { x: e.x, z: e.z, name: this.nameOf(e.by) }); break;
        case 'notice': case 'wind': case 'lunge': this.emit(e.type, { x: e.x, z: e.z, v: e.v, mine }); break;
        case 'slam': case 'impact': case 'frenzy': case 'late': case 'overrun': case 'spawnFeast':
          this.emit(e.type, { x: e.x, z: e.z, v: e.v }); break;
      }
    }
    this.wasHauling = (this.self?.haul ?? -1) >= 0;
  }
  nameOf(id) {
    if (id === this.me) return 'You';
    return this.peers.get(id)?.name ?? this.bots.find(b => b.r.id === id)?.r.name ?? 'A nestmate';
  }

  // ---------------------------------------------------------------- bots
  stepBot(b, dt) {
    const r = b.r, c = this.colony, m = c.members.get(r.id);
    if (!m) return;
    if (r.down) {
      r.step(dt, noInput(), { L: this.L, emit: () => {} });
      if (r.downT > 12 || c.phase !== 'forage') { r.down = false; r.shell = 3; r.mercy = 2; }
      this.sync(r);
      return;
    }
    const inp = b.ai.think(this, r, m, dt);
    const env = this.envFor(r, m);
    env.speedMul = this.p.down || b.ai.task?.kind === 'fetch' ? 1.25 : m.haul >= 0 ? 1.1 : T.botSpeedMul;
    env.noClimb = !b.ai.climbs;
    r.step(dt, inp, env);
    this.leash(r, m);
    this.sync(r);
    if (m.carry < T.botCarry) for (let i = 0; i < c.crumbs.length; i++) {
      const k = c.crumbs[i];
      if (k.wait > 0 || (k.spot < this.L.trail && c.t < 40)) continue;
      const s = this.L.spots[k.spot];
      if (Math.abs(s.y - r.y) < 3 && d2(s, r) < T.pickupRadiusCm) c.take(r.id, i);
    }
    if (m.carry && d2(r, this.L.nest) < T.nestRadiusCm) c.bank(r.id);
    if (c.phase === 'migrate') c.leaveBy(r.id);
    this.hazards(r, dt, false);
  }
}
