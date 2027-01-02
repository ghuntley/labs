// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { $ } from './dom.js';
import { SFX, LENGTH, reverb } from './synth.js';
import { tickYear, command, OP, createConv, addSeat, packConv } from '../core/convocation.js';
import { SECTORS, BY_ID } from '../core/galaxy.js';
import { T, FEEL } from '../core/tuning.js';
import { describe } from '../core/site.js';

export async function installTrailer(app) {
  await document.fonts?.ready;
  const st = app.stage, Sim = app.Sim;
  st.instant = true; app.cues = [];
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important} #game{z-index:0} body.bare #hud,body.bare #shared,body.bare #story,body.bare #shade,body.bare #toast,body.bare #hint{visibility:hidden}';
  document.head.append(style);
  let clock = 0, log = [], acc = 0, rate = 0;

  const reset = (hud) => {
    hub = null; app.teardown(); app.screen = 'loading'; app.drive = null; app.each = null; clock = 0; acc = 0; rate = 0; log = []; app.cues.length = 0;
    document.body.classList.toggle('bare', !hud); app.lay.off = !hud; app.hideLabels = !hud; app.labels.clear();
    Object.assign(st, { time: 10, fade: 0, trauma: 0, flashV: 0, warpV: 0, lastFlash: -9 }); st.gfx.time = 10;
    const G = st.gal; while (G.ripples.length) G.killRipple(0);
    Object.assign(G, { time: 10, overlay: 1, offsetX: 0, offsetY: 0, tx: 0, ty: 0, mode: 'political', vel: { x: 0, y: 0 } });
    Object.assign(G.goal, { x: 0, z: 0, dist: 215, yaw: 0.4, pitch: 0.95 });
    Object.assign(st.space, { time: 10, camPath: null, look: { x: 0, y: 0 }, offsetX: 0, offsetY: 0 });
    Object.assign(st.plate, { time: 10, t0: 10, name: null, look: { x: 0, y: 0 }, cur: { x: 0, y: 0 }, zoom: undefined });
    Object.assign(st.rad, { time: 10, yaw: -0.3, gyaw: -0.3, pitch: 0.16, gpitch: 0.16, ph: 0, zoom: 1, gzoom: 1, reveal: 1, P: null });
    st.space.shot = null; st.space.focus = 0;
    Object.assign(st.site, { time: 10, camPath: null, look: { x: 0, y: 0 }, offsetX: 0, offsetY: 0, focus: 0, aperture: undefined, touched: undefined, idle: 1, spin: null, lookS: 0, asked: null }); st.siteKey = null;
  };
  let hub = null;
  const publish = (hist = false) => app.session.adopt(JSON.parse(JSON.stringify(packConv(hub, hist))), 1, hist);
  const drive = (S, dt) => { acc += dt * rate; let n = 0; while (acc >= 1) { acc--; tickYear(hub || S.c); n++; } if (hub) { if (n) publish(); } else S.collect(); S.shown = S.sim.year; };
  const settle = () => { const G = st.gal; app.lay.measure(); if (document.body.classList.contains('bare')) { G.tx = G.ty = 0; st.rad.offsetX = st.rad.offsetY = 0; st.rad.room = 1; st.space.offsetX = st.space.offsetY = 0; st.space.pull = 1; st.site.offsetX = st.site.offsetY = 0; st.site.pull = 1; st.plate.shift = st.plate.lift = 0; } G.offsetX = G.tx || 0; G.offsetY = G.ty || 0; G.update(0, true); };

  const api = {
    app, stage: st, THREE, Sim, SECTORS, BY_ID, T, FEEL, OP, describe,
    get clock() { return clock; },
    // kind: 'map' | 'radiant' | 'space' | 'site' | 'dio' | 'plate' | 'story'
    // For 'site', shot is a description (see core/site.js) or { at: sector id, ...overrides }.
    async setup({ kind = 'map', year = 100, seed = 7, hud = false, speed = 0, cam = null, shot = null, plate = null, chapter = 0, beat = 0, series = 'found', runs = 24, whatIf = null, auto = true, bots = 2 } = {}) {
      reset(hud);
      if (kind === 'map' || kind === 'radiant') {
        const sim = Sim.atYear(year, seed); sim.events.length = 0;
        app.launch('solo', { sim, seed, bots });
        sim.manual = !auto; rate = speed; app.drive = drive;
        if (cam) Object.assign(st.gal.goal, cam);
        if (kind === 'radiant') {
          app.oracle.runs = runs; app.oracle.project(sim); app.oracle.finish();
          if (whatIf) { app.oracle.compare(whatIf); app.oracle.finish(); }
          app.setView('radiant', { series });
          if (cam) Object.assign(st.rad, cam);
        }
        app.hud.update(0.3); app.hud.refresh();
      } else if (kind === 'story') {
        app.play(chapter, beat); app.story.endCard(); $('card').hidden = true; app.story.cardOut = 0;
        await st.backdrop(app.chron.stage); st.plate.t0 = st.plate.time; st.space.t0 = st.space.time;
      } else if (kind === 'dio') {
        app.setScreen('chronicle'); app.setBody('scene'); st.dio.clear();
        if (!await st.backdrop({ dio: shot.name })) throw new Error('diorama failed');
        st.dio.state = { ...shot }; st.dio.t0 = st.dio.time = 10;
      } else if (kind === 'site') {
        app.setScreen('chronicle'); app.setBody('scene');
        const { at, ...o } = shot || {};
        const d = at !== undefined ? { ...describe(Sim.atYear(year, seed), typeof at === 'string' ? BY_ID[at] : at), ...o } : { seed, ...o };
        st.site.clear();
        if (!await st.backdrop({ site: d, key: 's' + seed })) throw new Error('site failed');
        if (cam) { Object.assign(st.site.goal, cam); Object.assign(st.site.view, cam); }
      } else {
        app.setScreen('chronicle'); app.setBody('scene');
        await st.backdrop(kind === 'plate' ? { plate, seed: seed, ...(shot || {}) } : { ...shot, seed, key: 't' + seed });
      }
      settle(); app.cues.length = 0;
      return api.state();
    },
    speed(v) { rate = v; },
    each(fn) { app.each = fn; },
    // A shared Convocation: the hub's own rules, run here, with scripted fellow Speakers.
    share(names, pts = []) {
      const S = app.session, L = app.link;
      hub = createConv(7, { live: true, sim: S.sim }); hub.sim.manual = S.sim.manual;
      addSeat(hub, 1, false, 'You');
      names.forEach((name, k) => { addSeat(hub, k + 2, false, name).pts = pts[k + 1] || 0; L.peers.set(k + 2, { id: k + 2, name, m: 0, c: 0, s: -1 }); });
      hub.seats[0].pts = pts[0] || 0;
      app.mode = 'live'; L.status = 'live'; L.push = cmd => { command(hub, 1, cmd); publish(); };
      publish(true); app.handle(); app.clearFx(); app.hud.refresh(); app.frame(0);
      return hub;
    },
    peer(k, i, a) {
      const p = app.link.peers.get(k + 2); if (p) p.s = i;
      if (a === 'ping') app.session.ping(k + 2, i);
      else if (a !== undefined) { hub.seats[k + 1].ins = 150; command(hub, k + 2, [OP.ACT, a, i]); publish(); }
      app.handle(); app.hud.refresh();
    },
    act(a, i, who) { if (hub) { hub.seats[0].ins = 150; publish(); app.command([OP.ACT, a, i]); app.handle(); return; } const c = app.session.c; if (who) { const p = c.seats[who]; p.ins = 150; command(c, p.id, [OP.ACT, a, i]); } else { c.seats[0].ins = 150; app.command([OP.ACT, a, i]); } app.handle(); },
    async task() { const t = app.chron.task; app.story.enter(t.view); if (t.view === 'radiant') { app.oracle.finish(); app.rui.draw(true); } if (app.story.trial.on) await app.story.trial.ready; settle(); },
    // Open a set piece by name, played `sec` seconds in.
    async piece(id, { hud = true, sec = 0 } = {}) {
      const ch = app.book.chapters.find(c => c.beats.some(b => b.task?.kind === 'play' && b.task.args[0] === id));
      await api.setup({ kind: 'story', chapter: ch.i, beat: ch.beats.findIndex(b => b.task?.kind === 'play' && b.task.args[0] === id), hud });
      const c = app.chron; if (!c.due) { c.auto(); app.story.controls(); app.story.sync(); }
      st.dio.clear();
      await api.task();
      const U = app.story.trial; U.measure();
      if (sec) { U.autoplay(sec); U.fx = []; U.V.beams = []; }
      app.clearFx(); app.cues.length = 0;
      return U;
    },
    skip(sec) { const r = st.render; st.render = function (dt) { this.gal.update(dt); }; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { st.render = r; } },
    step(dt = 1 / 60) {
      app.each?.(api, clock, dt);
      app.frame(dt);
      for (const c of app.cues.splice(0)) log.push({ t: clock, ...c });
      clock += dt;
    },
    cues: () => log,
    // 16-bit stereo PCM of one effect, base64, for offline mixing.
    async sfx(name) {
      const sr = 44100, ctx = new OfflineAudioContext(2, Math.ceil(sr * ((LENGTH[name] || 1.4) + 1)), sr), g = ctx.createGain(), rv = reverb(ctx), w = ctx.createGain();
      w.gain.value = 0.28; g.connect(ctx.destination); g.connect(rv); rv.connect(w); w.connect(ctx.destination); SFX[name](ctx, g, 0.005, name === 'detail' ? 0 : 1);
      const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
      return { rate: sr, channels: 2, pcm: btoa(s) };
    },
    state: () => ({ clock, screen: app.screen, view: app.view, stage: st.view, year: app.sim()?.year ?? 0, found: app.sim()?.f[1].n ?? 0, page: app.chron?.beat.page ?? 0 }),
  };
  window.__TRAILER__ = api;
}
