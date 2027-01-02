// Small custom games used across the late chapters.
import { K } from './tuning.js';
import { game, help, HELP, clamp, damp, lerp, bar, dot, run, grade, PI } from './lib.js';

// Stir in circles: roll the stick, circle the pointer, alternate left and right, or tap.
export function stir(g, o = {}) {
  const need = o.turns || K.stirTurns;
  return game(g, {
    kind: 'stir', mode: 'move', buttons: { act: o.verb || 'Stir' }, goal: o.goal, cam: o.cam,
    help: help('A / D in turn, Space, or drag the mouse in circles', 'Circle with your thumb, or tap Stir', 'Roll the stick in circles'),
    start(g, G) { Object.assign(G, { a: 0, done: 0, last: null, side: 0, spin: 0, clink: 0 }); },
    update(dt, inp, g, G) {
      let add = 0; const m = Math.hypot(inp.x || 0, inp.y || 0);
      if (m > 0.5) {
        const a = Math.atan2(inp.y, inp.x);
        if (G.last !== null) { let d = a - G.last; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.5) add += Math.abs(d) / (2 * PI); }
        G.last = a;
        const s = Math.abs(inp.x) > 0.5 ? Math.sign(inp.x) : 0;
        if (s && s !== G.side) { if (G.side && !inp.thumb) add += 0.25; G.side = s; }
        if (!inp.thumb) add += dt * K.stirTurnPerSecKeys * 0.5;
      } else G.last = null;
      if (inp.press) add += K.stirTurnPerPress;
      add *= g.ease; G.done += add / need; G.spin = damp(G.spin, Math.min(14, add / dt * 2 * PI), 8, dt); G.a += (G.spin + 1.5) * dt;
      if ((G.clink -= add) < 0) { G.clink = 0.5; g.sfx('clink', 0.25, 1.3 + g.rand() * 0.3); }
      o.onStir?.(g, G.a, G.spin, Math.min(1, G.done));
      g.hud.track = { label: o.label || 'Stir', draw(c, w, h, C) {
        const x = w / 2, y = h / 2, r = h * 0.36; c.lineWidth = 5; c.strokeStyle = C.dim; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
        c.strokeStyle = C.mustard; c.beginPath(); c.arc(x, y, r, -PI / 2, -PI / 2 + 2 * PI * Math.min(1, G.done)); c.stroke();
        dot(c, x + Math.cos(G.a) * r * 0.55, y + Math.sin(G.a) * r * 0.55, 4, C.cream);
      } };
      if (G.done >= 1) { G.hit(G.t < 8 ? 2 : 1, o.done || 'Well stirred'); return G.result(); }
    },
    auto: (g, G) => ({ x: Math.cos(G.t * 12), y: Math.sin(G.t * 12), thumb: true }),
  });
}

// Keep someone's temper down while they talk. Each surge is telegraphed; answer it in time.
// o: { say, cues, verb, label, every, onSurge(g, i), onCalm(g, i), onBoil(g), onLevel(g, v) }
export function soothe(g, o = {}) {
  return game(g, {
    kind: o.kind || 'soothe', mode: 'tap', buttons: { act: o.verb || 'Calm' }, goal: o.goal, cam: o.cam, help: HELP.tap((o.verb || 'calm them').toLowerCase() + ' when the temper flares'),
    skip(g) { if (o.say) run(g, o.speak || (g => g.say(o.say))); },
    start(g, G) {
      G.v = 0.3; G.next = 1.2; G.surge = null; G.i = 0; G.cool = 0; G.win = K.shushSec * 1.3 * g.window;
      G.talk = o.say ? (o.speak ? o.speak(g) : g.say(o.say, { now: true })) : null; G.len = o.sec || 10;
    },
    update(dt, inp, g, G) {
      G.cool -= dt; G.v = clamp(G.v + K.shushHeatPerSec * 0.35 * dt, 0, 1);
      if (!G.surge && (G.next -= dt) <= 0) { G.surge = { t: 0 }; g.sfx('warn', 0.4); run(g, o.onSurge, G.i); }
      if (G.surge) {
        G.surge.t += dt; G.v = Math.min(1, G.v + K.shushJabHeat / G.win * dt);
        if (inp.press && G.cool <= 0) {
          const u = G.surge.t / G.win; G.hit(u < 0.55 ? 2 : 1, o.good || 'Easy now'); G.v = Math.max(0, G.v - K.shushCoolPerPress * 1.4);
          run(g, o.onCalm, G.i); G.surge = null; G.i++; G.next = (o.every || 2.2) * (0.8 + g.rand() * 0.5); G.cool = 0.3;
        } else if (G.surge.t > G.win) { G.miss(o.bad || 'Too loud'); G.v = Math.min(1, G.v + 0.2); run(g, o.onBoil, G.i); G.surge = null; G.i++; G.next = (o.every || 2.2); }
      } else if (inp.press && G.cool <= 0) { G.cool = 0.4; G.v = Math.max(0, G.v - 0.03); g.sfx('tick', 0.3); run(g, o.onIdle); }
      o.onLevel?.(g, G.v, dt);
      const s = G.surge ? G.surge.t / G.win : -1;
      g.hud.track = { label: s >= 0 ? (o.now || 'Now!') : (o.label || 'Temper'), draw(c, w, h, C) {
        bar(c, 0, h * 0.3, w, h * 0.4, C.dim); bar(c, 0, h * 0.3, w * G.v, h * 0.4, G.v > 0.66 ? C.rust : G.v > 0.4 ? C.mustard : C.teal);
        if (s >= 0) { const x = w / 2, r = h * (0.48 - 0.3 * s); c.strokeStyle = C.cream; c.lineWidth = 4; c.beginPath(); c.arc(x, h / 2, r, 0, 7); c.stroke(); dot(c, x, h / 2, h * 0.16, C.rust); }
      } };
      if (G.talk ? G.talk.done : G.t > G.len) { if (!G.hits && !G.misses) G.hit(1); return G.result(); }
    },
    auto: (g, G) => ({ press: !!G.surge && G.surge.t > 0.3 }),
  });
}

// Things lunge from the left, the right or ahead. Answer toward them before they land.
// o: { n, dirs, warn, onWarn(g, dir, i), onWind(g, dir, u, i), onBlock(g, dir, i, q), onStruck(g, dir, i), verb }
export function fend(g, o = {}) {
  const n = o.n || K.ferretLunges, dirs = o.dirs || ['left', 'right', 'up'];
  return game(g, {
    kind: o.kind || 'fend', mode: 'move', buttons: { act: o.verb || 'Swat' }, goal: o.goal, cam: o.cam,
    help: help(`Arrow keys or WASD toward the ${o.what || 'threat'}`, `Swipe toward the ${o.what || 'threat'}`, `Flick the stick toward the ${o.what || 'threat'}`),
    start(g, G) { G.i = 0; G.gap = 0.8; G.th = null; G.prev = ''; G.cool = 0; G.buf = null; G.bufT = 0; },
    update(dt, inp, g, G) {
      G.cool -= dt; G.bufT -= dt;
      let d = dirs.includes(inp.dir) ? inp.dir : null;
      if (!d && inp.press) d = 'any';
      if (d && G.cool <= 0) { G.buf = d; G.bufT = K.bufferMs / 1000; run(g, o.onSwing, d); G.cool = K.ferretSplashCoolSec; }
      if (!G.th) {
        if (G.i >= n) { if ((G.gap -= dt) <= 0) return G.result(); }
        else if ((G.gap -= dt) <= 0) {
          let dir = dirs[Math.floor(g.rand() * dirs.length)]; if (dir === G.prev) dir = dirs[(dirs.indexOf(dir) + 1) % dirs.length];
          G.prev = dir; G.th = { dir, t: 0, win: lerp(o.warn || K.ferretWarnSec, (o.warn || K.ferretWarnSec) * 0.72, G.i / n) * 1.25 * g.window };
          g.sfx(o.warnSfx || 'warn', 0.5); run(g, o.onWarn, dir, G.i);
        }
      } else {
        const T = G.th; T.t += dt; const u = T.t / T.win; o.onWind?.(g, T.dir, Math.min(1, u), G.i);
        const ok = G.bufT > 0 && (G.buf === T.dir || (G.buf === 'any' && (inp.thumb || g.assist || o.any)));
        if (ok || (G.bufT > 0 && G.buf === 'any')) {
          const q = ok ? (u > 0.35 ? 2 : 1) : 1; G.bufT = 0;
          if (ok || u > 0.5) { G.hit(q, q === 2 ? o.great || 'Blocked!' : o.good || 'Blocked'); run(g, o.onBlock, T.dir, G.i, q); G.th = null; }
        } else if (u >= 1) { G.miss(o.bad || 'Got you'); g.shake(0.35); run(g, o.onStruck, T.dir, G.i); G.th = null; }
        if (!G.th) { G.i++; G.gap = (o.gap || K.ferretGapSec) * (0.7 + g.rand() * 0.6) + (G.misses && u >= 1 ? 0.4 : 0); }
      }
      o.each?.(dt, g, G);
      const T = G.th;
      g.hud.track = { label: o.label || '', pips: [G.i, n], draw(c, w, h, C) {
        const A = { left: '◀', right: '▶', up: '▲', down: '▼' }, cw = w / dirs.length;
        c.font = `800 ${h * 0.55}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        const order = ['left', 'up', 'down', 'right'].filter(k => dirs.includes(k));
        order.forEach((k, i) => {
          const on = T && T.dir === k, x = i * cw; bar(c, x + 4, 2, cw - 8, h - 4, on ? C.rust : C.dim, 8);
          if (on) bar(c, x + 4, h - 8, (cw - 8) * (1 - T.t / T.win), 6, C.cream, 3);
          c.fillStyle = on ? '#fff' : 'rgba(246,232,200,.4)'; c.fillText(A[k], x + cw / 2, h / 2);
        });
      } };
    },
    auto: (g, G) => (G.th && G.th.t / G.th.win > 0.5 ? { dir: G.th.dir } : {}),
  });
}

// Hold to wind up, let go in the sweet band. A heavy, repeatable blow.
// o: { n, verb, wind, onWind(g, v), onBlow(g, i, q, power), onReady(g, i), recover }
export function heave(g, o = {}) {
  const n = o.n || 5;
  return game(g, {
    kind: o.kind || 'heave', mode: 'hold', buttons: { act: o.verb || 'Swing' }, goal: o.goal, cam: o.cam, help: help(`Hold Space to wind up, release to ${(o.verb || 'swing').toLowerCase()}`, `Hold ${o.verb || 'Swing'}, release in the bright band`, `Hold A, release to ${(o.verb || 'swing').toLowerCase()}`),
    start(g, G) { G.i = 0; G.v = 0; G.on = false; G.rec = 0.2; G.queued = false; const w = (g.window - 1) * 0.1; G.lo = K.smashSweetLo - w; G.hi = Math.min(1, K.smashSweetHi + w); run(g, o.onReady, 0); },
    update(dt, inp, g, G) {
      o.each?.(dt, g, G);
      if (inp.press) G.queued = K.bufferMs / 1000 + 0.1;
      if (G.rec > 0) {
        G.rec -= dt; G.queued = Math.max(0, (G.queued || 0) - dt); G.v = Math.max(0, G.v - dt * 5);
        if (G.rec <= 0) { if (G.i >= n) return G.result(); run(g, o.onReady, G.i); }
      } else if (!G.on) {
        if (inp.held || inp.press || G.queued > 0) { G.on = true; G.v = 0; G.queued = 0; G.over = 0; g.sfx('whoosh', 0.25, 0.7); run(g, o.onStart, G.i); }
      } else {
        G.v = Math.min(1, G.v + dt / ((o.wind || K.smashWindSec) * g.ease)); if (G.v >= 1) G.over += dt;
        o.onWind?.(g, G.v, G.i);
        if ((!inp.held && G.v > 0.12) || G.over > 0.6) {
          const q = G.v >= G.lo && G.v <= G.hi ? 2 : G.v > G.lo * 0.55 ? 1 : 0;
          if (q) G.hit(q, q === 2 ? o.great || 'Wham!' : o.good || 'Solid'); else { G.misses++; g.judge(0, o.weak || 'Glancing'); }
          run(g, o.onBlow, G.i, q, G.v); G.on = false; G.i++; G.rec = o.recover || K.smashRecoverSec;
        }
      }
      g.hud.track = { kind: 'fill', label: o.label || o.verb || 'Swing', v: G.v, lo: G.lo, hi: G.hi, pips: [G.i, n] };
    },
    auto: (g, G) => ({ held: G.rec <= 0 && G.v < (G.lo + G.hi) / 2 }),
  });
}

// Hold steady against a pull that grows. Used for wooziness, swerving and holding someone back.
export function steady(g, o = {}) {
  const sec = o.sec || 6;
  return game(g, {
    kind: o.kind || 'steady', mode: 'move', buttons: {}, goal: o.goal, cam: o.cam, help: HELP.lr(o.verb || 'hold steady'),
    start(g, G) { Object.assign(G, { x: 0, v: 0, out: 0, warn: 0, half: clamp((o.zone || 0.4) * g.window, 0.25, 0.7), ph: g.rand() * 6, kick: 1.5 }); },
    update(dt, inp, g, G) {
      const k = (o.pull || 1.2) / g.ease * (0.6 + 0.6 * G.t / sec), t = G.t + G.ph;
      G.v += (Math.sin(t * 1.1) + 0.7 * Math.sin(t * 2.3 + 1) + 0.5 * Math.sin(t * 0.6)) * k * 1.5 * dt;
      if ((G.kick -= dt) <= 0) { G.kick = 1.4 + g.rand() * 1.2; G.v += (g.rand() < 0.5 ? -1 : 1) * k * 0.7; run(g, o.onKick); }
      G.v += (inp.x || 0) * (o.push || K.swervePushPerSec) * 1.6 * dt; G.v *= Math.exp(-2 * dt);
      G.x = clamp(G.x + G.v * dt, -1, 1); if (Math.abs(G.x) >= 1) G.v *= -0.4;
      const inside = Math.abs(G.x) < G.half;
      if (!inside) { G.out += dt; if ((G.warn -= dt) <= 0) { G.warn = 1.6; G.miss(o.slip || 'Whoa'); run(g, o.onSlip); } }
      o.onMove?.(g, G.x, inside, dt, G);
      g.hud.track = { kind: 'balance', label: o.label || 'Hold steady', pos: G.x / 2 + 0.5, lo: 0.5 - G.half / 2, hi: 0.5 + G.half / 2, prog: G.t / sec };
      if (G.t >= sec && !(o.hold && o.hold(g) && G.t < sec + 12)) { G.hit(G.out < 1 ? 2 : 1, o.done || 'Held it'); return G.result({ out: G.out }); }
    },
    auto: (g, G) => ({ x: clamp(-G.x * 4 - G.v * 2, -1, 1) }),
  });
}

// Strike on a steady pulse. Each good strike drives the work on; sloppy ones still count for less.
export function pound(g, o = {}) {
  const n = o.n || 10, per = o.period || K.hammerSweetSec;
  return game(g, {
    kind: o.kind || 'pound', mode: 'tap', buttons: { act: o.verb || 'Hit' }, goal: o.goal, cam: o.cam, help: HELP.tap(`${(o.verb || 'hit').toLowerCase()} in rhythm`),
    start(g, G) { G.p = 0; G.cool = 0; G.ph = 0; G.n = 0; G.flash = 0; },
    update(dt, inp, g, G) {
      G.ph += dt / per; G.cool -= dt; G.flash = Math.max(0, G.flash - dt * 4);
      if (inp.press) G.buf = K.bufferMs / 1000; else G.buf = (G.buf || 0) - dt;
      if (G.buf > 0 && G.cool <= 0) {
        G.buf = 0; G.cool = K.hammerCoolSec; const err = (G.ph - Math.round(G.ph)) * per, q = grade(err, 90, K.hammerWindowMs, g.window);
        G.n++; G.p += q === 2 ? 1.5 : q ? 1 : 0.6; G.flash = 1;
        if (q === 2) { G.perfect++; G.hits++; g.award(20); } else if (q) { G.hits++; g.award(10); } else G.misses++;
        run(g, o.onStrike, Math.min(1, G.p / n), q, G.n);
        if (q === 2 && G.n % 3 === 0) g.emit('judge', { q: 2, label: o.great || 'Right on' });
      }
      o.each?.(dt, g, G);
      const f = G.ph % 1, pulse = 1 - Math.min(f, 1 - f) * 2;
      g.hud.track = { label: o.label || o.verb, draw(c, w, h, C) {
        bar(c, 60, h * 0.35, w - 70, h * 0.3, C.dim); bar(c, 60, h * 0.35, (w - 70) * Math.min(1, G.p / n), h * 0.3, C.mustard);
        dot(c, 26, h / 2, h * (0.18 + 0.26 * pulse ** 3), G.flash > 0.3 ? C.cream : C.teal);
      } };
      if (G.p >= n) { const r = G.hits / Math.max(1, G.n); g.judge(r > 0.7 ? 2 : 1, o.done || 'Done'); return G.result(); }
    },
    auto: (g, G) => ({ press: G.cool <= 0 && Math.abs(G.ph - Math.round(G.ph)) < 0.04 && G.ph > 0.5 }),
  });
}
