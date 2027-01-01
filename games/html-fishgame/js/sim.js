// The whole game state for one angler, stepped at a fixed rate.
// Rendering, sound and UI only read this state and the events it emits.
import { T, F, gravity, jumpSpeed } from './tuning.js';
import { ZONES, zoneAt, RARITY, SPECIES, SP, CHAMPS, RAID, ODDITIES, UPGRADES, UP_IDS, costOf, GUNS, gunDps, stats, CHAMP_NEED, BOSS_NEED, LURE_COST, BOSS_LURE_COST } from './content.js';
import { clamp, sat, lerp, wrap, approach, rng, DEG, damp } from './util.js';
import * as I from './island.js';
import * as Tide from './tide.js';
import { blankSave, cloneSave, MAX_COINS, MAX_SCORE } from './save.js';
import { dims, makeFoe, stepFoe, isFoe, isAwake, guarded, foeHp, MOVES, moveScale } from './foes.js';

export const blankInput = () => ({ mx: 0, mz: 0, fire: false, aim: false, jump: false });

export const bits = n => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };

// Contracts Mae posts, generated from how many have been done.
export function contract(n, tier) {
  const R = rng(n * 7919 + 13), z = clamp(tier, 0, 4), pool = SPECIES.filter(s => s.zone === z && s.rar < 2);
  const kind = n < 3 ? ['catch', 'kill', 'perfect'][n] : R.pick(['catch', 'kill', 'species', 'perfect', 'crit', 'species']);
  const base = ZONES[z].value;
  const c = { n, kind, zone: z, have: 0 };
  if (kind === 'catch') Object.assign(c, { need: 3 + (n > 5 ? 2 : 0), text: `Land ${3 + (n > 5 ? 2 : 0)} fish from ${ZONES[z].name} or deeper` });
  if (kind === 'kill') Object.assign(c, { need: n < 3 ? 2 : 4, text: `Knock out ${n < 3 ? 2 : 4} fighting fish` });
  if (kind === 'perfect') Object.assign(c, { need: 2, text: 'Land 2 perfect hooksets' });
  if (kind === 'crit') Object.assign(c, { need: 12, text: 'Score 12 headshots' });
  if (kind === 'species') { const s = R.pick(pool); Object.assign(c, { need: 2, sp: s.i, text: `Catch 2 × ${s.name}` }); }
  c.pay = Math.round(base * (kind === 'perfect' || kind === 'crit' ? 2.5 : 3));
  return c;
}

export class Game {
  constructor(o = {}) {
    this.o = { god: false, assistReel: false, autoFire: false, assist: 'mouse', dmgTakenK: 1, quick: false, autoDraw: true, ...o };
    this.R = rng(o.seed ?? 1);
    this.save = cloneSave(o.save || blankSave());
    this.t = 0; this.events = []; this.nid = 1; this.me = 'me';
    this.fish = []; this.shots = []; this.waves = []; this.drops = []; this.allies = new Map();
    this.stats = { catches: 0, kills: 0, earned: 0, shots: 0, hits: 0, crits: 0, perfects: 0, downs: 0, best: null, bestV: 0, helps: 0, revives: 0, raids: 0, dodges: 0, casts: 0, bought: 0, champs: 0, score: 0 };
    this.dirty = false; this.stop = 0; this.slow = 0; this.slowK = 1;
    this.streak = { calm: 0, fight: 0 }; this.pressure = 0; this.force = [];
    this.targetsDown = I.PROPS.targets.map(() => 0);
    this.refresh();
    const sp = o.at || I.SPAWN;
    this.p = {
      id: 'me', x: sp.x, z: sp.z, y: I.ground(sp.x, sp.z), vx: 0, vy: 0, vz: 0, yaw: sp.yaw ?? 0, pitch: -0.05,
      hp: this.st.maxHp, ground: true, coyote: 0, jbuf: 0, dashT: 0, dashCd: 0, dx: 0, dz: 0, iframe: 0, mercy: 0, sinceHurt: 99,
      down: false, downT: 0, revive: 0, cause: '', held: 'rod', swapT: 0, gun: this.save.w, ammo: GUNS.map(g => g.mag),
      cool: 0, reloadT: 0, bloom: 0, spin: 0, trig: 0, aiming: 0, frenzy: 0, frenzyT: 0, kx: 0, kz: 0, lastDash: -9, stepD: 0, airT: 0,
    };
    this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 };
    this.prevFire = false; this.queued = null; this.needRelease = false;
    this.quest = contract(this.save.q, this.tier);
    this.gen = 0; this.owed = 0;
    this.taught = this.save.t[0] > 0 || this.save.t[1] > 0 || o.skipIntro ? 2 : 0;
    // offline tide; replaced by the hub's copy when live
    this.tide = Tide.initial(o.seed ?? 7); this.tideClock = 1000; this.live = null;
    Tide.presence(this.tide, [{ seatId: 1, online: true }]);
    this.raid = null; this.hot = null; this.placeHot();
    this.net = null; // hooks set by the link
  }

  // ------------------------------------------------------------ progress
  get up() { const u = {}; UP_IDS.forEach((k, i) => (u[k] = this.save.u[i])); return u; }
  lv(id) { return this.save.u[UP_IDS.indexOf(id)]; }
  get tier() { return Math.min(this.lv('cast'), 4); }
  refresh() { this.st = stats(this.up); }
  owns(i) { return !!((this.save.g >> i) & 1); }
  get champs() { return bits(this.save.k); }
  ev(type, o = {}) { o.type = type; o.t = this.t; this.events.push(o); return o; }

  earn(n, why) {
    n = Math.max(0, Math.round(n));
    if (!n) return 0;
    const s = this.save;
    s.e = Math.min(999_999_999, s.e + n); s.c = Math.min(MAX_COINS, s.c + n, s.e);
    this.stats.earned += n; this.stats.score = Math.min(MAX_SCORE, this.stats.earned);
    this.dirty = true;
    this.ev('earn', { n, why });
    return n;
  }
  spend(n) { if (this.save.c < n) return false; this.save.c -= n; this.dirty = true; return true; }

  buy(id) {
    const i = UP_IDS.indexOf(id); if (i < 0) return 'bad';
    const lv = this.save.u[i], c = costOf(id, lv);
    if (c === null) { this.ev('refuse', { why: 'max' }); return 'max'; }
    if (!this.spend(c)) { this.ev('refuse', { why: 'poor' }); return 'poor'; }
    this.save.u[i]++; this.refresh(); this.stats.bought++;
    if (id === 'health') this.p.hp = this.st.maxHp;
    this.ev('buy', { id, lv: lv + 1, cost: c });
    return 'ok';
  }
  buyGun(i) {
    const g = GUNS[i]; if (!g) return 'bad';
    if (this.owns(i)) { this.equip(i); return 'owned'; }
    if (!this.spend(g.cost)) { this.ev('refuse', { why: 'poor' }); return 'poor'; }
    this.save.g |= 1 << i; this.stats.bought++; this.p.ammo[i] = g.mag; this.equip(i);
    this.ev('buy', { id: g.id, gun: i, cost: g.cost });
    return 'ok';
  }
  equip(i) { if (!this.owns(i)) return false; this.p.gun = i; this.save.w = i; this.p.reloadT = 0; this.p.spin = 0; this.dirty = true; return true; }

  // Lures: 1-5 call a champion, 6 calls Ol' Chompers.
  lureInfo(n) {
    if (n === 6) {
      const lock = this.champs < BOSS_NEED ? `Beat ${BOSS_NEED} champions (${this.champs}/${BOSS_NEED})` : this.lv('cast') < 4 ? 'Needs the Orbital Sinker' : this.lv('pole') < 5 ? 'Needs the Leviathan Rod' : '';
      return { n, sp: SP.boss, cost: BOSS_LURE_COST, lock, zone: 4 };
    }
    const z = n - 1, have = this.save.z[z];
    const lock = this.lv('cast') < z ? `Needs the ${UPGRADES.cast.tiers[z][0]}` : have < CHAMP_NEED ? `Catch ${CHAMP_NEED - have} more in ${ZONES[z].name}` : '';
    return { n, sp: CHAMPS[z], cost: LURE_COST[z], lock, zone: z, beaten: !!((this.save.k >> z) & 1) };
  }
  buyLure(n) {
    const L = this.lureInfo(n);
    if (L.lock || this.save.o) { this.ev('refuse', { why: L.lock ? 'locked' : 'held' }); return 'locked'; }
    if (!this.spend(L.cost)) { this.ev('refuse', { why: 'poor' }); return 'poor'; }
    this.save.o = n; this.stats.bought++; this.ev('buy', { id: 'lure', n, cost: L.cost });
    return 'ok';
  }
  get snackCost() { return 10 + this.tier * 15; }
  buySnack() {
    if (this.p.hp >= this.st.maxHp) { this.ev('refuse', { why: 'full' }); return 'full'; }
    if (!this.spend(this.snackCost)) { this.ev('refuse', { why: 'poor' }); return 'poor'; }
    this.p.hp = this.st.maxHp; this.ev('buy', { id: 'snack', cost: this.snackCost }); this.ev('heal', { n: this.st.maxHp });
    return 'ok';
  }
  affordable() {
    for (const id of UP_IDS) { const c = costOf(id, this.lv(id)); if (c !== null && c <= this.save.c) return true; }
    return GUNS.some((g, i) => !this.owns(i) && g.cost <= this.save.c);
  }

  progressQuest(kind, o = {}) {
    const q = this.quest;
    let hit = false;
    if (q.kind === kind) hit = kind !== 'catch' || o.zone >= q.zone;
    if (q.kind === 'species' && kind === 'catch' && o.sp === q.sp) hit = true;
    if (!hit) return;
    q.have++;
    if (q.have >= q.need) {
      this.save.q = Math.min(1e7, this.save.q + 1);
      this.ev('quest', { q }); this.earn(q.pay, 'quest');
      this.quest = contract(this.save.q, this.tier);
    }
  }

  // ------------------------------------------------------------ queries
  targets() { const a = [this.p]; for (const b of this.allies.values()) if (b.fights) a.push(b); return a; }
  targetById(id) { return id === this.me ? this.p : this.allies.get(id); }
  get eye() { return this.p.y + T.eyeM; }
  aimDir(yaw = this.p.yaw, pitch = this.p.pitch) { const c = Math.cos(pitch); return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c]; }
  canSee(f) { return this.o.omniscient || Math.abs(wrap(Math.atan2(f.x - this.p.x, f.z - this.p.z) - this.p.yaw)) < 1.0; }
  foes() { return this.fish.filter(f => isFoe(f)); }
  get fighting() { return this.fish.some(f => isAwake(f) && !f.remote && (f.owner === this.me || Math.hypot(f.x - this.p.x, f.z - this.p.z) < 14)) || (!!this.raid && this.raid.live && Math.hypot(this.raid.x - this.p.x, this.raid.z - this.p.z) < 22); }
  get bossFoe() { return this.fish.find(f => f.big && isFoe(f) && (!f.remote || Math.hypot(f.x - this.p.x, f.z - this.p.z) < 40)) || (this.raid && this.raid.live ? this.raid : null); }

  near() {
    const p = this.p;
    if (p.down) return null;
    for (const a of this.allies.values()) if (a.down && Math.hypot(a.x - p.x, a.z - p.z) < T.reviveRangeM) return { kind: 'revive', a, text: `Help ${a.name} up` };
    if (Math.hypot(p.x - I.COUNTER_AT[0], p.z - I.COUNTER_AT[1]) < 3.6) return { kind: 'shop', text: 'Trade with Salty Mae' };
    for (const c of I.PROPS.caches) if (!((this.save.s >> c.i) & 1) && Math.hypot(p.x - c.x, p.z - c.z) < 2.4) return { kind: 'cache', c, text: 'Open the stash' };
    if (Math.hypot(p.x - I.TROPHY.x, p.z - I.TROPHY.z) < 3.4) return { kind: 'log', text: 'Read the catch board' };
    if (Math.hypot(p.x - I.CAMP.x, p.z - I.CAMP.z) < 3 && p.hp < this.st.maxHp) return { kind: 'rest', text: 'Warm up by the fire' };
    return null;
  }

  // ------------------------------------------------------------ input edges
  press(a, arg) {
    const p = this.p;
    if (p.down) { if ((a === 'jump' || a === 'use') ? p.downT > 0.8 : a === 'fire' && p.downT > 1.2 && !this.live) this.respawn(); return; }
    switch (a) {
      case 'jump': p.jbuf = F.jumpBuffer ? T.jumpBufferMs / 1000 : 0.001; break;
      case 'dash': if (!this.tryDash()) this.queue('dash'); break;
      case 'fire': this.trigger(); break;
      case 'reload': if (p.held === 'gun') this.reload(); else if (this.line.st !== 'idle') this.cutLine(); break;
      case 'swap': this.hold(p.held === 'rod' ? 'gun' : 'rod'); break;
      case 'rod': this.hold('rod'); break;
      case 'gun':
        if (arg === undefined || arg < 0) this.hold('gun');
        else if (this.owns(arg)) { if (p.gun !== arg || p.held !== 'gun') { this.equip(arg); p.held = 'x'; this.hold('gun'); } }
        else this.ev('refuse', { why: 'nogun' });
        break;
      case 'next': {
        const own = GUNS.map((g, i) => i).filter(i => this.owns(i));
        if (p.held === 'rod') { this.hold('gun'); break; }
        const k = own[(own.indexOf(p.gun) + (arg || 1) + own.length) % own.length];
        if (k !== p.gun) { this.equip(k); p.held = 'x'; this.hold('gun'); }
        break;
      }
      case 'use': this.use(); break;
      case 'frenzy': this.startFrenzy(); break;
      case 'alt': if (p.held === 'rod' && ['wait', 'charge', 'fly', 'bite'].includes(this.line.st)) this.cutLine(); break;
    }
  }
  queue(a) { if (F.actionBuffer) this.queued = { a, t: T.actionBufferMs / 1000 }; }
  clearInput() { this.queued = null; this.p.jbuf = 0; this.p.trig = 0; this.prevFire = false; this.needRelease = false; if (this.line.st === 'charge') this.line.st = 'idle'; }

  use() {
    const n = this.near();
    if (!n) return;
    if (n.kind === 'shop') { if (this.fish.some(f => isAwake(f) && f.owner === this.me && !f.remote)) { this.ev('refuse', { why: 'busy', text: 'Mae has ducked behind the counter. Deal with that fish!' }); return; } this.cutLine(true); this.ev('shop'); }
    else if (n.kind === 'cache') { this.save.s |= 1 << n.c.i; this.ev('cache', { c: n.c }); this.coins(n.c.x, I.ground(n.c.x, n.c.z) + 0.5, n.c.z, n.c.v, 'cache'); }
    else if (n.kind === 'log') this.ev('log');
    else if (n.kind === 'rest') { this.p.hp = this.st.maxHp; this.ev('heal', { n: 50 }); }
    else if (n.kind === 'revive') this.ev('reviving', { a: n.a });
  }

  hold(what, auto = false) {
    const p = this.p;
    if (p.held === what) return;
    if (what === 'gun') this.cutLine(true);
    p.held = what; p.swapT = T.swapS; p.reloadT = 0; p.spin = 0; p.trig = 0;
    if (this.prevFire) this.needRelease = true;
    this.ev('swap', { what, gun: p.gun, auto });
  }

  // ------------------------------------------------------------ main step
  // Returns the scaled dt actually simulated.
  step(dt, inp) {
    let sdt = dt;
    if (this.stop > 0) { this.stop -= dt; sdt = dt * 0.05; }
    else if (this.slow > 0) { this.slow -= dt; sdt = dt * lerp(1, this.slowK, sat(this.slow / 0.15)); }
    this.scale = sdt / dt;
    this.tick(sdt, inp);
    return sdt;
  }
  hitStop(ms) { if (F.hitStop && !this.live) this.stop = Math.max(this.stop, ms / 1000); }
  slowMo(k, s) { if (F.slowMo && !this.live) { this.slowK = k; this.slow = Math.max(this.slow, s); } }

  tick(dt, inp) {
    this.t += dt;
    const p = this.p;
    this.inp = inp;
    if (inp.fire && !this.prevFire) { this.prevFire = true; this.press('fire'); }
    else if (!inp.fire && this.prevFire) { this.prevFire = false; this.release(); }
    if (this.queued) { this.queued.t -= dt; const q = this.queued; if (q.t < 0) this.queued = null; else if (q.a === 'dash' && this.tryDash()) this.queued = null; }

    this.stepPlayer(dt, inp);
    if (!p.down) {
      p.swapT = Math.max(0, p.swapT - dt);
      if (p.held === 'rod') this.stepLine(dt, inp); else this.stepGun(dt, inp);
    }
    for (const f of this.fish) this.stepFish(f, dt);
    if (this.fish.some(f => f.gone)) this.fish = this.fish.filter(f => !f.gone);
    this.stepShots(dt);
    this.stepDrops(dt);
    this.stepTide(dt);
    for (let i = 0; i < this.targetsDown.length; i++) if (this.targetsDown[i] > 0) this.targetsDown[i] = Math.max(0, this.targetsDown[i] - dt);
    // auto holster once the beach is calm again
    if (this.autoDrawn && p.held === 'gun' && !this.fighting && !this.fish.some(f => f.st === 'flop' || f.st === 'fly')) {
      this.calmT = (this.calmT || 0) + dt;
      if (this.calmT > 1.6 && !inp.fire) { this.autoDrawn = false; this.hold('rod', true); }
    } else this.calmT = 0;
    if (p.held === 'rod') this.autoDrawn = false;
  }

  // ------------------------------------------------------------ movement
  wishDir(inp) {
    const s = Math.sin(this.p.yaw), c = Math.cos(this.p.yaw);
    // right = (-c, s)
    let x = s * inp.mz - c * inp.mx, z = c * inp.mz + s * inp.mx;
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    return [x, z];
  }
  tryDash() {
    const p = this.p;
    if (p.down || p.dashCd > 0 || p.dashT > 0) return false;
    if (['reel', 'yank'].includes(this.line.st)) return false;
    let [x, z] = this.wishDir(this.inp || blankInput());
    const l = Math.hypot(x, z);
    if (l < 0.1) { x = -Math.sin(p.yaw); z = -Math.cos(p.yaw); } else { x /= l; z /= l; }
    if (this.line.st !== 'idle') this.cutLine(true);
    p.dx = x; p.dz = z; p.dashT = T.dashS; p.dashCd = T.dashCooldownS; p.iframe = T.dashIframeS; p.lastDash = this.t;
    this.stats.dodges++;
    this.ev('dash', { x: p.x, z: p.z });
    return true;
  }

  stepPlayer(dt, inp) {
    const p = this.p;
    p.dashCd = Math.max(0, p.dashCd - dt); p.iframe = Math.max(0, p.iframe - dt); p.mercy = Math.max(0, p.mercy - dt);
    p.sinceHurt += dt;
    if (p.down) {
      p.downT += dt; p.vx = p.vz = 0;
      let helper = null;
      for (const a of this.allies.values()) if (!a.down && a.revives !== false && Math.hypot(a.x - p.x, a.z - p.z) < T.reviveRangeM) helper = a;
      if (helper) { p.revive += dt / T.reviveS; if (p.revive >= 1) { this.getUp(helper); return; } } else p.revive = Math.max(0, p.revive - dt * 0.5);
      const coop = [...this.allies.values()].some(a => !a.down && a.revives !== false);
      if (p.downT > (coop ? T.downCoopS : T.downS) + (helper ? 2 : 0)) this.respawn();
      return;
    }
    if (p.sinceHurt > T.regenDelayS && p.hp < this.st.maxHp) p.hp = Math.min(this.st.maxHp, p.hp + T.regenPerS * (this.fighting ? 0.25 : 1) * dt * (this.st.maxHp / 100));
    if (p.frenzyT > 0) {
      const before = p.frenzyT; p.frenzyT -= dt;
      if (before > T.frenzyWarnS && p.frenzyT <= T.frenzyWarnS) this.ev('frenzyWarn');
      if (p.frenzyT <= 0) { p.frenzyT = 0; p.frenzy = 0; this.ev('frenzyEnd'); }
    }

    const reeling = this.line.st === 'reel' || this.line.st === 'yank';
    let [wx, wz] = reeling ? [0, 0] : this.wishDir(inp);
    let sp = T.runMps;
    const surf = I.surface(p.x, p.z);
    if (p.held === 'gun') sp *= GUNS[p.gun].moveK * lerp(1, T.aimMoveK, p.aiming) * (p.spin > 0.3 ? 0.8 : 1);
    else if (this.line.st !== 'idle') sp *= this.line.st === 'charge' ? 0.6 : T.fishMoveK;
    if (surf === 'water') sp *= T.wadeMoveK;
    if (p.frenzyT > 0) sp *= 1.15;

    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dx * T.dashMps; p.vz = p.dz * T.dashMps;
      if (p.dashT <= 0) { p.vx *= T.dashCarryK; p.vz *= T.dashCarryK; }
    } else {
      const tx = wx * sp, tz = wz * sp, cur = Math.hypot(p.vx, p.vz), moving = Math.hypot(wx, wz) > 0.05;
      let rate = T.runMps / (moving ? T.accelS : T.stopS);
      if (moving && p.vx * tx + p.vz * tz < 0) rate *= T.turnK;
      if (cur > sp * 1.15 && moving) rate = (cur - sp) / T.carryDecayS + 4;
      if (!p.ground) rate = moving ? (T.runMps / T.accelS) * T.airControlK * 0.5 : 0;
      const ex = tx - p.vx, ez = tz - p.vz, el = Math.hypot(ex, ez), m = rate * dt;
      if (el <= m) { p.vx = tx; p.vz = tz; } else { p.vx += (ex / el) * m; p.vz += (ez / el) * m; }
    }
    // knock
    const kk = Math.exp(-8 * dt); p.kx *= kk; p.kz *= kk;

    // jump
    p.coyote = p.ground ? (F.coyote ? T.coyoteMs / 1000 : 0) : Math.max(0, p.coyote - dt);
    if (p.jbuf > 0) {
      if ((p.ground || p.coyote > 0) && !reeling) {
        p.vy = jumpSpeed(); p.ground = false; p.coyote = 0; p.jbuf = 0; p.cut = false; p.airT = 0;
        this.ev('jump', { surf });
      } else p.jbuf -= dt;
    }
    if (!p.ground) {
      p.airT += dt;
      if (!inp.jump && !p.cut && p.vy > 0 && p.airT > 0.06) { p.vy *= T.jumpCutK; p.cut = true; }
      if (p.dashT <= 0) p.vy = Math.max(-T.maxFallMps, p.vy - gravity() * (p.vy < 0 ? T.fallK : 1) * dt);
      else p.vy = Math.max(p.vy, 0) * 0.5;
    }

    // integrate with collision and shoreline limits
    const mx = (p.vx + p.kx) * dt, mz = (p.vz + p.kz) * dt;
    const ox = p.x, oz = p.z;
    const ok = (x, z) => { const g = I.ground(x, z); return (g > -T.maxWadeM || g > I.ground(ox, oz)) && g - p.y < T.stepUpM + (p.ground ? 0.1 : 0); };
    if (ok(p.x + mx, p.z + mz)) { p.x += mx; p.z += mz; }
    else if (ok(p.x + mx, p.z)) { p.x += mx; p.vz = 0; }
    else if (ok(p.x, p.z + mz)) { p.z += mz; p.vx = 0; }
    else { p.vx = p.vz = 0; }
    if (I.collide(p, T.radiusM) && !ok(p.x, p.z)) { p.x = ox; p.z = oz; }
    // foes have bodies
    for (const f of this.fish) if (isFoe(f) && f.st !== 'act' && !(f.air > 1)) this.pushOut(f, Math.min(f.r, 2.5) * 0.8);
    if (this.raid?.live) this.pushOut(this.raid, 2.2);

    const g = I.ground(p.x, p.z);
    if (p.ground) {
      if (g < p.y - 0.6) { p.ground = false; p.vy = 0; p.cut = true; p.airT = 0; }
      else p.y = g - p.y > 0.05 ? Math.min(g, p.y + Math.max(g - p.y, 0) * damp(30, dt) + 0.01) : g;
      const moved = Math.hypot(p.x - ox, p.z - oz); p.stepD += moved;
      if (p.stepD > 2.1) { p.stepD = 0; this.ev('step', { surf }); }
    } else {
      p.y += p.vy * dt;
      if (p.y <= g && p.vy <= 0) { this.ev('land', { v: -p.vy, surf: I.surface(p.x, p.z) }); p.y = g; p.vy = 0; p.ground = true; }
    }
  }
  pushOut(f, r) {
    const p = this.p, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), m = r + T.radiusM;
    if (d < m && d > 1e-4) { const nx = f.x + (dx / d) * m, nz = f.z + (dz / d) * m; if (I.ground(nx, nz) > -T.maxWadeM && !I.blocked(nx, nz, T.radiusM)) { p.x = nx; p.z = nz; } }
  }

  // ------------------------------------------------------------ fishing
  trigger() {
    const p = this.p, L = this.line;
    if (p.held === 'gun') { p.trig = T.actionBufferMs / 1000; return; }
    if (p.swapT > 0 && L.st === 'idle') { L.pend = true; return; }
    this.rodPress();
  }
  rodPress() {
    const L = this.line;
    if (L.st === 'idle') {
      if (this.fish.some(f => f.owner === this.me && (f.st === 'fly'))) return;
      Object.assign(L, { st: 'charge', t: 0, charge: 0 }); this.ev('charge');
    } else if (L.st === 'wait') {
      if (L.biteAt - L.t < T.hookEarlyGraceS) { this.hook(true); return; }
      L.spook = (L.spook || 0) + 1;
      if (L.t > 0.4) { this.ev('early'); if (L.spook >= 2 || !L.nibbling) this.cutLine(); else L.biteAt += 0.6; }
    } else if (L.st === 'bite') this.hook(L.t <= T.hookPerfectS);
  }
  release() {
    const L = this.line; L.pend = false;
    if (this.needRelease) { this.needRelease = false; return; }
    if (this.p.held === 'rod' && L.st === 'charge') this.cast();
  }
  cutLine(silent) {
    const L = this.line;
    if (L.st === 'idle') return;
    if (L.st === 'yank') return;
    if (!silent || L.st === 'reel') this.ev('cut', { x: L.x, z: L.z, lost: L.st === 'reel' });
    this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 };
  }

  castDist(charge, t) { const k = t < T.castTapS ? T.castTapK : charge; return lerp(T.castMinM, this.st.castM, k); }
  // Where a throw of the given length along yaw would land, and what lives there.
  preview(dist, yaw = this.p.yaw) {
    const p = this.p, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let x = p.x + fx * dist, z = p.z + fz * dist, wet = -1;
    for (let d = 0; d <= dist; d += 1) { if (I.height(p.x + fx * d, p.z + fz * d) < -0.15) { wet = d; break; } }
    // a short throw that would land on sand skips out to the water if it is close
    if (wet < 0) for (let d = dist; d <= Math.max(dist, this.st.castM) + 4; d += 1) if (I.height(p.x + fx * d, p.z + fz * d) < -0.15) { if (d < 16) { wet = d; dist = Math.max(dist, d + 5); x = p.x + fx * dist; z = p.z + fz * dist; } break; }
    const water = (x, z) => I.height(x, z) < -0.2 && !I.deckAt(x, z, 0.5);
    let ok = wet >= 0 && water(x, z);
    if (!ok && wet >= 0) {
      // overshot onto the far shore or the pier: settle for the nearest open water
      search: for (let k = 1; k <= 40; k++) for (const s of k <= 6 ? [-1.2, 1.2, -2.5, 2.5, -4, 4, 0] : [0]) {
        const d = s ? dist : dist - k; if (d < wet) continue;
        const qx = p.x + fx * d - fz * s, qz = p.z + fz * d + fx * s;
        if (water(qx, qz) && (s || d < dist - 1)) { x = qx; z = qz; dist = d; ok = true; break search; }
      }
      if (!ok && water(p.x + fx * (wet + 3), p.z + fz * (wet + 3))) { dist = wet + 3; x = p.x + fx * dist; z = p.z + fz * dist; ok = true; }
    }
    // Credit for beach crossed, so standing back from the water is not punished.
    const depth = ok ? I.depthAt(x, z) + Math.min(Math.max(0, wet - 1), 10) * 0.75 : 0;
    let zone = zoneAt(depth);
    const capped = zone > this.tier;
    zone = Math.min(zone, this.tier);
    const hot = ok && this.hot && Math.hypot(this.hot.x - x, this.hot.z - z) < this.hot.r;
    return { x, z, dist, ok, zone, depth, capped, hot: !!hot, wet };
  }
  cast(force) {
    const L = this.line, p = this.p;
    const perfect = L.t >= T.castTapS && L.charge >= T.castPerfectK;
    const pv = force || this.preview(this.castDist(L.charge, L.t));
    if (!pv.ok) { this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 }; this.ev('refuse', { why: 'land', text: 'Face the water to cast' }); return; }
    this.stats.casts++;
    Object.assign(L, { st: 'fly', t: 0, sx: p.x, sy: this.eye + 0.6, sz: p.z, tx: pv.x, tz: pv.z, x: p.x, y: this.eye, z: p.z, dur: T.castFlightBaseS + pv.dist * T.castFlightPerMS, zone: pv.zone, hot: pv.hot, dist: pv.dist, perfectCast: perfect, ox: p.x, oz: p.z });
    this.ev('cast', { x: pv.x, z: pv.z, dist: pv.dist, perfect, zone: pv.zone });
  }

  rollCatch(zone, hot, bonus) {
    const R = this.R;
    if (this.force.length) { const q = this.force.shift(); return this.makeCatch(typeof q === 'string' ? { id: q } : q, zone); }
    const lure = this.save.o;
    if (lure) { const L = this.lureInfo(lure); if (zone >= L.zone) return this.makeCatch({ id: L.sp.id, hostile: true, lure }, zone); }
    if (this.taught === 0) return this.makeCatch({ id: 'sardine', hostile: false }, 0);
    if (this.taught === 1) return this.makeCatch({ id: 'snapper', hostile: true, gentle: true }, 0);
    if (R() < 0.07) { const o = R.weighted(ODDITIES, q => q.w); return { odd: o, zone, value: Math.max(1, Math.round(ZONES[zone].value * o.k)), pull: 0.6, hostile: false }; }
    const bait = this.lv('bait'), luck = bait * 0.22 + (hot ? 0.8 : 0) + bonus;
    const pool = SPECIES.filter(s => s.zone === zone && s.rar < 3);
    // Bait below the water's tier makes the good stuff scarcer.
    const lack = Math.max(0, zone - bait);
    const sp = R.weighted(pool, s => RARITY[s.rar].w * (s.rar === 0 ? 1 : (1 + luck * s.rar) / (1 + lack)));
    return this.makeCatch({ id: sp.id, luck }, zone);
  }
  makeCatch(q, zone) {
    if (q.odd) { const o = ODDITIES.find(o => o.id === q.odd); return { odd: o, zone, value: Math.round(ZONES[zone].value * o.k), pull: 0.6, hostile: false }; }
    const sp = SP[q.id], R = this.R;
    const size = q.size ?? clamp(0.75 + (R() + R()) * 0.3 + (q.luck || 0) * 0.08 + this.lv('bait') * 0.03, 0.7, 1.8);
    const golden = q.golden ?? (!sp.champ && !sp.boss && R() < 0.04);
    const kg = sp.kg * size ** 2;
    const value = Math.round(ZONES[sp.zone].value * RARITY[sp.rar].k * size * (golden ? 3 : 1) * (1 + 0.05 * this.lv('bait')));
    let hostile = q.hostile;
    if (hostile === undefined) hostile = sp.champ || sp.boss ? true : this.rollHostile(sp);
    return { sp: sp.i, zone: sp.zone, size, kg, value, golden, hostile, pull: sp.pull * (0.85 + size * 0.2), lure: q.lure || 0, gentle: !!q.gentle };
  }
  rollHostile(sp) {
    let k = T.hostileK * sp.aggro;
    if (F.adaptive) k *= 1 - this.pressure * 0.2 + (this.p.hp < this.st.maxHp * 0.4 ? -0.15 : 0);
    let h = this.R() < k;
    if (F.pityBag) { if (this.streak.calm >= T.maxCalmStreak) h = true; else if (this.streak.fight >= T.maxFightStreak) h = false; }
    return h;
  }

  hook(perfect) {
    const L = this.line;
    L.st = 'reel'; L.t = 0; L.prog = perfect ? 0.3 : 0.15; L.ten = 0.1; L.over = 0; L.perfect = perfect;
    L.c = this.rollCatch(L.zone, L.hot, (perfect ? 0.3 : 0) + (L.perfectCast ? 0.2 : 0));
    L.mode = 'calm'; L.modeT = this.R.range(0.9, 1.5); L.side = this.R.sign(); L.lean = 0;
    L.hx = L.x; L.hz = L.z;
    const over = Math.max(0, L.c.zone - this.lv('pole'));
    L.strainUp = over; L.reelTime = (T.reelBaseS + L.dist * T.reelPerMS) * L.c.pull * (L.c.sp !== undefined && SPECIES[L.c.sp].boss ? 1.8 : 1);
    if (this.o.quick) L.reelTime *= 0.3;
    // where the line meets the shore
    L.ex = L.ox; L.ez = L.oz;
    const d = Math.hypot(L.hx - L.ox, L.hz - L.oz);
    for (let s = 0; s < d; s += 0.5) { const x = lerp(L.ox, L.hx, s / d), z = lerp(L.oz, L.hz, s / d); if (I.ground(x, z) < -0.3) { const e = Math.min(d, s + 2.5) / d; L.ex = lerp(L.ox, L.hx, e); L.ez = lerp(L.oz, L.hz, e); break; } }
    if (perfect) { this.stats.perfects++; this.save.t[3] = Math.min(1e8, this.save.t[3] + 1); this.addFrenzy(T.frenzyPerPerfect); this.progressQuest('perfect'); }
    this.ev('hook', { perfect, x: L.x, z: L.z, heavy: L.c.pull > 1.25, over });
  }

  stepLine(dt, inp) {
    const L = this.line, p = this.p, R = this.R;
    L.t += dt;
    if (L.pend && p.swapT <= 0) { L.pend = false; if (inp.fire) this.rodPress(); }
    switch (L.st) {
      case 'charge': {
        const c = sat((L.t - T.castTapS * 0.5) / T.castChargeS);
        if (c >= 1 && L.charge < 1) this.ev('charged');
        L.charge = c; L.pv = this.preview(this.castDist(c, L.t));
        break;
      }
      case 'fly': {
        const u = sat(L.t / L.dur);
        L.x = lerp(L.sx, L.tx, u); L.z = lerp(L.sz, L.tz, u);
        L.y = lerp(L.sy, 0, u) + Math.sin(u * Math.PI) * (2 + L.dist * 0.18);
        if (u >= 1) {
          L.st = 'wait'; L.t = 0; L.y = 0; L.miss = 0; L.spook = 0;
          let w = R.range(T.biteMinS, T.biteMaxS) * this.st.waitK * (L.hot ? 0.6 : 1) * (L.perfectCast ? 0.8 : 1);
          if (this.o.quick || this.force.length || this.taught < 2) w = Math.min(w, 0.9);
          L.biteAt = w; L.nibbles = [];
          const n = R.int(T.nibbleMin, T.nibbleMax);
          for (let i = 0; i < n; i++) { const at = w - 0.5 - i * R.range(0.45, 0.7); if (at > 0.4) L.nibbles.push(at); }
          L.nibbles.sort((a, b) => a - b);
          this.ev('plop', { x: L.x, z: L.z, zone: L.zone, hot: L.hot });
        }
        break;
      }
      case 'wait':
        if (Math.hypot(p.x - L.ox, p.z - L.oz) > 8) { this.cutLine(); break; }
        if (L.nibbles.length && L.t >= L.nibbles[0]) { L.nibbles.shift(); L.nibbling = 0.5; this.ev('nibble', { x: L.x, z: L.z }); }
        L.nibbling = Math.max(0, (L.nibbling || 0) - dt);
        if (L.t >= L.biteAt) { L.st = 'bite'; L.t = 0; this.ev('bite', { x: L.x, z: L.z }); }
        break;
      case 'bite':
        if (this.o.assistReel && L.t > 0.45) { this.hook(false); break; }
        if (L.t > T.hookWindowS) {
          L.miss++; this.ev('missed', { x: L.x, z: L.z });
          if (L.miss >= T.missesBeforeEscape) { this.cutLine(true); this.ev('gotAway'); }
          else { L.st = 'wait'; L.t = 0; L.biteAt = R.range(0.9, 1.6); L.nibbles = []; }
        }
        break;
      case 'reel': this.stepReel(dt, inp); break;
      case 'yank': if (L.t > 0.35) this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 }; break;
    }
  }

  stepReel(dt, inp) {
    const L = this.line, R = this.R, c = L.c;
    L.modeT -= dt;
    if (L.modeT <= 0) {
      if (L.mode === 'calm') {
        if (c.odd) L.modeT = 9;
        else { L.mode = 'warn'; L.modeT = T.surgeWarnS; L.side = R.sign(); this.ev('surgeWarn', { side: L.side }); }
      } else if (L.mode === 'warn') { L.mode = 'surge'; L.modeT = R.range(T.surgeMinS, T.surgeMaxS) * (c.gentle || this.taught === 0 ? 0.7 : 1); this.ev('surge', { side: L.side }); }
      else { L.mode = 'calm'; L.modeT = R.range(T.calmMinS, T.calmMaxS); }
    }
    const auto = this.o.assistReel;
    let reel = inp.fire || auto;
    if (auto && L.ten > 0.7) L.autoRest = true; else if (L.ten < 0.25) L.autoRest = false;
    if (auto && L.autoRest) reel = false;
    let lean = inp.mx; // +1 = right
    if (auto && !lean && L.mode === 'surge') lean = -L.side;
    const against = L.mode !== 'calm' && lean * L.side < -0.3, along = L.mode === 'surge' && lean * L.side > 0.3;
    L.lean += (lean - L.lean) * damp(10, dt); L.against = against; L.reeling = reel;
    const strain = (1 + L.strainUp * T.overloadK) * (0.75 + c.pull * 0.3) * (c.gentle ? 0.6 : 1);
    const rate = (this.st.reelK / L.reelTime) * (against ? T.leanReelK : 1);
    if (reel) {
      if (L.mode === 'surge') { L.ten += T.tensionSurgePerS * strain * (against ? T.tensionLeanK : along ? 1.3 : 1) * dt; L.prog += rate * 0.25 * dt; }
      else { L.ten += T.tensionRisePerS * strain * dt * (L.mode === 'warn' ? 1.5 : 1); L.prog += rate * dt; }
    } else {
      L.ten -= T.tensionFallPerS * dt * (against ? 1.3 : 1);
      if (L.mode === 'surge') L.prog -= T.escapePerS * (against ? 0.3 : 1) * c.pull * dt;
      else if (against) L.prog += rate * 0.2 * dt;
    }
    L.ten = clamp(L.ten, 0, 1.05); L.prog = Math.max(0, L.prog);
    if (L.ten >= 1) { L.over += dt; if (L.over > T.snapGraceS) { this.ev('snap', { x: L.x, z: L.z }); this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 }; this.needRelease = true; return; } }
    else L.over = Math.max(0, L.over - dt);
    if (L.t > 40) { this.cutLine(true); this.ev('gotAway'); return; }
    // the hooked shadow travels toward shore, swinging sideways on surges
    L.swing = (L.swing || 0) + ((L.mode === 'calm' ? Math.sin(L.t * 1.3) * 0.3 : L.side * 1) - (L.swing || 0)) * damp(3, dt);
    const u = sat(L.prog), bx = lerp(L.hx, L.ex, u), bz = lerp(L.hz, L.ez, u);
    const dx = L.ex - L.hx, dz = L.ez - L.hz, dl = Math.hypot(dx, dz) || 1;
    // facing outward along -(dx,dz); screen right of the outward view
    const rx = dz / dl, rz = -dx / dl, amp = L.swing * 3 * (1 - u * 0.7);
    L.x = bx + rx * amp; L.z = bz + rz * amp;
    if (L.prog >= 1) this.yank();
  }

  landingSpot(big) {
    const p = this.p, L = this.line;
    const base = Math.atan2(L.x - p.x, L.z - p.z);
    const want = big ? 9 : T.landAheadM;
    let best = null, bs = -1e9;
    for (let i = 0; i < 96; i++) {
      const j = i % 24, off = (j % 2 ? 1 : -1) * (0.3 + (j >> 1) * 0.24), a = base + off;
      const d = want * [1, 0.8, 0.62, 1.25][(i / 24) | 0];
      const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, g = I.ground(x, z);
      if (g < (big ? 0.1 : -0.05) || I.blocked(x, z, big ? 1.6 : 0.9)) continue;
      if (Math.abs(g - p.y) > 2.5) continue;
      let s = -Math.abs(off) * 3 - Math.abs(d - want) * 0.35 - (g < 0.1 ? 0.8 : 0);
      if (I.rayScenery(p.x, p.y + 1.5, p.z, Math.sin(a), 0, Math.cos(a), d) < d) s -= 5;
      if (I.deckAt(x, z) && big) s -= 3;
      if (s > bs) { bs = s; best = [x, z]; }
    }
    return best || I.freeSpot(p.x - Math.sin(base) * 3, p.z - Math.cos(base) * 3, 0.8);
  }

  yank() {
    const L = this.line, c = L.c;
    L.st = 'yank'; L.t = 0; this.needRelease = !!this.prevFire;
    const sp = c.sp !== undefined ? SPECIES[c.sp] : null, big = !!(sp && (sp.champ || sp.boss));
    const [x, z] = this.landingSpot(big);
    if (sp && !big) { if (c.hostile) { this.streak.fight++; this.streak.calm = 0; } else { this.streak.calm++; this.streak.fight = 0; } }
    const f = this.addFish(c, L.x, L.z, x, z);
    f.perfect = L.perfect;
    this.ev('yank', { f, x: L.x, z: L.z, big });
  }

  addFish(c, sx, sz, x, z, o = {}) {
    const sp = c.sp !== undefined ? SPECIES[c.sp] : null;
    const scale = sp ? (sp.champ || sp.boss ? 1 : clamp(0.85 + c.size * 0.18, 0.95, 1.2)) : 1;
    const d = sp ? dims(sp, scale) : { r: 0.4, h: 0.6, headY: 0.4 };
    const f = {
      id: this.nid++, c, sp: sp ? sp.i : -1, odd: c.odd?.id, owner: o.owner || this.me, st: 'fly', t: 0, age: 0,
      sx, sz, lx: x, lz: z, x: sx, y: 0, z: sz, gy: I.ground(x, z), yaw: Math.atan2(x - sx, z - sz), scale, ...d,
      kx: 0, kz: 0, flash: 0, air: 0, dur: T.yankS * (sp?.boss ? 1.6 : sp?.champ ? 1.25 : 1), hp: 1, maxHp: 1, ...o,
    };
    f.flopT = o.flopT ?? T.flopS + this.R() * T.flopJitterS * (this.o.quick ? 0.3 : 1);
    if (sp) {
      f.maxHp = f.hp = Math.round(foeHp(sp) * (sp.champ || sp.boss ? 1 : 0.8 + c.size * 0.25) * (c.gentle ? 0.7 : 1) * (o.hpK || 1));
      f.dmg = ZONES[sp.zone].dmg * sp.dmgK * (c.gentle ? 0.5 : 1);
      f.boss = !!sp.boss; f.big = !!(sp.champ || sp.boss);
    }
    this.fish.push(f);
    return f;
  }
  // Put a fighter straight onto the sand (summons, tests, capture).
  spawnFoe(id, x, z, o = {}) {
    const c = this.makeCatch({ id, hostile: true, size: 1, golden: false, ...o.c }, SP[id].zone);
    if (o.minion) c.value = Math.round(c.value * 0.3);
    const f = this.addFish(c, o.sx ?? x, o.sz ?? z, x, z, o);
    if (!o.fly) { f.x = x; f.z = z; f.y = f.gy = I.ground(x, z); this.rouse(f); if (o.now) { f.st = 'chase'; f.t = 0; } }
    return f;
  }
  rouse(f) {
    makeFoe(this, f); f.st = 'rise'; f.t = 0; f.age = 0;
    const tg = this.targetById(f.owner) || this.p; f.tgt = tg.id;
    f.yaw = Math.atan2(tg.x - f.x, tg.z - f.z);
    if (f.c.gentle) f.speed *= 0.8;
    this.gen = (this.gen % 9999) + 1; f.gen = this.gen;
    if (f.owner === this.me) {
      const used = new Set(this.fish.filter(o => o !== f && o.slot !== undefined && isFoe(o)).map(o => o.slot));
      for (let i = 0; i < Tide.SLOTS; i++) if (!used.has(i)) { f.slot = i; break; }
    }
    this.ev('rise', { f, x: f.x, z: f.z, big: f.big });
    if (f.owner === this.me && F.autoDraw && this.o.autoDraw && this.p.held === 'rod' && !this.p.down) { this.cutLine(true); if (this.line.st === 'yank') this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 }; this.hold('gun', true); this.autoDrawn = true; }
  }
  summon(f, n) {
    const sp = SPECIES[f.sp], pool = SPECIES.filter(s => s.zone === Math.max(0, sp.zone - (sp.boss ? 2 : 1)) && s.rar === 0);
    for (let i = 0; i < n; i++) {
      const a = f.yaw + (i ? 1.6 : -1.6), [x, z] = I.freeSpot(f.x + Math.sin(a) * (f.r + 2), f.z + Math.cos(a) * (f.r + 2), 0.6);
      const m = this.spawnFoe(pool[i % pool.length].id, x, z, { minion: true, parent: f.id, owner: f.owner });
      m.c.value = Math.round(ZONES[sp.zone].value * 0.3);
    }
    this.ev('summon', { f });
  }

  stepFish(f, dt) {
    if (f.remote) { this.stepRemote(f, dt); return; }
    if (f.waitKill && !(this.live && this.live.shared)) { this.kill(f, f.lastHit || {}); return; }
    switch (f.st) {
      case 'fly': {
        f.t += dt; const u = sat(f.t / f.dur);
        f.x = lerp(f.sx, f.lx, u); f.z = lerp(f.sz, f.lz, u);
        f.y = lerp(0, f.gy, u) + Math.sin(u * Math.PI) * (T.yankArcM + (f.big ? 3 : 0));
        if (u >= 1) {
          f.st = 'flop'; f.t = 0; f.y = f.gy; f.yaw += 1.2;
          this.ev('thud', { f, x: f.x, z: f.z, big: f.big });
          if (f.big) { f.flopT = 0.5; }
          if (f.odd) f.flopT = 0.5;
          if (f.minion) f.flopT = 0.15;
        }
        return;
      }
      case 'flop':
        f.t += dt;
        if (f.t >= f.flopT) {
          if (f.c.hostile) {
            f.st = 'twitch'; f.t = 0; this.ev('twitch', { f, x: f.x, z: f.z });
            if (f.minion) f.t = T.twitchS * 0.6;
          } else { f.st = 'settle'; f.t = 0; this.secure(f, false); }
        }
        return;
      case 'settle': f.t += dt; if (f.t > 1.6) f.gone = true; return;
      case 'twitch':
        f.t += dt;
        if (f.t >= T.twitchS) {
          this.rouse(f);
          const sp = SPECIES[f.sp];
          if (sp.style === 'swarm' && !f.minion) for (let i = 0; i < 2; i++) {
            const a = f.yaw + (i ? 1.5 : -1.5), [x, z] = I.freeSpot(f.x + Math.sin(a) * 2.2, f.z + Math.cos(a) * 2.2, 0.5);
            const m = this.spawnFoe(sp.id, x, z, { fly: true, sx: f.sx, sz: f.sz, minion: true, owner: f.owner, parent: f.id });
            m.dur = 0.6 + i * 0.2;
          }
        }
        return;
      case 'dead':
        f.t += dt; f.flash = Math.max(0, f.flash - dt);
        if (f.ky !== undefined) {
          f.ky -= 22 * dt; f.y += f.ky * dt;
          const nx = f.x + f.kx * dt, nz = f.z + f.kz * dt;
          if (!I.blocked(nx, nz, 0.3)) { f.x = nx; f.z = nz; }
          const g = Math.max(I.ground(f.x, f.z), -0.5);
          if (f.y < g) { f.y = g; if (f.ky < -4) { f.ky *= -0.35; this.ev('bounce', { f, x: f.x, z: f.z }); } else f.ky = 0; f.kx *= 0.6; f.kz *= 0.6; }
        }
        if (f.t > (f.popped ? 0.05 : f.big ? 4 : 2.6)) f.gone = true;
        return;
      default: stepFoe(this, f, dt);
    }
  }

  // A friend's fish. Its owner steers it; we only judge whether its attacks reach us.
  remoteAttack(f, move, tx, tz, yaw) {
    const m = MOVES[move]; if (!m || f.st === 'dead') return;
    Object.assign(f, { move, tx, tz, mk: moveScale(f), wind: Math.max(0.4, m.wind), atk: { t: 0, yaw, hit: false, fired: 0, live: false } });
    f.st = 'wind'; f.t = 0; f.marks = null;
    if (m.shape === 'rain') { f.marks = []; for (let i = 0; i < 4; i++) { const a = i * 2.1 + tx, d = i ? 3.5 : 0; f.marks.push({ x: tx + Math.sin(a) * d, z: tz + Math.cos(a) * d, r: m.rad, at: i * 0.12, done: false }); } }
    this.ev('wind', { f, move, x: f.x, z: f.z });
  }
  stepRemote(f, dt) {
    f.t += dt; f.flash = Math.max(0, f.flash - dt);
    if (f.st === 'dead') { f.atk = null; if (f.t > 2.5) f.gone = true; return; }
    const A = f.atk; if (!A) return;
    const m = MOVES[f.move], k = f.mk, p = this.p; A.t += dt;
    if (A.t < f.wind) return;
    const t = A.t - f.wind, d = Math.hypot(p.x - f.x, p.z - f.z);
    if (!A.live) {
      A.live = true; f.st = 'act'; f.t = 0; this.ev('act', { f, move: f.move, x: f.x, z: f.z });
      if (m.shape === 'ring') { this.blast(f, f.x, f.z, m.rad * k, f.dmg * m.dmg); if (m.wave) this.wave(f, f.x, f.z, f.dmg * 0.8); if (m.selfDestruct) this.ev('pop', { f, x: f.x, z: f.z, r: m.rad * k }); }
      if (m.shape === 'aim' && d < 30) { const n = Math.min(m.n, 8), base = m.nova ? A.yaw : Math.atan2(p.x - f.x, p.z - f.z); if (d < 16 || f.big) for (let i = 0; i < n; i++) this.shoot(f, p, m.nova ? base + (i / n) * 6.283 : base + (i - (n - 1) / 2) * (m.fan || 0.12), m.speed, f.dmg * m.dmg, true); }
    }
    if (m.shape === 'arc' && !A.hit && t > 0.08) { A.hit = true; if (d < m.reach * k + f.r && Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - A.yaw)) < m.arc) this.hurt(p, f.dmg * m.dmg, f); }
    if (m.shape === 'lane' && !A.hit && d < (m.width * k) / 2 + f.r * 0.6) { A.hit = true; this.hurt(p, f.dmg * m.dmg, f); }
    if (m.shape === 'target') { f.air = Math.sin(sat(t / m.act) * Math.PI) * (3 + f.r * 1.5); if (t >= m.act && !A.hit) { A.hit = true; f.air = 0; this.blast(f, f.tx, f.tz, m.rad * k, f.dmg * m.dmg); this.wave(f, f.tx, f.tz, f.dmg * 0.7); this.ev('slam', { f, x: f.tx, z: f.tz, r: m.rad * k }); } }
    if (f.marks) for (const q of f.marks) if (!q.done && t >= q.at + 0.3) { q.done = true; this.blast(f, q.x, q.z, q.r, f.dmg * m.dmg); this.ev('splashHit', { f, x: q.x, z: q.z, r: q.r }); }
    const dur = m.shape === 'lane' ? m.len / m.speed : m.act;
    if (t >= dur) { f.atk = null; f.air = 0; f.marks = null; f.st = 'rec'; f.t = 0; }
  }

  record(f) {
    const s = this.save, i = f.sp * 2, w = Math.min(1e7, Math.max(1, Math.round(f.c.kg * 10)));
    const first = s.l[i] === 0, rec = !first && w > s.l[i + 1];
    s.l[i] = Math.min(1e7, s.l[i] + 1); s.l[i + 1] = Math.max(s.l[i + 1], w);
    this.dirty = true;
    return { first, rec };
  }
  secure(f, killed) {
    if (f.owner !== this.me) return;
    const c = f.c, s = this.save;
    let v = c.value * (killed ? 1.5 : 1) * (f.perfect ? 1.15 : 1);
    if (c.odd) { this.ev('caught', { f, odd: c.odd, value: Math.round(v) }); this.coins(f.x, f.y + 0.5, f.z, v, 'odd'); return; }
    const sp = SPECIES[f.sp];
    if (f.minion) { this.coins(f.x, f.y + 0.5, f.z, v, 'kill'); return; }
    const { first, rec } = this.record(f);
    if (first && !f.big) v *= 1.5;
    v = Math.round(v);
    s.t[0] = Math.min(1e8, s.t[0] + 1); s.z[sp.zone] = Math.min(1e7, s.z[sp.zone] + 1);
    this.stats.catches++;
    if (v > this.stats.bestV) { this.stats.bestV = v; this.stats.best = sp.name; }
    if (this.taught < 2) this.taught = killed ? 2 : this.taught + 1;
    if (c.lure && s.o === c.lure) s.o = 0;
    this.addFrenzy(killed ? T.frenzyPerKill : T.frenzyPerCatch);
    this.ev('caught', { f, sp, value: v, kg: c.kg, first, rec, killed, golden: c.golden });
    this.coins(f.x, f.y + 0.6, f.z, v, killed ? 'kill' : 'catch');
    if (s.z[sp.zone] === CHAMP_NEED && !((s.k >> sp.zone) & 1)) this.ev('champReady', { sp: CHAMPS[sp.zone], zone: sp.zone });
    this.progressQuest('catch', { zone: sp.zone, sp: sp.i });
    if (!this.live) this.feedTide(1);
  }

  // ------------------------------------------------------------ guns
  get gun() { return GUNS[this.p.gun]; }
  reload() {
    const p = this.p, g = this.gun;
    if (p.reloadT > 0 || p.ammo[p.gun] >= g.mag) return false;
    p.reloadT = g.reloadS; this.ev('reload', { gun: p.gun, dur: g.reloadS });
    return true;
  }
  startFrenzy() {
    const p = this.p;
    if (p.frenzy < T.frenzyMax || p.frenzyT > 0) { this.ev('refuse', { why: 'frenzy' }); return; }
    p.frenzyT = T.frenzyS; p.ammo[p.gun] = this.gun.mag; p.reloadT = 0;
    this.ev('frenzy');
    if (p.held === 'rod') { this.cutLine(true); this.hold('gun', true); this.autoDrawn = true; }
  }
  addFrenzy(n) {
    const p = this.p; if (p.frenzyT > 0) return;
    const was = p.frenzy; p.frenzy = Math.min(T.frenzyMax, p.frenzy + n);
    if (was < T.frenzyMax && p.frenzy >= T.frenzyMax) this.ev('frenzyReady');
  }

  hittable() { const a = this.fish.filter(f => isFoe(f) && f.hp > 0); if (this.raid?.live) a.push(this.raid); return a; }

  // Nearest target to the crosshair, within a cone.
  assistTarget(coneDeg) {
    const p = this.p; let best = null, bs = coneDeg * DEG;
    for (const f of this.hittable()) {
      const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz); if (d > 60) continue;
      const cy = f.y + f.h * 0.55, yaw = Math.atan2(dx, dz), pitch = Math.atan2(cy - this.eye, d);
      const err = Math.hypot(wrap(yaw - p.yaw) * Math.cos(pitch), pitch - p.pitch) - Math.atan2(f.r, d) * 0.7;
      if (err < bs) { bs = err; best = { f, yaw, pitch, err: Math.max(0, err), d }; }
    }
    return best;
  }

  stepGun(dt, inp) {
    const p = this.p, g = this.gun, frenzy = p.frenzyT > 0;
    p.cool -= dt; p.trig -= dt; p.bloom = Math.max(0, p.bloom - dt * 4);
    p.aiming = approach(p.aiming, inp.aim ? 1 : 0, dt * 8);
    if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { p.reloadT = 0; p.ammo[p.gun] = g.mag; this.ev('reloaded', { gun: p.gun }); } }
    let held = inp.fire && !this.needRelease;
    let want = g.auto || this.o.holdFire ? held || p.trig > 0 : p.trig > 0;
    if (this.o.autoFire && !want && p.swapT <= 0) { const a = this.assistTarget(1.5); if (a && a.err <= 0.001 && a.f.st !== 'rise') want = true; }
    if (g.spinS) {
      const on = (held || inp.aim || want) && p.reloadT <= 0;
      const was = p.spin; p.spin = approach(p.spin, on ? 1 : 0, dt / (on ? g.spinS : 1.2));
      if (frenzy && on) p.spin = 1;
      if (was === 0 && p.spin > 0) this.ev('spinUp');
      if (p.spin < 1) want = false; else if (held) want = true;
    }
    if (p.cool < -dt) p.cool = -dt * 0;
    let n = 0;
    while (want && p.cool <= 0 && p.swapT <= 0 && p.reloadT <= 0 && n < 3) {
      if (p.ammo[p.gun] <= 0 && !frenzy) { this.ev('empty'); this.reload(); p.trig = 0; break; }
      this.fire(); n++; p.trig = 0;
      p.cool += 1 / (g.rps * (frenzy ? T.frenzyRateK : 1));
      if (!g.auto) break;
    }
    if (p.cool < 0 && !want) p.cool = 0;
  }

  fire() {
    const p = this.p, g = this.gun, R = this.R, frenzy = p.frenzyT > 0;
    if (!frenzy) p.ammo[p.gun]--;
    this.stats.shots++;
    let yaw = p.yaw, pitch = p.pitch;
    const soft = this.o.assist === 'soft';
    const bend = this.o.assist === 'off' ? 0 : soft ? T.assistBendDeg : T.mouseBendDeg;
    if (bend > 0) {
      const a = this.assistTarget(bend + (soft ? 3 : 0));
      if (a && a.err > 0) {
        const dy = wrap(a.yaw - yaw), dp = a.pitch - pitch, l = Math.hypot(dy, dp), m = Math.min(l, bend * DEG * 1.5);
        if (l > 1e-5) { yaw += (dy / l) * m; pitch += (dp / l) * m; }
      }
    }
    const spread = (g.spread + p.bloom) * DEG * lerp(1, 0.45, p.aiming) * (soft ? 0.7 : 1);
    const sa = R() * 6.283, sr = Math.sqrt(R()) * spread;
    yaw += Math.cos(sa) * sr; pitch += Math.sin(sa) * sr;
    p.bloom = Math.min(3, p.bloom + g.bloom);
    const [dx, dy, dz] = this.aimDir(yaw, pitch), ox = p.x, oy = this.eye, oz = p.z;
    let max = g.range * 1.5;
    const wall = Math.min(I.rayScenery(ox, oy, oz, dx, dy, dz, max), I.rayGround(ox, oy, oz, dx, dy, dz, max));
    let hit = null, ht = Math.min(max, wall + 0.3), crit = false;
    for (const f of this.hittable()) {
      const r = this.rayFoe(f, ox, oy, oz, dx, dy, dz);
      if (r && r.t < ht) { ht = r.t; hit = f; crit = r.crit; }
    }
    // bottles at the range
    let bottle = -1;
    if (!hit) I.PROPS.targets.forEach((b, i) => {
      if (this.targetsDown[i] > 0) return;
      const t = raySphere(ox, oy, oz, dx, dy, dz, b.x, b.y, b.z, 0.28);
      if (t < ht) { ht = t; bottle = i; }
    });
    const end = Math.min(ht, max), hx = ox + dx * end, hy = oy + dy * end, hz = oz + dz * end;
    const e = this.ev('shot', { gun: p.gun, x: hx, y: hy, z: hz, hit: hit ? 'foe' : bottle >= 0 ? 'glass' : wall < max ? (hy < 0.05 && I.ground(hx, hz) < 0 ? 'water' : 'ground') : 'air' });
    if (bottle >= 0) {
      this.targetsDown[bottle] = 6; this.bottles = (this.bottles || 0) + 1; this.ev('bottle', { i: bottle, x: hx, y: hy, z: hz });
      if (this.bottles === 6) { this.earn(25, 'range'); this.ev('toast', { text: 'Sharpshooter!', sub: 'Mae pays 25 coins for clearing the fence.' }); }
    }
    if (hit) {
      this.stats.hits++;
      const fall = ht > g.range ? 0.6 : 1;
      let dmg = g.dmg * this.st.dmgK * fall * (crit ? T.critK : 1) * (frenzy ? T.frenzyDmgK : 1);
      e.crit = crit;
      if (crit) { this.stats.crits++; this.progressQuest('crit'); }
      this.damage(hit, dmg, { crit, x: hx, y: hy, z: hz, dx, dz, by: this.me });
    }
    if (p.ammo[p.gun] <= 0 && !frenzy) this.reload();
  }

  rayFoe(f, ox, oy, oz, dx, dy, dz) {
    const k = T.hitboxK, r = Math.max(0.45, f.r) * k;
    // head sphere first, then a vertical capsule for the body
    const hr = Math.max(0.28, f.r * 0.62) * k;
    const th = raySphere(ox, oy, oz, dx, dy, dz, f.x, f.y + f.headY, f.z, hr);
    let tb = Infinity;
    const n = 3;
    for (let i = 0; i < n; i++) { const cy = f.y + lerp(Math.min(r, f.h * 0.3), Math.max(f.h - r, f.h * 0.5), i / (n - 1)); tb = Math.min(tb, raySphere(ox, oy, oz, dx, dy, dz, f.x, cy, f.z, r)); }
    if (th === Infinity && tb === Infinity) return null;
    const crit = th < Infinity && th <= tb + r * 0.9;
    return { t: Math.min(th, tb), crit };
  }

  damage(f, dmg, o = {}) {
    if (f.hp <= 0) return 0;
    const mine = o.by === this.me;
    let armor = false;
    if (f.raid) return this.damageRaid(f, dmg, o);
    const src = this.targetById(o.by) || this.p;
    if (guarded(f, src.x, src.z) && !(o.crit && f.big)) { dmg *= 0.3; armor = true; }
    if (f.st === 'stun' || (f.st === 'rec' && f.guard)) dmg *= 1.25;
    f.flash = T.hitFlashMs / 1000;
    if (mine) this.ev('hit', { f, dmg, crit: o.crit, armor, x: o.x, y: o.y, z: o.z });
    if (f.remote) {
      // Helping: scale by the helper's own firepower so every gun matters.
      const share = (dmg / this.power) / (f.big ? 22 : 4);
      const units = clamp(share * Tide.HP, 1, 400);
      f.hp = Math.max(1, f.hp - (units / Tide.HP) * f.maxHp); f.helped = true;
      this.net?.hit(f, units);
      return dmg;
    }
    if (F.knockback && !f.big && o.dx !== undefined && f.st !== 'act') { const k = Math.min(4, (dmg / f.maxHp) * 14) / Math.max(0.7, f.r * 1.6); f.kx += o.dx * k; f.kz += o.dz * k; }
    const shared = this.live && this.live.shared && f.slot !== undefined && this.net;
    if (shared) {
      this.net.hit(f, (dmg / f.maxHp) * Tide.HP);
      f.hp -= dmg;
      f.lastHit = o;
      if (f.hp <= 0) { f.hp = 0.01; if (!f.waitKill) f.waitKill = this.t; }
      return dmg;
    }
    f.hp -= dmg;
    if (f.hp <= 0) this.kill(f, o);
    return dmg;
  }
  // Rough sustained damage per second of this angler.
  get power() { const g = GUNS[this.bestGun]; return gunDps(g) * this.st.dmgK * (g.auto ? 0.8 : 0.6); }
  get bestGun() { let b = 0; for (let i = 0; i < GUNS.length; i++) if (this.owns(i)) b = i; return b; }

  kill(f, o = {}) {
    if (f.st === 'dead') return;
    const sp = SPECIES[f.sp];
    f.hp = 0; f.st = 'dead'; f.t = 0; f.marks = null; f.air = 0;
    const src = this.targetById(o.by) || this.p;
    let dx = o.dx ?? f.x - src.x, dz = o.dz ?? f.z - src.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const push = f.big ? 2 : 7;
    f.kx = dx * push; f.kz = dz * push; f.ky = f.big ? 5 : 6.5;
    this.ev('kill', { f, x: f.x, y: f.y + f.h * 0.5, z: f.z, big: f.big, crit: o.crit, mine: o.by === this.me });
    for (const m of this.fish) if (m.parent === f.id && f.big && isFoe(m)) { m.st = 'flee'; m.t = 0; m.air = 0; }
    if (o.by === this.me || f.owner === this.me) {
      this.stats.kills++; this.save.t[1] = Math.min(1e8, this.save.t[1] + 1); this.dirty = true;
      this.progressQuest('kill');
      this.pressure = Math.max(-1, this.pressure - 0.1);
    }
    if (f.owner === this.me) {
      const last = !this.fish.some(q => q !== f && isAwake(q) && q.owner === this.me);
      this.hitStop(f.big ? T.heavyStopMs * 1.5 : this.gun.rps > 10 ? T.killStopMs * 0.5 : T.killStopMs);
      if (f.big) this.slowMo(0.25, 1.4); else if (last && (o.crit || this.R() < 0.35)) this.slowMo(T.killSlowK, T.killSlowS);
      const close = Math.hypot(f.x - this.p.x, f.z - this.p.z) < T.closeKillM;
      const need = 1 - this.p.hp / this.st.maxHp;
      if (f.big || this.R() < T.healDropK + need * 0.4 + (close ? 0.2 : 0) - (f.minion ? 0.2 : 0)) this.drops.push({ kind: 'heal', x: f.x, y: f.gy + 0.5, z: f.z, vx: 0, vy: 5, vz: 0, t: 0, n: f.big ? 999 : T.healDropAmt * (this.st.maxHp / 100) });
      if (f.minion) this.addFrenzy(6);
      this.secure(f, true);
      if (sp.champ && !sp.raid) {
        const firstTime = !((this.save.k >> sp.zone) & 1);
        this.save.k |= 1 << sp.zone; this.stats.champs++;
        this.ev('champDown', { sp, first: firstTime, n: this.champs });
      }
      if (sp.boss) { this.save.b = Math.min(1e6, this.save.b + 1); this.won = true; this.ev('bossDown', { sp, first: this.save.b === 1 }); }
    } else if (o.by === this.me || f.helped) this.helped(f);
  }
  helped(f) {
    const v = Math.round(ZONES[this.tier].value * (f.big ? 3 : 0.5));
    this.stats.helps++; this.addFrenzy(10);
    this.ev('assist', { f, value: v });
    this.coins(f.x, f.y + 0.8, f.z, v, 'assist');
  }
  foeGone(f) { f.slot = undefined; }

  // ------------------------------------------------------------ harm
  hurt(a, dmg, src) {
    if (a.id !== this.me) { if (a.hurt) a.hurt(dmg, src); return true; }
    const p = this.p;
    if (p.down) return false;
    if (p.iframe > 0) {
      if (F.perfectDodge && this.t - p.lastDash < T.perfectDodgeS + 0.1 && !p.pd) {
        p.pd = true; this.slowMo(T.perfectDodgeSlowK, T.perfectDodgeSlowS); this.addFrenzy(15); p.dashCd = 0;
        this.ev('perfectDodge');
      }
      return false;
    }
    if (p.mercy > 0) return false;
    p.pd = false;
    dmg *= this.o.dmgTakenK * (F.adaptive ? 1 - Math.max(0, this.pressure) * 0.2 : 1);
    const max = this.st.maxHp;
    if (F.lastSliver) {
      if (p.hp < max * T.sliverK * 1.5) dmg *= T.sliverArmorK;
      if (dmg >= p.hp && p.hp > max * 0.35) dmg = p.hp - 1; // one healthy hit never flattens you
    }
    if (this.o.god) dmg = 0;
    p.hp -= dmg; p.sinceHurt = 0; p.pd = false;
    if (F.mercy) p.mercy = T.mercyS;
    const ang = src ? Math.atan2(src.x - p.x, src.z - p.z) : p.yaw;
    p.kx = -Math.sin(ang) * 6; p.kz = -Math.cos(ang) * 6;
    const name = src ? (src.raid ? RAID.name : SPECIES[src.sp]?.name || 'Something') : 'Something';
    this.ev('hurt', { dmg, ang, name, src });
    if (src && src.owner === this.me && this.line.st !== 'idle') this.cutLine();
    if (p.hp <= 0.001) this.knockDown(name);
    return true;
  }
  knockDown(name) {
    const p = this.p;
    p.hp = 0; p.down = true; p.downT = 0; p.revive = 0; p.cause = name; p.frenzyT = 0; p.dashT = 0; p.reloadT = 0;
    this.cutLine(true); this.line = { st: 'idle', t: 0, charge: 0, x: 0, y: 0, z: 0 }; this.queued = null;
    this.stats.downs++; this.save.t[2] = Math.min(1e8, this.save.t[2] + 1); this.pressure = Math.min(1, this.pressure + 0.5); this.dirty = true;
    this.ev('down', { name });
  }
  getUp(helper) {
    const p = this.p; p.down = false; p.hp = this.st.maxHp * 0.6; p.mercy = T.respawnShieldS; p.revive = 0;
    this.ev('revived', { by: helper.name });
  }
  respawn() {
    const p = this.p;
    const lost = Math.min(T.dropMax * (1 + this.tier), Math.floor(this.save.c * T.dropK));
    // an unclaimed purse from last time is folded into the new one
    let carried = 0; for (const d of this.drops) if (d.kind === 'purse') { carried += d.n; d.dead = true; }
    this.drops = this.drops.filter(d => !d.dead);
    if (lost + carried > 0) {
      this.save.c -= lost; const [x, z] = I.freeSpot(p.x, p.z, 0.5);
      this.drops.push({ kind: 'purse', x, y: I.ground(x, z) + 0.4, z, vx: 0, vy: 0, vz: 0, t: 0, n: lost + carried });
    }
    for (const f of this.fish) if (f.owner === this.me && !f.remote && f.st !== 'dead') {
      if (isFoe(f)) { f.st = 'flee'; f.t = 0; f.air = 0; f.marks = null; f.slot = undefined; } else if (f.st !== 'settle') f.gone = true;
    }
    this.shots.length = 0; this.waves.length = 0;
    Object.assign(p, { x: I.SPAWN.x, z: I.SPAWN.z, y: I.ground(I.SPAWN.x, I.SPAWN.z), vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, yaw: I.SPAWN.yaw, pitch: -0.05, hp: this.st.maxHp, down: false, ground: true, mercy: T.respawnShieldS, held: 'rod', sinceHurt: 99 });
    p.ammo = GUNS.map(g => g.mag); this.needRelease = false; this.autoDrawn = false;
    this.dirty = true;
    this.ev('respawn', { lost });
  }

  blast(f, x, z, r, dmg) {
    this.ev('blast', { f, x, z, r, move: f.move });
    for (const a of this.targets()) if (!a.down && Math.hypot(a.x - x, a.z - z) < r + T.hurtRadiusM * 0.5) this.hurt(a, dmg, f);
  }
  wave(f, x, z, dmg) { this.waves.push({ x, z, r: 1, max: f.big || f.raid ? 20 : 13, speed: 10, dmg, f, hit: new Set() }); this.ev('wave', { x, z, f }); }
  shoot(f, tg, yaw, speed, dmg, fixed) {
    const y0 = f.y + f.h * 0.7, sx = f.x + Math.sin(yaw) * f.r, sz = f.z + Math.cos(yaw) * f.r;
    const d = Math.max(1, Math.hypot(tg.x - sx, tg.z - sz));
    let a = yaw;
    if (!fixed) {
      a = Math.atan2(tg.x - sx, tg.z - sz);
      if (F.firstShotMisses && !f.shots && tg.id === this.me) a += (this.R.sign() * 1.5) / d; // the opener whizzes past
    }
    f.shots = (f.shots || 0) + 1;
    const ty = (tg.y ?? I.ground(tg.x, tg.z)) + 1.1;
    const sp = SPECIES[f.sp];
    const vy = clamp(((ty - y0) / d) * speed, -5, 5);
    this.shots.push({ x: sx, y: y0, z: sz, vx: Math.sin(a) * speed, vy, vz: Math.cos(a) * speed, t: 0, dmg, f, r: 0.35, color: sp?.look.glow || '#ff5a3c' });
    this.ev('spit', { f, x: sx, y: y0, z: sz });
  }
  stepShots(dt) {
    for (const s of this.shots) {
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      for (const a of this.targets()) {
        if (a.down || s.dead) continue;
        const ay = a.y ?? 0;
        if (Math.hypot(a.x - s.x, a.z - s.z) < s.r + T.hurtRadiusM && s.y > ay - 0.2 && s.y < ay + 1.9) { if (this.hurt(a, s.dmg, s.f) || a.id !== this.me || this.p.iframe <= 0) { s.dead = true; } }
      }
      if (!s.dead && (s.t > 4 || s.y < I.ground(s.x, s.z) - 0.1 || I.blocked(s.x, s.z, 0.1) && s.y < I.ground(s.x, s.z) + 2.5 && s.t > 0.15)) s.dead = true;
      if (s.dead) this.ev('splat', { x: s.x, y: s.y, z: s.z, color: s.color });
    }
    if (this.shots.some(s => s.dead)) this.shots = this.shots.filter(s => !s.dead);
    for (const w of this.waves) {
      const r0 = w.r; w.r += w.speed * dt;
      for (const a of this.targets()) {
        if (a.down || w.hit.has(a.id)) continue;
        const d = Math.hypot(a.x - w.x, a.z - w.z);
        if (d > r0 - 0.6 && d < w.r + 0.3) {
          w.hit.add(a.id);
          if (a.id === this.me && this.p.y - I.ground(a.x, a.z) > 0.45) { this.ev('hop', {}); this.addFrenzy(4); continue; }
          if (a.id !== this.me) continue;
          this.hurt(a, w.dmg, w.f);
        }
      }
    }
    if (this.waves.some(w => w.r > w.max)) this.waves = this.waves.filter(w => w.r <= w.max);
    if (this.p.iframe <= 0) this.p.pd = false;
  }

  // ------------------------------------------------------------ pickups
  // Coins are banked at once; the flying coins are the receipt.
  coins(x, y, z, v, why) {
    v = this.earn(v, why); if (!v) return;
    const n = clamp(Math.round(3 + Math.log2(1 + v) * 0.9), 3, 14);
    let left = v;
    for (let i = 0; i < n; i++) {
      const share = i === n - 1 ? left : Math.floor(v / n); left -= share;
      const a = this.R() * 6.283, s = this.R.range(1.5, 4);
      this.drops.push({ kind: 'coin', x, y, z, vx: Math.sin(a) * s, vy: this.R.range(4, 7.5), vz: Math.cos(a) * s, t: -i * 0.025, n: share });
    }
    this.owed = (this.owed || 0) + v;
  }
  get shownCoins() { return Math.max(0, this.save.c - (this.owed || 0)); }
  stepDrops(dt) {
    const p = this.p;
    for (const d of this.drops) {
      d.t += dt;
      const dx = p.x - d.x, dy = p.y + 1.1 - d.y, dz = p.z - d.z, dist = Math.hypot(dx, dy, dz);
      const pull = !p.down && ((d.kind === 'coin' && d.t > T.coinDelayS) || (d.kind === 'heal' && d.t > 0.6 && (dist < 7 || d.t > 2.5) && p.hp < this.st.maxHp) );
      if (pull && (F.magnetCoins || dist < T.pickupM)) {
        d.fly = (d.fly || 0) + dt;
        const s = Math.min(1, (8 + d.fly * 60) * dt / Math.max(dist, 0.01));
        d.x += dx * s; d.y += dy * s; d.z += dz * s;
        if (dist < 0.8 || d.fly > 1.5) this.collect(d);
        continue;
      }
      if (d.kind === 'coin' && (d.t > 4 || (p.down && d.t > 1))) { this.collect(d); continue; }
      d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const g = Math.max(0, I.ground(d.x, d.z)) + (d.kind === 'coin' ? 0.12 : 0.4);
      if (d.y < g) { d.y = g; d.vy *= -0.4; d.vx *= 0.7; d.vz *= 0.7; if (d.vy < 1) d.vy = 0; }
      if (d.kind === 'purse' && !p.down && Math.hypot(dx, dz) < T.pickupM + 0.4) this.collect(d);
      if (d.kind === 'heal' && d.t > 20) d.dead = true;
    }
    if (this.drops.some(d => d.dead)) this.drops = this.drops.filter(d => !d.dead);
  }
  collect(d) {
    d.dead = true;
    if (d.kind === 'coin') { this.owed = Math.max(0, this.owed - d.n); this.ev('coin', { n: d.n }); }
    else if (d.kind === 'heal') { this.p.hp = Math.min(this.st.maxHp, this.p.hp + d.n); this.ev('heal', { n: d.n }); }
    else if (d.kind === 'purse') { this.save.c = Math.min(this.save.e, this.save.c + d.n); this.dirty = true; this.ev('purse', { n: d.n }); }
  }

  // ------------------------------------------------------------ tide, hot spot, King Krab
  feedTide(n) {
    // King Krab waits his turn while a champion or legend is about
    if (this.tide.tide + n >= Tide.TIDE_MAX - 1 && (this.save.o || this.fish.some(f => f.big && !f.raid && f.st !== 'dead'))) return;
    const w = this.tide, me = w.crew[1] || { a: 0 };
    Tide.reduce(w, { p: this.tidePose(), f: [], n: 0, h: [], a: me.a + n }, { n: 0, a: me.a }, { seatId: 1, now: this.tideClock });
  }
  tidePose() { return [Tide.enc(this.p.x), Tide.enc(this.p.z), 0, 0, 0, this.p.down ? 0 : 100, 0, 0, 0, 0, 0]; }
  get tideView() { return this.live ? this.live.w : this.tide; }
  get tideNow() { return this.live ? this.live.now() : this.tideClock; }

  placeHot() {
    const w = this.tideView, k = w.hot;
    // somewhere off the southern half, inside the band this angler fishes
    const a = (k % 2 ? 1 : -1) * (0.25 + Tide.hashU(w.seed, k) * 0.75) + (k % 2 ? 0.2 : 0);
    const z = this.tier, from = ZONES[z].from, to = z < 4 ? ZONES[z + 1].from : from + 12;
    let want = lerp(from, to, 0.3 + Tide.hashU(w.seed + 5, k) * 0.25) - 2, off = Math.max(7, want);
    for (let i = 0; i < 20; i++) { const [x, zz] = I.polar(a, off); if (I.depthAt(x, zz) >= want) break; off += 1; }
    const [x, zz] = I.polar(a, off);
    this.hot = { x, z: zz, r: 4 + z * 0.8, k, tier: z, seed: w.seed };
  }

  stepTide(dt) {
    if (!this.live) {
      this.tideClock += dt * 1000;
      if (!this.o.noTide) {
        this.tideAcc = (this.tideAcc || 0) + dt;
        if (this.tide.raid && this.tideAcc > 0.1) { this.tideAcc = 0; const me = this.tide.crew[1]; Tide.reduce(this.tide, { p: this.tidePose(), f: [], n: me?.n || 0, h: [], a: me?.a || 0 }, null, { seatId: 1, now: this.tideClock }); }
        Tide.tick(this.tide, this.tideClock);
      }
    }
    const w = this.tideView, now = this.tideNow;
    if (this.hot.k !== w.hot || this.hot.tier !== this.tier || this.hot.seed !== w.seed) { this.placeHot(); this.ev('hot'); }
    const r = w.raid;
    if (r) {
      if (!this.raid || this.raid.rid !== r.id) {
        const d = dims(RAID, 1.15);
        this.raid = { id: 'raid' + r.id, rid: r.id, raid: true, big: true, sp: RAID.i, c: {}, x: Tide.dec(r.x), z: Tide.dec(r.z), y: 0, yaw: Math.PI, scale: 1.15, ...d, hp: r.hp, maxHp: r.max, flash: 0, st: 'chase', t: 0, live: false, cyc: -1, done: 0, dmg: ZONES[this.tier].dmg * 1.1, shots: 1, guard: false };
        this.ev('raidWarn', { f: this.raid });
      }
      const f = this.raid, k = this.live ? damp(8, dt) : 1;
      const nx = lerp(f.x, Tide.dec(r.x), this.live ? k : damp(12, dt)), nz = lerp(f.z, Tide.dec(r.z), this.live ? k : damp(12, dt));
      f.moving = Math.hypot(nx - f.x, nz - f.z) / Math.max(dt, 1e-3) > 0.5 ? 1 : 0;
      f.x = nx; f.z = nz; f.y = f.gy = Math.max(-1.5, I.ground(f.x, f.z));
      f.yaw += wrap((r.yaw / 256) * Math.PI * 2 - f.yaw) * damp(6, dt);
      f.flash = Math.max(0, f.flash - dt); f.t += dt;
      if (!this.live || !f.predT || this.t - f.predT > 0.5) f.hp = r.hp; else f.hp = Math.min(f.hp, r.hp);
      f.maxHp = r.max; f.left = Math.max(0, (r.end - now) / 1000); f.eta = Math.max(0, (r.at - now) / 1000);
      if (now >= r.at) {
        if (!f.live) { f.live = true; this.ev('raidStart', { f }); }
        this.stepRaid(f, now - r.at);
      }
    } else if (this.raid) {
      const f = this.raid, last = w.last; this.raid = null;
      if (last && last.id === f.rid) {
        const won = !!last.won, meId = this.live ? this.live.seat : 1, part = last.by.includes(meId);
        if (won) {
          const corpse = { ...f, id: this.nid++, raid: false, st: 'dead', t: 0, kx: 0, kz: 0, ky: 8, c: {}, remote: false, marks: null, owner: 'tide' };
          this.fish.push(corpse);
          this.waves.length = 0; this.shots = this.shots.filter(s => s.f !== f);
          if (part) {
            const v = ZONES[this.tier].value * 8;
            this.stats.raids++; this.save.t[4] = Math.min(1e8, this.save.t[4] + 1); this.record({ sp: RAID.i, c: { kg: RAID.kg } });
            this.coins(f.x, f.y + 2, f.z, v, 'raid'); this.slowMo(0.3, 1.0);
            this.ev('raidWon', { f: corpse, value: v });
          } else this.ev('raidEnd', { won: true });
        } else this.ev('raidEnd', { won: false });
      }
    }
  }
  stepRaid(f, ms) {
    const ph = Tide.raidPhase(ms), p = this.p;
    if (ph.i !== f.cyc) { f.cyc = ph.i; f.done = 0; f.marks = null; f.warned = false; }
    f.move = ph.kind === 'slam' ? 'quake' : ph.kind === 'volley' ? 'fan' : 'rain';
    if (ph.move) { if (f.st !== 'chase') { f.st = 'chase'; f.t = 0; } return; }
    const W = 1.1, near = Math.hypot(p.x - f.x, p.z - f.z) < 40;
    f.wind = W; f.mk = 1.6;
    if (!f.warned) {
      f.warned = true; f.st = 'wind'; f.t = ph.t;
      if (ph.t > W) { f.done = 99; f.st = 'rec'; return; }
      if (ph.kind === 'rain') {
        f.marks = [];
        for (let i = 0; i < 6; i++) { const a = Tide.hashU(f.rid * 31 + i, ph.i) * 6.283, d = i ? 2.5 + Tide.hashU(i, ph.i + f.rid) * 5 : 0; f.marks.push({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, r: 2.6, at: i * 0.1, done: false }); }
      }
      if (near) this.ev('wind', { f, move: f.move, x: f.x, z: f.z });
    }
    if (ph.t < W) return;
    if (f.done === 99) return;
    if (f.st === 'wind') { f.st = 'act'; f.t = 0; if (near) this.ev('act', { f, move: f.move, x: f.x, z: f.z }); }
    const t = ph.t - W;
    if (ph.kind === 'slam' && !f.done) { f.done = 1; this.blast(f, f.x, f.z, MOVES.quake.rad * 1.6, f.dmg * 1.2); this.wave(f, f.x, f.z, f.dmg); this.ev('slam', { f, x: f.x, z: f.z, r: 6 }); }
    if (ph.kind === 'volley' && f.done < 2 && t >= f.done * 0.45) {
      f.done++;
      if (near && !p.down) { const base = Math.atan2(p.x - f.x, p.z - f.z); for (let i = -3; i <= 3; i++) this.shoot(f, p, base + (i + (f.done === 2 ? 0.5 : 0)) * 0.2, 13, f.dmg * 0.7, true); }
    }
    if (ph.kind === 'rain' && f.marks) for (const q of f.marks) if (!q.done && t >= q.at) { q.done = true; this.blast(f, q.x, q.z, q.r, f.dmg); this.ev('splashHit', { f, x: q.x, z: q.z, r: q.r }); }
    if (t > 0.8 && f.st === 'act') { f.st = 'rec'; f.t = 0; f.marks = null; }
  }
  damageRaid(f, dmg, o) {
    // Everyone contributes at a similar pace: about 30 s of steady fire each.
    const units = (dmg / this.power) * (Tide.RAID_HP / 30) * (o.by === this.me ? 1 : 0.5);
    f.flash = T.hitFlashMs / 1000;
    if (o.by === this.me) this.ev('hit', { f, dmg, crit: o.crit, x: o.x, y: o.y, z: o.z });
    if (this.live) { if (o.by === this.me) { this.net?.hit(f, units); f.hp = Math.max(1, f.hp - units); f.predT = this.t; } return dmg; }
    this.raidAcc = (this.raidAcc || 0) + units;
    const whole = Math.floor(this.raidAcc);
    if (whole >= 1) {
      this.raidAcc -= whole;
      const me = this.tide.crew[1] || { n: 0, a: 0 };
      Tide.reduce(this.tide, { p: this.tidePose(), f: [], n: me.n + 1, h: [0, f.rid, Math.min(2000, whole)], a: me.a }, { n: me.n, a: me.a }, { seatId: 1, now: this.tideClock });
    }
    return dmg;
  }
  callRaid() { if (!this.live && !this.tide.raid) { this.feedTide(0); Tide.startRaid(this.tide, this.tideClock); } }
}

export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz, t = lx * dx + ly * dy + lz * dz;
  if (t < 0) return Infinity;
  const d2 = lx * lx + ly * ly + lz * lz - t * t;
  return d2 > r * r ? Infinity : Math.max(0, t - Math.sqrt(r * r - d2));
}
