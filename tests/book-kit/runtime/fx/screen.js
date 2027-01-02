// Screen-level effects. State is computed here and handed to the engine's post chain, a host hook,
// or the backend's own overlay.
import { TUNE } from './tuning.js';
import { rgb, vec, sat, sstep } from './util.js';

const FLASHY = new Set(['exposure', 'flash']);
const MOVING = new Set(['shockwave', 'heat', 'glitch']);
const CHANNELS = ['exposure', 'flash', 'frost', 'water', 'heat', 'glitch', 'desaturate', 'vignette'];
const DEFAULT_DUR = { exposure: 0.5, flash: 0.35, frost: 3, water: 3, heat: 2, glitch: 0.5, desaturate: 1.5, vignette: 1.5, shockwave: 0.7, shake: 0.5 };

export class Screen {
  constructor(fx) { this.fx = fx; this.items = []; this.held = {}; this.state = this.zero(); this.recent = []; this.was = false; }
  zero() { const s = { flashColor: [1, 1, 1], waves: [] }; for (const c of CHANNELS) s[c] = 0; return s; }
  comfort(kind) { const c = this.fx.engine.comfort || {}; return (FLASHY.has(kind) ? c.flash : MOVING.has(kind) ? c.motion : kind === 'shake' ? c.shake : 1) ?? 1; }

  add(kind, amount = 1, o = {}) {
    const fx = this.fx; if (fx.o.screen === false) return null;
    const dur = o.dur ?? DEFAULT_DUR[kind] ?? 1;
    if (kind === 'shake') { // the host owns the camera
      if (fx.seeking || !(amount > 0)) return null;
      const h = fx.o.hooks, impl = fx.engine.impl;
      if (h?.shake) { const k = amount * this.comfort(kind); if (k > 0) h.shake(k, dur); }
      else impl?.shake?.(amount, dur); // the engine applies comfort itself
      return null;
    }
    if (o.hold) { this.held[kind] = amount; return { remove: () => delete this.held[kind], set: v => (this.held[kind] = v) }; }
    if (FLASHY.has(kind) && amount > 0) {
      this.recent = this.recent.filter(t => fx.time - t < 1 && t <= fx.time);
      if (this.recent.length >= TUNE.maxFlashesPerS) return null;
      this.recent.push(fx.time);
    }
    const it = { kind, amount, dur, age: -(o.delay || 0), color: rgb(o.color, [1, 1, 1]), pos: o.pos ? vec(o.pos) : null, attack: o.attack ?? (FLASHY.has(kind) ? 0.03 : Math.min(0.4, dur * 0.25)), radius: o.radius ?? 8 };
    it.remove = () => { it.age = it.dur; };
    this.items.push(it); return it;
  }
  step(dt) { for (const i of this.items) i.age += dt; this.items = this.items.filter(i => i.age < i.dur); }
  clear() { this.items = []; this.held = {}; this.recent = []; }

  apply() {
    const s = this.zero(); let any = false;
    for (const k in this.held) if (k in s) { s[k] = this.held[k] * this.comfort(k); any = true; }
    for (const i of this.items) {
      if (i.age < 0) continue;
      const u = i.age / i.dur, env = FLASHY.has(i.kind) ? sat(i.age / i.attack + 0.3) * (1 - u) ** 2 : sstep(0, i.attack, i.age) * (1 - sstep(0.6, 1, u));
      const v = i.amount * env * this.comfort(i.kind); if (!v) continue;
      any = true;
      if (i.kind === 'shockwave') { if (i.pos) s.waves.push({ pos: i.pos, u, radius: i.radius * (0.1 + 0.9 * (1 - (1 - u) ** 3)), width: 0.15, strength: i.amount * (1 - u) * this.comfort(i.kind) }); continue; }
      if (!(i.kind in s)) continue;
      if (Math.abs(v) > Math.abs(s[i.kind])) { s[i.kind] = v; if (i.kind === 'flash') s.flashColor = i.color; }
    }
    s.flash = Math.min(s.flash, TUNE.screenFlashMax);
    this.state = s;
    if (!any && !this.was) return;
    this.was = any;
    const fx = this.fx, hook = fx.o.hooks?.screen, eng = fx.engine;
    if (hook) { hook(s); this.routed = true; return; }
    const impl = eng.impl || {}, post = impl.post || (impl.pulse ? eng.post : null);
    this.routed = !!post && !(impl.mode && impl.mode.post === false);
    if (!this.routed) return;
    if (typeof impl.post === 'function') {
      // The engine's own layer applies comfort, so hand it the raw amounts.
      const un = k => { const c = this.comfort(k); return c > 0 ? s[k] / c : 0; };
      impl.post(any ? { exposure: s.exposure > 0 ? un('exposure') : s.exposure, flash: [...s.flashColor, un('flash')], desaturate: s.desaturate, vignette: s.vignette, frost: s.frost, water: s.water,
        glitch: un('glitch'), heat: un('heat'), waves: s.waves.map(w => ({ ...w, strength: w.strength / Math.max(this.comfort('shockwave'), 1e-3) })) } : {});
      return;
    }
    post.exposure = s.exposure; post.flash = s.flash; post.desaturate = s.desaturate; post.frost = s.frost; post.wet = s.water;
    if (post.flashColor?.setRGB) post.flashColor.setRGB(...s.flashColor); else post.flashColor = s.flashColor;
    if ('distort' in post) post.distort = Math.max(s.heat * 0.5, s.glitch * 0.5);
    if (s.glitch || this.glitched) { post.aberration = s.glitch; this.glitched = !!s.glitch; }
    if (s.vignette || this.vig) { post.vignette = s.vignette; this.vig = !!s.vignette; }
  }
  dispose() { this.clear(); this.apply(); }
}
