// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game } from '../core/game.js';
import { CHAPTERS } from './story/index.js';
import { Course, COURSES, coursePilot } from '../core/course.js';
import { Raid, LocalHub } from '../core/raid.js';
import { N } from '../core/net.js';
import { T, FEEL } from '../core/tuning.js';
import { rng, lerp, easeInOut } from '../core/util.js';
import { Sound } from './audio.js';
import { Synth, MOODS } from './synth.js';
import { PEER_COLORS } from './live.js';
import { preload } from './gfx/people.js';
import { fetchVoices, decodeClip, mouthOf } from './voice.js';
import { voiceKey, spokenSteps } from '../core/voice.js';

const KEYS = { act: 'E', alt: 'F', dash: 'Space', run: 'Shift', left: 'A', right: 'D', skip: 'Tab' };
const NAMES = ['Quine', 'Automatic Jack', 'Cowboy 41', 'Cowboy 07', 'Cowboy 88', 'Cowboy 12', 'Cowboy 63'];
const settle = () => new Promise(r => setTimeout(r, 30));

export async function installTrailer({ view, hud, prefs }) {
  await Promise.all(['400 20px Michroma', '500 20px Saira', '700 20px Saira'].map(f => document.fonts.load(f).catch(() => {})));
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #combo{opacity:0}';
  document.head.append(style);
  prefs.textSpeed = 1.5;

  let g = null, raid = null, hub = null, log = [], clock = 0, showHud = false, comboT = -9, acc = 0;
  const ear = Object.create(Sound.prototype);
  ear.play = (name, o = {}) => log.push({ t: clock, name, ...o });
  ear.setMood = () => {};
  view.onCue = n => ear.play(n);
  const combo = hud.combo.bind(hud); hud.combo = t => { combo(t); comboT = clock; };

  const reset = (seed, h) => {
    Math.random = rng(seed); g = raid = hub = null; log = []; clock = 0; acc = 0; comboT = -9;
    Object.assign(api, { script: null, each: null, peers: null, hold: true, lips: null });
    Object.assign(view, { t: 20, tr: 0, fl: 0, k: {}, lastFlash: -9, fade: 0, fadeTo: 0, camHook: null, hideCraft: false, hideMarks: !h, frame: 0, lastWho: null, side: 1, dirty: true, g: null });
    view.fx.seed = 1000 + seed; view.cues.seed = 1000 + seed; view.R.time = 20;
    showHud = !!h; hud.voice = null; hud.reset(); $('hud').hidden = !h;
  };
  const drain = (quiet) => {
    const out = [];
    for (const e of g.events.splice(0)) {
      if (['scene', 'run', 'runEnd'].includes(e.type)) continue;
      view.event(e); if (quiet) continue;
      ear.event(e); out.push(e.type === 'runEv' ? e.e.type : e.type);
      if (e.type === 'runEv') hud.runEv(e.e);
      if (e.type === 'fx' && e.name === 'optic') hud.optic(e.text);
      if (e.type === 'perfect') hud.combo('Perfect dodge +100');
    }
    return out;
  };
  const loaded = async () => {
    view.update(0);
    await Promise.all([...view.people.values()].map(e => e.job));
    for (let i = 0; i < 100 && [...view.peers.values()].some(e => !e.f); i++) await settle();
    for (const e of view.people.values()) e.alpha = 1;
    view.snap = true; view.update(0);
  };
  const kind = () => g.mode === 'play' ? g.goal.t : g.mode;
  // Run the script forward without playing it.
  const seek = (until, nth = 1) => {
    for (let i = 0; i < 5000; i++) {
      const k = kind();
      const hit = typeof until === 'function' ? until(g, k) : k === until || (until === 'play' && g.mode === 'play') || (until === 'goal' && (g.mode === 'play' || k === 'task' || k === 'run'));
      if (hit && --nth <= 0) return true;
      if (k === 'say' || k === 'wait') g.mode = 'next';
      else if (k === 'choose') g.choose(0);
      else if (g.mode === 'play' && until === 'task' && k === 'task') { const m = g.where(g.goal.at); g.p.x = m.x; g.p.z = m.z; g.startTask(g.goal); continue; }
      else if (['play', 'task', 'run'].includes(g.mode)) g.skipGoal();
      else if (k === 'leave' || k === 'chapterEnd') return false;
      if (g.mode === 'next') g.next();
    }
    return false;
  };
  const finish = async ({ warm = 0.5, cam, prep, script, each, peers }) => {
    Object.assign(api, { script: script || null, each: each || null, peers: peers || null });
    prep?.(api); api.camera(cam || null);
    if (api.peers) view.setPeers(api.peers(api, -warm));
    if (g && !view.cv) await loaded();
    clock = -warm; api.skip(warm); log = []; clock = 0; comboT = -9;
    view.render(0);
    return api.state();
  };

  const packs = new Map();
  const pack = ch => { if (!packs.has(ch)) packs.set(ch, fetchVoices(ch)); return packs.get(ch); };
  // Find a spoken line of chapter `ch` containing `text`.
  const findLine = (ch, text) => { const l = spokenSteps(CHAPTERS[ch - 1]).find(s => s.text.includes(text)); if (!l) throw new Error(`no line "${text}" in chapter ${ch}`); return l; };

  const api = {
    view, hud, THREE, T, FEEL, COURSES, CHAPTERS, Course, Synth, MOODS, coursePilot,
    get game() { return g; }, get raid() { return raid; }, get clock() { return clock; },
    get course() { return raid?.c || g?.course; },

    // A campaign scene, e.g. '4.6', advanced to the nth matching moment.
    async scene({ id = '1.1', until = 'play', nth = 1, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h);
      const [c, s] = id.split('.').map(Number);
      g = new Game(CHAPTERS, { chapter: c - 1, scene: s - 1 }); g.auto = true;
      g.hurtPlayer = () => {};
      await view.enter(g);
      seek(until, nth); drain(true);
      if (g.course) { g.course.hurt = () => false; await view.startCourse(g.course); }
      else { view.yaw = g.p.yaw; for (const a of g.actors.values()) if (a.path && !a.chased && !a.follow) { [a.x, a.z] = a.path.at(-1); a.path = null; } }
      return finish(o);
    },
    // A bare course, `at` seconds in.
    async run({ id = 'home', at = 3, seed = 7, hud: h = false, lines = [], ...o } = {}) {
      reset(seed, h);
      g = new Game(CHAPTERS); g.auto = true; g.events.length = 0; view.g = g;
      g.cur = { t: 'run', course: id, label: COURSES[id].label, lines };
      g.startRun(g.cur); g.events.length = 0; g.course.hurt = () => false;
      for (let i = 0; i < at * 60; i++) g.course.step(T.stepSec, coursePilot(g.course));
      g.course.events.length = 0;
      await view.startCourse(g.course);
      return finish(o);
    },
    // The co-op raid with a full flight of wingmen.
    async coop({ at = 2, crew = 5, open = false, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h);
      hub = new LocalHub(seed); raid = new Raid(); raid.c.hurt = () => false;
      for (let i = 0; i < at * 60; i++) { raid.step(T.stepSec, coursePilot(raid.c)); hub.step(T.stepSec, raid.state); raid.sync(hub.w, 1); }
      if (open) { hub.w.raid.foes = []; raid.sync(hub.w, 1); }
      raid.c.events.length = 0; raid.events.length = 0;
      await view.startCourse(raid.c);
      o.peers ||= (a, t) => Array.from({ length: crew }, (_, i) => ({ id: i, name: NAMES[i % 7], color: PEER_COLORS[i % 8], x: Math.cos(i * 2.4) * 13 + Math.sin(t + i) * 2, y: Math.sin(i * 2.4) * 6 + Math.cos(t * 0.8 + i) * 1.5, s: raid.c.s + 10 + i * 7, fire: 1 }));
      return finish(o);
    },
    async vista({ set = 'ninsei', variant = '', seed = 7, ...o } = {}) { reset(seed, false); await view.backdrop(set, variant); return finish(o); },
    preload,

    // cam: fn(camera, clock, api) or { from, to, at, at2, fov, sec }
    camera(c) {
      if (!c) { view.camHook = null; return; }
      const f = typeof c === 'function' ? c : (cam, t) => {
        const k = easeInOut(t / (c.sec || 3)), mix = (a, b = a) => a.map((v, i) => lerp(v, b[i], k));
        cam.position.fromArray(mix(c.from, c.to)); cam.up.set(0, 1, 0); cam.lookAt(...mix(c.at, c.at2)); cam.fov = c.fov || 50;
      };
      view.camHook = cam => { f(cam, clock, api); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    },
    place(x, z, yaw = g.p.yaw) { Object.assign(g.p, { x, z, yaw, vx: 0, vz: 0 }); view.yaw = yaw; view.snap = true; view.pinned = true; },
    fx(name, v = 1) { const e = { type: 'fx', name, v }; view.event(e); ear.event(e); },
    say(who, text) { g.mode = 'say'; g.goal = null; g.line = { t: 'say', who, text }; g.lineT = 0; },
    // Show a voiced line of the campaign and return its length in seconds.
    async line(ch, text, show = true) {
      const l = findLine(ch, text), pk = await pack(ch), c = pk.clips.get(voiceKey(l));
      if (show && g && c) {
        api.say(l.who, l.text); if (l.rep) g.line.rep = l.rep; const t0 = clock, buf = await decodeClip(new OfflineAudioContext(1, 1, 32000), pk.bytes(voiceKey(l)));
        api.lips = { buf, t0 }; hud.voice = { has: () => true, on: true, get cur() { return { step: g.line, st: 'play' }; }, get speaking() { return clock - t0 < c.sec; }, get progress() { return (clock - t0) / c.sec; } }; }
      return { ch, who: l.who, text: l.text, sec: c?.sec || 0 };
    },
    goal(s) { g.cur = s; g.startGoal(s); },

    tick(dt) {
      const out = [];
      if (raid) {
        let i = coursePilot(raid.c); if (api.script) i = api.script(i, clock, api) || i;
        raid.step(dt, i); hub.step(dt, raid.state); raid.sync(hub.w, 1); raid.events.length = 0;
        for (const e of raid.c.events.splice(0)) { view.cv.event(e); ear.runEvent(e); hud.runEv(e); out.push(e.type); }
      } else if (g) {
        // hold keeps the shot on its current moment
        if (api.hold && (g.mode === 'say' || g.mode === 'choose')) { g.idle(dt); g.lineT = Math.min(3.5, g.lineT + dt); }
        else if (api.hold && !['play', 'run', 'task'].includes(g.mode)) g.idle(dt);
        else if (api.hold && g.mode === 'play' && g.goal.t !== 'fight' && g.targets().some(t => Math.hypot(t.x - g.p.x, t.z - g.p.z) < 3) && !api.script) { g.play(dt, { mx: 0, my: 0 }); }
        else {
          let i = g.mode === 'run' ? coursePilot(g.course) : g.mode === 'play' ? g.pilot(dt) : g.mode === 'task' ? g.task.pilot() : {};
          if (api.script) i = api.script(i, clock, api) || i;
          g.auto = false; g.update(dt, i); g.auto = true;
        }
        out.push(...drain());
      }
      if (api.lips && g) { const t = clock - api.lips.t0; g.speaking = t >= 0 && t < api.lips.buf.duration; g.mouth = g.speaking ? mouthOf(api.lips.buf, t) : null; }
      api.each?.(api, dt, clock);
      if (api.peers) view.setPeers(api.peers(api, clock));
      return out;
    },
    step(dt = 1 / 60, speed = 1, draw = true) {
      const sdt = dt * speed, out = [];
      acc += sdt; const h = Math.min(T.stepSec, sdt);
      while (h > 0 && acc >= h - 1e-9) { out.push(...api.tick(h)); acc -= h; }
      view.update(sdt);
      if (showHud) {
        if (raid) { const R = raid.view; hud.tick(dt, raid.score); $('hud').dataset.mode = 'raid'; hud.course(raid.c, view, dt, R.foes.length ? `Layer ${R.layer + 1}/${N.layers} · destroy the sentries` : `Layer ${R.layer + 1}/${N.layers} · burn the core`, R.hp / R.max); }
        else if (g) hud.update(g, view, dt, KEYS);
        const a = clock - comboT; $('combo').style.opacity = a < 0.9 ? Math.min(1, (0.9 - a) * 4) : 0;
      }
      if (draw) { view.render(sdt); view.R.fx.settle = false; }
      clock += dt;
      return out;
    },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60, 1, false); if (sec > 0) view.R.fx.settle = true; },
    cues: () => log,
    // Render the game's own score and effects offline. Returns base64 16-bit stereo PCM.
    async audio({ sec = 30, rate = 48000, moods = [], cues = [], music = 0.5, sfx = 0.8, score = null, voices = [], voice = 1 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(ctx, ctx.destination);
      s.music.gain.value = music; s.sfx.gain.value = sfx;
      moods.forEach(([t, m, level = 1], i) => { s.setMood(m, t); s.next = t; s.level = level; s.schedule(moods[i + 1]?.[0] ?? sec); });
      for (const c of cues) if (c.t >= 0 && c.t < sec) s.fx(c.name, c, c.t);
      // voices: [{ t, ch, text, gain, from, len }]
      const vb = ctx.createGain(); vb.gain.value = voice * T.voiceGain; vb.connect(ctx.destination);
      for (const v of voices) {
        const buf = await decodeClip(ctx, (await pack(v.ch)).bytes(voiceKey(findLine(v.ch, v.text))));
        const src = ctx.createBufferSource(), gn = ctx.createGain(), from = v.from || 0, len = Math.min(v.len || 99, buf.duration - from);
        src.buffer = buf; src.connect(gn); gn.connect(vb); gn.gain.setValueAtTime(v.gain ?? 1, v.t); gn.gain.setTargetAtTime(0, v.t + len - 0.05, 0.02);
        src.start(v.t, from, len + 0.05);
        const lv = { music: T.voiceDuckMusic, amb: T.voiceDuckAmb, sfx: T.voiceDuckSfx };
        for (const k in s.under) { s.under[k].gain.setTargetAtTime(lv[k], Math.max(0, v.t - 0.1), T.voiceDuckInSec); s.under[k].gain.setTargetAtTime(1, v.t + len, T.voiceDuckOutSec / 2); }
      }
      score?.(s, ctx);
      const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = '';
      for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ clock, mode: raid ? 'raid' : g ? kind() : 'vista', scene: g?.sc.id, course: api.course?.id, s: api.course?.s, p: g && [g.p.x, g.p.z, g.p.yaw], line: g?.line?.text }),
  };
  window.__TRAILER__ = api;
}
