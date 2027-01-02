// Secondary motion for keyed clips. Loose parts of the body (head, free arms, hands) trail the
// torso's acceleration and swing through when it stops, so held poses settle instead of freezing.
import { sk, Q, add, sub, mul, cross, len, norm, smooth, wq, wp, HIPS, CHEST, UCHEST, NECK, HEAD } from './motion.mjs';

// Follow a signal with an under-damped spring and return how far the follower is from it.
function trail(sig, dt, freq, zeta, loop) {
  const n = sig.length, dim = sig[0].length, x = sig[0].slice(), v = new Array(dim).fill(0), out = new Array(n);
  const sub_ = Math.max(1, Math.ceil(dt / 0.004)), h = dt / sub_;
  for (let pass = loop ? 0 : 1; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const a = sig[Math.max(0, i - 1)], b = sig[i];
    if (i > 0) for (let s = 1; s <= sub_; s++) for (let d = 0; d < dim; d++) {
      const tgt = a[d] + ((b[d] - a[d]) * s) / sub_;
      v[d] += ((tgt - x[d]) * freq * freq - 2 * zeta * freq * v[d]) * h; x[d] += v[d] * h;
    }
    out[i] = x.map((q, d) => q - b[d]);
  }
  return out;
}
const soft = (v, max) => { const l = len(v); return l < 1e-9 ? v : mul(v, (max * Math.tanh(l / max)) / l); };

// o: { k, head, arms: [l, r], spine, hips, freq, zeta, keep: [times], pin: [arms held exact at those times] }
export function weight(seq, o = {}) {
  const k = o.k ?? 1, n = seq.n, dt = seq.dt; if (!k || n < 6) return seq;
  const freq = o.freq ?? 16, zeta = o.zeta ?? 0.45;
  const W = seq.f.map((p, i) => {
    sk.fk(p); const tr = seq.travel ? seq.travel[i] : [0, 0, 0];
    return { hip: add(wp(HIPS), tr), ch: add(wp(UCHEST), tr), cq: wq(UCHEST), sh: [0, 1].map(s => add(wp(sk.limbs[s].u), tr)), el: [0, 1].map(s => add(wp(sk.limbs[s].l), tr)), ha: [0, 1].map(s => add(wp(sk.limbs[s].e), tr)) };
  });
  // accumulated rotation of the chest
  const rot = [[0, 0, 0]];
  for (let i = 1; i < n; i++) rot.push(add(rot[i - 1], Q.log(Q.mul(W[i].cq, Q.inv(W[i - 1].cq)))));
  const lagR = trail(rot, dt, freq, zeta, seq.loop), lagP = trail(W.map(w => w.ch), dt, freq, zeta, seq.loop);
  const lagH = trail(W.map(w => w.hip), dt, freq * 1.3, 0.5, seq.loop);
  const arms = o.arms || [1, 1];
  // arms are carried by the shoulders; `own` is how much their own swing drags too
  const own = o.own ?? 0.3;
  const lagA = [0, 1].map(s => trail(W.map(w => add(w.sh[s], mul(sub(w.ha[s], w.sh[s]), own))), dt, freq * 0.85, zeta, seq.loop));
  const lagE = [0, 1].map(s => trail(W.map(w => sub(w.ha[s], w.el[s])), dt, freq * 1.2, zeta, seq.loop));
  const edge = Math.min(0.15, seq.dur * 0.3);
  const env = i => (seq.loop ? 1 : smooth((seq.dur - i * dt) / edge));
  const kept = (i, w = 0.08) => { let m = 1; for (const t of o.keep || []) m = Math.min(m, smooth(Math.abs(i * dt - t) / w)); return m; };

  for (let i = 0; i < n; i++) {
    const p = seq.f[i], e = env(i) * k; if (e <= 1e-3) continue;
    const w = W[i], up = Q.rot(w.cq, [0, 1, 0]);
    // linear lag of the chest tips whatever stands on it
    const tip = cross(up, lagP[i]);
    const r = add(mul(lagR[i], 0.5), mul(tip, 3));
    sk.fk(p);
    const feet = [0, 1].map(s => { const L = sk.limbs[2 + s]; return { at: wp(L.e), q: wq(L.e) }; });
    const hands = [0, 1].map(s => { const L = sk.limbs[s]; return { at: wp(L.e), q: wq(L.e) }; });
    const kp = kept(i) * (o.after !== undefined ? smooth((i * dt - o.after) / 0.1) : 1);
    // hips settle
    const hk = (o.hips ?? 0.25) * e * kp;
    if (hk > 0) { const d = soft(mul(lagH[i], -hk), 0.025); p.p[0] += d[0]; p.p[1] += Math.min(0.01, d[1]); p.p[2] += d[2]; sk.fk(p); }
    // spine carries a little overshoot
    const spk = (o.spine ?? 0.3) * e * kp;
    if (spk > 0) { const q = Q.exp(soft(mul(r, -spk), 0.08)); sk.addWorld(p, CHEST, Q.scale(q, 0.5)); sk.fk(p, CHEST); sk.addWorld(p, UCHEST, Q.scale(q, 0.5)); sk.fk(p, UCHEST); }
    for (let s = 0; s < 2; s++) if (hk > 0) { const L = sk.limbs[2 + s]; sk.setWorld(p, L.e, feet[s].q); sk.ikSwing(p, 2 + s, ...feet[s].at); }
    // head
    const hdk = (o.head ?? 0.6) * e;
    if (hdk > 0) { const q = Q.exp(soft(mul(r, hdk), o.headMax ?? 0.22)); sk.addWorld(p, NECK, Q.scale(q, 0.4)); sk.fk(p, NECK); sk.addWorld(p, HEAD, Q.scale(q, 0.6)); sk.fk(p, HEAD); }
    // arms
    for (let s = 0; s < 2; s++) {
      const L = sk.limbs[s], pinned = o.pin?.includes(s), ak = arms[s] * e * (pinned ? kept(i, 0.12) : 1) * (o.after !== undefined ? smooth((i * dt - o.after) / 0.1) : 1);
      if (ak <= 1e-3) { if (hk > 0 || spk > 0) { sk.setWorld(p, L.e, hands[s].q); sk.ikSwing(p, s, ...hands[s].at); } continue; }
      const d = soft(mul(lagA[s][i], ak * 0.6), o.armMax ?? 0.07);
      // never drag a hand through the floor
      const at = add(hands[s].at, d); at[1] = Math.max(at[1], Math.min(hands[s].at[1], 0.05));
      // nor lock an elbow straight
      const sh_ = wp(L.u), was = len(sub(hands[s].at, sh_)), max = Math.max(was, (L.la + L.lb) * 0.97), now = len(sub(at, sh_));
      if (now > max) { const c = add(sh_, mul(sub(at, sh_), max / now)); at[0] = c[0]; at[1] = c[1]; at[2] = c[2]; }
      sk.ikSwing(p, s, at[0], at[1], at[2], false);
      // the wrist flops after the forearm
      const fa = norm(sub(w.ha[s], w.el[s])), flop = Q.exp(soft(mul(cross(fa, lagE[s][i]), ak * 2.5), 0.3));
      sk.setWorld(p, L.e, Q.mul(flop, hands[s].q)); sk.fkLimb(p, L);
    }
  }
  if (seq.loop) seq.f[n - 1] = seq.f[0].clone();
  return seq;
}
