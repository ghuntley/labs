// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller advances frames by hand.
import { T, F } from './tuning.js';
import * as L from './rules.js';
import * as Road from './road.js';
import { Game } from './sim.js';
import { Autopilot } from './pilot.js';
import { Cues, loopsFor, scoreFor } from './cues.js';

export async function installTrailer({ view, hud, show, setGame, size }) {
  let g = null, pilot = null, cues = null, log = [], clock = 0, tape = false;
  F.slowMo = false; F.hitStop = false;
  hud.hints = false;
  await Promise.all(['40px Knewave', 'italic 800 20px "Barlow C"', '600 20px "Barlow C"', '20px VT323'].map(f => document.fonts?.load(f).catch(() => {})));
  const aspect = () => { const [w, h] = size(); return w / h; };

  const api = {
    view, hud, T, F, L, Road,
    get game() { return g; },
    get clock() { return clock; },
    script: null, // (game, input, t) => input
    setup({ chapter = 0, seed = 7, at = 0, skip = 0, warm = 1, mode = 'solo', hud: showHud = true, cam = null, finish = 0, god = true, noCops = false, tape: showTape = false, prep = null, before = null, script = null, pilot: po = {} } = {}) {
      g = new Game({ seed, chapter, mode, opts: { god, noCops, introSec: 0 } });
      pilot = new Autopilot(po); cues = new Cues(L.rng(seed)); log = []; clock = 0; tape = showTape;
      if (mode === 'pack') { g.localNow += L.R.countMs; }
      else if (at) { g.p.s += at; g.prevS = g.p.s; g.nextBlock = g.p.s + 1500; g.nextSpikes = g.p.s + 1500; g.rifts = g.rifts.filter(r => r.s > g.p.s + 300); }
      g.step(1 / 60, {});
      prep?.(g, api);
      view.reset(); view.rand = L.rng(seed * 31 + 1); view.parts.rand = view.rand; view.time = 20 + seed;
      view.settings.finish = finish; view.override = cam; view.hideTele = !!cam; view.boltT = 99;
      view.onThunder = null;
      setGame(g); show('play'); hud.reset(); hud.hidden = !showHud;
      document.body.classList.toggle('nohud', !showHud);
      document.body.classList.toggle('pack', mode === 'pack');
      document.getElementById('net').textContent = mode === 'pack' ? 'LIVE · 4 GHOSTS' : 'SOLO';
      api.script = null;
      for (let i = 0; i < Math.round(skip * 60); i++) { g.step(1 / 60, pilot.input(g, 1 / 60)); g.events.length = 0; }
      before?.(g, api);
      g.events.length = 0;
      view.dry = true; view.warm(g);
      const lead = Math.round(warm * 60); clock = -lead / 60;
      api.script = script;
      for (let i = 0; i < lead; i++) api.step(1 / 60);
      view.dry = false;
      log = []; clock = 0;
      return api.state();
    },
    camera(fn) { view.override = fn; view.hideTele = !!fn; },
    dry(fn) { view.dry = true; try { return fn(); } finally { view.dry = false; } },
    step(dt = 1 / 60, speed = 1) {
      const simDt = dt * speed, n = Math.max(1, Math.ceil(simDt * 120 - 1e-6));
      for (let i = 0; i < n; i++) {
        let inp = pilot.input(g, simDt / n);
        if (api.script) inp = api.script(g, inp, clock) || inp;
        g.step(simDt / n, inp);
      }
      const ev = g.events.splice(0);
      view.handle(g, ev); hud.handle(g, ev);
      for (const c of cues.frame(g, ev, dt)) log.push({ t: clock, ...c });
      log.push({ t: clock, loops: loopsFor(g), score: scoreFor(g) });
      view.frame(g, simDt, aspect());
      hud.tape(tape, g);
      if (!hud.hidden) hud.update(g, view, dt); else if (hud.capT > 0) { hud.capT -= dt; }
      for (const a of document.getAnimations()) {
        if (a.playState !== 'paused') { a.pause(); a.currentTime = 0; } else a.currentTime = (a.currentTime || 0) + dt * 1000;
      }
      clock += dt;
      return ev.map(e => e.type === 'style' ? 's:' + e.kind : e.type);
    },
    cues: () => log,
    state: () => ({ t: g.time, chapter: g.chapter, s: g.p.s, x: g.p.x, v: g.p.v, score: g.total, cops: g.cops.length, phase: g.phase }),
  };
  window.__TRAILER__ = api;
}
