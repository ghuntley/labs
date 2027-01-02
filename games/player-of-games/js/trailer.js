// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from 'three';
import * as A from '../core/azad.js';
import * as M from '../core/meta.js';
import * as K from '../core/campaign.js';
import * as X from '../core/tactics.js';
import { choose, playTurn } from '../core/ai.js';
import { walk } from '../core/script.js';
import { T, FEEL } from '../core/tuning.js';
import { GAMES } from '../core/games/index.js';
import { chapterLines, envelope } from '../core/voice.js';
import { AzadGame } from './play/azad.js';
import { TacticsGame } from './play/tactics.js';
import { LesserGame } from './play/lesser.js';
import { Director, stageFx, lookOf } from './director.js';
import { CHAPTERS, PEOPLE } from './story/index.js';
import { loadActors } from './gfx/actors.js';
import { CAST } from './gfx/cast.js';
import { SFX, AMB, SR } from './synth.js';
import { reseed, rng } from './util.js';
import { $, clearBanner, ui } from './ui.js';
import * as panels from './panels.js';

const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const ease = t => t * t * (3 - 2 * t);

export async function installTrailer(app, step) {
  await document.fonts?.ready; await loadActors(Object.keys(CAST));
  const st = app.stage, style = document.createElement('style');
  style.textContent = '#banner,#toasts,#s-tools,#s-top,#h-tr,#h-side,#h-tip{display:none!important} *,*::before,*::after{transition:none!important;animation:none!important} body.nohud #hud,body.nohud #pins{visibility:hidden}';
  document.head.append(style);
  let clock = 0, path = null, cues = [], talk = null;
  const reset = (o = {}) => {
    app.stop(); app.clear(); clock = 0; path = null; cues = []; talk = null; api.each = null;
    reseed(o.seed || 7); Math.random = rng((o.seed || 7) * 31); st.time = 10; st.fov = o.fov || 0; st.camera.fov = o.fov || T.camFovDeg; st.shift = [0, 0]; st.shiftNow = [0, 0];
    app.sound.log.length = 0; app.sound.clock = 0; app.auto = false; app.taught = { select: 1, move: 1, tac: 1 };
    document.body.classList.toggle('nohud', !o.hud);
  };
  const begin = async (g, o) => {
    app.run(g); await g.ready; clearBanner();
    g.userCam = true; st.shift = [0, 0]; st.shiftNow = [0, 0]; st.look(g.homeCam, true);
    return g;
  };
  const tick = async (dt, speed = 1) => {
    clock += dt; app.sound.clock = clock;
    while (cues.length && cues[0].t <= clock) { cues.shift().fn(api); await settle(); }
    if (path) { const k = Math.min(1, Math.max(0, (clock - path.t0) / path.dur)), e = path.linear ? k : ease(k), c = {}; for (const n in path.a) c[n] = path.a[n] + ((path.b[n] ?? path.a[n]) - path.a[n]) * e; st.look(c, true); }
    if (talk) { const i = Math.floor((clock - talk.t0) * 30); talk.act?.lip(talk.env[i] || 0); if (i > talk.env.length) { talk.act?.talk(false); talk = null; } }
    api.each?.(api, dt, clock);
    step(dt * speed); await settle();
  };

  const api = {
    app, st, THREE, A, M, K, X, T, FEEL, GAMES, CHAPTERS, panels, ui, choose, playTurn, each: null,
    get clock() { return clock; }, get game() { return app.session; }, get view() { return app.view; },

    /** A board of Azad. o: { match | opts, seed, turns, venue, looks, names, auto, hud } */
    async azad(o = {}) {
      reset(o);
      const c = o.match ? K.campaignMatch(o.match, K.catchUp(M.newProfile(), 20), { seed: o.seed || 7 }) : { state: A.create({ seed: o.seed || 7, rounds: 12, ...o.opts }), venue: o.venue || 'hall', looks: o.looks || ['gurgehPlay', 'nicosar', 'admiral', 'minister'], names: o.names || ['Gurgeh', 'Nicosar', 'Admiral', 'Minister'] };
      for (let i = 0; i < (o.turns || 0) && !c.state.over; i++) playTurn(c.state);
      c.state.ev = []; o.prep?.(c.state);
      const g = await begin(new AzadGame(app, { ...c, script: o.script ? c.script : null, auto: o.auto !== false, ...(o.venue ? { venue: o.venue } : {}) }), o);
      g.loop++; g.end = () => {};
      if (o.auto !== false) g.run(); else g.refresh();
      return api.state();
    },
    /** Play one command now. */
    move(cmd) { const g = app.session, s = g.s; cmd ||= choose(s); const ok = A.act(s, s.turn, cmd); g.flush(); return ok ? cmd : null; },
    async tactics(id, o = {}) {
      reset(o);
      const g = await begin(new TacticsGame(app, { id, seed: o.seed, auto: o.auto !== false }), o);
      for (let i = 0; i < (o.turns || 0); i++) X.auto(g.s);
      g.s.ev = []; g.view.sync(g.s); g.end = () => {};
      return api.state();
    },
    async lesser(id, o = {}) {
      reset(o); const G = GAMES[id];
      const g = new LesserGame(app, { id, seed: o.seed || 7, auto: o.auto !== false, opts: o.opts, mood: o.mood, foes: o.foes });
      for (let i = 0; i < (o.turns || 0) && !g.s.over; i++) { G.act(g.s, G.ai(g.s)); g.s.ev.length = 0; }
      await begin(g, o); g.end = () => {};
      return api.state();
    },
    /** A story set. cast: ['gurgeh', 'yay=yaySuit'] or [{ id, look, pos, clip, hold }] */
    async scene(set, cast = [], o = {}) {
      reset(o);
      const list = cast.map(c => (typeof c === 'string' ? { id: c.split('=')[0], look: c.split('=')[1] } : c));
      await loadActors(list.map(lookOf));
      app.screen('story'); $('story').replaceChildren();
      const d = await app.scene(set); st.shift = [0, 0]; st.shiftNow = [0, 0];
      list.forEach((c, i) => d.add(c.id, lookOf(c), i, { n: list.length, ...c })); d.arrange();
      for (const c of list) if (c.face) d.get(c.id).face(c.face[0], c.face[1], true);
      if (o.fov) st.camera.fov = o.fov;
      await api.skip(o.warm ?? 1.5); clock = 0; app.sound.log.length = 0;
      return api.state();
    },
    /** Open the real story at a chapter and beat. */
    async story(ch, beat = 0) {
      reset({ hud: true }); app.enter('story'); app.director = new Director(app); app.director.start(ch, beat);
      for (let i = 0; i < 400 && !app.director.line && !app.director.pick && !ui.sheet; i++) { await tick(1 / 30); await new Promise(r => setTimeout(r, 10)); }
      return api.state();
    },
    fx(name, id) { stageFx(app, app.view, name, id); },
    /** Find a recorded line by its opening words. */
    line(start) {
      for (const c of CHAPTERS) { const { lines, asks } = chapterLines(c); for (const [who, text] of [...lines, ...asks]) if (text.startsWith(start)) return { who, text, name: PEOPLE[who]?.name || '', ...app.sound.voice.entry(who, text, c.id) }; }
      return null;
    },
    /** Let an actor mouth a recorded line. */
    async speak(start, actor) {
      const l = api.line(start), buf = await app.sound.voice.load(l.id), ctx = new OfflineAudioContext(1, 24000, 24000);
      const pcm = await ctx.decodeAudioData(buf.slice(l.off, l.off + l.len)), id = actor || l.who, act = app.view?.get(id);
      if (act) { app.view.speak(id); act.mood(l.mood); }
      talk = { act, env: envelope(pcm.getChannelData(0), pcm.sampleRate, 30), t0: clock };
      return l;
    },
    /** Camera: { x, y, z, yaw, pitch, size } in metres and radians. */
    cam(a, b, dur = 3, linear = false) { const from = { ...st.cam, ...a }; st.look(from, true); path = b ? { a: from, b, dur, t0: clock, linear } : null; },
    at(t, fn) { cues.push({ t, fn }); cues.sort((p, q) => p.t - q.t); },
    async skip(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) await tick(dt); },
    async step(dt = 1 / 60, speed = 1) { await tick(dt, speed); st.render(); return clock; },
    shot(q = 0.95) { return st.canvas.toDataURL('image/jpeg', q); },
    cues() { return app.sound.log.splice(0); },
    sfx(name) { const f = SFX[name] || AMB[name]; return f ? { sr: SR, pcm: Array.from(f()) } : null; },
    beats(ch) { return [...walk(CHAPTERS[ch].beats)].map(b => b.k + ' ' + (b.text || b.id || '')); },
    state() { const g = app.session; return { clock, kind: g?.kind || 'scene', set: app.view?.id, centre: app.view?.centre, cam: { ...st.cam }, radius: g?.view?.radius, round: g?.s?.round ?? g?.s?.turn }; },
  };
  window.__TRAILER__ = api;
}
