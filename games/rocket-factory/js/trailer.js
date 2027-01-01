// Deterministic capture hook for ?trailer=1. No clock, audio, network or saves.
import * as THREE from 'three';
import { Sim, encodeLayout, decodeLayout, syncLayout, cx, cz } from './sim.js';
import { prefab, suggest } from './planner.js';
import { toSave, fromSave } from './save.js';
import { LaunchShow, LAUNCH } from './launch.js';
import { MACHINES, RECIPES, SIZE } from './data.js';
import { wx, CREW } from './view.js';
import { rules as T } from './tuning.js';

export function startTrailer(view) {
  document.body.classList.add('trailer');
  document.body.dataset.screen = 'trailer';
  // Seeded randomness keeps particles repeatable.
  let seed = 12345;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const cache = new Map();
  let sim, acc = 0, script = [], crew = [], cam = null, time = 0;
  const show = new LaunchShow(view, {});
  const tags = document.getElementById('tags');
  view.showBadges = false;

  const saved = (phase, lines) => {
    const k = `${phase}:${lines}`;
    if (!cache.has(k)) cache.set(k, toSave(prefab(new Sim(0), phase, { lines })));
    return cache.get(k);
  };
  const load = (s) => {
    if (show.saved) show.stop();
    sim = s; sim.record = true; sim.puppet = true;
    acc = 0; script = []; crew = []; cam = null; time = 0;
    tags.replaceChildren();
    for (const g of view.crew) g.visible = false;
    view.override = null; view.trauma = 0; view.rings.forEach((r) => view.scene.remove(r.m)); view.rings = []; view.pops = [];
    view.setSim(sim);
    view.overlay.visible = true; view.showBadges = false; view.hideGhost(); view.showPath(null);
    return api.state();
  };
  const flush = () => { for (const e of sim.events.splice(0)) view.onEvent(e); };
  const advance = (dt, speed = 1) => {
    time += dt;
    while (script.length && script[0].at <= time) { const s = script.shift(); s.fn(); flush(); }
    if (show.saved) { show.update(dt); return; }
    acc += dt * speed;
    const tick = T.tickMs / 1000;
    while (acc >= tick) { sim.update(); acc -= tick; }
    flush();
    if (cam) view.override = cam(time);
    crew.forEach((c, i) => {
      const u = Math.min(1, Math.max(0, (time - c.t0) / c.dur)), e = u * u * (3 - 2 * u);
      const x = c.a[0] + (c.b[0] - c.a[0]) * e, z = c.a[1] + (c.b[1] - c.a[1]) * e;
      const g = view.crew[i]; g.visible = true; g.position.set(wx(x), 0, wx(z));
      g.children[0].rotation.y = Math.atan2(-(c.b[1] - c.a[1]), c.b[0] - c.a[0]);
      c.pos = [wx(x), wx(z)];
    });
  };
  const draw = (dt, speed) => {
    view.frame(dt, acc / (T.tickMs / 1000), show.saved ? 0 : dt * speed);
    for (const c of crew) {
      const s = view.toScreen(c.pos[0], 4.3, c.pos[1]);
      c.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%)`;
    }
  };
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

  const api = {
    view, LAUNCH, show,
    // Load a working factory at the given phase (0-5; 5 = ready to launch).
    scene(phase = 3, lines = 1) {
      seed = 777 + phase;
      const s = fromSave(saved(Math.min(4, phase), lines));
      if (phase >= 5) { s.ready = true; s.goal = s.goals.map(([, n]) => n); }
      s.prime(300);
      if (phase < 5) s.goal = s.goals.map(([, n]) => Math.floor(n * 0.5));
      return load(s);
    },
    empty() { return load(new Sim(0)); },
    // Camera in world units; the hub centre is near (0, -8). Grid = world + 24.
    camera(pos, at, fov = 45) { const c = { pos: V(pos), at: V(at), fov }; cam = () => c; view.override = c; },
    // Orbit path: {at, from:[dist,yawDeg,pitchDeg], to:[...], dur, at2, fov}
    orbit({ at, at2 = at, from, to = from, dur = 4, fov = 40, fov2 = fov, ease = true }) {
      const t0 = time;
      cam = (t) => {
        let u = Math.min(1, Math.max(0, (t - t0) / dur));
        if (ease) u = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
        const L = (a, b) => a + (b - a) * u, r = Math.PI / 180;
        const d = L(from[0], to[0]), y = L(from[1], to[1]) * r, p = L(from[2], to[2]) * r;
        const c = V(at).lerp(V(at2), u);
        return { pos: new THREE.Vector3(c.x + Math.sin(y) * Math.cos(p) * d, c.y + Math.sin(p) * d, c.z + Math.cos(y) * Math.cos(p) * d), at: c, fov: L(fov, fov2) };
      };
      view.override = cam(time);
    },
    // Schedule the foreman's next production line, one piece at a time.
    build(start = 0.2, gap = 0.35, count = 1) {
      const probe = fromSave(toSave(sim)); probe.phase = sim.phase; probe.goal = sim.goals.map(() => 0);
      const ops = [];
      for (let i = 0; i < count; i++) {
        probe.stock.fill(900);
        const s = suggest(probe, { maxLines: 3 });
        if (!s) break;
        for (const o of s.plan) { probe.apply(o); ops.push(o); }
      }
      sim.stock.fill(5000);
      ops.forEach((o, i) => script.push({ at: time + start + i * gap, fn: () => sim.apply(o) }));
      script.sort((a, b) => a.at - b.at);
      return ops.filter((o) => o.t === 'put').map((o) => ({ kind: MACHINES[o.k].id, x: wx(o.x + 1), z: wx(o.z + 1) }));
    },
    // Time-lapse: rebuild the whole current layout piece by piece.
    timelapse(start = 0, dur = 4) {
      const full = decodeLayout(encodeLayout(sim));
      const hub = sim.site.hub, d = (x, z) => Math.hypot(x - hub.x - 5, z - hub.z - 5);
      syncLayout(sim, { machines: [], tiles: [] });
      view.setSim(sim);
      const ms = [...full.machines].sort((a, b) => d(a.x, a.z) - d(b.x, b.z));
      const ts = [...full.tiles].sort((a, b) => d(cx(a.c), cz(a.c)) - d(cx(b.c), cz(b.c)));
      ms.forEach((m, i) => script.push({ at: time + start + (dur * i) / ms.length, fn: () => { const mm = sim.addMachine(m.type, m.x, m.z, m.rot, m.recipe); sim.emit({ e: 'put', m: mm }); } }));
      for (let i = 0; i < ts.length; i += 6) {
        const part = ts.slice(i, i + 6);
        script.push({ at: time + start + (dur * i) / ts.length, fn: () => { for (const t of part) sim.setTile(t.c, t.kind, t.dir, t.dir2); sim.emit({ e: 'belt', cells: part.map((t) => t.c) }); } });
      }
      script.sort((a, b) => a.at - b.at);
    },
    stage(n, animate = true) {
      // Jump the rocket on the pad to stage n (0-5).
      sim.ready = n >= 5; sim.phase = Math.min(4, n);
      sim.goal = sim.goals.map(([, g]) => (n >= 5 ? g : Math.floor(g * 0.6)));
      view.syncComplex(animate);
    },
    at(t, fn, ...args) { script.push({ at: time + t, fn: () => api[fn](...args) }); script.sort((a, b) => a.at - b.at); },
    boost() { sim.boostReady = 0; sim.apply({ t: 'boost' }); for (const m of sim.machines) view.burst(wx(m.x + 1), 1.5, wx(m.z + 1), 5, '#ffb040', { up: 5 }); },
    celebrate() {
      const p = view.complex.root.position;
      view.ring(p.x, p.z, '#ffc060', 16, 1.4); view.kick(0.3);
      for (let i = 0; i < 8; i++) script.push({ at: time + i * 0.18, fn: () => view.burst(p.x + (Math.random() - 0.5) * 10, 8 + Math.random() * 10, p.z + (Math.random() - 0.5) * 8, 40, ['#ffcf60', '#ff7a40', '#60e0ff', '#c090ff'][i % 4], { speed: 8, up: 4, size: 0.35, life: 1.3, grav: 4 }) });
      script.sort((a, b) => a.at - b.at);
    },
    // crew([{name, a:[x,z], b:[x,z], t0, dur}]) in world units.
    crew(list) {
      tags.replaceChildren();
      for (const g of view.crew) g.visible = false;
      crew = list.map((c, i) => {
        const el = document.createElement('div'); el.className = 'tag peer'; el.textContent = c.name; el.style.color = CREW[i]; el.style.fontSize = '22px';
        tags.append(el);
        return { t0: 0, dur: 3, ...c, a: [c.a[0] + SIZE / 2, c.a[1] + SIZE / 2], b: [c.b[0] + SIZE / 2, c.b[1] + SIZE / 2], el, pos: c.a };
      });
    },
    ping(x, z, i = 0) { view.ring(x, z, CREW[i], 5, 1.2); },
    launch(from = 0) { seed = 4242; crew = []; tags.replaceChildren(); for (const g of view.crew) g.visible = false; if (show.saved) show.stop(); view.complex.setPaint(0); show.start(from); },
    step(dt = 1 / 60, speed = 1) { advance(dt, speed); draw(dt, speed); return api.state(); },
    skip(sec, speed = 1) { for (let t = 0; t < sec; t += 1 / 30) { advance(1 / 30, speed); if (!show.saved) { view.time += 1 / 30; view.drawFactory((1 / 30) * speed, 0); view.complex.update(1 / 30, view.time); view.drawOverlay(1 / 30); } view.smoke.update(1 / 30); view.sparks.update(1 / 30); } },
    state() {
      return { time, phase: sim.phase, launch: show.saved ? show.t : null, hub: [view.complex.root.position.x, view.complex.root.position.z],
        machines: sim.machines.map((m) => ({ kind: MACHINES[m.type].id, makes: RECIPES[m.active]?.id, x: wx(m.x + 1), z: wx(m.z + 1) })) };
    },
  };
  view.complex.onThud = () => { view.kick(0.35); const p = view.complex.root.position; view.dust(p.x - 1, p.z - 1, 18, 3); };
  api.scene(3, 1);
  api.orbit({ at: [0, 2, -4], from: [40, 20, 35] });
  api.step(0);
  window.__ROCKET_TRAILER__ = api;
}
