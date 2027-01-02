// Bespoke mechanics for the training act, built on g.activity.
// Every one accepts jump, attack or interact, works on touch, times out safely and has an autopilot.
import { TUNE, clamp, damp, diff, wrap, D, shake } from './lib.js';
import { hud, project, scaleAt, keyName, moveName, steerName, GREEN, AMBER, RED } from './hud.js';
export { hud, project, keyName, moveName, steerName, GREEN, AMBER, RED };

const ACTS = ['attack', 'interact', 'jump'];
export const hit = inp => { let h = false; for (const a of ACTS) if (inp.consume(a)) h = true; return h; };
export const held = inp => ACTS.some(a => inp.down[a]);
// Stick input plus direct steering: the mouse, a finger dragged across the screen, or the right stick.
// Returns [mx, my, dx, dy]. Drag arrives in bursts, so it is carried in `s` and paid out at up to `rate` per second.
export function steerIn(inp, s = {}, dt = 1 / 60, rate = 4) {
  const mouse = inp.device === 'keys', keys = !!(inp.mx || inp.my);
  if (mouse && keys) s.keysT = (s.t || 0) + 1;
  const k = !mouse ? TUNE.dragGain : (s.t || 0) < TUNE.dragGraceSec || s.keysT > (s.t || 0) ? 0 : TUNE.dragMouseGain;
  const cap = rate * TUNE.dragHoldSec, lim = rate * dt;
  const qx = clamp((s.qx || 0) + inp.lookX * k, -cap, cap), qy = clamp((s.qy || 0) - inp.lookY * k, -cap, cap);
  const dx = clamp(qx, -lim, lim), dy = clamp(qy, -lim, lim);
  s.qx = qx - dx; s.qy = qy - dy;
  return [inp.mx, inp.my, dx, dy];
}
// The same, folded into one stick-like pair in -1..1.
export function steerAxis(inp, s, dt) {
  const [mx, my, dx, dy] = steerIn(inp, s, dt, 2), per = 0.5 / Math.max(dt, 1e-3);
  return [clamp(mx + dx * per, -1, 1), clamp(my + dy * per, -1, 1)];
}
export const assist = n => 1 + (TUNE.on.assist ? Math.min(TUNE.assistMax, n * TUNE.assistPerMiss) : 0);

// Buffered press: returns true once when a press happened within the buffer window.
export function buffered(s, inp, ready = true) {
  if (hit(inp)) s.bufT = s.t;
  if (ready && s.bufT !== undefined && s.t - s.bufT <= (TUNE.on.buffer ? TUNE.inputBufferSec : 0)) { s.bufT = undefined; return true; }
  return false;
}

export const say = (s, text, color) => { s.flash = text; s.flashC = color; s.flashT = 1.1; };

// Wrapper: shared HUD, flash timer, and a safety timeout so nobody is ever stuck.
export function act(g, def) {
  const max = def.max ?? TUNE.activityMaxSec;
  return g.activity({
    kind: def.kind, control: def.control ?? 'none', touch: def.touch || ['attack'], real: def.real,
    state: { draw: hud, flashT: 0, miss: 0, ...def.state },
    init: def.init, end: (s, g) => { if (g.auto) for (const a of ACTS) g.input.release(a); def.end?.(s, g); }, bot: def.bot,
    update(s, dt, g, inp) {
      if (s.flashT > 0) s.flashT -= dt;
      if (def.late && TUNE.on.lateHint && g.opts.hints !== false && !s.lateShown && s.t > TUNE.lateHintSec) { s.lateShown = true; const h = def.late(s); if (h) { say(s, h, AMBER); s.flashT = 2.5; } }
      const r = def.update(s, dt, g, inp);
      if (r !== undefined && r !== false && r !== null) return r;
      if (s.t > max) return def.timeout ?? 'timeout';
    },
  });
}
export const botTap = (s, inp, rate = 8) => { const k = Math.floor(s.t * rate); if (k !== s.bk) { s.bk = k; inp.tap('attack'); } };

// ---------------------------------------------------------------- struggle: mash (or hold) to fill
export function struggle(g, o = {}) {
  const per = TUNE.strugglePerPress * (o.ease || 1) * diff(g) * (g.quick ? 4 : 1);
  const press = s => { s.n++; s.ring.pulse = 0.5; g.sfx(o.sfx || 'cloth', { vol: 0.5, rate: 0.9 + s.p * 0.4 }); o.onPress?.(s); };
  return act(g, {
    kind: 'struggle', max: o.max ?? TUNE.struggleMaxSec, late: s => s.p < 0.6 && 'Holding the button works too',
    state: { p: 0, bank: 0, n: 0, acc: 0, title: o.title, sub: g => `Tap ${keyName(g)} repeatedly, or hold it`, ring: { v: 0, low: true, pulse: 0 } },
    update(s, dt, g, inp) {
      // `during` names a line that must be heard out: effort banked early fills the ring as the line plays.
      const L = o.during && g.line?.id === o.during ? g.line : null, cap = L ? clamp(TUNE.struggleLead + (1 - TUNE.struggleLead) * L.t / L.dur, 0, 0.98) : 1;
      let gain = 0;
      if (hit(inp)) { gain = per; press(s); }
      else if (held(inp)) { gain = TUNE.struggleHoldPerSec * dt * (g.quick ? 4 : 1); if ((s.acc += dt * 4) > 1) { s.acc = 0; press(s); } }
      const all = clamp(s.p + s.bank + gain - (s.p > 0 && !s.bank ? TUNE.struggleDecayPerSec * dt / diff(g) : 0), 0, 1);
      s.p = Math.min(all, cap); s.bank = all - s.p;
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
    kind: 'steady', max: TUNE.gaugeMaxSec, late: s => s.p < 0.6 && 'Tap in short bursts to stay in the band',
    state: { v: 0.3, p: 0, out: 0, centre: true, title: o.title, sub: g => `Hold ${keyName(g)} to push right, release to ease back`, gauges: [{ label: o.label || 'Steady', v: 0.3, lo: 0, hi: 1 }, { label: o.goal || 'Progress', v: 0 }] },
    update(s, dt, g, inp) {
      const up = held(inp) || inp.my > 0.3 || inp.mx > 0.3;
      s.vel = damp(s.vel || 0, up ? TUNE.steadyPushPerSec * 0.6 : -TUNE.steadyFallPerSec * 0.6, 6, dt);
      s.v = clamp(s.v + s.vel * dt, 0, 1);
      const c = s.c = centre(s.t), b = band * assist(s.miss) / 2, was = s.in;
      s.in = Math.abs(s.v - c) <= b;
      if (s.in && !was && s.t > 0.1) g.sfx('ui_move', { vol: 0.4 });
      if (s.in) { s.p += dt / fill; s.out = 0; } else { s.p = Math.max(0, s.p - TUNE.steadyDrainPerSec * dt); s.out += dt; if (s.out > 2) { s.out = 0; s.miss++; } }
      Object.assign(s.gauges[0], { v: s.v, lo: c - b, hi: c + b }); s.gauges[1].v = s.p;
      o.update?.(s, dt);
      if (s.p >= 1) { g.sfx('success'); g.score(150, 'steady'); return 'done'; }
    },
    bot: (s, inp) => { if (s.v + (s.vel || 0) * 0.15 < (s.c ?? 0.5)) inp.press('attack'); else inp.release('attack'); },
    end: s => o.end?.(s),
  });
}

// ---------------------------------------------------------------- timing: press when the marker crosses the zone
export function timing(g, o = {}) {
  const n = g.quick ? 1 : o.n || 3, sweep = o.sweep || TUNE.timingSweepSec;
  const place = s => { s.c = g.rand.range(0.3, 0.75); s.cool = 0.25; };
  return act(g, {
    kind: 'timing', max: TUNE.gaugeMaxSec, late: s => s.k < n / 2 && 'Wait for the marker to enter the zone',
    state: { k: 0, ph: 0, perfect: 0, centre: true, title: o.title, sub: g => `Press ${keyName(g)} inside the zone`, pips: n > 1 ? [0, n] : null, gauges: [{ label: o.label || '', v: 0, lo: 0.4, hi: 0.6 }] },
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
          g.score(pf ? 150 : 75, 'timing'); g.sfx('qte_hit', { rate: 1 + s.k * 0.05 }); say(s, pf ? 'Perfect' : 'Good', pf ? AMBER : GREEN);
          if (s.pips) s.pips[0] = s.k; o.onHit?.(s.k, pf, s); place(s);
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
  const y0 = o.yaw ?? T[0].ang[0], lim = o.yawLimit ?? 2.2, fov = o.fov || 55;
  return act(g, {
    kind: 'look', max: o.max ?? 75, touch: [],
    state: { yaw: y0, pitch: o.pitch || 0, dwell: 0, n: 0, idle: 0, title: o.title, sub: g => `Look with ${g.input.device === 'keys' ? 'the mouse or ' + moveName(g) : g.input.device === 'touch' ? 'the stick or a drag' : 'either stick'}`, pips: [0, T.length], reticle: 1, ring: null,
      // Faint markers for what is left to see; off-screen ones sit on the edge.
      paint(c, w, h, s, g, px, F) {
        const a = o.guide ? 0.8 : clamp((s.idle - 1.5) / 1.5, 0, 0.8); if (a <= 0) return;
        c.globalAlpha = a; c.strokeStyle = '#e8fff0'; c.lineWidth = 2; c.shadowColor = '#000'; c.shadowBlur = 4;
        for (const t of T) {
          if (t.seen || t === s.focus) continue;
          let [x, y, z] = project(g, t.at, w, h); const m = px * 2.5;
          if (z > 0 && x > m && x < w - m && y > m && y < h - m) { const r = px * (0.7 + 0.15 * Math.sin(s.t * 4)); c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.stroke(); }
          else {
            const an = Math.atan2(-(t.ang[1] - s.pitch), -wrap(t.ang[0] - s.yaw));
            const Z = F.clear, ex = Z.w / 2 + (F.tall ? 0 : px), ey = Z.h / 2, k = 1 / Math.max(Math.abs(Math.cos(an)) / ex, Math.abs(Math.sin(an)) / ey);
            c.save(); c.translate(Z.cx + Math.cos(an) * k, Z.cy + Math.sin(an) * k); c.rotate(an);
            c.beginPath(); c.moveTo(-px * 0.4, -px * 0.6); c.lineTo(px * 0.4, 0); c.lineTo(-px * 0.4, px * 0.6); c.stroke(); c.restore();
          }
        }
        c.shadowBlur = 0; c.globalAlpha = 1;
      } },
    init(s) { g.cam.drive((c, dt) => { const e = typeof o.eyeFn === 'function' ? o.eyeFn() : eye; c.pos = e; c.look = [e[0] + Math.sin(s.yaw) * Math.cos(s.pitch) * 10, e[1] + Math.sin(s.pitch) * 10, e[2] + Math.cos(s.yaw) * Math.cos(s.pitch) * 10]; c.fov = dt ? damp(c.fov, s.focus ? fov * 0.8 : fov, 4, dt) : fov; c.roll = 0; c.aperture = 0.1; }, { blend: o.blend ?? 0.5 }); },
    update(s, dt, g, inp) {
      const r = TUNE.lookRateRadPerSec * dt;
      s.yaw = y0 + clamp(wrap(s.yaw - y0 - inp.lookX - inp.mx * r), -lim, lim);
      s.pitch = clamp(s.pitch - inp.lookY + inp.my * r * 0.7, o.pmin ?? -1.1, o.pmax ?? 1.0);
      let f = null, best = TUNE.lookConeRad * diff(g);
      for (const t of T) { if (t.seen) continue; const d = Math.hypot(wrap(t.ang[0] - s.yaw) * Math.cos(s.pitch), t.ang[1] - s.pitch); if (d < best) { best = d; f = t; } }
      if (f !== s.focus) { s.focus = f; s.dwell = 0; if (f) g.sfx('ui_move'); }
      if (f) {
        s.dwell += dt / D(g, TUNE.lookDwellSec) * (held(inp) || hit(inp) ? 3 : 1);
        s.ring = { v: s.dwell }; s.title = f.label;
        if (s.dwell >= 1) { f.seen = true; s.n++; s.pips[0] = s.n; s.focus = null; s.ring = null; g.sfx('objective'); g.score(50, 'look'); f.fn?.(g); s.idle = 0; }
      } else { s.ring = null; s.idle += dt; s.title = o.title; }
      o.update?.(s, dt);
      if (s.n >= (o.need || T.length)) return 'done';
    },
    bot(s, inp) { const t = T.find(t => !t.seen); if (!t) return; inp.mx = clamp(-(wrap(t.ang[0] - y0) - (s.yaw - y0)) * 4, -1, 1); inp.my = clamp((t.ang[1] - s.pitch) * 4, -1, 1); },
    end: s => o.end?.(s),
  });
}

// ---------------------------------------------------------------- balance: counter a drifting lean with the stick
export function balance(g, o = {}) {
  const dur = D(g, o.sec || 8), zone = 0.45 * Math.min(1.4, diff(g));
  return act(g, {
    kind: 'balance', max: o.max ?? 60, real: o.real, touch: [],
    state: { x: 0, y: 0, p: 0, noise: 0, title: o.title, sub: g => `Keep the dot centred with ${steerName(g)}`, gauges: [{ label: o.label || 'Time', v: 0 }, { label: o.noiseLabel || 'Strain', v: 0, color: RED }],
      dial: { k: 2.6, foot: !!o.fail, draw(c, cx, cy, R, s, g, px) {
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
        const out = Math.hypot(s.x, s.y) >= zone;
        c.strokeStyle = out ? RED : GREEN; c.lineWidth = 2; c.setLineDash(out ? [5, 4] : []); c.beginPath(); c.arc(cx, cy, R * zone, 0, 7); c.stroke(); c.setLineDash([]);
        c.fillStyle = out ? RED : '#fff'; c.beginPath(); c.arc(cx + s.x * R, cy - s.y * R, Math.max(4, R * 0.15), 0, 7); c.fill();
        if (o.fail) for (let i = 0; i < o.fail; i++) { c.fillStyle = i < s.miss ? RED : 'rgba(255,255,255,.35)'; c.fillRect(cx - (o.fail * px) / 2 + i * px + 2, cy + R + px * 0.45, px - 4, 4); }
      } } },
    update(s, dt, g, inp) {
      const k = (o.drift || TUNE.stillDriftPerSec) / diff(g) / assist(s.miss) * (o.intensity?.(s) ?? 1);
      const [mx, my, dx, dy] = steerIn(inp, s, dt, TUNE.stillFixPerSec * 1.5);
      s.x += (Math.sin(s.t * 0.9 + 1) * 0.8 + Math.sin(s.t * 2.3) * 0.4 + s.x * 0.5) * k * dt + mx * TUNE.stillFixPerSec * dt + dx;
      s.y += (Math.cos(s.t * 0.7) * 0.8 + Math.sin(s.t * 1.9 + 2) * 0.4 + s.y * 0.5) * k * dt + my * TUNE.stillFixPerSec * dt + dy;
      const l = Math.hypot(s.x, s.y); if (l > 1) { s.x /= l; s.y /= l; }
      s.ok = l < zone;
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
// path(u) -> [x,y,z]; update(s, dt)
export function glide(g, o) {
  const dur = D(g, o.sec || 14), n = o.gates || 6, span = o.span || [6, 3];
  const gates = Array.from({ length: n }, (_, i) => ({ u: (i + 1) / (n + 1), x: g.rand.range(-0.7, 0.7), y: g.rand.range(-0.6, 0.6), done: false }));
  const frame = u => { const p = o.path(u), q = o.path(Math.min(1.001, u + 0.01)), d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(...d) || 1; return { p, r: [-d[1] / l, d[0] / l] }; };
  const at = (u, x, y) => { const f = frame(u); return [f.p[0] + f.r[0] * x * span[0], f.p[1] + y * span[1], f.p[2] + f.r[1] * x * span[0]]; };
  gates.forEach(q => { q.pos = at(q.u, q.x, q.y); });
  return act(g, {
    kind: 'glide', max: dur + 20, touch: o.boost ? undefined : [],
    state: { x: 0, y: 0, u: 0, got: 0, gates, title: o.title, sub: g => `${o.verb || 'Steer'} with ${steerName(g)}${o.boost ? `, hold ${keyName(g)} to surge` : ''}`, pips: [0, n], gauges: [{ label: o.label || '', v: 0 }],
      paint(c, w, h, s, g, px) {
        const q = gates.find(q => !q.done); if (!q || o.marks === false) return;
        const [x, y, z] = project(g, q.pos, w, h); if (z < 0.5) return;
        const r = clamp(scaleAt(g, z, w, h) * span[0] * 0.4, px * 0.6, px * 2.6);
        c.strokeStyle = o.avoid ? RED : GREEN; c.lineWidth = 2; c.globalAlpha = 0.85; c.beginPath();
        if (o.avoid) { c.moveTo(x - r * 0.7, y - r * 0.7); c.lineTo(x + r * 0.7, y + r * 0.7); c.moveTo(x + r * 0.7, y - r * 0.7); c.lineTo(x - r * 0.7, y + r * 0.7); c.moveTo(x + r * 1.2, y); c.arc(x, y, r * 1.2, 0, 7); }
        else for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.moveTo(x + Math.cos(a - 0.4) * r, y + Math.sin(a - 0.4) * r); c.arc(x, y, r, a - 0.4, a + 0.4); }
        c.stroke(); c.globalAlpha = 1;
      } },
    init: s => o.init?.(s),
    update(s, dt, g, inp) {
      const [mx, my, dx, dy] = steerIn(inp, s, dt, TUNE.steerRate * 1.5);
      s.x = clamp(s.x + mx * dt * TUNE.steerRate * 0.6 + dx, -1, 1); s.y = clamp(s.y + my * dt * TUNE.steerRate * 0.6 + dy, -1, 1);
      s.boost = o.boost && held(inp);
      s.u = Math.min(1, s.u + dt / dur * (s.boost ? 1.5 : 1) * (s.slow || 1)); s.slow = damp(s.slow || 1, 1, 2, dt);
      for (const q of gates) if (!q.done && s.u >= q.u) {
        q.done = true; const inside = Math.hypot(q.x - s.x, q.y - s.y) < 0.45 * (o.avoid ? 1 / diff(g) : diff(g));
        if (inside !== !!o.avoid) { s.got++; g.score(50, 'gate'); g.sfx('qte_hit', { vol: 0.6, rate: 1 + s.got * 0.05 }); say(s, o.hitText || 'Through'); o.onGate?.(q, true, s); }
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
