// Deterministic capture for ?trailer=1. No wall clock, audio, storage or network.
import * as THREE from 'three';
import { Watch } from './sim.js';
import { Bot } from './bot.js';
import { Link } from './link.js';
import { T } from './tuning.js';
import { Hud, speaker } from './hud.js';
import { cuesFor, bedFor } from './cues.js';
import { poseSelf, clearCine, look, v3, endScene } from './scenes.js';
import { alongRoute, groundY } from './layout.js';

const $ = id => document.getElementById(id);

export async function boot(view) {
  try { await Promise.all(['40px Fell', '20px Caslon', 'italic 20px Caslon', '700 16px "Courier Prime"', '16px "Courier Prime"'].map(f => document.fonts.load(f))); } catch {}
  view.resize(innerWidth, innerHeight, 1);
  const prefs = { hints: false, captions: false, toggle: false, assist: false };
  const keys = { front: 'KeyW', left: 'KeyA', right: 'KeyD', dugout: 'KeyS', duck: 'KeyC', act: 'KeyE', fire: 'Space', reload: 'KeyR', flare: 'KeyF', mask: 'KeyG', notes: 'KeyN' };
  const hud = new Hud({ prefs, keys, onAct() {}, onRelease() {} });
  const input = { x: innerWidth / 2, y: innerHeight / 2, aiming: false, mouse: true };
  let w, link, bot = null, log = [], acc = 0, useHud = false, subs = true, lines = [], clock = 0, script = null, filter = null;
  // Math.random is only touched by cosmetic code; pin it anyway.
  let rs = 1; Math.random = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);

  const ear = () => ({ x: view.camPos.x, z: view.camPos.z });
  function sub(name, text, cls = '', dur) {
    if (!subs) return;
    if (filter && !filter({ name, text, cls })) return;
    lines = lines.filter(l => l.cls !== cls || cls === '');
    if (lines.length > 1) lines.shift();
    lines.push({ name, text, cls, t: dur ?? Math.min(5, 2 + text.length * 0.05) });
  }
  function drain(quiet) {
    for (const e of w.events.splice(0)) {
      if (quiet) continue;
      view.on(e);
      if (useHud) hud.on(e, view);
      else if (e.type === 'say' && !e.idle) sub(speaker(e.who, w), e.text, e.who === 'you' ? 'you' : '');
      else if (e.type === 'voice' && !e.text.startsWith('(only')) sub(e.near ? (e.who ?? 'The man') : 'Voice', e.text, 'voice');
      log.push({ t: clock, type: e.type, e: JSON.parse(JSON.stringify(e, (k, v) => k === 'ref' || k === 'raid' && typeof v === 'object' ? undefined : v)), cues: cuesFor(e, w, ear()), ear: { ...ear(), yaw: view.camYaw } });
    }
  }
  function tick(dt, quiet) {
    if (bot) bot.update(dt);
    w.step(dt); link?.step(dt);
    drain(quiet);
  }
  function drawSubs(dt) {
    const box = $('cineSubs').firstElementChild;
    for (const l of lines) { l.t -= dt; l.age = (l.age ?? 0) + dt; }
    lines = lines.filter(l => l.t > 0);
    box.replaceChildren(...lines.map(l => {
      const d = document.createElement('div'); d.className = 'line ' + l.cls; d.style.opacity = Math.min(1, l.age / 0.15, l.t / 0.3);
      if (l.name) { const b = document.createElement('b'); b.textContent = l.name; d.append(b); }
      d.append(l.text); return d;
    }));
  }

  const api = {
    // reset({seed, kind, at, calm, hud, subs, auto, gasFirst, neighbours})
    reset({ seed = 7, kind, at = 0, calm = false, hud: h = false, subs: s = true, auto = false, gasFirst, neighbours = false } = {}) {
      rs = seed + 1;
      w = new Watch({ seed, kind, calm, gasFirst });
      link = neighbours ? new Link(w) : null;
      clearCine(view); view.bind(w); view.noAmbient = false; view.alwaysShadow = true; view.expMul = 1; view.rainScale = 1;
      view.prefs.shake = 0.8; view.prefs.flash = 0.9; view.prefs.motion = 1;
      hud.reset(w); hud.prefs.hints = false;
      useHud = h; subs = s; lines = []; log = []; acc = 0; clock = 0; script = null; filter = null; bot = null;
      input.aiming = false;
      $('hud').hidden = !h; $('cineSubs').hidden = h || !s; $('netText').textContent = 'Live line · 3 players'; $('net').dataset.s = 'live';
      if (at > 0) api.skip(at);
      if (auto) bot = new Bot(w);
      view.snapAdapt = true; view.update(1 / 60); view.snapAdapt = false;
      return api.state();
    },
    skip(sec) { const b = new Bot(w); const end = w.t + sec; while (w.t < end && !w.over) { b.update(1 / 30); w.step(1 / 30); link?.step(1 / 30); w.events.length = 0; } view.snapped = false; },
    warm(sec = 1) { for (let i = 0; i < sec * 30; i++) { tick(1 / 30); script?.(api, 1 / 30); view.update(1 / 30); drawSubs(1 / 30); if (useHud) hud.update(1 / 30, view, input); } view.snapAdapt = true; view.update(0.001); view.snapAdapt = false; log = []; },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed; clock += dt; acc += sdt;
      while (acc >= T.stepSec - 1e-9) { tick(T.stepSec); acc -= T.stepSec; }
      script?.(api, sdt); drain();
      view.update(sdt);
      if (useHud) { hud.slow = Math.min(hud.slow, 0); hud.update(sdt, view, input); }
      drawSubs(dt);
      view.render();
      return api.state();
    },
    cmd(c, a) { const r = w.cmd(c, a); drain(); return r; },
    auto(on = true) { bot = on ? new Bot(w) : null; },
    // camera(fn | {pos, at, fov} | null). A function receives (t, api) each frame.
    camera(c, self = true) {
      if (!c) { clearCine(view); view.snapped = false; return; }
      let t = 0;
      if (self) poseSelf(view); else view.showSelf = false;
      view.cine = (v, dt) => { t += dt; const k = typeof c === 'function' ? c(t, api) : c; return look(v3(...k.pos), v3(...k.at), k.fov ?? 50, k.roll ?? 0); };
    },
    look(yaw, pitch = 0) { view.look.yaw = yaw; view.look.pitch = pitch; view.directLook = false; },
    aimAt(x, y, z) { const d = Watch.dirTo(x, y, z); view.look.yaw = Math.atan2(-d.x, -d.z); view.look.pitch = Math.asin(d.y) + 0.035; return d; },
    shoot(i = 0) { const t = w.targets().filter(t => t.kind === 'raider')[i]; if (!t) return false; w.p.bolt = 0; if (!w.p.loaded) w.p.loaded = 5; return api.cmd('fire', { dir: Watch.dirTo(t.x, t.y, t.z) }); },
    script(fn) { script = fn; },
    sub, subFilter(fn) { filter = fn; }, clearSubs() { lines = []; },
    end() { endScene(view, w); },
    events() { const o = log; log = []; return o; },
    bed: () => bedFor(w),
    state() { return { t: +w.t.toFixed(4), clock: w.clock, face: w.p.facing, up: w.p.up, hp: w.p.health, morale: +w.morale.toFixed(3), ammo: w.ammo, raiders: w.raiders.filter(e => e.alive).length, voice: w.voice.state, out: w.out ? +w.out.s.toFixed(4) : null, cam: view.cam.position.toArray().map(v => +v.toFixed(3)) }; },
    get w() { return w; }, get link() { return link; }, view, hud, input, THREE, T, Watch, alongRoute, groundY,
  };
  api.reset();
  api.step();
  window.__TRAILER__ = api;
}
