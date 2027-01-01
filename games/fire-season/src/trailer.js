// Deterministic capture hook for ?trailer=1. No network, no audio, no wall clock:
// the page only advances when window.__TRAILER__.step() is called.
import { T } from './tuning.js';
import { C } from './art.js';
import { botPrep, botStep } from './bot.js';
import { autopilot } from './chase.js';
import { Synth, SONGS } from './synth.js';

export function direct(app) {
  const log = [];
  let clock = 0;
  // CSS animations follow the capture clock too.
  const born = new WeakMap();
  const seek = () => {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, clock); a.pause(); }
      a.currentTime = Math.max(0, (clock - born.get(a)) * 1000);
    }
  };
  const style = document.createElement('style');
  style.textContent = 'body.trailer *{transition:none!important}';
  document.head.append(style);

  const api = {
    app, T, botPrep, botStep, autopilot, Synth, SONGS, log,
    get game() { return app.game; },
    get time() { return clock; },
    start(seed = 7, diff = 1) {
      app.prefs.diff = diff;
      app.auto = null; app.rate = undefined; app.autoChase = true;
      app.newRun(seed);
      const g = app.game, emit = g.emit.bind(g);
      g.emit = (type, d) => { if (type !== 'ground') log.push({ t: clock, type, kind: d?.kind || d?.a?.kind }); emit(type, d); };
      return g;
    },
    // Fast-forward the simulation without drawing.
    skip(sec, auto) {
      const mem = {};
      for (let i = 0; i < sec / T.stepSec; i++) { if (auto) botStep(app.game, mem, auto); app.game.step(); if (i % 5 === 0) { app.pump(); app.view.update(0.5); } }
      app.pump();
      log.length = 0;
    },
    camera(x, y, zoom) {
      const v = app.view;
      if (x === null) { v.freeCam = false; v.fit(true); return; }
      v.freeCam = true;
      v.cam = { x: x * C, y: y * C, z: zoom };
    },
    hud(on) { document.body.classList.toggle('clean', !on); app.inset = on ? null : { l: 0, r: 0, t: 0, b: 0 }; app.layout(); },
    chase() {
      app.startChase();
      const c = app.chase;
      if (c) { const emit = c.emit.bind(c); c.emit = (type, d) => { log.push({ t: clock, type, kind: d?.kind }); emit(type, d); }; }
      return c;
    },
    step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) { clock += dt; seek(); app.frame(dt); }
      seek();
      return clock;
    },
    state() {
      const g = app.game;
      return g && { screen: app.screen, phase: g.phase, day: g.day, time: g.time, score: g.score, burning: g.fire.burning.length, bust: app.chase?.bust ?? null };
    },
  };
  app.view.bakeScale = 2; app.cview.bakeScale = 1.25; // crisp ground for close-ups
  api.start(7);
  api.step(1 / 60);
  window.__TRAILER__ = api;
  document.body.dataset.ready = '1';
}
