// Draws a Game: owns every moving mesh and turns simulation events into effects.
import * as THREE from 'three';
import { Renderer } from './gfx/render.js';
import { U } from './gfx/mat.js';
import { buildCityView } from './gfx/cityView.js';
import { makeCar, mergeParked } from './gfx/cars.js';
import { SkaterView } from './gfx/skaterView.js';
import { PersonView } from './gfx/personView.js';
import { LOOKS, NPC, pedLook } from './gfx/looks.js';
import { MOODS, applyMood, mixMood } from './gfx/moods.js';
import { FX, makeBeacon, makeGate, makeBeam } from './gfx/fx.js';
import { makeSmash, makeTape, canGeometry, makeArrow, makeHeli, propMaterial } from './gfx/props.js';
import { ChaseCam } from './camera.js';
import { getCity } from './city.js';
import { nodeAt, signalAt } from './roads.js';
import { CAST, PHOTOS } from './missions.js';
import { TRICKS } from './tricks.js';
import * as L from './rules.js';
import { T } from './tuning.js';
import { clamp, damp, sat } from './util.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), DOWN = new THREE.Vector3(0, -1, 0);
export const castLook = who => { const c = CAST[who]; return typeof c.look === 'number' ? LOOKS[c.look] : NPC[c.look]; };
export const castProp = who => who === 'trish' ? 'mic' : who === 'bazza' ? 'camera' : null;

// Simulation skater -> animation state.
export function animState(s, o = {}) {
  o.x = s.x; o.y = s.y; o.z = s.z; o.yaw = s.yaw; o.speed = s.speed; o.mode = s.mode; o.slope = s.slope;
  o.steer = -s.steer; o.spin = s.spinVis; o.pushing = s.pushing; o.pushPh = s.pushPh; o.brake = s.brake; o.slideDir = s.slideDir;
  o.boost = s.boosting; o.airT = s.airT; o.popped = s.popped; o.flip = s.flip; o.flipU = s.flip ? s.flipT / s.flipDur : 0; o.grab = s.grab;
  o.grindKind = s.grindKind; o.manual = s.manual; o.balance = s.mode === 'grind' || s.manual ? s.bal * 0.6 : 0; o.wobble = s.wobble;
  if (s.mode === 'bail') { o.bailT = s.bailT; o.bailDur = s.bailDur; } else if (o.bailDur) o.bailT = o.bailDur;
  o.hero = s.poseT > 0 ? 1 : 0;
  return o;
}

export class View {
  constructor(canvas, quality) {
    this.R = new Renderer(canvas, quality);
    this.q = this.R.q; this.low = this.q.density < 0.7;
    this.city = getCity(); this.world = this.city.world;
    this.cv = buildCityView(this.R, this.city);
    this.scene = this.R.scene; this.cam3 = this.R.camera;
    this.parked = mergeParked(this.city.parked); this.scene.add(this.parked);
    this.fx = new FX(this.scene, this.q.density);
    this.cam = new ChaseCam(this.world);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.cars = new Map(); this.carPool = {}; this.peds = new Map(); this.pedPool = []; this.cops = new Map(); this.copPool = { cop: [], ranger: [] };
    this.skaters = new Map(); this.actors = [];
    this.pedLooks = Array.from({ length: this.low ? 8 : 14 }, (_, i) => pedLook(i + 3));
    this.time = 0; this.mood = MOODS.overcast; this.moodName = 'overcast'; this.moodT = 1;
    applyMood(this.R, this.mood);
    this.settings = { shake: 1, flash: 1, motion: 1 };
    this.flash = 0; this.hurtK = 0; this.desat = 0; this.landed = 0;
    this.buildProps();
    this.chunks = [...this.cv.group.children, ...this.parked.children].filter(m => m.isMesh && m.geometry.boundingSphere && m.userData.kind !== 'far' && m.geometry.boundingSphere.radius < 400);
    this.override = null; // cinematic camera
    this.st = {};
  }

  buildProps() {
    const mk = (gold, n) => { const m = new THREE.InstancedMesh(canGeometry(gold), propMaterial(), n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return m; };
    this.canMesh = mk(false, 64); this.goldMesh = mk(true, 24);
    this.smash = this.city.smash.map(s => { const m = makeSmash(s.kind); m.position.set(s.x, s.y, s.z); m.rotation.y = s.rot; this.scene.add(m); return m; });
    this.tapes = this.city.tapes.map(t => { const m = makeTape(); m.position.set(t.x, t.y, t.z); m.visible = false; this.scene.add(m); return m; });
    this.beacon = makeBeacon('#ffc21a'); this.beacon2 = makeBeacon('#39d0ff'); this.zone = makeBeacon('#ff4fa0');
    this.gates = [makeGate('#39d0ff'), makeGate('#39d0ff')];
    this.arrow = makeArrow('#ffc21a');
    for (const m of [this.beacon, this.beacon2, this.zone, ...this.gates, this.arrow]) { m.visible = false; this.scene.add(m); }
    this.heli = makeHeli(); this.heli.root.visible = false; this.beam = makeBeam(); this.beam.visible = false; this.scene.add(this.heli.root, this.beam);
    this.giver = null;
  }

  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.W = w; this.H = h; }
  setMood(name, now = false) {
    if (!MOODS[name] || (name === this.moodName && !now)) return;
    this.moodFrom = this.mood; this.moodTo = MOODS[name]; this.moodName = name; this.moodT = now ? 1 : 0;
    if (now) { this.mood = this.moodTo; applyMood(this.R, this.mood); }
  }

  // ---------- binding ----------
  bind(game) {
    this.unbind();
    this.game = game;
    this.setLook(game.save.look, game.save.deck);
    this.cam.reset(game.player);
    this.fx.clear();
  }
  setLook(look, deck) {
    if (this.hero && this.heroLook === look) { if (this.heroDeck !== deck) { this.hero.setDeck(deck); this.heroDeck = deck; } return; }
    if (this.hero) this.hero.dispose();
    this.hero = new SkaterView(LOOKS[look], deck, this.R.qname !== 'min'); this.heroLook = look; this.heroDeck = deck;
    this.scene.add(this.hero.root);
  }
  unbind() {
    for (const c of this.cars.values()) this.freeCar(c);
    for (const p of this.peds.values()) { p.root.visible = false; this.pedPool.push(p); }
    for (const p of this.cops.values()) { p.root.visible = false; this.copPool[p.kind].push(p); }
    for (const s of this.skaters.values()) s.v.dispose();
    this.cars.clear(); this.peds.clear(); this.cops.clear(); this.skaters.clear();
    this.clearActors(); this.setGiver(null);
    this.game = null;
  }
  freeCar(c) { c.root.visible = false; (this.carPool[c.key] ||= []).push(c); }
  getCar(car) {
    const key = car.kind + (car.col % 5);
    let c = this.carPool[key]?.pop();
    if (!c) { c = makeCar(car.kind, car.col % 5 * 2 + (car.col % 2)); c.key = key; this.dyn.add(c.root); }
    c.root.visible = true; return c;
  }
  getPed(p) {
    let v = this.pedPool.pop();
    if (!v) { if ((this.pedMade || 0) > 40) return null; this.pedMade = (this.pedMade || 0) + 1; v = new PersonView(this.pedLooks[this.pedMade % this.pedLooks.length], false); v.body.mesh.castShadow = !this.low; this.dyn.add(v.root); }
    v.root.visible = true; v.first = true; return v;
  }
  addActor(who, x, z, yaw = 0, o = {}) {
    const look = o.lookObj || castLook(who);
    const v = new PersonView(look, !this.low && o.hi !== false, o.prop ?? castProp(who));
    const a = { v, who, x, z, y: o.y ?? this.world.height(x, z), yaw, speed: 0, state: o.state || 'idle', t: 0, talk: false, look: null, ...o };
    this.dyn.add(v.root); v.update(a, 0.016); this.actors.push(a); return a;
  }
  clearActors() { for (const a of this.actors) a.v.dispose(); this.actors = []; }
  setGiver(m) {
    if (this.giver && this.giver.m === m) return;
    if (this.giver) { this.giver.v.dispose(); this.giver = null; }
    if (!m) return;
    const v = new PersonView(castLook(m.giver), false, castProp(m.giver));
    // stand just off the marker
    const x = m.at.x + 1.6, z = m.at.z + 1.2, ok = !this.world.blocked(x, this.world.height(m.at.x, m.at.z) + 1, z, 0.4);
    const gx = ok ? x : m.at.x, gz = ok ? z : m.at.z;
    this.giver = { m, v, x: gx, z: gz, y: this.world.height(gx, gz), yaw: 0, speed: 0, state: 'idle', t: 0 };
    this.dyn.add(v.root);
  }

  // ---------- events ----------
  handle(e) {
    const g = this.game, p = g.player, fx = this.fx;
    switch (e.type) {
      case 'warp': this.cam.reset(p); this.hero.first = true; break;
      case 'ollie': fx.dust(e.x, e.y, e.z, 3, p.vx, p.vz, 0.2); break;
      case 'land': {
        const k = sat(e.impact / 14); this.landed = 0.3 + k;
        fx.dust(e.x, e.y, e.z, 4 + k * 10, p.vx, p.vz, 0.25 + k * 0.3);
        if (k > 0.5) this.cam.shake(k * 0.35);
        break;
      }
      case 'grind': fx.sparks(e.x, e.y, e.z, p.vx, p.vz, 10); break;
      case 'launch': this.cam.kick = 5; break;
      case 'boost': this.cam.kick = 7; fx.burst(e.x, e.y + 0.5, e.z, [3, 1, 0.5], 12, 3); break;
      case 'bonk': this.cam.shake(0.15 + e.power * 0.3); break;
      case 'bail': this.cam.shake(0.5); fx.dust(e.x, e.y, e.z, 12, p.vx, p.vz, 0.45); break;
      case 'crash': this.cam.shake(0.7); fx.debris(e.x, e.y + 0.8, e.z, p.vx, p.vz, [[0.8, 0.8, 0.8], [0.9, 0.2, 0.1]], 8); break;
      case 'hurt': this.hurtK = Math.min(0.8, 0.3 + e.n / 30); break;
      case 'pickup': fx.burst(e.x, e.y, e.z, e.gold ? [4, 2.6, 0.4] : [3.5, 0.6, 0.5], 10, 3); break;
      case 'tape': case 'grabbed': fx.burst(p.x, p.y + 1, p.z, [4, 2.8, 0.6], 30, 6); this.doFlash(0.25); break;
      case 'gate': case 'drop': case 'stepDone': fx.burst(p.x, p.y + 1, p.z, e.type === 'gate' ? [0.5, 2.5, 4] : [4, 2.6, 0.5], 18, 5); break;
      case 'smash': {
        const cols = e.kind === 'sign' ? [[1, 1, 1], [0.8, 0.05, 0.1]] : e.kind === 'cone' ? [[1, 0.35, 0.05], [1, 1, 1]] : [[0.2, 0.4, 0.25], [0.8, 0.8, 0.7], [0.5, 0.4, 0.3]];
        fx.debris(e.x, e.y, e.z, p.vx, p.vz, cols, 14); fx.dust(e.x, e.y - 0.8, e.z, 5); this.cam.shake(0.2); break;
      }
      case 'thud': case 'tackled': fx.dust(e.x, e.y, e.z, 8); this.cam.shake(0.3); break;
      case 'gap': this.cam.kick = 6; fx.burst(p.x, p.y + 1, p.z, [0.6, 3, 1.6], 24, 6); break;
      case 'bank': if (e.value >= 2000) fx.burst(p.x, p.y + 1.2, p.z, [3, 2, 0.6], 16, 4); break;
      case 'passed': fx.confetti(p.x, p.y + 1, p.z, 90); break;
      case 'photo': this.doFlash(0.9); break;
      case 'equip': this.setLook(g.save.look, g.save.deck); break;
      case 'botfx': if (e.e.type === 'grind') fx.sparks(e.e.x, e.e.y, e.e.z, 0, 0, 5); else if (e.e.type === 'land' && e.e.impact > 7) fx.dust(e.e.x, e.e.y, e.e.z, 3); break;
    }
  }
  doFlash(a) { this.flash = Math.max(this.flash, a * this.settings.flash); }

  // ---------- frame ----------
  frame(dt, realDt = dt) {
    const g = this.game; if (!g) return;
    this.time += dt; U.uTime.value = this.time;
    if (this.moodT < 1) { this.moodT = Math.min(1, this.moodT + realDt / 4); this.mood = mixMood(this.moodFrom, this.moodTo, this.moodT); applyMood(this.R, this.mood); }
    const p = g.player, night = this.mood.night;

    // camera
    const C = this.cam3;
    this.cam.shakeK = this.settings.shake; this.cam.motionK = this.settings.motion;
    if (this.override) this.override(C, dt);
    else {
      const o = {};
      if (g.out) { o.swing = g.out.t * 0.35; o.far = 1.5; o.high = 0.8; }
      else if (g.heat.stars >= 2) o.far = 0.5;
      if (this.camHint) Object.assign(o, this.camHint);
      this.cam.update(p, dt, o);
      const c = this.cam;
      C.position.set(c.pos.x + c.sx * T.shakeMaxM, c.pos.y + c.sy * T.shakeMaxM, c.pos.z);
      C.up.set(0, 1, 0); C.lookAt(c.look.x, c.look.y, c.look.z);
      C.rotateZ(c.roll + c.sx * T.shakeMaxDeg * 0.0175);
      // keep a usable horizontal view in portrait
      let fov = c.fov; if (C.aspect < 1) fov = Math.min(95, fov + (1 - C.aspect) * 45);
      if (Math.abs(C.fov - fov) > 0.01) { C.fov = fov; C.updateProjectionMatrix(); }
    }
    C.updateMatrixWorld();
    C.getWorldDirection(_v);
    g.view.x = C.position.x; g.view.z = C.position.z; g.view.yaw = Math.atan2(_v.x, _v.z);
    const cx = C.position.x, cz = C.position.z, vfx = Math.sin(g.view.yaw), vfz = Math.cos(g.view.yaw);
    const vis = (x, z, r, far) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); return d < far && (d < r + 4 || (dx * vfx + dz * vfz) / d > 0.35 - r / d); };
    this.vis = vis;

    // hero
    const st = this.heroState || animState(p, this.st);
    if (!this.heroState) { st.landed = this.landed; st.cheer = g.cheerT > 0 && p.mode === 'ride'; st.lookAt = null; }
    this.landed = 0;
    this.hero.root.visible = !this.hideHero;
    if (!this.hideHero) {
      this.hero.update(st, Math.max(dt, 1e-4));
      this.blob(st.x, st.y, st.z, 0.55);
      const fl = this.hero.body.mat.uniforms.uFlash; fl.value = p.mercy > 0 && !g.out ? 0.12 * (0.5 + 0.5 * Math.sin(this.time * 18)) * this.settings.flash : 0;
    }
    if (!this.override || this.liveFx) this.emitters(p, dt);

    this.drawSkaters(dt, vis);
    this.drawCars(dt, vis, night);
    this.drawPeople(dt, vis);
    this.drawProps(dt, vis, night);
    this.drawWorldLights(night, cx, cz);

    const light = clamp(0.35 + (1 - night) * 0.75, 0.3, 1.1);
    this.fx.update(dt, C.position, light);
    this.fx.flush();

    // distance culling on low tiers
    this.cullT = (this.cullT || 0) - realDt;
    if (this.cullT <= 0 || this.instant) {
      this.cullT = 0.3;
      const leaf = this.q.far < 600 ? this.q.far * 0.6 : 230;
      for (const m of this.chunks) { const s = m.geometry.boundingSphere, d = Math.hypot(s.center.x - cx, s.center.z - cz) - s.radius; m.visible = d < (m.userData.kind === 'f' ? leaf : this.q.far); }
    }

    _v.set(cx + vfx * 22, p.y, cz + vfz * 22);
    if (this.shadowAt) _v.copy(this.shadowAt);
    this.R.followShadow(_v);

    const f = this.R.fx;
    this.flash = damp(this.flash, 0, 7, realDt); this.hurtK = damp(this.hurtK, 0, 3, realDt);
    this.desat = damp(this.desat, g.out ? 0.75 : 0, 4, realDt);
    f.flash = this.flash; f.hurt = (this.hurtK + (g.health < 30 && !g.out ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0)) * Math.max(0.3, this.settings.flash);
    if (!this.override) { f.desat = this.desat; f.speed = damp(f.speed, (p.boosting ? 0.8 : sat((p.speed - 14) / 10) * 0.6) * this.settings.motion, 5, realDt); }
    this.R.render(this.time);
  }
  blob(x, y, z, r) {
    const gy = this.world.height(x, z, y + 0.3), h = y - gy;
    if (h > 8) return;
    const a = (this.q.shadow ? 0.3 : 0.45) * (1 - h / 8);
    this.fx.shade.add(x, gy + 0.03, z, r * (1 + h * 0.1), r * (1 + h * 0.1), 0, 0, 0, 0, a);
  }
  emitters(p, dt) {
    if (dt <= 0) return;
    this.emT = (this.emT || 0) + dt;
    while (this.emT > 1 / 40) {
      this.emT -= 1 / 40;
      if (p.mode === 'grind') { if (p.rail && p.rail.kind === 'rail') this.fx.sparks(p.x, p.y + 0.03, p.z, -p.vx * 0.3, -p.vz * 0.3, 2); else if (Math.random() < 0.4) this.fx.dust(p.x, p.y, p.z, 1, 0, 0, 0.15); }
      if (p.boosting) this.fx.fizz(p.x, p.y + 0.2, p.z, p.vx, p.vz);
      if (p.sliding || (p.brake && p.speed > 5)) { this.fx.dust(p.x, p.y, p.z, 1, p.vx, p.vz, 0.3); if (Math.random() < 0.5) this.fx.mark(p.x, p.y, p.z, Math.atan2(p.vx, p.vz)); }
      if (p.mode === 'ride' && p.speed > 4 && (p.surf === 'sand' || p.surf === 'grass') && Math.random() < 0.4) this.fx.dust(p.x, p.y, p.z, 1, 0, 0, 0.25, p.surf === 'sand' ? [0.8, 0.7, 0.5] : [0.35, 0.45, 0.2]);
      if (p.mode === 'bail' && p.speed > 2) this.fx.dust(p.x, p.y, p.z, 1, 0, 0, 0.35);
      for (const f of this.cv.K.fountains) if (Math.abs(f.x - p.x) < 50 && Math.abs(f.z - p.z) < 50) this.fx.spray(f.x, f.y + 4.4, f.z);
    }
  }

  drawSkaters(dt, vis) {
    const g = this.game, seen = new Set();
    const one = (id, look, deck, src, fill) => {
      seen.add(id);
      let s = this.skaters.get(id);
      if (s && (s.look !== look || s.deck !== deck)) { s.v.dispose(); s = null; }
      const show = !this.hideCrowd && vis(src.x, src.z, 2, this.low ? 70 : 120);
      if (!s) { if (!show) return; s = { v: new SkaterView(LOOKS[look] || LOOKS[1], deck, false), look, deck, st: {}, acc: 0 }; this.skaters.set(id, s); this.dyn.add(s.v.root); }
      s.v.root.visible = show; if (!show) { s.v.first = true; return; }
      fill(s.st);
      s.acc += dt;
      const far = Math.hypot(src.x - this.cam3.position.x, src.z - this.cam3.position.z) > 35;
      if (!far || s.acc > 0.06 || s.v.first) { s.v.update(s.st, Math.max(s.acc, 1e-4)); s.acc = 0; }
      else s.v.root.position.set(src.x, src.y, src.z);
      this.blob(src.x, src.y, src.z, 0.5);
      if (s.st.mode === 'grind' && Math.random() < 0.3) this.fx.sparks(src.x, src.y, src.z, 0, 0, 1);
    };
    for (const b of g.bots) one('b' + b.id, b.look, b.deck, b.sk, st => { animState(b.sk, st); st.cheer = !!b.cheer; });
    for (const q of g.peers) one('p' + q.id, q.look, q.deck, q, st => {
      const tr = TRICKS[q.trick - 1], F = L.FLAG;
      Object.assign(st, { x: q.x, y: q.y, z: q.z, yaw: q.yaw, speed: q.speed, mode: q.mode, steer: 0, slope: 0, pushing: !!(q.flags & F.push), boost: !!(q.flags & F.boost), manual: q.flags & F.manual ? 1 : 0, brake: !!(q.flags & F.brake), hero: q.flags & F.pose ? 1 : 0, cheer: !!(q.flags & F.cheer) });
      st.pushPh = (st.pushPh || 0) + dt / T.pushPeriodSec;
      if (st.pm !== q.mode) { st.pm = q.mode; st.airT = 0; st.bailT = 0; }
      st.airT += dt; st.bailT = Math.min(1, st.bailT + dt); st.bailDur = q.mode === 'bail' ? 9 : 1; if (q.mode !== 'bail') st.bailT = 1;
      st.popped = true;
      if (tr !== st.tr) { st.tr = tr; st.ft = 0; }
      st.ft = (st.ft || 0) + dt;
      st.flip = tr && tr.kind === 'flip' && st.ft < 0.5 ? tr.id : null; st.flipU = st.ft / 0.5;
      st.grab = tr && tr.kind === 'grab' ? tr.id : null; st.grindKind = tr && tr.kind === 'grind' ? tr.id : 'fifty';
    });
    for (const [id, s] of this.skaters) if (!seen.has(id)) { s.v.dispose(); this.skaters.delete(id); }
  }

  drawCars(dt, vis, night) {
    const g = this.game, live = new Set();
    this.sirens = [];
    const list = this.extraCars ? g.traffic.cars.concat(this.extraCars) : g.traffic.cars;
    for (const c of list) {
      live.add(c);
      let v = this.cars.get(c);
      const show = (!this.hideTraffic || c.extra) && vis(c.x, c.z, 6, this.low ? 130 : 240);
      if (!v) { if (!show) continue; v = this.getCar(c); this.cars.set(c, v); }
      v.root.visible = show; if (!show) continue;
      v.root.position.set(c.x, c.y, c.z); v.root.rotation.set(-(c.slope || 0), c.yaw, 0, 'YXZ');
      v.body.rotation.z = damp(v.body.rotation.z, (c.steerVis || 0) * 0.04 * sat(c.speed / 10), 5, dt);
      v.body.rotation.x = damp(v.body.rotation.x, c.braking ? 0.02 : 0, 5, dt);
      this.fx.shade.add(c.x, c.y + 0.04, c.z, c.hw * 1.35, c.hl * 1.2, c.yaw, 0, 0, 0, 0.5);
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      if (v.lamps.length) {
        const on = c.siren, ph = Math.floor(this.time * (this.settings.flash < 0.5 ? 2 : 5)) % 2;
        v.lamps.forEach((l, i) => {
          const lit = on && ph === i, col = l.userData.col;
          l.material.color.copy(col).multiplyScalar(lit ? 6 : 0.5);
          if (lit) {
            const o = i ? -0.32 : 0.32;
            this.fx.glow.quad(c.x + fz * o, c.y + c.h + 0.2, c.z - fx * o, 1.1, col.r * 2, col.g * 2, col.b * 2, 0.8 * Math.max(0.35, this.settings.flash), 1);
            this.sirens.push({ x: c.x, y: c.y + 2, z: c.z, col });
            if (night > 0.2) this.fx.pool.add(c.x, c.y + 0.06, c.z, 7, 7, 0, col.r, col.g, col.b, 0.5 * night);
          }
        });
      }
      if (night > 0.25 && c.ai !== 'parked') {
        for (const s of [-0.6, 0.6]) {
          this.fx.glow.quad(c.x + fx * (c.hl + 0.1) + fz * s, c.y + 0.7, c.z + fz * (c.hl + 0.1) - fx * s, 0.5, 2, 1.8, 1.4, night * 0.8, 1);
          this.fx.glow.quad(c.x - fx * (c.hl + 0.1) + fz * s, c.y + 0.8, c.z - fz * (c.hl + 0.1) - fx * s, c.braking ? 0.6 : 0.4, 3, 0.2, 0.1, night, 1);
        }
        this.fx.pool.add(c.x + fx * (c.hl + 5), c.y + 0.06, c.z + fz * (c.hl + 5), 2.6, 6, c.yaw, 1, 0.9, 0.7, 0.35 * night);
      }
    }
    for (const [c, v] of this.cars) if (!live.has(c)) { this.freeCar(v); this.cars.delete(c); }
    for (const c of this.city.parked) if (Math.abs(c.x - this.cam3.position.x) < 60 && Math.abs(c.z - this.cam3.position.z) < 60) this.fx.shade.add(c.x, c.y + 0.04, c.z, c.solid.hx * 1.4, c.solid.hz * 1.25, c.yaw, 0, 0, 0, 0.45);
  }

  drawPeople(dt, vis) {
    const g = this.game, far = this.low ? 45 : 80, cp = this.cam3.position;
    const step = (v, st) => {
      v.acc += dt;
      const d = Math.hypot(st.x - cp.x, st.z - cp.z);
      if (d < 25 || v.acc > (d < 50 ? 0.05 : 0.1) || v.first) { v.update(st, Math.max(v.acc, 1e-4)); v.acc = 0; }
      this.blob(st.x, st.y, st.z, 0.4);
    };
    const live = new Set();
    let budget = 2;
    if (!this.hideCrowd) for (const p of g.crowd.peds) {
      if (!vis(p.x, p.z, 1.5, far)) continue;
      let v = this.peds.get(p);
      if (!v) { if (!this.pedPool.length && budget-- <= 0 && !this.instant) continue; v = this.getPed(p); if (!v) continue; this.peds.set(p, v); }
      live.add(p);
      if (p.state === 'walk' || p.state === 'idle') p.look = Math.hypot(p.x - g.player.x, p.z - g.player.z) < 7 ? g.player : null;
      p.talk = p.sayT > 0.6;
      step(v, p);
    }
    for (const [p, v] of this.peds) if (!live.has(p)) { v.root.visible = false; this.pedPool.push(v); this.peds.delete(p); }

    const lc = new Set();
    for (const u of g.heat.units) {
      if (u.car || this.hideCrowd || !vis(u.x, u.z, 1.5, far + 20)) continue;
      let v = this.cops.get(u);
      if (!v) { v = this.copPool[u.kind].pop(); if (!v) { v = new PersonView(NPC[u.kind], false); v.kind = u.kind; this.dyn.add(v.root); } v.root.visible = true; v.first = true; this.cops.set(u, v); }
      lc.add(u);
      const near = !u.leaving && u.state === 'run' && Math.hypot(u.x - g.player.x, u.z - g.player.z) < 2.4;
      const s0 = u.state; if (near) u.state = 'grab';
      u.look = u.leaving ? null : g.player;
      step(v, u); u.state = s0;
      v.body.mat.uniforms.uFlashCol.value.setRGB(1, 0.25, 0.1);
      v.body.mat.uniforms.uFlash.value = u.state === 'windup' ? 0.18 + 0.12 * Math.sin(u.t * 30) : 0;
      if (u.state === 'windup') this.fx.pool.add(u.x + Math.sin(u.yaw) * 1.8, u.y + 0.06, u.z + Math.cos(u.yaw) * 1.8, 0.9, 2, u.yaw, 1, 0.15, 0.05, 0.9);
    }
    for (const [u, v] of this.cops) if (!lc.has(u)) { v.root.visible = false; this.copPool[u.kind].push(v); this.cops.delete(u); }

    for (const a of this.actors) { a.t += dt; a.v.root.visible = !a.hidden; if (!a.hidden) { a.v.update(a, Math.max(dt, 1e-4)); this.blob(a.x, a.y, a.z, 0.4); } }

    const m = g.mode === 'free' && !g.mission && !this.hideCrowd && !this.hideMarks ? g.nextMission : null;
    this.setGiver(m);
    if (this.giver) {
      const G = this.giver, d = Math.hypot(G.x - g.player.x, G.z - g.player.z);
      G.v.root.visible = vis(G.x, G.z, 2, 90);
      if (G.v.root.visible) { G.yaw = Math.atan2(g.player.x - G.x, g.player.z - G.z); G.state = d < 30 && d > 5 && G.v.propKind !== 'camera' ? 'wave' : 'idle'; G.look = g.player; step(G.v, G); }
    }
  }

  drawProps(dt, vis, night) {
    const g = this.game, t = this.time, p = g.player, hide = this.hideMarks;
    let n = 0;
    const put = (mesh, i, x, y, z, s = 1) => { _e.set(0.25, t * 3 + x, 0); _m.compose(_v.set(x, y + Math.sin(t * 3 + x) * 0.08, z), _q.setFromEuler(_e), _s.setScalar(s)); mesh.setMatrixAt(i, _m); };
    if (!hide) for (const c of g.cans) if (c.t <= 0 && n < 64 && vis(c.x, c.z, 1, 90)) { put(this.canMesh, n++, c.x, c.y, c.z); this.fx.glow.quad(c.x, c.y, c.z, 0.7, 1.2, 0.25, 0.2, 0.5, 1); }
    this.canMesh.count = n; this.canMesh.instanceMatrix.needsUpdate = true;

    g.smash.forEach((s, i) => {
      const m = this.smash[i]; m.visible = !this.hideTraffic && vis(s.x, s.z, 2, 110);
      if (!m.visible) return;
      m.position.set(s.x, s.y + (s.down ? 0.1 : 0), s.z);
      if (s.down) m.rotation.set(s.vy === 0 && s.y <= s.floor ? Math.PI / 2 * 0.95 : s.spin, s.rot + s.spin * 0.3, 0, 'YXZ'); else m.rotation.set(0, s.rot, 0);
      if (!s.down && !hide && s.kind === 'sign' && g.mission?.step?.t === 'smash') this.fx.glow.quad(s.x, s.y + 1.6, s.z, 1.8, 2, 1.2, 0.2, 0.5 + 0.3 * Math.sin(t * 6), 1);
    });
    this.city.tapes.forEach((tp, i) => {
      const m = this.tapes[i]; m.visible = !hide && g.mode === 'free' && !(g.save.tapes >> i & 1) && vis(tp.x, tp.z, 2, 100);
      if (m.visible) { m.rotation.y = t * 2; m.position.y = tp.y + Math.sin(t * 2.5) * 0.12; this.fx.glow.quad(tp.x, m.position.y, tp.z, 1.5, 2, 1.3, 0.3, 0.55, 1); }
    });

    // objective markers
    let bc = null, arrow = null, zone = null, bc2 = null, gold = 0, gates = 0;
    if (!hide) {
      const st = g.mission?.step;
      if (st) {
        const tg = g.missionTarget();
        if (st.t === 'goto') bc = { x: st.x, z: st.z, r: Math.min(st.r, 4) * 0.7 };
        else if (st.t === 'score') zone = st.zone;
        if (tg && st.t !== 'goto') arrow = tg;
        if (st.t === 'goto' && Math.hypot(st.x - p.x, st.z - p.z) > 40) arrow = st;
      } else if (g.mode === 'free') {
        const m = g.nextMission; if (m) bc = { x: m.at.x, z: m.at.z, r: 1.6 };
        if (g.waypoint) bc2 = { x: g.waypoint.x, z: g.waypoint.z, r: 2 };
        const sh = this.city.spots.shop; if (vis(sh.x, sh.z, 3, 80)) this.fx.pool.add(sh.x, sh.y + 0.05, sh.z, 3, 3, 0, 0.2, 1, 0.5, 0.8);
        PHOTOS.forEach((f, i) => { if (!(g.save.photos >> i & 1) && vis(f.x, f.z, 3, 70)) { const y = this.world.height(f.x, f.z); this.fx.pool.add(f.x, y + 0.05, f.z, 3.5, 3.5, 0, 0.7, 0.4, 1.6, 0.7 + 0.2 * Math.sin(t * 3)); this.fx.glow.quad(f.x, y + 2.6 + Math.sin(t * 2) * 0.15, f.z, 0.6, 1.5, 1, 3, 0.9, 1); } });
        const w = g.ref;
        if (w && (w.phase === 'play' || w.phase === 'gather')) {
          const k = g.eventKind;
          if (k === 'rush' && w.phase === 'play') for (let i = 0; i < L.RUSH_CANS; i++) if (L.canOpen(w, i) && !(g.ev.v >> i & 1)) { const [x, z] = L.canSpot(w, i), y = this.world.height(x, z) + 1; put(this.goldMesh, gold++, x, y, z, 1.5); this.fx.glow.quad(x, y, z, 1.4, 2.5, 1.6, 0.2, 0.7, 1); }
          if (k === 'jam' || k === 'crew') zone = L.VENUES[w.venue];
          if (k === 'rush' && w.phase === 'gather') zone = L.VENUES[w.venue];
          if (k === 'sprint') {
            const G = L.SPRINTS[w.venue].gates, i0 = w.phase === 'play' ? g.ev.v : 0;
            for (let j = 0; j < 2 && i0 + j < G.length; j++) {
              const i = i0 + j, a = G[Math.max(0, i - 1)], b = G[Math.min(G.length - 1, i === 0 ? 1 : i)], m3 = this.gates[j];
              m3.position.set(G[i][0], this.world.height(G[i][0], G[i][1]) + 3, G[i][1]); m3.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
              m3.material.uniforms.uA.value = j ? 0.3 : 1; m3.material.uniforms.uCol.value.set(i === G.length - 1 ? '#ffc21a' : '#39d0ff'); gates++;
            }
          }
        }
      }
    }
    this.goldMesh.count = gold; this.goldMesh.instanceMatrix.needsUpdate = true;
    this.gates.forEach((m, i) => (m.visible = i < gates));
    const beacon = (m, b, h) => { m.visible = !!b; if (!b) return; const y = b.y ?? this.world.height(b.x, b.z); m.position.set(b.x, y - 0.2, b.z); m.scale.set(b.r, h, b.r); };
    beacon(this.beacon, bc, 3.2); beacon(this.beacon2, bc2, 3.2); beacon(this.zone, zone, 5);
    if (zone) this.zone.material.uniforms.uA.value = 0.45;
    if (bc) this.fx.pool.add(bc.x, this.beacon.position.y + 0.26, bc.z, bc.r * 1.5, bc.r * 1.5, 0, 1, 0.7, 0.1, 0.8);
    this.arrow.visible = !!arrow;
    if (arrow) { const y = (arrow.y ?? this.world.height(arrow.x, arrow.z)) + (arrow.h || 1.5) + 1.2; const d = Math.hypot(arrow.x - p.x, arrow.z - p.z); this.arrow.position.set(arrow.x, y + Math.sin(t * 4) * 0.25, arrow.z); this.arrow.rotation.y = t * 2; this.arrow.scale.setScalar(clamp(d / 25, 0.8, 4)); }

    // helicopter
    const h = g.heat.heli || this.extraHeli;
    this.heli.root.visible = this.beam.visible = !!h;
    if (h) {
      this.heli.root.position.set(h.x, h.y, h.z); this.heli.root.rotation.set(0.12, h.yaw, 0.1, 'YXZ');
      this.heli.rotor.rotation.y += dt * 28; this.heli.tail.rotation.x += dt * 40;
      const gy = this.world.height(h.sx, h.sz);
      _v.set(h.sx - h.x, gy - h.y, h.sz - h.z); const len = _v.length();
      this.beam.position.set(h.x, h.y - 1, h.z); this.beam.scale.set(1, len, 1); this.beam.quaternion.setFromUnitVectors(DOWN, _v.normalize());
      this.beam.material.uniforms.uA.value = 0.08 + night * 0.22;
      this.fx.pool.add(h.sx, gy + 0.1, h.sz, 8, 8, 0, 1, 0.95, 0.8, 0.4 + night * 0.6);
      if (Math.floor(t * 2) % 2) this.fx.glow.quad(h.x, h.y - 1.3, h.z, 1.5, 4, 0.2, 0.1, 1, 1);
    }
  }

  drawWorldLights(night, cx, cz) {
    const g = this.game, lamps = U.uLamps.value, cols = U.uLampCol.value;
    // traffic signals
    for (const s of this.city.signals) {
      if (!s.heads || Math.abs(s.x - cx) > 160 || Math.abs(s.z - cz) > 160) continue;
      const node = s.node || (s.node = nodeAt(s.nx, s.nz));
      for (const h of s.heads) {
        const ph = this.forceGreen ? 0 : signalAt(node, h.axis, g.traffic.time);
        const y = h.y + (ph === 2 ? 0.3 : ph === 1 ? 0 : -0.3), c = ph === 2 ? [4, 0.3, 0.2] : ph === 1 ? [4, 2, 0.2] : [0.3, 4, 1.6];
        const d = Math.hypot(h.x - cx, h.z - cz);
        this.fx.glow.quad(h.x, y, h.z, 0.22 + d * 0.004, c[0], c[1], c[2], 1, 1);
      }
    }
    let i = 0;
    const p = this.shadowAt || g.player;
    for (const s of (this.sirens || []).slice(0, 2)) { if (Math.hypot(s.x - p.x, s.z - p.z) > 40) continue; lamps[i].set(s.x, s.y, s.z, 14); cols[i].set(s.col.r, s.col.g, s.col.b).multiplyScalar((0.6 + night * 1.6) * Math.max(0.3, this.settings.flash)); i++; }
    if (this.keyLight) { const k = this.keyLight; lamps[i].set(k.x, k.y, k.z, k.r); cols[i].set(k.c[0], k.c[1], k.c[2]); i++; }
    const h = g.heat.heli || this.extraHeli;
    if (h && night > 0.2) { lamps[i].set(h.sx, this.world.height(h.sx, h.sz) + 6, h.sz, 16); cols[i].set(2.2, 2.1, 1.8); i++; }
    if (night > 0.15) {
      const near = [];
      for (const l of this.city.lamps) { const d = Math.hypot(l.lx - cx, l.lz - cz); if (d < 150) { this.fx.glow.quad(l.lx, l.ly, l.lz, 2.2, 3, 2, 1, night * 0.8, 1); if (d < 90) this.fx.pool.add(l.lx, l.y - 0.08, l.lz, 9, 9, 0, 1, 0.65, 0.3, 0.4 * night); near.push([Math.hypot(l.lx - p.x, l.lz - p.z), l]); } }
      near.sort((a, b) => a[0] - b[0]);
      for (let k = 0; i < 6 && k < near.length; k++, i++) { const l = near[k][1]; lamps[i].set(l.lx, l.ly - 2, l.lz, 20); cols[i].set(2.4 * night, 1.6 * night, 0.8 * night); }
    }
    for (; i < 6; i++) lamps[i].w = 0;
  }

  // world -> css pixels
  project(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.cam3);
    out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.on = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05; out.behind = _v.z > 1;
    return out;
  }
}
