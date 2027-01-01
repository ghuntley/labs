// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller steps frames by hand.
import { Game, noInput } from './game.js';
import { Pilot, Echo } from './pilot.js';
import { Cues } from './cues.js';
import { T, F } from './tuning.js';
import { world, regionAt } from './world.js';
import { blankSave } from './save.js';
import { STAGE } from './gfx/level.js';
import * as cine from './cine.js';

export async function install({ view, hud, show, setGame, handle }) {
  let g = null, pilot = null, cues = null, log = [], clock = 0, showHud = false, frozen = false, events = [];
  hud.opts.hints = false;
  await Promise.all(['800 40px Cond', '600 40px Cond', '12px Pix', 'italic 20px Serif', '20px Term', '500 16px Body'].map(f => document.fonts?.load(f).catch(() => {})));

  const input = dt => {
    let inp = frozen ? noInput() : pilot.input(g, dt);
    if (api.script) inp = api.script(g, inp, clock) || inp;
    return inp;
  };
  const api = {
    view, hud, T, F, world, cine, STAGE, noInput, Echo,
    get game() { return g; },
    get pilot() { return pilot; },
    get clock() { return clock; },
    // script(game, input, t) may replace the autopilot's input on each step
    script: null,
    setup({ x = 150, z = 240, a = -Math.PI / 2, seed = 7, save = {}, skip = 0, warm = 1, hud: withHud = false, cam = null, look = 0, god = true,
      echoes = 0, prep = null, before = null, script = null, still = false, zoom = false, goal = null, hpScale = 1, roamers = true } = {}) {
      g = new Game({ seed, save: { ...blankSave(), gun: 1, sw: 1, pads: 127, ...save }, opts: { god } });
      g.realm.hpScale = hpScale;
      if (!roamers) for (const s of world.spawns) g.realm.roused.add(s.id);
      g.warp(x, z); g.p.a = a; g.region = regionAt(g.p.x, g.p.z); g.events.length = 0;
      g.checkpoint = { x: g.p.x, z: g.p.z };
      const rp = g.realm.players.get(1); rp.x = g.p.x; rp.z = g.p.z;
      for (let i = 0; i < echoes; i++) new Echo(g, ['FB-04', 'FB-07', 'FB-02'][i], { id: 99 - i, look: (look + i + 1) % 5, solid: true, power: 1.6 });
      pilot = new Pilot(); pilot.zoom = zoom; pilot.goal = goal;
      cues = new Cues(); log = []; events = []; clock = 0; frozen = still; showHud = withHud;
      view.reset();
      Object.assign(view, { override: null, extra: null, pose: null, forceDawn: undefined, hideMote: false, hidePlayer: false, beaconsOn: false, look, time: 20 + seed, snapEnv: true, pscale: 1, aimLook: null, ambAcc: 0, ghostT: 0, stepT: 0, goalT: 0 });
      Object.assign(view.cam, { lx: 0, lz: 0, kx: 0, kz: 0, zoom: 1 });
      setGame(g); show('play'); hud.reset();
      document.body.classList.toggle('cine', !withHud);
      api.script = null;
      prep?.(g, api);
      const quiet = Math.round(Math.max(0, skip - warm) * 60), lead = Math.round(Math.min(skip, warm) * 60);
      for (let i = 0; i < quiet; i++) { if (!frozen) g.update(1 / 60, pilot.input(g, 1 / 60)); g.events.length = 0; }
      view.override = cam;
      before?.(g, api);
      api.script = script; clock = -lead / 60;
      api.dry(() => { view.draw(g, 0, 0); for (let i = 0; i < lead; i++) api.step(1 / 60); });
      log = []; events = []; clock = 0;
      document.getElementById('toasts').replaceChildren();
      document.getElementById('banner').className = ''; document.getElementById('shout').className = '';
      hud.shown = g.score;
      return api.state();
    },
    camera(fn) { view.override = fn; view.snapEnv = true; },
    // Run steps without rasterising them.
    dry(fn) {
      const render = view.R.render;
      view.R.render = () => {};
      try { return fn(); } finally { view.R.render = render; }
    },
    step(dt = 1 / 60, speed = 1) {
      const simDt = dt * speed, n = Math.max(1, Math.ceil(simDt * 60 - 1e-6));
      const held = g.stop > 0;
      if (simDt > 0 && !frozen) for (let i = 0; i < n; i++) g.update(simDt / n, input(simDt / n));
      else if (frozen) { g.time += simDt; g.p.stT += simDt; api.script?.(g, noInput(), clock); }
      const ev = g.events.splice(0);
      handle(g, ev);
      for (const c of cues.frame(g, ev, dt)) log.push({ t: clock, ...c });
      for (const e of ev) events.push({ t: clock, type: e.type, k: e.k || e.kind });
      const sdt = held ? simDt * 0.15 : g.slow > 0 ? simDt * g.slowScale : simDt;
      view.draw(g, sdt, dt);
      if (showHud) hud.update(g, view, dt, g.allies.size ? `LIVE · ${g.allies.size + 1} LIGHTS` : '');
      // CSS animations follow the capture clock
      for (const an of document.getAnimations()) {
        if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000;
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    events: () => events,
    state: () => ({ t: +g.time.toFixed(4), x: +g.p.x.toFixed(3), z: +g.p.z.toFixed(3), st: g.p.st, score: g.score, kills: g.stats.kills, foes: g.R.foes.length, boss: g.boss ? Math.round(g.boss.hp) : null, atks: g.R.atks.map(a => a.k) }),
  };
  window.__TRAILER__ = api;
  return api;
}
