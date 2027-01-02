// Bespoke mechanics for act 2. Each works with keys, pad and touch, has a winning bot,
// ends quickly under g.quick and gently helps a player who is stuck.
import { clamp, lerp, damp, toward, flatDist, mix, yawTo, dist, angle, dampAngle, offset } from '../../../core/math.js';
import { T, ease, harm } from './tuning.js';
import * as U from './ui.js';

const quick = (g, s, r = { won: true, score: 1 }) => (g.quick && s.t > 0.6 ? r : undefined);
const help = s => (s.t > T.assistAfterSec ? T.assistPerSec : 0);
const hit = (i, ...acts) => { let r = false; for (const a of acts.length ? acts : ['act', 'jump', 'use']) if (i.take(a)) r = true; return r; };
const held = (i, a = 'act') => !!(i.down[a] || i.down.jump || i.down.use);
// A tap, or a steady stream of taps while the button is held (quicker with the assist setting).
export function mash(s, i, g, dt) {
  if (hit(i)) { s._rep = 0.3; return true; }
  if (!held(i)) return false;
  s._rep = (s._rep ?? 0.3) - dt;
  if (s._rep > 0) return false;
  s._rep = 1 / (g.opts.autoMash || i.assist ? T.mashAssistHz : T.mashHoldHz); return true;
}
const botTap = (s, i, a = 'act', rate = 8) => { const k = Math.floor(s.t * rate); if (k !== s._k) { s._k = k; i.tap(a); } };
const ding = (g, n, name = 'tick') => g.sound(name, { vol: 0.6, rate: 1 + Math.min(12, n) * T.streakStep });

// Wiggle left and right (or mash) to break free, toss about or shake something off.
export function wiggle(g, o) {
  return g.minigame({
    kind: 'wiggle', buttons: ['act'], labels: { act: o.label || 'Shake' }, tap: true,
    state: { text: o.text || 'Wiggle {move} left and right!', v: 0, side: 0, n: 0, kick: 0, bars: [{ label: o.bar || 'Shake free', v: 0, color: o.color || '#ffb43c' }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      const side = i.x > T.wiggleDead ? 1 : i.x < -T.wiggleDead ? -1 : 0; let gain = 0;
      if (side && side !== s.side) { s.side = side; gain = T.wiggleGain; }
      if (mash(s, i, g, dt)) { gain = T.wiggleGain * 0.8; s.side = s.side === 1 ? -1 : 1; }
      if (gain) { s.n++; s.v += (gain * (o.gain || 1) * ease(g)); s.kick = s.side; ding(g, s.n, o.sound || 'cloth'); o.onShake?.(s.side, s.n, g); }
      s.v = clamp(s.v - T.wiggleDecayPerSec * harm(g) * dt + help(s) * dt); s.kick = damp(s.kick, 0, 8, dt);
      s.bars[0].v = s.v; o.update?.(s.v, s.kick, g, dt);
      if (s.v >= 1) { g.score(100); return { won: true, score: 1 }; }
    },
    bot(s, i) { i.x = Math.floor(s.t * 6) % 2 ? 1 : -1; },
    draw(c, w, h, s, g) {
      U.frame(c, w, h, s, g); const y = h * 0.5, d = w > h ? Math.min(w * 0.36, 420) : w * 0.36, p = 1 + Math.sin(s.t * 10) * 0.12;
      U.arrow(c, w / 2 - d, y, 22 * (s.side === 1 ? p * 1.2 : 0.8), Math.PI, s.side === 1 ? U.GOLD : 'rgba(255,255,255,0.4)');
      U.arrow(c, w / 2 + d, y, 22 * (s.side !== 1 ? p * 1.2 : 0.8), 0, s.side !== 1 ? U.GOLD : 'rgba(255,255,255,0.4)');
    },
  });
}

// Hold to fill, release and it drains. Used for sipping, cranking, leaning in.
export function charge(g, o) {
  return g.minigame({
    kind: 'charge', stick: false, buttons: ['act'], labels: { act: o.label || 'Hold' },
    state: { text: o.text || 'Hold {act}', v: 0, on: false, beat: 0, bars: [{ label: o.bar || '', v: 0, color: o.color || '#6ac8ff' }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      const on = held(i); if (i.take('act') || i.take('jump')) s.v += 0.06;
      if (on && !s.on) { g.sound(o.sound || 'riser', { vol: 0.5 }); o.onStart?.(g); }
      s.on = on; s.v = clamp(s.v + (on ? (o.rate || T.sipPerSec) : -T.sipDrainPerSec * (o.drain ?? 1)) * dt + (s.t > T.assistAfterSec * 1.5 ? 0.3 * dt : 0));
      if (Math.floor(s.v * 8) > s.beat) { s.beat = Math.floor(s.v * 8); ding(g, s.beat); } else if (s.v * 8 < s.beat - 1) s.beat--;
      s.bars[0].v = s.v; o.update?.(s.v, on, g, dt);
      if (s.v >= 1) { g.score(75); g.sound('prompt_hit'); return { won: true, score: 1 }; }
    },
    bot(s, i) { i.press('act'); }, end() { g.input.release('act'); },
    draw: U.frame,
  });
}

// Keep a wandering needle inside a moving sweet spot.
export function steady(g, o) {
  const zone = (o.zone || T.steadyZone) * ease(g), dur = o.dur || T.steadyFillSec;
  return g.minigame({
    kind: 'steady', buttons: [],
    state: { text: o.text || 'Hold steady with {move}', v: 0.5, vel: 0, p: 0, c: 0.5, slips: 0, inside: true, bars: [{ label: o.bar || 'Steady', v: 0.5, lo: 0.3, hi: 0.7 }, { label: o.goal || 'Progress', v: 0, color: o.color }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(0, 1, g, dt); return q; }
      const z = zone * (1 + Math.min(1, Math.max(0, s.t - T.assistAfterSec) / 10));
      s.c = 0.5 + Math.sin(s.t * 0.7) * (o.wander ?? 0.12);
      const drift = (Math.sin(s.t * 1.9) + Math.sin(s.t * 3.1 + 1) * 0.6) * T.steadyDriftPerSec * (o.drift || 1) * harm(g);
      s.vel = damp(s.vel, drift * 0.6 + (s.v - 0.5) * 0.5 + i.x * T.steadyPushPerSec, 6, dt); s.v = clamp(s.v + s.vel * dt);
      const inside = Math.abs(s.v - s.c) < z;
      if (!inside && s.inside) { s.slips++; g.sound(o.slipSound || 'ui_error', { vol: 0.4 }); o.onSlip?.(g); }
      s.inside = inside; if (inside) s.p += dt / dur; s.p += help(s) * dt * 0.6;
      Object.assign(s.bars[0], { v: s.v, lo: clamp(s.c - z), hi: clamp(s.c + z), color: inside ? '#fff' : '#ff7050' }); s.bars[1].v = s.p;
      o.update?.((s.v - s.c) * 2, clamp(s.p), g, dt);
      if (s.p >= 1) { g.score(Math.max(50, 200 - s.slips * 30)); g.sound('success', { vol: 0.6 }); return { won: true, score: clamp(1 - s.slips * 0.15) }; }
    },
    bot(s, i) { i.x = clamp((s.c - s.v) * 8 - s.vel, -1, 1); },
    draw: U.frame,
  });
}

// Mash against a pull that wins in the end. The story needs the player to give in.
export function resist(g, o) {
  return g.minigame({
    kind: 'resist', stick: false, buttons: ['act'], labels: { act: o.label || 'Resist' }, tap: true,
    state: { text: o.text || 'Resist! Mash {act}', v: 0.7, lag: 0.7, presses: 0, bars: [{ label: o.bar || 'Willpower', v: 0.7, lag: 0.7, color: '#8fd14f' }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(0, g, dt); return q; }
      const max = o.max || T.resistMaxSec, k = s.t / max;
      if (mash(s, i, g, dt)) { s.presses++; s.v += T.resistPerPress * (1 - k * 0.8); g.sound('grunt', { vol: 0.25, rate: 1 + k * 0.4 }); }
      if (held(i)) s.v += T.resistHoldPerSec * 0.5 * dt * (1 - k);
      s.v = clamp(s.v - T.resistPullPerSec * (0.6 + k * 2.2) * dt, 0, Math.max(0, 1 - k * k));
      s.lag = Math.max(s.v, s.lag - dt * 0.3); Object.assign(s.bars[0], { v: s.v, lag: s.lag, color: s.v > 0.4 ? '#8fd14f' : '#ff6c9a' });
      o.update?.(s.v, g, dt, s.t);
      if ((s.v <= 0 && s.t > 2.5) || s.t > max) { g.score(Math.min(300, s.presses * 10)); return { won: true, gave: true, score: clamp(0.4 + s.t / max) }; }
    },
    bot(s, i) { if (s.t < 5) botTap(s, i, 'act', 7); },
    draw(c, w, h, s, g) {
      const m = 1 - s.v; U.vignette(c, w, h, 'rgba(255,110,170,0.9)', m * 0.8);
      for (let k = 0; k < 14; k++) { if (k / 14 > m) break; const a = k * 2.4 + s.t * 0.3, r = 0.42 + 0.06 * Math.sin(s.t * 2 + k); U.heart(c, w / 2 + Math.cos(a) * w * r, h / 2 + Math.sin(a) * h * r, 10 + (k % 3) * 6 + Math.sin(s.t * 5 + k) * 3, 'rgba(255,105,160,0.85)'); }
      U.frame(c, w, h, s, g);
    },
  });
}

// Slide a catcher under falling things.
export function catcher(g, o) {
  const need = o.need || 3, width = T.catchWidth * ease(g);
  return g.minigame({
    kind: 'catch', buttons: [],
    state: { text: o.text || 'Catch with {move}', x: 0.5, got: 0, miss: 0, items: [], next: 0.6, pop: 0 },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      s.x = clamp(s.x + i.x * T.catchSpeed * dt, 0.08, 0.92); s.pop = Math.max(0, s.pop - dt * 3);
      const wd = width * (1 + s.miss * 0.25);
      if ((s.next -= dt) <= 0 && s.items.length < 1 + (need > 3 ? 1 : 0)) { s.next = 1.1; s.items.push({ x: g.rand.range(0.15, 0.85), y: 0 }); g.sound(o.dropSound || 'slide_whistle', { vol: 0.3 }); }
      for (const it of s.items) {
        it.y += dt / ((o.fall || T.catchFallSec) * ease(g));
        if (it.y >= 1 && !it.done) {
          it.done = true;
          if (Math.abs(it.x - s.x) < wd) { s.got++; s.pop = 1; ding(g, s.got * 2, o.sound || 'pickup'); g.score(50); o.onCatch?.(s.got, g); }
          else { s.miss++; g.sound(o.missSound || 'splat', { vol: 0.5 }); o.onMiss?.(g); }
        }
      }
      s.items = s.items.filter(it => !it.done); s.wd = wd; o.update?.(s.x, g, dt);
      if (s.got >= need || s.miss > 6) return { won: true, score: clamp(1 - s.miss * 0.2) };
    },
    bot(s, i) { const it = s.items[0]; if (it) i.x = clamp((it.x - s.x) * 10, -1, 1); },
    draw(c, w, h, s, g) {
      const L = U.frame(c, w, h, s, g); U.pips(c, L, s.got, need, o.pip);
      const bw = Math.min(w * 0.8, 620), x0 = (w - bw) / 2, y0 = h * 0.28, y1 = h * (L.tall ? 0.62 : 0.74), r = Math.max(9, bw * 0.025);
      for (const it of s.items) { const x = x0 + it.x * bw; (o.icon || U.drop)(c, x, lerp(y0, y1, it.y * it.y), r); c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x, y1 + r * 1.6, r * (0.5 + it.y), r * 0.3, 0, 0, 7); c.fill(); }
      const cw = (s.wd || width) * bw * 2, cx = x0 + s.x * bw, k = 1 + s.pop * 0.2;
      U.rr(c, cx - (cw / 2) * k, y1 + r, cw * k, r * 1.5 * k, r * 0.6); c.fillStyle = o.color || '#f4e6c0'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#6a4a20'; c.stroke();
    },
  });
}

// Trace a circle: rotate the stick, or hold the button to keep the claw moving.
export function trace(g, o) {
  return g.minigame({
    kind: 'trace', buttons: ['act'], labels: { act: o.label || 'Cut' },
    state: { text: o.text || 'Circle {move} or hold {act} to cut', a: 0, last: null, n: 0, wob: 0 },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(1, g); return q; }
      let d = 0; const m = Math.hypot(i.x, i.y);
      if (m > 0.5) { const an = Math.atan2(i.x, i.y); if (s.last !== null) { let da = an - s.last; da = Math.atan2(Math.sin(da), Math.cos(da)); d += Math.min(Math.abs(da), 1.6); } s.last = an; } else s.last = null;
      if (held(i)) d += T.cutRate * ease(g) * dt;
      if (i.take('act')) d += 0.5;
      s.a = Math.min(Math.PI * 2, s.a + d + help(s) * 6 * dt); s.wob = d > 0 ? 1 : damp(s.wob, 0, 6, dt);
      const n = Math.floor(s.a / 0.6); if (n > s.n) { s.n = n; g.sound('claw', { vol: 0.35, rate: 1.3 + n * 0.04 }); o.onCut?.(s.a / (Math.PI * 2), g); }
      o.update?.(s.a / (Math.PI * 2), g);
      if (s.a >= Math.PI * 2 - 1e-3) { g.score(150); g.sound('glass_clink'); return { won: true, score: 1 }; }
    },
    bot(s, i) { i.press('act'); }, end() { g.input.release('act'); },
    draw(c, w, h, s, g) {
      U.frame(c, w, h, s, g); const r = Math.min(w, h) * 0.2, x = w / 2, y = h * 0.5;
      c.save(); c.setLineDash?.([10, 10]); U.ring(c, x, y, r, 'rgba(255,255,255,0.55)', 3); c.restore();
      U.ring(c, x, y, r, 'rgba(120,200,255,0.5)', 12, s.a / (Math.PI * 2)); U.ring(c, x, y, r, '#fff', 4, s.a / (Math.PI * 2));
      const px = x + Math.sin(s.a) * r, py = y - Math.cos(s.a) * r; U.star(c, px, py, 14 + s.wob * 6, U.GOLD, s.t * 8);
      U.arrow(c, x + Math.sin(s.a + 0.5) * (r + 26), y - Math.cos(s.a + 0.5) * (r + 26), 11, s.a + 0.5);
    },
  });
}

// Stop a sweeping needle in the sweet spot, several times.
export function sweet(g, o) {
  const need = o.need || 3;
  return g.minigame({
    kind: 'sweet', stick: false, buttons: ['act'], labels: { act: o.label || 'Now!' }, tap: true,
    state: { text: o.text || 'Press {act} in the green', v: 0, n: 0, miss: 0, c: 0.5, z: 0.13 * ease(g), cool: 0.3, bars: [{ label: o.bar || '', v: 0, lo: 0.4, hi: 0.6 }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      s.ph = (s.ph || 0) + dt * (o.speed || 2.6) * (1 + s.n * 0.15); s.v = 0.5 + Math.sin(s.ph) * 0.5; s.cool -= dt;
      const z = s.z + s.miss * 0.03;
      s.buf = hit(i) ? T.bufferSec : (s.buf || 0) - dt;
      if (s.buf > 0 && s.cool <= 0) {
        s.cool = 0.25; s.buf = 0;
        if (Math.abs(s.v - s.c) < z + 0.03) { s.n++; ding(g, s.n * 3, o.sound || 'prompt_hit'); g.score(60); o.onHit?.(s.n, g); s.c = g.rand.range(0.25, 0.75); }
        else { s.miss++; g.sound('prompt_miss', { vol: 0.6 }); o.onMiss?.(g); }
      }
      Object.assign(s.bars[0], { v: s.v, lo: clamp(s.c - z), hi: clamp(s.c + z) });
      if (s.n >= need) return { won: true, score: clamp(1 - s.miss * 0.2) };
    },
    bot(s, i) { if (s.cool <= 0 && Math.abs(s.v - s.c) < s.z * 0.6) i.tap('act'); },
    draw(c, w, h, s, g) { const L = U.frame(c, w, h, s, g); U.pips(c, L, s.n, need); },
  });
}

// Press once per beat of a sequence; used to turn pages or step through a reveal.
export function step(g, o) {
  return g.minigame({
    kind: 'step', stick: false, buttons: ['act'], labels: { act: o.label || 'Next' }, tap: true, state: { text: o.text || '{act}', ...(o.state || {}) },
    update(s, dt, g, i) {
      if (g.quick && s.t > 0.1) return true;
      if (hit(i)) s.buf = T.bufferSec; else s.buf = (s.buf || 0) - dt;
      if (s.t > (o.wait ?? T.pageGapSec) && (s.buf > 0 || i.x > 0.7 || i.x < -0.7 && o.back)) return true;
      if (o.auto && s.t > o.auto) return true;
    },
    bot(s, i) { if (s.t > (o.wait ?? T.pageGapSec) + 0.2) i.tap('act'); },
    draw: o.draw || U.frame,
  });
}

// Telegraphed hazards landing around a free-moving player. Runs alongside other goals.
// o: { gap, warn, r, lives, onWarn(p), onLand(p, hit), onHit(n), onOut(), aim, active() }
export function hazards(g, o = {}) {
  const H = { list: [], next: o.delay ?? 1.2, lives: o.lives ?? T.hazardLives, max: o.lives ?? T.hazardLives, mercy: 0, n: 0, on: true };
  const r = o.r || T.hazardRadiusM, warn = (o.warn || T.hazardWarnSec) * ease(g);
  H.drop = p => { const h = { pos: [...p], t: 0, warn, r }; H.list.push(h); o.onWarn?.(h, g); return h; };
  const stop = g.every(dt => {
    const a = g.body(); if (!a || !H.on || !g.free) return;
    H.mercy -= dt;
    if ((H.next -= dt) <= 0 && (!o.active || o.active())) {
      H.next = (o.gap || T.hazardGapSec) * ease(g) * g.rand.range(0.8, 1.25); H.n++;
      const lead = o.lead ?? 0.5, p = [a.pos[0] + a.vel[0] * lead, a.pos[1], a.pos[2] + a.vel[2] * lead];
      // The first one always misses, close enough to teach.
      if (H.n === 1) { p[0] += r * 1.6; } else if (H.n % 3 === 0) { p[0] += g.rand.range(-2.5, 2.5); p[2] += g.rand.range(-2.5, 2.5); }
      if (o.clampTo) o.clampTo(p);
      H.drop(p);
    }
    for (const h of H.list) {
      h.t += dt; o.onFly?.(h, clamp(h.t / h.warn), g);
      if (h.t >= h.warn && !h.done) {
        h.done = true; const struck = flatDist(h.pos, a.pos) < h.r * 0.8 && Math.abs(h.pos[1] - a.pos[1]) < 2 && H.mercy <= 0 && !g.auto && !(g.player?.f?.inv > 0);
        o.onLand?.(h, struck, g);
        if (struck) { H.mercy = T.mercySec; H.lives--; H.hits = (H.hits || 0) + 1; g.post.hurt = 0.5; g.postGoal.hurt = 0; g.shake(T.shakeLight); a.play('hit', { upper: true }); o.onHit?.(H.lives, g); if (H.lives <= 0) { if (o.onOut) o.onOut(H, g); else H.lives = 0; } }
      }
    }
    H.list = H.list.filter(h => !h.done);
  });
  const ov = g.overlay({ kind: 'hazards', paint(c, w, h, s, g) {
    for (const z of H.list) { const u = clamp(z.t / z.warn); U.groundRing(c, g, w, h, z.pos, z.r, o.color || '#ff5a3c', 'rgba(255,60,40,0.12)'); U.groundRing(c, g, w, h, z.pos, z.r * u, 'rgba(255,255,255,0.8)', o.fill || 'rgba(255,80,50,0.35)'); }
    if (o.showLives !== false) { const L = U.layout(w, h, g); U.pips(c, L, H.lives, H.max, (c, x, y, r, on) => U.heart(c, x, y, r, on ? '#ff5c6a' : 'rgba(255,255,255,0.25)')); }
    o.paint?.(c, w, h, g);
  } });
  H.stop = () => { stop(); H.list = []; H.on = false; if (g.ui.overlay === ov) g.overlay(null); };
  // Bot steering away from danger.
  H.bot = () => { const a = g.body(), z = H.list.find(z => flatDist(z.pos, a.pos) < z.r * 1.5); if (z) { const dx = a.pos[0] - z.pos[0] || 0.3, dz = a.pos[2] - z.pos[2] || 0.2, l = Math.hypot(dx, dz); g.steerTo(dx / l, dz / l); return true; } return false; };
  return H;
}

// Survive hazards for a while.
export async function survive(g, dur, o = {}) {
  const H = hazards(g, { ...o, onOut: (H) => { if (g.difficulty === 0) { H.lives = H.max; } else g.fail(o.failText || 'Knocked flat!'); } });
  if (o.text) g.goal(o.text);
  const home = [...g.body().pos];
  await g.task((dt, rdt, t) => { g.meter(o.bar || 'Hold on', t.t / dur); o.update?.(t.t / dur, g, dt); return t.t >= (g.quick ? 0.8 : dur); },
    { kind: 'survive', bot: (i, t) => { const a = g.body(), an = t.t * 1.2, R = o.roam || 2.5, tx = home[0] + Math.cos(an) * R - a.pos[0], tz = home[2] + Math.sin(an) * R - a.pos[2], l = Math.hypot(tx, tz) || 1; g.steerTo(tx / l, tz / l); } });
  H.stop(); g.meter(null); g.goal(''); g.feat(1 - (H.hits || 0) / H.max); return H;
}

// Chase someone who keeps just ahead along a route and waits at the end.
export async function pursue(g, who, path, o = {}) {
  const a = g.actor(who), pts = path.map(p => [...g.locate(p).pos]); let i = 0, arrived = false, over = false;
  g.goal(o.text || `Catch ${a.name}`, a, { hint: o.hint });
  const go = () => { if (over) return; if (i >= pts.length) { arrived = true; a.turn(g.player); o.onArrive?.(g); return; } a.go(pts[i++], { speed: o.speed || T.fleeMps, timeout: 12 }).then(() => go()); };
  a.idle('idle'); go(); const t0 = g.time; let len = 0, last = a.pos; for (const p of pts) { len += flatDist(last, p); last = p; }
  await g.task((dt, rdt, t) => {
    const d = flatDist(a.pos, g.body().pos), c = g.cam;
    // Keep the quarry in view unless the player is steering the camera.
    if (c.mode === 'follow' && c.idleLook > 1.2 && d > 1.5 && o.cam !== false) {
      const off = angle(yawTo(g.body().pos, a.pos) - c.yaw), ex = Math.abs(off) - T.fleeCamFreeRad;
      if (ex > 0) c.yaw = dampAngle(c.yaw, c.yaw + Math.sign(off) * ex, T.fleeCamPull, rdt);
    }
    if (a.trip) a.trip.speed = (o.speed || T.fleeMps) * (d < 5 ? 1.35 : d > (o.lead || T.fleeLeadM) ? 0.45 : 1);
    if (g.quick && t.t > 1) { over = true; a.place(pts.at(-1)); arrived = true; g.body().place(mix(pts.at(-1), g.body().pos, 0.05)); return true; }
    return arrived && g.near(a, o.r || T.fleeCatchM);
  }, { kind: 'pursue', bot: (inp, t) => g.botWalk(a, t) });
  over = true; a.halt(); g.goal('');
  if (o.grab !== false) {
    // Square up within arm's reach, seen from the side.
    const b = g.body(), y = flatDist(a.pos, b.pos) > 0.2 ? yawTo(b.pos, a.pos) : b.yaw;
    const p = offset(a.pos, y, 0, 0, -T.fleeGrabM);
    if (!g.world.push([...p], b.radius || 0.4, 1.6)) b.place(p, y);
    b.turn(a, true); a.turn(b, true);
    if (g.cam.mode === 'follow') { const s = angle(g.cam.yaw - y) >= 0 ? 1 : -1; g.cam.cut(0.4); g.cam.yaw = y + s * 0.9; }
  } g.feat(clamp(1.5 - (g.time - t0) / (len / 5 + 6), 0.4, 1));
}

// A free-roam task with its own per-frame logic and bot.
export function roam(g, o) {
  g.unskip(); if (o.text) g.goal(o.text, o.target ?? null, { hint: o.hint });
  const s = { t: 0, ...(o.state || {}) };
  const ov = o.paint ? g.overlay({ kind: o.kind || 'roam', paint: (c, w, h, _, g) => o.paint(c, w, h, s, g) }) : null;
  return g.task((dt, rdt, t) => {
    s.t = t.t; if (g.quick && t.t > (o.quickAfter ?? 1)) { o.finish?.(s, g); return { value: s }; }
    const r = o.update(s, dt, g, g.input); return r ? { value: s } : false;
  }, { kind: o.kind || 'roam', bot: (i, t) => o.bot?.(s, i, g, t), end: () => { g.goal(''); g.meter(null); g.counter(null); if (ov && g.ui.overlay === ov) g.overlay(null); } });
}

// Walk through a list of points in order.
export async function route(g, pts, text, o = {}) {
  for (let i = 0; i < pts.length; i++) {
    if (o.count) g.counter(o.count, i, pts.length);
    await g.reach(pts[i], { text, r: o.r || 2.5, keep: true, hint: o.hint });
    if (o.count) { ding(g, i * 2, 'checkpoint'); g.score(25); }
    await o.each?.(i, g);
  }
  g.goal(''); g.counter(null);
}
