// Locomotion transitions mixed into Animator: setting off and pulling up with
// captured steps paced by the ground covered, and entering a gait where its feet match the body's.
import { clamp, damp, smooth, wrap } from './math.js';
import { B, NB, Pose, Skel } from './skeleton.js';
import { TUNE as T } from './tuning.js';

const SK = new Skel(), TMP = new Pose(), _q = new Float64Array(4);
const FEET = [B.footL, B.footR, B.shinL, B.shinR];
const NPH = 24;

// Where the feet and knees are relative to the hips, sampled through a clip.
function legs(c) {
  if (c.legs) return c.legs;
  const n = c.loop ? NPH : Math.max(8, Math.round(c.dur * 20)), o = new Float32Array((n + 1) * 12);
  for (let i = 0; i <= n; i++) {
    SK.fk(c.sample((i / n) * c.dur * (c.loop ? 0.9999 : 1), TMP, false));
    for (let j = 0; j < 4; j++) for (let d = 0; d < 3; d++) o[i * 12 + j * 3 + d] = SK.wp[FEET[j] * 3 + d] - (d === 1 ? 0 : SK.wp[d]);
  }
  return (c.legs = { n, o });
}
const _now = new Float32Array(12);
function legsNow(sk, k) {
  for (let j = 0; j < 4; j++) for (let d = 0; d < 3; d++) _now[j * 3 + d] = (sk.wp[FEET[j] * 3 + d] - (d === 1 ? 0 : sk.wp[d])) / k;
  return _now;
}
function apart(L, i, now, flip) {
  let e = 0;
  for (let j = 0; j < 4; j++) {
    const s = (i * 12) + (flip ? j ^ 1 : j) * 3, w = j < 2 ? 1 : 0.5;
    const x = (flip ? -L.o[s] : L.o[s]) - now[j * 3], y = L.o[s + 1] - now[j * 3 + 1], z = L.o[s + 2] - now[j * 3 + 2];
    e += (x * x * 0.5 + y * y + z * z) * w;
  }
  return e;
}
// Fraction of the clip at which `d` has been covered.
function curveFind(C, d) {
  const n = C.length - 1;
  if (d <= C[0]) return 0;
  for (let i = 0; i < n; i++) if (C[i + 1] >= d) return (i + (d - C[i]) / Math.max(1e-6, C[i + 1] - C[i])) / n;
  return 1;
}
const total = c => c.m.go[c.m.go.length - 1];
// When a stop has all but arrived.
function arrived(c) { return (c.arr ??= curveFind(c.m.go, total(c) - 0.04) * c.dur); }

export const gaiting = {
  // Which foot to set off on: the mid-stance of a gait whose legs sit closer to the body's.
  matchPhase(c) {
    const L = legs(c), now = legsNow(this.sk, this.k);
    const e0 = apart(L, Math.round(0.3 * L.n), now, false), e1 = apart(L, Math.round(0.8 * L.n), now, false);
    return Math.abs(e0 - e1) < 0.002 ? this.phase : e0 < e1 ? 0.3 : 0.8;
  },
  gaitClip(list, speed) {
    let best = null, bd = 1e9;
    for (const n of list) { const c = this.clip(n); if (!c) continue; const d = Math.abs((c.m.v || 1.5) * this.k - speed); if (d < bd) { bd = d; best = c; } }
    return best;
  },
  // Distance left on a path being walked, or -1.
  left(a) {
    const G = a.goal, p = a.path; if (!G || !p?.length || G.soft || !a.pos) return -1;
    let d = Math.hypot(p[0][0] - a.pos[0], p[0][2] - a.pos[2]);
    for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]);
    return Math.max(0, d - (G.within ?? 0.15));
  },
  transitClip(kind, v) {
    const f = this.build === 'f';
    if (v > T.runTransitMps) return this.clip(kind + '_run') || this.clip(kind + '_jog');
    if (v > T.jogTransitMps) return this.clip(kind + '_jog');
    return this.pick(f && kind + '_walk_f', kind + '_walk');
  },
  // Speed the actor is about to reach.
  aimSpeed(a) {
    if (a.goal?.speed) return a.goal.speed;
    const f = a.f, M = this.ctx.g?.combat?.tune?.move;
    if (f && M && a.ctrl && !f.arch) {
      const inp = f.input || this.ctx.g.input, mag = inp ? clamp(Math.hypot(inp.mx || 0, inp.my || 0), 0, 1) : 1;
      return Math.max(this.rawSpeed, (f.walkOnly ? M.walkMps * (M.walkOnlyMul || 1) : M.jogMps) * (f.speedMul || 1) * (mag || 1));
    }
    return Math.max(this.rawSpeed, this.rawSpeed + Math.max(0, this.acc) * 0.15);
  },

  // Called once a frame before the base pose is built. started/stopped: movement began or ended this frame.
  transit(dt, a, set, ok, started, stopped) {
    let X = this.tr;
    const free = ok && T.transitions && this.lod < 2 && !this.fresh && !this.posed && !this.actClip && !this.auto && a.data?.steps !== false && Math.abs(this.grade) < 0.15;
    const k = this.k, md = a.moveDir;
    const off = md && (md[0] || md[2]) ? Math.abs(wrap(Math.atan2(md[0], md[2]) - (a.yaw || 0))) : 0;
    if (X && (!free || (X.kind === 'go' && (!this.moving || off > (a.goal ? 1.2 : 0.7))) || (X.kind === 'halt' && started) || (X.kind === 'halt' && !X.done && a.goal && a.goal !== X.goal))) {
      if (X.kind === 'halt' && this.moving) { this.phase = this.matchPhase(this.gaitClip(set?.f || [], this.rawSpeed) || X.clip); this.moveW = Math.max(this.moveW, 0.5); }
      this.endTransit(X.kind === 'go' && this.moving ? 0.15 : 0.2); X = null;
    }
    if (!free) return;
    if (started && !X && this.moveW < 0.3 && off < (a.goal ? 1.0 : 0.5)) {
      const v = this.aimSpeed(a), left = this.left(a), c = this.transitClip('go', v);
      // a body thrown straight into full speed has no time to gather itself
      if (c && v > 0.7 && (a.goal || this.rawSpeed < 1.2) && (left < 0 || left > total(c) * k + 0.3)) {
        const L = legs(c), now = legsNow(this.sk, k), i = Math.round(L.n * 0.5);
        const e0 = apart(L, i, now, false), e1 = apart(L, i, now, true);
        const flip = Math.abs(e0 - e1) < 0.004 ? this.rand() < 0.5 : e1 < e0;
        X = this.tr = { kind: 'go', clip: c, t: 0, flip, d: 0, w: 0, r: 1.2 };
      }
    } else if (!X && this.moving && this.moveW > 0.8 && Math.abs(this.dir) < 0.5) {
      const left = this.left(a);
      if (left >= 0 && a.path.length === 1) {
        const c = this.transitClip('halt', Math.max(this.peakV || 0, this.rawSpeed));
        if (c) {
          const rem = left / k, len = total(c);
          // no earlier than the path itself begins to slow, since scripts often walk on in short legs
          if (rem < len - 0.05 && rem > 0.25 && left < Math.max(T.haltWithinM, (a.goal.speed || 0) / 3)) {
            // step into the stop where its legs agree with the gait's, or regardless once little is left
            const L = legs(c), now = legsNow(this.sk, k); let best = null;
            for (const s of [0.85, 1, 1.15]) {
              const u = curveFind(c.m.go, len - rem / s); if (u <= 0) continue;
              const i = Math.round(u * L.n);
              for (const flip of [false, true]) { const e = apart(L, i, now, flip) + Math.abs(s - 1) * 0.1; if (!best || e < best.e) best = { e, u, s, flip }; }
            }
            if (best && (best.e < T.haltMatch || rem < T.haltLatestM)) { X = this.tr = { kind: 'halt', clip: c, t: best.u * c.dur, flip: best.flip, s: best.s, done: false, r: 1, goal: a.goal }; this.cut = 0.18; }
          }
        }
      }
    } else if (stopped && !X && this.moveW > 0.8 && Math.abs(this.dir) < 0.6 && (this.haltV0 || 0) > 1) {
      // pulled up without warning: take the last steps of a stop from wherever the legs fit
      const v = this.haltV0, c = this.transitClip('halt', v);
      if (c) {
        const L = legs(c), now = legsNow(this.sk, k), end = arrived(c); let best = null;
        for (let t = Math.max(0, end - 0.45); t <= end - 0.15; t += 0.05) for (const flip of [false, true]) {
          const e = apart(L, Math.round((t / c.dur) * L.n), now, flip) + (end - t) * 0.1;
          if (!best || e < best.e) best = { e, t, flip };
        }
        if (best) { X = this.tr = { kind: 'halt', clip: c, t: best.t, flip: best.flip, s: 1, done: true, rate: v > T.jogTransitMps ? 1.4 : 1.25 }; this.cut = 0.14; }
      }
    }
    if (!X) return;
    const c = X.clip, G = c.m.go;
    if (X.kind === 'go') {
      X.d += (this.rawSpeed * dt) / k;
      const want = curveFind(G, X.d) * c.dur;
      X.r = damp(X.r, clamp((want - X.t) / Math.max(dt, 1e-3), 0.6, T.goRateMax), 40, dt); X.t += dt * X.r;
      if (X.t >= c.dur - T.goOutSec) {
        // hand over to the cycle at the matching phase
        const g = this.gaitClip(set.f, Math.max(this.rawSpeed, 1));
        this.phase = this.matchPose(g, X);
        this.endTransit(0.22); this.handT = 0.4;
      }
    } else {
      if (!X.done) {
        const left = this.left(a);
        if (!this.moving || left < 0 || this.rawSpeed === 0) X.done = true;
        else {
          const want = curveFind(G, total(c) - left / k / X.s) * c.dur;
          X.r = damp(X.r, clamp((want - X.t) / 0.06, 0.5, 1.8), 20, dt); X.t += dt * X.r;
        }
      }
      if (X.done) { this.moveW = 0; X.r = damp(X.r || X.rate || 1.15, X.rate || 1.15, 10, dt); X.t += dt * X.r; }
      if (Math.abs(this.dyaw) > 0.02 && X.done && X.t > arrived(c) - 0.1) this.endTransit(0.2);
      else if (X.t >= c.dur) this.endTransit(0.25);
    }
  },
  // Phase of a cycle that continues a transition: legs in the same place and moving the same way.
  matchPose(c, X) {
    if (!c) return this.phase;
    const L = legs(c), back = 0.08;
    SK.fk(this.sampleTransit(X, this.tmp3, X.t - back)); const was = (this.wasLegs ||= new Float32Array(12)); was.set(legsNow(SK, 1));
    SK.fk(this.sampleTransit(X, this.tmp3)); const now = legsNow(SK, 1), j = Math.max(1, Math.round((back / c.dur) * L.n)); let best = 0, be = 1e9;
    for (let i = 0; i < L.n; i++) { const e = apart(L, i, now, false) + apart(L, (i - j + L.n) % L.n, was, false) * 0.5; if (e < be) { be = e; best = i; } }
    return best / L.n;
  },
  endTransit(fade) { if (this.tr) { this.tr = null; this.cut = Math.max(this.cut ?? 0, fade); } },
  sampleTransit(X, out, t = X.t) { X.clip.sample(t, out, true); if (X.flip) out.mirror(); return out; },
  // Lay the transition over the pose built so far.
  showTransit(dt, P, base) {
    const X = this.tr; if (!X) return;
    const S = this.sampleTransit(X, (this.trPose ||= new Pose())), c = X.clip;
    let w;
    if (X.kind === 'go') { X.w = Math.min(1, X.w + dt / T.goInSec); w = smooth(X.w); }
    else {
      // settle into the body's own stance over the tail
      const end = arrived(c); w = 1 - smooth((X.t - end) / Math.max(0.2, c.dur - end));
      if (this.moveW > 0 && base) { base.sample(this.baseT, this.tmp3, false); P.copy(this.tmp3); }
    }
    // a character's own carriage shows through
    const own = this.style.walk ? (this.style.carriage ?? 0.4) : 0;
    if (own > 0) {
      const M = (this.ownMask ||= Float32Array.from({ length: NB }, (_, b) => (b > 0 && b < 14 ? 1 - own : 1)));
      for (let d = 0; d < 3; d++) P.p[d] += (S.p[d] - P.p[d]) * w;
      P.blend(S, w, M, false);
      for (let i = 14; i < 16; i++) P.c[i] += (S.c[i] - P.c[i]) * w;
    } else P.blend(S, w);
  },
};
