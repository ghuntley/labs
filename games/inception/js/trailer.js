// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller steps frames by hand.
import { Game, PH } from './game.js';
import { noInput } from './hero.js';
import { Pilot } from './pilot.js';
import { Cues } from './cues.js';
import { T, F, ROLES, FOES } from './tuning.js';
import { buildLevels, roomAt } from './levels.js';
import { mat } from './gfx/kit.js';
import * as util from './util.js';
import { pose, LIB } from './gfx/actors.js';

// Mark everything behind x on a level as already done.
function clearBehind(W, l, x) {
  const lv = W.levels[l], L = lv.L;
  for (const s of L.route) {
    if (s.x >= x - 1) break;
    if (s.use !== undefined && !s.opt) {
      const o = L.objs[s.use];
      if (o.type === 'whisper' || o.type === 'seam') {
        lv.done |= 1 << o.id; lv.prog[o.id] = 1;
        if (o.type === 'whisper') { lv.whispers++; W.stats.whispers++; W.team += T.score.whisper; } else { lv.grp |= 1 << o.grp; W.team += T.score.fold; }
      }
    }
    const g = s.totem ?? s.quake;
    if (g !== undefined) lv.grp = L.groups[g].init ? lv.grp & ~(1 << g) : lv.grp | (1 << g);
  }
  lv.applyGroups();
  lv.pending = lv.pending.filter(s => s.x > x + 1);
}

// Put a fresh game's crew anywhere in the heist, as if they had played there.
export function stage(g, { lvl = 0, x = null, y = null, face = 1, boss = 0, phase = PH.HEIST } = {}) {
  const W = g.W, m = g.me;
  if (lvl === 3) {
    W.fell(m); g.fellX = g.hero.x; g.enterLimbo();
    if (x !== null) g.hero.place(x, y ?? 0);
    g.events.length = 0; g.seen = W.evN;
    return g;
  }
  for (let l = 0; l < lvl; l++) { clearBehind(W, l, 1e9); W.travel(m, l + 1); }
  const L = W.levels[lvl].L;
  if (x !== null) {
    clearBehind(W, lvl, x);
    const lv = W.levels[lvl];
    if (y === null) {
      const z = L.zones.find(q => x >= q.x0 && x < q.x1 && q.k !== 'bunker'), lim = z ? Math.max(z.y0, z.y0 < 0 ? z.y1 : z.y0) + 3 : 60;
      const tops = lv.boxes.filter(b => b.on !== false && b.one === undefined && x >= b.x0 && x <= b.x1 && b.y1 <= lim).map(b => b.y1);
      y = tops.length ? Math.max(...tops) : z?.y1 ?? 0;
    }
    W.place(m, lvl, { x, y });
    W.crew.forEach((c, i) => { if (!c.owner && c.post < 0) W.place(c, lvl, { x: x - 1.5 - i * 1.1, y }); });
  }
  W.sedative = Math.max(60, W.maxSedative - lvl * 35 - (x || 0) * 0.08);
  W.team += lvl * 1200;
  if (boss) W.levels[2].boss = boss;
  if (phase >= PH.ESCAPE) {
    const lv = W.levels[2], v = lv.L.vaults.find(id => lv.L.objs[id].truth);
    lv.boss = 2; lv.revealed = true; lv.done |= 1 << v; lv.prog[v] = 1;
    W.startEscape(m);
    if (phase >= PH.KICK) W.startKick();
  }
  g.sync(true); g.hero.face = face;
  g.events.length = 0; g.seen = W.evN;
  return g;
}

export async function install({ view, hud }) {
  let g = null, pilot = null, cues = null, log = [], events = [], clock = 0, showHud = false, frozen = false;
  hud.opts.hints = false; hud.opts.manual = true;
  await Promise.all(['400 40px Jost', '600 40px Jost', 'italic 500 30px Cormorant'].map(f => document.fonts?.load(f).catch(() => {})));
  const $ = id => document.getElementById(id);
  // every level of the first contract is resident before the first frame
  view.keepAll = true;
  await Promise.all([0, 1, 2, 3].map(i => view.load(0, i)));

  const input = dt => {
    const I = frozen ? noInput() : pilot.input(g, dt);
    return (api.script && api.script(g, I, clock, dt)) || I;
  };
  const resetView = seed => {
    view.reset();
    Object.assign(view, { override: null, camMod: null, envMod: null, extra: null, pose: null, hidePlayer: false, hideProps: false, foldOverride: undefined, stormOverride: undefined,
      time: 3 + seed, weatherK: undefined, totemAt: null, quakeT: 0, fadeHold: 0, flashC: [1, 1, 1], S: null, contract: -1 });
    Object.assign(view.cam, { x: 0, y: 0, d: 24, roll: 0, look: 0, ay: 0, rv: 0, gi: 0 });
    view.opts.roll = true; view.opts.shake = 0.8; view.opts.flash = 1; view.opts.motion = 1;
    for (const S of view.scenes.values()) {
      S.foldK = undefined; S.wheelA = 0;
      for (const f of S.floaters || []) Object.assign(f, { px: f.x, py: f.y + 0.5, vx: 0, vy: 0, a: 0, va: 0 });
      for (const s of S.swingers || []) { s.a = 0; s.va = 0; }
    }
  };

  const api = {
    view, hud, T, F, ROLES, FOES, PH, util, mat, noInput, buildLevels, roomAt, stage, pose, LIB,
    load: (contract = 0) => Promise.all([0, 1, 2, 3].map(i => view.load(contract, i))),
    get game() { return g; },
    get pilot() { return pilot; },
    get clock() { return clock; },
    // script(game, input, t, dt) may replace the autopilot's input on each step
    script: null,
    setup({ contract = 0, role = 0, seed = 7, lvl = 0, x = null, y = null, face = 1, boss = 0, phase = 0, skip = 0, until = null, warm = 0.5, hud: withHud = false,
      cam = null, camMod = null, god = true, prep = null, before = null, script = null, still = false, pilotOpts = {}, empty = false, alone = false } = {}) {
      g = new Game({ contract, role, seed, opts: { god } });
      stage(g, { lvl, x, y, face, boss, phase });
      if (empty) for (const lv of g.W.levels) lv.pending = [];
      if (alone) for (const c of g.W.crew) if (!c.owner && c.post < 0) { g.W.place(c, g.me.lvl === 0 ? 1 : 0, g.W.levels[g.me.lvl === 0 ? 1 : 0].L.start); c.post = c.lvl; }
      pilot = new Pilot(pilotOpts);
      cues = new Cues(); log = []; events = []; clock = 0; frozen = still; showHud = withHud;
      resetView(seed);
      $('hud').hidden = !withHud; document.body.classList.toggle('cine', !withHud); document.body.classList.remove('kicking');
      hud.reset(g); hud.cache.kick = undefined;
      api.script = null;
      prep?.(g, api);
      const quiet = () => { g.update(1 / 60, frozen ? noInput() : pilot.input(g, 1 / 60)); g.events.length = 0; };
      for (let i = 0; i < Math.round(skip * 60); i++) quiet();
      if (until) for (let i = 0; i < 60 * 400 && !until(g); i++) quiet();
      view.override = cam; view.camMod = camMod;
      before?.(g, api);
      g.events.length = 0;
      api.script = script;
      const lead = Math.round(warm * 60); clock = -lead / 60;
      api.dry(() => { view.draw(g, 0, 0); for (let i = 0; i < lead; i++) api.step(1 / 60); });
      log = []; events = []; clock = 0;
      $('feed').replaceChildren(); $('banner').className = '';
      hud.shown = g.score;
      return api.state();
    },
    camera(fn) { view.override = fn; },
    // Run steps without rasterising them.
    dry(fn) {
      const render = view.R.render;
      view.R.render = () => {};
      try { return fn(); } finally { view.R.render = render; }
    },
    step(dt = 1 / 60, speed = 1) {
      const simDt = dt * speed, n = Math.max(1, Math.ceil(simDt * 60 - 1e-6));
      const held = g.stop > 0;
      if (simDt > 0) for (let i = 0; i < n; i++) g.update(simDt / n, input(simDt / n));
      const ev = g.events.splice(0);
      view.handle(g, ev);
      if (showHud) hud.handle(g, ev);
      for (const c of cues.frame(g, ev, dt)) log.push({ t: clock, ...c });
      for (const e of ev) events.push({ t: clock, type: e.type, k: e.k || e.kind || e.what || '' });
      const sdt = held ? simDt * 0.1 : g.slow > 0 ? simDt * T.perfectSlowScale : simDt;
      view.draw(g, sdt, dt);
      if (showHud) {
        hud.update(g, view, dt, 'LIVE · 4 DREAMERS');
        // CSS animations follow the capture clock
        for (const an of document.getAnimations()) {
          if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000;
        }
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    events: () => events,
    state: () => ({ t: +g.time.toFixed(4), lvl: g.lvl, x: +g.hero.x.toFixed(3), y: +g.hero.y.toFixed(3), g: g.hero.b.g, st: g.hero.st, phase: g.W.phase, score: g.score, kills: g.stats.kills,
      foes: g.W.foes.filter(f => f.lvl === g.me.lvl).map(f => `${f.k}:${f.st}@${f.x.toFixed(1)}`) }),
  };
  window.__TRAILER__ = api;
  return api;
}
