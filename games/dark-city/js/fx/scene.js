// What the effects learn from the set and the game around them, and what they add unasked.
import { groundOf } from './will.js';

// Kinds of beat found anywhere in a scene's script.
export function beatsIn(o, out = new Set(), d = 0) {
  if (!o || typeof o !== 'object' || d > 30) return out;
  if (Array.isArray(o)) { for (const x of o) beatsIn(x, out, d + 1); return out; }
  if (typeof o.k === 'string') out.add(o.k);
  for (const k in o) if (k !== 'set' && typeof o[k] === 'object') beatsIn(o[k], out, d + 1);
  return out;
}

export class Scene {
  constructor(fx) { this.fx = fx; this.parts = []; this.info = null; this.ctx = null; this.loaders = []; this.makers = []; }

  async load(info) {
    this.info = info || {};
    this.info.beats = beatsIn(info?.game?.scene?.beats);
    await Promise.all(this.loaders.map(f => Promise.resolve().then(() => f(this.info)).catch(e => console.warn('fx: load', e?.message || e))));
  }

  attach(ctx) {
    this.clear();
    const fx = this.fx, g = ctx?.game;
    if (!g) return;
    this.ctx = fx.ctx = ctx;
    fx.W.ground = groundOf(g.setId, ctx.kit?.surface);
    for (const make of this.makers) {
      try { const p = make(fx, ctx); if (p) this.parts.push(p); } catch (e) { console.warn('fx: attach', e?.message || e); }
    }
  }

  // The person standing at p, if any.
  actorAt(p, r = 0.6) {
    const g = this.ctx?.game; if (!g?.actors) return null;
    for (const a of g.actors.values()) {
      if (!a.show) continue;
      if (Math.abs(a.p[0] - p[0]) < r && Math.abs(a.p[2] - p[2]) < r && p[1] > a.p[1] - 0.2 && p[1] < a.p[1] + a.h + 0.4) return a;
    }
    return null;
  }
  figOf(a) { return a ? this.ctx?.stage?.figs?.get(a.id)?.fig || null : null; }

  // True when a set piece answers this effect in its own way.
  take(what, e) { for (const p of this.parts) if (p.take?.(what, e)) return true; return false; }

  update(dt) {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      try { p.update?.(dt); } catch (e) { console.warn('fx: scene', e?.stack || e); this.parts.splice(i--, 1); try { p.dispose?.(); } catch { /* gone */ } }
    }
  }
  clear() {
    for (const p of this.parts) try { p.dispose?.(); } catch (e) { console.warn('fx: scene', e?.message || e); }
    this.parts.length = 0; this.ctx = null; this.fx.ctx = null;
  }
}
