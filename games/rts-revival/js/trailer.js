// Deterministic capture hook for ?trailer=1. No wall clock, audio or network.
import { LocalSession } from './session.js';
import { Game } from './game.js';
import { Guide } from './guide.js';
import { rng } from '../core/map.js';
import { findSite } from '../core/sim.js';
import { DT, R } from '../core/rules.js';
import { U } from './gfx.js';

export function install(app) {
  const sc = app.scene;
  let g = null, log = [], clock = 0, camFn = null, script = [], hud = false, acc = 0;
  const api = {
    get game() { return g; }, get sim() { return g.s.sim; }, scene: sc, app,
    // Stage a battle. `at` pre-simulates that many seconds of AI play.
    reset({ seed = 1, map = 0, factions = [0, 1], at = 0, ai = [2, 2], hud: showHud = false, fog = false, empty = false, tide = null } = {}) {
      Math.random = rng(seed * 7 + 3); sc.rand = rng(seed + 11); sc.fx.rand = rng(seed + 5);
      if (g) app.hud.unmount();
      const s = new LocalSession({ seed, map, faction: factions[0], enemy: factions[1], level: ai[1], auto: ai[0], steward: 1, limit: 0 });
      if (at && empty) { s.sim.tick = Math.round(at / DT); s.sim.t = s.sim.tick * DT; }
      else if (at) s.skip(at);
      if (empty) { for (const u of s.sim.units) { s.sim.sides[u.side].slots[u.slot] = null; s.sim.byId.delete(u.id); } s.sim.units = []; s.sim.sides.forEach(x => { x.supply = 0; x.steward = 0; x.offers = 9; }); s.sim.loot = []; s.ais = []; }
      if (!fog) { s.sim.reveal = true; s.sim.updateFog(); }
      for (const S of s.sim.sides) { S.gold = Math.max(S.gold, 2000); S.aether = 300; }
      s.snap();
      // The hook drives ticks itself so slow motion stays smooth.
      s.update = dt => { acc += dt; let n = 0; if (!api.frozen) while (acc >= DT - 1e-6) { acc -= DT; s.tick(); n++; } if (n) { s.snap(); return DT / (api.rate || 1); } if (s.dirty) { s.dirty = false; s.collect(); s.snap(); return -1; } return 0; };
      acc = 0; api.frozen = false; api.rate = 1;
      app.audio = { play: (s, o = {}) => log.push({ t: clock, s, ...o }), apply() {} };
      sc.time = 10; sc.tideOverride = tide; sc.fade = 0; U.uHaze.value = 0;
      app.prefs.shake = 1; sc.shakeK = 0.6; sc.flashK = 0.8;
      g = app.game = new Game(app, s, { noReveal: true });
      g.guide = new Guide(g, false); app.prefs.hints = false;
      hud = showHud; g.ui.noFog = !fog;
      if (hud) { app.hud.mount(g); app.screen = 'play'; app.menuOpen = false; } else app.screen = 'trailer';
      log = []; clock = 0; camFn = null; script = [];
      sc.cam.free = null;
      return api;
    },
    // Spawn a block of units. roles: array like [1,1,2,3] ; returns ids.
    spawn(side, roles, x, z, { face = side ? Math.PI : 0, cols = 5, gap = 1.8, hold = false } = {}) {
      const sim = g.s.sim, out = [], c = Math.cos(face), s = Math.sin(face);
      roles.forEach((r, i) => {
        const row = Math.floor(i / cols), n = Math.min(cols, roles.length - row * cols), off = ((i % cols) - (n - 1) / 2) * gap;
        const u = sim.addUnit(side, r, x - c * row * gap - s * off, z - s * row * gap + c * off);
        if (!u) return; u.face = face; if (hold) sim.order(u, { k: 4, x: u.x, z: u.z }); out.push(u.id);
      });
      g.s.dirty = true; return out;
    },
    order(ids, x, z, attack = true) {
      const sim = g.s.sim, us = ids.map(i => sim.byId.get(i)).filter(Boolean); if (!us.length) return;
      sim.cmd(us[0].side, { t: 'move', u: us.map(u => u.slot), x, z, a: attack });
    },
    build(side, type, x, z, done = true) {
      const sim = g.s.sim; let p = x === undefined ? null : { x, z };
      if (!p) p = type === 1 ? (() => { const h = sim.map.homes[side]; const l = sim.lodes.filter(l => !l.home).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).find(l => !sim.blds.some(b => Math.hypot(b.x - l.px, b.z - l.pz) < 4)); return l && { x: l.px, z: l.pz }; })() : findSite(sim, side, type);
      if (!p) return 0;
      const b = sim.addBuilding(side, type, p.x, p.z, done); sim.nav.rebuild(); g.s.dirty = true; return b.id;
    },
    cast(side, p, x, z, x2 = x, z2 = z) { const S = g.s.sim.sides[side]; S.aether = R.aetherCap; S.cds[p] = 0; const was = g.s.sim.reveal; g.s.sim.reveal = true; const e = g.s.sim.cmd(side, { t: 'power', p, x, z, x2, z2 }); g.s.sim.reveal = was; g.s.dirty = true; return e; },
    road(side, x, z, x2, z2) { const sim = g.s.sim, rd = { id: sim.nextId++, side, x, z, x2, z2, life: 45 }; sim.roads.push(rd); sim.roadCells(rd, 1); sim.nav.rebuild(); g.s.snap(); const st = sc.started; sc.started = false; sc.sync(g.v, 0.1); sc.started = st; },
    own(i, side) { const s = g.s.sim.spires[i]; s.owner = side; s.cap = side ? 1 : -1; g.s.dirty = true; },
    hurt(id, frac) { const e = g.s.sim.byId.get(id); if (e) { if (e.type === 0 && e.b) g.s.sim.sides[e.side].wind = true; e.hp = e.max * frac; } g.s.dirty = true; },
    select(ids) { g.s.snap(); sc.sync(g.v, g.primed ? -1 : 0.1); g.primed = true; g.select(ids.map(i => g.v.units.get(i) || g.v.blds.get(i)).filter(Boolean), false, true); },
    // camera({pos,at,fov}) | camera(fn(t)) | camera({x,z,dist})
    camera(c) { if (typeof c === 'function') camFn = c; else { camFn = null; api.place(c); } },
    place(c) { if (c.pos) sc.cam.free = c; else { sc.cam.free = null; Object.assign(sc.cam, { x: c.x, z: c.z, dist: c.dist, tdist: c.dist }); if (c.yaw !== undefined) sc.cam.yaw = c.yaw; } },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    tide(v) { sc.tideOverride = v; },
    ground: (x, z) => sc.ground(x, z),
    advance(dt, rate, draw) {
      while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
      api.rate = rate;
      if (!g.primed) { g.primed = true; g.s.sim.events.length = 0; g.s.snap(); g.s.dirty = false; sc.started = false; sc.sync(g.v, 0.1); }
      const sdt = g.update(dt * rate);
      if (camFn) api.place(camFn(clock, api));
      sc.skipRender = !draw;
      sc.frame(sdt, g.ui);
      sc.skipRender = false;
      if (hud) { app.hud.update(dt); if (draw) app.hud.drawOverlay(g); }
      clock += dt;
    },
    skip(sec, dt = 1 / 30) { for (let t = 0; t < sec - 1e-6; t += dt) api.advance(dt, 1, false); },
    step(dt = 1 / 60, rate = 1) { api.advance(dt, rate, true); return clock; },
    events() { const l = log; log = []; return l; },
    // Render logged cues (and optional score) to base64 16-bit stereo PCM.
    async audio({ seconds = 30, cues = [], bars = [] } = {}) {
      const { Synth, scoreBar } = await import('./synth.js');
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), syn = new Synth(ctx, ctx.destination);
      for (const b of bars) scoreBar(syn, b.t, b.bar, b.level);
      for (const c of [...cues].sort((a, b) => a.t - b.t)) if (c.t < seconds) syn.play(c.s, Math.max(0, c.t), c);
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, Rr[i])) * 32767; }
      const bytes = new Uint8Array(out.buffer); let bin = '';
      for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      return btoa(bin);
    },
  };
  window.__TRAILER__ = api;
}
