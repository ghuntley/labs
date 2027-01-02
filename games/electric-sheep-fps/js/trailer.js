// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, CHAPTERS, chapter, linesOf, NAMES } from '../core/game.js';
import { Bot } from '../core/bot.js';
import { idleInput } from '../core/sim.js';
import { Sweep, LocalHub, SITES, HUNTERS, sweepLooks } from '../core/sweep.js';
import { T, ON } from '../core/tuning.js';
import { rng, lerp, easeInOut } from '../core/util.js';
import { cue } from './audio.js';
import { Synth, MOODS } from './synth.js';
import { loadScene, storyCue, storyFx, focusOf, follow, stage, isTalking, sceneLooks } from './director.js';
import { fetchVoices, decodeClip, mouthOf } from './voice.js';

const STEP = 1 / 60;

export async function installTrailer({ view, hud, prefs }) {
  await Promise.all(['600 20px Fraunces', 'italic 500 20px Fraunces', '600 20px Barlow', '700 20px Courier'].map(f => document.fonts.load(f).catch(() => {})));
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *, #hud *::before{transition:none!important;animation:none!important} #combo,#hurts,#hitm{display:none}';
  document.head.append(style);
  prefs.captions = false;

  let g = null, sw = null, hub = null, bot = null, log = [], clock = 0, showHud = false, acc = 0, cam = null, lips = null, pending = 0;
  const sim = () => sw?.sim || g?.sim;
  const reset = (seed, h) => {
    Math.random = rng(seed); g = sw = hub = cam = lips = null; log = []; clock = 0; acc = 0; pending = 0;
    Object.assign(api, { script: null, each: null, hold: true, extra: {}, pilot: true });
    Object.assign(view, { t: 20, fade: 0, fadeTo: 0, r: rng(seed), bobT: 0, bobA: 0, landK: 0, dashK: 0, deadK: 0, roll: 0, fovK: 1 });
    view.fx.seed = 1000 + seed; view.R.time = 20; bot = new Bot({ mix: true, jitter: 0.6, aim: 7, think: 99 });
    showHud = !!h; hud.reset(); $('hud').hidden = !h;
  };
  const hear = (name, o = {}) => log.push({ t: clock, name, ...o });
  const drain = quiet => {
    const out = [], s = sim();
    for (const e of (g ? g.simEvents || [] : s.events).splice(0)) { if (quiet) continue; view.onSim(e, s); const c = cue(e, s); if (c) hear(c[0], c[1]); out.push(e.t); }
    if (g) for (const e of g.events.splice(0)) { if (quiet || e.t === 'scene') continue; storyFx(view, g, e); const c = storyCue(e); if (c) hear(c[0], c[1]); out.push(e.t); }
    else sw.events.length = 0;
    return out;
  };
  const camAt = t => {
    if (!cam) return undefined; if (typeof cam === 'function') return cam(t, api);
    const k = (cam.linear ? (x => Math.max(0, Math.min(1, x))) : easeInOut)(t / (cam.sec || 3)), mix = (a, b = a) => a.map((v, i) => lerp(v, b[i], k));
    return { pos: mix(cam.from, cam.to), at: mix(cam.at, cam.at2), fov: cam.fov || 60 };
  };
  const draw = (dt, on = true) => {
    pending += dt; if (!on) return; dt = pending; pending = 0;
    let mouth = null, speaker;
    if (lips) { const t = clock - lips.t0; speaker = lips.who; mouth = t >= 0 && t < lips.buf.duration ? mouthOf(lips.buf, t) : { open: 0, wide: 0 }; }
    const o = { cam: camAt(clock), mouth, ...api.extra }; if (speaker) o.speaker = speaker;
    if (g) { if (lips) for (const c of g.cast.values()) c.talk = c.id === lips.who && clock - lips.t0 < lips.buf.duration; view.frame(dt, stage(g, showHud ? o : { targets: g.lying(), ...o })); if (showHud) hud.update(g, view, dt, () => 'E', false); }
    else { view.frame(dt, { sim: sw.sim, peers: sw.peers, ...o }); if (showHud) hud.sweep(sw, view, dt, () => 'V', false, hub.now); }
  };
  const finish = ({ warm = 0.5, cam: c, prep, script, each, extra, pilot = true }) => {
    Object.assign(api, { script: script || null, each: each || null, extra: extra || {}, pilot }); cam = c || null;
    prep?.(api); drain(true); view.snap = true; view.fade = 0; view.hands.show = sim().arm ? 1 : 0; sim().swapT = 0;
    draw(STEP); clock = -warm; api.skip(warm); log = []; clock = 0; view.stop = view.slow = 0; draw(STEP);
    return api.state();
  };
  const packs = new Map();
  const pack = ch => { if (!packs.has(ch)) packs.set(ch, fetchVoices(ch)); return packs.get(ch); };
  const findLine = (ch, text) => { const l = linesOf(chapter(ch)).find(s => s.text.includes(text)); if (!l) throw new Error(`no line "${text}" in chapter ${ch}`); return l; };

  const api = {
    view, hud, THREE, T, ON, CHAPTERS, SITES, Synth, MOODS, Bot, idleInput,
    get game() { return g; }, get sweep() { return sw; }, get sim() { return sim(); }, get clock() { return clock; }, get bot() { return bot; },
    // A campaign scene, '8.2', advanced to the nth step of a kind ('fight', 'go', 'use', 'test', 'fly', a task kind) or to a line containing `until`.
    async scene({ id = '1.1', until = '', nth = 1, seed = 7, hud: h = false, look, ...o } = {}) {
      reset(seed, h);
      const [c, s = 1] = id.split('.').map(Number), steps = chapter(c).scenes[s - 1].steps;
      let i = 0; if (until) { i = steps.findIndex(q => (q.t === until || q.kind === until || q.text?.includes(until)) && --nth <= 0); if (i < 0) throw new Error(`nothing like ${until} in ${id}`); }
      g = new Game({ ch: c, scene: s - 1, step: i, god: true, auto: true }); g.gap = 0;
      g.update(STEP); g.update(STEP); drain(true);
      await (look ? view.load(g.L, look, sceneLooks(g), g.flight, g.sc.me) : loadScene(view, g));
      return finish(o);
    },
    // A Night Sweep with an AI crew.
    async coop({ site = 0, wave = 2, crew = 3, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h);
      hub = new LocalHub(seed); sw = new Sweep({ god: true }); hub.step(STEP, sw.state);
      Object.assign(hub.w.sweep, { site, wave, end: 0 }); hub.step(STEP, sw.state); sw.sync(hub.w, 1);
      const p = sw.sim.p;
      for (let i = 0; i < crew; i++) { const a = p.yaw + (i - (crew - 1) / 2) * 0.7, q = sw.L.snap(p.x + Math.sin(a) * 4, p.z + Math.cos(a) * 4); sw.sim.addAlly('c' + i, q.x, q.z, HUNTERS[(i + 1) % HUNTERS.length]).dmg = 6; }
      await view.load(sw.L, SITES[site].look, sweepLooks(), null, 'partner');
      return finish(o);
    },
    camera(c) { cam = c; view.snap = true; },
    place(x, z, yaw = sim().p.yaw, pitch = 0) { sim().place(x, z, yaw); sim().p.pitch = pitch; view.snap = true; },
    face(name) { const t = g.aimAt(name), p = sim().p; p.yaw = Math.atan2(t.x - p.x, t.z - p.z); p.pitch = Math.atan2(t.y - sim().eyeY, Math.hypot(t.x - p.x, t.z - p.z)); },
    // Speak a voiced line of the campaign from `at` seconds into the shot. Returns its length.
    async line(ch, text, at = 0) {
      const l = findLine(ch, text), pk = await pack(ch), c = pk.clips.get(l.id);
      if (c) { lips = { who: l.who, t0: at, buf: await decodeClip(new OfflineAudioContext(1, 1, 32000), pk.bytes(l.id)) }; if (g && !g.act) g.line = { ...l, t: 0, dur: c.sec, voiced: true, name: NAMES[l.who] }; }
      return { ch, who: l.who, text: l.text, sec: c?.sec || 0 };
    },
    tick(dt) {
      if (sw) {
        let i = idleInput(); bot.t += dt; if (api.pilot) bot.fight(sw.sim, dt, i); if (api.script) i = api.script(i, clock, api) || i;
        hub.step(dt, sw.state); sw.sync(hub.w, 1); sw.step(dt, i);
      } else if (g) {
        const held = api.hold && (!g.act || g.act.type === 'test');
        if (held) { g.people(dt); g.sim.step(dt, api.script?.(idleInput(), clock, api) || idleInput()); if (g.act) { g.act.qt += dt; g.act.answered = g.act.q; } if (api.pilot && isTalking(g)) { const t = focusOf(g); if (t) follow(g.sim, t, dt); } }
        else {
          let i = api.pilot ? bot.input(g, dt) : idleInput(); if (api.script) i = api.script(i, clock, api) || i;
          if (api.hold && g.act.type !== 'fight' && g.act.type !== 'fly') { i.use = i.useHeld = false; g.sim.step(dt, i); g.people(dt); (g.simEvents ||= []).push(...g.sim.events.splice(0)); }
          else g.update(dt, i);
        }
      }
      api.each?.(api, dt, clock);
      return drain(false);
    },
    step(dt = STEP, speed = 1, on = true) {
      const out = [];
      if (speed > 0 && speed < 1 && api.smooth) out.push(...api.tick(dt * speed)); // slow motion without repeated frames
      else { acc += dt * speed; while (acc >= STEP - 1e-9) { out.push(...api.tick(STEP)); acc -= STEP; } }
      clock += dt; draw(dt * speed, on); return out;
    },
    skip(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) api.step(STEP, 1, (n - i) % 30 === 1); },
    cues: () => log,
    // Render the game's own score, effects and voices offline. Returns base64 16-bit stereo PCM.
    async audio({ sec = 30, rate = 48000, moods = [], cues = [], music = 0.5, sfx = 0.8, score = null, voices = [], voice = 1, amb = null } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(ctx, ctx.destination);
      s.music.gain.value = music; s.sfx.gain.value = sfx; if (amb) s.setAmb(amb);
      moods.forEach(([t, m, level = 1], i) => { s.setMood(m, t); s.next = t; s.level = level; s.schedule(moods[i + 1]?.[0] ?? sec); });
      for (const c of cues) if (c.t >= 0 && c.t < sec) s.fx(c.name, c, c.t);
      const vb = ctx.createGain(); vb.gain.value = voice * T.voiceGain; vb.connect(ctx.destination);
      for (const v of voices) { // { t, ch, text, gain, from, len }
        const buf = await decodeClip(ctx, (await pack(v.ch)).bytes(findLine(v.ch, v.text).id));
        const src = ctx.createBufferSource(), gn = ctx.createGain(), from = v.from || 0, len = Math.min(v.len || 99, buf.duration - from);
        src.buffer = buf; src.connect(gn); gn.connect(vb); gn.gain.setValueAtTime(v.gain ?? 1, v.t); gn.gain.setTargetAtTime(0, v.t + len - 0.05, 0.02);
        src.start(v.t, from, len + 0.05);
        const k = 10 ** (-T.duckDb / 20); s.speakOver(true, { music: k, amb: k, sfx: 0.6 }, 0.08, Math.max(0, v.t - 0.1)); s.speakOver(false, {}, 0.2, v.t + len);
      }
      score?.(s, ctx);
      const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = '';
      for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => { const s = sim(); return { clock, mode: sw ? 'sweep' : g?.act?.type || (g?.line ? 'talk' : 'idle'), level: s?.L.id, p: s && [s.p.x, s.p.y, s.p.z, s.p.yaw], foes: s?.alive, line: g?.line?.text }; },
  };
  window.__TRAILER__ = api;
}
