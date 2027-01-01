// Deterministic capture hook, loaded only with ?trailer=1.
// Nothing runs on its own: the caller sets up a hole, launches real shots and
// advances the world one fixed step at a time through window.__EHG_TRAILER__.
import { Flight, courseAt } from './stage.js';
import { Particles } from './view.js';
import * as physics from './physics.js';
import * as solver from './solver.js';
import * as synth from './synth.js';
import { COURSE } from './course.js';
import { drawOverlay } from './overlay.js';
import { EMOTES } from './arena.js';
import { PLAYER_COLORS } from './render.js';

export function install({ R, stage, G, layout, octx, overlay, computePreview }) {
  document.getElementById('boot').hidden = true;
  document.body.dataset.screen = G.screen = 'trailer';
  Object.assign(stage.comfort, { shake: 0.5, flash: 0.6, motion: true, haptics: false });
  stage.rig.yaw = 0;
  layout();

  let flights = [], acc = 0, clock = 0, cues = [], cam = null, labels = false;
  const colorCss = i => '#' + PLAYER_COLORS[i % 8].toString(16).padStart(6, '0');
  stage.sound = {
    play: (name, k = 0, pan = 0) => cues.push({ t: clock, name, k, pan }),
    motion() {}, setTheme() {},
  };

  const api = {
    R, stage, physics, solver, synth, COURSE, courseAt, computePreview,
    get cues() { return cues; },
    get time() { return clock; },

    // Start a clean take on hole i (0-based).
    load(i, { seed = 7, tick = 0, time = 10, comet = false, mass = 0, names = false, scale = 0 } = {}) {
      flights = []; acc = 0;
      stage.fx = new Particles(seed);
      stage.rig.override = null; stage.rig.yaw = 0; cam = null;
      stage.scene = { drawSolid: stage.scene.drawSolid, drawFx: stage.scene.drawFx };
      Object.assign(R.post, { exposure: 1, bloom: 0.4, fade: 1, desat: 0 });
      stage.load(i);
      stage.time = time; stage.tick = tick; stage.comet = comet; stage.mass = mass; stage.moteChain = 0;
      stage.actorScale = scale; stage.camMode = 'free'; stage.timeScale = 1;
      labels = names;
      return stage.c;
    },
    actor(ci = 0, { x, y, face, name = '', lead = false, tinted = !lead, trailW, trailSec } = {}) {
      const c = stage.c, a = stage.addActor(ci, name);
      x ??= c.tee.x; y ??= c.tee.y;
      a.place(c, x, y, face ?? stage.faceCup(x, y));
      a.tinted = tinted; a.trailW = trailW; a.trailSec = trailSec;
      if (lead) stage.me = a; else if (name) a.rival = { name };
      return a;
    },
    // Show the aim preview for a shot, exactly as the game computes it.
    aim(a, shot, opts = {}) {
      a.aim = physics.stepToAngle(shot.a); a.power = shot.p / 1000; a.club = shot.k || 0;
      const pv = computePreview({ x: a.x, y: a.y }, shot);
      stage.preview = pv; stage.previewOpts = { limit: Infinity, verdict: true, color: [1.3, 1.3, 1.35], ...opts };
      stage.reticle = { x: a.x, y: a.y, ang: a.aim, p: a.power, col: [1.3, 1.3, 1.3] };
      return pv;
    },
    shoot(a, shot, { grade = 2, skip = 0, onEnd } = {}) {
      if (a === stage.me) { stage.preview = stage.reticle = null; }
      a.g.face = physics.stepToAngle(shot.a); a.snapGolfer();
      const f = new Flight(stage, a, { x: a.x, y: a.y }, { t: Math.floor(stage.tick), ...shot });
      f.grade = grade; f.onEnd = onEnd;
      if (skip) {
        stage.quiet = true;
        for (let i = 0; i < skip && f.step(); i++) if (i % 2) { a.update(physics.DT * 2, 1); stage.fx.update(physics.DT * 2); }
        stage.quiet = false; stage.hitStop = 0; stage.rig.trauma = 0; cues.pop();
      }
      flights.push(f);
      return f;
    },
    // cam: {eye, at, fov, up, shiftX, shiftY} or a function returning one.
    camera(c) { cam = c; stage.camMode = c ? 'free' : 'auto'; if (!c) stage.rig.override = null; },

    // Advance dt seconds of capture time; `rate` scales the simulation for speed ramps.
    step(dt = 1 / 60, rate = 1, draw = true) {
      clock += dt;
      const sdt = stage.clock(dt) * rate;
      acc += sdt;
      while (acc >= physics.DT - 1e-9) {
        acc -= physics.DT; stage.tick++;
        for (const f of flights) {
          if (f.over || f.step()) continue;
          f.over = true;
          const b = f.ball;
          if (b.state === 'sunk') stage.onSink(f.actor, b, f.grade);
          else if (b.state === 'lost') stage.onLost(f.actor, b);
          else stage.onRest(f.actor, b);
          f.onEnd?.(b);
        }
      }
      for (const a of stage.actors) if (a.emote && (a.emote.t += dt) > 2.5) a.emote = null;
      stage.update(sdt || dt * 0.1, Math.min(1, Math.max(0, acc / physics.DT)));
      if (cam) { stage.rig.override = typeof cam === 'function' ? cam() : cam; stage.rig.apply(R, stage.comfort.shake); }
      if (draw) api.draw();
    },
    draw() {
      stage.render();
      if (labels) {
        // Lay labels out in a smaller virtual viewport so they read at capture size.
        const z = labels === true ? 1 : labels;
        const view = { cw: R.cw / z, ch: R.ch / z, project: (x, y, h) => { const p = R.project(x, y, h); return { x: p.x / z, y: p.y / z, w: p.w }; } };
        drawOverlay(octx, view, stage, { phase: 'wait', screen: 'trailer' }, {}, { emotes: EMOTES, colorCss });
      } else { octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, overlay.width, overlay.height); }
      api.paint?.(octx, overlay.width, overlay.height);
    },
    state: () => ({ hole: stage.index, time: clock, tick: stage.tick, flights: flights.map(f => ({ x: f.ball.x, y: f.ball.y, state: f.ball.state, cause: f.ball.cause, n: f.ball.n })) }),
  };
  api.load(0);
  api.camera(null); stage.overview(true); stage.rig.apply(R); api.draw();
  window.__EHG_TRAILER__ = api;
  return api;
}
