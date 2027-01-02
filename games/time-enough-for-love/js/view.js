// Draws the simulation: scenery, people, gear, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX, Tracks } from './gfx/fx.js';
import { Stage, loadRelief } from './gfx/stage.js';
import { Figure, loadBody, loadClips, trimBodies, POSES, LIB, look as actorLook } from './gfx/actors.js';
import { Beast } from './gfx/beasts.js';
import { model, instance, trimModels } from './gfx/kit.js';
import { sweep } from './gfx/assets.js';
import { Contacts } from './gfx/dressing.js';
import { U } from './gfx/materials.js';
import { dress, DYES, peerLook, peerBody } from './cast.js';
import { T } from './tuning.js';
import { ROAD, roadNeeds, SEAT } from './journey.js';
import { SKINS } from './modes.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (a, h = 0) => V3(a.x, a.y + h, a.z);
const LOW = { ground: 0.5, lotus: 0.48, kneel: 0.68, seated: 0.72, table: 0.72, lie: 0.2, lounge: 0.35, crawl: 0.4 };
const WHEELS = { wagon: ['wheel', 0.7, [[0.95, 1.25, 0.55], [0.95, -1.25, 0.7]]], car: ['carWheel', 0.38, [[0.72, 1.25, 0.38], [0.72, -1.25, 0.38]]] };
const figure = (def, o) => (def.beast ? new Beast(def, o) : new Figure(def, o));
const tmp = V3(), tmp2 = V3();
const f0 = (v, a) => { const f = v.figFor(a); if (f) f.u.uFx.value.w = 3; };
export const ready = loadRelief;

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.st = new Stage(this.R, this.fx); this.contacts = new Contacts(this.R.scene);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.B = {}; this.K = {}; this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = [];
    this.yaw = Math.PI; this.pitch = 0.18; this.zoom = 1; this.lookT = 9; this.time = 0; this.fade = 1; this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.shiftV = 0; this.flareV = 0; this.dof = 0; this.dofAt = 5; this.fov = 55;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.voice = null; this.n = 0;
    this.ropeMat = new THREE.MeshStandardMaterial({ color: 0x8a7050, roughness: 1 });
    this.ropeGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(q) { this.R.setQuality(q); this.fx.k = this.R.q.fx; if (this.st.L && this.st.look) this.st.shafts(); }
  get crowdMax() { return { min: 4, low: 8, medium: 14, high: 22, ultra: 32 }[this.R.level] || 10; }

  // ---------------------------------------------------------------- loading
  needs(g) {
    const bodies = new Set(), models = new Set();
    const body = (w, b) => bodies.add(dress(w, b, g.ch).body);
    for (const a of g.actors) { body(a.who, a.body); if (a.gear) models.add(a.gear); }
    const home = g.home || g.L;
    const walk = steps => { for (const s of steps) {
      if (s.t === 'explore') s.spots.forEach(p => walk(p.steps));
      if (s.t === 'do' && s.c === 'sfx' && s.a[0] === 'geese') { models.add('goose'); models.add('wing'); }
      if (s.t !== 'play') continue;
      if (s.mate) body(s.mate);
      if (ROAD.has(s.k)) { const n = roadNeeds(s); n.bodies.forEach(w => body(w)); n.models.forEach(m => models.add(m)); }
      if (s.k === 'sneak' && home.sneak) { body(home.sneak.who); if (home.indoor) models.add('recorder'); }
      if (s.k === 'duel') { models.add(s.gear || 'staff'); body(s.foe || 'loper'); if (!s.sport) body('buck'); }
    } };
    walk(g.scene.steps);
    if (g.actors.some(a => a.pose === 'lie') && g.L.indoor) models.add('blanket');
    for (const c of g.L.crowd) bodies.add(c.body);
    if (!g.L.course || g.mode?.s.coop) bodies.add(g.mode?.s.coop ? 'settler' : peerBody(g.ch));
    return { bodies: [...bodies], models: [...models] };
  }
  async preload(g) {
    const { bodies, models } = this.needs(g);
    await Promise.all([loadClips(), loadRelief(), ...bodies.map(async b => { this.B[b] = await loadBody(b); }), ...models.map(async m => { this.K[m] = await model(m); }),
      ...[...new Set(g.L.items.filter(i => !i.prim).map(i => i.m))].map(m => model(m))]);
  }
  async load(g) {
    this.clear();
    if (this.lean) { sweep(3); trimModels(3, 12e6); for (const n of trimBodies(3, 10)) { delete this.B[n]; delete this.B['?' + n]; } }
    await this.preload(g);
    if (!await this.st.build(g.L, g.mood)) return false;
    this.g = g; this.L = g.L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.yaw = g.p.yaw; this.pitch = 0.2; this.snap = true; this.shot = null; this.n = 0; this.orbit = 0; this.landT = g.stage.land ? 99 : 0; this.dark = 0;
    this.flock = null; this.flareV = 0; this.flareT = 0; this.lower = g.stage.lowered ? 1 : 0; this.boomT = 2; this.rshot = null; this.lastSpk = null;
    if (g.stage.geese) this.geese();
    const r = rng(g.L.seed);
    const rank = c => (c.keep ? -1000 : c.beast ? -100 : 0) + Math.hypot(c.x - g.p.x, c.z - g.p.z);
    const list = g.L.crowd.slice().sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(this.crowdMax, g.L.crowd.filter(c => c.keep).length));
    for (const c of list) {
      const f = figure(this.B[c.body], { dye: c.dye ?? (c.tint ? undefined : r.pick(DYES)), tint: c.tint, scale: c.s, graze: c.graze, shadow: this.R.q.detail > 0 });
      f.root.position.set(c.x, c.y ?? g.L.floorAt(c.x, c.z), c.z); f.root.rotation.y = c.yaw; this.root.add(f.root);
      const o = { f, c, x: c.x, z: c.z, hx: c.x, hz: c.z, yaw: c.yaw, walk: c.walk, tx: c.x, tz: c.z, wait: r() * 4, clip: c.beast ? null : c.clip || (c.walk ? null : r.pick(['stand', 'listen', 'think', 'stand'])) };
      if (o.clip === 'seated' && f.def.female) o.clip = 'seatedF';
      o.still = c.clip === 'seated';
      f.update(0.1, { clip: o.clip, far: true }); this.crowd.push(o);
    }
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const c of this.crowd) c.f.dispose();
    for (const f of this.peerFigs.values()) this.dropPeer(f);
    for (const o of this.objs.values()) o.userData.tracks?.dispose();
    this.figs.clear(); this.objs.clear(); this.line = null; this.flock = null; this.peerFigs.clear(); this.crowd = [];
    this.contacts.begin(); this.contacts.end();
    this.root?.removeFromParent(); this.root = null; this.g = null; this.st.clear();
  }

  // ---------------------------------------------------------------- figures and props
  prop(m, parent = this.root) { const o = this.K[m] ? instance(this.K[m]) : new THREE.Group(); parent.add(o); return o; }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f) return f;
    const d = dress(a.who, a.body, this.g.ch); if (a.dye !== undefined) d.dye = a.dye;
    const def = this.B[d.body];
    if (!def) { if (!this.B['?' + d.body]) { this.B['?' + d.body] = 1; loadBody(d.body).then(b => { this.B[d.body] = b; }).catch(() => {}); } return null; }
    f = figure(def, d); f.glow0 = d.glow || 0; f.breathT = Math.random() * 3;
    this.root.add(f.root); this.figs.set(a.id, f);
    return f;
  }
  gear(f, kind) {
    if (f.gearKind === kind) return;
    for (const o of f.gear || []) o.removeFromParent();
    f.gearKind = kind; f.gear = [];
    const add = (m, parent) => { const o = this.prop(m, parent || f.root); f.gear.push(o); return o; };
    const h = f.height;
    if (kind === 'foil' || kind === 'staff') { const o = add(kind, f.bone('handR')); o.position.set(-0.08, -0.02, 0.02); o.rotation.x = Math.PI / 2; }
    else if (kind === 'accordion') { const o = add('accordion'); o.position.set(0, h * 0.62, 0.25); o.scale.set(0.85, 1, 1); }
    else if (kind === 'blanket') { const o = add(kind); o.scale.setScalar(h / 1.8); o.position.y = 0.01; }
  }
  moveGear(f, a) {
    const G = f.gear; if (!G?.length) return;
    if (f.gearKind === 'accordion') { G[0].scale.x = a.pose === 'play' ? 0.9 + Math.sin(f.t * 2.6) * 0.2 : 0.75; G[0].rotation.z = a.pose === 'play' ? Math.sin(f.t * 1.3) * 0.1 : 0; }
  }

  animate(f, a, dt, g) {
    const line = g.talk?.l || g.bark, talking = !!line && !line.n && !line.fx && line.w === a.who && (g.talk ? g.speaker === a : true);
    const s = f.s ||= {};
    s.speed = a.speed; s.clip = null; s.pose = null; s.k = a.k || 0; s.ph = a.ph; s.act = a.act; s.actT = a.actT; s.slow = a.slow; s.key = a.key; s.move = a.move; s.wind = a.wind; s.combat = a.combat; s.crouch = a.crouch;
    s.talk = talking && !(g.talk && g.talk.t > g.talk.dur); s.emo = talking ? line.e : a.emo || (g.parley && g.parley.s.with === a.who ? 'calm' : null);
    s.voice = s.talk && this.voice ? this.voice() : undefined; s.look = 0; s.pitch = 0; s.shut = false; s.walk = null;
    if (f.beast) { s.pose = a.pose; s.k = 0; }
    else if (a.pose) {
      if (POSES[a.pose]) s.pose = a.pose;
      else if (a.pose === 'table' && s.talk) s.clip = 'tableSay';
      else if (a.pose === 'seated' && f.def.female) s.clip = 'seatedF';
      else if (LIB.clips[a.pose]) s.clip = a.pose;
      if (a.pose === 'lie' || a.pose === 'lounge') {
        s.shut = a.pose === 'lie' && !talking && (!a.me || g.mode?.skin === 'mend');
        const o = g.actors.find(b => b !== a && !b.hidden && dist2(a, b) < 4);
        if (o && !s.shut) s.k = clamp(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw) * 2, -2.4, 2.4);
      }
      if (s.pose === 'ground' || s.pose === 'kneel' || s.pose === 'passenger') s.k = s.talk ? 0.5 : a.k || 0;
      if (s.pose === 'ride') s.k = clamp((a.ride?.speed || 0) / 8, 0, 0.6) + (a.k || 0) * 0.4;
      if (s.pose === 'signal') s.k = g.mode?.lit >= 0 ? (g.mode.lit + 1) / 4 : 0;
      if (s.pose === 'offer') s.k = 0.8;
    } else if (a.gear === 'accordion') s.pose = 'play';
    if (a.me && g.mode?.tired && !a.ride && g.mode.k === 'trek') s.walk = 'trudge';
    // eyes on whoever is speaking
    const other = g.talk ? (a === g.speaker ? this.shot?.other : g.speaker) : g.choice && a !== g.p ? g.p : null;
    if (other && other !== a && !a.act && a.pose !== 'lie' && a.pose !== 'lounge' && a.speed < 0.5) {
      const rel = wrap(Math.atan2(other.x - a.x, other.z - a.z) - a.yaw);
      s.look = clamp(rel, -1.1, 1.1);
    }
    const d = Math.hypot(a.x - this.camPos.x, a.z - this.camPos.z);
    s.far = d > 14;
    f.acc = (f.acc || 0) + dt;
    if (d > 45 && f.init && (f.skip = ((f.skip || 0) + 1) % 3)) return;
    f.update(f.acc, s); f.acc = 0;
    f.u.uFx.value.w = damp(f.u.uFx.value.w, f.glow0 + (a.glow || 0), 3, dt);
    if (g.L.snowy && d < 12 && this.R.q.fx > 0.4 && (f.breathT -= dt * (1 + a.speed * 0.3)) < 0) {
      f.breathT = 2.5 + Math.random() * 1.5; f.worldOf('head', tmp); tmp2.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); tmp.addScaledVector(tmp2, 0.15); this.fx.breath(tmp, tmp2);
    }
  }

  // A wagon or car with wheels that turn.
  vehicle(m, wheels, parent = this.root) {
    const o = this.prop(m, parent); o.rotation.order = 'YXZ';
    const W = WHEELS[wheels];
    if (W) o.userData.wheels = W[2].flatMap(([x, z, r]) => [-1, 1].map(s => { const w = this.prop(W[0], o); w.position.set(s * x, r, z); w.scale.setScalar(r / W[1]); w.userData.r = r; return w; }));
    return o;
  }
  roll(o, speed, dt) { for (const w of o.userData.wheels || []) w.rotation.x += speed / w.userData.r * dt; }
  objFor(pr) {
    let o = this.objs.get(pr);
    if (!o) {
      o = this.vehicle(pr.m, pr.wheels); this.objs.set(pr, o);
      if (pr.scale) o.scale.setScalar(pr.scale);
      if (pr.tracks) o.userData.tracks = new Tracks(this.root, pr.wheels === 'car' ? 0.72 : 0.95, 0.07);
      if (pr.m === 'biplane') { const p = o.userData.prop = this.prop('propeller', o); p.position.z = 3.0; }
      if (pr.fire) { this.fx.emitter('fire', pr.x, pr.y + 0.25, pr.z, 1.1); this.R.setLights([{ pos: V3(pr.x, pr.y + 1.2, pr.z), color: 0xff8030, i: 24, range: 16, flicker: true }, ...this.R.lights]); }
    }
    return o;
  }
  tilt(o, x, z, yaw, len = 1.2) {
    const L = this.L, fx = Math.sin(yaw) * len, fz = Math.cos(yaw) * len, sx = fz * 0.7, sz = -fx * 0.7;
    o.rotation.y = yaw; o.rotation.x = -Math.atan2(L.height(x + fx, z + fz) - L.height(x - fx, z - fz), len * 2);
    o.rotation.z = Math.atan2(L.height(x + sx, z + sz) - L.height(x - sx, z - sz), len * 1.4);
  }
  rope(a, b, w = 1) {
    if (!this.line) { this.line = new THREE.Mesh(this.ropeGeo, this.ropeMat); this.root.add(this.line); }
    this.line.position.copy(a); this.line.lookAt(b); this.line.scale.set(w, w, a.distanceTo(b));
  }
  // A skein of geese crossing the sky.
  geese() {
    if (!this.K.goose || this.flock) return;
    const p = this.g.p, root = new THREE.Group(); this.root.add(root);
    const birds = [];
    for (let i = 0; i < 9; i++) {
      const b = this.prop('goose', root), k = Math.ceil(i / 2), s = i % 2 ? 1 : -1;
      b.position.set(s * k * 1.8, Math.sin(i * 2) * 0.4, -k * 2); b.scale.setScalar(1.6);
      const l = this.prop('wing', b), r = this.prop('wing', b); r.scale.x = -1;
      birds.push({ b, l, r, ph: i * 0.7 });
    }
    const sky = this.g.cam?.k === 'sky' || this.g.L.id === 'noman';
    this.flock = { root, birds, t: 0, from: sky ? V3(p.x - 40, p.y + 16, p.z - 14) : V3(p.x - 60, p.y + 22, p.z - 30), dir: V3(1, 0.03, 0.15).normalize() };
    root.rotation.y = Math.atan2(this.flock.dir.x, this.flock.dir.z);
  }

  place(dt) {
    const g = this.g, L = this.L, m = g.mode || g.after, live = new Set(), fx = this.fx;
    const thin = this.crowdMax < 10;
    const sink = m?.fall > 0 ? Math.min(3, (T.fallS - m.fall) * 4) : 0;
    g.actors.forEach((a, i) => {
      if (a.hidden) { const f = this.figs.get(a.id); if (f) { f.root.visible = false; live.add(a.id); } return; }
      if (thin && a.role === 'parade' && i % 2) return;
      const f = this.figFor(a); if (!f) return; live.add(a.id);
      f.root.visible = !(a.me && this.hideHero);
      f.root.position.set(a.x, a.y - (a.me || a.rig === m?.veh && a.rig ? sink : 0), a.z);
      f.root.rotation.set(0, a.yaw, 0, 'YXZ');
      if (!f.beast) this.gear(f, a.gear || (a.pose === 'lie' && L.indoor ? 'blanket' : null));
      this.animate(f, a, dt, g); this.moveGear(f, a);
    });
    for (const [id, f] of this.figs) if (!live.has(id)) { f.dispose(); this.figs.delete(id); }
    if (g.drag) {
      // hands under the wounded man's shoulders
      const f = this.figs.get(g.p.id), o = this.figs.get(g.drag.o.id);
      if (f && o) { o.root.updateMatrixWorld(true); f.reach('L', o.worldOf('uaR', tmp)); f.reach('R', o.worldOf('uaL', tmp)); }
    }

    const props = [...g.props, ...(m?.props || [])];
    for (const pr of props) {
      const o = this.objFor(pr); o.visible = !pr.hide; if (pr.hide) continue; o.position.set(pr.x, pr.y, pr.z);
      if (pr.air) {
        o.rotation.set(pr.pitch || 0, pr.yaw, pr.bank || 0);
        if (o.userData.prop) o.userData.prop.rotation.z += dt * 40;
        else if (g.mode === m && m.boosting && Math.random() < dt * 30) fx.emit(pr.x + (Math.random() - 0.5) * 4, pr.y, pr.z + 7, { color: 0x60a0ff, i: 2, life: 0.25, s0: 0.5, s1: 0 });
        continue;
      }
      if (pr.task) { o.rotation.y = pr.yaw; for (const c of o.children) if (c.material.name === 'glow') c.visible = !pr.task.done; continue; }
      this.tilt(o, pr.x, pr.z, pr.yaw, 1.3);
      if (pr === m?.veh && sink) { o.position.y -= sink; o.rotation.x += sink * 0.15; }
      this.roll(o, pr.speed || 0, dt);
      o.userData.tracks?.add(pr.x, pr.z, pr.yaw, L.height);
      if (pr.wheels && pr.speed > 2 && Math.random() < dt * pr.speed * 1.5 * fx.k) fx.emit(pr.x + (Math.random() - 0.5) * 2, pr.y + 0.3, pr.z + 1.5, { soft: true, k: 1, color: 0xb09a78, a: 0.22, vy: 0.6, vx: 0.5, life: 1.8, s0: 0.5, s1: 2.2, fin: 5 });
    }
    for (const [pr, o] of this.objs) if (!props.includes(pr) && !pr.keep) o.visible = false;

    // things to find along the way
    if (m && ROAD.has(m.k)) {
      for (const it of m.items) {
        const spring = it.kind === 'shelter', col = spring ? 0x70e0b0 : 0x60c0ff;
        it.prop ||= { m: spring ? 'spring' : 'keg', keep: true }; if (!this.objs.has(it.prop)) { const o = this.objFor(it.prop); o.position.set(it.x, it.y, it.z); o.scale.setScalar(spring ? 1 : 1.8); }
        const o = this.objs.get(it.prop); o.visible = !it.got; o.position.x = it.x; o.position.z = it.z;
        if (!it.got && !it.used && Math.abs(it.d - m.d) < 90 && g.mode === m) {
          fx.decal('i' + it.i, it.x, it.y, it.z, spring ? T.shelterM * 0.8 : 2, 0, col, 2);
          if (Math.random() < dt * 8) fx.emit(it.x + (Math.random() - 0.5) * 2, it.y + 0.3, it.z + (Math.random() - 0.5) * 2, { color: col, i: 3, vy: 1.5, life: 1.5, s0: 0.1, s1: 0 });
        }
      }
      for (const gt of m.gates) {
        if (m.k === 'fly') {
          gt.prop ||= { m: 'ring', keep: true }; if (!this.objs.has(gt.prop)) { const o = this.objFor(gt.prop); o.position.set(gt.x, gt.y, gt.z); o.scale.setScalar(T.ringM / 5); o.rotation.y = -m.bend(gt.d); }
          const o = this.objs.get(gt.prop); o.visible = !gt.got && gt.d - m.d < 600; o.rotation.z += dt * 0.5;
        } else if (!this.objs.has(gt.prop ||= { m: 'marker', keep: true })) { const o = this.objFor(gt.prop); o.position.set(gt.x - T.gateM, L.height(gt.x - T.gateM, gt.z), gt.z); o.scale.setScalar(1.6); const b = this.prop('marker'); b.position.set(gt.x + T.gateM, L.height(gt.x + T.gateM, gt.z), gt.z); b.scale.setScalar(1.6); }
      }
      for (const hz of m.hazards) if (!hz.hit) fx.decal('h' + hz.id, hz.x, hz.y + 0.15, hz.z, hz.r, hz.t / hz.warn, hz.rut ? 0xc05010 : 0xff4020, 0);
      if (m.k === 'march' && g.mode === m && m !== g.idle) fx.decal('slot', m.slotOff, 0, -m.slot, T.marchZoneM * 0.6, 0, m.keep ? 0x80e0a0 : 0xffc060, 2);
      if (m.k === 'trek' && g.mode === m && !m.veh && m.v > 2 && Math.random() < dt * 6) fx.puff(at(g.p, 0.1), { n: 1, color: m.s.flares ? 0x302820 : 0x9a8a70, size: 0.25, a: 0.25, life: 0.6 });
      for (const a of m.lopers || []) if (!a.hidden && Math.random() < dt * 8) fx.puff(at(a, 0.2), { n: 1, color: 0xa08a68, size: 0.6, a: 0.3, life: 1 });
      if (m.s.flares && g.mode === m) {
        const G = m.gust;
        if (G.st === 'warn') { const u = clamp(1 - G.t / T.flareWarnS, 0, 1); fx.glowAt(V3(g.p.x + G.dir * 8, g.p.y + u * 28, g.p.z - 30), 0xffc080, 0.8, 0.1, 6); }
        if (G.st === 'blow') this.flare(V3(g.p.x + G.dir * 8, g.p.y + 22 + G.t * 2.5, g.p.z - 30));
      }
      const goal = this.st.tagged.goal;
      if (goal) { goal.rotation.z += dt * 0.3; if (m.C.goal === 'capsule' && Math.sin(this.time * 4) > 0.6) fx.glowAt(goal.position, 0xff6040, 14, 0.1, 4); }
    }
    if (g.mode?.k === 'sneak') {
      for (const t of g.mode.open) fx.decal('t' + t.i, t.x, t.y, t.z, 1.2, t.k, 0xffc060, t.k > 0 ? 0 : 2);
      for (const a of g.mode.crew) if (a.role === 'guard') { const len = g.mode.sight * 0.8; fx.decal('g' + a.id, a.x + Math.sin(a.yaw) * len / 2, a.y + 0.05, a.z + Math.cos(a.yaw) * len / 2, 2.2, a.see ? 1 : 0, a.see ? 0xff3020 : 0xc08030, 1, a.yaw, len); }
    }
    if (g.mode?.k === 'duel') for (const a of g.mode.alive) if (a.st === 'wind') fx.decal('w' + a.id, a.x + Math.sin(a.yaw) * 1.5, a.y, a.z + Math.cos(a.yaw) * 1.5, 0.9, a.stT / a.wind, 0xff3020, 1, a.yaw, 3);
    if (g.mode?.k === 'rite') this.riteFx(g.mode, dt);
    if (g.explore && !g.talk && !g.mode && !this.noMarks) for (const s of g.openSpots) fx.decal('s' + s.i, s.x, s.y, s.z, s.npc ? 0.8 : 1.1, 0, s.opt ? 0x70b0ff : 0xffc060, 2);

    // staged moments
    const tag = this.st.tagged, p = g.p;
    if (tag.plow) { tag.plow.position.z = p.z - 1.4; this.rope(V3(p.x, p.y + 0.6, p.z - 3), V3(p.x, p.y + 1.2, p.z - 4.4), 1.5); }
    if (tag.cake) {
      for (const c of tag.cake.children) if (c.material.name === 'glow') c.visible = !g.stage.snuffed;
      if (!g.stage.snuffed && Math.random() < dt * 20) fx.glowAt(V3(tag.cake.position.x, 1.12, tag.cake.position.z), 0xffa040, 0.12, 0.15, 2);
    }
    if (tag.lower) {
      const w = tag.lower, want = g.mode?.skin === 'rope' ? g.mode.progress : g.stage.lowered ? 1 : 0;
      this.lower = damp(this.lower, want, 2, dt);
      const W = L.lower, z = lerp(W.z0, W.z1, this.lower); w.rotation.order = 'YXZ'; w.position.set(W.x, L.height(W.x, z), z); this.tilt(w, W.x, z, Math.PI, 1.5);
      this.rope(V3(p.x + Math.sin(p.yaw) * 0.5, p.y + 1.1, p.z + Math.cos(p.yaw) * 0.5), V3(W.x, w.position.y + 1.6, z + 2), 2.5);
    }
    const ship = tag.ship;
    if (ship && g.stage.land !== undefined) {
      if (g.stage.land) this.landT += dt;
      const u = clamp(this.landT / 6, 0, 1), h = g.stage.land ? 160 * (1 - u) ** 2 : 1400, sx = ship.position.x, sz = ship.position.z;
      this.shipH = h;
      ship.visible = !!g.stage.land; ship.position.y = h;
      for (const c of ship.children) if (c.material.name === 'thrust') c.visible = u < 1;
      if (g.stage.land && u < 1) {
        fx.glowAt(V3(sx, h - 4, sz), 0xffa060, 8 + h * 0.04, 0.08, 2);
        if (h < 60) { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; fx.emit(sx + Math.cos(a) * 8, 2, sz + Math.sin(a) * 8, { soft: true, k: 1, color: 0xb0a088, a: 0.4, vx: Math.cos(a) * 22, vy: 3, vz: Math.sin(a) * 22, life: 4, s0: 5, s1: 18, drag: 0.8 }); } this.shake(dt * 0.6); }
      }
    }
    for (const a of g.actors) if (a.glow && Math.random() < dt * 12) fx.emit(a.x + (Math.random() - 0.5), a.y + Math.random() * 1.5, a.z + (Math.random() - 0.5), { color: 0x80c0ff, i: 4, vy: 0.8, life: 1.2, s0: 0.04, s1: 0 });
    if (g.burning > 0 && Math.random() < dt * 30) fx.emit(p.x + Math.sin(p.yaw) * 0.5, p.y + 1.3, p.z + Math.cos(p.yaw) * 0.5, { color: 0xff7020, i: 4, vy: 0.8, vx: (Math.random() - 0.5) * 0.2, life: 0.5, s0: 0.07, s1: 0 });
    if (this.flock) {
      const F = this.flock; F.t += dt; F.root.position.copy(F.from).addScaledVector(F.dir, F.t * 9);
      for (const b of F.birds) { const a = Math.sin(F.t * 9 + b.ph) * 0.6; b.l.rotation.z = a; b.r.rotation.z = -a; }
      if (F.t > 20) { F.root.removeFromParent(); this.flock = null; }
    }
    if (this.flareT > 0) { this.flareT -= dt; this.flare(this.flareAt); this.flareAt.y -= dt * 2; }
    // guns along the horizon
    if (this.st.barrage && (this.boomT -= dt) <= 0) {
      this.boomT = 1.5 + Math.random() * 4;
      const q = V3(p.x + (Math.random() - 0.5) * 300, 15, p.z - 160 - Math.random() * 100);
      fx.glowAt(q, 0xff8030, 40, 0.5, 3); fx.puff(q, { n: 3, color: 0x201c1a, size: 14, life: 4, up: 6 });
      this.R.sky.u.uFlash.value = 0.25 * this.opts.flash;
    }
    this.R.sky.u.uFlash.value = Math.max(0, this.R.sky.u.uFlash.value - dt * 1.5);

    // passers-by and livestock
    for (const c of this.crowd) {
      let sp = 0;
      if (c.c.plow) { sp = p.speed; c.z = p.z - 4.8; c.f.root.position.z = c.z; }
      if (c.walk) {
        const d = Math.hypot(c.tx - c.x, c.tz - c.z);
        if (d < 0.3) { c.wait -= dt; if (c.wait <= 0) { const o = L.open(c.hx + (Math.random() - 0.5) * 10, c.hz + (Math.random() - 0.5) * 16); if (!L.blocked(c.x, c.z, o.x, o.z)) { c.tx = o.x; c.tz = o.z; } c.wait = 2 + Math.random() * 5; } }
        else { sp = 1.2; c.yaw = turn(c.yaw, Math.atan2(c.tx - c.x, c.tz - c.z), 5, dt); c.x += (c.tx - c.x) / d * sp * dt; c.z += (c.tz - c.z) / d * sp * dt; c.f.root.position.set(c.x, L.floorAt(c.x, c.z), c.z); c.f.root.rotation.y = c.yaw; }
      }
      const dc = Math.hypot(c.x - this.camPos.x, c.z - this.camPos.z), beast = c.f.beast;
      c.f.root.visible = dc > 1.2 && dc < (beast && c.c.keep ? 200 : 90) && (beast || (g.mode?.k !== 'sneak' && !(g.mode?.k === 'duel' && Math.hypot(c.x - g.mode.cx, c.z - g.mode.cz) < 10)));
      c.acc = (c.acc || 0) + dt;
      if (c.f.root.visible && c.acc > (c.still ? 0.2 : dc > 25 ? 0.1 : 0.03)) { c.f.update(c.acc, { speed: sp, clip: c.clip, far: true }); c.acc = 0; }
    }
    this.placePeers(dt);
    this.plantShadows();
    this.focus.set(p.x, p.y, p.z); U.uPlayer.value.copy(this.focus);
  }
  // Soft contact shadows under everyone and everything that moves.
  plantShadows() {
    const K = this.contacts, L = this.L, g = this.g; K.begin();
    if (L.air || L.void) { K.end(); return; }
    const at = L.indoor ? null : this.st.at, base = L.indoor ? 0.6 : this.R.sun.castShadow && this.R.sun.intensity > 1.5 ? 0.4 : 0.55;
    const floor = (x, z) => (at ? Math.max(at(x, z), L.floors.length ? L.floorAt(x, z) : -1e9) : L.floorAt(x, z));
    const one = (f, pose) => {
      const o = f.root; if (!o.visible || f.o.holo) return;
      const { x, y, z } = o.position; if (Math.abs(x - this.camPos.x) + Math.abs(z - this.camPos.z) > 60) return;
      const gy = floor(x, z), lift = y - gy; if (lift > 0.6 || lift < -1) return;
      const a = base * clamp(1 - lift / 0.6, 0, 1);
      if (f.beast) { const len = f.def.beast.len * f.scale; K.add(x, gy, z, o.rotation.y, Math.max(0.25, len * 0.28), len * 0.6, a, at); }
      else if (pose === 'lie' || pose === 'crawl') K.add(x, gy, z, o.rotation.y, 0.5, 1.1, a, at);
      else { const s = 0.5 * (f.height / 1.75) * (LOW[pose] ? 1.25 : 1); K.add(x, gy, z, o.rotation.y, s, s, a, at); }
    };
    for (const a of g.actors) { const f = this.figs.get(a.id); if (f && !a.ride) one(f, a.pose); }
    for (const c of this.crowd) one(c.f, c.clip);
    const cart = o => {
      const md = o.userData.model; if (!md || !o.visible) return;
      const b = md.box, s = o.scale.x, hw = (b.max.x - b.min.x) / 2 * s, hd = Math.min(2.4, (b.max.z - b.min.z) / 2) * s;
      K.add(o.position.x, floor(o.position.x, o.position.z), o.position.z, o.rotation.y, hw * 1.3, hd * 1.25, Math.min(0.75, base * 1.2), at);
    };
    for (const f of this.peerFigs.values()) { if (f.rig) { cart(f.rig); f.team.forEach(t => one(t)); } else one(f); }
    for (const [pr, o] of this.objs) if (!pr.air && pr.m !== 'marker' && pr.m !== 'spring') cart(o);
    K.end();
  }
  flare(q) {
    this.flareV = 1;
    this.fx.glowAt(q, 0xfff0d0, 5, 0.08, 8);
    if (Math.random() < 0.5) this.fx.emit(q.x, q.y, q.z, { color: 0xffc080, i: 4, vy: -2, vx: (Math.random() - 0.5) * 2, life: 0.8, s0: 0.2, s1: 0 });
  }

  riteFx(m, dt) {
    const g = this.g, p = g.p, fx = this.fx, col = (SKINS[m.skin] || SKINS.work)[2];
    const fwd = (d, h) => V3(p.x + Math.sin(p.yaw) * d, p.y + h, p.z + Math.cos(p.yaw) * d);
    if (m.skin === 'search' || m.skin === 'edit') {
      // a lattice of light hanging before the player
      const c = fwd(1.3, p.pose === 'seated' ? 1.3 : 1.6), sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw);
      if (Math.random() < dt * 40) { const a = (Math.floor(Math.random() * 9) - 4) * 0.15, b = (Math.floor(Math.random() * 6) - 2.5) * 0.15; fx.emit(c.x + sx * a, c.y + b, c.z + sz * a, { color: col, i: 3, life: 0.5, s0: 0.03, s1: 0.01 }); }
      if (m.kind === 'tune') if (Math.random() < dt * 20) fx.glowAt(V3(c.x - sx * m.tx * 0.6, c.y + m.ty * 0.5, c.z - sz * m.tx * 0.6), col, 0.1, 0.08, 1.5);
    } else if (m.skin === 'link') {
      const o = g.who('minerva');
      if (o) { o.glow = 0.3 + m.progress; if (Math.random() < dt * 25) fx.emit(o.x + (Math.random() - 0.5) * 0.6, o.y + 1.2, o.z + (Math.random() - 0.5) * 0.6, { color: col, i: 3, vy: 4, life: 1.2, s0: 0.035, s1: 0 }); }
    } else if (m.skin === 'mend' && m.inside && Math.random() < dt * 15) fx.emit(p.x + (Math.random() - 0.5) * 0.6, p.y + 0.2, p.z + (Math.random() - 0.5) * 1.4, { color: col, i: 3, vy: 0.6, life: 1.2, s0: 0.03, s1: 0 });
    else if (m.skin === 'plow' && m.inside && Math.random() < dt * 12) fx.puff(fwd(1.4, 0.1), { n: 1, color: 0x6a5040, size: 0.3, life: 0.8 });
    else if (m.skin === 'pump' && m.inside && Math.random() < dt * 30) { const q = fwd(1, 0.8); fx.emit(q.x, q.y, q.z, { color: 0x80b0d0, i: 1, vy: -1, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), grav: 6, life: 0.5, s0: 0.04, s1: 0.02 }); }
    else if (m.skin === 'rope' && this.st.tagged.lower && Math.random() < dt * 8) { const w = this.st.tagged.lower.position; fx.puff(V3(w.x, w.y + 0.3, w.z), { n: 1, color: 0x8a7a68, size: 1, life: 1.5 }); }
    else if (m.skin === 'song' && Math.random() < dt * 6) { const o = g.who('noisy') || p; fx.emit(o.x + (Math.random() - 0.5), o.y + 1.4, o.z + (Math.random() - 0.5), { color: col, i: 3, vy: 0.7, life: 1.5, s0: 0.04, s1: 0 }); }
  }

  dropPeer(f) { if (f.rig) { f.rig.removeFromParent(); f.team.forEach(t => t.dispose()); } f.dispose(); }
  placePeers(dt) {
    const seen = new Set(), coop = !!this.g.mode?.s.coop;
    for (const pr of this.peers) {
      seen.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        const def = this.B[coop ? 'settler' : peerBody(this.g.ch)]; if (!def) continue;
        f = new Figure(def, { dye: peerLook(pr.id).dye }); this.root.add(f.root); this.peerFigs.set(pr.id, f);
        if (coop) { f.rig = this.vehicle('wagonBody', 'wagon'); f.team = ['mule', 'mule2'].filter(b => this.B[b]).map(b => { const t = new Beast(this.B[b]); this.root.add(t.root); return t; }); }
      }
      // keep a stranger out of the player's own body and off the lens
      let x = pr.x, z = pr.z;
      if (!coop) {
        const p = this.g.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < 1.1) { const a = d > 0.05 ? Math.atan2(dx, dz) : p.yaw + 1.6; x = p.x + Math.sin(a) * 1.1; z = p.z + Math.cos(a) * 1.1; }
        f.root.visible = Math.hypot(x - this.camPos.x, z - this.camPos.z) > 1.5;
      }
      const y = this.L.course ? this.L.height(x, z) : this.L.floorAt(x, z);
      pr.ry = y; pr.rx = x; pr.rz = z;
      if (f.rig) {
        const s = Math.sin(pr.yaw), c = Math.cos(pr.yaw), [fw, , h] = SEAT.wagon;
        f.rig.position.set(x, y, z); this.tilt(f.rig, x, z, pr.yaw, 1.3); this.roll(f.rig, pr.speed, dt);
        f.root.position.set(x + s * fw, y + h, z + c * fw); f.root.rotation.y = pr.yaw; f.update(dt, { pose: 'ride', k: 0.4, far: true });
        f.team.forEach((t, i) => { const o = i ? 0.65 : -0.65, tx = x + s * 4.2 + c * o, tz = z + c * 4.2 - s * o; t.root.position.set(tx, this.L.height(tx, tz), tz); t.root.rotation.y = pr.yaw; t.update(dt, { speed: pr.speed }); });
        continue;
      }
      f.root.position.set(x, y, z); f.root.rotation.y = pr.yaw;
      f.update(dt, { speed: pr.speed, pose: pr.a === 4 ? 'kneel' : null, k: 0.5, far: true });
    }
    for (const [id, f] of this.peerFigs) if (!seen.has(id)) { this.dropPeer(f); this.peerFigs.delete(id); }
  }

  // ---------------------------------------------------------------- events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = 0xffffff) { this.flashV = Math.max(this.flashV, k); this.R.post.grade.uFlashCol.value.set(c); }
  handle(g, e) {
    if (this.g !== g) return;
    const p = g.p, fx = this.fx, dust = this.L.snowy ? 0xe8eef8 : g.mode?.s.flares ? 0x3a3028 : 0x9a8468, m = g.mode;
    switch (e.type) {
      case 'mood': this.st.setLook(e.m).catch(() => {}); break;
      case 'line': this.n++; break;
      case 'cut': this.snap = true; this.shot = null; break;
      case 'landing': this.landT = 0; this.shot = null; break;
      case 'glow': f0(this, e.a); fx.burst(at(e.a, 1), { n: 40, color: 0x80c0ff, speed: 1.5, grav: -1, life: 1.4 }); break;
      case 'sfx':
        if (e.n === 'boom') { this.shake(0.9); this.flash(0.8, 0xffa060); fx.puff(at(p, 0.5), { n: 14, color: 0x2a2420, size: 3, speed: 5, life: 2.5 }); }
        if (e.n === 'flare') { this.flareT = 6; this.flareAt = V3(p.x + 6, p.y + 26, p.z - 24); }
        if (e.n === 'geese') this.geese();
        if (e.n === 'roar') this.shake(0.4);
        if (e.n === 'coins') fx.burst(V3(p.x + Math.sin(p.yaw) * 0.7, p.y + 0.4, p.z + Math.cos(p.yaw) * 0.7), { n: 24, color: 0xffc040, speed: 2, life: 0.8, grav: 5 });
        if (e.n === 'engine') { const c = this.L.items.find(i => i.m === 'modelT'); if (c) { fx.puff(V3(c.x, 0.5, c.z - 2), { n: 10, color: 0x606060, size: 0.8, life: 2 }); this.shake(0.2); } }
        if (e.n === 'vault') this.shake(0.15);
        break;
      case 'play': case 'explore': case 'retry': this.snap = true; this.shot = null; if (!ROAD.has(g.mode?.k)) this.yaw = p.yaw; if (e.type === 'retry') this.fade = 0.8; break;
      case 'cleared': this.shot = null; for (const a of g.actors) if (a.glow) a.glow = 0.5; break;
      case 'hurt':
        this.hurtV = Math.min(1, 0.4 + e.n / 25); this.shake(0.45); this.figs.get(p.id)?.hit(0.6);
        if (m?.k === 'fly') fx.burst(at(p), { n: 30, color: 0xffa060, speed: 14, size: 0.3, life: 0.7, grav: 0 });
        else if (e.kind === 'bump' || e.kind === 'crash') fx.puff(at(m?.veh || p, 0.5), { n: 8, color: dust, size: 0.8, speed: 3 });
        break;
      case 'fall': this.shake(0.6); fx.puff(at(m?.veh || p, 0.2), { n: 16, color: dust, size: 2, speed: 4, life: 1.6 }); break;
      case 'rescued': this.snap = true; this.fade = 0.7; break;
      case 'heave': if (!e.step) fx.puff(at(m?.veh || p, 0.1), { n: e.perfect ? 5 : 2, color: dust, size: m?.veh ? 0.8 : 0.4 }); break;
      case 'pick': fx.burst(V3(e.x, e.y + 0.8, e.z), { n: 16, color: 0x80c8ff, speed: 4, grav: 2, life: 0.7 }); break;
      case 'gate': if (m?.k === 'fly') { fx.burst(V3(e.x, e.y, e.z), { n: 30, color: 0xffd080, speed: 16, size: 0.4, grav: 0, life: 0.6 }); fx.wave(V3(e.x, e.y, e.z), 0xffd080, 14, 0.4); } else fx.burst(at(p, 1), { n: 14, color: 0xffd080, speed: 5, grav: 1 }); break;
      case 'shell': { const q = V3(e.x, e.y + 0.5, e.z); fx.glowAt(q, 0xff8030, 5, 0.4, 5); fx.burst(q, { n: 24, speed: 10, life: 0.8, size: 0.12 }); fx.puff(q, { n: 10, color: 0x2a2420, size: 2.5, life: 2.2, up: 5, a: 0.6 }); this.R.flashLight(q, 0xff8030, 60, 24, 0.4); this.shake(0.35); break; }
      case 'rut': fx.puff(V3(e.x, e.y + 0.2, e.z), { n: 6, color: dust, size: 1, speed: 2 }); break;
      case 'eat': case 'aid': case 'shelter': fx.burst(at(p, 0.8), { n: 16, color: 0x80c8ff, speed: 2, grav: -1, life: 1 }); break;
      case 'camped': case 'held': fx.burst(at(p, 0.8), { n: 16, color: 0xffb060, speed: 2, grav: -1, life: 1 }); break;
      case 'hit': case 'kill': this.figs.get(e.a.id)?.hit(); fx.burst(V3(e.x, e.y + 1, e.z), { n: e.type === 'kill' ? 20 : 10, color: 0xffe0c0, speed: 5 }); this.shake(e.type === 'kill' ? 0.5 : 0.25); break;
      case 'rite': {
        const q = V3(p.x + Math.sin(p.yaw) * 0.8, p.y + 0.7, p.z + Math.cos(p.yaw) * 0.8);
        if (['chop', 'work', 'plow', 'rope'].includes(e.skin)) fx.puff(q, { n: 5, color: e.skin === 'chop' ? 0x6a7a40 : 0xa08868, size: 0.35 });
        else if (e.skin === 'cook') fx.puff(q.setY(p.y + 1.1), { n: 5, color: 0xd0d0d0, size: 0.3, up: 1.2 });
        else if (e.skin === 'candle') { const c = this.st.tagged.cake; if (c) fx.puff(V3(c.position.x, 1.15, c.position.z), { n: 5, color: 0xa0a0a0, size: 0.12, up: 0.6, life: 2 }); }
        else if (!['resolve', 'pool', 'chess'].includes(e.skin)) fx.burst(at(p, 1.2), { n: 14, color: SKINS[e.skin]?.[2] || 0xffe0b0, speed: 1.5, grav: -0.5, life: 1, i: 2 });
        break;
      }
      case 'task': fx.burst(V3(e.x, e.y + 1, e.z), { n: 12, color: 0xffc060, speed: 3 }); break;
      case 'gust': this.shake(0.2); break;
      case 'flare': this.flash(0.25, 0xfff0d0); break;
      case 'wrong': if (e.resist) this.flash(0.12, 0xff6040); break;
    }
  }

  // ---------------------------------------------------------------- camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 1.1); this.lookT = 0; this.orbit = clamp(this.orbit - dx, -2.5, 2.5); }
  eye(a) { const f = this.figs.get(a.id); if (f?.beast) return f.eyeH; if (a.ride) return 0.7; return (f?.height || 1.7) * (LOW[a.pose] || 0.92); }
  inside(q) {
    const L = this.L; if (!L.indoor) return true;
    const [hw, hd, h] = L.room.room;
    return Math.abs(q.x) < hw - 0.35 && Math.abs(q.z) < hd - 0.35 && q.y < h - 0.4;
  }
  clampCam(from, to) {
    const L = this.L, d = from.distanceTo(to), n = Math.ceil(d / 0.25), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !this.inside(q);
      if (!hit && L.id === 'trench') hit = Math.abs(q.x) > 1.8 && q.y < 2.6;
      if (!hit && !L.indoor && !L.course && q.y - from.y < 4) for (const s of L.solids) {
        if (s.r !== undefined ? s.r < 1.2 : Math.max(s.hw, s.hd) < 2.5) continue;
        if (s.r !== undefined && s.r < 2.5 && (q.y - L.height(q.x, q.z) > s.r * 1.3 || Math.hypot(from.x - s.x, from.z - s.z) < s.r)) continue;
        if (s.r === undefined && Math.max(s.hw, s.hd) < 3.5 && q.y - L.height(q.x, q.z) > 3) continue;
        const dx = q.x - s.x, dz = q.z - s.z;
        if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.3) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw + 0.2 && Math.abs(dx * s.s + dz * s.c) < s.hd + 0.2) { hit = true; break; }
      }
      if (hit) { to.lerpVectors(from, to, Math.max(0.15, (i - 1) / n)); break; }
    }
    if (!L.indoor && !L.air) { const gy = L.floorAt(to.x, to.z) + 0.4; if (to.y < gy) to.y = gy; }
    return to;
  }

  // Pick the clearest of several angles around a subject.
  frame(subj, face, dist, h, side, cast, offs = [0.45, 0.7, 0.25, -0.45, -0.7, 1.0]) {
    const eye = at(subj, this.eye(subj)); let best = -1e9, pos;
    for (const off of offs) for (const k of [1, 0.7]) {
      const a = face + off * side, want = V3(subj.x + Math.sin(a) * dist * k, subj.y + h, subj.z + Math.cos(a) * dist * k), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(off) * 1.5 - (off < 0 ? 0.8 : 0) - (k < 1 ? 0.7 : 0) - want.distanceTo(q) * 4;
      const vx = q.x - subj.x, vz = q.z - subj.z, l2 = vx * vx + vz * vz || 1;
      for (const o of cast) {
        if (o === subj) continue;
        const u = ((o.x - subj.x) * vx + (o.z - subj.z) * vz) / l2; if (u < 0.05 || u > 1.3) continue;
        const gap = Math.hypot(subj.x + vx * u - o.x, subj.z + vz * u - o.z); if (gap < 0.75) sc -= (0.75 - gap) * 8;
      }
      // nor furniture between lens and face, nor a lamp glaring behind the head
      if (this.L.indoor) for (const s of this.L.solids) {
        const u = ((s.x - subj.x) * vx + (s.z - subj.z) * vz) / l2; if (u < 0.1 || u > 1.1) continue;
        const dx = subj.x + vx * u - s.x, dz = subj.z + vz * u - s.z;
        if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd && Math.hypot(subj.x - s.x, subj.z - s.z) > 0.5) sc -= subj.pose === 'table' ? 0.3 : 1.2;
      }
      if (this.L.indoor) for (const l of this.L.lights) {
        const lx = l.x - subj.x, lz = l.z - subj.z, ll = Math.hypot(lx, lz); if (ll < 0.5 || l.y - subj.y > 3 || l.flicker) continue;
        const c = -(lx * vx + lz * vz) / (ll * Math.sqrt(l2)); if (c > 0.93) sc -= (c - 0.93) * 25;
      }
      if (sc > best) { best = sc; pos = q; }
    }
    return pos;
  }

  talkShot(g) {
    const L = this.L, p = g.p, key = g.cam ? 'cam' + g.cam.k : g.choice ? 'c' + g.parley?.i + g.choice.k : g.talk ? g.talk.l.id + this.n : this.shot?.key || 'idle';
    if (this.shot?.key === key) return this.shot;
    const portrait = this.w < this.h, cast = g.actors.filter(a => !a.hidden && a.role !== 'crowd' && a.role !== 'parade');
    let pos, look, fov = 40, subj = null, other = null, anchor = at(p, 1.4);
    const fixed = g.cam ? L.cams?.[g.cam.k] : L.talkCams && !g.choice ? L.talkCams[this.n % L.talkCams.length] : null;
    const near = cast.filter(a => a !== p && a.role !== 'team' && dist2(a, p) < 9 && Math.abs(a.y - p.y) < 2).sort((a, b) => dist2(a, p) - dist2(b, p));
    const ck = g.cam?.k, road = g.idle && ROAD.has(g.idle.k) ? g.idle : g.after;
    if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); fov = g.cam ? 55 : 45; }
    else if (ck === 'land' && this.st.tagged.ship) { const s = this.st.tagged.ship.position; pos = V3(3, 4, -30); look = V3(s.x, 25, s.z); fov = 50; }
    else if (ck === 'sky') { pos = at(p, 0.6); look = V3(p.x, p.y + 16, p.z - 12); fov = 60; }
    else if (g.idle?.k === 'march') {
      // open on the platoon itself
      const k = this.n % 3;
      if (k === 1) { pos = V3(p.x - 1, p.y + 3.6, p.z + 7); look = V3(p.x + 3, p.y + 1.5, p.z - 14); }
      else if (k === 2) { pos = V3(p.x - 2.5, p.y + 1.7, p.z - 4.2); look = V3(p.x + 1.5, p.y + 1.4, p.z + 1); }
      else { pos = V3(p.x - 2, p.y + 2.4, p.z - 18); look = V3(p.x + 3, p.y + 1.5, p.z - 5); }
      fov = 52;
    }
    else if (g.idle?.s.chase && g.speaker === p && g.idle.crew[0]) {
      // whoever is about to give chase
      const c = g.idle.crew[0]; pos = V3(c.x - 3.2, c.y + 1.5, c.z - 4.2); look = at(c, 1.0); fov = 42;
    }
    else if (road && (road.veh || g.idle === road || ck === 'wide' || !g.speaker)) {
      const v = road.veh || p, big = road.k === 'fly' ? 1.6 : road.s.wagon ? 1.5 : road.veh ? 1 : 0.7, k = this.n % 3;
      const a = road.k === 'fly' ? 2.4 + k * 0.5 : 0.7 + k * 0.8, d = 8 * big;
      if (road.k === 'fly') { pos = V3(v.x + Math.sin(a) * d, v.y + 3, v.z + Math.cos(a) * d); look = V3(v.x, v.y, v.z - 14); }
      else if (k === 0 || ck === 'wide') { pos = V3(v.x + 2.5, v.y + (ck ? 5 : 2.6 * big), v.z + d); look = V3(v.x, v.y + 2.5, v.z - 20); }
      else { pos = V3(v.x + Math.sin(a) * d * (k === 1 ? 1 : -1), v.y + 2.2, v.z - Math.abs(Math.cos(a)) * d - 2); look = at(v, road.veh ? 1.6 : 1.3); }
      if (road.k !== 'fly') pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1);
      fov = 50;
    }
    else if (ck === 'wide') {
      const f = at(L.focus), dir = f.clone().sub(at(p)).setY(0).normalize();
      pos = at(p, 7).addScaledVector(dir, -12); look = at(p, 3).addScaledVector(dir, 30); fov = 55;
      pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1);
    } else {
      subj = g.cam ? g.who(g.cam.k) : g.choice ? (g.choice.q.w && g.who(g.choice.q.w)) || g.who(g.parley?.s.with) : g.speaker;
      if (subj?.hidden) subj = null;
      const me = (g.parley && g.who(g.parley.me)) || p;
      if (subj) {
        other = subj === me || subj === p ? (g.parley && g.who(g.parley.s.with)) || g.focus?.npc || this.lastSpk && this.lastSpk !== subj && !this.lastSpk.hidden && near.includes(this.lastSpk) && this.lastSpk || near[0] : me;
        if (other && (dist2(other, subj) > 12 || other.hidden)) other = null;
        if (subj !== p) this.lastSpk = subj;
      }
      if (subj && (this.n % 5 !== 4 || g.choice || g.cam)) {
        const e = this.eye(subj);
        let face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
        if (LOW[subj.pose]) face = subj.yaw + clamp(wrap(face - subj.yaw), -1, 1);
        // keep to one side of the line between two speakers
        const side = subj === p ? 1 : -1;
        const tight = L.id === 'trench', bf = this.figs.get(subj.id);
        const dist = tight ? 1.5 : (portrait ? 2.9 : 2.1) + (this.n % 3) * 0.35 + (g.choice ? 0.4 : 0);
        const lie = subj.pose === 'lie' || subj.pose === 'lounge';
        if (bf?.beast) {
          // frame an animal by its head
          const head = { x: subj.x + Math.sin(subj.yaw) * bf.reach * 0.8, y: subj.y, z: subj.z + Math.cos(subj.yaw) * bf.reach * 0.8, id: subj.id };
          pos = this.frame(head, subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6), dist + 0.6, e + 0.1, side, cast.filter(a => a !== subj), [0.6, 0.9, 0.35, -0.6, -0.9, 1.2]);
          look = at(head, e - (portrait ? 0.4 : 0.2));
        } else if (lie) {
          const head = { x: subj.x - Math.sin(subj.yaw) * 0.55, y: subj.y, z: subj.z - Math.cos(subj.yaw) * 0.55, pose: 'lie', id: subj.id };
          const toward = other && other.pose !== 'lie' ? Math.atan2(other.x - head.x, other.z - head.z) : L.indoor ? Math.atan2(-subj.x, -subj.z) : subj.yaw + 1;
          const rel = wrap(toward - subj.yaw), sd = rel < 0 ? -1 : 1;
          pos = this.frame(head, subj.yaw + sd * 0.9, tight ? 1.5 : 1.9, tight ? 1.0 : 1.1, 1, cast.filter(a => a !== subj), [0, 0.4, -0.4, 0.8, -0.8, 1.3]);
          look = at(head, subj.pose === 'lounge' ? 0.4 : 0.15); look.x += Math.sin(subj.yaw) * 0.2; look.z += Math.cos(subj.yaw) * 0.2;
        } else {
          const table = subj.pose === 'table';
          pos = this.frame(subj, face, dist, e + (table ? 0.2 : 0.05), side, cast, tight ? [0.75, 0.95, 0.55, -0.75, -0.95, 1.2] : undefined);
          look = at(subj, e - (portrait ? 0.45 : g.choice ? 0.4 : tight ? 0.15 : 0.22));
          if (g.choice && this.w / this.h >= 1.2) look.y += tight ? 0.12 : 0.25;
        }
        fov = tight ? 46 : 38; anchor = at(subj, e);
      } else {
        subj = null;
        const group = [p, ...near.filter((a, i) => i < 2 || dist2(a, p) < 4).slice(0, 5)], c = V3();
        for (const a of group) c.add(at(a)); c.multiplyScalar(1 / group.length);
        const r = Math.max(1.2, ...group.map(a => Math.hypot(a.x - c.x, a.z - c.z)));
        const e = this.eye(p), dist = r * 1.6 + (L.indoor ? 2.6 : 4) * (portrait ? 1.4 : 1);
        const prev = this.shot;
        if (prev && !prev.subj && prev.group && this.n % 2 === 0 && !g.cam) return Object.assign(prev, { key });
        if (!L.indoor && !g.after && this.n % 3 === 1 && !g.focus) {
          // establish the place
          const f = at(L.focus), dir = f.clone().sub(c).setY(0); if (dir.length() < 1) dir.set(0, 0, -1); dir.normalize();
          pos = c.clone().addScaledVector(dir, -6).add(V3(dir.z * 2, 2.3, -dir.x * 2)); look = c.clone().addScaledVector(dir, 25); look.y = lerp(c.y + 2, f.y, clamp(25 / Math.max(25, dist2(c, f)), 0.1, 0.6)) + 1;
          this.clampCam(c.clone().setY(c.y + 1.6), pos);
        } else {
          const base = group.length > 1 ? Math.atan2(group[1].x - p.x, group[1].z - p.z) + Math.PI / 2 : p.yaw + 0.6;
          const a0 = L.indoor ? (Math.abs(wrap(base)) < Math.PI / 2 ? base : base + Math.PI) : base;
          const ctr = { x: c.x, y: c.y, z: c.z, pose: p.pose, id: p.id };
          const beds = L.bedCams;
          if (beds && group.some(a => a.pose === 'lie' || a.pose === 'lounge')) { const b = beds[(this.n >> 1) % beds.length]; pos = V3(...b[0]); look = V3(...b[1]); }
          else {
            pos = p.pose === 'lie' ? this.frame(ctr, L.indoor ? Math.atan2(-c.x, -c.z) : p.yaw + 0.8, dist, 1.5, 1, [], [0, 0.4, -0.4, 0.8, -0.8, 3.1]) : this.frame(ctr, a0 + ((this.n >> 1) % 2 ? 0.5 : -0.3), dist, e + (L.indoor ? 0.4 : 0.6), 1, cast.filter(a => !group.includes(a)), [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1]);
            look = c.clone(); look.y += e * 0.75;
          }
        }
        fov = 48; anchor = c.clone().setY(c.y + e);
        this.shot = { key, pos, look, fov, subj, other, t: 0, group: true, anchor }; this.snap = true; return this.shot;
      }
    }
    this.shot = { key, pos, look, fov, subj, other, t: 0, anchor }; this.snap = true;
    return this.shot;
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = this.L, m = g.mode && g.mode !== g.idle ? g.mode : null;
    const portrait = this.w < this.h, wide = portrait ? 1.3 : 1;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = 1000, dof = 0, roll = 0, see = 0, band = 0.25, nearBlur = 1, keyed = false;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; keyed = !!dof; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (m?.k === 'fly') {
      const v = m.veh, D = T.flyCamM * wide * this.zoom * (m.s.space ? 1.25 : 1);
      const yaw = Math.PI - m.bend(m.d + 20);
      this.ryaw = this.snap || this.ryaw === undefined ? yaw : turn(this.ryaw, yaw, 3, dt);
      const tgt = at(v, 0);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 6, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 6, dt); this.pivot.z = tgt.z;
      const fx = Math.sin(this.ryaw), fz = Math.cos(this.ryaw);
      pos = V3(this.pivot.x - fx * D, this.pivot.y + T.flyCamH * wide, this.pivot.z - fz * D);
      look = V3(this.pivot.x + fx * 40, this.pivot.y + 1, this.pivot.z + fz * 40);
      this.yaw = this.ryaw;
      fov += 5 + T.speedFovDeg * clamp((m.v - m.pace) / (m.pace * 0.4), 0, 1) * this.opts.motion;
      roll = -m.steer * 0.08 * this.opts.motion;
      this.shot = null;
    } else if (m && ROAD.has(m.k)) {
      const v = m.veh || p;
      const [d, h, ahead] = m.s.wagon ? [T.wagonCamM, T.wagonCamH, 14] : m.s.flares ? [4.2, 1.7, 7] : m.s.chase ? [m.C.town ? 10.5 : 11, m.C.town ? 3.8 : 4.2, 3] : m.k === 'drive' ? [8, 3.2, 12] : [8, 4, 8];
      if (this.lookT > 1.5) this.orbit = damp(this.orbit, 0, 2, dt);
      const yaw = Math.PI - m.bend(m.d + 6) - m.steer * 0.12;
      this.ryaw = this.snap || this.ryaw === undefined ? yaw : turn(this.ryaw, yaw, 3, dt);
      const a = this.ryaw + this.orbit, D = d * wide * this.zoom;
      const tgt = V3(v.x, L.height(v.x, v.z), v.z);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 10, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 6, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 14, dt);
      const fx = Math.sin(a), fz = Math.cos(a);
      const sh = m.s.wagon && !portrait ? T.wagonCamSideM : m.k === 'march' ? 1.5 : m.s.chase && !m.C.town ? 1.5 : 0;
      pos = V3(this.pivot.x - fx * D - fz * sh, this.pivot.y + h * wide + (this.pitch - 0.2) * 4, this.pivot.z - fz * D + fx * sh);
      pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1.2);
      look = V3(this.pivot.x + fx * ahead, 0, this.pivot.z + fz * ahead); look.y = lerp(this.pivot.y, L.height(look.x, look.z), 0.6) + (m.s.wagon ? 1.8 : 1.2);
      if (m.k === 'trek') see = 1;
      if (m.camp) { pos = V3(v.x + 9, v.y + 3, v.z + 7); look = at(v, 1.5); k = 2; }
      else if (this.R.q.dof > 1) { dof = T.dofFarK; band = T.dofFarBand; nearBlur = 0; this.dofAt = Math.max(6, pos.distanceTo(this.pivot)); }
      this.yaw = this.ryaw;
      fov += T.speedFovDeg * clamp((m.v - m.pace) / (m.pace * 0.6) + (m.surge || 0) * 0.3, 0, 1) * this.opts.motion;
      this.shot = null;
    } else if (m?.k === 'rite') {
      const fixed = L.cams?.[m.skin] || L.cams?.rite || (p.pose === 'lie' && L.bedCams?.[0]);
      if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); }
      else if (m.skin === 'plow') { pos = V3(p.x + 5, p.y + 2, p.z + 2); look = V3(p.x, p.y + 1, p.z - 2.2); }
      else if (m.skin === 'rope' && this.st.tagged.lower) {
        // from beside the slope, taking in both the wagon and the man on the rope
        const w = this.st.tagged.lower.position; look = V3(lerp(p.x, w.x, 0.75), lerp(p.y, w.y, 0.75) + 1.2, lerp(p.z, w.z, 0.75));
        const far = 11 + Math.abs(w.z - p.z) * 0.6; pos = V3(look.x + far, look.y + 4.5, look.z - far * 0.25); pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 2);
      } else if (g.drag) { const o = g.drag.o; look = V3((p.x + o.x) / 2, p.y + 0.7, (p.z + o.z) / 2); pos = V3(look.x + 1.8, look.y + 0.8, look.z + 3.2); }
      else {
        if (!this.rshot || this.rshot.m !== m) {
          const o = g.actors.find(a => a !== p && !a.hidden && dist2(a, p) < 4);
          const c = o ? { x: (p.x + o.x) / 2, y: p.y, z: (p.z + o.z) / 2, pose: p.pose, id: p.id } : p;
          const face = o ? Math.atan2(o.x - p.x, o.z - p.z) + Math.PI / 2 : p.yaw;
          const e = this.eye(p), q = this.frame(c, face, (L.indoor ? 3 : 4.5) * wide, e + 0.3, 1, g.actors.filter(a => !a.hidden && a !== p && a !== o), [0.5, -0.5, 0, 1.2, -1.2, 2, 3.1]);
          this.rshot = { m, pos: q, look: at(c, e * 0.7) };
        }
        pos = this.rshot.pos; look = this.rshot.look;
      }
      fov = 50 * (portrait ? 1.25 : 1); k = 3; this.shot = null;
      dof = T.dofTaskK; band = 0.6; nearBlur = 0.5; this.dofAt = Math.max(1.5, pos.distanceTo(look));
    } else if (!m && (g.talk || g.choice || g.cam || (!g.explore && (this.shot || !g.done)) ) && !(g.explore && !g.talk)) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(s.subj ? 0.1 : 0.06, s.t * 0.01) * this.opts.motion); look = s.look;
      if (g.cam?.k === 'land' && this.st.tagged.ship) { const q = this.st.tagged.ship.position; look = V3(q.x, 26 + (this.shipH || 0) * 0.85, q.z); } fov = s.fov * (portrait ? 1.35 : 1);
      if (s.subj) { dof = T.dofTalkK; keyed = true; this.dofAt = pos.distanceTo(look); }
      else if (s.anchor && !g.cam && pos.distanceTo(s.anchor) < 14) { dof = T.dofGroupK; band = 0.6; nearBlur = 0.6; this.dofAt = Math.max(1.5, pos.distanceTo(s.anchor)); }
      if (s.anchor) this.focus.copy(s.anchor);
    } else {
      if (this.shot) { this.shot = null; this.snap = true; this.yaw = p.yaw; }
      if (this.autoYaw != null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (m?.k === 'duel' && this.lookT > 0.8) { const f = m.alive.sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (f && dist2(f, p) > 1.5) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), 1.5, dt); }
      else if (this.lookT > T.camAutoDelayS && p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 1.8) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (m?.k === 'duel' ? 6 : m?.k === 'sneak' ? (L.indoor ? 4.2 : 6.5) : L.indoor ? T.camIndoorM : T.camDistM) * wide * this.zoom;
      const h = (this.figs.get(p.id)?.height || 1.7) * 0.9, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.pitch + (m ? (L.indoor ? 0.2 : 0.15) : 0), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sh = m ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 18, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 18, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = this.clampCam(this.pivot, V3(this.pivot.x - fx * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist));
      look = V3(this.pivot.x + fx * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      see = L.indoor ? 0 : 1;
      // in play only the far distance softens
      if (!m || this.R.q.dof > 1) { dof = T.dofFarK; band = T.dofFarBand; nearBlur = 0; this.dofAt = Math.max(3, pos.distanceTo(this.pivot)); }
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.8;
    }
    U.uSee.value.set(p.x, p.y + 1.1, p.z, see);
    if (this.snap) { this.cut = this.dofCut = true; this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, q = T.shakeM * s; cam.position.x += Math.sin(t * 1.1) * q; cam.position.y += Math.sin(t * 1.3 + 1) * q; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture aside to leave room for a panel
    const ui = this.cine || this.noUi ? 0 : m?.k === 'rite' ? 1 : g.choice && !m ? 2 : 0, wideUi = this.w / this.h >= 1.2 && this.w >= 560;
    const ox = wideUi && ui ? (ui === 1 ? 0.13 : 0.2) : 0, oy = !wideUi && ui ? (ui === 2 ? 0.12 : 0.14) : portrait && m && !this.cine && !this.noUi && m.k !== 'rite' ? 0.04 : 0;
    this.ox = this.cut ? ox : damp(this.ox || 0, ox, 6, dt); this.oy = this.cut ? oy : damp(this.oy || 0, oy, 6, dt); this.cut = false;
    if (Math.abs(this.ox) + Math.abs(this.oy) > 0.002) cam.setViewOffset(this.w, this.h, this.ox * this.w, this.oy * this.h, this.w, this.h); else if (cam.view?.enabled) cam.clearViewOffset();
    if (this.dofCut) { this.dof = dof; this.dofCut = false; }
    this.dof = damp(this.dof, dof, 8, dt); if (dof) { this.dofBand = band; this.dofNear = nearBlur; }
    if (this.R.keyCol) {
      this.keyK = damp(this.keyK ?? 0.5, this.shot?.subj || keyed ? 1 : this.shot ? 0.8 : 0.45, 6, dt);
      actorLook.key.value.copy(this.R.keyCol).multiplyScalar(this.R.keyBase * this.keyK);
    }
  }

  render(g, dt) {
    if (this.g !== g || !this.root || g.L !== this.L) return;
    this.time += dt;
    this.place(dt); this.camera(dt);
    const R = this.R, G = R.post.grade, m = g.mode, fl = this.opts.flash;
    this.st.update(dt); this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    const line = g.talk?.l || g.bark;
    this.shiftV = damp(this.shiftV, line?.fx === 'radio' ? 0.7 : g.slowT > 0 ? 0.4 : 0, 4, dt);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    // a flare lifts the whole exposure
    this.flareV = Math.max(0, this.flareV - dt * 1.5);
    this.flareK = damp(this.flareK || 0, this.flareV > 0.5 ? 1 : 0, 6, dt);
    if (this.st.look) { G.uExp.value = (this.st.look.exp ?? 1) * (1 + this.flareK * 0.15); R.sun.intensity = R.sunBase * (1 + this.flareK * 1.6); }
    const low = m && m.hp !== undefined && m.hp < 30 ? 0.25 : 0;
    const fast = m && (m.k === 'fly' || m.k === 'drive') && m.v > m.pace * 1.2 ? 0.03 * this.opts.motion : 0;
    G.uFx.value.set(fast, Math.max(this.hurtV * 0.7, low) * Math.max(0.3, fl), this.flashV * fl * 0.6, Math.max(this.fade, g.dark));
    G.uDof.value.set(this.dofAt, this.dof, this.dofBand ?? 0.25, this.dofNear ?? 1);
    R.render(dt, this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
