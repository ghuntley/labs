// Autopilot for attract mode, tests and capture; and the echo that keeps a lone princess company.
import { T } from './tuning.js';
import { world, W, flowField, walkable, pathClear, nearestFloor, moveBody, lineClear, solidAt } from './world.js';
import { ATK, inside, shotAt, shotCount, hits } from './attacks.js';
import { noInput } from './game.js';

const o = {};
// Is standing at x,z dangerous within the next `ahead` seconds?
export function danger(R, x, z, ahead = 0.35, cut = null) {
  for (const att of R.atks) {
    const d = ATK[att.k], s = att.t0 + d.wind;
    if (Math.abs(att.x - x) > 45 || Math.abs(att.z - z) > 45) continue;
    if (d.shape === 'shots') {
      for (let i = 0, n = shotCount(d); i < n; i++) {
        if (cut?.has(att.id * 100 + i)) continue;
        for (let k = 0; k <= 2; k++) if (shotAt(att, i, R.t + (ahead * k) / 2, o) && Math.abs(o.x - x) < 1.1 && Math.abs(o.z - z) < 1.1) return att;
      }
      continue;
    }
    if (R.t > s + d.act || s - R.t > ahead + (d.shape === 'safe' ? 3 : 0.25)) continue;
    if (d.shape === 'wave' || d.shape === 'sweep') {
      for (let k = 0; k <= 3; k++) { const t = R.t + (ahead * k) / 3; if (t >= s && t <= s + d.act && inside(att, x, z, 0.6, t)) return att; }
    } else if (inside(att, x, z, 0.7)) return att;
  }
  return null;
}

export class Pilot {
  constructor({ skill = 1 } = {}) { this.skill = skill; this.field = null; this.cd = 0; this.stuck = 0; this.side = 1; this.last = { x: 0, z: 0 }; this.wander = 0; }

  route(g, tx, tz) {
    const p = g.p, key = `${Math.round(tx)},${Math.round(tz)},${g.open.join('')}`;
    if (!this.field || this.key !== key) {
      const n = nearestFloor(tx, tz, g.open, 8) || { x: tx, z: tz };
      this.field = flowField(n.x, n.z, g.open, 400, 3); this.key = key; this.tgt = n;
    }
    const f = this.field;
    let i = Math.floor(p.x), j = Math.floor(p.z);
    if (!isFinite(f[j * W + i])) {
      // step to the best neighbour
      let best = Infinity, bi = i, bj = j;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const v = f[(j + b) * W + i + a]; if (v < best) { best = v; bi = i + a; bj = j + b; } }
      if (!isFinite(best)) return null;
      return { x: bi + 0.5, z: bj + 0.5, jump: !walkable(bi + 0.5, bj + 0.5, g.open) };
    }
    // look several cells down the gradient
    let px = i, pz = j, out = null;
    for (let s = 0; s < 6; s++) {
      let best = f[pz * W + px], bi = 0, bj = 0, jump = false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const v = f[(pz + b) * W + px + a];
        if (v < best && (!(a && b) || (!solidAt(px + a, pz, g.open) && !solidAt(px, pz + b, g.open)))) { best = v; bi = a; bj = b; }
      }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (solidAt(px + a, pz + b, g.open) !== 1) continue;
        for (let k = 2; k <= 4; k++) {
          const c = solidAt(px + a * k, pz + b * k, g.open);
          if (c === 1) continue;
          if (c === 0 && f[(pz + b * k) * W + px + a * k] < best) { best = f[(pz + b * k) * W + px + a * k]; bi = a * k; bj = b * k; jump = true; }
          break;
        }
      }
      if (!bi && !bj) break;
      if (jump) {
        if (s === 0) {
          // line up with the cell centre, then leap
          const cx = px + 0.5, cz = pz + 0.5, lat = bi ? p.z - cz : p.x - cx;
          if (Math.abs(lat) > 0.3) return { x: cx, z: cz };
          return { x: px + bi + 0.5, z: pz + bj + 0.5, jump: true };
        }
        break;
      }
      px += bi; pz += bj;
      if (s > 0 && !pathClear(p.x, p.z, px + 0.5, pz + 0.5, g.open, 0.36)) break;
      out = { x: px + 0.5, z: pz + 0.5 };
    }
    return out || { x: this.tgt.x, z: this.tgt.z };
  }

  input(g, dt) {
    const inp = noInput(), p = g.p, R = g.R;
    inp.aimAssist = false;
    this.cd -= dt;
    if (p.st === 'dead' || p.st === 'down' || p.st === 'fall' || g.over) return inp;
    if (p.st === 'dash') { inp.mx = Math.cos(p.dashDir) * (p.crossing ? 0 : 1); inp.mz = Math.sin(p.dashDir) * (p.crossing ? 0 : 1); return inp; }
    const go = (x, z, k = 1) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > 0.05) { inp.mx = (dx / d) * k; inp.mz = (dz / d) * k; } return d; };

    // revive friends
    for (const a of g.allies.values()) if (a.down && !a.bot && Math.hypot(a.x - p.x, a.z - p.z) < 25) { if (go(a.x, a.z) < 1.2) inp.mx = inp.mz = 0; return inp; }

    let tgt = null, td = 1e9;
    const enc = g.activeEnc;
    for (const f of R.foes) {
      if (f.kind === 'dummy' || f.hp <= 0) continue;
      if (enc ? f.enc !== enc.e.id : !(f.awake ?? true) || f.enc >= 0) continue;
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (!enc && (d > 11 || !lineClear(p.x, p.z, f.x, f.z, g.open))) continue;
      const s = d + (f.kind === 'pylon' ? -6 : 0) + (f.st === 'under' ? 50 : 0);
      if (s < td) { td = s; tgt = f; }
    }

    // evade
    const refuge = this.skill > 0 && R.atks.find(a => ATK[a.k].shape === 'safe' && R.t < a.t0 + ATK[a.k].wind + ATK[a.k].act);
    if (refuge) {
      const d = Math.hypot(refuge.x - p.x, refuge.z - p.z);
      if (d > ATK[refuge.k].r * 0.5) { go(refuge.x, refuge.z); if (d > 8 && p.dash >= 1) inp.press.dash = true; return inp; }
      if (tgt) { inp.aim = Math.atan2(tgt.z - p.z, tgt.x - p.x); if (Math.hypot(tgt.x - p.x, tgt.z - p.z) - tgt.def.r < 1.5) { if (g.canAct('slash')) inp.press.slash = true; } else if (g.hasGun && p.ammo >= T.guns[p.gun].cost && p.gunCd <= 0) inp.press.shoot = true; }
      return inp;
    }
    const threat = this.skill > 0 && danger(R, p.x, p.z, 0.3, g.cut);
    if (threat && p.st !== 'dash') {
      const d = ATK[threat.k], s = threat.t0 + d.wind - R.t;
      let best = null, bs = 1e9;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        for (const r of [2.5, 5]) {
          const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (!walkable(x, z, g.open) || !pathClear(p.x, p.z, x, z, g.open, 0.3) || danger(R, x, z, 0.5, g.cut)) continue;
          const sc = r + (tgt ? Math.hypot(tgt.x - x, tgt.z - z) * 0.3 : 0);
          if (sc < bs) { bs = sc; best = { x, z, r }; }
        }
      }
      const urgent = s < 0.22;
      if (d.shape === 'wave' || d.shape === 'sweep') {
        if (s < 0.3 && p.dash >= 1) {
          const a = d.shape === 'wave' ? Math.atan2(threat.z - p.z, threat.x - p.x) : Math.atan2(p.z - threat.z, p.x - threat.x) - (threat.p < 0 ? -1 : 1) * Math.PI / 2;
          inp.mx = Math.cos(a); inp.mz = Math.sin(a);
          if (urgent || d.shape === 'sweep' || hits(threat, p.x, p.z, 1.5, R.t, R.t + 0.12)) { if (this.safeDash(g, inp)) { inp.press.dash = true; return inp; } }
        }
      } else if (best) {
        go(best.x, best.z);
        if ((urgent || best.r > 3 && s < 0.4) && p.dash >= 1 && this.safeDash(g, inp)) inp.press.dash = true;
        if (s < 0.6 || d.shape === 'shots') return inp;
      } else if (urgent && p.dash >= 1) { inp.press.dash = true; return inp; }
    }

    if (p.hp <= 2 && p.kits > 0 && p.st === 'move' && (!tgt || Math.hypot(tgt.x - p.x, tgt.z - p.z) > 5 || p.hp <= 1)) { inp.press.heal = true; return inp; }
    if (p.st === 'heal') return inp;

    if (tgt) {
      const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz), edge = d - tgt.def.r;
      inp.aim = Math.atan2(dz, dx);
      if (R.chorus >= T.chorusMax && d < 8) inp.press.burst = true;
      if (!g.targetable(tgt)) { if (d > 6) go(tgt.x, tgt.z); return inp; }
      const shielded = tgt.guard && tgt.st !== 'recover' && tgt.st !== 'stun';
      if (shielded) {
        // circle behind
        const bx = tgt.x - Math.cos(tgt.a) * 2, bz = tgt.z - Math.sin(tgt.a) * 2;
        const front = Math.cos(inp.aim + Math.PI - tgt.a) > 0.2;
        if (front) {
          go(bx - Math.sin(tgt.a) * this.side * 1.5, bz + Math.cos(tgt.a) * this.side * 1.5);
          if (d < 3.5 && p.dash >= 1.5 && this.cd <= 0) { go(bx, bz); if (this.safeDash(g, inp)) { inp.press.dash = true; this.cd = 0.6; } }
          if (!walkable(bx, bz, g.open) && g.hasGun && p.ammo >= 2) inp.press.shoot = true;
          if ((this.shieldT = (this.shieldT || 0) + dt) < 4) return inp;
        }
      } else this.shieldT = 0;
      if (tgt.kind === 'buoy' && g.hasGun && p.ammo >= T.guns[p.gun].cost && edge > 2) { inp.press.shoot = true; if (edge < 5) go(p.x - dx, p.z - dz); return inp; }
      if (edge > 1.5) {
        if (pathClear(p.x, p.z, tgt.x, tgt.z, g.open, 0.3) || tgt.def.fly) { if (!inp.mx && !inp.mz) go(tgt.x, tgt.z); }
        else { const r = this.route(g, tgt.x, tgt.z); if (r) go(r.x, r.z); else go(tgt.x, tgt.z); }
        if (g.hasGun && edge > 4 && edge < T.guns[p.gun].rangeM - 1 && p.ammo >= T.guns[p.gun].cost + (tgt.def.boss !== undefined ? 0 : 2) && this.cd <= 0 && p.gunCd <= 0) { inp.press.shoot = true; this.cd = 0.35; }
        else if (edge > 5 && edge < 9 && p.dash >= 2.5 && this.cd <= 0 && this.safeDash(g, inp)) { inp.press.dash = true; this.cd = 0.8; }
      } else {
        if (tgt.def.boss !== undefined && tgt.st !== 'stagger' && (p.combo === 0 && p.st === 'move') && g.hasGun && p.ammo >= 4 && this.cd <= 0) { inp.press.shoot = true; this.cd = 0.5; }
        else if (this.cd <= -0.05 || p.st === 'move') { if (g.canAct('slash')) inp.press.slash = true; }
        if (inp.mx === 0 && edge < 0.3) { inp.mx = -dx / d * 0.3; inp.mz = -dz / d * 0.3; }
      }
      return inp;
    }
    if (enc) { if (Math.hypot(enc.e.cx - p.x, enc.e.cz - p.z) > 6) go(enc.e.cx + 5 * (enc.e.id === 7), enc.e.cz); return inp; }

    // pick up nearby drops
    const drop = g.drops.find(d => Math.hypot(d.x - p.x, d.z - p.z) < 8 && (d.kind !== 'kit' || p.kits < g.maxKits));
    let goal = this.goal || drop || g.goal();
    if (!goal) return inp;
    if (goal.what === 'switch') {
      const stand = { x: 157, z: 176.5 };
      if (Math.hypot(stand.x - p.x, stand.z - p.z) < 1.5 || (p.z < 182 && lineClear(p.x, p.z, goal.x, goal.z, g.open) && Math.hypot(goal.x - p.x, goal.z - p.z) < 16)) {
        inp.aim = Math.atan2(goal.z - p.z, goal.x - p.x);
        if (p.ammo < 1) { const c = world.crystals[1]; if (go(c.x, c.z) < 2) { inp.aim = Math.atan2(c.z - p.z, c.x - p.x); inp.press.slash = true; } return inp; }
        if (p.gunCd <= 0) inp.press.shoot = true;
        return inp;
      }
      goal = stand;
    }
    if (this.quick && Math.hypot(goal.x - p.x, goal.z - p.z) > 40) {
      const b = g.R.prog.bosses, pad = world.pads[!(b & 1) ? 2 : !(b & 2) ? 4 : 6];
      if (Math.hypot(pad.x - p.x, pad.z - p.z) > 30 && (this.wait = (this.wait || 0) + dt) > 1.5) { this.wait = 0; g.travel(pad.id); return inp; }
      if (Math.hypot(pad.x - p.x, pad.z - p.z) > 30) return inp;
    }
    if (goal.what === 'home') { const id = 0; if (g.R.prog.pads & 1 && this.useTravel !== false && Math.hypot(goal.x - p.x, goal.z - p.z) > 30) { g.travel(id); return inp; } }
    const r = this.route(g, goal.x, goal.z);
    if (!r) { go(goal.x, goal.z); return inp; }
    go(r.x, r.z);
    if (r.jump) { if (Math.abs(inp.mx) > Math.abs(inp.mz)) { inp.mx = Math.sign(inp.mx); inp.mz = 0; } else { inp.mz = Math.sign(inp.mz); inp.mx = 0; } if (p.dash >= 1) inp.press.dash = true; else inp.mx = inp.mz = 0; }
    else if (this.zoom && p.dash >= 2 && Math.hypot(goal.x - p.x, goal.z - p.z) > 14 && pathClear(p.x, p.z, p.x + inp.mx * 6, p.z + inp.mz * 6, g.open, 0.4)) inp.press.dash = true;
    // unstick
    this.stuck += dt;
    if (this.stuck > 1.5) {
      if (Math.hypot(p.x - this.last.x, p.z - this.last.z) < 0.5) { this.wander = 0.4; this.wa = g.rand() * 6.28; this.field = null; }
      this.stuck = 0; this.last = { x: p.x, z: p.z };
    }
    if (this.wander > 0) { this.wander -= dt; inp.mx = Math.cos(this.wa); inp.mz = Math.sin(this.wa); }
    return inp;
  }
  safeDash(g, inp) {
    const p = g.p, m = Math.hypot(inp.mx, inp.mz);
    if (m < 0.1) return false;
    if (g.activeEnc) return true;
    return pathClear(p.x, p.z, p.x + (inp.mx / m) * T.dashM, p.z + (inp.mz / m) * T.dashM, g.open, 0.3);
  }
}

// A faint sister signal that fights beside a lone player in local simulation.
export class Echo {
  constructor(g, name = 'FB-04', { id = 99, look = 1, solid = false, power = 1 } = {}) {
    this.g = g; this.id = id; this.power = power;
    const p = g.p;
    this.b = { id, name, bot: true, solid, x: p.x - 1.5, z: p.z + 1, a: p.a, vx: 0, vz: 0, st: 'move', stT: 0, hp: 5, maxHp: 5, down: false, look, act: 0, actN: 0 };
    const n = nearestFloor(this.b.x, this.b.z, g.open, 4); if (n) Object.assign(this.b, n);
    this.cd = 1; this.combo = 0; this.pilot = new Pilot(); this.healT = 0;
    this.attach();
  }
  attach() {
    const g = this.g;
    this.rp = g.realm.addPlayer(this.id, this.b.x, this.b.z, true);
    g.allies.set(this.id, this.b);
    (g.bots ||= new Set()).add(this);
    g.botStep = dt => { for (const e of g.bots) e.step(dt); };
    this.realm = g.realm;
  }
  detach() { this.g.realm.removePlayer(this.id); this.g.allies.delete(this.id); this.g.bots.delete(this); if (!this.g.bots.size) this.g.botStep = null; }
  act(st, n = 0) { this.b.st = st; this.b.stT = 0; this.b.act = n; this.b.actN++; }
  step(dt) {
    const g = this.g, b = this.b, p = g.p, R = g.realm;
    if (this.realm !== R) this.attach();
    b.stT += dt; this.cd -= dt;
    const dp = Math.hypot(p.x - b.x, p.z - b.z);
    if (dp > 28 || (!walkable(b.x, b.z, g.open))) {
      if (p.st !== 'dash' && p.st !== 'fall') { const n = nearestFloor(p.x - 1.2, p.z + 0.8, g.open, 5); if (n) { b.x = n.x; b.z = n.z; g.ev('echoIn', { x: b.x, z: b.z }); } }
    }
    if (b.down) {
      this.rp.alive = false;
      b.downT -= dt;
      if (dp < T.reviveRadiusM && p.st !== 'down' && p.st !== 'dead') b.rev = (b.rev || 0) + dt; else b.rev = Math.max(0, (b.rev || 0) - dt);
      if (b.rev > T.reviveS) { b.down = false; b.hp = 4; b.rev = 0; g.stats.revives++; g.addScore(300, b.x, b.z); g.ev('echoUp', { x: b.x, z: b.z }); this.act('move'); }
      else if (b.downT <= 0 || !g.activeEnc && b.stT > 4) { b.down = false; b.hp = 4; b.rev = 0; this.act('move'); }
      return;
    }
    this.rp.alive = true; this.rp.x = b.x; this.rp.z = b.z;
    b.inv = (b.inv || 0) - dt;
    if (!g.activeEnc) { this.healT += dt; if (this.healT > 3) { this.healT = 0; b.hp = Math.min(5, b.hp + 1); } }
    // take the odd hit so there is someone to rescue
    if (b.inv <= 0 && b.st !== 'dash' && !b.solid) for (const att of R.atks) {
      if (ATK[att.k].shape !== 'shots' && hits(att, b.x, b.z, 0.3, R.t - dt, R.t)) {
        b.inv = 2.5;
        if (g.rand() < 0.45) { b.hp--; g.ev('echoHurt', { x: b.x, z: b.z }); if (b.hp <= 0) { b.down = true; b.downT = 15; this.act('down'); g.ev('echoDown', { x: b.x, z: b.z }); return; } }
        break;
      }
    }
    const side = this.id % 2 ? 1 : -1, back = 1.8 + (99 - this.id) * 0.5;
    let tx = p.x - Math.cos(p.a) * back + side, tz = p.z - Math.sin(p.a) * back + 0.6, speed = T.runMps * 1.05, stopAt = 1.2;
    if (b.st === 'dash') {
      moveBody(b, Math.cos(b.a) * 26 * dt, Math.sin(b.a) * 26 * dt, 0.35, g.open);
      if (b.stT > 0.17) this.act('move');
      return;
    }
    if (b.st === 'slash' || b.st === 'shoot') { if (b.stT > 0.25) { b.st = 'move'; b.stT = 0; } else return; }
    let tgt = null, td = 14;
    if (p.st === 'down') { tx = p.x; tz = p.z; stopAt = 1; speed *= 1.2; }
    else {
      for (const f of R.foes) {
        if (f.kind === 'dummy' || !g.targetable(f) || !(f.awake || f.enc >= 0)) continue;
        if (Math.hypot(f.x - p.x, f.z - p.z) > 16) continue;
        const d = Math.hypot(f.x - b.x, f.z - b.z) - (f.hitBy?.has(1) ? 4 : 0);
        if (d < td) { td = d; tgt = f; }
      }
      const th = danger(R, b.x, b.z, 0.25);
      if (th && this.cd < 0.6 && ATK[th.k].shape !== 'safe') {
        b.a = Math.atan2(b.z - th.z, b.x - th.x) + 1.2;
        if (g.rand() < 0.08) { this.act('dash'); g.ev('allyDash', { x: b.x, z: b.z, a: b.a, look: b.look }); return; }
      }
    }
    if (tgt) {
      const d = Math.hypot(tgt.x - b.x, tgt.z - b.z) - tgt.def.r, a = Math.atan2(tgt.z - b.z, tgt.x - b.x);
      tx = tgt.x; tz = tgt.z; stopAt = tgt.def.r + 1.2;
      const scale = (tgt.def.boss !== undefined ? 0.3 : 0.5) * this.power;
      if (d < 1.8 && this.cd <= 0) {
        b.a = a; this.combo = (this.combo + 1) % 3;
        this.act('slash', this.combo);
        R.damage(this.id, tgt.id, T.combo[this.combo].dmg * scale, a, 3, tgt.guard ? 2 : 0);
        g.ev('allySlash', { x: b.x, z: b.z, a, n: this.combo, look: b.look });
        g.ev('hit', { f: tgt.id, x: tgt.x, z: tgt.z, a, ally: true, kind: tgt.kind });
        this.cd = this.combo === 2 ? 1.1 : 0.32;
        return;
      }
      if (d > 5 && d < 14 && this.cd <= 0 && g.hasGun && lineClear(b.x, b.z, tgt.x, tgt.z, g.open)) {
        b.a = a; this.act('shoot');
        R.damage(this.id, tgt.id, 9 * scale, a, 2, 0);
        g.ev('allyShoot', { x: b.x, z: b.z, a, look: b.look, d: d + tgt.def.r });
        this.cd = 1.3;
        return;
      }
    }
    let dx = tx - b.x, dz = tz - b.z; const d = Math.hypot(dx, dz);
    if (d > stopAt) {
      if (!pathClear(b.x, b.z, tx, tz, g.open, 0.3)) {
        this.rt = (this.rt || 0) - dt;
        if (this.rt <= 0 || !this.wp) {
          this.rt = 0.3;
          if (!this.fk || Math.hypot(this.fk.x - tx, this.fk.z - tz) > 3 || this.rt0 !== g.R.active.size) { this.fk = { x: tx, z: tz }; this.rt0 = g.R.active.size; this.pilot.field = flowField(tx, tz, g.open, 40, 0); }
          this.wp = this.stepAlong(b, g);
        }
        if (this.wp) { dx = this.wp.x - b.x; dz = this.wp.z - b.z; }
        else if (dp > 12 && !g.activeEnc) { b.x = g.lastSafe.x; b.z = g.lastSafe.z; return; }
      } else this.wp = null;
      const m = Math.hypot(dx, dz) || 1, sp = Math.min(speed * (dp > 8 ? 1.4 : 1), d * 4 + 1);
      b.vx += ((dx / m) * sp - b.vx) * Math.min(1, dt * 10); b.vz += ((dz / m) * sp - b.vz) * Math.min(1, dt * 10);
    } else { b.vx *= 0.8; b.vz *= 0.8; if (tgt) b.a = Math.atan2(tgt.z - b.z, tgt.x - b.x); }
    moveBody(b, b.vx * dt, b.vz * dt, 0.35, g.open);
    if (Math.hypot(b.vx, b.vz) > 1) b.a = Math.atan2(b.vz, b.vx);
  }
  stepAlong(b, g) {
    const f = this.pilot.field; let i = Math.floor(b.x), j = Math.floor(b.z);
    if (!isFinite(f[j * W + i])) return null;
    for (let s = 0; s < 3; s++) {
      let best = f[j * W + i], ni = i, nj = j;
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const v = f[(j + z) * W + i + x]; if (v < best) { best = v; ni = i + x; nj = j + z; } }
      i = ni; j = nj;
    }
    return { x: i + 0.5, z: j + 0.5 };
  }
}
