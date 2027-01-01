// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller steps frames by hand.
import { Game } from './sim.js';
import { Autopilot } from './pilot.js';
import { Cues } from './cues.js';
import * as L from './rules.js';

export async function installTrailer({ view, hud, ensure, show, setGame, size, onEvents, T, F }) {
  let g = null, pilot = null, cues = null, log = [], clock = 0;
  F.slowMo = false; F.hitStop = false;
  document.body.classList.add('nohud');
  hud.hintsOff = true;
  await document.fonts?.ready;
  view.onThunder = () => log.push({ t: clock, name: 'thunder', gain: 0.6, rate: 1, pan: 0, duck: 0 });

  const aspect = () => { const [w, h] = size(); return w / h; };
  const api = {
    view, hud, T, F, L,
    get game() { return g; },
    // script(game, input, t) may override autopilot input each step.
    script: null,
    async setup({ stage = 0, seed = 7, skip = 0, warm = 1.5, s0 = null, hud: showHud = true, cam = null, livery = 0, god = true, bots = true, prep = null, script = null, before = null } = {}) {
      await ensure(stage);
      view.use(stage);
      view.fx.seed = seed * 7919 + 1;
      view.dropIn = false; view.noTransit = true; view.override = cam; view.fade = 0;
      view.settings.livery = livery; view.trauma = view.hurtFx = view.flashFx = view.kick = 0; view.time = 10; view.sunVis = undefined;
      g = new Game({ seed, stage, bots, course: view.course, opts: { god } });
      if (s0 !== null) g.s0 = s0;
      pilot = new Autopilot(); cues = new Cues(L.rng(seed)); log = []; clock = 0;
      setGame(g); show('play'); hud.reset();
      document.body.classList.toggle('cine', !showHud);
      hud.hidden = !showHud;
      api.script = null;
      prep?.(g, api);
      const quiet = Math.max(0, skip - warm);
      for (let i = 0; i < Math.round(quiet * 60); i++) { g.step(1 / 60, pilot.input(g, 1 / 60)); g.events.length = 0; }
      view.frame(g, 0, aspect());
      const lead = Math.round(Math.min(skip, warm) * 60);
      api.script = script; clock = -lead / 60;
      before?.(g, api);
      api.dry(() => { for (let i = 0; i < lead; i++) api.step(1 / 60); });
      log = []; clock = 0;
      hud.feedT.forEach(f => f.d.remove()); hud.feedT = []; hud.radioQ = []; hud.radioT = 0;
      return api.state();
    },
    camera(fn) { view.override = fn; },
    // Run steps without drawing them.
    dry(fn) {
      const render = view.R.render;
      view.R.render = function () { this.frame++; };
      try { return fn(); } finally { view.R.render = render; }
    },
    get clock() { return clock; },
    step(dt = 1 / 60, speed = 1) {
      const simDt = dt * speed, n = Math.max(1, Math.ceil(simDt / (1 / 120) - 1e-6));
      for (let i = 0; i < n; i++) {
        let inp = pilot.input(g, simDt / n);
        if (api.script) inp = api.script(g, inp, clock) || inp;
        g.step(simDt / n, inp);
      }
      const ev = g.events.splice(0);
      onEvents(g, ev);
      view.handle(g, ev); hud.handle(g, ev);
      for (const c of cues.frame(g, ev, dt)) log.push({ t: clock, ...c });
      log.push({ t: clock, burn: g.p.burn, speed });
      view.frame(g, simDt, aspect());
      if (!hud.hidden) hud.update(g, view, dt);
      // Drive CSS animations from the capture clock.
      for (const a of document.getAnimations()) {
        if (a.playState !== 'paused') { a.pause(); a.currentTime = 0; } else a.currentTime = (a.currentTime || 0) + dt * 1000;
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    state: () => ({ t: g.t, stage: g.stage, score: g.score, enemies: g.enemies.length, s: g.s, kills: g.stats.kills }),
  };
  window.__TRAILER__ = api;
}
