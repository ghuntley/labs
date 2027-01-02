// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import * as FX from './gfx/fx.js';
import { Chapter } from '../core/chapter.js';
import { Match } from '../core/match.js';
import { emptyInput } from '../core/move.js';
import { CHAPTERS } from '../core/story.js';
import * as A from '../core/arena.js';
import * as Cast from '../core/cast.js';
import { T, FEEL } from '../core/tuning.js';
import { rng } from '../core/util.js';
import { cue } from './cues.js';
import { SFX, SR } from './synth.js';
import { Score } from './music.js';
import * as Save from '../core/save.js';
import { fetchPack, envelope } from './voice.js';
import { packOf } from '../core/script.js';

const b64 = a => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const ease = t => t * t * (3 - 2 * t);

export async function installTrailer({ view, hud }) {
  let g = null, crnd = rng(1), log = [], clock = 0, showHud = false, acc = 0;
  await document.fonts?.ready;
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *, #hud::before{transition:none!important;animation:none!important} #tr .row,#hint{display:none!important} .sheet{backdrop-filter:none!important}';
  document.head.append(style);
  const flush = () => { const ev = g.ev.splice(0); for (const e of ev) { view.handle(g, e); if (showHud) { hud.handle(g, e); if (e.type === 'end') hud.result(g, e, Save.withResult(Save.blank(), g.id, e), {}); } for (const c of cue(g, e, [], crnd)) log.push({ t: clock, ...c }); } return ev; };
  // A hand-driven stand-in for the voice player, so mouths and captions follow the capture clock.
  const packs = {}, V = { on: false, busy: false, last: null, cur: null, lines: k => packs[packOf(k)]?.index[k] || null,
    get speaker() { return this.cur && this.progress < 1 ? this.cur.who : null; },
    get progress() { return this.cur ? Math.min(1, Math.max(0, (clock - this.cur.t0) / this.cur.dur)) : 0; },
    get level() { return this.cur ? this.cur.env[Math.floor((clock - this.cur.t0) * 30)] || 0 : 0; } };
  view.voice = V; hud.hooks.voice = V;
  const settle = () => new Promise(r => setTimeout(r, 60));

  const api = {
    view, hud, THREE, FX, A, Cast, T, FEEL, CHAPTERS, emptyInput, script: null, each: null, auto: true,
    get game() { return g; }, get clock() { return clock; },
    // until: a phase name ('study', 'praxis', 'dialog', ...) or an arena phase number
    async setup({ ch = 0, arena = false, f = 0, seed = 7, until = null, skip = 0, warm = 1, hud: h = false, cam = null, prep = null, env = null, mood = null } = {}) {
      Math.random = rng(seed * 13); view.r = rng(seed); view.fx.r = rng(seed + 1);
      g = arena ? new Match({ f: f || 2, seed }) : new Chapter(ch, { f, seed });
      g.autoWait = 0.2; g.autoRead = 0.2; g.autoF = f || 2;
      await view.load(env || (arena ? 'periklyne' : g.ch.env), mood || (arena ? 'dusk' : g.ch.mood));
      await view.populate(g);
      Object.assign(view, { cine: null, fade: 0, trauma: 0, flash: 0, warp: 0, stop: 0, time: 20, hideMe: false, auto: true, fwd: 1, zoom: 1, wind: 0, shotFor: null, camMode: null });
      log = []; clock = 0; acc = 0; api.script = api.each = null; api.auto = true;
      V.on = false; V.cur = null; showHud = h; $('hud').hidden = !h; hud.clear(); hud.reset(g);
      const at = () => (arena ? g.v.ph === until : g.ph === until);
      if (until !== null) { for (let i = 0; i < 60 * 400 && !at(); i++) { g.update(1 / 60, g.auto(1 / 60)); } }
      for (let i = 0; i < skip * 60; i++) g.update(1 / 60, g.auto(1 / 60));
      g.ev = g.ev.filter(e => e.type === 'phase' || e.type === 'aphase' || e.type === 'ask').slice(-2);
      if (!arena && g.ph !== 'intro') g.ev = [{ type: 'phase', ph: g.ph === 'outro' || g.ph === 'done' ? 'dialog' : g.ph }, ...(g.ph === 'outro' || g.ph === 'done' ? [{ type: 'phase', ph: g.ph }] : [])];
      if (arena) g.ev = [{ type: 'aphase', ph: g.v.ph }];
      flush(); if (!arena && g.ph === 'done' && showHud) hud.result(g, g.result, Save.withResult(Save.blank(), g.id, g.result), {}); await settle(); await settle();
      hud.bT = 0; $('banner').classList.remove('on'); hud.shown = arena ? g.v.team[g.f] : g.score; hud.rshown = arena ? g.v.team[3 - g.f] : g.rscore;
      g.autoWait = 1.5; g.autoRead = 3;
      view.yaw = g.p.yaw + Math.PI; view.snap = true;
      await prep?.(g, api);
      if (cam) api.camera(cam);
      clock = -warm; api.skip(warm); log = []; clock = 0; crnd = rng(seed + 2);
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : api.shot(c); view.snap = true; },
    // { from:[x,y,z], to:[x,y,z], at:[..], at2:[..], dur, fov, rel } rel follows the player
    shot(s) {
      let t = s.t0 || 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), base = new THREE.Vector3(g.p.x, 0, g.p.z);
      return (cam, dt) => {
        t += dt; const k = s.linear ? Math.min(1, Math.max(0, t / (s.dur || 4))) : ease(Math.min(1, Math.max(0, t / (s.dur || 4))));
        if (s.rel) base.lerp(new THREE.Vector3(g.p.x, 0, g.p.z), s.snapd ? 1 - Math.exp(-(s.follow || 6) * dt) : 1); s.snapd = true;
        const o = s.rel ? base : new THREE.Vector3();
        if (s.orbit) { const [r, h, a0, sp] = s.orbit, c = s.at || [0, 1.5, 0], an = a0 + t * sp; a.set(c[0] + Math.sin(an) * r, h, c[2] + Math.cos(an) * r); }
        else a.fromArray(s.from).lerp(b.fromArray(s.to || s.from), k);
        cam.position.copy(a).add(o); b.fromArray(s.at || [0, 1.5, 0]).lerp(new THREE.Vector3(...(s.at2 || s.at || [0, 1.5, 0])), k); cam.lookAt(b.add(o));
        cam.fov = (s.fov || 50) + ((s.fov2 || s.fov || 50) - (s.fov || 50)) * k; cam.updateProjectionMatrix();
        view.R.fx.dof = s.dof || 0; view.R.fx.far = s.far ?? 0.6; view.R.fx.focus = cam.position.distanceTo(b);
      };
    },
    place(x, z, yaw = g.p.yaw) { Object.assign(g.p, { x, z, yaw, vx: 0, vz: 0 }); view.yaw = yaw + Math.PI; view.snap = true; },
    skip(sec) { view.noDraw = true; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { view.noDraw = false; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed; acc += sdt;
      while (acc >= 1 / 60 - 1e-9) { let i = api.auto ? g.auto(1 / 60) : emptyInput(); if (api.script) i = api.script(g, i, clock) || i; g.update(1 / 60, i); acc -= 1 / 60; api.each?.(g, 1 / 60, clock); }
      const ev = flush();
      if (V.cur && clock > V.cur.t0 + V.cur.dur + 0.2) { V.cur = null; hud.speak(null); }
      view.update(g, sdt);
      if (showHud) {
        hud.update(g, dt, null);
        $('banner').style.opacity = Math.max(0, Math.min(1, hud.bT * 2));
        for (const f of hud.feeds) f.d.style.opacity = Math.min(1, f.t * 2);
      }
      clock += dt; return ev.map(e => e.type);
    },
    cues: () => log,
    // Load one recorded segment; returns its description and PCM.
    async line(key, i = 0) {
      const n = packOf(key), P = packs[n] || (packs[n] = await fetchPack(n)), [who, text, off, len] = P.index[key][i];
      const ctx = new OfflineAudioContext(1, 1, 44100), buf = await ctx.decodeAudioData(P.buf.slice(P.off + off, P.off + off + len));
      (api.lines ||= {})[key + ':' + i] = { key, i, n: P.index[key].length, who, text, env: envelope(buf), dur: buf.duration, tag: '' };
      return { who, text, dur: buf.duration, rate: 44100, pcm: b64(buf.getChannelData(0)) };
    },
    // Start a loaded segment now (or `at` seconds into the shot).
    say(key, i = 0, at = clock) { V.on = true; V.cur = { ...api.lines[key + ':' + i], t0: at }; if (showHud) hud.speak(V.cur); },
    sfx: name => ({ rate: SR, pcm: b64(SFX[name]()) }),
    // Render a stretch of score offline. parts: [[seconds, song, level], ...]
    async music(parts, seed = 3, rate = 44100) {
      const total = parts.reduce((n, p) => n + p[0], 0), ctx = new OfflineAudioContext(2, Math.ceil(total * rate), rate), S = new Score(ctx, ctx.destination, seed);
      let t = 0; S.set(parts[0][1], parts[0][2]); S.level = parts[0][2];
      for (const [d, name, lvl] of parts) { S.name = name; S.set(name, lvl, t); S.level = lvl; S.next = Math.max(S.next, t); S.run(t + d); t += d; }
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), o = new Float32Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; }
      return { rate, pcm: b64(o) };
    },
    state: () => ({ t: g.t, ph: g.ph ?? g.v.ph, x: g.p.x, z: g.p.z, yaw: g.p.yaw, score: g.score ?? g.me?.score, status: g.P?.status }),
  };
  window.__TRAILER__ = api;
}
