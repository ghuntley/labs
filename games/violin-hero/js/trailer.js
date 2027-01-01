// Deterministic capture stage for ?trailer=1. No clock, audio, storage or network.
import { SONGS } from './songs.js';
import { compile } from './score.js';
import { buildChart } from './chart.js';
import { Engine } from './engine.js';
import { Bot } from './bot.js';
import { Stage, MARKS, BAND } from './stage.js';
import { Fx } from './fx.js';
import { Ensemble } from './ensemble.js';
import { LOOKS } from './cast.js';

export async function boot(view) {
  document.body.classList.add('capture');
  try { await Promise.all(['italic 800 40px "Barlow Condensed"', '600 20px "Barlow Condensed"', 'italic 900 40px "Playfair Display"'].map(f => document.fonts.load(f))); } catch { /* fallbacks */ }
  view.resize(innerWidth, innerHeight, 1);
  let e, bot, sc, ens = null, t = 0, log = [], quiet = false, speed = 1;

  const handle = ev => {
    if (quiet && !['crescOn', 'crescOff'].includes(ev.type)) return;
    view.on(ev);
    if (!quiet) log.push({ t: +t.toFixed(4), type: ev.type, grade: ev.grade, kind: ev.n?.kind, lane: ev.n?.lane, dir: ev.n?.played });
  };
  const tick = (dt, draw = true) => {
    t += dt;
    if (e) { bot.update(t); e.update(t); }
    if (ens) { ens.update(dt, e); ens.present(view, e); }
    view.update(dt, t);
    if (draw) view.draw(t);
  };
  const api = {
    songs: SONGS.map(s => s.id),
    // setup({song, level, at, look, mates, auto, hud, highway, marks, skill})
    setup({ song = 0, level = 2, at = 0, look = 0, mates = 0, auto = false, hud = true, highway = true, marks, skill = 1, seed = 4, warm = 1.5, charge = 0, layout = null, eager = false } = {}) {
      const si = typeof song === 'string' ? SONGS.findIndex(s => s.id === song) : song;
      sc = compile(SONGS[si]);
      view.stage = new Stage(seed); view.stage.soft = 4096; view.fx = new Fx(seed); view.overlay = null; view.fullStage = false; view.hideHw = !highway;
      view.hwOverride = layout; view.applyOpts({ hud, keys: false, touch: false, hints: false, shake: 1, flash: 1, motion: 1, quality: 1 });
      ens = null; speed = 1; t = -1;
      e = new Engine(buildChart(sc, level), { auto, noFail: true, on: handle });
      bot = new Bot(e, { skill, seed, crescendo: eager }); bot.eager = eager;
      let looks = [look];
      if (mates) {
        ens = new Ensemble({ song: si, level, look, now: () => 1e6 + t * 1000, seed, onEvent: ev => { if (ev.type === 'tutti' && !quiet) { view.say('TUTTI!', 'The whole quartet scores ×1.5', '#ffd45e', 1.8, true); view.stage.fireworks(6, 'fire'); log.push({ t, type: 'tutti' }); } } });
        ens.w.start = ens.start = 1e6; ens.w.end = 1e6 + sc.length * 1000 + 2500; ens.bots = ens.bots.slice(0, mates);
        looks = [look, ...ens.bots.map(b => b.look)];
      }
      view.bind(e, sc, { looks, marks });
      view.stage.camLock = null;
      quiet = true; t = Math.min(0, at) - 0.5;
      const pre = at - warm;
      while (t < pre) { const d = Math.min(0.05, pre - t); t += d; bot.update(t); e.update(t); if (ens) ens.update(d, e); }
      if (charge) e.charge = charge;
      view.sec = -1; view.lastStar = e.stars; view.shown = e.score;
      quiet = false;
      for (let x = 0; x < warm; x += 1 / 30) tick(1 / 30, x > warm - 0.1);
      view.banner = null; view.section = null; view.callouts = []; view.shown = e.score;
      log = []; view.draw(t);
      return api.state();
    },
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt * speed, i === n - 1); return api.state(); },
    speed(s) { speed = s; },
    crescendo() { e.charge = 1; return e.crescendo(t); },
    tutti() { if (ens) { ens.w.tutti = ens.now() + 12000; ens.w.harm = 0; } },
    camera(c) { view.stage.camLock = c; },
    marks(name, list, band) { if (list) MARKS[name] = list; if (band) BAND[name] = band; view.stage.marks = name; },
    pyro(kind = 'fire', n = 6) { view.stage.fireworks(n, kind, 1.2); },
    confetti(n) { view.stage.confetti(n); },
    say(a, b, c) { view.say(a, b, c, 1.8, true); },
    events() { const o = log; log = []; return o; },
    state() { return e ? { t: +t.toFixed(4), score: e.score, combo: e.combo, hits: e.hits, cresc: e.cresc, charge: +e.charge.toFixed(3), song: sc.id, cast: view.stage.cast.length } : null; },
    get engine() { return e; }, get score() { return sc; }, get ensemble() { return ens; }, get bot() { return bot; }, view, LOOKS,
  };
  api.setup({ at: 20, warm: 0.2 });
  window.__TRAILER__ = api;
}
