// Deterministic capture hook for ?trailer=1. No clock, audio, storage or network.
import { T, rng } from './tuning.js';
import { Game } from './game.js';
import { Bot } from './bot.js';
import { KIND } from './eras.js';
import { addWingmen, stepWingmen } from './wingmen.js';

export async function boot(view) {
  try { await Promise.all([document.fonts.load('40px Russo'), document.fonts.load('700 16px Chakra')]); } catch {}
  let game, bot, manual = null, log = [], clock = 0;
  const STEP = 1 / T.stepHz;
  view.resize(innerWidth, innerHeight, 1);
  view.hideHud = true; view.keepText = true;

  function advance(dt) {
    const n = Math.max(1, Math.round(dt / STEP)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const inp = { ...bot.think(game, h), ...(manual || {}) };
      bot.input.roll = false;
      if (manual?.roll) manual = { ...manual, roll: false };
      stepWingmen(game, h);
      game.step(h, inp);
      for (const e of game.fx.splice(0)) {
        view.handle(game, e);
        log.push({ t: clock, type: e.type, x: e.x, y: e.y, k: e.k, v: e.v, mine: e.mine, hot: e.hot, px: game.p.x, py: game.p.y });
      }
    }
  }
  const ahead = (d, off = 0) => ({ x: game.p.x + Math.cos(game.p.a + off) * d, y: game.p.y + Math.sin(game.p.a + off) * d });

  const api = {
    get game() { return game; }, view,
    reset({ era = 0, seed = 1, wingmen = 0, boss = false, heading = 0, zoom = 1, warm = 0, x = 0, y = 0, skill = 1, greed = 1, quiet = false } = {}) {
      game = new Game({ seed, stage: era, god: true });
      Object.assign(game.p, { x, y, px: x, py: y, a: heading, mercy: 0 });
      game.syncPilot();
      const w = game.world;
      w.anchor.x = x; w.anchor.y = y;
      w.setPhase('wave'); w.quota = 9999;
      if (wingmen) { addWingmen(game, wingmen); w.quota = 9999; }
      if (boss) { w.spawnBoss(); if (typeof boss === 'number') w.boss.hp = Math.round(w.boss.max * boss); }
      if (quiet) api.hold();
      w.events.length = 0;
      bot = new Bot(seed + 1, { skill, greed });
      manual = null; log = []; clock = 0;
      view.reset(game); view.t = seed; view.zoomMul = zoom; view.zoom = (boss ? 0.9 : 1) * zoom; view.offset.x = view.offset.y = 0;
      view.fx.r = rng(seed * 31 + 7); view.sky.r = rng(seed + 99); view.sky.flash = 0; view.sky.boltT = 1.2;
      for (let t = 0; t < warm; t += 1 / 60) { advance(1 / 60); if (warm - t < 1.5) view.draw(game, 1 / 60); else view.fx.update(1 / 60); }
      log = [];
      view.draw(game, 0);
      return api.state();
    },
    squad(d = 520, off = 0) { return !!game.world.spawnSquad(ahead(d, off)); },
    spawn(kind = 'fighter', d = 500, off = 0) {
      const p = ahead(d, off);
      return !!game.world.spawn(KIND[kind], p.x, p.y, Math.atan2(game.p.y - p.y, game.p.x - p.x), { target: game.me, slip: 60 });
    },
    chute(d = 350, off = 0) { const p = ahead(d, off); game.world.spawnChute(0, p.x, p.y); },
    boss(frac = 1) { const w = game.world; w.enemies = []; w.squads.clear(); w.spawnBoss(); w.boss.hp = Math.max(1, Math.round(w.boss.max * frac)); },
    placeBoss(dx, dy, face = -1) { const b = game.world.boss; Object.assign(b, { x: game.p.x + dx, y: game.p.y + dy, face, a: face > 0 ? 0 : Math.PI, side: dy < 0 ? 1 : -1, turnT: 3 }); b.ox = dx; b.oy = dy; },
    formation(slots, fire) {
      (game.crew || []).forEach((c, i) => {
        c.mate.slot = slots ? slots[i % slots.length] : null; c.mate.slotFire = fire;
      });
    },
    overdrive(s = T.overdriveSec) { game.p.over = s; },
    input(o) { manual = o; },
    zoom(z, snap = false) { view.zoomMul = z; if (snap) view.zoom = z * (game.world.phase === 'boss' ? 0.9 : 1); },
    hold() { const w = game.world; w.spawnT = w.squadT = w.heavyT = w.aceT = w.rescueT = w.rockT = 1e9; },
    step(dt = 1 / 60, steps = 1) {
      for (let i = 0; i < steps; i++) { clock += dt; if (dt > 0) advance(dt); view.draw(game, dt); }
      return api.state();
    },
    events() { const l = log; log = []; return l; },
    state() {
      const w = game.world;
      return { time: clock, era: w.stage % 5, phase: w.phase, score: game.score, kills: game.stats.kills, rescues: game.stats.rescues,
        enemies: w.enemies.length, boss: w.boss ? w.boss.hp / w.boss.max : null, x: game.p.x, y: game.p.y, heading: game.p.a, wingmen: game.peers.size };
    },
  };
  api.reset();
  window.__TRAILER__ = api;
}
