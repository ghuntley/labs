// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller steps frames by hand.
import { Game, blankInput } from './sim.js';
import { Pilot, Angler } from './bot.js';
import { Cues } from './cues.js';
import { T, F } from './tuning.js';
import { blankSave } from './save.js';
import * as I from './island.js';
import * as content from './content.js';
import * as foes from './foes.js';
import * as tide from './tide.js';
import * as cine from './cine.js';
import * as ui from './ui.js';
import * as synth from './synth.js';
import { rng } from './util.js';

export async function install({ view, hud, show, setGame }) {
  let g = null, pilot = null, npcs = [], cues = null, log = [], events = [], clock = 0, opts = {}, showHud = false, camFn = null, ear = null;
  hud.opts.hints = false; hud.opts.touch = false;
  document.body.classList.remove('touch');
  for (const k of document.querySelectorAll('kbd[data-k]')) k.textContent = { use: 'E', frenzy: 'F' }[k.dataset.k] || '';

  const frameOpts = (dt, extra) => ({ ...opts, ...(camFn ? { cam: camFn(clock, g, api) } : null), rdt: dt, ...extra });
  const dispatch = (quiet) => {
    const ev = g.events.splice(0);
    for (const e of ev) {
      view.event(e, g);
      if (showHud) hud.event(e, g);
      if (!quiet) { cues.event(e, g); events.push({ t: clock, type: e.type, gun: e.gun, id: e.f && e.f.sp >= 0 ? content.SPECIES[e.f.sp].id : e.id }); }
      api.onEvent?.(e, g, api);
    }
    return ev;
  };
  const advance = (dt, speed) => {
    const total = dt * speed, n = Math.max(1, Math.ceil(total * 60 - 1e-6)), h = total / n;
    let sim = 0;
    if (total > 0) for (let i = 0; i < n; i++) {
      let inp = pilot ? pilot.drive(g, h) : blankInput();
      if (api.script) inp = api.script(g, inp, clock, h) || inp;
      const d = g.step(h, inp); sim += d;
      for (const a of npcs) a.step(d);
    }
    return sim;
  };

  const api = {
    view, hud, T, F, I, content, foes, tide, cine, ui, synth, Game, Pilot, Angler, blankInput, show,
    get game() { return g; }, get pilot() { return pilot; }, get npcs() { return npcs; }, get clock() { return clock; }, get opts() { return opts; },
    script: null, onEvent: null,
    // cam: (t, game, api) => ({eye, at, fov}) ; script: (game, input, t, dt) => input
    setup({ seed = 7, at = null, save = {}, u = null, gun = null, coins = 0, god = true, pilot: po = {}, npcs: list = [], force = [], hud: withHud = false, hints = false,
      cam = null, o = {}, prep = null, before = null, script = null, onEvent = null, skip = 0, until = null, warm = 0.5, game: go = {}, net = '' } = {}) {
      Math.random = rng(seed * 31 + 5);
      const s = { ...blankSave(), ...save }; if (u) s.u = u.slice();
      if (gun !== null) { s.g = 31; s.w = gun; }
      if (coins) { s.c = coins; s.e = Math.max(s.e, coins); }
      g = new Game({ seed, save: s, at: at || undefined, god, skipIntro: true, noTide: true, ...go });
      g.force = force.slice();
      if (gun !== null) g.p.held = 'gun';
      pilot = po ? new Pilot({ shop: false, skill: 0.9, seed, home: at ? { x: at.x, z: at.z } : undefined, ...po }) : null;
      npcs = list.map((n, i) => { const a = new Angler(g, n.i ?? i, n); Object.assign(a, n.set || {}); return a; });
      cues = new Cues((name, gain, rate, delay, pan) => log.push({ t: clock + (delay || 0), name, gain, rate, pan }));
      log = []; events = []; clock = 0; opts = { ...o }; camFn = cam; showHud = withHud; api.net = net; api.script = null; api.onEvent = null; ear = { x: 0, z: 0, yaw: 0 };
      view.clear(); view.time = 30 + seed; view.keeper.t = 3; view.keeper.gest = null; view.vm.t = 0; view.vm.raise = 1; view.self = null;
      setGame(g); show('play'); hud.reset(); hud.opts.hints = hints;
      document.body.classList.toggle('cine', !withHud); document.body.dataset.screen = 'trailer';
      prep?.(g, api);
      let n = 0; const max = Math.round((until ? Math.max(skip, 60) : skip) * 60);
      while (n < max) { advance(1 / 60, 1); g.events.length = 0; n++; if (until && until(g, api)) break; }
      g.stop = 0; g.slow = 0;
      before?.(g, api); api.script = script; api.onEvent = onEvent;
      const lead = Math.round(warm * 60); clock = -lead / 60;
      api.dry(() => { view.frame(g, 0, frameOpts(0, { snapMood: true })); for (let i = 0; i < lead; i++) api.step(1 / 60, 1, true); });
      log = []; events = []; clock = 0; hud.shown = g.shownCoins;
      return api.state();
    },
    camera(fn) { camFn = fn; },
    dry(fn) { const r = view.render; view.render = () => {}; try { return fn(); } finally { view.render = r; } },
    step(dt = 1 / 60, speed = 1, quiet = false) {
      const y0 = g.p.yaw, p0 = g.p.pitch;
      const sim = advance(dt, speed);
      view.lookDX -= Math.atan2(Math.sin(g.p.yaw - y0), Math.cos(g.p.yaw - y0)); view.lookDY -= g.p.pitch - p0;
      const ev = dispatch(quiet);
      if (!quiet) cues.update(g, dt);
      view.frame(g, sim, frameOpts(dt));
      if (camFn) { const c = view.cam; ear.x = c.position.x; ear.z = c.position.z; ear.yaw = c.rotation.y - Math.PI; cues.ear = ear; cues.L = ear; } else cues.ear = null;
      if (showHud) hud.update(g, view, dt, api.net);
      // CSS animations follow the capture clock
      for (const an of document.getAnimations()) { if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000; }
      clock += dt;
      return ev.map(e => e.type);
    },
    shop(tab = 'tackle', line = '') {
      const act = { after: () => { dispatch(false); ui.buildShop(g, tab, act); } };
      ui.buildShop(g, tab, act); show('shop'); document.body.classList.remove('cine'); document.body.dataset.screen = 'trailer';
      document.getElementById('maesays').textContent = line; document.getElementById('bubble').className = 'on';
      document.activeElement?.blur?.();
    },
    cues: () => log, events: () => events,
    state: () => ({ t: +g.t.toFixed(4), x: +g.p.x.toFixed(3), z: +g.p.z.toFixed(3), line: g.line.st, held: g.p.held, coins: g.save.c, kills: g.stats.kills, shots: g.stats.shots, fish: g.fish.map(f => `${f.sp}:${f.st}`) }),
  };
  window.__TRAILER__ = api;
  return api;
}
