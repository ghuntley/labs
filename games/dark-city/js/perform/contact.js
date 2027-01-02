// Where a body meets the world: seats, tables, rails, walls, wheels, instruments and other people.
// `s.touch` says what to meet (see README.md). Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, damp, smooth, approach } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { onSkin } from './pair.js';
import { handFrame } from './limbs.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a3 = V(), b3 = V(), c3 = V(), d3 = V(), n3 = V(), p3 = V(), e3v = V(), w3 = V(), q1 = Q(), q2 = Q();
const UP = new THREE.Vector3(0, 1, 0), qh = Q(), s3 = V();
const SKIN = { shoulder: s => ['upperArm' + s, 'chest'], arm: s => 'upperArm' + s, elbow: s => 'foreArm' + s, chest: () => 'chest', back: () => ['chest', 'belly'], cheek: () => 'head', head: () => 'head', neck: () => 'neck', waist: () => ['belly', 'pelvis'], knee: s => 'shin' + s, hip: () => 'pelvis' };

// Finger shapes for touching: [thumb, index, others, spread]
export const TOUCH_HANDS = { flat: [0.1, 0.08, 0.12, 0.15], rest: [0.2, 0.22, 0.3, 0.1], grip: [0.6, 0.7, 0.75, 0], fist: [0.9, 1, 1, 0], point: [0.7, 0.02, 1, 0],
  pinch: [0.6, 0.55, 0.6, 0], keys: [0.2, 0.3, 0.35, 0.5], open: [0.1, 0.08, 0.12, 0.3], hold: [0.4, 0.45, 0.5, 0.1] };

const PRESETS = {
  off: { auto: false }, none: { auto: false },
  seat: { seat: 'auto' }, table: { hands: { on: 'table' } }, desk: { hands: { on: 'table' } }, counter: { hands: { on: 'table' } },
  rail: { hands: { on: 'rail' } }, keys: { hands: { on: 'table', grip: 'keys', play: 'keys' } },
  wheel: { hands: { on: 'wheel' } }, glass: { R: { on: 'glass' } },
};

// Brings any accepted form of `s.touch` to one shape.
export function readTouch(t) {
  if (t == null) return null;
  if (t === false) return PRESETS.off;
  if (typeof t === 'string') return PRESETS[t] || { R: { at: t } };
  if (Array.isArray(t)) return typeof t[0] === 'number' ? { R: { at: t } } : Object.assign({}, ...t.map(readTouch));
  if (typeof t !== 'object') return null;
  return t;
}
const hand = h => (h == null || h === false ? null : Array.isArray(h) || h.isVector3 || h.isObject3D || typeof h === 'function' ? { at: h }
  : typeof h === 'string' ? (SURF.has(h) ? { on: h } : h.includes(':') ? { who: h.split(':')[0], part: h.split(':')[1] } : { at: h }) : h);
const SURF = new Set(['table', 'rail', 'wall', 'glass', 'wheel', 'auto', 'lap', 'ground']);

// Places on another body: [bone, x, y, z] in metres in that body's frame, for its left side.
const PARTS = { shoulder: ['upperArm', 0.0, 0.07, 0], arm: ['foreArm', 0.03, 0.12, 0], elbow: ['foreArm', 0.04, 0, 0], hand: ['hand', 0, 0, 0], wrist: ['hand', 0, 0.06, -0.04],
  chest: ['upperChest', 0, 0.02, 0.14], back: ['upperChest', 0, 0, -0.14], cheek: ['head', 0.075, -0.04, 0.0], head: ['head', 0, 0.12, -0.06], brow: ['brow', 0, 0, 0.02],
  neck: ['neck', 0.06, 0.03, 0], waist: ['spine', 0.16, 0, 0], knee: ['shin', 0, 0.06, 0.03], hip: ['hips', 0.17, 0, 0] };

export class Contact {
  // ---------------------------------------------------------------- frames
  // World point -> body space, and back.
  toBody(p, out) { if (Array.isArray(p)) out.set(p[0], p[1], p[2]); else out.copy(p); return out.applyMatrix4(this._inv).divideScalar(this.scale); }
  toWorld(p, out) { return out.copy(p).multiplyScalar(this.scale).applyMatrix4(this.root.matrixWorld); }
  dirBody(x, y, z, out) { return out.set(x, y, z).transformDirection(this._inv); }
  dirWorld(v, out) { return out.copy(v).transformDirection(this.root.matrixWorld); }

  // The surfaces around this body, gathered again when it has moved.
  surfacesNear(force) {
    const W = this.world; if (!W) return null;
    const p = w3.setFromMatrixPosition(this.root.matrixWorld), K = this.fit;
    if (force || !K.patch || K.at.distanceToSquared(p) > 0.09 || K.age > T.rescanSec) {
      K.patch = W.patch(p.x, p.y + 0.9, p.z, 1.3, 1.5, 1.3); K.at.copy(p); K.age = 0; K.gen++;
    }
    return K.patch;
  }
  // A ray given in body space. Fills `out` (body space) and `nrm`; returns the distance in body units or -1.
  probe(o, d, max, out, nrm, patch = this.fit.patch) {
    if (!patch) return -1;
    const O = this.toWorld(o, this._ro ||= V()), D = this.dirWorld(d, this._rd ||= V());
    const h = patch.ray(O.x, O.y, O.z, D.x, D.y, D.z, max * this.scale);
    if (!h) return -1;
    if (out) this.toBody(O.set(h.x, h.y, h.z), out);
    if (nrm) this.dirBody(h.nx, h.ny, h.nz, nrm);
    return h.t / this.scale;
  }
  // Height of the surface under a body-space point, searching from `top` down to `bottom`.
  floorUnder(x, z, top, bottom, patch) {
    const o = (this._uo ||= V()).set(x, top, z), d = (this._ud ||= V()).set(0, -1, 0), r = this._ur ||= V();
    return this.probe(o, d, top - bottom, r, null, patch) < 0 ? null : r.y;
  }

  // ---------------------------------------------------------------- per frame, before the limbs are placed
  // Moves the pelvis to meet the seat.
  seatFit(dt, s, fresh) {
    const K = this.fit ||= { spec: undefined, t: null, w: 0, patch: null, at: V(), age: 0, gen: 0, seat: 0, seatTo: 0, shift: V(), shiftTo: V(), lean: 0, leanTo: 0, hands: [null, null], hw: [0, 0], hp: [V(), V()], hn: [V(), V()], hf: [V(), V()], hg: [null, null], key: '', memo: {} };
    (this._inv ||= new THREE.Matrix4()).copy(this.root.matrixWorld).invert();
    K.age += dt;
    if (s.touch !== K.spec) { K.spec = s.touch; const t = readTouch(s.touch); if (t) K.t = t; K.on = !!t; K.key = ''; if (fresh && !t) K.t = null; }
    const dur = K.t?.blend ?? T.touchSec;
    K.w = fresh ? (K.on ? 1 : 0) : approach(K.w, K.on ? 1 : 0, dt / Math.max(0.01, dur));
    if (!K.on && K.w <= 0) K.t = null;
    const t = K.t, u = 1 / this.scale, w = smooth(K.w);
    let seat = 0; K.shiftTo.set(0, 0, 0);
    if (t) {
      const st = t.seat;
      if (typeof st === 'number') seat = st - T.seatM;
      else if (st && typeof st === 'object') { if (st.h != null) seat = st.h - T.seatM; if (st.y != null) seat = st.y - this.root.matrixWorld.elements[13] - T.seatM; if (st.fwd) K.shiftTo.z += st.fwd; if (st.side) K.shiftTo.x += st.side; }
      else if (st === 'auto' || st === true) { const h = this.findSeat(); if (h != null) seat = h - T.seatM; }
      if (t.shift) { K.shiftTo.x += t.shift[0] || 0; K.shiftTo.y += t.shift[1] || 0; K.shiftTo.z += t.shift[2] || 0; }
      seat *= this.seatK;
    }
    K.seatTo = seat * w; K.shiftTo.multiplyScalar(w);
    const k = fresh ? 1 : 1 - Math.exp(-T.fitPerSec * dt);
    K.seat += (K.seatTo - K.seat) * k; K.shift.lerp(K.shiftTo, k);
    const h = this.bones[0].position; h.x += K.shift.x * u; h.y += (K.seat + K.shift.y) * u; h.z += K.shift.z * u;
  }
  // Height in metres of the seat under the hips, or null.
  findSeat() {
    const K = this.fit; this.surfacesNear();
    if (K.memo.seatGen === K.gen && K.memo.seatYaw === this.root.rotation.y) return K.memo.seat;
    K.memo.seatGen = K.gen; K.memo.seatYaw = this.root.rotation.y;
    const u = 1 / this.scale, hs = [];
    for (const [x, z] of [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) { const y = this.floorUnder(x * u, z * u, 0.95 * u, 0.12 * u); if (y != null) hs.push(y * this.scale); }
    hs.sort((a, b) => a - b);
    return (K.memo.seat = hs.length >= 2 ? hs[hs.length >> 1] : null);
  }

  // ---------------------------------------------------------------- per frame, once the body is posed
  touchFit(dt, s, fresh) {
    const K = this.fit; if (!K) return;
    const t = K.t, w = smooth(K.w), u = 1 / this.scale, B = this.B;
    this.handShape = null;
    if (!t || w <= 0) { K.lean = 0; K.hw[0] = K.hw[1] = 0; return; }
    const free = this.acting && this.acting.mask !== 'head' && !this.acting.add ? 1 - this.acting.w : 1;

    // feet stay on the floor when the seat moves the hips
    if (Math.abs(K.seat) > 0.005 && t.feet !== false) for (const sd of 'LR') this.keepFoot(sd, -K.seat * u);

    // hands
    const both = hand(t.hands);
    let reach = 0;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', spec = hand(t[sd] ?? t[i ? 'right' : 'left']) || (t[sd] === false ? null : both);
      const ok = spec && this.handGoal(spec, sd, i, K.hp[i], K.hn[i], K.hf[i], both === spec);
      K.hw[i] = fresh ? (ok ? 1 : 0) : approach(K.hw[i], ok ? 1 : 0, dt / Math.max(0.01, t.blend ?? T.touchSec));
      if (ok) { K.hands[i] = spec; K.hg[i] = spec.grip || (spec.on === 'rail' || spec.on === 'wheel' ? 'grip' : spec.who ? 'hold' : spec.on ? 'rest' : 'hold'); }
      if (K.hw[i] > 0) {
        this.chain(B['upperArm' + sd], q1, a3);
        const arm = (this.bones[B['foreArm' + sd]].position.length() + this.bones[B['hand' + sd]].position.length()) * 0.92;
        reach = Math.max(reach, (a3.distanceTo(K.hp[i]) - arm) * K.hw[i]);
      }
    }
    // lean in when the target is beyond the arm
    const want = t.lean != null ? +t.lean : clamp(reach * this.scale * 2.2, 0, T.reachLeanRad);
    K.lean = fresh ? want : damp(K.lean, want, 8, dt);
    const ln = K.lean * w;
    if (Math.abs(ln) > 1e-3) { this.rot(B.spine, ln * 0.5, 0, 0); this.rot(B.chest, ln * 0.35, 0, 0); this.rot(B.upperChest, ln * 0.15, 0, 0); this.rot(B.neck, -ln * 0.5, 0, 0); }
    if (t.side) this.rot(B.spine, 0, 0, -t.side * w);

    for (let i = 0; i < 2; i++) {
      const spec = K.hands[i], k = smooth(K.hw[i]) * w * (spec?.w ?? 1) * (spec?.keep ? 1 : free); if (k < 0.01 || !spec) continue;
      const sd = i ? 'R' : 'L', sg = i ? -1 : 1;
      p3.copy(K.hp[i]);
      if (spec.play || spec.move) this.playOn(spec, sd, p3, K.hn[i], K.hf[i]);
      const el = spec.elbow ? e3v.set(spec.elbow[0] * sg, spec.elbow[1], spec.elbow[2]) : e3v.set(sg * 0.6, -1, -0.3);
      const turned = K.hn[i].lengthSq() > 0.5;
      if (turned) this.armTo(sd, p3, k, handFrame(sd, K.hf[i], K.hn[i], qh), el); else this.reachTo(sd, p3, k, null, null, spec.elbow ? el : null);
      (this.handShape ||= [null, null])[i] = k > 0.4 ? TOUCH_HANDS[K.hg[i]] || null : null;
    }
    if (t.feet && typeof t.feet === 'object') for (const sd of 'LR') {
      const f = t.feet[sd]; if (!f) continue;
      if (!this.goalPoint(f, c3)) continue;
      const fb = B['foot' + sd]; this.chain(fb, q2, a3); c3.y += this.rest[fb].y; a3.lerp(c3, w);
      this.legTo(sd, a3, q2);
    }
  }

  // Small motions of a hand at work on what it touches.
  playOn(spec, sd, p, n, f) {
    const t = this.time, u = 1 / this.scale, ph = sd === 'L' ? 0 : 1.7, kind = spec.play || spec.move, amp = (spec.amp ?? 1) * u;
    const side = d3.crossVectors(f, n).normalize();
    if (kind === 'keys') { p.addScaledVector(side, Math.sin(t * 0.9 + ph) * 0.07 * amp); p.addScaledVector(n, -Math.max(0, Math.sin(t * 11 + ph * 3)) * 0.012 * amp); }
    else if (kind === 'strum') p.addScaledVector(side, Math.sin(t * 14) * 0.035 * amp);
    else if (kind === 'fret' || kind === 'slide') p.addScaledVector(spec.along ? b3.set(...spec.along) : side, Math.sin(t * 1.3 + ph) * 0.06 * amp);
    else if (kind === 'pluck') p.addScaledVector(n, Math.sin(t * 9) * 0.015 * amp).addScaledVector(side, Math.sin(t * 4.5) * 0.012 * amp);
    else if (kind === 'tap' || kind === 'drum') p.addScaledVector(n, -Math.abs(Math.sin(t * (kind === 'drum' ? 7 : 5) + ph)) * (kind === 'drum' ? 0.09 : 0.025) * amp);
    else if (kind === 'wipe') p.addScaledVector(side, Math.sin(t * 3 + ph) * 0.08 * amp).addScaledVector(f, Math.cos(t * 3 + ph) * 0.05 * amp);
    else if (kind === 'work') p.addScaledVector(side, Math.sin(t * 2.1 + ph) * 0.04 * amp).addScaledVector(n, -Math.max(0, Math.sin(t * 3.3 + ph)) * 0.03 * amp);
    else if (kind === 'type') p.addScaledVector(n, -Math.max(0, Math.sin(t * 17 + ph * 2)) * 0.012 * amp).addScaledVector(side, Math.sin(t * 5 + ph) * 0.02 * amp);
  }

  // Resolves a point given in any accepted way into body space.
  goalPoint(at, out, spec) {
    if (at == null) return false;
    if (typeof at === 'function') at = at(this, this.state);
    if (at == null) return false;
    if (at.isObject3D) { at.getWorldPosition(out); this.toBody(out, out); }
    else if (at.isVector3 || Array.isArray(at)) {
      if (spec?.local) out.set(at[0], at[1], at[2]).divideScalar(this.scale);
      else if (at.length === 2) { const g = this.state.game; this.toBody(g?.pos ? g.pos(at) : [at[0], 0, at[1]], out); }
      else this.toBody(at, out);
    } else if (typeof at === 'string') {
      const o = this.partnerFig(at);
      if (o) return this.onPart(o, spec?.part || 'shoulder', spec, out);
      const g = this.state.game, th = this.stage?.things?.get(at)?.g;
      if (th && spec?.anchor) { let hit = null; th.traverse(m => { if (!hit && m.userData.anchors?.[spec.anchor]) hit = m; }); if (hit) { const q = hit.userData.anchors[spec.anchor]; this.toBody(hit.localToWorld(out.set(q[0], q[1], q[2])), out); return true; } }
      if (!g?.aim) return false;
      try { this.toBody(g.aim(at), out); } catch { return false; }
    } else return false;
    return Number.isFinite(out.x);
  }
  partnerFig(id) {
    if (id?.bones) return id;
    const st = this.stage, g = this.state.game; if (!st || !g) return null;
    const key = id === 'me' ? g.me?.id : id?.id || id;
    return st.figs.get(key)?.fig || null;
  }
  // A place on another figure, on the side nearer this one unless named.
  onPart(o, part, spec, out) {
    let side = spec?.side, name = part;
    const m = /^(.*?)(L|R)$/.exec(part); if (m && PARTS[m[1]]) { name = m[1]; side = m[2]; }
    const P = PARTS[name];
    if (!P) { o.bone(part, out); return !!this.toBody(out, out); }
    const paired = /^(upperArm|foreArm|hand|shin)$/.test(P[0]);
    if (!side) { this.toWorld(a3.set(0, 0, 0), b3); o.root.worldToLocal(b3); side = b3.x >= 0 ? 'L' : 'R'; }
    const sg = side === 'L' ? 1 : -1, k = o.height / 1.8;
    this.onOther(o, paired ? P[0] + side : P[0], P[1] * sg * k, P[2] * k, P[3] * k, out);
    // settle onto the other's clothes
    this.skinN = null;
    if (SKIN[name] && onSkin(o, this.toWorld(out, s3), SKIN[name](side), 0.012, s3, n3)) { this.toBody(s3, out); this.skinN = this.dirBody(n3.x, n3.y, n3.z, this._skinN ||= V()).negate(); }
    return true;
  }

  // Where hand `sd` should go. Fills p, n (the way the palm faces) and f (the way the fingers run).
  handGoal(spec, sd, i, p, n, f, shared) {
    const sg = sd === 'L' ? 1 : -1, u = 1 / this.scale, B = this.B;
    n.set(0, 0, 0); f.set(0, 0, 1); this.skinN = null;
    this.chain(B['upperArm' + sd], q1, a3); const sh = (this._sh ||= V()).copy(a3);
    if (spec.who) { const o = this.partnerFig(spec.who); if (!o || !this.onPart(o, spec.part || 'shoulder', spec, p)) return false; if (this.skinN) n.copy(this.skinN); }
    else if (spec.wheel) {
      const W = spec.wheel; if (!this.goalPoint(W.at, c3, spec)) return false;
      const r = (W.r ?? 0.19) * u, tilt = W.tilt ?? 0.5, th = (spec.clock ?? 0.35) + Math.sin(this.time * 0.7) * (W.turn ?? 0.08) * sg;
      const h = Math.sin(th) * r; p.set(c3.x + sg * Math.cos(th) * r, c3.y + h * Math.cos(tilt), c3.z + h * Math.sin(tilt));
      n.set(-sg, -0.1, 0.35).normalize(); f.set(-sg * 0.25, 0.45, 1).normalize();
    } else if (spec.on) {
      if (!this.onSurface(spec, sd, i, sh, p, n, f)) return false;
    } else {
      if (!this.goalPoint(spec.at, p, spec)) return false;
      if (this.skinN) n.copy(this.skinN);
      else if (shared) p.x += sg * (spec.spread ?? 0.15) * u;
    }
    if (spec.off) p.add(b3.set(spec.off[0] * (shared || spec.mirror ? sg : 1), spec.off[1], spec.off[2]).multiplyScalar(u));
    if (spec.palm) { n.set(spec.palm[0] * (spec.mirror ? sg : 1), spec.palm[1], spec.palm[2]); if (spec.world) this.dirBody(n.x, n.y, n.z, n); n.normalize(); }
    if (spec.fwd) { f.set(spec.fwd[0] * (spec.mirror ? sg : 1), spec.fwd[1], spec.fwd[2]); if (spec.world) this.dirBody(f.x, f.y, f.z, f); f.normalize(); }
    else if (n.lengthSq() > 0.5 && !spec.on && !spec.wheel) { f.subVectors(p, sh).normalize(); f.addScaledVector(n, -f.dot(n)).normalize(); }
    if (spec.snap && this.surfacesNear()) { // settle onto whatever is really there
      b3.subVectors(p, sh).normalize(); c3.copy(p).addScaledVector(b3, -0.3 * u);
      if (this.probe(c3, b3, 0.6 * u, d3, n3) >= 0) { p.copy(d3).addScaledVector(n3, 0.01 * u); n.copy(n3).negate(); f.copy(b3).addScaledVector(n, -b3.dot(n)); if (f.lengthSq() < 0.01) f.copy(UP); f.normalize(); }
    }
    return true;
  }

  // Finds the surface a hand is meant for. Remembered while the body stays put.
  onSurface(spec, sd, i, sh, p, n, f) {
    const K = this.fit, u = 1 / this.scale, sg = sd === 'L' ? 1 : -1, on = spec.on;
    if (on === 'lap') { this.chain(this.B['thigh' + sd], q1, a3); this.chain(this.B['shin' + sd], q1, b3); p.lerpVectors(a3, b3, 0.6); p.y += 0.09 * u; n.set(0, -1, 0); f.set(-sg * 0.2, 0, 1).normalize(); return true; }
    const upright = on === 'wall' || on === 'glass';
    if (spec.h != null && !upright) { // a stated height needs no search
      p.set(sg * (spec.spread ?? 0.2) * u, spec.h * u, (spec.fwdM ?? spec.d ?? 0.4) * u); n.set(0, -1, 0); f.set(-sg * 0.25, 0, 1).normalize(); return true;
    }
    if (upright && spec.d != null) { p.set(sg * (spec.spread ?? 0.2) * u, (spec.h ?? sh.y * this.scale - 0.1) * u, spec.d * u); n.set(0, 0, 1); f.set(0, 1, 0); return true; }
    if (!this.surfacesNear()) return false;
    const key = `${on}${K.gen}:${this.root.rotation.y.toFixed(2)}:${this.curName}`, M = (K.memo['h' + i] ||= { p: V(), n: V(), f: V() });
    if (M.key !== key || M.spec !== spec) {
      M.key = key; M.spec = spec; M.ok = false;
      this.chain(0, q1, c3); const hipY = c3.y, x = sg * (spec.spread ?? 0.2) * u;
      if (on === 'table' || on === 'auto' || on === 'rail' || on === 'ground') {
        const lo = on === 'ground' ? -0.2 * u : Math.max(0.3 * u, hipY - (this.seatK > 0.5 ? 0.05 : 0.35) * u), hi = on === 'ground' ? 0.4 * u : Math.min(sh.y + 0.05 * u, hipY + 0.6 * u);
        for (let d = 0.18; d <= 0.85; d += 0.04) {
          const y = this.floorUnder(x, d * u, hi, lo); if (y == null) continue;
          let z = (d + (on === 'rail' ? 0.02 : 0.1)) * u, y2 = this.floorUnder(x, z, hi, lo);
          if (y2 == null || Math.abs(y2 - y) > 0.06 * u) { z = (d + 0.03) * u; y2 = this.floorUnder(x, z, hi, lo) ?? y; }
          M.p.set(x, y2 + 0.012 * u, z); M.n.set(0, -1, 0); M.f.set(-sg * (on === 'rail' ? 0.1 : 0.3), on === 'rail' ? -0.3 : -0.05, 1).normalize(); M.ok = true; break;
        }
      }
      if (!M.ok && (upright || on === 'auto')) {
        c3.set(x, sh.y - 0.12 * u, 0); b3.set(0, 0, 1);
        const P = on === 'glass' ? this.world.patch(K.at.x, K.at.y + 0.9, K.at.z, 1.3, 1.5, 1.3, null, 'glass') : K.patch;
        if (this.probe(c3, b3, 1.0 * u, M.p, n3, P) >= 0) { M.p.addScaledVector(n3, 0.01 * u); M.n.copy(n3).negate(); M.f.set(-sg * 0.15, 1, 0).normalize(); M.ok = true; }
      }
      if (on === 'wheel') {
        // the nearest thing before the chest
        let best = 9;
        for (let dy = -0.5; dy <= 0.05; dy += 0.05) { c3.set(x * 0.8, sh.y + dy * u, 0.1 * u); const d = this.probe(c3, b3.set(0, 0, 1), 0.8 * u, d3, n3); if (d >= 0 && d < best) { best = d; M.p.copy(d3); M.ok = true; } }
        M.n.set(-sg, -0.1, 0.35).normalize(); M.f.set(-sg * 0.25, 0.45, 1).normalize();
      }
    }
    if (!M.ok) return false;
    p.copy(M.p); n.copy(M.n); f.copy(M.f); return true;
  }

  // Lowers or raises a foot by dy, keeping it where it stood.
  keepFoot(sd, dy) {
    const fb = this.B['foot' + sd]; this.chain(fb, q2, a3);
    const g = (this._kf2 ||= V()).copy(a3); g.y += dy;
    this.legTo(sd, g, (this._kq ||= Q()).copy(q2));
  }
  // Two-bone solve for a leg that keeps the knee bending the way it already bends.
  legTo(sd, G, F, pole) {
    const B = this.B, bn = this.bones, t = B['thigh' + sd], k = B['shin' + sd], f = B['foot' + sd];
    const I = this._leg ||= { qp: Q(), qt: Q(), qk: Q(), r: Q(), a: V(), e: V(), c: V(), d: V(), n: V(), E: V(), x: V(), y: V(), T: V() };
    this.chain(this.kit.parent[t], I.qp, I.a); I.a.add(I.d.copy(bn[t].position).applyQuaternion(I.qp));
    I.qt.copy(I.qp).multiply(bn[t].quaternion); I.e.copy(bn[k].position).applyQuaternion(I.qt).add(I.a);
    I.qk.copy(I.qt).multiply(bn[k].quaternion); I.c.copy(bn[f].position).applyQuaternion(I.qk).add(I.e);
    const l1 = bn[k].position.length(), l2 = bn[f].position.length();
    I.d.subVectors(G, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    if (pole) I.n.copy(pole); else { I.n.subVectors(I.e, I.a); I.n.addScaledVector(I.d, -I.n.dot(I.d)); I.n.z += 0.02; }
    I.n.addScaledVector(I.d, -I.n.dot(I.d)).normalize();
    I.E.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y); I.T.copy(I.a).addScaledVector(I.d, L);
    I.r.setFromUnitVectors(I.x.subVectors(I.e, I.a).normalize(), I.y.subVectors(I.E, I.a).normalize()); I.qt.premultiply(I.r); I.qk.premultiply(I.r);
    I.x.subVectors(I.c, I.e).normalize().applyQuaternion(I.r); I.y.subVectors(I.T, I.E).normalize();
    I.qk.premultiply(I.r.setFromUnitVectors(I.x, I.y));
    bn[t].quaternion.copy(I.qp).invert().multiply(I.qt); bn[k].quaternion.copy(I.qt).invert().multiply(I.qk); bn[f].quaternion.copy(I.qk).invert().multiply(F);
  }
}
