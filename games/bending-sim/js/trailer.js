// Deterministic capture: ?trailer=1 exposes window.__TRAILER__. No audio, no network, no clock.
import { Renderer } from './render.js';
import { View } from './view.js';
import { Battle } from './battle.js';
import { Bot } from './bot.js';
import { MAPS, SKIRMISH } from './maps.js';
import { DT } from './sim.js';
import { B } from './tuning.js';
import { Hud, $ } from './hud.js';
import { DEFAULT_KEYS } from './input.js';
import { icon } from './icons.js';
import { cueFor } from './cues.js';
import { BOT_NAMES } from './content.js';

export function boot(canvas, q) {
  const R = new Renderer(canvas, { quality: q.has('q') ? +q.get('q') : 2, preserve: true });
  R.resize(innerWidth, innerHeight, q.has('scale') ? +q.get('scale') : 1);
  const V = new View(R, { shake: 0.6, flash: 0.8 });
  V.me = -99;
  let b, bots = [], plans = [], log = [], clock = 0, acc = 0, camFn = null, script = [], hud = null, hudOn = false;

  const stepOnce = () => {
    for (const bot of bots) bot.update(DT);
    for (const p of plans) {
      if (p.done || b.t < p.at) continue;
      const pl = b.players.get(p.o) || b.addPlayer(p.o, { slot: p.o });
      if (!p.on) { p.on = true; pl.chi = B.chiMax; b.press(p.o, p.tech, p.pts[0][0], p.pts[0][1]); p.t0 = b.t; }
      pl.chi = B.chiMax;
      const f = Math.min(1, (b.t - p.t0) / p.dur), n = p.pts.length - 1;
      if (n > 0) { const e = f * f * (3 - 2 * f) * 0.4 + f * 0.6, g = e * n, k = Math.min(n - 1, Math.floor(g)), u = g - k; b.move(p.o, p.pts[k][0] + (p.pts[k + 1][0] - p.pts[k][0]) * u, p.pts[k][1] + (p.pts[k + 1][1] - p.pts[k][1]) * u); }
      if (f >= 1) { b.release(p.o); p.done = true; }
    }
    for (const c of script) if (!c.done && b.t >= c.at) { c.done = true; c.fn(api, b); }
    for (const u of b.units) { u.px = u.x; u.py = u.y; }
    if (api.god) for (const p of b.players.values()) p.chi = B.chiMax;
    b.step();
    for (const e of b.events) {
      V.handle(e);
      if (hudOn) { hud.handle(e, 0, true); if (e.k === 'cast' && e.o === 0) hud.select(e.tech); }
      const c = cueFor(e, true);
      log.push({ ...e, t: +clock.toFixed(3), cue: c ? c[0] : null, gain: c ? c[1] : 0, pan: e.x !== undefined ? Math.max(-1, Math.min(1, R.project(e.x, 5, e.y)[0] / innerWidth * 2 - 1)) || 0 : 0 });
    }
    b.events.length = 0;
  };
  // `speed` scales the world against the camera clock, for slow motion and time-lapse.
  const advance = (dt, speed = 1) => {
    const sdt = dt * speed;
    acc += sdt; clock += dt;
    while (acc >= DT - 1e-9) { stepOnce(); acc -= DT; }
    if (camFn) V.free = { fov: 0.6, y: 6, ...camFn(clock, api) };
    V.frame(sdt, Math.min(1, Math.max(0, acc / DT)));
    if (hudOn) { hud.update(sdt, 0, b.mode === 'coop' ? { net: 'live', humans: b.players.size } : {}); if (!V.mute) hud.drawOverlay(sdt, V, 0); else hud.floats = hud.floats.filter(f => (f.t += sdt) < 1.5); }
  };

  const api = {
    god: true,
    get battle() { return b; }, get view() { return V; }, get renderer() { return R; },
    // o: { map (index or id), seed, players, bots, hold, ward, single, skip, mode, hud, ui, forgeMul }
    reset(o = {}) {
      const def = typeof o.map === 'string' ? [...MAPS, SKIRMISH].find(m => m.id === o.map) : MAPS[o.map ?? 0];
      b = new Battle(def, { seed: o.seed ?? 1, ward: o.ward ?? 0, mode: o.mode, forgeMul: o.forgeMul, first: o.first, limit: o.limit });
      b.hold = o.hold ?? true;
      if (o.single) for (const f of b.forges) f.plates = 1;
      bots = []; plans = []; log = []; script = []; clock = 0; acc = 0; camFn = null;
      for (let i = 0; i < (o.players ?? 1); i++) b.addPlayer(i, { slot: i });
      for (let i = 0; i < (o.bots ?? 0); i++) { b.addPlayer(i, { slot: i, bot: true }); bots.push(new Bot(b, i, { skill: 0.9, seed: (o.seed ?? 1) + i, rest: o.rest ?? 0.5 })); }
      V.free = null; V.t = 0; V.reset(b); V.inset = { top: 0, bottom: 0, left: 0, right: 0 }; V.distK = 1;
      hudOn = !!o.hud; document.body.classList.toggle('clean', !hudOn); $('hud').hidden = !hudOn;
      if (hudOn) {
        const ui = o.ui ?? innerHeight / 720;
        if (!hud) { hud = new Hud({ keys: DEFAULT_KEYS, ui, hints: false }, { tech() {} }); $('bMute').innerHTML = icon('sound'); $('tip').style.display = 'none'; }
        hud.prefs.ui = ui; document.documentElement.style.setProperty('--ui', ui);
        for (const p of b.players.values()) p.name = BOT_NAMES[p.id % 4];
        hud.resize(innerWidth, innerHeight); hud.reset(b); hud.select(def.teaches[0] ?? 0); hud.linked = true;
        V.inset = { top: 24 * ui, bottom: $('dock').offsetHeight * 0.7, left: 0, right: 0 }; V.distK = 0.97;
      }
      if (o.skip) api.skip(o.skip);
      return api.state();
    },
    cast(tech, pts, dur = 1, at = 0, o = 0) { plans.push({ tech, pts, dur, at: b.t + at, o }); },
    at(sec, fn) { script.push({ at: b.t + sec, fn }); },
    spawn(kind, x, y, n = 1, spread = 3) {
      for (let i = 0; i < n; i++) { const a = i * 2.4, r = spread * Math.sqrt((i + 0.5) / n); const u = b.spawn(kind, x + Math.cos(a) * r, y + Math.sin(a) * r); if (u) u.age = 2; }
    },
    column(kind, x0, y0, x1, y1, n) { for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1), u = b.spawn(Array.isArray(kind) ? kind[i % kind.length] : kind, x0 + (x1 - x0) * t + ((i % 3) - 1) * 1.3, y0 + (y1 - y0) * t + ((i * 7) % 3 - 1) * 1.3); if (u) u.age = 2; } },
    camera(c) { camFn = typeof c === 'function' ? c : c ? () => c : null; if (!c) V.free = null; },
    skip(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) stepOnce(); V.dirty = true; },
    // Advance without drawing, keeping effects alive.
    warm(sec) { const n = Math.round(sec * 30); V.mute = true; for (let i = 0; i < n; i++) advance(1 / 30); V.mute = false; },
    step(dt = 1 / 60, n = 1, speed = 1) { for (let i = 0; i < n; i++) { V.mute = i < n - 1; advance(dt, speed); } V.mute = false; return b.t; },
    get hud() { return hud; }, get clock() { return clock; },
    events() { const l = log; log = []; return l; },
    state() { return { t: +b.t.toFixed(3), tick: b.tick, units: b.units.length, kills: b.kills, score: b.score, hp: b.temple.hp, forges: b.forges.map(f => Math.round(f.hp)), sum: +b.sim.checksum().toFixed(4), seen: b.seen.size }; },
  };
  api.reset({ map: q.has('map') ? +q.get('map') : 0 });
  window.__TRAILER__ = api;
  document.body.dataset.screen = 'trailer';
  return api;
}
