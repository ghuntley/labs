// Skinned actors and their procedural animation.
import * as THREE from 'three';
import { painted } from './paint.js';
import { T as FEEL } from '../tuning.js';
import { heroModel, npcModel, MOB_MODELS } from './models.js';

const cache = new Map();
function template(key, make) {
  let t = cache.get(key);
  if (!t) { const k = make(); t = { geo: k.geometry(), bones: k.bones }; cache.set(key, t); }
  return t;
}
const S = Math.sin, C = Math.cos, PI = Math.PI;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = (t) => 1 - (1 - t) ** 3;
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 0 -> 1 fast, hold, back to 0
const pulse = (t, a, hold, end) => (t < a ? ease(t / a) : t < hold ? 1 : 1 - sm(hold, end, t));

export const HERO_STYLE = ['melee', 'staff', 'dual', 'staff'];

export class Actor {
  constructor(tpl, scale = 1, type = 'biped', height = 2.3, style = 'melee') {
    this.type = type; this.height = height; this.style = style; this.scale = scale;
    this.mat = painted('char');
    this.mesh = new THREE.SkinnedMesh(tpl.geo, this.mat);
    this.root = new THREE.Group(); this.root.add(this.mesh);
    this.b = {}; this.rest = {};
    const list = tpl.bones.map((d) => { const b = new THREE.Bone(); b.name = d.name; this.b[d.name] = b; return b; });
    tpl.bones.forEach((d, i) => {
      const b = list[i];
      if (d.parent === -1) { b.position.set(d.x, d.y, d.z); this.mesh.add(b); }
      else { const p = tpl.bones.find((q) => q.name === d.parent); b.position.set(d.x - p.x, d.y - p.y, d.z - p.z); this.b[d.parent].add(b); }
      this.rest[d.name] = b.position.clone();
    });
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.scale.setScalar(scale);
    this.phase = Math.random() * 6; this.seed = Math.random() * 10; this.lean = 0; this.capeV = 0; this.capeA = 0.1; this.sq = 0; this.sqV = 0;
    this.cur = {}; this.deadK = 0; this.yawLag = 0; this.bank = 0; this.air = 0; this.combat = 0;
  }
  static hero(cls, look) { return new Actor(template(`h${cls}.${look}`, () => heroModel(cls, look)), 1.12, 'biped', 2.6, HERO_STYLE[cls]); }
  static npc(look) { const big = look === 'checker' ? 1.5 : look === 'crier' ? 0.95 : 1.12; return new Actor(template('n' + look, () => npcModel(look)), big, look === 'checker' ? 'float' : 'biped', 2.4 * big, ['provost', 'sister', 'hermit'].includes(look) ? 'staff' : look === 'crier' || look === 'checker' ? 'none' : 'melee'); }
  static mob(kind) { const [f, s, type, h] = MOB_MODELS[kind]; return new Actor(template('m' + kind, f), s, type === 'float' ? 'float' : type, h, type === 'caster' ? 'staff' : type === 'brute' ? 'none' : 'melee'); }

  setFlash(r, g, b) { this.mat.userData.u.uFlash.value.setRGB(r, g, b); }
  squash(v) { this.sqV -= v; }
  dispose() { this.root.removeFromParent(); this.mesh.skeleton.dispose(); this.mat.dispose(); }

  // s: {speed, anim, t, cast, air, dead, combat, look, wind}
  update(dt, time, s) {
    const sp = s.speed || 0, run = cl(sp / 6);
    this.phase += dt * (sp > 0.3 ? (this.type === 'quad' ? 4 + sp * 1.25 : (3.5 + sp * 0.95) / Math.sqrt(this.scale)) : 0);
    this.mv = (this.mv || 0) + (run - (this.mv || 0)) * (1 - Math.exp(-dt * 12));
    this.combat += ((s.combat ? 1 : 0) - this.combat) * (1 - Math.exp(-dt * 6));
    this.air += ((s.air ? 1 : 0) - this.air) * (1 - Math.exp(-dt * 14));
    this.deadK = s.dead ? Math.min(1, this.deadK + dt * (this.type === 'boss' ? 1 / FEEL.bossFallSec : 2.6)) : 0;
    // spring squash
    this.sqV += (-this.sq * 180 - this.sqV * 16) * Math.min(dt, 0.033); this.sq += this.sqV * Math.min(dt, 0.033);
    const q = cl(this.sq, -0.3, 0.3);
    this.mesh.scale.set(this.scale * (1 - q * 0.5), this.scale * (1 + q), this.scale * (1 - q * 0.5));
    const T = time + this.seed;
    if (this.type === 'quad') this.quad(dt, T, s);
    else if (this.type === 'worm') this.worm(dt, T, s);
    else if (this.type === 'dummy') { const h = s.hit || 0; this.b.chest.rotation.x = -S(time * 40) * 0.25 * h - h * 0.2; this.b.chest.rotation.z = S(time * 31) * 0.15 * h; }
    else this.biped(dt, T, s);
  }

  pose(name, x, y, z, k) {
    const b = this.b[name]; if (!b) return;
    b.rotation.x += (x - b.rotation.x) * k; b.rotation.y += (y - b.rotation.y) * k; b.rotation.z += (z - b.rotation.z) * k;
  }

  biped(dt, T, s) {
    const b = this.b, mv = this.mv, ph = this.phase, cb = this.combat, st = this.style;
    const brute = this.type === 'brute', bossy = this.type === 'boss';
    const P = {}; // target pose
    const set = (n, x = 0, y = 0, z = 0) => { P[n] = [x, y, z]; };
    const br = S(T * 2.2) * 0.5 + 0.5, sw = S(ph), sw2 = S(ph + PI);
    let hy = -Math.abs(C(ph)) * 0.07 * mv + 0.04 * mv - cb * 0.06 * (1 - mv), hz = 0, spin = 0, tilt = 0;
    const amp = 0.95 * Math.min(1.15, mv + (mv > 0.05 ? 0.25 : 0));
    set('legL', -sw * amp - cb * 0.25 * (1 - mv), 0, 0.04 + cb * 0.06); set('legR', -sw2 * amp + cb * 0.25 * (1 - mv), 0, -0.04 - cb * 0.06);
    set('shinL', (Math.max(0, C(ph)) * 1.3 + 0.1) * mv + cb * 0.3 * (1 - mv)); set('shinR', (Math.max(0, C(ph + PI)) * 1.3 + 0.1) * mv + cb * 0.25 * (1 - mv));
    set('hips', 0, sw * 0.14 * mv, 0);
    set('chest', 0.05 + mv * 0.24 + br * 0.025 + (brute ? 0.3 : 0) + cb * 0.08, -sw * 0.24 * mv + (st === 'melee' ? -0.25 * cb : 0), 0);
    const lookA = s.lookAt ?? (S(T * 0.37) * S(T * 0.23) * 0.9 * (1 - mv));
    set('head', -mv * 0.15 - (brute ? 0.25 : 0), cl(lookA, -1, 1) * (1 - cb * 0.5), 0);
    const armSw = 0.75 * mv, out = 0.1 + br * 0.03 + (brute ? 0.25 : 0.04);
    set('armL', sw * armSw - cb * 0.5, 0, out); set('armR', -sw * armSw * (st === 'staff' ? 0.3 : 1) - cb * 0.3, 0, -out);
    set('foreL', -0.25 - mv * 0.9 - cb * 0.6); set('foreR', -0.3 - mv * 0.8 - cb * 0.5);
    set('handL', st === 'dual' ? 0.5 : 0); set('handR', st === 'staff' ? 0.25 + mv * 0.7 + cb * 0.6 : 0.35 + cb * 0.2);
    if (st === 'staff') { set('armR', -0.25 - sw * 0.15 * mv, 0, -0.16); set('foreR', -0.9); set('handR', 0.95); }
    if (st === 'melee' && this.b.handL && cb > 0.1 && !bossy) { set('armL', sw * armSw * 0.5 - cb * 0.7, 0.3 * cb, out); }
    set('skirt', -mv * 0.12 + S(ph * 2) * 0.03 * mv, 0, 0);
    if (this.type === 'float') { hy = 0.35 + S(T * 1.5) * 0.1; set('armL', -0.3, 0, 0.5 + br * 0.1); set('armR', -0.3, 0, -0.5 - br * 0.1); }

    if (this.air > 0.02) {
      const a = this.air, mixp = (n, x, y = 0, z = 0) => { P[n] = P[n].map((v, i) => v + ([x, y, z][i] - v) * a); };
      mixp('legL', -1.1, 0, 0.05); mixp('shinL', 1.4); mixp('legR', 0.2); mixp('shinR', 0.7); mixp('armL', -0.4, 0, 0.8); mixp('armR', -0.3, 0, -0.7);
    }

    let k = 1 - Math.exp(-dt * 18);
    const t = s.t ?? 9, an = s.anim;
    const over = (w, o) => { for (const n in o) { const c = P[n] || [0, 0, 0], v = o[n]; P[n] = [c[0] + (v[0] - c[0]) * w, c[1] + ((v[1] || 0) - c[1]) * w, c[2] + ((v[2] || 0) - c[2]) * w]; } };

    if (s.cast) { // channel: gather power
      const tr = S(T * 30) * 0.03, c = s.cast;
      if (st === 'staff' || an === 'cast') over(1, { armR: [-1.3 - c * 0.3 + tr, 0, -0.2], foreR: [-0.3], handR: [1.3], armL: [-1.4 + tr, -0.3, 0.3], foreL: [-0.2], chest: [-0.12, 0.3, 0], head: [-0.1, -0.3] });
      else if (s.castKind === 'raise' || bossy && s.castKind !== 'cleave') over(1, { armR: [-2.6 + tr, 0, -0.5], armL: [-2.6 + tr, 0, 0.5], foreR: [-0.2], foreL: [-0.2], chest: [-0.25, 0, 0], head: [-0.35], handR: [1.2] });
      else if (s.castKind === 'cleave' || s.castKind === 'charge') over(sm(0, 0.5, c), { armR: [-2.4, 0, -0.9], foreR: [-0.6], chest: [-0.1, -0.9, 0], armL: [-1, 0, 0.5], handR: [0.6] });
      else { over(sm(0, 0.6, c), { armR: [-2.9 + tr, 0, -0.25], armL: [-2.9 + tr, 0, 0.25], foreR: [-0.4], foreL: [-0.4], chest: [-0.3, 0, 0], head: [-0.3] }); hy += 0.05; }
    }
    if (an && t < 0.7) {
      const w = pulse(t, 0.06, 0.22, 0.55), e = ease(cl(t / 0.16));
      if (t < 0.3) k = 1 - Math.exp(-dt * 45);
      const alt = (s.seq || 0) % 2;
      switch (an) {
        case 'swing': case 'cross':
          if (brute) { over(w, { armR: [-2.8 + e * 2.2, 0, -0.2], armL: [-2.8 + e * 2.2, 0, 0.2], foreR: [-0.2], foreL: [-0.2], chest: [0.1 + e * 0.5] }); hy -= 0.12 * w; }
          else if (st === 'staff') over(w, { armR: [-1.6, 0, 0], foreR: [-0.1], handR: [1.9], chest: [0.25, 0.4 * e], armL: [-0.6, 0, 0.6] });
          else if (alt && !bossy) over(w, { armR: [-1.5 + e * 0.3, -1.2 + e * 2.4, -0.3], foreR: [-0.2], handR: [1.3], chest: [0.25, -0.7 + e * 1.5], armL: [-0.3, 0, 0.6] });
          else over(w, { armR: [-3.0 + e * 1.9, 0.3 * e, -0.5 + e * 0.6], foreR: [-0.5 + e * 0.3], handR: [0.5 + e * 0.6], chest: [-0.15 + e * 0.55, -0.6 + e * 1.1], armL: [-0.5, 0, 0.5], head: [0, 0.4 - e * 0.8] });
          if (an === 'cross') over(w, { armL: [-2.6 + e * 1.5, -0.4 * e, 0.6 - e * 0.8], foreL: [-0.2], handL: [1.1] });
          hz += e * 0.25 * w; break;
        case 'stab': {
          const R = alt ? 'L' : 'R', sg = alt ? -1 : 1;
          over(w, { ['arm' + R]: [-1.55, 0.25 * sg, 0], ['fore' + R]: [-1.2 * (1 - e)], ['hand' + R]: [1.5], chest: [0.3, sg * 0.7 * e], [alt ? 'armR' : 'armL']: [0.3, 0, 0.5 * sg] });
          hz += 0.3 * w * e; break; }
        case 'cast': case 'thrust':
          over(w, { armR: [-1.7, 0.1, -0.1], foreR: [0], handR: [st === 'staff' ? 2.0 : 1.4], armL: [-1.5 + (an === 'thrust' ? 0 : 1.2), 0, 0.4 + (an === 'thrust' ? 0.5 * e : 0)], foreL: [-0.1], chest: [0.28 * e, 0.35] }); break;
        case 'channel': { const w2 = pulse(t, 0.08, 0.4, 0.7); over(w2, { armL: [-1.6, -0.2, 0.2], foreL: [0], armR: [-1.2, 0, -0.4], foreR: [-0.4], handR: [1.5], chest: [-0.1 + S(t * 20) * 0.03, 0.2] }); break; }
        case 'raise': case 'roar': { const w2 = pulse(t, 0.1, 0.4, 0.7);
          over(w2, an === 'raise' ? { armR: [-2.9, 0, -0.3], foreR: [0], handR: [st === 'staff' ? 2.6 : 1.5], armL: [-2.7, 0, 0.6], foreL: [-0.1], chest: [-0.25], head: [-0.4] }
            : { armR: [-0.5, 0, -1.3], armL: [-0.5, 0, 1.3], foreR: [st === 'melee' ? -0.5 : -1.2], foreL: [-1.2], chest: [-0.3], head: [-0.45], handR: [st === 'melee' ? 0.1 : 1, 0, st === 'melee' ? 0.5 : 0] });
          hy += (an === 'raise' ? 0.12 : -0.08) * w2; break; }
        case 'guard': over(pulse(t, 0.06, 0.35, 0.6), { armL: [-1.3, -0.7, 0.1], foreL: [-1.0], armR: [-0.6, 0, -0.5], chest: [0.2, -0.5] }); hy -= 0.1 * w; break;
        case 'spin': { const u = cl(t / 0.42); spin = ease(u) * PI * 2 * (u < 1 ? 1 : 0); over(pulse(t, 0.04, 0.36, 0.55), { armR: [0, 0, -1.5], armL: [0, 0, 1.5], foreR: [0], foreL: [0], handR: [1.4], handL: [1.4], chest: [0.15] }); hy -= 0.1 * w; break; }
        case 'charge': over(w, { chest: [0.7], armL: [-1.4, -0.4, 0], armR: [0.6, 0, -0.4], head: [-0.5] }); break;
        case 'dodge': { const u = cl(t / 0.3); tilt = 0; over(pulse(t, 0.04, 0.2, 0.4), { chest: [0.75], legL: [-1.2], shinL: [1.5], legR: [0.5], shinR: [0.6], armL: [0.8, 0, 0.4], armR: [0.8, 0, -0.4], head: [-0.5] }); hy -= 0.3 * S(u * PI); break; }
        case 'gather': over(pulse(t, 0.15, 0.6, 0.7), { chest: [0.8], armR: [-1.2 + S(t * 14) * 0.2], armL: [-1.2 - S(t * 14) * 0.2], legL: [-1.2], shinL: [1.8], legR: [-0.2], shinR: [1.6] }); hy -= 0.35 * pulse(t, 0.15, 0.6, 0.7); break;
        case 'cheer': over(pulse(t, 0.1, 0.55, 0.7), { armR: [-2.9, 0, -0.3], foreR: [-0.2], armL: [-2.9, 0, 0.3], foreL: [-0.2], head: [-0.3] }); break;
      }
    }
    if (s.hit) { P.chest[0] -= s.hit * 0.3; P.head[0] -= s.hit * 0.3; }
    if (s.talk) { over(1, { armL: [-0.8 + S(T * 3) * 0.25, 0, 0.3], foreL: [-0.9 + S(T * 4) * 0.2] }); }
    if (s.work) { const u = (T * 1.4) % 1; const h = u < 0.7 ? ease(u / 0.7) : 1 - ease((u - 0.7) / 0.3); over(1, { armR: [-0.9 - h * 1.6, 0, -0.1], foreR: [-0.5], handR: [1.2], chest: [0.35 - h * 0.15] }); }

    // cape follow-through on a spring
    const target = 0.08 + mv * 0.75 + this.air * 0.4 + (an === 'dodge' && t < 0.3 ? 0.6 : 0);
    const h = Math.min(dt, 0.033);
    this.capeV += ((target - this.capeA) * 60 - this.capeV * 9) * h; this.capeA += this.capeV * h;
    set('cape', this.capeA + S(T * 3) * 0.03 - (P.chest[0] * 0.6), 0, S(T * 1.7) * 0.04);
    set('cape2', this.capeA * 0.3 + S(T * (4 + mv * 6)) * (0.05 + mv * 0.12) - this.capeV * 0.08);

    const d = this.deadK;
    if (d > 0) {
      const f = d * d;
      if (bossy) {
        // reel back, sink to the knees, then slump forward over them
        const reel = sm(0, 0.12, d) * (1 - sm(0.2, 0.45, d)), kneel = sm(0.15, 0.55, d), slump = sm(0.5, 1, d);
        over(reel, { chest: [-0.45], head: [-0.5], armL: [-0.3, 0, 1.0], armR: [-0.3, 0, -1.0], foreL: [-0.3], foreR: [-0.3] });
        over(kneel, { chest: [0.35 + slump * 0.5, 0, slump * 0.08], head: [0.3 + slump * 0.25], armL: [-0.5 - slump * 0.5, 0, 0.35], armR: [-0.45 - slump * 0.5, 0, -0.4], foreL: [-0.4 + slump * 0.3], foreR: [-0.4 + slump * 0.3],
          handR: [0.75 - slump * 0.45], legL: [-1.2], shinL: [1.5], legR: [-1.2], shinR: [1.5], skirt: [-0.2], cape: [-0.15 - slump * 0.4], cape2: [0.8 + slump * 0.3] });
        hy = -0.42 * kneel; hz = 0; spin = 0;
        if (b.skirt) b.skirt.scale.set(1 + kneel * 0.25, 1 - kneel * 0.42, 1 + kneel * 0.25);
      }
      else { tilt = -f * 1.5; hy = 0.12 * f; over(cl(d * 2), { armL: [-0.4, 0, 1.2], armR: [-0.2, 0, -1.1], foreL: [-0.3], foreR: [-0.5], legL: [-0.3, 0, 0.15], shinL: [0.5], legR: [0, 0, -0.1], shinR: [0.1], chest: [0], cape: [0] }); }
    }
    for (const n in P) this.pose(n, P[n][0], P[n][1], P[n][2], k);
    b.hips.position.y += (this.rest.hips.y + hy - b.hips.position.y) * Math.max(k, 0.3);
    b.hips.position.z = hz;
    b.root.rotation.y = spin; b.root.rotation.x = tilt; b.root.rotation.z = this.bank;
    b.root.position.y = d > 0 && !bossy ? 0.15 * d : 0;
    if (bossy && d === 0 && b.skirt) b.skirt.scale.set(1, 1, 1);
  }

  quad(dt, T, s) {
    const b = this.b, mv = this.mv, ph = this.phase, k = 1 - Math.exp(-dt * 20), t = s.t ?? 9;
    const g = Math.min(1, mv * 1.3), a = 0.75 * g;
    const legs = { FL: 0, FR: 0.5, BL: PI, BR: PI + 0.5 };
    for (const n in legs) { const p = ph + legs[n] * (mv > 0.6 ? 1 : 3); this.pose(n, S(p) * a, 0, 0, k); this.pose(n + '2', (n[0] === 'F' ? 1 : -1) * Math.max(0, C(p)) * 0.9 * g * (n[0] === 'F' ? 1 : 0.6), 0, 0, k); }
    const cb = this.combat * (1 - g), breathe = S(T * 3.2);
    let lunge = 0, headX = S(T * 2) * 0.05 + S(ph) * 0.08 * g + cb * (0.12 + breathe * 0.06), jaw = 0.08 + S(T * 3) * 0.05 + cb * 0.12, drop = 0, pitch = S(ph) * 0.07 * g + cb * breathe * 0.03;
    let headY = S(T * 0.7) * 0.3 * (1 - g) * (1 - this.combat) + S(T * 2.3) * 0.14 * cb, roll = S(T * 1.9) * 0.04 * cb, kk = k;
    if (t < 0.5) {
      // dip, then gore upward
      const w = pulse(t, 0.08, 0.15, 0.45), toss = sm(0.04, 0.2, t);
      lunge = w * 0.55; headX += w * (0.45 - toss * 0.95); pitch += w * (0.12 - toss * 0.3); jaw += w * 0.6;
      if (t < 0.25) kk = 1 - Math.exp(-dt * 40);
    }
    if (s.cast) { drop = 0.25 * sm(0, 0.4, s.cast); headX = 0.45; pitch = 0.12; this.pose('FR', -0.6 + S(T * 18) * 0.5, 0, 0, k); jaw = 0.4; }
    // recoil outlasts the hit impulse
    const hit = s.hit || 0;
    if (hit > (this.lastHit || 0) + 0.05) { this.recoil = Math.max(this.recoil || 0, Math.min(1, hit * 1.5)); this.side = this.side === 1 ? -1 : 1; }
    this.lastHit = hit;
    this.recoil = Math.max(0, (this.recoil || 0) - dt / FEEL.recoilSec);
    if (this.recoil > 0) {
      const r = Math.min(1, this.recoil * 1.4) * FEEL.recoilRatio;
      headX -= r * 0.6; headY += r * 0.35 * this.side; pitch -= r * 0.2; roll += r * 0.1 * this.side; lunge -= r * 0.4; jaw += r * 0.4;
      kk = 1 - Math.exp(-dt * 35);
    }
    const d = this.deadK;
    b.hips.position.set(0, this.rest.hips.y + Math.abs(S(ph)) * 0.1 * g - drop - this.combat * 0.05 + cb * breathe * 0.025, lunge - drop);
    this.pose('hips', pitch, 0, roll, kk); this.pose('head', headX, headY, 0, kk); this.pose('jaw', jaw, 0, 0, k);
    this.pose('tail', -0.2 + g * 0.4 + S(T * 3) * 0.1, S(T * (4 + g * 6)) * 0.35, 0, k);
    b.root.rotation.z = d * d * 1.5; b.root.position.y = d * 0.25;
  }

  worm(dt, T, s) {
    const t = s.t ?? 9, w = t < 0.5 ? pulse(t, 0.1, 0.18, 0.5) : 0, g = 0.4 + this.mv;
    for (let i = 0; i <= 6; i++) {
      const b = this.b['s' + i], up = i / 6;
      b.rotation.set((i > 2 ? S(T * 2.5 + i) * 0.06 + w * 0.22 - (s.cast ? 0.12 : 0) - (s.hit || 0) * 0.1 : 0) + this.deadK * (i > 2 ? 0.25 : 0), S(T * (3 + g * 4) - i * 0.9) * 0.16 * g * (i < 4 ? 1 : 0.5), S(T * 1.3 + i) * 0.05 * up);
    }
  }
}
