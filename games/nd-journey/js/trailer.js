// Deterministic, silent capture hook behind ?trailer=1.
// Drives the real simulation and renderer one fixed step at a time.
import { THREE } from './kit.js';
import { T } from './tuning.js';
import { Run } from './sim.js';
import { Bot } from './bot.js';
import { LEGS, buildLeg, buildWild, parlour } from './campaign.js';
import { generate } from './level.js';
import { Hud } from './hud.js';
import { Input, ACTIONS } from './input.js';
import { CAST } from './models.js';
import { PLACES } from './props.js';
import { cueFor } from './cues.js';
import { pieSpot, RIVALS } from './race.js';
import { rng } from './util.js';
import * as synth from './synth.js';
import * as music from './music.js';

export function boot(view) {
  const $ = id => document.getElementById(id);
  const keys = Object.fromEntries(Object.entries(ACTIONS).map(([a, [, k]]) => [a, k]));
  const hud = new Hud(new Input(keys, { act() {} })); hud.guide = 2; hud.keys();
  let S = null, log = [];
  const cache = new Map();
  const level = o => {
    const key = JSON.stringify([o.leg, o.n, o.seed, o.spec, o.parlour]);
    if (o.custom) return generate(o.custom);
    if (!cache.has(key)) cache.set(key, o.parlour ? parlour() : o.leg !== undefined ? (o.spec ? generate({ ...LEGS[o.leg], ...o.spec }) : buildLeg(o.leg)) : buildWild(o.n ?? 5, o.seed ?? 1, o.spec ?? {}));
    return cache.get(key);
  };

  const api = {
    view, hud, T, THREE, LEGS, synth, music,
    get run() { return S.run; }, get me() { return S.me; }, get S() { return S; },
    // o: { leg | n,seed,spec | parlour, at (0..1 along route) | node, lift, auto, rivals, rivalGap, hud, look, clock, prize, calm, tags }
    reset(o = {}) {
      Math.random = rng(o.fxSeed ?? 1234);
      const L = level(o);
      const run = new Run(L, { seed: 5, clock: o.clock ?? 0, calm: o.calm, shared: !!o.rivals, prize: o.prize ? { p: pieSpot(L), taken: 0 } : null });
      const look = o.look ?? 0;
      const me = run.add({ id: 0, name: CAST[look].name, look, lift: o.lift ?? 0 });
      const idx = o.node ?? Math.floor((o.at ?? 0) * (L.path.length - 1));
      const put = (tr, i, off = [0, 0]) => { tr.p = L.pts[Math.max(0, Math.min(L.path.length - 1, i))].slice(); tr.prev = tr.p.slice(); if (off[0] || off[1]) tr.nudgeStart(off); tr.track(); tr.bestLeft = tr.left; const g = tr.ahead(); if (g) tr.focus = g.axis; };
      if (idx > 0) { put(me, idx); for (let i = 0; i < L.snacks.length; i++) { const v = L.nav.nearest(L.snacks[i]); if (L.nav.field.dist[v] > me.left) me.got[i] = 1; } me.snacks = Math.round(idx / 3); me.score = me.snacks * 30; me.time = idx * 0.45; }
      if (o.face !== undefined) me.face = o.face;
      else if (idx < L.pts.length - 1) { const a = L.pts[idx], b = L.pts.slice(idx + 1).find(q => Math.hypot(q[0] - a[0], q[1] - a[1]) > 1); if (b) me.face = Math.atan2(b[1] - a[1], b[0] - a[0]); }
      S = { run, me, L, o, t: 0, bots: [], pilot: o.auto === false ? null : new Bot(run, me, { perfect: true, delay: o.delay ?? 0 }), script: null, cam: null };
      if (S.pilot && o.pace) me.speedMul = o.pace;
      for (let i = 0; i < (o.rivals ?? 0); i++) {
        const lk = (look + 1 + i) % 8, gap = (o.rivalGap ?? 2) * (i % 2 ? -(i + 1) / 2 : i / 2 + 1);
        const tr = run.add({ id: i + 1, name: RIVALS[lk], look: lk, bot: true, lift: 12 });
        put(tr, Math.round(idx + gap), [Math.cos(i * 2.4) * 1.3, Math.sin(i * 2.4) * 1.3]); tr.face = me.face;
        const b = new Bot(run, tr, { perfect: true, delay: 0.05 * i, seed: i + 3 }); tr.speedMul = (o.pace ?? 1) * (0.93 + (i % 3) * 0.06);
        S.bots.push(b);
      }
      view.cine = null; view.peers = null; view.forceReveal = !!o.reveal; view.showDone = true; view.peerTags = o.tags !== false;
      view.cam.fov = 40; view.cam.updateProjectionMatrix(); view.prefs.guide = o.guide ?? 2; view.skyT = o.skyT ?? 10; view.t = o.skyT ?? 10; view.pulse = 0; view.zoomKick = 0;
      view.load(run, me); view.hideGuide = !!o.noGuide;
      if (o.parlour) { view.quiet = !!o.quiet; for (const m of view.marks) { m.holder.removeFromParent(); m.g.children.forEach(c => { if (c !== m.model) c.visible = false; }); } view.dressParlour(); }
      view.snapDist = true;
      $('hud').hidden = !o.hud; $('tags').style.display = o.tags === false ? 'none' : '';
      hud.clearTags(); hud.unbanner(); hud.noKeys = !o.keys;
      hud.bind(run, me, { title: L.name, from: PLACES[L.spec.from].name, to: PLACES[L.spec.to].name, racing: false });
      hud.dispScore = me.score;
      log = [];
      view.update(1 / 60); view.snapDist = false;
      return api.state();
    },
    // fn(S, t, dt) runs before every sim step and may override input.
    script(fn) { S.script = fn; },
    // fn(t, hero:Vector3, S) → { pos:[x,y,z], at:[x,y,z], fov }
    camera(fn) { S.cam = fn; view.cine = fn ? (v, dt, hero) => { const c = fn(S.t, hero.clone(), S, v); return c && { pos: new THREE.Vector3(...c.pos), at: new THREE.Vector3(...c.at), fov: c.fov }; } : null; },
    auto(on) { S.pilot = on ? new Bot(S.run, S.me, { perfect: true, delay: 0 }) : null; if (!on) S.run.clearInput(S.me); },
    input(x = 0, y = 0, rip = false) { Object.assign(S.me.input, { x, y, rip }); },
    shift(dir = 1, axis) { return S.run.shiftBy(S.me, axis ?? S.me.focus, dir); },
    // Index along the route of the nth shift (or other predicate).
    find(kind = 'shift', nth = 0) {
      const { nav, path } = S.L; let c = 0;
      for (let i = 1; i < path.length; i++) {
        const k = nav.stepAxis(path[i - 1], path[i])[0], pk = i > 1 ? nav.stepAxis(path[i - 2], path[i - 1])[0] : -1;
        if (kind === 'shift' ? k >= 2 && pk < 2 : kind(S.L.pts[i], i, S.L)) { if (c++ === nth) return i - 1; }
      }
      return -1;
    },
    warm(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) tick(1 / 60, 1); log = []; },
    settle(sec = 1) { for (let i = 0; i < sec * 30; i++) view.update(1 / 30); },
    step(dt = 1 / 60, speed = 1) { tick(dt, speed); hud.update(dt, view); view.render(); return api.state(); },
    events() { const e = log; log = []; return e; },
    state() { const m = S.me; return { t: +S.t.toFixed(4), p: m.p.map(v => +v.toFixed(3)), lift: +m.lift.toFixed(3), score: m.score, done: m.done, prog: +m.progress.toFixed(4), n: S.run.n, len: S.L.path.length }; },
  };
  function tick(dt, speed) {
    S.acc = (S.acc ?? 0) + dt * speed;
    while (S.acc >= T.stepSec / (speed < 1 ? 4 : 1) - 1e-9) {
      const h = speed < 1 ? T.stepSec / 4 : T.stepSec; S.acc -= h;
      if (S.pilot) S.pilot.update(h);
      for (const b of S.bots) { b.update(h); if (b.tr.lift < 4) b.tr.lift = 10; }
      if (S.o.keepLift && S.me.lift < 4 && S.me.stats.rips + (S.o.lift ? 1 : 0) > 0) S.me.lift = 10;
      S.script?.(S, S.t, h);
      S.run.step(h);
      for (const e of S.run.events) {
        if (e.type === 'prize') S.run.prize.taken = 1;
        view.onEvent(e);
        log.push({ type: e.type, t: S.t, mine: e.who === S.me, grade: e.grade, axis: e.axis, cues: cueFor(e, e.who === S.me) });
      }
      S.run.events.length = 0;
    }
    S.t += dt;
    view.update(dt * Math.max(speed, 0.35));
  }
  window.__TRAILER__ = api;
  return api;
}
