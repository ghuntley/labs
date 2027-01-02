// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from 'three';
import { Game, saveAt } from '../core/game.js';
import { Bot } from '../core/bot.js';
import { resetIds } from '../core/sim.js';
import { STORY } from '../core/story.js';
import { script } from '../core/script.js';
import { rng } from '../core/util.js';
import * as DATA from '../core/data.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { find, faceAt, mouth, mime } from './voice.js';
import { seedFx, COL } from './gfx/fx.js';
import { loadLook } from './gfx/figure.js';
import { $ } from './hud.js';

export async function installTrailer(app) {
  const { view, hud, ui, arcade } = app;
  let g = null, bot = null, cues = null, log = [], clock = 0, showHud = false, acc = 0;
  await document.fonts?.ready;
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #toasts,#linebar{display:none!important}';
  document.head.append(style);
  app.quiet = true; hud.manual = true; view.instant = true; view.autoCam = true;

  const drain = dt => {
    const ev = g.events.splice(0);
    for (const e of ev) { view.handle(g, e); if (showHud) hud.handle(g, e); }
    for (const c of cues.frame(g, ev, dt, view.yaw)) log.push({ t: clock, ...c });
    if (g.modal?.k === 'game' && g.modal.g.sfx.length) { for (const c of cues.arcade(g.modal.g.sfx.splice(0))) log.push({ t: clock, pan: 0, ...c }); }
    return ev;
  };
  const tick = h => {
    let i = api.still ? {} : bot.input(g, h);
    if (api.script) i = api.script(g, i, clock) || i;
    g.step(h, i); api.each?.(g, h, clock);
  };
  const api = {
    app, view, hud, ui, THREE, DATA, STORY, COL, Game, script: null, each: null, still: false,
    get game() { return g; }, get bot() { return bot; }, get clock() { return clock; },
    /** ch/st pick a story step; zone starts free roam instead. */
    async setup({ ch = 8, st = 0, zone, at, seed = 7, skip = 0, warm = 0.5, hud: h = false, cam = null, prep = null, before = null, script: sc = null, still = false, pace = 1e9, crowd = 1, looks = [] } = {}) {
      resetIds(); Math.random = rng(seed); seedFx(rng(seed * 31)); view.rand = rng(seed * 7);
      const d = saveAt(ch); d.st = st;
      g = new Game(d, { seed, god: true, crowd }); g.start(zone ? { zone, at } : {});
      app.game = g; bot = new Bot({ pace, dwell: 0.2, hunt: !!zone }); cues = new Cues(); log = []; clock = 0; acc = 0;
      Object.assign(api, { script: null, each: null, still, perf: null });
      prep?.(g, api);
      for (let i = 0; i < Math.round(skip * 60); i++) tick(1 / 60);
      g.events = g.events.filter(e => e.k === 'line' || e.k === 'modal').slice(-2);
      await Promise.all(looks.map(loadLook));
      await view.load(g);
      Object.assign(view, { fade: 0, t: 10, trauma: 0, hurtV: 0, idleLook: 9, zoom: 1, hideHero: false, hideMarks: !h, cineFocus: null, cineBars: 0, cineDof: 0, cineAt: null, emote: null, speech: { who: null, level: 0, tone: 0, face: '', on: false, held: false }, fov: 58, dof: 0, bars: 0 });
      view.flashV.set(0, 0, 0); view.S.time = 10;
      showHud = h; hud.reset(); ui.reset(); $('hud').hidden = !h; hud.clear();
      api.script = sc; before?.(g, api);
      api.camera(cam);
      clock = -warm; api.skip(warm); log = []; clock = 0;
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : api.orbit(c); view.snap = true; },
    /** Orbit around a point or entity: {at, a, spin, d, d1, h, h1, look, fov, dur}. */
    orbit({ at, a = 0, spin = 0, d = 6, d1 = d, h = 2, h1 = h, look = 1.4, look1 = look, fov = 50, dur = 4, side = 0 } = {}) {
      let t = 0;
      return (cam, dt) => {
        t += dt; const o = at || g.sim.p, u = Math.min(1, t / dur), e = u * u * (3 - 2 * u), r = d + (d1 - d) * e, an = a + spin * t;
        cam.position.set(o.x + Math.sin(an) * r, o.y + h + (h1 - h) * e, o.z + Math.cos(an) * r);
        const tgt = view.cineAt = new THREE.Vector3(o.x + Math.cos(an) * side, o.y + look + (look1 - look) * e, o.z - Math.sin(an) * side);
        cam.lookAt(tgt); view.cineFocus = new THREE.Vector3(o.x, o.y, o.z);
        if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
      };
    },
    /** Find a voiced line by its opening words. */
    line(prefix) { for (const ls of Object.values(script())) for (const l of ls) if (l.text.startsWith(prefix)) return { ...l, ...find(l) }; return null; },
    /** Show a line in the dialogue box. */
    say(prefix) { const l = api.line(prefix); g.talk([{ who: l.who, text: l.text, call: l.call }], () => {}); return l; },
    /** Perform a line on its speaker's face from `from` seconds; `pcm` is base64 16-bit mono at `rate`. */
    perform(prefix, { pcm, rate = 24000, from = 0 } = {}) {
      const l = api.line(prefix), sp = view.speech; let data = null;
      if (pcm) { const b = atob(pcm), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); data = Float32Array.from(new Int16Array(u.buffer), v => v / 32768); }
      api.perf = { l, data, rate, from }; sp.held = true; sp.who = l.who; sp.face = faceAt(l, 0); return l;
    },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60, 1, false); },
    step(dt = 1 / 60, speed = 1, draw = true) {
      const sdt = dt * speed, h = Math.min(1 / 60, sdt); acc += sdt;
      while (h > 0 && acc >= h - 1e-9) { tick(h); acc -= h; }
      const ev = drain(dt);
      if (showHud) ui.update(dt);
      if (api.perf) {
        const { l, data, rate, from } = api.perf, t = clock - from, sp = view.speech; sp.on = t >= 0 && t < l.dur; sp.face = faceAt(l, Math.max(0, t));
        if (!sp.on) sp.level = 0; else if (data) mouth(data, rate, t, sp); else mime(t, sp);
      }
      view.render(g, sdt, draw);
      if (showHud) { arcade.draw(); hud.update(g, dt, 'keys'); }
      clock += dt;
      return ev.map(e => e.k);
    },
    cues: () => log,
    sfx(name) { const a = SFX[name](), o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { rate: SR, pcm: btoa(s) }; },
    state: () => ({ t: +g.t.toFixed(4), zone: g.zone, ch: g.cur.ch, st: g.cur.st, modal: g.modal?.k || '', foes: g.sim.foes().length, kills: g.d.kills, pos: [g.sim.p.x, g.sim.p.y, g.sim.p.z].map(v => +v.toFixed(3)) }),
  };
  window.__TRAILER__ = api;
}
