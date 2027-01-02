// Small games for the alley chapters. Each is forgiving: fumbling costs style and the story carries on.
import { clamp, damp, lerp, K, say, lengthOf, go } from './lib.js';
import { grade } from '../../core/sim.js';

export const help = (keys, touch, pad) => ({ keys, touch, pad: pad || keys });
export const HELP = {
  tap: v => help(`Space to ${v}`, `Tap to ${v}`, `A to ${v}`),
  hold: v => help(`Hold Space to ${v}`, `Hold to ${v}`, `Hold A to ${v}`),
  lr: v => help(`A / D to ${v}`, `Drag left or right to ${v}`, `Stick to ${v}`),
  rub: v => help(`A / D back and forth, or drag, to ${v}`, `Rub back and forth to ${v}`, `Stick left and right to ${v}`),
};

// Wraps a custom game with scoring.
export function game(g, def) {
  const G = { hits: 0, misses: 0, perfect: 0, mode: 'tap', ...def };
  G.hit = (q = 1, label) => { G.hits++; if (q === 2) G.perfect++; return g.judge(q, label); };
  G.miss = label => { G.misses++; return g.judge(0, label || 'Missed'); };
  G.result = (x = {}) => ({ hits: G.hits, misses: G.misses, perfect: G.perfect, q: G.hits ? (G.hits + G.perfect) / (2 * (G.hits + G.misses)) : 0, ...x });
  G.start = () => def.start?.(g, G); G.update = (dt, inp) => def.update(dt, inp, g, G); G.end = (_, r) => def.end?.(g, r, G);
  G.auto = () => def.auto(g, G) || {};
  G.skip = () => ({ hits: 1, misses: 0, perfect: 0, q: 0.5, skipped: true, ...(typeof def.skip === 'function' ? def.skip(g, G) : def.skip || {}) });
  return g.play(G);
}
export class Buffer { constructor(ms = K.bufferMs) { this.s = ms / 1000; this.t = -1; } press() { this.t = this.s; } step(dt) { this.t -= dt; } take() { if (this.t > 0) { this.t = -1; return true; } return false; } clear() { this.t = -1; } }

export const rr = (x, X, Y, W, H, c, r = 5) => { x.fillStyle = c; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, Math.max(0, W), Math.max(0, H), r); else x.rect(X, Y, Math.max(0, W), Math.max(0, H)); x.fill(); };
export const dot = (x, X, Y, R, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, Math.max(0, R), 0, 7); x.fill(); };
export const ring = (x, X, Y, R, c, w = 2) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(X, Y, Math.max(0, R), 0, 7); x.stroke(); };
// A side panel painted on a canvas.
export const panel = (key, title, draw, o = {}) => ({ kind: 'draw', key, title, wide: o.wide, draw(el) {
  const c = document.createElement('canvas'); c.width = o.w || 480; c.height = o.h || 320; draw(c.getContext('2d'), c.width, c.height); el.append(c);
  if (o.text) { const t = document.createElement('div'); t.textContent = o.text; el.append(t); }
} });

// Speech that runs over a game.
function under(g, G, o) {
  if (!o.say) { G.len = o.sec || 6; return; }
  G.len = lengthOf(g, o.say); if (!g.ff) G.voice = say(g, o.say, o.plan || {}, { now: true });
}
const over = G => (G.voice ? G.voice.done || G.t > G.len + 8 : G.t >= G.len);
const skipSay = o => g => { if (o.say) say(g, o.say, o.plan || {}); };

// Sit through a tirade. Hold to breathe; each jab rattles you. o: { say, plan, onJab(g, i), onLevel(g, v, held) }
export function endure(g, o) {
  return game(g, {
    kind: 'endure', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Breathe' }, goal: o.goal || 'Keep your cool', help: HELP.hold(o.how || 'keep your cool'),
    start(g, G) { Object.assign(G, { v: K.coolStart, sum: 0, next: 1.1, kick: 0, n: 0 }); under(g, G, o); },
    update(dt, inp, g, G) {
      const br = 0.5 + 0.5 * Math.sin(G.t * 2.2);
      if ((G.next -= dt) < 0) {
        G.next = (o.every || K.coolJabEverySec) * (0.8 + g.rand() * 0.5); G.v -= (inp.held ? K.coolJabHeld : K.coolJab) / g.ease; G.kick = 1;
        g.sfx('jab', 0.4, 0.8 + g.rand() * 0.3); g.rumble(0.25, 60);
        if (!inp.held) g.me.act('flinch', 0.9); o.onJab?.(g, G.n++);
      }
      G.kick = Math.max(0, G.kick - dt * 2.5);
      G.v = clamp(G.v + (inp.held ? K.coolGainPerSec * (0.6 + br * 0.6) : -K.coolDrainPerSec) * dt, 0, 1); G.sum += G.v * dt;
      o.onLevel?.(g, G.v, !!inp.held, G);
      g.hud.track = { kind: 'bar', label: o.label || 'Composure', v: G.v, calm: true, breath: br, kick: G.kick };
      if (over(G)) { const a = G.sum / Math.max(G.t, 0.1), good = a > K.coolGood; g.chill((a - 0.5) * 0.5); G.hit(good ? 2 : 1, good ? o.good || 'Unflappable' : o.ok || 'A little rattled'); return G.result({ avg: a }); }
    },
    auto: (g, G) => ({ held: G.v < 0.85 }),
    skip: skipSay(o),
  });
}

// Press along with someone's points while they talk: nodding, counting, tapping a beat.
// o: { say, plan, every, onBeat(g, i, q), verb, label }
export function along(g, o) {
  return game(g, {
    kind: o.kind || 'along', mode: 'tap', cam: o.cam, buttons: { act: o.verb || 'Nod' }, goal: o.goal, help: HELP.tap(o.how || 'go along on the beat'),
    start(g, G) {
      under(g, G, o); const ev = o.every || K.nodEverySec, n = o.n || Math.max(3, Math.floor((G.len - 1.5) / ev));
      G.notes = Array.from({ length: n }, (_, i) => ({ t: 1.6 + i * ev, done: 0, i })); G.end2 = G.notes[n - 1].t + 0.7;
    },
    update(dt, inp, g, G) {
      const win = K.nodGoodMs / 1000 * g.window;
      if (inp.press) {
        const nt = G.notes.find(q => !q.done && Math.abs(q.t - G.t) <= win);
        if (nt) { const q = Math.max(1, grade(G.t - nt.t, K.nodPerfectMs, K.nodGoodMs, g.window)); nt.done = q; G.hit(q, q === 2 ? o.great || 'Mm-hm' : o.good || 'Uh-huh'); go(g, o.onBeat, nt.i, q); }
        else { g.sfx('tick', 0.35); go(g, o.onBeat, -1, 0); }
      }
      for (const nt of G.notes) if (!nt.done && G.t - nt.t > win) { nt.done = -1; G.miss(o.bad || 'Drifted off'); go(g, o.onMiss, nt.i); }
      o.each?.(dt, g, G);
      g.hud.track = { kind: 'rhythm', label: o.label || o.verb || 'Nod along', lanes: 1, now: G.t, lead: 1.6, notes: G.notes.filter(q => q.t - G.t < 1.6 && G.t - q.t < 0.4 && q.done <= 0) };
      if (G.t > G.end2 && (!G.voice || over(G))) return G.result();
    },
    auto: (g, G) => ({ press: G.notes.some(q => !q.done && Math.abs(q.t - G.t) < 0.03) }),
    skip: skipSay(o),
  });
}

// Work something back and forth: scribbling, polishing, digging. o: { n, onFill(g, v, side), art, sfx }
export function work(g, o) {
  const n = o.n || K.scribbleStrokes;
  return game(g, {
    kind: o.kind || 'work', mode: 'drag', cam: o.cam, buttons: { act: o.verb || 'Rub' }, goal: o.goal, help: HELP.rub(o.how || (o.verb || 'rub').toLowerCase()),
    start(g, G) { Object.assign(G, { v: 0, side: 0, acc: 0, s: 1, k: 0 }); if (o.say && !g.ff) say(g, o.say, o.plan || {}); },
    update(dt, inp, g, G) {
      let add = 0; const s = Math.sign(Math.abs(inp.x || 0) > 0.4 ? inp.x : Math.abs(inp.y || 0) > 0.4 ? inp.y : 0);
      if (s && s !== G.side) { G.side = s; add = 1; }
      if (inp.press) add = 1;
      G.acc += Math.abs(inp.pdx || 0) * (g.aspect || 1) + Math.abs(inp.pdy || 0); if (G.acc > 0.14) { G.acc = 0; add = 1; }
      if (add) { G.v = Math.min(1, G.v + add / n * g.ease); G.s = -G.s; G.k = 1; g.sfx(o.sfx || 'scrub', 0.5, 0.9 + G.v * 0.3); g.rumble(0.1, 20); o.onStroke?.(g, G.v, G.s); }
      G.k = Math.max(0, G.k - dt * 5);
      o.onFill?.(g, G.v, G.s * G.k, G);
      g.hud.track = { kind: 'bar', label: o.label || o.verb || 'Back and forth', v: G.v };
      if (o.art) g.hud.panel = { kind: 'reveal', art: o.art, v: Math.round(G.v * 40) / 40 };
      if (G.v >= 1) { G.hit(G.t < n * 0.45 ? 2 : 1, o.done || 'Done'); return G.result(); }
    },
    auto: (g, G) => ({ x: Math.floor(G.t * 6) % 2 ? 1 : -1 }),
    end(g) { o.onFill?.(g, 1, 0); if (o.say && g.ff) say(g, o.say, o.plan || {}); },
  });
}

// Hold to see something through. o: { sec, onFill(g, v, on), sfx, loop }
export function holdFor(g, o) {
  return game(g, {
    kind: o.kind || 'holdfor', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Hold' }, goal: o.goal, help: HELP.hold(o.how || (o.verb || 'go on').toLowerCase()),
    start(g, G) { G.v = 0; G.k = 0; if (o.say && !g.ff) say(g, o.say, o.plan || {}); },
    update(dt, inp, g, G) {
      const on = !!(inp.held || inp.press);
      if (on) { G.v = Math.min(1, G.v + (inp.held ? dt / (o.sec || 1.6) : 0.06) * g.ease); if (o.sfx && (G.k -= dt) <= 0) { G.k = o.every || 0.4; g.sfx(o.sfx, 0.5); } }
      else if (o.drain) G.v = Math.max(0, G.v - o.drain * dt);
      if (o.loop) g.loop(o.loop, on ? 0.5 : 0);
      o.onFill?.(g, G.v, on, G); o.each?.(dt, g, G);
      g.hud.track = { kind: 'bar', label: o.label || o.verb, v: G.v };
      if (G.v >= 1) { G.hit(1, o.done || 'Done'); return G.result(); }
    },
    auto: () => ({ held: true }),
    end(g) { o.onFill?.(g, 1, false); if (o.say && g.ff) say(g, o.say, o.plan || {}); },
  });
}

// The pencil hovers between two marks while both sides pull at it. Lean one way and hold there.
// o: { left, right, onMove(g, x), draw(ctx, w, h, x, prog), def }
export function tug(g, o) {
  return game(g, {
    kind: 'tug', mode: 'move', cam: o.cam, buttons: {}, goal: o.goal, help: HELP.lr('lean toward a mark, and hold it there'), points: 0,
    start(g, G) { Object.assign(G, { x: 0, v: 0, prog: 0, side: 0 }); },
    update(dt, inp, g, G) {
      const pull = (Math.sin(G.t * 1.7) * 0.8 + Math.sin(G.t * 0.6 + 1) * 0.6) * K.tugPullPerSec / g.ease;
      G.v = damp(G.v, (inp.x || 0) * K.tugPushPerSec * 1.6 + pull * 0.5, 8, dt);
      G.x = clamp(G.x + G.v * dt, -1, 1);
      const side = G.x > K.tugZone ? 1 : G.x < -K.tugZone ? -1 : 0;
      if (side && side === G.side) G.prog += dt / K.tugHoldSec; else { if (side) g.sfx('tick', 0.5); G.side = side; G.prog = 0; }
      if (Math.abs(G.v) > 0.4 && (G.snd = (G.snd || 0) - dt) < 0) { G.snd = 0.35; g.sfx('pen', 0.3); }
      o.onMove?.(g, G.x, G);
      const L = o.left, R = o.right;
      g.hud.track = { label: side < 0 ? L : side > 0 ? R : `${L}  ·  ${R}`, draw: (c, w, h, C) => {
        const z = (1 - K.tugZone) / 2 * w;
        rr(c, 0, h * 0.3, w, h * 0.4, C.dim);
        rr(c, 0, h * 0.2, z, h * 0.6, 'rgba(63,154,148,.6)'); rr(c, w - z, h * 0.2, z, h * 0.6, 'rgba(212,88,42,.6)');
        if (side < 0) rr(c, 0, h - 5, z * G.prog, 5, C.cream, 2); if (side > 0) rr(c, w - z, h - 5, z * G.prog, 5, C.cream, 2);
        c.font = `800 ${h * 0.42}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = C.cream;
        c.fillText(o.l || '', z / 2, h / 2); c.fillText(o.r || '', w - z / 2, h / 2);
        const px = (G.x / 2 + 0.5) * (w - 16) + 8; rr(c, px - 4, 2, 8, h - 4, C.mustard, 3);
      } };
      if (o.draw) g.hud.panel = { kind: 'reveal', art: o.draw, v: Math.round((G.x + 1) * 50) / 100 };
      if (G.prog >= 1) { g.sfx('pen', 0.8); return G.result({ side }); }
      if (G.t > (o.max || 25)) return G.result({ side: G.x > 0.2 ? 1 : -1 });
    },
    auto: g => ({ x: g.forced ? -(o.def || -1) : o.def || -1 }),
    skip: { side: o.def || -1 },
  });
}

// Pick things out one at a time as a marker sweeps past them. o: { items: [labels], onPick(g, i, q) }
export function gather(g, o) {
  const n = o.items.length;
  return game(g, {
    kind: o.kind || 'gather', mode: 'tap', cam: o.cam, buttons: { act: o.verb || 'Take' }, goal: o.goal, help: HELP.tap(o.how || 'take each one in turn'),
    start(g, G) { Object.assign(G, { i: 0, ph: 0, at: o.items.map((_, i) => 0.2 + 0.6 * ((i * 0.618 + 0.3) % 1)), half: clamp(K.coinGoodMs / 1000 * g.window / K.coinPeriodSec / 2, 0.07, 0.2), cool: 0.2 }); },
    update(dt, inp, g, G) {
      G.ph += dt / (K.coinPeriodSec * g.ease); G.cool -= dt;
      const u = G.ph % 2, pos = G.pos = u < 1 ? u : 2 - u, err = Math.abs(pos - G.at[G.i]);
      if (inp.press && G.cool <= 0) {
        G.cool = 0.15;
        if (err <= G.half) { const q = err < G.half * 0.4 ? 2 : 1; G.hit(q, o.items[G.i]); g.sfx(o.sfx || 'cash', 0.6, 1 + G.i * 0.06); go(g, o.onPick, G.i, q); G.i++; G.tries = 0; }
        else { G.miss(o.bad || 'Fumbled'); G.tries = (G.tries || 0) + 1; if (G.tries >= 3) { go(g, o.onPick, G.i, 0); G.i++; G.tries = 0; } }
      }
      if (G.i >= n) return G.result();
      const t = G.at[G.i];
      g.hud.track = { kind: 'zone', label: `${o.verb || 'Take'}: ${o.items[G.i]}`, pos, lo: t - G.half, hi: t + G.half, sweet: t, pips: [G.i, n] };
    },
    auto: (g, G) => ({ press: G.cool <= 0 && Math.abs((G.pos ?? 9) - G.at[G.i]) < G.half * 0.35 }),
    skip(g) { o.items.forEach((_, i) => go(g, o.onPick, i, 1)); },
  });
}

// A single deliberate press.
export const press = (g, label, o = {}) => g.press(label, { help: undefined, ...o });
export { lerp };

// Walk and talk along a path while the camera leads. Push forward (or hold) to keep pace; the talk sets the speed.
// o: { path: [[x, z], ...], with: [[id, dx, dz]], say, plan, cam, goal }
export function stroll(g, o) {
  const R = g.route(o.path), len = o.say ? lengthOf(g, o.say) : 6;
  const speed = clamp(R.len / Math.max(3, len * 0.95), 0.6, 1.7);
  const put = (a, d, dx = 0) => { const c = clamp(d, 0, R.len), q = R.at(c, -dx), e = d - c; a.b.x = q.x + Math.sin(q.ry) * e; a.b.z = q.z + Math.cos(q.ry) * e; a.b.ry = q.ry; a.b.y = g.w.height(q.x, q.z, a.b.y + 0.3); };
  const crew = [[g.me, 0, 0], ...(o.with || []).map(([id, dx, dz]) => [g.a(id), dx, dz])];
  const place = (d, v) => { for (const [a, dx, dz] of crew) { put(a, d + dz, dx); a.b.speed = v; a.faceTo = undefined; a.walker = null; } };
  return game(g, {
    kind: 'stroll', mode: 'move', cam: o.cam, buttons: { act: 'Walk' }, goal: o.goal || 'Keep walking', points: 40,
    help: help('Hold W or Space to keep walking', 'Push up or hold Walk', 'Push the stick up to keep walking'),
    start(g, G) { G.d = 0; G.v = 0; G.idle = 0; for (const [a] of crew) { a.anim = 'idle'; a.ride = null; } place(0, 0); under(g, G, o); },
    update(dt, inp, g, G) {
      const on = (inp.y || 0) > 0.3 || inp.held || (g.assist && G.t > 1);
      G.idle = on ? 0 : G.idle + dt;
      // nobody is left standing for long
      const want = G.d >= R.len ? 0 : on ? speed : G.idle > 4 ? speed * 0.6 : 0;
      G.v = damp(G.v, want, 5, dt); if (G.v < 0.05 && !want) G.v = 0;
      G.d = Math.min(R.len, G.d + G.v * dt); place(G.d, G.d >= R.len ? 0 : G.v);
      g.hud.prompt = G.idle > 1.5 && G.d < R.len ? 'Walk' : '';
      o.each?.(dt, g, G);
      if (G.d >= R.len - 0.01 && (!G.voice || over(G) || o.cutShort)) return G.result();
    },
    auto: () => ({ y: 1 }),
    skip: skipSay(o),
    end(g) { place(R.len, 0); },
  });
}

// Muffle a ringing phone. Hold while it rings; in the gaps you can let go and rest your grip.
// o: { n, onRing(g, i, held), onHold(g, held, ringing, G), say, plan }
export function smother(g, o = {}) {
  const n = o.n || K.smotherRings;
  return game(g, {
    kind: 'smother', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Muffle' }, goal: o.goal || 'Muffle the phone',
    help: HELP.hold('muffle each ring. Let go between rings'),
    start(g, G) {
      Object.assign(G, { i: -1, ph: -K.smotherLeadSec, grip: 1, cov: 0, ringing: false, spent: false });
      if (o.say && !g.ff) say(g, o.say, o.plan || {});
    },
    update(dt, inp, g, G) {
      const on = K.smotherOnSec, cyc = on + K.smotherOffSec;
      G.ph += dt;
      if (G.ph >= 0 && (G.i < 0 || G.ph >= cyc)) {
        if (G.i >= 0) G.ph -= cyc;
        G.i++; if (G.i >= n) return G.result();
        G.cov = 0; G.ringing = true; o.onRing?.(g, G.i, !!inp.held);
      }
      let held = !!inp.held && !G.spent;
      G.grip = clamp(G.grip + (held ? -(G.ringing ? 0.6 : 1.6) * K.smotherTirePerSec / g.ease : K.smotherRestPerSec) * dt, 0, 1);
      if (G.grip <= 0) { G.spent = true; held = false; g.sfx('groan', 0.3); }
      if (G.spent && G.grip > 0.5 && !inp.held) G.spent = false;
      if (G.ringing) {
        if (held) G.cov += dt;
        if ((G.buzz = (G.buzz || 0) - dt) <= 0) { G.buzz = 0.25; g.rumble(held ? 0.15 : 0.4, 120); }
        if (G.ph >= on) {
          G.ringing = false; const f = G.cov / on;
          if (f > K.smotherGood) G.hit(f > 0.85 ? 2 : 1, f > 0.85 ? 'Not a peep' : 'Muffled'); else G.miss('Everybody heard that');
          o.onEnd?.(g, G.i, f > K.smotherGood);
        }
      }
      o.onHold?.(g, held, G.ringing, G);
      const warn = !G.ringing && (G.i < 0 ? -G.ph : cyc - G.ph) < 0.6;
      g.hud.track = { label: G.spent ? 'Cramped. Let go' : G.ringing ? 'Muffle it!' : warn ? 'Here it comes…' : 'Rest your hands', pips: [Math.max(0, G.i + (G.ringing ? 0 : 1)), n], draw: (c, w, h, C) => {
        const span = 5, x0 = w * 0.2, px = w * 0.8 / span, now = G.i < 0 ? G.ph : G.i * cyc + G.ph;
        rr(c, 0, h * 0.15, w, h * 0.55, C.dim);
        for (let i = 0; i < n; i++) {
          const a = x0 + (i * cyc - now) * px, b = a + on * px; if (b < 0 || a > w) continue;
          const live = i === G.i && G.ringing, j = live && !held ? Math.sin(G.t * 60) * 2 : 0;
          rr(c, a, h * 0.15 + j, b - a, h * 0.55, live ? (held ? C.teal : C.rust) : i < G.i || (i === G.i && !G.ringing) ? 'rgba(246,232,200,.25)' : C.mustard);
        }
        rr(c, x0 - 3, 2, 6, h * 0.8, held ? C.cream : C.mustard, 3);
        rr(c, 0, h - 6, w * G.grip, 5, G.spent ? C.rust : C.avocado, 2);
      } };
    },
    auto: (g, G) => ({ held: G.ringing }),
    skip: skipSay(o),
    end(g) { o.onHold?.(g, false, false, null); },
  });
}

// Keep a straight face while someone watches you. Lean against the drift; each glance makes it harder.
// o: { say, plan, sec, onMove(g, x, inside), label }
export function poker(g, o) {
  return game(g, {
    kind: 'poker', mode: 'move', cam: o.cam, buttons: {}, goal: o.goal || 'Keep a straight face', help: HELP.lr('keep a straight face'),
    start(g, G) { Object.assign(G, { x: 0, v: 0, out: 0, warn: 0, half: clamp(K.pokerZone * g.window, 0.25, 0.7), kick: 0 }); under(g, G, o); },
    update(dt, inp, g, G) {
      const d = (Math.sin(G.t * 1.1 + 1) + Math.sin(G.t * 2.3) * 0.6 + Math.sin(G.t * 0.5 + 2) * 0.9) * K.pokerDriftPerSec / g.ease;
      G.v += (d * 1.8 + (inp.x || 0) * K.pokerPushPerSec * 2) * dt; G.v *= Math.exp(-1.8 * dt);
      G.x = clamp(G.x + G.v * dt, -1, 1); if (Math.abs(G.x) >= 1) G.v *= -0.3;
      const inside = Math.abs(G.x) < G.half;
      if (!inside) { G.out += dt; if ((G.warn -= dt) <= 0) { G.warn = 2; G.miss(o.slip || 'Twitchy'); } } else G.warn = Math.max(0, G.warn - dt);
      o.onMove?.(g, G.x, inside, G);
      g.hud.track = { kind: 'balance', label: o.label || 'Straight face', pos: G.x / 2 + 0.5, lo: 0.5 - G.half / 2, hi: 0.5 + G.half / 2, prog: G.t / G.len };
      if (over(G)) { G.hit(G.out < 0.8 ? 2 : 1, G.out < 0.8 ? o.good || 'Butter wouldn’t melt' : o.ok || 'Mostly convincing'); return G.result(); }
    },
    auto: (g, G) => ({ x: clamp(-G.x * 4 - G.v * 2, -1, 1) }),
    skip: skipSay(o),
    end(g) { o.onMove?.(g, 0, true, null); },
  });
}

// Swirl the ice in a glass while the talk goes on. Circle the stick, drag in circles, or keep pressing.
// o: { say, plan, onSwirl(g, angle, speed) }
export function swirl(g, o) {
  return game(g, {
    kind: 'swirl', mode: 'move', cam: o.cam, buttons: { act: o.verb || 'Swirl' }, goal: o.goal || 'Swirl your drink',
    help: help('Circle with WASD, drag in circles, or hold Space', 'Circle with your thumb, or hold Swirl', 'Circle the stick, or hold A'),
    start(g, G) { Object.assign(G, { a: 0, w: 0, last: null, on: 0, clink: 0 }); under(g, G, o); },
    update(dt, inp, g, G) {
      const x = inp.x || 0, y = inp.y || 0;
      if (Math.hypot(x, y) > 0.4) {
        const a = Math.atan2(y, x);
        if (G.last !== null) { let d = a - G.last; d = Math.atan2(Math.sin(d), Math.cos(d)); G.w += Math.min(Math.abs(d), 1.7) * K.swirlKick; }
        else G.w += K.swirlKick;
        G.last = a;
      } else G.last = null;
      if (inp.press) G.w += K.swirlKick * 1.5;
      if (inp.held) G.w = damp(G.w, Math.max(G.w, K.swirlCruise), 4, dt);
      G.w = Math.min(K.swirlMax, G.w * Math.exp(-K.swirlDragPerSec * dt));
      G.a += G.w * dt;
      if (G.w > K.swirlMin) G.on += dt;
      if ((G.clink += G.w * dt) > 5) { G.clink = 0; g.sfx('ice', 0.25, 0.9 + g.rand() * 0.3); }
      o.onSwirl?.(g, G.a, G.w);
      const f = G.w / K.swirlMax;
      g.hud.track = { label: o.label || 'Swirl the ice', draw: (c, w, h, C) => {
        rr(c, h + 8, h * 0.35, w - h - 8, h * 0.3, C.dim); rr(c, h + 8, h * 0.35, (w - h - 8) * f, h * 0.3, G.w > K.swirlMin ? C.teal : C.mustard);
        const mx = h + 8 + (w - h - 8) * K.swirlMin / K.swirlMax; rr(c, mx - 1, h * 0.2, 3, h * 0.6, C.cream, 1);
        ring(c, h / 2, h / 2, h * 0.4, C.cream, 2);
        for (let i = 0; i < 3; i++) { const a = -G.a + i * 2.1; dot(c, h / 2 + Math.cos(a) * h * 0.22, h / 2 + Math.sin(a) * h * 0.22, h * 0.1, '#dfe8ea'); }
      } };
      if (over(G)) { const q = G.on / Math.max(1, G.t); G.hit(q > 0.6 ? 2 : 1, q > 0.6 ? o.good || 'Well stirred' : o.ok || 'Stirred, somewhat'); return G.result(); }
    },
    auto: () => ({ held: true }),
    skip: skipSay(o),
    end(g) { o.onSwirl?.(g, 0, 0); },
  });
}

// Breathe slowly with someone. Hold as the breath comes in, let go as it goes out. No penalty for missing.
// o: { say, plan, onBreath(g, v, good) }
export function breathe(g, o) {
  return game(g, {
    kind: 'breathe', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Breathe in' }, goal: o.goal || 'Take it easy',
    help: help('Hold Space to breathe in, let go to breathe out', 'Hold to breathe in, let go to breathe out', 'Hold A to breathe in, let go to breathe out'),
    start(g, G) { Object.assign(G, { v: 0, good: 0, n: -1, cyc: 0 }); under(g, G, o); },
    update(dt, inp, g, G) {
      const P = K.breathSec, n = Math.floor(G.t / P), u = (G.t % P) / P, inhale = u < 0.45;
      const want = inhale ? 0.5 - 0.5 * Math.cos(u / 0.45 * Math.PI) : 0.5 + 0.5 * Math.cos((u - 0.45) / 0.55 * Math.PI);
      if (n !== G.n) { if (G.n >= 0 && G.cyc / P > 0.6) { G.hits++; g.award(K.breathPoints); g.chill(0.05); g.sfx('chime', 0.12, 0.7); } G.n = n; G.cyc = 0; }
      const ok = !!inp.held === inhale; if (ok) { G.good += dt; G.cyc += dt; }
      G.v = clamp(G.v + (inp.held ? dt / (P * 0.45) : -dt / (P * 0.55)), 0, 1);
      o.onBreath?.(g, G.v, ok);
      g.hud.track = { label: inhale ? 'Breathe in' : 'Let it out', draw: (c, w, h, C) => {
        const m = w / 2, half = w * 0.45;
        rr(c, m - half, h * 0.4, half * 2, h * 0.2, C.dim);
        rr(c, m - half * G.v, h * 0.3, half * 2 * G.v, h * 0.4, ok ? C.mustard : C.teal);
        for (const s of [-1, 1]) rr(c, m + s * half * want - 2, h * 0.1, 4, h * 0.8, C.cream, 2);
      } };
      if (over(G)) { G.hit(G.good / Math.max(1, G.t) > 0.6 ? 2 : 1, o.good || 'Easy does it'); return G.result(); }
    },
    auto: (g, G) => ({ held: (G.t % K.breathSec) / K.breathSec < 0.45 }),
    skip: skipSay(o),
    end(g) { o.onBreath?.(g, 0, true); },
  });
}
