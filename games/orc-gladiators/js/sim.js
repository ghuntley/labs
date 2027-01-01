// The arena simulation. Runs identically in the browser (solo) and on the hub (shared). No DOM.
import { T, F } from './tuning.js';
import { CLASSES, COMMON, BUFFS, FOES, SKILLS, WAVES, UPGRADES, MAX_RANK, TRINKETS, TRINKET_SLOTS, SCROLLS, BOONS, DIFFICULTY, BOT_NAMES, MAX_LEVEL, TALENT_LEVELS, xpFor } from './data.js';
import { clamp, dist, angleTo, turn, rng, inShape, TAU } from './util.js';
import { botThink, botShop } from './bots.js';

export const GATES = [Math.PI, Math.PI / 2, -Math.PI / 2]; // north (-z), east, west
export const gatePos = (i, r = T.gateRadiusM) => ({ x: Math.sin(GATES[i]) * r, z: Math.cos(GATES[i]) * r });
export const HOME = { x: 0, z: 14 };
const DEG = Math.PI / 180;
export const kit = cls => [...CLASSES[cls].abilities, ...COMMON];
export const SLOT = { lash: 6, roll: 7, potion: 8, scroll: 9 };

export class Arena {
  constructor({ seed = 1, diff = 1, wave = 0, party = 4, quick = false } = {}) {
    this.seed = seed >>> 0; this.rand = rng(this.seed);
    this.diff = clamp(diff | 0, 0, DIFFICULTY.length - 1);
    this.party = party; this.quick = quick;
    this.t = 0; this.nextId = 1;
    this.units = []; this.byId = new Map();
    this.teles = []; this.zones = []; this.shots = []; this.events = [];
    this.wave = 0; this.phase = 'prep'; this.phaseT = T.firstPrepS; this.fightT = 0;
    this.level = 1; this.xp = 0;
    this.queue = []; this.spawnT = 0; this.waveTotal = 0; this.killed = 0;
    this.favour = 20; this.spot = { x: 0, z: 0, t: 0 }; this.roars = 0;
    this.score = 0; this.grades = []; this.plan = WAVES.map(v => this.rand.int(v.length));
    this.gatesOpen = 0; this.boss = 0; this.xpScale = 1;
    this.stats = { kills: 0, interrupts: 0, deaths: 0, dodges: 0 };
    if (wave > 0) this.skipTo(wave);
    if (quick) this.phaseT = 1.5;
  }

  // ------------------------------------------------------------ setup
  emit(e, o = {}) { o.e = e; this.events.push(o); return o; }
  get heroes() { return this.units.filter(u => u.hero); }
  get foes() { return this.units.filter(u => u.team === 1 && !u.dead); }
  get D() { return DIFFICULTY[this.diff]; }
  waveDef(i = this.wave) { const v = WAVES[Math.min(i, WAVES.length - 1)]; return v[this.plan[Math.min(i, WAVES.length - 1)]]; }
  unit(id) { return this.byId.get(id); }

  skipTo(w) {
    this.wave = clamp(w, 0, WAVES.length - 1);
    this.level = clamp(1 + this.wave, 1, MAX_LEVEL); this.xp = 0;
  }

  newId() { const id = this.nextId++; if (this.nextId > 60000) this.nextId = 100; return id; }
  add(u) {
    u.id = this.newId();
    Object.assign(u, { buffs: [], dead: false, target: 0, cast: null, swingT: 0.5, vx: 0, vz: 0, shield: 0, moving: false, ...u });
    this.units.push(u); this.byId.set(u.id, u); return u;
  }
  remove(u) { this.byId.delete(u.id); this.units.splice(this.units.indexOf(u), 1); }

  addHero(cls, { name = '', bot = false, owner = 0, pilot = false } = {}) {
    cls = clamp(cls | 0, 0, CLASSES.length - 1);
    const n = this.heroes.length, a = (n - 1.5) * 0.5;
    const h = this.add({
      hero: true, team: 0, cls, pilot, name: name || BOT_NAMES[(n + this.seed) % BOT_NAMES.length], bot, owner, r: T.bodyRadiusM,
      x: HOME.x + Math.sin(a) * 6, z: HOME.z - Math.abs(a) * 2, face: Math.PI, hp: 1, maxHp: 1, res: 0, cp: 0,
      cds: new Array(10).fill(0), gcd: 0, gold: 40, weapon: 0, armorR: 0, draught: 0, trinkets: [], boons: [], talents: [-1, -1, -1],
      scrolls: [1, 0, 0], offer: null, ready: false, auto: false, inv: 0, warp: 0, queued: null, force: null,
      meter: { dmg: 0, heal: 0, taken: 0, kills: 0 }, camp: { x: 0, z: 0, t: 0 }, revive: 0, phoenix: false, ai: { t: 0 }, lastHurt: '', streak: 0, streakT: 0,
    });
    if (this.wave > 0) this.outfit(h);
    this.recalc(h); h.hp = h.maxHp; h.res = CLASSES[cls].res === 'rage' ? 0 : 100;
    return h;
  }
  /** Give a late arrival a build in keeping with the wave reached. */
  outfit(h) {
    h.gold = 40 + this.wave * 150;
    for (let i = 0; i < this.wave; i++) h.boons.push(this.rollOffer(i)[this.rand.int(3)]);
    h.boons = h.boons.filter(b => !BOONS[b].gold);
    botShop(this, h, true);
  }
  fillBots() {
    const hs = this.heroes;
    const bots = hs.filter(h => h.bot);
    while (this.heroes.length > this.party && bots.length) this.remove(bots.pop());
    while (this.heroes.length < this.party) {
      const have = this.heroes.map(h => h.cls);
      const cls = [0, 3, 2, 1].find(c => !have.includes(c)) ?? this.rand.int(4);
      const used = new Set(this.heroes.map(h => h.name));
      const name = BOT_NAMES.find((n, i) => !used.has(n) && i >= (this.seed % 5)) || BOT_NAMES.find(n => !used.has(n));
      const b = this.addHero(cls, { bot: true, name });
      botShop(this, b);
    }
  }

  has(h, tal) { return h.tal?.has(tal); }
  recalc(h) {
    const C = CLASSES[h.cls], s = { power: 0, hp: 0, crit: 0.05 + (C.crit || 0), haste: 0, armor: C.armor, leech: 0, cdr: 0, regen: 0, speed: 0, rollCdr: 0, killHeal: 0, critDmg: 0, slayer: 0, execute: 0, greed: 0, thorns: 0 };
    h.procs = new Set();
    for (const src of [...h.boons.map(i => BOONS[i]), ...h.trinkets.map(i => TRINKETS[i])]) {
      for (const k in s) if (src[k]) s[k] += src[k];
      if (src.proc) h.procs.add(src.proc);
    }
    h.tal = new Set(h.talents.map((c, i) => c >= 0 ? C.talents[i][c].id : null).filter(Boolean));
    const L = this.level - 1;
    s.power = C.power * (1 + L * 0.10) * (1 + s.power + h.weapon * 0.09);
    s.armor = Math.min(0.7, s.armor + h.armorR * 0.02);
    s.cdr = Math.min(0.5, s.cdr);
    const maxHp = Math.round(C.hp * (1 + L * 0.12) * (1 + s.hp + h.armorR * 0.08));
    h.hp = h.dead ? 0 : Math.max(1, Math.round(h.hp / h.maxHp * maxHp)); h.maxHp = maxHp;
    h.s = s;
    h.kit = kit(h.cls).map(a => this.modAbility(h, a));
  }
  modAbility(h, a) {
    const m = { ...a }, t = id => h.tal.has(id);
    if (a.range === undefined) m.range = CLASSES[h.cls].range;
    switch (a.id) {
      case 'cleave': if (t('massacre')) { m.cost -= 10; m.radius += 2; } break;
      case 'rush': if (t('juggernaut')) m.cd = 5; break;
      case 'avatar': if (t('endless')) { m.dur += 6; m.cd -= 20; } break;
      case 'step': if (t('nightstalker')) { m.cd = 5; m.cost = -30; } break;
      case 'fan': if (t('plague')) m.radius += 2; break;
      case 'pierce': if (t('deadeye')) { m.cast *= 0.7; m.crit = 0.2; } break;
      case 'quick': if (t('fletcher')) { m.cost -= 8; m.dmg *= 1.25; } break;
      case 'volley': if (t('barrage')) { m.count += 3; m.cd -= 2; } break;
      case 'leap': if (t('trapper')) m.cd = 7; break;
      case 'rain': if (t('wildfire')) { m.radius *= 1.5; m.cd -= 15; } break;
      case 'mend': if (t('riptide')) { m.cast = 0; m.cd = 3; m.heal *= 1.2; } break;
      case 'wolves': if (t('alpha')) m.count = 3; break;
      case 'ancestors': if (t('rebirth')) m.cd -= 15; break;
      case 'potion': m.cd = T.potionCooldownS - h.draught * 4; break;
      case 'roll': m.cd = T.rollCooldownS * Math.max(0.4, 1 - h.s.rollCdr); break;
    }
    return m;
  }

  // ------------------------------------------------------------ buffs
  buff(u, id) { return u.buffs.find(b => b.id === id); }
  addBuff(u, id, dur, src = 0, pow = 0) {
    const def = BUFFS[id]; dur = dur ?? def.dur;
    if (u.dead) return;
    if (def.stun && u.def?.boss) return;
    let b = u.buffs.find(b => b.id === id && (!def.dot || b.src === src));
    if (!b) { b = { id, src, t: 0, tick: 1 }; u.buffs.push(b); }
    b.t = b.dur = Math.max(dur, b.t); b.pow = pow || b.pow || 0;
    if (def.stun && u.cast) {
      if (u.hero || u.cast.kick) this.interrupt(u, this.unit(src));
      else { u.cast = null; this.teles = this.teles.filter(q => q.src !== u.id); }
    }
    return b;
  }
  dropBuff(u, id) { const i = u.buffs.findIndex(b => b.id === id); if (i >= 0) u.buffs.splice(i, 1); }
  mod(u, k) { let v = 0; for (const b of u.buffs) v += BUFFS[b.id][k] || 0; return v; }
  stunned(u) { return u.buffs.some(b => BUFFS[b.id].stun); }
  rooted(u) { return u.buffs.some(b => BUFFS[b.id].root || BUFFS[b.id].stun); }
  speedOf(u) {
    if (this.rooted(u)) return 0;
    const base = u.hero ? T.runSpeedMps * (1 + u.s.speed) : u.def.speed;
    return base * Math.max(0.3, 1 + this.mod(u, 'speed'));
  }
  hasteOf(u) { return 1 + (u.hero ? u.s.haste : 0) + this.mod(u, 'haste'); }

  tickBuffs(u, dt) {
    for (let i = u.buffs.length - 1; i >= 0; i--) {
      const b = u.buffs[i]; if (!b) continue;
      const d = BUFFS[b.id];
      b.t -= dt;
      if (d.dot || d.dotPct) {
        b.tick -= dt;
        if (b.tick <= 0) {
          b.tick += 1;
          const src = this.unit(b.src);
          if (d.dot) this.damage(src, u, d.dot * b.pow, { dot: true, ab: b.id });
          else this.damage(src, u, d.dotPct * u.maxHp * this.D.dmg, { dot: true, pure: true, ab: b.id });
          if (u.dead) return;
        }
      }
      if (b.t <= 0) { const j = u.buffs.indexOf(b); if (j >= 0) u.buffs.splice(j, 1); }
    }
  }

  // ------------------------------------------------------------ damage & healing
  damage(src, dst, amt, o = {}) {
    if (!dst || dst.dead || amt <= 0) return 0;
    if (dst.inv > 0) { if (!o.dot) this.emit('miss', { d: dst.id, s: src?.id || 0 }); return 0; }
    let crit = false;
    if (src?.hero) {
      amt *= (1 + this.mod(src, 'dealt') + (this.has(src, 'phantom') && this.buff(src, 'veil') ? 0.5 : 0)) * (src.bot && !src.pilot ? T.allyPower : 1);
      if (dst.def && (dst.def.elite || dst.def.boss)) amt *= 1 + src.s.slayer;
      if (dst.hp < dst.maxHp * 0.3) amt *= 1 + src.s.execute;
      if (!o.dot) {
        const sure = o.strike && this.buff(src, 'ambush');
        if (sure) this.dropBuff(src, 'ambush');
        crit = !!sure || this.rand() < src.s.crit + (o.crit || 0);
        if (crit) amt *= T.critMult + src.s.critDmg;
      }
    } else if (src) amt *= 1 + this.mod(src, 'dealt');
    if (!o.dot) amt *= 1 + (this.rand() * 2 - 1) * T.variancePct / 100;
    if (dst.hero) {
      const dodge = this.mod(dst, 'dodge');
      if (dodge && !o.dot && !o.aoe && this.rand() < dodge) { this.emit('miss', { d: dst.id, s: src?.id || 0 }); return 0; }
      if (!o.pure) amt *= 1 - dst.s.armor;
    }
    amt *= Math.max(0.1, 1 + this.mod(dst, 'taken'));
    if (o.aoe && dst.hero && dst.bot && !dst.pilot) amt *= 0.8;
    if (dst.guard !== undefined) { amt *= dst.guard; if (amt <= 0) return 0; }
    amt = Math.max(1, Math.round(amt));
    let left = amt;
    if (dst.shield > 0) { const a = Math.min(dst.shield, left); dst.shield -= a; left -= a; }
    // the Warden will not fall before his last stand
    if (dst.def?.final && !dst.stood && dst.hp - left <= 0) { left = Math.max(0, dst.hp - 1); this.lastStand(dst); }
    dst.hp -= left;
    const owner = src?.hero ? src : src?.master ? this.unit(src.master) : null;
    if (owner && dst.team === 1) {
      owner.meter.dmg += amt;
      this.threat(dst, src, amt * (src.hero ? CLASSES[src.cls].threat : 1.5));
      const leech = src.hero ? src.s.leech + this.mod(src, 'leech') : 0;
      if (leech > 0) this.heal(src, src, amt * leech, true);
      if (!o.dot && !o.proc && src.hero) {
        if (crit && src.procs.has('ember')) this.addBuff(dst, 'burn', 4, src.id, src.s.power);
        if (src.procs.has('storm') && this.t > (src.stormT || 0) && this.rand() < 0.15) {
          src.stormT = this.t + 1.5;
          const near = this.foesNear(dst, 8).slice(0, 3);
          this.emit('chain', { s: src.id, ids: near.map(f => f.id), k: 'storm' });
          for (const f of near) if (f !== dst) this.damage(src, f, src.s.power * 0.8, { proc: true });
        }
      }
    }
    if (dst.hero) {
      dst.meter.taken += amt; dst.hurtT = this.t;
      if (src) dst.lastHurt = o.name || src.def?.name || '';
      if (CLASSES[dst.cls].res === 'rage' && !o.dot) dst.res = Math.min(100, dst.res + 4);
      if (dst.revive) dst.revive = Math.max(0, dst.revive - 0.3);
      if (src && !src.dead && src.team === 1 && dst.s.thorns && !o.dot && !o.aoe) this.damage(dst, src, dst.s.power * dst.s.thorns * 0.5, { proc: true, dot: true });
    }
    this.emit('hit', { s: src?.id || 0, d: dst.id, n: amt, c: crit ? 1 : 0, k: o.dot ? 1 : o.heavy ? 2 : 0 });
    if (o.out) o.out.crit = crit;
    if (dst.hp <= 0) this.kill(dst, src);
    return amt;
  }
  heal(src, dst, amt, quiet = false) {
    if (!dst || dst.dead || amt <= 0) return 0;
    const n = Math.round(Math.min(amt, dst.maxHp - dst.hp));
    if (n <= 0) return 0;
    dst.hp += n;
    if (src?.hero) {
      src.meter.heal += n;
      if (!quiet) for (const f of this.foes) if (f.threat[dst.id] !== undefined) this.threat(f, src, n * 0.3);
    }
    if (!quiet || n > dst.maxHp * 0.04) this.emit('heal', { s: src?.id || 0, d: dst.id, n });
    return n;
  }
  threat(f, src, v) {
    if (!f.threat || !src) return;
    f.threat[src.id] = (f.threat[src.id] || 0) + v;
  }
  kill(u, src) {
    if (u.hero && u.procs.has('phoenix') && !u.phoenix) {
      u.phoenix = true; u.hp = Math.round(u.maxHp * 0.5); u.inv = 2; u.buffs = u.buffs.filter(b => !BUFFS[b.id].bad);
      this.emit('rebirth', { d: u.id }); return;
    }
    const stings = u.buffs.filter(b => b.id === 'sting');
    u.hp = 0; u.dead = true; u.cast = null; u.buffs = []; u.shield = 0; u.deadT = this.t; u.force = null; u.queued = null; u.revive = 0;
    this.emit('die', { d: u.id, s: src?.id || 0 });
    if (u.hero) {
      this.stats.deaths++; u.auto = false;
      for (const f of this.foes) { delete f.threat[u.id]; if (f.target === u.id) f.target = 0; }
      return;
    }
    this.teles = this.teles.filter(t => t.src !== u.id || t.locked);
    if (u.team !== 1) return;
    this.killed++; this.stats.kills++;
    const k = src?.hero ? src : src?.master ? this.unit(src.master) : null;
    if (k) {
      k.meter.kills++;
      if (k.s.killHeal) this.heal(k, k, k.maxHp * k.s.killHeal, true);
      if (this.has(k, 'bloodlust')) { this.heal(k, k, k.maxHp * 0.05, true); const b = this.buff(k, 'frenzy'); if (b) b.t += 2; }
      k.streak = this.t - k.streakT < 4 ? k.streak + 1 : 1; k.streakT = this.t;
      if (k.streak >= 3 && k.streak % 3 === 0) { this.emit('streak', { s: k.id, n: k.streak }); this.addFavour(6, k); }
    }
    this.addFavour(T.favourPerKill * (u.def.elite ? 4 : u.def.boss ? 10 : 1) * (k && !k.bot ? 1.3 : 0.8), k);
    if (!u.add) for (const h of this.heroes) h.gold += Math.round((u.def.elite ? 10 : u.def.boss ? 0 : 1) * (1 + h.s.greed));
    this.gainXp(u.def.xp * (u.add ? 0.3 : 1) * this.xpScale);
    for (const b of stings) {
      for (const f of this.foesNear(u, 12).slice(0, 2)) { this.addBuff(f, 'sting', 8, b.src, b.pow); this.emit('shot', { s: u.id, d: f.id, k: 'venom', t: 0.3 }); }
    }
    if (u.def.boss) {
      this.boss = 0; this.score += 1500;
      for (const f of this.foes) { f.hp = 0; f.dead = true; f.deadT = this.t; f.cast = null; this.emit('die', { d: f.id, s: 0 }); }
      this.queue = []; this.teles = []; this.zones = this.zones.filter(z => z.team === 0);
    }
  }
  foesNear(p, r) { return this.units.filter(u => u.team === 1 && !u.dead && dist(u, p) <= r + u.r).sort((a, b) => dist(a, p) - dist(b, p)); }
  alliesNear(p, r) { return this.units.filter(u => u.team === 0 && u.hero && !u.dead && dist(u, p) <= r + u.r); }
  weakest(p, r = 99) {
    let best = null, v = 2;
    for (const h of this.alliesNear(p, r)) { const f = h.hp / h.maxHp; if (f < v) { v = f; best = h; } }
    return best;
  }

  gainXp(n) {
    if (this.level >= MAX_LEVEL) return;
    this.xp += n;
    while (this.level < MAX_LEVEL && this.xp >= xpFor(this.level)) {
      this.xp -= xpFor(this.level); this.level++;
      for (const h of this.heroes) { this.recalc(h); if (!h.dead) { h.hp = h.maxHp; if (CLASSES[h.cls].res !== 'rage') h.res = 100; } }
      this.emit('level', { n: this.level });
    }
    if (this.level >= MAX_LEVEL) this.xp = 0;
  }
  addFavour(n, h) {
    if (!F.favour || this.phase !== 'fight') return;
    if (n > 0 && h) n *= 1 + h.s.greed;
    this.favour = clamp(this.favour + n, 0, 100);
    if (this.favour >= 100) {
      this.favour = 0; this.roars++; this.score += 250;
      for (const a of this.heroes) if (!a.dead) { this.addBuff(a, 'roar', T.roarS); this.heal(null, a, a.maxHp * 0.25); a.gold += 25; }
      this.emit('roar');
    }
  }

  // ------------------------------------------------------------ hero actions
  /** Why an ability can't be used now, or '' if it can. Shared with the client's prediction. */
  check(h, slot, tid, slack = 0) {
    const a = h.kit[slot];
    if (!a) return 'unknown';
    if (h.dead) return 'You are dead';
    if (this.level < a.lvl) return `Requires level ${a.lvl}`;
    if (this.stunned(h)) return 'You are stunned';
    if (h.cds[slot] > 0.05) return 'Not ready yet';
    if (a.cost > 0 && h.res < a.cost) return `Not enough ${CLASSES[h.cls].res}`;
    if (a.finisher && h.cp < 1) return 'No combo points';
    if (a.kind === 'scroll') {
      const i = h.scrolls.findIndex(n => n > 0);
      if (i < 0) return 'No war scrolls';
      if (this.pickScroll(h) < 0) return 'No one to raise';
    }
    if (a.kind === 'potion' && h.hp >= h.maxHp) return 'Already at full health';
    if (needsTarget(a)) {
      const t = this.unit(tid);
      if (!t || t.dead || t.team === h.team) return 'No target';
      const d = dist(h, t) - t.r;
      if (d > a.range + slack) return 'Out of range';
    }
    return '';
  }
  pickScroll(h) {
    const fallen = this.heroes.some(o => o.dead);
    if (h.scrolls[1] > 0 && fallen) return 1;
    if (h.scrolls[0] > 0) return 0;
    if (h.scrolls[2] > 0) return 2;
    return -1;
  }

  use(h, slot, tid = h.target, arg = 0) {
    const a = h.kit[slot];
    if (!a || h.dead) return false;
    const onGcd = a.gcd !== false;
    if ((onGcd && (h.gcd > 0 || h.cast)) || h.force) {
      if (F.queue && !h.bot && (h.cast ? h.cast.dur - h.cast.t : h.gcd) * 1000 <= T.queueMs) { h.queued = { slot, tid, arg, t: T.queueMs / 1000 + 0.1 }; return true; }
      return false;
    }
    const why = this.check(h, slot, tid, h.bot ? 0.3 : T.rangeSlackM);
    if (why) { if (!h.bot) this.emit('no', { s: h.id, why, slot }); return false; }
    const haste = this.hasteOf(h);
    if (onGcd) h.gcd = h.gcdMax = T.gcdS / haste * (h.cls === 1 ? 0.85 : 1);
    if (needsTarget(a)) { h.target = tid; h.auto = true; const t = this.unit(tid); if (h.bot || F.autoFace) h.face = angleTo(h, t); }
    if (a.cast) {
      h.cast = { slot, id: a.id, t: 0, dur: a.cast / haste, tid };
      this.emit('castStart', { s: h.id, k: a.id, d: tid });
      return true;
    }
    this.fire(h, slot, tid, arg);
    return true;
  }
  cancelCast(h) { if (h.cast) { h.cast = null; h.gcd = Math.min(h.gcd, 0.2); this.emit('castStop', { s: h.id }); } }

  pay(h, slot) {
    const a = h.kit[slot];
    const gain = a.cost < 0 ? -a.cost * (1 + h.s.regen) : -a.cost;
    h.res = clamp(h.res + gain, 0, 100);
    if (a.cd) h.cds[slot] = a.cd * (slot > 6 ? 1 : 1 - h.s.cdr);
    if (a.cp) h.cp = Math.min(5, h.cp + a.cp);
  }

  strike(h, t, mult, a, o = {}) {
    if (o.n > 4) mult *= Math.sqrt(4 / o.n);
    const out = {};
    const n = this.damage(h, t, h.s.power * mult, { crit: a.crit, heavy: mult >= 2, out, ab: a.id, ...o });
    if (a.dot && !t.dead) this.addBuff(t, a.dot, undefined, h.id, h.s.power * (a.dot === 'venom' && this.has(h, 'plague') ? 2 : 1));
    return { n, crit: out.crit };
  }
  shoot(h, t, a, mult, delay = 0) {
    const time = clamp(dist(h, t) / (a.proj === 'bolt' ? 40 : 55), 0.08, 0.6) + delay;
    this.emit('shot', { s: h.id, d: t.id, k: a.proj, t: time });
    this.shots.push({ at: this.t + time, fn: () => { if (!t.dead) this.strike(h, t, mult, a, { strike: true }); } });
  }
  warpTo(h, x, z, dur = 0, kind = 'blink') {
    const p = this.clampPos(x, z);
    h.warp = (h.warp + 1) & 255;
    if (dur > 0) h.force = { x0: h.x, z0: h.z, x1: p.x, z1: p.z, t: 0, dur, kind };
    else { h.x = p.x; h.z = p.z; }
    this.emit('warp', { s: h.id, x: p.x, z: p.z, t: dur, k: kind });
  }
  clampPos(x, z, r = T.arenaRadiusM) { const d = Math.hypot(x, z); return d > r ? { x: x / d * r, z: z / d * r } : { x, z }; }

  fire(h, slot, tid, arg) {
    const a = h.kit[slot], t = this.unit(tid);
    if (needsTarget(a) && (!t || t.dead)) return;
    this.pay(h, slot);
    this.emit('act', { s: h.id, k: a.id, d: t?.id || 0, slot });
    switch (a.kind) {
      case 'strike': {
        let mult = a.dmg, cp = 0;
        if (a.finisher) { cp = h.cp; mult = a.dmg * (0.6 + cp * 1.05); h.cp = 0; }
        const hits = a.hits || 1; let crit = false;
        for (let i = 0; i < hits; i++) {
          const go = () => {
            if (t.dead) return;
            const r = this.strike(h, t, mult / hits * (hits > 1 ? 1.15 : 1), a, { strike: true, heavy: !!a.finisher });
            if (r.crit && !crit && a.id === 'cut' && this.has(h, 'serrated')) h.cp = Math.min(5, h.cp + 1);
            crit ||= r.crit;
          };
          if (i === 0) go(); else this.shots.push({ at: this.t + 0.12, fn: go });
        }
        if (a.id === 'hew' && this.has(h, 'bloodthirst')) this.heal(h, h, h.maxHp * 0.03);
        if (a.finisher && t.dead && this.has(h, 'opportunist')) h.cp = 2;
        break;
      }
      case 'charge': {
        const d = dist(h, t), ang = angleTo(t, h), stop = t.r + 1.2;
        const land = () => {
          if (t.dead || h.dead) return;
          this.strike(h, t, a.dmg, a, { heavy: true });
          this.interrupt(t, h);
          this.addBuff(t, 'stun', a.stun, h.id);
          if (this.has(h, 'juggernaut')) for (const f of this.foesNear(t, 5)) this.addBuff(f, 'stun', 1.5, h.id);
          this.emit('impact', { s: h.id, x: t.x, z: t.z, k: 'rush' });
        };
        if (d > stop + 0.5) { this.warpTo(h, t.x + Math.sin(ang) * stop, t.z + Math.cos(ang) * stop, clamp(d / 40, 0.12, 0.5), 'charge'); h.force.done = land; }
        else land();
        break;
      }
      case 'blink': {
        const ang = t.face + Math.PI;
        this.emit('impact', { s: h.id, x: h.x, z: h.z, k: 'smoke' });
        this.warpTo(h, t.x + Math.sin(ang) * (t.r + 1.2), t.z + Math.cos(ang) * (t.r + 1.2));
        h.face = angleTo(h, t); this.addBuff(h, a.buff, a.dur, h.id);
        break;
      }
      case 'cone': {
        const s = { shape: 'cone', x: h.x, z: h.z, a: h.face, r: a.radius, arc: a.arc * DEG };
        const hit = this.foes.filter(f => (f === t || inShape(s, f.x, f.z, f.r)));
        for (const f of hit) this.strike(h, f, a.dmg, a, { strike: f === t, n: hit.length });
        break;
      }
      case 'shout':
        for (const f of this.foesNear(h, a.radius)) {
          const top = Math.max(10, ...Object.values(f.threat));
          f.threat[h.id] = top * 1.2 + 50; f.target = h.id; this.addBuff(f, 'taunt', 4, h.id);
        }
        this.addBuff(h, a.buff, a.dur, h.id);
        if (this.has(h, 'unbroken')) h.shield = Math.round(h.maxHp * 0.2);
        break;
      case 'self':
        this.addBuff(h, a.buff, a.dur, h.id);
        if (a.buff === 'veil') for (const f of this.foes) { if (f.threat[h.id]) f.threat[h.id] *= 0.1; if (f.target === h.id) f.target = 0; }
        if (a.buff === 'avatar') h.res = Math.min(100, h.res + 50);
        break;
      case 'nova': {
        const near = this.foesNear(h, a.radius + (a.id === 'whirl' && this.has(h, 'maelstrom') ? 5 : 0));
        if (a.id === 'whirl' && this.has(h, 'maelstrom')) {
          h.res = Math.min(100, h.res + 20);
          for (const f of near) if (!f.def.boss && !f.def.elite) { const d = dist(f, h); if (d > 3) { f.x = h.x + (f.x - h.x) / d * 3; f.z = h.z + (f.z - h.z) / d * 3; } }
        }
        for (const f of near) this.strike(h, f, a.dmg, a, { heavy: true, n: near.length });
        if (a.heal) for (const o of this.heroes) {
          if (o.dead && this.has(h, 'rebirth')) this.raise(o, 0.5);
          this.heal(h, o, h.s.power * a.heal);
        }
        break;
      }
      case 'shot':
        this.shoot(h, t, a, a.dmg);
        if (a.id === 'bolt' && this.has(h, 'overload') && this.rand() < 0.35) this.shoot(h, t, a, a.dmg, 0.2);
        if (a.id === 'sting' && this.has(h, 'contagion')) for (const f of this.foesNear(t, 10).filter(f => f !== t).slice(0, 2)) this.shoot(h, f, a, a.dmg);
        break;
      case 'line': {
        const s = { shape: 'line', x: h.x, z: h.z, a: angleTo(h, t), r: a.range + 6, w: a.width };
        this.emit('beam', { s: h.id, x: h.x + Math.sin(s.a) * s.r, z: h.z + Math.cos(s.a) * s.r, k: a.id });
        const hit = this.foes.filter(f => (f === t || inShape(s, f.x, f.z, f.r)));
        for (const f of hit) this.strike(h, f, f === t ? a.dmg : a.dmg * 0.6, a, { strike: true, n: f === t ? 1 : hit.length });
        break;
      }
      case 'multi':
        this.foesNear(t, a.radius).slice(0, a.count).forEach((f, i) => this.shoot(h, f, a, a.dmg, i * 0.03));
        break;
      case 'chain': {
        const hit = [t];
        while (hit.length < a.count) { const n = this.foesNear(hit[hit.length - 1], a.radius).find(f => !hit.includes(f)); if (!n) break; hit.push(n); }
        this.emit('chain', { s: h.id, ids: hit.map(f => f.id), k: 'chain' });
        hit.forEach((f, i) => {
          this.strike(h, f, a.dmg * (1 - i * 0.1), a);
          if (this.has(h, 'conduit')) this.heal(h, this.weakest(h, 35), h.s.power * 0.8);
        });
        break;
      }
      case 'heal': {
        const o = t && t.hero && !t.dead && dist(h, t) <= a.range + 2 ? t : this.weakest(h, a.range) || h;
        let amt = h.s.power * a.heal * (1 + this.mod(h, 'dealt'));
        if (this.rand() < h.s.crit) amt *= 1.5;
        this.emit('mend', { s: h.id, d: o.id });
        this.heal(h, o, amt);
        break;
      }
      case 'leap': {
        const ang = t && !t.dead && t.team === 1 ? angleTo(t, h) : h.face + Math.PI;
        this.zones.push({ id: this.newId(), kind: 'trap', team: 0, src: h.id, x: h.x, z: h.z, r: 4.5, t: 0, dur: 8, tick: 0, pow: h.s.power });
        this.dropBuff(h, 'web'); this.dropBuff(h, 'chilled');
        this.warpTo(h, h.x + Math.sin(ang) * a.dist, h.z + Math.cos(ang) * a.dist, 0.45, 'leap');
        for (const f of this.foes) if (f.threat[h.id]) f.threat[h.id] *= 0.5;
        break;
      }
      case 'ground': {
        const p = a.self || !t ? h : t;
        this.zones.push({ id: this.newId(), kind: a.zone, team: 0, src: h.id, x: p.x, z: p.z, r: a.radius, t: 0, dur: a.dur, tick: 0.2, pow: h.s.power, a });
        break;
      }
      case 'summon':
        for (let i = 0; i < a.count; i++) {
          const ang = h.face + (i - (a.count - 1) / 2) * 1.4, p = this.clampPos(h.x + Math.sin(ang) * 2.5, h.z + Math.cos(ang) * 2.5);
          const w = this.addMob('spirit', p.x, p.z, { team: 0, master: h.id, life: a.dur });
          w.maxHp = w.hp = Math.round(h.maxHp * 0.6); w.pow = h.s.power * FOES.spirit.dmg * (this.has(h, 'alpha') ? 1.3 : 1);
          w.target = t && t.team === 1 ? t.id : 0;
        }
        break;
      case 'interrupt': {
        const kicked = this.interrupt(t, h);
        this.strike(h, t, a.dmg, a);
        if (kicked) { this.addBuff(t, 'silenced', T.interruptLockS, h.id); h.cds[slot] *= 0.5; }
        break;
      }
      case 'roll': {
        this.dropBuff(h, 'web');
        h.inv = T.rollInvulnS + 0.05; h.rollT = this.t;
        if (h.cast) this.cancelCast(h);
        if (h.bot || h.pilot) this.warpTo(h, h.x + Math.sin(arg) * T.rollDistM, h.z + Math.cos(arg) * T.rollDistM, T.rollS, 'roll');
        break;
      }
      case 'potion': this.heal(h, h, h.maxHp * (T.potionHealPct + h.draught * 6) / 100); break;
      case 'scroll': {
        const i = this.pickScroll(h); h.scrolls[i]--;
        this.emit('scroll', { s: h.id, k: SCROLLS[i].id });
        if (i === 0) for (const f of this.foesNear(h, 14)) { this.damage(h, f, h.s.power * 3, { heavy: true }); this.interrupt(f, h); this.addBuff(f, 'stun', 3, h.id); }
        if (i === 1) for (const o of this.heroes) if (o.dead) this.raise(o, 0.6);
        if (i === 2) for (const o of this.heroes) this.addBuff(o, 'ironskin', 8, h.id);
        break;
      }
    }
  }
  raise(o, frac) {
    if (!o.dead) return;
    o.dead = false; o.hp = Math.round(o.maxHp * frac); o.inv = 1.5; o.revive = 0; o.buffs = [];
    this.emit('rebirth', { d: o.id });
  }
  interrupt(t, by) {
    if (!t || t.dead || !t.cast) return false;
    if (t.hero) { this.cancelCast(t); return true; }
    if (!t.cast.kick) return false;
    t.cast = null; this.teles = this.teles.filter(q => q.src !== t.id);
    t.lock = 1.0;
    if (by?.hero) {
      this.stats.interrupts++; this.score += 50; this.addFavour(T.favourPerInterrupt, by);
      this.emit('kicked', { s: by.id, d: t.id });
    }
    return true;
  }

  // ------------------------------------------------------------ economy
  rollOffer(w = this.wave) {
    const boss = !!this.waveDef(w).boss;
    const pool = BOONS.map((b, i) => i).filter(i => boss ? BOONS[i].rarity >= 2 : BOONS[i].rarity <= 2 || this.rand() < 0.15);
    const first = this.rand.pick([0, 1, 13].filter(i => pool.includes(i)));
    const rest = this.rand.shuffle(pool.filter(i => i !== first));
    return [first, rest[0], rest[1]];
  }
  choose(h, i) {
    if (!h.offer || !(i >= 0 && i < h.offer.length)) return false;
    const b = h.offer[i]; h.offer = null;
    if (BOONS[b].gold) h.gold += BOONS[b].gold; else h.boons.push(b);
    this.recalc(h); this.emit('boon', { s: h.id, n: b });
    return true;
  }
  talentOpen(h) { return TALENT_LEVELS.findIndex((l, i) => this.level >= l && h.talents[i] < 0); }
  learn(h, row, c) {
    if (!(row >= 0 && row < 3) || !(c === 0 || c === 1) || this.level < TALENT_LEVELS[row]) return false;
    if (h.talents[row] >= 0 && this.phase !== 'prep') return false;
    h.talents[row] = c; this.recalc(h); this.emit('talent', { s: h.id, n: row * 2 + c });
    return true;
  }
  price(h, kind, i = 0) {
    if (kind === 'trinket') return TRINKETS[i]?.cost ?? Infinity;
    if (kind === 'scroll') return SCROLLS[i]?.cost ?? Infinity;
    const U = UPGRADES[kind]; if (!U) return Infinity;
    const r = kind === 'armor' ? h.armorR : h[kind];
    return r >= (U.max || MAX_RANK) ? Infinity : U.cost(r);
  }
  buy(h, kind, i = 0) {
    if (this.phase !== 'prep') return false;
    const cost = this.price(h, kind, i);
    if (!(h.gold >= cost)) return false;
    if (kind === 'trinket') {
      if (h.trinkets.includes(i) || h.trinkets.length >= TRINKET_SLOTS) return false;
      h.trinkets.push(i);
    } else if (kind === 'scroll') {
      if (h.scrolls[i] >= 3) return false;
      h.scrolls[i]++;
    } else if (kind === 'armor') h.armorR++; else h[kind]++;
    h.gold -= cost; this.recalc(h); this.emit('buy', { s: h.id, k: kind, n: i });
    return true;
  }
  sell(h, i) {
    const j = h.trinkets.indexOf(i);
    if (this.phase !== 'prep' || j < 0) return false;
    h.trinkets.splice(j, 1); h.gold += Math.round(TRINKETS[i].cost * 0.6); this.recalc(h);
    this.emit('buy', { s: h.id, k: 'sell', n: i });
    return true;
  }
  setReady(h, on = true) { if (this.phase === 'prep') h.ready = on; }

  // ------------------------------------------------------------ waves
  addMob(type, x, z, o = {}) {
    const def = FOES[type];
    const m = this.add({ type, def, team: 1, x, z, face: Math.atan2(-x, -z), r: def.r, threat: {}, cds: {}, lock: 0, ...o });
    if (m.team === 1) {
      const w = this.wave, n = Math.max(1, this.heroes.length);
      const group = def.boss ? 0.4 + 0.15 * n : 0.7 + 0.075 * n;
      m.maxHp = m.hp = Math.round(def.hp * (def.boss ? T.bossHp : T.foeHp) * (1 + w * T.foeHpGrowth) * this.D.hp * group * (this.quick ? 0.15 : 1) * (o.add && def.elite ? 0.6 : 1));
      m.pow = def.dmg * (def.boss ? T.bossDmg : T.foeDmg) * (1 + w * T.foeDmgGrowth) * this.D.dmg * Math.min(1, 0.75 + w * 0.06);
      (def.skills || []).forEach((s, i) => { m.cds[s] = def.boss ? 4 + i * 3.5 : SKILLS[s].suicide ? 0 : this.rand.range(2, 6); });
      m.born = this.t;
    }
    this.emit('spawn', { d: m.id });
    return m;
  }
  startWave() {
    const W = this.waveDef(), n = Math.max(1, this.heroes.length);
    for (const h of this.heroes) {
      if (h.offer) this.choose(h, 0);
      if (h.bot) botShop(this, h);
      h.ready = false; h.phoenix = false; h.camp = { x: h.x, z: h.z, t: 0 };
    }
    this.phase = 'fight'; this.fightT = 0; this.killed = 0; this.spawnT = this.quick ? 0.2 : 1.5;
    const scale = (0.4 + 0.15 * n) * (this.quick ? 0.4 : 1) * (W.boss ? 1 : T.packScale + this.wave * 0.06);
    const list = [];
    let xp = 0;
    for (const [type, c] of W.foes) {
      const k = FOES[type].elite ? Math.max(1, Math.round(c * Math.min(1.25, scale))) : Math.max(1, Math.round(c * scale));
      for (let i = 0; i < k; i++) list.push(type);
      xp += FOES[type].xp * k;
    }
    this.rand.shuffle(list);
    // elites arrive mid-wave
    list.sort((a, b) => (FOES[a].elite ? 1 : 0) - (FOES[b].elite ? 1 : 0));
    const el = list.filter(t => FOES[t].elite), rest = list.filter(t => !FOES[t].elite);
    el.forEach((t, i) => rest.splice(Math.floor(rest.length * (0.4 + 0.3 * i / el.length)), 0, t));
    const gates = this.wave === 0 ? [0] : this.wave < 3 ? this.rand.shuffle([0, 1, 2]).slice(0, 2) : [0, 1, 2];
    // packs arrive together, with a breath between them
    const pack = W.boss ? 3 : Math.min(8, 4 + Math.floor(this.wave / 2));
    this.queue = rest.map((type, i) => ({ type, gate: gates[(Math.floor(i / pack) + (i % 2 && this.wave > 5 ? 1 : 0)) % gates.length], wait: i % pack === pack - 1 ? (W.boss ? 14 : T.packGapS) : T.spawnGapS }));
    if (W.boss) { this.queue.unshift({ type: W.boss, gate: 0, wait: 8 }); xp += FOES[W.boss].xp; }
    // each wave is worth close to one level
    const want = this.level < MAX_LEVEL ? xpFor(this.level) * 1.02 - this.xp * 0.5 : 0;
    this.xpScale = xp ? Math.max(0.2, want / xp) : 1;
    this.waveTotal = this.queue.length;
    this.gatesOpen = this.queue.reduce((m, q) => m | (1 << q.gate), 0) ;
    this.moveSpot();
    this.emit('wave', { n: this.wave });
  }
  moveSpot() {
    const a = this.rand() * TAU, r = this.rand.range(6, 16);
    this.spot = { x: Math.sin(a) * r, z: Math.cos(a) * r, t: T.favourZoneMoveS };
  }
  endWave() {
    const W = this.waveDef(), par = W.boss ? T.bossParTimeS : T.parTimeS;
    const ratio = this.fightT / par, deaths = this.heroes.filter(h => h.dead).length;
    const g = ratio < 0.75 && !deaths ? 0 : ratio < 1.05 ? 1 : ratio < 1.4 ? 2 : 3;
    this.grades.push(g);
    const gold = Math.round((70 + this.wave * 14) * [1.4, 1.2, 1.1, 1][g] * (W.boss ? 1.6 : 1));
    this.score += Math.round((500 + this.wave * 100) * [1.5, 1.25, 1.1, 1][g]);
    this.teles = []; this.zones = []; this.shots = []; this.gatesOpen = 0;
    for (const u of [...this.units]) if (!u.hero && u.team === 0) this.remove(u);
    // make sure the level keeps pace
    const floor = Math.min(MAX_LEVEL, this.wave + 2);
    while (this.level < floor) this.gainXp(xpFor(this.level) - this.xp + 0.01);
    for (const h of this.heroes) {
      if (h.dead) this.raise(h, 1);
      h.buffs = []; h.cast = null; h.shield = 0; h.force = null; h.queued = null; h.auto = false; h.target = 0; h.cp = 0;
      h.hp = h.maxHp; h.cds = h.cds.map((c, i) => h.kit[i].cd >= 30 && i < 6 ? Math.max(0, c - 20) : 0); h.gcd = 0; h.res = CLASSES[h.cls].res === 'rage' ? 0 : 100;
      h.gold += Math.round(gold * (1 + h.s.greed));
    }
    this.emit('clear', { n: this.wave, g, gold });
    if (this.wave >= WAVES.length - 1) { this.finish(true); return; }
    for (const h of this.heroes) { h.offer = this.rollOffer(this.wave); if (h.manualPrep > this.wave + 1) { h.offer = [0, 1, 2]; h.gold += 100; } }
    this.wave++;
    this.phase = 'prep'; this.phaseT = this.quick ? 1.5 : this.waveDef().boss ? T.bossPrepS : T.prepS;
    for (const h of this.heroes) if (h.bot) botShop(this, h);
  }
  finish(won) {
    this.phase = won ? 'won' : 'lost'; this.phaseT = 0; this.teles = []; this.zones = []; this.queue = [];
    if (won) this.score += 5000;
    for (const h of this.heroes) { h.cast = null; h.force = null; }
    this.emit('end', { won: won ? 1 : 0 });
  }
  finalScore() { return Math.min(T.maxScore, Math.round(this.score * this.D.score / 10) * 10); }

  // ------------------------------------------------------------ main step
  step(dt = 1 / T.simHz) {
    this.t += dt;
    if (this.shots.length) {
      const due = this.shots.filter(s => s.at <= this.t);
      if (due.length) { this.shots = this.shots.filter(s => s.at > this.t); for (const s of due) s.fn(); }
    }
    if (this.phase === 'prep') {
      if (!this.hold) this.phaseT -= dt;
      const humans = this.heroes.filter(h => !h.bot || h.pilot);
      if (this.phaseT <= 0 || (humans.length && humans.every(h => h.ready))) { if (this.heroes.length) this.startWave(); }
    } else if (this.phase === 'fight') this.stepFight(dt);

    for (const u of this.units) {
      if (u.dead) continue;
      if (u.inv > 0) u.inv -= dt;
      this.tickBuffs(u, dt);
      if (u.dead) continue;
      if (u.hero) this.stepHero(u, dt); else if (u.team === 1) this.stepFoe(u, dt); else this.stepAlly(u, dt);
    }
    this.separate(dt);
    if (this.phase === 'fight') { this.stepTeles(dt); this.stepZones(dt); }
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (!u.hero && u.dead && this.t - u.deadT > 1.5) this.remove(u); }
  }

  stepFight(dt) {
    this.fightT += dt;
    const alive = this.foes.length;
    if (this.queue.length) {
      this.spawnT -= dt * (alive === 0 ? 6 : alive < 3 && !this.boss ? 3 : 1);
      if (this.spawnT <= 0 && alive < T.maxAlive) {
        const q = this.queue.shift(), p = gatePos(q.gate, T.gateRadiusM - 1);
        const m = this.addMob(q.type, p.x + this.rand.range(-2, 2), p.z + this.rand.range(-2, 2));
        m.enter = gatePos(q.gate, T.arenaRadiusM - 4);
        if (m.def.boss) { this.boss = m.id; m.enter = gatePos(q.gate, this.quick ? 20 : 13); this.emit('boss', { d: m.id }); }
        this.spawnT = q.wait * (this.quick ? 0.2 : 1);
      }
    } else if (!alive) { this.endWave(); return; }
    const hs = this.heroes;
    if (hs.length && hs.every(h => h.dead)) { this.finish(false); return; }
    // crowd favour
    this.spot.t -= dt; if (this.spot.t <= 0) this.moveSpot();
    let inSpot = 0;
    for (const h of hs) {
      if (h.dead) continue;
      if (dist(h, this.spot) < T.favourZoneRadiusM) inSpot += h.bot ? 0.4 : 1;
      if (!h.bot) {
        if (dist(h, h.camp) > T.favourCampRadiusM) h.camp = { x: h.x, z: h.z, t: 0 };
        else if ((h.camp.t += dt) > T.favourCampS) { this.favour = Math.max(0, this.favour - 2 * dt); if (!h.camp.warned) { h.camp.warned = true; this.emit('bored', { s: h.id }); } }
      }
    }
    this.favour = Math.max(0, this.favour - T.favourDecayPerS * dt);
    if (inSpot) this.addFavour(Math.min(1.5, inSpot) * T.favourZonePerS * dt);
  }

  stepHero(h, dt) {
    const C = CLASSES[h.cls];
    for (let i = 0; i < 10; i++) if (h.cds[i] > 0) h.cds[i] = Math.max(0, h.cds[i] - dt);
    if (h.gcd > 0) h.gcd = Math.max(0, h.gcd - dt);
    if (C.res === 'rage') { if (this.phase !== 'fight') h.res = Math.max(0, h.res - 5 * dt); }
    else h.res = Math.min(100, h.res + C.regen * (1 + h.s.regen + this.mod(h, 'regen')) * dt * (this.phase === 'fight' ? 1 : 4));
    if (h.force) {
      const f = h.force; f.t += dt; const k = Math.min(1, f.t / f.dur);
      h.x = f.x0 + (f.x1 - f.x0) * k; h.z = f.z0 + (f.z1 - f.z0) * k;
      if (k >= 1) { h.force = null; f.done?.(); }
      return;
    }
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (h.cast) {
      h.cast.t += dt;
      const a = h.kit[h.cast.slot], t = this.unit(h.cast.tid);
      if (needsTarget(a) && (!t || t.dead)) this.cancelCast(h);
      else if (h.cast.t >= h.cast.dur) { const c = h.cast; h.cast = null; if (h.res >= a.cost) this.fire(h, c.slot, c.tid, 0); }
    }
    if (h.queued) {
      h.queued.t -= dt;
      if (!h.cast && h.gcd <= 0) { const q = h.queued; h.queued = null; this.use(h, q.slot, q.tid, q.arg); }
      else if (h.queued.t <= 0) h.queued = null;
    }
    // auto attack
    h.swingT -= dt * this.hasteOf(h);
    const t = this.unit(h.target);
    if (t && (t.dead)) { if (t.team === 1) { h.target = 0; h.auto = false; } }
    else if (!t) h.target = 0;
    if (h.auto && t && !t.dead && t.team === 1 && h.swingT <= 0 && !h.cast && !this.stunned(h) && dist(h, t) - t.r <= C.range + 0.5) {
      h.swingT = C.swing;
      if (C.res === 'rage') h.res = Math.min(100, h.res + 10 * (1 + h.s.regen));
      this.emit('swing', { s: h.id, d: t.id });
      if (C.melee) this.damage(h, t, h.s.power * C.auto);
      else this.shoot(h, t, { proj: h.cls === 2 ? 'arrow' : 'spark', id: 'auto' }, C.auto);
    }
    // standing over a fallen ally raises them
    if (this.phase === 'fight') {
      const fallen = this.units.find(o => o.hero && o.dead && dist(o, h) < T.reviveRangeM);
      if (fallen && !h.moving) {
        fallen.revive += dt / T.reviveChannelS; fallen.reviveBy = this.t;
        if (fallen.revive >= 1) { this.raise(fallen, T.reviveHpPct / 100); this.score += 100; }
      }
    }
    if ((h.bot || h.pilot) && !h.puppet) botThink(this, h, dt);
  }

  // ------------------------------------------------------------ foes
  moveTo(u, x, z, dt, stop = 0, mult = 1) {
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
    if (d <= stop + 0.01) { u.moving = false; return true; }
    const sp = this.speedOf(u) * mult, st = Math.min(d - stop, sp * dt);
    if (st <= 0) { u.moving = false; return false; }
    u.x += dx / d * st; u.z += dz / d * st; u.moving = true;
    u.face = turn(u.face, Math.atan2(dx, dz), 10 * dt);
    return d - st <= stop + 0.01;
  }
  pickTarget(f) {
    const taunt = this.buff(f, 'taunt');
    if (taunt) { const s = this.unit(taunt.src); if (s && !s.dead) return s; }
    let best = null, bv = -1;
    const cur = this.unit(f.target);
    for (const u of this.units) {
      if (u.team !== 0 || u.dead) continue;
      let v = (f.threat[u.id] || 0) + 1 / (1 + dist(f, u)) * 5;
      if (u.hero && u.cls === 0) v += 8;
      if (this.buff(u, 'veil')) v *= 0.05;
      if (v > bv) { bv = v; best = u; }
    }
    if (cur && !cur.dead && cur.team === 0 && best !== cur) {
      const cv = (f.threat[cur.id] || 0) + 1 / (1 + dist(f, cur)) * 5 + (cur.hero && cur.cls === 0 ? 8 : 0);
      const pull = f.def.range > 6 ? T.threatRangedPull : T.threatMeleePull;
      if (!this.buff(cur, 'veil') && bv < cv * pull) return cur;
    }
    return best;
  }
  lastStand(b) {
    b.stood = true; b.cast = null; this.teles = this.teles.filter(t => t.src !== b.id);
    b.hp = Math.round(b.maxHp * 0.35);
    this.addBuff(b, 'ward', 6, b.id); this.addBuff(b, 'enrage', 600, b.id);
    for (const [type, g] of [['knight', 1], ['knight', 2], ['priest', 0]]) {
      const p = gatePos(g, T.arenaRadiusM - 3); this.addMob(type, p.x, p.z, { add: true });
    }
    this.emit('phase', { d: b.id, n: 3 });
  }

  stepFoe(f, dt) {
    const def = f.def;
    if (this.phase !== 'fight') { f.moving = false; return; }
    if (f.enter) {
      if (this.moveTo(f, f.enter.x, f.enter.z, dt, 0.5, 1.2) || this.t - f.born > (def.boss ? 5 : 4)) { f.enter = null; const p = this.clampPos(f.x, f.z); f.x = p.x; f.z = p.z; }
      return;
    }
    if (f.dash) {
      const d = f.dash; d.t += dt; const k = Math.min(1, d.t / d.dur);
      f.x = d.x0 + (d.x1 - d.x0) * k; f.z = d.z0 + (d.z1 - d.z0) * k;
      if (k >= 1) { f.dash = null; f.lock = 0.6; }
      return;
    }
    if (def.boss) {
      const fr = f.hp / f.maxHp, ph = fr < 0.3 ? 2 : fr < 0.65 ? 1 : 0;
      if (ph > (f.ph || 0) && !f.stood) {
        f.ph = ph; this.emit('phase', { d: f.id, n: ph });
        if (ph === 2) this.addBuff(f, 'enrage', 600, f.id);
        else for (const s of def.skills) if (SKILLS[s].type === 'summon') f.cds[s] = 0;
      }
    }
    const rate = (def.boss ? 1 + (f.ph || 0) * 0.2 : 1);
    for (const s in f.cds) f.cds[s] -= dt * rate;
    if (this.stunned(f)) { f.moving = false; return; }
    if (f.cast) {
      f.moving = false; f.cast.t += dt;
      if (f.cast.t >= f.cast.dur) { const c = f.cast; f.cast = null; this.foeFire(f, c); f.lock = def.boss ? 0.8 : 0.5; }
      return;
    }
    if (f.lock > 0) { f.lock -= dt; f.moving = false; return; }
    f.retarget = (f.retarget || 0) - dt;
    let t = this.unit(f.target);
    if (!t || t.dead || f.retarget <= 0) { t = this.pickTarget(f); f.target = t?.id || 0; f.retarget = 0.5; }
    if (!t) { f.moving = false; return; }
    const d = dist(f, t) - t.r;
    if (def.skills && !this.buff(f, 'silenced') && this.t - f.born > T.spawnGraceS) {
      for (const s of def.skills) {
        if (f.cds[s] > 0) continue;
        if (this.foeStart(f, s, t)) { f.cds[s] = SKILLS[s].cd * this.rand.range(0.85, 1.2); if (def.boss) for (const o of def.skills) f.cds[o] = Math.max(f.cds[o], SKILLS[s].wind + 1.5); return; }
        f.cds[s] = 0.7;
      }
    }
    if (def.volatile) { this.moveTo(f, t.x, t.z, dt, 1); return; }
    const reach = def.range + (def.range < 6 ? f.r * 0.5 : 0);
    if (d > reach) this.moveTo(f, t.x, t.z, dt, Math.max(0.5, reach + t.r - 0.4));
    else {
      f.moving = false; f.face = turn(f.face, angleTo(f, t), 8 * dt);
      f.swingT -= dt * this.hasteOf(f);
      if (f.swingT <= 0) {
        f.swingT = def.swing * this.rand.range(0.9, 1.1);
        this.emit('swing', { s: f.id, d: t.id });
        const land = () => {
          if (t.dead || f.dead && !def.proj) return;
          if (this.damage(f, t, f.pow) && def.onHit && t.hero && this.rand() < 0.35) this.addBuff(t, def.onHit, undefined, f.id);
        };
        if (def.proj) { const time = clamp(d / 30, 0.15, 0.8); this.emit('shot', { s: f.id, d: t.id, k: def.proj, t: time }); this.shots.push({ at: this.t + time, fn: land }); }
        else this.shots.push({ at: this.t + 0.2, fn: land });
      }
    }
  }

  /** Limit how many ordinary foes wind up on one hero at once. */
  crowded(t) { let n = 0; for (const q of this.teles) if (q.tid === t.id) n++; return n >= 2; }

  foeStart(f, id, t) {
    const S = SKILLS[id], def = f.def;
    let tgt = t;
    const heroes = this.heroes.filter(h => !h.dead);
    if (!heroes.length) return false;
    if (S.far || S.at === 'far') tgt = heroes.reduce((a, b) => dist(f, b) > dist(f, a) ? b : a);
    else if (!def.boss && (S.at === 'target' || S.type === 'cast' || S.shape === 'line') && this.rand() < 0.5) tgt = this.rand.pick(heroes);
    if (S.at === 'target' && S.shape === 'soak') tgt = this.rand.pick(heroes);
    const d = dist(f, tgt);
    if (d > S.max + tgt.r || (S.min && d < S.min)) return false;
    if (!def.boss && !def.elite && !S.suicide && (this.crowded(tgt) || this.teles.length > 5)) return false;
    const c = { id, t: 0, dur: S.wind, tid: tgt.id, kick: !!S.kick };
    const tele = (o) => { const q = { id: this.newId(), src: f.id, sk: id, shape: S.shape || 'circle', x: f.x, z: f.z, a: f.face, r: S.radius || S.len || 5, w: S.width || 0, arc: (S.arc || 0) * DEG, inner: S.inner || 0, t: 0, dur: S.wind, tid: tgt.id, ...o }; this.teles.push(q); return q; };
    switch (S.type) {
      case 'healfoe': case 'bufffoe': {
        const pals = this.foesNear(f, 25).filter(o => o !== f || S.type === 'healfoe');
        const o = S.type === 'healfoe' ? pals.filter(o => o.hp < o.maxHp * 0.75).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] : pals.filter(o => !this.buff(o, 'zeal') && !o.def.boss).sort((a, b) => b.maxHp - a.maxHp)[0];
        if (!o) return false;
        c.tid = o.id; break;
      }
      case 'ground':
        f.face = angleTo(f, tgt);
        if (S.at === 'self') {
          const n = S.count || 1;
          for (let i = 0; i < n; i++) tele({ a: f.face + (i - (n - 1) / 2) * (S.spread || 0) * DEG });
        } else if (S.at === 'each') for (const h of heroes) tele({ x: h.x, z: h.z, tid: h.id });
        else if (S.at === 'rain') {
          heroes.forEach((h, i) => tele({ x: h.x, z: h.z, tid: h.id, dur: S.wind + i * 0.15 }));
          for (let i = heroes.length; i < S.count; i++) { const a = this.rand() * TAU, r = this.rand() * 22; tele({ x: Math.sin(a) * r, z: Math.cos(a) * r, dur: S.wind + this.rand() * 1.2, tid: 0 }); }
        } else tele({ x: tgt.x, z: tgt.z });
        break;
      case 'leap': f.face = angleTo(f, tgt); tele({ x: tgt.x, z: tgt.z }); c.x = tgt.x; c.z = tgt.z; break;
      case 'dash': {
        f.face = angleTo(f, tgt);
        const len = Math.min(d + 5, 34), p = this.clampPos(f.x + Math.sin(f.face) * len, f.z + Math.cos(f.face) * len, T.arenaRadiusM - 1);
        c.x = p.x; c.z = p.z; tele({ shape: 'line', r: dist(f, p) + 1 });
        break;
      }
    }
    f.cast = c; f.moving = false;
    this.emit('windup', { s: f.id, k: id, d: c.tid });
    return true;
  }
  foeFire(f, c) {
    const S = SKILLS[c.id], t = this.unit(c.tid);
    this.emit('unleash', { s: f.id, k: c.id, d: c.tid });
    switch (S.type) {
      case 'cast': if (t && !t.dead) { this.emit('shot', { s: f.id, d: t.id, k: 'web', t: 0.25 }); if (this.damage(f, t, f.pow * S.dmg, { name: S.name })) this.addBuff(t, S.effect, S.dur, f.id); } break;
      case 'healfoe': if (t && !t.dead) this.heal(f, t, t.maxHp * (t.def.boss ? 0.04 : S.heal)); break;
      case 'bufffoe': if (t && !t.dead) this.addBuff(t, S.effect, S.dur, f.id); break;
      case 'buffself': this.addBuff(f, S.effect, S.dur, f.id); break;
      case 'summon': {
        const n = S.count + (this.heroes.length > 4 ? 1 : 0);
        for (let i = 0; i < n + (S.add2 ? 1 : 0); i++) {
          if (this.foes.length >= T.maxAlive + 4) break;
          const a = i / n * TAU, p = this.clampPos(f.x + Math.sin(a) * (f.r + 3), f.z + Math.cos(a) * (f.r + 3));
          const m = this.addMob(i < n ? S.add : S.add2, p.x, p.z, { add: true }); m.lock = 0.8;
        }
        break;
      }
      case 'leap': case 'dash': f.dash = { x0: f.x, z0: f.z, x1: c.x, z1: c.z, t: 0, dur: S.type === 'leap' ? 0.3 : clamp(dist(f, c) / 35, 0.25, 0.7) }; break;
    }
    if (S.suicide) { for (const q of this.teles) if (q.src === f.id) { q.locked = true; q.pow = f.pow; } f.hp = 0; f.dead = true; f.deadT = this.t; f.burst = true; this.killed++; this.emit('die', { d: f.id, s: f.id }); }
  }

  stepTeles(dt) {
    if (!this.teles.length) return;
    const due = [];
    for (const q of this.teles) { q.t += dt; if (q.t >= q.dur) due.push(q); }
    if (!due.length) return;
    this.teles = this.teles.filter(q => q.t < q.dur);
    for (const q of due) {
      const S = SKILLS[q.sk], f = this.unit(q.src);
      if ((!f || f.dead) && !q.locked) continue;
      const src = f && !f.dead ? f : null, pow = f?.pow ?? q.pow ?? 50;
      this.emit('blast', { n: q.id, k: q.sk });
      const inside = this.units.filter(u => u.team === 0 && !u.dead && inShape(q, u.x, u.z, q.shape === 'soak' ? 0.5 : -T.telegraphGraceM));
      if (q.shape === 'soak') {
        const hs = inside.filter(u => u.hero), share = pow * S.dmg * (0.5 + 0.25 * this.heroes.length) / Math.max(1, hs.length);
        if (!hs.length) for (const h of this.heroes) this.damage(src, h, pow * S.dmg * 0.6, { aoe: true, heavy: true, name: `${S.name} (${f?.def.name ?? 'foe'})` });
        else for (const h of hs) this.damage(src, h, share, { aoe: true, heavy: true, name: `${S.name} (${f?.def.name ?? 'foe'})` });
        continue;
      }
      for (const u of inside) {
        const amt = S.flat ? u.maxHp * S.flat * this.D.dmg : pow * S.dmg;
        if (u.inv > 0 && u.hero) { this.dodged(u, true); continue; }
        if (this.damage(src, u, amt, { aoe: true, heavy: true, name: `${S.name} (${f?.def.name ?? 'foe'})` }) && S.effect && u.hero) this.addBuff(u, S.effect, S.dur, q.src);
      }
      const mark = this.unit(q.tid);
      if (mark?.hero && !mark.dead && !inside.includes(mark) && (S.at !== 'self' || q.shape !== 'circle')) this.dodged(mark, this.t - (mark.rollT ?? -9) < T.perfectDodgeMs / 1000 + T.rollS);
      if (S.pool) this.zones.push({ id: this.newId(), kind: S.look === 'fire' ? 'fire' : 'acid', team: 1, src: q.src, x: q.x, z: q.z, r: q.r * 0.85, t: 0, dur: S.pool, tick: 0.5, pow: pow * 0.45 });
    }
  }
  dodged(h, perfect) {
    if (h.bot) return;
    this.stats.dodges++; this.score += perfect ? 40 : 15;
    this.addFavour(T.favourPerDodge * (perfect ? 2 : 1), h);
    if (perfect) { this.addBuff(h, 'second', 4, h.id); h.cds[SLOT.roll] = Math.min(h.cds[SLOT.roll], 1); }
    this.emit('dodge', { s: h.id, p: perfect ? 1 : 0 });
  }

  stepZones(dt) {
    for (const z of this.zones) {
      z.t += dt; z.tick -= dt;
      if (z.tick > 0) continue;
      const src = this.unit(z.src);
      if (z.kind === 'trap') {
        z.tick = 0.1;
        const near = this.foesNear(z, z.r * 0.7);
        if (near.length && z.t > 0.3) {
          for (const f of this.foesNear(z, z.r + 1)) {
            this.addBuff(f, f.def.boss ? 'slow' : 'frozen', 3, z.src);
            if (src && this.has(src, 'trapper')) this.damage(src, f, z.pow * 3, { heavy: true });
          }
          this.emit('impact', { s: z.src, x: z.x, z: z.z, k: 'frost' }); z.t = z.dur;
        }
        continue;
      }
      z.tick += z.kind === 'embers' ? 0.75 : 1;
      if (z.kind === 'embers') { if (src) { const hit = this.foesNear(z, z.r), k = hit.length > 5 ? Math.sqrt(5 / hit.length) : 1; for (const f of hit) this.damage(src, f, z.pow * z.a.dmg * k, { proc: true }); } }
      else if (z.kind === 'spring') {
        if (!src) continue;
        for (const h of this.alliesNear(z, z.r)) { this.heal(src, h, z.pow * z.a.heal); if (this.has(src, 'stoneskin')) this.addBuff(h, 'stoneskin', 1.5, src.id); }
        for (const f of this.foesNear(z, z.r)) this.addBuff(f, 'slow', 1.5, src.id);
      } else for (const u of this.units) if (u.team === 0 && !u.dead && dist(u, z) < z.r) this.damage(src && !src.dead ? src : null, u, z.pow, { dot: true, aoe: true, name: z.kind === 'fire' ? 'Burning ground' : 'Acid pool' });
    }
    this.zones = this.zones.filter(z => z.t < z.dur);
    for (const h of this.units) if (h.hero && h.dead && h.revive > 0 && this.t - (h.reviveBy || 0) > 0.5) h.revive = Math.max(0, h.revive - dt * 0.5);
  }

  stepAlly(w, dt) {
    w.life -= dt;
    const m = this.unit(w.master);
    if (w.life <= 0 || !m) { w.dead = true; w.deadT = this.t; w.hp = 0; this.emit('die', { d: w.id, s: 0 }); return; }
    let t = this.unit(w.target);
    if (!t || t.dead || t.team !== 1) { const mt = this.unit(m.target); t = mt && mt.team === 1 && !mt.dead ? mt : this.foesNear(w, 60)[0]; w.target = t?.id || 0; }
    if (!t) { this.moveTo(w, m.x, m.z, dt, 3); return; }
    if (this.moveTo(w, t.x, t.z, dt, t.r + 1.5)) {
      w.face = angleTo(w, t); w.swingT -= dt;
      if (w.swingT <= 0) { w.swingT = w.def.swing; this.emit('swing', { s: w.id, d: t.id }); this.damage(w, t, w.pow); }
    }
  }

  separate(dt) {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      const a = us[i]; if (a.dead || a.enter || a.dash) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j]; if (b.dead || b.enter || b.dash) continue;
        if (a.hero && b.hero && !a.bot && !b.bot) continue;
        if ((a.hero || b.hero) && a.team !== b.team && !(a.def?.boss || b.def?.boss)) continue;
        const dx = b.x - a.x, dz = b.z - a.z, min = (a.r + b.r) * 0.9, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, push = (min - d) * Math.min(1, dt * 8);
        const nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0;
        const fa = a.hero && !a.bot || a.def?.boss || a.cast && !a.hero ? 0 : 1, fb = b.hero && !b.bot || b.def?.boss || b.cast && !b.hero ? 0 : 1;
        const sum = fa + fb; if (!sum) continue;
        a.x -= nx * push * fa / sum; a.z -= nz * push * fa / sum; b.x += nx * push * fb / sum; b.z += nz * push * fb / sum;
      }
      if (!a.hero || a.bot || (a.pilot && !a.puppet)) { const d = Math.hypot(a.x, a.z); if (d > T.arenaRadiusM) { a.x *= T.arenaRadiusM / d; a.z *= T.arenaRadiusM / d; } }
    }
  }
}

export function needsTarget(a) {
  return ['strike', 'charge', 'blink', 'cone', 'shot', 'line', 'multi', 'chain', 'interrupt'].includes(a.kind) || (a.kind === 'ground' && !a.self);
}

// ------------------------------------------------------------------ commands (shared by local and remote play)
export const OP = { USE: 0, STOP: 1, AIM: 2, BOON: 3, LEARN: 4, BUY: 5, SELL: 6, READY: 7, AGAIN: 8, SEED: 9, SEED2: 10, SEED3: 11 };
export const WARES = ['weapon', 'armor', 'draught', 'trinket', 'scroll'];
export function command(sim, h, c) {
  switch (c[0]) {
    case OP.USE: return sim.use(h, c[1], c[2]);
    case OP.STOP: sim.cancelCast(h); return true;
    case OP.AIM: { const t = sim.unit(c[1]); h.target = t && !t.dead ? t.id : 0; h.auto = !!c[2] && !!t && t.team === 1; return true; }
    case OP.BOON: return sim.choose(h, c[1]);
    case OP.LEARN: return sim.learn(h, c[1], c[2]);
    case OP.BUY: return WARES[c[1]] ? sim.buy(h, WARES[c[1]], c[2]) : false;
    case OP.SELL: return sim.sell(h, c[1]);
    case OP.READY: sim.setReady(h, !!c[1]); return true;
  }
  return false;
}
/** A player's own movement. Ignored while the sim is moving them or until they have seen the last forced move. */
export function setPose(sim, h, x, z, face, moving, warp) {
  if (h.dead || h.force || h.bot || (warp !== undefined && warp !== h.warp)) return;
  const p = sim.clampPos(x, z);
  h.x = p.x; h.z = p.z; h.face = face; h.moving = moving;
  if (moving && h.cast) sim.cancelCast(h);
}
