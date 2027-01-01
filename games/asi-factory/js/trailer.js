// Deterministic capture hook for ?trailer=1. No audio, network, storage or wall clock:
// nothing advances until window.__TRAILER__.step() is called.
import { stage } from './stage.js';
import { Auto } from './auto.js';
import { Planner } from './planner.js';
import { Synth, SONGS } from './synth.js';
import { F, R } from './tuning.js';
import * as data from './data.js';
import * as K from './concord.js';
import * as G from './galaxy.js';
import { rng } from './map.js';

export function direct(app) {
  const log = [];
  let clock = 0;
  Math.random = rng(20270101);
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none!important} #fade{display:none}';
  document.head.append(style);
  // CSS animations follow the capture clock.
  const born = new WeakMap();
  const seek = () => { for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, clock); a.pause(); } a.currentTime = Math.max(0, (clock - born.get(a)) * 1000); } };
  app.audio = { mix() {}, music() {}, hum() {}, ready: false, cue: (name, o = {}) => log.push({ t: clock, cue: name, ...o }) };
  app.onEvent = e => { if (e.type !== 'store') log.push({ t: clock, type: e.type }); };
  app.onLink = e => log.push({ t: clock, type: 'link:' + e.type });
  app.touch = false; document.body.classList.remove('touch');
  const v = app.view; v.fixedDpr = 1; v.bakePpu = 48; v.resize();

  const api = {
    app, view: v, data, G, K, F, R, Synth, SONGS, Planner, Auto,
    get sim() { return app.sim; }, get time() { return clock; },
    scene(name = 'mid', o = {}) {
      Math.random = rng(o.seed || 7);
      const sim = stage(name, o);
      app.auto = null; app.freeCam = false; app.harbAt = null; app.timers = []; app.cine = null; app.ui.cine(false);
      app.gview.fx = []; app.gview.cam = null; app.gview.uiScale = 1;
      app.begin(sim); app.speed = o.speed || 1;
      v.clean = false; app.showSky = o.allies ?? false;
      document.getElementById('banner').hidden = true;
      if (o.auto) app.auto = new Auto(sim, { passive: name !== 'new', ...o.auto });
      log.length = 0; api.step(0);
      return sim;
    },
    camera(x, y, z = 1) { app.freeCam = true; Object.assign(v.cam, { x, y, z }); Object.assign(v.goal, v.cam); },
    hud(on, clean = !on) { document.body.classList.toggle('clean', !on); v.clean = clean; app.gview.clean = false; },
    galaxy(on = true, sel) { if (on) { app.gview.layout(v.w, v.h, { l: 0, r: 0, t: 0, b: 0 }); app.openGalaxy(sel); } else app.leaveGalaxy(true); },
    gcam(x, y, z, inset) { app.gview.layout(v.w, v.h, inset || { l: 60, r: 60, t: 40, b: 60 }); app.gview.cam = z ? { x, y, z } : null; },
    siege() { const L = app.link; L.w.end = 0; K.tick(L.w, 1000 + L.clock + 600); L.clock += 600; },
    skip(sec) { for (let i = 0; i < sec * R.tickHz; i++) { app.sim.step(); if (app.auto && app.sim.tick % R.tickHz === 0) app.auto.act(); if (i % 10 === 0) { app.link.update(0.5); app.pump(); v.update(0.5, 0.5); } } app.pump(); app.think(); app.ui.refresh(true); log.length = 0; },
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { clock += dt; seek(); app.frame(dt); } seek(); return clock; },
    events() { return log.splice(0); },
    state() { const s = app.sim; return { time: clock, tick: s.tick, era: s.era, mode: app.mode, held: G.heldCount(s.mask), buildings: s.list.length }; },
  };
  api.scene('early');
  api.step(1 / 60);
  window.__TRAILER__ = api;
  document.body.dataset.ready = '1';
}
