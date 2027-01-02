// How things sit in the hand. Each frame the held thing is placed from where the hands are, in the frame of the body
// (+X is the holder's left, +Z ahead). Kinds:
//   cup    an upright vessel clasped round its middle; tips toward the mouth when raised to it
//   palm   rests level on the upturned palm
//   flat   a card, note or book pinched at its near edge
//   hang   hangs plumb from a handle
//   bar    a handle across the fist (dumbbell, torch)
//   both   carried in front with both hands
//   cue, rifle, cig, phone, mic, specs  know what to do in the matching animations
import * as THREE from '../gfx/three.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const p = V(), q = V(), d = V(), n = V(), a = V(), b = V(), c = V(), mouth = V(), chest = V(), x = V(), y = V(), z = V();
const qa = Q(), qb = Q(), qc = Q(), e1 = V(), e2 = V(), e3 = V(), e4 = V(), M = new THREE.Matrix4(), box = new THREE.Box3();
const sat = v => Math.max(0, Math.min(1, v));
const ease = (e0, e1, v) => { const t = sat((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// Animations that move the right arm with purpose, so that a held thing simply follows.
const OWNS = /^(drink|sitDrink|smoke|sitSmoke|toast|throw|read|phone|aim|shoot|cue|pot|shake|grab|reach|pick|knock|punch|punch2|swing|shove|eat|cheer|cheer2|wave|fall|getup|roll|dive|save|swim|tread|crawl|vault|tackle|clap|cower|push|drag|drive|work|table)$/;
const DOWN = /^(lie|lieSide|lieFront|sleep|sprawl|fall|getup|swim|tread|crawl|dive|roll)$/;

// Orientation whose local +Y lies along `up` and whose local +Z leans toward `fwd`.
function frame(out, up, fwd) {
  y.copy(up).normalize(); x.crossVectors(y, fwd); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); z.crossVectors(x, y);
  return out.setFromRotationMatrix(M.makeBasis(x, y, z));
}

// Guesses a grip for anything without one.
function guess(name, s) {
  if (/bag|case|holdall|bucket|basket|luggage/i.test(name)) return 'hang';
  if (/rifle|gun/i.test(name)) return 'rifle';
  if (/cue$/i.test(name)) return 'cue';
  if (/cig$|cigarette|fag/i.test(name)) return 'cig';
  if (/tray|crate|box$|tv|telly|parcel/i.test(name) || (s.x > 0.34 && s.z > 0.2)) return 'both';
  if (s.y < 0.06 && Math.max(s.x, s.z) > 0.07) return Math.abs(s.x - s.z) < 0.03 && s.x > 0.14 ? 'palm' : 'flat';
  if (s.y > s.x * 1.1 && s.x < 0.16) return 'cup';
  return 'palm';
}

export class Grip {
  constructor(obj, spec = {}) {
    this.o = obj; this.k = spec;
    box.makeEmpty();
    obj.updateMatrixWorld(true);
    for (const ch of obj.children) if (ch.geometry) { ch.geometry.computeBoundingBox(); box.union(ch.geometry.boundingBox); }
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.05, 0, -0.05), new THREE.Vector3(0.05, 0.1, 0.05));
    const s = spec.s || 1;
    this.lo = box.min.clone().multiplyScalar(s); this.hi = box.max.clone().multiplyScalar(s);
    this.size = this.hi.clone().sub(this.lo); this.mid = this.hi.clone().add(this.lo).multiplyScalar(0.5);
    this.kind = spec.kind || guess(obj.name || '', this.size);
    this.r = spec.r ?? Math.min(this.size.x, this.size.z) / 2;
    obj.scale.setScalar(s);
  }
  get curl() { return this.k.curl ?? { cup: this.r > 0.036 ? 0.85 : 1.0, palm: 0.3, flat: 0.3, hang: 1.35, bar: 1.3, both: 0.4, cue: 1.2, rifle: 1.2, cig: 0.5, phone: 1.0, mic: 1.3, specs: 1.2 }[this.kind] ?? 1; }

  // The arms this grip asks for, as reach targets from the upper chest, or null to leave them to the clip.
  arms(A) {
    const name = A.name, seated = /^(sit|slump|drive)/.test(name) || (!A.loco && A.rp[1] < 0.75);
    if (DOWN.test(name) && !(name === 'lieFront' && (this.kind === 'rifle' || this.kind === 'specs'))) return null;
    const run = A.loco && A.speed > 3;
    switch (this.kind) {
      case 'both': {
        const w = Math.max(0.1, Math.min(0.3, this.size.x / 2 + 0.015)), h = Math.min(0.12, this.size.y * 0.4);
        const Y = -0.3 + h, Z = 0.3 + Math.min(0.1, this.size.z * 0.2);
        const tray = this.size.y < 0.2;
        return { L: [[w, Y, Z], [0.8, -1, -0.3], [-0.15, 0, 1], tray ? [-0.5, 1, 0] : [-1, 0.2, 0], 0.4], R: [[-w, Y, Z], [-0.8, -1, -0.3], [0.15, 0, 1], tray ? [0.5, 1, 0] : [1, 0.2, 0], 0.4] };
      }
      case 'rifle':
        if (name === 'lieFront') return { R: [[-0.06, 0.12, 0.3], [-1, -0.3, 0.6], [0.3, 0.9, -0.2], [1, 0, 0], 1.2], L: [[-0.02, 0.42, 0.3], [1, -0.2, 0.8], [-0.5, 0.8, 0], [-0.3, 0, -1], 0.8] };
        if (name === 'aim' || name === 'shoot') return null;
        return { R: [[-0.2, -0.27, 0.2], [-0.8, -1, -0.4], [0.6, -0.2, 0.8], [0.6, 0.3, -0.6], 1.2], L: [[0.1, -0.14, 0.36], [0.8, -1, -0.2], [-0.5, 0.1, 0.8], [-0.2, 1, 0], 0.9] };
      case 'specs':
        if (name === 'lieFront') return { L: [[0.09, 0.3, 0.2], [1, -0.6, 0.8], [-0.3, 0.9, -0.3], [-1, 0, 0], 0.9], R: [[-0.09, 0.3, 0.2], [-1, -0.6, 0.8], [0.3, 0.9, -0.3], [1, 0, 0], 0.9] };
        if (name === 'aim' || name === 'look' || name === 'shoot') return { L: [[0.1, 0.3, 0.17], [1, -1, 0], [-0.3, 0.5, 0.8], [-1, 0, 0], 0.9], R: [[-0.1, 0.3, 0.17], [-1, -1, 0], [0.3, 0.5, 0.8], [1, 0, 0], 0.9] };
        break;
    }
    if (OWNS.test(name) || A.def?.full) return null;
    const bob = A.loco ? Math.sin(A.phase * Math.PI * 4) * 0.008 * (A.moveW || 0) : Math.sin(A.time * 1.3) * 0.004;
    const Y = -0.2 + bob;
    switch (this.kind) {
      case 'cup': return run ? null : { R: [[-0.17, Y, 0.27], [-0.7, -1, -0.5], [0.35, 0.05, 1], [1, 0, -0.35], this.curl] };
      case 'mic': return { R: [[-0.1, 0.06, 0.26], [-0.8, -1, -0.2], [0.5, 0.5, 0.7], [1, 0, -0.5], 1.3] };
      case 'palm': case 'specs': return run ? null : { R: [[-0.16, Y, 0.26], [-0.7, -1, -0.5], [0.25, 0.05, 1], [0.15, 1, 0], this.curl] };
      case 'flat': return run ? null : { R: [[-0.17, Y + 0.02, 0.27], [-0.7, -1, -0.5], [0.35, 0.3, 1], [0.25, 1, -0.35], this.curl] };
      case 'bar': return this.k.point ? { R: [[-0.2, Y + 0.05, 0.3], [-0.7, -1, -0.5], [0.2, 0, 1], [1, 0, -0.2], 1.3] } : null;
      case 'cig': return run ? null : { R: [[-0.2, Y + 0.06, 0.24], [-0.7, -1, -0.5], [0.3, 0.6, 0.8], [1, 0.2, -0.3], 0.5] };
      case 'phone': return { R: [[-0.17, Y, 0.27], [-0.7, -1, -0.5], [0.35, 0.05, 1], [1, 0, -0.35], 1] };
      case 'cue': return seated ? null : { R: [[-0.27, -0.12, 0.2], [-0.8, -1, -0.5], [0.2, 0, 1], [1, 0, -0.2], 1.2] };
      case 'hang': {
        // hold a bulky bag clear of the leg
        const out = 0.25 + Math.min(0.12, this.size.z * 0.35), sw = A.loco ? Math.sin(A.phase * Math.PI * 2) * 0.06 * (A.moveW || 0) : 0;
        return seated || run ? null : { R: [[-out, -0.4, 0.04 + sw], [-0.5, -0.2, -1], [0, -1, 0.1], [1, 0, 0], 1.35] };
      }
    }
    return null;
  }

  // Sets the object's transform so that its local point `at` lands on `to`.
  put(to, rot, ax, ay, az) {
    const o = this.o; o.quaternion.copy(rot);
    o.position.set(ax, ay, az).applyQuaternion(rot).negate().add(to);
  }

  place(A, dt) {
    const K = this.k, name = A.name, mid = this.mid, size = this.size, lo = this.lo, hi = this.hi;
    A.fk('handR', p, qa); A.fk('head', mouth, qb); A.fk('upperChest', chest, qc);
    d.set(-1, 0, 0).applyQuaternion(qa);   // along the fingers
    n.set(0, -1, 0).applyQuaternion(qa);   // out of the palm
    a.set(0, 0, 1).applyQuaternion(qa);    // toward the thumb
    const eye = A.eye; mouth.add(b.set(0, eye[1] - 0.075, eye[2] + 0.01).applyQuaternion(qb));
    const palm = c.copy(p).addScaledVector(d, 0.075);
        switch (this.kind) {
      case 'cup': case 'mic': {
        const r = Math.min(this.r, 0.06), gy = K.y ?? lo.y + Math.min(size.y * 0.45, 0.09);
        q.copy(palm).addScaledVector(n, r + 0.018).addScaledVector(d, 0.005);
        // upright, tipping toward the lips as the hand nears them
        const near = this.kind === 'mic' ? 0.6 : ease(0.42, 0.2, q.distanceTo(mouth)) * (/drink|toast|eat/i.test(name) ? 1 : 0.3);
        b.copy(UP).lerp(a, a.y > 0 ? 0.25 : 0).normalize();
        if (near > 0) {
          const top = (K.top ?? hi.y) - gy; x.subVectors(mouth, q).normalize();
          b.lerp(x, near * (this.kind === 'mic' ? 1 : 0.85)).normalize();
          if (this.kind === 'cup') { z.copy(mouth).addScaledVector(b, -top); q.lerp(z, near * 0.6); }
        }
        if (DOWN.test(name)) b.copy(a);
        frame(qa, e1.copy(b), K.turn ? e2.set(K.turn[0], 0, K.turn[1]) : FWD);
        this.put(q, qa, K.x ?? 0, gy, K.z ?? 0); break;
      }
      case 'palm': {
        q.copy(palm).addScaledVector(n, 0.022);
        frame(qa, n.y > 0.3 ? UP : n, n.y > 0.3 ? FWD : d);
        this.put(q, qa, mid.x, lo.y, mid.z); break;
      }
      case 'specs': {
        if (name === 'lieFront' || name === 'aim' || name === 'look' || name === 'shoot') {
          A.fk('head', q, qb); q.add(b.set(0, eye[1], eye[2] + 0.09).applyQuaternion(qb)); this.put(q, qb, mid.x, mid.y, mid.z);
        } else { q.copy(palm).addScaledVector(n, 0.03); frame(qa, UP, FWD); this.put(q, qa, mid.x, lo.y, mid.z); }
        break;
      }
      case 'flat': {
        q.copy(p).addScaledVector(d, 0.09).addScaledVector(n, 0.022 + size.y / 2);
        // the long side runs on from the fingers; the face looks out of the palm
        const wide = size.x > size.z * 1.2;
        if (K.upright || size.z < size.y) { // modelled standing in XY
          frame(qa, d, n); this.put(q, qa, mid.x, lo.y + Math.min(0.03, size.y * 0.2), mid.z); break;
        }
        if (wide) { frame(qa, n, e1.crossVectors(d, n)); this.put(q, qa, lo.x + Math.min(0.06, size.x * 0.4), mid.y, mid.z); }
        else { frame(qa, n, e1.copy(d).negate()); this.put(q, qa, mid.x, mid.y, hi.z - Math.min(0.07, size.z * 0.4)); }
        break;
      }
      case 'hang': {
        q.copy(p).addScaledVector(d, 0.085).addScaledVector(n, 0.025);
        const sw = A.loco ? Math.sin(A.phase * Math.PI * 2 - 0.8) * 0.08 * (A.moveW || 0) : 0;
        // long axis fore and aft
        frame(qa, e1.set(0, 1, -sw), e2.set(size.x >= size.z ? -1 : 0, 0, size.x >= size.z ? 0 : 1));
        if (DOWN.test(name)) frame(qa, e1.copy(d).negate(), a);
        this.put(q, qa, K.x ?? mid.x, (K.y ?? hi.y) - 0.015, K.z ?? mid.z); break;
      }
      case 'bar': {
        q.copy(palm).addScaledVector(n, 0.03);
        if (K.point) { frame(qa, a, d); this.put(q, qa, mid.x, mid.y, mid.z - size.z * 0.15); }
        else { frame(qa, d, e1.crossVectors(a, d)); this.put(q, qa, mid.x, mid.y, mid.z); }
        break;
      }
      case 'both': {
        A.fk('handL', q, qb); q.add(p).multiplyScalar(0.5);
        if (!DOWN.test(name)) { q.y -= Math.min(0.12, size.y * 0.4); q.z += 0.06; } else q.addScaledVector(d, 0.05);
        frame(qa, UP, K.turn ? e2.set(K.turn[0], 0, K.turn[1]) : FWD);
        this.put(q, qa, mid.x, lo.y + (K.y || 0), mid.z); break;
      }
      case 'cig': {
        q.copy(p).addScaledVector(d, 0.13).addScaledVector(a, 0.02);
        const near = ease(0.3, 0.12, q.distanceTo(mouth));
        b.copy(n).negate(); // lit end leaves through the back of the fingers
        if (near > 0) { x.subVectors(q, mouth).normalize(); b.lerp(x, near).normalize(); }
        frame(qa, a, e1.copy(b));
        this.put(q, qa, 0, mid.y, lo.z + 0.012); break;
      }
      case 'phone': {
        q.copy(palm).addScaledVector(n, 0.035);
        // the handset lies along Z with its cups facing -Y
        const near = ease(0.4, 0.2, q.distanceTo(mouth));
        if (near > 0.01) {
          A.fk('head', x, qb); const ear = e1.set(-0.085, eye[1] - 0.02, eye[2] - 0.09).applyQuaternion(qb).add(x);
          const along = e2.subVectors(ear, mouth).normalize(), inward = e3.set(1, 0, 0).applyQuaternion(qb);
          q.lerp(e4.copy(ear).lerp(mouth, 0.4).addScaledVector(inward, -0.03), near); a.lerp(along, near).normalize(); n.lerp(inward, near).normalize();
        }
        frame(qa, e1.copy(n).negate(), e2.copy(a));
        this.put(q, qa, mid.x, mid.y, mid.z); break;
      }
      case 'cue': {
        q.copy(palm).addScaledVector(n, 0.025);
        const alongZ = size.z > size.y, len = alongZ ? size.z : size.y;
        const dir = e1;
        if (name === 'cue' || name === 'pot') { A.fk('handL', dir, qb); dir.y += 0.03; dir.sub(q).normalize(); }
        else dir.set(0.03, 1, 0.08).normalize();
        const grip = name === 'cue' || name === 'pot' ? 0.3 : Math.min(len * 0.8, Math.max(0.3, q.y - 0.01));
        if (alongZ) { frame(qa, Math.abs(dir.y) > 0.9 ? FWD : UP, dir); this.put(q, qa, mid.x, mid.y, lo.z + grip); }
        else { frame(qa, dir, Math.abs(dir.y) > 0.9 ? FWD : UP); this.put(q, qa, mid.x, lo.y + grip, mid.z); }
        break;
      }
      case 'rifle': {
        q.copy(palm).addScaledVector(n, 0.03);
        A.fk('handL', e1, qb); e1.y += 0.03;
        const dir = e1.sub(q).normalize();
        if (name === 'aim' || name === 'shoot') dir.lerp(FWD, 0.7).normalize();
        if (DOWN.test(name) && name !== 'lieFront') dir.copy(a);
        frame(qa, UP, dir);
        this.put(q, qa, K.x ?? mid.x, K.y ?? (lo.y + size.y * 0.4), K.z ?? (lo.z + size.z * 0.33)); break;
      }
    }
  }
}
