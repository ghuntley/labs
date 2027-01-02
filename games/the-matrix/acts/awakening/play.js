// Bespoke mechanics for act 1. Each has an autopilot and works with a stick and one button.
import { A, clamp, damp, lerp, diff, pressed, held, sfx } from './lib.js';
import { DRAW, SCREENS, device } from './hud.js';

export const overlay = (g, kind, o = {}) => g.screen({ kind: 'awk-' + kind, paint: SCREENS[kind], ...o });
export const painter = f => (c, w, h, s, g) => { device(g); f(c, w, h, s, g); };
const act = (g, def) => { if (def.state?.draw) def.state.draw = painter(def.state.draw); return g.activity({ control: 'none', touch: ['interact'], ...def }); };
// Mouse or stick look as an extra nudge.
const lx = inp => inp.lookX * 0.6, ly = inp => -inp.lookY * 0.6;
const K = g => (g.quick ? 8 : 1);

// Tune a cursor into a drifting band to lock each digit of the trace.
export function trace(g, o = {}) {
  const n = A.traceDigits, width = A.traceBand * diff(g, 1.5, 1, 0.8);
  return act(g, { kind: 'trace', state: { n, locked: 0, lock: 0, cur: 0.5, band: 0.5, width, digits: '3125550690', label: 'Move up and down to hold the marker in the signal', draw: DRAW.trace },
    update(s, dt, g, inp) {
      s.cur = clamp(s.cur + inp.my * A.traceCursor * dt + ly(inp), 0, 1);
      s.band = 0.5 + 0.32 * Math.sin(s.t * (0.9 + s.locked * 0.08) * A.traceDrift * 2 + s.locked * 1.7);
      s.inside = Math.abs(s.cur - s.band) < s.width;
      s.lock = clamp(s.lock + (s.inside ? dt / (A.traceLockSec * (s.locked < 3 ? 0.7 : 1)) : -dt * 0.5) * K(g), 0, 1);
      if (s.lock >= 1) {
        const step = s.locked === 0 ? 3 : 1; s.locked = Math.min(n, s.locked + step); s.lock = 0;
        g.sfx('beep', { rate: 0.8 + s.locked * 0.07 }); g.score(20); g.intensity(0.3 + s.locked / n * 0.6); o.onLock?.(s.locked / n);
        if (s.locked >= n) { g.sfx('success'); return true; }
      }
    },
    bot(s, inp) { inp.my = clamp((s.band - s.cur) * 8, -1, 1); },
  });
}

// Whatever key is pressed, the message types itself.
export function possessed(g, msg, label = 'Press any key to break out') {
  return act(g, { kind: 'keys', touch: ['interact', 'attack'], state: { msg, n: 0, label, hitK: -1, hitT: 0, idle: 0, prev: 0, draw: DRAW.keys },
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

// Hold a button to fill a meter. o: {label, sec, onStep(v), drain}
export function holdFill(g, o) {
  return act(g, { kind: 'hold', state: { v: 0, label: o.label, color: o.color, draw: DRAW.meter },
    update(s, dt, g, inp) {
      const on = held(inp);
      if (on && !s.was) g.sfx(o.sfx || 'click'); s.was = on;
      s.v = clamp(s.v + (on ? dt / ((o.sec || 1.5) * diff(g, 0.7, 1, 1.2)) * K(g) : -dt * (o.drain ?? 0.4)), 0, 1);
      o.onStep?.(s.v, on, dt);
      if (s.v >= 1) return true;
    },
    bot(s, inp) { inp.press('interact'); }, end() { g.input.release('interact'); },
  });
}

// Keep a needle inside a moving band. o: {label, sec, width, onStep}
export function steady(g, o) {
  const w = (o.width || 0.14) * diff(g, 1.5, 1, 0.8);
  return act(g, { kind: 'steady', state: { v: 0.5, c: 0.5, p: 0, lo: 0.4, hi: 0.6, label: o.label, draw: DRAW.meter },
    update(s, dt, g, inp) {
      s.c = 0.5 + 0.28 * Math.sin(s.t * 0.8) + 0.08 * Math.sin(s.t * 2.1); s.lo = s.c - w; s.hi = s.c + w;
      s.v = clamp(s.v + (inp.mx || inp.my) * 0.9 * dt + lx(inp) * 0.5 + Math.sin(s.t * 3.3) * 0.08 * dt, 0, 1);
      const on = Math.abs(s.v - s.c) < w; s.p = clamp(s.p + (on ? dt / (o.sec || 4) * K(g) : -dt * 0.05), 0, 1);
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
      if ((side && side !== s.side) || pressed(inp)) { if (side) s.side = side; s.burst = (s.burst || 0) + A.climbStepM; sfx(g, 'step', { vol: 0.5 }); }
      const b = Math.min(s.burst || 0, dt * 6); s.burst -= b; push += b;
      s.y = Math.min(H, s.y + push * K(g)); s.v = s.y / H; a.pos = [lerp(from[0], to[0], s.v), from[1] + s.y, lerp(from[2], to[2], s.v)];
      if (s.v >= 1) return true;
    },
    init(s) { s.burst = 0; },
    bot(s, inp) { inp.mx = Math.floor(s.t * 6) % 2 ? 1 : -1; },
    end() { a.pose(null); },
  });
}

// Look around from a fixed eye point and dwell on targets. targets: [{at, label, fn}]
export function lookAround(g, eye, yaw0, targets, o = {}) {
  const need = o.need ?? targets.length;
  const aim = t => { const d = [t.at[0] - eye[0], t.at[1] - eye[1], t.at[2] - eye[2]]; return [Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lim = Math.max(o.limit ?? 1.6, ...targets.map(t => Math.abs(wrapA(aim(t)[0] - yaw0)) + 0.2));
  return act(g, { kind: 'look', state: { yaw: yaw0, pitch: o.pitch || 0, p: 0, found: 0, label: o.label || 'Look around', draw: DRAW.look, left: [...targets] },
    init(s) { g.cam.drive(c => { c.pos = [...eye]; c.look = [eye[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * 5, eye[1] + Math.sin(s.pitch) * 5, eye[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * 5]; c.fov = o.fov || 55; c.roll = 0; c.aperture = 0.2; }); },
    update(s, dt, g, inp) {
      s.yaw = yaw0 + clamp(wrapA(s.yaw - yaw0 - inp.mx * 1.6 * dt - inp.lookX), -lim, lim); s.pitch = clamp(s.pitch + inp.my * 1.1 * dt - inp.lookY, -0.7, 0.6);
      const t = s.left.find(t => { const [y, p] = aim(t); return Math.hypot(wrapA(y - s.yaw), p - s.pitch) < (t.r || 0.16); });
      if (t !== s.cur) { s.cur = t; s.p = 0; if (t) g.sfx('ui_move'); }
      s.on = t ? t.label : '';
      // After a while, point the way.
      s.hint = !t && s.left[0] && s.t > A.lookHintSec ? -Math.sign(wrapA(aim(s.left[0])[0] - s.yaw)) : 0;
      if (t) { s.p += dt / (o.dwell || 0.8) * K(g); if (pressed(inp)) s.p = 1; if (s.p >= 1) { s.left.splice(s.left.indexOf(t), 1); s.found++; s.p = 0; g.sfx('ui_ok'); g.score(50); t.fn?.(g); } }
      if (s.found >= need) return s.found;
      if (o.timeout && s.t > o.timeout * (g.quick ? 0.1 : 1)) return s.found || 'none';
    },
    bot(s, inp) { const t = s.left[0]; if (!t) return; const [y, p] = aim(t); inp.mx = clamp(-wrapA(y - s.yaw) * 4, -1, 1); inp.my = clamp((p - s.pitch) * 4, -1, 1); },
  });
}

// Scribble a signature.
export function sign(g) {
  return act(g, { kind: 'sign', state: { cx: -0.7, cy: 0, pts: [[-0.7, 0]], len: 0, label: 'Move to sign for the package', draw: DRAW.sign },
    update(s, dt, g, inp) {
      const nx = clamp(s.cx + inp.mx * 1.8 * dt + lx(inp) * 2, -0.95, 0.95), ny = clamp(s.cy + inp.my * 2.4 * dt + ly(inp) * 3, -0.9, 0.9), d = Math.hypot(nx - s.cx, ny - s.cy);
      if (d > 0) { s.len += d; s.cx = nx; s.cy = ny; s.pts.push([nx, ny]); if (s.pts.length % 12 === 0) sfx(g, 'click', { vol: 0.3 }); }
      if (pressed(inp) && s.t > 0.4 || s.len > 3.2 / K(g)) return true;
    },
    bot(s, inp) { inp.mx = 0.5; inp.my = Math.sin(s.t * 14); if (s.cx > 0.9) inp.tap('interact'); },
  });
}

// Edge along a ledge, countering sway and gusts. onMove(u, sway).
export function ledge(g, o) {
  const ease = diff(g, 0.6, 1, 1.25);
  return act(g, { kind: 'ledge', state: { u: 0, sway: 0, vel: 0, grip: 1, next: 2.5, warn: 0, gust: 0, gdir: 1, label: 'Hold forward to edge along. Left and right keep balance. Hold {interact} to grip.', draw: DRAW.ledge },
    update(s, dt, g, inp) {
      const grip = held(inp), move = !grip && inp.my > 0.2;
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
  return act(g, { kind: 'hunt', state: { bx: 0.4, by: 0.2, ba: 2, cx: 0, cy: 0, r, p: 0, phase: 0, needle: 0.1, win: A.shockWindow * diff(g, 1.5, 1, 0.8), label: 'Steer the probe over the bug and hold {interact}', draw: DRAW.hunt, said: 0, off: 0 },
    update(s, dt, g, inp) {
      if (!s.phase) {
        s.cx = clamp(s.cx + inp.mx * A.huntCursor * dt + lx(inp) * 2, -0.95, 0.95); s.cy = clamp(s.cy + inp.my * A.huntCursor * dt + ly(inp) * 2, -0.95, 0.95);
        const d = Math.hypot(s.cx - s.bx, s.cy - s.by); s.on = d < r;
        const flee = s.p > 0.45; if (flee && !s.said) { s.said = 1; o.onMove?.(); }
        s.ba += Math.sin(s.t * 1.7) * 2.2 * dt + Math.sin(s.t * 0.6) * dt;
        if (flee && s.on) s.ba += Math.sin(Math.atan2(s.by - s.cy, s.bx - s.cx) - s.ba) * 3 * dt;
        if (Math.hypot(s.bx, s.by) > 0.7) s.ba += Math.sin(Math.atan2(-s.by, -s.bx) - s.ba) * 6 * dt;
        const sp = A.huntSpeed * (flee ? 0.75 : 0.4) * (s.on && held(inp) ? 0.6 : 1);
        s.bx += Math.cos(s.ba) * sp * dt; s.by += Math.sin(s.ba) * sp * dt;
        const pull = s.on && (held(inp) || g.difficulty === 0);
        s.p = clamp(s.p + (pull ? A.huntFillPerSec * dt * K(g) : -A.huntDrainPerSec * dt * (s.p > 0.5 ? 1 : 0.3)), 0, 1);
        s.off = s.on ? 0 : s.off + dt; if (s.off > 2.5 && s.said === 1) { s.said = 2; o.onLose?.(); }
        s.needle = damp(s.needle, 0.1 + s.p * 0.7 + (pull ? 0.1 : 0), 6, dt);
        o.onStep?.(s, pull, dt);
        if (s.p >= 1) { s.phase = 1; s.t1 = s.t; s.label = 'Press {interact} when the needle hits the red'; g.sfx('qte_ready'); g.input.release('interact'); if (s.said < 2) o.onLose?.(); }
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
  return act(g, { kind: 'lock', state: { cur: 0.3, target: T[0], p: 0, stage: 0, stages: T.length, label: 'Left and right: match the carrier wave', draw: DRAW.lock },
    update(s, dt, g, inp) {
      s.cur = clamp(s.cur + (inp.mx || inp.my) * 0.7 * dt + lx(inp) * 0.5, 0, 1); s.target = T[s.stage] + Math.sin(s.t * 1.1) * 0.06 * (s.stage + 1) * 0.6;
      s.on = Math.abs(s.cur - s.target) < band * 0.6;
      s.p = clamp(s.p + (s.on ? A.lockFillPerSec * 1.6 * dt * K(g) : -A.lockDrainPerSec * dt), 0, 1);
      o.onStep?.((s.stage + s.p) / s.stages);
      if (s.p >= 1) { g.sfx('beep', { rate: 1 + s.stage * 0.2 }); o.onStage?.(s.stage); s.stage++; s.p = 0; if (s.stage >= s.stages) return true; }
    },
    bot(s, inp) { inp.mx = clamp((s.target - s.cur) * 10, -1, 1); },
  });
}

// Choose a pill: steer toward a hand and hold.
export function pills(g, o = {}) {
  return act(g, { kind: 'pills', state: { sel: 0, p: 0, label: 'Choose left or right, then hold {interact}', draw: DRAW.pills },
    update(s, dt, g, inp) {
      s.acc = clamp((s.acc || 0) + inp.lookX, -0.3, 0.3); let d = inp.mx > 0.4 ? 1 : inp.mx < -0.4 ? -1 : 0; if (!d && Math.abs(s.acc) > 0.15) { d = Math.sign(s.acc); s.acc = 0; }
      if (d && d !== s.sel) { s.sel = d; s.p = 0; g.sfx('ui_move'); }
      if (pressed(inp) && !s.sel) g.sfx('ui_error');
      s.p = clamp(s.p + (s.sel && held(inp) ? dt / A.pillHoldSec * K(g) : -dt * 2), 0, 1);
      o.onStep?.(s.sel, s.p);
      if (s.p >= 1) return s.sel > 0 ? 'red' : 'blue';
    },
    bot(s, inp) { inp.mx = o.bot === 'blue' ? -1 : 1; inp.press('interact'); }, end() { g.input.release('interact'); },
  });
}
