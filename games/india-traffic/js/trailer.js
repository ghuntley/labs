// `?trailer=1`: a silent, deterministic capture hook. Nothing runs on its own;
// the caller stages a scene and advances it one fixed step at a time.
import { Game, NO_INPUT } from './game.js';
import { Autopilot } from './auto.js';
import { makePilot, pilot } from './pilot.js';
import { city, nearestEdge } from './city.js';
import { makeCow, makePerson, POSE } from './folk.js';
import { VID, VEHICLES } from './vehicles.js';
import * as Rules from './rules.js';
import { STORY } from './story.js';
import { T } from './tuning.js';

export function director({ view, hud, settings }) {
  const body = document.body, $ = (id) => document.getElementById(id);
  body.classList.add('trailer');
  body.dataset.screen = 'trailer';
  view.fixed = true;
  view.r.fixedDpr = Number(new URLSearchParams(location.search).get('dpr')) || 1;
  view.resize();
  // CSS animations follow the capture clock too.
  const born = new WeakMap();
  let clock = 0, g = null, auto = null, input = {}, events = [], showHud = false, camFn = null, each = null, t = 0, keep = null;

  function syncCss() {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, clock); a.pause(); }
      a.currentTime = (clock - born.get(a)) * 1000;
    }
  }
  const record = (type, d) => {
    if (keep && !keep(type, d)) return;
    view.fx(type, d, g);
    if (showHud) hud.on(type, d, g);
    const e = { t: clock, type };
    for (const k of ['x', 'z', 'k', 'self', 'kind', 'combo', 'heavy', 'moved', 'npc', 'air', 'n']) if (d[k] !== undefined && typeof d[k] !== 'object') e[k] = d[k];
    if (d.car) { e.x ??= d.car.x; e.z ??= d.car.z; e.horn = d.car.spec.horn; e.id = d.car.id; }
    events.push(e);
  };

  const api = {
    view, hud, settings, city, Rules, STORY, POSE, VID, VEHICLES, T,
    get game() { return g; }, get time() { return t; }, get clock() { return clock; },
    /** Stage a fresh scene. */
    reset(o = {}) {
      events = []; t = 0; input = {}; auto = null; camFn = null; each = null; keep = o.filter || null;
      showHud = !!o.hud;
      g = new Game({ seed: o.seed || 7, traffic: o.traffic ?? 110, peds: o.peds ?? 70, crew: !!o.crew, save: { cash: 2450, done: 0, ...o.save }, onEvent: (type, d) => record(type, d) });
      g.hour = o.hour ?? 16.8; g.freezeClock = true; g.noHeat = !o.heat; g.clock = o.clock || 0;
      if (!o.crew) g.street.suspend(true);
      Object.assign(view, { t: o.vt || 10, seed: 99, cine: null, clean: !o.markers, hidePlayer: false, snap: true, mode: o.mode || 0, hurt: 0, autoFollow: 4, markers: [], path: null, lookK: 0 });
      view.parts.length = view.skids.length = view.rings.length = 0;
      Object.assign(view.r.fx, { speed: 0, hurt: 0, desat: 0, fade: 1 });
      $('hud').hidden = false; body.classList.toggle('nohud', !showHud);
      hud.reset(g); hud.track = -1;
      const [x, z, a] = o.at || [g.player.x, g.player.z, g.player.a];
      g.exit(true);
      for (const c of g.traffic.cars) c.dead = true;
      g.traffic.cars = []; g.homeCar = g.lastCar = null;
      g.teleport(x, z, a);
      if (o.car !== null) api.mount(o.car || 'auto', o.variant || 0, o.speed || 0, o.color);
      if (o.goal) api.drive(o.goal, o.pilot);
      events = [];
      return g;
    },
    mount(key, variant = 0, speed = 0, color) {
      const p = g.player;
      if (p.car) { const old = p.car; g.exit(true); old.dead = true; g.traffic.cars = g.traffic.cars.filter((c) => c !== old); p.x = old.x; p.z = old.z; }
      const c = g.spawnCar(key, p.x, p.z, p.a, variant);
      c.mine = true; c.tough = 0.2; if (color !== undefined) c.color = color;
      g.enter(c, true);
      c.vx = Math.sin(c.a) * speed; c.vz = Math.cos(c.a) * speed; c.v = speed;
      g.traffic.reindex();
      return c;
    },
    drive(goal, o = {}) { auto = new Autopilot(g, { mute: true, ...o, goal: goal === true ? undefined : goal }); if (o.aggr !== undefined) auto.P.aggr = o.aggr; if (o.direct) auto.P.direct = o.direct; return auto; },
    input(i) { auto = null; input = i || {}; },
    press(a) { g.press(a); },
    /** Add traffic along the road nearest (x, z), heading the same way as angle `a`. */
    traffic(key, x, z, a, lat, o = {}) {
      const n = nearestEdge(x, z), dir = Math.sin(a) * n.e.dx + Math.cos(a) * n.e.dz >= 0 ? 1 : -1;
      const c = g.traffic.spawnOn(n.e, dir, dir > 0 ? n.s : n.e.len - n.s, VID[key], lat);
      if (!c) return null;
      c.wrong = false; c.pref = c.latT = c.lat = lat ?? Math.abs(c.pref);
      if (o.speed !== undefined) { c.v = o.speed; c.cruise = o.speed; }
      g.traffic.place(c);
      if (o.straight !== false) c.route = (car, opts) => opts.find((e) => e.axis === car.e.axis) || opts[0];
      c.ignoreRed = true; c.keep = true;
      if (o.variant !== undefined) c.variant = o.variant;
      if (o.color !== undefined) c.color = o.color;
      return c;
    },
    clear(x, z, r) { g.traffic.cars = g.traffic.cars.filter((c) => c === g.player.car || c.keep || Math.hypot(c.x - x, c.z - z) > r); g.traffic.reindex(); },
    /** An AI-driven car that follows `goal` (a point, or a function returning one). */
    actor(key, x, z, a, speed, goal, o = {}) {
      const c = g.spawnCar(key, x, z, a, o.variant || 0);
      Object.assign(c, { mode: 'ai', driver: o.cop ? 'cop' : 'rival', ai: makePilot({ aggr: 0.9, direct: o.direct || 60 }), keep: true, locked: true, power: o.power || 1, armored: !o.fragile });
      if (o.color !== undefined) c.color = o.color;
      c.vx = Math.sin(a) * speed; c.vz = Math.cos(a) * speed; c.v = speed;
      if (o.cop) { c.cop = c.siren = true; g.police.units.push(c); }
      else (g.actors ||= []).push({ c, goal, o });
      g.traffic.reindex();
      return c;
    },
    cow(x, z, a, o = {}) { const c = Object.assign(makeCow(x, z, a, o.tint || 0), { t: 99, ...o }); g.cows.push(c); return c; },
    person(x, z, o = {}) { const p = makePerson(x, z, { state: 'idle', keep: true, ghost: true, tint: g.crowd.list.length * 37, ...o }); g.crowd.list.push(p); return p; },
    heat(stars) { g.police.set(stars); g.police.hold = 999; g.police.spawnT = 999; g.police.blockT = 999; },
    /** Fixed camera, or a function (t, game) => {eye, at, fov, roll}. null restores the chase camera. */
    camera(c) { camFn = typeof c === 'function' ? c : c ? () => c : null; if (!c) { view.cine = null; view.snap = true; } },
    each(fn) { each = fn; },
    sim(total = T.stepSec) {
      const n = Math.max(1, Math.ceil(total / T.stepSec - 1e-6)), dt = total / n;
      for (let i = 0; i < n && dt > 0; i++) {
        t += dt;
        for (const A of g.actors || []) {
          if (A.c.mode !== 'ai' || A.c.wrecked) continue;
          const q = typeof A.goal === 'function' ? A.goal(A.c, t) : A.goal;
          A.c.input = q.raw || pilot(g, A.c, A.c.ai, q.x, q.z, dt, { speed: A.o.cruise, boost: A.o.boost, ...q });
        }
        each?.(t, g);
        g.step(auto ? auto.step(dt) : { ...NO_INPUT, camYaw: view.heading, ...input }, dt);
      }
    },
    warm(sec) { for (let i = 0; i < Math.round(sec * 60); i++) { api.sim(); view.follow(g, T.stepSec); if (showHud) hud.update(g, view, T.stepSec); } events = []; view.parts.length = view.rings.length = 0; },
    draw(dt = T.stepSec) {
      if (camFn) {
        const c = camFn(t, g);
        view.cine ||= { eye: view.eye.clone(), at: view.at.clone() };
        view.cine.eye.set(...c.eye); view.cine.at.set(...c.at); view.cine.fov = c.fov || 50; view.cine.roll = c.roll || 0;
      }
      if (showHud) { body.classList.toggle('drive', !!g.player.car); body.classList.toggle('foot', !g.player.car); hud.update(g, view, dt); }
      else if (!view.clean) view.markers = g.missions.markers().concat(g.street.markers());
      view.draw(g, dt);
      if (showHud) { hud.drawMarker(g, view, hud.goal); hud.drawTags(g, view); }
      syncCss();
    },
    /** Advance one output frame. `rate` < 1 is slow motion. */
    step(dt = T.stepSec, rate = 1) { clock += dt; api.sim(dt * rate); api.draw(dt * rate); },
    events() { const e = events; events = []; return e; },
  };
  window.__TRAILER__ = window.trailer = api;
  body.dataset.ready = '1';
  return api;
}
