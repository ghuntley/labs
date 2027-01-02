// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { CHAPTERS } from './story/index.js';
import { Director, speaker } from './director.js';
import { Bot } from './bot.js';
import { blankInput } from './sim.js';
import { fresh } from './campaign.js';
import { chapterLines, lineKey } from './lines.js';
import { parsePack } from './voice.js';
import { SFX, SR } from './synth.js';
import { T } from './tuning.js';
import { rng, dampAngle, clamp } from './util.js';

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

export async function install({ R, view, stage, pres, ui, sound }) {
  await document.fonts?.ready;
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *, #talk, #talk *{transition:none!important;animation:none!important} #tr, #talkbar, #hint, #banner{display:none!important}';
  document.head.append(style);
  let d = null, bot = null, cues = [], clock = 0, acc = 0, hud = false, draw = true;
  sound.log = []; sound.score = () => {}; sound.ambience = () => {};
  ui.later = () => {};
  const idle = blankInput();

  const host = {
    scene: (b, dd, need) => pres.scene(b, dd, need),
    vista: (b, dd) => pres.vista(b, dd),
    stage: (b, m, dd) => pres.staged(b, m, dd),
    tag: (t, on) => view.S?.show(t, on),
    fx: (f, dd, instant) => pres.fx(f, dd, instant),
    line: (l, dd) => { pres.frameLine(l, dd); if (hud) ui.line(l, () => {}); },
    event: (e, dd) => {
      if (dd.sim && view.sim === dd.sim) { view.handle(e); sound.event(e, { x: dd.sim.p.x, z: dd.sim.p.z, yaw: view.cam.yaw }, dd.sim); }
      else { stage.handle(e); sound.event(e, null, null); }
    },
  };
  const flush = () => { for (const c of sound.log.splice(0)) cues.push({ t: clock, ...c }); };

  function tick(h) {
    let inp = Object.assign(idle, blankInput());
    if (d?.state === 'do') {
      if (bot?.ob !== d.sim.obj) { bot = new Bot(d.sim, api.bot); bot.ob = d.sim.obj; }
      inp = bot.step(h);
    } else if (d?.mode) d.mode.auto(inp);
    if (api.script) inp = api.script(d, inp, clock) || inp;
    if (d && ['do', 'talk', 'ride', 'transit', 'card'].includes(d.state)) d.step(h, inp);
    if (d?.sim && bot && d.state === 'do') { view.cam.yaw = dampAngle(view.cam.yaw, bot.inp.yaw, 5, h); view.cam.pitch += (clamp(bot.inp.pitch, -0.5, 0.5) - 0.08 - view.cam.pitch) * Math.min(1, h * 4); }
    api.each?.(d, h, clock);
  }

  const api = {
    R, view, stage, pres, ui, THREE, T, CHAPTERS, speaker, script: null, each: null, bot: {},
    get dir() { return d; }, get sim() { return d?.sim; }, get clock() { return clock; },
    beats: ch => CHAPTERS.find(c => c.id === ch).beats.map((b, i) => `${i} ${b.k} ${b.t || b.course || b.map || b.env || ''} ${b.text || b.title || b.lines?.[0]?.t || ''}`),
    lines: ch => chapterLines(CHAPTERS.find(c => c.id === ch)),
    // Stage beat `beat` of a chapter. `find` picks the first beat whose description contains it.
    async setup({ ch, beat = 0, find, seed = 7, skip = 0, warm = 1, hud: h = false, cam = null, prep, script = null, each = null, bot: b = {}, lines = 0 } = {}) {
      const ci = CHAPTERS.findIndex(c => c.id === ch);
      if (find) beat = api.beats(ch).findIndex(s => s.includes(find));
      if (beat < 0) throw new Error(`no beat ${find}`);
      d?.stop(); Math.random = rng(seed); sound.rnd = rng(seed + 1);
      Object.assign(api, { script: null, each: null, bot: b });
      bot = null; acc = 0; hud = h; cues = []; clock = 0; sound.log = [];
      $('hud').hidden = !h; ui.reset(); ui.line(null); ui.transit(null); ui.overlay(view, null);
      Object.assign(view.cam, { trauma: 0, kick: 0 }); view.t = 10; view.hurtK = 0; R.time = 20; pres.curFade = 0; pres.side = 1; pres.shotOf = null; pres.other = null; stage.flash = 0;
      d = new Director(CHAPTERS, fresh(), host, { god: true });
      await d.start(ci, beat);
      for (let i = 0; i < lines; i++) await d.advance(0);
      pres.fadeIn = 0; R.fx.frenzy = pres.look.frenzy;
      prep?.(d, api);
      const lead = Math.min(skip, warm);
      for (let i = 0; i < Math.round((skip - lead) * 60); i++) tick(1 / 60);
      if (d.sim) { view.cam.yaw = bot?.inp.yaw ?? d.sim.p.yaw; view.cam.init = false; }
      api.script = script; api.each = each;
      if (cam) api.camera(cam);
      clock = -lead; api.skip(lead);
      sound.log = []; cues = []; clock = 0;
      return api.state();
    },
    // A shot in deep space with no chapter behind it.
    async space({ env, ships, cam, battle = false, seed = 7, each = null }) {
      d?.stop(); d = null; bot = null; Math.random = rng(seed); sound.rnd = rng(seed + 1); hud = false; $('hud').hidden = true; ui.line(null); ui.overlay(view, null);
      Object.assign(api, { script: null, each }); cues = []; clock = 0; acc = 0; sound.log = []; view.t = 10; R.time = 20; pres.curFade = 0;
      pres.resetLook(); await stage.space(env, ships, cam); stage.battle = battle; pres.fadeIn = 0; R.fx.frenzy = 0;
      return api.state();
    },
    camera(c) { if (stage.mode === 'space') { stage.scam = c; stage.t = 0; } else view.shot(c && { snap: true, linear: true, ...c }); },
    advance: i => d.advance(i),
    skip(sec) { draw = false; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { draw = true; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed;
      if (speed < 1 && sdt > 0) { tick(sdt); acc = 0; } else acc += sdt; // slow motion steps every frame so nothing judders
      while (acc >= 1 / 60 - 1e-9) { tick(1 / 60); acc -= 1 / 60; }
      flush(); pres.frame(sdt);
      if (draw) {
        R.render(sdt);
        if (hud && d) {
          document.body.dataset.state = d.state; ui.tick(dt);
          if (d.state === 'do') { ui.ground(d.sim, () => 'E', false); ui.overlay(view, d.sim, []); }
          else if (d.state === 'ride') ui.ride(d.mode);
          else if (d.state !== 'transit') ui.overlay(view, null); else if (d.state === 'transit') ui.transit(d.mode, d.ch);
        }
      }
      clock += dt;
      return clock;
    },
    cues: () => cues,
    beam: () => !!d?.sim?.beam,
    // 16-bit PCM of one effect, base64, for offline mixing.
    sfx(name) { const a = SFX[name](), o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; return { rate: SR, pcm: b64(new Uint8Array(o.buffer)) }; },
    // The recorded MP3 of one line, base64.
    async voice(ch, who, text) {
      const p = parsePack(await (await fetch(`assets/voice/${ch}.bin`)).arrayBuffer()), e = p.index[lineKey(who, text)];
      return e ? { mp3: b64(new Uint8Array(p.buf, p.base + e[0], e[1])), dur: e[2] } : null;
    },
    state: () => (d ? { ch: d.ch.id, beat: d.bi, state: d.state, t: d.stats.time, kills: d.sim?.kills ?? d.mode?.kills ?? 0, x: d.sim?.p.x ?? d.mode?.x ?? 0, z: d.sim?.p.z ?? d.mode?.z ?? 0, foes: d.sim?.foes().length ?? 0 } : { state: stage.mode }),
  };
  window.__TRAILER__ = api;
}
