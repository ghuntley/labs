// Bespoke mechanics for act 3. Each works with keys, pad and touch, has a winning bot,
// finishes at once under g.quick and lends a hand to a player who is stuck.
import { clamp, lerp, damp, toward, flatDist } from '../../../core/math.js';
import { T, ease } from './tuning.js';
import * as U from './ui.js';

const done = (score = 1, o = {}) => ({ won: true, score: clamp(score), ...o });
const quick = (g, s, r) => (g.quick && s.t > 0.5 ? r || done() : undefined);
const help = (s, k = 1) => (s.t > T.assistAfterSec * k ? T.assistPerSec : 0);
// Progress that carries an idle player through in the end.
const carry = (s, v, d, dt, k = 1) => clamp(v + (help(s, k) ? Math.max(d, help(s, k)) : d) * dt);
const hit = (i, ...acts) => { let r = false; for (const a of acts.length ? acts : ['act', 'jump', 'use']) if (i.take(a)) r = true; return r; };
const held = i => !!(i.down.act || i.down.jump || i.down.use);
const botTap = (s, i, a = 'act', rate = 7) => { const k = Math.floor(s.t * rate); if (k !== s._k) { s._k = k; i.tap(a); } };
const ding = (g, n, name = 'tick', vol = 0.5) => g.sound(name, { vol, rate: 1 + Math.min(14, n) * T.streakPitch });
const release = g => () => { for (const a of ['act', 'jump', 'use']) g.input.release(a); };
const cheer = (g, n = 100) => { g.score(n); g.sound('success', { vol: 0.5 }); };

// Hold to fill.
export function fill(g, o = {}) {
  return g.minigame({ kind: 'fill', stick: false, buttons: ['act'], labels: { act: o.label || 'Hold' },
    state: { text: o.text || 'Hold {act}', v: 0, on: false, n: 0, bars: [{ label: o.bar || '', v: 0, color: o.color || U.GOLD }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(1, true, g, dt); return q; }
      const on = held(i); if (hit(i)) s.v += T.tapFill;
      if (on && !s.on) { g.sound(o.sound || 'riser', { vol: 0.4 }); o.onStart?.(g); }
      s.on = on; s.v = carry(s, s.v, on ? (o.rate || T.fillPerSec) : -T.drainPerSec * (o.drain ?? 1), dt, 0.8);
      if (Math.floor(s.v * 8) > s.n) { s.n = Math.floor(s.v * 8); ding(g, s.n, o.tick || 'tick', 0.35); }
      s.bars[0].v = s.v; o.update?.(s.v, on, g, dt);
      if (s.v >= 1) { g.score(75); g.sound(o.end || 'prompt_hit', { vol: 0.6 }); return done(); }
    },
    bot(s, i) { i.press('act'); }, end: release(g), draw: o.draw || U.frame });
}

// Hold to pour, let go at the line.
export async function pour(g, o = {}) {
  const cups = o.cups || [{ label: 'Pour', at: 0.7 }]; let total = 0;
  for (let k = 0; k < cups.length; k++) {
    const c = cups[k], band = (o.band || T.pourBand) * ease(g), at = c.at || 0.7;
    o.onCup?.(k, g);
    const r = await g.minigame({ kind: 'pour', stick: false, buttons: ['act'], labels: { act: 'Pour' },
      state: { text: o.text || 'Hold {act} to pour. Let go inside the mark.', v: 0, on: false, started: false, rest: 0, snd: 0, bars: [{ label: c.label, v: 0, lo: at - band, hi: at + band, fill: c.color || '#b8742c' }] },
      update(s, dt, g, i) {
        const q = quick(g, s); if (q) { o.update?.(at, false, k, g); return q; }
        s.on = held(i); if (hit(i)) { s.v += 0.03; s.started = true; }
        if (s.on) { s.started = true; s.v += dt * (o.rate || T.pourPerSec); s.rest = 0; if ((s.snd -= dt) <= 0) { s.snd = 0.7; g.sound(c.sound || 'pour', { vol: 0.5, rate: 0.9 + s.v * 0.4 }); } }
        else if (s.started) s.rest += dt;
        if (s.t > 20) s.v = Math.max(s.v, Math.min(at, s.v + dt * 0.3));
        s.bars[0].v = clamp(s.v); o.update?.(clamp(s.v), s.on, k, g);
        const auto = s.t > 20 && s.v >= at;
        if (s.v >= T.pourSpill || auto || (s.started && !s.on && s.rest > 0.45 && s.v > at * 0.55)) {
          const e = Math.abs(s.v - at), sc = e < band * 0.5 ? 1 : e < band ? 0.8 : 0.4;
          g.sound(sc > 0.5 ? 'prompt_hit' : 'splash', { vol: 0.5 }); g.score(Math.round(sc * 80)); if (sc === 1) g.stats.perfect++;
          return done(sc);
        }
      },
      bot(s, i) { if (s.v < at) i.press('act'); else i.release('act'); }, end: release(g), draw: U.frame });
    total += r.score; await o.onDone?.(k, r.score, g);
  }
  return done(total / cups.length);
}

// Shake left and right, or mash.
export function wiggle(g, o = {}) {
  return g.minigame({ kind: 'wiggle', buttons: ['act'], labels: { act: o.label || 'Shake' }, tap: true,
    state: { text: o.text || 'Shake {move} left and right!', v: 0, side: 0, n: 0, kick: 0, bars: [{ label: o.bar || 'Break free', v: 0, color: o.color || '#ffb43c' }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      const side = i.x > 0.5 ? 1 : i.x < -0.5 ? -1 : 0; let gain = 0;
      if (side && side !== s.side) { s.side = side; gain = T.wiggleGain; }
      if (hit(i)) { gain = T.wiggleGain * 0.8; s.side = s.side === 1 ? -1 : 1; }
      if (i.assist && i.down.act) gain += dt * 0.5;
      if (gain > 0.02) { s.n++; s.kick = s.side; ding(g, s.n, o.sound || 'cloth'); o.onShake?.(s.side, s.n, g); }
      s.v = carry(s, s.v + gain * (o.gain || 1) * ease(g), -T.wiggleDecayPerSec / ease(g), dt); s.kick = damp(s.kick, 0, 8, dt);
      s.bars[0].v = s.v; o.update?.(s.v, s.kick, g, dt);
      if (s.v >= 1) { cheer(g); return done(1.2 - s.t / 12); }
    },
    bot(s, i) { i.x = Math.floor(s.t * 6) % 2 ? 1 : -1; },
    draw(c, w, h, s, g) {
      U.frame(c, w, h, s, g); const d = Math.min(w * 0.32, 240), p = 1 + Math.sin(s.t * 10) * 0.12;
      U.arrow(c, w / 2 - d, h / 2, 22 * (s.side === 1 ? p * 1.2 : 0.8), Math.PI, s.side === 1 ? U.GOLD : 'rgba(255,255,255,0.4)');
      U.arrow(c, w / 2 + d, h / 2, 22 * (s.side !== 1 ? p * 1.2 : 0.8), 0, s.side !== 1 ? U.GOLD : 'rgba(255,255,255,0.4)');
    } });
}

// A struggle the story needs lost. Effort still earns flair.
export function struggle(g, o = {}) {
  const max = o.dur || T.struggleSec;
  return g.minigame({ kind: 'struggle', stick: false, buttons: ['act'], labels: { act: o.label || 'Struggle' }, tap: true,
    state: { text: o.text || 'Struggle! Mash {act}', v: 0.6, lag: 0.6, n: 0, bars: [{ label: o.bar || 'Strength', v: 0.6, lag: 0.6, color: U.LEAF }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(0, 1, g); return q; }
      const k = clamp(s.t / max);
      if (hit(i)) { s.n++; s.v += T.struggleGain; g.sound(o.sound || 'grunt', { vol: 0.25, rate: 1 + k * 0.3 }); o.onPush?.(s.n, g); }
      if (held(i)) { s.v += dt * 0.15; s.n += dt * 4; }
      s.v = clamp(s.v - dt * (0.15 + k * 0.4), 0, 1 - k * k); s.lag = Math.max(s.v, s.lag - dt * 0.3);
      Object.assign(s.bars[0], { v: s.v, lag: s.lag, color: s.v > 0.35 ? U.LEAF : U.RED }); o.update?.(s.v, k, g);
      if (s.t >= max || (s.v <= 0 && s.t > max * 0.6)) { g.score(Math.min(200, Math.round(s.n) * 8)); return done(0.5 + s.n / (max * 6)); }
    },
    bot(s, i) { botTap(s, i); }, draw: U.frame });
}

// Stop a sweeping needle in the zone, `n` times.
export function strike(g, o = {}) {
  const n = o.n || 1, band = (o.band || T.launchBand) * ease(g);
  return g.minigame({ kind: 'strike', stick: false, buttons: ['act'], labels: { act: o.label || 'Go!' }, tap: true,
    state: { text: o.text || 'Press {act} in the zone', v: 0, ph: 0, k: 0, pts: 0, wait: 0, at: 0.7, miss: 0, bars: [{ label: o.bar || 'Power', v: 0, lo: 0.6, hi: 0.8, fill: o.color || '#e0a040' }] },
    init(s) { s.at = o.at ?? g.rand.range(0.55, 0.8); },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { for (; s.k < n; s.k++) o.onHit?.(s.k, 1, g); return q; }
      const b = band * (1 + s.miss * 0.35);
      if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0 && s.k >= n) return done(s.pts / n); return; }
      s.ph += dt * (o.speed || T.launchSweepPerSec) * (1 + s.k * 0.1) / ease(g); s.v = 0.5 - 0.5 * Math.cos(s.ph * Math.PI * 2 * 0.6);
      Object.assign(s.bars[0], { v: s.v, lo: s.at - b, hi: s.at + b, label: (o.bar || 'Power') + (n > 1 ? `  ${s.k + 1}/${n}` : '') });
      o.update?.(s.v, s.k, g);
      if ((hit(i) && s.t > 0.25) || s.t > T.giveUpSec) {
        const e = Math.abs(s.v - s.at);
        if (e > b && o.strict && s.miss < 3) { s.miss++; g.sound('prompt_miss', { vol: 0.5 }); o.onMiss?.(g); s.bars[0].label = 'Try again!'; s.wait = 0.5; return; }
        const sc = e < b * 0.45 ? 1 : e < b ? 0.75 : 0.35;
        g.sound(sc > 0.5 ? 'prompt_hit' : 'boing', { vol: 0.6 }); g.score(Math.round(sc * 100)); if (sc === 1) g.stats.perfect++;
        s.pts += sc; s.bars[0].label = sc === 1 ? 'Perfect!' : sc > 0.5 ? 'Good!' : 'Close enough!'; o.onHit?.(s.k, sc, g); s.k++; s.wait = o.gap ?? 0.6; s.at = o.at ?? g.rand.range(0.5, 0.82);
      }
    },
    bot(s, i) { if (s.wait <= 0 && s.t > 0.4 && Math.abs(s.v - s.at) < band * 0.3) i.tap('act'); }, draw: U.frame });
}

// Keep a gauge inside a drifting band: hold to raise, release to lower.
export function temper(g, o = {}) {
  const band = (o.band || T.heatBand) * ease(g), dur = o.dur || T.heatFillSec;
  return g.minigame({ kind: 'temper', stick: false, buttons: ['act'], labels: { act: o.label || 'Stoke' },
    state: { text: o.text || 'Hold {act} to raise, let go to lower', v: 0.2, c: 0.55, p: 0, out: 0, snd: 0, bars: [{ label: o.bar || 'Heat', v: 0.2, lo: 0.4, hi: 0.7, fill: o.color || '#ff8a3a' }, { label: o.goal || 'Baking', v: 0, color: U.GOLD }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(0.5, 1, g); return q; }
      const on = held(i); if (hit(i)) s.v += 0.04;
      s.v = clamp(s.v + (on ? T.heatRisePerSec : -T.heatFallPerSec) * dt); s.c = 0.55 + Math.sin(s.t * 0.6) * (o.wander ?? 0.15);
      if (on && (s.snd -= dt) <= 0) { s.snd = 0.6; g.sound(o.sound || 'fire_whoosh', { vol: 0.3 }); }
      const b = band * (1 + Math.max(0, s.t - 15) / 10), ok = Math.abs(s.v - s.c) < b;
      if (ok) s.p += dt / dur; else if (s.t > 2) s.out += dt;
      s.p += help(s, 1.2) * dt;
      Object.assign(s.bars[0], { v: s.v, lo: s.c - b, hi: s.c + b }); s.bars[1].v = s.p; o.update?.(s.v, clamp(s.p), g);
      if (s.p >= 1) { cheer(g, 120); return done(1 - s.out / dur); }
    },
    bot(s, i) { if (s.v < s.c) i.press('act'); else i.release('act'); }, end: release(g), draw: U.frame });
}

// Catch things falling past.
export function catcher(g, o = {}) {
  const need = o.need || 5;
  return g.minigame({ kind: 'catch', buttons: [],
    state: { text: o.text || 'Move with {move} to catch', x: 0.5, got: 0, miss: 0, items: [], next: 0.5, pop: 0 },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      s.x = clamp(s.x + i.x * T.catchMovePerSec * dt, 0.08, 0.92); s.pop = Math.max(0, s.pop - dt * 3);
      const wd = T.catchWidth * ease(g) * (1 + s.miss * 0.2);
      if ((s.next -= dt) <= 0 && s.items.length < 2) { s.next = 1.2; let x = g.rand.range(0.15, 0.85); if (Math.abs(x - s.x) < 0.15) x = x > 0.5 ? x - 0.3 : x + 0.3; s.items.push({ x, y: 0, r: g.rand() * 6 }); g.sound(o.dropSound || 'whoosh', { vol: 0.3 }); o.onDrop?.(x, g); }
      for (const it of s.items) {
        it.y += dt / ((o.fall || T.catchFallSec) * ease(g));
        if (it.y >= 1 && !it.done) { it.done = true;
          if (Math.abs(it.x - s.x) < wd) { s.got++; s.pop = 1; ding(g, s.got * 2, o.sound || 'pickup', 0.7); g.score(40); o.onCatch?.(s.got, g); }
          else { s.miss++; g.sound(o.missSound || 'splat', { vol: 0.4 }); o.onMiss?.(s.miss, g); } }
      }
      s.items = s.items.filter(it => !it.done); o.update?.(s.x, g, dt);
      if (s.got >= need || s.t > T.giveUpSec) { cheer(g); return done(1 - s.miss * 0.15); }
    },
    bot(s, i) { const it = s.items.reduce((a, b) => (!a || b.y > a.y ? b : a), null); if (it) i.x = clamp((it.x - s.x) * 8, -1, 1); },
    draw(c, w, h, s, g) {
      const L = U.layout(w, h, g); U.title(c, L, g, s.text);
      const W = Math.min(w * 0.8, 560), x0 = w / 2 - W / 2, y1 = L.thumbs && L.tall ? h * 0.62 : h * 0.74, y0 = h * 0.3, wd = T.catchWidth * ease(g) * (1 + s.miss * 0.2) * W;
      c.fillStyle = 'rgba(30,18,6,0.35)'; U.rr(c, x0 - 10, y1 - 4, W + 20, 22, 11); c.fill();
      for (const it of s.items) { const x = x0 + it.x * W, y = lerp(y0, y1, it.y); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - 2, y, 4, y1 - y); (o.icon || ((c, x, y) => { U.disc(c, x, y, 15, U.INK); U.disc(c, x, y, 12, o.color || '#d8843a'); }))(c, x, y, it); }
      const cx = x0 + s.x * W; c.fillStyle = s.pop > 0 ? '#fff' : U.GOLD; U.rr(c, cx - wd, y1, wd * 2, 14, 7); c.fill(); c.strokeStyle = U.INK; c.lineWidth = 3; c.stroke();
      const r = L.slot('top', 30, 300); U.pips(c, r.cx, r.cy, s.got, need);
    } });
}

// Listen at a window. Hold to lean in; duck when someone glances over.
// Each entry of `parts` is a list of line ids heard while leaning in.
export function eavesdrop(g, o) {
  const parts = o.parts;
  return g.minigame({ kind: 'eavesdrop', stick: false, buttons: ['act'], labels: { act: 'Listen' },
    state: { text: o.text || 'Hold {act} to listen. Let go to duck when they look!', k: 0, lean: 0, sus: 0, peak: 0, look: 0, phase: 'calm', next: 3, talking: false, heard: 0, caught: 0,
      bars: [{ label: 'Overheard', v: 0, color: U.SKY }, { label: 'Suspicion', v: 0, color: U.RED }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { for (const p of parts.slice(s.k)) for (const id of p) if (typeof id === 'string') g.say(id, { wait: false }); g.hush(); return q; }
      const on = held(i) || (s.t > 60 && s.phase === 'calm');
      s.lean = toward(s.lean, on ? 1 : 0, dt * 5);
      // Someone inside glances at the window now and then.
      if (s.phase === 'calm') { if (s.lean > 0.5 || s.due) s.next -= dt; if (s.due && !s.talking) { s.due = false; s.phase = 'warn'; s.pt = T.peekWarnSec * ease(g); g.sound('sting', { vol: 0.35 }); o.onWarn?.(s.heardN = (s.heardN || 0) + 1, g); } }
      else if (s.phase === 'warn') { s.look = 1 - s.pt / (T.peekWarnSec * ease(g)); if ((s.pt -= dt) <= 0) { s.phase = 'look'; s.pt = T.peekHoldSec; } }
      else { s.look = 1; if (s.lean > 0.4 && !g.auto) { s.sus += (T.suspicionPerSec * dt) / ease(g); } if ((s.pt -= dt) <= 0) { s.phase = 'calm'; s.look = 0; o.onCalm?.(g); if (s.sus < 0.5) g.score(30); } }
      if (s.phase !== 'look') s.sus -= T.suspicionCoolPerSec * dt;
      s.sus = clamp(s.sus); s.peak = Math.max(s.peak, s.sus);
      if (s.sus >= 1) { s.caught++; s.sus = 0.3; s.phase = 'calm'; s.look = 0; s.next = 4; g.sound('sting_drama', { vol: 0.5 }); g.shake(0.3); o.onCaught?.(g); o.onCalm?.(g); }
      // Lines advance only while leaning in.
      if (!s.talking && !s.due && s.phase === 'calm' && s.lean > 0.6 && s.k < parts.length) {
        s.talking = true; const part = parts[s.k];
        g.side(async () => { for (const id of part) { await g.until(() => s.lean > 0.5 || s.over, 30); if (typeof id === 'function') await id(g); else await g.say(id, { gap: 0.15 }); } s.k++; s.talking = false; g.score(40); if (s.k < parts.length && (s.k % (o.every || 2) === 1 || parts.length < 3)) s.due = true; });
      }
      s.heard = damp(s.heard, s.k / parts.length, 4, dt);
      s.bars[0].v = s.heard; s.bars[1].v = s.sus; s.bars[1].label = s.phase === 'calm' ? 'Suspicion' : 'Duck! Let go!'; s.bars[1].tint = s.phase === 'calm' ? U.CREAM : U.RED;
      o.update?.(s.lean, s.look, g, dt);
      if (s.k >= parts.length) { s.over = true; return done(1 - s.caught * 0.3 - s.peak * 0.3); }
    },
    bot(s, i) { if (s.phase === 'calm') i.press('act'); else i.release('act'); },
    end(s) { s.over = true; release(g)(); },
    draw(c, w, h, s, g) {
      U.lattice(c, w, h, { a: 0.25 + 0.3 * s.lean });
      if (s.lean < 0.95) { c.fillStyle = `rgba(12,8,6,${0.75 * (1 - s.lean)})`; c.fillRect(0, h * (0.35 + 0.65 * s.lean), w, h); }
      if (s.phase !== 'calm') { const r = Math.min(w, h) * 0.06, ex = w - r * 2.4; U.vignette(c, w, h, 'rgba(255,60,30,0.8)', s.phase === 'look' ? 0.7 : 0.35); U.eye(c, ex, h * 0.4, r, s.phase === 'look' ? 1 : 0.3 + s.look * 0.6, s.phase === 'look' ? '#ffb0a0' : U.CREAM); U.arrow(c, ex, h * 0.4 + r * 1.8 + Math.sin(s.t * 14) * 5, r * 0.5, Math.PI / 2, U.RED); }
      U.frame(c, w, h, s, g);
    } });
}

// Hazards dropped ahead of a rider during g.challenge('ride'). Returns update(s, dt) and a tally.
export function barrage(g, o = {}) {
  const H = { list: [], next: o.first ?? 1.5, hits: 0, n: 0 };
  g.play.hazards = H.list;
  const R = o.r || T.boltRadiusM, warn = (o.warn || T.boltWarnSec) * ease(g);
  H.update = (s, dt) => {
    if (g.play.hazards !== H.list) g.play.hazards = H.list;
    if ((H.next -= dt) <= 0 && s.p < 0.95) {
      H.next = (o.gap || T.boltGapSec) * ease(g) * g.rand.range(0.8, 1.2); H.n++;
      const d = s.d + s.v * warn, W = o.width || 4, count = o.spread && H.n % 3 === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        // The first one always misses.
        let x = H.n === 1 ? (s.x > 0 ? -W : W) : clamp(s.x + g.rand.range(-1, 1) * (o.jitter ?? 1), -W, W);
        if (k) x = clamp(x + (x > 0 ? -1 : 1) * R * 2.2, -W, W);
        const p = s.route.side(d + k * R, x); p[1] = g.world.ground(p[0], p[1] + 3, p[2])?.y ?? p[1];
        const h = { pos: p, t: 0, dur: warn, r: R, kind: o.kind || 'magic', from: o.from ? o.from(p) : null, color: o.color, d: d + k * R, x };
        H.list.push(h); o.onFire?.(h, g);
      }
    }
    for (const h of H.list) {
      h.t += dt; if (h.t < h.dur) continue; h.done = true;
      g.fx(o.fx || 'magic_burst', { pos: h.pos, color: o.color, scale: o.scale || 1.2, radius: R }); g.sound(o.sound || 'zap', { pos: h.pos, vol: 0.6 });
      if (flatDist(h.pos, s.body.pos) < R + (s.body.radius || 0.5) * 0.4) { H.hits++; s.slow = 0.6; s.bumps++; g.shake(0.5); g.post.hurt = 0.6; g.postGoal.hurt = 0; g.sound('hurt', { at: g.player }); o.onHit?.(H.hits, g); }
      else if (Math.abs(h.d - s.d) < R * 3) g.score(20, 'dodge');
    }
    for (let i = H.list.length - 1; i >= 0; i--) if (H.list[i].done) H.list.splice(i, 1);
    // The autopilot steers around them.
    if (g.auto) { const h = H.list.find(h => Math.abs(h.x - s.x) < R * 1.3); if (h) { const W = o.width || 4, dir = h.x > 0 ? -1 : 1; s.x = clamp(s.x + dir * (o.dodge || 7) * dt, -W, W); } }
  };
  H.end = () => { H.list.length = 0; g.play.hazards = []; };
  return H;
}

// Free-roaming hazard field that runs alongside another goal.
export function hazardField(g, o = {}) {
  const F = { list: [], next: o.first ?? 1, hits: 0, n: 0, on: true };
  const R = o.r || 2.5, warn = (o.warn || 1.3) * ease(g); g.play.hazards = F.list;
  F.add = (p, delay = 0) => { const y = g.world.ground(p[0], p[1] + 3, p[2])?.y ?? p[1]; const h = { pos: [p[0], y, p[2]], t: -delay, dur: warn, r: R, kind: o.kind || 'fireball', from: o.from ? o.from(p) : null, color: o.color }; F.list.push(h); return h; };
  const stop = g.every(dt => {
    const b = g.body(); if (!b) return; g.play.hazards = F.list;
    if (F.on && g.free && (F.next -= dt) <= 0) {
      F.next = (o.gap || 1.4) * ease(g) * g.rand.range(0.8, 1.2); F.n++;
      const lead = b.speed * warn * 0.7, j = F.n === 1 ? R * 2 : R * 0.5;
      const p = [b.pos[0] + b.dir[0] * lead + g.rand.range(-j, j) + (F.n === 1 ? R * 1.8 : 0), b.pos[1], b.pos[2] + b.dir[2] * lead + g.rand.range(-j, j)];
      o.onFire?.(F.add(p), g);
      for (let k = 0; k < (o.extra || 0); k++) { const a = g.rand() * 6.28, d = R * g.rand.range(2, 3.5); F.add([p[0] + Math.sin(a) * d, p[1], p[2] + Math.cos(a) * d], 0.2 * (k + 1)); }
    }
    for (const h of F.list) {
      if ((h.t += dt) < h.dur) continue; h.done = true;
      g.fx(o.fx || 'explosion', { pos: h.pos, color: o.color, scale: o.scale || 1, radius: R }); g.sound(o.sound || 'explosion', { pos: h.pos, vol: 0.55 }); g.shake(o.shake ?? 0.2);
      if (flatDist(h.pos, b.pos) < R + b.radius * 0.3 && !g.auto && !(g.player.f?.inv > 0) && g.free) {
        F.hits++; g.post.hurt = 0.6; g.postGoal.hurt = 0; g.shake(0.5); g.sound('hurt', { at: g.player }); if (g.player.f) g.player.f.inv = 1;
        if (!g.player.mount) g.player.play('hit', { dur: 0.4 }); o.onHit?.(F.hits, g);
      }
    }
    for (let i = F.list.length - 1; i >= 0; i--) if (F.list[i].done) F.list.splice(i, 1);
  });
  F.end = () => { stop(); F.list.length = 0; g.play.hazards = []; g.feat(1 - F.hits * 0.2); return F.hits; };
  return F;
}

// Scrub a recording back to the right moment.
export function rewind(g, o = {}) {
  const target = o.at ?? 0.3, band = T.rewindBand * ease(g);
  return g.minigame({ kind: 'rewind', buttons: ['act'], labels: { act: 'Rewind' },
    state: { text: o.text || 'Rewind with {move} or hold {act}. Stop on the moment.', v: 0.95, hold: 0, moving: 0, snd: 0, bars: [{ label: 'Find the moment', v: 0.95, lo: target - band, hi: target + band, fill: '#6a8ad8' }, { label: 'Focus', v: 0, color: U.GOLD }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(target, 0, g); return q; }
      let m = i.x; if (i.down.act || i.down.jump) m = s.v > target ? -1 : 1;
      if ((i.down.act || i.down.jump) && Math.abs(s.v - target) < band * 0.4) m = 0;
      s.moving = damp(s.moving, m, 10, dt); s.v = clamp(s.v + m * T.rewindPerSec * (i.down.act ? 0.6 : 1) * dt);
      if (Math.abs(m) > 0.1 && (s.snd -= dt) <= 0) { s.snd = 0.8; g.sound('rewind', { vol: 0.4 }); }
      const b = band * (1 + Math.max(0, s.t - 12) / 6), ok = Math.abs(s.v - target) < b;
      s.hold = clamp(s.hold + (ok ? dt / T.rewindHoldSec : -dt));
      if (s.t > 30) s.v = toward(s.v, target, dt * 0.2);
      Object.assign(s.bars[0], { v: s.v, lo: target - b, hi: target + b, label: ok ? 'Hold it there!' : s.v > target ? '◀◀ Rewind' : '▶▶ Too far back' }); s.bars[1].v = s.hold;
      o.update?.(s.v, s.moving, g);
      if (s.hold >= 1) { cheer(g); return done(1.3 - s.t / 15); }
    },
    bot(s, i) { i.x = Math.abs(s.v - target) < band * 0.3 ? 0 : clamp((target - s.v) * 6, -1, 1); },
    draw(c, w, h, s, g) { U.copcam(c, w, h, { rew: Math.abs(s.moving) > 0.1 }, g); if (Math.abs(s.moving) > 0.2) { const d = s.moving < 0 ? Math.PI : 0; U.arrow(c, w / 2 - 22, h * 0.36, 20, d); U.arrow(c, w / 2 + 22, h * 0.36, 20, d); } U.frame(c, w, h, s, g); } });
}

// Lower someone on a string past obstacles. `at(x, depth01)` places the body.
export function lower(g, o) {
  const depth = o.depth || 10, span = o.span || 3, rows = o.rows || 5;
  const obs = Array.from({ length: rows }, (_, k) => ({ d: (k + 1) / (rows + 1), x: [-0.55, 0.5, -0.1, 0.6, -0.6, 0.2][k % 6] * span, w: span * 0.42, hit: false }));
  const stars = obs.map((b, k) => ({ d: b.d, x: clamp(b.x + (b.x > 0 ? -1 : 1) * span * 0.85, -span, span), got: false }));
  return g.minigame({ kind: 'lower', buttons: ['act'], labels: { act: 'Lower' },
    state: { text: o.text || 'Hold {act} or push down to lower. Steer with {move}.', x: 0, d: 0, vx: 0, bumps: 0, got: 0, stun: 0, obs, stars, bars: [{ label: o.bar || 'Descent', v: 0, color: U.GOLD }] },
    init(s) { o.place?.(0, 0, s); o.setup?.(obs, stars); },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.place?.(0, 1, s); return q; }
      const down = held(i) || i.y < -0.4 || s.t > 25;
      s.stun -= dt;
      const drift = Math.sin(s.t * 1.3) * T.lowerDriftMps * 0.5;
      s.vx = damp(s.vx, i.x * T.lowerSteerMps + drift, 5, dt); s.x = clamp(s.x + s.vx * dt, -span, span);
      const v = (down ? T.lowerMps : T.lowerMps * 0.25) * (s.stun > 0 ? 0.2 : 1) * (o.speed || 1);
      s.d = clamp(s.d + (v * dt) / depth);
      for (const b of obs) if (!b.hit && Math.abs(b.d - s.d) * depth < 0.4 && Math.abs(b.x - s.x) < b.w + 0.2) { b.hit = true; s.bumps++; s.stun = 0.7; s.vx = (s.x > b.x ? 1 : -1) * 5; g.sound('chain', { vol: 0.7 }); g.sound('bonk', { vol: 0.5 }); g.shake(0.25); o.onBump?.(b, s.bumps, g); }
      for (const st of stars) if (!st.got && Math.abs(st.d - s.d) * depth < 0.6 && Math.abs(st.x - s.x) < 0.7) { st.got = true; s.got++; g.score(40); ding(g, s.got * 2, 'coin'); o.onStar?.(st, g); }
      s.bars[0].v = s.d; o.place?.(s.x, s.d, s, dt);
      if (s.d >= 1) { cheer(g); return done(1 - s.bumps * 0.2); }
    },
    bot(s, i) { i.press('act'); const st = stars.find(t => !t.got && t.d > s.d - 0.02); const want = st ? st.x : 0; i.x = clamp((want - s.x) * 2, -1, 1); },
    end: release(g),
    draw(c, w, h, s, g) {
      for (const b of obs) if (!b.hit && b.d > s.d && o.where) { const p = U.at(g, o.where(b.x, b.d), w, h); if (p) U.ring(c, p[0], p[1], 16, 'rgba(255,110,80,0.8)', 3); }
      U.frame(c, w, h, s, g);
    } });
}

// Run along a growing, wobbling beam. Taunts make it grow.
export function noseRun(g, o) {
  const len = o.len || 5;
  return g.minigame({ kind: 'nose', buttons: ['act'], labels: { act: o.label || 'Taunt' },
    state: { text: o.text || 'Press {act} to taunt and grow the nose. Balance with {move}.', d: 0, grown: 1, tilt: 0, tv: 0, cool: 0, n: 0, slips: 0, stun: 0, bars: [{ label: 'Balance', v: 0.5, lo: 0.25, hi: 0.75 }, { label: o.bar || 'Across', v: 0, color: '#d8a868' }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.place?.(len, len, 0, g); return q; }
      s.cool -= dt; s.stun -= dt;
      if ((hit(i) && s.cool <= 0) || (s.t > 20 && s.cool < -1)) { s.cool = 0.7; s.n++; s.grown = Math.min(len + 0.3, s.grown + T.noseGrowM * (o.grow || 1)); g.sound('slide_whistle', { vol: 0.35, rate: 1 + s.n * 0.08 }); g.sound('door_creak', { vol: 0.4, rate: 1.6 }); o.onTaunt?.(s.n, g); }
      const band = 0.5 * Math.min(1.3, ease(g));
      s.tv = damp(s.tv, (Math.sin(s.t * 1.7) + Math.sin(s.t * 2.9 + 1) * 0.5) * T.noseWobble / ease(g) + s.tilt * 0.6 + i.x * 1.6, 5, dt);
      s.tilt = clamp(s.tilt + s.tv * dt, -1, 1);
      if (s.t > 30) s.tilt *= 0.9;
      if (Math.abs(s.tilt) >= 0.98 && s.stun <= 0) { s.slips++; s.stun = 0.8; s.tilt *= 0.3; s.tv = 0; g.sound('boing', { vol: 0.5 }); o.onSlip?.(g); }
      const lim = Math.min(len, s.grown - 0.25), moving = s.stun <= 0 && s.d < lim && Math.abs(s.tilt) < band + 0.2;
      if (moving) s.d = Math.min(lim, s.d + T.noseRunMps * (o.speed || 1) * dt);
      s.shown = damp(s.shown ?? 1, s.grown, 8, dt);
      Object.assign(s.bars[0], { v: 0.5 + s.tilt / 2, lo: 0.5 - band / 2, hi: 0.5 + band / 2, label: s.d >= lim - 0.01 && lim < len ? 'End of the nose! Taunt again!' : 'Balance' }); s.bars[1].v = s.d / len;
      o.place?.(s.d, s.shown, s.tilt, g, moving);
      if (s.d >= len - 0.01) { cheer(g, 150); return done(1 - s.slips * 0.2); }
    },
    bot(s, i) { i.x = clamp(-s.tilt * 4 - s.tv, -1, 1); if (s.cool <= 0 && s.grown - s.d < 1) i.tap('act'); }, draw: U.frame });
}

// Climb a wall while scalding streams pour down marked lanes.
export function climb(g, o) {
  const H = o.height || 12, W = o.width || 4;
  return g.minigame({ kind: 'climb', buttons: ['act'], labels: { act: 'Climb' },
    state: { text: o.text || 'Climb with {move} or hold {act}. Dodge the falling milk!', x: 0, y: 0, spills: [], next: 1.5, hits: 0, n: 0, stun: 0, bars: [{ label: o.bar || 'Climb', v: 0, color: U.GOLD }] },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.place?.(0, H, 0, g); return q; }
      s.stun -= dt; const upv = s.stun > 0 ? 0 : Math.max(i.y > 0.3 ? i.y : 0, held(i) ? 1 : 0, s.t > 40 ? 1 : 0);
      s.x = clamp(s.x + i.x * T.climbSideMps * dt, -W, W); s.y = clamp(s.y + upv * T.climbMps * (o.speed || 1) * dt, 0, H);
      if ((s.next -= dt) <= 0 && s.y < H - 2) { s.next = T.spillGapSec * ease(g); s.n++; const x = s.n === 1 ? (s.x > 0 ? -W * 0.7 : W * 0.7) : clamp(s.x, -W, W); const sp = { x, t: 0, warn: T.spillWarnSec * ease(g), on: false }; s.spills.push(sp); g.sound('bubbling', { vol: 0.5 }); o.onWarn?.(sp, g); }
      for (const sp of s.spills) {
        sp.t += dt;
        if (!sp.on && sp.t >= sp.warn) { sp.on = true; g.sound('splash_big', { vol: 0.6 }); o.onSpill?.(sp, g); }
        if (sp.on && !sp.hit && Math.abs(sp.x - s.x) < T.spillWidthM / 2 && s.stun <= 0) { sp.hit = true; s.hits++; s.stun = 0.6; s.y = Math.max(0, s.y - T.spillSetbackM); g.sound('sizzle'); g.sound('hurt', { at: g.player }); g.shake(0.35); g.post.hurt = 0.5; g.postGoal.hurt = 0; o.onHit?.(s.hits, g); }
        if (sp.t > sp.warn + 0.9 && !sp.done) { sp.done = true; o.onEnd?.(sp, g); }
      }
      s.spills = s.spills.filter(sp => !sp.done); s.bars[0].v = s.y / H; o.place?.(s.x, s.y, upv || Math.abs(i.x), g);
      if (s.y >= H) { for (const sp of s.spills) o.onEnd?.(sp, g); cheer(g, 150); return done(1 - s.hits * 0.2); }
    },
    bot(s, i) { i.y = 1; const sp = s.spills.find(p => Math.abs(p.x - s.x) < T.spillWidthM); if (sp) i.x = sp.x > 0 ? -1 : 1; },
    end: release(g),
    draw(c, w, h, s, g) {
      for (const sp of s.spills) if (o.where) {
        const a = U.at(g, o.where(sp.x - T.spillWidthM / 2, s.y + 5), w, h), b = U.at(g, o.where(sp.x + T.spillWidthM / 2, s.y - 3), w, h); if (!a || !b) continue;
        const x = Math.min(a[0], b[0]), ww = Math.abs(b[0] - a[0]), y = Math.min(a[1], b[1]), hh = Math.abs(b[1] - a[1]);
        c.fillStyle = sp.on ? o.spill || 'rgba(255,255,250,0.75)' : `rgba(255,90,60,${0.15 + 0.25 * (sp.t / sp.warn)})`; c.fillRect(x, y, ww, hh);
        c.strokeStyle = sp.on ? '#fff' : U.RED; c.lineWidth = 3; c.setLineDash?.([10, 8]); c.strokeRect(x, y, ww, hh); c.setLineDash?.([]);
        if (!sp.on) U.arrow(c, x + ww / 2, Math.max(h * 0.25, y + 30), 16, Math.PI / 2, U.RED);
      }
      U.frame(c, w, h, s, g);
    } });
}

// Fend off advances: a heart closes in and must be swatted in time.
export function fend(g, o = {}) {
  const n = o.n || 5, win = (o.window || T.leanWindowSec) * ease(g);
  return g.minigame({ kind: 'fend', stick: false, buttons: ['act', 'dodge'], labels: { act: o.label || 'Block', dodge: o.label2 || 'Duck' },
    state: { text: o.text || 'Block with {act}, duck with {dodge}', k: 0, good: 0, cur: null, next: 1, res: 0, resT: 0 },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) return q;
      s.resT -= dt;
      if (!s.cur) { hit(i, 'act', 'dodge', 'jump', 'use'); if (s.k >= n) { if (s.resT <= 0) { cheer(g); return done(s.good / n); } } else if ((s.next -= dt) <= 0) { const kind = o.single ? 0 : [0, 1, 0, 0, 1, 1, 0, 1][s.k % 8]; s.cur = { t: 0, kind, dur: win * (1 - Math.min(0.25, s.k * 0.04)) + 0.5 }; g.sound('kiss', { vol: 0.4, rate: 0.8 }); o.onLean?.(kind, s.k, g); } }
      else {
        const c = s.cur; c.t += dt; const a = hit(i, 'act', 'use'), d = hit(i, 'dodge', 'jump');
        o.update?.(clamp(c.t / c.dur), c.kind, g);
        if ((a || d) && c.t > 0.15 || c.t >= c.dur) {
          const ok = c.t < c.dur && (o.single || (c.kind === 0 ? a : d));
          s.res = ok ? 1 : -1; s.resT = 0.7; if (ok) { s.good++; g.score(60); ding(g, s.good * 2, o.sound || 'slap', 0.7); o.onBlock?.(c.kind, s.k, g); } else { g.sound('prompt_miss', { vol: 0.5 }); o.onFail?.(c.kind, s.k, g); }
          s.k++; s.cur = null; s.next = (o.gap || 1.1) * g.rand.range(0.7, 1.3); o.update?.(0, 0, g);
        }
      }
    },
    bot(s, i) { if (s.cur && s.cur.t > s.cur.dur * 0.55) i.tap(s.cur.kind ? 'dodge' : 'act'); },
    draw(c, w, h, s, g) {
      const L = U.layout(w, h, g); U.title(c, L, g, s.text);
      const p = (o.where && U.at(g, o.where(), w, h)) || [w / 2, h * 0.4], R = Math.max(26, Math.min(w, h) * 0.05);
      if (s.cur) { const u = clamp(s.cur.t / s.cur.dur), col = s.cur.kind ? U.SKY : U.PINK;
        U.disc(c, p[0], p[1], R * 1.1, 'rgba(30,15,10,0.6)'); U.ring(c, p[0], p[1], R * (2.6 - 1.6 * u), col, 5); U.ring(c, p[0], p[1], R, '#fff', 3);
        if (s.cur.kind) U.arrow(c, p[0], p[1], R * 0.6, Math.PI / 2, col); else U.heart(c, p[0], p[1], R * 0.6, col); }
      else if (s.resT > 0) { if (s.res > 0) U.star(c, p[0], p[1], R * (1.6 - s.resT), U.GOLD, s.t * 4); else { c.strokeStyle = U.RED; c.lineWidth = 6; c.beginPath(); c.moveTo(p[0] - R / 2, p[1] - R / 2); c.lineTo(p[0] + R / 2, p[1] + R / 2); c.moveTo(p[0] + R / 2, p[1] - R / 2); c.lineTo(p[0] - R / 2, p[1] + R / 2); c.stroke(); } }
      const r = U.panel(c, L, 74, 400);
      U.say(c, L, s.cur ? U.keys(g, s.cur.kind ? `{dodge} ${o.label2 || 'Duck'}!` : `{act} ${o.label || 'Block'}!`) : s.resT > 0 ? (s.res > 0 ? 'Nice!' : 'Too close!') : 'Watch him…', r.cx, r.y + 22, { color: s.cur ? (s.cur.kind ? U.SKY : U.PINK) : U.CREAM, size: L.px * 1.1 });
      U.pips(c, r.cx, r.y + 52, s.good, n, 9, (c, x, y, rr, on) => U.star(c, x, y, rr * 1.2, on ? U.GOLD : 'rgba(255,255,255,0.25)'));
    } });
}

// Work a crowd while moving freely: press near admirers.
export function charm(g, o) {
  const st = { v: o.start ?? 0.2, cool: 0, n: 0, marks: o.marks.map(m => ({ ...(m.uid || Array.isArray(m) ? { at: m } : m), used: 0 })) };
  const posOf = m => (m.at.uid ? m.at.pos : m.at);
  const near = () => { let b = null, bd = o.range || T.cheerRangeM; for (const m of st.marks) { if (m.used && !o.repeat) continue; if (m.used > g.time) continue; const d = flatDist(posOf(m), g.body().pos); if (d < bd) { bd = d; b = m; } } return b; };
  st.near = near;
  st.tick = (dt, i = g.input) => {
    st.cool -= dt; st.v = clamp(st.v - (o.decay ?? T.cheerDecayPerSec) * dt);
    const m = near();
    if ((hit(i, 'act', 'use') || (g.auto && m)) && st.cool <= 0) {
      st.cool = o.cool || T.cheerCoolSec;
      if (m) { m.used = o.repeat ? g.time + o.repeat : 1; st.n++; st.v = clamp(st.v + (o.gain || T.cheerGain)); g.score(40); ding(g, st.n, o.sound || 'crowd_cheer', 0.4); o.onCharm?.(m, st.n, g); }
      else o.onWhiff?.(g);
    }
    g.meter(o.label || 'Adoration', st.v, { color: o.color || U.PINK });
  };
  st.paint = (c, w, h) => { for (const m of st.marks) { if ((m.used && !o.repeat) || m.used > g.time) continue; const p = posOf(m), d = flatDist(p, g.body().pos); if (d > 40) continue; const q = U.at(g, [p[0], p[1] + (m.at.height || 1.8) + 0.6, p[2]], w, h); if (!q) continue; const on = d < (o.range || T.cheerRangeM); (o.icon || U.heart)(c, q[0], q[1], on ? 17 + Math.sin(g.clock * 10) * 4 : 9, on ? o.color || U.PINK : 'rgba(255,255,255,0.6)'); if (on) U.ring(c, q[0], q[1], 28, '#fff', 2); } };
  return st;
}
// Free movement with an extra action button and a custom goal.
export function roam(g, o) {
  const t = { t: 0 };
  return g.minigame({ kind: o.kind || 'roam', control: 'free', buttons: o.buttons || ['act'], labels: o.labels || { act: o.label || 'Act' }, state: { text: o.text, ...(o.state || {}) },
    init: o.init,
    update(s, dt, g, i) { const q = quick(g, s, o.quick); if (q) { o.finish?.(s, g); return q; } const r = o.update(s, dt, g, i); if (r) return r; if (s.t > (o.cap || 120)) { o.finish?.(s, g); return done(0.5); } },
    bot(s, i, g, dt) { t.t = s.t; o.bot?.(s, i, g, t); },
    end(s) { g.meter(null); g.counter(null); g.ui.marker = null; g.ui.markers = []; o.end?.(s, g); },
    draw: o.draw || ((c, w, h, s, g) => { if (s.text) U.title(c, U.layout(w, h, g), g, s.text); o.paint?.(c, w, h, s, g); }) });
}

// Wait out the chimes. Holding leans in; letting the moment pass is the point, but either way the story holds.
export function chimes(g, o = {}) {
  const n = o.n || T.chimes;
  return g.minigame({ kind: 'chimes', stick: false, buttons: ['act'], labels: { act: o.label || 'Hold hands' },
    state: { text: o.text || 'Hold {act} to stay together until the last chime', k: 0, next: 0.6, glow: 0, v: 0, together: 0 },
    update(s, dt, g, i) {
      const q = quick(g, s); if (q) { o.update?.(1, n, g); return q; }
      const on = held(i); s.v = damp(s.v, on ? 1 : 0, 4, dt); if (on) s.together += dt; s.glow = Math.max(0, s.glow - dt * 1.5);
      if ((s.next -= dt * (on ? 1 : 0.45)) <= 0) { if (s.k >= n) return done(1); s.k++; s.next = T.chimeGapSec; s.glow = 1; g.sound('clock_chime', { vol: 0.8 }); o.onChime?.(s.k, g); }
      o.update?.(s.v, s.k, g, dt);
    },
    bot(s, i) { i.press('act'); }, end: release(g),
    draw(c, w, h, s, g) {
      U.vignette(c, w, h, 'rgba(90,150,255,0.8)', (s.k / n) * 0.7 + s.glow * 0.2);
      const L = U.layout(w, h, g); U.title(c, L, g, s.text); const r = L.short ? 30 : 42, b = L.slot(L.right ? 'right' : 'bottom', r * 2 + 40, 220);
      U.clockFace(c, b.cx, b.y + r + 6, r, 0, s.glow); U.pips(c, b.cx, b.y + r * 2 + 26, s.k, n, 7, (c, x, y, rr, on) => { U.disc(c, x, y, rr, on ? U.SKY : 'rgba(255,255,255,0.25)'); });
    } });
}
