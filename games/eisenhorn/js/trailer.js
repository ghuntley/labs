// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Sim } from '../core/sim.js';
import { Ride } from '../core/ride.js';
import { bot } from '../core/bot.js';
import { T } from '../core/tuning.js';
import { rng } from '../core/util.js';
import { context, isRide, seedHistory, scaleFor } from '../core/campaign.js';
import { fresh } from '../core/save.js';
import { forbidName } from '../core/data.js';
import { chapterLines, parseVoice } from '../core/lines.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { DEFAULT_KEYS, keyName } from './input.js';
import { fullName } from './ui.js';

const $ = id => document.getElementById(id);

export async function installTrailer({ view, hud, story, order, chapter }) {
  let sim = null, ch = null, meta = null, beat = 0, cues = null, log = [], clock = 0, acc = 0, showHud = false;
  await document.fonts?.ready;
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1); hud.resize(innerWidth, innerHeight);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #banner,#toasts,#hint,.talkbar,#prompt{display:none!important}';
  document.head.append(style);
  story.sound = { play() {} }; story.voice = null; story.prefs = { ...story.prefs, textSpeed: 3, autoText: false, subtitles: true };
  const keys = a => keyName(DEFAULT_KEYS[a]?.[0]);
  view.onBoom = () => log.push({ t: clock, name: 'boom', gain: 0.3, rate: 0.7, pan: 0, duck: 0 });

  const api = {
    view, hud, story, order, THREE, T, bot, Sim, script: null, each: null, auto: true,
    get sim() { return sim; }, get clock() { return clock; }, get chapter() { return ch; },
    // ch: chapter id such as 'x20'. skip: seconds of play before the shot. edit: changes to the beat.
    async setup({ ch: id = 'x01', beat: b = 0, seed = '', skip = 0, warm = 1, hud: h = false, cam = null, prep = null, before = null, script = null, edit = null, rad = null, auto = true, gifts = null } = {}) {
      story.cancel();
      const idx = order.findIndex(c => c.id === id); meta = order[idx]; ch = await chapter(idx); beat = b;
      const B = { ...ch.beats[b], ...(edit || {}) };
      const save = fresh(); seedHistory(save, idx, order.length); if (rad != null) save.rad = rad;
      const ctx = context(order, idx, b, save); if (gifts) ctx.gifts = { ...ctx.gifts, ...gifts };
      Math.random = rng('trailer' + id + b + seed);
      const o = { seed: `${id}.${b}${seed}`, save, gifts: ctx.gifts, scale: scaleFor(idx, order.length), limp: ctx.limp };
      sim = isRide(B) ? new Ride(B, o) : new Sim(B, o); sim.god = true;
      cues = new Cues(); log = []; clock = 0; acc = 0;
      Object.assign(api, { script: null, each: null, auto });
      prep?.(sim, api);
      Object.assign(view, { t: 10, probing: false, heroPose: null, riteK: 0, talkClue: null, react: null });
      await view.enter(sim, ctx); view.fade = 0;
      hud.reset(); hud.setScore(0, true); hud.setStance(save.rad); hud.scene(`${meta.title} · ${b + 1}/${ch.beats.length}`, B.place, B.goal);
      showHud = h; $('hud').hidden = !h; $('hud').classList.remove('bare'); story.beat = b;
      document.body.dataset.phase = h ? 'act' : '';
      const lead = Math.min(skip, warm);
      for (let i = 0; i < Math.round((skip - lead) * 60); i++) { sim.update(T.stepSec, auto ? bot(sim) : {}); sim.events.length = 0; }
      api.script = script; before?.(sim, api);
      if (cam) view.cine = cam;
      view.cam.snap = true; view.cam.t = 0; clock = -lead;
      api.skip(lead);
      log = []; clock = 0; view.cam.t = 0;
      return api.state();
    },
    camera(c) { view.cine = c || null; view.cam.snap = true; },
    press(a, inp) { if (inp) sim.input = inp; sim.press(a); },
    // Show one line of this scene as a subtitle. key such as 'pre0'.
    line(key, text) {
      const l = chapterLines(ch).find(l => l.key === `${beat}.${key}`);
      $('hud').hidden = false; $('hud').classList.toggle('bare', !showHud);
      if (!sim.ride && sim.kind !== 'stage') view.cam.mode = 'talk';
      const ph = /^(pre|mid|post)/.exec(key || '')?.[0]; if (ph && !view.group) view.converse(ph);
      story.talk([[l?.who || '', text ?? l?.text ?? '']]);
      return l;
    },
    // Open this scene's own panel: 'choice', 'deduce', 'probe' or 'rite'.
    panel(kind) {
      const B = ch.beats[beat], o = { seed: `${meta.id}.${beat}` };
      $('hud').hidden = false; $('hud').classList.toggle('bare', !showHud);
      if (kind === 'choice') story.choice(B.choice); else if (kind === 'deduce') story.deduce(B.qs, o); else if (kind === 'probe') story.probe(B, o); else story.rite(B, o);
      return story.cur;
    },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed; acc += sdt;
      const h = Math.min(T.stepSec, sdt);
      while (h > 0 && acc >= h - 1e-9) {
        let i = api.auto ? bot(sim) : {};
        if (api.script) i = api.script(sim, i, clock, api) || i;
        sim.update(h, i); acc -= h; api.each?.(sim, h, clock);
      }
      const ev = sim.events.splice(0);
      for (const e of ev) { view.handle(e); if (showHud) hud.handle(sim, e); }
      for (const c of cues.frame(sim, ev, dt)) log.push({ t: clock, ...c });
      story.update(dt);
      view.render(sdt);
      if (showHud) { hud.setScore(sim.score, true); hud.update(sim, dt, keys, forbidName(sim.gifts || {})); }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Where a spoken line lives in its chapter pack, for offline mixing.
    async voice(id, key) { const v = parseVoice(await (await fetch(`assets/voice/${id}.bin`)).arrayBuffer()); return v.cues[key] || null; },
    // 16-bit PCM of one effect, base64.
    sfx(name) { const a = SFX[name](), o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { rate: SR, pcm: btoa(s) }; },
    name: fullName,
    state: () => ({ t: sim.t, ch: meta.id, beat, kind: sim.kind, score: sim.score, kills: sim.kills, foes: sim.foes.filter(f => f.st !== 'dead').length, x: sim.p.x, z: sim.p.z }),
  };
  window.__TRAILER__ = api;
}
