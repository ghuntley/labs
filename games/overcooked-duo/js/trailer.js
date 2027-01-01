// Deterministic capture hook for ?trailer=1. No audio, no network and no
// wall clock: the caller steps the real simulation and renderer.
import * as THREE from 'three';
import * as tuning from '../core/tuning.js';
import * as sim from '../core/sim.js';
import * as menu from '../core/menu.js';
import * as ai from '../core/ai.js';
import { LEVELS } from '../core/levels.js';
import { View } from './view.js';
import { Cues } from './cues.js';
import * as hud from './hud.js';
import * as icons from './icons.js';
import * as chefs from './chefs.js';
import * as food from './food.js';
import * as kit from './kit.js';
import * as scenery from './scenery.js';
import * as content from './content.js';
import * as synth from './synth.js';

export function boot() {
  document.body.classList.add('trailer'); document.body.dataset.screen = 'trailer';
  const q = new URLSearchParams(location.search);
  const prefs = { shake: 0.6, flash: 0.8, motion: 1, capture: true };
  const view = new View(document.getElementById('scene'), document.getElementById('hud'), prefs, Math.max(0, Math.min(3, Math.round(+(q.get('q') ?? 3)) || 0)));
  view.resize(innerWidth, innerHeight, devicePixelRatio || 1);
  let K = null, cues = new Cues(), log = [], clock = 0, script = [];

  const tick = h => { for (const c of K.chefs) if (c.ai) ai.drive(K, c, h); K.step(h); };
  const drain = () => {
    for (const e of K.events.splice(0)) { view.handle(e); log.push({ at: clock, ...e, cues: cues.map(e, K, [0, 1]) }); }
  };
  const api = {
    THREE, view, prefs, tuning, sim, menu, ai, LEVELS, hud, icons, chefs, food, kit, scenery, content, synth,
    get K() { return K; }, get clock() { return clock; },
    reset(o = {}) {
      K = new sim.Kitchen({ level: o.level ?? 0, seed: o.seed ?? 1, countdown: o.countdown ?? 0, len: o.len, orders: o.orders });
      const bots = o.bots ?? [0, 1];
      for (const i of bots) ai.attach(K, K.chefs[i], o.skill ?? 2);
      o.prep?.(K, api);
      for (let i = 0; i < Math.round((o.skip ?? 0) * 60); i++) { tick(1 / 60); K.events.length = 0; }
      view.mode = o.mode ?? 'play'; view.camOverride = null; view.poses = null; view.stage = null; view.net = null; view.noQuips = !!o.quiet; view.hideHl = !!o.noHl;
      view.names = o.names ?? ['', '']; view.t = o.t ?? 0;
      Object.assign(view.hud, { show: o.hud ?? true, info: !!o.info, world: o.world ?? true, overlay: null, prompts: [null, null], noCount: false, title: '', sub: '', bubbleScale: 1, bubbleY: undefined, lastDraw: undefined });
      view.load(K, { mine: o.mine ?? [0, 1], hats: o.hats ?? [0, 0] });
      cues = new Cues(); log = []; script = []; clock = 0; api.speed = 1; api.each = null; api.after = null; api.frozen = false;
      for (let i = 0; i < Math.round((o.warm ?? 0) * 60); i++) api.advance(1 / 60);
      log = []; clock = 0;
      view.placeCamera(0); view.draw();
      return api.state();
    },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    advance(dt) {
      while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
      api.each?.(api, clock, dt);
      const sdt = dt * api.speed;
      if (!api.frozen && sdt > 0) { const n = Math.max(1, Math.ceil(sdt * 60 - 1e-6)); for (let i = 0; i < n; i++) { tick(sdt / n); drain(); } }
      drain();
      const polled = cues.poll(K, clock, []);
      if (polled.length) log.push({ at: clock, type: 'poll', cues: polled });
      view.update(sdt, dt);
      api.after?.(api, clock, sdt);
      clock += dt;
    },
    step(dt = 1 / 60, n = 1, draw = true) { for (let i = 0; i < n; i++) api.advance(dt); if (draw) view.draw(); return api.state(); },
    // Direct one chef by hand.
    manual(i) { const c = K.chefs[i]; if (c.ai) ai.detach(K, c); return c; },
    place(i, x, z, fx = 0, fz = 1) { const c = K.chefs[i]; Object.assign(c, { x, z, fx, fz, vx: 0, vz: 0 }); view.chefs[i].yaw = Math.atan2(fx, fz); return c; },
    give(i, k, o) { const c = K.chefs[i]; K.kill(c.held); c.held = k ? K.make(k, o) : null; return c.held; },
    put(x, z, k, o) { const t = K.at(x, z); K.kill(t.item); t.item = k ? K.make(k, o) : null; return t.item; },
    cam(pos, at, fov = 35, roll = 0) { view.camOverride = pos ? { pos, at, fov, roll } : null; },
    events() { const out = log; log = []; return out; },
    state() { return K && { t: +K.t.toFixed(4), level: K.li, score: K.score, served: K.stats.served, orders: K.orders.length, chefs: K.chefs.map(c => [+c.x.toFixed(3), +c.z.toFixed(3), c.held?.k ?? '']) }; },
  };
  view.onSay = (i, s) => log.push({ at: clock, type: 'say', c: i, s, cues: [['talk', i * 4 + (s.length % 4), 0.6, i ? 0.3 : -0.3, false]] });
  window.__TRAILER__ = api;
  if (q.has('level')) api.reset({ level: +q.get('level'), skip: +(q.get('skip') ?? 10) });
}
