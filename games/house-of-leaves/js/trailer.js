// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller steps frames by hand.
import { Sim, noInput } from './sim.js';
import { Pilot } from './pilot.js';
import { cuesFor, moodFor } from './audio.js';
import { makeSynth } from './synth.js';
import { CHAPTERS, SCENES } from './story/index.js';
import * as D from './story/dsl.js';
import * as util from './util.js';
import * as Piece from './pieces.js';
import { anchor } from './maps.js';
import { T, FOES } from './tuning.js';
import { CAST } from './cast.js';

export async function install({ view, hud }) {
  let g = null, pilot = null, log = [], events = [], clock = 0, showHud = false, still = false;
  hud.opts.hints = false;
  await Promise.all(['400 40px Garamond', '600 40px Garamond', 'italic 400 40px Garamond', '400 20px Typed'].map(f => document.fonts?.load(f).catch(() => {})));
  const find = k => (typeof k === 'object' ? { key: 'custom', id: 0, ch: 0, k: 0, ...D.scene('custom', k) } : SCENES.find(s => s.key === k || s.title === k));
  const input = dt => { const I = still ? noInput() : pilot.input(g, dt); return (api.script && api.script(g, I, clock, dt)) || I; };
  const api = {
    view, hud, T, FOES, CAST, D, util, Piece, CHAPTERS, SCENES, anchor, noInput, makeSynth, moodFor,
    get sim() { return g; }, get clock() { return clock; }, get pilot() { return pilot; },
    script: null,
    // scene: 'VII.2' or a scene object. step: objective to start from. at: [anchor, dx, dz, yawDeg]
    async setup({ scene = 'VII.2', step = 0, at = null, skip = 0, warm = 0.5, hud: withHud = false, cam = null, god = true, prep = null, script = null, idle = false, seed = 7, lines = false, perks = {}, clean = false, extra = [] } = {}) {
      const sc = find(scene); if (!sc) throw new Error('no scene ' + scene);
      Math.random = util.rng(seed);
      await view.preload(sc);
      if (extra.length) await view.preload({ who: 'navy', steps: [], foes: extra.join(' ') });
      g = new Sim(sc, { god, perks });
      if (step > 0) g.remoteStep(step - 1);
      if (at) { const a = anchor(g.L, at[0]); g.place(a.x + (at[1] || 0), a.z + (at[2] || 0)); if (at[3] !== undefined) g.p.yaw = at[3] * Math.PI / 180; }
      pilot = new Pilot(); still = idle; showHud = withHud; log = []; events = []; clock = 0; api.script = null;
      g.events.length = 0;
      for (let i = 0; i < Math.round(skip * 60); i++) { g.update(1 / 60, pilot.input(g, 1 / 60)); g.events.length = 0; }
      if (!lines) { g.queue.length = 0; g.line = null; g.say = () => {}; }
      Object.assign(view, { override: cam, extra: null, hideHero: false, clean, time: 5 + seed, fadeHold: 0, autoK: 0.6 });
      view.opts.shake = 0.6; view.opts.flash = 0.6;
      view.load(g); view.cam.cur = T.camDistM;
      document.getElementById('hud').hidden = !withHud; document.body.classList.toggle('cine', !withHud);
      hud.reset(g, CHAPTERS[sc.ch]?.title || '');
      if (g.step) hud.handle(g, [{ type: 'step', step: g.step }]);
      prep?.(g, api);
      api.script = script;
      const lead = Math.round(warm * 60); clock = -lead / 60;
      api.dry(() => { for (let i = 0; i < lead; i++) api.step(1 / 60); });
      log = []; events = []; clock = 0;
      return api.state();
    },
    camera(fn) { view.override = fn; },
    dry(fn) { const r = view.R.render; view.R.render = () => {}; try { return fn(); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const simDt = dt * speed, n = Math.max(1, Math.ceil(simDt * 60 - 1e-6)), held = g.stop > 0;
      if (simDt > 0) for (let i = 0; i < n; i++) g.update(simDt / n, input(simDt / n));
      const ev = g.events.splice(0);
      view.handle(g, ev); if (showHud) hud.handle(g, ev);
      for (const e of ev) { events.push({ t: clock, type: e.type }); for (const [name, v, k, x, , delay] of cuesFor(e, g)) log.push({ t: clock + (delay || 0), name, v, k: k || 1, x }); }
      view.draw(g, held ? simDt * 0.1 : g.slow > 0 ? simDt * T.perfectSlowScale : simDt, dt);
      if (showHud) {
        hud.update(g, view, dt, { score: g.stats.score, pages: '', net: '', live: false, roster: [], beacon: 0, join: '' });
        for (const an of document.getAnimations()) { if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000; }
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log, events: () => events,
    state: () => ({ key: g.scene.key, t: +g.t.toFixed(3), step: g.si, x: +g.p.x.toFixed(3), y: +g.p.y.toFixed(3), z: +g.p.z.toFixed(3), yaw: +g.p.yaw.toFixed(3), st: g.p.st, foes: g.foes.filter(f => !f.dead).map(f => `${f.k}:${f.st}`) }),
  };
  window.__TRAILER__ = api;
  return api;
}
