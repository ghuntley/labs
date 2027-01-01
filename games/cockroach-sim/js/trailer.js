// Deterministic capture hook for ?trailer=1. No wall clock, audio output, storage or network.
import { T, rng, lerp } from './tuning.js';
import { Game } from './game.js';
import { Bot } from './bot.js';
import { noInput } from './roach.js';
import { groundAt } from './layout.js';
import { soundFor, cues } from './audio.js';

export async function boot(view, actors, hud) {
  try { await Promise.all(['40px Serif', 'italic 20px Serif', '16px Sans', '12px Mono'].map(f => document.fonts.load(f))); } catch {}
  // Seed cosmetic randomness too.
  Math.random = rng(1234);
  const STEP = 1 / T.stepHz;
  let game, bot, manual = null, cam = null, log = [], clock = 0, shotT = 0, showHud = false, follow = [], ear = {};
  hud.keyFor = a => ({ act: 'E', leap: 'Space', dash: 'Shift', cam: 'C' })[a];

  function advance(h, n = 1) {
    for (let i = 0; i < n; i++) {
      let inp;
      if (typeof manual === 'function') inp = { ...noInput(), ...manual(game, shotT) };
      else if (manual) { inp = { ...noInput(), ...manual }; manual = { ...manual, leap: false, dash: false, act: false }; }
      else inp = bot.think(game, game.p, game.self, h);
      for (const f of follow) f(game, h);
      game.step(h, inp);
      for (const e of game.fx.splice(0)) {
        if (e.type === 'stage') continue;
        actors.event(e, game); api.onEvent?.(e, game);
        log.push({ t: +clock.toFixed(4), type: e.type, x: e.x, y: e.y, z: e.z, v: e.v, combo: e.combo, mine: e.mine, cause: e.cause, sound: soundFor(e, game) });
      }
      cues(game, ear, h, (name, o) => log.push({ t: +clock.toFixed(4), type: 'cue', sound: [name, o] }));
      clock += h; shotT += h;
    }
  }
  function draw(dt) {
    actors.update(game, dt, 1);
    const p = game.p;
    view.override = cam ? cam(p, shotT, game) : null;
    if (!cam) view.updateCamera(dt, p);
    view.render(dt);
    if (showHud) hud.update(game, dt);
  }

  const api = {
    view, actors, hud, T,
    get game() { return game; },
    // Stage a scene.
    reset({ stage = 0, seed = 3, bots = 2, at, yaw, warm = 0, t = 0, calm = false, god = true, hud: h = false, stock = 0, carry = 0, molts = [], time = 10, goalMul = 1 } = {}) {
      Math.random = rng(seed * 77 + 1);
      view.load(stage); view.time = time; view.trauma = 0; view.hurtK = 0; view.cam.mode = 0; view.intro = 0; view.speedK = 0; view.fade = 0;
      view.kit.mantaPose = null;
      game = new Game({ seed, stage, bots, calm, god, goalMul });
      bot = new Bot(seed, { hero: true }); manual = null; cam = null; follow = []; log = []; shotT = 0; ear = {}; clock = 0;
      actors.fx.r = rng(seed); actors.hideHero = false; actors.noTrail = !h; actors.guide = false; actors.lookAt = null; actors.onImpact = null;
      game.colony.t = t; game.colony.stock = stock; game.self.carry = carry;
      for (const m of molts) game.p.molts.add(m);
      if (at) api.place(at[0], at[1], yaw, at[2]);
      actors.build(game); game.fx.length = 0;
      showHud = h; document.getElementById('hud').hidden = !h; hud.reset(); hud.noMarks = false;
      document.body.dataset.screen = 'play';
      if (warm) { const n = Math.round(warm / STEP); for (let i = 0; i < n; i++) { advance(STEP); if (i > n - 30) actors.update(game, STEP, 1); } log = []; shotT = 0; }
      actors.hero.resetPose(); actors.update(game, STEP, 1);
      view.snapCamera(game.p);
      return api.state();
    },
    place(x, z, yaw = Math.PI, y) { const r = game.p; r.reset(x, y ?? groundAt(game.L, x, z, 6, 0), z, yaw); game.sync(r); actors.hero?.resetPose(); view.snapCamera(r); },
    // Take over a nestmate: fn(game, roach, t) -> input.
    puppet(i, fn) { const b = game.bots[i]; b.ai.think = (g, r) => ({ ...noInput(), ...fn(g, r, shotT) }); b.ai.task = { kind: 'fetch' }; },
    mate(i, x, z, yaw = Math.PI) { const b = game.bots[i]; b.r.reset(x, groundAt(game.L, x, z, 6, 0), z, yaw); b.r.shell = 3; b.ai.reset(); game.sync(b.r); },
    input(o) { manual = o; },
    direct(fn) { follow.push(fn); },
    camera(fn) { cam = typeof fn === 'function' ? fn : fn ? () => fn : null; if (!cam) view.snapCamera(game.p); },
    // Orbit helper: angle relative to heading (0 = in front), or absolute with abs.
    orbit({ a = 0.6, a1 = a, d = 10, d1 = d, h = 3, h1 = h, fov = 45, fov1 = fov, up = 1, ahead = 0, dur = 3, abs = false, side = 0, dof, lag = 0 } = {}) {
      let s = null;
      cam = (p, t) => {
        const u = Math.min(1, t / dur), e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
        if (!s) s = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
        const k = lag ? 1 - Math.exp(-lag / 60) : 1;
        s.x += (p.x - s.x) * k; s.y += (p.y - s.y) * k; s.z += (p.z - s.z) * k;
        let dy = p.yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * (lag ? k * 0.5 : 1);
        const an = (abs ? 0 : s.yaw) + lerp(a, a1, e), D = lerp(d, d1, e);
        const lx = s.x + Math.sin(s.yaw) * ahead + Math.cos(an) * side, lz = s.z + Math.cos(s.yaw) * ahead - Math.sin(an) * side;
        return { pos: [s.x + Math.sin(an) * D, s.y + lerp(h, h1, e), s.z + Math.cos(an) * D], look: [lx, s.y + up, lz], fov: lerp(fov, fov1, e), dof };
      };
    },
    slam(dx, dz, warn) { return game.colony.addSlam(game.p.x + dx, game.p.z + dz, undefined, warn).id; },
    warm(sec, drawLast = 0.5) { const n = Math.round(sec / STEP); for (let i = 0; i < n; i++) { advance(STEP); if (i >= n - drawLast / STEP) { actors.update(game, STEP, 1); if (cam) cam(game.p, shotT, game); else view.updateCamera(STEP, game.p); } } log = []; },
    step(dt = STEP, { speed = 1, render = true } = {}) {
      const sim = dt * speed, n = Math.max(1, Math.ceil(sim / STEP - 1e-6));
      if (sim > 0) advance(sim / n, n);
      if (render) draw(sim); else actors.update(game, sim, 1);
      return clock;
    },
    events() { return log.splice(0); },
    state() { const p = game.p, c = game.colony; return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, t: c.t, phase: c.phase, stock: c.stock, carry: game.self.carry, haul: game.self.haul, hunters: c.hunters.map(h => ({ x: h.x, z: h.z, state: h.state })), feasts: c.feasts.map(f => ({ x: f.x, z: f.z, on: f.on })) }; },
    // Render sound offline: cues [{t, name, o}], returns base64 16-bit stereo PCM.
    async audio(sec, list = [], score) {
      const { Synth } = await import('./synth.js'), music = await import('./music.js');
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * 48000), 48000), s = new Synth(ctx, ctx.destination);
      for (const c of list) s.play(c.name, c.t, c.o || {});
      if (score) score(s, music);
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), out = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const bytes = new Uint8Array(out.buffer); let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
  };
  api.reset({});
  draw(STEP);
  window.__TRAILER__ = api;
}
