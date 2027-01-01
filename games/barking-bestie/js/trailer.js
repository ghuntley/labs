// Deterministic capture stage for ?trailer=1. No audio, storage, network or wall clock.
import { App } from './app.js';
import { LocalPack } from './crew.js';
import { Bot } from './bot.js';
import { stage } from './stage.js';
import { cue } from './cues.js';
import * as C from './content.js';
import * as sim from './sim.js';
import * as art from './art.js';
import * as chars from './chars.js';
import * as scenes from './scenes.js';
import * as viewMod from './view.js';
import * as packMod from './pack.js';
import * as combatMod from './combat.js';
import * as bossMod from './bosses.js';
import { T, F } from './tuning.js';

export function direct(view, prefs, progress) {
  document.body.classList.add('capture');
  const css = document.createElement('style'); css.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent} #toasts{display:none}'; document.head.append(css);
  let log = [], clock = 0, rate = 1, timers = [], each = null;
  const sound = { play() {}, music() {}, mix() {}, event() { return null; } };
  const session = { local: null, status: 'live', others: 0, get crew() { return this.local?.crew ?? null; }, start(g, _, seed) { this.local = new LocalPack(g, seed ?? 3, this.n ?? 3); this.local.crew.live = true; this.others = this.local.bots.length; for (const b of this.local.bots) b.t = 1e9; this.local.ref.next = 1e12; }, stop() { this.local = null; }, step(dt) { this.local?.step(dt); }, setOnline() {}, pause() {}, resume() {} };
  const app = new App({ view, sound, prefs: { ...prefs, hints: false, shake: 0.8, flash: 0.8 }, savePrefs() {}, progress, session, store: null, opts: { capture: true, nosave: true, offline: true } });
  const pump = app.pump.bind(app);
  app.pump = () => { if (app.g) for (const e of app.g.ev) { const c = cue(e, app.g); log.push({ t: +clock.toFixed(4), type: e.type, src: e.src, kind: e.kind, cue: c?.[0] ?? null, vol: c?.[1] ?? 0 }); } pump(); };
  view.q = 1;

  const api = {
    app, view, session, C, sim, art, chars, scenes, T, F, V: viewMod, P: packMod, K: combatMod, bosses: bossMod,
    // reset({stage, seed, pack, tab, ui, auto, ...presetOverrides})
    reset({ stage: st = 'mid', seed = 5, pack = 3, tab = 'train', ui = true, auto = false, ...o } = {}) {
      app.closeModal(true); session.n = pack; log = []; clock = 0; rate = 1; timers = []; each = null;
      Object.assign(view, { overlay: null, camLock: null, forceRun: null, hidePack: !pack, letterbox: undefined, spread: 0, forceSet: undefined, noLoc: false, packNames: false, dogSink: 0, inset: null, t: 0, behind: null, front: null, dogPose: null, hideDog: false, noFore: false, dogScale: 1, shift: 0, hero: null });
      view.o.shake = view.o.flash = 0.8;
      document.body.classList.toggle('cine', !ui);
      const g = stage(st, { seed, ...o }); app.opts.seed = seed; app.begin(g); app.akey = null;
      view.o.hud = ui; view.noBanner = !ui; view.o.numbers = true;
      app.bot = auto ? new Bot(g, { active: true, noRebirth: true, ...(auto === true ? {} : auto) }) : null;
      if (app.bot && !auto.think) app.bot.think = () => {};
      app.open(tab); app.layout(); api.step(1 / 60, 1);
      return api.state();
    },
    skip(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) api.frame(1 / 60, i === n - 1); log = []; },
    frame(dt, draw = true) {
      clock += dt;
      for (const t of timers) if (!t.done && clock >= t.at - 1e-6) { t.done = true; t.fn(app.g, api); app.pump(); }
      each?.(app.g, clock, api);
      const d = view.draw; if (!draw) view.draw = () => {};
      const ts = view.timeScale.bind(view); if (rate !== 1) view.timeScale = x => ts(x) * rate;
      app.frame(dt); view.draw = d; delete view.timeScale;
      if (draw) app.refresh();
    },
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) api.frame(dt, i === n - 1); return api.state(); },
    at(sec, fn) { timers.push({ at: clock + sec, fn }); return api; },
    do(fn) { const r = fn(app.g, api); if (app.g.dirty) app.g.calc(); app.pump(); app.refresh(true); return r; },
    each(fn) { each = fn; },
    act(a) { app.act(a); },
    tab(id) { app.open(id); },
    cam(c) { view.camLock = c; if (c?.snap) view.update(0.001, 0.001); },
    rate(r) { rate = r; },
    ui(on) { document.body.classList.toggle('cine', !on); view.o.hud = on; app.layout(); },
    overlay(fn) { view.overlay = fn; },
    spawn(o = {}) { const g = app.g; g.spawn(); Object.assign(g.a.foe, o); if (o.hp) g.a.foe.max = o.max ?? o.hp; app.pump(); return g.a.foe; },
    events() { const o = log; log = []; return o; },
    state() { const g = app.g; return { t: +g.s.time.toFixed(3), mode: g.a.mode, boss: g.s.boss, kills: g.s.n.kills, hp: +g.a.hp.toFixed(4), foe: g.a.foe?.name ?? null, scene: view.scene }; },
    get g() { return app.g; },
  };
  api.reset();
  window.__TRAILER__ = api;
}
