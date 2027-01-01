// ?trailer=1: deterministic, manually stepped capture of real gameplay.
// Nothing here runs in normal play. No network, no storage, no wall clock.
import * as THREE from 'three';
import { Game } from './game.js';
import { Pilot, Autoplay } from './pilot.js';
import { noInput } from './skater.js';
import { makeVehicle } from './traffic.js';
import { makePerson } from './people.js';
import { nodeAt } from './roads.js';
import { MISSIONS, PHOTOS } from './missions.js';
import { HERO } from './city.js';
import { heroCam } from './cinema.js';
import { cueFor } from './cues.js';
import * as L from './rules.js';
import { rng, clamp, wrap } from './util.js';

// Drives a skater through a list of points and performs scripted moves.
// script: { path:[[x,z]...], speed, boost, moves:[{at, do, hold, dir}] } where `at` is seconds or a function.
export class Script extends Pilot {
  constructor(sk, r, o) {
    super(sk, r, { tricks: o.tricks || 0 });
    this.o = o; this.t = 0; this.i = 0; this.moves = (o.moves || []).map(m => ({ ...m })); this.coast = true;
    this.airKind = o.airKind; this.spinDir = o.spin || 0;
  }
  update(dt) {
    const s = this.s, o = this.o, P = o.path || [];
    this.t += dt;
    while (this.i < P.length - 1 && Math.hypot(P[this.i][0] - s.x, P[this.i][1] - s.z) < (o.reach || 4)) this.i++;
    if (P.length) { this.goal = { x: P[this.i][0], z: P[this.i][1] }; this.direct = true; this.arrive = 0.01; } else this.goal = null;
    let extra = null;
    for (const m of this.moves) {
      if (m.done) continue;
      if (typeof m.at === 'function' ? m.at(s, this.t) : this.t >= m.at) { m.done = true; extra = m; break; }
    }
    if (extra) {
      if (extra.do === 'call') extra.fn(s);
      else if (s.mode === 'ride') this.want = extra.do;
    }
    this.forceBoost = !!o.boost; if (o.boost) s.fizz = 100;
    this.stuck = 0; this.unstick = 0;
    if (s.mode === 'ride') this.nextTrick = 9; // ground tricks only when scripted
    const I = super.update(dt);
    if (extra && s.mode !== 'ride') {
      if (extra.do === 'flip') I.flipP = true;
      if (extra.do === 'grab') { I.grabP = true; I.grab = true; this.grabHold = extra.hold || 0.6; }
      if (extra.do === 'jump') { I.jumpP = I.jump = true; this.hold = 0.3; }
    }
    if (extra && extra.hold && extra.do === 'grab') this.grabHold = extra.hold;
    if (o.speed && s.mode === 'ride' && s.speed < o.speed) s.addSpeed(Math.min(o.speed - s.speed, 12 * dt));
    if (o.steer !== undefined) I.x = typeof o.steer === 'function' ? o.steer(this.t, s) : o.steer;
    if (o.throttle !== undefined && s.mode === 'ride') I.y = o.throttle;
    return I;
  }
}

export function startTrailer({ view, hud, cine, audio, app }) {
  const css = document.createElement('style');
  css.textContent = `#topbtns,#keys,#skip,#touch,#hint,#caption{display:none!important} #tr{top:var(--st)} body.nohud #hud,body.nohud #tags{display:none!important}
  #tcard{position:fixed;inset:0;z-index:30;pointer-events:none;display:flex;align-items:flex-end;padding:0 0 9vh 6vw}
  #tcard b{font:400 9vh/1 var(--head);text-transform:uppercase;color:#fff;text-shadow:.05em .05em 0 var(--red),.1em .1em 0 #000;transform:skewX(-8deg);display:block}
  #tcard span{display:inline-block;margin-top:1.2vh;background:var(--y);color:var(--ink);font:700 3.4vh var(--body);padding:.2em .7em;text-transform:uppercase;letter-spacing:.08em}`;
  document.head.append(css);
  const card = document.createElement('div'); card.id = 'tcard'; document.body.append(card);
  view.instant = true; view.liveFx = true;
  Math.random = rng(97);

  let game = null, time = 0, shotT = 0, cues = [], camFn = null, rate = 1, onFrame = null;
  const api = {
    view, hud, cine, THREE, L, HERO, MISSIONS, PHOTOS, Pilot, Autoplay, Script, makeVehicle, makePerson, nodeAt, heroCam, clamp, wrap,
    get game() { return game; }, get t() { return shotT; }, get time() { return time; }, cues,
    // Fresh world for a shot.
    setup(o = {}) {
      cine.stop(true); Math.random = rng(o.seed || 97);
      game = new Game({ seed: o.seed || 11, mode: o.mode || 'free', events: false, bots: 0, traffic: o.traffic ?? 16, crowd: o.crowd ?? 18, start: o.start, save: { cash: o.cash ?? 640, done: o.done ?? 6, look: o.look || 0, looks: 255, deck: o.deck || 0, decks: 255, photos: 63, ...(o.save || {}) }, assist: { noBail: true } });
      game.god = o.god ?? true;
      view.bind(game); hud.reset(game); hud.heroName = 'Dazza';
      view.override = null; view.heroState = null; view.camHint = null; view.shadowAt = null; view.keyLight = null; view.extraCars = null; view.extraHeli = null;
      view.liveFx = true; view.hero.first = true; view.hideMarks = !o.marks; view.hideCrowd = view.hideTraffic = view.hideHero = view.forceGreen = false;
      Object.assign(view.R.fx, { dof: 0, tape: 0, fade: 0, desat: 0, speed: 0, vig: 0.35, ca: 0 });
      view.flash = view.hurtK = view.desat = 0; view.time = 10;
      view.setMood(o.mood || 'overcast', true);
      api.showHud(!!o.hud); api.caption(''); camFn = null; rate = 1; onFrame = null; shotT = 0;
      if (o.drive) api.drive(o.drive);
      return game;
    },
    drive(o, sk = game.player) {
      const sc = new Script(sk, game.r, o);
      if (o.v0) { sk.vx = Math.sin(sk.yaw) * o.v0; sk.vz = Math.cos(sk.yaw) * o.v0; }
      if (sk === game.player) game.pilot = sc;
      return sc;
    },
    bot(look, x, z, yaw, o = {}) {
      const n = game.bots.length; game.setBots(n + 1); const b = game.bots[n];
      b.look = look; b.id = 200 + n; b.deck = o.deck ?? (look + 2) % 8; b.name = o.name || b.name; b.script = true; b.sk.god = true;
      b.sk.reset(x, z, yaw); b.pilot = api.drive(o, b.sk); return b;
    },
    car(kind, from, to, t, o = {}) { const a = nodeAt(...from), b = nodeAt(...to); return game.traffic.spawnOn(a.edges.find(e => e.b === b), t, kind, { keep: true, ignoreSignals: true, noYield: true, ...o }); },
    showHud(on) { document.getElementById('hud').hidden = !on; document.body.classList.toggle('nohud', !on); },
    caption(big, small = '', k = 1) { card.innerHTML = big ? `<div style="opacity:${clamp(k * 3, 0, 1)};transform:translateX(${(1 - Math.min(1, k * 4)) * -80}px)"><b>${big}</b>${small ? `<span>${small}</span>` : ''}</div>` : ''; },
    camera(fn) { camFn = fn; view.override = fn ? (C, dt) => fn(C, shotT, game.player, dt) : null; if (!fn) view.cam.reset(game.player); },
    look(C, p, l, fov = 50, roll = 0) { C.position.set(p[0], p[1], p[2]); C.up.set(0, 1, 0); C.lookAt(l[0], l[1], l[2]); if (roll) C.rotateZ(roll); if (C.fov !== fov) { C.fov = fov; C.updateProjectionMatrix(); } },
    // camera placed relative to the skater: dist, angle (0 = in front), height
    orbit(C, p, ang, dist, h, lookH = 1, fov = 50, base = p.yaw) { const a = base + ang; api.look(C, [p.x + Math.sin(a) * dist, p.y + h, p.z + Math.cos(a) * dist], [p.x, p.y + lookH, p.z], fov); },
    dof(focus, amt, range = 2, fall = 25) { Object.assign(view.R.fx, { focus, dof: amt, focusRange: range, focusFall: fall }); },
    speed(r) { rate = r; },
    each(fn) { onFrame = fn; },
    // Advance without drawing.
    warm(sec) { const r = view.R.render; view.R.render = () => {}; const n = Math.round(sec * 30); for (let i = 0; i < n; i++) api.step(1 / 30, true); view.R.render = r; shotT = 0; },
    step(dt = 1 / 60, quiet = false) {
      const k = typeof rate === 'function' ? rate(shotT) : rate, sdt = dt * k;
      shotT += dt; if (!quiet) time += dt;
      if (onFrame) onFrame(shotT, dt);
      if (cine.active) {
        const c = cine.update(sdt); if (cine.cur) hud.tickCine(cine.cur.t);
        for (const a of audio.log.splice(0)) if (!quiet) cues.push({ t: time, ...a });
        view.frame(c, dt); return;
      }
      game.update(sdt, noInput());
      for (const e of game.events.splice(0)) {
        view.handle(e); hud.event(e, game);
        const c = e.type === 'botfx' ? null : cueFor(e);
        if (c && !quiet) cues.push({ t: time, n: c[0], g: c[1], r: c[2] });
      }
      for (const a of audio.log.splice(0)) if (!quiet) cues.push({ t: time, ...a });
      if (camFn && !api.freeShadow) view.shadowAt = new THREE.Vector3(game.player.x, game.player.y, game.player.z);
      view.frame(sdt, dt);
      if (!document.getElementById('hud').hidden) hud.update(game, dt, view, api.net || null);
    },
    // CSS animations follow the capture clock too.
    syncCss(ms) { for (const a of document.getAnimations()) { if (a.__t0 === undefined) { a.__t0 = ms; a.pause(); } a.currentTime = ms - a.__t0; } },
    state() { const p = game.player; return { x: p.x, y: p.y, z: p.z, mode: p.mode, speed: p.speed, score: p.score, heat: game.heat.stars }; },
  };
  // CSS-driven toasts are removed on the capture clock.
  hud.toast = t => { const d = document.createElement('div'); d.textContent = t; hud.el.toasts.append(d); };
  app.trailer = api; window.__trailer = api;
  api.setup();
  api.ready = true;
}
