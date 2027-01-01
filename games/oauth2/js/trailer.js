// Deterministic capture stage for ?trailer=1. No audio, storage, network or
// wall clock: every frame is produced by calling step().
import { T } from './tuning.js';
import { World } from './sim.js';
import { Bot } from './bot.js';
import { View } from './view.js';
import { Hud } from './hud.js';
import { Plaza } from './plaza.js';
import { Fx } from './fx.js';
import { SHIFTS, RUSH, ERRANDS } from './content.js';
import { cuesFor } from './cues.js';
import * as L from './rules.js';
import * as A from './arena.js';

export function boot(canvas) {
  const view = new View(canvas), hud = new Hud(view);
  view.resize(innerWidth, innerHeight, 1);
  view.sceneScale = 1.5;
  view.noFollow = true;
  let world, me, plaza, log = [], acc = 0, auto = true, showHud = true, overlay = null, clock = 0, each = null;

  const api = {
    // setup({shift: 0-5 | 'rush', seed, sky, bots, hud, cfg, foes, at})
    setup({ shift = 'rush', seed = 7, sky, bots: nb = 3, hud: h = true, cfg = {}, foes, at = 0, names, look = 0, board = 'LIVE · 4 valets', guide = false, scale = 1.5 } = {}) {
      view.sceneScale = scale;
      plaza = null; acc = 0; auto = true; clock = 0; each = null; overlay = null; showHud = h;
      if (shift === 'rush') {
        plaza = new Plaza({ seed, bots: nb, sky: sky ?? 3, look, cfg: { time: 180, ...cfg } });
        world = plaza.world; me = plaza.me;
        plaza.bots.forEach((b, i) => { b.basePace = 0.01; b.pace = 0; b.skill = 0.9; b.v.slow = 0.95; b.wait = i * 0.7; if (names?.[i]) b.v.name = names[i]; });
        api.boardTitle = board;
      } else {
        const base = typeof shift === 'number' ? SHIFTS[shift] : RUSH;
        world = new World({ seed, cfg: { ...base, pkceLesson: false, stateLesson: false, hints: 0, goal: 0, ...cfg } });
        me = world.addValet({ look });
      }
      if (foes) world.features.foes = foes;
      api.pilot = new Bot(world, me, { skill: 1, seed });
      api.pilot.keen = true;
      view.fx = new Fx(seed); view.time = 0; view.cine = null; view.guide = guide; view.guideJobs = guide; view.names = true; view.nearText = false;
      view.festAge = 0; view.fwT = 0; view.spin = 0; view.consentScale = 1; view.vaultPulse = [0, 0, 0, 0]; view.doorPulse = [0, 0, 0, 0]; view.gatePulse = view.hatchPulse = 0;
      hud.board = null; hud.noPause = true; hud.hideHelp = true; hud.touch = false; hud.bump = 0; hud.draftT = 0; hud.kbd = false;
      view.inset = h ? hud.layout() : { t: 0, b: 0 };
      view.bind(world, me, sky ?? world.cfg.sky);
      hud.reset();
      if (at) api.skip(at);
      log = []; hud.shown = me.score; hud.wire = []; hud.feed = [];
      draw();
      return api.state();
    },
    skip(sec, warm = 1.5) {
      const n = Math.round(sec / T.stepSec), k = Math.round(warm / T.stepSec);
      for (let i = 0; i < n; i++) tick(i >= n - k);
      view.snap = true; view.update(0); hud.shown = me.score; log = [];
      return api.state();
    },
    // Advance until the lead valet causes `type`. Returns seconds elapsed.
    until(type, max = 60, any = false) {
      const t0 = world.t;
      for (let i = 0; i < max * 60; i++) if (tick(true).some(e => e.type === type && (any || e.v === me))) { log = []; return world.t - t0; }
      return -1;
    },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed;
      clock += dt;
      if (sdt > 0 && sdt < T.stepSec - 1e-9) tick(true, sdt); // smooth slow motion
      else { acc += sdt; while (acc >= T.stepSec - 1e-9) { tick(true); acc -= T.stepSec; } }
      view.update(sdt); hud.update(sdt);
      if (plaza) hud.board = plaza.board(api.boardTitle, true);
      draw();
      return api.state();
    },
    draw,
    flush() { flush(true); },
    auto(on) { auto = on; if (!on) { me.ix = me.iy = 0; } },
    move(x, y) { auto = false; me.ix = x; me.iy = y; },
    press(a, arg) { const r = world.press(me, a, arg); flush(true); return r; },
    camera(c) { view.cine = c; if (c?.snap !== false && c) Object.assign(view.cam, { x: c.x, y: c.y, z: c.z }); },
    hud(on) { showHud = on; },
    overlay(fn) { overlay = fn; },
    each(fn) { each = fn; },
    // Hand the lead valet a specific errand right now.
    give(e, { who = 3, mood = 0, ...o } = {}, v = me) {
      if (v.job) world.clearJob(v, false);
      const j = world.addJob({ e, who, mood, spot: 0, bribe: false, ...o });
      world.take(v, j); flush(true); return j;
    },
    cues() { const out = log; log = []; return out; },
    state() { return { t: +world.t.toFixed(4), x: Math.round(me.x), y: Math.round(me.y), phase: me.phase, score: me.score, jobs: me.stats.jobs, foes: world.foes.length, valets: world.valets.length }; },
    get world() { return world; }, get me() { return me; }, get plaza() { return plaza; },
    view, hudApi: hud, L, A, T, ERRANDS, Bot,
  };
  function flush(fx) {
    const evs = world.events; world.events = [];
    for (const e of evs) {
      plaza?.handle(e);
      if (!fx) { if (e.type === 'code' || e.type === 'complete') { view.on(e); view.fx.clear(); } continue; }
      view.on(e); hud.on(e);
      for (const [k, vol, i, d] of cuesFor(e, me)) log.push({ t: clock + (d ?? 0), k, vol, i: i ?? 0, type: e.type, x: e.x });
    }
    return evs;
  }
  function tick(fx, dt = T.stepSec) {
    each?.(dt);
    if (auto) api.pilot.update(dt);
    plaza?.update(dt);
    world.step(dt);
    const evs = flush(fx);
    if (fx && api.dry) { view.update(T.stepSec); hud.update(T.stepSec); }
    return evs;
  }
  for (const k of ['skip', 'until']) { const f = api[k]; api[k] = (...a) => { api.dry = true; try { return f(...a); } finally { api.dry = false; } }; }
  function draw() {
    view.draw();
    if (showHud) hud.draw(view.g);
    if (overlay) { const g = view.g; g.setTransform(1, 0, 0, 1, 0, 0); g.save(); overlay(g, clock, view); g.restore(); }
  }
  api.setup();
  window.__TRAILER__ = api;
}
