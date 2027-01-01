// Deterministic capture hook for ?trailer=1. No clock, audio or network:
// the caller advances the real simulation one frame at a time.
import { createRun, step, tap, poop, summon, skipTo, placeCrowd } from './sim.js';
import { createBot, drive, botTape } from './bot.js';
import { UNLOCKS, SEAT_COLORS, RIVALS } from './cast.js';
import { STEP, T } from './tuning.js';
import { driveBots, standings } from './live.js';
import { rng } from './course.js';
import { laneZ } from './view.js';
import * as sim from './sim.js';
import { districtX } from './world.js';

export function director({ view, hud }) {
  let g, bot, auto = true, acc = 0, cam = { mode: 'game' }, camT = 0, opts = {}, rivals = [], log = [], seeded = rng(1), follow = null;
  Math.random = seeded;
  const sm = { x: 0, y: 0, init: false };

  function reset(o = {}) {
    seeded = Math.random = rng(o.fx ?? 99);
    const mode = o.mode || 'classic';
    g = createRun({ mode, seed: o.seed ?? 1, roster: UNLOCKS, lives: o.lives ?? 99, district: o.district ?? 0, side: o.side ?? -1 });
    if (mode === 'classic') { g.stay = !o.transit; if (o.score) g.score = o.score; }
    if (o.at) { if (mode === 'race') skipTo(g, o.at); else { while (g.t < o.at) step(g); g.events.length = 0; } }
    if (mode === 'race' && o.score) g.score = o.score;
    if (o.cast) stage(o.cast);
    if (o.charge !== undefined) { g.charge = o.charge; g.charged = o.charge >= T.boost.maxCharge; }
    bot = createBot(o.bot ?? 3, o.skill ?? 1); bot.wait = o.wait ?? 0.2; bot.fixed = true;
    auto = o.auto ?? true; acc = 0; log = [];
    rivals = o.rivals && mode === 'race' ? Array.from({ length: o.rivals }, (_, i) => { const tape = botTape(g.seed, i); return { id: 'bot' + i, name: tape.name, color: SEAT_COLORS[(i + 1) % 8], tape, slot: i, mark: 0 }; }) : [];
    driveBots(rivals, g.t);
    extra.length = 0;
    view.reset(); view.time = o.time ?? 10; view.fade = 1; view.hero.phase = 0.5; view.downT = 0; view.moteT = 0;
    if (o.look !== undefined) view.setPlumage(o.look);
    hud.reset(g); hud.chatter = o.chatter ?? true; hud.time = 0;
    api.opts = opts = { clean: o.clean ?? true, pops: o.pops ?? true, tags: o.tags ?? false, names: o.names ?? false, hud: o.hud ?? false, draw: o.draw || {} };
    document.body.classList.toggle('trailer-hud', !!opts.hud); document.body.dataset.mode = mode;
    document.getElementById('live').textContent = `${rivals.length + 1} live`; document.getElementById('live').classList.add('on');
    setCam(o.cam || { mode: 'game' });
    sm.init = false;
    draw(0);
    return api;
  }
  // Replace the crowd with a hand-placed line-up: [{kind, x, armed, speed, v}]
  const stage = list => { placeCrowd(g, list); };
  // Scripted escort flyers for staged shots.
  const extra = [];
  function escort(list) { extra.length = 0; list.forEach((e, i) => extra.push({ id: 'x' + i, name: e.name || RIVALS[i].name, color: SEAT_COLORS[i + 1], slot: i, ...e, x0: e.x, y0: e.y })); }

  function setCam(c) { cam = typeof c === 'string' ? { mode: c } : { ...c }; camT = cam.t || 0; sm.init = false; follow = cam.follow; }

  function camera(v, dt) {
    if (cam.fn) { v.cam.up.set(0, 1, 0); cam.fn(v, camT, g, dt); return; }
    const b = g.bird, ox = v.originX, k = cam.k ?? 6;
    let tx = ox + b.x, ty = b.y, tz = 0.35;
    if (follow === 'cass' && g.cass) { tx = ox + g.cass.x; ty = 1.3; tz = 0.9; }
    else if (typeof follow === 'number') { const p = g.people.find(q => q.id === 900 + follow); if (p) { tx = ox + p.x; ty = 1.3; tz = laneZ(p); } }
    if (!sm.init) { sm.x = tx; sm.y = ty; sm.z = tz; sm.init = true; }
    const a = 1 - Math.exp(-k * dt); sm.x += (tx - sm.x) * a; sm.y += (ty - sm.y) * a; sm.z += (tz - sm.z) * a;
    const u = cam.dur ? Math.min(1, camT / cam.dur) : 0, e = cam.ease === 'linear' ? u : u * u * (3 - 2 * u);
    const L = (p, q) => (q === undefined ? p : Array.isArray(p) ? p.map((n, i) => n + (q[i] - n) * e) : p + (q - p) * e);
    const c = v.cam;
    c.fov = L(cam.fov ?? 40, cam.fov2); c.up.set(0, 1, 0);
    if (cam.mode === 'orbit') {
      const az = L(cam.az ?? 0, cam.az2), el = L(cam.el ?? 0.1, cam.el2), d = L(cam.d ?? 6, cam.d2), off = L(cam.off ?? [0, 0, 0], cam.off2);
      const base = cam.anchor ? [ox + cam.anchor[0], cam.anchor[1], cam.anchor[2]] : [sm.x, sm.y, sm.z];
      v.look.set(base[0] + off[0], base[1] + off[1], base[2] + off[2]);
      c.position.set(v.look.x + Math.sin(az) * Math.cos(el) * d, Math.max(0.25, v.look.y + Math.sin(el) * d), v.look.z + Math.cos(az) * Math.cos(el) * d);
    } else { // 'path': absolute offsets from the district origin
      const p = L(cam.pos, cam.pos2), l = L(cam.look, cam.look2), o = cam.abs ? districtX(cam.abs - 1) : ox;
      c.position.set(o + p[0], p[1], p[2]); v.look.set(o + l[0], l[1], l[2]);
    }
    c.lookAt(v.look);
    if (cam.roll) c.rotateZ(L(cam.roll, cam.roll2));
  }

  function advance(dt) {
    acc += dt;
    if (opts.hold) acc = 0;
    while (acc >= STEP - 1e-9) {
      if (auto) drive(bot, g);
      step(g); acc -= STEP;
      for (const e of g.events.splice(0)) {
        log.push({ ...e, at: view.time });
        view.event(e, g);
        if (opts.pops && !(e.type === 'points' && e.kind === 'streak')) hud.event(e, g);
      }
    }
    if (rivals.length) driveBots(rivals, g.t, (id, dir) => view.rivalHit(g, id, dir));
    for (const r of extra) {
      r.t = (r.t || 0) + dt;
      if (r.path) Object.assign(r, r.path(r.t, g));
    }
  }
  function draw(dt, rdt = dt) {
    camT += rdt;
    const list = [...rivals, ...extra];
    view.draw(g, dt, { rivals: list, clean: opts.clean, guide: false, camera: cam.mode === 'game' ? null : camera, speed: cam.speed ?? (g.bird.state === 'swoop' ? 0.6 : 0), heroPose: cam.heroPose, hideHero: cam.hideHero, heroAt: cam.heroAt, heroScale: cam.heroScale, extra: cam.extra, noBlink: true, ...opts.draw });
    if (!opts.pops) hud.pops.forEach(p => (p.t = p.max));
    hud.update(g, view, dt, { clean: !opts.tags, noRadar: true, rivals: opts.names ? list : null, table: opts.hud && rivals.length ? standings({ id: 'me', me: true, name: 'You', color: SEAT_COLORS[0], score: g.score }, rivals) : null });
  }

  const api = {
    reset, stage, escort, sim, laneZ, districtX,
    get rivals() { return [...rivals, ...extra]; },
    get camT() { return camT; },
    get run() { return g; }, get view() { return view; }, hud, opts: {},
    camera(c) { setCam(c); draw(0); return api; },
    auto(on) { auto = on; },
    swoop() { return tap(g); }, drop() { return poop(g); }, summon() { g.charged = true; return summon(g); },
    // Advance `dt` seconds of game time and draw. `real` drives the camera clock in slow motion.
    step(dt = 1 / 60, real = dt) { advance(dt); draw(dt, real); return api.state(); },
    // Fast-forward without rendering pixels.
    skip(sec, until) {
      const r = view.render; view.render = () => {};
      for (let t = 0; t < sec; t += 1 / 60) { advance(1 / 60); draw(1 / 60); if (until && until(g, log)) break; }
      view.render = r; return api.state();
    },
    fade(f) { view.fade = f; },
    events() { return log.splice(0); },
    state: () => ({ t: g.t, score: g.score, x: g.bird.x, y: g.bird.y, state: g.bird.state, chain: g.bird.chain, district: g.district, people: g.people.length }),
  };
  reset();
  return api;
}
