// Deterministic capture stage for ?trailer=1. No wall clock, audio, storage or network.
import { T } from './tuning.js';
import { World, makePet } from './sim.js';
import { Bot } from './bot.js';
import { Fx } from './fx.js';
import { LocalRoom } from './party.js';
import { ICON, ICONS } from './content.js';
import * as egg from './egg.js';
import * as paint from './paint.js';
import { drawPet } from './petart.js';
import * as people from './people.js';
import * as props from './props.js';

export function boot(view) {
  view.resize(innerWidth, innerHeight, 1);
  view.btnSpace = 0;
  let world, me, bot, room = null, log = [], acc = 0, rate = 1, auto = true, clock = 0, scene = null, each = null;

  const flush = fx => {
    const evs = world.events; world.events = [];
    if (fx) for (const e of evs) {
      view.on(e);
      log.push({ t: clock, type: e.type, mine: !e.p || e.p === me, x: ((e.x ?? e.p?.x ?? world.W / 2) / world.W), kind: e.kind, who: e.who, n: e.n, v: e.v, horn: e.horn, caught: e.caught, steered: e.steered, mult: e.mult, label: e.label, air: e.air });
    }
    return evs;
  };
  const tick = fx => {
    if (auto && bot) bot.update(T.stepSec);
    each?.(world, me);
    if (room) room.step(T.stepSec); else world.step(T.stepSec);
    return flush(fx);
  };
  const fresh = seed => {
    Object.assign(view, { fx: new Fx(seed), time: 0, cam: null, overlay: null, hideNames: false, hideTags: false, hideGoals: false, muteWords: false, noGrip: false, bubbleSide: undefined, bubbleScale: 1, petScale: undefined, wordScale: 1, noBlink: true });
    view.opts = { shake: 0.8, flash: 1, hud: true, bubbles: true, text: 1, captions: true, motion: 1, hints: true };
    view.bind(world, me); log = []; acc = 0; rate = 1; auto = true; clock = 0; scene = null; each = null;
  };

  const api = {
    // reset({day, seed, muts, skin, hud, auto, calm, at, score})
    reset({ day = 0, seed = 7, muts = [], skin = 0, hud = true, auto: a = true, calm = false, at = 0, score = 0, x, god = true, manual = false, look = {} } = {}) {
      room = null; api.look(look, hud);
      world = new World({ seed, day, god, calm });
      world.endless = true;
      world.calmOwner = manual;
      me = world.add(makePet({ muts, skin, score, x: x ?? world.W / 2 }));
      bot = new Bot(world, me, { skill: 1, seed });
      fresh(seed); view.opts.hud = hud; auto = a;
      if (at) api.skip(at);
      view.draw(1); return api.state();
    },
    look({ bare, stageK, giantK } = {}, hud = true) { view.bare = bare ?? (hud ? null : [0.14, 0.86]); view.stageK = stageK; view.giantK = giantK; },
    party({ seed = 5, venue = 0, bots = 3, at = 0, hud = true, skin = 0, mut = 'ears', names, look = {} } = {}) {
      api.look(look, hud);
      room = new LocalRoom({ seed, venue, bots, skin, mut, names });
      world = room.w; me = room.me; bot = new Bot(world, me, { skill: 0.9, seed });
      fresh(seed); view.opts.hud = hud;
      if (at) api.skip(at);
      view.draw(1); return api.state();
    },
    skip(sec, warm = 1.5) {
      const n = Math.round(sec / T.stepSec), k = Math.round(Math.min(sec, warm) / T.stepSec);
      for (let i = 0; i < n; i++) { const fx = i >= n - k; tick(fx); if (fx && i % 2) view.update(1 / 60); }
      log = []; view.shown = me.score; view.banner = null; view.toasts = [];
    },
    until(type, max = 20) { for (let i = 0; i < max / T.stepSec; i++) { const hit = tick(true).some(e => e.type === type); if (i % 2) view.update(1 / 60); if (hit) return true; } return false; },
    step(dt = 1 / 60, n = 1) {
      for (let f = 0; f < n; f++) {
        clock += dt;
        if (!scene) {
          const sdt = dt * rate; acc += sdt;
          while (acc >= T.stepSec - 1e-9) { tick(true); acc -= T.stepSec; }
          view.update(sdt);
        }
      }
      api.draw(); return api.state();
    },
    draw() {
      if (scene) { const c = view.c; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.save(); scene(c, clock, view.w, view.h); c.restore(); return; }
      view.draw(Math.min(1, Math.max(0, acc / T.stepSec)));
    },
    // staging
    auto(on) { auto = on; if (!on) world.clearInput(me); },
    input(o) { auto = false; Object.assign(me.in, o); },
    press(a) { auto = false; if (a === 'jump') { me.in.jumpP = true; me.in.jump = true; } else me.in[a + 'P'] = true; },
    call(pick, fuse) { const o = world.owner; o.state = 'away'; o.rest = 0; world.jail = null; world.call(me); o.state = 'choose'; world.choose(); if (pick) { o.cursor = o.own = ICON[pick]; o.right = world.useful(me, pick); } if (fuse) o.fuse = o.fuseMax = fuse; o.stubbornAt = 0; o.resisted = true; view.cursorX = world.buttons[o.cursor].x; flush(true); },
    fire(id) { world.fire(ICON[id], me, 'hack'); flush(true); },
    bonk(id) { const b = world.buttons[ICON[id]]; b.cd = 0; world.bonk(b, me, 'head'); flush(true); },
    spawn(kind, x, y = T.floorY, o = {}) { return world.spawn(kind, x, y, o); },
    pest(kind, x) { const q = world.spawnPest(kind, x); flush(true); return q; },
    act(fn) { const r = fn(world, me, view); flush(true); return r; },
    each(fn) { each = fn; },
    say(text, who = world.owner.who, mood) { view.bubble = null; world.say(text, who, mood, 9); flush(true); },
    rate(r) { rate = r; },
    camera(c) { view.cam = c; },
    overlay(fn) { view.overlay = fn; },
    scene(fn) { scene = fn; clock = 0; },
    events() { const out = log; log = []; return out; },
    state() { return { t: +world.t.toFixed(4), x: Math.round(me.x), y: Math.round(me.y), score: me.score, owner: world.owner.state, cursor: world.owner.cursor, pets: world.pets.length, props: world.props.length }; },
    get world() { return world; }, get me() { return me; }, get room() { return room; }, get bot() { return bot; }, get clock() { return clock; },
    view, T, ICONS, art: { ...egg, ...paint, ...people, ...props, drawPet },
  };
  api.reset();
  window.__TRAILER__ = api;
}
