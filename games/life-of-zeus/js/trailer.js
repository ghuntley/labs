// Deterministic capture stage for ?trailer=1. No wall clock, audio, storage or network.
import { T } from './tuning.js';
import { createChapter, phaseIndex, SCRIPTS } from './chapters.js';
import { Bot } from './bot.js';
import { LocalRoom, makeBot } from './coop.js';
import * as content from './content.js';
import * as paint from './paint.js';
import * as rig from './rig.js';
import * as beasts from './beasts.js';
import * as props from './props.js';
import * as scenery from './scenery.js';
import * as util from './util.js';
import * as title from './title.js';

export function boot(view) {
  view.resize(innerWidth, innerHeight, 1);
  let world, bot, room = null, log = [], acc = 0, rate = 1, auto = true, clock = 0, scene = null, each = null;

  const flush = fx => {
    const evs = world.events; world.events = [];
    if (fx) for (const e of evs) {
      view.on(e);
      const x = e.x ?? e.h?.x ?? world.W / 2;
      log.push({ t: +clock.toFixed(4), type: e.type, mine: !e.h || e.h === world.me, x: +(x / world.W).toFixed(3), kind: e.kind, heavy: e.heavy, n: e.n, who: e.who, req: e.req, move: e.move, v: e.v, boss: !!e.f?.boss, obj: !!e.f?.objective, label: e.label });
    }
    return evs;
  };
  const tick = fx => { if (auto && bot) bot.update(T.stepSec); each?.(world, world.me, api); if (room) room.step(T.stepSec); else world.step(T.stepSec); return flush(fx); };
  const fresh = (hud, a) => {
    Object.assign(view, { cam: null, overlay: null, noBlink: true, hideMarks: !hud, mantle: 0, capY: 0, hint: null });
    view.opts = { shake: 0.7, flash: 0.8, motion: 1, hud, captions: true, captionsOnly: !hud, banners: false, text: 1, hints: false, numbers: hud };
    view.bind(world); log = []; acc = 0; rate = 1; auto = a; clock = 0; scene = null; each = null;
    flush(true); view.fade = 0; view.fadeCol = null; view.banner = null;
  };

  const api = {
    // reset({ ch, phase: 'cronus' | 1, seed, at, hud, auto, god, boons, x })
    reset({ ch = 0, phase = 0, seed = 7, at = 0, hud = true, auto: a = true, god = true, boons = [], x, score = 0, skill = 1, cp = null } = {}) {
      room = null;
      world = createChapter({ ch, phase: typeof phase === 'string' ? phaseIndex(ch, phase) : phase, seed, god, boons, score, cp });
      if (x != null) world.me.x = world.me.px = x;
      bot = new Bot(world, world.me, { skill, seed });
      fresh(hud, a);
      if (at) api.skip(at);
      view.camera(0); view.draw(1); return api.state();
    },
    coop({ seed = 5, bots = 3, at = 0, skipTo = 0, hud = true, names, god = 0 } = {}) {
      room = new LocalRoom({ seed, bots, names, god, skipTo: skipTo * 1000 });
      world = room.w; bot = makeBot(world, room.me, room.dir, 0); bot.skill = 0.9;
      fresh(hud, true);
      if (at) api.skip(at);
      view.camera(0); view.draw(1); return api.state();
    },
    skip(sec, warm = 1.2) {
      const n = Math.round(sec / T.stepSec), k = Math.round(Math.min(sec, warm) / T.stepSec);
      for (let i = 0; i < n; i++) { const fx = i >= n - k; if (i === n - k) { view.camX = null; view.snap = true; if (world.boss) world.boss.seenT = -10; } tick(fx); if (fx) view.update(T.stepSec); }
      log = []; view.shown = world.me.score; view.banner = null; view.fade = 0; view.fadeCol = null; view.flashA = 0;
      return api.state();
    },
    until(type, max = 30, test) {
      for (let i = 0; i < max / T.stepSec; i++) { const hit = tick(true).some(e => e.type === type && (!test || test(e))); view.update(T.stepSec); if (hit) { log = []; return true; } }
      return false;
    },
    step(dt = 1 / 60, n = 1) {
      for (let f = 0; f < n; f++) {
        clock += dt;
        if (!scene) { const sdt = dt * rate; acc += sdt; while (acc >= T.stepSec - 1e-9) { tick(true); acc -= T.stepSec; } view.update(sdt); }
      }
      api.draw(); return api.state();
    },
    draw() {
      if (scene) { const c = view.c; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.save(); scene(c, clock, view.w, view.h, api); c.restore(); return; }
      view.draw(clampA(acc / T.stepSec));
    },
    auto(on) { auto = on; if (!on) world.clearInput(world.me); },
    input(o) { auto = false; Object.assign(world.me.in, o); },
    press(a) { auto = false; const I = world.me.in; I[a + 'P'] = true; if (a === 'jump') I.jump = true; },
    act(fn) { const r = fn(world, world.me, view); flush(true); return r; },
    each(fn) { each = fn; },
    say(who, text, dur = 3) { world.sayNow(who, text, dur); },
    rate(r) { rate = r; },
    camera(c) { view.cam = c; },
    overlay(fn) { view.overlay = fn; },
    scene(fn) { scene = fn; clock = 0; },
    events() { const o = log; log = []; return o; },
    state() { const h = world.me; return { t: +world.t.toFixed(4), phase: world.dir?.phase.id ?? 'coop', x: Math.round(h.x), y: Math.round(h.y), hp: h.hp, score: h.score, foes: world.foes.length, boss: world.boss ? Math.round(world.boss.hp) : null, bossState: world.boss?.state }; },
    get world() { return world; }, get me() { return world.me; }, get room() { return room; }, get clock() { return clock; },
    view, T, SCRIPTS, lib: { ...util, ...content, ...paint, ...rig, ...beasts, ...props, ...scenery, ...title },
  };
  const clampA = a => (rate === 1 ? 1 : Math.min(1, Math.max(0, a)));
  api.reset({ ch: 3 });
  window.__TRAILER__ = api;
}
