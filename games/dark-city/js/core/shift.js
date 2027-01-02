// Midnight Shift: hold one district against the machines, alone or together.
import { R, block, shift, shiftScore, enc, ACT } from './rules.js';
import { Task, TASKS, steer, aimBot, press } from './tasks.js';
import { handle } from './tuner.js';
import { drive } from './actor.js';
import { F } from './feel.js';
import { clamp, damp, lerp, dist2, yawTo, turnTo, rng } from './util.js';

const STY = ['brownstone', 'victorian', 'tenement', 'theatre', 'hotel', 'mansion'], ALT = ['gothic', 'industrial', 'spire', 'deco', 'chimney', 'office'];

export const district = {
  id: 'district', look: 'midnight', interior: false, amb: 'frozen', music: 'tuning', name: 'The district',
  build(k) {
    const r = rng(21), B = [];
    for (let i = 0; i < R.blocks; i++) { const [x, z] = block(i); B.push({ id: 'k' + i, x, z, w: 16, d: 16, h: 14 + (i * 7) % 16, yaw: Math.atan2(-x, -z), style: STY[i % 6], style2: ALT[(i * 5) % 6], seed: 100 + i, lit: 0.5, fixed: true, walk: true, max: 90 }); }
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, d = 105 + r() * 30; B.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, w: 22, d: 22, h: r.range(40, 120), yaw: a + Math.PI, style: r.pick(['deco', 'gothic', 'office', 'spire', 'tenement']), seed: r.int(1, 1e5), solid: false }); }
    // stepping stones the player may raise freely
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283; B.push({ id: 'p' + i, x: Math.sin(a) * 24, z: Math.cos(a) * 24, w: 6, d: 6, h: 1 + (i % 3) * 2, style: 'industrial', min: 0.5, max: 24, tunable: true, walk: true, seed: 50 + i, lit: 0.2 }); }
    k.city({ seed: 21, buildings: B, frozen: true, view: { streets: false, traffic: false } });
    k.cyl(0, 0, 0, 30, 0.1, 'cobble', { seg: 48 });
    k.cyl(0, 0, 0, 4, 0.7, 'stone', { solid: true }); k.water('pool', 0, 0.72, 0, 6.4, 6.4, { shape: 'round' });
    k.cyl(0, 0.7, 0, 0.6, 5, 'iron'); k.cyl(0, 5.5, 0, 1.3, 2.4, 'brass');
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.picture('clock', Math.sin(a) * 1.33, 6.7, Math.cos(a) * 1.33, 2, 2, a, { lit: 0.8 }); }
    k.light(0, 9, 0, { intensity: 120, range: 40, color: 0xffc890 });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * 6.283, x = Math.sin(a) * 32, z = Math.cos(a) * 32; k.street('lamp', x, z, a); k.light(x, 5, z, { intensity: 70, range: 24, color: 0xffb070 }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.2; k.car(i % 3 ? 'sedan' : 'cab', Math.sin(a) * 36, Math.cos(a) * 36, a + 1.57); }
    k.emit('mist', 0, 1, 0, { size: 80 });
    k.area(-85, -85, 85, 85);
    k.mark('start', 0, 10, Math.PI);
  },
};
export const shiftChapter = { id: 'shift', power: 3, shift: true, scenes: [{ id: 'shift', set: 'district', me: 'john', jump: true, frozen: true, chaos: 0.5, fall: 40,
  cast: Object.fromEntries(['man', 'woman', 'man2', 'woman2', 'man3', 'woman3'].map((m, i) => ['c' + i, [m, [Math.sin(i * 1.1) * 14, 0, Math.cos(i * 1.1) * 14, i], { asleep: true }]])),
  beats: [{ k: 'shift', goal: 'Hold the district until the clocks start' }] }] };

class Shift extends Task {
  start() {
    const g = this.g; this.dodge = true; this.st = {}; this.n = { f: 0, g: 0 }; this.foes = []; this.motes = []; this.cool = 0; this.spawnT = 12; this.moteT = 3; this.clock = 0; this.fid = 0;
    this.local = shift.initial(g.o.seed || 7); shift.presence(this.local, [{ seatId: 1, online: true }], 1000); this.clock = 1000; this.w = this.local; this.prev = null; this.seat = 1;
    this.hs = Array.from({ length: R.blocks }, (_, i) => { const h = handle(g, { b: 'k' + i, range: R.reach - 12, cone: 0.45 }); h.i = i; h.off = true; return h; });
    this.free6 = Array.from({ length: 6 }, (_, i) => handle(g, { b: 'p' + i, ride: true, range: 30, pri: -2 }));
    this.handles = [...this.hs, ...this.free6]; this.round = 0; this.busy = true;
    g.intensity = 0.7;
  }
  // ---- wire
  state() { const me = this.me; return { n: this.w.n, t: this.holding ? this.holding.i + 1 : 0, ...enc(me.p, me.yaw, this.holding || this.g.tuner.held ? ACT.tune : this.cool > 0.2 ? ACT.strike : !me.ground ? ACT.air : me.speed > 3 ? ACT.run : me.speed > 0.3 ? ACT.walk : ACT.idle), f: this.n.f, g: this.n.g }; }
  base(s) { this.n = { f: s?.f || 0, g: s?.g || 0 }; }
  attach(link, w) { this.link = link; this.seat = link.seat; this.w = w; this.round = 0; this.ended = 0; }
  detach() { if (!this.link) return; this.link = null; this.local = shift.initial(11); shift.presence(this.local, [{ seatId: 1, online: true }], this.clock); this.w = this.local; this.seat = 1; this.prev = null; this.round = 0; }
  now() { return this.link ? this.link.now() : this.clock; }

  tune(dt, inp, down) {
    const T = this.g.tuner, h = T.held || T.target;
    if (h && h.i !== undefined) {
      if (down && !h.off && T.will > 1) {
        if (T.held !== h) { T.grab(h); this.holding = h; this.link?.flush(); }
        T.spend(5 * dt); T.exert(dt, h.aim(), 1, 'tuneStrain'); if (T.beam) { T.beam.kind = 'clash'; T.beam.clash = 0.3 + 0.6 * (1 - this.w.grip[h.i] / 100); }
        this.g.cam.shake = Math.max(this.g.cam.shake, 0.12);
      } else if (this.holding) this.letGo();
      return true;
    }
    if (this.holding) this.letGo();
    return false;
  }
  letGo() { this.holding = null; this.g.tuner.drop(); this.link?.flush(); }

  say(k) { if (!this.g.line && !this.g.over.length) this.g.sayOver(k); }
  update(dt, inp) {
    const g = this.g, me = this.me; this.t += dt; this.clock += dt * 1000; this.cool -= dt;
    if (!this.link) { const s = this.state(); shift.reduce(this.local, s, this.prev, { seatId: 1, now: this.clock }); this.prev = s; shift.tick(this.local, this.clock); }
    const w = this.w;
    if (w.live && w.n !== this.round) { this.round = w.n; this.lastN = w.last?.n || 0; this.clearFoes(); g.health = F.healthMax; g.tuner.will = F.willMax; g.frozen = g.city.frozen = true; g.city.chaos = 0.6; g.music = 'tuning'; g.sfx('clockStop'); this.say('start'); g.emit('round', { n: w.n, level: w.level }); this.spawnT = 10; this.warned = false; }
    if (!w.live && this.round && this.ended !== w.n) {
      this.ended = w.n; this.letGo(); this.clearFoes(); g.frozen = g.city.frozen = false; g.city.chaos = 0; g.music = w.won ? 'triumph' : 'sorrow'; g.sfx('clockChime');
      g.over = []; g.stopVoice(); g.sayOver(w.won ? 'win' : 'lose');
      const mine = w.seats.find(p => p.id === this.seat);
      g.emit('roundEnd', { won: w.won, score: shiftScore(w, this.seat), saved: w.saved, lost: w.lost, held: mine?.held || 0 });
    }
    if (w.last && w.last.n !== this.lastN) {
      this.lastN = w.last.n; const h = this.hs[w.last.i];
      if (w.last.k) { g.sfx('clash', h.aim()); g.emit('fx', { name: 'shockwave', pos: [h.b.x, h.b.top, h.b.z], scale: 5 }); g.shake(0.3); if (w.saved % 3 === 1) this.say('held'); g.tuner.will = Math.min(F.willMax, g.tuner.will + 25); }
      else { g.sfx('collapse', h.aim()); g.emit('fx', { name: 'rubble', pos: [h.b.x, 2, h.b.z], scale: 4 }); g.shake(0.5); this.say('lost'); }
      g.emit('front', { i: w.last.i, saved: !!w.last.k });
    }
    for (const h of this.hs) {
      const i = h.i, st = w.st[i], u = st === 2 ? 1 : w.b[i] / 100, b = h.b;
      if (st === 1 && h.off) { g.sfx('groan', h.aim()); g.emit('fx', { name: 'riseDust', pos: [b.x, 0, b.z], scale: 3 }); }
      h.off = st !== 1;
      h.u = damp(h.u || 0, u, 3, dt);
      b.h = lerp(b.home.h, b.home.h + 22 + (i % 3) * 8, h.u); b.twist = h.u * (i % 2 ? 1.2 : -1.2); b.morph = h.u;
      b.glow = st === 1 ? (g.tuner.target === h || this.holding === h ? 1 : 0.55) : 0;
      if (st === 1) b.strain = Math.max(b.strain, 0.4);
    }
    if (this.holding?.off) this.letGo();
    for (const h of this.free6) if (g.tuner.target !== h) h.b.glow = 0.15;

    // strike
    if (inp.useP && this.cool <= 0) {
      this.cool = F.shoveCooldownSec; let best = null, bd = 14;
      for (const f of this.foes) { const d = dist2(f.a.p, me.p); if (d < bd && !f.dead) { bd = d; best = f; } }
      if (best) me.yaw = yawTo(me.p, best.a.p);
      g.emit('act', { a: me, name: 'tuneBurst' }); g.sfx('tunePush', me.p); g.tuner.strain = 1;
      g.emit('fx', { name: 'shockwave', pos: [me.p[0] + Math.sin(me.yaw), me.p[1] + 1.3, me.p[2] + Math.cos(me.yaw)], dir: [Math.sin(me.yaw), 0, Math.cos(me.yaw)], scale: 1 });
      if (best) { best.hp -= 50; const d = bd || 1; best.a.knock = [(best.a.p[0] - me.p[0]) / d * 12, (best.a.p[2] - me.p[2]) / d * 12]; best.stag = 0.8; g.hitStop(60); g.emit('fx', { name: 'tuneHit', pos: best.a.head() }); g.emit('act', { a: best.a, name: 'hitHeavy' });
        if (best.hp <= 0) { best.dead = 0.01; this.n.f++; g.sfx('alienSqueal', best.a.p); g.emit('fx', { name: 'alienDeath', pos: best.a.head() }); g.tuner.will = Math.min(F.willMax, g.tuner.will + 30); } }
    }
    if (w.live) {
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.foes.length < 2 + Math.floor(w.level / 2)) {
        this.spawnT = 14 - w.level; const a = g.rand() * 6.28, id = 'foe' + this.fid++;
        const p = [clamp(me.p[0] + Math.sin(a) * 22, -80, 80), 0, clamp(me.p[2] + Math.cos(a) * 22, -80, 80)]; g.world.collide(p, 0.5);
        const f = g.spawn(id, [['stranger', 'stranger2', 'stranger3'][this.fid % 3], p, { hold: 'knife' }]); f.driven = true;
        this.foes.push({ a: f, hp: 100, stag: 0, wind: 0, cd: 1 }); g.emit('fx', { name: 'ripple', pos: f.head(), scale: 2 });
        if (!this.warned) { this.warned = true; this.say('hunt'); }
      }
      this.moteT -= dt;
      if (this.moteT <= 0 && this.motes.length < 4) { this.moteT = 6; const a = g.rand() * 6.28, d = g.rand.range(8, 30); const p = [Math.sin(a) * d, 0, Math.cos(a) * d]; g.world.collide(p, 1); p[1] = g.world.floor(p[0], p[2], 50) + 1.2; this.motes.push({ p }); }
    }
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i], a = f.a, d = dist2(a.p, me.p) || 1; f.cd -= dt; f.stag -= dt;
      if (f.dead) { f.dead += dt; drive(a, g.world, 0, 0, dt, { keepYaw: true }); if (f.dead > 0.5) { g.actors.delete(a.id); this.foes.splice(i, 1); } continue; }
      a.yaw = turnTo(a.yaw, yawTo(a.p, me.p), 6 * dt);
      let sp = f.stag > 0 || f.wind > 0 ? 0 : d > 1.5 ? 3.4 : 0;
      if (f.wind > 0) { f.wind -= dt; a.overlay = 'aim'; if (f.wind <= 0) { a.overlay = null; g.emit('act', { a, name: 'slash' }); f.cd = 1.8; if (d < 2.4 && Math.abs(a.p[1] - me.p[1]) < 2) this.ouch(15); } }
      else if (d < 2 && f.cd <= 0 && f.stag <= 0) { f.wind = F.foeWindupSec; g.sfx('alienClick', a.p); }
      if (f.stag > 0) { f.wind = 0; a.overlay = null; }
      drive(a, g.world, (me.p[0] - a.p[0]) / d * sp, (me.p[2] - a.p[2]) / d * sp, dt, { keepYaw: true });
    }
    for (let i = this.motes.length - 1; i >= 0; i--) { const m = this.motes[i]; if (dist2(m.p, me.p) < 2 && Math.abs(m.p[1] - 1.2 - me.p[1]) < 2.5) { this.motes.splice(i, 1); this.n.g++; g.tuner.will = F.willMax; g.health = Math.min(F.healthMax, g.health + 25); g.sfx('found'); g.emit('fx', { name: 'memoryFlash', pos: m.p, scale: 0.6 }); } }
    return false;
  }
  ouch(n) { const g = this.g; if (g.health - n <= 0) { g.health = F.healthMax; this.letGo(); this.me.place(g.pos('start')); g.settle(this.me); g.emit('blink'); g.note('You slipped under for a moment.', 3); this.clearFoes(); } else g.hurt(n); }
  clearFoes() { for (const f of this.foes) this.g.actors.delete(f.a.id); this.foes = []; }
  get left() { return Math.max(0, (this.w.end - this.now()) / 1000); }
  prompt() {
    const T = this.g.tuner;
    if (this.holding) return { key: 'tune', hold: true, text: 'Hold it back' };
    if (T.held) return { key: 'tune', hold: true, text: 'Forward raises, back lowers', dir: 1 };
    if (T.target) return { key: 'tune', hold: true, text: T.target.i !== undefined ? 'Resist the machines' : 'Raise a pillar', alt: this.foes.length ? 'Strike' : null };
    return this.foes.some(f => dist2(f.a.p, this.me.p) < 14) ? { key: 'use', text: 'Strike' } : null;
  }
  marks() {
    const w = this.w;
    return [...this.hs.filter(h => !h.off).map(h => ({ p: [h.b.x, h.b.top + 3, h.b.z], kind: 'danger', v: w.b[h.i] / 100, label: w.ally === h.i ? 'Ally holding' : '' })),
      ...this.foes.filter(f => !f.dead).map(f => ({ p: [f.a.p[0], f.a.p[1] + 2.2, f.a.p[2]], kind: f.wind > 0 ? 'warn' : 'foe' })), ...this.motes.map(m => ({ p: m.p, kind: 'memory' }))];
  }
  meter() {
    const w = this.w, s = Math.ceil(this.left), clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (!w.live) return { label: 'Next midnight', v: 1 - this.left / (R.restMs / 1000), text: clock };
    if (this.holding) return { label: 'Their grip', v: w.grip[this.holding.i] / 100, warn: true, text: clock, health2: this.g.health / 100 };
    return { label: `Held ${w.saved} · Lost ${w.lost}/${R.allow}`, v: this.left / (R.roundMs / 1000), text: clock, health2: this.g.health / 100 };
  }
  bot(inp) {
    const f = this.foes.find(f => !f.dead && dist2(f.a.p, this.me.p) < 10);
    if (f && this.cool <= 0) press(inp);
    const h = this.holding || this.hs.filter(h => !h.off).sort((a, b) => this.w.b[b.i] - this.w.b[a.i])[0]; if (!h) return;
    if (dist2(h.aim(), this.me.p) > 55) return steer(this.g, inp, [h.b.x * 0.5, 0, h.b.z * 0.5], this.st);
    aimBot(this.g, inp, h.aim()); if (this.holding || (this.g.tuner.target === h)) press(inp, 'tune');
  }
}
TASKS.shift = Shift;
export { Shift };
