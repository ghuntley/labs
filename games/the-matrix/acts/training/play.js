// Bespoke mechanics for the training act, built on g.activity.
// Every one accepts jump, attack or interact, works on touch, times out safely and has an autopilot.
import { TUNE, clamp, damp, diff, wrap, D, shake } from './lib.js';

const ACTS = ['attack', 'interact', 'jump'];
export const hit = inp => { let h = false; for (const a of ACTS) if (inp.consume(a)) h = true; return h; };
export const held = inp => ACTS.some(a => inp.down[a]);
// The control we advertise, named as bound on the current device. Touch gets the shell's "Act" button.
export const keyName = (g, a) => g.input.label?.(a || (g.input.device === 'touch' ? 'attack' : 'jump')) || 'Space';
export const moveName = g => { const l = g.input.label?.('move') || 'WASD'; return g.input.device === 'keys' ? l : 'the ' + l; };
// How to steer, for prompts.
export const steerName = g => (g.input.device === 'keys' ? moveName(g) + ' or the mouse' : g.input.device === 'touch' ? 'the stick or a drag' : moveName(g));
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

// ---------------------------------------------------------------- HUD
const GREEN = '#7dffa8', AMBER = '#ffc46b', RED = '#ff6a5a';
const FONT = '"MX Cond", system-ui, sans-serif';
// Text on a dark plate so it reads over the white Construct as well as a blackout.
export function plate(c, text, x, y, size, color, weight = 600) {
  c.font = `${weight} ${size}px ${FONT}`;
  let tw = c.measureText(text).width + size * 1.4;
  const room = 2 * Math.min(x, (c.canvas?.clientWidth || x * 2) - x) - 16;
  if (room > 100 && tw > room) { size *= room / tw; tw = room; c.font = `${weight} ${size}px ${FONT}`; }
  c.fillStyle = 'rgba(0,10,6,.58)'; c.fillRect(x - tw / 2, y - size * 0.72, tw, size * 1.44);
  c.fillStyle = color; c.fillText(text, x, y + 1);
}
// Where things sit. Gauges hug the lower left on wide screens, clear of faces and subtitles.
// On touch screens they sit low in the middle between the thumbs, or above them in portrait.
export function layout(w, h, g) {
  const st = globalThis.document?.documentElement?.style, u = clamp(+(st?.getPropertyValue?.('--u')) || 1, 0.75, 1.5);
  const px = clamp(Math.round(Math.min(h, w * 1.3) / 38 * u), 12, 28), touch = g?.input?.device === 'touch', tall = h > w;
  const dock = tall || touch ? 'mid' : 'left', bw = Math.min(w * 0.8, tall ? w * 0.66 : touch ? Math.min(280, w * 0.34) : clamp(w * 0.22 * u, 170, 300 * u));
  // Rectangle of the subtitle on screen, if any.
  let sub = null;
  if (g?.ui?.sub) {
    const el = globalThis.document?.getElementById?.('sub'), r = el && !el.hidden ? el.getBoundingClientRect() : null;
    if (r?.height) sub = r;
    else if (!el) { const sw = Math.min(860, w * 0.9), sh = 90 * u, b = h - Math.max(18, h * 0.045); sub = { left: (w - sw) / 2, right: (w + sw) / 2, top: b - sh, bottom: b }; }
    if (sub && sub.top < h * 0.4) sub = null;
  }
  const bottom = touch && tall ? h - (g.ui.touch?.length > 1 ? 200 : 192) : touch ? h - 20 : h - Math.max(22, h * 0.05);
  const top = tall ? Math.max(h * 0.11, 84) : Math.max(h * 0.06, 30);
  return { px, touch, tall, dock, bw, bottom, sub, top, gx: dock === 'left' ? Math.max(20, w * 0.025) + px * 0.7 : w / 2 - bw / 2 };
}
// Raise a box spanning x0..x1, `ht` tall and ending at `bottom`, so it clears the subtitles.
const clear = (L, x0, x1, bottom, ht = 1e4) => (L.sub && x1 > L.sub.left - 8 && x0 < L.sub.right + 8 && bottom > L.sub.top - 10 && bottom - ht < L.sub.bottom + 6 ? L.sub.top - 12 : bottom);
// Centre and radius of a round dial that accompanies the gauges.
export function dial(L, w, h, k = 2.6) {
  const R = L.px * k;
  if (L.dock === 'left') return [L.x + R + L.px * 0.4, L.gaugeTop - R - L.px * 1.8, R];
  if (L.tall) return [w / 2, L.gaugeTop - R - L.px * 1.8, R];
  return [w - R - L.px * 2.2, Math.max(h * 0.36, 90 + R), R];
}
// Project a world point to the screen through the simulation camera: [x, y, depth].
export function project(g, p, w, h) {
  const c = g.cam; let fx = c.look[0] - c.pos[0], fy = c.look[1] - c.pos[1], fz = c.look[2] - c.pos[2]; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const rl = Math.hypot(fx, fz) || 1, rx = -fz / rl, rz = fx / rl, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const dx = p[0] - c.pos[0], dy = p[1] - c.pos[1], dz = p[2] - c.pos[2], z = dx * fx + dy * fy + dz * fz;
  const asp = w / h, fov = (asp < 1.2 ? Math.min(100, c.fov * (1 + (1.2 - asp) * 0.75)) : c.fov) * Math.PI / 360, k = 1 / Math.tan(fov) / Math.max(0.01, Math.abs(z));
  let x = (dx * rx + dz * rz) * k, y = (dx * ux + dy * uy + dz * uz) * k;
  if (c.roll) { const cs = Math.cos(c.roll), sn = Math.sin(c.roll); [x, y] = [x * cs + y * sn, y * cs - x * sn]; }
  return [w / 2 + x * h / 2, h / 2 - y * h / 2, z];
}
export function hud(c, w, h, s, g) {
  const L = layout(w, h, g), { px } = L, G = s.gauges || [], n = G.length;
  // Gauges the player aims with sit low in the centre; passive ones keep to the corner.
  const centre = !!s.centre || L.dock === 'mid'; let bw = s.centre && !L.tall ? Math.min(360, w * 0.34) : L.bw;
  const row = px * 1.75, bh = Math.max(5, Math.round(px * (s.centre ? 0.5 : 0.36)));
  const x = centre ? w / 2 - bw / 2 : L.gx;
  // A docked gauge narrows to sit beside a subtitle before it climbs over one.
  if (!centre && L.sub) { const room = L.sub.left - x - px - 12; if (room < bw && room >= 130) bw = room; }
  const base = clear(L, x, x + bw, L.bottom, n * row + (s.dial ? px * 8 : 0));
  const y0 = base - n * row + px * 0.9;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowBlur = 0;
  let ty = L.top;
  if (s.title) { plate(c, s.title, w / 2, ty, px * 1.2, '#f2fff6'); ty += px * 1.7; }
  const sub = typeof s.sub === 'function' ? s.sub(g) : s.sub;
  if (sub) {
    const a = s.miss ? 1 : clamp(TUNE.promptSec + 1 - s.t, 0.6, 1);
    c.globalAlpha = a; plate(c, sub, w / 2, ty, px * 0.95, '#cfe8dc', 400); c.globalAlpha = 1; ty += px * 1.55;
  }
  if (s.pips) { const [k, m] = s.pips; for (let i = 0; i < m; i++) { c.beginPath(); c.arc(w / 2 + (i - (m - 1) / 2) * px * 1.2, ty, px * 0.28, 0, 7); c.fillStyle = i < k ? GREEN : 'rgba(0,10,6,.6)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.stroke(); } ty += px * 0.9; }
  L.gaugeTop = y0 - px * 1.3; L.x = x;
  s.paint?.(c, w, h, s, g, px, L);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (s.flashT > 0 && s.flash) { c.globalAlpha = Math.min(1, s.flashT * 2); plate(c, s.flash, w / 2, Math.max(ty + px * 0.9, g?.ui?.toast ? h * 0.2 + px * 2.6 : 0), px * 1.25, s.flashC || GREEN, 700); c.globalAlpha = 1; }
  if (n) {
    const top = y0 - px * 1.25, ht = n * row + px * 0.1;
    c.fillStyle = 'rgba(0,10,6,.6)'; c.fillRect(x - px * 0.7, top, bw + px * 1.4, ht);
    c.fillStyle = 'rgba(125,255,168,.6)'; c.fillRect(x - px * 0.7, top, 2, ht);
  }
  G.forEach((b, i) => {
    const y = y0 + i * row;
    c.textAlign = 'left'; c.font = `600 ${Math.max(11, px * 0.78)}px ${FONT}`; c.fillStyle = '#d8ecdf'; c.fillText((b.label || '').toUpperCase(), x, y - px * 0.62);
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y, bw, bh);
    const v = clamp(b.v, 0, 1);
    if (b.lo !== undefined) {
      const inb = v >= b.lo && v <= b.hi, lo = clamp(b.lo, 0, 1), hi = clamp(b.hi, 0, 1);
      c.fillStyle = inb ? 'rgba(125,255,168,.75)' : 'rgba(125,255,168,.35)'; c.fillRect(x + bw * lo, y - 2, bw * (hi - lo), bh + 4);
      c.strokeStyle = GREEN; c.lineWidth = 1; c.strokeRect(x + bw * lo, y - 2, bw * (hi - lo), bh + 4);
      if (b.core) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x + bw * b.core[0], y, bw * (b.core[1] - b.core[0]), bh); }
      c.fillStyle = inb ? '#fff' : AMBER; c.fillRect(x + bw * v - 2, y - 5, 4, bh + 10);
    } else { c.fillStyle = b.color || GREEN; c.fillRect(x, y, bw * v, bh); }
  });
  const r = s.ring;
  if (r) {
    const R = px * (r.low ? 1.7 : 1.2), cx = w / 2, cy = !r.low ? h / 2 : clear(L, cx - R, cx + R, L.bottom, R * 2 + 16) - R - 8;
    c.fillStyle = 'rgba(0,10,6,.45)'; c.beginPath(); c.arc(cx, cy, R + 5, 0, 7); c.fill();
    c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    c.strokeStyle = r.color || GREEN; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(r.v, 0, 1)); c.stroke();
    if (r.pulse > 0.02) { c.globalAlpha = Math.min(1, r.pulse * 1.6); c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R * (1.6 - r.pulse), 0, 7); c.stroke(); c.globalAlpha = 1; }
    if (r.low && g) { c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `700 ${px * 0.85}px ${FONT}`; c.fillText(keyName(g), cx, cy + 1); }
  } else if (s.reticle) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.shadowColor = '#000'; c.shadowBlur = 4; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, 7, 0, 7); c.stroke(); c.shadowBlur = 0; }
}
export const say = (s, text, color) => { s.flash = text; s.flashC = color; s.flashT = 1.1; };
export { GREEN, AMBER, RED };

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
    state: { p: 0, n: 0, acc: 0, title: o.title, sub: g => `Tap ${keyName(g)} repeatedly, or hold it`, ring: { v: 0, low: true, pulse: 0 } },
    update(s, dt, g, inp) {
      if (hit(inp)) { s.p += per; press(s); }
      else if (held(inp)) { s.p += TUNE.struggleHoldPerSec * dt * (g.quick ? 4 : 1); if ((s.acc += dt * 4) > 1) { s.acc = 0; press(s); } }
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
      paint(c, w, h, s, g, px) {
        const a = o.guide ? 0.8 : clamp((s.idle - 1.5) / 1.5, 0, 0.8); if (a <= 0) return;
        c.globalAlpha = a; c.strokeStyle = '#e8fff0'; c.lineWidth = 2; c.shadowColor = '#000'; c.shadowBlur = 4;
        for (const t of T) {
          if (t.seen || t === s.focus) continue;
          let [x, y, z] = project(g, t.at, w, h); const m = px * 2.5;
          if (z > 0 && x > m && x < w - m && y > m && y < h - m) { const r = px * (0.7 + 0.15 * Math.sin(s.t * 4)); c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.stroke(); }
          else {
            const an = Math.atan2(-(t.ang[1] - s.pitch), -wrap(t.ang[0] - s.yaw));
            c.save(); c.translate(w / 2 + Math.cos(an) * (w / 2 - m), h / 2 + Math.sin(an) * (h / 2 - m * 2)); c.rotate(an);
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
    state: { x: 0, y: 0, p: 0, noise: 0, dial: true, title: o.title, sub: g => `Keep the dot centred with ${steerName(g)}`, gauges: [{ label: o.label || 'Time', v: 0 }, { label: o.noiseLabel || 'Strain', v: 0, color: RED }],
      paint(c, w, h, s, g, px, L) {
        const [cx, cy, R] = dial(L, w, h);
        c.fillStyle = 'rgba(0,10,6,.5)'; c.beginPath(); c.arc(cx, cy, R + px * 0.5, 0, 7); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
        const out = Math.hypot(s.x, s.y) >= zone;
        c.strokeStyle = out ? RED : GREEN; c.lineWidth = 2; c.setLineDash(out ? [5, 4] : []); c.beginPath(); c.arc(cx, cy, R * zone, 0, 7); c.stroke(); c.setLineDash([]);
        c.fillStyle = out ? RED : '#fff'; c.beginPath(); c.arc(cx + s.x * R, cy - s.y * R, px * 0.4, 0, 7); c.fill();
        if (o.fail) for (let i = 0; i < o.fail; i++) { c.fillStyle = i < s.miss ? RED : 'rgba(255,255,255,.35)'; c.fillRect(cx - (o.fail * px) / 2 + i * px + 2, cy + R + px * 0.8, px - 4, 4); }
      } },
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
        const r = clamp(h * span[0] * 0.3 / z, px * 0.6, px * 2.6);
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
