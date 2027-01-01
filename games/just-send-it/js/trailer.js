// ?trailer=1 — deterministic, silent, offline capture. Nothing advances
// until step() is called.
import * as THREE from 'three';
import { T } from './tuning.js';
import { View } from './gfx/view.js';
import { createRace, tick, skipTo, between } from './race.js';
import { press, placeAt, nextChain } from './sim.js';
import { createBrain } from './bots.js';
import { Hud, $ } from './hud.js';
import { cuesFor } from './cues.js';
import { rng } from './rng.js';
import { EMOTES } from './content.js';

// CSS animations normally follow the wall clock. Drive them by hand instead.
function manualAnimations() {
  const born = new WeakMap(); let clock = 0;
  return dt => {
    clock += dt * 1000;
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, clock); a.pause(); }
      a.currentTime = clock - born.get(a);
    }
  };
}

export function start() {
  document.body.classList.add('capture'); document.body.dataset.screen = 'play';
  $('loading').hidden = true;
  const q = new URLSearchParams(location.search);
  const view = new View($('scene'), q.get('q') || 'high');
  view.forceRatio = 1; view.resize(); view.budget = 99;
  const prefs = { hints: false, captions: false, flash: 1 };
  const hud = new Hud(view, { device: 'keys', label: a => ({ send: 'SPACE', left: 'A', right: 'D' }[a] ?? '') }, prefs);
  const anims = manualAnimations();
  let race, log = [], time = 0, st = {}, acc = 0, script = null, smoothDraw = false;

  const find = (type, o = {}) => race.course.things.filter(t => t.type === type && (o.leg === undefined || t.leg === o.leg) && (!o.mega || t.mega) && (o.mega !== false || !t.mega) && !t.loose)[o.n ?? 0];

  function sim(dt) {
    acc += dt;
    while (acc >= T.stepSec - 1e-6) {
      acc -= T.stepSec;
      script?.(api, T.stepSec);
      tick(race, T.stepSec);
      const evs = race.events; race.events = [];
      for (const e of evs) {
        view.onEvent(e); hud.onEvent(e);
        if (!e.r || e.r === race.me) log.push({ t: +time.toFixed(4), type: e.type, grade: e.grade, kind: e.kind ?? e.thing?.type, cues: cuesFor(e, st) });
      }
    }
  }
  const api = {
    view, hud, THREE, T,
    get race() { return race; }, get me() { return race.me; },
    // Stage a race. `at` is metres along, or {type, leg, n, mega, before}.
    reset({ seed = 7, at = 0, skin = 0, bots = 5, auto = { skill: 1, dither: 0 }, hud: showHud = true, countdown = 0, vibes, spread = 30, pack = 0, x, tags = true, iffy = true, full = false, combo = 0 } = {}) {
      Math.random = rng(seed * 7 + 1);
      race = createRace({ seed, skin, bots, auto, countdown });
      log = []; time = 0; st = {}; acc = 0; script = null; smoothDraw = false;
      const s = typeof at === 'number' ? at : find(at.type, at).s - (at.before ?? 60);
      if (s > 0) {
        skipTo(race, s / 24, s);
        const r = rng(seed + 3);
        race.runners.forEach((b, i) => { if (b.bot) { const off = pack ? (r() - 0.3) * pack : 4 + r() * spread; placeAt(b, Math.max(1, race.me.s + off)); b.x = [-4.5, -2.5, 2.5, 4.5, 0.5, -1][i % 6]; b.v = 22; } });
        race.me.score = Math.round(s * 12 / 10) * 10; race.me.v = 23;
      }
      if (x !== undefined) race.me.x = x;
      if (vibes !== undefined) race.me.vibes = vibes;
      race.me.combo = combo;
      if (full) { race.me.full = T.fullSendSec; race.me.vibes = 100; }
      view.time = 0; view.shot = null; view.focus = null; view.hide = null; view.mode = 'chase'; view.forceBoss = false; view.noRing = !showHud; view.noIffy = !iffy; view.offset = [0, 0];
      Object.assign(view.cam, { init: false, air: 0, mega: 0, stall: 0, swingDir: 1, swingLock: false, orbit: 0 });
      view.gloom = 0; view.fovKick = 0;
      view.load(race);
      hud.reset(race); hud.quiet = !iffy; hud.quietTags = !tags; hud.net('off');
      $('hud').hidden = !showHud; $('tags').hidden = !showHud && !tags;
      if (!showHud) { $('tint').style.setProperty('--hurt', 0); $('tint').style.setProperty('--glow', 0); }
      view.frame(1 / 60); // create actors
      return api.state();
    },
    find,
    // Advance without drawing.
    skip(sec) { const R = view.renderer.render; view.renderer.render = () => {}; for (let t = 0; t < sec - 1e-6; t += 1 / 60) { sim(1 / 60); time += 1 / 60; hud.update(1 / 60); view.frame(1 / 60); anims(1 / 60); } view.renderer.render = R; log = []; return api.state(); },
    until(type, max = 20, after = 0) {
      const R = view.renderer.render; view.renderer.render = () => {}; let hit = false; const n0 = log.length;
      for (let t = 0; t < max && !hit; t += 1 / 60) { sim(1 / 60); time += 1 / 60; hud.update(1 / 60); view.frame(1 / 60); anims(1 / 60); hit = log.slice(n0).some(e => e.type === type); }
      view.renderer.render = R; if (after) api.skip(after); log = []; return hit;
    },
    step(dt = 1 / 60, speed = 1) {
      sim(dt * speed); time += dt;
      if (speed < 1) smoothDraw = true;
      between(race, smoothDraw ? Math.min(1, Math.max(0, acc / T.stepSec)) : 1, () => {
        hud.update(dt * Math.max(speed, 0.5));
        view.frame(dt * speed, dt);
      });
      anims(dt);
      return api.state();
    },
    render() { view.frame(0, 0); anims(0); },
    press: () => press(race.me),
    steer: v => { race.me.steer = v; },
    auto(o) { if (o) race.brains.set(race.me, createBrain(race.me, { skill: 1, dither: 0, ...o, seed: 5 })); else race.brains.delete(race.me); },
    script(fn) { script = fn; },
    cheer(i = 0, k = 0) { const r = race.runners[i]; if (r) hud.say(r, EMOTES[k]); },
    // Camera: null for the chase cam, a preset name, or fn(cam, view, actor, t).
    camera(c, o = {}) {
      const t0 = time;
      if (!c) { view.shot = null; view.cam.init = false; return; }
      const camFn = typeof c === 'function' ? c : SHOTS[c];
      view.forceBoss = true;
      view.shot = (cam, v, a) => { camFn(cam, v, v.actors.get((o.who !== undefined ? race.runners[o.who] : race.me).id) ?? a, time - t0, o); };
    },
    events() { const l = log; log = []; return l; },
    state() { const m = race.me, c = nextChain(m); return { time: +time.toFixed(4), t: +race.t.toFixed(3), s: +m.s.toFixed(2), x: +m.x.toFixed(2), y: +m.y.toFixed(2), state: m.state, score: m.score, vibes: Math.round(m.vibes), leg: m.leg, target: m.target?.type ?? null, chain: c ? +(c.at - m.flight.t).toFixed(3) : null }; },
  };
  window.__TRAILER__ = api;
  api.reset();
  document.body.dataset.ready = '1';
}

const P = new THREE.Vector3(), L = new THREE.Vector3();
const ease = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const mixv = (a, b, u) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : a + ((b ?? a) - a) * u);
function aim(cam, fov) { if (cam.view?.enabled) cam.clearViewOffset(); cam.position.copy(P); cam.lookAt(L); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } }
const val = (o, k, d, t) => mixv(o[k] ?? d, o[k + '2'] ?? o[k] ?? d, (o.linear ? Math.min(1, t / (o.dur ?? 2)) : ease(t / (o.dur ?? 2))));

// Offsets are [right, up, back] in metres from the subject. Any `k2` eases to that value over `dur`.
export const SHOTS = {
  follow(cam, v, a, t, o) { const f = val(o, 'from', [4, 2, 6], t), l = val(o, 'look', [0, 1.2, 0], t); P.set(a.pos.x + f[0], a.pos.y + f[1], a.pos.z + f[2]); L.set(a.pos.x + l[0], a.pos.y + l[1], a.pos.z + l[2]); aim(cam, val(o, 'fov', 55, t)); if (o.roll) cam.rotateZ(val(o, 'roll', 0, t)); },
  orbit(cam, v, a, t, o) { const yaw = val(o, 'yaw', 0.6, t), r = val(o, 'dist', 7, t), h = val(o, 'up', 1.5, t); P.set(a.pos.x + Math.sin(yaw) * r, a.pos.y + h, a.pos.z + Math.cos(yaw) * r); L.set(a.pos.x, a.pos.y + (o.lookUp ?? 1.2), a.pos.z); aim(cam, val(o, 'fov', 50, t)); },
  // Planted beside the track at distance `s`, panning to follow.
  fixed(cam, v, a, t, o) { const s = val(o, 's', a.r.s + 20, t); v.place(P, s, val(o, 'x', 6, t), val(o, 'up', 2, t)); L.set(a.pos.x, a.pos.y + (o.lookUp ?? 1.2), a.pos.z); aim(cam, val(o, 'fov', 50, t)); },
};
