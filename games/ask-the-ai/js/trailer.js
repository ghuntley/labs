// Deterministic capture hook for ?trailer=1. No audio output, no network and
// no wall clock: the caller steps the real simulation and renderer.
import { T, FX, FEEL } from './tuning.js';
import * as rules from './rules.js';
import { Duel } from './duel.js';
import { Pilot } from './pilot.js';
import * as room from './room.js';
import { Seat } from './press.js';
import { View } from './view.js';
import * as hud from './hud.js';
import * as paint from './paint.js';
import * as chars from './chars.js';
import * as sets from './sets.js';
import * as lines from './lines.js';
import * as scenes from './scenes.js';
import * as synth from './synth.js';
import { cuesFor } from './cues.js';

const KEYS = { c0: 'A', c1: 'S', c2: 'D', c3: 'F', grab: 'Space', grill: 'E' };

export async function boot(cv) {
  document.body.classList.add('trailer');
  try { await Promise.all([document.fonts.load('40px "Bowlby One"'), document.fonts.load('800 20px "Bricolage Grotesque"'), document.fonts.load('700 20px "Space Mono"')]); } catch { /* fallback fonts */ }
  paint.clearWrap();
  const prefs = { shake: 0.7, flash: 1, motion: 1, hints: false };
  const view = new View(cv, prefs);
  view.resize(innerWidth, innerHeight, 1, false);
  view.keyName = a => KEYS[a] ?? '';
  let d = null, pilot = null, log = [], clock = 0, script = [], scene = null, live = null, auto = false;

  const api = {
    view, T, FX, FEEL, rules, room, hud, paint, chars, sets, lines, scenes, synth, prefs,
    get d() { return d; }, get live() { return live; },
    reset(o = {}) {
      live = null; scene = null; script = []; log = []; clock = 0; api.speed = 1; api.each = null;
      d = new Duel({ seed: o.seed ?? 1, round: o.round ?? 0, intro: o.intro ?? 0, script: o.script, hp: o.hp, air: o.air, perks: o.perks, kinds: o.kinds });
      if (o.left !== undefined) d.hp = d.maxHp * o.left;
      d.frozen = !!o.frozen; d.frozenAir = !!o.frozenAir;
      if (o.score) d.score = o.score;
      if (o.streak) d.streak = o.streak;
      if (o.heat) d.heat = o.heat;
      d.count = o.count ?? 3;
      pilot = new Pilot(o.skill ?? 0.95, o.seed ?? 1); pilot.autoGrill = !!o.autoGrill; auto = !!o.auto;
      common(o);
      view.reset(d, null, { look: o.look ?? 0 });
      view.scoreShown = d.score;
      if (o.skip) api.skip(o.skip);
      return api.state();
    },
    press(o = {}) {
      scene = null; script = []; log = []; clock = 0; api.speed = 1; api.each = null;
      const R = new room.Room(o.seed ?? 4, { first: o.round ?? 0 });
      const names = ['You', 'Nosy Heron', 'Plucky Otter', 'Sly Magpie'];
      const n = o.crew ?? 4, seats = [];
      for (let i = 1; i <= n; i++) { R.join(i).look = i === 1 ? 0 : i; }
      R.phase = 'live'; R.t = o.t ?? 5; R.left = R.len - R.t; R.scrumAt = R.tapeAt = 1e9;
      if (o.left) R.hp = R.max * o.left;
      for (let i = 1; i <= n; i++) {
        const s = R.seats.get(i); s.late = false; s.pts = 900 + ((i * 733) % 1400); s.hits = 5;
        const seat = new Seat(i, (op, arg) => R.cmd(R.seats.get(i), op, arg));
        seat.apply(R.snapshot()); seat.pilot = new Pilot(0.95, i * 31); seat.duel.gap = 0.2 + i * 0.5;
        seats.push(seat);
      }
      live = { R, seats, me: seats[0] };
      d = seats[0].duel; pilot = seats[0].pilot; auto = !!o.auto;
      if (o.frozen) d.frozen = true;
      common(o);
      view.reset(d, seats[0], { look: 0, nameOf: id => names[id - 1] ?? 'Dot' });
      view.net = { st: 'live', label: `${n} reporters live` };
      view.scoreShown = view.score;
      if (o.skip) api.skip(o.skip);
      return api.state();
    },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    auto(on) { auto = on; },
    ask(type = 'dodge', o = {}) { d.ex = null; const ex = d.next({ type, ...o }); drain(); return ex; },
    hit(k) { const r = live ? live.me.press(k ?? d.ex?.kind ?? 0) : d.press(k ?? (d.ex?.type === 'decoy' ? d.ex.real : d.ex?.kind ?? 0)); drain(); return r; },
    miss() { const ex = d.ex; return api.hit(ex.type === 'decoy' ? (ex.real + 1) % 3 : d.kinds.find(k => k !== d.showing(ex))); },
    spawn(type, o) { const c = d.spawn(type, o); drain(); return c; },
    grab() { (live ? live.me : d).grab(); drain(); },
    grill() { d.heat = T.heatMax; d.grill(); drain(); },
    scene(fn) { scene = fn; clock = 0; script = []; api.each = null; log = []; },
    cue(name, v = 0, g = 1) { log.push({ at: clock, type: 'cue', cues: [[name, v, g]] }); },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) { tick(T.stepSec); drain(true); view.update(T.stepSec); } view.pops.clear(); view.banner = null; },
    step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) {
        while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
        api.each?.(api, clock, dt);
        if (!scene && d) {
          let sdt = dt * api.speed;
          if (view.hitStop > 0 && api.stops !== false) { view.hitStop -= dt; sdt = 0; }
          const parts = Math.max(1, Math.ceil(sdt / T.stepSec - 1e-6));
          for (let j = 0; j < parts && sdt > 0; j++) { tick(sdt / parts); drain(); }
          view.update(sdt, dt);
        }
        clock += dt;
      }
      if (scene) { const c = view.c; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; scene(c, clock, view); }
      else if (d) view.draw();
      return api.state();
    },
    events() { const out = log; log = []; return out; },
    state() { return d && { t: +d.t.toFixed(4), hp: Math.round(live ? live.R.hp : d.hp), score: view.score, phase: d.phase, ex: d.ex?.type ?? null, streak: d.streak }; },
  };
  function common(o) {
    view.t = o.clock ?? 2; view.cam = { x: 0, y: 0, zoom: 1 }; view.overlay = null;
    view.hud = o.hud ?? true; view.hudOnlyBubble = !!o.bubble; view.noCtrl = !!o.noCtrl; view.noMeters = !!o.noMeters;
    prefs.hints = !!o.hints;
  }
  function tick(h) {
    if (live) {
      live.R.step(h);
      const snap = live.R.snapshot();
      live.seats.forEach((s, i) => {
        s.apply(snap);
        if (i ? live.idle !== true : auto) {
          const c = s.room.scrum;
          if (c) { if (c.t > 0.6 + i * 0.15 && Math.floor(c.t * 60) % 40 === i * 9) { const j = c.segs.findIndex((x, j) => !c.by[j]); if (j >= 0 && i) s.press(c.segs[j]); } }
          else { s.pilot.step(s.duel, h); s.pump(); }
        }
        s.step(h);
        if (i) s.events.length = 0;
      });
      return;
    }
    if (auto) pilot.step(d, h);
    d.step(h);
  }
  function drain(quiet) {
    const evs = live ? live.me.events : d.events;
    for (const e of evs) { view.handle(e); if (!quiet) log.push({ at: clock, type: e.type, cues: cuesFor(e, view) }); }
    evs.length = 0;
  }
  window.__TRAILER__ = api;
}
