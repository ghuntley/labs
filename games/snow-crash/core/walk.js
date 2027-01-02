// On foot: exploring, searching, following, tailing, escaping, and Fido's yard.
import { T, FEEL } from './tuning.js';
import { Sim } from './sim.js';
import { layout, collide, blocked, free, navDir, findPath } from './levels.js';
import { clamp, approach, damp, dampAngle, wrap } from './util.js';

export const ITEMS = {
  ustorit: ['The swords', 'Vitaly’s guitar', 'The computer'], blacksun: ['Hacker gossip', 'A screenwriter’s pitch', 'Rife’s guest list'],
  corridor: ['Amplifier', 'Speaker stack', 'Red-capped vial'], overpass: ['The stage', 'The Enforcers’ post', 'A laser in the smoke'],
  villa: ['Da5id’s goggles', 'The hibachi', 'The view over the basin'], zone: ['Glinting sample', 'Another sample', 'One more sample'], deck: ['Water and food', 'Grappling hook', 'Reason'],
};
const GOSSIP = { bigboard: ['Run Bigboard', 'The Hacker Quadrant', 'Juanita’s table'] };
const FOES = { cops: 'cop', cabbies: 'civ', enforcers: 'enforcer', feds: 'fed', guards: 'guard', wireheads: 'wirehead', daemons: 'guard' };
const VERB = { hiro: 'Strike', yt: 'Stun', enzo: 'Strike', mom: 'Shove', fido: 'Pounce', jason: 'Shove' };

export class Walk extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    const p = this.p, hound = this.hound = this.mode === 'hound';
    this.goal = hound ? 'hound' : p.goal || 'walk';
    this.L = layout(this.set);
    const L = this.L;
    this.me = { x: L.start.x, z: L.start.z, vx: 0, vz: 0, a: Math.PI, r: T.bodyRadiusM, dash: 0, dashCd: 0, atk: 0, atkCd: 0, kx: 0, kz: 0 };
    if (this.quick && !L.A.fixed) { this.me.z = L.start.z - L.l * 0.55; this.me.x = L.pathX(this.me.z); if (!free(L, this.me.x, this.me.z, 0.5)) Object.assign(this.me, L.spot(0.6, 0)); }
    this.camYaw = 0; // camera looks along -z at yaw 0
    this.items = []; this.foes = []; this.marks = []; this.special = 1; this.cloak = 0; this.heat = 0; this.alert = 0;
    const f0 = this.quick && !L.A.fixed ? 0.6 : 0, F = f => f0 + (1 - f0) * f;
    const n = p.items || 0;
    const names = GOSSIP[this.goal] || ITEMS[this.set] || ['Clue', 'Clue', 'Clue'];
    const fixedSpots = { ustorit: [[-3.3, -1.5], [2.6, 1.6], [-1.2, 0.4]], deck: [[-2.6, 3], [2.8, -3], [0, -6]] }[this.set];
    for (let i = 0; i < n; i++) {
      const s = fixedSpots ? { x: fixedSpots[i][0], z: fixedSpots[i][1] } : L.spot(F(0.2 + 0.6 * i / Math.max(1, n - 1)), i % 2 ? 1 : -1, this.R);
      this.items.push({ ...s, i, name: names[i % names.length], got: false, person: this.set === 'blacksun' });
    }
    this.exit = { ...L.exit };
    if (this.set === 'ustorit') this.exit = { x: 0.5, z: 1.5 };
    if (['walk', 'climb', 'stalk', 'escape', 'infiltrate', 'struggle', 'taxi', 'desk', 'blacksun'].includes(this.goal) && !L.A.fixed) {
      const k = this.quick ? 1 : this.goal === 'walk' || this.goal === 'stalk' || this.goal === 'climb' ? 3 : 2;
      for (let i = 0; i < k; i++) {
        const f = F(k > 1 ? 0.25 + 0.55 * i / (k - 1) : 0.5), z = L.hl - 6 - f * (L.l - 12), x = L.pathX(z) + (this.goal === 'stalk' ? (i % 2 ? 6 : -6) : 0);
        this.marks.push({ ...(free(L, x, z, 0.8) ? { x, z } : L.spot(f, i % 2 ? 1 : -1, this.R)), i });
      }
    }
    if (this.goal === 'find' || this.goal === 'desk') { const s = L.spot(F(this.goal === 'desk' ? 0.6 : 0.85), 1, this.R); this.exit = s; if (this.goal === 'desk') this.marks = []; }
    if (p.follow) {
      this.guide = { who: p.follow, x: this.me.x + 1, z: this.me.z - 4, a: Math.PI, v: 0, vx: 0, vz: 0, wait: false };
      if (!free(L, this.guide.x, this.guide.z, 0.4)) { this.guide.x = this.me.x; this.guide.z = this.me.z - 1; }
      this.route = this.makeRoute(f0);
      this.guide.k = 0;
    }
    if (this.goal === 'rescue') { const s = L.spot(F(0.55), 1, this.R); this.cargo = { ...s, held: false }; this.exit = { x: L.exit.x, z: L.exit.z + 2 }; }
    if (p.foes && !hound) {
      const cnt = this.quick ? 2 : this.goal === 'struggle' ? 7 : 9;
      for (let i = 0; i < cnt; i++) {
        const s = L.spot(F(0.2 + 0.7 * i / cnt), i % 2 ? 1 : -1, this.R);
        this.foes.push(this.foe(FOES[p.foes] || 'guard', s.x, s.z, i));
      }
      if (this.goal === 'struggle') for (const f of this.foes) { f.alert = 1; f.st = 'chase'; }
    }
    if (hound) {
      this.me.x = 0; this.me.z = -L.hl + 8; this.me.a = 0; this.camYaw = Math.PI;
      this.pack = this.quick ? 3 : (p.foes || 4) * (o.speech > 20 ? T.voiceHoundWaves : 3); this.wave = 0; this.sendPack();
    }
    this.total = this.items.length + this.marks.length;
    this.sneaky = this.goal === 'infiltrate' || this.goal === 'stalk';
  }
  sendPack() {
    const L = this.L, n = Math.min(4, this.pack - this.foes.length);
    for (let i = 0; i < n; i++) {
      const id = this.foes.length, s = L.spot(this.wave % 2 ? 0.75 : 0.12 + (i % 2) * 0.1, i % 2 ? 1 : -1, this.R);
      const f = this.foe(['civ', 'civ3', 'heavy', 'clint'][id % 4], s.x, s.z, id); f.st = 'chase'; f.alert = 1; f.gun = true; f.hp = 1; f.t = 1.5 + i * 0.7; this.foes.push(f);
    }
    if (this.wave++) this.emit('wave', { n: this.wave });
  }
  foe(who, x, z, i) { return { id: i, who, x, z, hx: x, hz: z, a: this.R() * 6.28, vx: 0, vz: 0, r: 0.4, hp: 60 * this.D.hp, st: 'patrol', t: this.R() * 2, alert: 0, stun: 0, kx: 0, kz: 0, seen: 0, shots: 0 }; }
  makeRoute(f0) {
    const L = this.L, pts = []; let at = this.guide;
    const stops = L.A.center ? [L.spot(0.45, 1, this.R), L.spot(0.8, 1, this.R), L.spot(0.9, -1, this.R)].map((s, i) => ({ x: [16, 14, -12][i], z: [4, -14, -18][i] })).map(s => (free(L, s.x, s.z, 0.8) ? s : L.spot(0.7, 1, this.R)))
      : [0.35, 0.7, 1].map(f => { const z = L.hl - 4 - (f0 + (1 - f0) * f) * (L.l - 9); return { x: L.pathX(z), z }; });
    for (const s of stops) {
      for (const w of findPath(L, at.x, at.z, s.x, s.z)) {
        const n = Math.max(1, Math.ceil(Math.hypot(w.x - at.x, w.z - at.z) / 6));
        for (let i = 1; i <= n; i++) pts.push({ x: at.x + (w.x - at.x) * i / n, z: at.z + (w.z - at.z) * i / n });
        at = w;
      }
    }
    return pts;
  }
  verbs() {
    if (this.roam) return ['Next line', '', 'Hold to move on'];
    if (this.hound) return ['Pounce', 'Dash', 'Bark'];
    const near = this.nearItem();
    const a = near ? (near.person ? 'Listen' : 'Inspect') : this.cargo && !this.cargo.held && this.dist(this.cargo) < T.reachM ? 'Drag' : this.foes.length ? VERB[this.pov] || 'Strike' : 'Use';
    const c = this.goal === 'infiltrate' ? 'Cloak' : this.foes.length ? (this.pov === 'yt' ? 'Shock' : 'Sweep') : '';
    return [a, 'Dodge', c];
  }
  dist(o) { return Math.hypot(o.x - this.me.x, o.z - this.me.z); }
  nearItem() { return this.items.find(i => !i.got && this.dist(i) < T.reachM); }
  // The next place to go.
  target() {
    if (this.roam) return null;
    if (this.hound) return this.foes.filter(f => f.st !== 'down').sort((a, b) => this.dist(a) - this.dist(b))[0] || null;
    if (this.cargo && !this.cargo.held) return this.cargo;
    const it = this.items.filter(i => !i.got).sort((a, b) => this.dist(a) - this.dist(b))[0];
    if (it) return it;
    if (this.guide) return this.guide;
    return this.marks.find(m => !m.got) || this.exit;
  }

  step(dt, I) {
    const me = this.me;
    me.dashCd -= dt; me.atkCd -= dt; me.atk -= dt;
    this.special = Math.min(1, this.special + dt / (this.goal === 'infiltrate' ? T.cloakRechargeS : T.stunCooldownS));
    if (this.cloak > 0) this.cloak -= dt;
    // camera-relative movement
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    let mx = I.x * cy - I.y * sy, mz = -I.x * sy - I.y * cy; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    let top = this.hound ? T.houndMps : this.cargo?.held ? T.runMps * 0.6 : this.goal === 'stalk' ? T.runMps * 0.75 : T.runMps;
    if (this.surge > 0) top *= 1.25;
    if (this.roam) top = T.roamMps;
    if (this.grabbed > 0) { top *= 0.45; this.grabbed -= dt; }
    if (me.atk > 0) top *= 0.3;
    const tvx = mx * top, tvz = mz * top, turning = tvx * me.vx + tvz * me.vz < 0;
    const rate = top / (ml > 0.1 ? T.accelS : T.decelS) * (turning ? T.turnMul : 1);
    if (me.dash > 0) { me.dash -= dt; me.vx = me.dx * me.ds; me.vz = me.dz * me.ds; if (me.dash <= 0) { me.vx *= 0.4; me.vz *= 0.4; } }
    else { me.vx = approach(me.vx, tvx, rate * dt); me.vz = approach(me.vz, tvz, rate * dt); }
    if (ml > 0.1 && me.atk <= 0) me.a = dampAngle(me.a, Math.atan2(mx, mz), 16, dt);

    if (this.roam) {
      this.roamT += dt;
      if (this.roamT > T.codaGraceS) {
        // held, so that a stray right click or Shift does not end the story
        this.leaveT = I.c ? (this.leaveT || 0) + dt : 0;
        if (this.leaveT > T.skipHoldS) { this.narr?.drop(); return this.finish(); }
        if (this.take('a') || this.take('b')) this.narr?.skipLine();
      }
      this.buf = null;
    } else {
      if (this.buf === 'b' && me.dashCd <= 0) { this.take('b'); this.dashTo(ml > 0.1 ? mx : Math.sin(me.a), ml > 0.1 ? mz : Math.cos(me.a)); }
      if (this.buf === 'a') { if (this.act()) this.take('a'); }
      if (this.take('c')) this.useSpecial();
    }

    me.x += (me.vx + me.kx) * dt; me.z += (me.vz + me.kz) * dt; me.kx = damp(me.kx, 0, 10, dt); me.kz = damp(me.kz, 0, 10, dt);
    collide(this.L, me, me.r);
    me.v = Math.hypot(me.vx, me.vz);
    this.stepT = (this.stepT || 0) - me.v * dt; if (this.stepT < 0 && me.v > 1) { this.stepT = this.hound ? 3 : 1.7; this.emit('step'); }

    if (this.hound) {
      this.heat = Math.max(0, this.heat - T.houndCoolPerS * dt);
      if (me.dash > 0) for (const f of this.foes) if (f.st !== 'down' && this.dist(f) < 1.8) this.down(f);
    }
    for (const f of this.foes) this.think(f, dt);
    if (this.over) return;
    if (this.hurtT > 5) this.heal(3 * dt);
    this.advance(dt);
  }

  dashTo(x, z, dist) {
    const me = this.me, l = Math.hypot(x, z) || 1;
    me.dx = x / l; me.dz = z / l; me.a = Math.atan2(me.dx, me.dz);
    me.ds = this.hound ? T.houndDashMps : T.dashMps; me.dash = dist ? dist / me.ds : this.hound ? T.houndDashS : T.dashS;
    me.dashCd = this.hound ? 0.35 : T.dashCooldownS; this.mercy = Math.max(this.mercy, T.dashIFramesS);
    if (this.hound) { this.heat += T.houndHeatPerDash; if (this.heat > 1) { this.heat = 0.8; this.hurt(10, 'Overheated'); } }
    this.emit('dash');
  }

  act() {
    const me = this.me;
    const it = this.nearItem();
    if (it) {
      it.got = true; me.a = Math.atan2(it.x - me.x, it.z - me.z); this.add(150, it.name); this.emit('item', { it });
      const left = this.items.filter(i => !i.got).length, share = Math.ceil((this.lines.length - this.said) / (left + 2));
      for (let i = 0; i < Math.min(share, 2); i++) this.say();
      return true;
    }
    if (this.cargo && !this.cargo.held && this.dist(this.cargo) < T.reachM) { this.cargo.held = true; this.emit('grab'); this.add(200, 'Got hold of it'); return true; }
    if (me.atkCd > 0) return false;
    const live = this.foes.filter(f => f.st !== 'down');
    if (this.hound) {
      const f = live.filter(f => this.dist(f) < 22).sort((a, b) => this.score2(a) - this.score2(b))[0];
      if (f) { this.dashTo(f.x - me.x, f.z - me.z, this.dist(f) + 0.5); this.emit('pounce'); } else this.dashTo(Math.sin(me.a), Math.cos(me.a));
      me.atkCd = 0.4; return true;
    }
    if (!this.foes.length) { this.emit('deny'); return true; }
    let best = null, bs = 1e9;
    for (const f of live) { const d = this.dist(f); if (d > (FEEL.magnetism ? T.strikeMagnetM + 1 : T.strikeReachM)) continue; const s = d + Math.abs(wrap(Math.atan2(f.x - me.x, f.z - me.z) - me.a)); if (s < bs) { bs = s; best = f; } }
    me.atk = 0.25; me.atkCd = T.strikeRecoverS; this.swingN = ((this.swingN || 0) + 1) % 3;
    this.emit('swing', { n: this.swingN });
    if (best) {
      const d = this.dist(best); me.a = Math.atan2(best.x - me.x, best.z - me.z);
      if (d > 1.4 && FEEL.magnetism) { me.kx = Math.sin(me.a) * (d - 1.2) * 10; me.kz = Math.cos(me.a) * (d - 1.2) * 10; }
      best.hp -= T.strikeDamage * (this.surge > 0 ? 1.5 : 1); best.kx = Math.sin(me.a) * 7; best.kz = Math.cos(me.a) * 7;
      best.alert = 1; if (!(best.st === 'wind' && best.t < 0.2)) { best.st = 'recover'; best.t = 0.5; }
      this.freeze(T.hitStopLightMs); this.emit('hit', { f: best });
      if (best.hp <= 0) this.down(best);
    }
    return true;
  }
  score2(f) { return this.dist(f) + Math.abs(wrap(Math.atan2(f.x - this.me.x, f.z - this.me.z) - this.me.a)) * 6; }
  down(f) {
    f.st = 'down'; f.hp = 0; f.t = 0; this.freeze(this.hound ? 70 : T.hitStopHeavyMs);
    this.emit('down', { f, n: this.streak(this.hound ? 60 : 120, this.hound ? 'Disarmed' : this.pov === 'yt' ? 'Stunned' : 'Down') }); this.count('downs');
  }
  useSpecial() {
    if (this.hound) { this.emit('bark'); for (const f of this.foes) if (f.st !== 'down') { f.stun = 1.5; f.st = 'chase'; } return; }
    if (!this.foes.length) return;
    if (this.special < 1) { this.emit('deny'); return; }
    this.special = 0;
    if (this.goal === 'infiltrate') { this.cloak = T.cloakS; for (const f of this.foes) if (f.st !== 'down') { f.st = 'patrol'; f.alert = 0; } this.emit('cloak'); return; }
    this.emit('shock', { r: T.stunRadiusM });
    for (const f of this.foes) if (f.st !== 'down' && this.dist(f) < T.stunRadiusM) {
      f.stun = T.stunS; f.st = 'recover'; f.t = 0.5; f.hp -= this.p.stun ? 100 : 25; this.add(50);
      if (f.hp <= 0) this.down(f);
    }
  }

  moveFoe(f, tx, tz, sp, dt) {
    let dx = tx - f.x, dz = tz - f.z; const d = Math.hypot(dx, dz); if (d < 0.05) { f.vx = f.vz = 0; return d; }
    [dx, dz] = navDir(this.L, f, tx, tz, dt);
    f.vx = damp(f.vx, dx * sp, 8, dt); f.vz = damp(f.vz, dz * sp, 8, dt);
    f.a = dampAngle(f.a, Math.atan2(dx, dz), 10, dt);
    return d;
  }

  think(f, dt) {
    if (f.st === 'down') { f.t += dt; return; }
    const me = this.me, d = this.dist(f);
    f.x += f.kx * dt; f.z += f.kz * dt; f.kx = damp(f.kx, 0, 9, dt); f.kz = damp(f.kz, 0, 9, dt);
    f.t -= dt;
    if (f.stun > 0) { f.stun -= dt; f.vx = f.vz = 0; collide(this.L, f, f.r); return; }
    const hidden = this.cloak > 0;
    const ang = Math.abs(wrap(Math.atan2(me.x - f.x, me.z - f.z) - f.a));
    const sees = !hidden && (d < T.foeHearM || (d < T.foeSightM * (this.goal === 'escape' ? 1.3 : 1) && (ang < T.foeSightDeg * Math.PI / 360 || this.goal === 'escape') && !blocked(this.L, f.x, f.z, me.x, me.z)));
    switch (f.st) {
      case 'patrol':
        if (f.t <= 0 || !f.wp) { f.t = 3 + this.R() * 3; const a = this.R() * 6.28; f.wp = { x: f.hx + Math.cos(a) * 5, z: f.hz + Math.sin(a) * 5 }; }
        if (this.moveFoe(f, f.wp.x, f.wp.z, 1.4, dt) < 0.5) f.vx = f.vz = 0;
        f.alert = clamp(f.alert + (sees ? dt / this.tele(T.foeNoticeS) : -dt * 0.3), 0, 1);
        if (f.alert >= 1) { f.st = 'chase'; f.lost = 0; this.emit('spotted', { f }); }
        break;
      case 'chase': {
        f.lost = sees || this.hound || this.goal === 'struggle' ? 0 : (f.lost || 0) + dt;
        if (f.lost > 5 || hidden) { f.st = 'patrol'; f.alert = 0.3; f.hx = f.x; f.hz = f.z; break; }
        if (this.hound) {
          this.moveFoe(f, me.x, me.z, d > 12 ? 2.5 : 0.01, dt); if (d <= 12) { f.vx = f.vz = 0; f.a = dampAngle(f.a, Math.atan2(me.x - f.x, me.z - f.z), 6, dt); }
          if (f.t <= 0 && d < 30 && this.foes.filter(o => o.st === 'aim').length < 2) { f.st = 'aim'; f.t = f.T = this.tele(1.3); this.emit('telegraph', { f }); }
          break;
        }
        const busy = this.foes.filter(o => o.st === 'wind').length;
        const tokens = FEEL.tokens ? (this.hp < 35 ? 1 : 2) : 9;
        if (d > T.foeReachM * 0.85) this.moveFoe(f, me.x, me.z, T.foeChaseMps * (1 - this.ease * 0.4) * (this.goal === 'struggle' ? 0.8 : 1), dt);
        else { f.vx = f.vz = 0; if (busy < tokens) { f.st = 'wind'; f.t = f.T = this.tele(T.foeWindupS); this.emit('telegraph', { f }); } }
        break;
      }
      case 'aim':
        f.vx = f.vz = 0; f.a = dampAngle(f.a, Math.atan2(me.x - f.x, me.z - f.z), 8, dt);
        if (f.t <= 0) {
          f.st = 'chase'; f.t = 2 + this.R() * 2; this.emit('shot', { f });
          if (!(FEEL.firstMiss && f.shots++ === 0) && me.dash <= 0) this.hurt(10, 'Too many bad strangers', f);
        }
        break;
      case 'wind':
        f.vx = f.vz = 0; if (f.t > 0.15) f.a = dampAngle(f.a, Math.atan2(me.x - f.x, me.z - f.z), 10, dt);
        if (f.t <= 0) {
          f.st = 'recover'; f.t = T.foeRecoverS; this.emit('foeSwing', { f });
          if (d < T.foeReachM + 0.5 && this.hurt(T.foeDamage, this.pov === 'yt' ? 'Caught' : 'Overwhelmed', f)) { me.kx = Math.sin(f.a) * 8; me.kz = Math.cos(f.a) * 8; if (this.goal === 'struggle') this.grabbed = 1; }
        }
        break;
      case 'recover': f.vx = damp(f.vx, 0, 10, dt); f.vz = damp(f.vz, 0, 10, dt); if (f.t <= 0) f.st = 'chase'; break;
    }
    for (const o of this.foes) if (o !== f && o.st !== 'down') { const dx = f.x - o.x, dz = f.z - o.z, q = Math.hypot(dx, dz); if (q < 0.9 && q > 0.01) { f.x += dx / q * (0.9 - q) * 0.5; f.z += dz / q * (0.9 - q) * 0.5; } }
    f.x += f.vx * dt; f.z += f.vz * dt; collide(this.L, f, f.r);
  }

  advance(dt) {
    const me = this.me;
    if (this.roam) {
      const g = this.guide; if (g) { g.v = 0; g.vx = g.vz = 0; g.a = dampAngle(g.a, Math.atan2(me.x - g.x, me.z - g.z), 4, dt); }
      if (!this.narr || this.narr.told) this.finish();
      return;
    }
    if (this.hound) {
      const n = this.foes.filter(f => f.st === 'down').length; this.progress = n / this.pack * 0.99;
      if (n === this.pack) { this.add(500); this.win(); } else if (n === this.foes.length && (this.packT = (this.packT ?? 1.5) - dt) <= 0) { this.packT = 1.5; this.sendPack(); } return;
    }
    if (this.cargo?.held) { const c = this.cargo, d = this.dist(c); if (d > 1.7) { c.x += (me.x - c.x) / d * (d - 1.7); c.z += (me.z - c.z) / d * (d - 1.7); } c.a = Math.atan2(me.x - c.x, me.z - c.z); }
    const m = this.marks.find(m => !m.got);
    if (m && this.dist(m) < 3.5) { m.got = true; this.add(75); this.emit('mark', { m }); if (this.sayT < 3) this.say(); }
    let done = this.items.filter(i => i.got).length + this.marks.filter(m => m.got).length;
    if (this.guide) {
      const g = this.guide, d = this.dist(g), wp = this.route[g.k];
      const tail = this.goal === 'tail';
      g.wait = d > (tail ? T.tailFarM * 0.7 : T.followGapM * 2.2);
      if (tail) {
        if (d < T.tailNearM && this.t > 3) { this.alert += dt * 0.5; if (!g.warned) { g.warned = true; this.emit('warn', { text: 'Too close. Hang back' }); } }
        else { this.alert = Math.max(0, this.alert - dt * 0.3); if (d > T.tailNearM + 2) g.warned = false; }
        if (this.alert >= 1) { this.alert = 0.3; this.hurt(25, 'Raven noticed you'); }
      }
      if (wp && !g.wait) {
        let sp = (this.quick ? 9 : tail ? 3.2 : d < 4 ? 4.6 : 3.4);
        // stroll while there is still a lot to say
        const N = this.narr; if (N && N.total && g.k / this.route.length > N.i / Math.max(1, N.limit) + 0.1) sp *= T.voiceGuideMin;
        const left = this.moveFoe(g, wp.x, wp.z, sp, dt);
        g.x += g.vx * dt; g.z += g.vz * dt; collide(this.L, g, 0.35);
        g.stuck = (g.stuck || 0) + dt;
        if (left < 0.8 || g.stuck > 6) { g.k++; g.stuck = 0; }
        g.v = Math.hypot(g.vx, g.vz);
      } else { g.v = 0; g.vx = g.vz = 0; g.a = dampAngle(g.a, Math.atan2(me.x - g.x, me.z - g.z), 4, dt); }
      this.progress = Math.min(0.99, (g.k / this.route.length) * (this.items.length ? 0.5 : 1) + (this.items.length ? done / this.items.length * 0.5 : 0));
      if (g.k >= this.route.length && done >= this.items.length && d < (tail ? T.tailFarM : 8)) this.finish();
      return;
    }
    const along = clamp((this.L.start.z - me.z) / (this.L.start.z - this.exit.z || 1), 0, 1);
    this.progress = Math.min(0.99, this.items.length ? done / (this.items.length + 0.5) : this.cargo ? (this.cargo.held ? 0.5 + along * 0.5 : along * 0.5) : Math.max(along, this.total ? done / (this.total + 1) : 0));
    if (this.exitOpen() && this.dist(this.exit) < (this.L.A.fixed ? 1.8 : 3.5)) this.finish();
  }
  exitOpen() { return !this.guide && !this.hound && this.items.every(i => i.got) && (!this.cargo || this.cargo.held) && (this.marks.every(m => m.got) || this.goal === 'escape'); }
  finish() {
    // With the goal reached and much left to hear, the place stays open to wander.
    if (!this.roam && !this.foes.length && !['tail', 'stalk', 'escape'].includes(this.goal) && this.narr?.wantsRoom) {
      this.roam = true; this.roamT = 0; this.progress = 1; this.buf = null; this.narr.open(); this.emit('roam'); return;
    }
    this.add(300 + Math.round(this.hp) * 3); this.win();
  }
  idle(dt) { const me = this.me; me.vx = damp(me.vx, 0, 8, dt); me.vz = damp(me.vz, 0, 8, dt); me.v = Math.hypot(me.vx, me.vz); for (const f of this.foes) { f.vx = f.vz = 0; if (f.st === 'down') f.t += dt; } }

  hud() {
    const meters = [];
    if (this.roam) return { meters, info: `${Math.min(this.lines.length, (this.narr?.i || 0) || 1)}/${this.lines.length}`, prompt: this.leaveT > 0 ? 'c:Keep holding to move on' : '' };
    if (this.foes.length || this.goal === 'tail') meters.push({ id: 'hp', label: this.hound ? 'Integrity' : 'Health', v: this.hp / 100 });
    if (this.hound) meters.push({ id: 'heat', label: 'Heat', v: this.heat });
    else if (this.foes.length) meters.push({ id: 'boost', label: this.verbs()[2], v: this.cloak > 0 ? this.cloak / T.cloakS : this.special });
    if (this.goal === 'tail') meters.push({ id: 'foe', label: 'Suspicion', v: this.alert });
    let info = '', prompt = '';
    const got = this.items.filter(i => i.got).length;
    if (this.items.length) info = `${got}/${this.items.length} found`;
    if (this.hound) info = `${this.foes.filter(f => f.st === 'down').length}/${this.pack} disarmed`;
    const it = this.nearItem();
    if (it) prompt = `a:${it.name}`;
    else if (this.cargo && !this.cargo.held && this.dist(this.cargo) < T.reachM) prompt = 'a:Drag the Rat Thing';
    else if (this.guide?.wait) prompt = this.goal === 'tail' ? 'You’re losing him' : 'Keep up';
    else if (this.items.length && got === this.items.length && !this.guide) prompt = this.set === 'ustorit' ? 'Goggle in' : 'Move on';
    const t = this.target(); if (t && !info) info = `${Math.round(this.dist(t))} m`;
    return { meters, info, prompt };
  }
  pose() { const m = this.me; return [m.x, 0, m.z, m.a, m.v || 0]; }
}
