// Battles: BattleLines, ZoneOut, TheDead, Titanium, X-Caliber, FlatTops, BigGuns.
import { Sim, inp, dress, topCam, sideCam, cursor, bar, drive, steerDrive, nearest, TEAM, clickAt } from '../sim.js';
import { G, T } from '../tuning.js';
import { clamp, damp, smooth, fbm, ridged, wrap, turnTo, approach, dist, yawTo, TAU, fmtTime, lerp } from '../util.js';

const flatHills = (R, amp = 40, s = 1) => (x, z) => (fbm(x * .05, z * .05, 2, s) - .5) * .3 + smooth((Math.hypot(x, z) - R) / 120) * (fbm(x * .01, z * .01, 4, s) * amp * 1.6);

// ------------------------------------------------------------------ BattleLines
export class BattleLines extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.battlelines, A = this.A = K.arenaM;
    this.world = { env: 'overcast', shadow: 45, ground: { h: flatHills(50), kind: 'dry', size: 500 } };
    dress(this, ['oak', 'pine', 'bush', 'rock2'], 160, 48, 130);
    this.tr = []; const n = this.n(K.troopers, 8);
    for (const side of [0, 1]) for (let i = 0; i < n; i++) this.tr.push(this.add({ m: 'fig', side, x: (side ? 1 : -1) * this.r.range(this.quick ? 3 : 14, this.quick ? 6 : A - 2), z: this.r.sym(this.quick ? 3 : A * .6), vx: 0, vz: 0, hp: this.quick ? 3 : K.hp, cd: this.r() * .5, tint: TEAM[side], s: 1.5, gait: 5, grp: i % 10 }));
    this.force = 1; this.lapse = false; this.tap = false; this.ai = 0; this.cur = { x: -15, z: 0 };
    this.cam = topCam(A * 2, A * 1.4, 1.0); this.ctl = { stick: true, a: 'Gather', b: 'Scatter', c: 'Time lapse', pointer: true };
    this.hint = 'Hold click or Gather to pull your cyan troopers together. Right-click or Scatter pushes them apart. The wheel sets the force.';
    this.say('Command the cyan line', 2.5);
  }
  step(dt, I) {
    const K = this.K, A = this.A, c = cursor(this, I, dt, A, A * .7, 30);
    if (I.wheel) this.force = clamp(this.force - Math.sign(I.wheel) * .25, .25, 3);
    if (I.pc || I.key === '1') { this.lapse = !this.lapse; this.say(this.lapse ? 'Time lapse on' : 'Time lapse off', 1); }
    if (I.key === '2') { this.tap = !this.tap; this.say(this.tap ? 'Tap mode on' : 'Tap mode off', 1); }
    const pull = I.b || I.rdown ? -1 : I.a || I.down ? 1 : 0;
    for (let k = 0; k < (this.lapse ? 3 : 1); k++) this.sim(dt, pull, c);
    this.circle(c.x, .3, c.z, this.tap ? 6 : 1.5 + this.force, pull < 0 ? '#ff8060' : '#60e0ff', .12, 24);
    const a = this.tr.filter(t => !t.dead && !t.side).length, b = this.tr.filter(t => !t.dead && t.side).length;
    this.cnt = [a, b]; this.total ||= this.tr.length / 2; this.progress = 1 - b / this.total;
    if (!b) { this.score += a * 20; this.win(`${a} of your troopers hold the field.`, a > this.total * .5 ? 3 : a > this.total * .2 ? 2 : 1); }
    else if (!a) this.lose('Your line has broken. Mass your troopers before engaging.');
  }
  sim(dt, pull, c) {
    const K = this.K, A = this.A, mine = [], theirs = [];
    for (const t of this.tr) if (!t.dead) (t.side ? theirs : mine).push(t);
    if ((this.ai -= dt) <= 0 && mine.length) { this.ai = 2; this.marks = Array.from({ length: 10 }, () => this.r.pick(mine)); }
    let shots = 0;
    for (const t of this.tr) {
      if (t.dead) continue;
      if (!t.side) {
        const dx = c.x - t.x, dz = c.z - t.z, d = Math.hypot(dx, dz) || 1;
        if (this.tap) { if (d < 6) { t.vx -= dx / d * 30 * dt; t.vz -= dz / d * 30 * dt; } }
        else if (pull) { const f = K.forceMps2 * this.force * pull * (pull > 0 && d < 3 ? 0 : 1); t.vx += dx / d * f * dt; t.vz += dz / d * f * dt; }
        t.vx *= 1 - dt * 1.2; t.vz *= 1 - dt * 1.2;
      } else {
        let m = this.marks?.[t.grp]; if (!m || m.dead) m = mine[t.grp % (mine.length || 1)];
        if (m) { const dx = m.x - t.x, dz = m.z - t.z, d = Math.hypot(dx, dz) || 1, sp = d < K.rangeM * .7 ? 0 : 1.5; t.vx = damp(t.vx, dx / d * sp, 2, dt); t.vz = damp(t.vz, dz / d * sp, 2, dt); }
      }
      const foes = t.side ? mine : theirs; let tgt = null, bd = K.rangeM ** 2;
      for (const f of foes) { const d = (f.x - t.x) ** 2 + (f.z - t.z) ** 2; if (d < bd && !f.dead) { bd = d; tgt = f; } }
      // keep a little elbow room
      const own = t.side ? theirs : mine, o = own[(this.r() * own.length) | 0];
      if (o && o !== t) { const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz); if (d < 1.2 && d > 0) { t.vx += dx / d * 6; t.vz += dz / d * 6; } }
      const sp = Math.hypot(t.vx, t.vz); if (sp > K.maxMps) { t.vx *= K.maxMps / sp; t.vz *= K.maxMps / sp; }
      t.x = clamp(t.x + t.vx * dt, -A, A); t.z = clamp(t.z + t.vz * dt, -A * .7, A * .7); t.speed = sp;
      t.cd -= dt;
      if (tgt) {
        t.ry = yawTo(t, tgt);
        if (t.cd <= 0) {
          t.cd = K.shotSec * this.r.range(.8, 1.2); tgt.hp -= K.dmg * (t.side ? 1.1 : 1); tgt.flash = 1;
          if (shots++ < 6) this.fx('beam', 0, 0, 0, { a: [t.x, 1.8, t.z], b: [tgt.x, 1.6, tgt.z], c: TEAM[t.side], w: .08, life: .12 });
          if (tgt.hp <= 0) { tgt.dead = true; this.fx('burst', tgt.x, 1.2, tgt.z, { c: TEAM[tgt.side], n: 8 }); if (tgt.side) this.award(10); }
        }
      } else if (sp > .3) t.ry = Math.atan2(t.vx, t.vz);
    }
    if (shots && this.t - (this.sndT || 0) > .12) { this.sndT = this.t; this.sfx('zap', .4); }
  }
  hud() { const [a, b] = this.cnt || [0, 0]; return [['Yours', a], ['Theirs', b], ['Force', this.force.toFixed(2)]]; }
  bot() {
    const mine = this.tr.filter(t => !t.dead && !t.side), foes = this.tr.filter(t => !t.dead && t.side); if (!mine.length || !foes.length) return inp();
    const c = { x: mine.reduce((s, t) => s + t.x, 0) / mine.length, z: mine.reduce((s, t) => s + t.z, 0) / mine.length };
    const f = nearest(foes, c), d = dist(c, f) || 1, k = this.t < 2 && !this.quick ? 0 : Math.min(1, 8 / d);
    return inp({ has: true, moved: true, down: true, gx: lerp(c.x, f.x, k), gz: lerp(c.z, f.z, k) });
  }
}

// ------------------------------------------------------------------ ZoneOut
export class ZoneOut extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.zoneout; this.song = 'zoneout'; this.goal = this.n(K.tanks, 1);
    this.world = { env: 'dusk', shadow: 70, ground: { h: flatHills(160, 80, 7), kind: 'desert', size: 900 } };
    this.obs = [];
    for (let i = 0; i < 26; i++) { const a = this.r() * TAU, d = this.r.range(30, 150), x = Math.sin(a) * d, z = Math.cos(a) * d; this.prop(i % 3 ? 'pylon' : 'obelisk', x, z, { s: i % 3 ? 3 : 1, tint: '#40c0a0', ry: a }); this.obs.push({ x, z, r: 2.5 }); }
    dress(this, ['rock1', 'rock2', 'boulder', 'cactus'], 120, 20, 220, { s0: 1, s1: 3 });
    this.me = this.add({ m: 'tank', tint: '#3a8a6a', ry: Math.PI }); this.setHp(K.hp);
    this.foes = [];
    for (let i = 0; i < this.goal; i++) { const a = this.quick ? Math.PI : i / this.goal * TAU + this.r(), d = this.quick ? 40 : this.r.range(60, 130); this.foes.push(this.add({ m: 'tank', x: Math.sin(a) * d, z: Math.cos(a) * d, ry: this.r() * TAU, tint: '#b04a3a', cd: T.firstShotGraceSec + this.r.range(.8, 3.8), hp: 2, speed: 5 })); }
    this.shells = []; this.cd = 0; this.left = this.goal;
    this.cam = { mode: 'follow', e: this.me, dist: 13, pitch: .22, h: 3.5, ahead: 10, fov: 60, k: 10 };
    this.ctl = { stick: true, a: 'Fire', look: true }; this.peer = { m: 'tank' }; this.hint = 'Hunt the ten red tanks. Their barrels glow before they fire.';
  }
  fire(e, foe) {
    const a = e.ry + (e.aim || 0);
    this.shells.push(this.add({ x: e.x + Math.sin(a) * 5, y: 2.2, z: e.z + Math.cos(a) * 5, vx: Math.sin(a) * (foe ? 70 : 130), vz: Math.cos(a) * (foe ? 70 : 130), life: 1.6, foe, halo: { c: foe ? '#ff5030' : '#ffe090', s: 2.2, k: 4 } }));
    this.fx('flash', e.x + Math.sin(a) * 6, 2.2, e.z + Math.cos(a) * 6, { s: 3 }); this.sfx(foe ? 'cannon2' : 'cannon', foe ? .5 : 1);
  }
  step(dt, I) {
    const me = this.me; drive(me, dt, I, { speed: 16, turn: 1.7 }); me.y = this.h(me.x, me.z);
    const r = Math.hypot(me.x, me.z); if (r > 170) { me.x *= 170 / r; me.z *= 170 / r; }
    for (const o of this.obs) { const d = dist(o, me); if (d < o.r + 2.5) { me.x = o.x + (me.x - o.x) / d * (o.r + 2.5); me.z = o.z + (me.z - o.z) / d * (o.r + 2.5); } }
    this.cd -= dt; if ((I.pa || I.a || I.click) && this.cd <= 0) { this.cd = .45; this.fire(me); this.shake(.2); }
    let firing = 0;
    for (const f of this.foes) {
      if (f.dead) continue;
      const d = dist(f, me); f.ry += dt * .25; f.x += Math.sin(f.ry) * 5 * dt; f.z += Math.cos(f.ry) * 5 * dt; f.y = this.h(f.x, f.z);
      f.aim = turnTo(f.aim || 0, wrap(yawTo(f, me) - f.ry), 1.5 * dt); f.aim = wrap(f.aim);
      if (d < 110 && !this.quick) {
        f.cd -= dt;
        if (f.cd < T.telegraphSec + .3 && firing < T.maxAttackers) { firing++; f.halo = { c: '#ff4020', s: 6, k: 3, y: 3 }; if (f.cd <= 0) { f.cd = this.r.range(3, 6); f.halo = null; this.fire(f, true); } }
        else if (f.cd < 1) f.cd = Math.max(f.cd, firing >= T.maxAttackers ? 1 : f.cd);
      } else f.halo = null;
      if (d > 25) this.tag('▼', f.x, 7, f.z, 'foe');
    }
    for (const s of this.shells) {
      if (s.dead) continue; s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      this.line([s.x, s.y, s.z], [s.x - s.vx * .05, s.y, s.z - s.vz * .05], s.foe ? '#ff5030' : '#ffe090', .15);
      if (s.life <= 0) { s.dead = true; continue; }
      if (s.foe) { if (dist(s, me) < 3.7 * T.hurtboxMul) { s.dead = true; this.fx('boom', s.x, 2, s.z, { s: 1, mark: false }); this.hurt(1, 'Your tank was knocked out. Keep moving while their barrels glow.'); } continue; }
      for (const f of this.foes) if (!f.dead && dist(s, f) < 4) {
        s.dead = true; f.hp -= this.quick ? 2 : 1; f.flash = 1; this.fx('spark', s.x, 2, s.z, { n: 20, s: 2 }); this.sfx('hit');
        if (f.hp <= 0) { f.dead = true; this.left--; this.fx('boom', f.x, 2, f.z, { s: 2.5 }); this.sfx('boom'); this.award(100, f); this.stop(); this.add({ x: f.x, y: 0, z: f.z, emit: { k: 'burn', s: 2.5, rate: 8 } }); }
        break;
      }
    }
    this.shells = this.shells.filter(s => !s.dead); this.progress = 1 - this.left / this.goal;
    if (!this.left) { this.score += Math.max(0, Math.round(1000 - this.t * 6)); this.win(`Zone cleared in ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  hud() { return [['Enemy', this.left], ['Time', fmtTime(this.t)]]; }
  bot() {
    const f = nearest(this.foes, this.me); if (!f) return inp();
    const lead = { x: f.x + Math.sin(f.ry) * 5 * dist(f, this.me) / 130, z: f.z + Math.cos(f.ry) * 5 * dist(f, this.me) / 130 }, s = steerDrive(this.me, lead);
    return inp({ x: s.x, y: dist(f, this.me) > 60 ? 1 : 0, a: Math.abs(s.err) < .05 });
  }
}

// ------------------------------------------------------------------ TheDead
export class TheDead extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.thedead; this.song = 'thedead'; this.goal = this.n(K.goal, 2);
    this.world = { env: 'night', shadow: 25, weather: 'motes', ground: { h: flatHills(30, 20, 3), kind: 'grass', size: 300, over: { b: 'dirt', ta: [.7, .8, .6], tb: [.8, .75, .7] } }, lamps: [{ x: -12, y: 4, z: 0, I: 30, d: 24, c: 0xffc890 }, { x: 6, y: 6, z: -4, I: 22, d: 30, c: 0x90e0a0 }], minLamps: 1, envOver: { I: 1.6, look: { exp: 2.3 } } };
    for (let i = 0; i < 40; i++) this.prop('grave', this.r.range(-14, 20), this.r.sym(11), { ry: -Math.PI / 2 + this.r.sym(.3), rx: this.r.sym(.15) });
    dress(this, ['deadtree', 'deadtree', 'rock2'], 50, 20, 60); for (let z = -12; z <= 12; z += 3) this.prop('fence', -17, z, { ry: Math.PI / 2 });
    this.me = this.add({ p: 'soldier', x: -14, z: 0, ry: Math.PI / 2, hold: 'rifle', upper: 'gun', tint: '#6080c0' });
    this.world.people = true; this.setHp(K.lives); this.kills = 0; this.foes = []; this.shots = []; this.spawn = .5; this.cd = 0;
    this.cam = { mode: 'frame', w: 36, d: 22, tilt: .85, at: [1, 0, 0], fov: 45 };
    this.ctl = { stick: true, a: 'Fire' }; this.peer = { p: 'soldier2' };
    this.say('"If you aspire to making games, you must learn to make-up rules."', 4); this.hint = 'Hold the line. The dead that reach the fence cost a life.';
  }
  step(dt, I) {
    const me = this.me; me.vz = damp(me.vz || 0, -I.y * 12, 15, dt); me.z = clamp(me.z + me.vz * dt, -10, 10);
    if (I.has && I.down) me.z = approach(me.z, clamp(I.gz, -10, 10), 14 * dt);
    me.speed = Math.abs(me.vz) * .4; this.cd -= dt;
    if ((I.a || I.down || I.pa) && this.cd <= 0) { this.cd = .16; this.shots.push({ x: me.x + 1, z: me.z }); this.sfx('shoot', .6); this.fx('flash', me.x + 1, 1.4, me.z, { s: 1.5 }); }
    if ((this.spawn -= dt) <= 0 && this.foes.length < 14) {
      const k = this.kills / this.goal; this.spawn = this.quick ? .4 : lerp(1.5, .7, k);
      const big = !this.quick && this.r() < .15;
      this.foes.push(this.add({ p: big ? 'brute' : 'ghoul', lo: true, x: this.quick ? -4 : 19, z: this.quick ? 0 : this.r.sym(9.5), ry: -Math.PI / 2, hp: big ? 4 : 1, v: this.r.range(2.2, 3.4) * (1 + k * .5) * (big ? .7 : 1), over: 'reach', big }));
      if (this.r() < .3) this.sfx('groan', .5);
    }
    for (const f of this.foes) {
      if (f.dying) { f.ct += dt; if (f.ct > 2.5) f.dead = true; continue; }
      f.x -= f.v * dt; f.speed = f.v;
      if (f.x < -15) { f.dead = true; this.hurt(1, 'The dead overran the fence.'); this.hurtT = .2; }
    }
    for (const s of this.shots) {
      s.x += 45 * dt; this.line([s.x, 1.4, s.z], [s.x - 1.5, 1.4, s.z], '#ffd080', .07);
      for (const f of this.foes) if (!f.dying && !f.dead && Math.abs(f.x - s.x) < 1 && Math.abs(f.z - s.z) < .9) {
        s.x = 99; f.flash = 1; this.fx('burst', f.x, 1.3, f.z, { c: '#80ff80', n: 6, s: .6 });
        if (--f.hp <= 0) { f.dying = true; f.clip = 'die'; f.ct = 0; f.over = undefined; this.kills++; this.award(f.big ? 50 : 20, f); this.sfx('kill', .7); } else { f.x += .4; this.sfx('hit', .5); }
        break;
      }
    }
    this.shots = this.shots.filter(s => s.x < 25); this.foes = this.foes.filter(f => !f.dead);
    this.progress = this.kills / this.goal;
    if (this.kills >= this.goal) { this.score += this.hp * 100; this.win(`You held the fence. ${this.kills} laid to rest.`, this.hp >= 5 ? 3 : this.hp >= 3 ? 2 : 1); }
  }
  hud() { return [['Laid to rest', `${this.kills}/${this.goal}`]]; }
  bot() { let f = null; for (const q of this.foes) if (!q.dying && (!f || q.x < f.x)) f = q; return f ? inp({ y: clamp(-(f.z - this.me.z) * 2, -1, 1), a: Math.abs(f.z - this.me.z) < .6 }) : inp(); }
}

// ------------------------------------------------------------------ Titanium
export class Titanium extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.titanium; this.L = this.n(K.lengthM, 80); const W = this.W = 55;
    const h = (x, z) => (fbm(x * .02, z * .02, 2, 5) - .5) * 1.5 + smooth((Math.abs(x) - 90) / 150) * ridged(x * .006, z * .006, 4, 5) * 160;
    this.world = { env: 'desert', shadow: 90, ground: { h, kind: 'desert', size: 3200, cz: -this.L / 2, detail: 1.2 }, envOver: { look: { fog: [.0005, .01, 0, 2000], shaft: 0 } } };
    for (let i = 0; i < 300 * this.L / K.lengthM + 20; i++) this.prop(this.r.pick(['acacia', 'bush', 'rock2', 'drybush', 'boulder']), this.r.sym(130), -this.r() * (this.L + 200) + 50, { s: this.r.range(1, 2.2), ry: this.r() * 6, lod: 1 });
    this.blds = [];
    for (let i = 0; i < 14 * this.L / K.lengthM; i++) { const x = this.r.sym(W), z = -100 - this.r() * (this.L - 150); this.blds.push(this.add({ m: 'apartments', x, z, y: h(x, z) - .5, ry: this.r() * 3, s: .8 })); }
    this.units = []; const groups = this.quick ? 1 : K.groups;
    for (let g = 0; g < groups; g++) {
      const gz = this.quick ? -90 : -150 - g * (this.L - 250) / groups, side = g % 2 ? 1 : -1, gx = side * this.r.range(10, 30);
      for (let i = 0; i < K.foes * 2; i++) { const tank = i % 9 === 0; this.units.push(this.add({ m: tank ? 'tank' : 'fig', tank, x: gx + this.r.sym(16), z: gz - 20 + this.r.sym(14), s: tank ? 1.3 : 2.4, tint: '#d04030', gait: 5, hp: tank ? 6 : 1, g })); }
      for (let i = 0; i < K.friends; i++) this.units.push(this.add({ m: 'fig', friend: true, x: -gx + this.r.sym(8), z: gz + 15 + this.r.sym(8), s: 2.4, tint: '#30c0ff', gait: 5, hp: 3, g }));
    }
    for (const u of this.units) u.y = h(u.x, u.z);
    this.me = this.add({ m: 'warthog', x: 0, y: 30, z: 0, ry: Math.PI, vx: 0 });
    this.shots = []; this.missiles = 4; this.cd = 0; this.kills = 0; this.assists = 0; this.ff = 0; this.fired = 0; this.tick8 = 0;
    this.cam = { mode: 'fixed', pos: [0, 110, 60], at: [0, 0, -40], fov: 50, snap: true };
    this.ctl = { stick: true, a: 'Guns', b: 'Missile' }; this.peer = { m: 'warthog' };
    this.hint = 'Sweep side to side while firing. Protect the blue squads; each survivor is worth 250.';
    this.say('Close air support: spare the blue squads', 3);
  }
  get friends() { return this.units.filter(u => u.friend && !u.dead).length; }
  kill(u, mine) {
    u.dead = true;
    if (u.friend) { if (mine) { this.ff++; this.say('Friendly fire! −100', 1.2); this.sfx('alarm'); } }
    else if (mine) { this.kills++; if (u.tank) this.fx('pts', u.x, 3, u.z, { v: 30 }); } else this.assists++;
    if (mine) this.fx(u.tank ? 'boom' : 'burst', u.x, u.y + 1, u.z, u.tank ? { s: 2.5 } : { c: '#ffb070', s: 2, n: 8 });
    if (u.tank && mine) this.sfx('boom', .7);
  }
  total() { const P = this.K.pts; return Math.round(P.kill * 4 * this.kills + P.assist * 4 * this.assists + P.ff * this.ff + P.bullet * this.fired * .2 + P.perSec * .3 * this.t); }
  step(dt, I) {
    const K = this.K, me = this.me;
    me.vx = damp(me.vx, I.x * 45, 6, dt); me.x = clamp(me.x + me.vx * dt, -this.W, this.W); me.z -= K.mps * dt;
    me.ry = Math.PI - me.vx / 45 * .26; me.rz = me.vx / 45 * .6;
    const aim = { x: me.x + me.vx * .5, z: me.z - 55 };
    this.cd -= dt;
    if ((I.a || I.down) && this.cd <= 0) { this.cd = .07; this.fired++; this.shots.push({ x: me.x, y: me.y - 1, z: me.z - 8, tx: aim.x + this.r.sym(3), tz: aim.z + this.r.sym(3), t: 0 }); if (this.fired % 2) this.sfx('brrt', .5); }
    if (I.pb) { if (this.missiles > 0) { this.missiles--; this.shots.push({ x: me.x + (this.missiles % 2 ? 4 : -4), y: me.y - 1, z: me.z, tx: aim.x, tz: aim.z - 10, t: 0, msl: true }); this.sfx('missile'); } else this.sfx('no'); }
    for (const s of this.shots) {
      s.t += dt / (s.msl ? .6 : .3); const k = Math.min(1, s.t), x = lerp(s.x, s.tx, k), y = lerp(s.y, 0, k), z = lerp(s.z, s.tz, k);
      this.line([x, y, z], [lerp(s.x, s.tx, Math.max(0, k - .25)), lerp(s.y, 0, Math.max(0, k - .25)), lerp(s.z, s.tz, Math.max(0, k - .25))], s.msl ? '#ffffff' : '#ffc060', s.msl ? .5 : .25);
      if (k < 1) continue; s.done = true; const R = s.msl ? 22 : 4.5;
      if (s.msl) { this.fx('boom', s.tx, 2, s.tz, { s: 5 }); this.sfx('boom'); this.shake(.5); for (const b of this.blds) if (!b.dead && Math.hypot(b.x - s.tx, b.z - s.tz) < 25) { b.dead = true; this.fx('boom', b.x, 6, b.z, { s: 6 }); this.add({ x: b.x, y: 0, z: b.z, emit: { k: 'burn', s: 6, rate: 6 } }); } }
      else if (this.r() < .4) this.fx('dust', s.tx, 0, s.tz, { n: 1, s: 3 });
      for (const u of this.units) if (!u.dead && Math.abs(u.z - s.tz) < R && Math.hypot(u.x - s.tx, u.z - s.tz) < R) { u.hp -= s.msl ? 9 : 1; u.flash = 1; if (u.hp <= 0) this.kill(u, true); }
    }
    this.shots = this.shots.filter(s => !s.done);
    // ground fight, a slice at a time like MenMove
    this.tick8++;
    this.units.forEach((u, i) => {
      if (u.dead) return;
      const vis = u.z < me.z + 40 && u.z > me.z - 220; u.hide = !vis; if (!vis) return;
      if ((i + this.tick8) % 8 === 0) { u.foe = nearest(this.units, u, q => !!q.friend !== !!u.friend && q.g === u.g); }
      const f = u.foe;
      if (f && !f.dead) {
        const d = dist(u, f); u.ry = yawTo(u, f);
        if (d > 6) { const v = u.friend ? 1.5 : 2.6; u.x += Math.sin(u.ry) * v * dt; u.z += Math.cos(u.ry) * v * dt; u.speed = v; } else u.speed = 0;
        if (d < 30 && this.r() < dt * .5) { this.fx('beam', 0, 0, 0, { a: [u.x, 2, u.z], b: [f.x, 2, f.z], c: u.friend ? '#60c0ff' : '#ff6040', w: .15 }); if (this.r() < (u.friend ? .5 : .12)) { f.hp -= 1; if (f.hp <= 0) this.kill(f, false); } }
      } else u.speed = 0;
      if (u.friend) this.circle(u.x, u.y + .5, u.z, 2.2, '#30c0ff', .2, 8);
    });
    this.circle(aim.x, 1, aim.z, 4, '#ffe080', .3, 16);
    this.cam.pos = [me.x * .4, 105, me.z + 55]; this.cam.at = [me.x * .4, 0, me.z - 45];
    this.score = Math.max(0, this.total()); this.progress = clamp(-me.z / this.L, 0, 1);
    if (-me.z >= this.L) {
      const fr = this.friends, tot = Math.max(0, this.total() + fr * K.pts.survive); this.score = tot;
      if (tot >= this.n(K.goal, 0)) this.win(`${fr} friendlies survived. ${this.kills} hostiles destroyed.`, tot > 7500 ? 3 : tot > 5000 ? 2 : 1); else this.lose(`Only ${fr} friendlies made it. Clear the red squads before they close in.`);
    }
  }
  hud() { return [['Friends', this.friends], ['Kills', this.kills], ['Friendly fire', this.ff], ['Missiles', this.missiles], bar('Route', this.progress)]; }
  bot() {
    const me = this.me; let t = null, bd = 1e9;
    for (const u of this.units) if (!u.dead && !u.friend) { const dz = me.z - 55 - u.z; if (dz > -8 && dz < 50) { const d = Math.abs(u.x - me.x) + Math.abs(dz); if (d < bd && !this.units.some(f => f.friend && !f.dead && dist(f, u) < 9)) { bd = d; t = u; } } }
    if (!t) return inp();
    const dx = t.x - me.x; return inp({ x: clamp(dx * .2, -1, 1), a: Math.abs(t.x - (me.x + me.vx * .5)) < 5 && Math.abs(me.z - 62 - t.z) < 8 });
  }
}

// ------------------------------------------------------------------ X-Caliber
export class XCaliber extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.xcaliber; this.levels = this.n(K.levels, 1);
    this.world = { env: 'space', shadow: 60, set: 'planet', envOver: { az: 180, el: 30 } };
    for (let i = 0; i < 28; i++) { const a = this.r() * TAU, d = this.r.range(70, 160); this.prop('asteroid', Math.sin(a) * d, Math.cos(a) * d, { y: this.r.range(-90, -30), s: this.r.range(2, 7), rx: a, ry: a * 2 }); }
    this.me = this.add({ m: 'starship', vx: 0, vz: 0, w: 0, s: .8, ry: Math.PI, tint: '#80b0ff' }); this.setHp(K.hp);
    this.level = 0; this.shots = []; this.cd = 0; this.storm = K.stormEverySec * .6; this.walkT = 0; this.fuse = 1; this.raw = 0;
    this.cam = { mode: 'frame', w: 110, d: 75, tilt: 1.15, at: [0, 0, 0], fov: 45 };
    this.ctl = { stick: true, a: 'Fire', b: 'Missile', c: 'Spacewalk' }; this.peer = { m: 'starship', s: .8 };
    this.hint = 'Up thrusts, down stops spin. Antimatter bursts at the end of its fuse. Face away from the sun in a solar storm.';
    this.next();
  }
  next() {
    this.level++; this.foes = []; this.msl = 2;
    const n = this.quick ? 1 : this.level + 1;
    for (let i = 0; i <= (this.quick ? 0 : n); i++) {
      const big = i === n, a = i / (n + 1) * TAU + .5;
      this.foes.push(this.add({ m: 'raider', x: this.quick ? 0 : Math.sin(a) * 50, z: this.quick ? -25 : Math.cos(a) * 34, vx: 0, vz: 0, s: big ? 1.2 : .7, hp: big ? 60 : 20, big, cd: this.r.range(1.5, 3.5), tint: big ? '#ff8040' : '#ff4060' }));
    }
    this.say(this.level === 1 ? 'Level 1 · Face away from the sun in a solar storm' : this.level === 4 ? 'Level 4 · Press down for the anti-spin stabilizer' : `Level ${this.level}`, 3);
  }
  shoot(e, foe, fuse = 1) {
    const v = foe ? 38 : 60, a = e.ry + (foe ? this.r.sym(.12) : 0);
    this.shots.push({ x: e.x + Math.sin(a) * 4, z: e.z + Math.cos(a) * 4, vx: Math.sin(a) * v + e.vx * .5, vz: Math.cos(a) * v + e.vz * .5, t: foe ? 1.8 : fuse * .75, foe });
  }
  dmg(f, d) {
    f.hp -= d; f.flash = 1;
    if (f.hp <= 0 && !f.dead) { f.dead = true; this.fx('boom', f.x, 0, f.z, { s: f.big ? 3 : 1.8, ground: false }); this.sfx('boom'); this.award((f.big ? 300 : 100) * this.level, f); this.stop(50); }
  }
  step(dt, I) {
    const K = this.K, me = this.me;
    if (I.key === '+' || I.key === '=') { this.fuse = Math.min(1.6, this.fuse + .2); this.say(`Fuse ${this.fuse.toFixed(1)}`, .8); }
    if (I.key === '-') { this.fuse = Math.max(.4, this.fuse - .2); this.say(`Fuse ${this.fuse.toFixed(1)}`, .8); }
    if (I.pc && !this.walkT) { if (this.hp < this.maxHp || this.msl < 2) { this.walkT = K.walkSec; this.astro = this.add({ p: 'astro', s: 2, clip: 'float' }); this.sfx('confirm'); this.say('Spacewalk: repairing', 2); } else this.sfx('no'); }
    if (this.walkT > 0) {
      this.walkT -= dt; const k = Math.sin((1 - this.walkT / K.walkSec) * Math.PI) * 6; Object.assign(this.astro, { x: me.x + Math.cos(me.ry) * k, z: me.z - Math.sin(me.ry) * k, y: 1, ry: this.t });
      this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
      if (this.walkT <= 0) { this.walkT = 0; this.astro.dead = true; this.msl = 2; }
    }
    const ctl = !this.walkT;
    me.w += (ctl ? -I.x : 0) * 9 * dt; me.w *= Math.exp(-(I.y < -.3 ? 8 : 3.5) * dt); me.ry = wrap(me.ry + me.w * dt);
    const th = ctl && I.y > .3; if (th) { me.vx += Math.sin(me.ry) * 28 * dt; me.vz += Math.cos(me.ry) * 28 * dt; }
    me.emit = th ? { k: 'jet', back: 4, s: 1.6, rate: 60, c: '#60a0ff' } : null;
    this.cd -= dt;
    if (ctl && (I.a || I.pa) && this.cd <= 0) {
      this.cd = .3; let fuse = this.fuse;
      // without manual fusing, time the burst for the nearest ship ahead
      if (this.fuse === 1) { let bd = 1e9; for (const f of this.foes) if (!f.dead && Math.abs(wrap(yawTo(me, f) - me.ry)) < .25) bd = Math.min(bd, dist(f, me)); if (bd < 1e9) fuse = clamp(bd / 45, .3, 1.8); }
      this.shoot(me, false, fuse); this.sfx('laser', .6);
    }
    if (ctl && I.pb) { const f = nearest(this.foes, me); if (this.msl > 0 && f) { this.msl--; this.shots.push({ x: me.x, z: me.z, vx: Math.sin(me.ry) * 30, vz: Math.cos(me.ry) * 30, t: 4, home: f }); this.sfx('missile'); } else this.sfx('no'); }
    // solar storm from -x
    this.storm -= dt;
    if (this.storm < 3 && this.storm > 0 && !this.warned && !this.quick) { this.warned = true; this.say('Solar storm coming! Face away from the sun ▶', 3); this.sfx('alarm'); }
    const storming = !this.quick && this.storm <= 0;
    if (storming) {
      for (let i = 0; i < 6; i++) { const x = ((this.t * 120 + i * 37) % 140) - 70, z = ((i * 53 + Math.floor(this.t * 2) * 17) % 80) - 40; this.line([x, 0, z], [x + 14, 0, z], '#ffa040', .25); }
      if (Math.sin(me.ry) < .3) { this.hp -= 8 * dt * (this.assist ? .5 : 1); me.flash = .5; if (this.r() < .1) this.fx('hurt', 0, 0, 0, { v: .1 }); }
      if (this.storm < -K.stormSec) { this.storm = K.stormEverySec * this.r.range(.7, 1.3); this.warned = false; }
    }
    this.storming = storming;
    for (const f of this.foes) {
      if (f.dead) continue; const d = dist(f, me);
      f.ry = turnTo(f.ry, yawTo(f, me) + (d < 20 ? 1.2 : 0), 1.6 * dt);
      const acc = this.quick ? 0 : f.big ? 6 : 10; f.vx += Math.sin(f.ry) * acc * dt; f.vz += Math.cos(f.ry) * acc * dt;
      if ((f.cd -= dt) <= 0 && !this.quick && d < 60) { f.cd = this.r.range(3, 5) / (1 + this.level * .12); this.shoot(f, true); this.sfx('laser2', .3); }
    }
    for (const e of [me, ...this.foes]) {
      e.vx *= Math.exp(-.5 * dt); e.vz *= Math.exp(-.5 * dt); e.x += e.vx * dt; e.z += e.vz * dt;
      if (Math.abs(e.x) > 58) { e.x = Math.sign(e.x) * 58; e.vx *= -.6; } if (Math.abs(e.z) > 40) { e.z = Math.sign(e.z) * 40; e.vz *= -.6; }
    }
    for (const s of this.shots) {
      if (s.home) { if (s.home.dead) s.home = nearest(this.foes, s) || s.home; const a = yawTo(s, s.home); s.vx = damp(s.vx, Math.sin(a) * 55, 4, dt); s.vz = damp(s.vz, Math.cos(a) * 55, 4, dt); }
      s.x += s.vx * dt; s.z += s.vz * dt; s.t -= dt;
      this.line([s.x, 0, s.z], [s.x - s.vx * .06, 0, s.z - s.vz * .06], s.foe ? '#ff4060' : s.home ? '#ffffff' : '#60ffd0', s.home ? .5 : .35);
      if (s.foe) { if (dist(s, me) < 3) { s.t = -1; s.done = true; this.hurt(6, 'Your ship broke apart. Strafe while you shoot.'); this.fx('spark', me.x, 0, me.z, { n: 15, s: 2 }); } if (s.t <= 0) s.done = true; continue; }
      const hit = this.foes.find(f => !f.dead && dist(f, s) < (f.big ? 6 : 4));
      if (hit || s.t <= 0) {
        s.done = true; this.fx('burst', s.x, 0, s.z, { c: '#60ffd0', s: 3, n: 16 }); this.fx('ring', s.x, 0, s.z, { c: '#60ffd0', s: 3 });
        for (const f of this.foes) if (!f.dead && dist(f, s) < 9) this.dmg(f, s.home ? 40 : f === hit ? 12 : 7);
      }
    }
    this.shots = this.shots.filter(s => !s.done);
    if (this.hp <= 0) { this.hp = 0; this.lose('The solar storm burned through the hull. Turn your back to the sun.'); }
    const alive = this.foes.filter(f => !f.dead).length; this.progress = (this.level - (alive ? 1 : 0)) / this.levels;
    if (!alive && !this.wait) {
      if (this.level >= this.levels) { this.score += Math.round(this.hp) * 10; this.win(this.levels > 1 ? `All ${this.levels} waves cleared.` : 'Wave cleared.', this.hp > 70 ? 3 : this.hp > 35 ? 2 : 1); }
      else { this.wait = true; this.after(1.5, () => { this.wait = false; this.hp = Math.min(this.maxHp, this.hp + 25); this.next(); }); }
    }
  }
  hud() { return [['Level', `${this.level}/${this.levels}`], ['Missiles', this.msl], ['Storm', this.storming ? 'NOW' : `${Math.ceil(this.storm)}s`]]; }
  bot() {
    const me = this.me; if (this.walkT) return inp();
    if (!this.quick && this.storm < 1.5) { const e = wrap(Math.PI / 2 - me.ry); return inp({ x: clamp(-e * 3 + me.w, -1, 1) }); }
    const f = nearest(this.foes, me); if (!f) return inp();
    const d = dist(f, me), lead = { x: f.x + f.vx * d / 60, z: f.z + f.vz * d / 60 }, e = wrap(yawTo(me, lead) - me.ry);
    return inp({ x: clamp(-e * 4 + me.w * .8, -1, 1), y: d > 40 || (this.t % 4 < 1 && d > 20) ? 1 : 0, a: Math.abs(e) < .15 && d < 70, pb: f.big && this.msl > 0 && this.t % 2 < .02, pc: this.hp < 40 && d > 30 });
  }
}

// ------------------------------------------------------------------ FlatTops
export class FlatTops extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.flattops;
    this.world = { env: 'sea', shadow: 250, far: 6000, water: { y: 0, size: 8000, scale: 2, deep: [.01, .05, .1], shallow: [.03, .14, .2] }, set: 'islands' };
    this.ships = []; this.planes = []; this.torps = []; this.speedK = 1;
    for (const side of [0, 1]) {
      const sx = side ? 1 : -1;
      const cv = this.ship('carrier', side, sx * 260, this.r.sym(60));
      for (let i = 0; i < (this.quick ? 0 : 2); i++) this.ship('cruiser', side, sx * 170, (i ? 1 : -1) * 110);
      for (let q = 0; q < K.squadrons; q++) for (let i = 0; i < 3; i++) this.planes.push(this.add({ m: 'fighter', side, q, i, host: cv, x: cv.x, y: 12, z: cv.z, s: 1.8, hide: true, st: 'park', hp: 30, fuel: K.fuelSec, torp: 1, spin: 1, tint: TEAM[side] }));
      if (side) this.foeCv = cv; else this.me = cv;
    }
    if (this.quick) { this.foeCv.x = -120; this.foeCv.hp = 20; }
    this.order = null; this.aiT = 6;
    this.cam = { mode: 'frame', w: 680, d: 420, tilt: 1.0, at: [0, 0, 0], fov: 45 };
    this.ctl = { stick: true, a: 'Launch', b: 'Recall', c: 'Speed', pointer: true }; this.cur = { x: 100, z: 0 };
    this.hint = 'Launch a squadron, then click where it should strike. Squadrons fly home to refuel and rearm.';
    this.say('Sink the enemy fleet', 3);
  }
  ship(m, side, x, z) { const s = this.add({ m, side, x, z, ry: side ? -Math.PI / 2 : Math.PI / 2, hp: m === 'carrier' ? 300 : 160, max: m === 'carrier' ? 300 : 160, v: m === 'carrier' ? 5 : 8, hd: side ? -Math.PI / 2 : Math.PI / 2, spin: 1, tint: TEAM[side], emit: { k: 'wake', s: 14, back: 50, rate: 4, y: .5 } }); this.ships.push(s); return s; }
  launch(side) {
    const q = [0, 1, 2].find(q => this.planes.some(p => p.side === side && p.q === q && p.st === 'park' && !p.dead && p.fuel > 10));
    if (q === undefined) return false;
    for (const p of this.planes) if (p.side === side && p.q === q && p.st === 'park' && !p.dead) Object.assign(p, { st: 'fly', hide: false, x: p.host.x, z: p.host.z, y: 14, ry: p.host.ry, delay: p.i * .5 });
    if (!side) this.sfx('launch'); return true;
  }
  hurtShip(s, d) {
    if (s.dead) return; s.hp -= d; s.flash = .6;
    if (s.hp < s.max * .5) s.burn ||= this.add({ x: s.x, y: 12, z: s.z, emit: { k: 'burn', s: 8, rate: 8 } });
    if (s.hp <= 0) { s.dead = true; if (s.burn) s.burn.dead = true; this.fx('boom', s.x, 10, s.z, { s: 10, ground: false }); this.fx('splash', s.x, 0, s.z, { s: 8 }); this.sfx('boom'); if (s.side) this.award(s.m === 'carrier' ? 1000 : 400, s); for (const p of this.planes) if (p.host === s && p.st === 'park') p.dead = true; }
  }
  step(dt, I) {
    const c = cursor(this, I, dt, 340, 220, 300);
    if (I.click) { this.order = { x: c.x, z: c.z }; this.fx('ring', c.x, 2, c.z, { s: 12, c: '#60e0ff' }); this.sfx('click'); if (!this.planes.some(p => !p.side && p.st === 'fly')) this.launch(0); }
    if (I.pa || I.rclick) { if (!this.launch(0)) { this.sfx('no'); this.say('No squadron ready', 1); } if (I.pa && c.kb) this.order = { x: c.x, z: c.z }; }
    if (I.pb) { for (const p of this.planes) if (!p.side && p.st === 'fly') p.st = 'home'; this.order = null; this.sfx('click'); }
    if (I.pc || I.key === '+' || I.key === '=') this.speedK = this.speedK >= 3 ? 1 : this.speedK + 1;
    if (I.key === '-') this.speedK = Math.max(1, this.speedK - 1);
    for (let i = 0; i < this.speedK; i++) this.sim(dt);
    this.circle(c.x, 2, c.z, 12, '#ffffff', 1, 16);
    if (this.order) this.circle(this.order.x, 2, this.order.z, 25, '#60e0ff', 1.5, 24);
    for (const s of this.ships) if (!s.dead) { this.tag(`${s.side ? '▼' : '▲'} ${Math.ceil(s.hp / s.max * 100)}%`, s.x, 45, s.z, s.side ? 'foe' : 'ally'); if (s.burn) { s.burn.x = s.x; s.burn.z = s.z; } }
    const foes = this.ships.filter(s => s.side), mine = this.ships.filter(s => !s.side && !s.dead);
    this.progress = 1 - foes.reduce((a, s) => a + Math.max(0, s.hp), 0) / foes.reduce((a, s) => a + s.max, 0);
    if (foes.every(s => s.dead)) { this.score += mine.length * 300; this.win('The enemy fleet is on the bottom.', mine.length === 3 ? 3 : mine.length === 2 ? 2 : 1); }
    else if (!mine.length || (this.me.dead && !this.planes.some(p => !p.side && !p.dead))) this.lose('Your carrier went down. Keep a squadron close to intercept torpedo planes.');
  }
  sim(dt) {
    const K = this.K;
    if ((this.aiT -= dt) <= 0 && !this.quick) { this.aiT = 9; this.launch(1); }
    for (const s of this.ships) {
      if (s.dead) continue;
      const f = nearest(this.ships, s, q => q.side !== s.side); if (!f) continue; const d = dist(s, f);
      if (s.m === 'cruiser') s.hd = yawTo(s, f) + (d < 130 ? 1.3 : 0); else if (Math.abs(s.x) > 300 || Math.abs(s.z) > 180 || this.r() < dt * .1) s.hd = yawTo(s, { x: (s.side ? 1 : -1) * 240, z: this.r.sym(120) });
      s.ry = turnTo(s.ry, s.hd, .3 * dt); s.x += Math.sin(s.ry) * s.v * dt; s.z += Math.cos(s.ry) * s.v * dt;
      if (d < 170) { this.hurtShip(f, (s.m === 'cruiser' ? 4 : 1.5) * dt); if (this.r() < dt * 3) { this.fx('beam', 0, 0, 0, { a: [s.x, 15, s.z], b: [f.x, 8, f.z], c: '#ffc080', w: 1, life: .15 }); this.fx('flash', s.x, 15, s.z, { s: 8 }); } }
      const p = nearest(this.planes, s, q => q.side !== s.side && q.st !== 'park');
      if (p && dist(p, s) < 90) { p.hp -= 5 * dt; if (this.r() < dt * 4) this.fx('beam', 0, 0, 0, { a: [s.x, 15, s.z], b: [p.x, p.y, p.z], c: '#ffe0a0', w: .6 }); }
    }
    for (const p of this.planes) {
      if (p.dead) continue;
      if (p.st === 'park') { p.fuel = Math.min(K.fuelSec, p.fuel + dt * 6); p.hp = Math.min(30, p.hp + dt * 5); if (p.fuel >= K.fuelSec * .8) p.torp = 1; continue; }
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.fuel -= dt; if (p.hp <= 0 || p.fuel <= 0) { p.dead = true; this.fx('boom', p.x, p.y, p.z, { s: 3, ground: false }); if (p.side) this.award(50); continue; }
      const ef = nearest(this.planes, p, q => q.side !== p.side && q.st !== 'park'), es = nearest(this.ships, !p.side && this.order ? this.order : p, q => q.side !== p.side);
      let goal;
      if (p.st === 'fly' && (p.fuel < dist(p, p.host) / 70 + 3 || (!p.torp && !(ef && dist(ef, p) < 100)))) p.st = 'home';
      if (p.st === 'home') { if (p.host.dead) p.st = 'fly'; goal = p.host; if (dist(p, p.host) < 20) { p.st = 'park'; p.hide = true; continue; } }
      if (p.st === 'fly') {
        if (ef && dist(ef, p) < 110) goal = ef;
        else if (!p.side && this.order && !(es && dist(es, this.order) < 120)) goal = this.order;
        else goal = es || p.host;
      }
      const off = { x: goal.x + (p.i - 1) * 12, z: goal.z + (p.i - 1) * 12 }, want = yawTo(p, off), err = wrap(want - p.ry);
      p.ry = turnTo(p.ry, want, 2.2 * dt); p.rz = damp(p.rz || 0, clamp(-err, -1, 1), 4, dt);
      p.x += Math.sin(p.ry) * 70 * dt; p.z += Math.cos(p.ry) * 70 * dt; p.y = damp(p.y, p.st === 'home' && dist(p, p.host) < 100 ? 16 : 45 + p.i * 5, 1.5, dt);
      if (ef && dist(ef, p) < 45 && Math.abs(wrap(yawTo(p, ef) - p.ry)) < .6) { ef.hp -= (p.side ? 9 : 13) * dt; if (this.r() < dt * 8) this.fx('beam', 0, 0, 0, { a: [p.x, p.y, p.z], b: [ef.x, ef.y, ef.z], c: TEAM[p.side], w: .6 }); }
      if (p.torp && es && p.st === 'fly' && dist(es, p) < 90) { p.torp = 0; this.torps.push(this.add({ m: 'torpedo', x: p.x, y: 1, z: p.z, s: 3, tgt: es, side: p.side, emit: { k: 'wake', s: 5, rate: 15 } })); if (!p.side) this.sfx('drop', .5); }
    }
    for (const t of this.torps) {
      if (t.tgt.dead) { t.dead = true; continue; }
      t.ry = yawTo(t, t.tgt); t.x += Math.sin(t.ry) * 60 * dt; t.z += Math.cos(t.ry) * 60 * dt;
      if (dist(t, t.tgt) < 15) { t.dead = true; this.fx('splash', t.x, 0, t.z, { s: 6 }); this.fx('boom', t.x, 5, t.z, { s: 4, ground: false }); this.sfx('boom', .6); this.hurtShip(t.tgt, t.side ? 14 : 24); }
    }
    this.torps = this.torps.filter(t => !t.dead);
  }
  hud() { const r = s => this.planes.filter(p => p.side === s && !p.dead).length; return [['Your planes', r(0)], ['Ready', this.planes.filter(p => !p.side && !p.dead && p.st === 'park' && p.fuel > 10).length], ['Enemy planes', r(1)], ['Speed', this.speedK + '×']]; }
  bot() {
    const f = this.ships.find(s => s.side && !s.dead); if (!f || Math.floor(this.t * 60) % 60) return inp();
    return this.planes.some(p => !p.side && !p.dead && p.st === 'park' && p.fuel > 30) && this.order ? inp({ pa: true }) : clickAt(f.x, f.z);
  }
}

// ------------------------------------------------------------------ BigGuns
export class BigGuns extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.bigguns; this.goal = this.n(K.targets, 1);
    const s = this.seed, prof = x => (fbm(x * .018, 3.3, 4, s) - .5) * 34 * smooth((x + 60) / 30);
    this.prof = prof;
    const h = (x, z) => prof(x) + (z < -15 ? smooth((-z - 15) / 80) * (fbm(x * .01, z * .01, 4, s) * 50 + 5) : 0) - (z > 15 ? (z - 15) * .3 : 0);
    this.world = { env: 'golden', shadow: 80, ground: { h, kind: 'grass', size: 700, detail: 1.4 }, envOver: { az: 60, el: 22, look: { fog: [.0008, .02, 0, 1500] } } };
    for (let i = 0; i < 120; i++) this.prop(this.r.pick(['pine', 'oak', 'bush', 'rock2']), this.r.range(-150, 150), this.r.range(-120, -14), { s: this.r.range(.8, 1.6), ry: this.r() * 6, lod: 1 });
    this.me = this.add({ m: 'cannon', x: -60, y: prof(-60), z: 0, ry: Math.PI / 2, s: 1.3, aim: .6 });
    this.ang = .7; this.pow = .8; this.fast = this.quick ? 6 : 1; this.wind = this.quick ? 0 : this.r.sym(K.wind); this.shellsLeft = K.shells; this.left = this.goal;
    this.targets = [];
    for (let i = 0; i < this.goal; i++) { const x = this.quick ? -20 : -15 + i * (85 / this.goal) + this.r.sym(5); this.targets.push(this.add({ m: i % 2 ? 'tank' : 'bunker', x, y: prof(x) - .3, z: 0, ry: -Math.PI / 2, s: 1.1, tint: '#b04a3a' })); }
    this.cam = sideCam(145, 70, [5, 14, 0], { tilt: .1 }); this.pickPlane = { axis: 'z', at: 0 };
    this.ctl = { stick: true, a: 'Fire', pointer: true }; this.hint = 'Left and right set the angle, up and down the powder. Mind the wind.';
    this.motes = Array.from({ length: 30 }, () => [this.r.range(-70, 80), this.r.range(0, 50)]);
    this.say('Terry\'s advice: "Write games, don\'t play them."', 3);
  }
  launchV(a = this.ang, p = this.pow) { const v = this.K.muzzleMps * (.45 + .75 * p); return { x: this.me.x + Math.cos(a) * 6, y: this.me.y + 1.7 + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v }; }
  fly(s, dt) { s.vy -= this.K.gravity * dt; s.vx += this.wind * dt; s.x += s.vx * dt; s.y += s.vy * dt; return s.y <= this.prof(s.x) || s.x > 140 || s.x < -140; }
  step(dt, I) {
    const K = this.K;
    this.ang = clamp(this.ang - I.x * .6 * this.fast * dt, .05, 1.5); this.pow = clamp(this.pow + I.y * .4 * this.fast * dt, 0, 1);
    if (I.has && I.down && !I.kb) { const dx = I.gx - this.me.x, dy = I.gy - this.me.y; if (dx > 2) { this.ang = clamp(Math.atan2(dy, dx), .05, 1.5); this.pow = clamp(Math.hypot(dx, dy) / 60, 0, 1); } }
    this.me.aim = this.ang; this.me.x = damp(this.me.x, -60, 6, dt);
    if (I.pa && !this.shell && this.shellsLeft > 0) {
      this.shellsLeft--; this.shell = this.add({ ...this.launchV(), m: 'gloworb', s: .9, tint: '#ffb060', z: 0, emit: { k: 'trail', s: .6, rate: 60 }, noShadow: true });
      this.me.x = -61.5; this.sfx('cannon'); this.shake(.35); this.fx('flash', this.shell.x, this.shell.y, 0, { s: 5 }); this.fx('smoke', this.shell.x, this.shell.y, 0, { s: 2 });
    } else if (I.pa) this.sfx('no');
    if (!this.shell) { const s = this.launchV(); let px = s.x, py = s.y; for (let i = 0; i < 40; i++) { const end = this.fly(s, .04); if (i % 2) this.line([px, py, 0], [s.x, s.y, 0], '#ffe0a0', .15); px = s.x; py = s.y; if (end) break; } }
    else if (this.fly(this.shell, dt)) {
      const s = this.shell; s.dead = true; this.shell = null;
      if (Math.abs(s.x) < 140) {
        this.fx('boom', s.x, s.y + 1, 0, { s: 2.5 }); this.sfx('boom'); let hit = false;
        for (const t of this.targets) if (!t.dead && Math.abs(t.x - s.x) < K.blastM + 1) { t.dead = true; hit = true; this.left--; this.award(200, t); this.add({ x: t.x, y: t.y, z: 0, emit: { k: 'burn', s: 2.5, rate: 10 } }); }
        if (!hit) { const t = nearest(this.targets, s); if (t) this.say(`${Math.abs(Math.round(t.x - s.x))} m ${t.x > s.x ? 'short' : 'long'}`, 1.5); }
      }
      if (!this.quick) this.wind = clamp(this.wind + this.r.sym(1), -K.wind, K.wind);
    }
    for (const m of this.motes) { m[0] += this.wind * 4 * dt; if (m[0] > 80) m[0] = -70; if (m[0] < -70) m[0] = 80; this.line([m[0], m[1], -5], [m[0] - this.wind, m[1], -5], '#807060', .08); }
    for (const t of this.targets) if (!t.dead) this.tag('▼', t.x, t.y + 7, 0, 'foe');
    this.progress = 1 - this.left / this.goal;
    if (!this.left) { this.score += this.shellsLeft * 50; this.win(`Targets destroyed with ${this.shellsLeft} shells to spare.`, this.shellsLeft >= 10 ? 3 : this.shellsLeft >= 5 ? 2 : 1); }
    else if (!this.shellsLeft && !this.shell) this.lose('Out of shells. Watch how far each miss lands and correct.');
  }
  hud() { return [['Angle', Math.round(this.ang * 57.3) + '°'], bar('Powder', this.pow, '#ffb060'), ['Wind', `${this.wind < 0 ? '◀' : '▶'} ${Math.abs(this.wind).toFixed(1)}`], ['Shells', this.shellsLeft], ['Targets', this.left]]; }
  bot() {
    if (this.shell) return inp();
    const t = this.targets.find(q => !q.dead); if (!t) return inp();
    if (!this.sol || this.sol.t !== t || this.sol.n !== this.shellsLeft) {
      let best = { e: 1e9 };
      for (let a = .3; a <= 1.3; a += .1) for (let p = 0; p <= 1; p += .02) { const s = this.launchV(a, p); for (let i = 0; i < 900 && !this.fly(s, 1 / 60); i++); const e = Math.abs(s.x - t.x); if (e < best.e) best = { e, a, p }; }
      this.sol = { ...best, t, n: this.shellsLeft };
    }
    const da = this.sol.a - this.ang, dp = this.sol.p - this.pow;
    if (Math.abs(da) < .004 && Math.abs(dp) < .004) return inp({ pa: true });
    return inp({ x: clamp(-da / .6 / this.fast * 60, -1, 1), y: clamp(dp / .4 / this.fast * 60, -1, 1) });
  }
}
