// `?trailer=1`: the real game on a hand crank. Nothing advances unless step() is called,
// nothing is saved and nothing touches the network.
import * as THREE from 'three';
import { Bot } from './bot.js';
import * as M from './mine.js';
import * as P from './pit.js';
import * as C from './coal.js';
import * as K from './pack.js';
import { fresh } from './career.js';
import { Shift } from './sim.js';

export function director(api) {
  const { view, hud, packui, sheet, settings, log, T, F } = api;
  let bot = null, acc = 0, clock = 0, drive = null, each = null, inp = { mx: 0, mz: 0 };
  const anims = new WeakMap();
  Object.assign(settings, { hints: true, remarks: false, captions: false, shake: 0.7, flash: 1, bob: 0.6 });
  F.lodging = false;

  const seedRandom = (s) => { Math.random = C.rng(s); };
  const render = view.e.render.bind(view.e);
  const blind = (dt) => { view.e.time += dt; view.cam.updateMatrixWorld(); };

  function css(dt) {
    for (const a of document.getAnimations()) {
      let t = anims.get(a);
      if (t === undefined) { t = 0; a.pause(); }
      t += dt * 1000;
      anims.set(a, t); a.currentTime = t;
    }
  }
  function simStep() {
    const g = api.game;
    inp = drive ? drive(g, bot, clock) || { mx: 0, mz: 0 } : bot.think(T.stepSec);
    api.step(inp);
    clock += T.stepSec;
    each?.(g, T.stepSec, clock);
  }

  const D = {
    api, view, hud, packui, sheet, settings, M, P, C, K, T, F, PACE: api.PACE, THREE, Shift, Bot,
    get g() { return api.game; }, get bot() { return bot; }, get crew() { return api.crew; }, get t() { return clock; },
    setup({ seed = 3, save = {}, bot: b = {}, mates = 0, clean = false, coat = 0 } = {}) {
      seedRandom(seed * 977);
      packui.hide(); sheet.close();
      const g = api.newShift({ seed, save: { ...fresh(), loads: 3, ...save } });
      g.mateCount = mates; g.coat = coat; g.extraMates = [];
      bot = new Bot(g, b); acc = 0; clock = 0; drive = each = null; log.length = 0;
      view.expK = 1; view.lampScale = 1; view.cageY = 0; view.fade = 1; view.hf = null; view.camMode = '';
      document.body.classList.toggle('clean', clean);
      api.setScreen('play');
      api.crew.fill(mates);
      return g;
    },
    drive(f) { drive = f; },
    each(f) { each = f; },
    at(x, z, yaw = 0) { const p = api.game.p; Object.assign(p, { x, z, y: M.floorAt(x, z), yaw, vx: 0, vz: 0 }); view.yaw = yaw; view.snap = true; if (view.me) view.me.first = true; },
    atFace(i, out = 1.3, u = 0) { const f = M.FACES[i]; D.at(f.x + f.nx * out + f.rx * u, f.z + f.nz * out + f.rz * u, Math.atan2(f.nx, f.nz)); },
    facePt(i, u, v, out) { const f = M.FACES[i]; return [f.x + f.rx * u + f.nx * out, f.y + v, f.z + f.rz * u + f.nz * out]; },
    load(codes) { const g = api.game; for (const c of codes) { const s = K.findSpot(g.pack, C.decode(c).shape); if (s) K.place(g.pack, c, s.o, s.x, s.y); } g.refresh(); return g.load.kg; },
    // A second collier driven by the same simulation as the player.
    extra({ coat = 1, save = {}, bot: b = {}, seed = 5 } = {}) {
      const g = api.game, id = 500 + g.extraMates.length;
      P.presence(g.world, [...g.world.seats.map((s) => ({ seatId: s.id, online: true })), { seatId: id, online: true }], g.clock);
      const o = new Shift({ save: { ...fresh(), loads: 3, kg: 400, ...save }, seed, fx: (t, d) => {
        if (t === 'hit') { view.onFx('matehit', d, g); log.push({ t: 'matehit', d: { ...d } }); }
        else if (t === 'step' || t === 'fall' || t === 'unload') log.push({ t: 'x' + t, d: { x: o.p.x, z: o.p.z, ...d } });
        if (t === 'unload') view.onFx('unload', d, o);
      } });
      o.world = g.world; o.seat = id; o.online = true; o.clock = g.clock;
      let n = 0;
      o.submit = (q, s) => { const me = g.world.seats.find((m) => m.id === id); me.tok = P.PIT.hitBurst; me.ops = P.PIT.opBurst; P.act(g.world, id, ++n, q, s, g.clock); o.acked = n; o.observe(); return n; };
      const ob = new Bot(o, b);
      const m = { id, name: ['', 'Bridget Kell', 'Taff Morgan', 'Nell Harker', 'Ivor Pryce'][coat] || 'Sal Dunnock', coat, ai: false, sim: o, bot: ob, drive: null };
      m.sync = () => Object.assign(m, { x: o.p.x, y: o.p.y, z: o.p.z, yaw: o.p.yaw, speed: o.p.speed, stride: o.p.stride, act: o.act, kg: o.carried, lean: o.p.lean, stoop: o.p.stoop, helping: o.helping, pack: o.pack, slot: o.hew ? o.hew.slot : -1 });
      m.at = (x, z, yaw = 0) => { Object.assign(o.p, { x, z, y: M.floorAt(x, z), yaw }); m.sync(); };
      m.tick = (dt) => { o.clock = g.clock; o.mates = [{ id: g.seat, x: g.p.x, z: g.p.z, yaw: g.p.yaw, act: g.act, kg: g.carried, helping: g.helping, name: 'You' }]; o.step(m.drive ? m.drive(o, ob) || { mx: 0, mz: 0 } : ob.think(dt), dt); m.sync(); };
      m.sync(); g.extraMates.push(m);
      return m;
    },
    // Run ahead without drawing.
    skip(sec, until, keep) { const n = Math.round(sec / T.stepSec); for (let i = 0; i < n; i++) { simStep(); if (until && until(api.game)) break; } log.length = 0; if (!keep) hud.reset(api.game); return clock; },
    // Let animation and particles settle without paying for pixels.
    warm(sec) { view.e.render = blind; const n = Math.round(sec * 30); for (let i = 0; i < n; i++) D.step(1 / 30); view.e.render = render; log.length = 0; },
    cam(pos, look, fov = 50, o = {}) { if (!pos) { view.override = null; view.snap = true; return; } view.override = { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look), fov, shake: 0.6, ...o }; },
    step(dt = 1 / 60, scale = 1) {
      const sdt = dt * scale;
      acc += sdt;
      while (acc >= T.stepSec - 1e-7) { simStep(); acc -= T.stepSec; }
      api.tick(sdt, inp);
      css(dt);
      return log.splice(0).map((e) => ({ t: e.t, n: e.n, q: e.d?.q, kind: e.d?.kind, surf: e.d?.surf, kg: e.d?.kg, cleat: e.d?.cleat, streak: e.d?.streak, course: e.d?.course, full: e.d?.full, mine: e.d?.mine, k: e.d?.k, d: e.d }));
    },
    state() { const g = api.game; return { t: clock, mode: g.mode, phase: g.hew?.phase || g.task?.kind || '', x: g.p.x, y: g.p.y, z: g.p.z, yaw: g.p.yaw, kg: g.load.kg, lean: g.p.lean, charge: g.hew?.charge || 0 }; },
  };
  D.setup();
  D.step(1 / 60);
  return D;
}
