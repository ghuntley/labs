// Bespoke mechanics for the training act, built on g.activity.
// Every one accepts attack, interact or jump, works on touch, times out safely and has an autopilot.
import { TUNE, clamp, damp, diff, wrap, D, shake } from './lib.js';

const ACTS = ['attack', 'interact', 'jump'];
export const hit = inp => { let h = false; for (const a of ACTS) if (inp.consume(a)) h = true; return h; };
export const held = inp => ACTS.some(a => inp.down[a]);
export const keyName = (g, a = 'attack') => (g.input.device === 'touch' ? (a === 'jump' ? 'Jump' : 'Act') : g.input.device === 'pad' ? (a === 'jump' ? 'A' : 'X') : a === 'jump' ? 'Space' : 'E');
const moveName = g => (g.input.device === 'keys' ? 'WASD' : 'the stick');
export const assist = n => 1 + (TUNE.on.assist ? Math.min(TUNE.assistMax, n * TUNE.assistPerMiss) : 0);

// Buffered press: returns true once when a press happened within the buffer window.
export function buffered(s, inp, ready = true) {
  if (hit(inp)) s.bufT = s.t;
  if (ready && s.bufT !== undefined && s.t - s.bufT <= (TUNE.on.buffer ? TUNE.inputBufferSec : 0)) { s.bufT = undefined; return true; }
  return false;
}

// ---------------------------------------------------------------- HUD
const GREEN = '#7dffa8', AMBER = '#ffc46b', RED = '#ff6a5a';
const FONT = '"MX Cond", system-ui, sans-serif';
// Text on a dark plate so it reads over the white Construct as well as a blackout.
function plate(c, text, x, y, size, color, weight = 600) {
  c.font = `${weight} ${size}px ${FONT}`;
  const tw = c.measureText(text).width + size * 1.4;
  c.fillStyle = 'rgba(0,10,6,.62)'; c.fillRect(x - tw / 2, y - size * 0.75, tw, size * 1.5);
  c.fillStyle = color; c.fillText(text, x, y + 1);
}
// Where the gauges sit: low on desktop, above the thumbs on touch screens.
export function layout(w, h, g) {
  const px = clamp(Math.round(Math.min(h, w * 1.3) / 34), 13, 22), touch = g?.input?.device === 'touch', tall = h > w;
  return { px, top: Math.max(h * 0.09, 44), bottom: tall ? h * 0.58 : touch ? h * 0.8 : h * 0.8, side: !tall, bw: Math.min(360, w * (tall ? 0.7 : 0.5)) };
}
export function hud(c, w, h, s, g) {
  const L = layout(w, h, g), { px, bw } = L, n = s.gauges?.length || 0, row = px * 2.5, y0 = (s.hudY ? h * s.hudY : L.bottom) - n * row + px;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowBlur = 0;
  let ty = L.top;
  if (s.title) { plate(c, s.title, w / 2, ty, px * 1.25, '#f2fff6'); ty += px * 1.8; }
  const sub = typeof s.sub === 'function' ? s.sub(g) : s.sub;
  if (sub) { plate(c, sub, w / 2, ty, px * 0.95, '#cfe8dc', 400); ty += px * 1.6; }
  if (s.pips) { const [k, m] = s.pips; for (let i = 0; i < m; i++) { c.beginPath(); c.arc(w / 2 + (i - (m - 1) / 2) * px * 1.3, ty, px * 0.32, 0, 7); c.fillStyle = i < k ? GREEN : 'rgba(0,10,6,.6)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.stroke(); } }
  s.paint?.(c, w, h, s, g, px, L);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (s.flashT > 0 && s.flash) { c.globalAlpha = Math.min(1, s.flashT * 2); plate(c, s.flash, w / 2, s.ring ? h * (s.ring.y ?? 0.5) - px * 4.5 : y0 - px * 3, px * 1.4, s.flashC || GREEN, 700); c.globalAlpha = 1; }
  const x = w / 2 - bw / 2;
  if (n) { c.fillStyle = 'rgba(0,10,6,.6)'; c.fillRect(x - px, y0 - px * 1.8, bw + px * 2, n * row + px * 0.6); c.fillStyle = 'rgba(125,255,168,.5)'; c.fillRect(x - px, y0 - px * 2.4 + n * row + px * 1.2, bw + px * 2, 1.5); }
  (s.gauges || []).forEach((b, i) => {
    const y = y0 + i * row, bh = Math.max(8, px * 0.6);
    c.font = `600 ${px * 0.9}px ${FONT}`; c.fillStyle = '#e8f5ec'; c.fillText(b.label || '', w / 2, y - px * 0.85);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x, y, bw, bh);
    const v = clamp(b.v, 0, 1);
    if (b.lo !== undefined) {
      const inb = v >= b.lo && v <= b.hi, lo = clamp(b.lo, 0, 1), hi = clamp(b.hi, 0, 1);
      c.fillStyle = inb ? 'rgba(125,255,168,.7)' : 'rgba(125,255,168,.35)'; c.fillRect(x + bw * lo, y, bw * (hi - lo), bh);
      if (b.core) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x + bw * b.core[0], y, bw * (b.core[1] - b.core[0]), bh); }
      c.fillStyle = inb ? '#fff' : AMBER; c.fillRect(x + bw * v - 3, y - 5, 6, bh + 10);
    } else { c.fillStyle = b.color || GREEN; c.fillRect(x, y, bw * v, bh); }
  });
  if (s.ring) {
    const r = s.ring, R = px * 2.2, cx = w / 2, cy = r.y === undefined ? h / 2 : L.side ? h * r.y : L.bottom - R;
    c.fillStyle = 'rgba(0,10,6,.5)'; c.beginPath(); c.arc(cx, cy, R + 6, 0, 7); c.fill();
    c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    c.strokeStyle = r.color || GREEN; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(r.v, 0, 1)); c.stroke();
    if (r.pulse) { c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R * (1 + r.pulse), 0, 7); c.stroke(); }
  }
  if (s.reticle) { c.strokeStyle = s.reticle === 2 ? GREEN : 'rgba(255,255,255,.8)'; c.shadowColor = '#000'; c.shadowBlur = 4; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, s.reticle === 2 ? 14 : 8, 0, 7); c.stroke(); c.shadowBlur = 0; }
}
export const say = (s, text, color) => { s.flash = text; s.flashC = color; s.flashT = 1.1; };
export { GREEN, AMBER, RED };

// Wrapper: shared HUD, flash timer, and a safety timeout so nobody is ever stuck.
export function act(g, def) {
  const max = def.max ?? TUNE.activityMaxSec;
  return g.activity({
    kind: def.kind, control: def.control ?? 'none', touch: def.touch || ['attack'], real: def.real,
    state: { draw: hud, flashT: 0, miss: 0, ...def.state },
    init: def.init, end: def.end, bot: def.bot,
    update(s, dt, g, inp) {
      if (s.flashT > 0) s.flashT -= dt;
      if (def.late && TUNE.on.lateHint && !s.lateShown && s.t > TUNE.lateHintSec) { s.lateShown = true; const h = def.late(s); if (h) { say(s, h, AMBER); s.flashT = 2.5; } }
      const r = def.update(s, dt, g, inp);
      if (r !== undefined && r !== false && r !== null) return r;
      if (s.t > max) return def.timeout ?? 'timeout';
    },
  });
}
const botTap = (s, inp, rate = 8) => { const k = Math.floor(s.t * rate); if (k !== s.bk) { s.bk = k; inp.tap('attack'); } };

// ---------------------------------------------------------------- struggle: mash (or hold) to fill
export function struggle(g, o = {}) {
  const per = TUNE.strugglePerPress * (o.ease || 1) * diff(g) * (g.quick ? 4 : 1);
  return act(g, {
    kind: 'struggle', max: TUNE.struggleMaxSec, late: s => s.p < 0.6 && 'Holding the button works too', state: { p: 0, title: o.title, sub: g => `Press ${keyName(g)} repeatedly, or hold`, ring: { v: 0, y: 0.74, pulse: 0 } },
    update(s, dt, g, inp) {
      if (hit(inp)) { s.p += per; s.ring.pulse = 0.5; o.onPress?.(s); }
      else if (held(inp)) s.p += TUNE.struggleHoldPerSec * dt * (g.quick ? 4 : 1);
      s.p = clamp(s.p - TUNE.struggleDecayPerSec * dt * (s.p > 0 ? 1 : 0) / diff(g), 0, 1);
      s.ring.v = s.p; s.ring.pulse = damp(s.ring.pulse, 0, 10, dt);
      o.update?.(s, dt);
      if (s.p >= 1) { g.sfx('qte_hit'); g.score(100, 'struggle'); return 'done'; }
    },
    bot: (s, inp) => botTap(s, inp, 10),
    end: s => o.end?.(s),
  });
}

// ---------------------------------------------------------------- steady: hold to rise, release to fall, stay in the band
export function steady(g, o = {}) {
  const fill = D(g, o.sec || TUNE.steadyFillSec), band = (o.band || TUNE.steadyBand) * diff(g);
  const centre = t => 0.5 + Math.sin(t * TUNE.steadyDriftHz * 6.283 * (o.drift ?? 1)) * 0.22 + Math.sin(t * 2.1) * 0.03;
  return act(g, {
    kind: 'steady', max: TUNE.gaugeMaxSec, late: s => s.p < 0.6 && 'Tap in short bursts to stay in the band', state: { v: 0.3, p: 0, out: 0, title: o.title, sub: g => `Hold ${keyName(g)} to push, release to ease off`, gauges: [{ label: o.label || 'Steady', v: 0.3, lo: 0, hi: 1 }, { label: o.goal || 'Progress', v: 0 }] },
    update(s, dt, g, inp) {
      const up = held(inp) || inp.my > 0.3;
      s.vel = damp(s.vel || 0, up ? TUNE.steadyPushPerSec * 0.6 : -TUNE.steadyFallPerSec * 0.6, 6, dt);
      s.v = clamp(s.v + s.vel * dt, 0, 1);
      const c = s.c = centre(s.t), b = band * assist(s.miss) / 2;
      s.in = Math.abs(s.v - c) <= b;
      if (s.in) { s.p += dt / fill; s.out = 0; } else { s.p = Math.max(0, s.p - TUNE.steadyDrainPerSec * dt); s.out += dt; if (s.out > 2) { s.out = 0; s.miss++; } }
      Object.assign(s.gauges[0], { v: s.v, lo: c - b, hi: c + b }); s.gauges[1].v = s.p;
      o.update?.(s, dt);
      if (s.p >= 1) { g.sfx('success'); g.score(150, 'steady'); return 'done'; }
    },
    bot: (s, inp) => { if (s.v + (s.vel || 0) * 0.15 < (s.c ?? 0.5)) inp.press('attack'); else inp.release('attack'); },
    end: (s, g) => { g.input.release('attack'); o.end?.(s); },
  });
}

// ---------------------------------------------------------------- timing: press when the marker crosses the zone
export function timing(g, o = {}) {
  const n = g.quick ? 1 : o.n || 3, sweep = o.sweep || TUNE.timingSweepSec;
  const place = s => { s.c = g.rand.range(0.3, 0.75); s.cool = 0.25; };
  return act(g, {
    kind: 'timing', max: TUNE.gaugeMaxSec, late: s => s.k < n / 2 && 'Wait for the marker to enter the zone', state: { k: 0, ph: 0, perfect: 0, title: o.title, sub: g => `${keyName(g)} inside the zone`, pips: [0, n], gauges: [{ label: o.label || '', v: 0, lo: 0.4, hi: 0.6 }] },
    init: place,
    update(s, dt, g, inp) {
      s.ph += dt / sweep * (1 + s.k * 0.08); const u = s.ph % 2, v = s.v = u < 1 ? u : 2 - u;
      const w = (o.window || TUNE.timingWindow) * diff(g) * assist(s.miss) / 2, core = TUNE.timingPerfect / 2;
      Object.assign(s.gauges[0], { v, lo: s.c - w, hi: s.c + w, core: [s.c - core, s.c + core] });
      s.cool -= dt;
      if (buffered(s, inp, s.cool <= 0)) {
        const d = Math.abs(v - s.c);
        if (d <= w) {
          const pf = d <= core * 1.5; s.k++; if (pf) { s.perfect++; g.stats.perfect++; }
          g.score(pf ? 150 : 75, 'timing'); g.sfx('qte_hit'); say(s, pf ? 'Perfect' : 'Good', pf ? AMBER : GREEN);
          s.pips[0] = s.k; o.onHit?.(s.k, pf, s); place(s);
          if (s.k >= n) return { perfect: s.perfect, miss: s.miss };
        } else { s.miss++; s.cool = 0.35; g.sfx('qte_miss'); say(s, 'Missed', RED); o.onMiss?.(s); }
      }
      o.update?.(s, dt);
    },
    bot: (s, inp) => { if (s.cool <= 0 && Math.abs(s.v - s.c) < 0.04) inp.tap('attack'); },
  });
}

// ---------------------------------------------------------------- look: first-person search for points of interest
// targets: [{at:[x,y,z], label, fn}]
export function lookAround(g, o) {
  const eye = o.eye, dirTo = p => { const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]; return [Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
  const T = o.targets.map(t => ({ ...t, ang: dirTo(t.at), seen: false }));
  const y0 = o.yaw ?? T[0].ang[0], lim = o.yawLimit ?? 2.2;
  return act(g, {
    kind: 'look', max: o.max ?? 75, touch: [],
    state: { yaw: y0, pitch: o.pitch || 0, dwell: 0, n: 0, title: o.title, sub: g => `Look with ${g.input.device === 'keys' ? 'the mouse or WASD' : g.input.device === 'touch' ? 'the stick or a drag' : 'the stick'}`, pips: [0, T.length], reticle: 1, ring: null },
    init(s) { g.cam.drive((c, dt) => { const e = typeof o.eyeFn === 'function' ? o.eyeFn() : eye; c.pos = e; c.look = [e[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * 10, e[1] + Math.sin(s.pitch) * 10, e[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * 10]; c.fov = damp(c.fov, s.focus ? (o.fov || 55) * 0.8 : o.fov || 55, 4, dt); c.roll = 0; }, { blend: o.blend ?? 0.5 }); },
    update(s, dt, g, inp) {
      const r = TUNE.lookRateRadPerSec * dt;
      s.yaw = y0 + clamp(wrap(s.yaw - y0 - inp.lookX - inp.mx * r), -lim, lim);
      s.pitch = clamp(s.pitch - inp.lookY + inp.my * r * 0.7, o.pmin ?? -1.1, o.pmax ?? 1.0);
      let f = null, best = TUNE.lookConeRad * diff(g);
      for (const t of T) { if (t.seen) continue; const d = Math.hypot(wrap(t.ang[0] - s.yaw) * Math.cos(s.pitch), t.ang[1] - s.pitch); if (d < best) { best = d; f = t; } }
      if (f !== s.focus) { s.focus = f; s.dwell = 0; if (f) g.sfx('ui_move'); }
      s.reticle = f ? 2 : 1;
      if (f) {
        s.dwell += dt / D(g, TUNE.lookDwellSec) * (held(inp) || hit(inp) ? 3 : 1);
        s.ring = { v: s.dwell }; s.title = f.label;
        if (s.dwell >= 1) { f.seen = true; s.n++; s.pips[0] = s.n; s.focus = null; s.ring = null; g.sfx('objective'); g.score(50, 'look'); f.fn?.(g); s.idle = 0; }
      } else {
        s.ring = null; s.idle = (s.idle || 0) + dt;
        const nx = T.find(t => !t.seen);
        if (nx) { const dy = wrap(nx.ang[0] - y0) - (s.yaw - y0); s.title = s.idle > 3 || o.guide ? `${dy > 0.2 ? '◀ ' : ''}${o.title || 'Look around'}${dy < -0.2 ? ' ▶' : ''}` : o.title; }
      }
      o.update?.(s, dt);
      if (s.n >= (o.need || T.length)) return 'done';
    },
    bot(s, inp) { const t = T.find(t => !t.seen); if (!t) return; inp.mx = clamp(-(wrap(t.ang[0] - y0) - (s.yaw - y0)) * 4, -1, 1); inp.my = clamp((t.ang[1] - s.pitch) * 4, -1, 1); },
    end: s => o.end?.(s),
  });
}

// ---------------------------------------------------------------- balance: counter a drifting lean with the stick
export function balance(g, o = {}) {
  const dur = D(g, o.sec || 8);
  return act(g, {
    kind: 'balance', max: o.max ?? 60, real: o.real, touch: [],
    state: { x: 0, y: 0, p: 0, noise: 0, title: o.title, sub: g => `Keep centred with ${moveName(g)}`, gauges: [{ label: o.label || 'Time', v: 0 }, { label: o.noiseLabel || 'Strain', v: 0, color: RED }],
      paint(c, w, h, s, g, px, L) { const R = px * 3.2, cx = L.side ? w * 0.82 : w / 2, cy = L.side ? h * 0.4 : L.bottom - px * 11; c.fillStyle = 'rgba(0,10,6,.5)'; c.beginPath(); c.arc(cx, cy, R + px * 0.6, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke(); c.strokeStyle = GREEN; c.beginPath(); c.arc(cx, cy, R * 0.45, 0, 7); c.stroke(); const out = Math.hypot(s.x, s.y) > 0.45; c.fillStyle = out ? RED : '#fff'; c.beginPath(); c.arc(cx + s.x * R, cy - s.y * R, px * 0.45, 0, 7); c.fill(); } },
    update(s, dt, g, inp) {
      const k = (o.drift || TUNE.stillDriftPerSec) / diff(g) / assist(s.miss) * (o.intensity?.(s) ?? 1);
      s.x += (Math.sin(s.t * 0.9 + 1) * 0.8 + Math.sin(s.t * 2.3) * 0.4 + s.x * 0.5) * k * dt + inp.mx * TUNE.stillFixPerSec * dt;
      s.y += (Math.cos(s.t * 0.7) * 0.8 + Math.sin(s.t * 1.9 + 2) * 0.4 + s.y * 0.5) * k * dt + inp.my * TUNE.stillFixPerSec * dt;
      const l = Math.hypot(s.x, s.y); if (l > 1) { s.x /= l; s.y /= l; }
      s.ok = l < 0.45 * Math.min(1.4, diff(g));
      s.p += dt / dur * (s.ok ? 1 : 0.35);
      s.noise = clamp(s.noise + (s.ok ? -TUNE.stillCalmPerSec : TUNE.stillNoisePerSec) * dt, 0, 1);
      if (s.noise >= 1) { s.miss++; s.noise = 0.4; s.x = s.y = 0; g.sfx('qte_miss'); say(s, o.missText || 'Steady!', RED); o.onMiss?.(s); if (o.fail && s.miss >= o.fail && g.difficulty > 0) return g.fail(o.failText); }
      s.gauges[0].v = s.p; s.gauges[1].v = s.noise;
      o.update?.(s, dt);
      if (s.p >= 1) { g.score(s.miss ? 75 : 200, 'balance'); return { miss: s.miss }; }
    },
    bot(s, inp) { inp.mx = clamp(-s.x * 5, -1, 1); inp.my = clamp(-s.y * 5, -1, 1); },
  });
}

// ---------------------------------------------------------------- glide: steer along a path through gates
// path(u) -> [x,y,z]; onMove(pos, s, dt)
export function glide(g, o) {
  const dur = D(g, o.sec || 14), n = o.gates || 6, span = o.span || [6, 3];
  const gates = Array.from({ length: n }, (_, i) => ({ u: (i + 1) / (n + 1), x: g.rand.range(-0.7, 0.7), y: g.rand.range(-0.6, 0.6), done: false }));
  const frame = u => { const p = o.path(u), q = o.path(Math.min(1.001, u + 0.01)), d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(...d) || 1; return { p, r: [-d[1] / l, d[0] / l] }; };
  const at = (u, x, y) => { const f = frame(u); return [f.p[0] + f.r[0] * x * span[0], f.p[1] + y * span[1], f.p[2] + f.r[1] * x * span[0]]; };
  gates.forEach(q => { q.pos = at(q.u, q.x, q.y); });
  return act(g, {
    kind: 'glide', max: dur + 20, touch: o.boost ? ['attack'] : [],
    state: { x: 0, y: 0, u: 0, got: 0, gates, title: o.title, sub: g => `Steer with ${moveName(g)}${o.boost ? `, hold ${keyName(g)} to surge` : ''}`, pips: [0, n], gauges: [{ label: o.label || '', v: 0 }] },
    init: s => o.init?.(s),
    update(s, dt, g, inp) {
      s.x = clamp(s.x + inp.mx * dt * TUNE.steerRate * 0.6, -1, 1); s.y = clamp(s.y + inp.my * dt * TUNE.steerRate * 0.6, -1, 1);
      s.boost = o.boost && held(inp);
      s.u = Math.min(1, s.u + dt / dur * (s.boost ? 1.5 : 1) * (s.slow || 1)); s.slow = damp(s.slow || 1, 1, 2, dt);
      for (const q of gates) if (!q.done && s.u >= q.u) {
        q.done = true; const inside = Math.hypot(q.x - s.x, q.y - s.y) < 0.45 * diff(g);
        if (inside !== !!o.avoid) { s.got++; g.score(50, 'gate'); g.sfx('qte_hit'); say(s, o.hitText || 'Through'); o.onGate?.(q, true, s); }
        else { s.miss++; if (o.avoid) { s.slow = TUNE.pipeHitSlow; shake(g, 0.5); g.sfx('impact_flesh'); say(s, o.missText || 'Clipped', RED); } o.onGate?.(q, false, s); }
        s.pips[0] = s.got;
      }
      s.gauges[0].v = s.u; s.pos = at(s.u, s.x, s.y); s.ahead = at(Math.min(1, s.u + 0.04), s.x * 0.6, s.y * 0.6);
      o.update(s, dt);
      if (s.u >= 1) return { got: s.got, n };
    },
    bot(s, inp) { const q = gates.find(q => !q.done); if (!q) return; const tx = o.avoid ? (q.x > 0 ? -0.8 : 0.8) : q.x, ty = o.avoid ? 0 : q.y; inp.mx = clamp((tx - s.x) * 5, -1, 1); inp.my = clamp((ty - s.y) * 5, -1, 1); },
    end: s => o.end?.(s),
  });
}
