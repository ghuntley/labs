// Skinned people driven by motion capture. Model space: +y up, facing +z, feet at the origin.
import { clamp, lerp, damp, smooth } from '../util.js';
import { loadPack, loadImage } from './assets.js';

// ------------------------------------------------------------------ cast
// body: which packed figure; moves: the three blows of a combo, or a foe's repertoire
export const LOOKS = {
  extractor: { body: 'vale', h: 1.0, moves: ['jab', 'cross', 'kick'], guard: 'guard' },
  architect: { body: 'ines', h: 1.0, moves: ['jab', 'straight', 'kick2'], guard: 'guard' },
  forger: { body: 'juno', h: 1.02, moves: ['straight', 'hook', 'kick3'], guard: 'guard' },
  pointman: { body: 'bram', h: 1.04, moves: ['hook', 'cross', 'heavy'], guard: 'guard' },
  agent: { body: 'agent', h: 1.02, moves: ['cross', 'hook', 'kick3'], guard: 'guard' },
  gunner: { body: 'gunner', h: 1.0, prop: 'gun', moves: ['cross'] },
  brute: { body: 'brute', h: 1.1, prop: 'shield', moves: ['bash'], guard: 'shield' },
  mimic: { body: 'mimic', h: 1.05, moves: ['heavy', 'hook'], guard: 'guard2' },
  shade: { body: 'shade', h: 1.0, prop: 'knife', moves: ['cross', 'throw', 'hook'], walk: 'strut', guard: 'idleF' },
};
const WINTER = {
  extractor: { body: 'wvale' }, architect: { body: 'wines' }, forger: { body: 'wines', dye: [1.05, 0.86, 1.08, 0.55] }, pointman: { body: 'wbram' },
  agent: { body: 'wfoe2' }, gunner: { body: 'wfoe', prop: 'rifle' }, brute: { body: 'wfoe', dye: [0.7, 0.72, 0.78, 0.6] },
};
export function lookFor(key) {
  if (key.startsWith('w:')) { const k = key.slice(2); return { ...LOOKS[k], ...WINTER[k], winter: true }; }
  const civ = key.startsWith('civ') || key.startsWith('in:');
  if (civ) {
    const i = +key.slice(3) % 6;
    return { body: 'civ' + i, h: 0.97 + (i % 4) * 0.02, moves: [['cross', 'hook'], ['straight', 'jab']][i % 2], guard: 'guard', civ: true, idle: ['idle', 'idle2', 'talk', 'idle3'][i % 4],
      prop: key.startsWith('civ') && i % 3 !== 2 ? 'umbrella' : null, tint: i };
  }
  return LOOKS[key];
}
export const BODIES = [...new Set([...Object.values(LOOKS), ...Object.values(WINTER)].map(l => l.body).concat([0, 1, 2, 3, 4, 5].map(i => 'civ' + i)))];
export const bodiesFor = lvl => {
  const crew = ['extractor', 'architect', 'forger', 'pointman'], foes = ['agent', 'gunner', 'brute'];
  const keys = lvl === 2 ? [...crew, ...foes].map(k => 'w:' + k).concat(['mimic', 'shade', 'in:1', 'in:4']) : lvl === 3 ? crew : [...crew, ...foes, 'mimic', 'shade', 'civ0', 'civ1', 'civ2', 'civ3', 'civ4', 'civ5'];
  return [...new Set(keys.map(k => lookFor(k).body))];
};

// ------------------------------------------------------------------ library
export const LIB = { clips: null, bodies: new Map(), jobs: new Map() };
let NB = 26, PAR = [], B = {}, UPPER = null, ARMR = null, ARML = null;

export function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  NB = bones.length; PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
  const q = pk.i16(pk.meta.q), h = pk.i16(pk.meta.h);
  LIB.q = Float32Array.from(q, v => v / 32767); LIB.h = Float32Array.from(h, v => v / 32767 * 4);
  LIB.clips = clips; for (const k in clips) clips[k].name = k;
  UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  ARMR = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
  ARML = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
  LIB.B = B;
}
export function bodyDef(name, pk) { const m = pk.meta; return { name, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, meta: m }; }
export function loadClips() { return LIB.clipJob ||= loadPack('anim.bin').then(setClips).catch(e => { LIB.clipJob = null; throw e; }); }
export function loadBody(R, name) {
  if (!LIB.jobs.has(name)) {
    const sc = R.q.atlas;
    const job = Promise.all([loadClips(), loadPack(`cast/${name}.bin`), loadImage(`cast/${name}.webp`), R.q.detail ? loadImage(`cast/${name}_n.webp`) : null]).then(([, pk, img, n]) => {
      if (LIB.jobs.get(name) !== job) throw new Error('disposed');
      const d = bodyDef(name, pk), m = pk.meta;
      d.gpu = R.uploadSkin(pk.u8(m.v), pk.u16(m.i), m.sc, m.r, R.texture(img, { scale: sc }), n && R.texture(n, { srgb: false, scale: Math.max(sc, 0.5) }));
      LIB.bodies.set(name, d); return d;
    });
    job.catch(() => { if (LIB.jobs.get(name) === job) LIB.jobs.delete(name); });
    LIB.jobs.set(name, job);
  }
  return LIB.jobs.get(name);
}
export function dropBodies() { LIB.jobs.clear(); LIB.bodies.clear(); }

// ------------------------------------------------------------------ pose maths
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
function copyPose(d, s) { d.q.set(s.q); d.h.set(s.h); }
function sample(c, t, out) {
  let u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    let x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// q = r * q (pre-multiply, in the parent's frame) or q * r
function rot(P, i, ax, ay, az, ang, post) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = i * 4;
  let bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  if (!post) { [bx, x] = [x, bx]; [by, y] = [y, by]; [bz, z] = [z, bz]; [bw, w] = [w, bw]; }
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, B[b], 1, 0, 0, a, true), ry = (P, b, a) => rot(P, B[b], 0, 1, 0, a, true), rz = (P, b, a) => rot(P, B[b], 0, 0, 1, a, true);

let TMP, TMP2;

// ------------------------------------------------------------------ figure
export class Figure {
  constructor(def, look, gpu = def.gpu) {
    this.def = def; this.L = look; this.gpu = gpu;
    TMP ||= newPose(); TMP2 ||= newPose();
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.wq = new Float32Array(NB * 4); this.wt = new Float32Array(NB * 3);
    this.bones = new Float32Array(32 * 12); this.root = new Float32Array(12);
    this.phase = 0; this.t = 0; this.yaw = 1.2; this.roll = 0; this.init = false;
    this.state = ''; this.fade = 1; this.fadeT = 0.15; this.air = 0; this.airT = 0; this.landT = 9; this.landK = 0; this.guard = 0; this.move = 0; this.sp = 0;
    this.flinch = 0; this.n = 0; this.lean = 0; this.lookA = 0; this.after = null; this.seed = 0; this.umbW = 0; this.pitch = 0; this.wasGround = true; this.minVy = 0;
  }
  clip(n) { return LIB.clips[n]; }
  get female() { return this.def.female; }

  locomotion(P, dt, s) {
    const L = this.L, F = this.female, C = LIB.clips;
    const sp = Math.abs(s.speed || 0), back = (s.speed || 0) * (s.face || 1) < -0.3;
    this.sp = this.init ? damp(this.sp, sp, 14, dt) : sp;
    const v = this.sp / (this.def.leg * (L.h || 1) * (s.scale || 1)); // in leg lengths per second
    const walk = C[L.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'], spr = C.sprint;
    let a = walk, b = jog, k = 0;
    if (v > run.v) { a = run; b = spr; k = clamp((v - run.v) / (spr.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = clamp((v - walk.v * 1.25) / (jog.v * 0.85 - walk.v * 1.25), 0, 1);
    const stride = lerp(a.v * a.d, b.v * b.d, k);
    this.phase += (back ? -1 : 1) * dt * Math.min(v, 11) / stride;
    const idle = C[L.civ ? (F && L.idle !== 'talk' ? 'idleF' : L.idle) : F ? 'idleF' : 'idle'];
    sample(idle, this.t, P);
    this.guard = this.init ? damp(this.guard, s.combat && L.guard ? 1 : 0, 8, dt) : +(!!s.combat && !!L.guard);
    if (L.prop === 'shield') this.guard = s.guardDown ? 0 : 1;
    if (this.guard > 0.01) blend(P, sample(C[L.guard], this.t, TMP), this.guard);
    this.move = this.init ? damp(this.move, clamp((sp - 0.15) / 0.7, 0, 1), 16, dt) : clamp((sp - 0.15) / 0.7, 0, 1);
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
      if (L.prop === 'gun' && s.combat) blend(P, sample(C.gun, this.t, TMP), 0.6 * this.move, UPPER);
      if (L.prop === 'shield' && !s.guardDown) blend(P, sample(C.shield, this.t, TMP), this.move, ARML);
    }
    if (L.prop === 'rifle') blend(P, sample(C.gun, this.t, TMP), 0.9, UPPER);
  }

  // s: {x,y,z,g,face,speed,vy,ground,st,stT,act,role,wind,mode,combat,aimUp,umbrella,guardDown,look,scale,yaw,clip,clipT}
  update(dt, s) {
    const L = this.L, C = LIB.clips, P = this.tgt;
    this.t += dt;
    const targetRoll = s.rollA ?? (s.g || 0) * Math.PI / 2;
    let dr = targetRoll - this.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.roll = s.rollA !== undefined ? s.rollA : this.init ? this.roll + dr * (1 - Math.exp(-10 * dt)) : targetRoll;
    const turn = s.face >= 0 ? 1 : -1;
    const fighting = s.st === 'strike' || s.st === 'wind' || s.st === 'act' || s.st === 'rec';
    const wantYaw = s.yawA ?? turn * (s.yaw ?? (fighting ? 1.35 : s.st === 'use' ? 2.3 : Math.abs(s.speed || 0) > 2 ? 1.3 : 1.05));
    this.yaw = this.init && s.yawA === undefined ? damp(this.yaw, wantYaw, 16, dt) : wantYaw;

    // airborne bookkeeping
    const ground = s.ground || s.st === 'dead' || s.st === 'down';
    if (!ground) { if (this.wasGround) { this.airT = 0; this.minVy = 0; this.leap = Math.abs(s.speed || 0) > 4.5 && (s.vy || 0) > 3 ? ((this.n++ + this.seed) % 2 ? 'leap' : 'leap2') : null; } this.airT += dt; this.minVy = Math.min(this.minVy, s.vy || 0); if ((s.vy || 0) > 8 && this.airT > 0.15 && this.lastVy < 2) { this.airT = 0.02; this.leap = this.leap === 'leap' ? 'leap2' : 'leap'; } }
    else if (!this.wasGround && this.init) { this.landT = 0; this.landK = clamp(-this.minVy / 22, 0.25, 1); }
    this.wasGround = ground; this.lastVy = s.vy || 0; this.landT += dt;
    this.air = this.init ? damp(this.air, ground || this.airT < 0.06 && (s.vy || 0) <= 0 ? 0 : 1, ground ? 22 : 18, dt) : +!ground;

    const T = s.stT || 0, st = s.st || 'move';
    this.aimUp = clamp(s.aimUp || 0, -1, 1);
    let key = 'loco', fadeT = 0.14, pitch = 0;
    const moves = L.moves || ['cross'];
    // a fresh state restarts the crossfade
    const entered = st !== this.lastSt || T < (this.lastT ?? 0) - 1e-4 || (st === 'strike' && s.act !== this.lastAct);
    if (entered) { this.n++; this.pick = moves[(this.n + this.seed) % moves.length]; }
    if (st === 'act' || st === 'rec') { if ((this.lastSt !== 'act' && this.lastSt !== 'rec') || (st === 'act' && entered)) this.actT = 0; else this.actT += dt; if (this.lastSt === 'wind') this.pick = this.windPick; }
    this.lastSt = st; this.lastT = T; this.lastAct = s.act;

    const base = () => {
      this.locomotion(P, dt, s);
      if (this.landT < 0.4 && this.landK > 0.3) blend(P, sample(C.land, 0.08 + this.landT * 1.3, TMP), this.landK * (1 - smooth(this.landT / 0.4)) * (1 - this.move * 0.6));
      if (this.air > 0.01) {
        if (this.leap && this.airT < 0.75) { sample(C[this.leap], 0.08 + this.airT * 0.85, TMP); if (this.airT > 0.5) blend(TMP, sample(C.fall, this.t, TMP2), smooth((this.airT - 0.5) / 0.25)); }
        else if ((s.vy || 0) > 0 && this.airT < 0.6) sample(C.jump, 0.08 + this.airT * 1.1, TMP);
        else sample(C.fall, this.t, TMP);
        blend(P, TMP, this.air);
      }
    };
    const play = (n, t) => sample(C[n], t, P);
    // reach the clip's impact frame `lead` seconds after the press, then follow through
    const blow = (n, t, lead = 0.07, rate = 1.5, pre = 0.16) => { const c = C[n], h = c.h ?? c.d * 0.4, t0 = Math.max(0, h - pre); return play(n, t < lead ? lerp(t0, h, t / lead) : h + Math.max(0, t - lead - 0.04) * rate); };
    const aimPose = out => { const a = clamp(s.aimUp || 0, -1, 1); sample(C.aim, 0, out); if (Math.abs(a) > 0.02) blend(out, sample(a > 0 ? C.aimUp : C.aimDn, 0, TMP2), Math.min(1, Math.abs(a) / 1.1)); return out; };

    if (s.clip) { key = 'clip:' + s.clip; fadeT = s.fade ?? 0.12; play(s.clip, s.clipT ?? T); }
    else switch (st) {
      case 'strike': {
        const n = moves[(s.act || 0) % moves.length]; key = 'strike' + this.n; fadeT = 0.05;
        blow(n, T, (s.act || 0) === 2 ? 0.09 : 0.065, (s.act || 0) === 2 ? 1.25 : 1.5, (s.act || 0) === 2 ? 0.22 : 0.16);
        this.after = { n, t: T, lead: (s.act || 0) === 2 ? 0.09 : 0.065, left: 0.22 };
        break;
      }
      case 'dash': key = 'dash'; fadeT = 0.05; if (s.ground === false && this.airT > 0.1) play('leap2', 0.3 + T); else play('roll', 0.12 + T * 3.2); this.after = s.ground === false ? null : { n: 'roll', raw: 0.12 + T * 3.2, rate: 2.6, left: 0.16 }; break;
      case 'hurt': key = 'hurt' + this.n; fadeT = 0.04; play(this.n % 2 ? 'hit' : 'hit2', T * 1.2); rx(P, 'chest', -0.25 * (1 - smooth(T / 0.3))); break;
      case 'cast':
        key = 'cast'; fadeT = 0.06;
        if (s.role === 3) { blow('heavy', T, 0.1, 1.2, 0.2); this.after = { n: 'heavy', t: T, lead: 0.1, left: 0.25 }; }
        else if (s.role === 2) { play('castHold', this.t); ry(P, 'chest', 0.5 * Math.sin(T * 10)); }
        else { blow('cast', T, 0.08, 1, 0.1); this.after = { n: 'cast', t: T, lead: 0.08, left: 0.25 }; }
        break;
      case 'use': key = 'use'; fadeT = 0.2; play('work', this.t * 1.3); break;
      case 'dead': case 'down': key = 'dead'; fadeT = 0.06; this.deadT = entered ? 0 : (this.deadT || 0) + dt; play(L.civ || s.slowFall ? 'die' : 'knock', s.slowFall || L.civ ? 0.3 + this.deadT * 1.5 : 0.05 + this.deadT * 1.1); break;
      case 'wind': {
        const w = s.wind || 0.5, p = clamp(T / w, 0, 1); key = 'wind' + this.n; fadeT = 0.1;
        if (entered) this.windPick = this.pick;
        if (s.mode === 'shoot') { aimPose(P); }
        else if (s.mode === 'lunge') play('lungeWind', smooth(p * 1.4) * 0.25);
        else if (s.mode === 'rain' || s.mode === 'blink') { play('castHold', this.t); const e = smooth(p * 1.5); rz(P, 'uaL', 0.9 * e); rz(P, 'uaR', -0.9 * e); rx(P, 'chest', -0.2 * e); rx(P, 'head', -0.3 * e); }
        else { const c = C[s.mode === 'knives' ? 'throw' : this.windPick || this.pick]; const hold = Math.max(0.02, c.h - Math.min(0.14, c.h * 0.6)); sample(c, p < 0.8 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, c.h, (p - 0.8) / 0.2), P); if (c.h < 0.3 && !L.prop) ry(P, 'chest', -0.35 * smooth(p / 0.6) * (1 - smooth((p - 0.8) / 0.2))); }
        break;
      }
      case 'act': case 'rec': {
        const t = this.actT; key = 'act'; fadeT = 0.04;
        if (s.mode === 'shoot') { aimPose(P); blend(P, sample(C.shoot, t, TMP), 0.7 * (1 - Math.min(1, Math.abs(s.aimUp || 0)))); if (t > 0.7 && L.prop !== 'rifle') blend(P, sample(C.idle, this.t, TMP), smooth((t - 0.7) / 0.5)); }
        else if (s.mode === 'lunge') play('lunge', 0.1 + t * 1.1);
        else if (s.mode === 'rain' || s.mode === 'blink') play('cast', 0.1 + t);
        else { const c = C[s.mode === 'knives' ? 'throw' : this.pick]; sample(c, c.h + t * 1.1, P); }
        break;
      }
      case 'stun': {
        key = 'stun'; fadeT = 0.1; this.stunT = entered ? 0 : (this.stunT || 0) + dt;
        const long = (s.stunFor || 0) > 1.6 && !L.walk;
        if (long) { // knocked flat, then back up
          const left = s.stunFor - this.stunT;
          if (left < 0.9) play('getup', 0.2 + (0.9 - left) * 1.45); else play('knock', 0.05 + this.stunT * 1.2);
        } else if (L.prop === 'shield' && this.stunT < 1) play('shieldBreak', this.stunT);
        else { play('stun', this.t * 1.5); rx(P, 'spine', 0.25); rx(P, 'chest', 0.2); rx(P, 'head', 0.3); rz(P, 'chest', Math.sin(this.t * 4) * 0.12); P.h[1] -= 0.06; }
        break;
      }
      case 'held': key = 'held'; fadeT = 0.08; play('hit2', 0.12); rx(P, 'chest', -0.2); break;
      case 'float': key = 'float'; fadeT = 0.4; play('float', this.t * 0.8); pitch = Math.sin(this.t * 0.7) * 0.35 - 0.2; break;
      case 'sit': key = 'sit'; play('sit', this.t); break;
      default: {
        base();
        // let the last blow follow through when standing
        const A = this.after;
        if (A && A.left > 0 && Math.abs(s.speed || 0) < 2.5 && ground) {
          A.left -= dt;
          if (A.raw !== undefined) { A.raw += dt * A.rate; sample(C[A.n], A.raw, TMP); }
          else { A.t += dt; const c = C[A.n]; sample(c, (c.h ?? 0.2) + (A.t - A.lead) * 1.5, TMP); }
          blend(P, TMP, smooth(A.left / 0.2));
        } else if (A && A.raw !== undefined && A.left > 0 && ground) { A.left -= dt; A.raw += dt * A.rate; blend(P, sample(C[A.n], A.raw, TMP), smooth(A.left / 0.16)); }
        else this.after = null;
        fadeT = this.state === 'loco' ? 0.14 : this.after ? 0.03 : 0.16;
      }
    }
    if (key !== 'loco' && !['strike', 'dash', 'cast'].includes(st)) this.after = null;

    // umbrella arm
    const umb = L.prop === 'umbrella' && s.umbrella && key === 'loco';
    this.umbW = this.init ? damp(this.umbW, umb ? 1 : 0, 10, dt) : +!!umb;
    if (this.umbW > 0.01) blend(P, sample(C.umb, this.t, TMP), this.umbW, ARML);
    this.umb = umb;

    // additive life: flinch on hits, lean into acceleration, heads that turn
    if (this.flashT > 0 && !this.flashed) this.flinch = 1;
    this.flashed = this.flashT > 0;
    if (this.flinch > 0.01) { const f = this.flinch; rx(P, 'chest', -0.22 * f); rx(P, 'head', -0.25 * f); ry(P, 'chest2', 0.2 * f * (this.n % 2 ? 1 : -1)); this.flinch = damp(this.flinch, 0, 12, dt); }
    const acc = clamp(((Math.abs(s.speed || 0)) - this.sp) * 0.05, -0.15, 0.2);
    this.lean = damp(this.lean, key === 'loco' && ground ? acc : 0, 10, dt);
    rx(P, 'spine', this.lean + (s.lean || 0));
    this.lookA = damp(this.lookA, s.look || 0, 6, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    this.pitch = damp(this.pitch, s.pitch ?? pitch, 5, dt);

    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    if (!this.init) { copyPose(this.cur, P); this.fade = 1; this.init = true; }
    else {
      this.fade = Math.min(1, this.fade + dt / Math.max(this.fadeT, 1e-3));
      copyPose(this.cur, P);
      if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    }
    if (s.over) s.over(this, this.cur);
    this.solve(s);
  }

  solve(s) {
    const J = this.def.J, q = this.cur.q, wq = this.wq, wt = this.wt, leg = this.def.leg;
    const sc = (this.L.h || 1) * (s.scale || 1);
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const drop = s.anchor ?? 0.85, R = this.root;
    R[0] = cr * cy * sc; R[1] = -sr * sc; R[2] = cr * sy * sc; R[3] = s.x + sr * drop;
    R[4] = sr * cy * sc; R[5] = cr * sc; R[6] = sr * sy * sc; R[7] = s.y - cr * drop;
    R[8] = -sy * sc; R[9] = 0; R[10] = cy * sc; R[11] = s.z || 0;
    const cp = Math.cos(this.pitch / 2), spch = Math.sin(this.pitch / 2);
    for (let i = 0; i < NB; i++) {
      const o = i * 4, t = i * 3; let x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
      const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
      if (i === 0) {
        // whole-body pitch about the hips
        const nx = cp * x + spch * w, ny = cp * y - spch * z, nz = cp * z + spch * y, nw = cp * w - spch * x;
        wq[0] = nx; wq[1] = ny; wq[2] = nz; wq[3] = nw;
        wt[0] = this.cur.h[0] * leg; wt[1] = this.cur.h[1] * leg; wt[2] = this.cur.h[2] * leg + J[2];
      } else {
        const p = PAR[i], po = p * 4, pt = p * 3, ax = wq[po], ay = wq[po + 1], az = wq[po + 2], aw = wq[po + 3];
        wq[o] = aw * x + ax * w + ay * z - az * y; wq[o + 1] = aw * y - ax * z + ay * w + az * x; wq[o + 2] = aw * z + ax * y - ay * x + az * w; wq[o + 3] = aw * w - ax * x - ay * y - az * z;
        const vx = J[t] - J[pt], vy = J[t + 1] - J[pt + 1], vz = J[t + 2] - J[pt + 2];
        const tx = 2 * (ay * vz - az * vy), ty = 2 * (az * vx - ax * vz), tz = 2 * (ax * vy - ay * vx);
        wt[t] = wt[pt] + vx + aw * tx + (ay * tz - az * ty); wt[t + 1] = wt[pt + 1] + vy + aw * ty + (az * tx - ax * tz); wt[t + 2] = wt[pt + 2] + vz + aw * tz + (ax * ty - ay * tx);
      }
      x = wq[o]; y = wq[o + 1]; z = wq[o + 2]; w = wq[o + 3];
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w);
      const m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w);
      const m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y);
      const jx = J[t], jy = J[t + 1], jz = J[t + 2];
      const ex = wt[t] - (m0 * jx + m1 * jy + m2 * jz), ey = wt[t + 1] - (m3 * jx + m4 * jy + m5 * jz), ez = wt[t + 2] - (m6 * jx + m7 * jy + m8 * jz);
      const O = this.bones, b = i * 12;
      for (let r = 0; r < 12; r += 4) {
        const r0 = R[r], r1 = R[r + 1], r2 = R[r + 2];
        O[b + r] = r0 * m0 + r1 * m3 + r2 * m6; O[b + r + 1] = r0 * m1 + r1 * m4 + r2 * m7; O[b + r + 2] = r0 * m2 + r1 * m5 + r2 * m8; O[b + r + 3] = r0 * ex + r1 * ey + r2 * ez + R[r + 3];
      }
    }
  }
  // world position of a joint
  joint(name, out = [0, 0, 0]) {
    const t = B[name] * 3, R = this.root, x = this.wt[t], y = this.wt[t + 1], z = this.wt[t + 2];
    out[0] = R[0] * x + R[1] * y + R[2] * z + R[3]; out[1] = R[4] * x + R[5] * y + R[6] * z + R[7]; out[2] = R[8] * x + R[9] * y + R[10] * z + R[11]; return out;
  }
  // column-major matrix placing a prop at a joint. `off` is in the joint's bind frame.
  attach(name, off, local, out = new Float32Array(16)) {
    const i = B[name], b = i * 12, O = this.bones, J = this.def.J;
    const px = J[i * 3] + off[0], py = J[i * 3 + 1] + off[1], pz = J[i * 3 + 2] + off[2];
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 4 + r] = O[b + r * 4] * local[c] + O[b + r * 4 + 1] * local[3 + c] + O[b + r * 4 + 2] * local[6 + c];
    for (let r = 0; r < 3; r++) out[12 + r] = O[b + r * 4] * px + O[b + r * 4 + 1] * py + O[b + r * 4 + 2] * pz + O[b + r * 4 + 3];
    out[3] = out[7] = out[11] = 0; out[15] = 1; return out;
  }
  // matrix in the figure's own frame (no bone rotation)
  place(x, y, z, out = new Float32Array(16), tilt = 0) {
    const R = this.root, c = Math.cos(tilt), s = Math.sin(tilt);
    for (let r = 0; r < 3; r++) { const a = R[r * 4], b = R[r * 4 + 1], d = R[r * 4 + 2]; out[r] = a; out[4 + r] = b * c + d * s; out[8 + r] = d * c - b * s; out[12 + r] = a * x + b * y + d * z + R[r * 4 + 3]; }
    out[3] = out[7] = out[11] = 0; out[15] = 1; return out;
  }
  local(name) { const t = B[name] * 3; return [this.wt[t], this.wt[t + 1], this.wt[t + 2]]; }
}
export const pose = { rx, ry, rz, rot, blend, sample: (n, t, o) => sample(LIB.clips[n], t, o), newPose, get B() { return B; }, get UPPER() { return UPPER; } };
