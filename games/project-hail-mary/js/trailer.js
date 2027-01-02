// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from 'three';
import * as E from '../core/play/index.js';
import { walk, castOf, sceneAt } from '../core/script.js';
import { T, FEEL } from '../core/tuning.js';
import { chapterLines, envelope } from '../core/voice.js';
import { PUZZLES } from '../core/puzzles/index.js';
import { KINDS, make } from '../core/missions.js';
import { BARKS } from '../core/barks.js';
import { WORDS } from '../core/eridian.js';
import { Game } from './play/game.js';
import { Director, stageFx } from './director.js';
import { CHAPTERS, PEOPLE, chapterOf } from './story/index.js';
import { SFX, AMB, SR, eridianTone } from './synth.js';
import { reseed, rng, ease } from './util.js';
import { $, ui } from './ui.js';

const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

export async function installTrailer(app, step) {
  await document.fonts?.ready;
  const st = app.stage, style = document.createElement('style');
  style.textContent = '#toasts,#s-tools,#s-top,#h-tr,#card,#caption{display:none!important} *,*::before,*::after{transition:none!important;animation:none!important} body.nohud #hud,body.nohud #story{visibility:hidden}';
  document.head.append(style);
  let clock = 0, path = null, cues = [], auto = null;
  const reset = (o = {}) => {
    app.stop(); app.clear(); clock = 0; path = null; cues = []; auto = null; api.each = null;
    reseed(o.seed || 7); Math.random = rng((o.seed || 7) * 31); st.time = 10; st.fov = o.fov || 0; st.camera.fov = o.fov || T.camFovDeg; st.shift = [0, 0]; st.shiftNow = [0, 0];
    app.sound.log.length = 0; app.sound.clock = 0; app.auto = false; app.learn = () => false;
    document.body.classList.toggle('nohud', !o.hud);
  };
  const centre = () => { st.shift = [0, 0]; st.shiftNow = [0, 0]; };
  const tick = async (dt, speed = 1) => {
    clock += dt; app.sound.clock = clock;
    while (cues.length && cues[0].t <= clock) { await cues.shift().fn(api); await settle(); }
    if (auto && (auto.t -= dt * speed) <= 0) auto.t = api.move() ? auto.gap : 0.1;
    if (path) { const k = Math.min(1, Math.max(0, (clock - path.t0) / path.dur)), e = path.linear ? k : ease(k), c = {}; for (const n in path.a) c[n] = path.a[n] + ((path.b[n] ?? path.a[n]) - path.a[n]) * e; st.look(c, true); }
    api.each?.(api, dt, clock);
    step(dt * speed); await settle();
  };
  const build = async (s) => {
    const d = await app.scene(s.set, s.cast.map(c => c.look)); centre();
    await d.cast(s.cast);
    for (const [id, p] of Object.entries(s.poses || {})) d.pose(id, p, true);
    for (const p of s.shown || []) d.show(p, true, true);
    d.auto = false; d.frame(null, true);
    return d;
  };
  const mount = async (P, d, o, extra = {}) => {
    const seed = o.seed || 7, opts = { seed, duo: o.duo ? 1 : 0 };
    const log = o.moves ? E.autoplay(d, opts).log.slice(0, o.moves) : [];
    const s = log.length ? E.replay(d, opts, log) : E.create(d, opts);
    const g = new Game(app, { puzzle: { ...P, stages: [d] }, cues: {}, music: false, level: 1, ...extra });
    g.begin = async () => { g.log = []; g.opts = opts; await g.mount(d, s, o.me ?? d.me ?? s.lead); };
    g.finishStage = function () { this.ended = true; this.view?.end?.(this.s.over === 1); this.sfx('win', 0.8); };
    g.bark = () => {};
    app.run(g); await g.ready;
    g.aiT = 1e9; g.reframe = () => {};
    if (!o.hud) { centre(); const c = g.view.cam; st.look({ size: Math.max(c.h / 2, c.w / 2 / (st.w / st.h)) * 1.05 }, true); }
    if (o.gap) auto = { gap: o.gap, t: o.first ?? 0.3 };
    return g;
  };

  const api = {
    app, st, THREE, E, T, FEEL, PUZZLES, KINDS, CHAPTERS, WORDS, ui, each: null,
    get clock() { return clock; }, get game() { return app.game; }, get view() { return app.view; },

    /** One stage of a story puzzle. o: { stage, moves, seed, gap, first, hud, cues, set } */
    async play(id, o = {}) {
      reset(o);
      const C = chapterOf(id), b = C.plays.find(p => p.id === id), extra = { cues: o.cues ? b.cues : {} };
      if (o.set !== false) extra.diorama = await build(sceneAt(C.beats, Math.max(0, C.beats.indexOf(b))));
      reseed(o.seed || 7);
      await mount(PUZZLES[id], PUZZLES[id].stages[o.stage || 0], o, extra);
      await api.skip(o.warm ?? 0, 1 / 30);
      return api.state();
    },
    /** A joint mission. */
    async mission(kind, o = {}) {
      reset(o); const d = make(kind, o.seed || 3, o.lv ?? 1, o.lead || 0);
      await mount({ title: d.title, partner: 'rocky' }, d, { duo: 1, me: 0, ...o });
      return api.state();
    },
    /** Make the next sensible move, or the one given. */
    move(a, role) {
      const g = app.game; if (!g || g.s.over) return null;
      for (const r of role === undefined ? [1 - g.me, g.me] : [role]) {
        const m = a || E.ai(g.s, g.d, r);
        if (m) { g.busy = 0; if (g.apply(r, m)) return m; }
      }
      return null;
    },
    every(gap, first = 0) { auto = gap ? { gap, t: first } : null; },
    /** A story set. cast: 'grace@near rocky@far' or ['grace@near', ...] */
    async scene(set, cast = [], o = {}) {
      reset(o);
      const list = castOf((typeof cast === 'string' ? cast.split(' ').filter(Boolean) : cast).map(c => (typeof c === 'string' ? c : `${c.id}=${c.look}@${c.spot}`)));
      const d = await build({ set, cast: list, poses: o.poses, shown: o.shown });
      app.screen('story'); $('story').replaceChildren(); centre();
      if (!list.length) d.wide(true);
      if (o.fov) st.camera.fov = o.fov;
      await api.skip(o.warm ?? 1.5); clock = 0; app.sound.log.length = 0;
      return api.state();
    },
    /** The scene in which a recorded line is spoken. */
    async sceneOf(start, o = {}) {
      for (const c of CHAPTERS) {
        const i = c.beats.findIndex(b => b.text?.startsWith(start) || (b.cues && Object.values(b.cues).some(x => x[1].startsWith(start))));
        if (i < 0) continue;
        reset(o); const d = await build(sceneAt(c.beats, i)); app.screen('story'); $('story').replaceChildren(); centre();
        if (o.fov) st.camera.fov = o.fov;
        await api.skip(o.warm ?? 1.5); clock = 0; app.sound.log.length = 0;
        return { ...api.state(), actors: [...d.actors.keys()] };
      }
      return null;
    },
    /** Open the real story at a chapter and beat. */
    async story(ch, beat = 0) {
      reset({ hud: true }); app.enter('story'); app.director = new Director(app); app.director.start(ch, beat);
      for (let i = 0; i < 400 && !app.director.line && !app.director.pick && !ui.sheet; i++) { await tick(1 / 30); await new Promise(r => setTimeout(r, 10)); }
      return api.state();
    },
    fx(name) { return stageFx(app, app.view, name); },
    sing(words, o) { return app.sound.sing(words, o); },
    /** Find a recorded line by its opening words. */
    line(start) {
      const find = (who, text, id) => ({ who, text, name: PEOPLE[who]?.name || '', dur: 1 + text.length / 16, ...app.sound.voice.entry(who, text, id) });
      for (const c of CHAPTERS) for (const [who, text] of chapterLines(c)) if (text.startsWith(start)) return find(who, text, c.id);
      for (const L of Object.values(BARKS)) for (const [who, text] of L) if (text.startsWith(start)) return find(who, text, 'crew');
      return null;
    },
    /** Let an actor mouth a recorded line. */
    async speak(start, actor) {
      const l = api.line(start); if (!l) return null;
      let env = null, raw = null, dur = l.dur;
      const buf = l.id && await app.sound.voice.load(l.id);
      if (buf) { const ctx = new OfflineAudioContext(1, 24000, 24000), pcm = await ctx.decodeAudioData(buf.slice(l.off, l.off + l.len)); env = envelope(pcm.getChannelData(0), pcm.sampleRate, 30); dur = pcm.duration; raw = { data: pcm.getChannelData(0), rate: pcm.sampleRate }; }
      const id = actor || l.who, act = app.game ? app.game.view.who(id) : app.view?.get(id);
      if (act) {
        act.mood(l.mood); act.autoQuiet = true;
        if (!app.game) { app.view.line = { who: l.who, text: l.text, mood: l.mood || '' }; app.view.speak(id); }
        const t0 = clock, time = () => clock - t0;
        act.say(l.text, dur, env ? { dur, key: l.key, pack: l.id, mood: l.mood, env: () => env, pcm: () => raw, time, level: () => env[Math.floor(time() * 30)] || 0, done: () => time() > dur } : null);
      }
      return { ...l, dur };
    },
    /** Camera: { x, y, z, yaw, pitch, size } in metres and radians. */
    cam(a, b, dur = 3, linear = false) { const from = { ...st.cam, ...a }; st.look(from, true); path = b ? { a: from, b, dur, t0: clock, linear } : null; },
    at(t, fn) { cues.push({ t, fn }); cues.sort((p, q) => p.t - q.t); },
    async skip(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) await tick(dt); },
    async step(dt = 1 / 60, speed = 1) { await tick(dt, speed); st.render(); return clock; },
    /** Draw the same instant several times so that temporal antialiasing settles. */
    settle(n = 8) { if (!st.post?.taa) return; st.post.cut(); for (let i = 0; i < n; i++) st.render(); },
    shot(q = 0.95) { return st.canvas.toDataURL('image/jpeg', q); },
    cues() { return app.sound.log.splice(0); },
    sfx(name) { const f = SFX[name] || AMB[name] || (name.startsWith('tone') ? () => eridianTone(+name[4], 0.7) : null); return f ? { sr: SR, pcm: Array.from(f()) } : null; },
    beats(ch) { return [...walk(CHAPTERS[ch].beats)].map(b => b.k + ' ' + (b.text || b.id || '')); },
    state() { const g = app.game; return { clock, kind: g?.d?.k || 'scene', set: app.view?.id, centre: app.view?.centre, cam: { ...st.cam }, n: g?.s?.n, over: g?.s?.over }; },
  };
  window.__TRAILER__ = api;
}
