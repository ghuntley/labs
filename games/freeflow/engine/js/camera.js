// Follow camera for ground and aerial combat, plus cinematic shots for staged beats.
import { ST, STAGE } from './consts.js';
import { FEEL } from './tuning.js';
import { add, sub, scale, madd, norm, cross, mix3, len, dist } from './math.js';
import { clamp, damp, lerp, smooth } from './noise.js';

const D2R = Math.PI / 180, UP = [0, 1, 0];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

export class CameraRig {
  constructor(R) { this.R = R; this.shakeScale = 1; this.reset(); }
  reset() {
    this.yaw = 0; this.pitch = -0.18; this.dist = FEEL.camDistM; this.focus = [0, 0, 0]; this.fov = FEEL.camFovDeg;
    this.manual = 0; this.trauma = 0; this.kick = 0; this.t = 0; this.snap = true; this.cine = null; this.cineW = 0; this.shot = null;
    this.pos = [0, 5, -10]; this.target = [0, 0, 0]; this.side = 1; this.roll = 0; this.fixed = null;
    this.swingLeft = 0; this.swingCool = 0; this.pushK = 1; this.pushT = 0; this.pushAxis = null; this.locked = false; this.wasClose = 0; this.pushYaw = null; this.room = 1; this.nudge = 0; this.air = false;
  }
  /** Turn the view by hand. A locked camera stays on its target. */
  look(dx, dy) {
    if ((!dx && !dy) || this.locked) return;
    const lo = (this.air ? FEEL.camPitchMinDeg : FEEL.camLookGroundMinDeg) * D2R, hi = (this.air ? FEEL.camPitchMaxDeg : FEEL.camLookGroundMaxDeg) * D2R;
    this.yaw = wrap(this.yaw - dx);
    // Never snap back inside the limits; only refuse to go further out.
    this.pitch = clamp(this.pitch - dy, Math.min(lo, this.pitch), Math.max(hi, this.pitch));
    // The tremor of a hand on the mouse while clicking does not take over from the automatic camera.
    this.nudge += Math.hypot(dx, dy);
    if (this.nudge > FEEL.camLookTakeRad || this.manual > 0) { this.manual = FEEL.camManualHoldSec; this.swingLeft = 0; if (this.pushYaw !== null) this.pushYaw = this.yaw; }
  }
  shake(a) { if (FEEL.on.shake) this.trauma = Math.min(1, this.trauma + a); }
  punch(a = 1) { if (FEEL.on.fovKick) this.kick = Math.max(this.kick, a); }
  /** Heading the stick is relative to. */
  get forward() { return dirOf(this.yaw, 0); }
  get right() { return [-Math.cos(this.yaw), 0, Math.sin(this.yaw)]; }
  get aim() { return dirOf(this.yaw, this.pitch); }

  /** Temporary cinematic shot. fn(t) -> {pos,target,fov} */
  cut(id, dur, fn, o = {}) { if (!FEEL.on.cinematic && !o.force) return; this.shot = { id, dur, fn, t: 0, ...o }; if (o.hard) this.cineW = 1; }
  release() { this.shot = null; }

  ground(x, z) { const A = this.R.arena; if (!A) return -1e9; const h = Math.abs(x) < A.data.size / 2 && Math.abs(z) < A.data.size / 2 ? this.R.groundAt(x, z) : A.data.fn(x, z); return Math.max(h, A.data.def.water ? A.data.def.water.level : -1e9); }
  clear(p, c = FEEL.camGroundClearM) { const g = this.ground(p[0], p[2]) + c; return p[1] < g ? [p[0], g, p[2]] : p; }

  /** Raise a shot until terrain no longer hides its subject. */
  lift(t, p) {
    let up = 0;
    for (let i = 1; i < 8; i++) { const k = i / 8, q = mix3(t, p, k), g = this.ground(q[0], q[2]) + 0.5; if (q[1] < g) up = Math.max(up, (g - q[1]) / k); }
    return up ? [p[0], p[1] + Math.min(up, 30), p[2]] : p;
  }

  /** Pull the camera in front of terrain and standing props between it and the focus. */
  collide(from, to, core) {
    const d = sub(to, from), L = len(d); if (L < 0.01) return to;
    let k = 1;
    for (let i = 1; i <= 8; i++) { const t = i / 8, p = madd(from, d, t); if (p[1] < this.ground(p[0], p[2]) + 0.4) { k = Math.max(0.15, t - 0.12); break; } }
    const A = this.R.arena;
    if (A && core) for (let i = 0; i < A.data.props.length; i++) {
      const pr = A.data.props[i], m = A.masks[i]; if (!m || pr.kind === 'tree') continue;
      const reach = pr.radius * 1.6 + 1, ox = pr.x - from[0], oz = pr.z - from[2];
      if (Math.abs(ox) > L + reach || Math.abs(oz) > L + reach) continue;
      let s = 0; while (s < pr.segs && m & (1 << s)) s++;
      const top = pr.height * s / pr.segs, style = pr.style ?? pr.kind;
      const inside = t => {
        const y = from[1] + d[1] * t - A.bases[i]; if (y > top + 0.5) return false;
        const h = clamp(y / pr.height, 0, 1);
        // match the drawn silhouette, which is bulkier than the collision taper
        const prof = style === 'spire' ? lerp(1.25, 0.7, h) * 1.2 : style === 'mesa' ? lerp(1.3, 1, smooth(0, 0.3, h)) * lerp(1, pr.taper, h) * 1.2 : style === 'hoodoo' ? (h > 0.6 ? 1.3 : 0.9) : style === 'boulder' ? 1.25 : lerp(1, pr.taper, h) * 1.1;
        const rr = pr.radius * prof + 0.6, cx = from[0] + d[0] * t - pr.x, cz = from[2] + d[2] * t - pr.z;
        return cx * cx + cz * cz < rr * rr;
      };
      const d0 = Math.hypot(ox, oz);
      if (inside(0)) { // the subject is brushing the rock: only stop if the camera heads deeper in
        if (Math.hypot(from[0] + d[0] * k - pr.x, from[2] + d[2] * k - pr.z) < d0) k = Math.min(k, 0.25);
        continue;
      }
      const n = Math.ceil(L / 0.75);
      for (let j = 1; j <= n; j++) { const t = j / n; if (t >= k) break; if (inside(t)) { k = Math.max(0.12, t - 1 / n); break; } }
    }
    return this.clear(madd(from, d, k));
  }

  /** A long leap or vault: swing part of the way round behind it. */
  swing(dir, travel, kind = 'lunge') {
    if (!FEEL.on.camSwing || this.manual > 0 || this.locked) return;
    const h = Math.hypot(dir[0], dir[2]); if (h < 0.1) return;
    const to = Math.atan2(dir[0], dir[2]), d = wrap(to - this.yaw);
    let a;
    if (kind === 'vault') {
      // Orbit during the vault, turning so the arc is seen from the side.
      const most = FEEL.camVaultSwingDeg * D2R, off = Math.abs(d), away = off > Math.PI / 2 ? off - Math.PI : off;
      const gap = (Math.PI / 2 - Math.abs(away)) * (Math.sign(away) || this.side);
      a = Math.abs(gap) > 0.3 ? -Math.sign(gap) * Math.min(most, Math.abs(gap)) : (Math.abs(d) < 0.2 ? this.side : Math.sign(d)) * most;
    }
    else {
      if (travel < FEEL.camSwingMinM || this.swingCool > 0) return;
      // Leaps across the frame turn the view; leaps straight at or away from it do not.
      if (Math.abs(d) < 0.35) return;
      const max = FEEL.camSwingMaxDeg * D2R;
      a = clamp(d * FEEL.camSwingShare, -max, max) * smooth(FEEL.camSwingMinM, FEEL.camSwingMinM + 2, travel);
    }
    this.swingLeft = a; this.swingCool = FEEL.camSwingCoolSec; this.side = -this.side;
  }
  /** Turn to look across a line between two fighters. */
  across(dir) {
    if (!FEEL.on.camSwing || this.manual > 0 || this.locked || Math.hypot(dir[0], dir[2]) < 0.1) return;
    const ay = Math.atan2(dir[0], dir[2]), a = wrap(ay + Math.PI / 2 - this.yaw), b = wrap(ay - Math.PI / 2 - this.yaw);
    const d = Math.abs(a) < Math.abs(b) ? a : b;
    if (Math.abs(d) > 0.5) { this.swingLeft = d * 0.8; this.swingCool = FEEL.camSwingCoolSec; }
  }
  /** Hold a closer, lower frame for a while. */
  push(k, sec, axis) { if (!FEEL.on.camPush) return; this.pushK = k; this.pushT = sec; this.pushAxis = axis; this.pushYaw = null; }
  /** Let go of a close frame early. */
  unpush() { this.pushT = 0; }

  /**
   * s: { me, f (fighter view), foes: [{pos,f}], lock: view|null, core, aspect, partner, beat }
   */
  update(dt, realDt, s) {
    this.t += realDt;
    const R = this.R, f = s.f, me = s.me;
    this.manual -= realDt; this.nudge *= 1 - damp(4, realDt); this.swingCool -= dt; this.pushT -= dt;
    const air = f.flying > 0, vel = [f.vx, f.vy, f.vz], sp = len(vel);
    this.locked = !!s.lock; this.air = air;

    // ---- framing target
    let focus, want, autoYaw = null, autoPitch = null, turn = FEEL.camTurnK, close = 0;
    if (s.lock) {
      focus = add(me, [0, 0.45, 0]); want = air ? FEEL.camDuelDistM + 1 : FEEL.camDuelDistM;
      const to = sub(s.lock, me), L = len(to), h = Math.hypot(to[0], to[2]);
      if (h > 0.8) autoYaw = Math.atan2(to[0], to[2]) + lerp(0.6, 0.15, smooth(3, 25, L)) * this.side;
      autoPitch = clamp(Math.atan2(to[1], Math.max(h, 6)) * 0.7 - 0.1, -0.8, 0.7);
      focus = madd(focus, to, Math.min(0.4, 6 / Math.max(L, 1)) * (1 - smooth(40, 80, L) * 0.7));
      want += clamp((L - 4) * 0.16, 0, FEEL.camMaxPullM);
      if (L < 3) turn *= 0.5;
      this.swingLeft = 0;
    } else {
      // Ignore the arc of leaps and vaults so the frame stays level.
      const base = !air && s.floor !== undefined && (f.state === ST.lunge || f.state === ST.evade || f.pair > 0) ? [me[0], Math.min(me[1], s.floor) + (f.state === ST.evade ? Math.max(0, me[1] - s.floor) * 0.35 : 0), me[2]] : me;
      focus = add(base, [0, air ? FEEL.camHeightM * 0.6 : FEEL.camHeightM, 0]); want = air ? FEEL.camAirDistM : FEEL.camDistM;
      autoPitch = -(air ? FEEL.camAirPitchDeg : FEEL.camPitchDeg) * D2R; turn = 2;
      let c = [0, 0, 0], n = 0;
      for (const o of s.foes) { const L = dist(o, me); if (L < 14) { c = add(c, o); n++; } }
      if (n) {
        c = scale(c, 1 / n); const to = sub(c, me);
        const tl = Math.hypot(to[0], to[2]); focus = madd(focus, [to[0], 0, to[2]], Math.min(FEEL.camFrameWeight, 1 / Math.max(tl, 0.1)));
        want += Math.min(FEEL.camCrowdMaxM, n * FEEL.camCrowdPullM);
        if (tl > 5 && f.state === ST.free && f.combo === 0) { autoYaw = Math.atan2(to[0], to[2]); turn = 1.2; }
        if (this.snap && tl > 1) autoYaw = Math.atan2(to[0], to[2]);
        if (air) autoPitch = clamp(Math.atan2(to[1], 12) - FEEL.camAirPitchDeg * D2R, -0.6, 0.3);
      } else if (s.foes.length) {
        let best = s.foes[0]; for (const o of s.foes) if (dist(o, me) < dist(best, me)) best = o;
        const to = sub(best, me); autoYaw = Math.atan2(to[0], to[2]); turn = 1.2;
        if (air) autoPitch = clamp(Math.atan2(to[1], Math.hypot(to[0], to[2])) * 0.6 - 0.15, -0.7, 0.6);
      }
      // Push in on takedowns and beatdowns, turning to see both bodies side on.
      let k = this.pushT > 0 ? this.pushK : 1;
      if (FEEL.on.camPush && s.beat) k = Math.min(k, FEEL.camPushBeatdown);
      if (k < 1) {
        close = 1; want *= k;
        const to = s.partner ? sub(s.partner, base) : [0, 0, 0], tl = Math.hypot(to[0], to[2]);
        // Make room overhead when a body is lifted.
        const lift = air ? 0 : clamp(Math.max(to[1], me[1] - base[1]), 0, 1.6);
        want += lift * 0.7;
        focus = add(madd(base, [to[0], 0, to[2]], Math.min(0.5, 0.8 / Math.max(tl, 0.1))), [0, 0.25 + lift * 0.4, 0]);
        autoPitch = -(air ? 6 : FEEL.camPushPitchDeg) * D2R; turn = FEEL.camPushTurnK;
        // Choose the angle once, so a thrown body does not drag the view round.
        const ax = this.pushAxis && Math.hypot(this.pushAxis[0], this.pushAxis[2]) > 0.2 ? this.pushAxis : tl > 0.3 ? to : null;
        if (this.pushYaw === null && ax && Math.hypot(ax[0], ax[2]) > 0.2) {
          const ay = Math.atan2(ax[0], ax[2]), off = FEEL.camPushSideDeg * D2R;
          const opts = [ay + off, ay - off, ay + Math.PI - off, ay + Math.PI + off];
          this.pushYaw = opts.reduce((b, o) => (Math.abs(wrap(o - this.yaw)) < Math.abs(wrap(b - this.yaw)) ? o : b));
        }
        if (this.pushYaw !== null) autoYaw = this.pushYaw;
        this.swingLeft = 0;
      } else this.pushYaw = null;
    }
    if (sp > 25 && f.state === ST.free && Math.hypot(f.vx, f.vz) > 5) {
      const vy = Math.atan2(f.vx, f.vz);
      if (Math.abs(wrap(vy - this.yaw)) < 1.6 || !s.lock) { autoYaw = s.lock && autoYaw !== null ? autoYaw : vy; turn = Math.max(turn, 2.5); }
      if (air && !s.lock) autoPitch = clamp(Math.asin(clamp(f.vy / sp, -1, 1)) * 0.7 - 0.1, -1, 1);
    }
    if (this.snap) { if (autoYaw !== null) this.yaw = autoYaw; else this.yaw = f.yaw; this.pitch = autoPitch ?? -0.18; this.swingLeft = 0; }
    else if (this.manual <= 0) {
      if (Math.abs(this.swingLeft) > 1e-3) { const a = this.swingLeft * damp(FEEL.camSwingK, dt); this.yaw = wrap(this.yaw + a); this.swingLeft -= a; }
      else if (autoYaw !== null) this.yaw = wrap(this.yaw + wrap(autoYaw - this.yaw) * damp(turn, dt));
      if (autoPitch !== null) this.pitch += (autoPitch - this.pitch) * damp(s.lock ? turn * 0.7 : turn, dt);
    } else this.swingLeft = 0;
    if (f.state === ST.free) focus = madd(focus, vel, Math.min(0.08, FEEL.camLookaheadM * 2 / Math.max(sp, 1)));
    const portrait = s.aspect < 1 ? 1 + (1 - s.aspect) * 0.9 : 1;
    want = (want + (f.state === ST.free ? smooth(20, 80, sp) * 2 : 0)) * portrait;
    if (this.snap || dist(focus, this.focus) > 60) { this.focus = focus; this.dist = want; }
    else if (s.lock) {
      // follow faster at speed so the hero never leaves the frame
      this.focus = mix3(this.focus, focus, damp(18 + sp * 0.5, dt));
      const lag = sub(this.focus, focus), ll = len(lag); if (ll > 1.5) this.focus = madd(focus, lag, 1.5 / ll);
      this.dist += (want - this.dist) * damp(FEEL.camZoomK, dt);
    } else {
      // Hold still through close exchanges and catch up on long leaps.
      const to = sub(focus, this.focus), L = len(to);
      const k = FEEL.camFollowK * (close ? 1.2 : lerp(0.35, 1.6, smooth(0, FEEL.camDeadM * 3, L))) + (f.state === ST.free ? sp * 0.5 : 0);
      this.focus = madd(this.focus, to, damp(k, dt));
      const lag = sub(this.focus, focus), ll = len(lag), most = FEEL.camMaxLagM * (this.wasClose > 0 || close ? 1.8 : 1);
      if (ll > most) this.focus = madd(focus, lag, most / ll);
      this.dist += (want - this.dist) * damp(close || this.wasClose > 0 ? FEEL.camPushK : FEEL.camZoomK, dt);
    }
    this.wasClose = close ? 0.8 : Math.max(0, (this.wasClose ?? 0) - dt);
    const fw = dirOf(this.yaw, this.pitch), rt = this.right;
    const sh = s.lock ? FEEL.camDuelSideM * 0.5 * this.side : FEEL.camShoulderM;
    let tgt = madd(this.focus, rt, sh * 0.5);
    let pos = add(madd(madd(this.focus, fw, -this.dist), rt, sh), [0, s.lock ? 0.54 : 0, 0]);
    const eye = add(me, [0, 0.5, 0]), full = dist(eye, pos);
    const free = pos; pos = this.collide(eye, pos, s.core);
    // Pull in at once when blocked, ease back out when clear.
    const room = clamp(dist(eye, pos) / Math.max(full, 0.01), 0, 1);
    this.room = this.snap || room < this.room ? room : this.room + (room - this.room) * damp(5, realDt);
    if (this.room < room - 0.005) pos = this.clear(mix3(eye, free, this.room));
    // Squeezed against rock: drift round to the open side.
    if (this.manual <= 0 && dist(eye, pos) < full * 0.6) {
      if ((this.probe = (this.probe ?? 0) - realDt) <= 0) {
        this.probe = 0.25; this.dodge = 0; let best = dist(eye, pos) + 0.5;
        for (const a of [0.8, -0.8, 1.6, -1.6]) { const r = dist(eye, this.collide(eye, madd(this.focus, dirOf(this.yaw + a, this.pitch), -this.dist), s.core)); if (r > best) { best = r; this.dodge = Math.sign(a); } }
        if (this.dodge && s.lock) { this.side = -this.side; this.probe = 2; }
      }
      if (this.dodge && !s.lock) this.yaw = wrap(this.yaw + this.dodge * 2.2 * dt);
    }
    let fov = (s.lock ? 55 : FEEL.camFovDeg) + FEEL.camFovBoostDeg * smooth(25, 80, sp) * (FEEL.on.fovKick ? 1 : 0.3);
    this.fov = this.snap ? fov : this.fov + (fov - this.fov) * damp(FEEL.camFovK, dt);
    fov = this.fov;

    // ---- cinematic override
    let c = null;
    if (this.fixed) c = this.fixed(this.t);
    else if (this.shot) {
      const sh = this.shot; sh.t += dt;
      if (sh.t > sh.dur) { this.shot = null; if (sh.cutOut) this.cineW = 0; }
      else {
        c = sh.fn(sh.t, sh);
        if (!c.raw && dist(c.pos, c.target) < 30) {
          // Swing a close shot around its subject until no rock is in the way.
          const o = c.subject ?? c.target, swing = a => { const d = sub(c.pos, o), cs = Math.cos(a), sn = Math.sin(a); return [o[0] + d[0] * cs + d[2] * sn, c.pos[1], o[2] + d[2] * cs - d[0] * sn]; };
          const room = a => { const q = swing(a); return dist(o, this.collide(o, q, s.core)) / Math.max(dist(o, q), 0.01); };
          if (sh.swing === undefined) {
            let best = -1;
            for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) { const r = room(a); if (r > best + 0.05) { best = r; sh.swing = a; } if (r > 0.95) break; }
            if (best < 0.6 && !sh.force) { this.shot = null; this.cineW = 0; c = null; }
          }
          if (c) c = { ...c, pos: this.collide(o, swing(sh.swing), s.core) };
        }
      }
    }
    if (c) { c = { ...c, pos: c.raw ? c.pos : c.low ? this.clear(c.pos, 0.25) : this.lift(c.target, this.clear(c.pos)) }; this.cine = c; }
    const goal = c ? 1 : 0;
    this.cineW = this.fixed || (this.snap && c) ? 1 : this.cineW + (goal - this.cineW) * damp(c ? (this.shot?.k ?? FEEL.cineBlendK) : FEEL.cineBlendK * 0.7, realDt);
    if (!c && this.cineW < 0.01) { this.cineW = 0; this.cine = null; }
    if (this.cine && this.cineW > 0) {
      const w = this.cineW * this.cineW * (3 - 2 * this.cineW);
      pos = mix3(pos, this.cine.pos, w); tgt = mix3(tgt, this.cine.target, w); fov = lerp(fov, this.cine.fov ?? 50, w);
    }
    this.snap = false;

    // ---- shake
    this.trauma = Math.max(0, this.trauma - FEEL.traumaDecayPerSec * realDt);
    this.kick *= 1 - damp(FEEL.fovKickDecay, realDt);
    const a = this.trauma * this.trauma * this.shakeScale, T = this.t * FEEL.shakeFreqHz;
    const nz = o => Math.sin(T + o) * 0.6 + Math.sin(T * 1.73 + o * 3) * 0.4;
    const view = norm(sub(tgt, pos)), right = norm(cross(view, UP)), up = cross(right, view);
    const L = Math.max(2, dist(pos, tgt));
    pos = add(pos, add(scale(right, nz(1) * a * FEEL.shakeMaxM), scale(up, nz(7) * a * FEEL.shakeMaxM)));
    const ang = a * FEEL.shakeMaxDeg * D2R * L;
    tgt = add(tgt, add(scale(right, nz(3) * ang), scale(up, nz(5) * ang)));
    const roll = (this.cine?.roll ?? 0) * this.cineW + nz(11) * a * 0.02;
    R.cam.pos = pos; R.cam.target = tgt; R.cam.fov = fov - this.kick * FEEL.fovKickDeg; R.cam.up = norm(add(UP, scale(right, roll)));
    this.pos = pos; this.target = tgt;
    R.focus = this.cineW > 0.5 && this.cine ? this.cine.target : me;
    R.shadowRange = clamp(dist(pos, R.focus) * 2.2, 8, 45);
  }
}

// ---------- shot library ----------
const flat = v => { const h = Math.hypot(v[0], v[2]); return h > 1e-3 ? [v[0] / h, 0, v[2] / h] : [0, 0, 1]; };
const sideOf = v => { const f = flat(v); return [-f[2], 0, f[0]]; };
const orbit = (c, ang, r, h) => [c[0] + Math.sin(ang) * r, c[1] + h, c[2] + Math.cos(ang) * r];

export const SHOTS = {
  /** Two-shot from the side, wide enough for both. */
  pair(a, b, o = {}) { const side = o.side ?? 1; return t => { const A = a(), B = b(), m = mix3(A, B, o.bias ?? 0.5), d = sub(B, A), L = Math.max(len(d), 2), s = scale(sideOf(d), side);
    const r = Math.max(o.min ?? 4.5, L * (o.k ?? 1.0) + 3); return { pos: add(madd(madd(m, s, r), flat(d), (o.along ?? -0.2) * r + t * (o.drift ?? 0.3)), [0, (o.up ?? 0.1) * r, 0]), target: m, fov: o.fov ?? 50, roll: o.roll }; }; },
  orbit(a, o = {}) { let a0 = o.a0; return t => { const A = a(); a0 ??= o.yaw?.() ?? 0; const r = lerp(o.r ?? 4, o.r1 ?? o.r ?? 4, smooth(0, o.dur ?? 2, t)); return { pos: orbit(A, a0 + t * (o.speed ?? FEEL.cineOrbitRadPerSec), r, o.h ?? 0.2), target: add(A, [0, o.look ?? 0.3, 0]), fov: o.fov ?? 45, roll: o.roll }; }; },
  /** The last blow: low, close and tilted, circling the pair. */
  final(a, b, o = {}) {
    let a0 = null, m = null, last = 0, r = 0, landed = 0, tilt = 1;
    const side = o.side ?? 1, sc = o.scale ?? 1, roll = (o.roll ?? FEEL.finalRollDeg) * D2R;
    return t => {
      const A = a(), B = b(), d = sub(B, A), L = Math.hypot(d[0], d[2]), dt = Math.max(0, t - last);
      // Look across the line of the blow and drift round toward the hero's front.
      if (a0 === null) {
        a0 = Math.atan2(d[0], d[2]) + side * 1.75;
        // Tilt the horizon so a hero leaping down from above stays inside the frame.
        const right = cross([-Math.sin(a0), 0, -Math.cos(a0)], UP), onRight = d[0] * right[0] + d[2] * right[2] < 0;
        tilt = Math.abs(d[1]) > 0.2 ? ((d[1] < 0) === onRight ? -1 : 1) : side;
      }
      // Frame the pair evenly on the way in, then stay with the hero as the victim is thrown clear.
      if (o.landed ? o.landed() : L < 1.2) landed = Math.min(1, landed + dt * 8);
      const goal = mix3(A, B, lerp(0.45, Math.min(0.45, 1.0 / Math.max(L, 0.5)), landed));
      goal[1] = lerp((A[1] + B[1]) / 2, Math.min(A[1], B[1]) + Math.abs(A[1] - B[1]) * 0.5, landed) + 0.1;
      m = m ? mix3(m, goal, damp(lerp(30, 14, landed), dt)) : goal; last = t;
      const fit = lerp(Math.max(L * 0.75, Math.abs(d[1]) * 1.1) + 1.3 * sc, FEEL.finalDistM * sc + clamp(L - 1, 0, 3) * 0.15, landed);
      const want = Math.max(FEEL.finalDistM * sc, fit) * (1 + t * 0.1);
      r = r ? r + (want - r) * damp(16, dt) : want;
      return { pos: orbit(m, a0 - t * FEEL.finalOrbitRadPerSec * side, r, FEEL.finalHeightM), target: m, subject: m, fov: FEEL.finalFovDeg, roll: Math.tan(roll) * tilt, low: true };
    };
  },
  /** Over a's shoulder toward b. */
  over(a, b, o = {}) { return t => { const A = a(), B = b(), d = norm(sub(B, A)), s = scale(sideOf(d), o.side ?? 1); const back = (o.back ?? 3.5) + t * (o.push ?? 0);
    return { pos: add(madd(madd(A, d, -back), s, o.off ?? 1.3), [0, o.up ?? 0.6, 0]), subject: A, target: mix3(A, B, o.bias ?? 0.6), fov: o.fov ?? 55, roll: o.roll }; }; },
};

/** Chooses shots for director beats. Returns a shot descriptor or null. */
export function stageShot(kind, beat, H, V, info) {
  const P = v => () => v.anim.pos;
  switch (kind) {
    case STAGE.opening:
      if (beat === 0) return { id: 'o0', fn: t => t < 0.7 ? SHOTS.orbit(P(V), { yaw: () => V.anim.yaw + 0.5, r: 3.6, r1: 3, h: 0.1, look: 0.35, speed: 0.4, dur: 0.7, fov: 40 })(t) : SHOTS.over(P(H), P(V), { back: 3.4, off: 1.0, up: 0.4, bias: 0.25, push: -1, fov: 50 })(t - 0.7), hard: true };
      if (beat === 1) return { id: 'o1', fn: t => { const m = info.anchor, d = flat(info.axis ?? sub(V.anim.pos, H.anim.pos)), s = sideOf(d); return { pos: add(madd(madd(m, s, 7), d, -14 + t * 10), [0, -1, 0]), target: mix3(H.anim.pos, m, Math.min(1, 0.3 + t * 1.2)), fov: 70 }; }, hard: true };
      return { id: 'o2', fn: SHOTS.pair(P(H), P(V), { min: 6, k: 0.9, up: -0.1, fov: 55, roll: 0.08 }), hard: true };
    case STAGE.crater:
      if (beat === 0) return { id: 'c0', fn: SHOTS.over(P(H), P(V), { back: 6, off: 2, up: 1, bias: 0.3, fov: 60 }), k: 8 };
      if (beat === 1) return { id: 'c1', fn: SHOTS.pair(P(H), P(V), { min: 6, k: 1.3, up: -0.2, fov: 55 }), hard: true };
      if (beat === 2) return { id: 'c2', fn: () => ({ pos: add(H.anim.pos, [3, 9, 3]), target: add(H.anim.pos, [0, -6, 0]), fov: 70 }), hard: true };
      if (beat === 3) return { id: 'c3', fn: SHOTS.orbit(P(H), { r: 22, r1: 30, h: 26, speed: 0.3, dur: 1, fov: 60 }), hard: true };
      if (beat === 4) return { id: 'c4', fn: t => { const A = H.anim.pos; return { pos: orbit(A, 0.6 + t * 0.15, 34, 30 + t * 6), target: add(A, [0, 10, 0]), fov: 62 }; }, k: 3 };
      return { id: 'c5', fn: SHOTS.orbit(P(H), { r: 9, h: 3, speed: 0.2, fov: 55 }), hard: true };
    case STAGE.standoff:
      if (beat === 0) return { id: 's0', fn: t => { const A = H.anim.pos, d = flat(sub(V.anim.pos, A)); return { pos: add(madd(madd(A, d, 3.4 - t * 0.3), sideOf(d), 1.4), [0, 0.5, 0]), target: add(A, [0, -0.2, 0]), fov: 45 }; }, hard: true };
      if (beat === 1) return { id: 's1', fn: SHOTS.over(P(H), P(V), { back: 3.8, off: 1.2, up: 0.6, bias: 0.5, fov: 50, push: -0.08 }), hard: true };
      if (beat === 2) return { id: 's2', fn: SHOTS.orbit(P(H), { yaw: () => H.anim.yaw + 0.9, r: 5.5, r1: 4, h: 0.2, look: 0.5, speed: -0.35, dur: 2.5, fov: 50 }), hard: true };
      return { id: 's3', fn: SHOTS.over(P(H), P(V), { back: 4.5, off: 1.4, up: 0.4, fov: 55 }) };
    case STAGE.finale:
      if (beat === 0) return { id: 'f0', fn: SHOTS.pair(P(H), P(V), { min: 10, k: 0.9, fov: 55 }), k: 5 };
      if (beat === 1) return { id: 'f1', fn: t => { const A = H.anim.pos, B = V.anim.pos, d = norm(sub(B, A)), s = sideOf(d); return t < 0.9 ? { pos: add(madd(madd(A, d, 4.5 - t), s, 3), [0, 0.8, 0]), target: A, fov: 50 } : { pos: add(madd(madd(A, d, -8), s, 3.5), [0, 3, 0]), target: mix3(A, B, 0.6), fov: 60 }; }, hard: true };
      if (beat === 2) return { id: 'f2', fn: SHOTS.pair(P(H), P(V), { min: 14, k: 1.05, along: -0.25, up: 0.1, drift: 2, fov: 60 }), hard: true };
      if (beat === 3) return { id: 'f3', fn: SHOTS.pair(P(H), P(V), { min: 20, k: 0.9, along: -0.2, up: 0.2, bias: 0.6, fov: 62 }), hard: true };
      return { id: 'f4', fn: t => { const A = info.anchor; return { pos: orbit(A, 1 + t * 0.1, 90 + t * 60, 60 + t * 70), target: A, fov: 60 }; }, hard: true };
  }
  return null;
}
