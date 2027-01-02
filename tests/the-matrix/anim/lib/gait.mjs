// Turning raw locomotion takes into clean, phase-aligned cycles.
import { M, B, CH, Seq, Pose, sk, Q, add, sub, mul, mix, len, norm, rotY, clamp, lerp, smooth, gauss, pos, wp, wq, lq, setL, soleY, facing, heading, mocap, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './motion.mjs';
import { edit, solve as _solve, P as _P } from './key.mjs';

// Find one gait cycle inside a longer take. Returns [t0, t1].
export function findCycle(s, { min = 0.5, max = 1.8, from = 0.15, to = null } = {}) {
  const feats = s.f.map(p => { sk.fk(p); const h = wp(0); return ['footL', 'footR', 'shinL', 'shinR', 'handL', 'handR'].flatMap(b => sub(wp(B[b]), h)); });
  const i0 = s.i(from), i1 = to ? s.i(to) : s.n - 1;
  let best = null, bs = 1e9;
  for (let a = i0; a < i1; a++) for (let L = Math.round(min * s.fps); L <= Math.round(max * s.fps) && a + L <= i1; L++) {
    let e = 0; const A = feats[a], Bf = feats[a + L];
    for (let k = 0; k < A.length; k++) e += (A[k] - Bf[k]) ** 2;
    // require that the feet actually swapped somewhere inside
    const mid = feats[a + (L >> 1)]; let mv = 0; for (let k = 0; k < 6; k++) mv += (A[k] - mid[k]) ** 2;
    const sc = e / (mv + 0.02) + L * 0.0005;
    if (mv > 0.05 && sc < bs) { bs = sc; best = [s.t(a), s.t(a + L)]; }
  }
  if (!best) throw new Error('no cycle');
  return best;
}

// Build an in-place cycle from a take that travels. dir: intended travel direction angle (0 = +Z, +PI/2 = +X).
export function cycle(src, o = {}) {
  let s = typeof src === 'string' ? mocap(src) : src.clone();
  if (o.mirror) s = s.mirror();
  if (o.range) s = s.cut(...o.range);
  let d = sub(s.f[s.n - 1].p, s.f[0].p);
  const dir = o.dir || 0;
  if (o.align !== false && Math.hypot(d[0], d[2]) > 0.2) s.yaw(dir - Math.atan2(d[0], d[2]));
  else if (o.face !== false && Math.hypot(d[0], d[2]) <= 0.2 && o.align) s.face(0);
  if (o.find) s = s.cut(...findCycle(s, o.find === true ? {} : o.find));
  d = sub(s.f[s.n - 1].p, s.f[0].p); d[1] = 0;
  let v = len(d) / s.dur;
  if (v > 0.05) {
    s.each((p, t, i, u) => { p.p[0] -= d[0] * u; p.p[2] -= d[2] * u; });
    if (o.find) s.yaw(dir - Math.atan2(d[0], d[2]));
  }
  s.center('mean').ground(0.15);
  if (o.v) v = o.v;
  else if (v <= 0.05) v = measure(s, dir);
  s.closeLoop(o.find ? 0.6 : 1);
  s = phase(s, dir, o.phase || 0);
  s.v = v; s.dir = dir;
  return s;
}

export function measure(s, dir = 0) {
  const ax = [Math.sin(dir), 0, Math.cos(dir)], vs = [];
  for (const f of [0, 1]) {
    const pts = s.f.map(p => { sk.fk(p); const t = wp(B[f ? 'toeR' : 'toeL']); return [t[0] * ax[0] + t[2] * ax[2], soleY(f)]; });
    const lo = Math.min(...pts.map(p => p[1]));
    for (let i = 1; i < pts.length - 1; i++) if (pts[i][1] < lo + 0.03) vs.push(-(pts[i + 1][0] - pts[i - 1][0]) / (2 * s.dt));
  }
  vs.sort((a, b) => a - b); return vs[vs.length >> 1] || 1;
}

// Rotate the cycle so phase 0 is the left foot's furthest reach along travel.
export function phase(s, dir = 0, off = 0) {
  const ax = [Math.sin(dir), 0, Math.cos(dir)];
  let k = 0, best = -1e9;
  for (let i = 0; i < s.n - 1; i++) {
    sk.fk(s.f[i]); const r = sub(wp(B.footL), wp(B.footR));
    // for strafes use the forward-most or the moment feet are widest with left leading
    const v = Math.abs(ax[0]) > 0.7 ? r[0] * 1 + r[1] * 0.5 : r[0] * ax[0] + r[2] * ax[2];
    if (v > best) { best = v; k = i; }
  }
  const n = s.n - 1; k = (k + Math.round(off * n) + n) % n;
  const fr = [...s.f.slice(k, n), ...s.f.slice(0, k)].map(p => p.clone()); fr.push(fr[0].clone());
  const out = new Seq(fr, s.dur, { loop: true, src: s.src }); out.v = s.v; out.dir = s.dir; return out;
}

// Lock planted feet to the ground speed and record contacts.
export function plant(s, o = {}) {
  const ax = [Math.sin(s.dir || 0), 0, Math.cos(s.dir || 0)], vel = mul(ax, s.v);
  const n = s.n - 1, dt = s.dt;
  for (const f of [0, 1]) {
    const L = sk.limbs[2 + f];
    const tr = s.f.slice(0, n).map(p => { sk.fk(p); return { a: wp(L.e), t: wp(L.e + 1), y: soleY(f), q: wq(L.e) }; });
    const lo = Math.min(...tr.map(t => t.y));
    const sp = tr.map((t, i) => { const a = tr[(i + n - 1) % n].t, b = tr[(i + 1) % n].t; return Math.hypot((b[0] - a[0]) / (2 * dt) + vel[0], (b[2] - a[2]) / (2 * dt) + vel[2]); });
    let tol = Math.max(0.5, s.v * 0.35), h = o.h || 0.045;
    let on = tr.map((t, i) => (t.y < lo + h && sp[i] < tol ? 1 : 0));
    // raw captures need a looser test before their feet are held
    for (let k = 0; o.loose && k < 4 && on.reduce((a, b) => a + b, 0) < n * (s.v > 2.5 ? 0.18 : 0.3); k++) { tol *= 1.4; h *= 1.25; on = tr.map((t, i) => (t.y < lo + h && sp[i] < tol ? 1 : 0)); }
    // keep the longest run
    let bestS = 0, bestL = 0;
    for (let i = 0; i < n; i++) if (on[i] && !on[(i + n - 1) % n]) { let l = 0; while (l < n && on[(i + l) % n]) l++; if (l > bestL) { bestL = l; bestS = i; } }
    if (!bestL && on[0]) { bestL = n; }
    const w = new Array(n).fill(0), corr = Array.from({ length: n }, () => [0, 0, 0]);
    if (bestL > 1) {
      const midI = Math.floor(bestL / 2), ref = tr[(bestS + midI) % n];
      for (let k = 0; k < bestL; k++) {
        const i = (bestS + k) % n, tt = (k - midI) * dt;
        const want = sub(ref.t, mul(vel, tt));
        corr[i] = [want[0] - tr[i].t[0], 0, want[2] - tr[i].t[2]];
        corr[i][1] = -tr[i].y * 0.6;
        w[i] = 1;
      }
      // spread correction into the swing so there is no pop
      const first = corr[bestS], last = corr[(bestS + bestL - 1) % n], gap = n - bestL;
      for (let k = 1; k <= gap; k++) { const i = (bestS + bestL - 1 + k) % n; corr[i] = mix(last, first, smooth(k / (gap + 1))); }
    }
    const ws = gauss([...w, w[0]], 1, false, true);
    for (let i = 0; i < n; i++) {
      const p = s.f[i]; p.c[CH.plantL + f] = clamp(ws[i] * 1.4 - 0.2, 0, 1);
      if (o.lock !== false && bestL > 1) {
        const mx = o.loose ? 0.2 : 0.12, c = corr[i].map(v => clamp(v, -mx, mx));
        sk.fk(p); sk.ikSwing(p, 2 + f, ...add(tr[i].a, c));
      }
    }
    s.f[n].copy(s.f[0]);
  }
  return s;
}

// Lengthen or shorten the stride along the travel axis.
export function stride(s, k, drop = 0) {
  const ax = [Math.sin(s.dir || 0), 0, Math.cos(s.dir || 0)];
  s.each(p => {
    sk.fk(p);
    const feet = [0, 1].map(f => { const L = sk.limbs[2 + f], a = wp(L.e), r = sub(a, [p.p[0], 0, p.p[2]]), al = r[0] * ax[0] + r[2] * ax[2]; return add(a, mul(ax, al * (k - 1))); });
    p.p[1] -= drop; sk.fk(p);
    feet.forEach((a, f) => sk.ikSwing(p, 2 + f, ...a));
  });
  s.v *= k; return s;
}

// Finish a cycle for the registry: retime to dur (keeping ground speed honest) and record speed.
export function finishGait(m, s, o = {}) {
  if (!o.keepDur && m.dur && Math.abs(m.dur - s.dur) > 1e-3) {
    const v = s.v, dir = s.dir, k = s.dur / m.dur;
    const r = s.retime(m.dur, o.fps || 30); r.v = v * k; r.dir = dir; r.loop = true; s = r;
  } else if (o.keepDur) m.dur = Math.round(s.dur * 1000) / 1000;
  if (o.post) o.post(s);
  plant(s, o);
  m.info.v = Math.round(s.v * 1000) / 1000;
  if (s.dir) m.info.dir = Math.round(s.dir * 1000) / 1000;
  return s;
}

// Posture tweaks applied across a sequence (degrees).
export function posture(s, o = {}) {
  return s.each((p, t, i, u) => edit(p, e => {
    if (o.drop || o.shift) e.move([o.shift?.[0] || 0, -(o.drop || 0) + (o.shift?.[1] || 0), o.shift?.[2] || 0]);
    if (o.hip) e.local('hips', o.hip);
    if (o.bend) e.bend(o.bend);
    if (o.head) { e.local('neck', mul(o.head, 0.4)); e.local('head', mul(o.head, 0.6)); }
    if (o.arms) { for (const [b, g] of [['upperArmL', 1], ['upperArmR', -1]]) { const bi = B[b]; setL(p, bi, Q.mul(Q.z(o.arms * M.DEG * g), lq(p, bi))); } sk.fk(p); }
    if (o.shrug) for (const [b, g] of [['shoulderL', 1], ['shoulderR', -1]]) { const bi = B[b]; setL(p, bi, Q.mul(Q.e(0, -(o.fwd || 0) * M.DEG * g, o.shrug * M.DEG * g), lq(p, bi))); sk.fk(p); }
    else if (o.fwd) for (const [b, g] of [['shoulderL', 1], ['shoulderR', -1]]) { const bi = B[b]; setL(p, bi, Q.mul(Q.y(-o.fwd * M.DEG * g), lq(p, bi))); sk.fk(p); }
    if (o.wide) for (const [k, g] of [['fL', 1], ['fR', -1]]) e.reach(k, add(e.saved[k].at, [o.wide * g, 0, 0]), null, e.saved[k].q);
  }, o.pin === false ? {} : { fL: 1, fR: 1 }));
}

// Procedural gait with exactly planted feet.
// o: {dur, v, dir, base: spec, duty, lift, feet:[[x,z],[x,z]], offs:[0,0.5], bob, sway, twist, lean, swing, fps, mod(spec,u,st)}

export function procGait(o) {
  const { dur, v, dir = 0, base, duty = 0.6, lift = 0.1, bob = 0.02, sway = 0.02, twist = 6, fps = 30 } = o;
  const ax = [Math.sin(dir), 0, Math.cos(dir)], side = [ax[2], 0, -ax[0]];
  const span = v * dur * duty; // distance a foot travels under the body while planted
  const feet = o.feet || [[base.fL.at[0], base.fL.at[2]], [base.fR.at[0], base.fR.at[2]]];
  const offs = o.offs || [0, 0.5];
  const n = Math.max(8, Math.round(dur * fps)) + 1, fr = [];
  for (let i = 0; i < n; i++) {
    const u = (i % (n - 1)) / (n - 1);
    const st = [0, 1].map(f => {
      const ph = (u + offs[f]) % 1;
      let a, h = 0, pitch = 0, on;
      if (ph < duty) { const k = ph / duty; a = span * (0.5 - k); on = 1; pitch = (o.heel ?? 0) * (k < 0.15 ? -(1 - k / 0.15) * 0.6 : k > 0.65 ? ((k - 0.65) / 0.35) : 0); }
      else { const k = (ph - duty) / (1 - duty); a = span * (-0.5 + smooth(k)); h = Math.sin(Math.PI * k) ** 0.8 * lift; on = 0; pitch = (o.heel ?? 0) * lerp(1, -0.6, smooth(k)); }
      return { a, h, pitch, on, ph };
    });
    const c2 = Math.cos(4 * Math.PI * (u - (o.bobPh ?? duty * 0.5))), c1 = Math.sin(2 * Math.PI * (u + offs[0]));
    const s = _P(base);
    const sw = (o.swayAxis ? o.swayAxis : side);
    s.hip = add(add(s.hip, [0, bob * c2, 0]), mul(sw, sway * c1));
    s.rot = add(s.rot, [o.lean || 0, -twist * Math.cos(2 * Math.PI * u), (o.roll ?? 2) * c1]);
    s.spine = add(s.spine, [0, twist * 1.6 * Math.cos(2 * Math.PI * u), -(o.roll ?? 2) * c1]);
    ['fL', 'fR'].forEach((k, f) => {
      const b = base[k], at = [feet[f][0] + ax[0] * st[f].a, st[f].h, feet[f][1] + ax[2] * st[f].a];
      s[k] = { ...b, at, pitch: (b.pitch || 0) + st[f].pitch };
    });
    if (o.mod) o.mod(s, u, st, Math.cos(2 * Math.PI * u));
    const p = _solve(s);
    p.c[CH.plantL] = st[0].on; p.c[CH.plantR] = st[1].on;
    fr.push(p);
  }
  const seq = new Seq(fr, dur, { loop: true }); seq.v = v; seq.dir = dir;
  for (const f of [0, 1]) { const w = gauss(fr.map(p => p.c[CH.plantL + f]), 0.8, false, true); fr.forEach((p, i) => (p.c[CH.plantL + f] = w[i])); }
  return seq;
}

// Turn a forward cycle into a sideways one: the legs run along `dir` while the chest stays mostly square.
export function sideways(s, dir, share = 0.75, o = {}) {
  const a = dir * share;
  s.yaw(a); s.center('mean');
  const ax = [Math.sin(dir), 0, Math.cos(dir)], was = [Math.sin(a), 0, Math.cos(a)];
  s.each(p => edit(p, e => {
    e.bend([0, (-a * (o.counter ?? 0.85)) / M.DEG, 0]);
    e.local('neck', [0, (-a * 0.1) / M.DEG, 0]); e.local('head', [0, (-a * 0.15) / M.DEG, 0]);
    for (const k of ['fL', 'fR']) {
      const f = e.saved[k].at, r = sub(f, [p.p[0], 0, p.p[2]]), al = r[0] * was[0] + r[2] * was[2];
      const off = sub(r, mul(was, al)); off[1] = 0;
      const at = add(add([p.p[0], f[1], p.p[2]], mul(off, o.wide ?? 1)), mul(ax, al));
      e.reach(k, at, null, e.saved[k].q);
    }
  }));
  s.dir = dir; return s;
}
