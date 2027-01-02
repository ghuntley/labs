// Skinned, costumed people. Model space: +Y up, facing +Z, left is +X.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, turn } from '../../core/util.js';
import * as A from './assets.js';
import { bodyMat, modelMat } from './materials.js';

export const LIB = { clips: null, B: {}, par: [], bones: [] };
const NB = 26, NT = 32;
let UPPER, ARML, ARMR;

export async function loadLib() {
  if (LIB.clips) return LIB;
  const [pk, garb, arms] = await Promise.all([A.pack('anim.bin'), A.models('garb.bin'), A.models('arms.bin')]);
  LIB.bones = pk.meta.bones; LIB.par = pk.meta.par; LIB.clips = pk.meta.clips;
  LIB.bones.forEach((b, i) => { LIB.B[b] = i; });
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  UPPER = Float32Array.from(LIB.bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  ARML = Float32Array.from(LIB.bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
  ARMR = Float32Array.from(LIB.bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
  LIB.garb = garb; LIB.arms = arms;
  return LIB;
}

const pose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const copy = (d, s) => { d.q.set(s.q); d.h.set(s.h); return d; };
export function sample(name, t, out) {
  const c = LIB.clips[name] || LIB.clips.idle;
  const u = c.l ? (((t / c.d) % 1) + 1) % 1 : clamp(t / c.d, 0, 1);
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
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// post-multiply a local rotation
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const q = P.q, o = LIB.B[bone] * 4, s = Math.sin(ang / 2), bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2);
  const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
const T1 = pose(), T2 = pose();

const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// Worn cloth and paint never hold a pure hue: pull strong colours toward their own grey.
function worn(hex, k = 0.32) {
  const [r, g, b] = lin(hex), l = r * 0.3 + g * 0.59 + b * 0.11, mx = Math.max(r, g, b), s = mx > 0 ? (mx - Math.min(r, g, b)) / mx : 0, t = k * s * s;
  const cap = l > 0.3 ? 1 - (l - 0.3) * 0.8 : 1;
  return [r, g, b].map(c => (c + (l * 1.05 - c) * t) * cap);
}
const dye = (hex, a = 1, raw = false) => (hex == null ? [1, 1, 1, 0] : [...(raw ? lin(hex) : worn(hex)), a]);

// Parts of the body that stay visible under a full suit of armour.
const KEEP = { head: i => i === 4 || i === 5, none: () => false };
function bodyGeo(b, lod, noHair, keep) {
  const key = `g${lod}${noHair ? 'n' : ''}${keep || ''}`;
  if (b[key]) return b[key];
  const r = b.r, off = lod ? r[0] + r[1] : 0, n = r[lod * 2] + (noHair ? 0 : r[lod * 2 + 1]);
  const g = b.g0base || A.geometry({ ...b, index: b.index });
  b.g0base = g;
  const out = new THREE.BufferGeometry();
  for (const k in g.attributes) out.setAttribute(k, g.attributes[k]);
  let idx = b.index.subarray(off, off + n);
  if (keep) {
    const ok = v => { let m = 0; for (let k = 1; k < 4; k++) if (b.w[v * 4 + k] > b.w[v * 4 + m]) m = k; return KEEP[keep](b.j[v * 4 + m]); };
    const o = []; for (let i = 0; i < idx.length; i += 3) if (ok(idx[i]) && ok(idx[i + 1]) && ok(idx[i + 2])) o.push(idx[i], idx[i + 1], idx[i + 2]);
    idx = Uint16Array.from(o);
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return (b[key] = out);
}

// Grip frames: columns are where the prop's X, Y, Z axes point in the hand's bind frame.
const basis = (x, y, z, p) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...p);
const tilt = (a) => { const c = Math.cos(a), s = Math.sin(a); return basis([0, 1, 0], [-c, 0, -s], [-s, 0, c], [-0.085, -0.03, 0]); };
const GRIP = {
  gun: basis([0, -1, 0], [0, 0, 1], [-1, 0, 0], [-0.085, -0.03, 0]),
  blade: tilt(0.45),
  gunL: basis([0, 1, 0], [0, 0, 1], [1, 0, 0], [0.085, -0.03, 0]),
};
const GUNS = new Set(['bolter', 'pistol', 'rifle', 'heavy']);
const LONG = new Set(['rifle', 'heavy']);
const COVER = new Set(['hood', 'visorhelm', 'eldar', 'astartes', 'traitor', 'helmet', 'cap', 'mitre']);
const SUIT = { astartes: 'none', traitor: 'none', warplate: 'head', quixos: 'head', khanjar: 'head' };

export const loadLook = look => A.body(look.body);

export class Actor {
  constructor(look, b, q = {}) {
    this.look = look; this.b = b;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    const s = look.scale || 1; this.scale = s; this.inner.scale.set(s * (look.bulk || 1), s, s * (look.bulk || 1));
    this.J = new Float32Array(NT * 3); this.J.set(b.J);
    const hy = b.J[1], cy = b.J[10];
    this.J.set([0.12, hy, 0.08, -0.12, hy, 0.08, 0, hy, -0.12, 0, cy + 0.1, -0.15, 0, cy - 0.25, -0.2, 0, cy - 0.65, -0.25], NB * 3);
    this.leg = hy;
    this.bones = []; const inv = [];
    for (let i = 0; i < NT; i++) {
      const bn = new THREE.Bone(); this.bones.push(bn); this.inner.add(bn);
      inv.push(new THREE.Matrix4().makeTranslation(-this.J[i * 3], -this.J[i * 3 + 1], -this.J[i * 3 + 2]));
    }
    this.skel = new THREE.Skeleton(this.bones, inv);
    this.hit = { value: new THREE.Vector4() };
    this.mats = [];
    const garb = (look.garb || []).map(g => (Array.isArray(g) ? g : [g]));
    const noHair = look.bald || garb.some(([g]) => COVER.has(g));
    const d = look.dye || {};
    const dyes = [null, dye(d.coat), dye(d.legs ?? d.coat), dye(d.boots ?? (d.coat != null ? 0x15110e : null)), dye(d.gloves), dye(look.bald ? 0x8a6450 : d.hair, 1, true), dye(d.eyes, 1, true), dye(d.shirt ?? d.coat)];
    const bm = this.bm = bodyMat(b, { dyes, hit: this.hit, metal: look.metal, skin: look.skin, eyeGlow: look.eyeGlow, form: look.form, glow: look.glow });
    const keep = garb.map(([g]) => SUIT[g]).find(Boolean); this.chatK = look.chat ?? (keep ? 0.5 : 0.85);
    if (keep !== 'none') this.addSkin(bodyGeo(b, q.lod && !look.hero ? 1 : 0, noHair, keep), bm);
    for (const [g, tint, glow] of garb) {
      const m = LIB.garb[b.female ? g + '_f' : g] || LIB.garb[g]; if (!m) continue;
      this.addSkin(A.geo(m), modelMat({ tint: new THREE.Color().setRGB(...worn(tint ?? d.coat ?? 0x555555)), glow: glow ?? look.glow ?? 0xff4020, actor: true, worn: true, hit: this.hit, det: 1, double: true }));
      if (/cape|khanjar/.test(g)) this.hasCape = true;
    }
    this.held = {};
    if (look.weapon) this.hold('main', look.weapon);
    if (look.gun) this.hold('gun', look.gun);
    if (look.off) this.hold('off', look.off);
    this.cur = pose(); this.from = pose(); this.tgt = pose();
    this.t = Math.random() * 10; this.phase = Math.random(); this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false;
    this.sp = 0; this.move = 0; this.guard = 0; this.yaw = 0; this.flinch = 0; this.lean = 0; this.lookA = 0; this.aimW = 0; this.n = 0;
    this.sway = [0, 0, 0, 0, 0, 0]; this.alpha = 1; this.flashT = 0; this.armed = 0; this.chat = 0; this.jaw = 0;
    this.wq = this.bones.map(bn => bn.quaternion); this.tmpV = new THREE.Vector3();
  }
  addSkin(g, m) {
    const s = new THREE.SkinnedMesh(g, m); s.bind(this.skel, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = true; s.receiveShadow = false;
    this.inner.add(s); this.mats.push(m); return s;
  }
  hold(slot, name) {
    const m = LIB.arms[name]; if (!m) return;
    const mat = modelMat({ actor: true, hit: this.hit, glow: this.look.glow ?? 0x66bbff, det: 2 });
    const mesh = new THREE.Mesh(A.geo(m), mat); mesh.castShadow = true; mesh.matrixAutoUpdate = false;
    this.mats.push(mat);
    const left = slot === 'off' || name === 'staff';
    const h = { name, mesh, left, gun: GUNS.has(name), long: LONG.has(name), tip: new THREE.Vector3(...(m.marks.tip || [0, 0, 0.5])), base: new THREE.Vector3(...(m.marks.base || [0, 0, 0.1])) };
    if (name === 'staff' || h.long || name === 'tome') this.inner.add(mesh);
    else { mesh.matrix.copy(left ? GRIP.gunL : h.gun ? GRIP.gun : GRIP.blade); this.bones[LIB.B[left ? 'handL' : 'handR']].add(mesh); }
    this.held[slot] = h;
  }
  setAlpha(a) { this.alpha = a; for (const m of this.mats) m.u.uFx.value.x = a; this.root.visible = a > 0.01; }
  flash(c = 0xffffff, k = 1) { const col = new THREE.Color(c); this.hit.value.set(col.r, col.g, col.b, k); this.flashT = k; this.flinch = 1; }
  joint(name, out = new THREE.Vector3()) { return out.copy(this.bones[LIB.B[name]].position).applyMatrix4(this.inner.matrixWorld); }
  tip(slot = 'main', out = new THREE.Vector3(), which = 'tip') { const h = this.held[slot]; return h ? out.copy(h[which]).applyMatrix4(h.mesh.matrixWorld) : this.joint('handR', out); }

  loco(P, dt, s) {
    const L = this.look, F = this.b.female, C = LIB.clips, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.leg * this.scale);
    let a = C[F ? 'walkF' : 'walk'], an = F ? 'walkF' : 'walk', bn = F ? 'jogF' : 'jog', k = 0;
    const jog = C[bn], run = C[F ? 'runF' : 'run'], rn = F ? 'runF' : 'run';
    if (s.sneak) { an = bn = 'sneak'; }
    else if (L.gait) { an = bn = L.gait; }
    else if (v > run.v) { an = rn; bn = 'sprint'; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.7); }
    else if (v > jog.v) { an = bn; bn = rn; k = (v - jog.v) / (run.v - jog.v); }
    else k = clamp((v - a.v * 1.3) / (jog.v * 0.85 - a.v * 1.3), 0, 1);
    a = C[an]; const b = C[bn];
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 10) / lerp(a.v * a.d, b.v * b.d, k);
    const idle = s.sneak ? 'crouch' : L.idle || (F ? 'idleF' : 'idle');
    sample(idle, this.t, P);
    if (this.chat > 0.01 && !s.sneak) blend(P, sample('chat', this.t, T1), smooth(this.chat) * this.chatK);
    const g = s.combat ? (this.held.main ? (this.held.main.gun ? 'gun' : 'sword') : L.guard || 'guard') : null;
    this.guard = this.init ? damp(this.guard, g ? 1 : 0, 8, dt) : +!!g;
    if (g) this.gclip = g;
    if (this.guard > 0.01 && this.gclip) blend(P, sample(this.gclip, this.t, T1), this.guard);
    const mv = clamp((sp - 0.15) / 0.8, 0, 1);
    this.move = this.init ? damp(this.move, mv, 14, dt) : mv;
    if (this.move > 0.01) {
      sample(an, this.phase * a.d, T1);
      if (k > 0.01) blend(T1, sample(bn, this.phase * b.d, T2), k);
      blend(P, T1, this.move);
      if (this.held.main?.gun && this.guard > 0.1) blend(P, sample('gun', this.t, T1), 0.8 * this.move * this.guard, UPPER);
    }
    this.staffArm(P);
  }
  staffArm(P) { if (this.held.main?.name === 'staff' || (this.held.off?.name === 'staff' && this.guard > 0.5)) blend(P, sample('staff', this.t, T1), 1, ARML); }

  // s: { x, y, z, yaw, speed, st, stT, clip, wind, combat, talk, sneak, look, aim, rate }
  update(dt, s) {
    const L = this.look, C = LIB.clips, P = this.tgt;
    this.t += dt;
    this.yaw = this.init && !s.snap ? turn(this.yaw, s.yaw, s.turn || 14, dt) : s.yaw;
    const st = s.st || 'move', T = s.stT || 0;
    const entered = st !== this.lastSt || T < (this.lastT ?? 0) - 1e-4 || s.clip !== this.lastClip;
    if (entered) this.n++;
    this.lastSt = st; this.lastT = T; this.lastClip = s.clip;
    let key = st + this.n, fade = 0.12;
    this.chat = this.init && !s.snap ? clamp(this.chat + (s.talk ? dt * 2.5 : -dt * 1.8), 0, 1) : +!!s.talk;
    // the mouth follows the voice, or mimes when the line is silent
    let open = 0;
    if (s.talk && L.form !== 'gild') open = s.voice ?? Math.max(0, Math.sin(this.t * 13) * 0.6 + Math.sin(this.t * 7.3) * 0.5 + Math.sin(this.t * 1.7) * 0.4);
    this.jaw = damp(this.jaw, clamp(open, 0, 1), open > this.jaw ? 28 : 16, dt);
    this.bm.u.uJaw.value.x = this.jaw * (this.b.female ? 0.075 : 0.095);
    const moves = L.moves || (this.held.main && !this.held.main.gun ? ['cut1', 'cut2', 'cut3'] : ['jab', 'cross', 'hook']);
    const clipFor = () => s.clip || moves[(s.act ?? this.n) % moves.length];
    switch (st) {
      case 'strike': {
        const n = clipFor(), c = C[n], h = c.h ?? c.d * 0.4, lead = s.lead ?? 0.08, t0 = Math.max(0, h - 0.2);
        sample(n, T < lead ? lerp(t0, h, T / lead) : h + (T - lead) * 1.3, P); fade = 0.05;
        this.after = { n, t: h + Math.max(0, T - lead) * 1.3, left: 0.25 }; break;
      }
      case 'wind': {
        const n = s.clip || (this.wclip && !entered ? this.wclip : (this.wclip = clipFor()));
        const p = clamp(T / (s.wind || 0.6), 0, 1); fade = 0.12;
        if (n === 'aim') sample('aim', 0, P);
        else if (n === 'castHold') { sample('castHold', this.t, P); const e = smooth(p * 1.5); rz(P, 'uaR', -0.8 * e); rx(P, 'chest', -0.15 * e); }
        else { const c = C[n], h = c.h ?? 0.3, hold = Math.max(0.02, h - 0.16); sample(n, p < 0.85 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.85) / 0.15), P); }
        break;
      }
      case 'act': {
        const n = s.clip || this.wclip || moves[0]; fade = 0.04;
        if (n === 'aim') sample('shoot', T % 0.3, P);
        else if (n === 'castHold') sample('cast', T, P);
        else { const c = C[n]; sample(n, (c.h ?? 0.3) + T * 1.1, P); }
        break;
      }
      case 'dodge': {
        // a low, driving sidestep: too brief for a full roll
        const u = clamp(T / 0.3, 0, 1), e = Math.sin(Math.min(1, u * 1.15) * Math.PI);
        sample('dash', 0.05 + u * 0.4, P); blend(P, sample(this.gclip && this.guard > 0.5 ? this.gclip : 'idle', this.t, T1), 0.3 + 0.2 * u);
        rx(P, 'spine', 0.18 * e); rx(P, 'chest', 0.12 * e); rx(P, 'head', -0.2 * e);
        this.staffArm(P); this.sp = damp(this.sp, 8 * (1 - u * 0.6), 20, dt); fade = 0.05; break;
      }
      case 'hurt': sample(this.n % 2 ? 'hit' : 'hit2', T * 1.2, P); fade = 0.04; break;
      case 'cast': sample('cast', 0.03 + T, P); fade = 0.05; break;
      case 'channel': sample('castHold', this.t, P); rz(P, 'uaR', -0.9); ry(P, 'uaR', 0.9); rx(P, 'chest', -0.12); rx(P, 'head', -0.2); key = 'channel'; fade = 0.15; break;
      case 'shoot': this.loco(P, dt, s); blend(P, sample('shoot', T, T1), 1, UPPER); key = 'loco'; break;
      case 'block': sample('block', 0.1 + T, P); fade = 0.05; break;
      case 'stun':
        if (s.down) { if (s.left < 0.8) sample('getup', 0.3 + (0.8 - s.left) * 1.5, P); else sample('knock', 0.05 + T * 1.2, P); }
        else { sample('stun', this.t * 1.4, P); rx(P, 'spine', 0.25); rx(P, 'chest', 0.2); rx(P, 'head', 0.3); rz(P, 'chest', Math.sin(this.t * 4) * 0.1); }
        key = 'stun' + (s.down ? 'd' : ''); break;
      case 'dead': sample(s.slow ? 'die' : 'knock', s.slow ? 0.2 + T * 1.3 : 0.05 + T * 1.15, P); key = 'dead'; fade = 0.06; break;
      case 'use': sample(s.low ? 'kneel' : 'use', s.low ? this.t : 0.2 + T * 1.4, P); key = 'use'; fade = 0.15; break;
      case 'kneel': sample('kneel', this.t, P); key = 'kneel'; fade = 0.3; break;
      case 'clip': sample(s.clip, s.clipT ?? this.t, P); key = 'clip' + s.clip; fade = s.fade ?? 0.2; break;
      default:
        key = 'loco'; fade = 0.18;
        if (L.float) { sample('idle', this.t * 0.5, P); this.hover(P, s); }
        else this.loco(P, dt, s);
        if (this.after && this.after.left > 0) {
          this.after.left -= dt; this.after.t += dt * 1.3;
          blend(P, sample(this.after.n, this.after.t, T1), smooth(this.after.left / 0.25) * (1 - this.move * 0.7));
          fade = 0.05;
        }
    }
    if (L.float && key !== 'loco' && st !== 'dead') this.hover(P, s, true);
    if (key !== 'loco' && st !== 'strike') this.after = null;

    if (this.flinch > 0.01) { const f = this.flinch; rx(P, 'chest', -0.2 * f); rx(P, 'head', -0.22 * f); this.flinch = damp(f, 0, 12, dt); }
    if (this.flashT > 0) { this.flashT = Math.max(0, this.flashT - dt * 7); this.hit.value.w = Math.max(this.flashT, 0); }
    if (this.aura && this.flashT <= 0) this.hit.value.set(this.aura[0], this.aura[1], this.aura[2], -this.aura[3]);
    const acc = clamp(((s.speed || 0) - this.sp) * 0.05, -0.12, 0.15);
    this.lean = damp(this.lean, key === 'loco' ? acc + (L.hunch || 0) : 0, 8, dt);
    rx(P, 'spine', this.lean);
    if (L.hunch) rx(P, 'head', -L.hunch * 0.8);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 6, dt);
    if (Math.abs(this.lookA) > 0.01 && key === 'loco') { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    if (this.chat > 0.01 && key === 'loco') { const c = this.chat; rx(P, 'head', (Math.sin(this.t * 3.1) * 0.03 + this.jaw * 0.04 - 0.02) * c); rz(P, 'head', Math.sin(this.t * 1.3) * 0.04 * c); }
    if (this.held.main && !this.held.main.gun && this.held.main.name !== 'staff') { // keep the fist closed
      const g = (C.sword.o) * NB * 4; for (const b of ['fingR', 'fing2R']) for (let k = 0; k < 4; k++) P.q[LIB.B[b] * 4 + k] = LIB.q[g + LIB.B[b] * 4 + k];
    }

    if (key !== this.state) { if (this.init) { copy(this.from, this.cur); this.fade = 0; this.fadeT = fade; } this.state = key; }
    if (!this.init || s.snap) { copy(this.cur, P); this.fade = 1; }
    else { this.fade = Math.min(1, this.fade + dt / this.fadeT); copy(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }

    this.root.position.set(s.x, (s.y || 0) + (L.float && st !== 'dead' ? L.float + Math.sin(this.t * 1.6) * 0.08 : 0), s.z);
    this.root.rotation.y = this.yaw;
    this.solve(dt, s);
    this.placeHeld(s, st);
    this.root.updateMatrixWorld(true);
    this.init = true;
  }

  hover(P, s, legsOnly) {
    const w = Math.sin(this.t * 1.3) * 0.06;
    rx(P, 'thL', 0.15 + w); rx(P, 'shL', 0.35); rx(P, 'thR', -0.05 - w); rx(P, 'shR', 0.15); rx(P, 'ftL', 0.6); rx(P, 'ftR', 0.6);
    if (!legsOnly) {
      if (this.chat > 0.01) blend(P, sample('chat', this.t * 0.7, T1), smooth(this.chat) * 0.6, UPPER);
      const k = 1 - this.chat * 0.6; rz(P, 'uaL', (0.3 + w) * k); rz(P, 'uaR', (-0.3 - w) * k); rx(P, 'spine', clamp((s.speed || 0) * 0.05, 0, 0.3));
    }
  }

  solve(dt, s) {
    const J = this.J, q = this.cur.q, B = this.bones, par = LIB.par, v = this.tmpV;
    for (let i = 0; i < NB; i++) {
      const b = B[i], o = i * 4;
      b.quaternion.set(q[o], q[o + 1], q[o + 2], q[o + 3]).normalize();
      if (i === 0) b.position.set(this.cur.h[0] * this.leg, this.cur.h[1] * this.leg, this.cur.h[2] * this.leg + J[2]);
      else {
        const p = B[par[i]], pi = par[i] * 3, t = i * 3;
        v.set(J[t] - J[pi], J[t + 1] - J[pi + 1], J[t + 2] - J[pi + 2]).applyQuaternion(p.quaternion);
        b.position.addVectors(p.position, v); b.quaternion.premultiply(p.quaternion);
      }
    }
    // secondary motion for coat tails and capes
    const sw = this.sway, sp = clamp(this.sp / 6, 0, 1.3), k = this.init ? 1 : 0;
    const tgt = [sp * 0.5, sp * 0.55, sp * 0.75, sp * 0.35, sp * 0.6, sp * 0.8];
    for (let i = 0; i < 6; i++) sw[i] = k ? damp(sw[i], tgt[i] + Math.sin(this.t * (5 + i) + i) * 0.05 * (0.3 + sp), 9 - i, dt) : tgt[i];
    const hips = B[0], chest = B[3];
    const place = (i, parent, pi, ang, mixQ) => {
      const b = B[i], t = i * 3, o = pi * 3;
      v.set(J[t] - J[o], J[t + 1] - J[o + 1], J[t + 2] - J[o + 2]).applyQuaternion(parent.quaternion);
      b.position.addVectors(parent.position, v);
      b.quaternion.copy(mixQ || parent.quaternion).multiply(QX.setFromAxisAngle(AX, ang));
    };
    // legs push the tails; when lying down follow the hips fully
    const upright = clamp(v.set(0, 1, 0).applyQuaternion(hips.quaternion).y, 0, 1);
    QH.copy(hips.quaternion).slerp(QI.identity().slerp(hips.quaternion, 0.5), upright);
    place(26, hips, 0, sw[0] * 0.6, QH); place(27, hips, 0, sw[1] * 0.6, QH); place(28, hips, 0, sw[2], QH);
    QC.copy(chest.quaternion).slerp(QI.identity(), 0.5 * upright);
    place(29, chest, 3, sw[3] * upright + 0.05, QC); place(30, B[29], 29, (sw[4] - sw[3]) * upright); place(31, B[30], 30, (sw[5] - sw[4]) * upright);
  }

  placeHeld(s, st) {
    const main = this.held.main, gun = this.held.gun;
    const shooting = st === 'shoot' || ((st === 'wind' || st === 'act') && (s.clip || this.wclip) === 'aim');
    const show = s.armed ?? (s.combat || st === 'strike' || st === 'wind' || st === 'act' || st === 'block' || shooting);
    if (main) main.mesh.visible = !!(show || main.always || this.look.carry) && !(gun && shooting) && st !== 'dead';
    if (gun) gun.mesh.visible = shooting;
    for (const h of Object.values(this.held)) {
      if (h === this.held.off) h.mesh.visible = st !== 'dead' && (h.name === 'staff' || !!show || !!this.look.carry);
      if (h.mesh.parent !== this.inner) continue;
      const hand = this.bones[LIB.B[h.left ? 'handL' : 'handR']].position;
      if (h.name === 'staff') {
        const casting = st === 'cast' || st === 'channel';
        const inHand = h === main || casting || this.guard > 0.5;
        if (inHand) M4.makeRotationX(-Math.PI / 2 + (casting ? 0.6 : 0.06 + this.sp * 0.03)).setPosition(hand.x + 0.03, hand.y + 0.05, hand.z + 0.03);
        else { const c = this.bones[3]; M4.compose(this.tmpV.set(0, -0.42, -0.22).applyQuaternion(c.quaternion).add(c.position), QS.setFromEuler(E.set(-Math.PI / 2, 0, 0.42, 'ZXY')).premultiply(c.quaternion), ONE); }
      } else if (h.long) {
        const up = shooting || st === 'wind' || (this.guard > 0.5);
        M4.makeRotationFromEuler(E.set(up ? 0 : 0.6, up ? 0.12 : 0.5, 0, 'YXZ')).setPosition(hand.x, hand.y, hand.z);
      } else M4.makeRotationX(-1.1).setPosition(hand.x, hand.y + 0.05, hand.z + 0.1);
      h.mesh.matrix.copy(M4);
    }
  }

  dispose() { this.root.removeFromParent(); for (const m of this.mats) m.dispose(); this.skel.dispose(); }
}
const QS = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), AX = new THREE.Vector3(1, 0, 0), QX = new THREE.Quaternion(), QH = new THREE.Quaternion(), QC = new THREE.Quaternion(), QI = new THREE.Quaternion(), M4 = new THREE.Matrix4(), E = new THREE.Euler();
