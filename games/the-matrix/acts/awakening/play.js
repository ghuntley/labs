// Bespoke mechanics for act 1. Each has an autopilot and works with a stick and one button.
import { A, clamp, damp, lerp, diff, pressed, held, sfx, q, bodyPoint, chatter, fit } from './lib.js';
import { project as toPx } from '../../core/layout.js';
import { DRAW, SCREENS, DIEGETIC, device, huntBox, signBox, pillBox, traceBox } from './hud.js';
import { finger, dropFinger, attachTouch } from './touch.js';

export const overlay = (g, kind, o = {}) => g.screen({ kind: 'awk-' + kind, paint: SCREENS[kind], diegetic: DIEGETIC.has(kind), ...o });
export const painter = f => (c, w, h, s, g) => { attachTouch(); device(g, s); s.view = [w, h]; f(c, w, h, s, g); };
// finger: how a touch on the screen itself acts (see touch.js).
const act = (g, def) => {
  const { finger: mode = 'press', update, end } = def, state = { ...def.state, finger: mode };
  if (state.draw) state.draw = painter(state.draw);
  // With direct touch the whole screen is the control, so no corner button is needed.
  return g.activity({ control: 'none', touch: mode && g.input.device === 'touch' ? [] : ['interact'], ...def, state,
    update(s, dt, g2, inp) { const f = finger(g2); if (f.used && !s.view) s.view = [f.w, f.h]; const r = update(s, dt, g2, inp, f); f.flush(); return r; },
    end(s, g2) { dropFinger(g2); end?.(s, g2); } });
};
const viewOf = s => s.view || [1280, 720];
// Radians per pixel-fraction for dragging the view: the picture follows the finger.
const dragLook = (s, f, fov) => { const [w, h] = viewOf(s), k = 2 * Math.tan(fov * Math.PI / 360) / h * A.touchLookGain; return [f.dx * k, f.dy * k]; };
// Mouse or stick look as an extra nudge.
const lx = inp => inp.lookX * 0.6, ly = inp => -inp.lookY * 0.6;
const K = g => (g.quick ? 8 : 1);
// Advance a meter that runs under dialogue (o.talk, a chatter handle). It slows to fill as the speech ends,
// and never completes before it, so a quick player is not left waiting on a frozen frame.
function fill(g, talk, v, rate, dt, span = 1) {
  if (!talk || talk.over || g.quick) return Math.min(1, v + rate * dt);
  const left = Math.max(0.05, talk.left), want = (span - v) / left;
  return Math.min(0.98, v + clamp(want, rate * A.talkPaceMin, rate) * dt);
}

// Tune a cursor into a drifting band to lock each digit of the trace.
export function trace(g, o = {}) {
  const n = A.traceDigits, width = A.traceBand * diff(g, 1.5, 1, 0.8);
  return act(g, { kind: 'trace', finger: 'drag', state: { diegetic: true, n, locked: 0, lock: 0, cur: 0.5, band: 0.5, width, digits: '3125550690', label: 'Move up and down to hold the marker in the signal', draw: DRAW.trace },
    update(s, dt, g, inp, f) {
      s.cur = clamp(s.cur + inp.my * A.traceCursor * dt + ly(inp), 0, 1);
      if (f.down) { const [w, h] = viewOf(s), B = traceBox(w, h, s); s.cur = damp(s.cur, clamp(1 - (f.y - B.y0) / B.bh, 0, 1), 18, dt); }
      s.zoom = damp(s.zoom ?? 0, s.locked / n, 2, dt); s.camX = damp(s.camX ?? 0, s.locked, 3, dt);
      s.band = 0.5 + 0.32 * Math.sin(s.t * (0.9 + s.locked * 0.08) * A.traceDrift * 2 + s.locked * 1.7);
      s.inside = Math.abs(s.cur - s.band) < s.width;
      s.lock = clamp(s.lock + (s.inside ? dt / (A.traceLockSec * (s.locked < 3 ? 0.7 : 1)) : -dt * 0.5) * K(g), 0, 1);
      if (s.lock >= 1) {
        const step = s.locked === 0 ? 3 : 1; s.locked = Math.min(n, s.locked + step); s.lock = 0; s.lockT = s.t; s.step = step;
        g.sfx('beep', { rate: 0.8 + s.locked * 0.07 }); g.score(20); g.intensity(0.3 + s.locked / n * 0.6); o.onLock?.(s.locked / n);
        if (s.locked >= n) { g.sfx('success'); return true; }
      }
    },
    bot(s, inp) { inp.my = clamp((s.band - s.cur) * 8, -1, 1); },
  });
}

// Whatever key is pressed, the message types itself.
export function possessed(g, msg, label = 'Press any key to break out') {
  return act(g, { kind: 'keys', touch: ['interact'], state: { diegetic: true, msg, n: 0, label, hitK: -1, hitT: 0, idle: 0, prev: 0, draw: DRAW.keys },
    update(s, dt, g, inp) {
      const m = Math.round(inp.mx) + Math.round(inp.my) * 3, moved = m !== 0 && m !== s.prev; s.prev = m;
      let hit = moved; for (const a in inp.hit) if (inp.hit[a] && a !== 'skip') { inp.consume(a); hit = true; }
      s.idle += dt;
      if (s.done === undefined && (hit || s.idle > (g.quick ? 0.02 : A.keysIdleSec))) {
        s.idle = 0; s.n = Math.min(msg.length, s.n + (hit ? 2 : 1)); s.hitK = (s.n * 7) % 12; s.hitT = s.t; sfx(g, 'typing', { vol: 0.6 });
        if (s.n >= msg.length) s.done = s.t;
      }
      if (s.done !== undefined && s.t - s.done > (g.quick ? 0 : A.keysTailSec)) return true;
    },
    bot(s, inp) { if (Math.floor(s.t * 10) !== s.k) { s.k = Math.floor(s.t * 10); inp.tap('attack'); } },
  });
}

// Hold a button to fill a meter. o: {label, sec, onStep(v), drain, talk}
export function holdFill(g, o) {
  return act(g, { kind: 'hold', state: { v: 0, label: o.label, color: o.color, draw: DRAW.meter },
    update(s, dt, g, inp) {
      const on = held(inp);
      if (on && !s.was) g.sfx(o.sfx || 'click'); s.was = on;
      s.v = on ? fill(g, o.talk, s.v, K(g) / ((o.sec || 1.5) * diff(g, 0.7, 1, 1.2)), dt) : Math.max(0, s.v - dt * (o.drain ?? 0.4));
      o.onStep?.(s.v, on, dt);
      if (s.v >= 1) return true;
    },
    bot(s, inp) { inp.press('interact'); }, end() { g.input.release('interact'); },
  });
}

// Keep a needle inside a moving band. o: {label, sec, width, onStep, talk}
export function steady(g, o) {
  const w = (o.width || 0.14) * diff(g, 1.5, 1, 0.8);
  return act(g, { kind: 'steady', finger: 'drag', state: { v: 0.5, c: 0.5, p: 0, lo: 0.4, hi: 0.6, label: o.label, draw: DRAW.meter },
    update(s, dt, g, inp, f) {
      s.c = 0.5 + 0.28 * Math.sin(s.t * 0.8) + 0.08 * Math.sin(s.t * 2.1); s.lo = s.c - w; s.hi = s.c + w;
      s.v = clamp(s.v + (inp.mx || inp.my) * 0.9 * dt + lx(inp) * 0.5 + f.mx * 1.6 + Math.sin(s.t * 3.3) * 0.08 * dt, 0, 1);
      const on = Math.abs(s.v - s.c) < w; s.p = on ? fill(g, o.talk, s.p, K(g) / (o.sec || 4), dt) : Math.max(0, s.p - dt * 0.05);
      o.onStep?.(s.p, on, s.v);
      if (s.p >= 1) { g.sfx('success'); g.score(100); return true; }
    },
    bot(s, inp) { inp.mx = clamp((s.c - s.v) * 6, -1, 1); },
  });
}

// Alternate left and right (or tap) to climb.
export function climb(g, a, to, o = {}) {
  const from = [...a.pos], H = to[1] - from[1]; a.mode = 'fixed'; a.pose('climb');
  return act(g, { kind: 'climb', state: { v: 0, side: 0, label: o.label || 'Alternate left and right, or tap, to climb', draw: DRAW.meter, y: 0 },
    update(s, dt, g, inp) {
      const side = Math.abs(inp.mx) > 0.5 ? Math.sign(inp.mx) : 0; let push = A.climbAutoMps * dt;
      if ((side && side !== s.side) || pressed(inp)) { if (side) s.side = side; s.burst = Math.min(A.climbStepM * 2, (s.burst || 0) + A.climbStepM); sfx(g, 'step', { vol: 0.5 }); }
      const b = Math.min(s.burst || 0, dt * 3.5); s.burst -= b; push += b;
      s.y = Math.min(H, s.y + push * K(g)); s.v = s.y / H; a.pos = [lerp(from[0], to[0], s.v), from[1] + s.y, lerp(from[2], to[2], s.v)];
      if (s.v >= 1) return true;
    },
    init(s) { s.burst = 0; },
    bot(s, inp) { inp.mx = Math.floor(s.t * (g.quick ? 8 : 3.5)) % 2 ? 1 : -1; },
    end() { a.pose(null); },
  });
}

// The target under a tapping finger, if any.
function tapped(g, s, f, list, at) {
  const [w, h] = viewOf(s); let best = null, bd = Math.max(A.touchTargetPx * 1.5, Math.min(w, h) * 0.12);
  for (const t of list) { const [x, y, z] = toPx(g, at(t), w, h), d = Math.hypot(x - f.tx, y - f.ty); if (z > 0 && d < bd) { bd = d; best = t; } }
  return best;
}

// Look around from a fixed eye point and dwell on targets. targets: [{at, label, fn}]
export function lookAround(g, eye, yaw0, targets, o = {}) {
  const need = o.need ?? targets.length;
  const aim = t => { const d = [t.at[0] - eye[0], t.at[1] - eye[1], t.at[2] - eye[2]]; return [Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lim = Math.max(o.limit ?? 1.6, ...targets.map(t => Math.abs(wrapA(aim(t)[0] - yaw0)) + 0.2));
  return act(g, { kind: 'look', finger: 'drag', state: { yaw: yaw0, pitch: o.pitch || 0, p: 0, found: 0, label: o.label || 'Look around', draw: DRAW.look, left: [...targets] },
    init(s) { g.cam.drive(c => { c.pos = [...eye]; c.look = [eye[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * 5, eye[1] + Math.sin(s.pitch) * 5, eye[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * 5]; c.fov = o.fov || 55; c.roll = 0; c.aperture = 0.2; }); },
    update(s, dt, g, inp, f) {
      const [fx, fy] = dragLook(s, f, o.fov || 55);
      if (f.tap) s.seek = tapped(g, s, f, s.left, t => t.at);
      if (s.seek && (inp.mx || inp.my || f.travel > 14 && f.down)) s.seek = null;
      if (s.seek) { const [y, p] = aim(s.seek.at); s.yaw += wrapA(y - s.yaw) * (1 - Math.exp(-8 * dt)); s.pitch = damp(s.pitch, p, 8, dt); }
      s.yaw = yaw0 + clamp(wrapA(s.yaw - yaw0 - inp.mx * 1.6 * dt - inp.lookX + fx), -lim, lim); s.pitch = clamp(s.pitch + inp.my * 1.1 * dt - inp.lookY + fy, -0.7, 0.6);
      const t = s.seek && s.left.includes(s.seek) ? s.seek : s.left.find(t => { const [y, p] = aim(t); return Math.hypot(wrapA(y - s.yaw), p - s.pitch) < (t.r || 0.16); });
      if (t !== s.cur) { s.cur = t; s.p = 0; if (t) g.sfx('ui_move'); }
      s.on = t ? t.label : '';
      // After a while, point the way.
      s.hint = !t && s.left[0] && s.t > A.lookHintSec ? -Math.sign(wrapA(aim(s.left[0])[0] - s.yaw)) : 0;
      if (t) { s.p += dt / (o.dwell || 0.8) * K(g); if (pressed(inp) || s.seek === t && s.p * (o.dwell || 0.8) > 0.2) s.p = 1; if (s.p >= 1) { s.seek = null; s.left.splice(s.left.indexOf(t), 1); s.found++; s.p = 0; g.sfx('ui_ok'); g.score(50); t.fn?.(g); } }
      const full = s.found >= need, late = o.timeout && s.t > o.timeout * (g.quick ? 0.1 : 1);
      if (full || late) { if (o.talk && !o.talk.over) { s.label = ''; s.hint = 0; return; } return s.found || 'none'; }
    },
    bot(s, inp) { const t = s.left[0]; if (!t) return; const [y, p] = aim(t); inp.mx = clamp(-wrapA(y - s.yaw) * 4, -1, 1); inp.my = clamp((p - s.pitch) * 4, -1, 1); },
  });
}

// Scribble a signature.
export function sign(g) {
  return act(g, { kind: 'sign', finger: 'drag', state: { cx: -0.7, cy: 0, pts: [[-0.7, 0]], len: 0, label: 'Move to sign for the package', draw: DRAW.sign },
    update(s, dt, g, inp, f) {
      let nx = clamp(s.cx + inp.mx * 1.8 * dt + lx(inp) * 2, -0.95, 0.95), ny = clamp(s.cy + inp.my * 2.4 * dt + ly(inp) * 3, -0.9, 0.9);
      if (f.down) {
        const [w, h] = viewOf(s), B = signBox(w, h, g); nx = clamp((f.x - B.x) / B.w * 2 - 1, -0.95, 0.95); ny = clamp(1 - (f.y - B.y) / B.h * 2, -0.9, 0.9);
        if (f.hit) { if (!s.len) s.pts.length = 0; s.cx = nx; s.cy = ny; s.pts.push([nx, ny, 1]); }
      }
      const d = Math.hypot(nx - s.cx, ny - s.cy);
      if (d > 0) { s.len += d; s.cx = nx; s.cy = ny; s.pts.push([nx, ny]); if (s.pts.length % 12 === 0) sfx(g, 'click', { vol: 0.3 }); }
      if (f.used) { if (s.len > 2.4 && !f.down || s.len > 9) { s.rest = (s.rest || 0) + dt; if (s.rest > 0.35 || s.len > 9) return true; } if (f.tap && s.t > 1.5) return true; }
      if (pressed(inp) && s.t > 0.4 || !f.used && s.len > 3.2 / K(g)) return true;
    },
    bot(s, inp) { inp.mx = 0.5; inp.my = Math.sin(s.t * 14); if (s.cx > 0.9) inp.tap('interact'); },
  });
}

// Edge along a ledge, countering sway and gusts. onMove(u, sway).
export function ledge(g, o) {
  const ease = diff(g, 0.6, 1, 1.25);
  return act(g, { kind: 'ledge', finger: null, state: { touchLabel: 'Push the stick up to edge along, sideways to balance. Hold {interact} to grip.', u: 0, sway: 0, vel: 0, grip: 1, next: 2.5, warn: 0, gust: 0, gdir: 1, label: 'Hold forward to edge along. Left and right keep balance. Hold {interact} to grip.', draw: DRAW.ledge },
    update(s, dt, g, inp) {
      const grip = held(inp), move = !grip && (inp.my > 0.2 || inp.device === 'touch' && Math.abs(inp.mx) > 0.3 && inp.my > -0.5);
      s.next -= dt;
      if (s.next < A.gustWarnSec && !s.warn && s.gust <= 0) { s.gdir = g.rand() < 0.5 ? -1 : 1; s.warn = s.gdir; g.sfx('whoosh', { vol: 0.5, rate: 0.6 }); }
      if (s.next <= 0) { s.gust = 0.8; s.warn = 0; s.next = A.gustEverySec + g.rand() * 1.5; g.sfx('whoosh_heavy', { rate: 0.7 }); g.shake(0.25); }
      s.gust -= dt;
      const push = (Math.sin(s.t * 1.3) * 0.6 + Math.sin(s.t * 2.9 + 1) * 0.4) * A.swayPerSec * (move ? 1.3 : 0.7) + (s.gust > 0 ? s.gdir * A.gustPush : 0) + s.sway * 0.5;
      s.vel = damp(s.vel, push * ease * (grip ? 0.25 : 1) + inp.mx * A.swayControl * 0.6, 5, dt);
      s.sway = clamp(s.sway + s.vel * dt, -1, 1);
      if (grip) { s.sway = damp(s.sway, 0, 2, dt); s.grip = clamp(s.grip - dt * A.gripDrainPerSec, 0, 1); } else s.grip = clamp(s.grip + dt * A.gripFillPerSec * (Math.abs(s.sway) < 0.35 ? 1 : 0), 0, 1);
      if (Math.abs(s.sway) > 0.85) { s.grip -= dt * 0.8; if (!s.slip) { s.slip = true; g.sfx('breath'); g.shake(0.3); } } else s.slip = false;
      if (s.grip <= 0 && Math.abs(s.sway) > 0.85) return 'slip';
      if (move) s.u = Math.min(1, s.u + A.ledgeSpeedMps / A.ledgeLengthM * dt * K(g));
      o.onMove(s.u, s.sway, move);
      if (s.u >= 1) return 'end';
      if (s.t > A.ledgeGiveUpSec) return 'slip';
    },
    bot(s, inp) { inp.mx = clamp(-s.sway * 5 - s.vel, -1, 1); inp.my = 1; s.grip = Math.max(s.grip, 0.5); },
  });
}

// Chase the bug with the extractor, then fire the shock at the top of the gauge.
export function extract(g, o = {}) {
  const r = A.huntRadius * diff(g, 1.4, 1, 0.85);
  return act(g, { kind: 'hunt', finger: 'both', state: { bx: 0.4, by: 0.2, ba: 2, cx: 0, cy: 0, r, p: 0, phase: 0, needle: 0.1, win: A.shockWindow * diff(g, 1.5, 1, 0.8), label: 'Steer the probe over the bug and hold {interact}', draw: DRAW.hunt, said: 0, off: 0 },
    update(s, dt, g, inp, f) {
      if (!s.phase) {
        s.label = f.used || inp.device === 'touch' ? 'Drag the probe over the bug and keep your finger down' : 'Steer the probe over the bug and hold {interact}';
        // A finger drags the probe from anywhere, so it never covers the bug.
        const k = f.down ? 1 / huntBox(...viewOf(s), g).R * 1.3 : 0;
        s.cx = clamp(s.cx + inp.mx * A.huntCursor * dt + lx(inp) * 2 + f.dx * k, -0.95, 0.95); s.cy = clamp(s.cy + inp.my * A.huntCursor * dt + ly(inp) * 2 - f.dy * k, -0.95, 0.95);
        const d = Math.hypot(s.cx - s.bx, s.cy - s.by); s.on = d < r;
        const flee = s.p > 0.3; if (flee && !s.said) { s.said = 1; o.onMove?.(); }
        // Once, the bug tears free and dives for the far side.
        if (s.said === 1 && (s.p > A.huntSlipAt || s.off > 2.5)) { s.said = 2; s.slip = A.huntSlipSec; s.ba = (Math.hypot(s.bx, s.by) > 0.25 ? Math.atan2(-s.by, -s.bx) : s.ba) + (g.rand() - 0.5); g.sfx('zap', { vol: 0.4 }); g.shake(0.2); o.onLose?.(); }
        s.slip = Math.max(0, (s.slip || 0) - dt);
        s.ba += Math.sin(s.t * 1.7) * 2.2 * dt + Math.sin(s.t * 0.6) * dt;
        if (flee && s.on && !s.slip) s.ba += Math.sin(Math.atan2(s.by - s.cy, s.bx - s.cx) - s.ba) * 3 * dt;
        if (Math.hypot(s.bx, s.by) > 0.7 && !(s.slip > A.huntSlipSec * 0.5)) s.ba += Math.sin(Math.atan2(-s.by, -s.bx) - s.ba) * 6 * dt;
        const sp = A.huntSpeed * (s.slip ? 1.8 : (flee ? 0.75 : 0.4) * (s.on && held(inp) ? 0.6 : 1));
        s.bx += Math.cos(s.ba) * sp * dt; s.by += Math.sin(s.ba) * sp * dt;
        const out = Math.hypot(s.bx, s.by); if (out > 0.9) { s.bx *= 0.9 / out; s.by *= 0.9 / out; }
        const pull = s.on && !s.slip && (held(inp) || g.difficulty === 0 || inp.device === 'touch' && !f.used);
        s.p = pull ? fill(g, o.talk, s.p, A.huntFillPerSec * K(g), dt) : Math.max(0, s.p - A.huntDrainPerSec * dt * (s.slip ? 2 : s.p > 0.5 ? 1 : 0.3));
        s.off = s.on ? 0 : s.off + dt;
        s.needle = damp(s.needle, 0.1 + s.p * 0.7 + (pull ? 0.1 : 0), 6, dt);
        s.pull = pull; o.onStep?.(s, pull, dt);
        if (s.p >= 1) { s.phase = 1; s.t1 = s.t; s.label = 'Press {interact} when the needle hits the red'; g.sfx('qte_ready'); g.input.release('interact'); }
        return;
      }
      s.needle = 0.5 + 0.5 * Math.sin((s.t - s.t1) * A.shockSweep * 3);
      o.onStep?.(s, false, dt);
      if (s.t - s.t1 > 0.4 && pressed(inp)) { if (Math.abs(s.needle - 0.5) < s.win) { g.score(200); return true; } g.sfx('ui_error'); s.miss = (s.miss || 0) + 1; s.win += 0.04; }
    },
    bot(s, inp) {
      if (!s.phase) { inp.mx = clamp((s.bx - s.cx) * 8, -1, 1); inp.my = clamp((s.by - s.cy) * 8, -1, 1); inp.press('interact'); }
      else if (s.t - s.t1 > 0.5 && Math.abs(s.needle - 0.5) < s.win * 0.6) inp.tap('interact');
    },
    end() { g.input.release('interact'); },
  });
}

// Match a waveform in stages to lock a signal.
export function signalLock(g, o = {}) {
  const band = A.lockBand * diff(g, 1.5, 1, 0.8), T = [0.7, 0.25, 0.6];
  return act(g, { kind: 'lock', finger: 'drag', state: { cur: 0.3, target: T[0], p: 0, stage: 0, stages: T.length, label: 'Left and right: match the carrier wave', draw: DRAW.lock },
    update(s, dt, g, inp, f) {
      s.cur = clamp(s.cur + (inp.mx || inp.my) * 0.7 * dt + lx(inp) * 0.5 + f.mx * 1.2, 0, 1); s.target = T[s.stage] + Math.sin(s.t * 1.1) * 0.06 * (s.stage + 1) * 0.6;
      s.on = Math.abs(s.cur - s.target) < band * 0.6;
      const rate = A.lockFillPerSec * 1.6 * K(g);
      s.p = s.on ? fill(g, o.talk, s.p, rate, dt, s.stages - s.stage) : Math.max(0, s.p - A.lockDrainPerSec * dt);
      o.onStep?.((s.stage + s.p) / s.stages);
      if (s.p >= 1) { g.sfx('beep', { rate: 1 + s.stage * 0.2 }); o.onStage?.(s.stage); s.stage++; s.p = 0; if (s.stage >= s.stages) return true; }
    },
    bot(s, inp) { inp.mx = clamp((s.target - s.cur) * 10, -1, 1); },
  });
}

// Choose a pill: steer toward a hand and hold.
export function pills(g, o = {}) {
  return act(g, { kind: 'pills', finger: 'drag', state: { sel: 0, p: 0, label: 'Choose left or right, then hold {interact}', draw: DRAW.pills },
    update(s, dt, g, inp, f) {
      if (inp.device === 'touch') s.label = 'Touch a pill and hold to take it';
      if (f.hit) { const [w, h] = viewOf(s), B = pillBox(w, h, g), side = f.x < w / 2 ? -1 : 1; f.pill = Math.abs(f.x - (w / 2 + side * B.dx)) < Math.max(B.bw * 0.75, w * 0.2) ? side : 0; if (f.pill && f.pill !== s.sel) { s.sel = f.pill; s.p = 0; g.sfx('ui_move'); } }
      s.acc = clamp(damp(s.acc || 0, 0, 2, dt) + inp.lookX, -0.4, 0.4); let d = inp.mx > 0.4 ? 1 : inp.mx < -0.4 ? -1 : 0; if (!d && s.t > 0.4 && Math.abs(s.acc) > 0.25) { d = Math.sign(s.acc); s.acc = 0; }
      if (d && d !== s.sel) { s.sel = d; s.p = 0; g.sfx('ui_move'); }
      // The player may weigh both pills while he speaks; taking one waits until he has finished.
      const wait = !!o.talk && !o.talk.over; s.wait = wait;
      if (pressed(inp) && !s.sel && !wait) g.sfx('ui_error');
      s.p = clamp(s.p + (s.sel && !wait && (held(inp) || f.down && f.pill === s.sel) ? dt / A.pillHoldSec * K(g) : -dt * 2), 0, 1);
      o.onStep?.(s.sel, s.p);
      if (s.p >= 1) return s.sel > 0 ? 'red' : 'blue';
    },
    bot(s, inp) { inp.mx = o.bot === 'blue' ? -1 : 1; inp.press('interact'); }, end() { g.input.release('interact'); },
  });
}

// Breathe in time: hold to draw breath while the ring grows, release as it shrinks.
export function breathe(g, o = {}) {
  const n = o.n || 2, per = A.breathSec;
  return act(g, { kind: 'breathe', state: { p: 0, n, label: o.label || 'Hold {interact} in, release out', draw: DRAW.breathe, ring: 0 },
    update(s, dt, g, inp) {
      const ph = (s.t % per) / per, inhale = ph < 0.5; s.ring = inhale ? ph * 2 : 2 - ph * 2; s.inhale = inhale;
      if (inhale !== s.was) { s.was = inhale; g.sfx('breath', { vol: 0.6, rate: inhale ? 1.1 : 0.85 }); }
      s.good = held(inp) === inhale;
      // Progress never stalls for long: an idle player still settles, only slower.
      s.p = Math.min(1, s.p + dt / (per * n) * (s.good ? 1.15 : 0.3) * K(g));
      o.onStep?.(s.p, s.ring, s.good);
      if (s.p >= 1) { g.score(50); return true; }
    },
    bot(s, inp) { if (s.inhale) inp.press('interact'); else inp.release('interact'); }, end() { g.input.release('interact'); },
  });
}

// A single deliberate press, drawn quietly at the edge of the frame.
export function tap(g, label, o = {}) {
  return act(g, { kind: 'tap', state: { label, draw: DRAW.tap },
    update(s, dt, g, inp) { if (s.t > 0.25 && pressed(inp)) { g.sfx(o.sfx || 'click'); return true; } if (o.auto && s.t > o.auto) return true; },
    bot(s, inp) { if (s.t > 0.5) inp.tap('interact'); } });
}

// Push the stick (or drag) in one direction to carry a gesture through. dir: [x, y]
export function swipe(g, o) {
  const [dx, dy] = o.dir || [0, 1];
  return act(g, { kind: 'swipe', finger: 'drag', state: { v: 0, dx, dy, label: o.label, color: o.color, draw: DRAW.swipe },
    update(s, dt, g, inp, f) {
      // A finger carries the gesture through directly; resting it on the glass works too, more slowly.
      const push = clamp(inp.mx * dx + inp.my * dy, 0, 1) + (held(inp) ? 0.7 : f.down && f.travel < 14 ? 0.5 : 0), drag = Math.max(0, lx(inp) * dx + ly(inp) * dy) * 3 + Math.max(0, f.mx * dx + f.my * dy) / A.touchSwipe;
      const k = dt / (o.sec || 1) * K(g);
      const go = push > 0.1 || drag > 0;
      if (go && o.talk && !o.talk.over) s.v = fill(g, o.talk, s.v, k * Math.max(0.5, Math.min(1, push)) + drag / Math.max(dt, 1e-3), dt);
      else s.v = clamp(s.v + (go ? Math.min(1, push) * k + drag : f.down ? 0 : -dt * (o.drain ?? 0.3)), 0, 1);
      if (s.v > 0 && !s.snd) { s.snd = 1; g.sfx(o.sfx || 'cloth'); }
      o.onStep?.(s.v, dt, go);
      if (s.v >= 1) return true;
    },
    bot(s, inp) { inp.mx = dx; inp.my = dy; } });
}

// ---------------------------------------------------------------- mechanics added for agency
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const aimAt = (eye, at) => { const d = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]; return [Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
const pointOf = (g, t) => { if (typeof t === 'function') return t(); if (Array.isArray(t)) return t; const w = g.where(t); return w.actor ? bodyPoint(w.actor) : w.pos; };
const eyeCam = (g, s, eye) => g.cam.drive(c => { const e = typeof eye === 'function' ? eye() : eye; c.pos = [...e]; c.look = [e[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * 5, e[1] + Math.sin(s.pitch) * 5, e[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * 5]; c.fov = s.fov; c.roll = s.roll || 0; c.aperture = s.soft ?? 0; c.focusOverride = s.focus; }, { blend: s.blend });

// Listen through the character's own eyes. Lines play while the player looks where they like; resting on a
// point of interest notices it. Never blocks: it ends when the lines do.
// o: { eye, at (initial target), lines, spots:[{at, label, text, fn, r}], fov, limit, label, onLine(id, i), min }
export async function attend(g, o) {
  const E = () => (typeof o.eye === 'function' ? o.eye() : o.eye);
  const [y0, p0] = aimAt(E(), pointOf(g, o.at));
  const spots = (o.spots || []).map(s => ({ ...s, seen: false }));
  const lim = Math.max(o.limit ?? 0.7, ...spots.map(s => Math.abs(wrapA(aimAt(E(), pointOf(g, s.at))[0] - y0)) + 0.15));
  const talk = chatter(g, o.lines || [], { onLine: o.onLine });
  const r = await act(g, { kind: 'attend', finger: 'drag', state: { yaw: y0, pitch: p0, fov: o.fov || 50, p: 0, found: 0, total: spots.length, label: o.label || (spots.length ? 'Look around while you listen' : ''), draw: DRAW.attend, note: '', noteT: -9, idle: 0, blend: o.blend },
    init(s) { eyeCam(g, s, E); },
    update(s, dt, g, inp, f) {
      const [fx, fy] = dragLook(s, f, s.fov);
      if (f.tap) { const t = tapped(g, s, f, spots.filter(t => !t.seen), t => pointOf(g, t.at)); if (t) s.seek = t; }
      if (s.seek && (inp.mx || inp.my || f.down && f.travel > 14)) s.seek = null;
      if (s.seek) { const [y, p] = aimAt(E(), pointOf(g, s.seek.at)); s.yaw += wrapA(y - s.yaw) * (1 - Math.exp(-10 * dt)); s.pitch = damp(s.pitch, p, 10, dt); s.idle = 0; }
      const mx = -inp.mx * 1.3 * dt - inp.lookX + fx, my = inp.my * 0.9 * dt - inp.lookY + fy;
      s.idle = Math.abs(mx) + Math.abs(my) > 1e-4 ? 0 : s.idle + dt;
      s.yaw = y0 + clamp(wrapA(s.yaw - y0 + mx), -lim, lim); s.pitch = clamp(s.pitch + my, Math.min(-0.45, p0 - 0.3), Math.max(0.4, p0 + 0.3));
      // Left alone, the gaze drifts back to the speaker.
      if (s.idle > 2.5) { const [y, p] = aimAt(E(), pointOf(g, o.at)); s.yaw += wrapA(y - s.yaw) * (1 - Math.exp(-1.2 * dt)); s.pitch = damp(s.pitch, p, 1.2, dt); }
      const e = E(); let cur = null, best = 9;
      for (const t of spots) { if (t.seen) continue; const [y, p] = aimAt(e, pointOf(g, t.at)); t.dir = -Math.sign(wrapA(y - s.yaw)); const d = Math.hypot(wrapA(y - s.yaw), p - s.pitch); if (d < (t.r || 0.15) && d < best) { best = d; cur = t; } }
      if (s.seek) cur = s.seek;
      if (cur !== s.cur) { s.cur = cur; s.p = 0; if (cur) g.sfx('ui_move', { vol: 0.5 }); }
      s.on = cur?.label || ''; s.marks = spots.filter(t => !t.seen).map(t => pointOf(g, t.at));
      const hit = pressed(inp);
      if (cur) { s.p += dt / A.attendDwellSec * K(g); if (hit || s.seek === cur && s.p > 0.3) s.p = 1; if (s.p >= 1) { s.seek = null; cur.seen = true; s.found++; s.p = 0; s.note = cur.text || cur.label; s.noteT = s.t; g.sfx('ui_ok', { vol: 0.6 }); g.score(A.noticeScore, 'notice'); g.stats.secrets++; cur.fn?.(g); } }
      else if (hit && talk.speaking && g.line.t > 0.6 && !g.auto) talk.skip();
      o.onStep?.(s, dt);
      if (talk.over && s.t >= q(g, o.min || 0)) return s.found || 'none';
    },
    bot(s, inp) { const t = spots.find(t => !t.seen); const [y, p] = aimAt(E(), pointOf(g, t && s.found < (o.autoSpots ?? 1) ? t.at : o.at)); inp.mx = clamp(-wrapA(y - s.yaw) * 4, -1, 1); inp.my = clamp((p - s.pitch) * 4, -1, 1); },
    end() { g.cam.focusOverride = undefined; },
  });
  await talk;
  return r;
}

// Keep the gaze on a subject while distractions pull it away.
// o: { eye, at, pulls:[points], label, sec, fov, onStep(p, on), onSlip, start:[yaw, pitch], pull, apply(yaw, pitch, s) instead of moving the camera }
export function focus(g, o) {
  const E = () => (typeof o.eye === 'function' ? o.eye() : o.eye), [y0, p0] = aimAt(E(), pointOf(g, o.at));
  const r = (o.r || A.focusRadius) * diff(g, 1.5, 1, 0.85), pulls = (o.pulls || []).map(p => { const [y, q2] = aimAt(E(), pointOf(g, p)); const dy = wrapA(y - y0), dp = q2 - p0, l = Math.hypot(dy, dp) || 1; return [dy / l, dp / l]; });
  return act(g, { kind: 'focus', finger: 'drag', state: { yaw: y0, pitch: p0, fov: o.fov || 40, p: 0, r, label: o.label, draw: DRAW.focus, ox: o.start?.[0] || 0, oy: o.start?.[1] || 0, k: 0, ring: o.ring, next: 0.6, px: 0, py: 0, slip: 0 },
    init(s) { if (o.apply) o.apply(y0 + s.ox, p0 + s.oy, s); else eyeCam(g, s, E); },
    update(s, dt, g, inp, F) {
      let [fx, fy] = dragLook(s, F, s.fov); const sx = s.ring?.[1] || 1; if (s.ring) { fx *= sx * 0.5 / s.ring[0]; fy *= 0.5 / s.ring[0]; }
      s.next -= dt;
      if (s.next <= 0) { s.next = A.focusPullEverySec * (0.7 + g.rand() * 0.6); const a = g.rand() * 6.28; const d = pulls.length ? pulls[s.k++ % pulls.length] : [Math.cos(a), Math.sin(a) * 0.5]; s.px = d[0]; s.py = d[1]; s.kick = 1; if (o.pullSfx) sfx(g, o.pullSfx, { vol: 0.5 }); }
      s.kick = Math.max(0, (s.kick || 0) - dt * 1.2);
      const f = A.focusPull * (o.pull ?? 1) * diff(g, 0.6, 1, 1.25) * (0.35 + s.kick);
      s.ox = clamp(s.ox + (s.px * f - sx * inp.mx * A.focusControl) * dt - sx * inp.lookX * 0.8 + fx, -0.6, 0.6); s.oy = clamp(s.oy + (s.py * f + inp.my * A.focusControl) * dt - inp.lookY * 0.8 + fy, -0.4, 0.4);
      if (held(inp) || F.down) { s.ox = damp(s.ox, 0, 1.5, dt); s.oy = damp(s.oy, 0, 1.5, dt); }
      const [y, p] = aimAt(E(), pointOf(g, o.at)); s.yaw = y + s.ox; s.pitch = p + s.oy; o.apply?.(s.yaw, s.pitch, s);
      s.on = Math.hypot(s.ox, s.oy) < r;
      s.p = s.on ? fill(g, o.talk, s.p, K(g) / (o.sec || 3.5), dt) : Math.max(0, s.p - dt * 0.04);
      s.slip = s.on ? 0 : s.slip + dt; if (s.slip > 1.5 && !s.slipped) { s.slipped = 1; o.onSlip?.(); }
      o.onStep?.(s.p, s.on, s);
      if (s.p >= 1 || (o.max && s.t > o.max && (!o.talk || o.talk.over))) { g.sfx('success', { vol: 0.5 }); g.score(75); return true; }
    },
    bot(s, inp) { inp.mx = clamp((s.ring?.[1] || 1) * s.ox * 12, -1, 1); inp.my = clamp(-s.oy * 12, -1, 1); },
  });
}

// Press as a sweeping marker crosses the window. Misses widen it. o: {label, n, win, speed, onHit(i, perfect), onMiss, onStep}
export function timing(g, o) {
  const n = o.n || 1, w0 = (o.win || A.timingWindow) * diff(g, 1.5, 1, 0.8);
  return act(g, { kind: 'timing', state: { v: 0, c: 0.5, w: w0, hits: 0, n, label: o.label, color: o.color, draw: DRAW.timing, ph: 0, fb: '', fbT: -9 },
    update(s, dt, g, inp) {
      s.ph += dt * (o.speed || A.timingSweep) * (1 + s.hits * 0.12); s.v = 0.5 - 0.5 * Math.cos(s.ph * Math.PI);
      o.onStep?.(s.hits / n, s);
      if (s.t > 0.3 && pressed(inp)) {
        const d = Math.abs(s.v - s.c);
        if (d < s.w || g.quick) {
          const perfect = d < s.w * 0.4; s.hits++; s.fb = perfect ? 'PERFECT' : 'GOOD'; s.fbT = s.t; g.score(perfect ? 60 : 30); if (perfect) g.stats.perfect++;
          g.sfx(o.sfx || 'qte_hit', { rate: 1 + s.hits * 0.08 }); o.onHit?.(s.hits, perfect);
          if (s.hits >= n) return true;
          s.c = 0.3 + g.rand() * 0.4; s.w = w0;
        } else { s.fb = 'MISS'; s.fbT = s.t; s.w = Math.min(0.4, s.w + 0.04); g.sfx('qte_miss', { vol: 0.6 }); o.onMiss?.(); }
      }
    },
    bot(s, inp) { if (s.t > 0.5 && Math.abs(s.v - s.c) < s.w * 0.5) inp.tap('interact'); } });
}

// Fight against a hold: alternate left and right, tap, or hold. With `futile` it ends after `sec` whatever happens.
// o: {label, need, sec, futile, onPush(side, v), onStep(v, k)}
export function struggle(g, o) {
  const need = Math.round((o.need || A.strugglePushes) * diff(g, 0.7, 1, 1.2)), sec = o.sec || 4;
  return act(g, { kind: 'struggle', finger: 'both', state: { v: 0, k: 0, side: 0, want: 1, label: o.label, futile: !!o.futile, color: o.color, draw: DRAW.struggle, acc: 0, held: 0, pushes: 0 },
    update(s, dt, g, inp, f) {
      s.acc = clamp(s.acc * Math.exp(-6 * dt) + inp.lookX + f.mx * 3, -1, 1);
      const side = Math.abs(inp.mx) > 0.5 ? Math.sign(inp.mx) : Math.abs(s.acc) > 0.18 ? Math.sign(s.acc) : 0;
      let push = 0;
      if (side && side !== s.side) { s.side = side; s.acc = 0; push = side; }
      if (pressed(inp)) push = s.want;
      s.held = held(inp) ? s.held + dt : 0; if (s.held > 0.3) { s.held = 0.05; push = s.want; }
      if (push) { s.want = -push; s.k = 1; s.dir = push; s.pushes++; s.v = Math.min(1, s.v + K(g) / need); sfx(g, o.sfx || 'cloth', { vol: 0.7 }); if (s.pushes % 3 === 1 && o.sfx !== 'grunt') sfx(g, 'grunt', { vol: 0.5 }); o.onPush?.(push, s.v, s); }
      s.k = Math.max(0, s.k - dt * 4);
      if (o.futile) { s.v = Math.max(0, s.v - dt * 0.5); s.clock = clamp(s.t / q(g, sec), 0, 1); o.onStep?.(s.clock, s.k, s); if (s.clock >= 1) { g.score(Math.min(100, s.pushes * 8)); return true; } return; }
      if (!push) s.v = Math.max(0, s.v - dt * A.struggleDecay); o.onStep?.(s.v, s.k, s);
      if (s.v >= 1 - 1e-6 || s.t > (o.max || 14)) { g.score(75); return true; }
    },
    bot(s, inp) { inp.mx = Math.floor(s.t * 7) % 2 ? 1 : -1; }, end() { g.input.release('interact'); } });
}

// Press in time with a pulse. o: {label, n, bpm, onBeat(hit, streak), onStep, max}
export function rhythm(g, o) {
  const per = 60 / (o.bpm || 100), n = o.n || 6, win = A.rhythmWindowSec * diff(g, 1.4, 1, 0.85);
  return act(g, { kind: 'rhythm', state: { per, n, hits: 0, streak: 0, label: o.label, color: o.color, draw: DRAW.rhythm, last: -1, tick: -1, fb: '', fbT: -9 },
    update(s, dt, g, inp) {
      const b = s.t / per, i = Math.round(b), off = Math.abs(b - i) * per; s.b = b;
      if (Math.floor(b) !== s.tick) { s.tick = Math.floor(b); if (o.tick) g.sfx(o.tick, { vol: 0.35 }); }
      if (pressed(inp) && i > 0 && i !== s.last) {
        if (off < win || g.quick) { s.last = i; s.hits++; s.streak++; s.fb = off < win * 0.4 ? 'PERFECT' : 'GOOD'; s.fbT = s.t; g.score(10 + s.streak * 5); g.sfx(o.sfx || 'qte_hit', { rate: 1 + Math.min(8, s.streak) * 0.05, vol: 0.6 }); o.onBeat?.(true, s.streak, s); }
        else { s.streak = 0; s.fb = 'OFF BEAT'; s.fbT = s.t; o.onBeat?.(false, 0, s); }
      }
      o.onStep?.(s.hits / n, s);
      if (s.hits >= n || s.t > (o.max || per * n * 2.5 + 3)) return true;
    },
    bot(s, inp) { const b = s.t / per, i = Math.round(b); if (i > 0 && i !== s.last && Math.abs(b - i) * per < 0.03) inp.tap('interact'); } });
}

// Project a world point through the simulation camera into cursor space (-1..1, y up).
export function project(g, p, aspect = 16 / 9) {
  const [x, y] = toPx(g, p, 1000 * aspect, 1000);
  return [x / (500 * aspect) - 1, 1 - y / 500];
}
// Steer a cursor over points in the frame and select them, or tap them directly. spots: [{at (world) | xy, label, text, fn, r, key}]
// o: {label, need, pick (resolve with the first key chosen), timeout, backdrop(c,w,h,s,g), onStep}
export function spots(g, o) {
  const list = o.spots.map((t, i) => ({ key: i, ...t, done: false }));
  const need = o.pick ? 1 : o.need ?? list.length;
  return act(g, { kind: 'spots', finger: 'drag', state: { cx: 0, cy: 0, list, found: 0, need, label: o.label, draw: DRAW.spots, back: o.backdrop, note: '', noteT: -9, aspect: 16 / 9, style: o.style, end: 0 },
    update(s, dt, g, inp, f) {
      const [vw, vh] = viewOf(s), asp = s.aspect = vw / vh, half = vh / 2;
      // On a narrow screen, widen the shot until every target is inside it.
      if (asp < 1.3 && s.fitted !== asp) {
        s.fitted = asp; const C = g.cam, d0 = Math.hypot(C.look[0] - C.pos[0], C.look[1] - C.pos[1], C.look[2] - C.pos[2]); let span = 0;
        const t0 = Math.tan(C.fov * Math.PI / 360);
        for (const t of list) if (t.at) { const [x] = project({ cam: { pos: C.pos, look: C.look, fov: C.fov } }, pointOf(g, t.at), 1.6); span = Math.max(span, Math.abs(x) * 1.6 * t0 * d0 * 2 * 1.35); }
        if (span) fit(g, span);
      }
      if ((inp.lookX || inp.lookY) && inp.device === 'keys' && !inp.mx && !inp.my && !g.auto) { s.cx = inp.ax; s.cy = inp.ay; }
      else { s.cx = clamp(s.cx + (inp.mx * A.cursorSpeed * dt) / asp + inp.lookX * 1.5, -0.97, 0.97); s.cy = clamp(s.cy + inp.my * A.cursorSpeed * dt - inp.lookY * 1.5, -0.95, 0.95); }
      const touch = f.down || f.tap;
      if (touch) { s.cx = f.nx; s.cy = f.ny; }
      let cur = null, best = 9;
      for (const t of list) {
        if (t.at) { t.wp = pointOf(g, t.at); t.xy = project(g, t.wp, asp); }
        if (t.done) continue;
        // Targets are never smaller than a fingertip.
        const r = Math.max(t.r || 0.16, (touch ? A.touchTargetPx : 22) / half), d = Math.hypot((t.xy[0] - s.cx) * asp, t.xy[1] - s.cy);
        if (d < r && d < best) { best = d; cur = t; }
      }
      if (cur !== s.cur) { s.cur = cur; s.dwell = 0; if (cur) { g.sfx('ui_move', { vol: 0.5 }); o.onHover?.(cur); } }
      o.onStep?.(s, dt);
      if (s.end) return s.t > s.end ? s.result : undefined;
      s.dwell = (s.dwell || 0) + dt;
      if (cur && s.t > 0.25 && (pressed(inp) || f.up && f.travel < 30 || (o.dwell && s.dwell > o.dwell / K(g)))) {
        cur.done = true; s.found++; s.cur = null; g.sfx(o.sfx || 'ui_ok'); g.score(A.noticeScore / 2 | 0, 'notice'); cur.fn?.(g, cur);
        if (cur.text) { s.note = cur.text; s.noteT = s.t; }
        if (s.found >= need) { s.result = o.pick ? cur.key : s.found; if (!cur.text || o.pick) return s.result; s.end = s.t + q(g, 1.4); }
      }
      if (o.timeout && s.t > o.timeout * (g.quick ? 0.1 : 1)) return o.pick ? list[0].key : s.found || 'none';
    },
    bot(s, inp) { const t = (o.bot !== undefined && list.find(t => t.key === o.bot)) || list.find(t => !t.done); if (!t?.xy || s.end) return; const dx = t.xy[0] - s.cx, dy = t.xy[1] - s.cy; inp.mx = clamp(dx * 6, -1, 1); inp.my = clamp(dy * 6, -1, 1); if (s.cur === t && s.t > 0.6) inp.tap('interact'); } });
}
