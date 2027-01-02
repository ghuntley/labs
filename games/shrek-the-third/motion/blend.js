// Continuity: inertial blending between clips, weight in starts, stops and turns, and feet that stay where they land.
import { C, N, SIDE, G, MT, Q0, newPose, clamp, lerp, sm, damp, addSoft, usable, clip, pose, firstOf } from './kit.js';
import { castOf } from './clips.js';
import { onStart } from './loco.js';
import { LIB } from '../beasts/rt/clips.js';
import { NAMES } from '../beasts/rt/pose.js';

const TAU = Math.PI * 2, PI = Math.PI;
const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const FIXED = /^(sit|lie|ride|broom|carried|sleep|down|swoon|kneel|meditate|hang|swim|tread|fly|hover|climb|bound|chained|driven|slide|fall|crawl)/;

// ------------------------------------------------------------------ inertial blending
// Per channel: how long the offset takes to die away, relative to the blend time. The head leads and the hands trail.
const CH = [], RATE = [];
NAMES.forEach((n, i) => {
  let r = 0;
  if (/^n[xyz]$/.test(n)) r = 0.8;
  else if (/^[sc][xyz]$/.test(n)) r = 0.95;
  else if (/^h[xyz]$|^hr[xyz]$|^g[xyz]$|^gr[xyz]$|^spin$/.test(n)) r = 1;
  else if (/^(shrug|fwd)/.test(n)) r = 1.05;
  else if (/^[ae][xyz][LR]$|^aw/.test(n)) r = n.endsWith('L') ? 1.2 : 1.12;
  else if (/^w[btd][LR]$|^(cu|pt|th)[LR]$/.test(n)) r = 1.3;
  else if (/^f[xyzpwr][LR]$|^kn[LR]$|^air$|^plant$|^pivY$|^seatK$/.test(n)) r = 0.9;
  if (r) { CH.push(i); RATE.push(r); }
});
const CHS = Int16Array.from(CH), RATES = Float32Array.from(RATE);
const TURN = new Uint8Array(N); for (const n of ['grx', 'gry', 'grz', 'spin']) TURN[C[n]] = 1;
const LIM = new Float32Array(N).fill(1.6); for (const k of G.hips) LIM[k] = 0.8; for (const k of G.feet) LIM[k] = 1.2; for (const k of G.root) LIM[k] = 2.5; LIM[C.spin] = 2.5;

function stateB(S) {
  return S.bl ||= { prev: newPose(), vel: new Float32Array(N), off: new Float32Array(N), ov: new Float32Array(N), t: 9, dur: 0.3, base: null, seq: -1, clip: null, line: null, gait: null, air: false, ok: false, hit: false,
    F: [foot(), foot()], planted: false, px: 0, pz: 0, yaw: 0, vx: 0, vz: 0, moved: 0, still: 0, lag: 0, lagV: 0, lean: 0, leanV: 0, side: 0, sideV: 0, dip: 0, dipV: 0, arm: 0, armV: 0,
    going: false, peak: 0, goT: 0, stopT: 9, stopK: 0, startK: 0, dirx: 0, dirz: 1, last: 0, real: 0, turnV: 0 };
}
const foot = () => ({ x: 0, z: 0, yaw: 0, on: false, step: -1, fx: 0, fz: 0, fyaw: 0, dur: 0.25, h: 0.1, ox: 0, oz: 0, oyaw: 0, oy: 0, lift: 0, err: 0, tx: 0, tz: 0, tyaw: 0, wait: 0, y: 0 });

const upright = P => P[C.air] < 0.5 && Math.abs(P[C.grx]) < 0.5 && Math.abs(P[C.grz]) < 0.5;
const WHOLE = /get_up|wake|stand_up|lie_down|sit_down|roll|flip|knockdown|^ko|launched|thrown|crash|faint|trip|leap|vault|climb|swing|jump/;
const mine = fig => { const B = fig.mo?.bl; return B && B.own && B.ok && MT.on.blend && !fig.moOff ? B : null; };

// Take over the runtime's cross-fades for this figure.
function adopt(fig) {
  if (fig._adopted) return; fig._adopted = true;
  const ev = fig.evalClip, run = fig.runAct, sh = fig.shuffle;
  fig.evalClip = function (name, P, t, a, layer) {
    const r = ev.call(this, name, P, t, a, layer);
    if (layer === 'base' && this.st.fade < 1) {
      const B = mine(this);
      // whole-body changes of frame (standing to lying) keep the cross-fade
      if (B && upright(P) && upright(this.prevBase)) { B.cut = this.st.fadeDur || 0.22; this.st.fade = 1; }
    }
    return r;
  };
  fig.runAct = function (name, t, dur, rec, a, P, w, upper, act) {
    const B = act && mine(this);
    if (B) {
      const st = this.st;
      if ((B.seq !== st.actSeq || B.clip !== st.actClip) && !WHOLE.test(name) && upright(B.prev)) {
        B.cutAct = true; B.cutIn = st.actIn; st.actW = 1;
        if (st.outW > 0) { st.outW = 0; B.pending = true; } // this frame still shows the interrupted pose
        w = 1; if (!act.hold && !act.loop) w = clamp((act.dur - act.t) / (act.speed || 1) / Math.min(0.16, act.dur * 0.35));
        w = w * w * (3 - 2 * w);
      }
    }
    return run.call(this, name, t, dur, rec, a, P, w, upper, act);
  };
  fig.shuffle = function (P, dt) {
    if (MT.on.plant && this.mo?.bl?.planted && !this.moOff) { this.st.footYaw = 0; this.st.stepping = 0; return; }
    return sh.call(this, P, dt);
  };
}

function begin(B, P, dur, carry = 1) {
  for (let i = 0; i < CHS.length; i++) {
    const k = CHS[i]; let d = B.prev[k] - P[k]; if (TURN[k]) d = wrap(d);
    d = clamp(d, -LIM[k], LIM[k]);
    // momentum toward the target is kept; momentum away from it is damped
    let v = clamp(B.vel[k], -8, 8) * carry; if (v * d > 0) v *= 0.3; else v = Math.sign(v) * Math.min(Math.abs(v), (Math.abs(d) * 4) / dur + 0.2);
    B.off[k] = d; B.ov[k] = v;
  }
  B.t = 0; B.dur = dur;
}

function inertia(fig, S, B, P, a, dt, fresh) {
  const st = fig.st, act = a.act;
  const seq = act ? st.actSeq : -1, cl = act ? st.actClip : null, line = st.talkW > 0.05 ? st.line : null;
  if (fresh || !B.ok) { B.ok = true; B.t = 9; B.later = 0; B.pending = false; B.vel.fill(0); }
  else {
    let dur = 0, carry = 1;
    if (B.again) dur = B.again;
    if (B.later) { dur = B.later; carry = B.laterC; B.later = 0; }
    if (B.base !== st.baseName && B.cut) dur = Math.max(MT.blendSec, B.cut * 1.3);
    if (seq !== B.seq || cl !== B.clip) {
      if (act) {
        const hit = act.hits?.[0];
        if (B.cutAct) { dur = hit ? clamp(((hit - act.t) / (act.speed || 1)) * 0.7, 0.03, MT.blendHitSec) : Math.max(MT.blendActSec, (B.cutIn || 0.1) * 1.6); carry = hit ? 0.3 : 0.8; }
        else { B.t = 9; dur = 0; }
      } else if (B.seq !== -1 && st.outW > 0 && upright(B.prev) && upright(fig.base)) { st.outW = 0; B.pending = true; dur = MT.blendOutSec; }
    }
    if (!dur && line && B.line && line !== B.line) dur = MT.blendTalkSec;
    if (!dur && st.moveW > 0.5 && B.gait && st.gait !== B.gait) dur = MT.blendSec;
    if (B.pending) { B.pending = false; B.later = dur || MT.blendOutSec; B.laterC = carry; B.t = 9; for (let i = 0; i < CHS.length; i++) P[CHS[i]] = B.prev[CHS[i]]; }
    else if (dur) begin(B, P, dur, carry);
  }
  B.cut = 0; B.again = 0; B.cutAct = false; B.base = st.baseName; B.seq = seq; B.clip = cl; B.line = line; B.gait = st.gait;
  if (B.t < B.dur * 1.35) {
    B.t += dt;
    for (let i = 0; i < CHS.length; i++) {
      const k = CHS[i], x0 = B.off[k]; if (x0 === 0 && B.ov[k] === 0) continue;
      const T = B.dur * RATES[i], u = B.t / T; if (u >= 1) continue;
      // quintic decay that arrives with no velocity or acceleration
      const u2 = u * u, u3 = u2 * u, v0 = B.ov[k] * T;
      P[k] += x0 * (1 - u3 * (10 - 15 * u + 6 * u2)) + v0 * (u - u3 * (6 - 8 * u + 3 * u2));
    }
    if (P[C.air] < 0) P[C.air] = 0; else if (P[C.air] > 1) P[C.air] = 1;
    P[C.plant] = clamp(P[C.plant]);
  }
}

// ------------------------------------------------------------------ weight
// Underdamped spring, so bodies overshoot and settle.
function spring(B, k, target, w, z, dt) {
  const kv = k + 'V'; let x = B[k], v = B[kv]; const n = Math.ceil(dt / 0.012), h = dt / Math.max(1, n);
  for (let i = 0; i < n; i++) { v += ((target - x) * w * w - 2 * z * w * v) * h; x += v * h; }
  B[k] = x; B[kv] = v; return x;
}

function track(fig, B, a, dt, fresh) {
  const p = fig.root.position, yaw = a.yaw ?? fig.root.rotation.y;
  if (fresh || !B.tracked) { B.tracked = true; B.px = p.x; B.pz = p.z; B.yaw = yaw; B.vx = B.vz = 0; B.acc = 0; B.accX = 0; B.turnV = 0; B.jump = true; B.real = 0; B.dyaw = 0; return; }
  B.jump = false; B.dyaw = 0;
  if (dt <= 0) return;
  const dx = p.x - B.px, dz = p.z - B.pz, d = Math.hypot(dx, dz), L = fig.rig.L * fig.root.scale.x;
  if (d > Math.max(1.5, L * 2.5)) { B.jump = true; B.vx = B.vz = 0; }
  else {
    const vx = dx / dt, vz = dz / dt, c = Math.cos(yaw), s = Math.sin(yaw);
    const ax = (vx - B.vx) / dt, az = (vz - B.vz) / dt;
    // acceleration in the body's frame, in leg lengths per second squared
    const lx = (ax * c - az * s) / L, lz = (ax * s + az * c) / L;
    B.acc = damp(B.acc, clamp(lz, -80, 80), 14, dt); B.accX = damp(B.accX, clamp(lx, -80, 80), 14, dt);
    B.vx = vx; B.vz = vz;
    B.real = d / dt;
  }
  B.turnV = damp(B.turnV, clamp(wrap(yaw - B.yaw) / dt, -16, 16), 16, dt);
  B.dyaw = wrap(yaw - B.yaw);
  B.px = p.x; B.pz = p.z; B.yaw = yaw;
}

function weight(fig, S, B, P, a, ctx, dt, fresh) {
  const st = fig.st, R = fig.rig, W = fig.root.scale.x, L = R.L * W, base = st.baseName || '';
  const free = !FIXED.test(base) && !LIB[base]?.fixed && !a.mount && P[C.air] < 0.5 && a.grounded !== false;
  const sp = (a.speed || 0) / L, moving = free && sp > 0.4;
  const busy = a.act ? (a.act.hits?.length ? 0.2 : 0.5) : 1;
  const hero = a === ctx.g?.player;
  if (fresh) { B.going = moving; B.peak = sp; B.goT = 9; B.stopT = 9; B.stopK = B.startK = 0; B.lean = B.leanV = B.side = B.sideV = B.dip = B.dipV = B.arm = B.armV = B.lag = B.lagV = 0; B.dirx = st.dx; B.dirz = st.dz; return; }

  // events
  if (moving && !B.going) { B.going = true; B.goT = 0; B.peak = sp; B.startK = 1; }
  else if (!moving && B.going && (sp < 0.25 || !free)) { B.going = false; if (free && B.goT > 0.25) { B.stopT = 0; B.stopK = clamp((B.peak - 1) / 5, 0.25, 1); B.stopRun = B.peak > 3.2; B.dipV -= B.stopK * 1.4; B.armV += B.stopK * 4; B.leanV += B.stopK * 1.2; } B.peak = 0; }
  if (B.going) { B.goT += dt; B.peak = Math.max(sp, damp(B.peak, sp, 2.5, dt)); B.dirx = damp(B.dirx, st.dx, 10, dt); B.dirz = damp(B.dirz, st.dz, 10, dt); }
  B.stopT += dt;
  if (!free) { B.stopK = 0; B.startK = 0; }

  // anticipation of arrival along a scripted path
  let arrive = 0;
  if (B.going && a.goal && a.path?.length === 1) { const g = a.path[0], d = Math.hypot(g[0] - a.pos[0], g[2] - a.pos[2]) / L; arrive = 1 - sm(0.3, 1.6 + B.peak * 0.2, d); }

  const fwd = B.dirz, lat = B.dirx;
  const push = B.going ? Math.sin(clamp(B.goT / 0.45) * PI) * clamp(sp / 5, 0.3, 1) * B.startK : 0;
  const acc = clamp(B.acc * MT.leanPerAcc, -1, 1) * MT.leanMaxRad;
  const tl = free ? (acc * 0.6 + push * MT.startLeanRad * fwd - arrive * 0.08 * fwd) * busy : 0;
  const ts = free ? clamp(B.accX * MT.leanPerAcc, -1, 1) * MT.leanMaxRad * 0.7 * busy + push * 0.08 * lat : 0;
  const lean = spring(B, 'lean', tl, 11, 0.55, dt), side = spring(B, 'side', ts, 11, 0.6, dt);
  const dip = spring(B, 'dip', push * -0.05, 13, 0.5, dt), armS = spring(B, 'arm', -push * 0.15, 9, 0.4, dt);

  // the hips trail a fast turn and the head leads it
  const lagMax = (hero ? MT.turnLagHeroRad : MT.turnLagRad) * (a.act?.hits?.length ? 0.2 : 1);
  if (free && dt > 0) B.lag = clamp(B.lag - B.dyaw * (B.going ? 0.35 : 0.6), -lagMax, lagMax);
  let ahead = 0;
  if (typeof a.faceTarget === 'number') ahead = clamp(wrap(a.faceTarget - a.yaw), -1.2, 1.2);
  else if (a.path?.length > 1) { const q = a.path[1]; ahead = clamp(wrap(Math.atan2(q[0] - a.pos[0], q[2] - a.pos[2]) - a.yaw), -0.8, 0.8) * 0.5; }
  B.ahead = damp(B.ahead || 0, free ? ahead : 0, 10, dt);
  spring(B, 'lag', 0, hero ? 16 : 11, 0.9, dt);
  if (!free) { B.lag = damp(B.lag, 0, 20, dt); return; }

  const held = 1 - 0.6 * (S.fr?.held || 0); // a face in close-up settles quickly
  const k = (R.wide > 0.5 ? 0.8 : 1) * (S.K.odd >= 1 ? 0.6 : 1) * held;
  // the runtime's own lean is abrupt; trade most of it for the sprung one
  P[C.sx] -= st.lean * 0.6; P[C.nx] += st.lean * 0.3;
  P[C.sx] += lean * 0.65 * k; P[C.hrx] += lean * 0.35 * k; P[C.nx] -= lean * 0.55 * k;
  P[C.sz] -= side * 0.7 * k; P[C.hrz] -= side * 0.3 * k;
  P[C.hy] += clamp(dip, -0.16, 0.03) * k;
  const armsFree = !LIB[base]?.hands && !LIB[base]?.arms && !(fig.load?.w > 0.3) && !a.act;
  if (armsFree) for (const s of 'LR') { const ch = SIDE[s]; if (a.held?.['hand' + s]) continue; P[ch.az] += clamp(armS, -0.3, 0.35) * fwd * k; P[ch.ay] += Math.max(0, armS) * 0.3; P[ch.ax] += Math.abs(armS) * 0.25; }

  // captured follow-through of a stop
  if (B.stopK > 0 && S.K.odd < 1) {
    const tk = clip(B.stopRun ? (S.fem ? 'stopF' : 'stop') : (S.fem ? 'stop2F' : 'stop2')), T = B.stopRun ? 0.8 : 0.7;
    if (tk && B.stopT < T && fwd > 0.5) {
      const u = B.stopT / T, e = sm(0, 0.15, u) * (1 - sm(0.5, 1, u)) * B.stopK * busy * held;
      const Q = pose(S, tk, u * tk.d * 0.8, Q0), E = firstOf(S, tk, false, tk.d);
      addSoft(P, Q, E, e * 0.8, G.torso, 0.2); addSoft(P, Q, E, e * 0.6, G.head, 0.2); addSoft(P, Q, E, e * 0.8, G.hipR, 0.2);
      P[C.hy] += clamp(Q[C.hy] - E[C.hy], -0.15, 0.02) * e;
      if (armsFree) { if (!a.held?.handL) addSoft(P, Q, E, e * 0.6, G.handL, 0.35); if (!a.held?.handR) addSoft(P, Q, E, e * 0.6, G.handR, 0.35); }
    }
  }
  if (B.going && B.startK && B.goT < 0.5 && S.K.odd < 1 && fwd > 0.5) {
    const tk = clip(sp > 3 ? 'start' : 'start2');
    if (tk) { const u = B.goT / 0.5, e = Math.sin(u * PI) * 0.6 * busy, Q = pose(S, tk, u * tk.d * 0.7, Q0), E = firstOf(S, tk); addSoft(P, Q, E, e * 0.7, G.torso, 0.1); P[C.hy] += clamp(Q[C.hy] - E[C.hy], -0.08, 0) * e; }
  }

  // turning
  const lag = B.lag * k, lead = clamp(B.ahead * 0.6 + B.turnV * 0.04, -0.7, 0.7) * (st.focused ? 0.3 : 1) * P[C.look];
  if (Math.abs(lag) > 1e-3) { P[C.hry] += lag; P[C.sy] -= lag * 0.45; P[C.ny] -= lag * 0.4; }
  if (Math.abs(lead) > 1e-3) { P[C.ny] += lead * 0.7; P[C.sy] += lead * 0.3; }
  if (B.going) { const bank = clamp(B.turnV * sp * 0.006, -0.12, 0.12); B.bank = damp(B.bank || 0, bank, 8, dt); } else B.bank = damp(B.bank || 0, 0, 8, dt);
  P[C.sz] -= B.bank; P[C.cz] -= B.bank * 0.4;
}

// ------------------------------------------------------------------ feet
// Bases whose feet are meant to glide or whose legs are busy.
const GLIDE = /^(slide|crawl|scrub|kneel|cower|puppet_dance|struggle|chained|bound|tug|push|hammer_work|balance|steer)/;

function plant(fig, S, B, P, a, ctx, dt, fresh) {
  const st = fig.st, R = fig.rig, W = fig.root.scale.x, L = R.L, LW = L * W, base = st.baseName || '';
  const act = a.act, full = act && !st.actMask;
  const g = S.gait, gaiting = st.moveW > 0.02 && g && g.at === fig.age;
  let ok = MT.on.plant && fig.curLod < 2 && (a.mode || 'ground') === 'ground' && a.grounded !== false && !a.mount && !a.data?.tread && P[C.air] < 0.01 && P[C.plant] > 0.5
    && Math.abs(P[C.grx]) < 0.05 && Math.abs(P[C.gy]) < 0.05 && Math.abs(wrap(P[C.gry] + P[C.spin])) < 0.05 && !FIXED.test(base) && !GLIDE.test(base) && !LIB[base]?.fixed && st.airW < 0.05;
  if (ok && st.moveW > 0.02 && !gaiting) ok = false;
  if (ok && full && /kick|sweep|roll|flip|spin|jump|leap|vault|dodge|trip|twirl|celebrate|get_up|stand_up|sit_down|curtsy|skid|stagger|stumble|tantrum|stomp|land|hug|kiss/.test(act.clip)) ok = false;
  // a gait reported without travel is a treadmill
  if (gaiting && dt > 0) { const r = B.real / Math.max(0.01, a.speed || 0); B.match = damp(B.match ?? 1, (a.speed || 0) > 0.3 ? clamp(r, 0, 1.5) : 1, 12, dt); }
  else if (!gaiting) B.match = 1;
  if (ok && gaiting && (B.match < 0.5 || B.match > 1.4) && (a.speed || 0) > 0.3) ok = false;
  if (S.noPlant) ok = false;

  const pos = fig.root.position, yaw = B.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
  const gx = P[C.gx] * L, gz = P[C.gz] * L;
  const moving = gaiting && B.going;
  if (!ok || fresh || B.jump || !B.planted) {
    for (let i = 0; i < 2; i++) { const f = B.F[i]; f.on = false; f.step = -1; f.ox = f.oz = f.oyaw = f.oy = 0; }
    B.planted = ok; B.wasMoving = moving; B.drop = 0;
    if (!ok) return;
  }
  const fighting = !!act?.hits?.length || /fight|guard/.test(base);
  const quick = fighting || (a === ctx.g?.player && !ctx.g?.cine);
  const start = moving && !B.wasMoving, stop = !moving && B.wasMoving; B.wasMoving = moving; B.started = false;

  // desired foot placement in world space
  for (let i = 0; i < 2; i++) {
    const f = B.F[i], d = R.sides[i], ch = d.ch, rest = fig.S.rest[d.leg.c];
    const lx = (rest.x + P[ch.fx] * d.k * L + gx) * W, lz = (rest.z + P[ch.fz] * L + gz) * W;
    f.tx = pos.x + lx * c + lz * s; f.tz = pos.z - lx * s + lz * c; f.tyaw = yaw + P[ch.fw] * d.k; f.ty = P[ch.fy];
  }
  if (start) for (const f of B.F) {
    // leave from wherever the foot stands
    if (f.on || f.step >= 0) { f.ox = f.x - f.tx; f.oz = f.z - f.tz; f.oyaw = wrap(f.yaw - f.tyaw); f.oy = f.step >= 0 ? f.lift : 0; }
    f.on = false; f.step = -1; f.hold = true;
  }
  if (stop) {
    // remember where the feet will rest, since the gait is still fading out
    for (let i = 0; i < 2; i++) {
      const f = B.F[i];
      if (!f.on) { f.x = f.tx + f.ox; f.z = f.tz + f.oz; f.yaw = f.tyaw + f.oyaw; f.lift = Math.max(0, f.ty) + f.oy; f.step = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fl = f.lift; f.dur = MT.stepSec * 0.75; f.h = 0.04; }
      f.ox = f.oz = f.oyaw = f.oy = 0;
    }
    B.settle = 0.6;
    const [l, r] = B.F; if (l.step >= 0 && r.step >= 0) { const f = l.fl < r.fl ? l : r; f.step = -1; f.on = true; f.lift = 0; }
  }
  B.settle = Math.max(0, (B.settle || 0) - dt);
  if (!moving && (gaiting || B.settle > 0) && S.rest) {
    // head for the standing pose rather than the fading stride
    const Q = S.rest;
    for (let i = 0; i < 2; i++) {
      const f = B.F[i], d = R.sides[i], ch = d.ch, rest = fig.S.rest[d.leg.c];
      const lx = (rest.x + Q[ch.fx] * d.k * L) * W, lz = (rest.z + Q[ch.fz] * L) * W;
      if (gaiting) { f.tx = pos.x + lx * c + lz * s; f.tz = pos.z - lx * s + lz * c; f.tyaw = yaw + Q[ch.fw] * d.k; f.ty = 0; }
    }
  }

  if (moving) {
    const rel = Math.exp(-MT.releaseK * dt);
    for (let i = 0; i < 2; i++) {
      const f = B.F[i], u = (g.ph - i * 0.5 + 1) % 1, stance = u < g.duty;
      if (stance) {
        if (!f.on) { f.on = true; f.x = f.tx + f.ox; f.z = f.tz + f.oz; f.yaw = f.tyaw + f.oyaw; f.hold = false; }
        let ex = f.x - f.tx, ez = f.z - f.tz; const e = Math.hypot(ex, ez) / LW, max = MT.lockMax;
        if (e > max) { const m = max / e; ex *= m; ez *= m; f.x = f.tx + ex; f.z = f.tz + ez; }
        f.ox = ex; f.oz = ez; f.oyaw = clamp(wrap(f.yaw - f.tyaw), -0.7, 0.7); f.oy *= rel;
      } else {
        if (f.hold) { // the first swing lifts off from rest
          f.hold = false; f.oy = 0;
        }
        f.on = false; f.ox *= rel; f.oz *= rel; f.oyaw *= rel; f.oy *= rel;
      }
      f.lift = 0;
    }
  } else {
    const thr = (fighting ? MT.stepFight : B.settle > 0 ? MT.stepMin * 0.8 : MT.stepMin) * LW, ythr = MT.stepYawRad;
    let best = -1, bs = 0;
    for (let i = 0; i < 2; i++) {
      const f = B.F[i];
      if (f.ty > 0.06 && !gaiting) { // the clip lifts this foot itself
        if (f.on || f.step >= 0) { f.ox = f.x - f.tx; f.oz = f.z - f.tz; f.oyaw = wrap(f.yaw - f.tyaw); f.oy = 0; f.on = false; f.step = -1; }
        const rel = Math.exp(-MT.releaseK * 1.5 * dt); f.ox *= rel; f.oz *= rel; f.oyaw *= rel; f.lift = 0; continue;
      }
      if (!f.on && f.step < 0) { f.on = true; f.x = f.tx + f.ox; f.z = f.tz + f.oz; f.yaw = f.tyaw + f.oyaw; f.ox = f.oz = f.oyaw = 0; f.lift = 0; }
      if (f.step >= 0) continue;
      f.err = Math.hypot(f.x - f.tx, f.z - f.tz); const ye = Math.abs(wrap(f.yaw - f.tyaw));
      if (f.err > LW * 1.3) { f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; f.err = 0; continue; }
      const sc = Math.max(f.err / thr, ye / ythr);
      f.wait = sc > 0.35 ? f.wait + dt : 0;
      if ((sc > 1 || (f.wait > MT.settleSec && sc > 0.35)) && sc > bs) { bs = sc; best = i; }
    }
    const other = best >= 0 ? B.F[1 - best] : null;
    if (best >= 0 && (other.step < 0 || other.step > 0.75 || bs > 4)) {
      const f = B.F[best]; f.step = 0; f.on = false; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fl = 0; f.wait = 0;
      f.dur = (quick ? MT.stepQuickSec : MT.stepSec) * clamp(0.8 + f.err / LW * 0.6, 0.8, 1.3) * (Math.abs(B.turnV) > 4 ? 0.75 : 1);
      f.h = MT.stepLift * clamp(0.5 + f.err / LW * 1.5, 0.5, 1.4);
    }
    for (const f of B.F) if (f.step >= 0) {
      f.step += dt / f.dur; const u = Math.min(1, f.step), e = u * u * (3 - 2 * u);
      // aim a little ahead while turning or drifting
      const ahead = (1 - u) * 0.5;
      const tx = f.tx + clamp(B.vx, -6, 6) * f.dur * ahead * 0.5, tz = f.tz + clamp(B.vz, -6, 6) * f.dur * ahead * 0.5;
      f.x = lerp(f.fx, tx, e); f.z = lerp(f.fz, tz, e); f.yaw = f.fyaw + wrap(f.tyaw + clamp(B.turnV * f.dur * ahead * 0.4, -0.5, 0.5) - f.fyaw) * e;
      f.lift = f.fl * (1 - e) + Math.sin(u * PI) * f.h;
      if (u >= 1) { f.step = -1; f.on = true; f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; f.lift = 0; }
    }
  }

  // write back
  let drop = 0;
  for (let i = 0; i < 2; i++) {
    const f = B.F[i], d = R.sides[i], ch = d.ch, rest = fig.S.rest[d.leg.c], held = f.on || f.step >= 0;
    const wx = held ? f.x : f.tx + f.ox, wz = held ? f.z : f.tz + f.oz, wy = held ? f.yaw : f.tyaw + f.oyaw;
    const dx = wx - pos.x, dz = wz - pos.z, lx = (dx * c - dz * s) / W - gx, lz = (dx * s + dz * c) / W - gz;
    P[ch.fx] = ((lx - rest.x) / L) * d.k; P[ch.fz] = (lz - rest.z) / L; P[ch.fw] = wrap(wy - yaw) * d.k;
    if (!moving) {
      if (f.step >= 0) { P[ch.fy] = f.lift; P[ch.fp] = lerp(P[ch.fp], 0.25, Math.sin(Math.min(1, f.step) * PI)); }
      else if (f.on) { P[ch.fy] = gaiting ? 0 : Math.min(P[ch.fy], 0.06); if (gaiting) P[ch.fp] *= 1 - st.moveW; }
    } else if (f.oy > 0.001) P[ch.fy] += f.oy;
    if (f.on) {
      const th = fig.S.rest[d.leg.a], hx = lx - (th.x + P[C.hx] * L), hz = lz - (th.z + P[C.hz] * L), h2 = (hx * hx + hz * hz) / (L * L);
      const maxY = Math.sqrt(Math.max(0.3, 0.99 - h2)) - 1 + Math.max(0, P[ch.fp]) * 0.12;
      if (P[C.hy] > maxY) drop = Math.max(drop, P[C.hy] - maxY);
    }
  }
  B.drop = damp(B.drop || 0, Math.min(drop, 0.15), drop > (B.drop || 0) ? 25 : 10, dt);
  P[C.hy] -= B.drop;
  // weight over the standing foot
  if (!moving) { const sh = (B.F[0].step >= 0 ? -1 : 0) + (B.F[1].step >= 0 ? 1 : 0); B.shift = damp(B.shift || 0, sh, 12, dt); } else B.shift = damp(B.shift || 0, 0, 12, dt);
  P[C.hx] += B.shift * 0.025;
}

// Choose the gait phase that starts from the feet as they stand.
export function startPhase(S, duty, dx, dz) {
  const B = S.bl; if (!B || !B.planted || B.wasMoving || !MT.on.plant) return -1;
  const c = Math.cos(B.yaw), s = Math.sin(B.yaw);
  const along = f => { const x = f.x - B.px, z = f.z - B.pz; return (x * c - z * s) * dx + (x * s + z * c) * dz; };
  // the trailing foot swings first; the other is mid stance
  const lead = along(B.F[0]) < along(B.F[1]) - 0.01 ? 0 : along(B.F[1]) < along(B.F[0]) - 0.01 ? 1 : (S.flip ? 1 : 0);
  const ph = lead * 0.5 + duty + (1 - duty) * 0.45;
  return ph - Math.floor(ph);
}
onStart(startPhase);

export function blendPre(fig, P, a, ctx, dt, fresh) {
  if (!usable(fig)) return;
  const S = castOf(fig), B = stateB(S);
  adopt(fig);
  B.own = MT.on.blend && fig.curLod < 2;
  track(fig, B, a, dt, fresh);
  if (B.own) inertia(fig, S, B, P, a, dt, fresh); else B.ok = false;
  if (B.own && dt > 0) {
    const inv = 1 / dt;
    for (let i = 0; i < CHS.length; i++) { const k = CHS[i]; B.vel[k] = fresh ? 0 : B.vel[k] * 0.5 + (P[k] - B.prev[k]) * inv * 0.5; }
  }
  if (B.own) B.prev.set(P);
  if (MT.on.blend && fig.curLod < 2) weight(fig, S, B, P, a, ctx, dt, fresh || B.jump);
  else { B.going = (a.speed || 0) / (fig.rig.L * fig.root.scale.x) > 0.4; }
}
export function blendPost(fig, P, a, ctx, dt, fresh) {
  const S = fig.mo, B = S?.bl; if (!B || !usable(fig)) return;
  plant(fig, S, B, P, a, ctx, dt, fresh);
}
