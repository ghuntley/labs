// Deterministic capture hook for ?trailer=1. Silent and offline.
//   __TRAILER__.setup({ seed, cls, side, warm, sky, hud, spectate, pilot, cam, prep, script, god })
//   __TRAILER__.step(dt = 1/60, speed = 1)   advance and draw one frame
//   __TRAILER__.dry(seconds)                 advance without drawing
import { Game } from './game.js';
import { Hud } from './hud.js';
import { Cues } from './cues.js';
import { Pilot } from './pilot.js';
import { blankInput } from './player.js';
import { DEFAULT_KEYS } from './input.js';
import * as sim from '../core/sim.js';
import * as data from '../core/data.js';
import * as map from '../core/map.js';
import * as util from '../core/util.js';
import * as pose from './gfx/pose.js';
import { T, F } from '../core/tuning.js';

export function startTrailer(view) {
  document.body.classList.add('cine'); document.body.dataset.screen = 'trailer';
  const W = innerWidth, H = innerHeight; view.resize(W, H, 1);
  const fake = { device: 'keys', keys: DEFAULT_KEYS };
  const hud = new Hud(view, fake); hud.resize(W, H); hud.opts.hints = false;
  let S = null;
  const api = {
    view, hud, lib: { ...sim, ...data, ...map, ...util, ...pose, T, F, Pilot, Game, blankInput },
    get game() { return S?.g; }, get scene() { return S; },
    setup(o = {}) {
      const g = new Game({ seed: o.seed ?? 7, cls: o.cls ?? 0, side: o.side ?? 0, spectate: !!o.spectate, tickets: o.tickets ?? 5000, auto: o.auto ?? true });
      g.autoRespawn = true;
      if (o.warm) { for (let i = 0; i < o.warm * T.simHz; i++) { if (g.me) g.me.god = true; g.sim.step(1 / T.simHz); } g.sim.events.length = 0; }
      if (g.me) { g.me.god = o.god ?? true; g.take(); }
      view.reset(); view.time = o.time ?? 10; view.rand = util.rng(o.seed ?? 7); view.fx.r = util.rng(99); view.setSky(o.sky ?? 0);
      view.vm.reset(); view.lean = view.sprintK = view.desat = 0;
      Object.assign(view.opts, { shake: 0.6, flash: 0.8, motion: 1, fov: T.fovDeg }, o.opts);
      hud.reset(); hud.scale = o.ui ?? 1.25; document.documentElement.style.setProperty('--ui', hud.scale);
      document.getElementById('hud').hidden = !o.hud; hud.noMarks = !o.hud;
      S = { g, o, t: 0, n: 0, cues: [], log: [], ear: new Cues(), pilot: o.pilot === false || !g.me ? null : new Pilot(o.pilot || {}), cam: o.cam || null, inp: blankInput() };
      g.camRay = () => view.ray || { o: g.p.eyePos(), d: g.p.aimDir() };
      view.onCrumble = null;
      o.prep?.(S, api);
      if (g.me) { g.p.sync(); }
      g.sim.events.length = 0; g.take();
      view.updateCamera(g, 0, S.cam ? S.cam(0, S) : null);
      return api.state();
    },
    advance(dt) {
      const g = S.g; S.t += dt;
      S.o.script?.(S, dt, api);
      const inp = S.pilot ? S.pilot.input(g, dt) : S.inp;
      if (S.o.input) S.o.input(inp, S, dt);
      g.update(dt, inp); if (inp === S.inp) { inp.pressed.clear(); inp.lookX = inp.lookY = 0; }
      const evs = g.take();
      view.handle(g, evs); if (S.o.hud) hud.handle(g, evs);
      for (const c of S.ear.frame(g, evs, dt, view.cam)) S.cues.push({ ...c, t: S.t });
      for (const e of evs) if (e.type !== 'step' && e.type !== 'shot') S.log.push({ t: S.t, type: e.type, s: e.s, by: e.by, w: e.w, mine: !!g.me && (e.by === g.me.i || e.s === g.me.i || !!e.local) });
      return evs;
    },
    draw(dt) {
      const cam = S.cam ? S.cam(S.t, S) : null;
      view.frame(S.g, dt, { override: cam, extra: S.o.extra, showVm: S.o.vm ?? true });
      if (S.o.hud) hud.update(S.g, dt); else hud.clearMarks();
      // CSS animations cannot follow a manual clock; step them by hand
      for (const a of document.getAnimations()) { if (a.playState !== 'paused') { a.pause(); a.currentTime = 0; } else a.currentTime = (+a.currentTime || 0) + (S.realDt ?? dt) * 1000; }
    },
    step(dt = 1 / 60, speed = 1) {
      const n = Math.max(1, Math.round(dt * speed * 60 - 0.01)), h = dt * speed / n;
      for (let i = 0; i < n; i++) api.advance(h);
      S.realDt = dt; api.draw(dt * speed); S.n++;
      return S.t;
    },
    // run ahead; with `live`, effects and animation keep up so the next frame is seamless
    dry(sec, live = false) {
      const h = live ? 1 / 30 : 1 / 60;
      for (let i = 0; i < Math.round(sec / h); i++) {
        api.advance(h);
        if (live) { view.frame(S.g, h, { override: S.cam ? S.cam(S.t, S) : null, extra: S.o.extra, skip: true }); if (S.o.hud) hud.update(S.g, h); }
      }
    },
    cues() { return S.cues; }, events() { return S.log; },
    state() { const g = S.g; return { t: +S.t.toFixed(4), x: +g.p.x.toFixed(3), z: +g.p.z.toFixed(3), men: g.world.men.filter(m => m.st === 1).length, kills: g.me?.k ?? 0, sum: +g.world.men.reduce((a, m) => a + m.x + m.z, 0).toFixed(2) }; },
  };
  window.__TRAILER__ = api;
  if (!new URLSearchParams(location.search).has('manual')) { api.setup({ spectate: true, warm: 20, cam: t => ({ x: -60 + t, y: 30, z: 50, yaw: -0.9, pitch: -0.35, fov: 55 }) }); api.step(); }
  return api;
}
