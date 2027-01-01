// Deterministic capture stage for ?trailer=1. No clock, audio, storage or network.
import { T } from './tuning.js';
import { World, makeBird } from './sim.js';
import { Bot } from './bot.js';
import { Fx } from './fx.js';
import { scenery } from './scenery.js';
import { RIVALS } from './content.js';

export async function boot(view) {
  try { await document.fonts.load('40px "Lilita One"'); } catch {}
  for (let i = 0; i < 4; i++) scenery(i);
  view.resize(innerWidth, innerHeight, 1);
  let world, me, bots = [], log = [], acc = 0, auto = true, timeScale = 1, warming = false;

  const api = {
    // reset({seed, venue, rivals, at, skin, hat, hud, greed})
    reset({ seed = 7, venue = 0, rivals = 0, at = 0, skin = 0, hat = 0, hud = true, greed = 1, mortal = 0.03, perVenue = 12, names = true } = {}) {
      world = new World({ seed, battle: rivals > 0, biome0: venue, perBiome: perVenue, teach: false });
      if (rivals > 0) world.course.length = Infinity;
      me = world.add(makeBird(0, { skin, hat, name: 'You', color: 0, slot: 0 }));
      bots = [new Bot(world, me, { greed, seed, dusty: rivals > 0 })];
      for (let i = 1; i <= rivals; i++) {
        const b = world.add(makeBird(i, { skin: (skin + i) % 7, hat: (i * 3) % 8, name: RIVALS[(i - 1) % RIVALS.length], color: i, slot: i, seed: i }));
        b.y = b.py = 180 + ((i * 97) % 280);
        bots.push(new Bot(world, b, { skill: 0.7, greed: 0.8, seed: seed + i, mortal, dusty: true }));
      }
      view.fx = new Fx(seed);
      view.time = 0; view.cam = null; view.overlay = null; view.bare = false; view.still = false; view.quiet = false;
      view.hideNames = !names; view.hud = hud; view.best = 0;
      auto = true; acc = 0; timeScale = 1;
      view.bind(world, me);
      view.finishX = 0;
      if (at > 0) api.skip(at);
      log = [];
      view.shown = me.score;
      view.draw(1);
      return api.state();
    },
    // Fast-forward without effects, then let effects warm up.
    skip(sec, warm = 1) {
      const run = (s, fx) => { for (let i = 0; i < Math.round(s / T.stepSec); i++) tick(fx); };
      run(Math.max(0, sec - warm), false);
      view.enterBiome(world.course.biomeOf(me.next), true); view.fade = 1;
      world.events = [];
      warming = true; run(Math.min(sec, warm), true); warming = false;
      view.banner = null; view.shown = me.score; log = [];
    },
    // Run on until the lead bird causes an event of this type.
    until(type, max = 30) {
      let hit = false;
      warming = true;
      for (let i = 0; i < max / T.stepSec && !hit; i++) hit = tick(true).some(e => e.type === type && e.b === me);
      warming = false;
      return hit;
    },
    step(dt = 1 / 60) {
      const sdt = dt * timeScale;
      acc += sdt;
      if (world.frozen) acc = T.stepSec * 0.999;
      else while (acc >= T.stepSec - 1e-9) { tick(true); acc -= T.stepSec; }
      view.update(sdt, dt);
      view.banner = view.keepBanner ? view.banner : null;
      view.draw(Math.min(1, Math.max(0, acc / T.stepSec)));
      return api.state();
    },
    auto(on) { auto = on; if (!on) world.release(me); },
    press() { auto = false; world.press(me); flush(true); },
    release() { world.release(me); flush(true); },
    tap() { api.press(); api.release(); },
    rip() { me.gas = T.gasMax; world.burst(me); flush(true); },
    give(kind) { world.take(me, { kind, x: me.x, y: me.y, id: -1 }); flush(true); },
    crash() { auto = false; me.shield = false; me.inferno = 0; me.mercy = 0; world.crash(me, 'bottom'); flush(true); },
    speed(s) { timeScale = s; },
    hold(on) { world.frozen = view.still = on; for (const b of world.birds) { b.px = b.x; b.py = b.y; } },
    pose(o, i = 0) { Object.assign(view.A(world.birds[i]), o); },
    camera(c) { view.cam = c; },
    events() { const out = log; log = []; return out; },
    state() {
      return { t: world.t, x: me.x, y: me.y, vy: me.vy, score: me.score, gates: me.gates, alive: me.alive, ripping: me.ripping, gas: me.gas, venue: view.biome, birds: world.birds.length };
    },
    get world() { return world; }, get me() { return me; }, get bots() { return bots; }, view,
  };
  function flush(fx) {
    const evs = world.events; world.events = [];
    if (fx) for (const e of evs) {
      view.on(e);
      log.push({ t: world.t, type: e.type, mine: e.b === me, x: e.x - me.x, chain: e.chain ?? 0, skin: e.b.skin });
    }
    return evs;
  }
  function tick(fx) {
    for (const b of bots) if (b.b !== me || auto) b.update(T.stepSec);
    world.step(T.stepSec);
    if (fx && Math.round(world.t / T.stepSec) % 2 === 0 && warming) view.update(T.stepSec * 2);
    return flush(fx);
  }
  api.reset();
  window.__TRAILER__ = api;
}
