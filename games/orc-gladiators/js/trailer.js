// Deterministic capture hook, loaded only with ?trailer=1. No clock, audio or network.
import * as THREE from 'three';
import { Arena } from './sim.js';
import { Game, noInput } from './game.js';
import { Cues } from './cues.js';
import { T, F } from './tuning.js';
import * as data from './data.js';
import { botShop } from './bots.js';
import { COL } from './fx.js';
import { moodForWave, MOODS } from './sky.js';

export function install({ view, stage, hud, show, setGame }) {
  let g = null, cues = null, log = [], events = [], clock = 0, withHud = false, frozen = false;
  const reseed = s => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  hud.opts.hints = false; hud.opts.captions = false;

  const advance = (dt, speed) => {
    const sdt = dt * speed;
    api.script?.(g, clock, api);
    const ev = frozen ? (g.drain(), g.out.splice(0)) : g.update(sdt, api.input || noInput(), view.cam.yaw);
    view.handle(ev); if (withHud) hud.handle(ev, view);
    for (const c of cues.frame(g, ev, sdt, view.cam.yaw)) log.push({ t: +clock.toFixed(4), ...c });
    for (const e of ev) events.push({ t: +clock.toFixed(4), ...e });
    view.slow = 0;
    view.update(sdt, sdt);
    if (withHud) {
      hud.update(dt, view, api.net || '');
      for (const an of document.getAnimations()) { if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000; if (an.effect?.getComputedTiming().progress === 1 || an.currentTime >= an.effect?.getComputedTiming().endTime) { if (an.effect.target?.classList.contains('toast')) an.effect.target.remove(); } }
    }
    clock += dt;
    return ev;
  };

  const api = {
    THREE, view, stage, hud, T, F, data, COL, MOODS, Arena, botShop,
    get game() { return g; }, get sim() { return g.sim; }, get me() { return g.me; }, get clock() { return clock; },
    script: null, input: null, net: '',
    /** Stage a fight. `skip` seconds run unseen, the last `warm` of them with effects alive. */
    setup({ wave = 0, variant = 0, cls = 0, seed = 7, skip = 0, warm = 1, hud: h = false, cam = null, mood = null, fight = true, god = true, tier = null, pilot = true, party = 4, prep = null, before = null, script = null, still = false, tele = 0.5, name = 'Gorrak' } = {}) {
      reseed(seed * 977 + wave);
      const sim = new Arena({ seed, wave, party, diff: 1 }); sim.plan[wave] = variant; sim.lapse = 0;
      const me = sim.addHero(cls, { name, pilot }); me.skin = 0; botShop(sim, me); sim.fillBots();
      sim.heroes.forEach((o, i) => { o.skin = (i * 2 + cls) % 6; if (god) o.guard = 0.15; if (tier !== null) { o.weapon = o.armorR = [0, 3, 6][tier]; sim.recalc(o); o.hp = o.maxHp; } });
      if (fight) sim.startWave(); else sim.phaseT = 999;
      g = new Game(sim, me); g.teleAt = id => view.seen?.get(id); g.catchUp = 10;
      prep?.(g, api);
      const quiet = Math.max(0, skip - warm), lead = Math.min(skip, warm);
      for (let t = 0; t < quiet; t += 0.05) { sim.step(0.05); sim.events.length = 0; }
      sim.events.length = 0; g.snapshot();
      cues = new Cues(seed); withHud = h; frozen = still; api.script = null; api.input = null;
      setGame(g); show('play'); document.body.classList.toggle('cine', !h);
      view.cine = !h; view.cineTele = tele; view.override = null; view.bind(g); view.time = 10; stage.time = 30 + seed;
      view.cam.want = view.cam.dist = T.camDistM; view.cam.manual = 0; view.cam.autoFollow = true; view.cam.real = undefined;
      stage.setMood(mood || moodForWave(wave), true);
      if (stage.post) Object.assign(stage.post.params, { dof: 0, focus: 10, desat: 0, hurt: 0, bars: 0, fade: 0 });
      stage.camera.fov = T.camFovDeg; stage.camera.updateProjectionMatrix();
      for (const gt of view.world.gates) gt.open = gt.want = 0;
      hud.reset(g);
      view.override = cam;
      before?.(g, api);
      view.update(0.001, 0.001);
      api.script = script; clock = -lead;
      for (let i = 0; i < Math.round(lead * 30); i++) advance(1 / 30, 1);
      log = []; events = []; clock = 0;
      return api.state();
    },
    camera(fn) { view.override = fn; },
    freeze(on = true) { frozen = on; },
    step(dt = 1 / 60, speed = 1, draw = true) { const ev = advance(dt, speed); if (draw) view.render(); return ev.map(e => e.e); },
    dry(sec, fps = 30) { for (let i = 0; i < Math.round(sec * fps); i++) advance(1 / fps, 1); return api.state(); },
    cues: () => log, events: () => events,
    state: () => ({ t: +g.sim.t.toFixed(3), phase: g.sim.phase, x: +g.me.x.toFixed(3), z: +g.me.z.toFixed(3), foes: g.sim.foes.length, hp: g.me.hp, kills: g.sim.stats.kills, boss: g.sim.boss ? g.sim.unit(g.sim.boss)?.hp : 0 }),
  };
  window.__TRAILER__ = api;
  return api;
}
