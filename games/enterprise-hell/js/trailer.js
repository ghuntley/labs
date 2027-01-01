// Deterministic capture stage for ?trailer=1. No wall clock, audio, storage or network.
import { T } from './tuning.js';
import * as C from './content.js';
import * as B from './building.js';
import * as sim from './sim.js';
import * as art from './art.js';
import * as people from './people.js';
import * as F from './office.js';
import { World } from './sim.js';
import { Bot } from './bot.js';
import { UI, $ } from './ui.js';
import { LocalOffice } from './crew.js';
import { react } from './game.js';
import { cue } from './audio.js';
import { drawIcon } from './icons.js';

export function boot(view) {
  document.body.classList.add('capture');
  const st = document.createElement('style');
  st.textContent = '.capture *, .capture *::before, .capture *::after { animation: none !important; transition: none !important; caret-color: transparent; }';
  document.head.append(st);
  view.resize(innerWidth, innerHeight, 1);
  const G = { view, prefs: { motion: 0 }, touch: false, keyName: a => ({ act: 'E', leave: 'X', go: 'G', dash: 'Shift', left: 'A', right: 'D', up: 'W', down: 'S' }[a] ?? a), session: { status: 'live', others: 3, crew: null } };
  const ui = new UI(G);
  let w, bot, office, log = [], clock = 0, acc = 0, rate = 1, auto = false, each = null, timers = [], hud = true, quiet = false;

  const flush = fx => {
    const evs = w.events.splice(0);
    if (fx) for (const e of evs) {
      if (quiet && (e.type === 'note' || e.type === 'soon' || e.type === 'incident' || e.type === 'peerAsk')) continue;
      react(e, w, view, ui, null, {});
      const c = cue(e, w); log.push({ t: +clock.toFixed(4), type: e.type, cue: c ? c[0] : null, vol: c ? c[1] : 0, rate: c?.[2]?.rate ?? 1 });
    }
    return evs;
  };
  const tick = fx => {
    if (auto && bot) bot.update(T.stepSec);
    each?.(w, clock);
    w.step(T.stepSec); if (office && !w.dialog) office.step(T.stepSec); else if (office) office.crew.step(T.stepSec);
    return flush(fx);
  };
  const layout = () => { view.inset = hud && !view.fullBleed ? { l: 300, r: 0, t: 70, b: 40 } : { l: 0, r: 0, t: 0, b: 0 }; };

  const api = {
    // reset({seed, dept, start, look, day, rank, t, at, x, f, hud, crew, auto})
    reset({ seed = 7, dept = 0, start = 1, look = 0, day = 0, rank, t = 0, at = 0, x, f, event, hud: h = true, crew = 0, auto: a = false, calm = true, names } = {}) {
      w = new World({ seed, dept, start, look });
      if (rank != null) { w.s.rank = rank; w.s.promos = Math.max(0, rank - C.STARTS[start].rank); }
      if (day || event) { w.s.day = day; if (event) w.s.timeline[day] = event; w.s.tasks = []; w.startDay(day === 0); }
      if (calm) { w.s.plan = []; w.noAmbush = true; }
      if (t) api.skipTo(t);
      if (f != null) { w.s.p.f = f; w.lift.f = w.lift.y = f; } if (x != null) w.s.p.x = x;
      office = crew ? new LocalOffice(w, seed, crew) : null;
      if (office) { office.ref.incAt = 1e12; for (const b of office.bots) b.think = 1e9; if (names) office.bots.forEach((b, i) => { b.name = names[i] ?? b.name; office.crew.peers.get(b.id).name = b.name; }); G.session.crew = office.crew; G.session.others = crew; }
      bot = new Bot(w, { skill: 1 }); bot.think = 0.4; auto = a; w.pilot = a;
      Object.assign(view, { camOverride: null, overlay: null, skyU: undefined, fullBleed: false, noEdge: false, dockH: 0 });
      view.opts = { shake: 0.8, flash: 0.8, motion: 1, text: 1, hints: true, hud: h };
      view.bind(w); ui.bind(w); ui.closePanel(); ui.hint(null); ui.lk = null;
      log = []; clock = 0; acc = 0; rate = 1; each = null; timers = []; quiet = !a; hud = h;
      $('hud').hidden = !h; document.body.dataset.screen = 'play'; layout();
      w.events.length = 0;
      if (at) api.skip(at);
      view.snap = true; api.frame(0);
      return api.state();
    },
    skipTo(t) { w.s.t = t; for (const m of w.s.cal) { if (m.b <= t) { m.state = 'done'; m.warned = m.rang = true; } } for (const n of w.s.npcs) w.place(n); for (const k of w.s.tasks) { k.start = w.abs; k.due = w.abs + 400; } },
    skip(sec) { for (let i = 0; i < sec * 60; i++) tick(false); },
    frame(dt) {
      view.update(dt); ui.slow = 0; ui.dialog(); if (hud) ui.frame(dt);
      view.edge = null; view.draw();
    },
    step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) {
        clock += dt;
        for (const tm of timers) if (!tm.done && clock >= tm.at - 1e-6) { tm.done = true; tm.fn(w, view, api); flush(true); }
        acc += dt * rate; while (acc >= T.stepSec - 1e-9) { tick(true); acc -= T.stepSec; }
        if (i < n - 1) { view.update(dt * rate); if (hud) ui.frame(dt); } else api.frame(dt * rate);
      }
      return api.state();
    },
    at(sec, fn) { timers.push({ at: sec, fn }); return api; },
    act(fn) { const r = fn(w, view, api); flush(true); api.frame(0); return r; },
    each(fn) { each = fn; },
    auto(on) { auto = on; w.pilot = on; },
    input(x) { w.input.x = x; },
    press(a) { w.press(a); flush(true); },
    choose(i) { const r = w.choose(i); flush(true); api.frame(0); return r; },
    panel(k, arg) { if (k) ui.openPanel(k, arg); else ui.closePanel(); },
    hud(on) { hud = on; $('hud').hidden = !on; view.opts.hud = on; layout(); },
    cam(c) { view.camOverride = c; if (c?.snap) { view.snap = true; view.camera(0); } },
    rate(r) { rate = r; },
    overlay(fn) { view.overlay = fn; },
    quiet(q) { quiet = q; },
    // stage helpers
    ready(stage = 'work', i = 0) { const t = w.s.tasks[i] ?? w.assign(w.makeTask(1)); for (const n of t.needs) { w.learn(n, 'memory'); if (stage !== 'data') n.got = true; } if (stage === 'deliver') { t.work = t.need; t.signed = true; } w.events.length = 0; return t; },
    events() { const o = log; log = []; return o; },
    state() { return { t: +w.s.t.toFixed(3), x: Math.round(w.s.p.x), f: w.s.p.f, score: w.s.score, mode: w.mode, rank: w.s.rank, dialog: w.dialog?.kind ?? null, day: w.s.day }; },
    get w() { return w; }, get office() { return office; }, get clock() { return clock; }, get bot() { return bot; },
    view, ui, T, C, B, sim, art, people, F, drawIcon, G,
  };
  api.reset();
  window.__TRAILER__ = api;
}
