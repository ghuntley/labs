// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, linesOf, chapterName } from '../core/game.js';
import { CHAPTERS } from './story/index.js';
import { KINDS, makeChallenge } from '../core/play.js';
import { IDLE } from '../core/challenge.js';
import { Coop, LocalHub } from '../core/coop.js';
import { blankState } from '../core/net.js';
import { CAST } from '../core/cast.js';
import { T, FEEL } from '../core/tuning.js';
import { rng, lerp, easeInOut } from '../core/util.js';
import { Sound, Voices, ENV_HZ } from './audio.js';
import { Synth, MOODS } from './synth.js';
import { BOARDS } from './board.js';
import { PEER_COLORS } from './live.js';

export async function installTrailer({ view, hud, board, prefs }) {
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #combo{opacity:0} #pause,#talkbar{visibility:hidden}';
  document.head.append(style);
  prefs.hints = false; prefs.captions = false;

  let g = null, coop = null, hub = null, log = [], clock = 0, showHud = false, comboT = -9, acc = 0;
  const ear = Object.create(Sound.prototype);
  ear.play = (name, o = {}) => log.push({ t: clock, name, ...o });
  const combo = hud.combo.bind(hud); hud.combo = t => { combo(t); comboT = clock; };
  const voices = new Voices({}, prefs);

  const reset = (seed, h) => {
    Math.random = rng(seed); g = coop = hub = null; log = []; clock = 0; acc = 0; comboT = -9;
    Object.assign(api, { script: null, each: null, peers: null, hold: true, lips: null });
    view.clearSet();
    Object.assign(view, { t: 20, tr: 0, fl: 0, k: {}, lastFlash: -9, fade: 0, fadeTo: 0, camHook: null, hideMarks: !h, g: null, mouth: null, voice: 0, blend: 0, wasShot: false, clipK: 1, revealT: 0, idleLook: 9, showCursor: !!h });
    view.fx.seed = 1000 + seed; view.R.time = 20;
    showHud = !!h; hud.reset(); board.show(null); board.cursor = false; $('hud').hidden = !h;
  };
  const feedback = e => {
    ear.cue(e);
    if (e.type === 'claim' && e.label) hud.combo(e.label); else if (e.type === 'take' && e.name) hud.combo(e.name);
    else if (e.type === 'evade') hud.combo('Evaded'); else if (e.type === 'hit' && e.big) hud.combo('Counter!');
    else if (e.type === 'set' && e.perfect) hud.combo('Perfect'); else if (e.type === 'defend') hud.combo('Held');
  };
  const drain = quiet => {
    const out = [];
    for (const e of g.events.splice(0)) {
      if (e.type === 'scene' || e.type === 'sceneEnd') continue;
      if (e.type === 'say') { view.event(e); hud.say(e.line, true); continue; }
      view.event(e); if (quiet) continue;
      if (e.type === 'ev') { board.event(e.e); feedback(e.e); out.push(e.e.type); }
      else { if (e.type === 'sfx') ear.play(e.name); out.push(e.type); }
    }
    return out;
  };
  const find = id => { for (const [ci, c] of CHAPTERS.entries()) for (const [si, s] of c.scenes.entries()) if (s.id === id || `${ci + 1}.${si + 1}` === id) return [ci, si, s]; throw new Error('no scene ' + id); };
  const findLine = (ch, text) => { const l = linesOf(CHAPTERS[ch - 1]).find(s => s.t.includes(text)); if (!l) throw new Error(`no line "${text}" in chapter ${ch}`); return l; };
  const clip = async (ch, l) => { const p = await voices.load(ch); await p?.done; const e = p?.index[l.v]; return e ? { sec: e[2], env: e[3], bytes: () => p.data.slice(e[0], e[0] + e[1]).buffer } : null; };

  const finish = async ({ at = 0, warm = 0.5, cam, prep, script, each, peers, safe = true }) => {
    Object.assign(api, { script: script || null, each: each || null, peers: peers || null });
    const c = g?.chal;
    if (c) {
      if (safe) { c.lose = () => {}; if (c.kind === 'core') c.hurt = () => {}; }
      if (BOARDS.includes(c.kind)) { board.show(c); board.draw(0); }
      else if (c.kind === 'net' && !view.abs) await view.startAlt(c);
      for (let i = 0; i < at * 60; i++) { c.step(T.stepSec, c.bot()); c.events.length = 0; }
      if (view.space) view.space.snap = true;
    }
    if (g) g.said = 99;
    prep?.(api); api.camera(cam || null);
    if (api.peers) view.setPeers(api.peers(api, -warm));
    await Promise.all([...view.people.values()].map(e => e.job));
    for (const e of view.people.values()) e.alpha = 1;
    view.snap = true; view.fade = 0;
    clock = -warm; api.skip(warm); log = []; clock = 0; comboT = -9;
    view.render(0); board.draw(0);
    return api.state();
  };

  const api = {
    view, hud, board, THREE, T, FEEL, KINDS, CHAPTERS, MOODS, IDLE, makeChallenge,
    get game() { return g; }, get coopGame() { return coop; }, get hub() { return hub; }, get clock() { return clock; }, get chal() { return coop || g?.chal; },

    // A scene of the story by id ('1.call') or number ('1.1'), opened at a line containing `line`,
    // at the nth step of a kind ('walk', 'play', 'ask', or a challenge kind), or at `step`.
    async scene({ id = '1.1', until = 'play', nth = 1, line, step, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h);
      const [ci, si, sc] = find(id);
      if (step === undefined) {
        step = sc.steps.findIndex(s => (line ? s.t?.includes(line) : until === 'say' ? s.v : until === 'play' || until === 'walk' || until === 'ask' ? s[until] : s.play === until) && --nth <= 0);
        if (step < 0) throw new Error(`no ${line || until} in ${id}`);
      }
      g = new Game(CHAPTERS, { chapter: ci, scene: si, at: { step } }); g.auto = true; g.settle();
      await view.enter(g); drain(true);
      hud.text('chap', `${chapterName(g.ch)} · ${g.ch.title}`);
      return finish(o);
    },
    // The co-op map, `at` seconds in.
    async coop({ at = 20, crew = 5, seed = 7, hud: h = false, ...o } = {}) {
      reset(seed, h);
      hub = new LocalHub(seed, crew); coop = new Coop(blankState());
      for (let i = 0; i < at * 60; i++) { coop.step(T.stepSec, coop.bot()); hub.step(T.stepSec, coop.st); coop.sync(hub.w, 1, hub.now); }
      coop.events.length = 0; await view.coop(coop);
      hud.text('chap', 'The System · co-op'); $('hud').dataset.mode = 'coop'; $('hud').classList.add('acting');
      o.peers ||= () => hub.bots.map(b => ({ id: b.id, color: PEER_COLORS[b.id % 8], n: b.s.n }));
      return finish({ ...o, at: 0 });
    },
    // An empty place.
    async vista({ set = 'gallery', look = 'day', level, seed = 7, ...o } = {}) { reset(seed, false); await view.backdrop(set, look, level); return finish(o); },

    // cam: fn(clock, api) => {pos, at, fov, dof, focus} or { from, to, at, at2, fov, fov2, sec, dof, focus }
    camera(c) {
      if (!c) { view.camHook = null; return; }
      const f = typeof c === 'function' ? c : t => {
        const k = easeInOut(t / (c.sec || 3)), mix = (a, b = a) => a.map((v, i) => lerp(v, b[i], k));
        return { pos: mix(c.from, c.to), at: mix(c.at, c.at2), fov: lerp(c.fov || 50, c.fov2 || c.fov || 50, k), dof: c.dof, focus: c.focus };
      };
      view.camHook = () => f(clock, api);
    },
    place(x, z, yaw = g.me.yaw) { Object.assign(g.me, { x, z, yaw, vx: 0, vz: 0 }); view.yaw = yaw; view.snap = true; },
    sfx(name) { g.cue('sfx ' + name); drain(); },
    // Speak a recorded line from now on. Returns its length in seconds.
    // `from` and `len` cut a part out of it; `act: false` leaves the scene's own line in place.
    async line(ch, text, { show = true, delay = 0, from = 0, len = 99, act = true } = {}) {
      const l = findLine(ch, text), c = await clip(ch, l), sec = Math.min(c?.sec || 0, from + len);
      api.lips = { l, t0: clock + delay - from, start: from, sec, env: c?.env || '' };
      if (act && g && g.mode === 'say' && g.line !== l) { g.say(l); drain(true); }
      if (show && g?.mode !== 'say') hud.sub(l, sec - from + delay);
      return { ch, who: l.w, text: l.t, sec };
    },

    tick(dt) {
      const out = [];
      if (coop) {
        let i = coop.bot(); if (api.script) i = api.script(i, clock, api) || i;
        coop.step(dt, i); hub.step(dt, coop.st); coop.sync(hub.w, 1, hub.now);
        for (const e of coop.events.splice(0)) { view.event({ type: 'ev', e, c: coop }); if (e.type !== 'round') feedback(e); out.push(e.type); }
      } else if (g) {
        let i;
        if (api.hold && !['walk', 'play'].includes(g.mode)) i = { ...IDLE, auto: false };
        else {
          i = g.bot();
          if (api.hold) { if (g.mode === 'walk') i.aP = false; else if (g.chal.state !== 'play') g.chal.endT = 0; }
        }
        if (api.script) i = api.script(i, clock, api) || i;
        g.auto = false; g.update(dt, i); g.auto = true;
        out.push(...drain());
      }
      const L = api.lips;
      if (L) {
        const t = clock - L.t0, x = t * ENV_HZ, k = Math.floor(x), on = t >= L.start && t < L.sec;
        const m = on && k < L.env.length ? (L.env.charCodeAt(k) - 97) / 25 : 0;
        view.mouth = m; if (g?.mode === 'say') g.lineT = on ? Math.max(0.1, t) : 99;
        view.voice += ((CAST[L.l.w]?.machine || view.abs ? m : 0) - view.voice) * Math.min(1, dt * 12);
      }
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
        if (coop) { const q = coop.hud(); hud.tick(dt, coop.score); hud.objective('Grow The System across the continent', q.count, coop.progress, q.bars); }
        else if (g) { hud.update(g, view, dt, 'E'); if (g.mode === 'say') hud.talkTick(dt, api.lips ? (clock - api.lips.t0) / (api.lips.sec || 1) : 0, view.mouth); }
        const a = clock - comboT; $('combo').style.opacity = a < 1.2 ? Math.min(1, (1.2 - a) * 4) : 0;
      }
      board.draw(sdt);
      if (draw) view.render(sdt);
      clock += dt;
      return out;
    },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60, 1, false); },
    cues: () => log,
    // Render the game's own score, effects and voices offline. Returns base64 16-bit stereo PCM.
    async audio({ sec = 30, rate = 48000, moods = [], cues = [], music = 0.5, sfx = 0.8, score = null, voices: lines = [], voice = 1 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(ctx, ctx.destination);
      s.music.gain.value = music; s.sfx.gain.value = sfx;
      moods.forEach(([t, m, level = 1], i) => { s.setMood(m, t); s.next = t; s.level = level; s.schedule(moods[i + 1]?.[0] ?? sec); });
      for (const c of cues) if (c.t >= 0 && c.t < sec) s.fx(c.name, c, c.t);
      // voices: [{ t, ch, text, gain, from, len }]
      const vb = ctx.createGain(); vb.gain.value = voice * T.voiceGain; vb.connect(ctx.destination);
      for (const v of lines) {
        const buf = await ctx.decodeAudioData((await clip(v.ch, findLine(v.ch, v.text))).bytes());
        const src = ctx.createBufferSource(), gn = ctx.createGain(), from = v.from || 0, len = Math.min(v.len || 99, buf.duration - from);
        src.buffer = buf; src.connect(gn); gn.connect(vb); gn.gain.setValueAtTime(v.gain ?? 1, v.t); gn.gain.setTargetAtTime(0, v.t + len - 0.05, 0.02);
        src.start(v.t, from, len + 0.05);
        const lv = { music: T.duckMusic, amb: T.duckAmb, sfx: T.duckSfx };
        for (const k in s.under) { s.under[k].gain.setTargetAtTime(lv[k], Math.max(0, v.t - 0.1), T.duckInSec); s.under[k].gain.setTargetAtTime(1, v.t + len, T.duckOutSec / 2); }
      }
      score?.(s, ctx);
      const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = '';
      for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => { const c = api.chal, p = c?.p || g?.me; return { clock, mode: coop ? 'coop' : g ? g.mode : 'vista', scene: g?.sc.id, chal: c && `${c.kind}:${c.level}`, score: c?.score, p: p && [p.x, p.z], line: g?.line?.t }; },
  };
  window.__TRAILER__ = api;
}
