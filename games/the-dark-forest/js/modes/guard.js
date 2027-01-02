// Gunnery in the Doomsday Battle: breaking up wreckage, then throwing everything at the droplet.
import { Mode, yawTo, pitchTo, fwd, offAxis, turnToward } from './base.js';
import { T, FEEL } from '../tuning.js';
import { clamp, damp, lerp, wrap } from '../util.js';

const YAW = 0.85, UP = 0.6, DOWN = -0.35;
const WAVES = [12, 15, 18];

export class Guard extends Mode {
  constructor(g) {
    super(g);
    this.seq = true; this.ownsLook = true; this.p.pitch = 0.08;
    this.hp = 1; this.heat = 0; this.hot = false; this.cd = 0; this.salvo = 0; this.safe = 0; this.foes = []; this.spawnT = 0.5; this.kills = 0; this.lost = 0; this.hits = 0; this.shells = []; this.firing = false; this.beam = 0; this.glare = 0;
    this.cone = T.guardConeRad * g.ease;
    if (this.kind === 'intercept') { this.drop = { x: -300, y: 80, z: -700, tx: 0, ty: 60, tz: -700, v: 260, wait: 0, slow: 0 }; this.turn(); }
  }
  get weapon() { return this.kind === 'debris' ? 'gun' : (this.g.next?.id || 'all'); }
  get pad() { const w = this.weapon; return { act: w === 'laser' ? 'Laser' : w === 'rail' ? 'Railgun' : 'Fire', alt: w === 'gun' || w === 'all' ? 'Salvo' : null, look: true, move: true }; }
  get hint() { return this.kind === 'debris' ? 'Shoot down the wreckage before it reaches the line. A salvo clears everything near the sight.' : 'Keep the droplet in your sights and fire.'; }
  aid() { this.hp = Math.min(1, this.hp + 0.4); this.heat = 0; this.hot = false; this.salvo = 0; }
  aim(dt, inp) {
    const p = this.p;
    p.yaw = clamp(p.yaw - inp.lx - inp.mx * T.guardTurnRadS * dt, -YAW, YAW);
    p.pitch = clamp(p.pitch + inp.ly + inp.my * T.guardTurnRadS * 0.8 * dt, DOWN, UP);
  }
  idle(dt, inp) { this.aim(dt, inp); this.firing = false; this.beam = 0; this.glare = damp(this.glare, 0, 3, dt); this.warn = ''; this.prompt = ''; this.foes = []; this.shells = []; if (this.drop && this.g.phase !== 'intro') { this.drop.x += 900 * dt; this.drop.y += 200 * dt; } }
  point(d, k = 0.8) { const f = fwd(this.g.R.range(-YAW, YAW) * k, this.g.R.range(-0.12, UP * k)); return { x: f[0] * d, y: f[1] * d, z: f[2] * d }; }
  spawn(wave) {
    const R = this.g.R, q = this.point(R.range(750, 950), 0.7), big = R() < 0.2 + wave * 0.1;
    const to = { x: R.range(-120, 120), y: R.range(-40, 30), z: -30 }, time = R.range(8, 11) * this.g.ease * (1 - wave * 0.08);
    this.foes.push({ ...q, vx: (to.x - q.x) / time, vy: (to.y - q.y) / time, vz: (to.z - q.z) / time, r: big ? 30 : 18, hp: big ? 9 : 4, big, m: R.pick(['wreck1', 'wreck2', 'wreck3']), seed: R() * 10, hot: R() });
  }
  kill(f, t) {
    const g = this.g; f.dead = true; this.kills++;
    g.emit('boom', { x: f.x, y: f.y, z: f.z, s: f.r * 1.6 });
    g.add(T.ptsKill * (f.big ? 2 : 1), 'Wreckage destroyed');
    if (t && this.kind === 'debris') { t.k = Math.min(1, t.k + 1 / WAVES[t.i % 3]); if (t.k > 0.999) { g.complete(t, { perfect: !this.hits }); this.hits = 0; } }
  }
  // The droplet crosses the sky in straight legs with razor turns.
  turn() {
    const D = this.drop, R = this.g.R, w = this.weapon;
    let q; do q = this.point(R.range(550, 800), 0.75); while (Math.hypot(q.x - D.x, q.y - D.y) < 250);
    D.tx = q.x; D.ty = q.y; D.tz = q.z; D.v = (w === 'laser' ? 170 : w === 'rail' ? 130 : 200) / this.g.ease;
  }
  moveDrop(dt) {
    const D = this.drop;
    D.slow = Math.max(0, D.slow - dt * 0.5);
    if (D.wait > 0) { D.wait -= dt; return; }
    const dx = D.tx - D.x, dy = D.ty - D.y, dz = D.tz - D.z, d = Math.hypot(dx, dy, dz), s = D.v * (1 - D.slow * 0.7) * dt;
    if (s >= d) { D.x = D.tx; D.y = D.ty; D.z = D.tz; this.turn(); this.g.emit('swerve', { x: D.x, y: D.y, z: D.z }); if (this.weapon === 'rail') D.wait = 0.5; }
    else { D.x += dx / d * s; D.y += dy / d * s; D.z += dz / d * s; }
  }
  nearest() {
    let best = null, bo = 1e9;
    for (const f of this.foes) { if (f.dead) continue; const d = Math.hypot(f.x, f.y, f.z), o = offAxis(this.p, f) - Math.atan(f.r / d); if (o < bo) { bo = o; best = f; } }
    if (this.drop) { const o = offAxis(this.p, this.drop); if (o < bo + 0.03) { bo = o; best = this.drop; } }
    return [best, bo];
  }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next; if (!t) return;
    this.aim(dt, inp);
    this.cd -= dt; this.salvo = Math.max(0, this.salvo - dt); this.safe -= dt; this.warn = ''; this.prompt = '';
    const w = this.weapon, sp = g.boost > 0 ? 1.5 : 1;

    // wreckage
    this.spawnT -= dt;
    if (this.spawnT <= 0 && (w === 'gun' || w === 'all')) {
      if (this.foes.length < (w === 'gun' ? 5 + t.i : 3)) this.spawn(w === 'gun' ? t.i : 1);
      this.spawnT = (w === 'gun' ? 1.0 - t.i * 0.15 : 2.2) * g.ease;
    }
    for (const f of this.foes) {
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      if (f.z > -260) this.warn = 'Impact imminent!';
      if (f.z > -40) {
        f.dead = true; this.lost++; this.hits++;
        g.emit('boom', { x: f.x, y: f.y, z: f.z, s: 30, big: true }); g.emit('stumble');
        this.hp -= T.guardHitDmg * (f.big ? 1.5 : 1) / g.ease;
        if (this.hp <= 0) { if (g.god) this.hp = 0.5; else { g.fail('The line is overwhelmed'); return; } }
        if (w === 'gun') t.k = Math.min(0.98, t.k + 0.3 / WAVES[t.i % 3]);
      }
    }
    if (FEEL.regen) this.hp = Math.min(1, this.hp + 0.01 * dt);
    if (this.drop) this.moveDrop(dt);

    let [tgt, off] = this.nearest();
    const cone = this.cone * (g.assistAim ? 1.5 : 1);
    if (tgt && FEEL.aimAssist && off < cone * 2.2 && (g.assistAim || inp.act)) turnToward(p, tgt, (g.assistAim ? 0.5 : 0.12) * dt);
    this.lock = tgt && off < cone ? tgt : null;
    const f = fwd(p.yaw, p.pitch), far = { x: f[0] * 1200, y: f[1] * 1200, z: f[2] * 1200 };

    if (w === 'laser') {
      this.firing = inp.act; this.beam = inp.act ? 1 : 0;
      this.aimAt = this.lock || far;
      if (inp.act) { if (this.cd <= 0) { this.cd = 0.4; g.emit('laser'); } if (this.lock) t.k += dt * sp / T.guardLaserS; }
      this.glare = damp(this.glare, inp.act && this.lock ? 0.3 + t.k * 0.7 : 0, 6, dt);
      if (!inp.act && g.idleT > 2) this.prompt = 'Hold to fire the laser';
    } else if (w === 'rail') {
      this.firing = false; this.beam = 0; this.glare = damp(this.glare, 0, 3, dt);
      if (this.cd <= 0 && g.takeBuf()) {
        this.cd = T.guardRailCooldownS;
        const hit = tgt && off < cone * 1.8, to = hit ? tgt : far;
        this.shells.push({ t: 0, hit, x: to.x, y: to.y, z: to.z });
        g.emit('rail', { x: to.x, y: to.y, z: to.z });
      }
      if (this.cd <= 0 && g.idleT > 2) this.prompt = 'Fire the railgun';
    } else {
      if (this.hot && this.heat < 0.35) this.hot = false;
      this.firing = inp.act && !this.hot;
      if (this.firing) {
        this.heat += T.guardHeatPerS * dt / g.ease;
        if (this.heat >= 1) { this.hot = true; this.heat = 1; g.emit('deny'); }
        if (this.cd <= 0) {
          this.cd = 1 / T.guardGunHz; const to = this.lock || far;
          g.emit('shoot', { x: to.x, y: to.y, z: to.z, hit: !!this.lock });
          if (this.lock === this.drop && this.lock) t.k += 0.02 * sp;
          else if (this.lock && (this.lock.hp -= sp) <= 0) this.kill(this.lock, t);
        }
      } else this.heat = Math.max(0, this.heat - T.guardCoolPerS * dt);
      if (this.hot) this.warn = 'Guns overheated';
      this.beam = w === 'all' && this.firing ? 0.6 : 0; this.aimAt = this.lock || far;
      this.glare = damp(this.glare, this.beam && this.lock === this.drop && this.lock ? 0.5 : 0, 5, dt);
      if (inp.altP && this.salvo <= 0) {
        this.salvo = T.guardSalvoS; g.emit('salvo', { x: far.x, y: far.y, z: far.z });
        for (const q of this.foes) if (!q.dead && offAxis(p, q) < 0.4 && (q.hp -= T.guardSalvoDmg) <= 0) this.kill(q, g.next);
        if (this.drop && offAxis(p, this.drop) < 0.4) t.k += 0.25;
      } else if (inp.altP) g.emit('deny');
    }
    for (const s of this.shells) {
      s.t += dt;
      if (s.t >= T.guardRailLeadS && !s.done) {
        s.done = true;
        if (s.hit) { this.drop.slow = 1; this.drop.wait = 0.35; t.k += 0.2; g.emit('clang', { x: this.drop.x, y: this.drop.y, z: this.drop.z }); g.add(T.ptsKill * 2, 'Direct hit'); }
      }
    }
    this.shells = this.shells.filter(s => !s.done);
    this.foes = this.foes.filter(q => !q.dead);
    if (this.drop && t.k >= 0.999 && !t.done) { g.complete(t); this.cd = 0.5; this.firing = false; this.beam = 0; this.turn(); }

    this.meters = [{ id: 'hp', label: 'Hull', v: this.hp, warn: this.hp < 0.35 }];
    if (w === 'gun' || w === 'all') this.meters.push({ id: 'heat', label: 'Heat', v: this.heat, warn: this.heat > 0.75 }, { id: 'salvo', label: 'Salvo', v: 1 - this.salvo / T.guardSalvoS, text: this.salvo > 0 ? `${Math.ceil(this.salvo)}s` : 'Ready' });
    if (w === 'rail') this.meters.push({ id: 'salvo', label: 'Railgun', v: clamp(1 - this.cd / T.guardRailCooldownS, 0, 1), text: this.cd > 0 ? 'Charging' : 'Ready' });
    if (w !== 'gun') this.meters.push({ id: 'n', label: 'On target', v: t.k });
  }
  marks() {
    const out = this.foes.map(f => ({ x: f.x, y: f.y, z: f.z, c: f.z > -300 ? 'red' : 'amber', shape: 'box', edge: f.z < -300 ? false : true, opt: true }));
    if (this.drop) out.push({ x: this.drop.x, y: this.drop.y, z: this.drop.z, t: this.g.next, k: this.g.next?.k, c: 'red', shape: 'ring' });
    return out;
  }
  bot(dt) {
    const w = this.weapon, p = this.p;
    let tgt = this.drop;
    const close = this.foes.slice().sort((a, b) => b.z - a.z)[0];
    if (!tgt || (close && close.z > -350)) tgt = close;
    if (!tgt) return {};
    const ey = wrap(yawTo(tgt.x, tgt.z) - p.yaw), ep = pitchTo(tgt.x, tgt.y, tgt.z) - p.pitch, r = 2.2 * dt;
    const on = Math.hypot(ey, ep) < 0.06;
    return { lx: -clamp(ey, -r, r), ly: clamp(ep, -r, r), act: on && !this.hot && (w !== 'rail' || this.cd <= 0), actP: on && this.cd <= 0, altP: this.foes.length > 4 && this.salvo <= 0 && on };
  }
}
