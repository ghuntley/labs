// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, walk } from '../core/game.js';
import { CHAPTERS } from '../story/index.js';
import { Case, LocalHub } from '../core/case.js';
import { blankState } from '../core/net.js';
import { T, FEEL } from '../core/tuning.js';
import { rng, lerp, easeInOut } from '../core/util.js';
import { Sound, fetchVoices, decodeClip, mouthAt } from './audio.js';
import { Synth, MOODS } from './synth.js';
import { PEER_COLORS } from './live.js';
import { preload } from './gfx/view.js';

const settle = () => new Promise(r => setTimeout(r, 30));
const chapters = new Map(), packs = new Map();
const chapter = n => { if (!chapters.has(n)) chapters.set(n, import(`../story/ch${n}.js`).then(m => m.default)); return chapters.get(n); };
const pack = n => { if (!packs.has(n)) packs.set(n, fetchVoices(n)); return packs.get(n); };
function* linesOf(ch) {
  for (const sc of ch.scenes) for (const [k, st] of sc.steps.entries()) {
    const all = [...walk(st.body), ...(st.barks || []), ...(st.spots || []).flatMap(s => [...walk(s.body)]), ...(st.cues || []), ...(st.asks || []), ...(st.bits || []).filter(b => b.line).map(b => b.line)];
    for (const l of all) if (l.t) yield { l, sc, k };
  }
}
async function find(n, text) { for (const f of linesOf(await chapter(n))) if (f.l.t.includes(text)) return f; throw new Error(`no line "${text}" in chapter ${n}`); }

export async function installTrailer({ view, hud, prefs }) {
  await Promise.all(['600 20px Cormorant', 'italic 500 20px Cormorant', '600 20px Figtree', '400 20px DMMono'].map(f => document.fonts.load(f).catch(() => {})));
  view.fixScale(1, innerWidth, innerHeight);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style'); style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #pauseb,#skip,#net{visibility:hidden}'; document.head.append(style);
  prefs.subtitles = true;
  let g = null, c = null, hb = null, now = 0, log = [], clock = 0, showHud = false, acc = 0;
  const ear = Object.create(Sound.prototype); ear.play = (name, o = {}) => log.push({ t: clock, name, ...o }); ear.say = ear.stop = () => {};

  const reset = (seed, h) => {
    Math.random = rng(seed); g = c = hb = null; log = []; clock = 0; acc = 0; now = 1e6;
    Object.assign(api, { script: null, each: null, peers: null, hold: true, lips: null, live: false, cue: null });
    Object.assign(view, { t: 20, wt: 20, lastFlash: -9, camHook: null, hideMarks: !h, frame: 0, side: 1, g: null, back: null, mouth: null, voice: null, speaking: undefined, autoFollow: true });
    view.restart(20, 1000 + seed); showHud = !!h; hud.reset(); $('hud').hidden = !h;
  };
  const drain = quiet => {
    const out = [];
    for (const e of (g || c).drain()) {
      if (['scene', 'game', 'gameEnd', 'start', 'end'].includes(e.type)) continue;
      view.event(e); if (quiet) continue;
      ear.event(e); out.push(e.e?.type || e.type); if (e.e) hud.event(e.e, g.eng);
    }
    return out;
  };
  const loaded = async () => {
    view.update(0); await Promise.all([...view.people.values()].map(e => e.job));
    for (let i = 0; i < 100 && [...view.peers.values()].some(e => !e.f); i++) await settle();
    for (const e of view.people.values()) e.alpha = 1;
    view.snap = true; view.update(0);
  };
  const finish = async ({ warm = 0.5, cam, prep, script, each, peers }) => {
    Object.assign(api, { script: script || null, each: each || null, peers: peers || null });
    prep?.(api); api.camera(cam || null);
    if (api.peers) view.setPeers(api.peers(api, -warm));
    if ((g || c) && !view.cv) await loaded();
    view.fade = 0; clock = -warm; api.skip(warm); log = []; clock = 0; view.render(0);
    return api.state();
  };
  const sync = () => { c.sync(hb.send({ ...c.state }, Math.floor(now)), 1, now); };

  const api = {
    view, hud, THREE, T, FEEL, CHAPTERS, Synth, MOODS, preload,
    get game() { return g; }, get kase() { return c; }, get clock() { return clock; },

    // A scene by chapter and scene id, opened at a step (index, 'explore', an engine or a set piece id).
    async scene({ ch = 1, id, step = 0, line, at = 0, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h); const C = await chapter(ch); let f = null;
      if (line) { f = await find(ch, line); id = f.sc.id; step = f.k; }
      const si = Math.max(0, C.scenes.findIndex(s => s.id === id)), steps = C.scenes[si].steps;
      const k = typeof step === 'number' ? step : Math.max(0, steps.findIndex(s => s.k === step || s.engine === step || s.id === step));
      const st = steps[k], bi = f && st.k === 'talk' ? st.body.findIndex(b => [...walk([b])].includes(f.l)) : -1;
      g = new Game(C, { scene: si, step: k, at: Math.max(0, bi), auto: true }); await view.enter(g); g.begin();
      if (f) {
        // stage the moment as play would reach it
        const spot = st.spots?.find(s => [...walk(s.body)].includes(f.l));
        if (spot) { const s = g.spots.find(q => q.at === spot.at && q.label === spot.label); g.place(g.p, s.at); for (const a of g.actors.values()) if (g.follow.has(a.id)) g.beside(a); g.use(s); }
        if (bi >= 0 || spot) for (let i = 0; i < 60 && g.line !== f.l && (g.mode === 'say' || g.mode === 'choose'); i++) { if (g.mode === 'choose') g.choose(Math.max(0, g.choice.opts.findIndex(o => [...walk(o.body)].includes(f.l)))); else g.advance(); }
        if (g.line !== f.l) { g.eng = null; g.stack = [{ body: [], i: 0 }]; g.step_ = { k: 'talk', body: [] }; g.say(f.l); }
      }
      for (const a of [g.p, ...g.actors.values()]) if (a.path) g.arrive(a);
      drain(true);
      if (g.eng) { for (let i = 0; i < at * 60; i++) { g.update(T.stepSec); g.drain(); } g.cueQ = []; g.cue = null; await view.startGame(g.eng); }
      else if (g.mode === 'explore') { g.cueQ = []; view.yaw = g.p.yaw; view.event({ type: 'step', st: g.step_ }); }
      hud.text('chap', `${C.n}. ${C.title}`); hud.text('date', g.sc.date);
      return finish(o);
    },
    // The shared investigation with echoes of other investigators.
    async coop({ at = 3, crew = 3, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h); hb = new LocalHub(seed, now); hb.send(blankState(), now); c = new Case({ auto: true }); sync();
      for (let i = 0; i < at * 60; i++) { now += 1000 / 60; sync(); c.update(T.stepSec, {}); }
      c.drain(); await view.enterCase(c); view.yaw = c.p.yaw;
      o.peers ||= (a, t) => Array.from({ length: crew }, (_, i) => { const A = c.sites[(i * 3) % 8], B = c.sites[(i * 3 + 1) % 8], u = ((t + i * 2) / 6) % 1; return { id: i, color: PEER_COLORS[i], look: i % 2 ? 'helena' : 'barry', x: lerp(A.x, B.x, u), z: lerp(A.z, B.z, u), yaw: Math.atan2(B.x - A.x, B.z - A.z) }; });
      return finish(o);
    },
    async vista({ set = 'lab', look = 'darpa', seed = 7, ...o } = {}) { reset(seed, false); await view.backdrop(set, look); return finish(o); },

    // cam: fn(camera, clock, api) or { from, to, at, at2, fov, sec }
    camera(cm) {
      if (!cm) { view.camHook = null; return; }
      const f = typeof cm === 'function' ? cm : (cam, t) => {
        const k = easeInOut(t / (cm.sec || 3)), mix = (a, b = a) => a.map((v, i) => lerp(v, b[i], k));
        cam.position.fromArray(mix(cm.from, cm.to)); cam.up.set(0, 1, 0); cam.lookAt(...mix(cm.at, cm.at2)); cam.fov = cm.fov || 50;
      };
      view.camHook = cam => { f(cam, clock, api); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    },
    place(x, z, yaw = g.p.yaw) { Object.assign((g || c).p, { x, z, yaw }); view.yaw = yaw; view.snap = true; },
    fx(name, ...a) { const e = { type: 'cmd', c: name, a }; if (g) g.cmd({ c: name, a }); else { view.event(e); ear.event(e); } },
    // Speak a voiced line now and return its length.
    async line(ch, text, delay = 0) {
      const { l } = await find(ch, text), pk = await pack(ch), e = pk.index[l.v];
      if (g) { if (g.mode === 'say' || g.mode === 'choose') g.say(l); else { g.cue = l; g.cueT = 1e9; } g.drain(); api.lips = { id: l.v, env: e[3], t0: clock + delay, sec: e[2] }; }
      return { ch, who: l.w, text: l.t, sec: e[2] };
    },

    tick(dt) {
      if (c) { now += dt * 1000; sync(); let i = c.bot(); if (api.script) i = api.script(i, clock, api) || i; c.auto = false; c.update(dt, i); c.auto = true; }
      else if (g) {
        let i = g.bot();
        if (api.hold) { if (g.mode === 'say' || g.mode === 'choose') i = { wait: true }; else if (g.eng?.opts) i = {}; else if (g.eng && g.eng.progress > 0.97) i = null; }
        if (api.script) i = api.script(i || {}, clock, api) || i;
        if (i) { g.auto = false; g.update(dt, i); g.auto = true; }
      }
      const out = g || c ? drain() : [];
      if (api.lips) { const t = clock - api.lips.t0; view.speaking = t >= 0 && t < api.lips.sec; view.mouth = view.speaking ? mouthAt(api.lips.env, t) : null; view.voice = view.speaking ? { id: api.lips.id, t } : null; }
      api.each?.(api, dt, clock);
      if (api.peers) view.setPeers(api.peers(api, clock));
      return out;
    },
    step(dt = 1 / 60, speed = 1, draw = true) {
      const sdt = dt * speed, out = []; acc += sdt; const h = Math.min(T.stepSec, sdt);
      while (h > 0 && acc >= h - 1e-9) { out.push(...api.tick(h)); acc -= h; }
      view.update(sdt);
      if (showHud) { const o = { touch: false, live: !!api.live, voiced: () => true, cue: api.cue || null }; if (g) hud.story(g, view, dt, o); else if (c) hud.kase(c, view, dt, o); }
      if (draw) view.render(sdt);
      clock += dt; return out;
    },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60, 1, false); },
    cues: () => log,
    // Render the game's own score, effects and voices offline. Returns base64 16-bit stereo PCM.
    async audio({ sec = 30, rate = 48000, moods = [], cues = [], music = 0.5, sfx = 0.8, score = null, voices = [], voice = 1.1 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(ctx, ctx.destination);
      s.music.gain.value = music; s.sfx.gain.value = sfx;
      moods.forEach(([t, m, level = 1], i) => { s.setMood(m, t); s.next = t; s.level = level; s.schedule(moods[i + 1]?.[0] ?? sec); });
      for (const q of cues) if (q.t >= 0 && q.t < sec) s.fx(q.name, q, q.t);
      const vb = ctx.createGain(); vb.gain.value = voice; vb.connect(ctx.destination);
      for (const v of voices) {
        const { l } = await find(v.ch, v.text), buf = await decodeClip(ctx, await pack(v.ch), l.v);
        const src = ctx.createBufferSource(), gn = ctx.createGain(), from = v.from || 0, len = Math.min(v.len || 99, buf.duration - from);
        src.buffer = buf; src.connect(gn); gn.connect(vb); gn.gain.setValueAtTime(v.gain ?? 1, v.t); gn.gain.setTargetAtTime(0, v.t + len - 0.05, 0.02);
        src.start(v.t, from, len + 0.05);
        for (const k in s.under) { s.under[k].gain.setTargetAtTime(k === 'music' ? 0.45 : 0.6, Math.max(0, v.t - 0.1), 0.08); s.under[k].gain.setTargetAtTime(1, v.t + len, 0.3); }
      }
      score?.(s, ctx);
      const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = '';
      for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ clock, mode: c ? 'case' : g ? g.mode : 'vista', scene: g?.sc.id, kind: g?.eng?.kind, p: (g || c) && [(g || c).p.x, (g || c).p.z, (g || c).p.yaw], line: g?.line?.t }),
  };
  window.__TRAILER__ = api;
}
