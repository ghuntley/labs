// More custom mechanics, used by the later crown chapters. Same contract as games.js.
import { TUNE, ease, pace } from './tune.js';
import { activity, hit, held, tapper } from './games.js';
import { GOLD, GREEN, RED, reticle, ringAt } from './draw.js';
import { clamp } from '../../../core/math.js';
import { project } from '../../../core/layout.js';
import { keepInView } from './portrait.js';

// ---------------------------------------------------------------- act while nobody looks, freeze when they do
// {n, label, go, stop, warn, onStep(g,v), onPhase(g,'safe'|'warn'|'watch'), onCaught(g,n)}
export function freezeTag(g, o = {}) {
  const k = (TUNE.freezeStepFrac * 10) / (o.n || 16) * (g.quick ? 4 : 1), B = { label: o.label || 'Mischief', v: 0, color: GREEN };
  const phase = (s, p) => {
    s.phase = p; s.pt = 0;
    s.len = p === 'safe' ? g.rand.range(...TUNE.freezeSafeSec) : p === 'warn' ? TUNE.freezeWarnSec * ease(g) : TUNE.freezeWatchSec;
    s.say = p === 'safe' ? `${o.go || 'Go!'} {attack}` : p === 'warn' ? o.warn || 'Careful...' : o.stop || 'Freeze!';
    B.color = p === 'safe' ? GREEN : p === 'warn' ? GOLD : RED;
    g.sfx(p === 'safe' ? 'go' : p === 'warn' ? 'prompt' : 'sting', { vol: 0.5 }); o.onPhase?.(g, p);
  };
  return activity(g, 'freeze', { hint: 'Tap {attack} while nobody is looking. Stop when they turn around', ...o }, {
    touch: ['attack'], tap: true, labels: { attack: o.button || 'Go' }, state: { v: 0, phase: 'safe', pt: 0, len: 2, caught: 0, gauges: [B] },
    init: s => phase(s, 'safe'),
    update(s, dt, g, i) {
      s.pt += dt; if (s.pt > s.len) phase(s, s.phase === 'safe' ? 'warn' : s.phase === 'warn' ? 'watch' : 'safe');
      let tap = hit(i) ? 1 : 0; if (g.opts.autoMash && held(i)) tap = dt * 7;
      if (tap) {
        if (s.phase !== 'watch') { s.v += k * tap; if (tap === 1 || (s.acc = (s.acc || 0) + tap) > 1) { s.acc = 0; g.sfx(o.sfx || 'tick', { vol: 0.5, rate: 0.9 + s.v * 0.6 }); o.onStep?.(g, s.v); } }
        else if (s.pt > TUNE.freezeGraceSec * ease(g) && !s.hitNow) { s.hitNow = true; s.caught++; s.v = Math.max(0, s.v - TUNE.freezePenaltyFrac / (1 + s.caught * 0.5)); g.sfx('prompt_miss'); g.shake(0.25); o.onCaught?.(g, s.caught); }
      }
      if (s.phase !== 'watch') s.hitNow = false;
      B.v = s.v;
      if (s.v >= 1 || s.t > (o.limit || 45)) return { score: clamp(1 - s.caught * 0.2, 0.4, 1), caught: s.caught };
    },
    bot(s, i, g, t) { if (s.phase === 'safe' && s.pt > 0.2) tapper(8)(s, i, g, t); },
  });
}

// ---------------------------------------------------------------- alternate left and right to keep up speed
// {dur, label, onStep(g,side), onSpeed(g,v,dt)}
export function stride(g, o = {}) {
  const D = g.dur(o.dur || 8, 1.5), B = { label: o.label || 'Speed', v: 0, color: GOLD }, P = { label: o.goal || 'Distance', v: 0, color: GREEN };
  return activity(g, 'stride', { hint: 'Alternate left and right with {move} to keep running', ...o }, {
    touch: ['attack'], tap: true, labels: { attack: o.button || 'Step' }, state: { v: 0, d: 0, side: 0, gauges: [P, B] },
    update(s, dt, g, i) {
      let sd = i.mx > 0.5 ? 1 : i.mx < -0.5 ? -1 : 0; if (hit(i)) sd = -(s.side || 1);
      if (sd && sd !== s.side) { s.side = sd; s.v = Math.min(1, s.v + TUNE.strideKick * ease(g)); g.sfx(o.sfx || 'step', { vol: 0.5, rate: sd > 0 ? 1.1 : 0.95 }); o.onStep?.(g, sd); }
      if (g.opts.autoMash && held(i)) s.v = Math.min(1, s.v + dt * 1.2);
      s.v = Math.max(0, s.v - TUNE.strideDecayPerSec * pace(g) * dt);
      if (s.v > TUNE.strideNeed) s.d += dt * (0.6 + s.v * 0.6) / D; else s.d += dt * 0.15 / D;
      B.v = s.v; P.v = s.d; o.onSpeed?.(g, s.v, dt);
      if (s.d >= 1 || s.t > D * 4 + 10) return { score: clamp(1.5 - s.t / (D * 2.5), 0.4, 1) };
    },
    bot(s, i) { i.mx = Math.floor(s.t * 7) % 2 ? 1 : -1; },
  });
}

// ---------------------------------------------------------------- bop things as they pop up
// {spots:[pos], n, need, make(g,i,pos,bad)->thing, onHit(g,th,i), onMiss, bad (every nth), up}
export function whack(g, o) {
  const n = g.quick ? 4 : o.n || 12, need = Math.min(n, o.need || n), up = (o.up || TUNE.whackUpSec) * ease(g), every = (o.every || TUNE.whackEverySec) / pace(g);
  const VW = 1280, VH = 1280 / (g.aspect || 16 / 9), R = (o.radius || 0.11) * ease(g);
  const spots = o.spots.map(p => [...g.where(p).pos]);
  const mid = m => (m.th.uid ? m.th.chest : [m.th.pos[0], m.th.pos[1] + (o.lift ?? 0.5), m.th.pos[2]]);
  const scr = m => { const [x, y, z] = project(g, mid(m), VW, VH); return [x / VW, y / VH]; };
  const kill = m => { m.done = true; if (!m.keep) m.th.remove(); };
  keepInView(g, spots.map(p => [p[0], p[1] + (o.lift ?? 0.5), p[2]]), { pad: 0.6 });
  return activity(g, 'whack', { hint: 'Aim and press {attack} to bop them as they pop up', ...o }, {
    touch: ['attack'], pointer: true, tap: true, labels: { attack: o.button || 'Bop' },
    state: { cx: 0.5, cy: 0.5, made: 0, all: 0, got: 0, miss: 0, oops: 0, next: 0.5, list: [], paint(c, w, h, s) { for (const m of s.list) if (!m.done) ringAt(c, g, w, h, mid(m), Math.max(18, R * h * 0.7), m.bad ? RED : m === s.lock ? GREEN : GOLD, 4); reticle(c, s.cx * w, s.cy * h, s.lock ? GREEN : '#fff'); } },
    update(s, dt, g, i) {
      s.cx = i.ax * 0.5 + 0.5; s.cy = 0.5 - i.ay * 0.5;
      const live = s.made - s.got - s.miss;
      if (s.got + live < need && s.made < n * 2 && (s.next -= dt) <= 0) {
        s.next = every; const free = spots.map((_, k) => k).filter(k => !s.list.some(m => m.k === k) && k !== s.last);
        if (free.length) { const k = s.last = g.rand.pick(free), j = s.all++, bad = !!o.bad && j % o.bad === o.bad - 1; s.list.push({ k, i: j, bad, t: 0, th: o.make(g, j, spots[k], bad) }); if (!bad) s.made++; g.sfx(o.popSfx || 'pop', { vol: 0.4 }); }
      }
      let best = null, bd = 1e9;
      for (const m of s.list) {
        m.t += dt; o.onMove?.(g, m, m.t / up);
        if (m.t > up) { if (!m.bad) { s.miss++; o.onMiss?.(g, m.th, m); } kill(m); continue; }
        const [x, y] = scr(m), d = Math.hypot((x - s.cx) * VW / VH, y - s.cy); if (d < bd) { bd = d; best = m; }
      }
      s.lock = best && bd < R * (i.device === 'touch' || i.assist ? 1.5 : 1.1) ? best : null;
      if (hit(i)) {
        const m = s.lock;
        if (m) { const p = mid(m); if (m.bad) { s.oops++; g.sfx('prompt_miss'); g.shake(0.2); o.onBad?.(g, m.th, m); } else { s.got++; g.sfx(o.sfx || 'bonk', { rate: 1 + (s.got % 6) * 0.06 }); g.fx(o.fx || 'hit', { pos: p, scale: o.fxScale || 1 }); g.score(15, 'whack'); o.onHit?.(g, m.th, s.got - 1, m); } kill(m); }
        else g.sfx('whoosh', { vol: 0.3 });
      }
      s.list = s.list.filter(m => !m.done);
      g.counter(o.count || 'Bopped', s.got, need);
      if (s.got >= need || (s.made >= n * 2 && !s.list.length)) return { score: clamp(s.got / need - s.miss * 0.05 - s.oops * 0.1, 0.3, 1) };
    },
    bot(s, i) { const m = s.list.find(m => !m.bad && m.t > 0.35); if (!m) return; const [x, y] = scr(m); i.ax = x * 2 - 1; i.ay = 1 - y * 2; i.tap('attack'); },
    end(s) { s.list.forEach(kill); },
  });
}
