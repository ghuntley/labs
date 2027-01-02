// Small games shared by every chapter. Each returns a definition for g.play().
// They are forgiving by default: fumbling costs style and mellow, and the story goes on.
// Pass `fails: n` to make n misses a failure that restarts from the last checkpoint.
import { T } from './tuning.js';
import { clamp, damp, wrap, dist2 } from './world.js';
import { Car, grade } from './sim.js';
import { TEMPO } from './cues.js';

const call = (f, ...a) => { if (f) { const r = f(...a); if (r && typeof r.next === 'function') a[0].spawn(r); } };
const base = (kind, o, mode, act) => ({ kind, o, mode, goal: o.goal || '', hint: o.hint || '', cam: o.cam, buttons: o.buttons || (act ? { act } : {}), hits: 0, misses: 0, perfect: 0 });
const result = G => ({ hits: G.hits, misses: G.misses, perfect: G.perfect, q: G.hits ? (G.hits + G.perfect) / (2 * (G.hits + G.misses)) : 0 });
const skipped = n => ({ hits: n, misses: 0, perfect: 0, q: 0.5, skipped: true });
function hit(G, g, q, label) { G.hits++; if (q === 2) G.perfect++; g.judge(q, label); if (G.o.anim) (g.who(G.o.who) || g.me).act(G.o.anim, 0.9); if (G.o.sfx) g.sfx(G.o.sfx); call(G.o.onHit, g, G.hits, q); }
function miss(G, g, label) {
  G.misses++; g.judge(0, label); call(G.o.onMiss, g, G.misses);
  if (G.o.fails && !g.assist && G.misses >= Math.round(G.o.fails * g.ease)) g.fail(G.o.why);
}
const pips = (G, n) => (n > 1 ? [G.hits, n] : null);

// A single press to do the thing.
export function press(label, o = {}) {
  const G = base('press', o, 'tap', o.verb || label);
  return Object.assign(G, {
    skip: true, points: 0,
    start(g) { g.hud.prompt = label; },
    update(dt, inp, g) { if ((inp.press && G.t > 0.25) || (o.sec && G.t > o.sec)) { if (o.sfx) g.sfx(o.sfx); return true; } },
    auto: () => ({ press: G.t > 0.6 }),
    end(g) { g.hud.prompt = ''; },
  });
}

// Press as the marker crosses the zone. o: { verb, n, period, width, anim, sfx, onHit, onMiss, fails }
export function timing(o = {}) {
  const n = o.n || 3, G = base('timing', o, 'tap', o.verb || 'Go');
  return Object.assign(G, {
    skip: skipped(n), pos: 0, dir: 1, at: 0.7, cool: 0.3,
    start(g) { G.period = (o.period || T.beatPeriodMs) / 1000 * g.ease; G.half = clamp(T.beatWindowMs / 1000 * g.window / G.period / 2, 0.06, 0.3) * (o.width || 1); },
    update(dt, inp, g) {
      G.cool -= dt; G.pos += G.dir * dt / G.period;
      if (G.pos > 1) { G.pos = 2 - G.pos; G.dir = -1; } if (G.pos < 0) { G.pos = -G.pos; G.dir = 1; }
      if (inp.press && G.cool <= 0) {
        G.cool = 0.2; const err = Math.abs(G.pos - G.at);
        if (err <= G.half) { hit(G, g, err <= G.half * 0.4 ? 2 : 1); G.at = 0.2 + g.rand() * 0.6; if (Math.abs(G.at - G.pos) < 0.3) G.at = G.pos > 0.5 ? 0.25 : 0.75; }
        else { miss(G, g, 'Missed'); G.half = Math.min(0.3, G.half * 1.12); }
      }
      o.each?.(dt, g, G);
      g.hud.track = { kind: 'zone', label: o.verb || '', pos: G.pos, lo: G.at - G.half, hi: G.at + G.half, sweet: G.at, pips: pips(G, n) };
      if (G.hits >= n) return result(G);
    },
    auto: () => ({ press: Math.abs(G.pos - G.at) < G.half * 0.3 && G.cool <= 0 }),
  });
}

// Notes arrive in time with a beat. o: { bpm, beats: [beat numbers] or [[beat, lane]], n, lanes: 1..4, verb, onHit(g, i, q, lane), onMiss }
// With one lane press act; with more use directions (left, down, up, right) or act for any.
// Without `bpm` it follows the playing track's TEMPO; either way notes land on the music's beat when the tempi agree.
export function rhythm(o = {}) {
  const lanes = o.lanes || 1, spb = 60 / (o.bpm || 100), G = base('rhythm', o, lanes > 1 ? 'move' : 'tap', o.verb || 'Hit');
  const src = o.beats || Array.from({ length: o.n || 8 }, (_, i) => [i * (o.every || 2), i % lanes]);
  const DIRS = lanes === 2 ? ['left', 'right'] : lanes === 3 ? ['left', 'up', 'right'] : ['left', 'down', 'up', 'right'];
  return Object.assign(G, {
    skip: skipped(src.length), notes: src.map((b, i) => { const [beat, lane = 0] = [].concat(b); return { t: T.rhythmLeadSec + 0.6 + beat * spb, lane, i, done: 0 }; }),
    start(g) {
      const bpm = TEMPO[g.music], at = g.h?.beat?.();
      if (bpm && (!o.bpm || o.bpm === bpm)) {
        const b = 60 / bpm, lead = T.rhythmLeadSec + 0.6, shift = at == null ? 0 : (b - ((at + lead) % b)) % b;
        G.notes.forEach((nt, i) => { nt.t = lead + shift + [].concat(src[i])[0] * b; });
      }
      G.len = G.notes[G.notes.length - 1].t + 0.6;
    },
    update(dt, inp, g) {
      const now = G.t, win = T.beatWindowMs * 1.3 / 1000 * g.window;
      let lane = -1;
      if (inp.dir && lanes > 1) lane = DIRS.indexOf(inp.dir);
      if (inp.lane !== undefined) lane = inp.lane;
      if (inp.press || lane >= 0) {
        const nt = G.notes.find(q => !q.done && Math.abs(q.t - now) <= win && (lane < 0 || q.lane === lane));
        if (nt) { const q = Math.max(1, grade(now - nt.t, T.beatPerfectMs, T.beatWindowMs * 1.3, g.window)); nt.done = q; hit(G, g, q); call(o.onNote, g, nt.i, q, nt.lane); }
        else if (lane >= 0 || inp.press) g.sfx('tick', 0.4);
      }
      for (const nt of G.notes) if (!nt.done && now - nt.t > win) { nt.done = -1; miss(G, g, 'Missed'); call(o.onNote, g, nt.i, 0, nt.lane); }
      o.each?.(dt, g, G);
      g.hud.track = { kind: 'rhythm', label: o.verb || '', lanes, now, lead: T.rhythmLeadSec, notes: G.notes.filter(q => q.t - now < T.rhythmLeadSec && now - q.t < 0.4 && q.done <= 0), prog: now / G.len };
      if (now > G.len) return result(G);
    },
    auto: () => { const nt = G.notes.find(q => !q.done && Math.abs(q.t - G.t) < 0.02); return nt ? { lane: nt.lane, press: true } : {}; },
  });
}

// Hold to fill and release inside the band. o: { verb, n, sec, band: [lo, hi], onFill(g, v), onHit, onMiss }
export function charge(o = {}) {
  const n = o.n || 1, G = base('charge', o, 'hold', o.verb || 'Hold');
  return Object.assign(G, {
    skip: skipped(n), v: 0, lock: true, on: false,
    start(g) { const [lo, hi] = o.band || [0.62, 0.86], w = (hi - lo) * (g.window - 1) / 2; G.lo = clamp(lo - w, 0.1, 0.9); G.hi = clamp(hi + w, G.lo + 0.08, 0.98); },
    update(dt, inp, g) {
      if (G.lock) { G.v = Math.max(0, G.v - dt * 3); if (!inp.held && G.v <= 0) G.lock = false; }
      else if (inp.held || (inp.press && !G.on)) {
        G.on = true; G.v += dt / ((o.sec || T.holdFillSec) * g.ease) * 0.75;
        if (G.v >= 1) { G.v = 1; G.on = false; G.lock = true; miss(G, g, o.over || 'Too much'); }
      } else if (G.on) {
        G.on = false;
        if (G.v >= G.lo && G.v <= G.hi) { hit(G, g, Math.abs(G.v - (G.lo + G.hi) / 2) < (G.hi - G.lo) * 0.22 ? 2 : 1); G.v = 0; }
        else if (G.v > 0.08) { miss(G, g, G.v < G.lo ? o.under || 'Not enough' : o.over || 'Too much'); G.lock = true; }
        else G.v = 0;
      }
      o.onFill?.(g, G.v, G.on); o.each?.(dt, g, G);
      g.hud.track = { kind: 'fill', label: o.verb || 'Hold and release', v: G.v, lo: G.lo, hi: G.hi, pips: pips(G, n) };
      if (G.hits >= n) return result(G);
    },
    auto: () => ({ held: !G.lock && G.v < (G.lo + G.hi) / 2 }),
  });
}

// Keep a drifting marker inside the zone. o: { verb, sec, drift, onMove(g, pos), limit }
export function balance(o = {}) {
  const sec = o.sec || 6, G = base('balance', o, 'move', null);
  return Object.assign(G, {
    skip: skipped(1), pos: 0, vel: 0, prog: 0, out: 0, ph: 1.3, warn: 0,
    start(g) { G.half = clamp(T.balanceZone * g.window, 0.2, 0.7); },
    update(dt, inp, g) {
      const k = (o.drift || 1) * T.balanceDriftPerSec / g.ease;
      G.vel += (Math.sin(G.t * 1.3 + G.ph) + Math.sin(G.t * 2.9) * 0.6 + Math.sin(G.t * 0.7 + 2) * 0.8) * k * 1.6 * dt + (inp.x || 0) * T.balancePushPerSec * 1.6 * dt;
      G.vel *= Math.exp(-1.8 * dt); G.pos = clamp(G.pos + G.vel * dt, -1, 1); if (Math.abs(G.pos) >= 1) G.vel *= -0.3;
      const inside = Math.abs(G.pos) < G.half;
      if (inside) G.prog += dt / sec; else { G.out += dt; G.warn -= dt; if (G.warn <= 0) { G.warn = 1.5; miss(G, g, o.slip || 'Careful'); } }
      o.onMove?.(g, G.pos, inside); o.each?.(dt, g, G);
      g.hud.track = { kind: 'balance', label: o.verb || 'Keep steady', pos: G.pos / 2 + 0.5, lo: 0.5 - G.half / 2, hi: 0.5 + G.half / 2, prog: G.prog };
      if (G.prog >= 1) { hit(G, g, G.out < 0.5 ? 2 : 1); return result(G); }
    },
    auto: () => ({ x: clamp(-G.pos * 4 - G.vel * 2, -1, 1) }),
  });
}

// Build up effort by pressing repeatedly, or by holding. o: { verb, sec, onFill(g, v) }
export function mash(o = {}) {
  const G = base('mash', o, 'hold', o.verb || 'Push'), sec = o.sec || 3;
  return Object.assign(G, {
    skip: skipped(1), v: 0,
    update(dt, inp, g) {
      if (inp.press) { G.v += 0.07 * g.ease; if (o.sfx) g.sfx(o.sfx, 0.6); }
      if (inp.held) G.v += dt / sec * g.ease; else G.v = Math.max(0, G.v - dt * 0.06);
      G.v = Math.min(1, G.v); o.onFill?.(g, G.v); o.each?.(dt, g, G);
      g.hud.track = { kind: 'bar', label: o.verb || 'Keep at it', v: G.v };
      if (G.v >= 1) { hit(G, g, 1, o.done || 'Done'); return result(G); }
    },
    auto: () => ({ held: true }),
  });
}

// Sidestep what comes at you. o: { n, lanes, every, warn, verb, onWarn(g, lane, i), onDodge(g, i, lane), onStruck(g, i, lane), onMove(g, lane, x) }
// `x` in onMove runs -1..1 across the lanes.
export function dodge(o = {}) {
  const n = o.n || 6, lanes = o.lanes || 3, G = base('dodge', o, 'move', null);
  const X = l => (lanes > 1 ? l / (lanes - 1) * 2 - 1 : 0);
  return Object.assign(G, {
    skip: skipped(n), at: Math.floor(lanes / 2), x: 0, i: 0, next: 1, threat: null, mercy: 0,
    start(g) { G.x = X(G.at); },
    update(dt, inp, g) {
      const d = inp.dir === 'left' ? -1 : inp.dir === 'right' ? 1 : 0;
      if (d) { const to = clamp(G.at + d, 0, lanes - 1); if (to !== G.at) { G.at = to; g.sfx('whoosh', 0.5); } else g.sfx('deny', 0.4); }
      G.x = damp(G.x, X(G.at), 3 / T.dodgeMoveSec, dt); o.onMove?.(g, G.at, G.x);
      G.next -= dt;
      if (!G.threat && G.next <= 0 && G.i < n) {
        const lane = g.rand() < 0.7 ? G.at : Math.floor(g.rand() * lanes);
        G.threat = { lane, t: 0, warn: (o.warn || T.dodgeWarnSec) * g.ease }; g.sfx(o.warnSfx || 'warn', 0.6); call(o.onWarn, g, lane, G.i);
      }
      if (G.threat) {
        const th = G.threat; th.t += dt; o.onThreat?.(g, th.lane, th.t / th.warn, G.i);
        if (th.t >= th.warn) {
          if (th.lane === G.at) { miss(G, g, o.struck || 'Oof'); g.shake(0.4); g.sfx(o.hitSfx || 'thud', 0.7); call(o.onStruck, g, G.i, th.lane); }
          else { hit(G, g, 1, o.dodged || 'Dodged'); call(o.onDodge, g, G.i, th.lane); }
          G.threat = null; G.i++; G.next = (o.every || 0.7) * (0.7 + g.rand() * 0.6);
        }
      }
      o.each?.(dt, g, G);
      g.hud.track = { kind: 'dodge', label: o.verb || 'Dodge', lanes, at: G.at, warn: G.threat ? G.threat.lane : -1, u: G.threat ? G.threat.t / G.threat.warn : 0, pips: [G.i, n] };
      if (G.i >= n && G.next <= 0.3) return result(G);
    },
    auto: () => (G.threat && G.threat.lane === G.at && G.threat.t > 0.25 ? { dir: G.at > 0 ? 'left' : 'right' } : {}),
  });
}

// Keep your cool while someone rants. Hold to breathe easy; each jab rattles you.
// o: { say (block spoken over it), sec, jabs: [seconds] , verb, onJab(g, i), onMove(g, level) }
export function abide(o = {}) {
  const G = base('abide', o, 'hold', o.verb || 'Abide');
  return Object.assign(G, {
    skip: skipped(1), v: 0.7, low: 1, i: 0, sum: 0,
    skip(g) { if (o.say) g.say(o.say, o.cues || {}); return skipped(1); },
    start(g) {
      if (o.say && !g.ff) { G.talk = g.say(o.say, { now: true, ...o.cues }); G.len = g.block(o.say).reduce((s, e) => s + (e.k === 'say' ? g.length(e) + T.lineGapSec : e.sec || 0), 0); }
      else G.len = o.sec || 8;
      G.jabs = o.jabs || Array.from({ length: Math.max(2, Math.floor(G.len / 2.2)) }, (_, i) => 1 + i * (G.len - 1.5) / Math.max(2, Math.floor(G.len / 2.2)));
    },
    update(dt, inp, g) {
      const breath = 0.5 + 0.5 * Math.sin(G.t * 2.4);
      if (G.i < G.jabs.length && G.t >= G.jabs[G.i]) { G.v -= (inp.held ? 0.1 : 0.24) / g.ease; call(o.onJab, g, G.i); g.sfx('jab', 0.5); G.i++; G.kick = 1; }
      G.kick = Math.max(0, (G.kick || 0) - dt * 3);
      G.v = clamp(G.v + (inp.held ? T.abidePerSec * (0.6 + breath * 0.6) : -0.05) * dt, 0, 1);
      if (G.v < 0.15 && !G.lost) { G.lost = true; miss(G, g, 'Very un-Dude'); }
      if (G.v > 0.5) G.lost = false;
      G.sum += G.v * dt; o.onMove?.(g, G.v, !!inp.held); o.each?.(dt, g, G);
      g.hud.track = { kind: 'bar', label: o.verb || 'Hold to keep your cool', v: G.v, calm: true, breath, kick: G.kick };
      if (G.talk ? G.talk.done : G.t >= G.len) {
        const avg = G.sum / Math.max(G.t, 0.1); g.chill((avg - 0.5) * 0.6); hit(G, g, avg > 0.7 ? 2 : 1, avg > 0.7 ? 'Unflappable' : 'Still standing'); return result(G);
      }
    },
    auto: () => ({ held: G.v < 0.85 }),
  });
}

// Pour several measures in turn. o: { parts: [[name, share, colour]], verb, onFill(g, total, i) }
export function mix(o = {}) {
  const parts = o.parts || [['Vodka', 0.3, '#dfe8ee'], ['Coffee liqueur', 0.25, '#3a2014'], ['Half-and-half', 0.3, '#f0e6d0']];
  const G = base('mix', o, 'hold', o.verb || 'Pour');
  return Object.assign(G, {
    skip: skipped(parts.length), i: 0, v: 0, total: 0, on: false, lock: true, layers: [],
    start(g) { G.tol = 0.07 * g.window; },
    update(dt, inp, g) {
      const [name, want, col] = parts[G.i];
      if (G.lock) { if (!inp.held) G.lock = false; }
      else if (inp.held) { G.on = true; G.v += dt * 0.28 / g.ease; g.loop('pour', 0.6); }
      if (G.on && (!inp.held || G.v > want + 0.2 || G.total + G.v >= 1)) {
        G.on = false; G.lock = true; g.loop('pour', 0);
        const err = Math.abs(G.v - want);
        if (err <= G.tol) hit(G, g, err < G.tol * 0.4 ? 2 : 1, err < G.tol * 0.4 ? 'Just right' : 'That’ll do'); else miss(G, g, G.v < want ? 'A bit light' : 'Heavy pour');
        G.layers.push([G.v, col]); G.total = Math.min(1, G.total + G.v); G.v = 0; G.i++;
        call(o.onPart, g, G.i);
      }
      o.onFill?.(g, Math.min(1, G.total + G.v), G.i); o.each?.(dt, g, G);
      if (G.i >= parts.length) return result(G);
      const [nm, w, c] = parts[G.i];
      g.hud.track = { kind: 'fill', label: `Pour: ${nm}`, v: Math.min(1, G.total + G.v), lo: G.total + w - G.tol, hi: Math.min(1, G.total + w + G.tol), layers: [...G.layers, [G.v, c]], pips: [G.i, parts.length] };
    },
    auto: () => ({ held: !G.lock && G.v < parts[G.i][1] }),
  });
}

// Rub back and forth to reveal or polish something. o: { verb, n (strokes), art, onFill(g, v) }
export function scrub(o = {}) {
  const n = o.n || 12, G = base('scrub', o, 'drag', o.verb || 'Rub');
  return Object.assign(G, {
    skip: skipped(1), v: 0, side: 0, acc: 0,
    update(dt, inp, g) {
      let add = 0; const s = Math.sign(Math.abs(inp.x || 0) > 0.4 ? inp.x : 0);
      if (s && s !== G.side) { G.side = s; add = 1; }
      if (inp.press) add = 1;
      G.acc += Math.abs(inp.pdx || 0) + Math.abs(inp.pdy || 0); if (G.acc > 0.12) { G.acc = 0; add = 1; }
      if (add) { G.v = Math.min(1, G.v + add / n * g.ease); g.sfx(o.sfx || 'scrub', 0.6); }
      o.onFill?.(g, G.v); o.each?.(dt, g, G);
      g.hud.track = { kind: 'bar', label: o.verb || 'Rub back and forth', v: G.v };
      if (o.art) g.hud.panel = { kind: 'reveal', art: o.art, v: G.v };
      if (G.v >= 1) { hit(G, g, 1, o.done || 'There it is'); return result(G); }
    },
    auto: () => ({ x: Math.floor(G.t * 8) % 2 ? 1 : -1 }),
  });
}

// Drive a vehicle along a route. o: { car: prop id, route, from, to, max, width, off, limit, stops: [[dist, fn]], each(dt, g, G), hazards: [{x, z, r}], onBump, auto (cruise) }
export function drive(o = {}) {
  const G = base('drive', o, 'drive', o.verb || null);
  const place = (g, d) => { const q = G.R.at(d, o.off || 0); Object.assign(G.car, { x: q.x, z: q.z, ry: q.ry, y: g.w.height(q.x, q.z) }); sync(); };
  const sync = () => { const p = G.p, c = G.car; p.x = c.x; p.y = c.y; p.z = c.z; p.ry = c.ry; p.v = c.v; p.steer = c.steer; };
  return Object.assign(G, {
    start(g) {
      G.p = g.p(o.car || 'car'); G.R = g.route(o.route || 'road'); G.car = new Car(G.p, o.max || T.carMaxMps);
      G.d = o.from ?? G.R.project(G.p).s; G.stopAt = o.to ?? G.R.len; G.stops = (o.stops || []).slice(); G.width = o.width || 6; G.idx = null;
      if (o.from !== undefined || G.R.project(G.p).d > 10) place(g, G.d);
      G.car.v = o.v0 || 0; G.left = o.limit ? o.limit * g.ease : 0;
    },
    cam: o.cam || { chase: o.car || 'car' },
    skip(g) { for (const [, f] of G.stops) call(f, g, G); G.stops = []; place(g, G.stopAt); G.car.v = 0; sync(); return skipped(1); },
    update(dt, inp, g) {
      const c = G.car, pr = G.R.project(c, G.idx); G.idx = pr.i; G.d = pr.s;
      const ahead = G.R.at(G.d + 8 + Math.abs(c.v) * 0.6, o.off || 0), want = wrap(Math.atan2(ahead.x - c.x, ahead.z - c.z) - c.ry);
      let steer = inp.x || 0, thr = inp.y || 0;
      if (o.cruise) thr = Math.max(thr, c.v < o.cruise ? 0.8 : 0) + (thr < 0 ? -0.8 : 0);
      // a gentle hand back toward the road
      const help = clamp(-want * 2.2, -1, 1) * T.carAssistPerSec * (pr.d > G.width * 0.6 ? 1.4 : inp.thumb || g.assist ? 0.7 : 0.25);
      if (!o.free) steer = clamp(steer + help * (1 - Math.abs(steer) * 0.6), -1, 1);
      c.update(g.w, thr, steer, dt, o.free || pr.d < G.width + 1, o.collide ?? true);
      if (c.hit > 4) { g.shake(Math.min(0.8, c.hit / 20)); g.sfx('crash', 0.6); call(o.onBump, g, c.hit); }
      for (const h of o.hazards || []) if (!h.hit && dist2(h, c) < (h.r || 1.5) + 1) { h.hit = true; c.v *= 0.6; g.shake(0.5); g.sfx('bump'); miss(G, g, h.label || 'Bump'); call(h.do, g, h); }
      if (!o.free && (pr.d > G.width + 25 || (Math.abs(c.v) < 0.5 && (G.stuck = (G.stuck || 0) + (thr ? dt : 0)) > 3))) { G.stuck = 0; place(g, G.d); c.v = 0; G.idx = null; }
      sync(); g.loop('engine', 0.4 + Math.min(0.6, Math.abs(c.v) / 30), 0.7 + Math.abs(c.v) / 25);
      while (G.stops.length && G.d >= G.stops[0][0]) call(G.stops.shift()[1], g, G);
      o.each?.(dt, g, G);
      g.hud.speed = Math.round(Math.abs(c.v) * 2.237);
      if (G.left) { G.left -= dt; g.hud.timer = Math.max(0, G.left); if (G.left <= 0 && !g.assist) g.fail(o.why || 'Out of time.'); }
      if (G.d >= G.stopAt - (o.r || 6) || o.until?.(g, G)) { if (!o.keepSpeed) { c.v = 0; sync(); } return result(G); }
    },
    auto(g) {
      const c = G.car, ahead = G.R.at(G.d + 7 + c.v * 0.5, o.off || 0), want = wrap(Math.atan2(ahead.x - c.x, ahead.z - c.z) - c.ry);
      return { x: clamp(-want * 3, -1, 1), y: Math.abs(want) > 0.5 && c.v > 10 ? -0.5 : 1 };
    },
  });
}
