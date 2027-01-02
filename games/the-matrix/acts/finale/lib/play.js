// Bespoke interactions for the finale. Every one works with mouse, keys, pad and touch, has an autopilot,
// and eases off if the player struggles so the story never stalls.
import { T, clamp, lerp, damp, diff, sfx } from './stage.js';
import { caption, bar, ring, keyName, ecg } from './screens.js';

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
export const act = (g, def) => g.activity({ control: 'none', real: true, touch: ['attack'], ...def, state: { ...def.state, draw: def.draw }, update: (s, dt, g, inp) => { if (g.quick && s.t > 0.3) { def.finish?.(s); return def.quickResult ?? true; } return def.update(s, dt, g, inp); } });

// Tap repeatedly to fill a meter.
export function struggle(g, o = {}) {
  const a = o.action || 'attack';
  return act(g, { kind: 'struggle', touch: [a], state: { v: o.from ?? 0.15, n: 0, kick: 0 },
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
    draw(c, w, h, s, g) { caption(c, w, h, o.text, `Tap ${keyName(g, a)} rapidly`); ring(c, w / 2, h * 0.68, h * 0.06 * (1 + s.kick * 0.15), Math.min(1, s.v / (o.to ?? 1)), keyName(g, a), o.color); } });
}

// Hold a button to fill.
export function holdOn(g, o = {}) {
  const a = o.action || 'interact';
  return act(g, { kind: 'hold', touch: [a], state: { v: 0 },
    update(s, dt, g, inp) {
      const on = holding(s, inp, a); if (on && !s.on) g.sfx(o.sfx || 'riser', { vol: 0.5 }); s.on = on;
      s.v = clamp(s.v + (on ? dt / (o.sec ?? T.holdFillSec) : -dt / T.holdDrainSec), 0, 1); o.step?.(s.v, dt);
      if (s.v >= 1) { g.sfx('qte_hit'); return true; }
    },
    finish(s) { o.step?.(1, 0); },
    bot(s, inp) { inp.press(a); }, end() { g.input.release(a); },
    draw(c, w, h, s, g) { caption(c, w, h, o.text, `Hold ${keyName(g, a)}`); ring(c, w / 2, h * 0.7, h * 0.055, s.v, keyName(g, a), o.color); } });
}

// Keep a wavering needle inside a drifting band.
export function steady(g, o = {}) {
  const need = o.sec ?? 4;
  return act(g, { kind: 'steady', touch: ['attack'], state: { x: 0.5, v: 0, c: 0.5, p: 0, inside: false },
    update(s, dt, g, inp) {
      const half = (o.band ?? 0.14) * Math.min(1.6, ease(g, s));
      s.c = 0.5 + Math.sin(s.t * 0.9) * 0.22 + Math.sin(s.t * 2.1) * 0.06; s.half = half;
      const push = inp.mx || ((inp.down.attack ? 1 : 0) - (inp.down.interact ? 1 : 0));
      s.v = damp(s.v, push * 0.9 + Math.sin(s.t * 3.3) * 0.25 + Math.sin(s.t * 5.1) * 0.15, 6, dt);
      s.x = clamp(s.x + s.v * dt, 0, 1);
      const was = s.inside; s.inside = Math.abs(s.x - s.c) < half; if (s.inside && !was) g.sfx('beep', { vol: 0.4 });
      s.p = clamp(s.p + (s.inside ? dt / need : -dt / (need * 4)), 0, 1); o.step?.(s, dt);
      if (s.p >= 1 || s.t > T.giveUpSec) { g.sfx('success'); g.score(150); return true; }
    },
    finish(s) { s.p = 1; o.step?.(s, 0); },
    bot(s, inp) { inp.mx = clamp((s.c - s.x) * 6, -1, 1); },
    draw(c, w, h, s, g) { caption(c, w, h, o.text, `Steer with ${keyName(g, 'move')} to stay in the band`); const hf = s.half || 0.14; bar(c, w, h, s.x, o.label, { zone: [clamp(s.c - hf, 0, 1), clamp(s.c + hf, 0, 1)], y: 0.74 }); bar(c, w, h, s.p, '', { y: 0.8 }); } });
}

// Answer a string of telegraphed attacks in rhythm. o.moves: [{wind(i), hit(i, grade), miss(i)}]
export function parry(g, o) {
  const n = o.n ?? 6, win = (o.window ?? T.parryWindowSec) * diff(g, 1.4, 1, 0.85);
  return act(g, { kind: 'parry', touch: ['attack'], state: { i: 0, ph: 'gap', u: 0, good: 0, perfect: 0, streak: 0, msg: '', msgT: 0, buf: 0 }, quickResult: { good: n, perfect: n },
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
      caption(c, w, h, o.text, `Press ${keyName(g, 'attack')} as each strike comes in`);
      const x = w / 2, y = h * 0.7, r = h * 0.05;
      if (s.ph === 'wind') { const k = clamp(s.u / (s.W * 0.7), 0, 1.4); ring(c, x, y, r, 1, keyName(g, 'attack'), k > 0.75 ? '#ffffff' : '#4dff88'); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * Math.max(1, 3 - 2 * k), 0, 7); c.stroke(); }
      for (let i = 0; i < n; i++) { c.fillStyle = i < s.i ? '#4dff88' : 'rgba(255,255,255,0.3)'; c.beginPath(); c.arc(x + (i - (n - 1) / 2) * 22, h * 0.8, 6, 0, 7); c.fill(); }
      if (s.msgT > 0) { c.globalAlpha = Math.min(1, s.msgT * 3); c.fillStyle = '#dfffe8'; c.font = `600 ${Math.round(h / 32)}px system-ui`; c.textAlign = 'center'; c.fillText(s.msg, x, y - r * 2); }
    } });
}

// Move a cursor onto targets. targets: [{x, y}] in -1..1. Lock by dwelling or pressing.
export function seek(g, o) {
  const tg = o.targets;
  return act(g, { kind: 'seek', touch: ['attack'], state: { i: 0, lock: 0, x: 0, y: 0, blips: tg },
    update(s, dt, g, inp) {
      s.x = inp.ax; s.y = inp.ay; const t = tg[s.i], r = (o.r ?? T.aimRadius) * Math.min(1.8, ease(g, s)); s.r = r;
      const d = Math.hypot(s.x - t.x, s.y - t.y); s.over = d < r;
      if (s.over) { s.lock += dt / (o.lock ?? T.aimLockSec); if (pressed(inp)) s.lock = 1; } else { s.lock = Math.max(0, s.lock - dt); pressed(inp); }
      o.step?.(s, dt);
      if (s.lock >= 1 || s.t > T.giveUpSec * (s.i + 1) * 0.6) { g.sfx(o.sfx || 'beep', { rate: 1 + s.i * 0.12 }); g.score(50); o.found?.(s.i, t); s.i++; s.lock = 0; if (s.i >= tg.length) return true; }
    },
    finish(s) { while (s.i < tg.length) { const i = s.i++; o.found?.(i, tg[i]); } },
    bot(s, inp) { const t = tg[s.i]; if (!t) return; inp.ax = damp(inp.ax, t.x, 6, 1 / 30); inp.ay = damp(inp.ay, t.y, 6, 1 / 30); },
    draw(c, w, h, s, g) {
      const S = Math.min(w, h) * 0.36, X = v => w / 2 + v * S, Y = v => h / 2 - v * S;
      o.paint?.(c, w, h, s, X, Y, S);
      caption(c, w, h, o.text, o.sub || `Steer with ${keyName(g, 'move')} onto the marker and hold`);
      tg.forEach((t, i) => {
        if (i < s.i) { c.fillStyle = 'rgba(80,255,140,0.6)'; c.beginPath(); c.arc(X(t.x), Y(t.y), 5, 0, 7); c.fill(); return; }
        if (i > s.i && !o.all) return;
        const r = (s.r || T.aimRadius) * S; c.globalAlpha = i === s.i ? 1 : 0.3;
        c.setLineDash([6, 6]); c.strokeStyle = o.color || '#4dff88'; c.lineWidth = 2; c.beginPath(); c.arc(X(t.x), Y(t.y), r * (1 + 0.08 * Math.sin(s.t * 6)), 0, 7); c.stroke(); c.setLineDash([]);
        if (i === s.i) ring(c, X(t.x), Y(t.y), r, s.lock, null, o.color);
        c.globalAlpha = 1;
      });
      const x = X(s.x), y = Y(s.y); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 13, y + b * 13); c.lineTo(x + a * 22, y + b * 22); } c.stroke();
    } });
}

// Press in time with a returning heartbeat.
export function heartbeat(g, o = {}) {
  const n = o.n ?? 5, per = T.beatPeriodSec;
  return act(g, { kind: 'heartbeat', touch: ['attack'], state: { beats: 0, last: -1, pulse: 0, scr: { t0: g.realTime, full: false, mode: 'flat', bpm: 60 } },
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
      ecg(c, w, h, s.scr, g); caption(c, w, h, o.text, `Press ${keyName(g, 'attack')} on each beat`);
      const ph = (s.t / per) % 1, r = h * 0.05; ring(c, w / 2, h * 0.7, r * (1 + s.pulse * 0.2), s.beats / n, '♥', '#ff6a5a');
      c.strokeStyle = `rgba(255,255,255,${0.2 + ph * 0.7})`; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h * 0.7, r * (3 - 2 * ph), 0, 7); c.stroke();
    } });
}

// Free look around a spot: find points of interest by turning the view.
export function survey(g, a, o) {
  const marks = o.marks; let yaw = a.yaw, pitch = 0;
  g.cam.drive((c, dt, rdt) => {
    const e = a.eye, f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const back = o.dist ?? 2.6; c.pos = [e[0] - f[0] * back - Math.cos(yaw) * 0.85, Math.max(a.pos[1] + 0.5, e[1] - f[1] * back + 0.05), e[2] - f[2] * back + Math.sin(yaw) * 0.85];
    c.look = [c.pos[0] + f[0] * 10, c.pos[1] + f[1] * 10 - 0.9, c.pos[2] + f[2] * 10]; c.fov = 55; c.roll = 0;
  }, { blend: 0.6 });
  const rel = m => { let d = (Math.atan2(m.at[0] - a.pos[0], m.at[2] - a.pos[2]) - yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  return act(g, { kind: 'survey', touch: ['attack'], state: { seen: 0, dwell: 0 },
    update(s, dt, g, inp) {
      yaw -= inp.lookX + inp.mx * 1.8 * dt; pitch = clamp(pitch - inp.lookY + inp.my * 1.0 * dt, -0.3, 0.9);
      a.turn(yaw);
      let cur = null;
      for (const m of marks) if (!m.seen && Math.abs(rel(m)) < 0.3) cur = m;
      if (cur !== s.cur) { s.cur = cur; s.dwell = 0; }
      if (cur) { s.dwell += dt; a.look(cur.at); if (s.dwell > 0.7 || pressed(inp)) { cur.seen = true; s.seen++; g.sfx('code', { vol: 0.5, rate: 1 + s.seen * 0.1 }); g.score(50); cur.fn?.(); s.note = cur.text; s.noteT = 3.5; } }
      s.noteT = (s.noteT || 0) - dt;
      if (s.seen >= (o.need ?? marks.length) && s.noteT < 2.2) return true;
      if (s.t > (o.max ?? 40)) return true;
    },
    bot(s, inp) { const m = marks.find(m => !m.seen); if (m && Math.abs(rel(m)) > 0.15) inp.mx = clamp(-rel(m) * 3, -1, 1); }, end() { a.look(null); },
    draw(c, w, h, s, g) {
      caption(c, w, h, o.text, `Look around with ${keyName(g, 'move')}  ·  ${Math.min(s.seen, o.need ?? marks.length)} / ${o.need ?? marks.length}`);
      for (const m of marks) { if (m.seen) continue; const d = rel(m), x = w / 2 - clamp(d / 1.2, -1, 1) * w * 0.42, y = h * 0.5; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.strokeStyle = '#4dff88'; c.lineWidth = 2; c.globalAlpha = Math.abs(d) < 1.2 ? 1 : 0.6; const r = 10 + (m === s.cur ? s.dwell * 14 : 0); c.strokeRect(-r, -r, r * 2, r * 2); c.restore();
        if (Math.abs(d) < 0.6) { c.fillStyle = '#dfffe8'; c.font = `600 ${Math.round(h / 38)}px system-ui`; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 6; c.fillText(m.label, x, y + 40); c.shadowBlur = 0; } }
      if (s.noteT > 0 && s.note) { c.globalAlpha = Math.min(1, s.noteT); c.fillStyle = '#fff'; c.font = `italic 500 ${Math.round(h / 30)}px Georgia, serif`; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 8; c.fillText(s.note, w / 2, h * 0.78, w * 0.9); }
    } });
}

// Project a world point to 0..1 screen space through the simulation camera.
export function project(g, p, aspect = 16 / 9) {
  const c = g.cam, f = c.forward, r = [-f[2], 0, f[0] ], rl = Math.hypot(r[0], r[2]) || 1; r[0] /= rl; r[2] /= rl;
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const t = Math.tan(c.fov * Math.PI / 360);
  return [0.5 + (d[0] * r[0] + d[2] * r[2]) / (z * t * aspect) / 2, 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t) / 2, z];
}

// Shoot at targets in the world from a fixed camera. o.targets() -> [{pos, ...}], o.fire(t|null), o.step(s, dt), o.done(s)
export function turret(g, o) {
  return act(g, { kind: 'turret', touch: ['attack'], state: { x: 0.5, y: 0.5, cool: 0, hits: 0, aspect: 16 / 9, heat: 0 },
    update(s, dt, g, inp) {
      s.x = 0.5 + inp.ax * 0.5; s.y = 0.5 - inp.ay * 0.5; s.cool -= dt; s.heat = damp(s.heat, 0, 8, dt);
      let best = null, bd = (o.r ?? 0.09) * ease(g, s);
      for (const t of o.targets()) { const [x, y, z] = project(g, t.pos, s.aspect); t.sx = x; t.sy = y; const d = Math.hypot((x - s.x) * s.aspect, y - s.y); if (z > 0 && d < bd) { bd = d; best = t; } }
      s.over = best;
      if ((pressed(inp) || (inp.down.attack && o.auto)) && s.cool <= 0) { s.cool = o.cool ?? 0.35; s.heat = 1; if (best) { s.hits++; g.score(50); } o.fire(best, s); }
      o.step?.(s, dt);
      if (o.done(s) || s.t > (o.max ?? T.giveUpSec)) return true;
    },
    finish(s) { o.finish?.(s); },
    bot(s, inp) { const t = o.targets()[0]; if (!t) return; const [x, y] = project(g, t.pos, s.aspect); inp.ax = damp(inp.ax, clamp((x - 0.5) * 2, -1, 1), 10, 1 / 30); inp.ay = damp(inp.ay, clamp((0.5 - y) * 2, -1, 1), 10, 1 / 30); if (s.over && s.cool <= 0) inp.tap('attack'); },
    draw(c, w, h, s, g) {
      s.aspect = w / h; caption(c, w, h, o.text, o.sub || `Aim with ${keyName(g, 'move')} and press ${keyName(g, 'attack')}`);
      for (const t of o.targets()) { const [x, y, z] = project(g, t.pos, s.aspect); if (z <= 0) continue; c.strokeStyle = t === s.over ? '#fff' : '#ff5040'; c.lineWidth = 2; const r = h * 0.05, X = x * w, Y = y * h; c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(X + a * r, Y + b * r * 0.5); c.lineTo(X + a * r, Y + b * r); c.lineTo(X + a * r * 0.5, Y + b * r); } c.stroke(); }
      const x = s.x * w, y = s.y * h, r = 12 + s.heat * 10; c.strokeStyle = s.over ? '#8fd0ff' : '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, r, 0, 7); c.moveTo(x - r - 8, y); c.lineTo(x - r + 2, y); c.moveTo(x + r + 8, y); c.lineTo(x + r - 2, y); c.moveTo(x, y - r - 8); c.lineTo(x, y - r + 2); c.moveTo(x, y + r + 8); c.lineTo(x, y + r - 2); c.stroke();
      if (o.bar) { const [label, v, color] = o.bar(s); bar(c, w, h, v, label, { color, y: 0.86 }); }
    } });
}
