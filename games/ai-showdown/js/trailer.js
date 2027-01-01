// Deterministic capture hook for ?trailer=1. No audio output, no network,
// no wall clock: the caller steps the real simulation and renderer.
import { T } from './tuning.js';
import * as rules from './rules.js';
import { Match, MOOD } from './sim.js';
import * as ai from './ai.js';
import { View } from './view.js';
import { Cues } from './cues.js';
import * as scenes from './scenes.js';
import * as paint from './paint.js';
import * as chars from './chars.js';
import * as props from './props.js';
import * as synth from './synth.js';

export async function boot(cv) {
  document.body.classList.add('trailer');
  try { await Promise.all([document.fonts.load('40px Bungee'), document.fonts.load('800 20px Rubik'), document.fonts.load('500 20px Rubik')]); } catch { /* fallback fonts */ }
  const prefs = { shake: 0.6, flash: 1, motion: 1, hints: false };
  const view = new View(cv, prefs);
  view.resize(innerWidth, innerHeight, 1, false);
  view.detail = Number(new URLSearchParams(location.search).get('detail')) || undefined;
  let m = null, me = null, cues = new Cues(), log = [], clock = 0, script = [], scene = null, auto = true;

  const api = {
    view, T, rules, ai, MOOD, scenes, paint, chars, props, synth,
    get m() { return m; }, get me() { return me; },
    reset(o = {}) {
      m = new Match({ seed: o.seed ?? 1, venue: o.venue ?? 0, countdown: o.countdown ?? 0, coop: !!o.crew, quiet: !!o.quiet, noSpawn: !!o.noSpawn, target: o.target });
      me = m.addPlayer(1, { perks: o.perks ?? [], look: o.look ?? 0 });
      me.ai.skill = o.skill ?? 0.9; me.ai.quota = o.quota;
      const names = ['', 'Turbo Otter', 'Cosmic Yeti', 'Sneaky Wombat'];
      for (let i = 1; i < (o.crew ?? 1); i++) { const b = m.addPlayer(i + 1, { bot: true, name: names[i], look: i + 1 }); b.ai.skill = 0.7; }
      if (o.helpers !== undefined) m.setHelpers(o.helpers);
      view.reset(m, me); view.t = o.t ?? 0; view.taught = {};
      for (let k = 0; k < 6; k++) view.taught['mv' + k] = 1;
      view.hud = o.hud ?? true; view.cam = { x: 0.5, y: 0.5, zoom: 1, rot: 0 };
      view.overlay = view.post = null; view.noBubbles = !!o.quietTalk; view.hideWords = false; view.net = null; view.noCount = false; view.crewList = true; view.noNames = false; view.runScore = undefined; view.roundLabel = undefined;
      view.hitStop = view.slow = 0;
      cues = new Cues(); log = []; script = []; scene = null; auto = o.auto ?? true; clock = 0;
      api.speed = 1; api.follow = null; api.each = null;
      if (o.skip) api.skip(o.skip);
      return api.state();
    },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    auto(on) { auto = on; if (!on) m.clearInput(me); },
    scene(fn) { scene = fn; clock = 0; script = []; api.each = null; },
    skip(sec) {
      for (let i = 0; i < Math.round(sec * 60); i++) { tick(); m.events.length = 0; view.update(T.stepSec); }
      view.shown = [...m.score]; view.held = [0, 0]; view.fx.reset(m.seed); view.banner = view.callout = null; view.bubbles = [];
    },
    step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) {
        while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
        api.each?.(api, clock, dt);
        if (scene) { clock += dt; continue; }
        else if (m) {
          const sdt = dt * api.speed;
          // Sub-steps keep slow motion smooth.
          const parts = Math.max(1, Math.ceil(sdt / T.stepSec - 1e-6));
          for (let j = 0; j < parts && sdt > 0; j++) { tick(sdt / parts); drain(); }
          drain();
          view.hitStop = view.slow = 0;
          view.update(sdt, dt);
          if (api.follow) {
            const f = api.follow, b = f.target ?? me;
            if (f.x === undefined || f.snap) { f.x = b.x; f.y = b.y; f.snap = false; }
            const k = 1 - Math.exp(-(f.k ?? 6) * dt);
            f.x += (b.x - f.x) * k; f.y += (b.y - f.y) * k;
            view.cam.follow = f;
          }
        }
        clock += dt;
      }
      if (scene) { view.c.setTransform(1, 0, 0, 1, 0, 0); view.c.globalAlpha = 1; view.c.globalCompositeOperation = 'source-over'; scene(view.c, clock, view); }
      else if (m) view.draw();
      return api.state();
    },
    give(b, n, k = rules.GPU) { for (let i = 0; i < n; i++) m.loadUp(b, k); },
    place(b, x, y) { b.x = x; b.y = y; b.vx = b.vy = 0; },
    move(x, y) { auto = false; me.ix = x; me.iy = y; },
    boost() { return m.tryBoost(me); },
    post(x, y) { me.postCd = 0; me.aim = x === undefined ? null : { x, y }; const r = m.tryPost(me); me.aim = null; return r; },
    cast(k, p = me) { m.moves = Math.max(1, m.moves); return ai.cast(m, k, p); },
    events() { const out = log; log = []; return out; },
    state() { return m && { t: +m.t.toFixed(4), a: m.score[0], b: m.score[1], x: Math.round(me.x), y: Math.round(me.y), load: me.load, items: m.items.length, over: m.over }; },
  };
  function tick(h = T.stepSec) {
    if (auto && m.t >= 0 && !m.over) ai.driveBot(m, me, h);
    m.step(h);
  }
  function drain() {
    for (const e of m.events) {
      view.handle(e);
      log.push({ at: clock, type: e.type, mine: e.id === me.id, k: e.k, cues: cues.map(e, m, me) });
    }
    m.events.length = 0;
  }
  view.onClink = () => { const c = cues.clink(clock); if (c) log.push({ at: clock, type: 'clink', cues: [c] }); };
  window.__TRAILER__ = api;
}
