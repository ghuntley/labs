// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import * as C from '../core/campaign.js';
import { Bot } from '../core/bot.js';
import { emptyInput } from '../core/sim.js';
import { T, FEEL } from '../core/tuning.js';
import { rng } from '../core/util.js';
import { Cues, beds, scoreFor } from './cues.js';
import { SFX, SR, music } from './synth.js';
import { shot } from './director.js';
import { beatClips } from '../core/voice.js';

const b64 = a => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { rate: SR, pcm: btoa(s) }; };

export async function installTrailer({ view, hud, input }) {
  let g = null, bot = null, cues = null, log = [], clock = 0, showHud = false, acc = 0;
  await document.fonts?.ready;
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1);
  const st = document.createElement('style');
  st.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #tr .row,#keys,#hint{display:none!important}';
  document.head.append(st);
  hud.instant = true;

  const api = {
    view, hud, THREE, C, T, FEEL, shot, emptyInput, script: null, each: null,
    get game() { return g; }, get clock() { return clock; },
    // ch is 1-based, b is 0-based.
    async setup({ ch = 1, b = 0, seed, skip = 0, warm = 1, hud: h = false, cam = null, prep = null, before = null, script = null, lines = false, gap = 1.5 } = {}) {
      Math.random = rng((seed ?? ch * 31 + b) + 5);
      g = C.startBeat(ch, b, { god: true, speech: 0, ...(seed !== undefined ? { seed } : {}) }); g.camAssist = true; g.endDelay = 1e9;
      if (!lines && !g.manualLines) g.lines = [];
      bot = new Bot(); bot.gap = gap; cues = new Cues(); log = []; acc = 0; api.script = api.each = null;
      prep?.(g, api);
      const lead = Math.min(skip, warm);
      for (let i = 0; i < Math.round((skip - lead) * 60); i++) { g.update(1 / 60, bot.read(g, 1 / 60)); g.events.length = 0; }
      view.cine = null; view.fade = 0; view.fov = T.fovDeg;
      await view.enter(g);
      api.script = script; before?.(g, api);
      showHud = h; document.getElementById('hud').hidden = !h;
      hud.reset(h ? g : null, 0); if (h) hud.header(`${ch}.${b + 1} · ${C.chapter(ch).title}`, g.beat.goal);
      input.setMap(g);
      api.camera(cam);
      clock = -lead; api.skip(lead); if (!lead) api.skip(1 / 60);
      log = []; clock = 0;
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c[0], c[1] || {}); },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = Math.min(1 / 60, sdt); acc += sdt;
      while (h > 0 && acc >= h - 1e-9) { let I = bot.read(g, h); if (api.script) I = api.script(g, I, clock) || I; g.update(h, I); acc -= h; api.each?.(g, h, clock); }
      const ev = g.events.splice(0);
      if (g.narr) { g.narr.t += dt; g.mouth = g.narr.env ? g.narr.env[Math.floor(g.narr.t * 50)] || 0 : 0.5 + 0.5 * Math.sin(g.narr.t * 14); }
      for (const e of ev) { view.handle(e); if (showHud) hud.handle(e); }
      for (const c of cues.frame(g, ev, dt)) log.push({ t: clock, ...c });
      view.slow = 0; view.render(sdt);
      if (showHud) { hud.update(g, dt); for (const f of [...document.getElementById('feed').children]) { f._t -= dt; if (f._t <= 0) f.remove(); else f.style.opacity = Math.min(1, f._t * 2.5); } }
      clock += dt;
      return ev.map(e => e.type);
    },
    // Shows line i of the scene and moves the speaker's mouth along `env` (50 values a second).
    say(i, env = null, caption = true) {
      const l = g.lines[i] || { who: '', title: '', text: '' }, clip = beatClips(g.ch, g.bi)?.[i];
      const dur = env ? env.length / 50 : clip?.dur || 2;
      l.i = i;
      g.narr = { cur: l, t: 0, dur, env, get speaking() { return this.t < this.dur; } };
      if (g.manualLines) { g.cur = l; g.age = 0; g.dur = dur + 1; }
      const e = { type: 'line', line: l, dur, talk: !!g.manualLines, voiced: true };
      view.handle(e);
      if (showHud && caption) { if (g.manualLines) hud.handle(e); else hud.voiced({ type: 'speak', line: l, dur }); }
      return { who: l.who, text: l.text, dur, clip };
    },
    cues: () => log, beds: () => beds(g), score: () => scoreFor(g),
    sfx: name => b64(SFX[name]()), music: name => b64(music(name)),
    state: () => ({ t: +g.t.toFixed(4), ch: g.ch, b: g.bi, mode: g.mode, state: g.state, score: g.score, progress: +g.progress.toFixed(4), pose: g.pose().map(v => +v.toFixed(3)) }),
  };
  window.__TRAILER__ = api;
}
