// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, emptyInput } from './sim.js';
import { Autopilot } from './pilot.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { shot } from './director.js';
import { rng32 } from './gfx/fx.js';
import * as B from '../core/battle.js';
import * as W from '../core/world.js';
import { T, FEEL } from '../core/tuning.js';

export async function installTrailer({ view, hud, sector }) {
  let g = null, pilot = null, cues = null, log = [], clock = 0, showHud = false, acc = 0;
  await document.fonts?.ready;
  view.R.fixed = 1; view.R.resize(innerWidth, innerHeight, 1);
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud, #hud *{transition:none!important;animation:none!important} #tr .row{display:none}';
  document.head.append(style);
  view.onRumble = (p, big) => log.push({ t: clock, name: big ? 'bigboom' : 'boom1', gain: big ? 1 : 0.45, rate: 0.8, pan: 0, duck: big ? 1 : 0 });

  const ear = () => { const c = view.R.cam, e = c.matrixWorld.elements; return { x: c.position.x, y: c.position.y, z: c.position.z, rx: e[0], ry: e[1], rz: e[2] }; };
  const input = dt => { let i = pilot.fly(g, dt); if (api.script) i = api.script(g, i, clock) || i; return i; };

  const api = {
    view, hud, THREE, B, W, T, FEEL, shot, emptyInput, script: null, slots: null, each: null,
    get game() { return g; }, get clock() { return clock; },
    async setup({ stage = 0, phase = 0, seed = 7, skip = 0, warm = 1, hud: h = false, cam = null, prep = null, before = null, script = null, bots = true } = {}) {
      const si = B.sectorOf(stage), A = await sector(si);
      if (view.si !== si || !view.env) view.setSector(si, A);
      g = new Game({ seed, stage, phase }); g.god = true; g.noBots = !bots;
      pilot = new Autopilot(); cues = new Cues(); log = []; clock = 0; acc = 0; api.script = null; api.slots = null; api.each = null;
      Object.assign(view, { game: g, cine: null, fade: 0, trauma: 0, hurtV: 0, flashV: 0, kick: 0, time: 20, rand: rng32(seed), amb: [], ambT: 0, hidePlayer: false, cineDust: false, cineBlur: 0, intro: true, pw: 0.3, shieldHit: 0, pull: 0, fov: T.fovDeg, ptrail: null, vtrail: null });
      view.fx.rand = rng32(seed * 31);
      view.resetStage(g); hud.reset(); hud.clock = 0; hud.feeds = [];
      showHud = h; $('hud').hidden = !h; hud.clear();
      prep?.(g, api);
      const lead = Math.min(skip, warm);
      for (let i = 0; i < Math.round((skip - lead) * 60); i++) { g.update(1 / 60, pilot.fly(g, 1 / 60)); g.events.length = 0; }
      api.script = script; before?.(g, api);
      if (cam) view.cine = typeof cam === 'function' ? cam : shot(cam[0], cam[1]);
      view.snap = true; clock = -lead;
      api.skip(lead);
      log = []; clock = 0;
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c[0], c[1]); view.snap = true; },
    // Place the player's ship.
    place(x, y, z, tx, ty, tz, speed = T.cruiseSpeedMps) {
      const p = g.p, f = new THREE.Vector3(tx - x, ty - y, tz - z).normalize(), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
      Object.assign(p.pos, { x, y, z }); Object.assign(p.f, { x: f.x, y: f.y, z: f.z }); Object.assign(p.r, { x: r.x, y: r.y, z: r.z }); Object.assign(p.u, { x: u.x, y: u.y, z: u.z });
      Object.assign(p.vel, { x: f.x * speed, y: f.y * speed, z: f.z * speed }); p.speed = speed; p.foil = 1; p.bank = p.yr = p.pr = 0; p.protect = 0;
      g.mates.clear(); view.snap = true;
    },
    foe(kind, x, y, z, tx, ty, tz, o = {}) { const e = B.spawn(g.b, B.KIND[kind], x, y, z, tx, ty, tz); if (e) Object.assign(e, o); return e; },
    fight(quiet = true) { g.b.st = B.ST.FIGHT; g.b.stT = 0; if (quiet) { g.b.spawnT = 1e9; g.b.goal = 999; } g.p.protect = 0; g.missileT = 1e9; },
    // Keep wingmen in formation around the player.
    formation(slots) { api.slots = slots; },
    hold(e, x, y, z) { Object.assign(e, { mode: B.AI.EXTEND, mt: 1e9, wx: x, wy: y, wz: z, tgt: 0 }); return e; },
    // Advance without drawing.
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed; acc += sdt;
      const h = Math.min(1 / 60, sdt);
      while (acc >= h - 1e-9 && h > 0) {
        g.update(h, input(h)); acc -= h; api.each?.(g, h, clock);
        if (api.slots) [...g.mates.values()].forEach((m, i) => {
          const s = api.slots[i]; if (!s) return; const p = g.p, w = Math.sin(g.time * 1.3 + i * 2) * 1.2;
          m.x = p.pos.x + p.r.x * s[0] + p.u.x * (s[1] + w) + p.f.x * s[2]; m.y = p.pos.y + p.r.y * s[0] + p.u.y * (s[1] + w) + p.f.y * s[2]; m.z = p.pos.z + p.r.z * s[0] + p.u.z * (s[1] + w) + p.f.z * s[2];
          m.dx = p.f.x; m.dy = p.f.y; m.dz = p.f.z; m.bank = p.bank; m.sp = p.speed; m.boost = p.boosting; m.cd = 9; m.burst = 0;
        });
      }
      const ev = g.events.splice(0);
      for (const e of ev) { view.handle(g, e); if (showHud) hud.handle(g, e); }
      for (const c of cues.frame(g, ev, dt, ear())) log.push({ t: clock, ...c });
      view.render(g, sdt);
      if (showHud) {
        hud.update(g, dt, null);
        for (const f of hud.feeds || []) { f.d.style.animation = 'none'; const a = 2.7 - f.t; f.d.style.opacity = Math.min(1, a * 6, f.t * 1.5); }
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // 16-bit PCM of one effect, base64, for offline mixing.
    sfx(name) { const a = SFX[name](), o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { rate: SR, pcm: btoa(s) }; },
    state: () => ({ t: g.time, stage: g.n, st: g.view.st, ph: g.view.ph, score: g.score, foes: g.view.e.length, pos: { ...g.p.pos } }),
  };
  window.__TRAILER__ = api;
}
