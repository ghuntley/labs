// One interface over skinned people and articulated Blender creatures.
import * as THREE from 'three';
import { Actor, loadBody, LIB } from './rig.js';
import { model, loadKit, KIT } from './kit.js';
import { beast } from './beast.js';
import { MODELS, PACKS } from '../../core/models.js';
import { clamp, damp, lerp, smooth } from '../../core/util.js';

const GUNS = new Set(['blaster', 'rifle', 'plasmarifle', 'shotgun']), POLES = new Set(['staff', 'spear']);
export const packOf = m => PACKS[MODELS[m]?.[0]];
export function loadLook(l) {
  if (!l) return null;
  return l.model ? loadKit(packOf(l.model)) : Promise.all([loadBody(l.body), loadKit('gear'), loadKit('items')]);
}
export const lookReady = l => (l.model ? !!KIT[l.model] : !!LIB.bodies[l.body] && !!KIT.__ref && !!KIT.sword);

const KIND = { mech: 'biped', mech2: 'biped', mech3: 'biped', mech4: 'biped', titan: 'colossus', kaiju: 'kaiju', dragon: 'dragon', wolf: 'quad', cat: 'quad', lion: 'quad', horse: 'horse', spider: 'spider', bat: 'flyer', bytor: 'flyer', bird: 'flyer', blob: 'blob', snake: 'snake', wraith: 'wraith', grue: 'grue', eye: 'eye', drone: 'drone' };

class Creature {
  constructor(look, seed) {
    this.look = look; this.kind = KIND[look.model] || 'float'; this.s = look.s || 1;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const R = this.rig = beast(look.model, look.tint, this.s);
    this.m = R.mesh; this.m.scale.setScalar(this.s); this.body.add(this.m);
    this.U = R.U; this.B = R.B; this.d = R.def;
    this.h = (this.d.top || this.d.hi[1]) * this.s; this.t = seed * 1.7; this.ph = seed; this.mv = 0; this.wind = 0; this.hitK = 0; this.flinch = 0; this.fall = 0; this.cast = 0; this.air = 0; this.guard = 0; this.gape = 0;
    this.tails = []; this.necks = []; this.legs = []; this.tents = [];
    for (const n in this.B) { if (n.startsWith('tail')) this.tails.push(n); else if (n.startsWith('neck')) this.necks.push(n); else if (n.startsWith('leg')) this.legs.push(n); else if (n.startsWith('tent')) this.tents.push(n); }
    if (this.d.mouth) { const [i, x, y, z] = this.d.mouth, b = this.d.bones[i]; this.mo = { b: this.B[b[0]], o: new THREE.Vector3(x - b[2], y - b[3], z - b[4]) }; }
  }
  flash(a, c = [1, 1, 1]) { this.U.uFlash.value.set(c[0], c[1], c[2], a); }
  aura(a, c = [1, 1, 1]) { this.U.uAura.value.set(c[0], c[1], c[2], a); }
  set opacity(a) { this.U.uFade.value = 1 - a; this.root.visible = a > 0.02; }
  hit() { this.flinch = 1; }
  r(n, x = 0, y = 0, z = 0) { const b = this.B[n]; if (b) b.rotation.set(x, y, z); }
  off(n, x = 0, y = 0, z = 0) { const b = this.B[n]; if (b) { b.position.copy(this.rig.rest[n]); b.position.x += x; b.position.y += y; b.position.z += z; } }
  mouth(out) { if (!this.mo) return null; this.root.updateMatrixWorld(true); return this.mo.b.localToWorld(out.copy(this.mo.o)); }
  /** One leg of a walk cycle: swing forward, lift, plant. */
  leg(a, b, c, ph, amp, lift, back = 1) {
    const sw = Math.sin(ph) * this.mv, up = Math.max(0, Math.cos(ph)) * this.mv;
    this.r(a, -sw * amp - up * lift * 0.5 * back); this.r(b, up * lift * back); if (c) this.r(c, -up * lift * 0.4 * back + sw * amp * 0.5);
  }
  tail(amp, sp, droop = 0) { this.tails.forEach((n, i) => this.r(n, droop, Math.sin(this.t * sp - i * 0.8) * amp * (0.6 + i * 0.25))); }
  neck(x, y = 0) { const k = 1 / Math.max(1, this.necks.length); for (const n of this.necks) this.r(n, x * k, y * k); }
  wings(flap, fold = 0, sweep = 0) {
    for (const [L, s] of SIDES) { this.r('wing' + L, 0, s * (fold + sweep), s * flap); this.r('wing2' + L, 0, s * fold * 0.8, s * flap * 0.7); }
  }
  update(dt, s) {
    this.t += dt; const t = this.t, H = this.h, st = s.st || 'move', T = s.stT || 0;
    const sp = s.speed || 0; this.mv = damp(this.mv, clamp(sp / (H * 0.25 + 0.5), 0, 1), 8, dt);
    this.ph += dt * Math.min(16, (sp / Math.max(0.3, H)) * (this.kind === 'quad' ? 5 : this.kind === 'spider' ? 6 : 6));
    const sw = Math.sin(this.ph) * this.mv, br = Math.sin(t * 1.8), M = this.mv;
    // attack envelope: wind up, then strike through
    let wind = 0, strike = 0;
    if (st === 'wind') wind = smooth(T / (s.wind || 0.6));
    else if (st === 'act') strike = Math.max(0, 1 - T / 0.6);
    else if (st === 'strike' || st === 'heavy') { const w = st === 'heavy' ? 0.22 : 0.14; if (T < w) wind = T / w; else strike = Math.max(0, 1 - (T - w) / 0.45); }
    else if (st === 'shoot' || st === 'cast' || st === 'channel' || st === 'nova') strike = 0.8;
    const cast = s.mode === 'shoot' || s.mode === 'cast' || st === 'shoot' || st === 'cast' || st === 'channel';
    this.wind = damp(this.wind, wind, 14, dt); this.hitK = strike > this.hitK ? damp(this.hitK, strike, 30, dt) : damp(this.hitK, strike, 8, dt);
    this.cast = damp(this.cast, cast ? 1 : 0, 10, dt); this.air = damp(this.air, s.air ? 1 : 0, 8, dt); this.guard = damp(this.guard, s.combat ? 1 : 0, 4, dt);
    this.flinch = damp(this.flinch, 0, 10, dt);
    const W = this.wind, K = this.hitK, C = this.cast, A = Math.max(W, K), alt = (s.act || 0) % 2, B = this.body, G = this.guard;
    const look = clamp(s.look || 0, -0.8, 0.8) + Math.sin(t * 0.45) * 0.25 * (1 - G);
    let y = (this.look.hover || 0), pitch = -this.flinch * 0.06, roll = 0, yaw = 0, fwd = 0;
    this.U.uGlowK.value = 1 + W * 1.5 + K * 0.8 + 0.1 * br;
    switch (this.kind) {
      case 'biped': case 'colossus': {
        const big = this.kind === 'colossus', amp = big ? 0.35 : 0.5, bob = Math.abs(Math.cos(this.ph)) * M;
        const bend = 0.12 * G + 0.2 * W * (1 - C), legL = this.d.bones[1][3];
        this.off('body', 0, bob * 0.02 * legL - 0.02 * legL * M - legL * (1 - Math.cos(bend)) * 1.1 + br * 0.02);
        pitch += 0.08 * M + (st === 'dash' || st === 'dodge' ? 0.3 : 0); roll = sw * 0.03;
        this.leg('thL', 'shL', 'ftL', this.ph, amp, 0.8); this.leg('thR', 'shR', 'ftR', this.ph + Math.PI, amp, 0.8);
        for (const [L, g] of SIDES) {
          const th = this.B['th' + L], sh = this.B['sh' + L], ft = this.B['ft' + L]; if (!th) continue;
          const crouch = bend + this.air * (g > 0 ? 0.6 : 0.2);
          th.rotation.x -= crouch; th.rotation.z = g * 0.05 * G; sh.rotation.x += crouch * 2; if (ft) ft.rotation.x -= crouch;
        }
        let twist = sw * 0.12, lean = 0.06 * M + 0.08 * G - W * 0.15 + K * 0.2 - this.flinch * 0.12;
        for (const [L, g] of SIDES) {
          const mine = (g < 0) === !alt || st === 'heavy';
          const gun = this.look.model === 'mech3';
          let a = (g > 0 ? sw : -sw) * 0.35 - 0.2 * G + br * 0.02, e = gun ? -0.1 + 0.1 * G : -0.2 - 0.35 * G, o = 0.06 + 0.06 * G;
          if (mine) { a = lerp(a, -2.3 * W - 1.1 * K - 0.2 * (1 - A), 1 - C); e = lerp(e, -0.8 * W - 0.15, A * (1 - C)); o += 0.3 * W * (1 - C); twist += g * (W * 0.45 - K * 0.55) * (1 - C); }
          const aim = gun ? -0.1 : big ? -1.05 : -1.4;
          a = lerp(a, aim + K * 0.06 * Math.sin(t * 40 + g), A * C); e = lerp(e, gun ? 0.25 : -0.1, A * C);
          if (st === 'nova') { o += K * 1.2; yaw = K * 6.28; }
          this.r('ua' + L, a, 0, g * o); this.r('fa' + L, e); this.r('hd' + L, -a * 0.45 * (1 - C) - e * 0.3);
        }
        if (big) { this.r('gun', 0.12 * A * C - 0.1 * W, Math.sin(t * 0.6) * 0.2 * (1 - A)); lean -= 0.02; }
        this.r('chest', lean, twist); this.r('head', -lean * 0.6 - W * 0.15, look - twist * 0.6); this.r('jaw', 0.1 + A * 0.5);
        this.tail(0.15 + 0.1 * M, 1.5);
        break;
      }
      case 'dragon': {
        const breathe = C * A, flap = Math.sin(t * (1.6 + W * 3 + M)) * (0.12 + W * 0.3 + M * 0.15);
        this.off('body', 0, Math.abs(sw) * 0.12 + br * 0.04 - 0.2 * G - 0.3 * K * (1 - C));
        this.r('body', -W * 0.12 + K * 0.05, 0, sw * 0.04); this.r('chest', -W * 0.12 + K * 0.08 + br * 0.015, Math.sin(t * 0.7) * 0.04);
        this.neck(-0.45 * W + 0.3 * K + 0.05 * G + br * 0.04 + 0.15 * breathe * K, look * 0.8 + (K * C) * Math.sin(t * 5) * 0.25);
        this.r('head', 0.4 * W + 0.05 * K, look * 0.3);
        this.r('jaw', 0.06 + 0.04 * br + 0.45 * W + 0.6 * K + (G ? 0.05 : 0));
        this.leg('thL', 'shL', 'ftL', this.ph, 0.4, 0.6, -1); this.leg('thR', 'shR', 'ftR', this.ph + Math.PI, 0.4, 0.6, -1);
        this.leg('uaL', 'faL', 'hdL', this.ph + Math.PI, 0.4, 0.7); this.leg('uaR', 'faR', 'hdR', this.ph, 0.4, 0.7);
        this.B.uaL.rotation.x += 0.2 * W - K * (1 - C) * 0.7; this.B.uaR.rotation.x += 0.25 * W;
        this.wings(flap - 0.25 * (1 - G) + 0.2 * W, 0.55 * (1 - G) - 0.1 * W); this.tail(0.12 + 0.1 * M + 0.1 * A, 1.3 + M, -0.02); this.B.tail1.rotation.x += W * 0.14 - K * 0.05;
        fwd = (K * 0.12 - W * 0.05) * H * (1 - C);
        break;
      }
      case 'kaiju': {
        this.off('body', 0, Math.abs(Math.cos(this.ph)) * 0.3 * M + br * 0.05 - 0.4 * K * (1 - C));
        this.r('body', -W * 0.2 + K * 0.15 + 0.05 * M, sw * 0.1, sw * 0.06);
        this.leg('thL', 'shL', 'ftL', this.ph, 0.45, 0.7); this.leg('thR', 'shR', 'ftR', this.ph + Math.PI, 0.45, 0.7);
        this.neck(-0.4 * W + 0.4 * K + br * 0.05, look * 0.6); this.r('head', 0.2 * W - 0.2 * K, look * 0.3); this.r('jaw', 0.1 + 0.06 * br + 0.5 * A);
        for (const [L, g] of SIDES) { const mine = (g < 0) === !alt ? 1 : 0.4; this.r('ua' + L, g * sw * 0.3 - (1.3 * W + 0.6 * K) * mine * (1 - C * 0.6), 0, g * (0.1 + 0.5 * W)); this.r('fa' + L, -0.3 - 0.5 * W + 0.3 * K); }
        this.tail(0.14 + 0.12 * M, 1.4 + M);
        break;
      }
      case 'quad': {
        const u = this.d.hi[1];
        this.off('body', 0, Math.abs(Math.cos(this.ph)) * 0.05 * u * M + br * 0.006 * u - 0.06 * u * G - 0.08 * u * W);
        this.r('body', sw * 0.04 + W * 0.08 - K * 0.12);
        this.leg('uaL', 'faL', 'hdL', this.ph, 0.6, 0.9); this.leg('thR', 'shR', 'ftR', this.ph + 0.4, 0.55, 0.7, -1);
        this.leg('uaR', 'faR', 'hdR', this.ph + Math.PI, 0.6, 0.9); this.leg('thL', 'shL', 'ftL', this.ph + Math.PI + 0.4, 0.55, 0.7, -1);
        if (K > 0.01) { this.B.uaL.rotation.x -= K * 0.7; this.B.uaR.rotation.x -= K * 0.5; }
        this.neck(0.25 * G + 0.2 * W - 0.1 * K + br * 0.03 + sw * 0.05, look * 0.6); this.r('head', -0.2 * G + br * 0.03, look * 0.5);
        this.r('jaw', 0.05 + 0.12 * G + 0.5 * A);
        this.tail(0.2 + 0.1 * M, 3 + 3 * G, -0.1 * G);
        fwd = (K * 0.4 - W * 0.12) * H; break;
      }
      case 'horse': { // a gallop: hind pair, then fore pair, with the back rocking over them
        const g = smooth(clamp((sp - 5) / 6, 0, 1)), ph = this.ph * 0.8, bob = (Math.sin(ph) * 0.5 + 0.5) * 0.09 * M;
        this.bob = bob * this.s; this.rock = Math.cos(ph) * 0.06 * M * g;
        this.off('body', 0, bob + br * 0.008); this.r('body', this.rock - this.air * 0.15);
        const gait = (a, b, c, o, amp, lift, back) => {
          const q = ph + o, w = Math.sin(q) * M, up = Math.max(0, Math.cos(q)) * M;
          this.r(a, -w * amp - up * 0.3 + this.air * (back > 0 ? -0.7 : 0.5)); this.r(b, up * lift * back + this.air * (back > 0 ? 1.3 : -0.5)); this.r(c, up * lift * 0.9 + this.air * 0.6);
        };
        gait('thL', 'shL', 'ftL', 0, 0.5, 0.6, -1); gait('thR', 'shR', 'ftR', lerp(Math.PI, 0.6, g), 0.5, 0.6, -1);
        gait('uaL', 'faL', 'hdL', lerp(Math.PI, 2.6, g), 0.6, 1.2, 1); gait('uaR', 'faR', 'hdR', lerp(0, 3.2, g), 0.6, 1.2, 1);
        this.neck(0.22 * g * M + Math.cos(ph) * 0.08 * M + br * 0.02, look * 0.5 * (1 - M)); this.r('head', -0.15 * g * M + br * 0.03, look * 0.4 * (1 - M));
        this.tails.forEach((n, i) => this.r(n, (i ? 0.1 : 0.75) * M + Math.sin(ph - i) * 0.08 * M, Math.sin(t * 2.2 - i * 0.9) * 0.12));
        break;
      }
      case 'spider': {
        this.off('body', 0, Math.abs(sw) * 0.05 + br * 0.015 - 0.1 * W);
        this.r('body', -W * 0.35 + K * 0.2, 0, sw * 0.04); this.r('tail1', Math.sin(t * 2) * 0.06 - W * 0.2, Math.sin(t * 1.3) * 0.08);
        this.legs.forEach((n, i) => {
          const g = n.endsWith('L') ? 1 : -1, j = i >> 1, ph = this.ph * 1.5 + j * 1.9 + (g > 0 ? 0 : Math.PI), front = j === 0 ? 1 : j === 1 ? 0.4 : 0;
          this.r(n, 0, g * Math.sin(ph) * 0.28 * M, g * (Math.max(0, Math.cos(ph)) * 0.3 * M + (W * 0.7 + K * 0.2) * front + Math.sin(t * 2 + i) * 0.02));
        });
        this.r('jawL', 0, 0.3 * A + 0.05 * br); this.r('jawR', 0, -0.3 * A - 0.05 * br);
        fwd = K * 0.5 * H; break;
      }
      case 'flyer': {
        const f = t * (this.s > 3 ? 4.5 : 14) * (1 + W * 0.5), fl = Math.sin(f) * 0.6 - 0.1;
        y += Math.sin(t * 3) * 0.08 * this.s - Math.cos(f) * 0.06 * this.s;
        this.wings(fl + 0.1, 0.1 * Math.max(0, -Math.cos(f)), 0.3 * K - 0.2 * W);
        this.r('body', 0.25 * M + K * 0.4 - W * 0.35); this.r('head', -0.2 * M, look * 0.5); this.r('jaw', 0.1 + 0.6 * A);
        this.r('thL', 0.3 - K * 1.0 + Math.sin(f) * 0.1); this.r('thR', 0.4 - K * 1.0 + Math.sin(f + 1) * 0.1); this.tail(0.2, 3, 0.1);
        break;
      }
      case 'blob': { const hop = Math.abs(Math.sin(t * 6)) * M, q = 1 + br * 0.05 + hop * 0.2 - W * 0.3 + K * 0.3; y += hop * 0.4 * H; B.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)); this.r('head', 0.2 * M + K * 0.4, 0, Math.sin(t * 3) * 0.1); this.r('jaw', 0.1 + A * 0.5); fwd = K * 0.6; break; }
      case 'snake': {
        this.tails.forEach((n, i) => this.r(n, 0, Math.sin(t * (3 + 4 * M) - i * 1.1) * (0.18 + 0.2 * M)));
        this.neck(-0.5 * W + 0.7 * K + br * 0.05, Math.sin(t * 1.7) * 0.3); this.r('head', 0.4 * W - 0.5 * K); this.r('jaw', 0.05 + 0.8 * A);
        fwd = K * 0.7; break;
      }
      case 'wraith': case 'grue': {
        y += Math.sin(t * 2) * 0.1 * this.s; pitch += 0.2 * M - W * 0.2 + K * 0.3; roll = Math.sin(t * 1.3) * 0.05;
        this.r('chest', 0.1 * M - 0.2 * W + 0.3 * K, Math.sin(t) * 0.1); this.r('head', -0.1 * M + 0.1, look, Math.sin(t * 0.8) * 0.12); this.r('jaw', 0.1 + 0.6 * A);
        const lift = this.kind === 'grue' ? 1 : 0.45; for (const [L, g] of SIDES) { this.r('ua' + L, (this.kind === 'grue' ? -0.2 : 0.35) - 0.9 * A * lift + Math.sin(t * 1.5 + g) * 0.1, 0, g * (0.1 + 0.6 * W - 0.15 * K)); this.r('fa' + L, -0.2 - 0.3 * W + 0.2 * K); }
        this.tents.forEach((n, i) => this.r(n, 0.15 + 0.4 * M + Math.sin(t * 2.2 + i * 1.7) * 0.15, 0, Math.sin(t * 1.7 + i) * 0.12));
        this.tail(0.2, 2, 0.15 + 0.3 * M); fwd = K * 0.3 * H; break;
      }
      case 'eye': {
        y += Math.sin(t * 2) * 0.12 * this.s; pitch += 0.2 * M - W * 0.2 + K * 0.3;
        this.r('jaw', 0.08 + 0.08 * Math.max(0, br) + 0.5 * A); this.r('look', Math.sin(t * 1.3) * 0.15, Math.sin(t * 0.9) * 0.35 * (1 - G));
        this.tents.forEach((n, i) => this.r(n, Math.sin(t * 2 + i * 1.3) * 0.25 - 0.3 * W, 0, Math.sin(t * 1.6 + i * 2.1) * 0.25));
        break;
      }
      default: y += Math.sin(t * 2) * 0.12 * this.s; pitch += 0.2 * M - W * 0.2 + K * 0.3; roll = Math.sin(t * 1.3) * 0.06 + (this.kind === 'drone' ? Math.sin(t * 2.3) * 0.1 : 0);
        this.r('ring', 0, t * 2); this.r('ring2', t * 1.3, 0, 0.4); this.r('uaL', 0, 0, 0.4 * A); this.r('uaR', 0, 0, -0.4 * A);
    }
    this.fall = st === 'dead' ? Math.min(1, this.fall + dt * (H > 10 ? 1.2 : 3)) : 0;
    if (this.fall) {
      const f = this.fall * this.fall; this.U.uGlowK.value = 1 - f;
      if (this.kind === 'biped' || this.kind === 'colossus' || this.kind === 'kaiju') { pitch = -1.4 * f; y = 0.08 * H * f; }
      else if (this.kind === 'quad') { roll = 1.5 * f; y = 0.15 * H * f; }
      else if (this.look.hover) { y = lerp(y, 0.1, f); roll = 1.2 * f; }
      else if (this.kind === 'dragon') { y = -0.2 * H * f; roll = 0.5 * f; this.neck(0.6 * f, 0.6 * f); this.wings(-0.5 * f, 0.3); }
      else { y = -0.15 * H * f; roll = 0.15 * f; pitch = 0.1 * f; }
    }
    if (st === 'stun') roll += Math.sin(t * 20) * 0.05;
    B.position.set(0, y, fwd); B.rotation.set(pitch, yaw, roll, 'YXZ');
  }
  tip(out) { return this.mouth(out) || out.set(0, this.h * 0.6, this.h * 0.3).applyMatrix4(this.root.matrixWorld); }
  dispose() { this.root.removeFromParent(); this.rig.dispose(); }
}
const SIDES = [['L', 1], ['R', -1]];

/** Build a figure. `weapon` overrides what the look holds. */
export function figure(look, seed = 0, weapon) {
  if (look.model) { const c = new Creature(look, seed); c.height = c.h + (look.hover || 0); return c; }
  const a = new Actor(look, seed);
  a.height = a.b.top * a.size;
  const w = weapon === undefined ? look.hold : weapon;
  if (w && KIT[w]) { const o = model(w); a.weapon = a.hold(o, 'R', GUNS.has(w) ? 'gun' : 'blade'); a.wlen = KIT[w].hi[1]; if (POLES.has(w)) a.pole = -KIT[w].lo[1]; }
  if (look.holdL && KIT[look.holdL] && weapon === undefined) a.hold(model(look.holdL), 'L', GUNS.has(look.holdL) ? 'gun' : 'blade');
  if (look.holo) { a.aura(1.2, [0.2, 0.8, 1.4]); a.holo = true; }
  a.tip = out => (a.weapon ? a.weapon.localToWorld(out.set(0, a.wlen, 0)) : a.bone('handR').getWorldPosition(out));
  return a;
}
