// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './three.js';
import { Game, emptyInput } from '../core/game.js';
import { Bot } from '../core/bot.js';
import { Coop } from '../core/coop.js';
import * as S from '../core/state.js';
import * as D from '../core/data.js';
import { T, F } from '../core/tuning.js';
import { CHAPTERS } from '../story/chapters.js';
import { rng, wrap } from '../core/util.js';
import { Cues, lineKey, songFor } from './cues.js';
import { SFX, SONGS } from './sounds.js';
import { VOICE, PACKS } from './voice.js';
import { findLine, packOf } from './audio.js';
import { Scenes } from './scenes.js';
import { Menu } from './menu.js';
import { $ } from './dom.js';

/** Orbiting camera around a point or an entity. Angles in radians, distances in metres. */
export function orbit({ on, x, y, z, a0 = 0, spin = 0.2, d0 = 6, d1 = d0, h0 = 1.5, h1 = h0, look = 1.2, dur = 4, fov = 50, rel = false, side = 0, k = 6 } = {}) {
  let t = 0, c = null, base = null;
  return (cam, v, dt) => {
    t += dt; const u = Math.min(1, t / dur), e = u * u * (3 - 2 * u);
    const o = typeof on === 'function' ? on(v.g) : on || v.g.p, ve = v.of(o) || o;
    const tx = x ?? ve.x, tz = z ?? ve.z, ty = y ?? v.gy(tx, tz);
    if (!c) c = [tx, ty, tz]; else { const f = 1 - Math.exp(-k * dt); c[0] += (tx - c[0]) * f; c[1] += (ty - c[1]) * f; c[2] += (tz - c[2]) * f; }
    if (base === null) base = rel ? o.yaw || 0 : 0;
    const a = wrap(base + a0 + spin * t), d = d0 + (d1 - d0) * e;
    cam.position.set(c[0] + Math.sin(a) * d, c[1] + h0 + (h1 - h0) * e, c[2] + Math.cos(a) * d);
    cam.lookAt(c[0] + Math.cos(a) * side, c[1] + look, c[2] - Math.sin(a) * side);
    cam.fov = fov;
  };
}

export async function installTrailer({ view, hud, stage, G }) {
  let g = null, bot = null, coop = null, cues = null, log = [], clock = 0, showHud = false, acc = 0, mouth = null;
  await document.fonts?.ready;
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important} #talkbox.done #talknext{opacity:0}';
  document.head.append(style);
  const menu = new Menu({ sound() {} });
  const scenes = new Scenes({ sound: null, auto: () => false, setAuto() {}, instant: () => true, next() {}, quit() {}, flush() {}, coop: () => coop, menu, touch: () => true, pad: () => false });
  const idle = emptyInput();
  const ready = async () => { while (!view.syncWorld()) await new Promise(r => setTimeout(r, 10)); };

  const tick = (dt, draw) => {
    acc += dt; const h = 1 / 60;
    while (acc >= h - 1e-9) {
      acc -= h;
      let i = api.hold || (api.holdTalk && g.mode !== 'play') ? idle : bot.step(h);
      if (api.script) i = api.script(g, i, clock) || i;
      g.update(h, i); coop?.update(h); api.each?.(g, h, clock);
    }
    const ev = g.drain();
    view.handle(ev);
    for (const c of cues.frame(g, ev, dt, view.cam.yaw)) log.push({ t: +clock.toFixed(3), ...c });
    for (const e of ev) if (e.t === 'line') log.push({ t: +clock.toFixed(3), line: findLine(packOf(g.ch.n), lineKey(e.line.who, e.line.text)), who: e.line.who, text: e.line.text });
    if (mouth) for (const e of g.ents) if (e.talking) e.talk = true;
    view.mouth = mouth ? mouth(clock) : -1;
    if (view.L === g.L) view.update(g.stop > 0 ? dt * 0.15 : g.slow > 0 ? dt * T.slowMoScale : dt, dt);
    if (showHud) {
      for (const e of ev) if (e.t === 'bark') hud.bark(e.who, e.text, 3);
      hud.handle(g, ev); scenes.handle(g, ev); scenes.update(dt); hud.slowT = 0; hud.update(g, dt, coop);
    }
    if (draw) view.render();
    clock += dt;
    return ev;
  };

  const api = {
    view, hud, stage, scenes, THREE, S, D, T, F, CHAPTERS, SFX, SONGS, VOICE, PACKS, orbit, lineKey, findLine, songFor, script: null, each: null, hold: false, holdTalk: false,
    get game() { return g; }, get coop() { return coop; }, get clock() { return clock; }, get bot() { return bot; },
    async setup({ ch = 8, beat = 0, seed = 7, skip = 0, warm = 0.5, hud: h = false, cam = null, prep = null, before = null, script = null, god = true, peers = false, delay = 0.05, until = null, holdTalk = false } = {}) {
      Math.random = rng(seed * 977);
      await G.preload(CHAPTERS[ch - 1]);
      g = new Game({ ch, beat, seed, god, staged: true }); g.noFeats = true;
      bot = new Bot(g, { delay, skill: 1 }); coop = peers ? new Coop(g, { seed }) : null; cues = new Cues(seed);
      Object.assign(api, { script: null, each: null, hold: false, holdTalk: false }); mouth = null; acc = 0; log = [];
      prep?.(g, api);
      for (let i = 0; i < Math.round(skip * 60); i++) { g.update(1 / 60, bot.step(1 / 60)); g.events.length = 0; }
      if (until) for (let i = 0; i < 60 * 240 && !until(g); i++) { g.update(1 / 60, bot.step(1 / 60)); g.events.length = 0; }
      api.holdTalk = holdTalk;
      view.bind(g); Object.assign(view, { override: null, time: 10, noCine: false }); Object.assign(view.cam, { auto: true, cine: null, partner: null, speaker: null, want: T.camDistM, pitch: T.camPitch, lineN: 0 });
      stage.time = 10;
      await ready();
      hud.reset(); scenes.bind(g); showHud = h; $('hud').hidden = !h;
      if (g.line) g.emit('line', { line: g.line, e: g.ents.find(e => e.talk) });
      if (g.goal?.boss && !g.events.some(e => e.t === 'boss')) g.emit('boss', { e: g.goal.boss, def: g.goal.boss.def });
      api.script = script; before?.(g, api);
      api.camera(cam);
      clock = -warm;
      for (let i = 0; i < Math.round(warm * 60); i++) { tick(1 / 60, false); if (view.L !== g.L) await ready(); }
      view.fadeIn = 0; log = []; clock = 0;
      tick(0, true);
      return api.state();
    },
    camera(c) { view.override = !c ? null : typeof c === 'function' ? c : orbit(c); view.cam.snap = true; },
    /** Speak a line on cue, with an optional loudness envelope sampled at 30 Hz. */
    speak(who, text, env, dur = 3) {
      const e = who === 'carl' ? g.carl : who === 'donut' ? g.cat : g.npc(who);
      for (const o of g.ents) { o.talk = false; o.talking = false; }
      const t0 = clock;
      if (g.mode === 'talk') g.say(who, text); else { hud.bark(who, text, dur); if (e) { e.talking = true; } }
      mouth = env ? t => env[Math.floor((t - t0) * 30)] || 0 : null;
      return findLine(packOf(g.ch.n), lineKey(who, text));
    },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) tick(1 / 60, false); },
    step(dt = 1 / 60) { return tick(dt, true).map(e => e.t); },
    cues: () => log,
    state: () => ({ t: g.time, ch: g.ch.n, beat: g.bi, kind: g.beat?.t, mode: g.mode, set: g.set, foes: g.foes().length, line: g.line?.text, pos: [g.p.x, g.p.z, g.p.yaw] }),
  };
  window.__TRAILER__ = api;
}
