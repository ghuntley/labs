// Fleet defence. Arrays pour sunlight on chosen targets until their mirrors overheat.
// Shields shrug off a lone beam, so concentrate fire; split it to sweep missiles.
import { Mission, meter } from './base.js';
import { T } from '../tuning.js';
import { clamp, wrap, approach } from '../util.js';

export const FOES = {
  missile: { name: 'Impactor', hp: 12, sh: 0, sp: 34, r: 8, dmg: 10, aim: 'earth', icon: 'missile', pts: 10 },
  swarm: { name: 'Missile swarm', hp: 30, sh: 0, sp: 26, r: 14, dmg: 16, aim: 'earth', icon: 'swarm', pts: 20, spread: true },
  raider: { name: 'Raider', hp: 110, sh: 80, sp: 20, r: 16, dmg: 6, aim: 'array', icon: 'enemy', pts: 40, gun: 5 },
  escort: { name: 'Escort', hp: 300, sh: 300, sp: 12, r: 24, dmg: 10, aim: 'hold', icon: 'enemy', pts: 80, gun: 6, launch: 12, salvo: 2 },
  cruiser: { name: 'Horvath cruiser', hp: 1100, sh: 1100, sp: 9, r: 40, dmg: 20, aim: 'hold', icon: 'capital', pts: 250, gun: 8, launch: 8, salvo: 4 },
  dread: { name: 'Devastator', hp: 1500, sh: 1500, sp: 7, r: 55, dmg: 30, aim: 'hold', icon: 'capital', pts: 400, gun: 10, launch: 9, salvo: 4 },
};

export class Command extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.earth = { x: 0, z: 420, r: 150, hp: 100 };
    this.arrays = Array.from({ length: def.arrays }, (_, i) => {
      const u = def.arrays === 1 ? 0.5 : i / (def.arrays - 1), a = Math.PI * (1.1 + 0.8 * u);
      return { i, x: Math.cos(a) * 430, z: 330 + Math.sin(a) * 260, heat: 0, lock: 0, hp: 100, tgt: null, on: false, dps: def.dps || 10 };
    });
    this.troy = def.troy ? { x: 0, z: 120, r: 70, hp: 100, charge: 1, fire: 0, yaw: 0, tgt: null, off: 0 } : null;
    this.foes = []; this.nid = 0; this.wave = -1; this.gapT = 1.5; this.queue = []; this.focus = null; this.split = false;
    this.cd = { salvo: 0, vent: 0, wing: 0 }; this.missiles = []; this.wing = null; this.total = 0; this.killed = 0;
    for (const w of def.waves) for (const [k, n] of w) this.total += FOES[k].pts * n;
    this.stats = { Destroyed: 0, Intercepted: 0, 'Impacts on Earth': 0 }; this.spawned = 0; this.abil = def.abil || ['salvo', 'vent'];
  }
  get live() { return this.arrays.filter(a => a.hp > 0); }
  spawn(k, x, z) {
    const F = FOES[k], e = { i: this.nid++, k, ...F, x: x ?? this.r.range(-380, 380), z: z ?? -520 - this.r.range(0, 80), y: this.r.range(-30, 30), hp: F.hp * (this.def.tough || 1), max: F.hp * (this.def.tough || 1), sh: F.sh * (this.def.tough || 1), shMax: F.sh * (this.def.tough || 1), quiet: 0, fireT: this.r.range(2, 4), launchT: (F.launch || 0) * 0.6, stop: this.r.range(-260, -120), beams: 0, flash: 0 };
    if (k === 'missile' || k === 'swarm') { e.tx = this.r.range(-90, 90); e.tz = this.earth.z - 60; }
    if (F.aim === 'array') { const a = this.r.pick(this.live.length ? this.live : this.arrays); e.prey = a; }
    this.foes.push(e); this.emit('spawn', { i: e.i, k }); return e;
  }
  nextWave() {
    this.wave++; const w = this.def.waves[this.wave]; let t = 0;
    for (const [k, n, gap = 1.2] of w) for (let i = 0; i < n; i++) { this.queue.push({ k, t }); t += gap; }
    if (this.wave > 0) { this.say(`Wave ${this.wave + 1} of ${this.def.waves.length}`, 'bad'); this.bark('cmd.wave'); this.sfx('alarm'); }
    this.emit('wave', { n: this.wave });
  }
  select(i) {
    const e = this.foes.find(f => f.i === i); if (!e) return false;
    this.focus = this.focus === e ? null : e; this.sfx(this.focus ? 'lock' : 'click'); this.emit('focus');
  }
  command(id) {
    if (id === 'next') {
      const L = [...this.foes].sort((a, b) => (b.pts >= 40) - (a.pts >= 40) || a.i - b.i); if (!L.length) return this.deny('No target.');
      this.focus = L[(L.indexOf(this.focus) + 1) % L.length]; this.sfx('lock'); this.emit('focus'); return;
    }
    if (id === 'split') { this.split = !this.split; this.sfx('swap'); this.say(this.split ? 'Beams split: each array hunts its own target.' : 'Beams massed on one target.'); return; }
    if (!this.abil.includes(id) && id !== 'lance') return false;
    if (id === 'lance') {
      const t = this.troy; if (!t) return false;
      if (t.off > 0) return this.deny('Troy is off line.');
      if (t.charge < 1) return this.deny('The main mirror is still charging.');
      const e = this.focus || this.biggest(); if (!e) return this.deny('No target.');
      t.tgt = e; t.fire = T.cmdLanceS; t.charge = 0; this.sfx('lance'); this.emit('lance', { i: e.i }); return;
    }
    if (this.cd[id] > 0) return this.deny(`Ready in ${Math.ceil(this.cd[id])}s.`);
    if (id === 'vent') { for (const a of this.live) { a.heat = 0; a.lock = 0; } this.cd.vent = T.cmdVentCdS; this.sfx('vent'); this.emit('vent'); return; }
    if (id === 'salvo') {
      const e = this.focus || this.biggest(); if (!e) return this.deny('No target.');
      this.cd.salvo = T.cmdSalvoCdS; const src = this.troy || { x: 0, z: 300 };
      for (let i = 0; i < 8; i++) this.missiles.push({ x: src.x + (i - 4) * 12, z: src.z, y: 0, tgt: e, t: -i * 0.12, vx: (i - 3.5) * 40, vz: -80 });
      this.sfx('launch'); this.bark('cmd.salvo'); return;
    }
    if (id === 'wing') {
      const e = this.focus || this.biggest(); if (!e) return this.deny('No target.');
      this.cd.wing = 22; this.wing = { tgt: e, t: 10, x: this.troy ? this.troy.x : 0, z: this.troy ? this.troy.z : 300 }; this.sfx('boost'); this.say('Task force engaging.'); return;
    }
    return false;
  }
  biggest() { return [...this.foes].sort((a, b) => b.pts - a.pts)[0]; }
  threat() { // the most urgent small target, else the nearest
    const inc = this.foes.filter(e => e.aim === 'earth').sort((a, b) => b.z - a.z);
    return inc[0] || [...this.foes].sort((a, b) => b.z - a.z)[0];
  }
  hit(e, dmg, pierce = 0) {
    e.quiet = 0; e.flash = Math.min(1, e.flash + dmg * 0.05);
    if (e.sh > 0) {
      const through = dmg * pierce; e.sh -= dmg - through; e.hp -= through;
      if (e.sh <= 0) { e.hp += e.sh; e.sh = 0; if (e.shMax > 30) { this.emit('breach', { i: e.i, x: e.x, y: e.y, z: e.z }); this.sfx('shatter'); this.bark('cmd.breach'); } }
    } else e.hp -= dmg;
  }
  tick(dt) {
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    // waves
    if (!this.queue.length && !this.foes.length) {
      if (this.wave >= this.def.waves.length - 1) return this.win(this.earth.hp / 100 * 0.8 + this.live.length / this.arrays.length * 0.3);
      if ((this.gapT -= dt) <= 0) { this.nextWave(); this.gapT = T.cmdWaveGapS; }
    } else if (!this.queue.length && this.def.overlap && this.wave < this.def.waves.length - 1) { this.ot = (this.ot || 0) + dt; if (this.ot > this.def.overlap) { this.ot = 0; this.nextWave(); } }
    for (const q of this.queue) { q.t -= dt; if (q.t <= 0) this.spawn(q.k); }
    this.queue = this.queue.filter(q => q.t > 0);
    if (this.focus && this.focus.hp <= 0) this.focus = null;
    // targeting
    for (const e of this.foes) e.beams = 0;
    const ready = this.live.filter(a => a.lock <= 0);
    const small = this.foes.filter(e => e.aim === 'earth').sort((a, b) => b.z - a.z);
    ready.forEach((a, i) => {
      let t;
      if (this.split) t = small.length ? small[i % small.length] : this.focus || this.foes[i % Math.max(1, this.foes.length)];
      else t = this.focus || this.threat();
      a.tgt = t || null; if (t) t.beams++;
    });
    for (const a of this.live) {
      if (a.lock > 0) { a.lock -= dt; a.tgt = null; a.on = false; a.heat = Math.max(0, a.heat - dt / T.cmdOverheatS); continue; }
      a.on = !!a.tgt;
      if (a.on) {
        const e = a.tgt; let dmg = a.dps * dt * this.boost * (1 + T.cmdFocusBonus * Math.max(0, e.beams - 1) * 0.5);
        if (e.spread) dmg *= this.split ? 1.8 : 0.6;
        if (!this.split && !this.focus) dmg *= 0.45; // unattended fire control is sluggish
        // A capital shield bleeds off weak fire.
        if (e.sh > 0 && e.shMax > 60) dmg *= clamp(0.35 + e.beams * 0.3, 0, 1.3);
        this.hit(e, dmg);
        a.heat += T.cmdHeatPerS * dt * (this.def.heatK || 1);
        if (a.heat >= 1) { a.heat = 1; a.lock = T.cmdOverheatS; a.on = false; this.bark('cmd.hot'); this.sfx('overheat'); this.emit('overheat', { i: a.i }); }
      } else a.heat = Math.max(0, a.heat - T.cmdCoolPerS * dt);
    }
    // Troy's lance
    const t = this.troy;
    if (t) {
      if (t.off > 0) { t.off -= dt; if (t.off <= 0) { this.say('Troy is back on line.', 'good'); } }
      else if (t.fire > 0) {
        t.fire -= dt; const e = t.tgt;
        if (e && e.hp > 0) { t.yaw += clamp(wrap(Math.atan2(e.x - t.x, -(e.z - t.z)) - t.yaw), -3 * dt, 3 * dt); this.hit(e, (this.def.lance || 220) * dt * this.boost, 0.5); }
        else { const n = this.biggest(); if (n && t.fire > 0.4) t.tgt = n; else t.fire = 0; }
      } else {
        t.charge = Math.min(1, t.charge + dt / T.cmdLanceChargeS);
        const e = this.focus || this.biggest(); if (e) t.yaw += clamp(wrap(Math.atan2(e.x - t.x, -(e.z - t.z)) - t.yaw), -T.cmdTraverseRadS * dt, T.cmdTraverseRadS * dt);
      }
      if (this.def.knock && !this.knocked && this.progress > 0.8) { this.knocked = true; t.off = 10; t.fire = 0; this.say('Troy knocked off line! Athena has the arrays.', 'bad'); this.emit('knock'); this.sfx('boom'); for (const a of this.live) { a.heat = 0; a.lock = 0; a.dps *= 1.6; } }
    }
    for (const m of this.missiles) {
      m.t += dt; if (m.t < 0) continue;
      if (m.tgt.hp <= 0) { m.tgt = this.biggest(); if (!m.tgt) { m.dead = true; continue; } }
      const dx = m.tgt.x - m.x, dz = m.tgt.z - m.z, d = Math.hypot(dx, dz) || 1;
      m.vx = approach(m.vx, dx / d * 320, 600 * dt); m.vz = approach(m.vz, dz / d * 320, 600 * dt); m.x += m.vx * dt; m.z += m.vz * dt;
      if (d < m.tgt.r + 10 || m.t > 6) { m.dead = true; this.hit(m.tgt, (this.def.salvoDmg || 45) * this.boost, 0.4); this.emit('blast', { x: m.x, y: m.tgt.y, z: m.z, s: 1 }); this.sfx('pop'); }
    }
    this.missiles = this.missiles.filter(m => !m.dead);
    if (this.wing) {
      const w = this.wing; w.t -= dt; if (w.tgt.hp <= 0) w.tgt = this.biggest() || w.tgt;
      const dx = w.tgt.x - w.x, dz = w.tgt.z - w.z, d = Math.hypot(dx, dz) || 1;
      if (d > 90) { w.x += dx / d * 160 * dt; w.z += dz / d * 160 * dt; } else if (w.tgt.hp > 0) this.hit(w.tgt, 110 * dt * this.boost, 0.3);
      w.near = d <= 90; if (w.t <= 0) this.wing = null;
    }
    // enemies
    for (const e of this.foes) {
      e.flash = Math.max(0, e.flash - dt * 4); e.quiet += dt;
      if (e.hp <= 0) continue;
      if (e.shMax && e.quiet > T.cmdShieldDelayS && e.sh > 0) e.sh = Math.min(e.shMax, e.sh + e.shMax * T.cmdShieldRegenPerS * dt);
      const sp = e.sp * (this.def.pace || 1) / Math.sqrt(this.timeK);
      if (e.aim === 'earth') {
        const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz); e.hx = dx / d; e.hz = dz / d;
        e.x += e.hx * sp * 1.6 * dt; e.z += e.hz * sp * 1.6 * dt;
        if (d < 20) { e.hp = 0; e.leaked = true; this.earth.hp -= e.dmg * this.hurt; this.count('Impacts on Earth'); this.emit('impact', { x: e.x, y: 0, z: e.z }); this.sfx('boom'); this.bark('cmd.leak'); }
        continue;
      }
      let gx = e.x, gz = e.stop;
      if (e.aim === 'array') { if (!e.prey || e.prey.hp <= 0) e.prey = this.live[0]; if (e.prey) { gx = e.prey.x; gz = e.prey.z - 110; } else gz = 200; }
      const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz);
      e.moving = d > 8; if (e.moving) { e.hx = dx / d; e.hz = dz / d; e.x += e.hx * sp * 2 * dt; e.z += e.hz * sp * 2 * dt; }
      else { e.hx = 0; e.hz = 1; }
      if (d < 160 || !e.moving) {
        e.fireT -= dt;
        if (e.fireT <= 0) {
          e.fireT = 2.5;
          const prey = this.troy && e.aim === 'hold' && this.r() < 0.7 ? this.troy : e.prey?.hp > 0 ? e.prey : this.r.pick(this.live);
          if (prey) {
            prey.hp -= e.gun * this.hurt * (prey === this.troy ? 0.5 : 1); this.emit('shot', { i: e.i, x: e.x, y: e.y, z: e.z, tx: prey.x, tz: prey.z });
            if (prey.hp <= 0 && prey !== this.troy) { prey.hp = 0; prey.on = false; prey.tgt = null; this.emit('arrayLost', { x: prey.x, z: prey.z }); this.bark('cmd.lost'); this.sfx('boom'); this.say('Mirror array destroyed.', 'bad'); }
          } else this.earth.hp -= e.gun * 0.5 * this.hurt;
        }
      }
      if (e.launch && e.z > -450) {
        e.launchT -= dt;
        if (e.launchT <= 0) { e.launchT = e.launch * this.timeK; for (let i = 0; i < (e.salvo || 1); i++) { const m = this.spawn(this.r() < (this.def.swarms || 0) ? 'swarm' : 'missile', e.x + (i - 1) * 25, e.z + 20); m.child = true; } this.emit('launchE', { i: e.i }); }
      }
    }
    for (const e of this.foes) if (e.hp <= 0 && !e.leaked) {
      if (!e.child) this.killed += e.pts;
      const big = e.pts >= 80; this.count(e.aim === 'earth' ? 'Intercepted' : 'Destroyed'); this.good(Math.round(e.pts / 4));
      this.emit('kill', { x: e.x, y: e.y, z: e.z, s: e.r / 14, big, k: e.k }); this.sfx(big ? 'bigboom' : 'pop'); if (big) this.bark('cmd.kill');
    } else if (e.leaked && !e.child) this.killed += e.pts;
    this.foes = this.foes.filter(e => e.hp > 0);
    const part = this.foes.reduce((s, e) => s + (e.child ? 0 : e.pts * (1 - (e.hp + e.sh) / (e.max + e.shMax))), 0);
    this.setProgress(Math.min(0.999, (this.killed + part) / this.total));
    if (this.earth.hp <= 0) { this.earth.hp = 0; this.lose('Too many impacts reached Earth. Split the beams against missiles.'); }
    else if (this.troy && this.troy.hp <= 0) this.lose('Troy has fallen.');
    else if (!this.live.length && !this.troy) this.lose('Every array is gone. Kill raiders before they settle in.');
  }
  onAid(k) { for (const a of this.live) { a.heat = Math.max(0, a.heat - 0.5 * k); a.hp = Math.min(100, a.hp + 15 * k); } if (this.troy) this.troy.charge = 1; }
  hud() {
    const f = this.focus, A = [];
    if (this.troy) A.push({ id: 'lance', label: 'Fire SAPL', sub: this.troy.off > 0 ? 'Off line' : this.troy.charge >= 1 ? (f ? `At ${f.name}` : 'At the largest target') : `Charging ${Math.round(this.troy.charge * 100)}%`, off: this.troy.charge < 1 || this.troy.off > 0, tone: 'main', cd: 1 - this.troy.charge });
    A.push({ id: 'next', label: f ? 'Next target' : 'Focus a target', sub: f ? f.name : 'Full strength', off: !this.foes.length, group: 't', tone: !f && !this.split && this.foes.length ? 'card' : '' }, { id: 'split', label: this.split ? 'Mass beams' : 'Split beams', sub: this.split ? 'Now hunting separately' : 'Now firing together', on: this.split, group: 't' });
    const N = { salvo: ['Missile salvo', 'Pierces shields'], vent: ['Vent heat', 'Cools every array'], wing: ['Task force', 'Sends in the fleet'] };
    for (const k of this.abil) A.push({ id: k, label: N[k][0], sub: this.cd[k] > 0 ? `${Math.ceil(this.cd[k])}s` : N[k][1], off: this.cd[k] > 0 });
    const heat = this.live.reduce((s, a) => s + a.heat, 0) / Math.max(1, this.live.length);
    const m = [meter('Earth', this.earth.hp / 100, null, this.earth.hp < 40 ? 'bad' : 'good')];
    if (this.troy) m.push(meter('Troy', this.troy.hp / 100, null, 'cool'));
    m.push(meter('Mirror heat', heat, null, heat > 0.7 ? 'bad' : 'gold'));
    if (f) { if (f.shMax) m.push(meter('Target shields', f.sh / f.shMax, null, 'cool')); m.push(meter('Target hull', f.hp / f.max, null, 'bad')); }
    const inc = this.foes.filter(e => e.aim === 'earth').length;
    return { goal: this.def.goal, meters: m, stats: [['Wave', `${Math.max(1, this.wave + 1)}/${this.def.waves.length}`], ['Arrays', `${this.live.length}/${this.arrays.length}`], ['Inbound', inc]], actions: A,
      info: f ? { title: f.name, text: f.shMax > 60 && f.sh > 0 ? 'Heavy shields. Mass every beam on it or use a salvo.' : f.spread ? 'A swarm. Split beams cut through it fastest.' : `${f.beams} beams on target. Select it again to release.` }
        : { title: inc ? `${inc} inbound for Earth` : this.foes.length ? 'Arrays engaging' : 'Stand by', text: 'Unattended arrays fire at half strength. Select a target to focus, or split beams against missiles.' } };
  }
  marks() { return this.foes.map(e => ({ id: e.i, x: e.x, y: e.y, z: e.z, r: e.r, icon: e.icon, tone: e === this.focus ? 'gold' : 'bad', on: e === this.focus, bar: e.pts >= 40 || e === this.focus ? (e.hp + e.sh) / (e.max + e.shMax) : undefined, small: e.pts < 40 })); }
  pose() { const f = this.focus || this.foes[0]; return f ? { x: f.x, y: 0, z: f.z, yaw: 0 } : { x: 0, y: 0, z: 0, yaw: 0 }; }
  think(dt) {
    if (!this.ready(dt, 0.5)) return;
    const inc = this.foes.filter(e => e.aim === 'earth'), caps = this.foes.filter(e => e.aim !== 'earth');
    const urgent = inc.some(e => e.z > 60) || inc.length >= 4 || (!caps.length && inc.length);
    if (!!urgent !== this.split && (urgent ? inc.length > 1 : true)) this.act('split');
    const want = urgent ? null : [...caps].sort((a, b) => (a.hp + a.sh) - (b.hp + b.sh))[0] || null;
    if (want !== this.focus) { if (want) this.pick(want.i); else this.focus = null; }
    const heat = this.live.reduce((s, a) => s + a.heat, 0) / Math.max(1, this.live.length);
    if (this.abil.includes('vent') && !this.cd.vent && (heat > 0.75 || this.live.some(a => a.lock > 0))) this.act('vent');
    const big = this.biggest();
    if (big && big.pts >= 40) {
      const keep = this.focus; this.focus = big;
      if (this.troy && this.troy.charge >= 1 && this.troy.off <= 0) this.act('lance');
      if (this.abil.includes('salvo') && !this.cd.salvo) this.act('salvo');
      if (this.abil.includes('wing') && !this.cd.wing) this.act('wing');
      this.focus = keep;
    }
  }
}
