// The local hero's simulation. Talks to the realm only through commands and
// decoded views, whether that realm runs here or on the live hub.
import { T } from './tuning.js';
import * as R from './realm.js';
import { CLASSES, QUESTS, NPCS, NODES, GOSSIP, BARKS, CAST_NAMES, PACT, heroName, itemName } from './data.js';
import * as H from './hero.js';
import { height, collide, WATER_Y } from './world.js';

const { clamp, dist, wrap, OP, HIT } = R;
export const GRAVITY = (2 * T.jumpHeightM) / T.jumpApexSec ** 2;
export const JUMP_V = (2 * T.jumpHeightM) / T.jumpApexSec;

// Offline host with the same surface the network link offers.
export class LocalRealm {
  constructor(seed = 7, opts) {
    this.r = R.createRealm(seed, opts);
    this.id = 1; this.acc = 0; this.live = false;
    R.addHero(this.r, 1);
  }
  pose(s) { R.setPose(this.r, this.id, s); }
  cmd(op, a = 0, b = 0, c = 0) { return R.command(this.r, this.id, op, Math.round(a), Math.round(b), c); }
  tick(dt) {
    this.acc += dt;
    let n = false;
    while (this.acc >= R.TICK - 1e-9) { R.step(this.r, R.TICK); this.acc -= R.TICK; n = true; }
    return n;
  }
  view() { return R.decode(R.encode(this.r)); }
}

export class Game {
  constructor(hero, emit = () => {}, opts = {}) {
    this.hero = hero;
    this.emit = emit;
    this.rand = R.rng(opts.seed ?? 1234);
    this.assist = false;
    this.t = 0;
    this.st = H.stats(hero);
    const camp = R.CAMPS[hero.camp] || R.CAMPS[0];
    const at = hero.camp ? { x: camp.x, z: camp.z + 1 } : R.SPAWN;
    this.p = { x: at.x, z: at.z, y: height(at.x, at.z), vy: 0, vx: 0, vz: 0, yaw: Math.PI, ground: true, air: 0, hp: this.st.maxHp, ward: 0, wardT: 0,
      ess: 0, alive: true, deadT: 0, gcd: 0, gcdMax: T.gcdSec, cds: [0, 0, 0, 0, 0], cast: null, queue: null, dodge: 0, dodgeCd: 0, dx: 0, dz: 0,
      iframe: 0, swing: 0, combatT: -99, hurtT: -99, buffs: [], hots: [], flasks: T.flaskCharges, flaskCd: 0, lastStand: -99, jumpBuf: -1,
      dash: null, approach: null, auto: false, anim: '', animT: 0, animSeq: 0, speed: 0, recall: 0, gather: null, stride: 0 };
    this.input = { x: 0, z: 0, camYaw: Math.PI };
    this.target = -1; this.ally = 0;
    this.mobs = R.SPAWNS.map((s, i) => ({ i, kind: s.kind, k: R.KINDS[s.kind], lvl: s.lvl, x: s.x, z: s.z, y: height(s.x, s.z), yaw: 0, hp: 1, max: 1, state: 'idle', gen: 0, dots: [], flash: 0, kx: 0, kz: 0, pred: 0, swingT: 9, target: 0, cast: null }));
    this.others = new Map();
    this.teles = []; this.seenTele = new Set();
    this.loot = []; this.orbs = [];
    this.taken = new Set();
    this.view = null; this.viewT = 0;
    this.area = null; this.dialog = null;
    this.deaths = 0; this.streak = 0; this.pity = 0;
    this.counts = { casts: 0, kills: 0, jumps: 0, dodges: 0, looted: 0, accepted: 0, turned: 0, infused: 0, pacts: 0, refused: 0, interrupts: 0 };
    this.pendingPact = false; this.bossFight = null; this.corpse = null;
    this.idleT = 0; this.lastProgress = 0; this.dirty = false;
    this.attach(opts.link || new LocalRealm(opts.seed ?? 7, opts.realm));
  }

  get cls() { return CLASSES[this.hero.cls]; }
  get inCombat() { return this.t - this.p.combatT < T.combatLingerSec; }
  get me() { return this.view?.heroes.get(this.link.id); }
  get party() { const id = this.me?.party; return id ? this.view.parties.get(id) : null; }
  get pactOn() { const p = this.party; return !!p && p.pact - (this.t - this.viewT) > 0; }
  allies() { const id = this.me?.party; return id ? [...this.others.values()].filter((o) => o.party === id) : []; }
  get tgt() { return this.target >= 0 ? this.mobs[this.target] : null; }

  // ------------------------------------------------------------ realm link
  attach(link) {
    this.link = link;
    this.ledger = null; this.killSeq = -1; this.fxSeq = -1;
    this.others.clear(); this.teles = []; this.seenTele.clear();
    this.ally = 0; this.bossFight = null;
    for (const m of this.mobs) { m.pred = 0; m.dots = []; m.fresh = true; }
    link.pose(this.pose());
    const v = link.view();
    if (v) this.adopt(v);
  }
  pose() {
    const p = this.p;
    return { x: p.x, z: p.z, yaw: wrap(p.yaw), cls: this.hero.cls, lvl: this.hero.lvl,
      hp: p.alive ? clamp(Math.ceil((p.hp / this.st.maxHp) * 1000), 1, 1000) : 0, target: this.target,
      flags: (p.iframe > 0 ? 1 : 0) | (p.cast ? 2 : 0) | (!p.ground ? 4 : 0) | (this.inCombat ? 8 : 0), look: H.lookBits(this.hero),
      act: p.animSeq & 63, anim: p.animSlot || 0 };
  }
  send(op, a, b, c) {
    if (!this.link.live) this.link.pose(this.pose());
    const ok = this.link.cmd(op, a, b, c);
    if (!this.link.live) this.adopt(this.link.view());
    return ok;
  }

  adopt(v) {
    const first = this.killSeq < 0;
    const prevParty = this.me?.party || 0, hadPact = this.pactOn;
    this.view = v; this.viewT = this.t;
    for (const s of v.mobs) {
      const m = this.mobs[s.i];
      const was = m.state;
      if (m.fresh || s.gen !== m.gen || (was === 'dead' && s.state !== 'dead') || was === 'gone') {
        m.x = s.x; m.z = s.z; m.yaw = s.yaw; m.pred = 0; m.dots = []; m.fresh = false; m.y = height(m.x, m.z);
        if (s.gen !== m.gen && this.target === m.i && was !== 'idle') this.target = -1;
      }
      if (s.hp < m.hp || !this.link.live) m.pred = this.link.live ? Math.max(0, m.pred - Math.max(0, m.hp - s.hp)) : 0;
      const hadCast = m.cast;
      Object.assign(m, { tx: s.x, tz: s.z, tyaw: s.yaw, hp: s.hp, max: s.max, state: s.state, gen: s.gen, target: s.target, cast: s.cast, stun: s.stun, exposed: s.exposed });
      if (s.cast) m.castEnd = this.t + s.cast.left;
      if (s.cast && (!hadCast || hadCast.kind !== s.cast.kind) && !first) this.onMobCast(m);
      if (s.state === 'dead' && was === 'fight') { m.diedT = this.t; this.emit('mobDie', m); }
      if ((s.state === 'dead' || s.state === 'gone' || s.state === 'evade') && this.target === m.i) {
        if (s.state !== 'evade' || !this.p.alive) this.dropTarget(m);
      }
      if (s.state === 'fight' && s.target === this.link.id) this.p.combatT = this.t;
    }
    // ledger
    const me = v.heroes.get(this.link.id);
    if (me) {
      if (this.ledger && !first) {
        const hurt = me.hurt - this.ledger.hurt, mend = me.mend - this.ledger.mend, ward = me.ward - this.ledger.ward;
        if (mend > 0) this.heal((mend / 1000) * this.st.maxHp, true);
        if (ward > 0) this.addWard((ward / 1000) * this.st.maxHp);
        if (hurt > 0) this.damage(hurt, me.hurtBy, me.hurtKind);
      }
      this.ledger = { ...me };
    }
    // others
    const seen = new Set();
    const upsert = (id, o) => {
      seen.add(id);
      let e = this.others.get(id);
      if (!e) { e = { id, x: o.x, z: o.z, y: height(o.x, o.z), yaw: o.yaw, animT: 9, actSeq: o.actSeq, speed: 0 }; this.others.set(id, e); }
      if (o.actSeq !== e.actSeq) { e.actSeq = o.actSeq; e.animT = 0; e.act = o.act; if (!o.bot) this.emit('peerAct', e); }
      Object.assign(e, { tx: o.x, tz: o.z, tyaw: o.yaw, hp: o.hp, cls: o.cls, lvl: o.lvl, party: o.party, name: o.name, bot: !!o.bot, roam: !!o.roam, target: o.target, look: o.look ?? (o.bot ? (o.lvl > 5 ? 2 : 1) | 4 : 0), flags: o.flags || 0 });
      if (Math.hypot(e.tx - e.x, e.tz - e.z) > 25) { e.x = e.tx; e.z = e.tz; }
    };
    for (const b of v.bots) upsert(b.id, { ...b, bot: true });
    for (const o of this.link.peers?.() || []) upsert(o.id, { ...o, party: v.heroes.get(o.id)?.party || 0 });
    for (const id of this.others.keys()) if (!seen.has(id)) { this.others.delete(id); if (this.ally === id) this.ally = 0; }

    // telegraphs
    const old = new Map(this.teles.map((t) => [t.id, t]));
    this.teles = v.teles.map((t) => {
      const o = old.get(t.id);
      return { ...t, start: o ? o.start : this.t - t.age, hitDone: o?.hitDone || false, tickAt: o?.tickAt || 0 };
    });
    for (const t of this.teles) if (!old.has(t.id) && !first && t.age < 0.5) this.emit('tele', t);
    if (first) for (const t of this.teles) if (t.age >= t.dur) t.hitDone = true;

    // fx & kills
    const maxK = v.kills.length ? v.kills[v.kills.length - 1][0] : 0, maxF = v.fx.length ? v.fx[v.fx.length - 1][0] : 0;
    if (first) { this.killSeq = maxK; this.fxSeq = maxF; }
    for (const f of v.fx) if (f[0] > this.fxSeq) { this.fxSeq = f[0]; this.onFx(f); }
    for (const k of v.kills) if (k[0] > this.killSeq) { this.killSeq = k[0]; if (k[2].includes(this.link.id)) this.onKill(this.mobs[k[1]], k[3]); }

    // party changes
    const party = me?.party || 0;
    if (!first && party !== prevParty) {
      this.emit(party ? 'partyJoin' : 'partyLeave', this.allies());
      if (party) { const b = this.allies().find((a) => a.bot); if (b) this.bark(b, 'join'); }
    }
    if (!first && this.pactOn && !hadPact) {
      this.counts.pacts++;
      this.emit('pact', this.party);
      this.progress((g) => g.pact);
      const b = this.allies().find((a) => a.bot); if (b) this.bark(b, 'pact');
    }
    if (this.pendingPact && party) { this.pendingPact = false; this.sealPact(); }

    // boss
    const ph = v.boss.phase;
    if (ph !== (this.bossPhase || 0)) {
      const near = Math.hypot(this.p.x - R.ARENA.x, this.p.z - R.ARENA.z) < 45;
      if (ph === 1 && near) { this.bossFight = { start: this.t, hits: 0 }; if (!first) { this.emit('bossStart'); const b = this.allies()[0]; if (b) this.bark(b, 'boss'); } }
      else if (ph > 1 && near) { this.bossFight ||= { start: this.t, hits: 0 }; this.emit('bossPhase', ph); }
      else if (ph === 0 && this.mobs[R.BOSS].state !== 'dead') { if (this.bossFight) this.emit('bossReset'); this.bossFight = null; }
      this.bossPhase = ph;
    } else if (ph && !this.bossFight && this.p.alive && Math.hypot(this.p.x - R.ARENA.x, this.p.z - R.ARENA.z) < R.ARENA.r + 4) {
      this.bossFight = { start: this.t, hits: 0 }; this.emit('bossJoin');
    }
  }

  bark(e, kind) { const l = BARKS[kind]; if (e?.bot) this.emit('bark', { e, text: l[Math.floor(this.rand() * l.length)] }); }

  onMobCast(m) {
    if (dist(m, this.p) > 45) return;
    this.emit('mobCast', m);
  }
  onFx([, kind, a, b, val]) {
    const F = R.FX;
    if (kind === F.SWING || kind === F.BOLT) {
      const m = this.mobs[a]; if (!m) return;
      m.swingT = 0;
      if (dist(m, this.p) < 50) this.emit('mobAttack', { m, to: b === this.link.id ? this.p : this.others.get(b), bolt: kind === F.BOLT, big: kind === F.BOLT && val === 1 });
    } else if (kind === F.BOT) {
      const e = this.others.get(a), m = this.mobs[b];
      if (e && m && dist(m, this.p) < 50) { m.flash = Math.max(m.flash, 0.35); this.emit('botHit', { e, m, val }); }
    } else if (kind === F.BOTHEAL) {
      const e = this.others.get(a), to = b === this.link.id ? this.p : this.others.get(b);
      if (e && to && dist(e, this.p) < 50) this.emit('botHeal', { e, to });
    } else if (kind === F.KICKED) {
      const m = this.mobs[b];
      if (a === this.link.id) this.counts.interrupts++;
      if (m && dist(m, this.p) < 45) this.emit('kicked', { m, mine: a === this.link.id });
    } else if (kind === F.BURST) {
      const t = this.teles.find((x) => x.id === b);
      if (b === 0) this.emit('nova', this.mobs[a]);
      else if (t) this.burst(t);
    }
  }
  burst(t) { if (t.burst) return; t.burst = true; if (Math.hypot(t.x - this.p.x, t.z - this.p.z) < 60) this.emit('burst', t); }

  // ------------------------------------------------------------ vitals
  refresh() {
    const ratio = this.p.hp / this.st.maxHp;
    this.st = H.stats(this.hero);
    if (this.p.alive) this.p.hp = clamp(ratio * this.st.maxHp, 1, this.st.maxHp);
    this.dirty = true;
  }
  heal(n, show) {
    const p = this.p; if (!p.alive || n <= 0) return;
    const got = Math.min(n, this.st.maxHp - p.hp);
    p.hp += got;
    if (show && got >= 1) this.emit('heal', { n: Math.round(got) });
  }
  addWard(n) { this.p.ward = Math.max(this.p.ward, n); this.p.wardT = 10; this.emit('ward', { n }); }
  damage(raw, src, kind) {
    const p = this.p; if (!p.alive) return;
    let n = raw * (1 - this.st.armor);
    if (this.assist) { n *= T.assistTakenRatio; if (this.bossFight) this.bossFight.assisted = true; }
    // No hidden help in the ranked fight.
    if (T.on.adaptive && !this.view?.boss.phase) n *= 1 - Math.min(T.adaptiveMaxRatio, this.deaths * 0.05);
    if (p.ward > 0) { const a = Math.min(p.ward, n); p.ward -= a; n -= a; this.emit('absorb', { n: Math.round(a) }); }
    p.combatT = p.hurtT = this.t;
    if (n < 0.5) return;
    if (T.on.lastStand && n >= p.hp && p.hp > this.st.maxHp * T.lastStandAboveRatio && this.t - p.lastStand > T.lastStandCdSec) {
      n = p.hp - 1; p.lastStand = this.t;
    }
    p.hp -= n;
    if (this.bossFight && kind) this.bossFight.hits++;
    if (p.recall) { p.recall = 0; this.emit('toast', 'Recall interrupted'); }
    p.gather = null;
    this.emit('hurt', { n: Math.round(n), src: this.mobs[src], kind });
    if (this.target < 0 && this.mobs[src]?.state === 'fight') this.setTarget(src, true);
    if (p.hp <= 0.01) this.die(src, kind);
  }
  die(src, kind) {
    const p = this.p;
    Object.assign(p, { hp: 0, alive: false, deadT: 0, cast: null, queue: null, dash: null, approach: null, ward: 0, buffs: [], hots: [], auto: false, dodge: 0, ess: 0, jumpBuf: -1 });
    this.deaths++; this.closeDialog();
    const m = this.mobs[src];
    this.cause = m ? `${kind && CAST_NAMES[kind] ? CAST_NAMES[kind][0] + ' from ' : ''}${m.k.name}` : 'Your wounds';
    this.causeHint = kind && CAST_NAMES[kind] ? CAST_NAMES[kind][1] : m?.k.elite ? 'Elites hit hard. Bring companions, or come back stronger.' : 'Pull one foe at a time and keep your flask ready.';
    const lost = Math.min(60, Math.floor(this.hero.ichor * 0.2));
    if (this.corpse) this.corpse = null;
    if (lost >= 5) { this.hero.ichor -= lost; this.corpse = { x: p.x, z: p.z, n: lost }; }
    this.target = -1;
    this.emit('died', { cause: this.cause, hint: this.causeHint, lost: this.corpse?.n || 0 });
    this.link.pose(this.pose());
  }
  respawn() {
    const p = this.p;
    if (p.alive || p.deadT < T.respawnDelaySec) return false;
    let best = R.CAMPS[0], bd = 1e9;
    R.CAMPS.forEach((c, i) => { const d = dist(c, p); if (d < bd && (((this.hero.seen >> i) & 1) || d < 60)) { bd = d; best = c; } });
    this.place(best.x, best.z + 1);
    Object.assign(p, { alive: true, hp: this.st.maxHp, flasks: T.flaskCharges, flaskCd: 0, combatT: -99, cds: [0, 0, 0, 0, 0], iframe: 1.5 });
    this.link.pose(this.pose());
    this.emit('respawn', best);
    return true;
  }
  place(x, z, yaw) {
    const p = this.p;
    Object.assign(p, { x, z, y: height(x, z), vy: 0, vx: 0, vz: 0, ground: true, dash: null, approach: null, dodge: 0 });
    if (yaw !== undefined) p.yaw = yaw;
    this.emit('placed', p);
  }

  // ------------------------------------------------------------ targeting
  valid(m) { return m && m.hp > 0 && (m.state === 'idle' || m.state === 'fight'); }
  setTarget(i, quiet) {
    if (i === this.target) return;
    this.target = i;
    if (i < 0) { this.p.auto = false; this.p.approach = null; }
    if (!quiet) this.emit('target', this.tgt);
  }
  dropTarget(m) {
    this.setTarget(-1, true);
    // Flow on to the next attacker.
    const next = this.mobs.filter((o) => o !== m && o.state === 'fight' && this.engagedByMe(o) && dist(o, this.p) < 35).sort((a, b) => dist(a, this.p) - dist(b, this.p))[0];
    if (next && this.p.alive) { this.setTarget(next.i, true); this.p.auto = true; }
  }
  engagedByMe(m) { return m.target === this.link.id || (!!this.me?.party && this.others.get(m.target)?.party === this.me.party); }
  candidates(cone = T.tabConeRad) {
    const yaw = this.input.camYaw;
    return this.mobs.filter((m) => this.valid(m)).map((m) => {
      const d = dist(m, this.p), a = Math.abs(wrap(Math.atan2(m.x - this.p.x, m.z - this.p.z) - yaw));
      const engaged = m.state === 'fight' && this.engagedByMe(m);
      return { m, d, a, s: d + a * 10 - (engaged ? 25 : 0) + (m.k.dummy ? 12 : 0) + (m.k.add ? -10 : 0) };
    }).filter((c) => c.d < T.tabRangeM && (c.a < cone || c.d < 10 || c.s < c.d)).sort((a, b) => a.s - b.s);
  }
  tab() {
    if (!this.p.alive) return;
    let c = this.candidates();
    if (!c.length) c = this.candidates(4);
    if (!c.length) return this.refuse('No enemies nearby');
    if (!this.tabbed || this.t - this.tabbed.t > 4) this.tabbed = { seen: new Set(), t: 0 };
    let pick = c.find((x) => !this.tabbed.seen.has(x.m.i) && x.m.i !== this.target);
    if (!pick) { this.tabbed.seen.clear(); pick = c.find((x) => x.m.i !== this.target) || c[0]; }
    this.tabbed.seen.add(pick.m.i); if (this.target >= 0) this.tabbed.seen.add(this.target);
    this.tabbed.t = this.t;
    this.setTarget(pick.m.i);
  }
  refuse(text, slot = -1) { this.counts.refused++; this.emit('refuse', { text, slot }); return false; }

  // ------------------------------------------------------------ abilities
  ability(i) { return this.cls.abilities[i]; }
  reach(a, m) { return a.range + (m ? m.k.r : 0) + (a.range < 6 ? 0.4 : 0); }
  // Why an ability can't run right now (ignoring range and the global cooldown).
  blocker(i) {
    const a = this.ability(i), p = this.p;
    if (this.hero.lvl < a.lvl) return `Unlocks at level ${a.lvl}`;
    if (p.cds[i] > 0) return 'Not ready yet';
    if (a.cost && p.ess < a.cost) return 'Not enough essence';
    if (a.price && p.hp <= a.price * this.st.maxHp + 1) return 'Not enough health';
    return '';
  }
  use(i) {
    const p = this.p, a = this.ability(i);
    if (!a || !p.alive) return false;
    this.idleT = 0;
    if (this.hero.lvl < a.lvl) return this.refuse(`${a.name} unlocks at level ${a.lvl}`, i);
    // queue just before the global cooldown or a cast ends
    const wait = Math.max(a.offGcd ? 0 : p.gcd, p.cast ? p.cast.dur - p.cast.t : 0, p.cds[i]);
    if (wait > 0) {
      if (T.on.buffer && wait * 1000 <= T.queueWindowMs) { p.queue = { i, t: this.t }; this.emit('queued', i); return true; }
      return this.refuse(p.cds[i] > 0.05 && p.cds[i] >= wait ? 'Not ready yet' : '', i);
    }
    const why = this.blocker(i);
    if (why) return this.refuse(why, i);
    let m = null;
    if (a.target === 'enemy') {
      m = this.tgt;
      if (!this.valid(m)) {
        const c = this.candidates(1.4)[0] || this.candidates(4)[0];
        if (!c) return this.refuse('No target', i);
        this.setTarget(c.m.i); m = c.m;
      }
      const d = dist(p, m);
      const over = d - this.reach(a, m) - T.rangeSlackM * (a.range < 6 ? 0.5 : 1);
      if (over > 0) {
        const steering = Math.hypot(this.input.x, this.input.z) > 0.1;
        if (T.on.magnetism && a.range < 6 && over < T.lungeM) {
          // A short step closes the last gap.
          const k = Math.min(over + 0.4, d) / d; p.x += (m.x - p.x) * k; p.z += (m.z - p.z) * k; collide(p, T.bodyRadiusM);
        } else if (T.on.autoApproach && d < 45 && (!steering || (this.moveVec().x * (m.x - p.x) + this.moveVec().z * (m.z - p.z)) / d > 0.5)) {
          p.approach = { i, t: 0, steer: steering }; p.auto = true; this.emit('approach', m); return true;
        } else return this.refuse('Out of range', i);
      }
    }
    p.approach = null; p.recall = 0; p.gather = null;
    if (a.cast) {
      const dur = a.cast * (1 - this.buffSum('haste'));
      p.cast = { i, t: 0, dur, tgt: m ? m.i : -1 };
      if (!a.offGcd) this.startGcd();
      if (m) p.yaw = Math.atan2(m.x - p.x, m.z - p.z);
      this.emit('castStart', { a, i, m });
      return true;
    }
    this.fire(i, m);
    return true;
  }
  startGcd() { const p = this.p; p.gcd = p.gcdMax = T.gcdSec * (1 - this.buffSum('haste')); }
  buffSum(k) { return this.p.buffs.reduce((s, b) => s + (b[k] || 0), 0); }
  animate(name, slot = 0) { const p = this.p; p.anim = name; p.animT = 0; p.animSeq++; p.animSlot = slot; }

  pickAlly() {
    const list = this.allies().filter((o) => o.hp > 0 && dist(o, this.p) < 40);
    const chosen = this.others.get(this.ally);
    if (chosen && list.includes(chosen)) return chosen;
    let best = null, low = this.p.hp / this.st.maxHp;
    for (const o of list) if (o.hp / 1000 < low - 0.05) { low = o.hp / 1000; best = o; }
    return best;
  }

  fire(i, m) {
    const p = this.p, a = this.ability(i);
    if (!a.offGcd && !a.cast) this.startGcd();
    p.cds[i] = a.cd || 0;
    let ally = a.target === 'ally' ? this.pickAlly() : null;
    if (a.selfRegen && ally && ally.hp > 900) ally = null;
    if (a.cost) p.ess -= a.cost;
    if (a.price) { const c = a.price * this.st.maxHp; p.hp = Math.max(1, p.hp - c); this.emit('price', { n: Math.round(c) }); }
    if (a.gain) p.ess = Math.min(T.essenceMax, p.ess + a.gain);
    this.counts.casts++;
    this.animate(a.anim, i + 1);
    if (m) { p.yaw = Math.atan2(m.x - p.x, m.z - p.z); p.auto = true; p.combatT = this.t; }
    this.emit('ability', { a, i, m, ally });

    if (a.charge || a.blink) {
      const d = dist(p, m), ang = Math.atan2(p.x - m.x, p.z - m.z);
      const stop = m.k.r + 1.3;
      if (a.blink) {
        const back = m.yaw + Math.PI, from = { x: p.x, z: p.z };
        const to = collide({ x: m.x + Math.sin(back) * stop, z: m.z + Math.cos(back) * stop });
        p.x = to.x; p.z = to.z; p.y = height(p.x, p.z); p.yaw = Math.atan2(m.x - p.x, m.z - p.z);
        this.emit('blink', { from, to: p });
      } else if (d > stop + 1) {
        p.dash = { m: m.i, t: 0, a, x: m.x + Math.sin(ang) * stop, z: m.z + Math.cos(ang) * stop };
        return;
      }
    }
    this.resolve(a, m, ally);
  }

  resolve(a, m, ally) {
    const p = this.p;
    if (a.buff) { p.buffs = p.buffs.filter((b) => b.id !== a.buff.id); p.buffs.push({ ...a.buff, t: a.buff.dur, name: a.name, icon: a.icon }); }
    if (a.ward) { if (ally) this.send(OP.WARD, ally.id, a.ward * 1000); else this.addWard(a.ward * this.st.maxHp); }
    if (a.heal) {
      if (ally) this.send(OP.HEAL, ally.id, a.heal * 1000);
      else if (a.selfRegen) p.hots.push({ rate: (a.selfRegen * this.st.maxHp) / 6, t: 6 });
      else this.heal(a.heal * this.st.maxHp, true);
    }
    if (a.groupHeal) {
      this.heal(a.groupHeal * this.st.maxHp, true);
      for (const o of this.allies()) if (o.hp > 0 && dist(o, p) < 30) this.send(OP.HEAL, o.id, a.groupHeal * 1000);
    }
    if (!a.dmg) return;
    if (a.aoe) {
      const c = a.atTarget && m ? m : p;
      const inR = this.mobs.filter((o) => this.valid(o) && dist(o, c) <= a.aoe + o.k.r);
      let hits = inR.filter((o) => o === m || o.i === this.target || (o.state === 'fight' && this.engagedByMe(o)));
      if (a.seek && this.valid(this.tgt) && !hits.includes(this.tgt) && dist(this.tgt, p) <= a.seek + this.tgt.k.r) hits.unshift(this.tgt);
      // Opening with a blast pulls only the nearest bystander.
      if (!hits.length) hits = inR.filter((o) => !o.k.boss || dist(o, c) < 8).sort((u, v) => dist(u, c) - dist(v, c)).slice(0, 1);
      for (const o of hits.slice(0, 6)) this.strike(o, a.dmg, a);
      if (hits.length && this.target < 0) this.setTarget(hits[0].i, true);
      return;
    }
    if (m) this.strike(m, a.dmg, a);
  }

  strike(m, mult, a = {}) {
    const p = this.p;
    if (!this.valid(m)) return 0;
    let n = this.st.power * mult * (0.94 + this.rand() * 0.12) * (1 + this.buffSum('dmg')) * (this.pactOn ? T.pactDmgRatio : 1);
    if (a.execute && m.hp / m.max < a.execute) n *= 1.5;
    // Bad-luck protection keeps the crit rate honest.
    const crit = !a.dotTick && this.rand() < this.st.crit + this.pity;
    if (!a.dotTick) this.pity = crit ? 0 : Math.min(0.2, this.pity + T.critPityStep);
    if (crit) n *= T.critMult;
    n = Math.max(1, Math.round(n));
    let kind = a.hit ?? HIT.NORMAL;
    if (a.kick && m.cast?.interrupt) kind = HIT.KICK;
    const leech = this.st.leech + this.buffSum('leech') + (this.pactOn ? T.pactLeechRatio : 0);
    if (leech) this.heal(n * leech, false);
    if (a.drain) this.heal(n * a.drain, true);
    if (a.dot) m.dots.push({ left: 4, mult: a.dot / 4, t: 1 });
    p.combatT = this.t;
    const shown = m.k.boss && this.view.boss.shield ? Math.round(n * 0.25) : n;
    m.flash = 1;
    if (!m.k.boss && !m.k.elite && T.on.knockback) { const d = dist(m, p) || 1; m.kx = ((m.x - p.x) / d) * T.knockbackM; m.kz = ((m.z - p.z) / d) * T.knockbackM; }
    this.emit('hit', { m, n: shown, crit, a, heavy: mult >= 2.4 });
    if (this.link.live) m.pred = Math.min(m.hp - 1, m.pred + shown);
    this.send(OP.HIT, (m.i << 4) | m.gen, Math.min(n, 60000), kind);
    if (a.kick && kind === HIT.KICK && this.valid(m)) this.send(OP.HIT, (m.i << 4) | m.gen, 1, HIT.TAUNT);
    return n;
  }

  dodge() {
    const p = this.p;
    if (!p.alive) return false;
    if (p.dodgeCd > 0) return this.refuse('', 6);
    let { x, z } = this.moveVec();
    if (Math.hypot(x, z) < 0.1) { x = Math.sin(p.yaw); z = Math.cos(p.yaw); }
    const d = Math.hypot(x, z);
    Object.assign(p, { dx: x / d, dz: z / d, dodge: T.dodgeSec, iframe: T.dodgeIFrameSec, dodgeCd: T.dodgeCdSec, cast: null, approach: null, dash: null, recall: 0, gather: null });
    p.yaw = Math.atan2(p.dx, p.dz);
    this.counts.dodges++;
    this.animate('dodge', 7);
    this.emit('dodge', p);
    return true;
  }
  flask() {
    const p = this.p;
    if (!p.alive) return false;
    if (p.flasks <= 0) return this.refuse('No flasks left. Rest at a camp.', 7);
    if (p.flaskCd > 0) return this.refuse('Not ready yet', 7);
    if (p.hp >= this.st.maxHp) return this.refuse('Already at full health', 7);
    p.flasks--; p.flaskCd = T.flaskCdSec;
    this.heal(T.flaskHealRatio * this.st.maxHp, true);
    this.emit('flask');
    return true;
  }
  sealPact() {
    const p = this.p;
    if (!p.alive) return false;
    const party = this.party;
    if (!party) {
      // Nobody to swear with: call companions and seal on arrival.
      this.pendingPact = true;
      this.emit('toast', 'You call companions to your side');
      this.send(OP.MUSTER);
      return true;
    }
    if (party.cd - (this.t - this.viewT) > 0) return this.refuse('The pact is still settling', 5);
    const c = T.pactCostRatio * this.st.maxHp;
    if (p.hp <= c + 1) return this.refuse('Not enough health', 5);
    p.hp -= c;
    this.emit('price', { n: Math.round(c) });
    this.animate('roar', 6);
    this.send(OP.PACT);
    return true;
  }
  jump() { if (this.p.alive) this.p.jumpBuf = this.t; }
  clearInput() { this.input.x = this.input.z = 0; this.p.queue = null; this.p.jumpBuf = -1; this.p.approach = null; }

  recall() {
    if (!this.p.alive) return false;
    if (this.inCombat) return this.refuse('You can’t recall during combat');
    this.p.recall = T.recallSec; this.p.cast = null;
    this.emit('recallStart');
    return true;
  }
  travel(i) {
    const c = R.CAMPS[i];
    if (!c || !((this.hero.seen >> i) & 1) || this.inCombat || !this.p.alive) return false;
    this.place(c.x, c.z + 1); this.hero.camp = i; this.dirty = true;
    this.emit('travel', c);
    return true;
  }

  // ------------------------------------------------------------ rewards
  gainXp(n) {
    const before = this.hero.lvl;
    if (before >= R.MAX_LEVEL || n <= 0) return;
    const ups = H.addXp(this.hero, n);
    this.emit('xp', Math.round(n));
    this.dirty = true;
    if (ups) {
      this.st = H.stats(this.hero);
      if (this.p.alive) this.p.hp = this.st.maxHp;
      const learned = this.cls.abilities.filter((a) => a.lvl > before && a.lvl <= this.hero.lvl);
      this.emit('levelUp', { lvl: this.hero.lvl, learned });
      this.emit('save');
    }
  }
  addIchor(n) { this.hero.ichor = Math.min(H.ICHOR_MAX, this.hero.ichor + n); this.dirty = true; }

  onKill(m, extra) {
    const h = this.hero;
    h.kills++; this.counts.kills++; this.streak++;
    this.lastProgress = this.t;
    if (this.streak % 4 === 0) this.deaths = Math.max(0, this.deaths - 1);
    const p = this.p;
    p.ess = Math.min(T.essenceMax, p.ess + 10);
    const diff = clamp(1 + (m.lvl - h.lvl) * 0.15, 0.2, 1.5);
    const xp = m.k.add ? 0 : m.k.boss ? 2500 : (m.k.elite ? 220 : 45 + m.lvl * 7) * diff;
    this.emit('kill', m);
    this.progress((g) => g.kill?.includes(m.kind));
    if (!m.k.add) {
      const ichor = m.k.boss ? 80 : m.k.elite ? 15 : 2 + Math.floor(m.lvl / 3);
      this.orbs.push({ x: m.x, z: m.z, y: m.y + 1, n: ichor, t: 0 });
      let it = null;
      if (m.k.boss) {
        it = H.makeItem(1 + Math.floor(this.rand() * 3), this.rand() < 0.35 || h.bosses === 0 ? 4 : 3, 11, Math.floor(this.rand() * 64));
        this.dropLoot(m, H.rollItem(this.rand, 10, 3));
      } else if (m.k.elite) it = H.rollItem(this.rand, m.lvl, 2, 0.2);
      else if (this.rand() < 0.38 || this.sinceDrop > 3) it = H.rollItem(this.rand, m.lvl, 0, 0.05);
      this.sinceDrop = it ? 0 : (this.sinceDrop || 0) + 1;
      if (it) this.dropLoot(m, it);
    }
    if (this.rand() < 0.25) this.bark(this.allies().find((a) => a.bot), 'kill');
    this.gainXp(xp);
    if (m.k.boss) {
      h.bosses++;
      const secs = extra / 10;
      const record = !h.best || extra < h.best;
      if (record && extra > 0) h.best = extra;
      this.emit('victory', { secs, record, hits: this.bossFight?.hits ?? 0, size: this.view.boss.size, assisted: this.assist || !!this.bossFight?.assisted });
      this.bossFight = null;
      this.emit('save');
    }
  }
  dropLoot(m, it) {
    const a = this.rand() * 6.28;
    const at = collide({ x: m.x + Math.cos(a) * 1.5, z: m.z + Math.sin(a) * 1.5 });
    const l = { x: at.x, z: at.z, y: height(at.x, at.z), it, t: 0, id: Math.random() };
    this.loot.push(l);
    if (this.loot.length > 12) this.collect(this.loot[0]);
    this.emit('drop', l);
  }
  collect(l) {
    const i = this.loot.indexOf(l); if (i < 0) return;
    this.loot.splice(i, 1);
    const how = H.giveItem(this.hero, l.it);
    this.counts.looted++;
    this.refresh();
    this.emit('loot', { it: l.it, how, up: how === 'bag' && H.itemScore(l.it) > H.itemScore(this.hero.gear[l.it.slot]) });
  }
  equip(i) { if (H.equip(this.hero, i)) { this.refresh(); this.emit('equip'); } }
  salvage(i) { const v = H.salvage(this.hero, i); if (v) { this.dirty = true; this.emit('salvage', v); } }
  infuse(it, kind) {
    const r = H.infuse(this.hero, it, kind);
    if (r !== 'ok') { this.refuse(r === 'poor' ? 'Not enough ichor' : r === 'maxed' ? 'Fully infused' : 'Choose an item'); return false; }
    this.counts.infused++;
    this.refresh();
    this.emit('infused', it);
    this.progress((g) => g.infuse);
    this.emit('save');
    return true;
  }

  // ------------------------------------------------------------ quests
  qs(i) { return H.qState(this.hero, i); }
  progress(match, n = 1) {
    QUESTS.forEach((q, i) => {
      if (this.qs(i) !== 'active' || !match(q.goal)) return;
      this.hero.quests[i] = Math.min(q.goal.n + 1, this.hero.quests[i] + n);
      this.dirty = true; this.lastProgress = this.t;
      this.emit('questProgress', { q, i, n: H.qCount(this.hero, i), done: this.qs(i) === 'ready' });
    });
  }
  accept(i) {
    if (this.qs(i) !== 'open') return false;
    const q = QUESTS[i];
    this.hero.quests[i] = 1;
    if (q.goal.infuse) { if (this.hero.ichor < 40) this.addIchor(40 - this.hero.ichor); }
    this.counts.accepted++; this.dirty = true; this.lastProgress = this.t;
    this.tracked = i;
    this.emit('questAccept', { q, i });
    this.emit('save');
    return true;
  }
  turnIn(i) {
    const q = QUESTS[i];
    if (q.goal.talk && this.qs(i) === 'active') this.hero.quests[i] = 2;
    if (this.qs(i) !== 'ready') return false;
    this.hero.quests[i] = H.DONE;
    this.counts.turned++; this.lastProgress = this.t;
    this.addIchor(q.ichor);
    const [rar, slot] = q.reward;
    const it = H.makeItem(slot, rar, Math.max(q.lvl, Math.min(this.hero.lvl, q.lvl + 2)) + (rar === 4 ? 2 : 0), i * 7 + this.hero.cls);
    const how = H.giveItem(this.hero, it);
    this.refresh();
    this.emit('questDone', { q, i, it, how });
    this.emit('loot', { it, how, up: how === 'bag' && H.itemScore(it) > H.itemScore(this.hero.gear[slot]) });
    this.gainXp(q.xp);
    this.emit('save');
    return true;
  }
  rewardFor(i) { const q = QUESTS[i], [rar, slot] = q.reward; return H.makeItem(slot, rar, Math.max(q.lvl, Math.min(this.hero.lvl, q.lvl + 2)) + (rar === 4 ? 2 : 0), i * 7 + this.hero.cls); }
  // What an NPC offers right now.
  npcQuests(id) {
    const out = [];
    QUESTS.forEach((q, i) => {
      const s = this.qs(i);
      if (q.end === id && (s === 'ready' || (s === 'active' && q.goal.talk))) out.push({ i, q, s: 'ready' });
      else if (q.giver === id && s === 'open') out.push({ i, q, s: 'open' });
      else if ((q.end === id || q.giver === id) && s === 'active') out.push({ i, q, s: 'active' });
    });
    const rank = { ready: 0, open: 1, active: 2 };
    return out.sort((a, b) => rank[a.s] - rank[b.s] || !!a.q.side - !!b.q.side);
  }
  marker(id) { const f = this.npcQuests(id)[0]; return f ? f.s : ''; }
  active() { return QUESTS.map((q, i) => ({ q, i, s: this.qs(i), n: H.qCount(this.hero, i) })).filter((e) => e.s === 'active' || e.s === 'ready'); }

  // The single place the guide points to.
  objective() {
    const act = this.active();
    const npc = (id) => NPCS.find((n) => n.id === id);
    let e = act.find((a) => a.i === this.tracked) || act.find((a) => a.s === 'ready' && !a.q.side) || act.find((a) => !a.q.side) || act[0];
    const open = QUESTS.map((q, i) => ({ q, i })).filter((o) => this.qs(o.i) === 'open' && !o.q.side);
    if (open.length && (!e || (e.q.side && e.i !== this.tracked))) { const n = npc(open[0].q.giver); return { x: n.x, z: n.z, text: `Speak with ${n.name}`, kind: 'npc' }; }
    if (!e) return null;
    if (e.s === 'ready' || e.q.goal.talk) { const n = npc(e.q.end); return { x: n.x, z: n.z, text: `Return to ${n.name}`, kind: 'turnin', i: e.i }; }
    const g = e.q.goal;
    if (g.infuse) return { text: 'Open your pack and infuse an item', kind: 'infuse', i: e.i };
    if (g.pact) return { text: this.party ? 'Seal a Blood Pact' : 'Form a party and seal a Blood Pact', kind: 'pact', i: e.i };
    let best = null, bd = 1e9;
    if (g.kill) for (const m of this.mobs) if (g.kill.includes(m.kind) && this.valid(m)) { const d = dist(m, this.p); if (d < bd) { bd = d; best = m; } }
    if (g.gather) for (const n of this.nodes()) if (n.kind === g.gather) { const d = dist(n, this.p); if (d < bd) { bd = d; best = n; } }
    return { x: best ? best.x : e.q.where[0], z: best ? best.z : e.q.where[1], text: g.text, kind: 'goal', i: e.i };
  }
  nodes() {
    const out = [];
    for (const e of this.active()) {
      const k = e.q.goal.gather;
      if (!k || e.s !== 'active') continue;
      NODES[k].at.forEach(([x, z], j) => { const id = k + j; if (!this.taken.has(id)) out.push({ id, kind: k, x, z, name: NODES[k].name, verb: NODES[k].verb }); });
    }
    return out;
  }

  // ------------------------------------------------------------ interaction
  nearby() {
    const p = this.p;
    if (!p.alive) return null;
    let best = null, bd = T.interactM;
    const consider = (o, d, bias = 0) => { if (d - bias < bd) { bd = d - bias; best = o; } };
    for (const n of NPCS) consider({ type: 'npc', o: n, label: `Talk to ${n.name}`, verb: 'Talk' }, dist(n, p), this.marker(n.id) ? 1 : 0);
    for (const n of this.nodes()) consider({ type: 'node', o: n, label: `${n.verb} ${n.name}`, verb: n.verb }, dist(n, p), 1);
    for (const l of this.loot) consider({ type: 'loot', o: l, label: `Take ${itemName(l.it, this.hero.cls)}`, verb: 'Loot' }, dist(l, p));
    return best;
  }
  interact(target = this.nearby()) {
    if (!this.p.alive) return this.respawn();
    if (!target) return this.refuse('Nothing to interact with');
    this.idleT = 0;
    const { type, o } = target;
    if (type === 'loot') { this.collect(o); return true; }
    if (type === 'node') { this.p.gather = { n: o, t: 0 }; this.p.cast = null; this.animate('gather', 0); this.emit('gatherStart', o); return true; }
    if (type === 'npc') { this.talk(o); return true; }
    return false;
  }
  talk(n) {
    const list = this.npcQuests(n.id);
    const lines = GOSSIP[n.id];
    this.gossipN = (this.gossipN || 0) + 1;
    this.dialog = { npc: n, list, pick: list[0] && list[0].s !== 'active' ? list[0] : list.length === 1 ? list[0] : null, text: lines[this.gossipN % lines.length] };
    this.p.approach = null;
    this.emit('dialog', this.dialog);
  }
  closeDialog() { if (this.dialog) { this.dialog = null; this.emit('dialog', null); } }
  // Primary button in the dialog.
  confirmDialog() {
    const d = this.dialog; if (!d) return;
    const e = d.pick;
    if (!e || e.s === 'active') return this.closeDialog();
    if (e.s === 'open') this.accept(e.i); else this.turnIn(e.i);
    const list = this.npcQuests(d.npc.id).filter((x) => x.s !== 'active');
    if (list.length) { this.dialog = { ...d, list, pick: list[0] }; this.emit('dialog', this.dialog); }
    else this.closeDialog();
  }
  invite(id) { this.send(OP.INVITE, id); this.emit('toast', `Invited ${this.others.get(id)?.name || 'hero'} to your party`); }
  joinParty(id) { this.send(OP.JOIN, id); }
  leaveParty() { this.mates = null; this.send(OP.LEAVE); }
  muster() { this.send(OP.MUSTER); }
  get invites() { return (this.view?.invites || []).filter(([, to]) => to === this.link.id).map(([f]) => this.others.get(f)).filter(Boolean); }

  // ------------------------------------------------------------ frame
  towardTarget(mv) { const m = this.tgt, p = this.p; if (!m) return false; const d = dist(m, p) || 1; return (mv.x * (m.x - p.x) + mv.z * (m.z - p.z)) / d > 0.3; }
  moveVec() {
    const { x, z, camYaw } = this.input;
    // camYaw is the direction the camera looks along.
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    return { x: fx * z - fz * x, z: fz * z + fx * x };
  }

  update(dt) {
    this.t += dt;
    const p = this.p;
    this.stepPlayer(dt);
    if (!this.link.live) {
      this.link.pose(this.pose());
      if (this.link.tick(dt)) this.adopt(this.link.view());
    } else this.link.tick?.(dt, this);

    // smooth remote entities
    const k = 1 - Math.exp(-dt / (this.link.live ? T.interpSec : 0.08));
    for (const m of this.mobs) {
      if (m.tx === undefined || m.state === 'gone') continue;
      const ox = m.x, oz = m.z;
      if (Math.abs(m.tx - p.x) + Math.abs(m.tz - p.z) > 160) { m.x = m.tx; m.z = m.tz; continue; }
      m.x += (m.tx - m.x) * k; m.z += (m.tz - m.z) * k;
      m.yaw += wrap(m.tyaw - m.yaw) * k;
      m.speed = (m.speed || 0) + (Math.hypot(m.x - ox, m.z - oz) / Math.max(dt, 1e-3) - (m.speed || 0)) * (1 - Math.exp(-dt * 10));
      m.y = height(m.x, m.z);
      m.flash = Math.max(0, m.flash - dt * (1000 / T.flashMs) * 0.6);
      m.kx *= Math.exp(-dt * 14); m.kz *= Math.exp(-dt * 14);
      m.swingT += dt;
      if (m.pred) m.pred = Math.max(0, m.pred - dt * m.max * 0.05 - (this.t - p.combatT > 1 ? m.max : 0));
      if (m.dots.length && this.valid(m)) for (const d of m.dots) {
        d.t -= dt;
        if (d.t <= 0) { d.t += 1; d.left--; this.strike(m, d.mult, { dotTick: true, hit: HIT.DOT, id: 'bleed' }); }
      }
      if (m.dots.length) m.dots = this.valid(m) ? m.dots.filter((d) => d.left > 0) : [];
    }
    for (const e of this.others.values()) {
      const ox = e.x, oz = e.z;
      e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k;
      e.yaw += wrap(e.tyaw - e.yaw) * k;
      e.speed += (Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-3) - e.speed) * (1 - Math.exp(-dt * 10));
      e.y = height(e.x, e.z); e.animT += dt;
    }
    // telegraphs: burst on time locally; online, judge our own footing
    for (const t of this.teles) {
      const age = this.t - t.start;
      if (age >= t.dur && !t.hitDone) {
        t.hitDone = true; t.tickAt = this.t + 1;
        this.burst(t);
        if (this.link.live && t.shape !== 'soak' && p.iframe <= 0 && R.inShape(t, p.x, p.z, -0.35)) this.damage(t.dmg, t.src, t.kind);
      } else if (t.hitDone && t.shape === 'pool' && this.link.live && this.t >= t.tickAt && age < t.dur + 6) {
        t.tickAt = this.t + 1;
        if (R.inShape(t, p.x, p.z)) this.damage(t.dmg * 0.35, t.src, t.kind);
      }
    }
  }

  stepPlayer(dt) {
    const p = this.p;
    p.animT += dt;
    if (!p.alive) { p.deadT += dt; p.vx = p.vz = 0; p.speed = 0; return; }
    this.idleT += dt;
    p.gcd = Math.max(0, p.gcd - dt);
    for (let i = 0; i < 5; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt); p.iframe = Math.max(0, p.iframe - dt); p.flaskCd = Math.max(0, p.flaskCd - dt);
    if (p.ward > 0 && (p.wardT -= dt) <= 0) p.ward = 0;
    for (const b of p.buffs) b.t -= dt;
    if (p.buffs.some((b) => b.t <= 0)) p.buffs = p.buffs.filter((b) => b.t > 0);
    for (const h of p.hots) { h.t -= dt; this.heal(h.rate * dt); }
    if (p.hots.length) p.hots = p.hots.filter((h) => h.t > 0);

    let mv = this.moveVec();
    const mag = Math.min(1, Math.hypot(mv.x, mv.z));
    if (mag > 0.1) {
      this.idleT = 0;
      if (p.approach && !(p.approach.steer && this.towardTarget(mv))) p.approach = null;
      if (p.recall) { p.recall = 0; }
      if (p.gather && mag > 0.3) p.gather = null;
    }

    // queued action
    if (p.queue) {
      const a = this.ability(p.queue.i);
      if (this.t - p.queue.t > T.queueWindowMs / 1000 + 0.1) p.queue = null;
      else if (!p.cast && (a.offGcd || p.gcd <= 0) && p.cds[p.queue.i] <= 0) { const i = p.queue.i; p.queue = null; this.use(i); }
    }
    // casting (movement allowed at a slower pace: this is a short-session MMO)
    if (p.cast) {
      const c = p.cast, m = this.mobs[c.tgt];
      c.t += dt;
      if (c.tgt >= 0 && !this.valid(m)) { p.cast = null; p.gcd = 0; }
      else {
        if (m) p.yaw = Math.atan2(m.x - p.x, m.z - p.z);
        if (c.t >= c.dur) {
          p.cast = null;
          const why = this.blocker(c.i);
          if (why) this.refuse(why, c.i); else this.fire(c.i, m);
        }
      }
    }
    if (p.approach) {
      const m = this.tgt, a = this.ability(p.approach.i);
      p.approach.t += dt;
      if (!this.valid(m) || p.approach.t > T.approachTimeoutSec) p.approach = null;
      else {
        const d = dist(p, m);
        if (d <= this.reach(a, m) - 0.3) { const i = p.approach.i; p.approach = null; p.vx *= 0.3; p.vz *= 0.3; this.use(i); }
        else mv = { x: (m.x - p.x) / d, z: (m.z - p.z) / d };
      }
    }

    // locomotion
    const calm = this.t - p.combatT;
    if (calm <= T.strideDelaySec || p.cast) p.runT = 0;
    else if (mag > 0.5) { p.runT = (p.runT || 0) + dt; p.stillT = 0; }
    else if ((p.stillT = (p.stillT || 0) + dt) > 0.8) p.runT = 0;
    const striding = p.runT > 1.5;
    if (striding !== !!p.striding) { p.striding = striding; this.emit('stride', striding); }
    p.stride += ((striding ? 1 : 0) - p.stride) * (1 - Math.exp(-dt * 3));
    let speed = T.runSpeedMps * (1 + (T.strideBonusRatio - 1) * p.stride) * (p.cast ? 0.6 : 1);
    p.wading = p.y < WATER_Y - 0.15;
    if (p.wading) speed *= 0.85;

    if (p.dash) {
      const m = this.mobs[p.dash.m];
      p.dash.t += dt;
      const d = dist(p, m), stop = m.k.r + 1.3, s = 42 * dt;
      if (d - s <= stop || p.dash.t > 0.8 || !this.valid(m)) {
        const a = p.dash.a; p.dash = null;
        if (this.valid(m)) { this.emit('land', { heavy: true }); this.resolve(a, m, null); }
      } else { p.x += ((m.x - p.x) / d) * s; p.z += ((m.z - p.z) / d) * s; p.yaw = Math.atan2(m.x - p.x, m.z - p.z); }
      p.vx = p.vz = 0;
    } else if (p.dodge > 0) {
      p.dodge -= dt;
      const s = T.dodgeDistM / T.dodgeSec;
      p.vx = p.dx * s; p.vz = p.dz * s;
      if (p.dodge <= 0) { p.vx = p.dx * T.runSpeedMps * (1 + T.dodgeCarryRatio) * (mag > 0.1 ? 1 : 0.3); p.vz = p.dz * T.runSpeedMps * (1 + T.dodgeCarryRatio) * (mag > 0.1 ? 1 : 0.3); }
    } else {
      const tx = mv.x * speed, tz = mv.z * speed;
      const moving = Math.hypot(tx, tz) > 0.1;
      let rate = T.runSpeedMps / (moving ? T.accelSec : T.stopSec);
      if (moving && tx * p.vx + tz * p.vz < 0) rate *= T.turnBoostRatio;
      if (!p.ground) rate *= moving ? T.airControlRatio : 0.1;
      const ex = tx - p.vx, ez = tz - p.vz, el = Math.hypot(ex, ez), mx = rate * dt * (1 + p.stride);
      if (el <= mx) { p.vx = tx; p.vz = tz; } else { p.vx += (ex / el) * mx; p.vz += (ez / el) * mx; }
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    collide(p, T.bodyRadiusM);
    // Bodies of large foes are solid-ish.
    for (const m of this.mobs) if (m.k.r > 1.4 && this.valid(m)) {
      const d = dist(p, m), min = m.k.r * 0.8;
      if (d < min && d > 0.01) { p.x = m.x + ((p.x - m.x) / d) * min; p.z = m.z + ((p.z - m.z) / d) * min; }
    }
    p.speed = Math.hypot(p.vx, p.vz);

    // facing
    let face = null;
    const m = this.tgt;
    if (p.dodge > 0 || p.dash) face = null;
    else if (this.valid(m) && (p.cast || (p.animT < 0.5 && p.auto))) face = Math.atan2(m.x - p.x, m.z - p.z);
    else if (p.speed > 0.8 && Math.hypot(mv.x, mv.z) > 0.1) face = Math.atan2(mv.x, mv.z);
    if (face !== null) p.yaw = wrap(p.yaw + wrap(face - p.yaw) * (1 - Math.exp(-dt * T.turnRatePerSec)));

    // vertical
    const gy = height(p.x, p.z);
    const canJump = p.ground || (T.on.coyote && p.air < T.coyoteTimeMs / 1000 && !p.jumped);
    if (p.jumpBuf >= 0) {
      if ((this.t - p.jumpBuf) * 1000 > T.jumpBufferMs) p.jumpBuf = -1;
      else if (canJump) { p.vy = JUMP_V; p.ground = false; p.jumped = true; p.jumpBuf = -1; p.air = 0; this.counts.jumps++; this.emit('jump'); }
    }
    if (p.ground) {
      if (gy < p.y - T.stepUpM) { p.ground = false; p.vy = 0; p.air = 0; p.jumped = false; }
      else p.y = gy;
    }
    if (!p.ground) {
      p.air += dt;
      p.vy -= GRAVITY * (p.vy < 0 ? T.fallGravityRatio : 1) * dt;
      p.y += p.vy * dt;
      if (p.y <= gy) { const hard = -p.vy; p.y = gy; p.vy = 0; p.ground = true; p.jumped = false; p.air = 0; if (hard > 3) this.emit('land', { hard }); }
    }

    // auto attack
    p.swing -= dt;
    if (p.auto && this.valid(m) && this.cls.melee && p.swing <= 0 && !p.dash && dist(p, m) <= T.meleeRangeM + m.k.r + 0.5) {
      p.swing = T.autoAttackSec * (1 - this.buffSum('haste'));
      if (p.animT > 0.4) this.animate('swing', 0);
      p.ess = Math.min(T.essenceMax, p.ess + 4);
      this.strike(m, T.autoAttackMult, { id: 'auto' });
    }
    if (this.valid(m) && dist(p, m) > 70) this.setTarget(-1, true);

    // recovery
    if (calm > T.regenDelaySec && !this.inCombat) {
      this.heal(this.st.maxHp * T.regenOutPerSec * dt);
      if (calm > 10) p.ess = Math.max(0, p.ess - T.essenceDecayPerSec * dt);
    }

    // channels
    if (p.gather) {
      p.gather.t += dt;
      if (p.gather.t >= T.gatherSec) {
        const n = p.gather.n; p.gather = null;
        this.taken.add(n.id);
        this.emit('gathered', n);
        this.progress((g) => g.gather === n.kind);
        this.gainXp(15);
      }
    }
    if (p.recall > 0) {
      p.recall -= dt;
      if (p.recall <= 0) { p.recall = 0; this.travel(0); }
    }

    // pickups
    for (const o of this.orbs) {
      o.t += dt;
      if (o.t > 0.45) {
        const d = Math.hypot(p.x - o.x, p.y + 1.2 - o.y, p.z - o.z), s = Math.min(1, ((8 + (o.t - 0.45) * 60) * dt) / Math.max(d, 0.01));
        o.x += (p.x - o.x) * s; o.y += (p.y + 1.2 - o.y) * s; o.z += (p.z - o.z) * s;
        if (d < 0.8 || o.t > 3) { o.done = true; this.addIchor(o.n); this.emit('ichor', o.n); }
      }
    }
    if (this.orbs.some((o) => o.done)) this.orbs = this.orbs.filter((o) => !o.done);
    for (const l of this.loot.slice()) { l.t += dt; if ((l.t > T.lootDelaySec && dist(l, p) < T.lootMagnetM) || l.t > 25) this.collect(l); }
    if (this.corpse && dist(this.corpse, p) < 4) { this.addIchor(this.corpse.n); this.emit('recovered', this.corpse.n); this.corpse = null; }

    // discovery
    this.slowT = (this.slowT || 0) - dt;
    if (this.slowT <= 0) {
      this.slowT = 0.4;
      if (!this.inCombat && this.rand() < 0.008) this.bark(this.allies().find((b) => b.bot && b.hp > 0), 'idle');
      const a = R.areaAt(p.x, p.z);
      if (a && a !== this.area) { this.area = a; this.emit('area', a); }
      R.CAMPS.forEach((c, i) => {
        if (dist(c, p) < 14) {
          if (!((this.hero.seen >> i) & 1)) { this.hero.seen |= 1 << i; this.emit('discover', c); this.gainXp(60); }
          if (this.hero.camp !== i) { this.hero.camp = i; this.dirty = true; }
          if (p.flasks < T.flaskCharges && !this.inCombat) { p.flasks = T.flaskCharges; this.emit('toast', 'Flasks refilled'); }
        }
      });
      if (this.dialog && dist(this.dialog.npc, p) > 8) this.closeDialog();
    }
  }
}
