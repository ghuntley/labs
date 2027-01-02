// Owns the renderer and its views, and moves between them.
import { Gfx, QUALITY } from './gfx/core.js';
import { GalaxyView } from './gfx/galaxy.js';
import { SpaceView } from './gfx/space.js';
import { PlateView } from './gfx/plate.js';
import { RadiantView } from './gfx/radiant.js';
import { SiteView } from './gfx/site.js';
import { DioramaView } from './gfx/diorama.js';
import { T, FEEL } from '../core/tuning.js';

const LOOK = {
  map: { exposure: 1, bloom: 0.55, vig: 0.4, sat: 1.05 },
  radiant: { exposure: 1.1, bloom: 0.6, vig: 0.5, sat: 1.1 },
  orbit: { exposure: 0.62, bloom: 0.4, vig: 0.35, sat: 1 },
  space: { exposure: 0.62, bloom: 0.4, vig: 0.4, sat: 1 },
  site: { exposure: 0.62, bloom: 0.35, vig: 0.35, sat: 1.05 },
  dio: { exposure: 0.8, bloom: 0.4, vig: 0.45, sat: 1 },
  plate: { exposure: 1.05, bloom: 0.3, vig: 0.35, sat: 1.05, film: 1 },
};

export function autoQuality() {
  const coarse = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  // Safari under-reports its cores and hides its memory.
  const apple = !navigator.deviceMemory && /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  if (coarse) return !apple && (mem <= 4 || cores <= 4) ? 'low' : 'medium';
  return cores <= 4 ? 'medium' : 'high';
}

export class Stage {
  constructor(canvas, q) {
    this.auto = autoQuality();
    this.gfx = new Gfx(canvas, q || this.auto);
    this.gal = new GalaxyView(this.gfx); this.space = new SpaceView(this.gfx); this.plate = new PlateView(this.gfx); this.rad = new RadiantView(this.gfx); this.site = new SiteView(this.gfx); this.dio = new DioramaView(this.gfx);
    this.view = 'map'; this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.fade = 1; this.trauma = 0; this.flashV = 0; this.warpV = 0; this.lastFlash = -9; this.time = 0; this.loading = 0; this.instant = false;
  }
  async load() { await this.gal.load(); }
  get level() { return this.gfx.qname; }
  setQuality(q) {
    if (!QUALITY[q] || q === this.level) return;
    this.gfx.dyn = 1; this.gfx.setQuality(q);
    this.gal.ripples = []; this.gal.build();
    this.space.reset();
    if (this.space.shot) this.space.show(this.space.shot).catch(() => {});
    const sd = this.site.cur?.P.d || this.site.asked; this.site.reset();
    if (sd && (this.view === 'site' || this.site.asked)) { const g = { ...this.site.goal }, had = this.view === 'site'; this.site.show(sd).then(() => { if (had) { Object.assign(this.site.goal, g); Object.assign(this.site.view, g); this.site.drop = 0; } }).catch(() => {}); }
    const dn = this.dio.cur?.name || this.dio.asked; this.dio.reset();
    if (dn && (this.view === 'dio' || this.loading)) { const s = this.dio.state; this.dio.show(dn).then(() => { this.dio.state = s; }).catch(() => {}); }
    if (this.plate.name) { const d = this.plate.darkT; this.plate.show(this.plate.name, this.plate.seed).then(() => { this.plate.darkT = d; }).catch(() => {}); }
  }
  resize(w, h) { this.gfx.resize(w, h); }

  cut(view, fade = 0.8) {
    if (view !== 'dio' && this.dio.spent) { this.dio.spent = false; this.dio.reset(); }
    if (view !== this.view) { this.view = view; this.fade = this.instant ? 0 : Math.max(this.fade, fade); }
    const L = LOOK[view], g = this.gfx.look; g.exposure = L.exposure; g.bloom = L.bloom; g.vig = L.vig; g.sat = L.sat; g.film = L.film || 0;
    if (view === 'site' && this.site.exposure) g.exposure = this.site.exposure;
    if (view === 'dio' && this.dio.exposure) g.exposure = this.dio.exposure;
  }
  // Load a backdrop and cut to it once ready.
  async backdrop(st) {
    const id = this.want = (this.want || 0) + 1;
    const view = st.plate ? 'plate' : st.dio ? 'dio' : st.site ? 'site' : st.view || 'space';
    const same = st.dio ? this.dio.cur?.name === st.dio : st.plate ? this.plate.name === st.plate : st.site ? this.siteKey === st.key && !!st.key && !!this.site.cur : this.space.shot?.key === st.key && st.key;
    if (!same) {
      this.loading++;
      try {
        if (st.dio) await this.dio.show(st.dio);
        else if (st.plate) await this.plate.show(st.plate, st.seed);
        else if (st.site) { this.siteKey = null; await this.site.show(st.site, st.stay); if (id === this.want) this.siteKey = st.key; }
        else await this.space.show({ ...st, layout: st.space });
      } catch (e) { console.warn(e); if (id === this.want) this.cut('map'); return false; }
      finally { this.loading--; }
      if (id !== this.want) return false;
      if (!st.stay) this.fade = this.instant ? 0 : 1;
    }
    this.cut(view);
    if (st.dio) this.dio.spent = false;
    else if (st.plate) { this.plate.darkT = st.dark || 0; if (!same || this.instant) this.plate.dark = this.plate.darkT; }
    else if (st.site) { if (this.instant) this.site.drop = 0; else if (!same && !st.stay) this.site.arrive(); }
    else { this.space.setPower(st.power ?? 1); if (!same || this.instant) this.space.cur = this.space.power; }
    return true;
  }
  go(view, fade) { this.want = (this.want || 0) + 1; this.cut(view, fade); }
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(a, r = 1, g = 0.9, b = 0.8) {
    if (this.time - this.lastFlash < 1 / T.maxFlashesPerSec) return;
    this.lastFlash = this.time; this.flashV = Math.max(this.flashV, a); this.gfx.look.flashCol.setRGB(r, g, b);
  }
  warp(a = 1) { this.warpV = Math.max(this.warpV, a); }

  render(dt) {
    this.time += dt;
    const o = this.opts, g = this.gfx, L = g.look;
    g.dof = o.dof;
    this.fade = Math.max(0, this.fade - dt / T.fadeSec);
    this.trauma = Math.max(0, this.trauma - dt * T.traumaDecayPerSec);
    this.flashV = Math.max(0, this.flashV - dt / T.flashSec * 0.5);
    this.warpV = Math.max(0, this.warpV - dt * 1.6);
    L.fade = this.fade * this.fade; L.flash = this.flashV * o.flash; L.warp = this.warpV * o.motion * (o.flash > 0 ? 1 : 0);
    const s = this.trauma * this.trauma * T.traumaMaxPx * o.shake;
    const tr = s > 0.05 ? `translate(${(Math.sin(this.time * 61) * s).toFixed(1)}px,${(Math.cos(this.time * 47) * s).toFixed(1)}px) scale(1.02)` : '';
    if (tr !== this.tr) { this.tr = tr; g.canvas.style.transform = tr; }
    let v;
    if (this.view === 'map') { v = this.gal; v.update(dt); }
    else if (this.view === 'radiant') { v = this.rad; v.update(dt, o.motion); }
    else if (this.view === 'plate') { v = this.plate; v.motion = o.motion; v.update(dt); }
    else if (this.view === 'dio') { v = this.dio; v.motion = o.motion; v.calm = o.flash < 0.3; v.update(dt); }
    else if (this.view === 'site') { v = this.site; v.motion = o.motion; v.update(dt); }
    else { v = this.space; v.motion = o.motion; v.update(dt); }
    g.begin(); v.render(); g.end(dt);
  }
}
