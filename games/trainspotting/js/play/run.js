// Running: the chase and the dash.
import { Play, Route, routeTo, P, clamp, damp, dampAngle, lerp, dist2, EXTRAS, ring, halo, freeAll, isRef } from './base.js';

// model: [half width, half depth, can be vaulted]
const HURDLES = { g_crates: [1.2, 0.3, 1], g_barrier: [1.1, 0.25, 1], g_bins: [1.25, 0.35, 1], g_bench: [0.9, 0.3, 1] };
const BLOCKS = { g_stall: [1.1, 0.5, 0], g_aboard: [0.35, 0.3, 0], g_trolley: [0.35, 0.45, 0], g_keg: [0.3, 0.3, 0] };
export const CARS = ['hatch', 'hatch2', 'hatch3', 'saloon', 'saloon2', 'estate', 'cab', 'whitevan'];

// chase: { route, chasers, buddy, lead, loot, traffic, crowd, pace, width, end, obstacles, barks, beats: [{ at: 0..1, fn }] }
export class Chase extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: 'x', moveLabel: 'Dodge', act: 'Vault', alt: 'Sprint' };
    this.help = 'Dodge left and right, vault the low stuff, sprint to pull away.';
    let pts;
    const name = o.route ?? (g.w.L.p?.run ? 'run' : null);
    if (name) pts = typeof name === 'string' ? g.path(name) : name.map(p => g.pos(p));
    else pts = routeTo(g, o.to ? g.pos(o.to) : this.far(30)).pts;
    this.R = new Route(pts);
    const pr = this.R.project(me);
    this.s = clamp(pr.s, 0, Math.max(0, this.R.len - 20)); this.s0 = this.s; this.off = clamp(pr.off, -1.5, 1.5);
    if (pr.d > 6) { this.s = this.s0 = 0; this.off = 0; }
    this.half = o.width || P.chaseHalfWidthM; this.pace = o.pace || 1;
    this.lead = this.easier(o.lead || P.chaseLeadM, 0.5); this.maxLead = Math.max(P.chaseMaxLeadM, this.lead);
    this.v = P.chaseMps * 0.8; this.stam = 1; this.trip = 0; this.air = 0; this.vy = 0; this.mercy = 0; this.trips = 0; this.got = 0; this.near = 0; this.camRy = this.R.dir(this.s).ry; this.camOff = this.off;
    this.caught = o.end === 'caught';
    this.put(me, this.s, this.off); me.jumped = (me.jumped || 0) + 1; me.gait = 'sprint';
    this.chasers = (o.chasers || ['guard', 'guard']).map((c, i) => { const p = this.cast(c, this.R.at(this.s - this.lead - i * 1.5, i ? 1 : -1), { model: 'guard' }); p.gait = 'sprint'; return { p, back: i * 1.6, off: i % 2 ? 1 : -0.8, hop: 0 }; });
    if (o.buddy) { const p = this.cast(o.buddy, this.R.at(this.s + 6, 1)); p.gait = 'sprint'; this.buddy = { p, s: this.s + 6, off: 1, hop: 0 }; }
    this.lay();
    this.beats = (o.beats || []).map(b => ({ ...b }));
    this.barkT = 4; g.intensity = 0.8;
    this.view(dt => this.camera(dt));
    this.hud();
  }
  put(p, s, off) { const q = this.R.at(s, off); p.b.x = q.x; p.b.z = q.z; p.b.y = this.g.w.height(q.x, q.z, p.b.y + 0.5); p.b.ry = this.R.dir(s, 2).ry; return q; }
  // How much room there is either side at s.
  room(s) {
    const w = this.g.w, q = this.R.at(s);
    const side = k => { let d = 0; while (d < this.half) { const x = q.x - q.fz * (d + 0.3) * k, z = q.z + q.fx * (d + 0.3) * k; if (w.blocked(x, z, 0.3)) break; d += 0.3; } return d; };
    return [-side(-1), side(1)];
  }
  lay() {
    const g = this.g, o = this.o, R = this.R; this.lootBase = this.got || 0; this.obs = []; this.loot = []; this.folk = []; this.cars = [];
    const span = R.len - this.s0, k = this.easier(1, 0.6);
    let s = this.s0 + Math.min(P.chaseFirstM, span * 0.2), i = 0;
    const add = (model, s, off, spec) => { const [hw, hd, low] = spec; const q = R.at(s, off); const p = this.prop(model, [q.x, q.z, q.ry + (low ? 0 : this.r(-0.4, 0.4))]); this.obs.push({ s, off, hw, hd, low: !!low, p, model }); };
    if (o.obstacles !== false) while (s < R.len - 14) {
      const [lo, hi] = this.room(s), u = (s - this.s0) / span, width = hi - lo;
      if (width > 2.4) {
        const kind = i === 0 ? 0 : i === 1 ? 1 : Math.floor(this.r(0, u > 0.4 ? 4 : 3));
        const mid = (lo + hi) / 2, side = this.rand() < 0.5 ? -1 : 1;
        if (kind === 0) { const m = this.one(Object.keys(HURDLES)); add(m, s, mid, HURDLES[m]); if (width > 5) for (const k of [-1, 1]) { const n = this.one(Object.keys(HURDLES)); add(n, s + this.r(0.2, 0.9), mid + k * 2.4, HURDLES[n]); } }
        else if (kind === 1) add('g_stall', s, mid + side * Math.min(1.6, width / 4), BLOCKS.g_stall);
        else if (kind === 2) { const m = this.one(['g_aboard', 'g_trolley', 'g_keg']); add(m, s, mid - 1.3, BLOCKS[m]); add(this.one(['g_aboard', 'g_trolley']), s + 1, mid + 1.3, BLOCKS.g_trolley); }
        else { add('g_stall', s, mid + side * 1.8, BLOCKS.g_stall); add('g_crates', s + 0.5, mid - side * 1.2, HURDLES.g_crates); }
        if (o.loot !== false && i % 2 === 0) for (let j = 0; j < 2; j++) { const ls = s + 5 + j * 2.4, lo2 = clamp(mid - side * 1.5 * (kind ? 1 : 0.3), lo + 0.3, hi - 0.3), q = R.at(ls, lo2); this.loot.push({ s: ls, off: lo2, p: this.prop(Array.isArray(o.loot) ? this.one(o.loot) : `g_loot${Math.floor(this.r(0, 5))}`, [q.x, q.z], { dy: 0.8, s: Array.isArray(o.loot) ? 1.4 : 1.8 }) }); }
        i++;
      }
      s += lerp(P.chaseGapM, P.chaseGapMinM, u) * k + this.r(0, 5);
    }
    // passers-by who step aside, and a few who don't
    const n = Math.round((o.crowd === false ? 0 : typeof o.crowd === 'number' ? o.crowd : 12) * (g.crowdK ?? 1));
    for (let j = 0; j < n; j++) { const f = { s: this.s0 + 15 + j * 7, side: j % 2 ? 1 : -1, p: this.cast(EXTRAS[j % EXTRAS.length], R.at(this.s0), { extra: true }), v: this.r(0.8, 1.5) * (j % 3 ? -1 : 1), k: this.r(0.3, 2.5) }; f.p.fixed = true; this.folk.push(f); this.placeFolk(f); }
    if (o.traffic) {
      const T = typeof o.traffic === 'object' ? o.traffic : {}, road = T.road || (T.off === undefined && g.w.L.p?.road ? 'road' : null);
      this.road = road ? new Route(typeof road === 'string' ? g.path(road) : road.map(p => g.pos(p))) : null;
      const n = T.n || 4;
      for (let j = 0; j < n; j++) this.cars.push(this.road
        ? { s: this.road.len * (j + this.r(0, 0.5)) / n, off: 0, v: T.speed || 10, p: this.prop(this.one(T.models || CARS), this.road.at(0)) }
        : { s: this.s0 + j * 30, off: (T.off ?? -6.5) - (j % 2) * 3.4, v: (j % 2 ? -1 : 1) * this.r(8, 12), p: this.prop(this.one(T.models || CARS), R.at(this.s0)) });
    }
  }
  placeFolk(f) { const [lo, hi] = this.room(f.s); f.off = f.side < 0 ? lo - f.k : hi + f.k; const q = this.R.at(f.s, f.off); if (this.g.w.blocked(q.x, q.z, 0.3)) f.off = f.side < 0 ? lo : hi; this.put(f.p, f.s, f.off); }
  camera(dt) {
    const me = this.me, d = this.R.dir(this.s + 3, 5);
    this.camRy = dampAngle(this.camRy, d.ry, 4, dt); this.camOff = damp(this.camOff, this.off * 0.7, 5, dt);
    const q = this.R.at(this.s, this.camOff), fx = Math.sin(this.camRy), fz = Math.cos(this.camRy);
    const back = Math.max(1.5, Math.min(P.chaseCamBackM, this.g.w.ray(me.x, me.z, -fx, -fz, P.chaseCamBackM, 1.5)));
    const m = this.g.motion ?? 1, bob = Math.sin(this.t * 13) * 0.025 * m;
    const sway = (Math.sin(this.t * 1.7) * 0.12 + Math.sin(this.t * 6.5) * 0.02) * m;
    return { pos: [q.x - fx * back - fz * sway, me.y + P.chaseCamUpM + bob, q.z - fz * back + fx * sway], at: [q.x + fx * 6, me.y + 1.25, q.z + fz * 6], fov: 60 + clamp((this.v - 6) * 3, 0, 10), roll: -(this.lean || 0) * 0.04 + Math.sin(this.t * 2.3) * 0.008 };
  }
  jump() {
    this.vy = 2 * P.chaseJumpM / P.chaseJumpSec; this.air = 0.001; this.cleared = false; this.g.sfx('vault'); this.me.act('vault', 0.55);
  }
  hit(ob) {
    const g = this.g, me = this.me;
    if (this.mercy > 0) return;
    this.trips++; this.trip = P.chaseTripSec; this.mercy = P.mercySec; this.lead -= this.harder(P.chaseTripM, 0.7);
    me.act('stumble', 0.6); g.sfx(ob.model === 'g_bins' || ob.model === 'g_keg' ? 'rattle' : 'bump'); g.sfx('thud', 0.7); g.shake(0.45); g.hitstop(P.lightStopMs);
    g.burst('dust', me, 10, 1, 0.3); g.burst('debris', { x: ob.p.x, y: ob.p.y + 0.6, z: ob.p.z }, 10);
    const q = this.R.at(ob.s); this.toss(ob.p, q.fx * 5 + this.r(-2, 2), 3, q.fz * 5 + this.r(-2, 2), { spin: 4, life: 3 });
    if (this.o.loot !== false) for (let i = 0; i < 3; i++) this.toss(this.prop(`g_loot${i}`, me, { dy: 1.2 }), q.fx * 3 + this.r(-2, 2), 2.5, q.fz * 3 + this.r(-2, 2), { life: 3, rest: 0 });
    this.bark(this.o.barks?.trip || this.o.barks?.all);
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, R = this.R, u = (this.s - this.s0) / Math.max(1, R.len - this.s0);
    this.trip -= dt; this.mercy -= dt;
    // speed
    if (this.stam <= 0.02) this.winded = true; else if (this.stam >= P.chaseWindedTo) this.winded = false;
    const sprint = (inp.altHeld || inp.run || inp.y > 0.5) && !this.winded && this.trip <= 0;
    this.stam = clamp(this.stam + (sprint ? -dt / this.easier(P.chaseStaminaSec) : dt * P.chaseStaminaRegen), 0, 1);
    let want = (sprint ? P.chaseSprintMps : P.chaseMps) * this.pace; if (this.trip > 0) want *= P.chaseTripSlow;
    this.v = damp(this.v, want, this.trip > 0 ? 10 : 3, dt);
    const s0 = this.s; this.s += this.v * dt;
    // steering
    const [lo, hi] = this.room(this.s + 1), x = clamp(inp.x || 0, -1, 1);
    this.lean = damp(this.lean || 0, x, 8, dt);
    this.off = clamp(this.off + x * P.chaseStrafeMps * dt, lo, hi);
    // jumping
    const G = 2 * P.chaseJumpM / P.chaseJumpSec ** 2;
    this.landed -= dt;
    // a hop over nothing costs a moment to gather, unless something is right ahead
    if (this.air <= 0 && this.trip <= 0.2 && (!(this.landed > 0) || this.obs.some(o => o.low && !o.done && o.s - this.s > -0.5 && o.s - this.s < 2.5 && Math.abs(o.off - this.off) < o.hw + 0.3)) && this.pressed()) this.jump();
    if (this.air > 0) { this.air += this.vy * dt; this.vy -= G * (this.vy < 0 ? P.chaseFallMul : 1) * dt; if (this.air <= 0) { this.air = 0; this.vy = 0; this.landed = this.cleared ? 0 : P.chaseLandSec; g.sfx('land', 0.6); g.burst('dust', me, 4, 0.6, 0.1); } }
    me.dy = this.air * P.chaseVaultLift; me.roll = -this.lean * 0.12;
    const q = this.put(me, this.s, this.off); me.b.speed = this.v; me.b.vx = q.fx * this.v; me.b.vz = q.fz * this.v;

    // obstacles
    this.prompt = '';
    for (const ob of this.obs) {
      if (ob.done) continue; const ds = ob.s - this.s, lat = Math.abs(ob.off - this.off), inLane = lat < ob.hw + 0.3 * P.chaseHurtK;
      if (ob.low && inLane && ds > 0 && ds < P.chaseVaultWindowM + 2 && (this.vaults || 0) < 2) this.prompt = 'Vault';
      if (ds < ob.hd && (s0 - ob.s < ob.hd + 0.5 || ob.late)) {
        if (inLane) {
          if (ob.low && (this.air > 0.25 || ob.late && this.air > 0)) { ob.done = true; this.cleared = true; this.vaults = (this.vaults || 0) + 1; this.lead = Math.min(this.maxLead, this.lead + 0.6); g.sfx('whoosh', 0.6); continue; }
          // a press just after contact still counts
          ob.late = (ob.late || 0) + dt * 1000;
          if (ob.low && ob.late < P.chaseLateMs) continue;
          ob.done = true; this.hit(ob);
        } else if (ds < 0) { ob.done = true; if (lat < ob.hw + 0.3 + P.chaseNearM && !ob.low) { this.near++; this.lead = Math.min(this.maxLead, this.lead + P.chaseNearGainM); g.sfx('whoosh'); g.toast('Close one', 'good'); } }
      } else if (ds < -2) ob.done = true;
    }
    for (const l of this.loot) {
      if (l.done) continue; l.p.ry += dt * 4; l.p.y = g.w.height(l.p.x, l.p.z) + 0.8 + Math.sin(this.t * 5 + l.s) * 0.08;
      // loot within reach flies in to meet the runner
      if (l.s - this.s < 4 && l.s > this.s - 1 && Math.abs(l.off - this.off) < P.chaseLootM) { const k = clamp(1 - (l.s - this.s) / 4, 0, 1) ** 2, a = R.at(l.s, lerp(l.off, this.off, k)); l.p.x = a.x; l.p.z = a.z; l.p.y += k * 0.3; }
      if (Math.abs(l.s - this.s) < 1 && Math.abs(l.off - this.off) < P.chaseLootM) { l.done = true; l.p.remove(); this.got++; this.streak = (this.streak || 0) + 1; g.sfx('pickup', 0.6, 1 + Math.min(this.streak, 12) * 0.04); g.burst('glint', { x: l.p.x, y: l.p.y, z: l.p.z }, 6); this.stam = Math.min(1, this.stam + 0.2); this.lead = Math.min(this.maxLead, this.lead + 0.5); }
      else if (l.s < this.s - 2) { l.done = true; this.streak = 0; }
    }
    // pursuit
    const rel = (this.v / this.pace - P.chaseMps);
    this.lead += (rel * 0.8 + (this.lead < 6 ? P.chaseGainMps : -P.chaseLossMps * this.harder(1)) + this.ease * 0.8) * dt;
    if (this.caught && u > 0.6) this.lead = damp(this.lead, lerp(8, 1, (u - 0.6) / 0.4), 1.5, dt);
    this.lead = Math.min(this.lead, this.maxLead);
    this.crew(dt);
    if ((this.barkT -= dt) <= 0) { this.barkT = this.r(5, 9); this.bark(this.lead < 6 && this.o.barks?.close || this.o.barks?.all || (isRef(this.o.barks) ? this.o.barks : null)); }
    g.intensity = clamp(1.1 - this.lead / this.maxLead, 0.5, 1); g.grade({ hurt: this.lead < 4 ? 0.35 : 0, rush: Math.max(this.g0.rush || 0, sprint ? P.chaseRush : 0) }, 4);
    this.hud();
    for (const b of this.beats) if (!b.done && u >= b.at) { b.done = true; if (this.call(b.fn || b.say)) return; }
    if (this.lead <= 0.6 && !this.caught) return this.fail('They caught you');
    if (this.caught && this.lead < 0.8) this.lead = 0.8;
    if (this.s >= R.len - 0.5) {
      me.dy = 0; me.roll = 0; g.grade({ hurt: 0, rush: this.g0.rush || 0 });
      if (this.caught) { g.sfx('grab'); g.sfx('thud'); g.shake(0.5); me.act('stumble', 0.8); for (const c of this.chasers) c.p.act('grab', 0.8); }
      else g.sfx('whoosh');
      this.finish(clamp(1 - this.trips * 0.15, 0.3, 1), { trips: this.trips, loot: this.got, caught: this.caught }, this.caught ? 0.8 : 0.2);
    }
  }
  crew(dt) {
    const R = this.R;
    this.chasers.forEach((c, i) => {
      const s = this.s - Math.max(0.8, this.lead) - c.back; c.off = damp(c.off, this.off + (i % 2 ? 0.7 : -0.7), 2, dt);
      this.put(c.p, s, c.off); c.p.b.speed = this.v;
      const ob = this.obs.find(o => o.low && Math.abs(o.s - s - 1) < 0.5 && Math.abs(o.off - c.off) < o.hw); if (ob && !c.p.once) c.p.act('vault', 0.5);
    });
    if (this.buddy) {
      const b = this.buddy; b.s = damp(b.s, this.s + 7 + Math.sin(this.t * 0.7) * 2, 1.5, dt);
      const ahead = this.obs.find(o => o.s > b.s - 0.5 && o.s < b.s + 6 && Math.abs(o.off - b.off) < o.hw + 0.5);
      if (ahead) { if (ahead.low) { if (ahead.s - b.s < 1.8 && !b.p.once) { b.p.act('vault', 0.55); b.hop = 0.55; } } else b.want = ahead.off + (ahead.off > 0 ? -1 : 1) * (ahead.hw + 0.8); }
      const [lo, hi] = this.room(b.s); b.off = clamp(damp(b.off, b.want ?? 1, 4, dt), lo, hi);
      b.hop -= dt; b.p.dy = b.hop > 0 ? Math.sin(b.hop / 0.55 * Math.PI) * 0.8 : 0;
      this.put(b.p, b.s, b.off); b.p.b.speed = this.v;
    }
    for (const f of this.folk) {
      f.s += f.v * dt; if (f.s < this.s - 8) { f.s = this.s + this.r(55, 85); this.placeFolk(f); }
      const q = this.put(f.p, f.s, f.off); if (f.v < 0) f.p.b.ry = q.ry + Math.PI; f.p.b.speed = Math.abs(f.v);
      if (!f.scared && f.s - this.s < 5 && Math.abs(f.off - this.off) < 2.5) { f.scared = true; f.p.act('dodge', 0.7); }
      if (f.s - this.s > 20) f.scared = false;
      f.p.hidden = f.s > R.len + 10;
    }
    for (const c of this.cars) {
      c.s += c.v * dt;
      if (this.road) { const L = this.road.len; if (c.s < 0) c.s += L; if (c.s > L) c.s -= L; }
      else { if (c.s < this.s - 30) c.s = this.s + 110; if (c.s > this.s + 120) c.s = this.s - 25; }
      const q = (this.road || R).at(c.s, c.off); c.p.x = q.x; c.p.z = q.z; c.p.y = this.g.w.height(q.x, q.z); c.p.ry = q.ry + (c.v < 0 ? Math.PI : 0); c.p.v = Math.abs(c.v);
    }
  }
  idle(dt) { this.v = damp(this.v, this.caught ? 0 : this.v, 6, dt); this.s += this.v * dt; this.put(this.me, this.s, this.off); this.me.b.speed = this.v; if (this.caught) this.lead = damp(this.lead, 0.8, 5, dt); this.crew(dt); }
  hud() {
    const g = this.g; g.meter('lead', this.lead < 5 ? 'Right behind you!' : 'Lead', this.lead / this.maxLead, { kind: this.lead < 5 ? 'bad' : this.lead < 9 ? 'warn' : 'good', text: `${Math.max(0, Math.round(this.lead))} m` });
    g.meter('stam', this.winded ? 'Winded' : 'Breath', this.stam, { kind: this.winded ? 'warn' : 'good' });
    if (this.loot.length) g.count(this.got, this.lootBase + this.loot.length, this.o.unit || 'grabbed');
  }
  auto() {
    const [lo, hi] = this.room(this.s + 4), look = this.obs.filter(o => !o.done && o.s > this.s - 0.3 && o.s < this.s + 12);
    const cost = off => { let c = Math.abs(off - this.off) * 0.3; for (const o of look) if (Math.abs(o.off - off) < o.hw + 0.55) c += o.low ? 2 : 20; for (const l of this.loot) if (!l.done && l.s > this.s && l.s < this.s + 10 && Math.abs(l.off - off) < 0.8) c -= 0.5; return c; };
    let best = this.off, bc = cost(best); for (let x = lo; x <= hi + 0.01; x += 0.4) { const c = cost(x); if (c < bc - 0.05) { bc = c; best = x; } }
    const hurdle = look.find(o => o.low && Math.abs(o.off - this.off) < o.hw + 0.4 && o.s - this.s < this.v * 0.24);
    return { x: clamp((best - this.off) * 3, -1, 1), act: !!hurdle && this.air <= 0, altHeld: this.stam > 0.5 || (this.sprinting && this.stam > 0.1) ? (this.sprinting = true) : (this.sprinting = false) };
  }
  draw(kit) {
    const marks = []; // a pool, since a run may be laid out again
    return { update: () => {
      let n = 0;
      for (const l of this.loot) {
        if (l.done || l.s - this.s > 50) continue;
        const o = marks[n++] ||= { m: ring(kit, 0.4, [2, 1.1, 0.3], 0.07, 0.7), h: halo(kit, [0.9, 0.5, 0.12], 0.9) };
        o.m.visible = o.h.visible = true; o.m.position.set(l.p.x, this.g.w.height(l.p.x, l.p.z) + 0.04, l.p.z); o.h.position.set(l.p.x, l.p.y + 0.1, l.p.z);
      }
      for (; n < marks.length; n++) marks[n].m.visible = marks[n].h.visible = false;
    }, dispose: () => freeAll(kit) };
  }
}

// dash: { to, sec, crowd, stumble, meter, via: [pts], models, barks }
export class Dash extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine(), ind = g.w.indoor;
    this.controls = { move: true, act: 'Slip past' }; this.help = 'Slip past people instead of barging into them.';
    this.legs = [...(o.via || []), o.to ?? this.far(25)].map(p => this.spot(p)); this.leg = 0;
    this.speed = o.speed || (ind ? P.dashInMps : P.dashMps);
    let len = 0, from = { x: me.x, z: me.z }; const path = [from];
    for (const l of this.legs) { for (const p of g.w.path(from, l)) { len += dist2(from, p); from = p; path.push(p); } }
    this.len = Math.max(len, 1); this.R = new Route(path);
    this.sec = this.easier(o.sec || Math.ceil(len / this.speed * P.dashSlack + P.dashPadSec), 0.6); this.left = this.sec;
    this.bump = 0; this.slip = 0; this.cool = 0; this.mercy = 0; this.bumps = 0; this.cramp = 0; this.crampT = Math.min(this.r(5, 8), Math.max(1.2, len / this.speed * P.dashCrampFirst));
    const n = Math.round((o.crowd === false ? 0 : typeof o.crowd === 'number' ? o.crowd : clamp(Math.round(len / (ind ? 2.5 : 5)), 4, 16)) * Math.max(0.6, g.crowdK ?? 1));
    this.folk = [];
    for (let i = 0; i < n; i++) {
      const s = this.len * (0.12 + 0.8 * (i + this.rand() * 0.6) / n), q = this.R.at(s, this.r(-1.2, 1.2) * (ind ? 0.6 : 1.5));
      const at = g.w.free({ x: q.x, z: q.z, y: g.w.height(q.x, q.z), ry: this.r(0, 6.28) });
      const p = this.cast((o.models || EXTRAS)[i % (o.models || EXTRAS).length], at, { extra: true });
      this.folk.push({ p, home: at, ph: this.r(0, 6), amp: i % 2 ? (ind ? 0.8 : 2) : 0, nx: -q.fz, nz: q.fx, down: 0 });
    }
    g.mark([this.legs[0]]); me.gait = o.gait || 'run';
    this.follow({ yaw: Math.atan2((path[1]?.x ?? me.x) - me.x, (path[1]?.z ?? me.z - 1) - me.z), chase: 1.6, dist: ind ? 2.8 : 4.2 });
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, o = this.o; this.left -= dt; this.bump -= dt; this.cool -= dt; this.mercy -= dt; this.slip -= dt;
    if (o.stumble) { this.crampT -= dt; this.cramp -= dt; if (this.crampT <= 0) { this.crampT = this.r(6, 10); this.cramp = P.dashCrampSec; g.sfx('gasp'); g.shake(0.25); g.toast(o.stumbleText || 'Cramp!', 'bad'); this.bark(o.barks?.cramp); } g.grade({ warp: this.cramp > 0 ? 0.4 : 0, hurt: this.cramp > 0 ? 0.25 : 0 }, 5); }
    let mx = inp.mx || 0, mz = inp.mz || 0;
    if (this.cool <= 0 && this.pressed()) { this.slip = P.dashSlipSec; this.cool = P.dashSlipCoolSec; const l = Math.hypot(mx, mz); this.sx = l > 0.1 ? mx / l : me.b.fx; this.sz = l > 0.1 ? mz / l : me.b.fz; g.sfx('whoosh'); me.act('dodge', 0.35); }
    let sp = this.speed * (this.bump > 0 ? 0.35 : 1) * (this.cramp > 0 ? 0.55 : 1);
    if (this.cramp > 0) { const w = Math.sin(this.t * 5) * 0.5; [mx, mz] = [mx - mz * w, mz + mx * w]; }
    if (this.slip > 0) { mx = this.sx; mz = this.sz; sp = g.w.indoor ? 6 : P.dashSlipMps; }
    me.gait = this.cramp > 0 ? 'stagger' : o.gait || 'run';
    me.b.move(g.w, mx, mz, sp, dt);
    for (const f of this.folk) {
      const b = f.p.b; f.down -= dt;
      if (f.amp && f.down <= 0) { f.ph += dt * 0.8; b.toward(g.w, { x: f.home.x + f.nx * Math.sin(f.ph) * f.amp, z: f.home.z + f.nz * Math.sin(f.ph) * f.amp }, 1.3, dt); } else b.move(g.w, 0, 0, 2, dt);
      const d = dist2(b, me.b);
      if (d < 0.6 && this.slip <= 0) {
        const nx = (b.x - me.x) / (d || 1), nz = (b.z - me.z) / (d || 1); b.x += nx * (0.6 - d); b.z += nz * (0.6 - d); g.w.collide(b);
        if (this.mercy <= 0 && me.b.speed > 1.5) { this.bumps++; this.bump = P.dashBumpSec; this.mercy = P.mercySec; f.down = 1.5; f.p.act('stumble', 0.8); me.act('stumble', 0.5); g.sfx('bump'); g.shake(0.3); this.bark(o.barks?.bump || (isRef(o.barks) ? o.barks : null)); }
      } else if (d < 1.3 && this.slip > 0 && !f.passed) { f.passed = true; g.sfx('good', 0.4, 1.3); }
    }
    const to = this.legs[this.leg];
    g.timer(this.left);
    if (o.meter) g.meter('dash', o.meter, 1 - this.left / this.sec, { kind: this.left < this.sec * 0.3 ? 'bad' : 'warn' });
    g.intensity = 0.6 + 0.4 * (1 - this.left / this.sec);
    if (dist2(me, to) < (o.r || (g.w.indoor ? 1.3 : 2.4))) {
      if (++this.leg >= this.legs.length) return this.finish(clamp(0.4 + this.left / this.sec * 1.5 - this.bumps * 0.05, 0.3, 1), { left: this.left, bumps: this.bumps }, 0.1);
      g.sfx('good'); g.mark([this.legs[this.leg]]); this.call(o.onLeg, this.leg);
    }
    if (this.left <= 0) this.fail('Out of time');
  }
  auto() {
    const to = this.legs[this.leg], i = this.walk(to);
    const f = this.folk.find(f => dist2(f.p, this.me) < 2.2);
    if (f && this.cool <= 0) i.act = true;
    return i;
  }
}
