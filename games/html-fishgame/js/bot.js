// An autopilot for the player (tests, attract mode, capture) and the
// computer anglers who share the beach when nobody else is around.
import { T } from './tuning.js';
import { GUNS, costOf, SPECIES, ZONES, SP } from './content.js';
import { clamp, wrap, turn, rng, sat, lerp } from './util.js';
import * as I from './island.js';
import { blankInput } from './sim.js';
import { isFoe, isAwake, MOVES } from './foes.js';

export class Pilot {
  constructor(o = {}) { this.o = { skill: 0.8, shop: true, turn: 9, ...o }; this.inp = blankInput(); this.R = rng(o.seed || 3); this.t = 0; this.strafe = 1; this.strafeT = 0; this.click = 0; this.goal = null; }

  look(g, yaw, pitch, dt, k = 1) {
    const p = g.p, r = this.o.turn * k * dt;
    p.yaw = turn(p.yaw, yaw, Math.max(r * 0.3, Math.min(r, Math.abs(wrap(yaw - p.yaw)) * 12 * dt + 0.002)));
    p.pitch += clamp((pitch - p.pitch) * Math.min(1, 12 * dt * k), -r, r);
    return Math.abs(wrap(yaw - p.yaw));
  }
  lookAt(g, x, y, z, dt, k) { const p = g.p, d = Math.hypot(x - p.x, z - p.z); return this.look(g, Math.atan2(x - p.x, z - p.z), Math.atan2(y - g.eye, d), dt, k); }
  walkTo(g, x, z, inp) {
    const p = g.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.6) return d;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ux = dx / d, uz = dz / d;
    inp.mz = ux * s + uz * c; inp.mx = -ux * c + uz * s;
    // unstick
    const moved = this.lx === undefined ? 1 : Math.hypot(p.x - this.lx, p.z - this.lz);
    this.stuck = moved < 0.01 ? (this.stuck || 0) + 1 : 0;
    if (this.stuck > 20) { this.side = 40; this.stuck = 0; this.sideDir = this.R.sign(); }
    if (this.side > 0) { this.side--; const m = inp.mx; inp.mx = inp.mz * this.sideDir; inp.mz = -m * this.sideDir; }
    this.lx = p.x; this.lz = p.z;
    return d;
  }

  // What a sensible player buys next.
  shopping(g) {
    const out = [];
    const nextGun = GUNS.findIndex((q, i) => !g.owns(i));
    for (const id of ['cast', 'pole', 'bait']) { const c = costOf(id, g.lv(id)); if (c !== null) out.push({ k: 'up', id, c, w: id === 'bait' ? 1.3 : g.lv(id) > g.lv('cast') ? 3 : 0.7 }); }
    if (nextGun > 0) out.push({ k: 'gun', id: nextGun, c: GUNS[nextGun].cost, w: 0.5 });
    for (const id of ['damage', 'health', 'reel']) { const c = costOf(id, g.lv(id)); if (c !== null) out.push({ k: 'up', id, c, w: id === 'reel' ? 1.8 : 1.2 }); }
    if (!g.save.o) for (let n = 1; n <= 6; n++) { const L = g.lureInfo(n); if (!L.lock && !L.beaten && !(n === 6 && g.save.b)) out.push({ k: 'lure', id: n, c: L.cost, w: 0.3 }); }
    return out.sort((a, b) => a.c * a.w - b.c * b.w);
  }
  buyAll(g) {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const it = this.shopping(g)[0];
      if (!it || it.c > g.save.c) break;
      const r = it.k === 'up' ? g.buy(it.id) : it.k === 'gun' ? g.buyGun(it.id) : g.buyLure(it.id);
      if (r !== 'ok') break; n++;
    }
    g.equip(g.bestGun);
    return n;
  }

  drive(g, dt) {
    const inp = this.inp, p = g.p, L = g.line;
    this.t += dt; this.click -= dt;
    const wasFire = inp.fire;
    inp.mx = inp.mz = 0; inp.fire = false; inp.aim = false; inp.jump = false;
    if (p.down) { if (p.downT > 1.2 && !this.o.wait) g.press('jump'); return inp; }

    // ---- fight
    let tgt = null, bd = 1e9;
    for (const f of g.hittable()) {
      const d = Math.hypot(f.x - p.x, f.z - p.z) * (f.owner === g.me || f.raid ? 0.6 : 1.3);
      if (d < bd && d < (this.o.help === false && f.owner !== g.me && !f.raid ? 0 : 45)) { bd = d; tgt = f; }
    }
    if (tgt && !(L.st === 'reel' && tgt.owner !== g.me)) {
      if (p.held !== 'gun') g.press('gun', g.bestGun);
      if (p.frenzy >= T.frenzyMax && p.frenzyT <= 0 && (tgt.big || g.foes().length > 1)) g.press('frenzy');
      const d = Math.hypot(tgt.x - p.x, tgt.z - p.z);
      const wob = (1 - this.o.skill) * 0.6;
      const ay = tgt.y + (this.o.skill > 0.7 ? lerp(tgt.h * 0.55, tgt.headY, 0.6) : tgt.h * 0.5);
      const err = this.lookAt(g, tgt.x + Math.sin(this.t * 3) * wob, ay, tgt.z + Math.cos(this.t * 2.3) * wob, dt, 1.2);
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = this.R.range(0.8, 1.8); this.strafe = -this.strafe; }
      const want = 7 + tgt.r * 2;
      inp.mz = d < want - 2 ? -1 : d > want + 5 ? 1 : 0; inp.mx = this.strafe * (tgt.guard ? 1 : 0.7);
      // don't back into the sea
      const [wx, wz] = g.wishDir(inp);
      if (I.ground(p.x + wx * 1.5, p.z + wz * 1.5) < 0.1 || I.blocked(p.x + wx, p.z + wz, 0.5)) { this.strafe = -this.strafe; this.strafeT = 1; inp.mz = -inp.mz * 0.5 + 0.5; inp.mx = this.strafe; }
      if (this.o.still) { inp.mx = inp.mz = 0; }
      if (!this.o.noDodge) for (const f of g.hittable()) {
        const m = MOVES[f.move]; if (!m || (f.st !== 'wind' && f.st !== 'act')) continue;
        const fd = Math.hypot(f.x - p.x, f.z - p.z), u = f.t / (f.wind || 1);
        if (f.st === 'wind' && u > 0.72 && this.R() < this.o.skill) {
          if ((m.shape === 'arc' && fd < 5) || m.shape === 'lane') { inp.mx = this.strafe; inp.mz = 0; g.inp = inp; g.press('dash'); }
        }
        if ((m.shape === 'ring' && fd < m.rad * (f.mk || 1) + 1.5) || (m.shape === 'target' && Math.hypot(f.tx - p.x, f.tz - p.z) < m.rad * (f.mk || 1) + 1)) { inp.mz = -1; if (u > 0.6 && f.st === 'wind') { g.inp = inp; g.press('dash'); } }
        if (f.marks && f.marks.some(q => !q.done && Math.hypot(q.x - p.x, q.z - p.z) < q.r + 0.5)) { inp.mx = 1; inp.mz = -0.5; }
      }
      for (const w of g.waves) { const wd = Math.hypot(w.x - p.x, w.z - p.z) - w.r; if (wd > 0 && wd < 2.2 && p.ground) g.press('jump'); if (wd < 3 && wd > -2) inp.jump = true; }
      const gun = g.gun;
      if (err < 0.12 + tgt.r / Math.max(d, 1) && !this.o.hold) {
        if (gun.auto) inp.fire = true;
        else if (!wasFire && this.click <= 0) { inp.fire = true; this.click = 0.16 + (1 - this.o.skill) * 0.3; }
      }
      if (g.needRelease) inp.fire = false;
      return inp;
    }

    // ---- pending catch: watch it
    const pend = g.fish.find(f => f.owner === g.me && (f.st === 'fly' || f.st === 'flop' || f.st === 'twitch'));
    if (pend) { this.lookAt(g, pend.x, pend.y + 0.5, pend.z, dt, 0.8); return inp; }

    // ---- recover purse, help friends
    const purse = g.drops.find(d => d.kind === 'purse');
    if (purse && L.st === 'idle') { this.lookAt(g, purse.x, purse.y, purse.z, dt); this.walkTo(g, purse.x, purse.z, inp); return inp; }
    for (const a of g.allies.values()) if (a.down && a.human && L.st === 'idle') { this.lookAt(g, a.x, a.y + 0.5, a.z, dt); if (this.walkTo(g, a.x, a.z, inp) < 1.5) inp.mx = inp.mz = 0; return inp; }

    // ---- shop
    if (this.o.shop && L.st === 'idle') {
      const it = this.shopping(g)[0];
      if (this.goingShop || (it && it.c <= g.save.c)) {
        if (this.o.remoteShop) { this.buyAll(g); return inp; }
        this.goingShop = true;
        const [cx, cz] = I.shopPt(0, 3.6);
        this.lookAt(g, I.KEEPER_AT[0], 2.8, I.KEEPER_AT[1], dt, 0.7);
        // route around the shack
        const d = this.walkTo(g, cx, cz, inp);
        this.shopT = (this.shopT || 0) + dt;
        if (d < 1.5 || this.shopT > 15) { if (this.o.openShop && d < 1.5) { if (!this.opened) { this.opened = true; g.press('use'); } } else { this.buyAll(g); this.goingShop = false; } this.shopT = 0; }
        return inp;
      }
    }
    this.opened = false;

    if (p.held !== 'rod') { if (p.ammo[p.gun] < g.gun.mag * 0.5 && !this.o.quickSwap) { g.reload(); if (p.reloadT > 0) return inp; } g.press('rod'); return inp; }

    // ---- fish
    const home = this.o.home || this.home || (this.home = { x: I.SPAWN.x, z: I.SPAWN.z });
    if (L.st === 'idle') {
      let yaw = this.o.yaw ?? I.angOf(home.x, home.z) * 0.8;
      const d = Math.hypot(home.x - p.x, home.z - p.z);
      if (d > 2.5 && !this.o.anywhere) {
        this.goT = (this.goT || 0) + dt;
        this.look(g, Math.atan2(home.x - p.x, home.z - p.z), -0.05, dt, 0.7); this.walkTo(g, home.x, home.z, inp);
        if (this.goT < 12) return inp;
        yaw = I.angOf(p.x, p.z);
      } else this.goT = 0;
      if (this.goT >= 12) yaw = I.angOf(p.x, p.z);
      const err = this.look(g, yaw, this.o.pitch ?? 0.02, dt, 0.8);
      if (err < 0.05 && !wasFire && p.swapT <= 0) {
        if (!g.preview(g.st.castM).ok) { this.home = { ...I.SPOTS[2] }; this.goT = 0; const [x, z] = I.polar(I.angOf(p.x, p.z), -3); this.walkTo(g, x, z, inp); this.look(g, I.angOf(p.x, p.z), 0, dt); if (g.preview(g.st.castM, I.angOf(p.x, p.z)).ok && Math.abs(wrap(p.yaw - I.angOf(p.x, p.z))) < 0.05) inp.fire = true; return inp; }
        inp.fire = true;
      }
      return inp;
    }
    if (L.st === 'charge') { inp.fire = L.charge < (this.o.charge ?? 1); return inp; }
    if (L.st === 'fly' || L.st === 'wait' || L.st === 'bite' || L.st === 'reel') {
      const tx = L.st === 'fly' ? L.tx : L.x, tz = L.st === 'fly' ? L.tz : L.z;
      this.lookAt(g, tx, 0.5 + Math.hypot(tx - p.x, tz - p.z) * 0.04, tz, dt, 0.5);
    }
    if (L.st === 'bite' && L.t > (this.o.react ?? 0.18) && !wasFire) inp.fire = true;
    if (L.st === 'reel') {
      if (L.ten > 0.72) this.rest = true; else if (L.ten < 0.3) this.rest = false;
      inp.fire = !this.rest && !(L.mode === 'surge' && L.ten > 0.45);
      if (L.mode !== 'calm') inp.mx = -L.side;
    }
    return inp;
  }
}

// ---------------------------------------------------------------- computer anglers
export const NPCS = [
  { name: 'Barnacle Bill', look: 1, gun: 1 }, { name: 'Coral Kate', look: 2, gun: 2 }, { name: 'Dune Dave', look: 3, gun: 0 },
  { name: 'Marina', look: 4, gun: 3 }, { name: 'Skip', look: 5, gun: 1 },
];

export class Angler {
  constructor(g, i, o = {}) {
    const n = NPCS[i % NPCS.length];
    this.g = g; this.i = i; this.id = 'npc' + i; this.name = n.name; this.look = n.look; this.gun = o.gun ?? n.gun;
    this.R = rng(100 + i * 17 + (o.seed || 0));
    this.spot = o.spot || I.SPOTS[i % I.SPOTS.length];
    this.x = this.spot.x; this.z = this.spot.z; this.y = I.ground(this.x, this.z); this.yaw = this.spot.a; this.pitch = 0;
    this.hp = this.maxHp = 100; this.down = false; this.fights = true; this.npc = true;
    this.pose = 'idle'; this.st = 'idle'; this.t = -this.R.range(0, 3) - (o.delay || 0); this.bx = 0; this.bz = 0; this.cool = 0; this.moving = 0;
    this.passive = !!o.passive; this.vx = this.vz = 0; this.reviveT = 0; this.lineOn = false; this.catches = 0;
    g.allies.set(this.id, this);
  }
  remove() { this.g.allies.delete(this.id); for (const f of this.g.fish) if (f.owner === this.id) f.gone = true; }
  hurt(dmg) {
    if (this.down || this.god) return;
    this.hp -= Math.min(30, dmg * (100 / (100 + this.g.tier * 40)) * 1.2 + 4);
    if (this.hp <= 0) { this.hp = 0; this.down = true; this.downT = 0; this.reviveT = 0; this.set('down'); this.g.ev('allyDown', { a: this }); }
  }
  set(st) { this.st = st; this.t = 0; }
  moveTo(x, z, sp, dt) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.3) { this.moving = 0; return true; }
    const s = Math.min(d, sp * dt), o = { x: this.x + (dx / d) * s, z: this.z + (dz / d) * s };
    I.collide(o, 0.4);
    if (I.ground(o.x, o.z) > -0.5) { this.x = o.x; this.z = o.z; }
    this.moving = 1; this.face = Math.atan2(dx, dz);
    return false;
  }
  step(dt) {
    const g = this.g, R = this.R, p = g.p;
    this.t += dt; this.moving = 0; this.cool -= dt; this.firing = false;
    this.y = I.ground(this.x, this.z);
    if (this.down) {
      this.pose = 'down'; this.lineOn = false; this.downT += dt;
      if (!p.down && Math.hypot(p.x - this.x, p.z - this.z) < T.reviveRangeM) { this.reviveT += dt / T.reviveS; if (this.reviveT >= 1) { this.up(); g.stats.revives++; const v = g.earn(ZONES[g.tier].value, 'revive'); g.ev('helpedUp', { a: this, value: v }); } }
      else if (this.downT > 12) this.up();
      return;
    }
    this.hp = Math.min(this.maxHp, this.hp + dt * 2);
    // go and pick the player up
    if (p.down && !this.passive && Math.hypot(p.x - this.x, p.z - this.z) < 45) {
      this.lineOn = false; this.pose = 'run'; if (this.st !== 'seek') this.set('seek');
      if (this.moveTo(p.x + 1, p.z + 0.5, 8, dt) || Math.hypot(p.x - this.x, p.z - this.z) < 1.8) { this.pose = 'help'; this.moving = 0; }
      else this.yaw = turn(this.yaw, this.face, 8 * dt);
      return;
    }
    // fight own fish, or lend a hand with the player's
    let tgt = null, bd = 1e9;
    if (!this.passive || this.hunter) for (const f of g.hittable()) {
      if (f.remote) continue;
      const d = Math.hypot(f.x - this.x, f.z - this.z);
      const mine = f.owner === this.id;
      if (!mine && (d > (this.leash || 26) || f.c?.gentle)) continue;
      const s = d * (mine ? 0.4 : 1);
      if (s < bd) { bd = s; tgt = f; }
    }
    if (tgt) {
      this.lineOn = false; if (this.st !== 'fight') { this.set('fight'); this.burst = 0; }
      const dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz) || 1;
      this.yaw = turn(this.yaw, Math.atan2(dx, dz), 10 * dt); this.pitch = Math.atan2(tgt.y + tgt.h * 0.5 - this.y - 1.4, d);
      this.pose = 'shoot';
      const side = Math.sin(this.t * 0.9 + this.i) > 0 ? 1 : -1, push = d < 5 + tgt.r ? -1 : d > 13 ? 1 : 0;
      if (!this.still) this.moveTo(this.x + (dx / d) * push * 2 + (-dz / d) * side, this.z + (dz / d) * push * 2 + (dx / d) * side, 3.2, dt);
      const gun = GUNS[this.gun];
      this.burst -= dt;
      if (tgt.st !== 'rise' && this.t > 0.5 && (this.burst % 1.6) > -1.0) {
        this.firing = true;
        if (this.cool <= 0) {
          this.cool = Math.max(1 / gun.rps, 0.09) * (gun.auto ? 1 : 1.8);
          const hx = tgt.x + R.range(-0.3, 0.3), hy = tgt.y + tgt.h * R.range(0.4, 0.8), hz = tgt.z + R.range(-0.3, 0.3);
          g.ev('allyShot', { a: this, x: hx, y: hy, z: hz, gun: this.gun });
          // own fish die in ~6 s; help on the player's fish is modest
          const secs = tgt.owner === this.id ? 6 : tgt.big ? 90 : 14;
          const dmg = tgt.raid ? g.power * this.cool * 0.6 : (tgt.maxHp / secs) * this.cool * 1.5 * (this.dmgK || 1);
          if (R() < 0.8) g.damage(tgt, dmg, { by: this.id, x: hx, y: hy, z: hz, dx: dx / d, dz: dz / d });
        }
      }
      return;
    }
    if (this.st === 'fight' || this.st === 'seek') this.set('return');
    this.pitch *= 0.9;
    switch (this.st) {
      case 'return':
        this.pose = 'run';
        if (this.moveTo(this.spot.x, this.spot.z, 4.5, dt) || this.t > 10) this.set('idle'); else this.yaw = turn(this.yaw, this.face, 8 * dt);
        break;
      case 'idle':
        this.pose = 'idle'; this.lineOn = false; this.yaw = turn(this.yaw, this.spot.a, 4 * dt);
        if (this.t > 1.5) { this.set('cast'); const a = this.spot.a + R.range(-0.25, 0.25), d = R.range(12, 24); this.bx = this.x + Math.sin(a) * d; this.bz = this.z + Math.cos(a) * d; this.wait = R.range(3, 8); }
        break;
      case 'cast': this.pose = 'cast'; this.lineOn = this.t > 0.35; if (this.t > 1.1) this.set('wait'); break;
      case 'wait': this.pose = 'fish'; this.lineOn = true; if (this.t > this.wait) { this.set('reel'); this.rx = this.bx; this.rz = this.bz; this.reelT = R.range(3, 5); } break;
      case 'reel': {
        this.pose = 'reel'; const u = sat(this.t / this.reelT) * 0.75;
        this.bx = lerp(this.rx, this.x, u) + Math.sin(this.t * 3) * 0.8; this.bz = lerp(this.rz, this.z, u);
        if (this.t > this.reelT) {
          this.lineOn = false; this.set('watch'); this.catches++;
          const zone = clamp(g.tier + (this.i % 2 ? 0 : -1) + (this.zoneAdd || 0), 0, 4);
          const pool = SPECIES.filter(s => s.zone === zone && s.rar < 2 && s.style !== 'swarm');
          const sp = this.next ? SP[this.next] : R.pick(pool); this.next = null;
          const near = Math.hypot(p.x - this.x, p.z - this.z);
          const busy = g.fish.some(f => f.owner !== g.me && isAwake(f));
          const hostile = this.forceHostile ?? (!this.passive && !busy && g.taught >= 2 && near < 40 && R() < 0.4);
          const c = g.makeCatch({ id: sp.id, hostile, golden: false }, zone);
          const a = this.spot.a + (this.i % 2 ? 1.3 : -1.3) + R.range(-0.4, 0.4);
          const [lx, lz] = I.freeSpot(this.x + Math.sin(a) * 5 - Math.sin(this.spot.a) * 2, this.z + Math.cos(a) * 5 - Math.cos(this.spot.a) * 2, 0.8);
          this.fish = g.addFish(c, this.bx, this.bz, lx, lz, { owner: this.id });
          g.ev('allyYank', { a: this, f: this.fish, x: this.bx, z: this.bz });
          if (!g.live && !hostile && R() < 0.5) g.feedTide(1);
        }
        break;
      }
      case 'watch':
        this.pose = this.t < 0.4 ? 'yank' : 'idle';
        if (this.fish) this.yaw = turn(this.yaw, Math.atan2(this.fish.x - this.x, this.fish.z - this.z), 6 * dt);
        if (this.fish?.st === 'settle') this.pose = 'cheer';
        if (this.t > 3.2) this.set('idle');
        break;
    }
  }
  up() { this.down = false; this.hp = this.maxHp; this.reviveT = 0; this.set('return'); for (const f of this.g.fish) if (f.owner === this.id && isFoe(f) && f.age > 12) { f.st = 'flee'; f.t = 0; } }
}
