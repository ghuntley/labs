// Bespoke interactions for the finale. Every one works with mouse, keys, pad and touch, has an autopilot,
// and eases off if the player struggles so the story never stalls.
import { T, clamp, lerp, damp, diff } from './stage.js';
import { hud, ring, keyName, pressName, ecg, MONO } from './screens.js';
import { project as toScreen, thumbH, viewFov } from '../../../core/layout.js';

const ANY = ['attack', 'interact', 'jump', 'heavy', 'counter'];
export const pressed = (inp, list = ANY) => { let hit = false; for (const a of list) if (inp.consume(a)) hit = true; return hit; };
const held = (inp, list = ANY) => list.some(a => inp.down[a]);
// Holding, with a latch for devices that only deliver taps.
export function holding(s, inp, a) {
  const list = [...ANY, a];
  if (held(inp, list)) { pressed(inp, list); s.latch = false; return true; }
  if (pressed(inp, list)) s.latch = !s.latch;
  return !!s.latch;
}
export const ease = (g, s) => diff(g, 1.4, 1, 0.85) * (s.t > T.assistAfterSec ? 1.8 : 1) * (g.input.assist ? 1.3 : 1);
const isTouch = g => g.input.device === 'touch';
// How to move a cursor on this device.
const steerBy = g => (isTouch(g) ? 'Drag or use the stick' : g.input.device === 'pad' ? `Steer with ${keyName(g, 'move')}` : `Mouse or ${keyName(g, 'move')}`);

// `name` labels the mechanic's one button.
export const act = (g, { name, ...def }) => { const touch = def.touch || ['attack']; return g.activity({ control: 'none', real: true, touch, labels: name && touch.length ? { [touch[0]]: name } : null, ...def, state: { ...def.state, draw: def.draw }, update: (s, dt, g, inp) => { if (g.quick && s.t > 0.3) { def.finish?.(s); return def.quickResult ?? true; } return def.update(s, dt, g, inp); } }); };

// A ring that closes onto a gauge.
function closing(c, G, k, col = '#fff') { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.arc(G.x, G.y, G.r * Math.max(1, k), 0, 7); c.stroke(); }

// Tap repeatedly to fill a meter.
export function struggle(g, o = {}) {
  const a = o.action || 'attack';
  return act(g, { kind: 'struggle', touch: [a], name: o.btn || 'Fight', tap: true, state: { v: o.from ?? 0.15, n: 0, kick: 0 },
    update(s, dt, g, inp) {
      s.kick = damp(s.kick, 0, 10, dt);
      let tap = pressed(inp); if (!tap && g.opts.autoMash && held(inp) && (s.auto = (s.auto || 0) + dt) > 0.14) { s.auto = 0; tap = true; }
      if (tap) { s.v += (o.gain ?? T.struggleGain) * ease(g, s); s.n++; s.kick = 1; g.sfx(o.sfx || 'cloth', { rate: 0.9 + s.v * 0.5, vol: 0.6 }); o.onTap?.(s); }
      s.v = clamp(s.v - (o.drain ?? T.struggleDrainPerSec) * dt * (s.t > T.assistAfterSec ? 0.3 : 1), 0, 1);
      o.step?.(s, dt);
      if (o.until?.(s)) return true;
      if (s.v >= (o.to ?? 1) || s.t > T.giveUpSec) { g.sfx('qte_hit'); g.score(100); return true; }
    },
    finish(s) { s.v = o.to ?? 1; o.step?.(s, 0); },
    bot(s, inp) { const k = Math.floor(s.t * 9); if (k !== s.k) { s.k = k; inp.tap(a); } },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g);
      D.caption(o.text, D.touch ? `Tap anywhere rapidly${g.opts.autoMash ? ` or hold ${keyName(g, a)}` : ''}` : `${pressName(g, a, 'Tap')} rapidly${g.opts.autoMash ? ' or hold it' : ''}`);
      const G = D.gauge(1.25); ring(c, G.x, G.y, G.r * (1 + s.kick * 0.15), Math.min(1, s.v / (o.to ?? 1)), D.key(G, a), o.color);
    } });
}

// Hold a button to fill.
export function holdOn(g, o = {}) {
  const a = o.action || 'interact';
  return act(g, { kind: 'hold', touch: [a], name: o.btn || 'Hold', state: { v: 0 },
    update(s, dt, g, inp) {
      const on = holding(s, inp, a); if (on && !s.on) g.sfx(o.sfx || 'riser', { vol: 0.5 }); s.on = on;
      s.v = clamp(s.v + (on ? dt / (o.sec ?? T.holdFillSec) : -dt / T.holdDrainSec), 0, 1); o.step?.(s.v, dt);
      if (s.v >= 1) { g.sfx('qte_hit'); return true; }
    },
    finish(s) { o.step?.(1, 0); },
    bot(s, inp) { inp.press(a); }, end() { g.input.release(a); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g); D.caption(o.text, D.touch && !o.btn ? 'Press and hold the button' : `Hold ${keyName(g, a)}`);
      const G = D.gauge(1.2); ring(c, G.x, G.y, G.r, s.v, D.key(G, a), o.color);
    } });
}

// Keep a wavering needle inside a drifting band.
export function steady(g, o = {}) {
  const need = o.sec ?? 4;
  return act(g, { kind: 'steady', touch: [], state: { x: 0.5, v: 0, c: 0.5, p: 0, inside: false },
    update(s, dt, g, inp) {
      const half = (o.band ?? 0.14) * Math.min(1.6, ease(g, s));
      s.c = 0.5 + Math.sin(s.t * 0.9) * 0.22 + Math.sin(s.t * 2.1) * 0.06; s.half = half;
      const push = inp.mx || ((inp.down.attack ? 1 : 0) - (inp.down.interact ? 1 : 0));
      s.v = damp(s.v, push * 0.9 + Math.sin(s.t * 3.3) * 0.25 + Math.sin(s.t * 5.1) * 0.15, 6, dt);
      // a finger dragged across the screen moves the needle directly
      const drag = inp.device === 'touch' || inp.device === 'pad' ? inp.lookX * T.steadyDragGain : 0;
      s.x = clamp(s.x + s.v * dt + drag, 0, 1);
      const was = s.inside; s.inside = Math.abs(s.x - s.c) < half; if (s.inside && !was) g.sfx('beep', { vol: 0.4 });
      s.p = clamp(s.p + (s.inside ? dt / need : -dt / (need * 4)), 0, 1); o.step?.(s, dt);
      if (s.p >= 1 || s.t > T.giveUpSec) { g.sfx('success'); g.score(150); return true; }
    },
    finish(s) { s.p = 1; o.step?.(s, 0); },
    bot(s, inp) { inp.mx = clamp((s.c - s.x) * 6, -1, 1); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g), hf = s.half || 0.14;
      D.caption(o.text, isTouch(g) ? 'Drag or use the stick to stay in the band' : `Steer with ${keyName(g, 'move')} to stay in the band`);
      D.bar(s.p, '');
      D.bar(s.x, o.label, { zone: [clamp(s.c - hf, 0, 1), clamp(s.c + hf, 0, 1)], inside: s.inside });
    } });
}

// Answer a string of telegraphed attacks in rhythm. o.moves: [{wind(i), hit(i, grade), miss(i)}]
export function parry(g, o) {
  const n = o.n ?? 6, win = (o.window ?? T.parryWindowSec) * diff(g, 1.4, 1, 0.85);
  return act(g, { kind: 'parry', touch: ['attack'], name: o.btn || 'Block', tap: true, state: { i: 0, ph: 'gap', u: 0, good: 0, perfect: 0, streak: 0, msg: '', msgT: 0, buf: 0 }, quickResult: { good: n, perfect: n },
    update(s, dt, g, inp) {
      s.u += dt; s.msgT -= dt; s.buf -= dt; const hit = pressed(inp, ['attack', 'counter', 'interact', 'heavy', 'dodge', 'jump']);
      const W = win * (s.misses > 3 ? 1.4 : 1); s.W = W;
      if (s.ph === 'gap') {
        if (hit) s.buf = T.inputBufferSec;
        if (s.u > (s.i ? o.gap ?? 0.45 : 0.6)) { s.ph = 'wind'; s.u = 0; g.sfx('whoosh', { vol: 0.6 }); o.wind?.(s.i, W); }
      } else if (s.ph === 'wind') {
        if ((hit && s.u > 0.08) || (s.buf > 0 && s.u > 0.1)) {
          const perfect = Math.abs(s.u - W * 0.7) < T.parryPerfectSec; s.good++; s.streak++; if (perfect) s.perfect++;
          s.msg = perfect ? 'Effortless' : 'Turned aside'; s.msgT = 0.7; g.score(perfect ? 150 : 75); if (perfect) g.stats.perfect++;
          g.sfx('parry', { rate: 1 + Math.min(8, s.streak) * 0.06 }); o.hit?.(s.i, perfect); s.i++; s.ph = 'gap'; s.u = 0; s.buf = 0;
        } else if (s.u > W) { s.streak = 0; s.misses = (s.misses || 0) + 1; s.msg = 'Too slow'; s.msgT = 0.7; o.miss?.(s.i); s.ph = 'gap'; s.u = -0.2; if (s.misses > n * 2) s.i++; }
      }
      if (s.i >= n && s.u > 0.4) return { good: s.good, perfect: s.perfect };
    },
    bot(s, inp) { if (s.ph === 'wind' && s.u > s.W * 0.7) inp.tap('attack'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g), said = s.msgT > 0;
      // the verdict takes the place of the instruction, so the plate keeps its size
      D.caption(o.text, said ? s.msg : `${D.touch ? 'Tap anywhere' : `${pressName(g, 'attack')}`} as each strike comes in`, said ? { subColor: s.msg === 'Too slow' ? '#ff9a8a' : s.msg === 'Effortless' ? '#ffffff' : '#8dffb0' } : {});
      D.pips(n, s.i);
      const G = D.gauge(1.5, 0.85);
      if (s.ph === 'wind') { const k = clamp(s.u / (s.W * 0.7), 0, 1.4); ring(c, G.x, G.y, G.r, 1, D.key(G, 'attack'), k > 0.75 ? '#ffffff' : '#4dff88'); closing(c, G, 2.2 - 1.2 * k); }
      else ring(c, G.x, G.y, G.r, 0, D.key(G, 'attack'));
    } });
}

// ------------------------------------------------------------------ cursor
// The square field a seek cursor moves in, fitted between the caption and the touch controls.
// (cx, cy) is its centre and S the pixels per unit; ex, ey bound the cursor.
export function seekField(w, h, L, top, world = false, foot = 0) {
  if (world) { const S = Math.min(w, h) * 0.36; return { w, h, cx: w / 2, cy: h / 2, S, ex: (w / 2 - 16) / S, ey: (h / 2 - 16) / S }; }
  const y0 = top + L.gap, y1 = h - L.safe.b - foot - (L.thumbs && L.tall ? thumbH(h) * (foot ? 1 : 0.8) : L.pad);
  const side = L.thumbs && !L.tall ? (L.short ? 150 : 190) : L.pad;
  const S = Math.max(60, Math.min(Math.min(w, h) * 0.36, (y1 - y0) / 2.4, (w / 2 - side) / 1.2));
  const cy = clamp(h / 2, y0 + S * 1.2, Math.max(y0 + S * 1.2, y1 - S * 1.2));
  return { w, h, cx: w / 2, cy, S, ex: 1.1, ey: 1.1 };
}
const toField = (V, ax, ay) => [clamp(((ax + 1) / 2 * V.w - V.cx) / V.S, -V.ex, V.ex), clamp((V.cy - (1 - ay) / 2 * V.h) / V.S, -V.ey, V.ey)];
const toAbs = (V, x, y) => (V ? [clamp((V.cx + x * V.S) / V.w * 2 - 1, -1, 1), clamp(1 - (V.cy - y * V.S) / V.h * 2, -1, 1)] : [x, y]);
// True when this step's cursor motion came from a stick, keys or a dragging finger.
const relative = (g, inp) => !g.auto && !!(inp.mx || inp.my || (inp.device !== 'keys' && (inp.lookX || inp.lookY)));
const pointed = (g, s, inp) => g.auto || inp.ax !== s.ax || inp.ay !== s.ay || (inp.device === 'keys' && !!(inp.lookX || inp.lookY));

// Move a cursor onto targets. targets: [{x, y, name?, at?}] in -1..1; `at` pins one to a world point.
// Lock by dwelling or pressing.
export function seek(g, o) {
  const tg = o.targets.map(t => ({ ...t })), world = tg.some(t => t.at);
  const pin = s => { if (!world || !s.view) return; const V = s.view; for (const t of tg) if (t.at) { const [x, y] = toScreen(g, t.at, V.w, V.h); t.x = clamp((x - V.cx) / V.S, -V.ex + 0.2, V.ex - 0.2); t.y = clamp((V.cy - y) / V.S, -V.ey + 0.2, V.ey - 0.2); } };
  const start = o.from || [0, 0];
  return act(g, { kind: 'seek', touch: ['attack'], name: o.btn || 'Lock', state: { i: 0, lock: 0, x: start[0], y: start[1], ax: 0, ay: 0, blips: tg, reach: 0 },
    update(s, dt, g, inp) {
      const V = s.view, t = tg[s.i]; pin(s);
      let r = (o.r ?? T.aimRadius) * Math.min(1.8, ease(g, s));
      if (inp.device === 'touch') r = Math.max(r * T.aimTouchMul, V ? T.aimMinPx / V.S : 0);
      s.r = r;
      if (!V) { s.x = inp.ax; s.y = inp.ay; }
      else {
        if (relative(g, inp)) {
          const k = T.aimStickPerSec * dt, d = T.aimDragGain;
          s.x = clamp(s.x + inp.mx * k + inp.lookX * d, -V.ex, V.ex); s.y = clamp(s.y + inp.my * k - inp.lookY * d, -V.ey, V.ey); s.rel = true;
        } else if (pointed(g, s, inp)) { [s.x, s.y] = toField(V, inp.ax, inp.ay); s.rel = false; }
        else if (s.rel && inp.assist && Math.hypot(s.x - t.x, s.y - t.y) < r * 1.8) { s.x = damp(s.x, t.x, T.aimMagnet, dt); s.y = damp(s.y, t.y, T.aimMagnet, dt); }
        [inp.ax, inp.ay] = toAbs(V, s.x, s.y); s.ax = inp.ax; s.ay = inp.ay;
      }
      const d = Math.hypot(s.x - t.x, s.y - t.y); s.over = d < r;
      s.reach = clamp(1 - d / (Math.hypot(t.x - start[0], t.y - start[1]) || 1), 0, 1);
      if (s.over) { s.lock += dt / (o.lock ?? T.aimLockSec); if (pressed(inp)) s.lock = 1; } else { s.lock = Math.max(0, s.lock - dt); pressed(inp); }
      o.step?.(s, dt);
      if (s.lock >= 1 || s.t > T.giveUpSec * (s.i + 1) * 0.6) { g.sfx(o.sfx || 'beep', { rate: 1 + s.i * 0.12 }); g.score(50); o.found?.(s.i, t); s.i++; s.lock = 0; if (s.i >= tg.length) return true; }
    },
    finish(s) { while (s.i < tg.length) { const i = s.i++; o.found?.(i, tg[i]); } },
    bot(s, inp) { const t = tg[s.i]; if (!t) return; pin(s); const [x, y] = toAbs(s.view, t.x, t.y); inp.ax = damp(inp.ax, x, 6, 1 / 30); inp.ay = damp(inp.ay, y, 6, 1 / 30); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g), t = tg[s.i];
      const how = o.sub ? (D.touch ? `${o.sub} · drag or use the stick` : o.sub) : `${steerBy(g)} to reach the marker, then hold`;
      // measure the caption first so the field can sit below it
      const cap = D.caption(o.text, how, { dry: true });
      const V = s.view = seekField(w, h, D.L, cap && cap.dock === 'top' ? cap.b : D.L.top.y, world, t?.name ? D.small * 2.4 : 0); pin(s);
      const S = V.S, X = v => V.cx + v * S, Y = v => V.cy - v * S;
      if (o.paint) { c.save(); o.paint(c, w, h, s, X, Y, S); c.restore(); }
      cap?.draw();
      tg.forEach((t, i) => {
        if (i < s.i) { c.fillStyle = 'rgba(80,255,140,0.6)'; c.beginPath(); c.arc(X(t.x), Y(t.y), 5, 0, 7); c.fill(); return; }
        if (i > s.i && !o.all) return;
        const r = Math.max((s.r || o.r || T.aimRadius) * S, D.touch ? T.aimMinPx : 0); c.globalAlpha = i === s.i ? 1 : 0.3;
        c.setLineDash([6, 6]); c.strokeStyle = o.color || '#4dff88'; c.lineWidth = 2; c.beginPath(); c.arc(X(t.x), Y(t.y), r * (1 + 0.08 * Math.sin(s.t * 6)), 0, 7); c.stroke(); c.setLineDash([]);
        if (i === s.i) ring(c, X(t.x), Y(t.y), r, s.lock, null, o.color);
        c.globalAlpha = 1;
      });
      const x = X(s.x), y = Y(s.y); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 13, y + b * 13); c.lineTo(x + a * 22, y + b * 22); } c.stroke();
      if (t?.name) D.note(`${t.name}  ·  ${s.i + 1} / ${tg.length}`, { font: MONO, color: '#8dffb0', weight: 700, size: Math.max(12, D.small - 2) });
    } });
}

// Press in time with a returning heartbeat.
export function heartbeat(g, o = {}) {
  const n = o.n ?? 5, per = T.beatPeriodSec;
  return act(g, { kind: 'heartbeat', touch: ['attack'], name: o.btn || 'Beat', tap: true, state: { beats: 0, last: -1, pulse: 0, scr: { t0: g.realTime, full: false, mode: 'flat', bpm: 60 } },
    update(s, dt, g, inp) {
      const k = Math.floor(s.t / per), ph = s.t / per - k, off = Math.min(ph, 1 - ph) * per, idx = ph < 0.5 ? k : k + 1;
      if (k !== s.k) { s.k = k; s.pulse = 1; g.sfx('heartbeat', { vol: 0.4 + s.beats / n * 0.6 }); }
      s.pulse = damp(s.pulse, 0, 6, dt);
      if (pressed(inp) && idx !== s.last) {
        const win = T.beatWindowSec * ease(g, s) + (s.miss || 0) * 0.05;
        if (off < win) { s.last = idx; s.beats++; s.scr.mode = 'beat'; s.scr.bpm = 40 + s.beats * 8; s.scr.amp = 0.4 + s.beats / n * 0.6; g.sfx('monitor_beep', { rate: 0.8 + s.beats * 0.08 }); g.score(50); o.beat?.(s.beats / n); }
        else s.miss = (s.miss || 0) + 1;
      }
      if (s.beats >= n || s.t > T.giveUpSec) return true;
    },
    finish(s) { o.beat?.(1); },
    bot(s, inp) { const ph = (s.t / per) % 1; if (s.t > 0.5 && ph < 0.06) inp.tap('attack'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g);
      D.caption(o.text, `${D.touch ? 'Tap anywhere' : `${pressName(g, 'attack')}`} on each beat`);
      const { G, box } = D.side ? { G: D.gauge(1.5, 0.85), box: D.panel() } : D.pair(), from = D.side ? 2.2 : 1.8;
      ecg(c, w, h, s.scr, g, box); c.shadowBlur = 0;
      const ph = (s.t / per) % 1; ring(c, G.x, G.y, G.r * (1 + s.pulse * 0.2), s.beats / n, '♥', '#ff6a5a');
      closing(c, G, from - (from - 1) * ph, `rgba(255,255,255,${0.2 + ph * 0.7})`);
    } });
}

// Free look around a spot: find points of interest by turning the view.
export function survey(g, a, o) {
  const marks = o.marks, need = o.need ?? marks.length; let yaw = a.yaw, pitch = 0;
  g.cam.drive((c, dt, rdt) => {
    const e = a.eye, f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    // narrow screens keep the shoulder in frame and a little lower
    const tall = clamp((1.2 - g.aspect) / 0.7, 0, 1), side = lerp(0.85, 0.55, tall), up = lerp(0.05, 0.5, tall);
    const back = o.dist ?? 2.6; c.pos = [e[0] - f[0] * back - Math.cos(yaw) * side, Math.max(a.pos[1] + 0.5, e[1] - f[1] * back + up), e[2] - f[2] * back + Math.sin(yaw) * side];
    c.look = [c.pos[0] + f[0] * 10, c.pos[1] + f[1] * 10 - 0.9, c.pos[2] + f[2] * 10]; c.fov = 55; c.roll = 0;
  }, { blend: 0.6 });
  const rel = m => { let d = (Math.atan2(m.at[0] - a.pos[0], m.at[2] - a.pos[2]) - yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  return act(g, { kind: 'survey', touch: ['attack'], name: o.btn || 'Look', tap: true, state: { seen: 0, dwell: 0 },
    update(s, dt, g, inp) {
      const k = inp.device === 'touch' ? T.surveyTouchGain : 1;
      yaw -= inp.lookX * k + inp.mx * 1.8 * dt; pitch = clamp(pitch - inp.lookY * k + inp.my * 1.0 * dt, -0.3, 0.9);
      a.turn(yaw);
      let cur = null;
      for (const m of marks) if (!m.seen && Math.abs(rel(m)) < 0.3) cur = m;
      if (cur !== s.cur) { s.cur = cur; s.dwell = 0; }
      if (cur) { s.dwell += dt; a.look(cur.at); if (s.dwell > 0.7 || pressed(inp)) { cur.seen = true; s.seen++; g.sfx('code', { vol: 0.5, rate: 1 + s.seen * 0.1 }); g.score(50); cur.fn?.(); s.note = cur.text; s.noteT = 3.5; } }
      s.noteT = (s.noteT || 0) - dt;
      if (s.seen >= need && s.noteT < 2.2) return true;
      if (s.t > (o.max ?? 40)) return true;
    },
    bot(s, inp) { const m = marks.find(m => !m.seen); if (m && Math.abs(rel(m)) > 0.15) inp.mx = clamp(-rel(m) * 3, -1, 1); }, end() { a.look(null); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, g), Z = D.L.clear;
      D.caption(o.text, `${D.touch ? 'Drag to look around' : `Look around with ${keyName(g, 'move')}`}  ·  ${Math.min(s.seen, need)} / ${need}`);
      let near = null, nd = 0.6;
      for (const m of marks) {
        if (m.seen) continue;
        const d = rel(m), [px, py, z] = toScreen(g, m.at, w, h), edge = 28;
        if (Math.abs(d) < nd) { nd = Math.abs(d); near = m; }
        const off = z <= 0 || px < edge || px > w - edge;
        const x = off ? (d > 0 ? edge : w - edge) : px, y = clamp(z > 0 ? py : Z.cy, Z.y + 24, Z.b - 24);
        c.save(); c.translate(x, y); c.strokeStyle = c.fillStyle = '#4dff88'; c.lineWidth = 2.5; c.shadowColor = '#000'; c.shadowBlur = 6;
        if (off) { c.globalAlpha = 0.7; c.scale(d > 0 ? -1 : 1, 1); c.beginPath(); c.moveTo(12, 0); c.lineTo(-6, -11); c.lineTo(-2, 0); c.lineTo(-6, 11); c.closePath(); c.fill(); }
        else { c.rotate(Math.PI / 4); const r = 10 + (m === s.cur ? s.dwell * 14 : 0); c.fillStyle = 'rgba(0,20,10,0.5)'; c.fillRect(-r, -r, r * 2, r * 2); c.strokeRect(-r, -r, r * 2, r * 2); }
        c.restore();
      }
      if (s.noteT > 0 && s.note) { c.globalAlpha = Math.min(1, s.noteT); D.note(s.note, { size: D.px, weight: 'italic 500', font: 'Georgia, serif', color: '#fff' }); c.globalAlpha = 1; }
      if (near && s.seen < need) D.note(`◆ ${near.label}`, { optional: s.noteT > 0, color: '#dfffe8' });
    } });
}

// Project a world point to 0..1 screen space through the simulation camera, as the view draws it.
export function project(g, p, aspect = 16 / 9) {
  const [x, y, z] = toScreen(g, p, aspect, 1); return [x / aspect, y, z];
}

// Shoot at targets in the world from a fixed camera. o.targets() -> [{pos, ...}], o.fire(t|null), o.step(s, dt), o.done(s)
// Aim is judged by angle, so every screen shape plays the same. o.r is in screen heights at 16:9.
export function turret(g, o) {
  const half = () => Math.tan(g.cam.fov * Math.PI / 360);                       // view-space half height as authored
  const drawn = asp => Math.tan(viewFov(g.cam.fov, asp) * Math.PI / 360);       // and as drawn
  // screen heights at 16:9 -> fraction of the drawn height
  const scale = s => half() / drawn(s.aspect);
  const gap = (s, x, y) => Math.hypot((x - s.x) * s.aspect, y - s.y) / scale(s);
  // Where a target can be aimed at. One that strays off screen is reached from the nearest edge.
  const spot = (s, t) => {
    const [x, y, z] = project(g, t.pos, s.aspect), e = T.turretEdge;
    // stay out of the bands that hold the HUD
    const top = T.turretTop, low = s.aspect < 1 ? T.turretLowTall : T.turretLow;
    t.sx = z <= 0 ? 0.5 : clamp(x, e, 1 - e); t.sy = z <= 0 ? top : clamp(y, top, low);
    return t;
  };
  return act(g, { kind: 'turret', touch: ['attack'], name: o.btn || 'Fire', tap: true, state: { x: 0.5, y: 0.5, cool: 0, hits: 0, aspect: g.aspect, heat: 0, rest: 0, quiet: 0 },
    update(s, dt, g, inp) {
      const touch = inp.device === 'touch' && !g.auto, help = !g.auto && inp.device !== 'keys';
      s.cool -= dt; s.quiet += dt; s.heat = damp(s.heat, 0, 8, dt);
      const list = o.targets().map(t => spot(s, t));
      if (help) {
        const u = scale(s), k = T.turretStickPerSec * dt * u, d = T.turretDragGain * u;
        s.x = clamp(s.x + (inp.mx * k + inp.lookX * d) / s.aspect, 0.04, 0.96); s.y = clamp(s.y - (inp.my * k - inp.lookY * d), T.turretTop, s.aspect < 1 ? T.turretLowTall : T.turretLow);
        let near = null, nd = T.turretMagnetR; for (const t of list) { const q = gap(s, t.sx, t.sy); if (q < nd) { nd = q; near = t; } }
        if (near) { const m = T.turretMagnet * (inp.assist ? 1 : 0.5) * (inp.down.attack ? 1.5 : 1); s.x = damp(s.x, near.sx, m, dt); s.y = damp(s.y, near.sy, m, dt); }
        inp.ax = (s.x - 0.5) * 2; inp.ay = (0.5 - s.y) * 2;
      } else { s.x = 0.5 + inp.ax * 0.5; s.y = 0.5 - inp.ay * 0.5; }
      let best = null, bd = (o.r ?? 0.09) * ease(g, s) * (touch ? T.turretTouchMul : 1);
      for (const t of list) { const d = gap(s, t.sx, t.sy); if (d < bd) { bd = d; best = t; } }
      s.over = best; s.rest = best ? s.rest + dt : 0;
      // Sticks and thumbs hold to keep firing. With assists on, a touch player who only aims still fires.
      const tap = pressed(inp); if (tap || inp.down.attack) s.quiet = 0;
      const auto = (inp.down.attack && (o.auto || help)) || (touch && inp.assist && s.rest > T.turretAutoSec && s.quiet > T.turretAutoAfterSec);
      if ((tap || auto) && s.cool <= 0) { s.cool = o.cool ?? 0.35; s.heat = 1; if (best) { s.hits++; g.score(50); } o.fire(best, s); }
      o.step?.(s, dt);
      if (o.done(s) || s.t > (o.max ?? T.giveUpSec)) return true;
    },
    finish(s) { o.finish?.(s); },
    bot(s, inp) { const t = o.targets()[0]; if (!t) return; spot(s, t); inp.ax = damp(inp.ax, clamp((t.sx - 0.5) * 2, -1, 1), 10, 1 / 30); inp.ay = damp(inp.ay, clamp((0.5 - t.sy) * 2, -1, 1), 10, 1 / 30); if (s.over && s.cool <= 0) inp.tap('attack'); },
    draw(c, w, h, s, g) {
      s.aspect = w / h;
      const D = hud(c, w, h, g);
      D.caption(o.text, o.sub || (D.touch ? `Drag to aim, hold ${keyName(g, 'attack')} to fire` : `Aim with ${g.input.device === 'pad' ? keyName(g, 'move') : 'the mouse'} and ${pressName(g, 'attack', 'press')}`));
      const R = Math.max(22, h * 0.05 * scale(s));
      for (const t of o.targets()) {
        spot(s, t); c.strokeStyle = t === s.over ? '#fff' : '#ff5040'; c.lineWidth = 2; const X = t.sx * w, Y = t.sy * h;
        c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(X + a * R, Y + b * R * 0.5); c.lineTo(X + a * R, Y + b * R); c.lineTo(X + a * R * 0.5, Y + b * R); } c.stroke();
      }
      const x = s.x * w, y = s.y * h, r = 12 + s.heat * 10; c.strokeStyle = s.over ? '#8fd0ff' : '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, r, 0, 7); c.moveTo(x - r - 8, y); c.lineTo(x - r + 2, y); c.moveTo(x + r + 8, y); c.lineTo(x + r - 2, y); c.moveTo(x, y - r - 8); c.lineTo(x, y - r + 2); c.moveTo(x, y + r + 8); c.lineTo(x, y + r - 2); c.stroke();
      if (o.bar) { const [label, v, color] = o.bar(s); D.bar(v, label, { color }); }
    } });
}
