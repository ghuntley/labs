// Clumsy scuffles, and one stubborn wall.
import { T, FEEL } from './tuning.js';
import { Challenge, IDLE } from './challenge.js';
import { layout, moveBody } from './layouts.js';
import { dampAngle, wrap } from './util.js';

export const BRAWLS = {
  burke: { set: 'lab', foes: [{ who: 'burke', hp: 200, wind: T.foeWindSec }] },
  ibm: { set: 'vault', foes: [{ who: 'ibm', hp: 90, wind: T.foeWindSec + 0.05 }, { who: 'ibm2', hp: 90, wind: T.foeWindSec + 0.15 }] },
  wall: { set: 'bunker', wall: true, need: 10 },
};

export class Brawl extends Challenge {
  constructor(level, o) {
    super('brawl', level, o); const L = this.L = BRAWLS[level];
    this.hp = this.maxHp = T.brawlHp; this.combo = 0; this.comboT = 0; this.buf = 0; this.cool = 0; this.safe = 0; this.counter = 0; this.mercy = 0; this.lull = 0;
    if (L.wall) { this.lay = layout('bunker'); this.p = { x: -0.75, z: 7.8, yaw: -Math.PI / 2, st: 'move', stT: 0, act: 0 }; this.beat = 0; this.hits = 0; this.foes = []; this.need = L.need; return; }
    this.lay = layout(L.set); const [x, z] = this.arena = this.lay.arena;
    this.p = { x: x - 1.5, z: z + 0.8, yaw: 2.2, st: 'move', stT: 0, act: 0, hits: 0, kx: 0, kz: 0, speed: 0 };
    this.foes = L.foes.map((f, i) => ({ ...f, max: f.hp, x: x + 1.5, z: z - 0.8 + i * 1.8, yaw: -1, st: 'move', stT: 0, act: 0, hits: 0, cool: 1.2 + i, kx: 0, kz: 0, speed: 0 }));
    this.total = this.foes.reduce((s, f) => s + f.hp, 0);
  }
  get progress() { return this.L.wall ? this.hits / this.need : 1 - this.foes.reduce((s, f) => s + Math.max(0, f.hp), 0) / this.total; }
  set(o, st) { o.st = st; o.stT = 0; }
  // The wall: strike as the ring closes.
  get ring() { return (this.beat % 1.1) / 1.1; }
  tickWall(dt, inp) {
    const p = this.p; p.stT += dt; this.beat += dt * Math.max(0.7, this.hard);
    if (p.st === 'strike' && p.stT > 0.4) this.set(p, 'move');
    if (!(inp.aP || inp.bP || inp.pick >= 0) || (p.st === 'strike' && p.stT < 0.25)) return;
    const off = Math.abs(this.ring - 0.75), good = off < 0.13 * Math.min(1.6, this.easy);
    p.act++; this.set(p, 'strike');
    this.hits = Math.min(this.need, this.hits + (good ? 1 : 0.34)); this.add(good ? 100 : 30);
    if (good) this.freeze(T.hitStopMs);
    this.emit(good ? 'smash' : 'chip', { x: -2.05, z: 7.8 });
    if (this.hits >= this.need) { this.freeze(T.bigStopMs); this.emit('breach', { x: -2.05, z: 7.8 }); this.win(); }
  }
  tick(dt, inp) {
    if (this.L.wall) return this.tickWall(dt, inp);
    const p = this.p; p.stT += dt; this.cool -= dt; this.safe -= dt; this.counter -= dt; this.mercy -= dt; this.lull -= dt; this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    let mx = inp.mx || 0, mz = -(inp.my || 0); const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const live = this.foes.filter(f => f.hp > 0), dist = f => Math.hypot(f.x - p.x, f.z - p.z), near = live.slice().sort((a, b) => dist(a) - dist(b))[0];
    if (inp.aP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 0.001; else this.buf -= dt;
    if (inp.bP && this.cool <= 0) {
      const dx = ml > 0.2 ? mx : near ? (p.x - near.x) : 0, dz = ml > 0.2 ? mz : near ? (p.z - near.z) : 1, l = Math.hypot(dx, dz) || 1;
      this.dx = dx / l; this.dz = dz / l; this.set(p, 'dash'); this.cool = T.dodgeCoolSec; this.safe = T.dodgeSafeSec; this.emit('dodge');
    } else if (this.buf > 0 && (p.st === 'move' || (p.st === 'strike' && p.stT > 0.2))) {
      this.buf = 0; p.act = this.combo++; this.comboT = T.comboResetSec; this.set(p, 'strike'); this.struck = false; this.emit('swing');
      if (near && FEEL.magnet && dist(near) < T.brawlMagnetM) p.yaw = Math.atan2(near.x - p.x, near.z - p.z); else if (ml > 0.2) p.yaw = Math.atan2(mx, mz);
    }
    p.speed = 0;
    if (p.st === 'dash') { this.go(p, this.dx * T.dodgeMps * dt, this.dz * T.dodgeMps * dt); if (p.stT > T.dodgeSec) this.set(p, 'move'); }
    else if (p.st === 'strike') {
      if (near && p.stT < T.strikeHitSec && dist(near) > T.strikeGapM && dist(near) < T.brawlMagnetM) { const k = Math.min(dist(near) - T.strikeGapM, 10 * dt); this.go(p, Math.sin(p.yaw) * k, Math.cos(p.yaw) * k); }
      if (!this.struck && p.stT >= T.strikeHitSec) {
        this.struck = true;
        if (near && dist(near) < T.strikeReachM) {
          const big = this.counter > 0; near.hp -= T.strikeDmg * (big ? 2 : 1) * Math.min(1.6, this.easy); this.counter = 0; near.hits++;
          near.kx = Math.sin(p.yaw) * T.knockMps; near.kz = Math.cos(p.yaw) * T.knockMps;
          if (near.st !== 'wind' || big || near.hp <= 0) this.set(near, near.hp <= 0 ? 'down' : 'hurt');
          this.add(big ? 100 : 40); this.freeze(near.hp <= 0 || big ? T.bigStopMs : T.hitStopMs); this.emit('hit', { x: near.x, z: near.z, big, down: near.hp <= 0 });
        }
      }
      if (p.stT > T.strikeSec) this.set(p, 'move');
    } else if (p.st === 'hurt') { if (p.stT > 0.3) this.set(p, 'move'); }
    else if (ml > 0.1) { this.go(p, mx * T.brawlMps * dt, mz * T.brawlMps * dt); p.speed = T.brawlMps * Math.min(1, ml); p.yaw = dampAngle(p.yaw, Math.atan2(mx, mz), T.turnRate, dt); }
    else if (near) p.yaw = dampAngle(p.yaw, Math.atan2(near.x - p.x, near.z - p.z), 8, dt);

    let busy = this.foes.filter(f => f.st === 'wind' || f.st === 'act').length;
    for (const f of this.foes) {
      f.stT += dt; f.speed = 0; this.slide(f, dt); if (f.hp <= 0) continue;
      const d = dist(f) || 1, ux = (p.x - f.x) / d, uz = (p.z - f.z) / d; f.cool -= dt;
      if (f.st === 'move') {
        f.yaw = dampAngle(f.yaw, Math.atan2(ux, uz), 8, dt);
        const keep = busy && FEEL.tokens ? 2.6 : 1.3;
        if (d > keep) { this.go(f, ux * T.foeMps * dt, uz * T.foeMps * dt); f.speed = T.foeMps; }
        if (d < 1.9 && f.cool <= 0 && (!FEEL.tokens || (busy < 1 && this.lull <= 0))) { f.act++; f.windT = f.wind * Math.min(1.5, this.easy); this.set(f, 'wind'); busy++; this.emit('wind', { x: f.x, z: f.z }); }
      } else if (f.st === 'wind') {
        if (f.stT < f.windT * 0.6) f.yaw = dampAngle(f.yaw, Math.atan2(ux, uz), 10, dt);
        if (f.stT >= f.windT) {
          this.set(f, 'act'); this.lull = T.foeLullSec; f.cool = T.foeCoolSec * Math.min(1.5, this.easy) + this.r() * 0.5;
          const facing = Math.abs(wrap(Math.atan2(ux, uz) - f.yaw)) < 1.1;
          if (this.safe > 0 && d < 3.5) { this.counter = T.counterSec; if (FEEL.slowMo) this.slow = 0.25; this.add(50); this.emit('evade'); }
          else if (d < 2.1 && facing && this.mercy <= 0) {
            this.hp -= T.foeDmg * this.hard; this.mercy = FEEL.mercy ? 0.6 : 0.2; p.hits++; this.set(p, 'hurt'); p.kx = ux * T.knockMps; p.kz = uz * T.knockMps; this.freeze(T.hitStopMs); this.emit('hurt', { x: p.x, z: p.z });
          }
        }
      } else if ((f.st === 'act' && f.stT > 0.45) || (f.st === 'hurt' && f.stT > 0.3)) this.set(f, 'move');
      if (d < 0.7) this.go(f, -ux * 0.05, -uz * 0.05);
      for (const o of this.foes) if (o !== f && o.hp > 0) { const q = Math.hypot(f.x - o.x, f.z - o.z) || 0.01; if (q < 0.8) this.go(f, (f.x - o.x) / q * dt, (f.z - o.z) / q * dt); }
    }
    this.slide(p, dt);
    // These fights end the way the story ends them.
    if (this.hp <= 0 || this.t > T.brawlMaxSec || !this.foes.some(f => f.hp > 0)) { this.beaten = this.hp <= 0; this.hp = Math.max(0, this.hp); if (this.beaten) this.set(p, 'down'); this.add(this.hp * 5); this.win(); }
  }
  after(dt) { this.p.stT += dt; for (const f of this.foes) { f.stT += dt; f.speed = 0; } if (this.p.st === 'strike' && this.p.stT > 0.4) this.set(this.p, 'move'); }
  slide(o, dt) { if (Math.abs(o.kx) + Math.abs(o.kz) > 0.05) { this.go(o, o.kx * dt, o.kz * dt); const k = Math.exp(-10 * dt); o.kx *= k; o.kz *= k; } }
  go(o, dx, dz) {
    moveBody(this.lay, o, dx, dz, 0.3); const [x, z, R] = this.arena, d = Math.hypot(o.x - x, o.z - z);
    if (d > R) { o.x = x + (o.x - x) / d * R; o.z = z + (o.z - z) / d * R; }
  }
  bot() {
    if (this.L.wall) return Math.abs(this.ring - 0.75) < 0.03 ? { ...IDLE, aP: true } : IDLE;
    const p = this.p, live = this.foes.filter(q => q.hp > 0), w = live.find(q => q.st === 'wind' && Math.hypot(q.x - p.x, q.z - p.z) < 3);
    const f = w || live.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (!f) return IDLE;
    const d = Math.hypot(f.x - p.x, f.z - p.z) || 1, ux = (f.x - p.x) / d, uz = (f.z - p.z) / d;
    if (f.st === 'wind' && f.stT > f.windT - 0.15 && this.cool <= 0) return { ...IDLE, mx: -uz, my: -ux, bP: true };
    if (d > (this.counter > 0 ? 2.8 : 1.5)) return { ...IDLE, mx: ux, my: -uz };
    if ((f.st !== 'wind' || this.counter > 0) && this.t > (this.botT || 0)) { this.botT = this.t + 0.55; return { ...IDLE, aP: true }; }
    return IDLE;
  }
  hud() { return this.L.wall ? { bars: [{ label: 'Opening', v: this.hits, max: this.need, kind: 'good' }], count: 'Strike as the ring closes' } : { bars: [{ label: 'Greg', v: this.hp, max: this.maxHp, kind: 'hp' }], count: this.counter > 0 ? 'Counter now!' : '' }; }
}
