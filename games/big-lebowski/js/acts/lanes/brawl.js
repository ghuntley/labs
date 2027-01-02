// The parking-lot brawl: dodge wild kicks and swing a bowling bag that carries real weight.
// `Brawl` is the pure simulation; `brawl(g, o)` runs it in a scene.
import { K, clamp, damp, wrap, dampAngle, lerp, live, fitFov, say } from './lib.js';
import { game, help, rr } from './games.js';

const B = K.brawl;

export class Brawl {
  // o: { cx, cz, me: {x, z}, foe: {x, z}, rand, ease, hp }
  constructor(o = {}) {
    this.axis = o.axis; // preferred bearing of the fight, so it stays side-on to the camera
    this.cx = o.cx || 0; this.cz = o.cz || 0; this.R = o.arena || B.arenaM;
    this.rand = o.rand || Math.random; this.ease = o.ease || 1; this.assist = !!o.assist;
    this.me = { x: o.me?.x ?? this.cx - 1.2, z: o.me?.z ?? this.cz, vx: 0, vz: 0, ry: 0, dodge: 0, safe: 0, dcool: 0, dx: 0, dz: 0, stun: 0, mercy: 0, counter: 0, sinceDodge: 9 };
    this.foe = { x: o.foe?.x ?? this.cx + 1.2, z: o.foe?.z ?? this.cz, vx: 0, vz: 0, ry: 0, st: 'circle', t: 0, wait: B.firstWaitSec, kind: 'kick', warn: 1, dir: 1, guard: 0, open: 0, hp: o.hp || B.hp, max: o.hp || B.hp, n: 0, struck: false, heavy: false, kickAt: 0 };
    this.me.ry = this.bearing(); this.foe.ry = wrap(this.me.ry + Math.PI);
    const f = [Math.sin(this.me.ry), Math.cos(this.me.ry)];
    this.bag = { x: this.me.x + f[0] * 0.3, y: B.pivotM - B.armM + 0.05, z: this.me.z + f[1] * 0.3, vx: 0, vy: 0, vz: 0, speed: 0 };
    this.sw = { t: 9, side: 1, chain: 0, hit: true, buf: 0, drive: false, arc: 0, last: 0 };
    this.t = 0; this.acc = 0; this.stop = 0; this.events = []; this.over = false; this.endT = 0;
    this.stats = { hits: 0, heavy: 0, dodges: 0, perfect: 0, hurt: 0, swings: 0 };
    this.pending = { swing: false, dodge: false };
  }
  bearing() { return Math.atan2(this.foe.x - this.me.x, this.foe.z - this.me.z); }
  get dist() { return Math.hypot(this.foe.x - this.me.x, this.foe.z - this.me.z); }
  emit(k, o = {}) { this.events.push({ k, ...o }); }

  // inp: { mx, mz (world direction), swing, dodge }
  update(dt, inp = {}) {
    if (inp.swing) this.pending.swing = true;
    if (inp.dodge) this.pending.dodge = true;
    this.acc = Math.min(this.acc + dt, 0.1);
    const h = 1 / B.stepHz;
    while (this.acc >= h - 1e-9) { this.acc -= h; this.step(h, inp); }
  }

  step(h, inp) {
    const P = this.pending;
    if (P.swing) { this.sw.buf = K.bufferMs / 1000; P.swing = false; }
    if (P.dodge) { this.me.dbuf = K.bufferMs / 1000; P.dodge = false; }
    if (this.stop > 0) { this.stop -= h; return; }
    this.t += h;
    if (this.over) { this.endT += h; inp = {}; this.sw.buf = 0; this.me.dbuf = 0; }
    this.stepMe(h, inp); this.stepBag(h); this.stepFoe(h); this.separate();
    if (!this.over) {
      if (this.t > B.tireAfterSec) this.foe.hp -= B.tirePerSec * h;
      if (this.foe.hp <= 0 || this.t > B.maxSec) { this.over = true; this.foe.hp = Math.max(0, this.foe.hp); this.set('down'); this.emit('end'); }
    }
  }

  // ------------------------------------------------------------ the Dude
  stepMe(h, inp) {
    const m = this.me, s = this.sw;
    let mx = inp.mx || 0, mz = inp.mz || 0; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    for (const k of ['dodge', 'safe', 'dcool', 'stun', 'mercy', 'counter', 'dbuf']) m[k] = Math.max(0, (m[k] || 0) - h);
    m.sinceDodge += h; s.t += h; s.buf = Math.max(0, s.buf - h);

    if (m.dbuf > 0 && m.dcool <= 0 && m.stun < B.stunSec * 0.5) {
      m.dbuf = 0; m.stun = 0;
      let dx = mx, dz = mz;
      if (l < 0.3) { // no direction: sidestep out of the line of attack
        const b = this.bearing(), side = this.foe.dir || 1;
        dx = Math.cos(b) * side - Math.sin(b) * 0.5; dz = -Math.sin(b) * side - Math.cos(b) * 0.5;
      }
      const n = Math.hypot(dx, dz) || 1; m.dx = dx / n; m.dz = dz / n;
      m.dodge = B.dodgeSec; m.safe = B.dodgeSafeSec * this.ease; m.dcool = B.dodgeCoolSec; m.sinceDodge = 0; m.dodgeAt = this.t;
      s.drive = false; s.hit = true; // a dodge cancels the swing
      this.emit('dodge');
    }
    if (s.buf > 0 && s.t >= B.swingCoolSec && m.stun <= 0 && m.dodge <= 0) this.swing();

    if (m.dodge > 0) { const k = 0.55 + 0.45 * (m.dodge / B.dodgeSec); m.vx = m.dx * B.dodgeMps * k; m.vz = m.dz * B.dodgeMps * k; }
    else if (m.stun > 0) { m.vx = damp(m.vx, 0, 6, h); m.vz = damp(m.vz, 0, 6, h); }
    else {
      const swinging = s.drive, sp = B.moveMps * (swinging ? B.swingMoveMul : 1);
      let tx = mx * sp, tz = mz * sp;
      if (swinging && this.dist < B.magnetM && this.dist > B.lungeStopM) { const b = this.bearing(); tx += Math.sin(b) * B.lungeMps; tz += Math.cos(b) * B.lungeMps; }
      m.vx = damp(m.vx, tx, B.accelPerSec, h); m.vz = damp(m.vz, tz, B.accelPerSec, h);
    }
    m.x += m.vx * h; m.z += m.vz * h; this.bound(m);
    if (m.stun <= 0) m.ry = dampAngle(m.ry, this.bearing(), B.turnPerSec * (s.drive ? 2 : 1), h);
  }

  swing() {
    const s = this.sw, b = this.bag, m = this.me;
    s.chain = s.t < B.chainSec ? Math.min(B.chainMax, s.chain + 1) : 0;
    Object.assign(s, { t: 0, buf: 0, hit: false, side: -s.side, drive: true, arc: 0 });
    this.stats.swings++;
    // each arc starts off to one side and sweeps across the front
    const a = m.ry - s.side * 1.6, r = 0.6;
    b.x = lerp(b.x, m.x + Math.sin(a) * r, 0.7); b.z = lerp(b.z, m.z + Math.cos(a) * r, 0.7); b.y = Math.max(b.y, 0.75);
    s.last = Math.atan2(b.x - m.x, b.z - m.z);
    const v0 = 2.5 + s.chain * 0.8;
    b.vx = m.vx + Math.cos(s.last) * s.side * v0; b.vz = m.vz - Math.sin(s.last) * s.side * v0; b.vy = 1;
    this.emit('swing', { chain: s.chain });
  }

  // ------------------------------------------------------------ the bag
  stepBag(h) {
    const b = this.bag, m = this.me, s = this.sw, px = m.x, py = B.pivotM, pz = m.z;
    let rx = b.x - px, rz = b.z - pz; const rl = Math.hypot(rx, rz) || 1e-3;
    b.vy -= B.gravity * h;
    if (s.drive) {
      const a = Math.atan2(rx, rz); s.arc += wrap(a - s.last) * s.side; s.last = a;
      if (s.t > B.swingDriveSec || s.arc > B.swingArcRad) s.drive = false;
    }
    const driving = s.drive;
    if (driving) {
      const tx = rz / rl * s.side, tz = -rx / rl * s.side, want = B.swingMps + s.chain * B.swingGainMps;
      const now = (b.vx - m.vx) * tx + (b.vz - m.vz) * tz, d = clamp((want - now) * 20, 0, B.swingDrive);
      b.vx += tx * d * h; b.vz += tz * d * h;
      b.vy += (B.gravity + (B.swingHeightM - b.y) * 60 - b.vy * 8) * h;
    } else {
      // the arms draw it back in front
      const k = s.t < 0.55 ? 0.2 : 1, ax = px + Math.sin(m.ry) * B.restAheadM, az = pz + Math.cos(m.ry) * B.restAheadM;
      b.vx += (ax - b.x) * B.restPullPerSec2 * k * h; b.vz += (az - b.z) * B.restPullPerSec2 * k * h;
    }
    const dr = Math.exp(-(driving ? 0.2 : s.t < 0.6 ? B.bagDampPerSec * 3 : B.bagDampPerSec * 5) * h);
    b.vx = m.vx + (b.vx - m.vx) * dr; b.vz = m.vz + (b.vz - m.vz) * dr; b.vy *= dr;
    const sp = Math.hypot(b.vx - m.vx, b.vy, b.vz - m.vz);
    if (sp > B.maxBagMps) { const k = B.maxBagMps / sp; b.vx = m.vx + (b.vx - m.vx) * k; b.vy *= k; b.vz = m.vz + (b.vz - m.vz) * k; }
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    // tether
    rx = b.x - px; const ry = b.y - py; rz = b.z - pz; const L = Math.hypot(rx, ry, rz) || 1e-3;
    if (L > B.armM) {
      const nx = rx / L, ny = ry / L, nz = rz / L;
      b.x = px + nx * B.armM; b.y = py + ny * B.armM; b.z = pz + nz * B.armM;
      const out = (b.vx - m.vx) * nx + b.vy * ny + (b.vz - m.vz) * nz;
      if (out > 0) { b.vx -= nx * out; b.vy -= ny * out; b.vz -= nz * out; }
    }
    // keep it out of the legs
    rx = b.x - px; rz = b.z - pz; const q = Math.hypot(rx, rz);
    if (q < 0.25) { const nx = q > 1e-3 ? rx / q : Math.sin(m.ry), nz = q > 1e-3 ? rz / q : Math.cos(m.ry); b.x = px + nx * 0.25; b.z = pz + nz * 0.25; }
    if (b.y < B.bagRadiusM) { b.y = B.bagRadiusM; if (b.vy < 0) b.vy *= -0.2; }
    b.speed = Math.hypot(b.vx - m.vx, b.vy, b.vz - m.vz);

    const f = this.foe;
    if (!s.hit && !this.over && s.t < 0.6 && b.speed > B.hitSpeedMps && Math.hypot(b.x - f.x, b.z - f.z) < B.hitReachM * (this.assist ? 1.25 : 1)) this.strike();
  }

  // Is he open to a clean hit?
  get open() { const f = this.foe; return f.open > 0 || this.me.counter > 0 || (f.n === 0 && this.stats.hits === 0); }

  strike() {
    const s = this.sw, b = this.bag, f = this.foe, m = this.me;
    s.hit = true; s.drive = false;
    const heavy = b.speed > B.heavySpeedMps || s.chain >= 2 || (m.counter > 0 && f.open === B.openHits), a = this.bearing(), at = { x: b.x, y: b.y, z: b.z, speed: b.speed };
    const bounce = k => { b.vx = m.vx + (b.vx - m.vx) * k; b.vz = m.vz + (b.vz - m.vz) * k; b.vy *= 0.3; };
    let broke = false;
    if (!this.open) {
      f.guard += heavy ? 1.5 : 1;
      if (f.guard < B.guardBreak || f.st !== 'circle') {
        f.hp -= B.guardChip; f.vx = Math.sin(a) * 1.5; f.vz = Math.cos(a) * 1.5;
        if (f.st === 'circle') f.wait = Math.min(f.wait, 0.6);
        this.stop = B.hitStopMs / 2000; this.stats.blocked = (this.stats.blocked || 0) + 1;
        this.emit('block', at); bounce(-0.4); return;
      }
      broke = true;
    }
    const counter = m.counter > 0;
    f.hp -= broke ? B.guardBreakHit : (heavy ? B.heavyHit : B.lightHit) * (counter ? B.counterMul : 1);
    f.guard = 0; f.open = Math.max(0, f.open - 1); if (!f.open) m.counter = 0;
    this.stats.hits++; if (heavy) this.stats.heavy++;
    const k = heavy ? B.heavyKnockMps : B.knockMps;
    f.vx = Math.sin(a) * k; f.vz = Math.cos(a) * k;
    f.heavy = heavy && !broke; this.set('reel');
    this.stop = (heavy ? B.heavyStopMs : B.hitStopMs) / 1000;
    this.emit('hit', { heavy, counter, ...at });
    bounce(B.hitBounce);
  }

  // ------------------------------------------------------------ the kicker
  set(st) { this.foe.st = st; this.foe.t = 0; }
  get heat() { return clamp(1 - this.foe.hp / this.foe.max, 0, 1); }
  reach(kind = this.foe.kind) { return kind === 'fly' ? { r: B.flyDistM, w: B.flyWidthM } : kind === 'high' ? { r: B.highReachM, c: B.highConeRad } : { r: B.kickReachM, c: B.kickConeRad }; }

  attack() {
    const f = this.foe, d = this.dist;
    f.kind = f.n === 0 ? 'kick' : d > B.flyFromM ? 'fly' : (f.n % 4 === 3 ? 'fly' : this.rand() < 0.4 ? 'high' : 'kick');
    const base = f.kind === 'fly' ? B.flyWarnSec : lerp(B.warnSec, B.warnMinSec, this.heat) * (f.kind === 'high' ? B.highWarnMul : 1);
    f.warn = base * this.ease * (f.n === 0 ? B.firstWarnMul : 1);
    f.n++; f.struck = false; f.open = 0; this.set('warn');
    this.emit('warn', { kind: f.kind, n: f.n });
  }

  stepFoe(h) {
    const f = this.foe, m = this.me, d = this.dist || 1e-3, ux = (m.x - f.x) / d, uz = (m.z - f.z) / d, to = Math.atan2(ux, uz);
    f.t += h;
    const go = (tx, tz, k = 8) => { f.vx = damp(f.vx, tx, k, h); f.vz = damp(f.vz, tz, k, h); };
    switch (f.st) {
      case 'circle': {
        f.wait -= h;
        const want = f.wait <= 0 ? (f.n > 0 && f.n % 4 === 3 ? 3.2 : B.kickReachM * 0.8) : B.foeKeepM;
        const push = clamp((d - want) * 3, -B.foeMps, B.foeMps);
        if (this.axis !== undefined) {
          // circle back toward the axis when the pair drifts end-on
          let off = wrap(this.bearing() - this.axis); if (Math.abs(off) > Math.PI / 2) off = wrap(off + Math.PI);
          if (Math.abs(off) > B.axisSlackRad) f.dir = off > 0 ? 1 : -1;
        }
        const c = f.wait > 0 ? B.foeCircleMps * f.dir : 0;
        // drift back toward the middle of the ring
        const hx = (this.cx - f.x) * B.homePull, hz = (this.cz - f.z) * B.homePull;
        go(ux * push + uz * c + hx, uz * push - ux * c + hz);
        f.ry = dampAngle(f.ry, to, 10, h);
        if (f.wait <= 0 && (d < B.kickReachM * 0.95 || (f.n > 0 && (f.n % 4 === 3 ? d > B.flyFromM || f.t > 3 : f.wait < -1.5 && d > B.flyFromM)))) this.attack();
        break;
      }
      case 'warn':
        go(0, 0, 10);
        if (f.t < f.warn * B.trackUntil) f.ry = dampAngle(f.ry, to, 8, h);
        if (f.t >= f.warn) { this.set('strike'); f.kickAt = this.t; this.emit('kick', { kind: f.kind }); }
        break;
      case 'strike': {
        const fly = f.kind === 'fly', dur = fly ? B.flySec : B.kickSec, sp = fly ? B.flyDistM / B.flySec : f.t < 0.2 ? B.kickStepMps : 0;
        f.vx = Math.sin(f.ry) * sp; f.vz = Math.cos(f.ry) * sp;
        if (!f.struck && f.t > (fly ? 0.02 : 0.08) && this.touches()) this.land();
        if (f.t >= dur) {
          if (!f.struck) { f.struck = true; if (m.sinceDodge < 0.9) this.evaded(); else { f.open = 1; this.emit('whiff'); } }
          this.set('recover');
        }
        break;
      }
      case 'recover':
        go(0, 0, 8);
        if (f.t > (f.kind === 'fly' ? B.flyRecoverSec : B.recoverSec) * this.ease) this.rest();
        break;
      case 'reel':
        go(0, 0, 6);
        if (f.t > (f.heavy ? B.heavyReelSec : B.reelSec)) { if (f.open > 0) { f.kind = 'kick'; this.set('recover'); f.t = 0.5; } else { this.rest(); f.wait = Math.min(f.wait, 0.8); } }
        break;
      default: go(0, 0, 5);
    }
    f.x += f.vx * h; f.z += f.vz * h; this.bound(f);
  }
  rest() { const f = this.foe; f.open = 0; this.me.counter = 0; this.set('circle'); f.wait = lerp(B.gapSec, B.gapMinSec, this.heat) * (0.8 + this.rand() * 0.5) * this.ease; if (this.rand() < 0.5) f.dir = -f.dir; }

  touches() {
    const f = this.foe, R = this.reach(), d = this.dist;
    if (f.kind === 'fly') return d < R.w + B.hurtRadiusM;
    return d < R.r + B.hurtRadiusM * 0.5 && Math.abs(wrap(Math.atan2(this.me.x - f.x, this.me.z - f.z) - f.ry)) < R.c;
  }
  land() {
    const f = this.foe, m = this.me; f.struck = true;
    if (m.safe > 0) return this.evaded();
    if (m.mercy > 0) return;
    if (f.n === 1 && !this.stats.hurt && this.assist) return this.emit('whiff');
    this.stats.hurt++;
    const a = this.bearing() + Math.PI;
    m.vx = Math.sin(a) * B.hurtPushMps; m.vz = Math.cos(a) * B.hurtPushMps; m.stun = B.stunSec; m.mercy = B.mercySec; m.counter = 0;
    Object.assign(this.sw, { chain: 0, t: 9, hit: true, drive: false });
    this.stop = B.hitStopMs / 1000;
    this.emit('hurt', { kind: f.kind });
  }
  evaded() {
    const m = this.me, perfect = this.foe.kickAt - (m.dodgeAt ?? -9) < B.perfectDodgeSec * this.ease;
    this.stats.dodges++; if (perfect) this.stats.perfect++;
    m.counter = B.counterSec; this.foe.open = B.openHits;
    this.emit('evade', { perfect });
  }

  bound(o) {
    const dx = o.x - this.cx, dz = o.z - this.cz, d = Math.hypot(dx, dz);
    if (d > this.R) { o.x = this.cx + dx / d * this.R; o.z = this.cz + dz / d * this.R; }
  }
  separate() {
    const m = this.me, f = this.foe; if (f.st === 'strike' && f.kind === 'fly') return;
    const d = this.dist; if (d >= B.bodyM || d < 1e-4) return;
    const k = (B.bodyM - d) / 2 / d, dx = (f.x - m.x) * k, dz = (f.z - m.z) * k;
    m.x -= dx; m.z -= dz; f.x += dx; f.z += dz;
  }

  // A reasonable player, for the autopilot. Returns world-space input.
  auto() {
    const m = this.me, f = this.foe, d = this.dist || 1, ux = (f.x - m.x) / d, uz = (f.z - m.z) / d;
    if (this.over) return {};
    if (f.st === 'warn' && f.warn - f.t < 0.15) return { mx: uz, mz: -ux, dodge: true };
    if (f.st === 'warn') return { mx: -ux * 0.5, mz: -uz * 0.5 };
    if (f.st === 'strike') return { mx: uz, mz: -ux };
    if (f.n === 0 && this.stats.hits >= 1) return {};
    if (!this.open && this.t < 40) return d > 2.2 ? { mx: ux, mz: uz } : {};
    const o = d > 1.3 ? { mx: ux, mz: uz } : {};
    if (d < 2.0 && this.sw.t > 0.55) o.swing = true;
    return o;
  }
}

// ------------------------------------------------------------ in a scene
// o: { foe, at: [x, z], yaw (camera bearing), lines: { start, hurt, swing, dodge, ally, tired }, each(dt, g, S) }
export function brawl(g, o) {
  const me = g.me, foe = g.a(o.foe), L = o.lines || {};
  for (const k in L) g.block(L[k]);
  let S, G, yaw = o.yaw ?? 0, said = {}, quietT = -9, flank = 0;
  const bark = k => { if (L[k] && !said[k] && !g.speaking && S.t - quietT > 6) { said[k] = true; quietT = S.t; say(g, L[k]); return true; } return false; };
  const toWorld = (x, y) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { mx: s * y - c * x, mz: c * y + s * x }; };
  const toInput = ({ mx = 0, mz = 0, swing, dodge }) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { x: -c * mx + s * mz, y: s * mx + c * mz, press: !!swing, alt: !!dodge }; };

  const view = live((dt, g, St) => {
    const A = St?.v?.cam?.aspect || g.aspect || 16 / 9;
    const cx = (S.me.x + S.foe.x) / 2, cz = (S.me.z + S.foe.z) / 2, d = (B.camDistM + Math.max(0, S.dist - 2) * 0.5) * (A < 1 ? 1.2 : 1);
    const pos = [cx - Math.sin(yaw) * d, B.camHeightM, cz - Math.cos(yaw) * d], at = [cx, B.camAimM, cz];
    // only the part of the gap that lies across the frame needs room
    const across = Math.abs(Math.sin(S.bearing() - yaw)) * S.dist, deep = Math.abs(Math.cos(S.bearing() - yaw)) * S.dist / 2;
    // keep headroom over the nearer fighter, flying kicks included
    const tallFov = fitFov(A < 1 ? B.camTallFrameM : B.camFrameM, 0, Math.max(2, d - deep), A);
    return { pos, at, fov: Math.max(B.camFovDeg, tallFov, fitFov(0, Math.max(A < 1 ? 2.6 : 3.4, across + (A < 1 ? 1.6 : 2.0)), d, A)), dof: 0, k: 6 };
  });

  const show = () => {
    const m = S.me, f = S.foe, b = S.bag, s = S.sw;
    me.b.x = m.x; me.b.z = m.z; me.b.ry = m.ry; foe.b.x = f.x; foe.b.z = f.z; foe.b.ry = f.ry;
    const c = Math.cos(m.ry), sn = Math.sin(m.ry), rx = b.x - m.x, rz = b.z - m.z;
    const lx = rx * c - rz * sn, lz = rx * sn + rz * c;
    Object.assign(me.v, { bag: [lx, b.y, lz], twist: clamp(Math.atan2(lx, lz) * 0.5, -0.9, 0.9), lean: 0.15 + clamp(lz, 0, 1) * 0.2, effort: s.t < 0.5, side: clamp((m.dx * c - m.dz * sn), -1, 1) });
    const sp = Math.hypot(m.vx, m.vz);
    if (m.dodge > 0 || (m.safe > 0 && m.sinceDodge < 0.35)) { me.anim = 'evade'; me.b.speed = 0; me.over = null; }
    else if (m.stun > 0) { me.anim = 'reel'; me.b.speed = 0; me.over = null; }
    else if (sp > 0.6 && s.t > 0.5) { me.anim = 'bagSwing'; me.b.speed = sp; me.over = 'bagArms'; }
    else { me.anim = 'bagSwing'; me.b.speed = 0; me.over = null; }

    const fs = Math.hypot(f.vx, f.vz); foe.b.speed = 0; foe.v.high = f.kind === 'high';
    if (f.st === 'warn') { foe.anim = 'chamber'; foe.v.u = clamp(f.t / f.warn * 1.6, 0, 1); if (f.kind === 'fly') foe.v.high = true; }
    else if (f.st === 'strike') { foe.anim = f.kind === 'fly' ? 'flyKick' : 'kickOut'; foe.v.u = f.t / (f.kind === 'fly' ? B.flySec : B.kickSec); }
    else if (f.st === 'recover') foe.anim = f.kind === 'fly' || (f.open > 0 && f.t > 0.15) ? 'winded' : 'karate';
    else if (f.st === 'reel') foe.anim = f.heavy ? 'reel' : 'doubled';
    else if (f.st === 'down') foe.anim = 'doubled';
    else { foe.anim = 'karate'; foe.b.speed = fs > 0.5 ? fs : 0; }
  };

  const react = e => {
    const f = S.foe, m = S.me;
    switch (e.k) {
      case 'swing': g.sfx('whoosh', 0.45 + e.chain * 0.1, 0.7 + e.chain * 0.08); if (S.stats.hits >= 3) bark('swing'); break;
      case 'dodge': g.sfx('cloth', 0.6); g.burst('dust', [m.x, 0.1, m.z], { n: 6 }); break;
      case 'warn': g.sfx('warn', 0.5, e.kind === 'fly' ? 0.8 : e.kind === 'high' ? 1.2 : 1); if (e.n === 1) bark('start'); break;
      case 'kick': g.sfx('whoosh', 0.6, 1.2); if (e.kind === 'fly') g.sfx('scream', 0.15, 1.3); break;
      case 'hit': {
        g.sfx(e.heavy ? 'whack' : 'thud', e.heavy ? 0.9 : 0.7, 0.9 + g.rand() * 0.2); if (e.heavy) g.sfx('bonk', 0.5);
        g.shake(e.heavy ? B.shakeHeavy : B.shakeLight); g.rumble(e.heavy ? 0.7 : 0.4, e.heavy ? 140 : 70);
        g.burst('dust', [e.x, e.y, e.z], { n: e.heavy ? 14 : 7 });
        S.flash = 1;
        G.hit(e.heavy || e.counter ? 2 : 1, e.counter ? 'Counter!' : e.heavy ? 'Sixteen pounds!' : 'Thwack');
        if (S.heat > 0.5) bark('ally');
        break;
      }
      case 'block':
        g.sfx('bump', 0.6, 1.1); g.rumble(0.2, 40); g.burst('dust', [e.x, e.y, e.z], { n: 4 });
        if (S.stats.blocked === 2 || S.stats.blocked % 6 === 0) g.toast('He’s guarding. Dodge a kick, then swing');
        break;
      case 'evade':
        G.hit(e.perfect ? 2 : 1, e.perfect ? 'Close one!' : 'Dodged'); g.sfx('good', 0.4);
        if (e.perfect && S.stats.perfect % 3 === 1) g.slow(0.3, 0.45);
        if (S.stats.dodges >= 2) bark('dodge');
        break;
      case 'whiff': break;
      case 'hurt':
        g.sfx('punch', 0.8); g.sfx('groan', 0.4); g.shake(0.45); g.rumble(0.8, 160); g.grade.hurt = 0.5; g.after(0.4, () => { g.grade.hurt = 0; });
        G.miss('Oof'); bark('hurt');
        break;
      case 'end':
        g.sfx('bonk', 0.9, 0.8); g.sfx('boing', 0.4); g.slow(0.7, 0.35); g.shake(0.5); g.burst('dust', [f.x, 0.2, f.z], { n: 16 });
        break;
    }
  };

  return game(g, {
    kind: 'brawl', mode: 'move', cam: view, buttons: { act: 'Swing', alt: 'Dodge' }, goal: o.goal || 'Fend him off with your ball bag',
    help: help('WASD move · Space swing (keep swinging to build speed) · Q dodge', 'Stick to move · Swing the bag · Dodge the kicks', 'Stick move · A swing · B dodge'),
    start(g, G_) {
      G = G_;
      S = G.S = new Brawl({ cx: o.at[0], cz: o.at[1], arena: o.arena, me: { x: me.x, z: me.z }, foe: { x: foe.x, z: foe.z }, rand: g.rand, ease: g.ease, axis: (o.yaw ?? 0) + ((g.aspect || 16 / 9) < 1 ? 0.7 : Math.PI / 2), assist: g.assist, hp: o.hp });
      S.bound(S.me); S.bound(S.foe);
      for (const a of [me, foe]) { a.stop(); a.once = null; a.faceTo = undefined; a.hold(null); a.look(null); }
      g.state.brawl = S; show();
    },
    update(dt, inp, g, G) {
      S.update(dt, { ...toWorld(inp.x || 0, inp.y || 0), swing: inp.press, dodge: inp.alt });
      for (const e of S.events.splice(0)) react(e);
      S.flash = Math.max(0, (S.flash || 0) - dt * 6);
      // drift round to keep both in view, near the chosen bearing
      const b = S.bearing(), home = o.yaw ?? 0;
      if (!flank || Math.abs(wrap(b + flank - yaw)) > 2) flank = Math.abs(wrap(b + Math.PI / 2 - yaw)) < Math.PI / 2 ? Math.PI / 2 : -Math.PI / 2;
      // a little over the Dude's shoulder
      const tall = (g.aspect || 16 / 9) < 1;
      const want = home + clamp(wrap(b + flank * (tall ? 0.45 : 0.8) - home), -B.camSwingRad, B.camSwingRad);
      yaw = dampAngle(yaw, want, B.camTurnPerSec, dt);
      show(); o.each?.(dt, g, S);
      if (S.t > 30) bark('tired');
      const f = S.foe, warn = f.st === 'warn';
      g.hud.hint = warn && f.n <= 2 ? 'Dodge now!' : S.stats.swings === 0 && S.t > 1 ? 'Swing that bag' : S.open && f.n > 0 && S.stats.hits < 5 ? 'He’s open. Swing!' : '';
      const hp = clamp(f.hp / f.max, 0, 1), mom = clamp(S.bag.speed / B.maxBagMps, 0, 1), wu = warn ? f.t / f.warn : 0;
      g.hud.track = { label: warn ? (f.kind === 'fly' ? 'Flying kick! Dodge!' : 'Kick coming! Dodge!') : S.over ? 'Franz has had enough' : S.open && f.n > 0 ? 'He’s open! Swing!' : o.label || 'Franz’s fighting spirit', draw: (c, w, h, C) => {
        rr(c, 0, h * 0.12, w, h * 0.45, C.dim); rr(c, 0, h * 0.12, w * hp, h * 0.45, S.flash > 0.3 ? C.cream : S.open ? C.avocado : C.rust);
        if (warn) { rr(c, 0, h * 0.12, w, h * 0.45, 'rgba(20,10,5,.6)'); rr(c, w / 2 - w / 2 * wu, h * 0.12, w * wu, h * 0.45, f.kind === 'fly' ? '#ff7a2a' : '#ffcf3a'); }
        rr(c, 0, h * 0.72, w, h * 0.16, C.dim, 3); rr(c, 0, h * 0.72, w * mom, h * 0.16, mom * B.maxBagMps > B.heavySpeedMps ? C.mustard : C.teal, 3);
      } };
      if (S.over && S.endT > B.endSec) return G.result({ ...S.stats, time: S.t });
    },
    auto: () => toInput(S.auto()),
    end(g) {
      g.state.brawl = null; g.grade.hurt = 0;
      for (const a of [me, foe]) { a.b.speed = 0; a.over = null; a.v = {}; }
      me.anim = 'idle'; foe.anim = 'doubled';
    },
  });
}
