// The battle simulation. No rendering here: the view and audio listen to `events`.
import { T } from './tuning.js';
import { UNITS, WEAPONS } from './units.js';
import { World, HALF } from './world.js';
import { clamp, lerp, approach, turnTo, wrap, yawTo, fwdX, fwdZ, dist2, rng, damp } from './util.js';

export const blankInput = () => ({ mx: 0, mz: 0, rel: false, throttle: 0, steer: 0, aim: { x: 0, y: 0, z: -100 }, aimDir: null, fire: false, alt: false, jink: false, sweep: false, arty: false, target: null, assist: 0 });

const _hit = { t: 0, what: null };

export class Sim {
  constructor(mission, o = {}) {
    this.m = mission; this.o = o;
    this.diff = T.difficulty[o.difficulty] || T.difficulty.regular;
    this.rand = rng(o.seed ?? mission.seed ?? 1);
    this.phases = mission.phases;
    this.world = o.world || new World(mission.seed, mission.map, this.phases.length + (mission.extraLegs || 1), mission.opts || {});
    this.units = []; this.shots = []; this.mines = []; this.strikes = []; this.events = []; this.timers = [];
    this.time = 0; this.nid = 1; this.input = blankInput();
    this.stats = { kills: 0, score: 0, shots: 0, hits: 0, taken: 0, dodges: 0, intercepts: 0, spared: 0, deaths: 0, time: 0 };
    this.state = 'play'; this.phase = -1; this.streak = 0; this.streakT = 0; this.buf = {};
    this.god = !!o.god; this.holdFire = !!mission.holdFire;
    this.leg = 0;
    const start = clamp(o.phase || 0, 0, Math.max(0, this.phases.length - 1));
    for (let i = 0; i < start; i++) this.leg += this.legCost(this.phases[i]);
    this.leg = Math.min(this.leg, this.world.stops.length - 2);
    const s0 = this.world.stopS[this.leg], p = this.world.at(s0 + (start ? 0 : 10));
    this.player = this.spawn(mission.veh || 'tank', 0, p.x, p.z, yawTo(p.dx, p.dz));
    const P = this.player; P.isPlayer = true; P.name = mission.vehName || '';
    P.guns = []; P.main = this.mkGun(P.def.main); P.alt = this.mkGun(P.def.alt);
    Object.assign(P, { jinkCd: 0, jinkT: 0, evadeT: 0, sweepCd: 0, artyCd: o.artyReady ? 0 : 6, ads: T.adsCharges, adsT: 0, airT: 0, altIdle: 9, lastHurt: -99, lastHeavy: -99 });
    if (mission.hpK) P.hp = P.maxHp = P.maxHp * mission.hpK;
    if (mission.mods) Object.assign(this, mission.mods);
    this.input.aim = { x: p.x + p.dx * 100, y: P.y, z: p.z + p.dz * 100 };
    this.spawnAllies();
    this.cp = { x: P.x, z: P.z, yaw: P.yaw };
    this.gap = 0; this.pending = start;
    if (!o.manual) this.nextPhase();
  }

  legCost(ph) { return ph.stay || ph.close || ph.k === 'sky' ? 0 : 1; }
  emit(t, d = {}) { d.t = t; this.events.push(d); return d; }
  after(s, fn) { this.timers.push({ at: this.time + s, fn }); }
  mkGun(id) { return id ? { id, w: WEAPONS[id], cd: 0, heat: 0, lock: 0, since: 9, burst: 0, tele: 0, tgt: null } : null; }

  spawn(type, team, x, z, yaw = 0) {
    const def = UNITS[type]; if (!def) throw new Error('unknown unit ' + type);
    const u = { id: this.nid++, type, def, team, x, z, y: 0, yaw, vx: 0, vz: 0, speed: 0, hp: def.hp, maxHp: def.hp, alive: true, tyaw: yaw, pitch: 0,
      guns: def.guns.map(g => { const G = this.mkGun(g); G.cd = def.soft ? this.rand() * 1.2 : 1 + this.rand() * 2.5; return G; }), wear: [0, 0, 0], r: def.r, h: def.h,
      ai: { mode: 'idle', tx: x, tz: z, think: this.rand() * 0.5, tgt: null, strafe: this.rand() < 0.5 ? 1 : -1, seen: 0, stuck: 0, blink: 4 + this.rand() * 4 },
      hidden: false, marked: 0, born: this.time, hitT: -9, ads: def.ads ? 2 : 0, adsT: 0, recoil: 0, group: -1 };
    if (def.protected) { u.protected = true; u.team = 2; }
    if (def.drive !== 'air' && def.drive !== 'fixed') this.world.collide(u, u.r);
    u.y = this.groundAt(u) + (def.flyH || 0);
    this.units.push(u);
    return u;
  }
  groundAt(u) {
    const d = u.def.drive, g = this.world.h(u.x, u.z);
    if (d === 'hover' || d === 'boat' || d === 'air') return Math.max(g, this.world.water);
    if (d === 'fixed') return Math.max(g, this.world.water > -1e8 && u.def.marker ? this.world.water : g);
    return Math.max(g, this.world.water - 1.2);
  }
  spawnAllies() {
    const P = this.player;
    (this.m.allies || []).forEach((t, i) => {
      const side = i % 2 ? 1 : -1, row = 1 + (i >> 1);
      const ox = side * (16 + row * 6), oz = 10 + row * 12;
      const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
      const type = t === 'apc' ? 'bear' : t;
      const u = this.spawn(type, 0, P.x + ox * c + oz * s, P.z - ox * s + oz * c, P.yaw);
      u.ai.mode = 'follow'; u.ai.slot = [side * (26 + (i >> 1) * 16), -6 + (i >> 1) * 14 - (i % 2) * 12]; u.ally = true;
      u.hp = u.maxHp = u.maxHp * 1.5;
      if (this.m.allyNames?.[i]) u.name = this.m.allyNames[i];
    });
  }

  // ---------- phases
  get ph() { return this.phases[this.phase]; }
  get noArty() { return !!(this.holdFire || this.m.noArty || (this.st && !this.st.done && this.ph?.noArty)); }
  anchor(leg) { const i = clamp(leg, 0, this.world.stops.length - 1); return { ...this.world.stops[i], s: this.world.stopS[i], i }; }

  nextPhase() {
    this.phase = this.pending ?? this.phase + 1; this.pending = null;
    if (this.phase >= this.phases.length) { this.finish(true); return; }
    const ph = this.ph, W = this.world;
    const from = this.anchor(this.leg);
    this.leg = Math.min(W.stops.length - 1, this.leg + this.legCost(ph));
    const A = this.anchor(this.leg);
    const st = this.st = { t: 0, k: ph.k, A, from, left: ph.secs || 0, prog: 0, wave: 0, waveT: 0, total: 0, done: false, spawned: 0, quota: 0, need: 0 };
    this.cp = { x: this.player.x, z: this.player.z, yaw: this.player.yaw, hp: this.player.hp };
    const list = []; for (const [k, n] of Object.entries(ph.foes || {})) for (let i = 0; i < n; i++) list.push(k);
    const foes = list.filter(k => k !== 'barrage' && k !== 'mines');
    st.list = foes; st.barrage = ph.foes?.barrage || 0;
    if (ph.foes?.mines) this.layMines(lerp(from.s, A.s, 0.55));
    const P = this.player;
    // face direction of approach
    const dirx = A.x - from.x, dirz = A.z - from.z, dl = Math.hypot(dirx, dirz) || 1; st.dx = dirx / dl; st.dz = dirz / dl;
    switch (ph.k) {
      case 'op': st.A = { x: ph.x, z: ph.z, s: 0 }; break;
      case 'move': case 'tow':
        if (ph.k === 'tow') { st.tow = this.spawn('truckF', 0, P.x - fwdX(P.yaw) * 14, P.z - fwdZ(P.yaw) * 14, P.yaw); st.tow.towed = true; st.tow.ghost = true;
          for (let i = 0; i < 4; i++) { const q = W.at(from.s + 60 + i * 28); const c = this.spawn(i % 2 ? 'apc' : 't11', 3, q.x, q.z, yawTo(q.dx, q.dz)); c.ai.mode = 'path'; c.ai.s = from.s + 60 + i * 28; c.ai.end = A.s + 150; c.column = true; c.guns = []; } }
        break;
      case 'run':
        foes.forEach((k, i) => { const q = W.at(lerp(from.s, A.s, 0.35 + 0.6 * (i / Math.max(1, foes.length)))); this.spawnFoe(k, q.x, q.z, 50, 110, { mode: 'attack', optional: true }); });
        break;
      case 'fight':
        if (ph.close) {
          const q = W.at(W.nearestS(P.x, P.z) + 150); st.A = { x: q.x, z: q.z, s: A.s };
          if (!st.dx && !st.dz) { st.dx = q.dx; st.dz = q.dz; }
          foes.forEach((k, i) => this.spawnFoe(k, q.x, q.z, 30, 70 + foes.length * 10, { i, mode: 'attack' }));
          st.reinf = this.reinforcements(foes, ph);
          break;
        }
        foes.forEach((k, i) => this.spawnFoe(k, A.x + st.dx * 40, A.z + st.dz * 40, 20, 60 + foes.length * 12, { i }));
        st.reinf = this.reinforcements(foes, ph);
        break;
      case 'sweep':
        foes.forEach((k, i) => { const u = this.spawnFoe(k, A.x, A.z, 60, 170, { i, n: foes.length, ring: true }); u.hidden = true; if (u.def.marker) u.site = true; });
        break;
      case 'take':
        foes.forEach((k, i) => this.spawnFoe(k, A.x + st.dx * 50, A.z + st.dz * 50, 30, 110, { i }));
        st.obj = this.spawn('cache', 2, A.x, A.z); st.obj.obj = ph.obj || 'post'; st.obj.group = this.phase;
        break;
      case 'chase': {
        const ps = W.nearestS(P.x, P.z), q = W.at(Math.min(W.length - 200, ps + 300));
        foes.forEach((k, i) => {
          const u = this.spawnFoe(k, q.x, q.z, i ? 15 : 0, i ? 40 : 1, { mode: 'flee' });
          u.ai.s = W.nearestS(u.x, u.z); u.quarry = i === 0 || UNITS[k].guns.length === 0; if (!u.quarry) { u.ai.mode = 'guard'; u.optional = true; }
          if (u.quarry) { u.capture = !!ph.capture; u.hp = u.maxHp = Math.max(u.maxHp * 2.2, 520); u.fleeK = (this.player.def.speed * 0.8) / u.def.speed; }
        });
        break;
      }
      case 'escort': {
        st.conv = [];
        const n = ph.conv || 3;
        for (let i = 0; i < n; i++) {
          const s = Math.max(0, W.nearestS(P.x, P.z) - 20 - i * 22), q = W.at(s);
          const u = this.spawn(ph.convType || 'truckF', 0, q.x, q.z, yawTo(q.dx, q.dz));
          u.ai.mode = 'path'; u.ai.s = s; u.ai.end = A.s; u.convoy = true; u.hp = u.maxHp = 420; st.conv.push(u);
          if (ph.convType === 'pow' || ph.convType === 'civ') { u.protected = false; u.ward = true; u.team = 0; u.hp = u.maxHp = 260; u.speedK = 6; }
        }
        const amb = [...foes, ...(this.reinforcements(foes, ph)[0] || [])];
        st.amb = amb.map((k, i) => ({ k, s: lerp(from.s, A.s, 0.25 + 0.6 * i / Math.max(1, amb.length)) }));
        break;
      }
      case 'hold': case 'defend':
        st.total = st.left = ph.secs || 30;
        if (ph.k === 'defend' || ph.obj) { st.obj = this.spawn('outpost', 0, A.x, A.z); st.obj.name = ph.objName || 'Outpost'; if (ph.k === 'hold') { st.obj.hp = st.obj.maxHp = 3000; } }
        if (ph.stay) st.A = { x: P.x, z: P.z, s: from.s };
        if (!st.dx && !st.dz) { const q = W.at(from.s + 5); st.dx = q.dx; st.dz = q.dz; }
        st.waiting = dist2(P, st.A) > 90;
        if (ph.crippled) P.artyCd = 0;
        break;
      case 'sky':
        st.queue = [...foes, ...foes.filter(k => UNITS[k].drive === 'air').slice(0, Math.ceil(foes.length / 2))]; for (let i = 0; i < st.barrage * 1.5; i++) st.queue.splice(Math.floor(this.rand() * (st.queue.length + 1)), 0, 'barrage');
        st.quota = st.queue.length; st.A = { x: P.x, z: P.z, s: from.s }; st.waveT = 1.5; st.leaks = 0;
        // ground targets listed in a sky phase
        st.queue = st.queue.filter(k => { if (k !== 'barrage' && UNITS[k].drive !== 'air') { this.spawnFoe(k, A.x, A.z, 20, 90, {}); return false; } return true; });
        break;
    }
    if (ph.k === 'sky' && !st.dx && !st.dz) { const q = W.at(from.s + 5); st.dx = q.dx; st.dz = q.dz; }
    if (ph.civ) for (let i = 0; i < ph.civ; i++) { const u = this.spawnFoe(ph.civType || 'civ', A.x - st.dz * 70, A.z + st.dx * 70, 10, 60, {}); u.group = -1; }
    st.total0 = this.remaining();
    this.emit('phase', { i: this.phase, ph });
  }

  // A second echelon built from the mobile units of the first.
  reinforcements(foes, ph) {
    const n = ph.waves ?? this.m.waves ?? 1;
    const pool = foes.filter(k => UNITS[k].speed && !UNITS[k].boss && UNITS[k].guns.length && UNITS[k].drive !== 'boat');
    if (!pool.length || !n) return [];
    const out = [];
    for (let w = 0; w < n; w++) { const c = clamp(Math.round(pool.length * (w ? 0.5 : 0.75)), 2, w ? 3 : 5), l = []; for (let i = 0; i < c; i++) l.push(pool[(i + w) % pool.length]); out.push(l); }
    return out;
  }

  layMines(s) {
    const q = this.world.at(s);
    for (let i = 0; i < 16; i++) { const a = this.rand.range(-45, 45), b = this.rand.range(-18, 18); const x = q.x - q.dz * a + q.dx * b, z = q.z + q.dx * a + q.dz * b; this.mines.push({ x, z, y: this.world.surf(x, z), alive: true, seen: false }); }
  }

  findSpot(type, x, z, r0, r1, o = {}) {
    const def = UNITS[type], W = this.world; let best = null;
    for (let i = 0; i < 40; i++) {
      const a = o.ring ? (o.i / o.n) * 6.283 + this.rand() * 0.8 : this.rand() * 6.283, d = r0 + (r1 - r0) * this.rand() * (i > 25 ? 0.4 : 1);
      const px = clamp(x + Math.cos(a) * d, -HALF + 120, HALF - 120), pz = clamp(z + Math.sin(a) * d, -HALF + 120, HALF - 120);
      best = { x: px, z: pz };
      const dep = W.depth(px, pz);
      if (def.drive === 'boat') { if (dep > 4) return best; continue; }
      if (def.drive !== 'air') {
        if (!def.swim && dep > (def.drive === 'foot' ? 0.3 : -0.5) && !(W.B.water && dep < 1)) continue;
        if (W.slope(px, pz) > 0.45) continue;
        if (!W.clear(px, pz, def.r + 3)) { if (!W.near(px, pz).every(s => !s.alive || Math.hypot(s.x - px, s.z - pz) > s.rad + def.r + 2)) continue; }
        if (this.units.some(u => u.alive && Math.hypot(u.x - px, u.z - pz) < u.r + def.r + 6)) continue;
      }
      return best;
    }
    if (def.drive === 'boat') { for (let k = 0; k < 400; k++) { const px = x - k * 4 + this.rand.range(-50, 50), pz = z + this.rand.range(-200, 200); if (W.depth(px, pz) > 5) return { x: px, z: pz }; } }
    if (W.B.urban || !def.swim) { const q = W.at(W.nearestS(x, z) + this.rand.range(-80, 80)); return { x: q.x + this.rand.range(-8, 8), z: q.z + this.rand.range(-8, 8) }; }
    return best;
  }
  spawnFoe(type, x, z, r0, r1, o = {}) {
    const p = this.findSpot(type, x, z, r0, r1, o);
    const u = this.spawn(type, 1, p.x, p.z, yawTo(this.player.x - p.x, this.player.z - p.z));
    u.group = this.phase; u.ai.mode = o.mode || 'guard'; u.ai.home = { x: p.x, z: p.z }; u.optional = !!o.optional;
    if (u.def.marker) { u.team = 2; u.obj = this.ph.obj || 'site'; }
    const k = this.m.foeK || 1; u.hp *= k; u.maxHp *= k;
    return u;
  }
  foesLeft() { return this.units.filter(u => u.alive && u.group === this.phase && !u.optional && (u.team === 1 || (u.def.marker && u.site && !u.taken))); }
  remaining() { return this.foesLeft().length + (this.st?.reinf?.reduce((a, l) => a + l.length, 0) || 0) + (this.st?.queue?.length || 0) + (this.st?.amb?.length || 0) + this.shots.filter(s => s.barrage && s.alive).length; }

  completePhase() {
    const st = this.st; if (st.done) return;
    st.done = true;
    for (const u of this.units) if (u.alive && u.group === this.phase && u.team === 1) { u.ai.mode = 'rout'; u.routT = 6; u.optional = true; u.group = -1; for (const g of u.guns) g.tele = 0; }
    for (const u of this.units) if (u.column || u.towed || (u.convoy && st.k === 'escort')) { u.alive = false; u.gone = true; }
    if (st.obj && st.k !== 'take') { /* outposts stay */ if (st.obj.def === UNITS.outpost) { st.obj.guns = []; st.obj.safe = true; } }
    this.mines.length = 0;
    this.stats.score += 250;
    const P = this.player; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.35); P.wear = [0, 0, 0];
    for (const u of this.units) if (u.ally && u.alive) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.5);
    this.emit('phaseDone', { i: this.phase, last: this.phase >= this.phases.length - 1 });
    this.gap = T.phaseGapSec;
    if (this.phase >= this.phases.length - 1) { this.finish(true); }
  }
  finish(won) {
    if (this.state !== 'play') return;
    this.state = won ? 'won' : 'lost';
    if (won) this.stats.score += Math.round(500 * this.player.hp / this.player.maxHp) + Math.max(0, 500 - this.stats.deaths * 150);
    this.emit(won ? 'won' : 'lost', {});
  }

  // Where the HUD should point.
  objective() {
    const st = this.st; if (!st || this.state !== 'play') return null;
    const ph = this.ph, o = { text: ph.goal, k: st.k, x: st.A.x, z: st.A.z, info: '', prog: -1, marks: [] };
    const left = this.foesLeft();
    switch (st.k) {
      case 'op': Object.assign(o, this.opInfo || {}); break;
      case 'fight': o.info = `${left.length} left`; if (left.length) { const n = this.nearest(left); o.x = n.x; o.z = n.z; } o.prog = 1 - this.remaining() / (st.total0 || 1); break;
      case 'sweep': { const hid = left.filter(u => u.hidden).length; o.info = hid ? `${hid} hidden · use sweep` : left.some(u => u.site) ? `Reach ${left.length} site${left.length > 1 ? 's' : ''}` : `${left.length} left`; const vis = left.filter(u => !u.hidden); if (vis.length) { const n = this.nearest(vis); o.x = n.x; o.z = n.z; } else o.area = 170; o.prog = 1 - left.length / (st.total0 || 1); break; }
      case 'take': o.info = left.length ? `Clear ${left.length} guard${left.length > 1 ? 's' : ''}` : st.prog > 0 ? 'Securing' : 'Move in'; o.prog = left.length ? -1 : st.prog / T.takeSec; o.zone = T.takeRadiusM; break;
      case 'hold': case 'defend': o.info = st.waiting ? 'Get into position' : `${Math.ceil(st.left)} s`; o.prog = st.waiting ? -1 : 1 - st.left / st.total; o.zone = 110; if (st.obj) o.hp = st.obj.hp / st.obj.maxHp; break;
      case 'escort': { const c = st.conv.filter(u => u.alive); o.info = `${c.length}/${st.conv.length} safe`; if (c[0]) {
        o.x = c[0].x; o.z = c[0].z; o.prog = clamp((c[0].ai.s - st.from.s) / (st.A.s - st.from.s || 1), 0, 1);
        o.hp = c.reduce((a, u) => a + u.hp, 0) / (st.conv.length * c[0].maxHp);
        if (dist2(c[0], this.player) > 260) o.info += ' · waiting for you';
        else if (c[0].ai.s >= st.A.s - 30 && left.length) { const n = this.nearest(left); o.x = n.x; o.z = n.z; o.info += ` · clear ${left.length}`; }
        else if (c[0].ai.halt) o.info += ' · pinned down';
      } break; }
      case 'chase': { const q = left.filter(u => u.quarry); o.info = `${q.length} fleeing`; if (q[0]) { o.x = q[0].x; o.z = q[0].z; } break; }
      case 'sky': { const n = this.remaining(); o.info = `${n} incoming`; o.prog = 1 - n / (st.quota || 1); const f = left[0] || this.shots.find(s => s.barrage && s.alive); if (f) { o.x = f.x; o.z = f.z; } else { o.x = this.player.x; o.z = this.player.z; o.none = true; } break; }
      default: o.zone = T.reachRadiusM; o.info = `${Math.round(dist2(this.player, st.A))} m`;
    }
    if (st.done) { o.info = 'Complete'; o.prog = 1; o.none = true; }
    return o;
  }
  nearest(list, p = this.player) { let b = null, bd = 1e9; for (const u of list) { const d = dist2(u, p); if (d < bd) { bd = d; b = u; } } return b; }

  updatePhase(dt) {
    const st = this.st, P = this.player;
    if (!st) return;
    if (st.done) { if (!this.o.manual) { this.gap -= dt; if (this.gap <= 0) this.nextPhase(); } return; }
    st.t += dt;
    const d = dist2(P, st.A);
    switch (st.k) {
      case 'move': case 'run': case 'tow':
        if (d < T.reachRadiusM + (st.k === 'run' ? 10 : 0)) this.completePhase();
        break;
      case 'fight': case 'chase': {
        const n = this.foesLeft().length;
        if (st.reinf?.length && n <= 1) {
          const wave = st.reinf.shift(), a = Math.atan2(st.dz, st.dx) + this.rand.range(-1.2, 1.2);
          const cx = (P.x + st.A.x) / 2 + Math.cos(a) * 260, cz = (P.z + st.A.z) / 2 + Math.sin(a) * 260;
          for (const k of wave) this.spawnFoe(k, cx, cz, 10, 60, { mode: 'attack' });
          this.emit('wave', { n: 2, reinf: true });
        } else if (!n) this.completePhase();
        break; }
      case 'sweep':
        for (const u of this.foesLeft()) {
          const e = dist2(u, P);
          if (u.hidden && e < (u.def.marker ? 60 : 80)) this.reveal(u);
          if (u.hidden && st.t > 100) this.reveal(u);
          if (u.site && !u.hidden && e < 32) { u.taken = true; this.stats.score += 100; this.emit('secured', { u }); }
        }
        if (!this.foesLeft().length) this.completePhase();
        break;
      case 'take':
        if (!this.foesLeft().length) {
          if (d < T.takeRadiusM + 6) { st.prog += dt; if (st.prog >= T.takeSec) { st.obj.taken = true; this.completePhase(); } }
          else st.prog = Math.max(0, st.prog - dt * 0.5);
        }
        break;
      case 'hold': case 'defend': {
        if (st.obj && !st.obj.alive) { this.fail('The position was overrun'); break; }
        if (st.waiting) { if (d < 110 || st.t > 40) { st.waiting = false; st.waveT = 0.5; this.emit('holdStart'); } break; }
        const inside = d < 170 || st.k === 'defend';
        if (inside) st.left -= dt;
        st.away = !inside;
        st.waveT -= dt;
        const alive = this.foesLeft().length;
        const waves = Math.max(2, Math.round(st.total / 14));
        if ((st.waveT <= 0 || alive === 0) && st.left > 6 && alive < 7) {
          const per = Math.max(2, Math.ceil(st.list.length / Math.min(waves, 3)) + (st.wave > 1 ? 1 : 0));
          const cap = Math.min(per, st.list.length);
          const ang = Math.atan2(st.dz, st.dx) + (st.wave % 3 - 1) * 1.1;
          for (let i = 0; i < Math.max(1, Math.min(cap, 4 + (this.m.foeK > 1 ? 1 : 0))); i++) {
            let k = st.list[(st.spawned++) % st.list.length];
            if (UNITS[k].boss && st.spawned > st.list.length) k = st.list.find(q => !UNITS[q].boss) || k;
            if (UNITS[k].drive === 'fixed') k = 'apc';
            const R = 250; const u = this.spawnFoe(k, st.A.x + Math.cos(ang) * R, st.A.z + Math.sin(ang) * R, 10, 70, { mode: 'attack' });
            if (st.obj && this.rand() < 0.5) u.ai.prefer = st.obj;
            if (this.ph.spotter) u.marked = 60;
            if (this.ph.ambush) this.after(5 + i, () => { if (u.alive) { this.emit('boom', { x: u.x, y: u.y, z: u.z, size: 1.2, dirt: true }); this.damage(u, u.maxHp * 0.45, { team: 0, x: u.x, z: u.z, def: {} }, { splash: true }); } });
          }
          if (st.barrage) for (let i = 0; i < Math.ceil(st.barrage / waves); i++) this.after(i * 0.8 + 1, () => !st.done && this.lob(null, st.obj && this.rand() < 0.6 ? st.obj : P, true));
          st.wave++; st.waveT = st.total / waves;
          this.emit('wave', { n: st.wave });
        }
        if (st.left <= 0) { st.left = 0; this.completePhase(); }
        break;
      }
      case 'escort': {
        const c = st.conv.filter(u => u.alive);
        if (!c.length) { this.fail('The convoy was lost'); break; }
        const lead = c[0];
        st.amb = st.amb.filter(a => { if (lead.ai.s + 150 > a.s) { const q = this.world.at(a.s + 120); const side = this.rand() < 0.5 ? 1 : -1; const off = this.world.B.urban ? 8 : 90; const u = this.spawnFoe(a.k, q.x - q.dz * off * side, q.z + q.dx * off * side, 5, off > 20 ? 50 : 14, { mode: 'attack' }); u.ai.prefer = this.rand() < 0.6 ? lead : null; return false; } return true; });
        const threat = this.foesLeft().some(f => dist2(f, lead) < 170);
        // a convoy waits out an ambush, but not forever
        const pinned = threat && this.foesLeft().some(f => dist2(f, lead) < 130);
        st.pinned = pinned ? (st.pinned || 0) + dt : Math.max(0, (st.pinned || 0) - dt * 2);
        for (const u of c) u.ai.halt = (pinned && st.pinned < T.convoyPatienceSec && dist2(u, lead) < 80) || dist2(u, P) > 260;
        st.blocked = threat;
        if (!st.amb.length && (c.every(u => u.ai.s >= st.A.s - 30 - c.indexOf(u) * 22) ) && !this.foesLeft().length) this.completePhase();
        else if (!st.amb.length && lead.ai.s >= st.A.s - 5 && !this.foesLeft().length) this.completePhase();
        break;
      }
      case 'sky': {
        st.waveT -= dt;
        const live = this.remaining() - st.queue.length;
        if (st.queue.length && (st.waveT <= 0 || live === 0)) {
          const k = st.queue.shift();
          if (k === 'barrage') { this.lob(null, P, true); if (st.queue[0] === 'barrage') { st.queue.shift(); this.after(0.7, () => this.lob(null, P, true)); } st.waveT = 2.6; }
          else { const a = this.rand() * 6.283; const u = this.spawn(k, 1, P.x + Math.cos(a) * 380, P.z + Math.sin(a) * 380); u.group = this.phase; u.ai.mode = 'attack'; u.yaw = yawTo(P.x - u.x, P.z - u.z); st.waveT = k === 'drone' ? 2.5 : 4; }
        }
        if (!this.remaining() && !this.timers.length) this.completePhase();
        break;
      }
    }
  }
  respawn() {
    const P = this.player; Object.assign(P, { alive: true, hp: P.maxHp, x: this.cp.x, z: this.cp.z, yaw: this.cp.yaw, tyaw: this.cp.yaw, vx: 0, vz: 0, speed: 0, wear: [0, 0, 0], ads: T.adsCharges });
    P.y = this.groundAt(P); for (const g of [P.main, P.alt]) { g.heat = 0; g.lock = 0; g.cd = 0; }
    this.clearInput(); this.emit('respawn', { u: P });
  }
  // Combined fire from the regiment net.
  surge(on) { const m = this.m.mods || {}; this.surging = on; this.dmgK = (m.dmgK || 1) * (on ? T.surgeDamage : 1); this.rapid = on ? T.surgeRate : 1; this.coolK = (m.coolK || 1) * (on ? 0.4 : 1); this.artyBoost = (m.artyBoost || 1) * (on ? 4 : 1); this.airK = on ? 0.5 : 1; }
  fail(why) { if (this.state !== 'play') return; this.why = why; this.stats.deaths++; this.finish(false); }

  reveal(u) {
    if (!u.hidden) return;
    u.hidden = false; u.marked = T.sweepRevealSec;
    this.emit('reveal', { u });
    if (u.def.marker) u.found = true;
    else { u.ai.mode = 'attack'; u.ai.seen = 0; }
  }

  // ---------- main step
  update(dt) {
    this.time += dt;
    if (this.timers.length) { const due = this.timers.filter(t => t.at <= this.time); if (due.length) { this.timers = this.timers.filter(t => t.at > this.time); for (const t of due) t.fn(); } }
    if (this.state === 'play') this.stats.time += dt;
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    if (this.player.alive) this.updatePlayer(dt);
    else if (this.o.respawn && (this.downT -= dt) <= 0) this.respawn();
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.marked > 0) u.marked -= dt;
      u.recoil = Math.max(0, u.recoil - dt * 3);
      if (!u.isPlayer && !u.remote) this.updateAI(u, dt);
    }
    this.separate();
    this.updateShots(dt);
    this.updateMines();
    if (this.state === 'play' && this.player.alive) this.updatePhase(dt);
    if (this.units.length > 60 || (this.nid & 7) === 0) this.units = this.units.filter(u => u.alive || u.isPlayer || (this.time - (u.diedAt ?? this.time) < 1 && !u.gone));
  }

  // ---------- driving
  drive(u, thr, steer, dt, k = 1) {
    const d = u.def, hover = d.drive === 'hover';
    const max = d.speed * k * (u.speedK || 1) * (u.hp < u.maxHp * 0.3 && !u.isPlayer ? 0.7 : 1);
    const target = thr >= 0 ? thr * max : thr * max * T.reverseFactor;
    const acc = d.accel * (Math.abs(target) < Math.abs(u.speed) || target * u.speed < 0 ? 1.5 : 1) * (u.speedK || 1);
    u.speed = approach(u.speed, target, acc * dt);
    const turnK = hover ? lerp(T.turnInPlaceFactor, 0.85, Math.abs(u.speed) / (d.speed || 1)) : 1;
    u.yaw = wrap(u.yaw + steer * d.turn * turnK * dt);
    const fx = fwdX(u.yaw), fz = fwdZ(u.yaw);
    let grip = hover ? T.gripPerSec * (u.isPlayer ? 1 : 1.5) : 12;
    const wet = this.world.depth(u.x, u.z) > 0.3;
    if (wet && hover) grip *= T.waterGripFactor + 0.3;
    u.wet = wet;
    if (u.jinkT > 0) grip = 0.5;
    u.vx = damp(u.vx, fx * u.speed, grip, dt); u.vz = damp(u.vz, fz * u.speed, grip, dt);
    this.moveBy(u, dt);
  }
  moveBy(u, dt) {
    const W = this.world, ox = u.x, oz = u.z;
    u.x += u.vx * dt; u.z += u.vz * dt;
    const lim = HALF - 90;
    if (Math.abs(u.x) > lim) { u.x = clamp(u.x, -lim, lim); u.vx *= -0.3; }
    if (Math.abs(u.z) > lim) { u.z = clamp(u.z, -lim, lim); u.vz *= -0.3; }
    const d = u.def.drive;
    if (d !== 'air') {
      // ground vehicles refuse deep water and cliffs; hover tanks slow in deep water
      const g0 = W.h(ox, oz), g1 = W.h(u.x, u.z), run = Math.hypot(u.x - ox, u.z - oz);
      const steep = run > 1e-4 && (g1 - g0) / run > (d === 'hover' ? 1.1 : 0.9) && g1 - g0 > 0.02;
      const deep = W.depth(u.x, u.z) > 1.6 && W.depth(u.x, u.z) > W.depth(ox, oz);
      if ((steep && !(W.bridges.length && (W.onBridge(u.x, u.z) || W.onBridge(ox, oz)))) || (deep && (d === 'track' || d === 'wheel' || d === 'foot') && !u.isPlayer) || (d === 'boat' && W.depth(u.x, u.z) < 2)) {
        // try sliding along one axis
        if (Math.abs(u.vx) > 0.1 && W.h(u.x, oz) - g0 < 0.3 && !(deep && W.depth(u.x, oz) > 1.6)) { u.z = oz; u.vz = 0; }
        else if (Math.abs(u.vz) > 0.1 && W.h(ox, u.z) - g0 < 0.3 && !(deep && W.depth(ox, u.z) > 1.6)) { u.x = ox; u.vx = 0; }
        else { u.x = ox; u.z = oz; u.vx *= 0.3; u.vz *= 0.3; u.speed *= 0.8; }
        u.ai.stuck += dt;
      }
      const hit = W.collide(u, u.r * 0.85);
      if (hit) {
        if (hit.o.crush && u.def.mass > 100 && Math.abs(u.speed) > 6) { this.smash(hit.o); u.speed *= 0.85; }
        else { const vn = u.vx * hit.nx + u.vz * hit.nz; if (vn < 0) { u.vx -= vn * hit.nx; u.vz -= vn * hit.nz; if (u.isPlayer && vn < -12) this.emit('bump', { v: -vn }); } u.speed *= 1 - Math.min(0.5, dt * 4); u.ai.stuck += dt; }
      }
      const g = this.groundAt(u);
      u.y = d === 'hover' ? damp(u.y, g, 14, dt) : g;
      if (Math.abs(u.y - g) > 4) u.y = g;
    }
  }
  smash(o) { if (!o.alive) return; o.alive = false; this.emit('smash', { o }); }

  separate() {
    const L = this.units;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive || a.ghost || a.def.marker || a.def.drive === 'air') continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.ghost || b.def.marker || b.def.drive === 'air') continue;
        const dx = b.x - a.x, dz = b.z - a.z, m = (a.r + b.r) * 0.9, d2 = dx * dx + dz * dz;
        if (d2 >= m * m || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = m - d, nx = dx / d, nz = dz / d;
        // heavy armor shoulders light vehicles aside
        if (a.team !== b.team && a.team < 2 && b.team < 2) {
          const [big, small] = (a.def.mass || 0) > (b.def.mass || 0) ? [a, b] : [b, a];
          if (big.isPlayer && big.def.mass >= 30 && (small.def.mass || 99) <= (big.def.mass > 100 ? 25 : 3) && Math.abs(big.speed) > 10 && !small.ward) { this.damage(small, 400, big, { ram: true }); continue; }
        }
        const ma = a.def.drive === 'fixed' || a.remote ? 1e9 : a.protected ? 1e9 : a.def.mass || 1, mb = b.def.drive === 'fixed' || b.remote ? 1e9 : b.protected ? 1e9 : b.def.mass || 1;
        if (ma >= 1e9 && mb >= 1e9) continue;
        const ka = mb / (ma + mb), kb = 1 - ka;
        a.x -= nx * push * ka; a.z -= nz * push * ka; b.x += nx * push * kb; b.z += nz * push * kb;
      }
    }
  }

  // ---------- player
  press(name, down, win) {
    // buffered edge trigger
    const b = this.buf[name] || (this.buf[name] = { down: false, t: -9 });
    if (down && !b.down) b.t = this.time;
    b.down = down;
    return this.time - b.t <= (T.on.buffer ? win : 1e-6 + 0.02);
  }
  consume(name) { if (this.buf[name]) this.buf[name].t = -9; }
  clearInput() { this.buf = {}; Object.assign(this.input, { mx: 0, mz: 0, throttle: 0, steer: 0, fire: false, alt: false, jink: false, sweep: false, arty: false }); }

  updatePlayer(dt) {
    const P = this.player, I = this.input, live = this.state === 'play';
    let thr = live ? I.throttle : 0, steer = live ? I.steer : 0;
    if (live && I.rel) {
      const m = Math.min(1, Math.hypot(I.mx, I.mz));
      if (m > 0.1) {
        const want = yawTo(I.mx, I.mz); let diff = wrap(want - P.yaw);
        // pulling back reverses instead of turning round when close to straight back
        if (Math.abs(diff) > 2.5 && I.allowReverse) { diff = wrap(diff + Math.PI); thr = -m; steer = clamp(diff * 3, -1, 1); }
        else { steer = clamp(diff * 2.5, -1, 1); thr = m * clamp(1.3 - Math.abs(diff) * 0.6, 0.25, 1); }
      } else { thr = 0; steer = 0; }
    }
    let k = 1;
    if (this.st?.k === 'tow' && !this.st.done) k = 0.6;
    if (this.st && !this.st.done && this.ph.crippled) k = 0.25;
    if (P.def.mass > 100 && this.world.depth(P.x, P.z) > 3) k *= 0.6;
    if (this.world.B.dunes && P.def.mass > 100) k *= 0.95;
    P.thr = thr; P.steerIn = steer;

    // jink
    P.jinkCd -= dt; P.jinkT -= dt; P.evadeT -= dt;
    if (this.press('jink', live && I.jink, T.jinkBufferSec)) {
      if (P.jinkCd <= 0) {
        this.consume('jink');
        let sx, sz;
        const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
        if (I.rel && Math.hypot(I.mx, I.mz) > 0.2) { const l = Math.hypot(I.mx, I.mz); sx = I.mx / l; sz = I.mz / l; }
        else if (Math.abs(steer) > 0.1) { sx = -rx * Math.sign(steer); sz = -rz * Math.sign(steer); }
        else if (thr < -0.1) { sx = -fwdX(P.yaw); sz = -fwdZ(P.yaw); }
        else if (thr > 0.1) { sx = fwdX(P.yaw); sz = fwdZ(P.yaw); }
        else { P.jinkSide = -(P.jinkSide || 1); sx = rx * P.jinkSide; sz = rz * P.jinkSide; }
        const sp = T.jinkSpeedMps * (P.def.mass > 100 ? 1 : 1.15);
        P.vx = P.vx * 0.4 + sx * sp; P.vz = P.vz * 0.4 + sz * sp;
        P.jinkT = T.jinkSec; P.evadeT = T.jinkEvadeSec; P.jinkCd = T.jinkCooldownSec; P.jinkAt = this.time;
        let perfect = false;
        for (const u of this.units) if (u.alive && u.team === 1) for (const g of u.guns) if (g.tele > 0 && g.tgt === P) { g.dodged = true; if (g.tele < T.perfectDodgeSec + 0.25) perfect = true; }
        for (const s of this.shots) if (s.alive && s.tgt === P && s.kind === 'missile' && dist2(s, P) < 70) { s.tgt = null; s.lost = true; perfect = true; }
        if (perfect) { P.jinkCd *= 0.4; this.stats.dodges++; this.stats.score += 50; }
        this.emit('jink', { x: sx, z: sz, perfect });
      } else if (this.time === this.buf.jink.t) this.emit('deny', { what: 'jink' });
    }
    this.drive(P, thr, steer, dt, k);

    // turret
    const want = yawTo(I.aim.x - P.x, I.aim.z - P.z);
    P.tyaw = wrap(turnTo(P.tyaw, want, P.def.turret * 1.6 * dt));
    const hd = Math.hypot(I.aim.x - P.x, I.aim.z - P.z);
    P.pitch = damp(P.pitch, clamp(Math.atan2(I.aim.y - (P.y + P.h), hd), -0.2, 1.0), 12, dt);
    P.onTarget = Math.abs(wrap(want - P.tyaw)) < 0.12;

    for (const g of [P.main, P.alt]) this.coolGun(g, dt);
    const canFire = live && !this.holdFire;
    const trig = (g, name, down) => {
      const auto = g.w.kind === 'auto';
      const pressed = this.press(name, live && down, T.fireBufferSec);
      if (!(pressed || (auto && down && live) || (down && live && I.holdRepeat))) return;
      if (!canFire) { if (pressed) { this.consume(name); this.emit('deny', { what: 'hold' }); } return; }
      if (g.cd > 0 || g.lock > 0) { if (pressed && !auto && g.lock > 0) { this.consume(name); this.emit('deny', { what: 'heat' }); } return; }
      if (!auto && !P.onTarget && g.w.kind === 'beam') { this.buf[name].t = Math.max(this.buf[name].t, this.time - 0.1); if (!down && (this.buf[name].wait = (this.buf[name].wait || 0) + dt) > 0.5) { this.consume(name); this.buf[name].wait = 0; } return; }
      if (this.buf[name]) this.buf[name].wait = 0;
      this.consume(name);
      this.playerFire(g);
    };
    trig(P.main, 'fire', I.fire); trig(P.alt, 'alt', I.alt);
    const tri = P.main.w.kind === 'auto' ? P.main : P.alt;
    tri.idle = (tri === P.main ? I.fire : I.alt) ? 0 : (tri.idle ?? 9) + dt;

    // air defence
    P.airT -= dt;
    if (live && P.airT <= 0 && tri.idle > T.airDefResumeSec && !this.holdFire) this.airDefence(P, tri);
    // ADS recharge
    if (P.ads < T.adsCharges) { P.adsT += dt; if (P.adsT > T.adsRechargeSec) { P.adsT = 0; P.ads++; } }
    // field repair
    if (this.time - P.lastHurt > T.repairDelaySec && P.hp < P.maxHp * T.repairCapFrac) P.hp = Math.min(P.maxHp * T.repairCapFrac, P.hp + P.maxHp * T.repairPerSec * dt);

    // sweep
    P.sweepCd -= dt;
    if (this.press('sweep', live && I.sweep, 0.15)) {
      this.consume('sweep');
      if (P.sweepCd <= 0) this.doSweep(); else this.emit('deny', { what: 'sweep' });
    }
    // support
    P.artyCd -= dt * (this.artyBoost || 1);
    if (this.press('arty', live && I.arty, 0.15)) {
      this.consume('arty');
      if (this.noArty) this.emit('deny', { what: 'noarty' });
      else if (P.artyCd > 0) this.emit('deny', { what: 'arty' });
      else this.callArty(I.aim.x, I.aim.z);
    }
  }
  coolGun(g, dt) {
    g.cd -= dt; g.since += dt;
    if (g.lock > 0) { g.lock -= dt; g.heat = Math.max(0, g.lock / T.overheatLockSec); if (g.lock <= 0) g.heat = 0.2; return; }
    if (g.w.cool && g.since > (g.w.kind === 'auto' ? 0.15 : T.heatCoolDelaySec)) g.heat = Math.max(0, g.heat - g.w.cool * dt);
  }
  muzzle(u) { const f = u.def.r * 0.9; return { x: u.x + fwdX(u.tyaw) * f, y: u.y + u.h * 0.85, z: u.z + fwdZ(u.tyaw) * f }; }

  // Is a protected unit in the line of fire?
  protectedOnLine(o, dx, dy, dz, len) {
    for (const u of this.units) {
      if (!u.alive || !(u.protected || u.ward)) continue;
      const t = this.raySphere(o.x, o.y, o.z, dx, dy, dz, u.x, u.y + 1, u.z, u.r + 2.5);
      if (t >= 0 && t < len + 6) return u;
    }
    return null;
  }
  protectedNear(x, z, r) { return this.units.find(u => u.alive && (u.protected || u.ward) && Math.hypot(u.x - x, u.z - z) < r + u.r); }
  raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = cx - ox, ly = cy - oy, lz = cz - oz, t = lx * dx + ly * dy + lz * dz;
    if (t < 0) return -1;
    const d2 = lx * lx + ly * ly + lz * lz - t * t;
    return d2 > r * r ? -1 : Math.max(0, t - Math.sqrt(r * r - d2));
  }
  center(u) { return u.y + (u.def.drive === 'air' ? 0 : u.h * 0.55); }
  rayUnits(ox, oy, oz, dx, dy, dz, maxT, team, k = 1) {
    let best = null, bt = maxT;
    for (const u of this.units) {
      if (!u.alive || u.team === team || u.team > 1 || u.hidden && u.def.marker) continue;
      const r = Math.max(u.r, 2.2) * k * (u.isPlayer ? T.hurtboxFactor : 1);
      // vertical squash: test against a sphere, but forgive low hulls by using a raised centre
      const t = this.raySphere(ox, oy, oz, dx, dy, dz, u.x, this.center(u), u.z, r);
      if (t >= 0 && t < bt) { bt = t; best = u; }
    }
    return best ? { u: best, t: bt } : null;
  }

  // Choose what the player's shot is really aimed at.
  assistTarget(o, dir, deg) {
    let best = null, bs = 1e9;
    for (const u of this.units) {
      if (!u.alive || u.team !== 1 || u.hidden) continue;
      const x = u.x - o.x, y = this.center(u) - o.y, z = u.z - o.z, d = Math.hypot(x, y, z);
      if (d > 650 || d < 1) continue;
      const c = (x * dir.x + y * dir.y + z * dir.z) / d;
      const ang = Math.acos(clamp(c, -1, 1)) - Math.atan(u.r / d);
      if (ang < deg * Math.PI / 180 && ang < bs) { bs = ang; best = u; }
    }
    for (const s of this.shots) {
      if (!s.alive || s.team !== 1 || s.kind === 'shell') continue;
      const x = s.x - o.x, y = s.y - o.y, z = s.z - o.z, d = Math.hypot(x, y, z);
      const ang = Math.acos(clamp((x * dir.x + y * dir.y + z * dir.z) / d, -1, 1));
      if (ang < (deg * 1.8) * Math.PI / 180 && ang < bs) { bs = ang; best = s; }
    }
    return best;
  }

  playerFire(g) {
    const P = this.player, I = this.input, w = g.w;
    const o = { x: P.x, y: P.y + P.h * 0.85, z: P.z };
    let tx = I.aim.x, ty = I.aim.y, tz = I.aim.z;
    let dx = tx - o.x, dy = ty - o.y, dz = tz - o.z, L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let tgt = I.target && I.target.alive ? I.target : null;
    if (!tgt && T.on.aimAssist) tgt = this.assistTarget(o, { x: dx, y: dy, z: dz }, I.assist || T.aimAssistDeg);
    if (tgt) {
      const direct = tgt.isShot ? null : this.rayUnits(o.x, o.y, o.z, dx, dy, dz, w.range, 0, 1);
      if (direct && !I.target) tgt = direct.u;
      else { tx = tgt.x; ty = tgt.isShot ? tgt.y : this.center(tgt); tz = tgt.z; dx = tx - o.x; dy = ty - o.y; dz = tz - o.z; L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; }
    }
    const blockT = this.world.ray(o.x, o.y, o.z, dx, dy, dz, Math.min(L, w.range), _hit);
    const guard = this.protectedOnLine(o, dx, dy, dz, Math.min(blockT, L)) || (w.splash && this.protectedNear(tx, tz, w.splash + 4)) || (_hit.what?.shrine && blockT <= L + 1 ? _hit.what : null);
    if (guard) { g.cd = 0.35; if (this.time - (this.cfT || -9) > 1.2) { this.cfT = this.time; this.emit('checkfire', { shrine: !!guard.shrine }); } return; }
    g.cd = w.cd * (this.rapid || 1); g.since = 0;
    if (w.heat) { g.heat += w.heat * (this.coolK || 1); if (g.heat >= 1) { g.heat = 1; g.lock = T.overheatLockSec; this.emit('overheat', { g: g.id }); } }
    this.stats.shots++;
    const m = this.muzzle(P);
    if (w.kind === 'missile') {
      const n = w.salvo || 1;
      let t2 = tgt;
      if (!t2) t2 = this.assistTarget(o, { x: dx, y: dy, z: dz }, 14);
      for (let i = 0; i < n; i++) this.launch(P, w, t2, { x: tx, y: ty, z: tz }, i - (n - 1) / 2);
      this.emit('launch', { u: P, w });
      return;
    }
    if (w.kind === 'auto') { const s = 0.006; dx += (this.rand() - 0.5) * s; dy += (this.rand() - 0.5) * s; dz += (this.rand() - 0.5) * s; }
    else P.recoil = 1;
    this.beam(P, w, o, m, dx, dy, dz, T.hitboxFactor);
  }

  beam(src, w, o, m, dx, dy, dz, k = 1) {
    const maxT = w.range * 1.3;
    let t = this.world.ray(o.x, o.y, o.z, dx, dy, dz, maxT, _hit), what = _hit.what;
    const hit = this.rayUnits(o.x, o.y, o.z, dx, dy, dz, t, src.team, k);
    // interceptable projectiles
    let shot = null;
    if (src.team === 0) for (const s of this.shots) { if (!s.alive || s.team === 0 || s.kind === 'shell') continue; const st = this.raySphere(o.x, o.y, o.z, dx, dy, dz, s.x, s.y, s.z, 7); if (st >= 0 && st < (hit ? hit.t : t)) { shot = s; t = st; } }
    if (shot) { this.intercept(shot, src); }
    else if (hit) { t = hit.t; what = hit.u; }
    const end = { x: o.x + dx * t, y: o.y + dy * t, z: o.z + dz * t };
    this.emit('beam', { u: src, w, a: m, b: end, hit: shot ? 'shot' : hit ? 'unit' : what ? (what === 'ground' ? 'ground' : 'solid') : null, tgt: hit?.u });
    if (hit && !shot) {
      if (src.isPlayer) this.stats.hits++;
      this.damage(hit.u, w.dmg, src, { w, x: end.x, y: end.y, z: end.z });
    } else if (what && what !== 'ground' && !shot && w.heavy && what.crush) this.smash(what);
    if (w.splash && w.heavy && what) this.splash(end.x, end.y, end.z, w.splash, w.dmg * 0.4, src, hit?.u);
    return end;
  }
  splash(x, y, z, r, dmg, src, skip) {
    for (const u of this.units) {
      if (!u.alive || u === skip || u.team === src.team || u.team > 1 || u.protected) continue;
      const d = Math.hypot(u.x - x, u.z - z) - u.r;
      if (d < r && Math.abs(u.y - y) < r + 6) this.damage(u, dmg * (1 - clamp(d / r, 0, 1) * 0.6), src, { splash: true, x, y, z });
    }
  }

  launch(src, w, tgt, at, off = 0) {
    const m = this.muzzle(src), yaw = yawTo(at.x - m.x, at.z - m.z) + off * 0.25;
    const s = { isShot: true, kind: 'missile', w, src, team: src.team, tgt, x: m.x, y: m.y + 1, z: m.z, vx: fwdX(yaw) * w.speed * 0.6, vy: 14, vz: fwdZ(yaw) * w.speed * 0.6, at, life: 7, alive: true, d0: Math.hypot(at.x - m.x, at.z - m.z), hp: 1, ph: this.rand() * 6 };
    this.shots.push(s); return s;
  }
  lob(src, tgt, barrage) {
    if (!tgt) return;
    const w = WEAPONS.rockets;
    let sx, sz;
    if (src) { sx = src.x; sz = src.z; } else { const a = this.st ? Math.atan2(this.st.dz, this.st.dx) + this.rand.range(-0.6, 0.6) : this.rand() * 6; sx = tgt.x + Math.cos(a) * 520; sz = tgt.z + Math.sin(a) * 520; }
    const fl = barrage ? 5.5 : w.flight;
    const lead = barrage ? 0.5 : 0.6, spread = barrage ? 16 : 10;
    const tx = tgt.x + (tgt.vx || 0) * fl * lead * 0.5 + this.rand.range(-spread, spread), tz = tgt.z + (tgt.vz || 0) * fl * lead * 0.5 + this.rand.range(-spread, spread);
    const s = { isShot: true, kind: 'lob', w, src, team: src ? src.team : 1, sx, sy: src ? src.y + 4 : this.world.surf(sx, sz) + 30, sz, tx, ty: this.world.surf(tx, tz), tz, t: 0, fl, alive: true, barrage: !!barrage, x: sx, y: 0, z: sz, peak: barrage ? 170 : 110 };
    s.y = s.sy; this.shots.push(s);
    this.emit('lob', { s });
    return s;
  }
  intercept(s, by) {
    if (!s.alive) return; s.alive = false;
    if (by?.isPlayer || by?.team === 0) { this.stats.intercepts++; this.stats.score += 25; }
    this.emit('intercept', { x: s.x, y: s.y, z: s.z, s });
  }
  airDefence(P, g) {
    let best = null, bd = T.airDefRangeM * (this.st?.k === 'sky' ? 1.3 : 1);
    for (const s of this.shots) {
      if (!s.alive || s.team !== 1 || s.kind === 'shell') continue;
      if (s.kind === 'missile' && (s.d0 < 300)) continue; // close launches are the ADS's job
      if (s.kind === 'lob' && s.t < s.fl * 0.35) continue;
      const d = Math.hypot(s.x - P.x, s.y - P.y, s.z - P.z); if (d < bd) { bd = d; best = s; }
    }
    let air = null;
    if (!best) for (const u of this.units) if (u.alive && u.team === 1 && u.def.drive === 'air') { const d = dist2(u, P); if (d < 260 && (!air || d < bd)) { air = u; bd = d; } }
    const tgt = best || air; if (!tgt) return;
    // In a dedicated air-defence phase the computer helps but leaves most of the work to the gunner.
    const manual = this.st?.k === 'sky' && !this.st.done;
    P.airT = T.airDefIntervalSec * (manual ? 3.2 : 1) * (this.airK || 1);
    const a = { x: P.x, y: P.y + P.h + 0.5, z: P.z };
    this.emit('beam', { u: P, w: WEAPONS.tri, a, b: { x: tgt.x, y: tgt.y, z: tgt.z }, hit: 'air', pd: true });
    if (best) { if (this.rand() < (manual ? 0.5 : 0.7)) this.intercept(best, P); }
    else this.damage(air, manual ? 6 : 12, P, { w: WEAPONS.tri, pd: true });
  }

  doSweep() {
    const P = this.player; P.sweepCd = T.sweepCooldownSec * (this.sweepK || 1);
    this.emit('sweep', { x: P.x, y: P.y, z: P.z });
    let found = 0;
    for (const u of this.units) {
      if (!u.alive || u.isPlayer) continue;
      const d = dist2(u, P); if (d > T.sweepRadiusM) continue;
      if (u.hidden && d > T.sweepFindM) continue;
      if (u.hidden) { found++; this.after(d / T.sweepSpeedMps, () => u.alive && this.reveal(u)); }
      else if (u.team === 1) u.marked = T.sweepRevealSec;
    }
    const ms = this.mines.filter(m => m.alive && Math.hypot(m.x - P.x, m.z - P.z) < T.sweepRadiusM);
    if (ms.length) { ms.forEach(m => m.seen = true); this.clearMines(ms); }
    this.lastSweep = { found, at: this.time };
    if (found) this.emit('found', { n: found });
  }
  clearMines(ms) {
    const near = ms.filter(m => Math.hypot(m.x - this.player.x, m.z - this.player.z) < 260);
    if (!near.length) return;
    this.emit('minenet', { x: near[0].x, z: near[0].z });
    near.forEach((m, i) => { m.alive = false; this.after(0.8 + i * 0.06, () => this.emit('boom', { x: m.x, y: m.y, z: m.z, size: 0.5 })); });
  }
  updateMines() {
    if (!this.mines.length) return;
    const P = this.player;
    for (const m of this.mines) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (d < 110 && !m.seen) { for (const q of this.mines) q.seen = true; this.emit('mines'); if (this.st) this.after(2.5, () => this.clearMines(this.mines.filter(q => q.alive))); }
      if (d < P.r + 2) { m.alive = false; this.emit('boom', { x: m.x, y: m.y, z: m.z, size: 1 }); this.damage(P, 70, { team: 1, x: m.x, z: m.z, def: {} }, { w: { heavy: true }, splash: true, mine: true }); }
    }
  }

  callArty(x, z) {
    const P = this.player;
    let dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    const I = this.input;
    if (I.target?.alive && !I.target.isShot) { x = I.target.x; z = I.target.z; }
    else if (d > T.artyMaxRangeM) { x = P.x + dx / d * T.artyMaxRangeM; z = P.z + dz / d * T.artyMaxRangeM; }
    if (Math.hypot(x - P.x, z - P.z) < 40) { const f = 120; x = P.x + fwdX(P.tyaw) * f; z = P.z + fwdZ(P.tyaw) * f; }
    if (this.protectedNear(x, z, T.artyRadiusM + 25)) { this.emit('checkfire', {}); return; }
    if (this.world.solids.some(o => o.shrine && Math.hypot(o.x - x, o.z - z) < T.artyRadiusM + 10)) { this.emit('checkfire', { shrine: true }); return; }
    P.artyCd = T.artyCooldownSec;
    // hostile calliopes thin the barrage
    const flak = this.units.filter(u => u.alive && u.team === 1 && u.def.flak && !u.hidden && Math.hypot(u.x - x, u.z - z) < 300);
    this.emit('arty', { x, z, y: this.world.surf(x, z), r: T.artyRadiusM, delay: T.artyDelaySec, flak: flak.length > 0 });
    if (this.onArty) this.onArty(x, z);
    for (let i = 0; i < T.artyShells; i++) {
      const a = this.rand() * 6.283, r = i ? Math.sqrt(this.rand()) * T.artyRadiusM : 0;
      let tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      this.after(T.artyDelaySec - 1.2 + i * 0.22, () => {
        // later shells walk toward targets in the zone
        if (i > 1) { const c = this.units.filter(u => u.alive && u.team === 1 && u.def.drive !== 'air' && Math.hypot(u.x - x, u.z - z) < T.artyRadiusM * 1.6); if (c.length) { const u = c[i % c.length]; tx = u.x + this.rand.range(-4, 4); tz = u.z + this.rand.range(-4, 4); } }
        const stopped = flak.some(f => f.alive) && i % 3 !== 0;
        const ty = this.world.surf(tx, tz);
        const s = { isShot: true, kind: 'arty', team: 0, src: P, sx: tx - 150, sy: ty + 320, sz: tz + 90, tx, ty, tz, t: 0, fl: 1.2, alive: true, x: tx, y: ty + 320, z: tz, stopped, flakBy: flak.find(f => f.alive) };
        this.shots.push(s);
      });
    }
  }

  updateShots(dt) {
    for (const s of this.shots) {
      if (!s.alive) continue;
      if (s.kind === 'missile') {
        s.life -= dt; s.ph += dt * 9;
        if (s.tgt && !s.tgt.alive) { s.at = { x: s.tgt.x, y: s.tgt.y, z: s.tgt.z }; s.tgt = null; }
        const tx = s.tgt ? s.tgt.x : s.at.x, ty = s.tgt ? (s.tgt.isShot ? s.tgt.y : this.center(s.tgt)) : s.at.y, tz = s.tgt ? s.tgt.z : s.at.z;
        let dx = tx - s.x, dy = ty - s.y, dz = tz - s.z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
        const sp = Math.min(s.w.speed, Math.hypot(s.vx, s.vy, s.vz) + 120 * dt);
        if (!s.lost) {
          const k = Math.min(1, s.w.turn * dt * (s.team === 0 ? 2 : 1.2)), wob = s.team === 1 ? Math.sin(s.ph) * 0.12 : 0;
          let vx = s.vx / sp + (dx - s.vx / sp) * k + wob * -dz * k * 3, vy = s.vy / sp + (dy - s.vy / sp) * k, vz = s.vz / sp + (dz - s.vz / sp) * k;
          const l = Math.hypot(vx, vy, vz) || 1; s.vx = vx / l * sp; s.vy = vy / l * sp; s.vz = vz / l * sp;
        }
        // active protection
        if (s.tgt && !s.defended && d < T.adsRangeM + s.tgt.r && s.tgt.def) {
          s.defended = true; const t = s.tgt;
          if (t.isPlayer ? t.ads >= 1 : t.ads >= 1 && t.def.ads) {
            const ch = t.isPlayer ? (s.d0 < T.adsCloseM * 1.6 ? T.adsCloseChance + 0.25 : T.adsChance) : 0.35;
            if (this.rand() < ch) { t.ads--; s.alive = false; if (t.isPlayer) this.stats.intercepts++; this.emit('ads', { u: t, x: s.x, y: s.y, z: s.z }); continue; }
          }
        }
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const g = this.world.surf(s.x, s.z);
        let boom = s.life <= 0 || s.y < g;
        if (s.tgt && d < (s.tgt.r || 3) + 1.5) {
          boom = true;
          if (s.tgt.isShot) { this.intercept(s.tgt, s.src); s.alive = false; continue; }
          this.damage(s.tgt, s.w.dmg, s.src, { w: s.w, x: s.x, y: s.y, z: s.z });
          if (s.src.isPlayer) this.stats.hits++;
        } else if (!s.tgt && d < 4) boom = true;
        if (!boom && s.y - g < 60) for (const o of this.world.near(s.x, s.z)) { if (o.alive && s.y < o.y + o.h && Math.abs(s.x - o.x) < o.rad && Math.abs(s.z - o.z) < o.rad) { const lx = (s.x - o.x) * o.c - (s.z - o.z) * o.s, lz = (s.x - o.x) * o.s + (s.z - o.z) * o.c; if (Math.abs(lx) < o.hw && Math.abs(lz) < o.hd) { boom = true; break; } } }
        if (boom) { s.alive = false; this.emit('boom', { x: s.x, y: Math.max(s.y, g), z: s.z, size: 0.8 }); this.splash(s.x, s.y, s.z, s.w.splash, s.w.dmg * 0.35, s.src, s.tgt); }
      } else if (s.kind === 'shell') {
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        let boom = s.life <= 0 || s.y < this.world.surf(s.x, s.z);
        if (!boom) for (const u of this.units) {
          if (!u.alive || u.team === s.team || u.team > 1) continue;
          const r = u.r * (u.isPlayer ? T.hurtboxFactor : 1.1) + 0.8;
          if (Math.abs(u.x - s.x) < r && Math.abs(u.z - s.z) < r && Math.hypot(u.x - s.x, this.center(u) - s.y, u.z - s.z) < r + 1) { if (!(u.isPlayer && s.dodged)) this.damage(u, s.w.dmg, s.src, { w: s.w, x: s.x, y: s.y, z: s.z }); boom = true; break; }
        }
        if (!boom && (s.n = (s.n || 0) + 1) % 3 === 0) for (const o of this.world.near(s.x, s.z)) if (o.alive && s.y < o.y + o.h && Math.hypot(s.x - o.x, s.z - o.z) < Math.min(o.hw, o.hd)) { boom = true; break; }
        if (boom) { s.alive = false; this.emit('boom', { x: s.x, y: s.y, z: s.z, size: 0.55 }); }
      } else {
        s.t += dt; const k = Math.min(1, s.t / s.fl);
        if (s.kind === 'lob') { s.x = lerp(s.sx, s.tx, k); s.z = lerp(s.sz, s.tz, k); s.y = lerp(s.sy, s.ty, k) + Math.sin(k * Math.PI) * s.peak; }
        else { s.x = lerp(s.sx, s.tx, k); s.y = lerp(s.sy, s.ty, k); s.z = lerp(s.sz, s.tz, k); if (s.stopped && k > 0.6) { s.alive = false; if (s.flakBy?.alive) this.emit('beam', { u: s.flakBy, w: WEAPONS.flak, a: this.muzzle(s.flakBy), b: { x: s.x, y: s.y, z: s.z }, hit: 'air', pd: true }); this.emit('intercept', { x: s.x, y: s.y, z: s.z, s }); continue; } }
        if (k >= 1) {
          s.alive = false;
          if (s.kind === 'lob') {
            this.emit('boom', { x: s.tx, y: s.ty, z: s.tz, size: 1.3, dirt: true });
            if (s.barrage && this.st) this.st.leaks = (this.st.leaks || 0) + 1;
            this.splash(s.tx, s.ty, s.tz, s.w.splash, s.w.dmg, s.src || { team: 1, x: s.sx, z: s.sz, def: {} });
          } else {
            this.emit('boom', { x: s.tx, y: s.ty, z: s.tz, size: 1.7, dirt: true, arty: true });
            for (const u of this.units) if (u.alive && u.team === 1 && u.def.drive !== 'air') { const d = Math.hypot(u.x - s.tx, u.z - s.tz) - u.r; if (d < 14) { if (u.hidden) this.reveal(u); this.damage(u, T.artyDamage * (u.def.boss ? 0.6 : 1) * (d < 4 ? 1 : 0.6), this.player, { w: { heavy: true }, splash: true, arty: true, x: s.tx, y: s.ty, z: s.tz }); } }
            for (const o of this.world.near(s.tx, s.tz)) if (o.alive && o.crush && Math.hypot(o.x - s.tx, o.z - s.tz) < 12) this.smash(o);
          }
        }
      }
    }
    if (this.shots.some(s => !s.alive)) this.shots = this.shots.filter(s => s.alive);
  }

  // ---------- damage
  facing(u, sx, sz) {
    const a = Math.abs(wrap(yawTo(sx - u.x, sz - u.z) - u.yaw));
    return a < 0.8 ? 0 : a < 2.3 ? 1 : 2;
  }
  damage(u, dmg, src, info = {}) {
    if (!u.alive || u.protected || u.safe || u.def.marker || u.team > 1) return 0;
    if (u.remote || (u.ward && src?.team === 0)) return 0;
    const w = info.w || {};
    let k = 1, face = 1;
    if (u.def.drive !== 'fixed' && u.def.drive !== 'air' && !u.def.soft && !info.splash && !info.ram) {
      face = this.facing(u, src.x, src.z);
      k = [T.frontArmorFactor, T.sideArmorFactor, T.rearArmorFactor][face] + u.wear[face];
      if (u.isPlayer) k = [0.75, 1, 1.3][face] + u.wear[face] * 0.5;
      if (!w.light && w.kind !== 'auto') u.wear[face] = Math.min(T.armorWearMax, u.wear[face] + T.armorWearPerHit);
    }
    if (w.kind === 'auto') { const ar = u.def.armor * (1 - (w.ap || 0) * 0.6); k *= u.isPlayer ? 1 : 1 - ar * 0.75; if (u.def.soft) k *= 1.5; }
    if (w.heavy && u.def.soft && src.isPlayer) k = 3;
    if (src.isPlayer && u.marked > 0) k *= T.markBonus;
    if (src.isPlayer && this.dmgK) k *= this.dmgK;
    if (src.isPlayer && w.kind === 'beam' && u.def.drive !== 'air' && !u.quarry) k *= clamp(1 - (dist2(u, src) - T.longShotM) / 300, 0.5, 1);
    if (u.quarry) k *= src.isPlayer ? (this.time - u.born < 8 ? 0.25 : clamp(1.5 - dist2(u, src) / 220, 0.3, 1.1)) : 0.2;
    let amt = dmg * k;
    if (u.isPlayer) {
      amt *= this.diff.taken * (this.m.dmgK || 1) * (this.ease || 1);
      if (info.hullDown) amt *= T.hullDownFactor;
      const heavy = amt > 20;
      if (heavy && T.on.mercy && this.time - u.lastHeavy < T.mercySec) amt *= 0.5;
      if (heavy) u.lastHeavy = this.time;
      if (T.on.lastStand && u.hp < u.maxHp * T.lastStandFrac) amt *= T.lastStandFactor;
      if (this.god) amt = 0;
      u.lastHurt = this.time; this.stats.taken += amt;
      // a single hit never carries the player from healthy to dead
      if (amt >= u.hp && u.hp > u.maxHp * 0.12 && T.on.lastStand) amt = u.hp - 1;
    } else if (u.team === 0) amt *= u.ally ? 0.45 : 0.8;
    if (u.netId !== undefined && this.onNetDamage) { if (!src.isPlayer && !this.o.allyNet) return 0; this.onNetDamage(u, amt, info); u.hitT = this.time; this.emit('hit', { u, amt, src, face, ...info, local: true }); return amt; }
    u.hp -= amt; u.hitT = this.time;
    if (u.hidden) this.reveal(u);
    if (u.team === 1 && u.ai.mode === 'guard') { u.ai.mode = 'attack'; this.wake(u); }
    this.emit('hit', { u, amt, src, face, killed: u.hp <= 0, ...info });
    // some crews bail out rather than die
    if (u.hp > 0 && u.team === 1 && u.def.crew && !u.quarry && !u.noSurrender && u.hp < u.maxHp * 0.3 && !u.rolled && src.isPlayer) {
      u.rolled = true;
      if (this.rand() < T.surrenderChance * (this.m.surrenderK ?? 1) && this.canSurrender(u)) { this.surrender(u); return amt; }
    }
    if (u.hp <= 0 && u.capture) { u.alive = false; u.gone = true; u.diedAt = this.time; u.surrendered = true; this.credit(u, this.player); this.emit('abandoned', { u }); this.emit('captured', { u }); return amt; }
    if (u.hp <= 0) this.kill(u, src, info);
    return amt;
  }
  canSurrender(u) { return !this.m.noSurrender && this.units.filter(q => q.alive && q.type === 'pow').length < 2 && this.world.depth(u.x, u.z) < 0; }
  surrender(u) {
    u.alive = false; u.gone = true; u.diedAt = this.time; u.surrendered = true;
    this.credit(u, this.player);
    const p = this.spawn('pow', 2, u.x + (u.def.soft ? 0 : 7), u.z + (u.def.soft ? 0 : 5), u.yaw); p.expire = this.time + 25;
    if (!u.def.soft) this.emit('abandoned', { u });
    this.stats.spared++;
    this.emit('surrender', { u, p });
  }
  credit(u, src) {
    if (u.team !== 1) return;
    if (src?.isPlayer) { this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = T.streakWindowSec; this.stats.kills++; this.stats.score += Math.round(u.def.score * (1 + Math.min(4, this.streak - 1) * 0.25)); }
    else this.stats.score += Math.round(u.def.score * 0.25);
  }
  kill(u, src, info = {}) {
    if (!u.alive) return;
    u.alive = false; u.hp = 0; u.diedAt = this.time;
    for (const g of u.guns) g.tele = 0;
    this.credit(u, src);
    const last = u.team === 1 && src?.isPlayer && this.st && !this.st.done && ['fight', 'sweep', 'chase'].includes(this.st.k) && !this.remaining();
    this.emit('kill', { u, src, last, ...info });
    if (u.def.boom) { this.emit('boom', { x: u.x, y: u.y + 2, z: u.z, size: u.def.boom / 10, big: true }); for (const v of this.units) if (v.alive && v !== u && v.team === 1 && dist2(u, v) < u.def.boom + v.r) this.after(0.15 + this.rand() * 0.3, () => this.damage(v, 160, src?.def ? src : this.player, { splash: true, w: { heavy: true } })); }
    if (u.isPlayer && this.o.respawn) { this.stats.deaths++; this.downT = 5; return; }
    if (u.isPlayer) { this.stats.deaths++; this.why = info.mine ? 'Blown by a mine' : src?.def?.name ? `Knocked out by ${/^[AEIOU]/i.test(src.def.name) ? 'an' : 'a'} ${src.def.name}` : 'Knocked out by artillery'; this.finish(false); }
  }
  wake(u) { for (const v of this.units) if (v.alive && v.team === 1 && v.ai.mode === 'guard' && !v.hidden && dist2(u, v) < 220) v.ai.mode = 'attack'; }

  // ---------- AI
  pickTarget(u) {
    let best = null, bs = 1e9;
    for (const v of this.units) {
      if (!v.alive || v.team === u.team || v.team > 1 || v.hidden || v.safe || v.ghost) continue;
      if (v.def.drive === 'air' && u.def.drive !== 'air' && !u.def.airdef && u.team === 0 && !u.ally) continue;
      let d = dist2(u, v); if (d > 520) continue;
      if (v === u.ai.prefer) d *= 0.4;
      if (v.isPlayer) d *= 0.7;
      if (u.team === 0 && v.def.drive === 'air') d *= 1.5;
      if (u.team === 0 && v.ai.mode === 'rout') continue;
      if (d < bs) { bs = d; best = v; }
    }
    return best;
  }
  steerTo(u, tx, tz, dt, k = 1, stopAt = 4) {
    // ground vehicles cross rivers by the bridge
    const W = this.world;
    if (W.bridges.length && !u.def.swim && u.def.drive !== 'hover') {
      const b = W.bridges[0];
      if ((u.z - b.z) * (tz - b.z) < 0 || W.onBridge(u.x, u.z)) {
        const side = Math.sign(u.z - b.z) || 1, ax = -Math.sin(b.yaw), az = -Math.cos(b.yaw), sg = Math.sign(az) || 1;
        const ent = { x: b.x + ax * sg * side * 80, z: b.z + az * sg * side * 80 }, ext = { x: b.x - ax * sg * side * 85, z: b.z - az * sg * side * 85 };
        if ((u.z - b.z) * (tz - b.z) < 0) { if (W.onBridge(u.x, u.z) || Math.hypot(u.x - ent.x, u.z - ent.z) < 14 || u.ai.crossing) { u.ai.crossing = true; tx = ext.x; tz = ext.z; } else { tx = ent.x; tz = ent.z; } }
        else if (u.ai.crossing) { tx = ent.x; tz = ent.z; if (Math.hypot(u.x - tx, u.z - tz) < 14) u.ai.crossing = false; }
      } else u.ai.crossing = false;
    }
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
    if (d < stopAt) { this.drive(u, 0, 0, dt, k); return d; }
    let want = yawTo(dx, dz);
    // feeler ahead for obstacles
    if (u.def.drive !== 'air') {
      const look = 14 + u.r * 2;
      for (const o of W.near(u.x + fwdX(u.yaw) * look, u.z + fwdZ(u.yaw) * look)) {
        if (!o.alive) continue;
        const ox = o.x - u.x, oz = o.z - u.z, od = Math.hypot(ox, oz);
        if (od > o.rad + look) continue;
        const rel = wrap(yawTo(ox, oz) - want), span = Math.atan2(o.rad + u.r, od);
        if (Math.abs(rel) < span) { want = yawTo(ox, oz) + (rel > 0 ? -1 : 1) * span; break; }
      }
    }
    if (u.ai.unstick > 0) { u.ai.unstick -= dt; this.drive(u, -1, u.ai.strafe, dt, k); return d; }
    if (u.ai.stuck > 1.2) { u.ai.stuck = 0; u.ai.unstick = 1.2; u.ai.strafe *= -1; }
    u.ai.stuck = Math.max(0, u.ai.stuck - dt * 0.3);
    const diff = wrap(want - u.yaw);
    this.drive(u, clamp(1.2 - Math.abs(diff), 0.15, 1) * clamp(d / 15, 0.3, 1), clamp(diff * 2.5, -1, 1), dt, k);
    return d;
  }

  updateAI(u, dt) {
    const ai = u.ai, d = u.def, P = this.player;
    if (u.expire && this.time > u.expire) { u.alive = false; u.gone = true; return; }
    if (d.marker) return;
    if (u.puppet) { this.puppetAI(u, dt); return; }
    if (u.towed) { const dx = u.x - P.x, dz = u.z - P.z, l = Math.hypot(dx, dz) || 1; if (l > 14) { u.x = P.x + dx / l * 14; u.z = P.z + dz / l * 14; } u.yaw = yawTo(P.x - u.x, P.z - u.z); u.y = this.groundAt(u); return; }
    if (u.protected) { if (ai.mode === 'path') this.followPath(u, dt); return; }
    if (this.state !== 'play' && !(this.state === 'won' && u.ally)) { for (const g of u.guns) g.tele = 0; if (d.speed && d.drive !== 'air') this.drive(u, 0, 0, dt); if (d.drive !== 'air') return; }
    if (u.ads < 2 && d.ads) { u.adsT += dt; if (u.adsT > 8) { u.adsT = 0; u.ads++; } }

    ai.think -= dt;
    if (ai.think <= 0) {
      ai.think = 0.4 + this.rand() * 0.3;
      if (u.guns.length || d.drive === 'air') {
        const t = this.pickTarget(u); ai.tgt = t;
        ai.los = t ? this.world.los(u.x, u.y + u.h + 0.5, u.z, t.x, this.center(t) + 0.5, t.z) : false;
        if (t && ai.mode === 'guard' && !u.hidden && dist2(u, t) < (d.drive === 'fixed' ? 420 : T.enemyWakeM * 0.8) && (ai.los || dist2(u, t) < 200)) { ai.mode = 'attack'; ai.woke = this.time; this.wake(u); if (!this.contactT || this.time - this.contactT > 20) { this.contactT = this.time; this.emit('contact', { u }); } }
      }
    }
    // stragglers come looking for the player
    if (ai.mode === 'guard' && !u.hidden && u.team === 1 && this.st && this.st.t > 50 && d.speed) ai.mode = 'attack';
    const t = ai.tgt?.alive ? ai.tgt : null;

    if (d.drive === 'air') this.flyAI(u, t, dt);
    else if (ai.mode === 'path') this.followPath(u, dt);
    else if (d.speed) {
      if (u.hidden) { /* wait */ }
      else if (ai.mode === 'follow') {
        const c = Math.cos(P.yaw), s = Math.sin(P.yaw), [ox, oz] = ai.slot;
        const tx = P.x + ox * c + oz * s + P.vx * 0.8, tz = P.z - ox * s + oz * c + P.vz * 0.8;
        const far = dist2(u, P);
        if (far > 450) { const q = this.world.at(this.world.nearestS(P.x, P.z) - 60); u.x = q.x; u.z = q.z; u.y = this.groundAt(u); }
        if (t && ai.los && far < 70 && Math.abs(P.speed) < 5) this.drive(u, 0, clamp(wrap(yawTo(t.x - u.x, t.z - u.z) - u.yaw), -1, 1) * 0.5, dt);
        else this.steerTo(u, tx, tz, dt, far > 120 ? 1.5 : clamp(far / 40, 0.5, 1.15), 10);
      } else if (ai.mode === 'flee') {
        ai.s = Math.min(this.world.length, Math.max(ai.s, this.world.nearestS(u.x, u.z)) + 0);
        const q = this.world.at(ai.s + 40);
        const gap = dist2(u, P);
        if (ai.s > this.world.length - 30) { // cornered: circle
          const a = this.time * 0.2 + u.id; this.steerTo(u, q.x + Math.cos(a) * 120, q.z + 100 + Math.sin(a) * 60, dt, 0.8);
        } else this.steerTo(u, q.x, q.z, dt, (gap > 320 ? 0.4 : gap > 200 ? 0.9 : 1.2) * (u.fleeK || 1));
      } else if (ai.mode === 'rout') {
        u.routT -= dt; const dx = u.x - P.x, dz = u.z - P.z, l = Math.hypot(dx, dz) || 1;
        this.steerTo(u, u.x + dx / l * 50, u.z + dz / l * 50, dt, 1.2);
        if (u.routT <= 0) { u.alive = false; u.gone = true; }
        return;
      } else if (ai.mode === 'attack' && (t || ai.prefer)) {
        const g = t || ai.prefer, dist = dist2(u, g);
        if (d.blink) { ai.blink -= dt; if (ai.blink <= 0 && dist < 400) { ai.blink = 6 + this.rand() * 5; if (!u.warp) { const a = this.rand() * 6.283, r = 45 + this.rand() * 50; const p = this.findSpot(u.type, g.x + Math.cos(a) * r, g.z + Math.sin(a) * r, 0, 10); u.warp = { ...p, t: 1.3 }; this.emit('warp', { u, x: p.x, z: p.z, y: this.world.surf(p.x, p.z) }); } } }
        if (u.warp) { u.warp.t -= dt; if (u.warp.t <= 0) { const from = { x: u.x, y: u.y, z: u.z }; u.x = u.warp.x; u.z = u.warp.z; u.y = this.groundAt(u); u.warp = null; this.emit('blink', { u, from }); } }
        const keep = d.keep * T.engageFactor;
        ai.blind = t && !ai.los ? (ai.blind || 0) + dt : 0;
        if (ai.blind > 4 && u.team === 1 && this.world.B.urban && !d.blink) { // work around the blocks by the streets
          const W = this.world, us = W.nearestS(u.x, u.z), gs = W.nearestS(g.x, g.z);
          if (ai.blind > T.stragglerSec) { const q = W.at(gs + (us < gs ? -110 : 110)); u.x = q.x + this.rand.range(-6, 6); u.z = q.z + this.rand.range(-6, 6); u.y = this.groundAt(u); ai.blind = 0; }
          else if (Math.abs(gs - us) > 50) { const q = W.at(us + Math.sign(gs - us) * 40); this.steerTo(u, q.x, q.z, dt, 1, 4); }
          else this.steerTo(u, g.x, g.z, dt, 1, 10);
        }
        else if (dist > keep * 1.25 || (!ai.los && t)) this.steerTo(u, g.x, g.z, dt, 1, 10);
        else if (d.strafe) { const a = Math.atan2(u.z - g.z, u.x - g.x) + ai.strafe * 0.6; if (this.rand() < dt * 0.15) ai.strafe *= -1; this.steerTo(u, g.x + Math.cos(a) * keep, g.z + Math.sin(a) * keep, dt, 0.8); }
        else if (dist < keep * 0.45 && !d.soft) this.drive(u, -0.8, 0, dt);
        else {
          ai.shift = (ai.shift ?? 3) - dt;
          if (ai.shift < 0) { ai.shift = 4 + this.rand() * 4; const a = this.rand() * 6.283; ai.mv = d.soft || this.rand() < 0.6 ? { x: u.x + Math.cos(a) * 25, z: u.z + Math.sin(a) * 25 } : null; }
          const aiming = u.guns.some(q => q.tele > 0);
          if (ai.mv && !aiming && !d.fixedGun && dist2(u, ai.mv) > 5) this.steerTo(u, ai.mv.x, ai.mv.z, dt, 0.6);
          else this.drive(u, 0, clamp(wrap(yawTo(g.x - u.x, g.z - u.z) - u.yaw) * 2, -1, 1), dt);
        }
      } else if (ai.mode === 'attack' && u.team === 1) this.steerTo(u, P.x, P.z, dt, 1, 60);
      else if (Math.abs(u.speed) > 0.1) this.drive(u, 0, 0, dt);
    } else if (ai.mode === 'rout') { u.routT -= dt; if (u.routT <= 0) { u.alive = false; u.gone = true; } return; }

    // guns
    if (t && !u.hidden && ai.mode !== 'guard' || (t && d.drive === 'fixed' && !u.hidden && ai.mode !== 'rout')) {
      const want = yawTo(t.x - u.x, t.z - u.z);
      u.tyaw = d.fixedGun ? u.yaw : wrap(turnTo(u.tyaw, want, (d.turret || 2.2) * dt));
      if (ai.mode !== 'guard' || d.drive === 'fixed') for (const g of u.guns) this.aiGun(u, g, t, dt, Math.abs(wrap(want - u.tyaw)));
    } else { for (const g of u.guns) { g.tele = 0; g.cd -= dt; } if (!d.fixedGun) u.tyaw = turnTo(u.tyaw, u.yaw, dt); else u.tyaw = u.yaw; }
  }
  // A unit whose position and health the hub owns. It still aims and shoots here.
  puppetAI(u, dt) {
    const q = u.puppet;
    const k = Math.min(1, dt * 4), nx = u.x + (q.x + q.vx * 0.2 - u.x) * k, nz = u.z + (q.z + q.vz * 0.2 - u.z) * k;
    u.vx = damp(u.vx, (nx - u.x) / dt, 5, dt); u.vz = damp(u.vz, (nz - u.z) / dt, 5, dt); u.x = nx; u.z = nz;
    u.speed = Math.hypot(u.vx, u.vz); u.yaw = wrap(turnTo(u.yaw, q.yaw, 1.5 * dt)); u.y = this.groundAt(u);
    u.ai.think -= dt;
    if (u.ai.think <= 0) { u.ai.think = 0.5; u.ai.tgt = q.tgt?.alive ? q.tgt : null; u.ai.los = u.ai.tgt ? this.world.los(u.x, u.y + u.h + 0.5, u.z, u.ai.tgt.x, this.center(u.ai.tgt) + 0.5, u.ai.tgt.z) : false; }
    const t = u.ai.tgt?.alive ? u.ai.tgt : null;
    if (!t) { for (const g of u.guns) g.tele = 0; return; }
    const want = yawTo(t.x - u.x, t.z - u.z);
    if (u.def.fixedGun) { u.yaw = wrap(turnTo(u.yaw, want, 2 * dt)); u.tyaw = u.yaw; } else u.tyaw = wrap(turnTo(u.tyaw, want, 2.2 * dt));
    for (const g of u.guns) this.aiGun(u, g, t, dt, Math.abs(wrap(want - u.tyaw)));
  }
  followPath(u, dt) {
    const ai = u.ai;
    if (ai.halt || ai.s >= ai.end) { this.drive(u, 0, 0, dt); return; }
    const q = this.world.at(ai.s + 16);
    const d = Math.hypot(q.x - u.x, q.z - u.z);
    if (d < 22) ai.s = Math.min(ai.end, ai.s + Math.max(4, u.speed) * dt * 1.05 + (d < 12 ? 6 * dt : 0));
    // convoys keep their spacing
    this.steerTo(u, q.x, q.z, dt, u.column ? 0.9 : 1, 1);
    if (ai.stuck > 1 || (this.time - (ai.chkT ?? (ai.chkT = this.time)) > 4)) {
      if (ai.chk && Math.hypot(ai.chk.x - u.x, ai.chk.z - u.z) < 4) { const p = this.world.at(ai.s + 10); u.x = p.x; u.z = p.z; ai.s += 10; }
      ai.chk = { x: u.x, z: u.z }; ai.chkT = this.time;
    }
  }
  flyAI(u, t, dt) {
    const d = u.def, ai = u.ai, c = t || this.player;
    ai.orb = (ai.orb ?? this.rand() * 6) + dt * 0.25 * ai.strafe;
    let tx, tz;
    if (u.type === 'drone') { tx = c.x + Math.cos(ai.orb) * 150; tz = c.z + Math.sin(ai.orb) * 150; }
    else {
      const dist = dist2(u, c);
      if (ai.egress > 0) { ai.egress -= dt; tx = u.x + fwdX(u.yaw) * 100 - fwdZ(u.yaw) * 30; tz = u.z + fwdZ(u.yaw) * 100; }
      else { tx = c.x; tz = c.z; if (dist < 90) ai.egress = 4; }
    }
    if (ai.mode === 'rout') { u.routT -= dt; tx = u.x * 2 - c.x; tz = u.z * 2 - c.z; if (u.routT < 0) { u.alive = false; u.gone = true; } }
    u.yaw = wrap(turnTo(u.yaw, yawTo(tx - u.x, tz - u.z), d.turn * dt));
    u.speed = approach(u.speed, d.speed, d.accel * dt);
    u.vx = fwdX(u.yaw) * u.speed; u.vz = fwdZ(u.yaw) * u.speed; u.x += u.vx * dt; u.z += u.vz * dt;
    u.y = damp(u.y, this.world.surf(u.x + u.vx, u.z + u.vz) + d.flyH + Math.sin(this.time + u.id) * 4, 1.5, dt);
    u.tyaw = u.yaw;
  }

  activeTelegraphs() { let n = 0; for (const u of this.units) if (u.alive && u.team === 1) for (const g of u.guns) if (g.tele > 0 && g.tgt === this.player) n++; return n; }

  aiGun(u, g, t, dt, off) {
    const w = g.w, enemy = u.team === 1;
    const rate = enemy ? this.diff.rate * (this.m.rateK || 1) : 1;
    if (g.tele > 0) {
      g.tele -= dt;
      const v = g.tgt;
      if (!v.alive) { g.tele = 0; return; }
      // the aim point trails the target, so a late jink throws it off
      const lag = g.dodged ? 0 : 6;
      g.ax = damp(g.ax, v.x + v.vx * 0.15, lag, dt); g.az = damp(g.az, v.z + v.vz * 0.15, lag, dt); g.ay = this.center(v);
      if (g.tele <= 0) { g.tele = 0; g.cd = w.cd / rate * this.rand.range(0.8, 1.25); this.aiFire(u, g, v); }
      return;
    }
    g.cd -= dt;
    if (g.cd > 0) return;
    const dist = dist2(u, t);
    if (dist > w.range * (w.kind === 'lob' ? 1 : T.engageFactor + 0.1) || (w.minRange && dist < w.minRange)) return;
    if (w.kind !== 'lob' && !u.ai.los && u.def.drive !== 'air') return;
    if (off > 0.35 && w.kind !== 'lob' && w.kind !== 'missile' && !u.def.soft) return;
    if (enemy && T.on.grace && this.time - (u.ai.woke ?? u.born) < T.firstShotGraceSec) return;
    // attackers behind the camera wait a moment longer, giving the warning time to register
    if (enemy && t.isPlayer && w.tele && this.viewYaw !== undefined && !g.waited && Math.abs(wrap(yawTo(u.x - t.x, u.z - t.z) - this.viewYaw)) > 1.1) { g.waited = true; g.cd = T.offscreenDelaySec; return; }
    g.waited = false;
    if (u.team === 0 && this.holdFire) return;
    if (w.kind === 'auto') {
      if (g.burst <= 0) g.burst = w.burst || 6;
      g.burst--; g.cd = g.burst > 0 ? w.cd : (w.rest || 2) / rate * this.rand.range(0.7, 1.3);
      this.aiFire(u, g, t); return;
    }
    if (w.tele && enemy) {
      if (t.isPlayer && T.on.tokens && w.kind !== 'missile' && this.activeTelegraphs() >= T.maxTelegraphs + (this.m.tokens || 0)) { g.cd = 0.4 + this.rand() * 0.5; return; }
      g.tele = g.tele0 = w.tele * T.telegraphSec * this.diff.tele * (t.isPlayer ? 1 : 0.6); g.tgt = t; g.dodged = false; g.ax = t.x; g.ay = this.center(t); g.az = t.z;
      if (t.isPlayer) this.emit('telegraph', { u, g });
      return;
    }
    g.cd = w.cd / rate * this.rand.range(0.8, 1.25); g.tgt = t; g.dodged = false; g.ax = t.x; g.ay = this.center(t); g.az = t.z;
    this.aiFire(u, g, t);
  }
  aiFire(u, g, t) {
    const w = g.w, m = this.muzzle(u), o = { x: u.x, y: u.y + u.h + 0.3, z: u.z };
    if (u.def.drive === 'air') o.y = m.y = u.y;
    const dist = dist2(u, t);
    if (w.kind === 'lob') { for (let i = 0; i < (w.salvo || 1); i++) this.after(i * 0.35, () => u.alive && this.lob(u, t)); this.emit('launch', { u, w }); return; }
    if (w.kind === 'missile') { for (let i = 0; i < (w.salvo || 1); i++) this.launch(u, w, t, { x: t.x, y: t.y, z: t.z }, i); this.emit('launch', { u, w, warn: t.isPlayer }); return; }
    // hit resolution is rolled, then drawn
    const moving = Math.hypot(t.vx, t.vz);
    let p = w.kind === 'auto' ? 0.6 : 0.85;
    p -= Math.min(0.35, moving / 80) + (dist / w.range) * 0.2;
    if (u.team === 0) p = w.kind === 'auto' ? 0.6 : 0.85;
    if (g.dodged || (t.isPlayer && t.evadeT > 0)) p = w.kind === 'auto' ? 0.1 : 0;
    if (t.isPlayer && w.kind !== 'auto' && !u.firstShot && T.on.grace && !u.def.boss) { u.firstShot = true; p *= 0.4; }
    let hit = this.rand() < p;
    let tx = t.x, ty = this.center(t), tz = t.z;
    if (w.tele && u.team === 1) {
      if (g.dodged) { tx = g.ax; tz = g.az; }
      if (hit && !this.world.los(o.x, o.y, o.z, tx, ty, tz)) hit = false;
    }
    let hullDown = false;
    if (hit && t.isPlayer && w.kind !== 'auto') hullDown = !this.world.los(o.x, o.y, o.z, t.x, t.y + 0.8, t.z);
    if (!hit) { const e = (w.kind === 'auto' ? 5 : 7) + t.r; tx += this.rand.range(-e, e); tz += this.rand.range(-e, e); ty = g.dodged ? ty : t.y + this.rand.range(0, 2); if (!g.dodged) { tx += (tx - o.x) * 0.05; tz += (tz - o.z) * 0.05; } }
    if (w.kind === 'shell') {
      const lead = hit ? dist / w.speed : 0; const ax = tx + t.vx * lead - m.x, ay = ty - m.y, az = tz + t.vz * lead - m.z, l = Math.hypot(ax, ay, az);
      this.shots.push({ isShot: true, kind: 'shell', w, src: u, team: u.team, x: m.x, y: m.y, z: m.z, vx: ax / l * w.speed, vy: ay / l * w.speed, vz: az / l * w.speed, life: 2.5, alive: true, dodged: !hit });
      u.recoil = 1; this.emit('shot', { u, w, a: m }); return;
    }
    let dx = tx - o.x, dy = ty - o.y, dz = tz - o.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let end = { x: tx, y: ty, z: tz }, what = 'unit';
    if (!hit) { const r = this.world.ray(o.x, o.y, o.z, dx, dy, dz, Math.min(w.range * 1.5, l + 200), _hit); end = { x: o.x + dx * r, y: o.y + dy * r, z: o.z + dz * r }; what = _hit.what ? 'ground' : null; }
    if (w.kind !== 'auto') u.recoil = 1;
    this.emit('beam', { u, w, a: m, b: end, hit: what, tgt: hit ? t : null });
    if (hit) this.damage(t, w.dmg * (u.team === 0 && this.allyK ? this.allyK : 1), u, { w, x: tx, y: ty, z: tz, hullDown });
    else if (g.dodged && t.isPlayer) this.emit('nearMiss', { u });
  }
}
