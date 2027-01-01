// Deterministic capture: open ?trailer=1 and drive window.__TRAILER__.
import { CTRL } from '../engine/js/consts.js';
import { SHOTS } from '../engine/js/camera.js';
import { FEEL } from '../engine/js/tuning.js';
import { rng } from '../engine/js/noise.js';
import { addEncounter } from '../engine/js/content.js';
import { cueFor, SONGS } from './synth.js';
import { Hud } from './hud.js';
import { Input } from './input.js';

export function install(app) {
  const S = app.S, R = app.R, core = S.core;
  let log = [], clock = 0, hud = null, script = [], camFn = null;
  S.maxSteps = 30;
  S.on(e => {
    const f = core.fighters[S.me], c = cueFor(e, S.me, S.content, f.combo);
    if (c) { const d = Math.hypot(e.x - R.cam.pos[0], e.y - R.cam.pos[1], e.z - R.cam.pos[2]); log.push({ t: clock, s: c[0], g: c[1] * (e.a === S.me || e.b === S.me ? 1 : Math.max(0.25, 1 - d / 120)), type: e.type, ...c[2] }); }
    else if (e.type === 'beat' || e.type === 'stage' || e.type === 'outcome') log.push({ t: clock, type: e.type, v: e.v, w: e.w });
    hud?.event(e);
  });
  const mv = m => (typeof m === 'string' ? S.content.names.move.indexOf(m) : m);
  const def = d => (typeof d === 'string' ? S.content.names.fighter.indexOf(d) : d);
  const advance = (dt, rate, draw) => {
    while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
    S.timeScale = rate;
    if (camFn) S.cam.fixed = () => camFn(clock, api);
    S.frame(dt, draw);
    if (hud) {
      hud.update(dt);
      if (draw) { hud.draw(); for (const a of document.getAnimations()) { if (a.__t === undefined) { a.__t = 0; a.pause(); } else a.__t += dt * 1000; a.currentTime = a.__t; } }
    }
    clock += dt;
  };
  const api = {
    S, R, core, SHOTS, FEEL, SONGS, CTRL,
    /** Start an encounter, or a custom one passed as an object. */
    async reset({ enc = 'duel', stage = 0, seed = 3, ctrl = CTRL.auto, player, rules, heroes, showHud = false, slow = true, director = true } = {}) {
      if (typeof enc === 'object') { addEncounter(S.content, '_shot', enc); enc = '_shot'; }
      hud?.unmount(); hud = null; document.getElementById('hud').hidden = !showHud;
      clock = 0; log = []; script = []; camFn = null; S.input = S.beforeStep = null; S.noSlow = !slow; S.noDirector = !director; S.lockTarget = -1; S.manualLock = false; S.calm = undefined;
      R.time = 0; S.fx.r = rng(seed); R.add.rand = rng(5); R.alpha.rand = rng(9); R.post.fx.blur = 0;
      await S.preload(enc, (heroes ?? []).map(h => def(h.def)).concat(player ? [def(player)] : []));
      if (showHud) {
        app.input ??= new Input(app, document.getElementById('stage')); app.audio ??= { play() {} }; app.prefs.seen = {}; app.prefs.hints = false;
        hud = app.hud ??= new Hud(app); hud.mount(S, { mult: 1, enc: S.content.encounters[enc] }); document.getElementById('hud').hidden = false; document.getElementById('h-menu').hidden = true; document.getElementById('h-acts').hidden = true;
      }
      await S.start(enc, { seed, stage, ctrl, player: player && def(player), rules, heroes });
      S.frame(1 / 60, false);
      return api.state();
    },
    state() { const w = core.world; return { t: clock, stage: w.stage, kind: w.stage_kind, beat: w.beat, outcome: w.outcome, clash: w.clash_active, ending: !!S.ending, fighters: core.live().map(f => ({ i: f.i, id: S.content.fighters[f.def].id, st: f.state, x: f.x, y: f.y, z: f.z, hp: f.hp, combo: f.combo, team: f.team })) }; },
    pos: i => S.views[i]?.anim.pos ?? [0, 0, 0],
    spawn(d, x, y, z, { team = 1, ctrl = CTRL.crowd, yaw = 0 } = {}) { const i = core.spawn(def(d), team, ctrl, x, y, z, yaw); core.publish(); S.ensure(i); return i; },
    place(i, x, y, z, yaw = 0) { core.cmd('place', i, 0, x, y, z, yaw); core.publish(); S.capture(); if (S.views[i]) S.views[i].anim.first = true; },
    ground: (x, z) => core.height(x, z),
    move(i, m, target = -1, windup = 0) { core.cmd('force', i, mv(m), windup, 0, 0, target); },
    cmd: (...a) => core.cmd(...a),
    control(i, c) { core.cmd('ctrl', i, c); },
    input(fn) { S.input = fn; },
    camera(fn) { camFn = fn; if (!fn) { S.cam.fixed = null; S.cam.cineW = 0; S.cam.snap = true; } },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    skip(sec, dt = 1 / 30) { for (let t = 0; t < sec - 1e-6; t += dt) advance(dt, 1, false); log = []; },
    until(fn, max = 60, dt = 1 / 30) { for (let t = 0; t < max; t += dt) { if (fn(api)) { log = []; return true; } advance(dt, 1, false); } log = []; return false; },
    step(dt = 1 / 60, rate = 1, draw = true) { advance(dt, rate, draw); return clock; },
    events() { const l = log; log = []; return l; },
    async audio(o) { return (await import('./audio.js')).renderOffline(o); },
  };
  window.__TRAILER__ = api;
}
