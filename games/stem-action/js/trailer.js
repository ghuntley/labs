// Deterministic capture hook for ?trailer=1. No clock, audio, storage or network.
import { T } from './tuning.js';
import * as W from './world.js';
import { Game, LocalHost } from './game.js';
import { Pilot } from './pilot.js';
import { makeFor, rng } from './math.js';
import { TEMPLATES, SHELL } from './content.js';
import { SFX, SONGS, cueFor, musicStep, makeBus, playCue } from './synth.js';
import { ACTIONS, keyName } from './input.js';

// A second seat on the same local world, so staged squads play by the real rules.
class SeatHost {
  constructor(w, id) { this.w = w; this.me = id; this.local = true; W.addPlayer(w, id); this.seen = w.evn; }
  get now() { return this.w.t; }
  send(c) { return W.command(this.w, this.me, c); }
  pose(p) { const q = this.w.players.get(this.me); q.x = p.x; q.z = p.z; q.face = p.face; q.hp = p.hp; }
  down() {}
  step() {}
  drain() { const out = this.w.events.filter(e => e.n > this.seen); this.seen = this.w.evn; return out; }
}

export function installTrailer({ view, overlay, hud }) {
  document.body.dataset.screen = 'trailer'; document.body.dataset.device = 'keys';
  const keys = Object.fromEntries(ACTIONS.map(([a, , k]) => [a, keyName(k)]));
  let g = null, pilot = null, mates = [], log = [], clock = 0, opt = {}, script = null, camFn = null;
  const $ = id => document.getElementById(id);

  function advance(dt, draw) {
    if (script) script(clock, g, api);
    if (pilot && !g.over) pilot.update(dt);
    for (const m of mates) { if (m.pilot) m.pilot.update(dt); m.g.update(dt); const q = g.w.players.get(m.g.host.me); q.tgt = m.g.zapTarget?.id || 0;
      if (draw || opt.warmFx) for (const e of m.g.fx) if (e.type === 'dlaser' || e.type === 'dnova' || e.type === 'dash') view.handle(e);
      m.g.fx.length = 0; }
    g.update(dt); clock += dt;
    for (const e of g.fx) {
      const c = cueFor(e, g.host.me);
      if (opt.record) log.push({ t: clock, type: e.type, cue: c ? c[0] : null, n: c ? c[1] || 0 : 0 });
      if (draw || opt.warmFx) { view.handle(e); if (opt.pops !== false) overlay.handle(e, g, view); }
    }
    g.fx.length = 0;
  }
  function render(dt) {
    if (camFn) view.cine = camFn(clock, g, view);
    view.render(dt, dt);
    if (opt.labels === false && opt.pops === false) overlay.draw(null, view, 0); else overlay.draw(g, view, dt, { labels: opt.labels !== false });
    if (opt.hud) hud.update(g, dt, { score: g.me.score, net: mates.length ? `LIVE · ${mates.length + 1} CADETS` : 'SOLO', goal: '', hint: false, coachPowers: false });
  }
  const api = {
    W, T, SHELL, TEMPLATES,
    get game() { return g; }, get view() { return view; }, get hud() { return hud; }, get overlay() { return overlay; }, get mates() { return mates; },
    // setup({stage, seed, wave, code, mates, hud, labels, think, empty, boss})
    setup(o = {}) {
      opt = { stage: 0, seed: 7, think: 0.8, mates: 0, ...o, record: false }; log = []; clock = 0; script = null; camFn = null; mates = [];
      const host = new LocalHost({ seed: opt.seed, stage: opt.stage, squad: opt.mates > 0 });
      W.syncAlly(host.w, false);
      g = new Game(host, { code: opt.code ?? TEMPLATES[1].code, god: true, noPerks: true, seed: opt.seed });
      const names = ['Ada', 'Ohm', 'Curie'];
      for (let i = 0; i < opt.mates; i++) {
        const m = new Game(new SeatHost(host.w, i + 2), { code: TEMPLATES[1 + (i % 2)].code, god: true, noPerks: true, seed: opt.seed + i + 1 });
        const q = host.w.players.get(i + 2); q.name = names[i]; q.paint = [2, 3, 5][i]; q.seat = i + 1;
        m.p.x = [4, -4, 7][i]; m.p.z = 5;
        mates.push({ g: m, pilot: new Pilot(m, { think: opt.think * 1.3, seed: 11 + i * 7 }) });
      }
      host.w.players.get(1).seat = 0;
      pilot = opt.auto === false ? null : new Pilot(g, { think: opt.think, seed: opt.seed });
      const w = host.w;
      if (opt.wave) W.skipToWave(w, opt.wave);
      if (opt.boss) W.skipToWave(w, W.waveCount(w) - 1);
      w.phaseT = 0.01; W.stepWorld(w, T.stepSec); host.seen = w.evn; for (const m of mates) m.g.host.seen = w.evn;
      if (opt.empty) { w.hold = true; w.queueF = []; w.queueC = []; w.foes = []; }
      view.cine = null; view.fx.seed = opt.seed; view.time = 10; view.attach(g, opt.paint || 0); overlay.clear();
      $('hud').hidden = !opt.hud; hud.reset(g, keys); $('banner').className = '';
      if (opt.skip) api.skip(opt.skip);
      opt.record = true; clock = 0;
      render(0);
      return api.state();
    },
    skip(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { opt.warmFx = i > n - 40; advance(1 / 60, false); if (opt.warmFx) { view.fx.update(1 / 60); } } opt.warmFx = false; overlay.clear(); view.snapCam = true; },
    step(dt = 1 / 60, speed = 1) { const s = dt * speed, n = Math.max(1, Math.ceil(s / (1 / 60) - 1e-6)); for (let i = 0; i < n; i++) advance(s / n, true); render(s); return clock; },
    camera(c) { if (typeof c === 'function') camFn = c; else { camFn = null; view.cine = c; if (!c) view.snapCam = true; } },
    direct(fn) { script = fn; },
    auto(on, think = 0.8) { pilot = on ? new Pilot(g, { think, seed: 5 }) : null; if (!on) { g.input.mx = g.input.mz = 0; } },
    place(x, z, face) { Object.assign(g.p, { x, z, vx: 0, vz: 0 }); if (face !== undefined) g.p.face = g.p.aim = face; g.drone.place(x - 1, z - 1); view.dronePos.set(x - 1, 2, z - 1); view.snapCam = true; },
    spawn(type, x, z, mat, o = {}) { const f = W.spawnFoe(g.w, type, x, z, { now: !o.tell, mat }); f.st = o.tell ? W.ST.SPAWN : W.ST.MOVE; f.cd = o.cd ?? 2; if (o.hp) f.hp = f.maxHp = o.hp; return f; },
    core(topic, x, z, o = {}) {
      const f = W.spawnCore(g.w, { topic, ...o }, [x, z]); f.st = W.ST.MOVE; f.stT = 0; f.waitT = o.wait ?? 1;
      if (o.v !== undefined) { const c = f.core; Object.assign(c, { v: o.v, v0: o.v, o: o.o, par: o.par || 1, p: o.par || 1, p0: o.par || 1 }); }
      if (o.seed) f.core = makeFor(topic, rng(o.seed));
      return f;
    },
    fire(i) { g.pressFire(i ?? g.hint()); },
    surge(mode = 1) { g.cd.surge = 0; g.pressSurge(mode); },
    dash() { g.p.dashCd = 0; g.pressDash(); },
    render(dt = 0) { render(dt); },
    advance(sec) { for (let i = 0; i < Math.round(sec * 60); i++) advance(1 / 60, false); },
    get pilot() { return pilot; },
    events() { return log.splice(0); },
    state() { return { t: +clock.toFixed(4), x: +g.p.x.toFixed(3), z: +g.p.z.toFixed(3), foes: g.w.foes.length, score: g.me.score, stage: g.w.stage, phase: g.w.phase }; },
    // Render cues and music offline with the game's own synth. Returns base64 16-bit stereo PCM.
    async audio({ seconds = 30, cues = [], music = [], rate = 48000 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), bus = makeBus(ctx, ctx.destination);
      bus.sfx.gain.value = 0.8; bus.mus.gain.value = 0.7;
      const lastAt = {};
      for (const c of cues) { if (!SFX[c.cue] || c.t < 0 || c.t >= seconds) continue; if (c.t - (lastAt[c.cue] ?? -1) < (c.gap ?? 0.06)) continue; lastAt[c.cue] = c.t;
        playCue(ctx, bus.sfx, c.cue, c.t, { k: 1 + ((c.t * 7.3) % 0.1) - 0.05, n: c.n || 0, root: c.root || 57 }, c.vol || 1); }
      for (const m of music) { const sx = 60 / SONGS[m.song].bpm / 4; for (let i = 0, t = m.from; t < m.to; i++, t += sx) musicStep(ctx, bus.mus, t, m.song, i + (m.offset || 0), m.layer ?? 2); }
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u8 = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s);
    },
  };
  window.__TRAILER__ = api;
}
