// Body proxy: capsules from cast's meta.colliders (or derived from the joints) for contact solving.
import { BONE } from '../core/rig.js';
import { B, OWNER, PAR } from './skeleton.js';
import { qrot } from './math.js';

const PART = { hips: 'pelvis', spine: 'belly', chest: 'chest', chest2: 'chest', neck: 'neck', head: 'head', clavL: 'chest', clavR: 'chest',
  uaL: 'armL', faL: 'forearmL', handL: 'handL', uaR: 'armR', faR: 'forearmR', handR: 'handR',
  thL: 'thighL', shL: 'shinL', ftL: 'footL', toeL: 'footL', thR: 'thighR', shR: 'shinR', ftR: 'footR', toeR: 'footR' };
const NAMES = Object.keys(B);

// Named contact points: which capsule and which side of it in the bind frame.
const SPOTS = {
  chest: ['chest2', 0, 0, 1], back: ['chest2', 0, 0, -1], upperBack: ['chest2', 0, 0.5, -1], belly: ['spine', 0, 0, 1], lowerBack: ['spine', 0, 0, -1],
  head: ['head', 0, 1, 0], face: ['head', 0, 0, 1], neck: ['neck', 0, 0, 1], nape: ['neck', 0, 0, -1],
  shoulderL: ['uaL', 0.3, 1, 0], shoulderR: ['uaR', -0.3, 1, 0], armL: ['uaL', 0, 1, 0], armR: ['uaR', 0, 1, 0],
  wristL: ['faL', 1, 0, 0], wristR: ['faR', -1, 0, 0], handL: ['handL', 0, -1, 0], handR: ['handR', 0, -1, 0],
  hipL: ['hips', 1, 0, 0], hipR: ['hips', -1, 0, 0], kneeL: ['shL', 0, 0, 1], kneeR: ['shR', 0, 0, 1], thighL: ['thL', 0, 0, 1], thighR: ['thR', 0, 0, 1],
};

function derive(sk) {
  const J = sk.bind, s = sk.scale, j = n => [J[B[n] * 3], J[B[n] * 3 + 1], J[B[n] * 3 + 2]], add = (a, x, y, z) => [a[0] + x * s, a[1] + y * s, a[2] + z * s];
  const c = (bone, a, b, r, r2 = r) => ({ bone, a, b, r: r * s, r2: r2 * s });
  const out = [
    c('hips', add(j('hips'), -0.07, -0.03, 0), add(j('hips'), 0.07, -0.03, 0), 0.11),
    c('spine', add(j('spine'), -0.05, 0.03, 0.01), add(j('spine'), 0.05, 0.03, 0.01), 0.105),
    c('chest', add(j('chest'), -0.06, 0.05, 0.01), add(j('chest'), 0.06, 0.05, 0.01), 0.11),
    c('chest2', add(j('chest2'), -0.08, 0.03, 0), add(j('chest2'), 0.08, 0.03, 0), 0.105),
    c('neck', j('neck'), j('head'), 0.055),
    c('head', add(j('head'), 0, 0.07, 0.03), add(j('head'), 0, 0.11, 0.02), 0.095),
  ];
  for (const [S, g] of [['L', 1], ['R', -1]]) out.push(
    c('ua' + S, j('ua' + S), j('fa' + S), 0.05, 0.04), c('fa' + S, j('fa' + S), j('hand' + S), 0.04, 0.03),
    c('hand' + S, j('hand' + S), add(j('hand' + S), 0.1 * g, 0, 0), 0.03),
    c('th' + S, j('th' + S), j('sh' + S), 0.085, 0.055), c('sh' + S, j('sh' + S), j('ft' + S), 0.055, 0.04), c('ft' + S, j('ft' + S), j('toe' + S), 0.045));
  return out;
}

const _a = new Float64Array(3), _b = new Float64Array(3);

export class Body {
  constructor(sk, colliders) {
    this.sk = sk;
    const src = colliders?.length ? colliders : derive(sk);
    this.given = !!colliders?.length;
    this.caps = [];
    for (const c of src) {
      const k = typeof c.bone === 'number' ? c.bone : BONE[c.bone];
      if (k == null || k >= OWNER.length) continue;
      const b = OWNER[k], o = b * 3, A = sk.A;
      const loc = p => { const v = [0, 0, 0]; qrot(v, 0, A, b * 4, p[0] - sk.bind[o], p[1] - sk.bind[o + 1], p[2] - sk.bind[o + 2]); return v; };
      this.caps.push({ b, part: PART[NAMES[b]], a: loc(c.a), e: loc(c.b || c.a), r: c.r, r2: c.r2 ?? c.r });
    }
    this.w = new Float32Array(this.caps.length * 6);
    this.torso = this.caps.map((c, i) => i).filter(i => this.caps[i].b < 6);
    this.legs = this.caps.map((c, i) => i).filter(i => this.caps[i].b >= 14 && this.caps[i].part.startsWith('thigh'));
  }
  // Refresh model-space capsules from the skeleton's current fk.
  update() {
    const w = this.w, sk = this.sk;
    for (let i = 0; i < this.caps.length; i++) { const c = this.caps[i]; sk.point(w, i * 6, c.b, c.a[0], c.a[1], c.a[2]); sk.point(w, i * 6 + 3, c.b, c.e[0], c.e[1], c.e[2]); }
    return this;
  }
  // Signed distance from a model-space point to capsule i; writes the outward normal into n.
  dist(i, x, y, z, n = _a) {
    const w = this.w, o = i * 6, c = this.caps[i];
    const ax = w[o], ay = w[o + 1], az = w[o + 2], bx = w[o + 3] - ax, by = w[o + 4] - ay, bz = w[o + 5] - az;
    const l2 = bx * bx + by * by + bz * bz;
    let t = l2 > 1e-10 ? ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    let dx = x - ax - bx * t, dy = y - ay - by * t, dz = z - az - bz * t; const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 1e-6) { n[0] = dx / d; n[1] = dy / d; n[2] = dz / d; } else { n[0] = 0; n[1] = 0; n[2] = 1; }
    return d - (c.r + (c.r2 - c.r) * t);
  }
  // Signed distance to the nearest capsule (of `set`, or all).
  nearest(x, y, z, n = _a, set = null) {
    let best = 1e9; const cnt = set ? set.length : this.caps.length;
    for (let k = 0; k < cnt; k++) { const d = this.dist(set ? set[k] : k, x, y, z, _b); if (d < best) { best = d; n[0] = _b[0]; n[1] = _b[1]; n[2] = _b[2]; } }
    return best;
  }
  // Push point p (array at o) out of the capsules so it keeps `gap` clearance. Returns depth moved.
  push(p, o, gap, set = null) {
    let moved = 0;
    for (let it = 0; it < 2; it++) {
      const d = this.nearest(p[o], p[o + 1], p[o + 2], _a, set) - gap;
      if (d >= 0) break;
      p[o] -= _a[0] * d; p[o + 1] -= _a[1] * d; p[o + 2] -= _a[2] * d; moved -= d;
    }
    return moved;
  }
  // Surface point and normal for a named spot, or the surface nearest `from`.
  spot(name, out, n, from = null) {
    const S = SPOTS[name];
    let i = -1;
    if (S) { let b = B[S[0]]; while (b >= 0 && i < 0) { i = this.caps.findIndex(c => c.b === b); b = PAR[b]; } }
    if (i < 0) {
      if (!from) { out[0] = this.sk.wp[9]; out[1] = this.sk.wp[10]; out[2] = this.sk.wp[11]; n[0] = 0; n[1] = 0; n[2] = 1; return out; }
      const d = this.nearest(from[0], from[1], from[2], n);
      out[0] = from[0] - n[0] * d; out[1] = from[1] - n[1] * d; out[2] = from[2] - n[2] * d; return out;
    }
    const w = this.w, o = i * 6, c = this.caps[i];
    const t = name.startsWith('wrist') ? 0.9 : name.startsWith('shoulder') || name.startsWith('knee') ? 0.05 : 0.5;
    let cx = w[o] + (w[o + 3] - w[o]) * t, cy = w[o + 1] + (w[o + 4] - w[o + 1]) * t, cz = w[o + 2] + (w[o + 5] - w[o + 2]) * t;
    if (name === 'hipL' || name === 'hipR') { const e = (w[o] > w[o + 3]) === (name === 'hipL') ? o : o + 3; cx = w[e]; cy = w[e + 1]; cz = w[e + 2]; }
    qrot(n, 0, this.sk.wq, c.b * 4, S[1], S[2], S[3]);
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    // march out to the outer surface of the whole body along the normal
    let r = c.r + (c.r2 - c.r) * t;
    for (let k = 0; k < 6; k++) { const d = this.nearest(cx + n[0] * r, cy + n[1] * r, cz + n[2] * r, _b2, c.b < 6 ? this.torso : [i]); if (d > -1e-3) break; r -= d; }
    out[0] = cx + n[0] * r; out[1] = cy + n[1] * r; out[2] = cz + n[2] * r;
    return out;
  }
}
const _b2 = new Float64Array(3);
