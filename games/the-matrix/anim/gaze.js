// Eyes, mixed into Animator. Gaze is held on a point in the world, so the eyes stay on it while the head
// moves, and travels between points in quick jumps whose length sets their duration. On a face it moves
// between the eyes and the mouth; with nothing to look at it rests here and there about the room.
// Also keeps the turns a body makes by itself modest while a shot is framed on it.
import { clamp, damp, smooth, wrap, qrot, qirot, qaxis, noise } from './math.js';
import { CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { faceRig } from './facerig.js';
import { TUNE as T } from './tuning.js';

const _q = new Float64Array(4), _v = new Float64Array(3), _e = new Float64Array(3), _d = new Float64Array(3);
// Places on a face, in metres across and up from between the eyes.
const SPOTS = [[0.032, 0], [-0.032, 0], [0, -0.068], [0, -0.012], [0.03, -0.035], [-0.03, -0.035]];
// Loops in which the head only wanders.
const AMBLE = /^(idle(?!_tense)|talk|listen|arms_crossed|hands_hips|sit(_[2-5]|_f[2-5]?|_nervous)?$|sit_talk)/;
// How restless the eyes are in each mood.
const DART = { fear: 1.8, angry: 0.8, rage: 0.7, focus: 0.6, surprise: 0.6, awe: 0.7, sad: 0.7, grief: 0.8, effort: 0.6 };

// Unchanged up to `knee`, then easing toward `max`.
export const soft = (x, knee, max) => { const a = Math.abs(x); if (a <= knee) return x; const r = max - knee; return Math.sign(x) * (knee + r * Math.tanh((a - knee) / r)); };

export const gazing = {
  // Is a camera placed by hand on this scene?
  inShot(a) {
    const g = this.ctx.g; if (!T.holdFrame || !g || a.data?.roam) return false;
    return !!g.cine || (!!g.cam?.mode && g.cam.mode !== 'follow');
  },
  // Which way the camera lies from this head, in the body's frame (radians, + to the left), or 0.
  camSide() {
    const c = this.ctx.g?.cam?.pos; if (!c) return 0;
    this.toModel(c[0], c[1], c[2], _v, 0);
    return Math.atan2(_v[0] - this.sk.wp[HEAD * 3], _v[2] - this.sk.wp[HEAD * 3 + 2]);
  },
  // Is the head only following an everyday loop?
  ambling() { return this.lod < 2 && !this.dead && !this.gun && !this.moving && !this.seatOver && !this.full && !this.strainOn && AMBLE.test(this.baseName || ''); },
  // Keep the wandering of an idle or listening head near the facing the shot gave it, and its tilt within reason.
  holdHead(dt, a, P) {
    const can = this.ambling() && !this.shifted && !a.data?.roam;
    const shot = can && this.inShot(a), snap = this.fresh || this.cutT === 0, free = 1 - (this.addOn ? 0 : clamp(this.layerW || 0, 0, 1));
    // outside a shot only the widest swings are reined in, a little more for someone in conversation
    const on = T.holdFrame && can;
    const w = on ? free : 0;
    this.heldW = snap ? w : damp(this.heldW || 0, w, 6, dt);
    const lim = shot ? T.shotWanderRad : a.speaking || this.lisW > 0.1 ? T.talkWanderRad : T.idleWanderRad;
    if (on) this.heldMax = snap || !this.heldMax ? lim : damp(this.heldMax, lim, 6, dt);
    const lw = can && T.gaze ? free : 0;
    this.levelW = snap ? lw : damp(this.levelW || 0, lw, 6, dt);
    const sk = this.sk; let moved = false;
    if (this.heldW > 0.01) {
      const W = this.heldW, fwd = (this.lag || 0) + (this.shiftYaw || 0), max = this.heldMax;
      // part of a wide turn of the chest comes back too
      qrot(_v, 0, sk.wq, UCHEST * 4, 0, 0, 1);
      const cy = wrap(Math.atan2(_v[0], _v[2]) - fwd), cc = (soft(cy, max * 0.4, max * 0.8) - cy) * W;
      if (Math.abs(cc) > 1e-3) for (const b of [CHEST, UCHEST]) { qaxis(_q, 0, 0, 1, 0, cc / 2); sk.addWorld(P, b, _q); sk.fk(P, b, 14); }
      qrot(_v, 0, sk.wq, HEAD * 4, 0, 0, 1);
      const hy = wrap(Math.atan2(_v[0], _v[2]) - fwd), hc = (soft(hy, max * 0.5, max) - hy) * W;
      if (Math.abs(hc) > 1e-3) {
        qaxis(_q, 0, 0, 1, 0, hc * 0.4); sk.addWorld(P, NECK, _q); sk.fk(P, NECK, 6);
        qaxis(_q, 0, 0, 1, 0, hc * 0.6); sk.addWorld(P, HEAD, _q); sk.fk(P, HEAD, 6);
      }
      moved = Math.abs(hc) + Math.abs(cc) > 1e-3;
    }
    if (this.levelW > 0.01 && !this.addOn) {
      // people hold their heads nearly level, the more so when attending to someone
      qrot(_v, 0, sk.wq, HEAD * 4, 1, 0, 0); qrot(_d, 0, sk.wq, HEAD * 4, 0, 0, 1);
      const roll = Math.asin(clamp(_v[1] / Math.max(0.3, Math.hypot(_d[0], _d[2])), -1, 1));
      const att = smooth(this.lookW || 0), max = T.headRollRad * (1 - 0.4 * att);
      const c = (soft(roll * (1 - 0.4 * att), max * 0.4, max) - roll) * this.levelW;
      if (Math.abs(c) > 1e-3) {
        qaxis(_q, 0, _d[0], _d[1], _d[2], c * 0.4); sk.addWorld(P, NECK, _q); sk.fk(P, NECK, 6);
        qaxis(_q, 0, _d[0], _d[1], _d[2], c * 0.6); sk.addWorld(P, HEAD, _q); sk.fk(P, HEAD, 6);
        moved = true;
      }
    }
    return moved;
  },
  // Where the turn toward a target is measured from. Attending heads are steered in absolute terms, so motion in
  // the clip underneath cannot drag them off; a little of that motion is let through.
  // -> [yaw, pitch] of the origin, then [yaw, pitch] to add to the result.
  steadyHead(dt, hy, hp) {
    const H = (this.steady ||= new Float64Array(10));
    const on = T.gaze && this.ambling() ? 1 - (this.addOn ? 0 : clamp(this.layerW || 0, 0, 1)) : 0;
    if (this.fresh || !H[4]) { H[6] = hy; H[7] = hp; H[5] = on; H[4] = 1; }
    const k0 = H[5];
    H[5] = Math.abs(on - H[5]) < 0.002 ? on : damp(H[5], on, 4, dt);
    H[8] = hy * (H[5] - k0); H[9] = hp * (H[5] - k0); // how far the origin moved
    H[6] = damp(H[6], hy, 1, dt); H[7] = damp(H[7], hp, 1, dt);
    const k = H[5], keep = this.upW > 0.3 || this.lisW > 0.3 ? T.headGiveTalkRad : T.headGiveRad;
    H[0] = hy * (1 - k); H[1] = hp * (1 - k);
    H[2] = (soft((hy - H[6]) * 0.5, keep * 0.5, keep) - hy) * k; H[3] = (soft((hp - H[7]) * 0.5, keep * 0.5, keep) - hp) * k;
    return H;
  },
  // How far the head may turn by itself toward someone in a framed shot. `to` and `from` are in the chest's frame.
  shotTurn(to, from) {
    let d = soft(to - from, T.shotGlanceRad * 0.5, T.shotGlanceRad);
    // never further round than a three-quarter view, unless the shot already had the face turned away
    const c = this.camSide();
    qrot(_v, 0, this.sk.wq, UCHEST * 4, 0, 0, 1);
    const off = wrap(Math.atan2(_v[0], _v[2]) + from - c), lim = Math.max(T.shotFaceRad, Math.abs(off));
    if (Math.abs(off) < 1.8 && Math.abs(off + d) > lim) d = clamp(off + d, -lim, lim) - off;
    return from + d;
  },

  // Remember what the eyes are on. tgt: world point or null; who: the actor looked at, if any.
  gazeOn(tgt, w, who) {
    const G = (this.gz ||= { y: 0, p: 0, fy: 0, fp: 0, st: 1, sd: 0.05, ty: 0, tp: 0, hold: 0.3 + this.rand(), ox: 0, oy: 0, spot: 3, iy: 0, ip: 0, dist: 4, conv: 0, tgt: [0, 0, 0], w: 0, who: null, init: false, drift: this.rand() * 50, away: 0, micro: 0.5, mx: 0, my: 0 });
    G.w = tgt ? w : 0; G.who = tgt ? who : null;
    if (tgt) { G.tgt[0] = tgt[0]; G.tgt[1] = tgt[1]; G.tgt[2] = tgt[2]; }
  },

  // Choose the next resting place of the eyes.
  gazeNext(a, G, locked, dist) {
    const r = this.rand, mood = (DART[a.face] || 1) * clamp(this.style.gaze ?? 1, 0.35, 1.4);
    const speaking = !!a.speaking, hearing = !speaking && G.who && this.ctx.g?.line?.actorRef === G.who;
    const dwell = (lo, hi) => (lo + (hi - lo) * r() * r() * 1.3) / mood;
    if (locked && G.who) {
      // over a face: mostly from eye to eye, down to the mouth more often when listening
      const u = r(), mouth = hearing ? 0.22 : speaking ? 0.08 : 0.14;
      let s;
      if (u < mouth) s = 2; else if (u < mouth + 0.62) s = G.spot === 0 ? 1 : G.spot === 1 ? 0 : r() < 0.5 ? 0 : 1; else if (u < mouth + 0.8) s = 3; else s = r() < 0.5 ? 4 : 5;
      if (s === G.spot) s = s === 0 ? 1 : 0;
      G.spot = s;
      // far off, a face is a single point and the eyes wander a little wider than it
      const k = T.gazeScan * Math.max(1, dist / 2.5);
      G.ox = (SPOTS[s][0] + (r() - 0.5) * 0.012) * k; G.oy = (SPOTS[s][1] + (r() - 0.5) * 0.01) * k;
      G.hold = dwell(0.25, 1.3) * (s === 2 ? 0.7 : 1);
    } else if (locked) {
      const k = T.gazeScan * 0.02 * clamp(dist, 0.5, 8);
      G.ox = (r() - 0.5) * 2 * k; G.oy = (r() - 0.5) * k; G.hold = dwell(0.3, 1.6);
    } else {
      const busy = this.actW > 0.5 || this.aiming || this.gun && this.stanceHold > 0;
      const amp = T.gazeRoamRad * (busy ? 0.25 : this.moving ? 0.6 : 1) * (this.heldMax === T.shotWanderRad && this.heldW > 0.5 ? 0.7 : 1);
      if (r() < 0.3 || busy) { G.iy = (r() - 0.5) * amp * 0.3; G.ip = (r() - 0.5) * amp * 0.15; }
      else { const big = r() < 0.25 ? 1 : 0.5; G.iy = (r() - 0.5) * 2 * amp * big; G.ip = (r() - 0.6) * amp * 0.6 * big; }
      G.hold = dwell(0.4, 2.8); G.anchor = false;
    }
  },

  // Turn the eyes. Runs once the head has its final place.
  gaze(dt, a) {
    const G = this.gz, fb = this.fig.bones; if (!G || !(fb.eyeL || fb.eyeR)) return false;
    const rig = (this.face.rig ||= faceRig(this.fig));
    if (!T.gaze) { rig.endGaze(); G.init = false; return false; }
    if (this.dead || this.lod > 1 || this.ragW > 0.5) {
      this.eyeY = damp(this.eyeY || 0, 0, 10, dt); this.eyeP = damp(this.eyeP || 0, 0, 10, dt); G.init = false;
      rig.setGaze(this.eyeY, this.eyeP, 0); return true;
    }
    const sk = this.sk, S = this.pf, r = this.rand;
    sk.point(_e, 0, HEAD, 0, this.eyeAt[0], this.eyeAt[1]);
    this.toWorld(_e[0], _e[1], _e[2], _e, 0);
    // where the head points in the world
    qrot(_d, 0, sk.wq, HEAD * 4, 0, 0, 1); qrot(_d, 0, this.rootQ, 0, _d[0], _d[1], _d[2]);
    const hy = Math.atan2(_d[0], _d[2]), hp = Math.asin(clamp(_d[1], -1, 1));
    const locked = G.w > 0.05;
    let jump = false;
    if (G.was !== G.who || G.locked !== locked) { if (G.init) jump = true; G.was = G.who; G.locked = locked; G.hold = 0; G.anchor = false; }

    // what the eyes want
    let wy, wp, dist = 4;
    G.hold -= dt;
    if (locked) dist = Math.max(0.15, Math.hypot(G.tgt[0] - _e[0], G.tgt[1] - _e[1], G.tgt[2] - _e[2]));
    if (G.hold <= 0) { this.gazeNext(a, G, locked, dist); jump = true; }
    if (locked) {
      const dx = G.tgt[0] - _e[0], dy = G.tgt[1] - _e[1], dz = G.tgt[2] - _e[2];
      wy = Math.atan2(dx, dz); wp = Math.atan2(dy, Math.hypot(dx, dz));
      wy += G.ox / dist; wp += G.oy / dist;
      const away = S && S.awayT > 0 && G.who ? 1 : 0;
      if (away !== G.away) { G.away = away; jump = true; }
      if (away) { wy += S.wy; wp += S.wp; dist = 6; }
      if (G.w < 0.99) { wy = hy + wrap(wy - hy) * G.w; wp = hp + (wp - hp) * G.w; }
    } else {
      // a resting gaze stays put in the world until the head has carried too far from it
      if (!G.anchor || this.moving || this.actW > 0.5 || this.aiming) {
        const lead = this.moving ? clamp((this.yawRate || 0) * 0.25, -0.25, 0.25) : clamp(-(this.lag || 0) * 0.5, -0.3, 0.3);
        G.ay = hy + G.iy + lead; G.ap = hp + G.ip; G.anchor = true;
      } else if (Math.abs(wrap(G.ay - hy)) > 0.3 || Math.abs(G.ap - hp) > 0.18) { G.ay = hy + G.iy * 0.5; G.ap = hp + G.ip * 0.5; jump = true; }
      wy = G.ay; wp = G.ap; G.away = 0;
    }
    // the smallest corrections of a held gaze
    G.micro -= dt;
    if (G.micro <= 0) { G.micro = 0.3 + r() * 0.9; G.mx = (r() - 0.5) * 0.012; G.my = (r() - 0.5) * 0.008; }
    wy += G.mx; wp += G.my;

    const err = Math.hypot(wrap(wy - G.ty), wp - G.tp);
    if (!G.init || this.fresh) { G.y = G.ty = wy; G.p = G.tp = wp; G.st = 1; G.init = true; G.dist = dist; }
    else if ((jump && err > 0.004) || err > T.saccadeFromRad * (G.st < 1 ? 3 : 1)) {
      // a jump: about 20 ms plus 2 ms for every degree
      G.fy = G.y; G.fp = G.p; G.st = 0;
      const amp = Math.hypot(wrap(wy - G.y), wp - G.p);
      G.sd = T.saccadeSec + Math.min(amp, 0.8) * T.saccadeSecPerRad;
      if (amp > 0.3 && r() < 0.6) this.face.blink(); else if (amp > 0.12 && r() < 0.15) this.face.blink(true);
      G.jolt = Math.max(G.jolt || 0, Math.min(1, amp * 3));
    }
    G.ty = wy; G.tp = wp;
    if (G.st < 1) {
      G.st = Math.min(1, G.st + dt / G.sd);
      const u = G.st, e = u * u * u * (10 + u * (6 * u - 15));
      G.y = G.fy + wrap(wy - G.fy) * e; G.p = G.fp + (wp - G.fp) * e;
    } else { G.y = wy; G.p = wp; }
    G.jolt = damp(G.jolt || 0, 0, 8, dt);

    // into the head's frame
    G.drift += dt;
    const cp = Math.cos(G.p), dr = T.gazeDriftRad;
    const yy = G.y + noise(G.drift * 1.3, 3) * dr, pp = G.p + noise(G.drift * 1.1, 7) * dr;
    qirot(_d, 0, this.rootQ, 0, Math.sin(yy) * cp, Math.sin(pp), Math.cos(yy) * cp);
    qirot(_d, 0, sk.wq, HEAD * 4, _d[0], _d[1], _d[2]);
    let ey = Math.atan2(_d[0], _d[2]), ep = Math.asin(clamp(_d[1], -1, 1));
    // something far behind is not chased round the side of the head
    const R = rig.range, k = T.gazeRange;
    const side = R.side * k, up = R.up * k, down = R.down * k;
    ey = soft(ey, side * 0.7, side); ep = ep > 0 ? soft(ep, up * 0.7, up) : soft(ep, down * 0.7, down);
    this.eyeY = ey; this.eyeP = ep;
    // both eyes meet on the point
    G.dist = this.fresh ? dist : damp(G.dist, dist, 12, dt);
    const half = Math.abs(this.fig.rest?.eyeL?.x || 0.032);
    G.conv = Math.min(T.vergenceMaxRad, Math.atan2(half, Math.max(0.25, G.dist))) * T.vergence;
    rig.setGaze(ey, ep, G.conv);
    return true;
  },
};
