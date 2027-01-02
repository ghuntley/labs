// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Chapter, autopilot, along } from '../core/story.js';
import { War } from '../core/war.js';
import { createMatch } from '../core/skirmish.js';
import { Sim } from '../core/sim.js';
import { place } from '../core/places.js';
import * as M from '../core/math.js';
import * as AI from '../core/ai.js';
import { T, W, FOES } from '../core/tuning.js';
import { CHAPTERS } from '../story/script.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { envOf, castOf, WAR_CAST } from './scene.js';

export async function installTrailer({ view, hud }) {
  await document.fonts?.ready;
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1); hud.resize(innerWidth, innerHeight);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important}';
  document.head.append(style);
  let c = null, w = null, sim = null, cues = new Cues(), log = [], clock = 0, acc = 0, showHud = false, goal = '', key = '';

  const step = h => {
    if (api.script) api.script(api, h, clock);
    else if (c) autopilot(c, h);
    else if (w?.me) w.m.bot(sim, w.me, h, w.me.brain);
    sim.step(h);
    api.each?.(api, h, clock);
  };
  const events = () => {
    const ev = sim.events.splice(0), ce = c ? c.events.splice(0) : [];
    for (const e of ev) { view.onEvent(e, sim); if (showHud && e.k === 'hit' && e.by === sim.me?.id) hud.hit(e.direct ? 1 : 0); }
    for (const e of ce) { if (e.k === 'fx') view.beat.event(e); if (e.k === 'beat' || e.k === 'goal') goal = e.goal; }
    return ev.concat(ce);
  };
  async function load(world, env, cast, over) {
    const k = world.id + env + JSON.stringify(over || {});
    if (k !== key || api.reload) { await Promise.all([view.load(world, env, over), view.preload(cast)]); key = k; }
    else { view.clearEnts(); view.fx.emitters = view.fx.emitters.filter(e => e.scene); view.fx.add.p.length = view.fx.soft.p.length = 0; view.w = world; }
  }

  const api = {
    view, hud, THREE, M, AI, T, W, FOES, CHAPTERS, along, autopilot, SFX, SR,
    script: null, each: null, cam: null, opts: {},
    get ch() { return c; }, get war() { return w; }, get sim() { return sim; }, get clock() { return clock; }, get log() { return log; },
    /** o: { ch, beat } or { arena, seed, cls, team } or { place, env } */
    async setup(o = {}) {
      Math.random = M.rng(o.seed || 7);
      c = w = null; api.script = api.each = api.cam = api.paint = null; api.opts = o.opts || {}; clock = 0; acc = 0; cues = new Cues();
      let cast = o.cast || [];
      if (o.ch !== undefined) {
        const beat = typeof o.beat === 'string' ? CHAPTERS[o.ch].beats.findIndex(b => b.id === o.beat) : o.beat || 0;
        c = new Chapter(o.ch, { beat, pace: o.pace || 1 }); sim = c.sim; sim.god = true; cast = castOf(o.ch).concat(cast);
        if (o.quiet !== false) { c.queue = []; }
        c.stage = { ...c.stage, [c.beat.id]: { ...c.stage[c.beat.id], linger: o.linger ?? 999 } }; c.d.linger = o.linger ?? 999;
        await load(c.w, o.env || envOf(c), cast, o.over);
      } else if (o.arena !== undefined) {
        w = new War({ arena: o.arena, seed: o.seed || 7, cls: o.cls || 'medium', team: o.team || 0, length: 1e5, limit: 99 }); sim = w.sim; w.me.ri = 0; w.me.role = o.role || 'cap';
        if (o.nobody) { w.m.leave(1); sim.me = null; }
        await load(sim.w, o.env || sim.w.env, WAR_CAST.concat(cast), o.over);
      } else {
        sim = new Sim(place(o.place), { seed: o.seed || 7 });
        await load(sim.w, o.env || sim.w.env, cast, o.over);
      }
      Object.assign(view, { fade: 0, hurt: 0, flashA: 0, time: 10 }); Object.assign(view.cam, { shake: 0, kick: 0, fovK: 0, fov: T.fov }); view.R.time = 10;
      hud.reset(); showHud = !!o.hud; $('hud').hidden = !showHud; document.body.dataset.mode = c ? 'story' : 'war';
      events();
      o.prep?.(api);
      api.script = o.script || null; api.each = o.each || null; api.cam = o.cam || null; api.paint = o.paint || null;
      for (let i = 0; i < Math.round((o.skip || 0) * 30); i++) { step(1 / 30); sim.events.length = 0; if (c) for (const e of c.events.splice(0)) if (e.k === 'goal') goal = e.goal; }
      o.before?.(api);
      await api.settle();
      clock = -(o.warm ?? 0.5); api.skip(o.warm ?? 0.5); clock = 0; log = [];
      return api;
    },
    async settle() { api.skip(1 / 60); await new Promise(r => setTimeout(r, 300)); api.skip(1 / 60); await new Promise(r => setTimeout(r, 100)); },
    skip(sec) { const r = view.R.render; view.R.render = () => { view.R.cam.updateMatrixWorld(); }; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60;
      if (speed === 1) { acc += sdt; while (acc >= h - 1e-9) { step(h); acc -= h; } }
      else { const n = Math.ceil(sdt / h - 1e-6); for (let i = 0; i < n; i++) step(sdt / n); acc = h; }
      const ev = events();
      for (const q of cues.frame(sim, ev, dt, view.cam)) log.push({ t: clock, ...q });
      const a = M.clamp(acc / h, 0, 1), me = sim.me; if (speed !== 1) acc = 0;
      if (api.cam) { const k = api.cam(api, clock); view.look(k.p, k.at, k.fov || 60, k.up); if (k.roll) view.cam.q = M.qmul(view.cam.q, M.qaxis(0, 0, 1, k.roll)); view.vel = k.vel || [0, 0, 0]; }
      else if (me) view.follow(me, a, sdt, api.opts);
      if (w) view.drawMatch(w.m);
      api.paint?.(api, sdt, clock);
      view.draw(sim, a, sdt, c ? { fx: c.fx, heat: c.fx.heat, chapter: c, speaker: c.line?.who, face: c.line?.face, wide: !!api.cam, ...api.opts } : { wide: !!api.cam, ...api.opts });
      if (showHud && me) { const o = { goal, useKey: '<kbd>F</kbd>' }; if (c) hud.story(c, dt, o); else if (w) hud.war(w, dt, o); }
      clock += dt;
    },
    createMatch,
  };
  window.trailer = api;
}
