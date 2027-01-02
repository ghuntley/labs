// Maps simulation events and per-frame state onto particles, ribbons, shells and lights.
import { K } from './fx.js';
import { ST } from './consts.js';
import { FEEL } from './tuning.js';
import { hex, m4, compose, add, sub, scale, madd, norm, cross, mix3, len, dist, qi } from './math.js';
import { rng, clamp, smooth, lerp } from './noise.js';

const UP = [0, 1, 0];
const DEFAULT_FX = { core: '#ffffff', glow: '#ffd27a' };

export class Effects {
  constructor(R, content) {
    this.R = R; this.content = content; this.r = rng(11);
    this.density = clamp(R.q.particles / 4000, 0.25, 1.2);
    this.pal = content.names.fx.map(n => this.palette(content.fx[n]));
    this.fallback = this.palette(DEFAULT_FX);
    this.cache = {}; this.flashScale = 1;
    this.reset();
  }
  reset() { this.lights = []; this.domes = []; this.bolts = []; this.waves = []; this.ghosts = []; this.trails = new Map(); this.flash = [1, 1, 1, 0]; this.impact = 0; this.aber = 0; this.time = 0; this.flashLog = []; this.scars = []; this.R.add.clear(); this.R.alpha.clear(); }
  palette(d = DEFAULT_FX) { return { core: hex(d.core ?? '#ffffff'), glow: hex(d.glow ?? '#ffd27a'), arcs: !!d.arcs, size: d.size ?? 1 }; }
  fx(i) { return (typeof i === 'string' ? (this.cache[i] ??= this.palette(this.content.fx[i])) : this.pal[i]) ?? this.fallback; }
  fxOf(mv, view) { const m = this.content.moveList[mv]; return m?.fx ? this.fx(m.fx) : view?.ki ?? this.fallback; }
  n(k) { return Math.max(1, Math.round(k * this.density)); }
  dir() { const r = this.r, z = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; }
  get dust() { return scale(mix3(this.R.env.dust, this.R.env.rock, 0.3), 1.5); }

  light(p, r, col, k, life) { if (this.lights.length < 24) this.lights.push({ p: [...p], r, col, k, life, t: 0 }); }
  dome(p, r0, r1, col, life, k = 1) { if (this.domes.length < 16) this.domes.push({ p: [...p], r0, r1, col, life, t: 0, k }); }
  wave(p, size, k = 1) { if (FEEL.on.shockwaves && this.waves.length < 4) this.waves.push({ p: [...p], size, k, t: 0, life: 0.5 }); }
  screenFlash(col, k) {
    k *= this.flashScale; if (!FEEL.on.flash || k <= 0) return;
    this.flashLog = this.flashLog.filter(t => this.time - t < 1);
    if (this.flashLog.length >= FEEL.flashMaxPerSec) return;
    this.flashLog.push(this.time);
    if (k > this.flash[3]) this.flash = [col[0], col[1], col[2], k];
  }
  ghost(view, col, life = 0.25, k = 0.6) {
    if (!FEEL.on.afterimages || !view || this.ghosts.length > 14) return;
    this.ghosts.push({ model: view.low ?? view.model, mats: Float32Array.from(view.draw.mats), col, life, t: 0, k });
  }

  // ---------- primitives ----------
  sparks(p, d, col, n, speed = 14, life = FEEL.sparkLifeSec, size = 0.035) {
    const A = this.R.add, r = this.r;
    for (let i = 0, m = this.n(n); i < m; i++) {
      const v = scale(norm(add(scale(this.dir(), 0.9), scale(d, 0.8))), speed * r.range(0.4, 1.3));
      A.emit({ p, v, kind: K.spark, size: size * r.range(0.6, 1.4), size1: size * 0.3, life: life * r.range(0.5, 1.3), col: scale(col, 6), col1: scale(col, 2), drag: 4, grav: 6, stretch: 0.025 });
    }
  }
  /** A few long, fast lines thrown along the blow. */
  streaks(p, d, col, n, s = 1) {
    const A = this.R.add, r = this.r;
    for (let i = 0; i < n; i++) {
      const v = scale(norm(add(scale(this.dir(), 0.45), d)), r.range(14, 24) * s);
      A.emit({ p, v, kind: K.streak, size: 0.03 * s, size1: 0.005, life: r.range(0.08, 0.14), col: scale(col, 5), col1: scale(col, 1.5), drag: 8, stretch: 0.03 });
    }
  }
  glow(p, col, s0, s1, life, k = 3) { this.R.add.emit({ p, kind: K.glow, size: s0, size1: s1, life, col: scale(col, k) }); }
  flare(p, col, s, life = 0.15, k = 4) { this.R.add.emit({ p, kind: K.flare, size: s, size1: s * 1.3, life, col: scale(col, k) }); }
  ring(p, col, s0, s1, life, axis, k = 2.2) { this.R.add.emit({ p, kind: K.ring, size: s0, size1: s1, life, col: scale(col, k), flat: !!axis, v: axis }); }
  puff(p, v, s0, s1, life, col = this.dust, a = 0.5, o = {}) { this.R.alpha.emit({ p, v, kind: K.smoke, size: s0, size1: s1, life, col, a, drag: 2.2, grav: -0.6, fadeIn: true, ...o }); }
  dustRing(p, R, n = 14, a = 0.55) {
    const r = this.r;
    for (let i = 0, m = this.n(n); i < m; i++) {
      const an = i / m * 6.283 + r(), d = [Math.cos(an), 0, Math.sin(an)];
      this.puff(add(madd(p, d, R * 0.4), [0, R * 0.12, 0]), add(scale(d, R * r.range(1.5, 2.6)), [0, r.range(0.5, 2.5), 0]), R * 0.25, R * r.range(0.45, 0.7), r.range(1.0, 1.8), this.dust, a * 0.75);
    }
  }
  dustCloud(p, R, n = 8, d = UP) {
    const r = this.r;
    for (let i = 0, m = this.n(n); i < m; i++) {
      const o = this.dir();
      this.puff(madd(p, o, R * 0.6), add(scale(o, R * 1.2), scale(d, R * 1.5)), R * 0.5, R * r.range(1.1, 1.7), r.range(1.5, 3), scale(this.dust, r.range(0.8, 1.1)), 0.45, { drag: 1.8 });
    }
  }
  fireball(p, R, pal, n = 8, fire = false) {
    const A = this.R.add, r = this.r, c = fire ? [1, 0.35, 0.06] : pal.glow;
    for (let i = 0, m = this.n(n); i < m; i++) {
      const o = this.dir(); o[1] = Math.abs(o[1]) * 0.8 + 0.1;
      A.emit({ p: madd(p, o, R * 0.3), v: scale(o, R * r.range(1, 2.5)), kind: K.fire, size: R * 0.5, size1: R * r.range(0.8, 1.3), life: r.range(0.4, 0.9), col: scale(c, 2.2), col1: scale(c, 0.6), drag: 3, grav: -2 });
    }
  }
  explosion(p, R, pal, ground) {
    const big = R > 2.5;
    this.glow(p, pal.glow, R * 1.2, R * 2.4, 0.35, 2.5); this.glow(p, pal.core, R * 0.7, R * 1.2, 0.18, 4);
    this.flare(p, pal.glow, R * 2, 0.2, 2.5);
    this.sparks(p, UP, pal.glow, big ? 24 : 8, 10 + R * 3, 0.6);
    this.light(add(p, [0, 1, 0]), 8 + R * 5, pal.glow, 2 + R * 0.5, 0.4 + R * 0.05);
    if (big) {
      this.fireball(p, R, pal, 6 + R);
      if (R > 4 || this.domes.length < 3) this.dome(p, R * 0.3, R * 1.4, scale(pal.glow, 1.4), 0.45);
      this.wave(p, R * 3, 0.6);
      if (ground) { this.ring(add(p, [0, 0.4, 0]), pal.glow, R * 0.5, R * 2.5, 0.5, UP); for (let i = 0; i < this.n(5); i++) this.puff(add(p, [this.r.range(-1, 1) * R * 0.5, R * 0.5, this.r.range(-1, 1) * R * 0.5]), [this.r.range(-2, 2), R * 1.2, this.r.range(-2, 2)], R * 0.6, R * 1.6, 3, [0.12, 0.1, 0.09], 0.5, { delay: 0.25, drag: 1 }); }
    } else if (ground) this.puff(p, [0, 2, 0], 0.6, 2, 1.2);
  }
  arc(a, b, col, life = 0.12, w = 0.05, jag = 0.25) { if (this.bolts.length < 40) this.bolts.push({ a, b, col, life, t: 0, w, jag, seed: this.r() * 1e6 }); }

  // ---------- events ----------
  event(e, views, me) {
    const p = [e.x, e.y, e.z], d = [e.dx, e.dy, e.dz], A = views[e.a], B = views[e.b];
    const mine = e.a === me || e.b === me;
    switch (e.type) {
      case 'hit': {
        if (!FEEL.on.hitSparks) break;
        const mv = this.content.moveList[e.mv], heavy = e.w >= 2, crit = (e.w | 0) & 1;
        const pal = this.fxOf(e.mv, A), col = crit ? mix3(pal.glow, [1, 0.8, 0.3], 0.5) : pal.glow;
        if (mv && (mv.kind === 'beam' || mv.kind === 'blast')) { this.sparks(p, scale(d, -1), col, 5, 10); break; }
        // Draw the blow where the limb meets the body.
        let at = p;
        if (A) { const h = A.anim.effector(); if (dist(h, p) < 1.6) at = mix3(p, h, 0.8); }
        const quick = mv?.flags.includes('quick'), big = mv && (heavy || !mv.paired) && (mv.kind === 'finisher' || mv.flags.includes('execute') || mv.shake >= 0.4);
        const s = (big ? 1.7 : heavy ? 1.25 : crit ? 1.1 : quick ? 0.75 : 0.9) * FEEL.impactSize;
        const white = mix3(col, [1, 1, 1], 0.6);
        this.flare(at, white, 0.5 * s, 0.08 + 0.03 * s, 3);
        this.glow(at, col, 0.2 * s, 0.55 * s, 0.1, 1.8);
        this.sparks(at, d, white, (heavy ? FEEL.sparksHeavy : FEEL.sparksLight) * (quick ? 0.6 : 1), 9 * s);
        if (heavy || crit) this.streaks(at, d, white, heavy ? 5 : 3, s);
        if (big) { this.ring(at, col, 0.2, 0.9 * s, FEEL.ringLifeSec, len(d) > 0.1 ? d : null, 1.2); this.light(at, 6 * s, col, 2.5 * s, 0.18); this.wave(at, 4, mine ? 0.6 : 0.3); if (mine) this.aber = Math.max(this.aber, 0.4); }
        else if (heavy) this.light(at, 4, col, 1.5, 0.12);
        if (heavy && B && !B.air && B.alt < 1) for (let i = 0; i < this.n(3); i++) this.puff([B.pos[0], B.ground + 0.15, B.pos[2]], add(scale(d, 2 + this.r() * 2), [this.r.range(-1, 1), 0.6, this.r.range(-1, 1)]), 0.25, 0.8, 0.7, this.dust, 0.3);
        if (B) B.anim.flinch = 0;
        break;
      }
      case 'thud': {
        if (e.w === 1) { this.flare(p, [1, 1, 1], 0.5, 0.1, 2); break; }
        const g = [p[0], (A?.ground ?? p[1] - 0.9) + 0.1, p[2]];
        this.dustRing(g, 0.9 * e.v, 7, 0.35);
        if (e.v > 1.2) { this.dustRing(g, 1.4, 6, 0.3); if (this.content.moveList[e.mv]?.kind === 'finisher') { this.ring(add(g, [0, 0.1, 0]), [1, 0.95, 0.85], 0.3, 1.8, 0.22, UP, 0.8); this.wave(g, 3, 0.4); } }
        break;
      }
      case 'armor': this.sparks(p, scale(d, -1), [1, 0.7, 0.4], 8, 10); this.ring(p, [1, 0.8, 0.6], 0.2, 0.9, 0.15); if (B) B.anim.flinch = 1; break;
      case 'block': this.ring(p, [0.5, 0.8, 1], 0.3, 1.4, 0.2, len(d) > 0.1 ? d : null); this.sparks(p, scale(d, -1), [0.6, 0.8, 1], 10, 10); this.flare(p, [0.6, 0.8, 1], 1); break;
      case 'counter': case 'perfect': {
        const col = e.type === 'perfect' ? [0.4, 1, 0.9] : [0.35, 0.65, 1];
        const paired = this.content.moveList[e.mv]?.paired;
        if (paired) { this.light(add(p, [0, 0.6, 0]), 4, col, 1.5, 0.2); break; }
        this.ring(p, col, 0.4, 1.8, 0.25); this.flare(p, col, 1.1, 0.16, 3); this.light(p, 8, col, 3, 0.25);
        if (e.type === 'perfect' && A?.air) this.ghost(A, col, 0.5, 1);
        break;
      }
      case 'deflect': this.flare(p, [0.6, 0.85, 1], 1.6, 0.15); this.ring(p, [0.6, 0.85, 1], 0.3, 2, 0.2); break;
      case 'ko': this.sparks(p, d, [1, 0.9, 0.7], 12, 12, 0.35); if (B?.air) this.streaks(p, d, [1, 0.95, 0.85], 5, 1.2); break;
      case 'finalBlow':
        if (FEEL.on.flash && this.flashScale > 0.5) this.impact = 1;
        // Seen close and slowed, a brawl's last blow needs only a brief burst.
        if (B && !B.air && !(this.content.defs[B.def]?.boss > 1)) { this.wave(p, 3, 0.4); this.flare(p, [1, 1, 1], 0.8, 0.06, 2.5); this.streaks(p, d, [1, 0.95, 0.85], 8, 1); this.sparks(p, d, [1, 0.95, 0.85], 16, 8, 0.3, 0.02); break; }
        this.wave(p, 8, 0.8); this.flare(p, [1, 1, 1], 2.5, 0.3, 3); this.sparks(p, d, [1, 0.95, 0.85], 30, 14, 0.6); break;
      case 'stun':
        if (e.w === 1) { const h = B ? B.anim.head() : p; this.flare(h, [1, 1, 1], 0.8, 0.14, 3); this.glow(h, [1, 1, 1], 0.2, 0.7, 0.16, 2); this.ring(h, [1, 1, 1], 0.15, 0.8, 0.2, null, 1.4); this.light(h, 5, [1, 1, 1], 2, 0.2); }
        else this.ring(p, [1, 0.9, 0.4], 0.3, 1.8, 0.3);
        break;
      case 'evade': case 'escape':
        if (A && !A.air && e.type === 'evade') { this.puff([p[0], A.ground + 0.15, p[2]], add(scale(d, -1.5), [0, 0.5, 0]), 0.3, 0.9, 0.6, this.dust, 0.3); break; }
        this.ghost(A, A?.aura ?? [1, 1, 1], 0.35, 0.8); if (e.type === 'escape') this.ring(p, A?.aura ?? [1, 1, 1], 0.5, 3, 0.3); break;
      case 'vanish': { const col = A?.aura ?? [1, 1, 1]; this.ghost(A, col, 0.4, 0.9); this.ring(p, col, 1.5, 0.2, 0.2); this.glow(add(p, d), col, 1.5, 0.5, 0.2, 2); if (A) this.trails.delete(A.uid); break; }
      case 'lunge': if (A && !A.air && e.w === 0) { this.puff([p[0], A.ground + 0.15, p[2]], add(scale(d, -2), [0, 0.6, 0]), 0.25, 0.8, 0.6, this.dust, 0.3); break; }
        if (e.v > 6 && (e.w || e.v > 14)) { this.ring(p, A?.aura ?? [1, 1, 1], 0.4, 2.5 + (e.w ? 2 : 0), 0.3, d, 1.5); if (A && !A.air) this.dustCloud(add(p, [0, -0.7, 0]), 0.8, 3, scale(d, -1)); } break;
      case 'fire': { const pal = this.fxOf(e.mv, A); if (e.w) this.ring(add(p, [0, 0.3, 0]), pal.glow, e.v * 3, e.v, 0.8, UP); else this.glow(p, pal.glow, 0.5 + e.v, 0.9 + e.v * 1.5, 0.12, 3); break; }
      case 'explode': this.explosion(p, Math.max(0.6, e.v), this.fxOf(e.mv, A), e.w > 0); break;
      case 'beamFire': { const pal = this.fx(e.w); if (A) A.beamPal = pal; this.flare(p, pal.glow, Math.min(5, 1.5 + e.v * 1.2), 0.25, 3); this.ring(p, pal.glow, e.v, e.v * 4 + 2, 0.4, d); this.light(p, 20 + e.v * 6, pal.glow, 6, 0.5); if (mine || e.v > 2.5) { this.wave(p, 8 + e.v * 3, 0.8); this.screenFlash(pal.glow, e.v > 2.5 ? 0.35 : 0.12); } break; }
      case 'clashStart': this.flare(p, [1, 1, 1], 8, 0.4, 5); this.wave(p, 20, 1); this.screenFlash([1, 1, 1], 0.3); break;
      case 'clashEnd': this.explosion(p, 8, A?.ki ?? this.fallback, false); this.screenFlash([1, 1, 1], 0.4); break;
      case 'burst': { const pal = this.fxOf(e.mv, A); this.dome(p, 0.5, e.v, scale(pal.glow, 2.5), 0.4); this.ring(p, pal.glow, 1, e.v * 1.2, 0.4, UP); this.glow(p, pal.glow, 2, e.v, 0.3, 2); this.sparks(p, [0, 0, 0], pal.glow, 30, e.v * 3); this.light(p, e.v * 3, pal.glow, 6, 0.4); this.wave(p, e.v * 1.5, 0.8); break; }
      case 'hex': { const pal = this.fx(e.w); if (A) this.arc(A.anim.head(), p, scale(pal.glow, 4), 0.4, 0.12, 0.1); for (let i = 0; i < 3; i++) this.R.add.emit({ p, kind: K.ring, size: 3, size1: 0.6, life: 0.4, delay: i * 0.08, col: scale(pal.glow, 3) }); break; }
      case 'break': { const R = clamp(e.v, 1, 10); this.dustCloud(p, R * 1.2, 8, d); for (let i = 1; i < Math.min(e.w, 4); i++) this.dustCloud(add(p, [0, i * R * 1.2, 0]), R, 3, d); break; }
      case 'crater': {
        if (e.w < 0) { for (let i = 0; i < this.n(8); i++) { const o = this.dir(); this.puff(p, [o[0] * e.v, 6 + e.v * 2 * this.r(), o[2] * e.v], e.v * 0.3, e.v * 0.8, 1.4, [0.9, 0.95, 1], 0.7, { grav: 9, drag: 1 }); } this.ring(add(p, [0, 0.8, 0]), [0.8, 0.9, 1], e.v * 0.5, e.v * 2.5, 0.8, UP, 1); break; }
        if (e.v > 2.5) this.dustRing(p, e.v, Math.min(18, 6 + e.v), e.v > 8 ? 0.4 : 0.5); else if (this.r() < 0.5) this.puff(add(p, [0, 0.5, 0]), [0, 2.5, 0], e.v * 0.6, e.v * 1.6, 1.5);
        if (e.v > 8) for (let i = 0; i < this.n(8); i++) { const o = this.dir(); this.puff(add(p, [o[0] * e.v * 0.6, 2, o[2] * e.v * 0.6]), [o[0] * 8, 8 + this.r() * 10, o[2] * 8], e.v * 0.2, e.v * 0.5, 2.5, this.dust, 0.4); }
        break;
      }
      case 'crash': if (e.w === 0 || e.w === 3) { this.dustRing(add(p, [0, -0.7, 0]), clamp(e.v * 0.15, 2, 9), 10); if (e.v > 25) this.wave(p, 8, 0.6); } else this.dustCloud(p, 2, 5, d); break;
      case 'land': if (e.v > 5) this.dustRing(add(p, [0, -0.8, 0]), 1.5, 6, 0.35); break;
      case 'takeoff': this.dustRing(add(p, [0, -0.8, 0]), 2, 8, 0.35); break;
      case 'transform': this.ring(p, A?.nextAura ?? A?.aura ?? [1, 1, 0.5], 8, 0.5, e.v * 0.6); break;
      case 'transformed': if (e.v > 0) { const c = A?.nextAura ?? A?.aura ?? [1, 0.8, 0.3]; this.screenFlash(c, mine ? 0.4 : 0.15); this.dome(p, 1, 16, scale(c, 2.5), 0.7); this.light(add(p, [0, 3, 0]), 40, c, 4, 1); this.sparks(p, UP, c, 50, 25, 0.8); } break;
      case 'shockwave': {
        const ca = A?.aura ?? [1, 1, 1], cb = B?.aura ?? ca, R = e.v;
        this.dome(p, 1, R, scale(mix3(ca, cb, 0.5), 1.5), 0.6 + R * 0.01);
        this.ring(p, ca, 1, R * 1.1, 0.6, len(d) > 0.1 ? d : UP, 2); this.ring(p, cb, 1, R * 0.7, 0.5, UP, 2);
        this.flare(p, mix3(ca, cb, 0.5), Math.min(R * 0.3, 8), 0.3, 3); this.light(p, R * 2, mix3(ca, cb, 0.5), 5, 0.6);
        this.wave(p, R * 1.5, 1); this.sparks(p, [0, 0, 0], mix3(ca, [1, 1, 1], 0.5), 40, R * 1.5, 0.7, 0.06);
        if (e.w === 0) this.screenFlash(mix3(ca, cb, 0.5), 0.3);
        if (e.w === 3) { this.screenFlash([0.8, 0.9, 1], 1.2); const pal = A?.beamPal ?? A?.ki ?? this.fallback; this.explosion(p, 14, pal, true); this.scars.push({ p, d, t: 0, col: pal.glow }); }
        break;
      }
      case 'finisher': if (A && this.content.moveList[e.mv]?.paired) { this.streaks(p, d, mix3(A.aura, [1, 1, 1], 0.5), 6, 1); this.light(p, 5, A.aura, 2, 0.25); }
        else if (A) { this.ring(p, A.aura, 0.5, 4, 0.35); this.flare(p, A.aura, 2.5, 0.25); } break;
      case 'spawn': if (e.v > 0 && A && this.time > 0.1) this.ring(p, A?.aura ?? [1, 1, 1], 1, 6, 0.6, UP); break;
      case 'respawn': this.dome(p, 0.5, 3, [1, 1.5, 2], 0.5); break;
    }
  }

  // ---------- per frame ----------
  chance(rate, dt) { const x = rate * dt * this.density; return Math.floor(x) + (this.r() < x % 1 ? 1 : 0); }

  fighter(v, f, dt) {
    const R = this.R, A = R.add, r = this.r, p = v.anim.pos, st = f.state, vel = [f.vx, f.vy, f.vz], sp = len(vel), s = v.anim.scale;
    const aura = st === ST.transform ? v.nextAura ?? v.aura : v.aura, k = f.aura;
    const camD = dist(p, R.cam.pos); if (camD > 400) return;

    // aura
    if (k > 0.35) {
      const fast = smooth(18, 40, sp);
      const axis = fast > 0.01 ? norm(mix3(UP, scale(norm(vel), -1), fast)) : UP;
      const pw = Math.min(k, 1.5), w = (1.0 + 0.35 * pw) * s * (1 + fast * 0.2), g = 1.1 * pw;
      A.sprite(p[0], p[1], p[2], w, aura[0] * g, aura[1] * g, aura[2] * g, 0.75, K.aura, axis[0], axis[1], axis[2], 0, v.uid * 0.37, 0.6);
      if (pw > 0.7) A.sprite(p[0], p[1], p[2], w * 1.35, aura[0] * g * 0.6, aura[1] * g * 0.6, aura[2] * g * 0.6, 0.6, K.aura, axis[0], axis[1], axis[2], 0, v.uid * 0.71 + 0.3, 0.6);
      R.ghosts.push({ model: v.low, mats: v.draw.mats, color: [aura[0], aura[1], aura[2], 0.35 * pw], inflate: 0.05, soft: true });
      for (let i = this.chance(24 * pw, dt); i > 0; i--) {
        const a = r() * 6.283, o = [Math.cos(a) * 0.5 * s, r.range(-0.9, 0.5) * s, Math.sin(a) * 0.5 * s];
        A.emit({ p: add(p, o), v: add(scale(axis, r.range(3, 7)), scale(vel, 0.8)), kind: K.streak, size: 0.03, size1: 0.01, life: r.range(0.25, 0.5), col: scale(aura, 3), stretch: 0.06 });
      }
      if (pw > 0.45) R.light(add(p, [0, 1.2, 0]), 6 + pw * 5, aura, pw * 0.9);
      if ((st === ST.charge || st === ST.transform) && v.alt < 3) {
        const g = [p[0], v.ground + 0.2, p[2]];
        for (let i = this.chance(FEEL.dustRate * 0.5, dt); i > 0; i--) { const a = r() * 6.283, d = [Math.cos(a), 0, Math.sin(a)]; this.puff(madd(g, d, 1), add(scale(d, 7), [0, 1, 0]), 0.5, 2, 1.2, this.dust, 0.35); }
        for (let i = this.chance(10, dt); i > 0; i--) { const a = r() * 6.283; A.emit({ p: add(g, [Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5]), v: [0, r.range(4, 9), 0], kind: K.glow, size: 0.12, size1: 0.02, life: 0.8, col: scale(aura, 4) }); }
      }
      if ((f.form && v.arcs) || st === ST.transform) for (let i = this.chance(st === ST.transform ? 25 : 5, dt); i > 0; i--) { const a = madd(p, this.dir(), 0.5 * s); this.arc(a, madd(a, this.dir(), 0.9 * s), scale(mix3(aura, [0.6, 0.8, 1], 0.6), 5), 0.1, 0.025); }
    }
    if (st === ST.transform) {
      const c = v.nextAura ?? aura, kk = f.charge;
      if (kk > 0.58) { // pillar of light
        const pts = [add(p, [0, -1, 0]), add(p, [0, 15, 0]), add(p, [0, 60, 0]), add(p, [0, 160, 0])], a = 1 - smooth(0.6, 1, kk);
        R.ribbons.strip(pts, (i, t) => 3 + t * 6, scale(c, 1.2), (i, t) => a * (1 - t) * 0.8, 3);
        R.ribbons.strip(pts, (i, t) => 1.5 + t * 3, scale(c, 1.5), (i, t) => a * (1 - t) * 0.7, 0, 0.3, 0.3);
      }
    }

    // trails
    if (FEEL.on.trails) {
      let tr = this.trails.get(v.uid);
      // A brawler's leap leaves a few thin streaks; only real speed leaves a broad trail.
      const leap = st === ST.lunge && f.phase === 3;
      if (leap && f.travel > 1.8 && sp > 6) for (let i = this.chance(45, dt); i > 0; i--) {
        const o = this.dir();
        A.emit({ p: add(p, [o[0] * 0.45 * s, o[1] * 0.7 * s, o[2] * 0.45 * s]), v: scale(vel, 0.15), kind: K.streak, size: 0.018, size1: 0.004, life: FEEL.streakLifeSec, col: scale(mix3(aura, [1, 1, 1], 0.4), 2.5), stretch: 0.5, a: 0.7 });
      }
      const on = (sp > FEEL.trailMinSpeedMps && st !== ST.held && !(leap && !f.flying)) || (st === ST.lunge && !leap) || st === ST.rush || st === ST.flee || (st === ST.held && f.hold_pose === 4);
      if (on && !tr) this.trails.set(v.uid, tr = { pts: [], col: aura });
      if (tr) {
        if (on) { const l = tr.pts[tr.pts.length - 1]; if (!l || dist(l, p) > 0.8) tr.pts.push([p[0], p[1], p[2], this.time]); else l[3] = this.time; tr.hurt = st === ST.launch || st === ST.dead; }
        while (tr.pts.length && this.time - tr.pts[0][3] > FEEL.trailLifeSec) tr.pts.shift();
        if (tr.pts.length > 40) tr.pts.shift();
        if (!tr.pts.length) this.trails.delete(v.uid);
        else if (tr.pts.length > 1) {
          const pts = on ? [...tr.pts, p] : tr.pts, col = tr.hurt ? [0.8, 0.8, 0.8] : scale(mix3(aura, [1, 1, 1], 0.3), 1.5);
          const w = (tr.hurt ? 0.5 : 0.7 + f.boost * 0.5) * s;
          const near = pts.map(q => smooth(2, 9, dist(q, R.cam.pos)));
          R.ribbons.strip(pts, (i, t) => w * (0.2 + 0.8 * t), col, (i, t) => t * t * (tr.hurt ? 0.25 : 0.55) * near[i], 0, v.uid);
          if (!tr.hurt) R.ribbons.strip(pts, (i, t) => w * 0.3 * t, scale(col, 1.5), (i, t) => t * 0.5 * near[i], 3);
        }
      }
      if (on && v.alt < 8 && sp > 20) for (let i = this.chance(FEEL.dustRate, dt); i > 0; i--) this.puff([p[0], v.ground + 0.5, p[2]], [vel[0] * 0.15 + r.range(-3, 3), r.range(1, 4), vel[2] * 0.15 + r.range(-3, 3)], 1, 3.2, 1.2, this.dust, 0.3);
    }
    // afterimages on fast moves
    if (((st === ST.lunge && (f.phase !== 3 || f.flying)) || (st === ST.evade && f.flying) || st === ST.rush) && sp > 15) { v.ghostT = (v.ghostT ?? 0) - dt; if (v.ghostT <= 0) { v.ghostT = FEEL.afterimageGapSec * 1.5; this.ghost(v, aura, 0.2, 0.45); } }
    // limb smear
    if (FEEL.on.trails && v.anim.striking && camD < 60) {
      const e = v.anim.effector(); (v.smear ??= []).push([e[0], e[1], e[2], this.time]);
    }
    if (v.smear?.length) {
      while (v.smear.length && (this.time - v.smear[0][3] > 0.12 || v.smear.length > 12)) v.smear.shift();
      if (v.smear.length > 2 && dist(v.smear[0], v.smear[v.smear.length - 1]) > 0.3) R.ribbons.strip(v.smear, (i, t) => 0.12 * t * s, scale(mix3(aura, [1, 1, 1], 0.5), 1.5), (i, t) => t * 0.5, 0);
    }

    // charging energy in hand
    const mv = this.content.moveList[f.mv];
    if (mv && (st === ST.beamCharge || ((st === ST.windup || (st === ST.cast && f.t < mv.startup)) && ['blast', 'beam', 'burst', 'hex', 'rain'].includes(mv.kind)))) {
      const pal = this.fxOf(f.mv, v), e = mv.kind === 'burst' ? p : v.anim.effector();
      const kk = st === ST.beamCharge ? Math.max(0.15, f.charge) : clamp(f.t / Math.max(st === ST.cast ? mv.startup : f.dur, 0.05), 0.1, 1) * (st === ST.windup && mv.kind === 'beam' ? 0.4 : 1);
      const rad = (mv.kind === 'beam' ? 0.12 + Math.min(mv.radius, 5) * 0.1 : mv.kind === 'blast' ? Math.min(mv.radius, 4) * 0.8 : 0.25) * kk * pal.size;
      const fl = 1 + Math.sin(this.time * 50) * 0.08;
      A.sprite(e[0], e[1], e[2], rad * 3.2 * fl, pal.glow[0] * 2.5, pal.glow[1] * 2.5, pal.glow[2] * 2.5, 0.7);
      A.sprite(e[0], e[1], e[2], rad * 1.3, pal.core[0] * 5, pal.core[1] * 5, pal.core[2] * 5, 1);
      if (rad > 0.5) R.shells.add(1, compose(m4(), e, qi(), rad), scale(pal.glow, 2), scale(pal.core, 2), 1.2, this.time);
      R.light(e, 5 + rad * 12, pal.glow, 1 + kk * 1.5);
      if (mv.kind === 'beam' || mv.startup > 0.5) {
        for (let i = this.chance(50, dt); i > 0; i--) { const o = this.dir(), D = 1.5 + rad * 4; A.emit({ p: madd(e, o, D), v: scale(o, -D / 0.25), kind: K.spark, size: 0.03, life: 0.25, col: scale(pal.glow, 5), stretch: 0.03, a: 0.3, a1: 1 }); }
        if (pal.arcs) for (let i = this.chance(18, dt); i > 0; i--) this.arc(e, madd(e, this.dir(), 1 + rad * 4), scale(pal.glow, 5), 0.1, 0.04 + rad * 0.05);
      }
    }
    // telegraph glint
    if (f.tele_kind && v.isFoe) {
      const col = f.tele_kind === 2 ? [1, 0.12, 0.08] : f.tele_kind === 3 ? [1, 0.6, 0.15] : [0.25, 0.6, 1];
      const h = add(v.anim.head(), [0, 0.45, 0]), pulse = 0.8 + 0.3 * Math.sin(this.time * 25);
      A.sprite(h[0], h[1], h[2], 0.35 * pulse, col[0] * 2, col[1] * 2, col[2] * 2, 0.6, K.glow, 0, 0, 0, 0, 0.3, 0.3, this.time * 3);
    }
    if (st === ST.stun) for (let i = 0; i < 3; i++) { const a = this.time * 6 + i * 2.1, h = v.anim.head(); A.sprite(h[0] + Math.cos(a) * 0.22, h[1] + 0.22, h[2] + Math.sin(a) * 0.22, 0.07, 3, 2.6, 0.8, 1); }
  }

  world(core, views, dt) {
    const R = this.R, A = R.add, r = this.r;
    let lit = 0;
    for (const pr of core.projs) {
      if (!pr.active) continue;
      const pal = this.fx(pr.fx), rad = pr.radius * pal.size, g = pal.glow, c = pal.core, p = [pr.x, pr.y, pr.z];
      A.sprite(p[0], p[1], p[2], rad * 3.2, g[0] * 3, g[1] * 3, g[2] * 3, 0.9);
      A.sprite(p[0], p[1], p[2], rad * 1.5, c[0] * 6, c[1] * 6, c[2] * 6, 1);
      const tail = Math.min(0.09, pr.age);
      A.sprite(p[0] - pr.vx * tail * 0.5, p[1] - pr.vy * tail * 0.5, p[2] - pr.vz * tail * 0.5, rad * 0.9, g[0] * 2.5, g[1] * 2.5, g[2] * 2.5, 0.8, K.streak, pr.vx * tail * 0.5, pr.vy * tail * 0.5, pr.vz * tail * 0.5, this.time);
      if (rad > 1) { R.shells.add(1, compose(m4(), p, qi(), rad), scale(g, 2), scale(c, 2), 1.5, this.time); if (pal.arcs && r() < 0.5) this.arc(madd(p, this.dir(), rad), madd(p, this.dir(), rad * 1.8), scale(g, 5), 0.1, 0.1); }
      if (lit++ < 4 || rad > 1) R.light(p, 6 + rad * 8, g, 2 + rad);
    }
    for (const b of core.beams) {
      if (!b.active) continue;
      const pal = this.fx(b.fx), v = views[b.owner], pw = Math.max(0.05, b.power);
      let o = [b.x, b.y, b.z]; const e = [b.ex, b.ey, b.ez];
      if (v) { const h = v.anim.effector(); if (dist(h, o) < 3) o = h; }
      const L = dist(o, e); if (L < 0.1) continue;
      const d = norm(sub(e, o)), rad = b.radius * pal.size * (0.3 + 0.7 * pw) * (1 + 0.06 * Math.sin(this.time * 40));
      const n = clamp(Math.ceil(L / 6), 4, 24), pts = [];
      for (let i = 0; i <= n; i++) pts.push(madd(o, d, L * (i === 1 ? Math.min(0.5 / n, 1.5 / L) * 2 : i / n)));
      const wf = (i) => rad * (i === 0 ? 0.2 : i === 1 ? 0.7 : 1) * 1.15;
      const dim = 1 / (1 + rad * 0.35);
      R.ribbons.strip(pts, i => wf(i) * 2.4, scale(pal.glow, 1.2 * dim), 0.45 * pw, 3);
      R.ribbons.strip(pts, wf, scale(pal.glow, 3.2 * (0.5 + 0.5 * dim)), pw, 1, b.owner * 0.13, 1 / Math.max(0.5, rad * 0.6));
      const og = Math.min(rad * 2, 2.5) + 0.4, eg = Math.min(rad * (b.hit ? 4 : 2.2), 12);
      A.sprite(o[0], o[1], o[2], og, pal.glow[0] * 2.5, pal.glow[1] * 2.5, pal.glow[2] * 2.5, pw * 0.8);
      A.sprite(o[0], o[1], o[2], og * 0.4, 5, 5, 5, pw);
      if (!b.clash) { A.sprite(e[0], e[1], e[2], eg, pal.glow[0] * 2.5, pal.glow[1] * 2.5, pal.glow[2] * 2.5, pw * 0.8); A.sprite(e[0], e[1], e[2], eg * 0.4, 5, 5, 5, pw); }
      R.light(madd(o, d, 1.5), 12 + rad * 8, pal.glow, 2.5 * pw); R.light(madd(e, d, -3), 15 + rad * 10, pal.glow, 5 * pw); R.light(mix3(o, e, 0.5), 10 + rad * 8, pal.glow, 2.5 * pw);
      // spiral strands
      if (rad > 0.8) {
        const t1 = norm(cross(d, Math.abs(d[1]) < 0.9 ? UP : [1, 0, 0])), t2 = cross(d, t1);
        for (let s = 0; s < 2; s++) { const sp = []; for (let i = 0; i <= 30; i++) { const u = i / 30, a = u * L * 0.5 / rad - this.time * 18 + s * 3.14; sp.push(add(madd(o, d, u * Math.min(L, 80)), add(scale(t1, Math.cos(a) * rad * 1.3), scale(t2, Math.sin(a) * rad * 1.3)))); } R.ribbons.strip(sp, rad * 0.08, scale(pal.glow, 4), (i, t) => pw * (1 - t), 2); }
      }
      if (pal.arcs) for (let i = this.chance(30, dt); i > 0; i--) { const u = r() * L * 0.8, a = madd(o, d, u); this.arc(madd(a, this.dir(), rad), madd(madd(a, d, 4 + rad * 3), this.dir(), rad * 1.6), scale(pal.glow, 5), 0.08, 0.05 + rad * 0.04); }
      if (b.hit && !b.clash) {
        for (let i = this.chance(40, dt); i > 0; i--) this.sparks(e, scale(d, -0.5), pal.glow, 1, 15 + rad * 5, 0.5, 0.05 + rad * 0.03);
        for (let i = this.chance(14, dt); i > 0; i--) this.fireball(e, rad * 1.5 + 0.5, pal, 1);
        if (e[1] - core.height(e[0], e[2]) < 3) for (let i = this.chance(12, dt); i > 0; i--) { const q = this.dir(); this.puff(e, [q[0] * 10, 6 + r() * 8, q[2] * 10], rad + 1, rad * 3 + 4, 2.5); }
      }
    }
    const w = core.world;
    if (w.clash_active) {
      const c = [w.clash_x, w.clash_y, w.clash_z], a = views[w.clash_a], b = views[w.clash_b];
      const ca = a ? this.fxOf(core.fighters[w.clash_a].mv, a).glow : [0.3, 0.6, 1], cb = b ? this.fxOf(core.fighters[w.clash_b].mv, b).glow : [0.8, 0.3, 1], R0 = (w.clash_active > 1 ? 5.5 : 2.8) * (1 + 0.1 * Math.sin(this.time * 30));
      const mc = mix3(ca, cb, 0.5);
      R.shells.add(1, compose(m4(), c, qi(), R0), scale(mc, 1.5), [1.5, 1.5, 1.5], 1, this.time);
      R.shells.add(2, compose(m4(), c, qi(), R0 * (1.3 + (this.time * 2) % 1 * 1.5)), scale(mc, 1.5), mc, 1 - (this.time * 2) % 1, this.time);
      A.sprite(c[0], c[1], c[2], R0 * 3.5, mc[0] * 1.5, mc[1] * 1.5, mc[2] * 1.5, 0.7); A.sprite(c[0], c[1], c[2], R0 * 4, 1.5, 1.5, 1.5, 0.5, K.flare, 0, 0, 0, 0, 0.5, 0.3, this.time);
      R.light(c, 80, mc, 6);
      for (let i = this.chance(30, dt); i > 0; i--) this.arc(c, madd(c, this.dir(), R0 * r.range(2, 4)), scale(r() < 0.5 ? ca : cb, 5), 0.1, 0.15);
      for (let i = this.chance(40, dt); i > 0; i--) this.sparks(c, [0, 0, 0], [1, 1, 1], 1, 40, 0.5, 0.1);
    }
  }

  update(dt, realDt = dt) {
    const R = this.R, F = R.post.fx; this.time += dt;
    R.add.update(dt); R.alpha.update(dt);
    this.lights = this.lights.filter(l => (l.t += dt) < l.life);
    for (const l of this.lights) R.light(l.p, l.r, l.col, l.k * (1 - l.t / l.life) ** 2);
    this.domes = this.domes.filter(l => (l.t += dt) < l.life);
    for (const l of this.domes) { const t = l.t / l.life, e = 1 - (1 - t) ** 3; R.shells.add(2, compose(m4(), l.p, qi(), lerp(l.r0, l.r1, e)), l.col, l.col, (1 - t) * l.k, this.time); }
    this.bolts = this.bolts.filter(l => (l.t += dt) < l.life);
    for (const l of this.bolts) R.ribbons.bolt(l.a, l.b, l.jag, l.w, l.col, 1 - l.t / l.life, rng(l.seed + Math.floor(l.t * 30)));
    this.ghosts = this.ghosts.filter(l => (l.t += dt) < l.life);
    for (const g of this.ghosts) R.ghosts.push({ model: g.model, mats: g.mats, color: [...g.col, g.k * (1 - g.t / g.life)] });
    for (const s of this.scars) { // glowing fissure left by a finishing beam
      s.t += dt; const pts = [], k = Math.min(1, s.t * 1.5), fade = clamp(1.5 - s.t * 0.15, 0.3, 1);
      for (let i = 0; i <= 16; i++) { const q = madd(s.p, s.d, (i - 2) * 9 * k); pts.push([q[0] + Math.sin(i * 7.1) * 2, R.groundAt(q[0], q[2]) + 1.5, q[2]]); }
      R.ribbons.strip(pts, (i, t) => 7 * Math.sin(t * 3.14) + 1, scale(s.col, 3), fade, 1); R.ribbons.strip(pts, 22, scale(s.col, 1.2), 0.5 * fade, 3);
      R.light(add(s.p, [0, 10, 0]), 120, s.col, 10 * fade);
      R.ribbons.strip([s.p, add(s.p, [0, 150, 0]), add(s.p, [0, 600, 0])], 8, scale(s.col, 2), (i, t) => fade * (1 - t) * 0.7, 3);
    }
    // screen effects
    this.flash[3] = Math.max(0, this.flash[3] - realDt * 2.5); F.flash = [...this.flash];
    F.impact = this.impact > 0.6 ? 1 : 0; this.impact = Math.max(0, this.impact - realDt * 4);
    this.aber = Math.max(0, this.aber - realDt * 3); F.aberration = FEEL.on.flash ? this.aber * this.flashScale : 0;
    this.waves = this.waves.filter(l => (l.t += dt) < l.life); F.waves.fill(0);
    this.waves.forEach((w, i) => {
      const s = R.project(w.p); if (!s[2]) return;
      const t = w.t / w.life, scr = Math.min(0.8, w.size / Math.max(s[3], 1));
      F.waves.set([s[0] / R.cssW, 1 - s[1] / R.cssH, scr * (0.1 + t), w.k * (1 - t)], i * 4);
    });
  }
}
