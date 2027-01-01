// Deterministic capture hook for ?trailer=1. No wall clock, live audio or network.
import { LocalSession } from './session.js';
import { Game } from './game.js';
import { Guide } from './guide.js';
import { rng, MAP, nearestLane, nearestOpen } from '../core/map.js';
import { DT, R, xpToNext } from '../core/rules.js';
import { K } from '../core/sim.js';
import { U as UT, ITEM, HERO_INDEX } from '../core/data.js';
import { U } from './gfx.js';
import { groundAt } from './world.js';
import { LADDER, freshRecord } from '../core/ladder.js';
import { fold } from './records.js';
import * as ladderUi from './ladder-ui.js';

const idx = p => (typeof p === 'string' ? HERO_INDEX[p] : p);

export function install(app) {
  const sc = app.scene;
  let g = null, log = [], clock = 0, camFn = null, script = [], hud = false, acc = 0, primed = false, lock = null;
  const sim = () => g.s.sim;
  const hero = s => sim().heroes[s];
  const unit = id => sim().byId.get(id);
  const api = {
    get game() { return g; }, get sim() { return sim(); }, get clock() { return clock; }, scene: sc, app, MAP,
    // Stage a match. `at` pre-simulates bot play. `stage` empties the board and takes every seat off autopilot.
    reset({ seed = 1, picks = [0, 1, 2, 3, 4, 0], me = 0, at = 0, level = 2, hud: showHud = false, fog = false, stage = false, lvl = 1, gold = 0, time = 0, waves = !stage, boss = false, shake = 0.5, rival = -1, clocks = null } = {}) {
      Math.random = rng(seed * 7 + 3); sc.rand = rng(seed + 11); sc.ambT = 0;
      app.hud.unmount(); app.hud.timers = [];
      const s = new LocalSession({ seed, picks: picks.map(idx), me, level, stage: rival, pilot: !stage, sim: stage ? { noCreeps: !waves, bossAt: boss ? 0 : 1e9, suddenAt: 1e9, mods: [{}, {}] } : {} });
      if (rival < 0 || stage) { s.bots.levels = [level, level]; s.bots.brains[me].level = level; s.sim.income = [1, 1]; }
      if (at) s.skip(at);
      if (stage) {
        for (const h of s.sim.heroes) { h.bot = false; h.pilot = false; h.order = { t: 'hold' }; }
        if (time) { s.sim.tick = Math.round(time / DT); s.sim.t = s.sim.tick * DT; s.sim.nextWave = s.sim.t; s.sim.nextRune = s.sim.t + 30; }
        for (const c of s.sim.camps) c.next = 1e9;
        if (boss) { s.sim.noCreeps = false; if (!waves) s.sim.nextWave = 1e9; }
      }
      for (const h of s.sim.heroes) {
        while (h.lvl < lvl) s.sim.giveXp(h, xpToNext(h.lvl) - h.xp + 0.01);
        if (stage) { s.sim.autoLearn(h, true); if (gold) { h.gold += gold; h.earned += gold; while (s.sim.autoShop(h)); } h.hp = h.max; h.mana = h.maxMana; h.charges = h.maxCharges; }
      }
      if (clocks) s.sim.clock = [...clocks];
      s.sim.events.length = 0; s.snap(); s.view.events.length = 0;
      // The hook drives ticks itself so slow motion stays smooth.
      s.update = dt => { acc += dt; let n = 0; while (acc >= DT - 1e-6) { acc -= DT; s.tick(); n++; } if (n || s.dirty) { s.dirty = false; s.snap(); return true; } return false; };
      acc = 0; primed = false; lock = null;
      app.audio = { play: (n, o = {}) => log.push({ t: clock, s: n, ...o }), apply() {} };
      Object.assign(app.prefs, { hints: false, tiles: false, ui: 1, numbers: true, fog, captions: false });
      sc.time = 10; sc.shakeK = shake; sc.flashK = 0.8; sc.gap = DT;
      g = app.game = new Game(app, s, { noFog: !fog, clean: !showHud });
      g.guide = new Guide(g, false);
      hud = showHud;
      app.hud.mount(g);
      if (hud) { app.screen = 'play'; app.menuOpen = false; } else { app.screen = 'trailer'; app.hud.el.hidden = true; }
      log = []; clock = 0; camFn = null; script = [];
      return api;
    },
    hero,
    // Put a champion on the board.
    put(slot, x, z, { face, hp = 1, bot = false, free = false, items } = {}) {
      const h = hero(slot), p = nearestOpen(x, z);
      Object.assign(h, { x: p.x, z: p.z, face: face ?? (h.team ? Math.PI / 2 : -Math.PI / 2), order: free ? null : { t: 'hold' }, path: null, target: null, dash: null, dead: false, respawn: 0 });
      if (items) { h.items = []; for (const i of items) { h.gold += ITEM[i].cost; sim().buy(h, ITEM[i].i); } }
      h.hp = h.max * hp; api.bot(slot, bot);
      g.s.dirty = true; return h.id;
    },
    bot(slot, on = true) { const h = hero(slot); h.pilot = on; g.s.bots.brains[slot].level = g.s.bots.levels[h.team]; g.s.bots.brains[slot].t = 0; if (on) { h.order = null; g.s.bots.brains[slot].shop = true; } },
    spawn(kind, team, x, z, { hp = 1, scale = 1, face } = {}) {
      const p = nearestOpen(x, z), u = sim().spawn(UT[kind], team, p.x, p.z);
      u.max = Math.round(u.max * scale); u.hp = u.max * hp; u.atk *= scale; u.lane = nearestLane(p.x, p.z); u.off = ((u.id % 3) - 1) * 0.8;
      if (u.k === K.neutral) { u.home = { x: p.x, z: p.z }; u.slamT = 2; if (kind === 'boss') sim().boss.unit = u; }
      if (face !== undefined) u.face = face;
      g.s.dirty = true; return u.id;
    },
    wave(team, x, z, kinds = ['footman', 'footman', 'footman', 'archer'], o = {}) {
      const d = team ? -1 : 1;
      return kinds.map((k, i) => api.spawn(k, team, x + ((i % 3) - 1) * 1.1, z + d * Math.floor(i / 3) * 1.2, o));
    },
    cmd(slot, c) { g.s.dirty = true; return sim().cmd(slot, c); },
    move(slot, x, z, a = false) { return api.cmd(slot, { t: 'move', x, z, a }); },
    attack(slot, id) { return api.cmd(slot, { t: 'attack', id: typeof id === 'number' && id < 6 ? hero(id).id : id }); },
    cast(slot, i, x, z) { const h = hero(slot); h.cds[i] = 0; h.mana = h.maxMana; h.stun = 0; if (!h.ranks[i]) h.ranks[i] = 1; return api.cmd(slot, { t: 'cast', i, x: x ?? h.x, z: z ?? h.z }); },
    leap(slot, x, z) { const h = hero(slot); h.charges = Math.max(1, h.charges); h.stun = h.root = h.lock = 0; return api.cmd(slot, { t: 'leap', i: Math.floor(x), j: Math.floor(z) }); },
    gambit(slot, x, z) { const h = hero(slot); h.charges = Math.max(1, h.charges); h.stun = h.root = h.lock = 0; return api.cmd(slot, { t: 'gambit', x, z }); },
    hurt(id, f) { const u = id < 6 ? hero(id) : unit(id); if (u) u.hp = u.max * f; g.s.dirty = true; },
    slay(id, by = 0) { const u = id < 6 ? hero(id) : unit(id); if (u) sim().damage(hero(by), u, 1e7, 2); g.s.dirty = true; },
    tower(team, lane, tier = 0) { return sim().towers.find(t => t.team === team && t.lane === lane && t.tier === tier); },
    raze(team, lane, tier = 0) { const t = api.tower(team, lane, tier); t.dead = true; t.hp = 0; if (tier) sim().expose(sim().kings[team]); g.s.dirty = true; },
    expose(team, f = 1) { const k = sim().kings[team]; sim().expose(k); k.hp = k.max * f; k.lastHurt = sim().t; g.s.dirty = true; return k; },
    levelUp(slot) { const h = hero(slot); sim().giveXp(h, xpToNext(h.lvl) - h.xp + 0.01); g.s.dirty = true; },
    // Set both clocks, in seconds.
    clocks(a, b) { sim().clock = [a, b]; g.s.snap(); g.shownClock = [a, b]; g.tickAt = -1; g.warned = a <= 20; },
    gain(team, kind = 'kill', slot = 0, mult = 1) { g.s.dirty = true; return sim().gain(team, kind, hero(slot), hero(slot), mult); },
    // Ladder markup for a player who has beaten `rung` rivals.
    ladder: { ...ladderUi, rivals: LADDER, record(rung, stars = []) { let d = freshRecord(); for (let i = 0; i < rung; i++) d = fold(d, { won: true, stage: i, reason: stars[i] === 1 ? 'time' : 'mate', t: stars[i] === 2 ? 999 : 60, kills: 5, hero: i % 5 }); return d; }, fold },
    rune(k) { sim().runes[0].kind = k; g.s.dirty = true; },
    pos(slot) { const e = sc.ents.get(slot < 6 ? hero(slot).id : slot); return e ? { x: e.x, y: e.y, z: e.z, face: e.face } : { x: 0, y: 0, z: 0, face: 0 }; },
    ground: groundAt,
    // camera({pos,at,fov}) | camera(fn(t, api)) | camera({x,z,dist,yaw,pitch}) | camera(null) to follow
    camera(c) { camFn = null; lock = null; if (typeof c === 'function') camFn = c; else if (c) api.place(c); else sc.cam.free = null; },
    orbit(x, y, z, dist, yaw, pitch, o = {}) { const cp = Math.cos(pitch); return { pos: [x + Math.sin(yaw) * cp * dist, y + Math.sin(pitch) * dist, z + Math.cos(yaw) * cp * dist], at: [x, y, z], fov: 40, ...o }; },
    place(c) {
      if (c.pos) { sc.cam.free = c; lock = null; return; }
      sc.cam.free = null; lock = c; api.applyLock();
    },
    applyLock() { const c = lock; Object.assign(sc.cam, { x: c.x, z: c.z, dist: c.dist || 20, tdist: c.dist || 20 }); if (c.yaw !== undefined) sc.cam.yaw = c.yaw; if (c.pitch !== undefined) sc.cam.pitch = c.pitch; },
    grade({ expo, vig, fade, sat, tint, haze } = {}) {
      if (haze) U.uHaze.value.setRGB(...haze);
      const u = sc.gfx.post?.fin.uniforms; if (!u) return;
      for (const [k, v] of Object.entries({ expo, vig, fade, sat })) if (v !== undefined) u[k].value = v;
      if (tint) u.tint.value.set(...tint);
    },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    advance(dt, rate, draw) {
      while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
      if (!primed) {
        primed = true; const s = g.s; s.sim.events.length = 0; s.snap(); s.view.events.length = 0; s.dirty = false;
        const free = sc.cam.free, yaw = sc.cam.yaw; sc.reset(g.v, g.me); sc.cam.free = free; sc.cam.yaw = yaw;
        if (!hud) { sc.ui.showRanges = false; }
        g.center(true); if (hud) app.hud.mount(g);
      }
      const sdt = g.update(dt * rate);
      if (camFn) api.place(camFn(clock, api)); else if (lock) api.applyLock();
      sc.frame(sdt, draw);
      if (hud) {
        app.hud.update(dt);
        if (draw) { app.hud.drawOverlay(); for (const a of document.getAnimations()) { if (a.__t === undefined) { a.__t = 0; a.pause(); } else a.__t += dt * 1000; a.currentTime = a.__t; } }
      }
      clock += dt;
    },
    skip(sec, dt = 1 / 30) { for (let t = 0; t < sec - 1e-6; t += dt) api.advance(dt, 1, false); },
    step(dt = 1 / 60, rate = 1) { api.advance(dt, rate, true); return clock; },
    events() { const l = log; log = []; return l; },
    // Render logged cues and score to base64 16-bit stereo PCM at 48 kHz.
    async audio({ seconds = 30, cues = [], bars = [], music = 0.8, sfx = 0.8, extra } = {}) {
      const S = await import('./synth.js');
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), syn = new S.Synth(ctx, ctx.destination, { maxVoices: 14 });
      syn.music.gain.value = music; syn.sfx.gain.value = sfx;
      for (const b of bars) S.scoreBar(syn, b.t, b.bar, b.level, syn.music, b.beat || S.BEAT);
      if (extra) extra(syn, S, ctx);
      for (const c of [...cues].sort((a, b) => a.t - b.t)) if (c.t < seconds) syn.play(c.s, Math.max(0, c.t), c);
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, Rr[i])) * 32767; }
      const bytes = new Uint8Array(out.buffer); let bin = '';
      for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      return btoa(bin);
    },
  };
  api.rules = R;
  window.__TRAILER__ = api;
}
