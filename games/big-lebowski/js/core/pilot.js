// Plays any scene by itself, for tests, previews and the trailer.
import { dist2 } from './world.js';

// pace: seconds to linger on each line before pressing on (Infinity to hear it out).
export function pilot(g, { pace = 0.3, wander = false, pick, lapse = false } = {}) {
  if (g.mode !== 'play') return {};
  if (g.ask) return g.ask.t > 0.4 ? { pick: pick ? pick(g) : g.ask.best } : {};
  if (g.cueS && lapse) return {};
  if (g.cueS) return g.cueS.t >= g.cueS.at - 0.01 ? { press: true } : {};
  if (g.dlg) return g.dlg.t > pace || g.dlg.waiting ? { press: true } : {};
  if (g.card_ || g.doc_) return { press: Math.floor(g.time * 4) % 2 === 0 && (pace < 5 || !g.speaking) };
  if (g.game) return g.game.auto?.(g) || {};
  if (g.free) {
    const b = g.me.b, list = g.items.filter(i => wander || !i.opt);
    const it = (list.length ? list : g.items).slice().sort((p, q) => dist2(p.p, b) - dist2(q.p, b))[0];
    if (!it) return {};
    if (g.focus === it || (g.focus && !g.focus.opt && !it.goal)) return { press: true };
    if (!g.way || g.wayFor !== it || g.time - g.wayT > 2) { g.way = g.w.path(b, g.w.free(it.p)); g.wayFor = it; g.wayT = g.time; }
    while (g.way.length > 1 && dist2(b, g.way[0]) < 0.35) g.way.shift();
    const q = g.way[0] || it.p, d = dist2(b, q);
    g.stuckT = b.speed < 0.2 ? (g.stuckT || 0) + g.dt : 0;
    if (g.stuckT > 2.5 || (d < 0.2 && g.way.length <= 1 && !it.goal && !g.focus)) { // out of reach: step closer
      g.stuckT = 0; g.stuckN = (g.stuckN || 0) + 1; b.place(g.w.free({ ...it.p, x: it.p.x + 0.6 }, 0.3)); g.way = null; return {};
    }
    if (d < 1e-3) return {};
    const mx = (q.x - b.x) / d, mz = (q.z - b.z) / d, c = Math.cos(g.camYaw), s = Math.sin(g.camYaw);
    return { x: -c * mx + s * mz, y: s * mx + c * mz, run: !g.w.indoor };
  }
  return {};
}

// Runs a scene headless to its end. Returns the director.
export function playOut(g, { limit = 1500, dt = 1 / 30, each, ...o } = {}) {
  g.start();
  let n = 0; const max = limit / dt;
  while (g.mode === 'play' && n++ < max) { g.update(dt, pilot(g, o)); each?.(g); }
  return g;
}
