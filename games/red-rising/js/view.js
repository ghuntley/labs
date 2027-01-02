// Draws the simulation: scenery, people, mounts, gear, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Stage, loadRelief } from './gfx/stage.js';
import { Figure, loadBody, loadClips, trimBodies, POSES, LIB, look as actorLook } from './gfx/actors.js';
import { Beast, loadBeast } from './gfx/beasts.js';
import { model, instance, trimModels, forgetModels } from './gfx/kit.js';
import { sweep } from './gfx/assets.js';
import { U } from './gfx/materials.js';
import { Contacts } from './gfx/dressing.js';
import { dress, CROWDS, peerLook } from './cast.js';
import { T } from './tuning.js';
import { ROAD } from './journey.js';
import { Game } from './sim.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (a, h = 0) => V3(a.x, a.y + h, a.z);
const LOW = { ground: 0.5, lotus: 0.48, kneel: 0.68, seated: 0.72, table: 0.72, lie: 0.2, crawl: 0.4, wade: 0.95, ride: 1.5 };
const tmp = V3(), tmp2 = V3();
export const ready = loadRelief;
const SPARK = { fists: 0xffe0c0, club: 0xd8c0a0, blade: 0xffc070, razor: 0xa0d0ff };

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.st = new Stage(this.R, this.fx); this.contacts = new Contacts(this.R.scene);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.B = {}; this.K = {}; this.A = {}; this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.beasts = []; this.movers = []; this.peerFigs = new Map(); this.peers = [];
    this.yaw = Math.PI; this.pitch = 0.18; this.zoom = 1; this.lookT = 9; this.time = 0; this.fade = 1; this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.shiftV = 0; this.dof = 0; this.dofAt = 5; this.fov = 55;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.voice = null; this.n = 0;
    this.ringGeo = new THREE.TorusGeometry(1, 0.035, 8, 48);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.25).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(q) { const was = this.R.q; this.R.setQuality(q); this.fx.k = this.R.q.fx; if (was.pom !== this.R.q.pom || was.detail !== this.R.q.detail) { forgetModels(); this.K = {}; } }
  get crowdMax() { return { min: 4, low: 8, medium: 14, high: 22, ultra: 32 }[this.R.level] || 10; }
  dressOf(g, a) { const d = dress(a.who, a.body, g.ch, g.scene.set); if (a.dye !== undefined) d.dye = a.dye; if (a.scale) d.scale = a.scale; return d; }
  crowdOf(g) { return g.scene.crowd && g.L.crowd.length ? CROWDS[g.scene.crowd] || CROWDS.gold : null; }

  // ---------------------------------------------------------------- loading
  // Everything a scene will call for, found by walking a copy of it through each game.
  needs(g) {
    const bodies = new Set(), models = new Set(), beasts = new Set();
    const see = (q, a) => {
      if (a.beast) beasts.add(a.beast); else bodies.add(this.dressOf(q, a).body);
      if (a.horse) beasts.add(a.horse);
      if (a.gear) models.add(a.gear);
      if (a.shield) models.add('shield');
    };
    const scan = q => { for (const a of q.actors) see(q, a); for (const pr of q.mode?.props || []) models.add(pr.m); if (q.mode?.items?.length) models.add('cache'); };
    scan(g);
    const probe = new Game(g.scene, { ch: g.ch, quick: 4, skipBarks: true });
    const walk = steps => { for (const s of steps) {
      if (s.t === 'explore') s.spots.forEach(p => walk(p.steps));
      if (s.t !== 'play') continue;
      probe.L = probe.home || probe.L; probe.startPlay(s);
      const m = probe.mode;
      if (m.k === 'fight') for (let w = 0; w < m.waves; w++) { m.wave = w; m.spawn(); scan(probe); }
      scan(probe); probe.endPlay(); probe.actors.forEach(a => { a.hidden = false; });
    } };
    walk(g.scene.steps);
    for (const b of g.L.beasts) beasts.add(b.k);
    for (const t of g.L.traffic || []) models.add(t[0]);
    if (g.L.flyers) bodies.add('lancer');
    const C = this.crowdOf(g); if (C) C.bodies.forEach(b => bodies.add(b));
    return { bodies: [...bodies], models: [...models], beasts: [...beasts] };
  }
  async preload(g) {
    const { bodies, models, beasts } = this.needs(g);
    await Promise.all([loadClips(), loadRelief(), ...bodies.map(async b => { this.B[b] = await loadBody(b); }), ...models.map(async m => { this.K[m] = await model(m); }), ...beasts.map(async b => { this.A[b] = await loadBeast(b); }),
      ...[...new Set(g.L.items.filter(i => !i.prim).map(i => i.m))].map(m => model(m))]);
  }
  async load(g) {
    this.clear();
    if (this.lean) { sweep(3); trimModels(3, 12e6); for (const n of trimBodies(3, 10)) { delete this.B[n]; delete this.B['?' + n]; } }
    await this.preload(g);
    if (!await this.st.build(g.L, g.mood)) return false;
    this.g = g; this.L = g.L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.yaw = g.p.yaw; this.pitch = 0.2; this.snap = true; this.shot = null; this.rshot = null; this.n = 0; this.orbit = 0; this.blaze = false; this.carry = null; this.boltT = 4; this.lastSpk = null;
    const r = rng(g.L.seed), C = this.crowdOf(g);
    const list = !C ? [] : g.L.room?.seats ? g.L.crowd.slice(0, this.crowdMax) : g.L.crowd.slice().sort((a, b) => Math.hypot(a.x - g.p.x, a.z - g.p.z) - Math.hypot(b.x - g.p.x, b.z - g.p.z)).slice(0, this.crowdMax);
    for (const c of list) {
      const f = new Figure(this.B[r.pick(C.bodies)], { dye: r.pick(C.dyes), shadow: this.R.q.detail > 0 });
      f.root.position.set(c.x, c.y ?? g.L.floorAt(c.x, c.z), c.z); f.root.rotation.y = c.yaw; this.root.add(f.root);
      const o = { f, x: c.x, z: c.z, hx: c.x, hz: c.z, yaw: c.yaw, walk: c.walk, tx: c.x, tz: c.z, wait: r() * 4, clip: c.clip || (c.walk ? null : r.pick(C.clips)) };
      if (o.clip === 'stand' && f.def.female) o.clip = 'standF';
      o.still = !!c.keep;
      f.update(0.1, { clip: o.clip, far: true }); this.crowd.push(o);
    }
    for (const b of g.L.beasts.slice(0, this.crowdMax < 10 ? 2 : 8)) {
      const o = new Beast(this.A[b.k], { shadow: this.R.q.detail > 0 }); o.graze = !!b.graze; o.root.position.set(b.x, b.y, b.z); o.root.rotation.y = b.yaw; o.update(0.1, 0); this.root.add(o.root); this.beasts.push(o);
    }
    (g.L.flyers || []).forEach(([x, y, z], i) => { const f = new Figure(this.B.lancer, { dye: [0xc8a040, 0xa02a20, 0x2a4a9a, 0xe0e0e0][i % 4], shadow: false }); this.root.add(f.root); this.movers.push({ f, o: f.root, x, y, z, r: 18 + i * 6, sp: 0.25 + i * 0.05, ph: i * 2 }); });
    (g.L.traffic || []).forEach(([m, x, y, z, rad], i) => this.movers.push({ o: this.prop(m), x, y, z, r: rad, sp: 0.06 + i * 0.02, ph: i * 2.5 }));
    return true;
  }
  dropFig(f) { f.mount?.dispose(); if (!f.isBeast) f.dispose(); else f.b.dispose(); }
  clear() {
    for (const f of this.figs.values()) this.dropFig(f);
    for (const c of this.crowd) c.f.dispose();
    for (const b of this.beasts) b.dispose();
    for (const m of this.movers) m.f?.dispose();
    for (const f of this.peerFigs.values()) this.dropFig(f);
    this.figs.clear(); this.objs.clear(); this.peerFigs.clear(); this.crowd = []; this.beasts = []; this.movers = [];
    this.contacts.begin(0); this.contacts.end(); this.root?.removeFromParent(); this.root = null; this.g = null; this.st.clear();
  }

  // ---------------------------------------------------------------- figures and props
  lazy(store, name, load) {
    if (store[name]) return store[name];
    if (!store['?' + name]) { store['?' + name] = 1; load(name).then(b => { store[name] = b; }).catch(() => {}); }
    return null;
  }
  prop(m, parent = this.root) { const o = this.K[m] ? instance(this.K[m]) : new THREE.Group(); parent.add(o); return o; }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f) return f;
    if (a.beast) {
      const def = this.lazy(this.A, a.beast, loadBeast); if (!def) return null;
      const b = new Beast(def, { scale: a.beast === 'bear' ? 1.3 : 1 }); this.root.add(b.root);
      f = { isBeast: true, b, root: b.root, height: b.height }; this.figs.set(a.id, f); return f;
    }
    const d = this.dressOf(this.g, a), def = this.lazy(this.B, d.body, loadBody);
    if (!def) return null;
    f = new Figure(def, d); f.glow0 = d.glow || 0; f.breathT = Math.random() * 3; f.body = a.body;
    this.root.add(f.root); this.figs.set(a.id, f);
    return f;
  }
  // Seat a figure on its mount, or set it back on its feet.
  mount(f, kind, scale = 1) {
    if ((f.mountKind || null) === (kind || null)) return f.mount;
    if (f.mount) { this.root.add(f.root); f.root.scale.setScalar(1); f.mount.dispose(); f.mount = null; }
    f.mountKind = null;
    if (!kind) return null;
    const def = this.lazy(this.A, kind, loadBeast); if (!def) return null;
    f.mount = new Beast(def, { scale }); f.mountKind = kind; this.root.add(f.mount.root); f.mount.seat(f);
    return f.mount;
  }
  gear(f, kind, shield) {
    const key = (kind || '') + (shield ? '+' : '');
    if (f.gearKind === key) return;
    if (kind && !this.lazy(this.K, kind, model)) return;
    for (const o of f.gear || []) o.removeFromParent();
    f.gearKind = key; f.gear = []; f.held = kind;
    if (kind) {
      const o = this.prop(kind, f.bone('handR')); f.gear.push(o);
      if (kind === 'cube' || kind === 'scanner') { o.position.set(-0.1, -0.06, 0.03); o.scale.setScalar(kind === 'cube' ? 1.1 : 1.2); }
      else { o.position.set(-0.08, -0.02, 0.02); o.rotation.x = Math.PI / 2; if (kind === 'knife') o.scale.setScalar(1.2); }
    }
    if (shield) { const o = this.prop('shield', f.bone('faL')); o.position.set(0.14, 0.06, 0); f.gear.push(o); }
  }

  animate(f, a, dt, g) {
    const line = g.talk?.l || g.bark, talking = !!line && !line.n && !line.fx && line.w === a.who && (g.talk ? g.speaker === a : true);
    const s = f.s ||= {};
    s.speed = a.speed; s.clip = null; s.clipT = undefined; s.pose = null; s.k = a.k || 0; s.ph = a.ph; s.act = a.act; s.actT = a.actT; s.slow = a.slow; s.key = a.key; s.move = a.move; s.wind = a.wind; s.combat = a.combat; s.crouch = a.crouch; s.air = !!a.air; s.fists = !!a.fists; s.lean = 0;
    s.talk = talking && !(g.talk && g.talk.t > g.talk.dur); s.emo = talking ? line.e : a.emo || (a.combat ? 'fierce' : g.parley && g.parley.s.with === a.who ? 'calm' : null);
    s.voice = s.talk && this.voice ? this.voice() : undefined; s.look = 0; s.pitch = 0; s.shut = false; s.walk = null;
    if (a.pose) {
      if (POSES[a.pose]) s.pose = a.pose;
      else if (a.pose === 'table' && s.talk) s.clip = 'tableSay';
      else if (a.pose === 'seated' && f.def.female) s.clip = 'seatedF';
      else if (LIB.clips[a.pose]) s.clip = a.pose;
      if (s.pose === 'ground' || s.pose === 'kneel') s.k = s.talk ? 0.5 : a.k || 0;
      if (s.pose === 'offer') s.k = 1;
      if (s.pose === 'ride' && f.mount) s.ph = f.mount.ph;
    }
    if (a.jump && !a.horse) { s.clip = 'jump'; s.clipT = 0.35; }
    if (a.act === 'down' && a.slow && a.actT > 1) s.shut = true;
    if (a.me && g.mode?.tired && a.speed > 1 && !a.horse) s.lean = 0.15;
    // eyes on whoever is speaking
    const other = g.talk ? (a === g.speaker ? this.shot?.other : g.speaker) : g.choice && a !== g.p ? g.p : null;
    if (other && other !== a && !a.act && a.speed < 0.5) {
      s.look = clamp(wrap(Math.atan2(other.x - a.x, other.z - a.z) - a.yaw), -1.1, 1.1);
      const dy = other.y - a.y; if (Math.abs(dy) > 1.5) s.pitch = clamp(-Math.atan2(dy, dist2(a, other)), -0.5, 0.5);
    }
    const d = Math.hypot(a.x - this.camPos.x, a.z - this.camPos.z);
    s.far = d > 14;
    f.acc = (f.acc || 0) + dt;
    if (d > 45 && f.init && (f.skip = ((f.skip || 0) + 1) % 3)) return;
    f.update(f.acc, s); f.acc = 0;
    f.u.uFx.value.w = damp(f.u.uFx.value.w, f.glow0 + (a.glow || 0) * 1.2 + (a.st === 'wind' ? 0.25 : 0), 8, dt);
    if (g.L.snowy && d < 12 && this.R.q.fx > 0.4 && (f.breathT -= dt * (1 + a.speed * 0.3)) < 0) {
      f.breathT = 2.5 + Math.random() * 1.5; f.worldOf('head', tmp); tmp2.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); tmp.addScaledVector(tmp2, 0.15); this.fx.breath(tmp, tmp2);
    }
  }

  objFor(pr) {
    let o = this.objs.get(pr);
    if (!o) { o = this.prop(pr.m); this.objs.set(pr, o); o.rotation.order = 'YXZ'; }
    return o;
  }
  tilt(o, x, z, yaw, len = 1.2) {
    const L = this.L, fx = Math.sin(yaw) * len, fz = Math.cos(yaw) * len;
    o.rotation.y = yaw; o.rotation.x = -Math.atan2(L.height(x + fx, z + fz) - L.height(x - fx, z - fz), len * 2);
  }
  // A light that travels with the player underground.
  carryLight(color, i, range) {
    if (!this.carry || this.R.lights !== this.carry) this.R.setLights(this.carry = [{ pos: V3(), color, i, range, quiet: true }, ...this.R.lights]);
    return this.carry[0].pos;
  }

  place(dt) {
    const g = this.g, L = this.L, m = g.mode || g.after, live = new Set(), p = g.p;
    const thin = this.crowdMax < 10, dust = L.snowy ? 0xe8eef8 : L.under ? 0x8a5a40 : 0x8a7a68;
    g.actors.forEach((a, i) => {
      let f = this.figs.get(a.id);
      if (a.hidden) { if (f) { (f.mount?.root || f.root).visible = false; live.add(a.id); } return; }
      if (thin && a.role === 'wing' && i % 2) return;
      if (f && !f.isBeast && f.body !== a.body) { this.dropFig(f); this.figs.delete(a.id); }
      f = this.figFor(a); if (!f) return; live.add(a.id);
      if (f.isBeast) { f.root.visible = true; f.root.position.set(a.x, a.y, a.z); this.tilt(f.root, a.x, a.z, a.yaw); f.b.update(dt, a.speed); return; }
      const mt = this.mount(f, a.horse, a.pony ? 0.75 : 1);
      if (mt) {
        mt.root.visible = !(a.me && this.hideHero); mt.root.position.set(a.x, a.y, a.z); this.tilt(mt.root, a.x, a.z, a.yaw);
        if (a.jump) mt.root.rotation.x += clamp(-(g.mode?.hopV || 0) * 0.04, -0.3, 0.3);
        mt.update(dt, a.speed);
        if (a.speed > 6 && !a.jump && Math.random() < dt * 10 * this.fx.k) this.fx.emit(a.x, a.y + 0.2, a.z, { soft: true, k: 1, color: dust, a: 0.25, vy: 0.8, life: 0.9, s0: 0.3, s1: 1.3, drag: 2 });
      } else {
        f.root.visible = !(a.me && this.hideHero);
        f.root.position.set(a.x, a.y + (a.air ? Math.sin(this.time * 1.6 + a.id) * 0.08 : 0), a.z);
        f.root.rotation.set(0, a.yaw, a.pose === 'fly' ? -(a.k || 0) * 0.6 : 0, 'YXZ');
        if ((a.air || a.pose === 'fly' || a.pose === 'hover') && Math.random() < dt * 30) this.fx.emit(a.x, a.y + (a.pose === 'fly' ? 0.8 : 0), a.z + (a.pose === 'fly' ? 1 : 0), { color: 0xffc060, i: 3, vy: a.pose === 'fly' ? 0 : -2, life: 0.25, s0: 0.35, s1: 0 });
      }
      this.gear(f, a.gear || null, a.shield && !a.dead);
      this.animate(f, a, g.stopT > 0 ? 0 : dt, g);
    });
    for (const [id, f] of this.figs) if (!live.has(id)) { this.dropFig(f); this.figs.delete(id); }

    const props = [...g.props, ...(m?.props || [])];
    for (const pr of props) {
      const o = this.objFor(pr); o.visible = !pr.hide; if (pr.hide) continue; o.position.set(pr.x, pr.y, pr.z); this.tilt(o, pr.x, pr.z, pr.yaw, 2.2);
      if (m?.v > 3) { o.position.y += Math.sin(this.time * 23) * 0.02; o.rotation.z = -m.steer * 0.05; if (Math.random() < dt * 14 * this.fx.k) this.fx.emit(pr.x, pr.y + 0.4, pr.z + 3, { soft: true, k: 1, color: dust, a: 0.25, vy: 1, life: 1.2, s0: 0.6, s1: 2.4 }); }
    }
    for (const [pr, o] of this.objs) if (!props.includes(pr) && !pr.keep) o.visible = false;
    if (L.under && !L.seat) this.carryLight(0xffd0a0, 16, 22).set(p.x + (m?.veh ? 0 : 1.5), p.y + (m?.k === 'drop' ? -1 : 4), p.z + (m?.veh ? -10 : m?.k === 'drop' ? 3 : 2));

    if (m && ROAD.has(m.k)) this.roadFx(m, dt, dust);
    const M = g.mode;
    if (M?.k === 'sneak') {
      for (const t of M.open) this.fx.decal('t' + t.i, t.x, t.y, t.z, 1.2, t.k, 0xffc060, t.k > 0 ? 0 : 2);
      for (const a of M.crew) if (a.role === 'guard') { const len = T.sightM * 0.8; this.fx.decal('g' + a.id, a.x + Math.sin(a.yaw) * len / 2, a.y + 0.05, a.z + Math.cos(a.yaw) * len / 2, 2.2, a.see ? 1 : 0, a.see ? 0xc02010 : a.lureT > 0 ? 0x3060a0 : 0x604018, 1, a.yaw, len); }
      for (const [x, z] of L.cover || []) if (Math.hypot(x - p.x, z - p.z) < 25) this.fx.decal('c' + x + z, x, L.floorAt(x, z), z, T.coverM, 0, 0x183a50, 2);
      if (M.lure) this.fx.decal('lure', M.lure.x, M.lure.y, M.lure.z, 1.5, 0, 0x60a0ff, 2);
    }
    if (M?.k === 'fight') {
      for (const a of M.alive) if (a.st === 'wind') {
        const u = a.stT / a.wind, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        if (a.mv === 'slam') this.fx.decal('w' + a.id, a.tx, a.y, a.tz, a.rad, u, 0xff6020, 0);
        else if (a.mv === 'charge') this.fx.decal('w' + a.id, a.x + fx * T.chargeM / 2, a.y, a.z + fz * T.chargeM / 2, 1.3, u, 0xff3020, 1, a.yaw, T.chargeM);
        else if (a.mv !== 'volley') this.fx.decal('w' + a.id, a.x + fx * 1.5, a.y, a.z + fz * 1.5, 0.9, u, 0xff3020, 1, a.yaw, 3);
      }
      for (const z of M.zones) if (!z.hit && z.t > 0) this.fx.decal('z' + z.id, z.x, z.y, z.z, z.r, z.t / z.warn, 0xffc040, 0);
      p.glow = M.fury >= 100 ? 0.25 : M.counter > 0 ? 0.15 : 0;
    } else p.glow = 0;
    if (M?.k === 'rite') this.riteFx(M, dt);
    const drill = this.st.tagged.drill;
    if (drill) {
      const on = M?.k === 'drill', k = on ? (M.pushing ? 1 : 0.4) : 0.1;
      drill.rotation.y = on ? damp(drill.rotation.y, M.x * 0.25, 3, dt) : damp(drill.rotation.y, 0, 2, dt);
      drill.position.y = Math.sin(this.time * 40) * 0.03 * k * this.opts.shake;
      if (on) { this.shake(dt * k * 0.9); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28; this.fx.emit(Math.cos(a) * 14, -86, -6 + Math.sin(a) * 14, { color: 0xff8030, i: 5, vx: Math.cos(a) * 8, vy: 10 + Math.random() * 14, vz: Math.sin(a) * 8, grav: 14, life: 1.4, s0: 0.5, s1: 0 }); } }
    }
    if (g.explore && !g.talk && !g.mode && !this.noMarks) for (const s of g.openSpots) this.fx.decal('s' + s.i, s.x, s.y, s.z, s.npc ? 0.8 : 1.1, 0, s.opt ? 0x70b0ff : 0xffc060, 2);

    if (g.stage.fire && L.blaze && !this.blaze) {
      this.blaze = true; const [x, y, z] = L.blaze;
      if (Math.abs(z) > 100) {
        // a slingBlade drawn in fire on the far hillside
        for (let i = 0; i < 26; i++) { const u = i / 25, bx = u < 0.5 ? 0 : Math.sin((u - 0.5) * 5) * 30, bz = u < 0.5 ? 40 - u * 100 : -10 - Math.cos((u - 0.5) * 5) * 20 + 20; this.fx.emitter('fire', x + bx, y, z + bz, 9); }
        this.fx.emitter('smoke', x, y + 10, z, 10);
      } else for (let i = 0; i < 5; i++) this.fx.emitter('fire', x + (i - 2) * 2.5, y + (i % 2), z, 4);
    }
    if (this.st.look?.lightning && (this.boltT -= dt) < 0) {
      this.boltT = 4 + Math.random() * 7; this.flash(0.35, 0xb0c0ff);
      let q = V3(p.x + (Math.random() - 0.5) * 300, p.y + 200, p.z - 150 - Math.random() * 150);
      for (let i = 0; i < 8; i++) { const n = V3(q.x + (Math.random() - 0.5) * 30, q.y - 30, q.z + (Math.random() - 0.5) * 20); this.fx.beam(q, n, 0xc0d0ff, 0.8, 0.25, 6); q = n; }
    }

    for (const b of this.beasts) { b.root.visible = M?.k !== 'fight'; if (b.root.visible) b.update(dt, 0); }
    for (const mv of this.movers) {
      const a = this.time * mv.sp + mv.ph; mv.o.position.set(mv.x + Math.cos(a) * mv.r, mv.y + Math.sin(a * 2) * 3, mv.z + Math.sin(a) * mv.r); mv.o.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      if (mv.f) { mv.f.update(dt, { pose: 'fly', k: 0.5, far: true }); if (Math.random() < dt * 20) this.fx.emit(mv.o.position.x, mv.o.position.y + 0.8, mv.o.position.z, { color: 0xffc060, i: 4, life: 0.6, s0: 0.5, s1: 0 }); }
    }
    // passers-by
    for (const c of this.crowd) {
      let sp = 0;
      if (c.walk) {
        const d = Math.hypot(c.tx - c.x, c.tz - c.z);
        if (d < 0.3) { c.wait -= dt; if (c.wait <= 0) { const o = L.open(c.hx + (Math.random() - 0.5) * 10, c.hz + (Math.random() - 0.5) * 16); if (!L.blocked(c.x, c.z, o.x, o.z)) { c.tx = o.x; c.tz = o.z; } c.wait = 2 + Math.random() * 5; } }
        else { sp = 1.2; c.yaw = turn(c.yaw, Math.atan2(c.tx - c.x, c.tz - c.z), 5, dt); c.x += (c.tx - c.x) / d * sp * dt; c.z += (c.tz - c.z) / d * sp * dt; c.f.root.position.set(c.x, L.floorAt(c.x, c.z), c.z); c.f.root.rotation.y = c.yaw; }
      }
      const dc = Math.hypot(c.x - this.camPos.x, c.z - this.camPos.z);
      c.f.root.visible = dc > 1.2 && dc < 90 && M?.k !== 'sneak' && !(M?.k === 'fight' && Math.hypot(c.x - M.A.x, c.z - M.A.z) < M.A.r + 2);
      c.acc = (c.acc || 0) + dt;
      if (c.f.root.visible && c.acc > (c.still ? 0.2 : dc > 25 ? 0.1 : 0.03)) { c.f.update(c.acc, { speed: sp, clip: c.clip, far: true }); c.acc = 0; }
    }
    this.placePeers(dt); this.groundShadows(props);
    this.focus.set(p.x, p.y, p.z); U.uPlayer.value.copy(this.focus);
  }

  groundShadows(props) {
    const L = this.L, C = this.contacts, g = this.g;
    C.begin(this.R.sun.castShadow ? 0.4 : 0.6);
    if (!L.seat && !(L.course && L.course.axis !== 'ground')) {
      const put = (x, y, z, w, d, yaw) => { const f = L.course ? L.height(x, z) : L.floorAt(x, z), up = y - f; if (up < 4 && up > -0.5) C.add(x, f + (L.indoor ? 0 : 0.04), z, w, d, yaw, 1 - Math.max(0, up) / 4); };
      for (const a of g.actors) {
        if (a.hidden || (a.me && this.hideHero) || a.pose === 'wade') continue;
        if (a.horse || a.beast) put(a.x, a.y, a.z, 0.8, 1.6, a.yaw);
        else if (a.act === 'down' || a.pose === 'lie') put(a.x, a.y, a.z, 0.7, 1.2, a.yaw);
        else put(a.x, a.y, a.z, 0.6, 0.6, 0);
      }
      for (const pr of props) if (!pr.hide) put(pr.x, pr.y, pr.z, 2.2, 3.6, pr.yaw);
      for (const pr of this.peers) if (pr.rx !== undefined) put(pr.rx, pr.ry - (pr.a === 3 ? 1 : 0), pr.rz, 0.6, pr.a === 3 ? 1.6 : 0.6, pr.yaw);
      for (const b of this.beasts) if (b.root.visible) put(b.root.position.x, b.root.position.y, b.root.position.z, b.height * 0.5, b.height, b.root.rotation.y);
      for (const c of this.crowd) if (c.f.root.visible && !c.still) put(c.x, c.f.root.position.y, c.z, 0.55, 0.55, 0);
    }
    C.end();
  }

  roadFx(m, dt, dust) {
    const g = this.g, p = g.p, on = g.mode === m;
    for (const it of m.items) {
      it.prop ||= { m: 'cache', keep: true };
      const o = this.objFor(it.prop); o.scale.setScalar(1.8); o.visible = !it.got; o.position.set(it.x, it.y + 0.3 + Math.sin(this.time * 3 + it.i) * 0.1, it.z); o.rotation.y = this.time * 1.5;
      if (!it.got && Math.abs(it.d - m.d) < 90 && on) {
        this.fx.decal('i' + it.i, it.x, it.y, it.z, 1.8, 0, 0x60c0ff, 2);
        if (Math.random() < dt * 8) this.fx.emit(it.x + (Math.random() - 0.5) * 2, it.y + 0.3, it.z + (Math.random() - 0.5) * 2, { color: 0x80c8ff, i: 3, vy: 1.5, life: 1.5, s0: 0.08, s1: 0 });
      }
    }
    for (const gt of m.gates) {
      if (!gt.o || gt.o.parent !== this.root) {
        const r = T.gateM * (m.k === 'fly' ? 1.4 : m.k === 'drop' ? 0.55 : 0.8);
        gt.o = new THREE.Mesh(this.ringGeo, this.ringMat); gt.o.scale.setScalar(r); gt.o.position.set(gt.x, gt.y + (m.flat ? r * 0.75 : 0), gt.z);
        if (m.k === 'drop') gt.o.rotation.x = Math.PI / 2; else gt.o.rotation.y = -m.bend(gt.d);
        this.root.add(gt.o);
      }
      gt.o.visible = on && !gt.got && gt.d - m.d < m.pace * 8;
    }
    if (!on) return;
    for (const hz of m.hazards) if (!hz.hit) {
      const u = 1 - hz.t / hz.warn;
      if (m.flat) this.fx.decal('h' + hz.id, hz.x, hz.y + 0.1, hz.z, hz.r, 1 - u, hz.kind === 'bolt' ? 0x80a0ff : 0xff4020, 0);
      else this.fx.glowAt(tmp.set(hz.x, hz.y, hz.z), 0x8090ff, hz.r * (1.5 - u), 0.05, 1.5);
      if (hz.kind === 'rock') this.fx.emit(hz.x, hz.y + u * 10, hz.z, { color: 0x503020, soft: true, k: 1, life: 0.12, s0: 1.2, s1: 1 });
      else if (hz.kind === 'arrow' && u < 0.5) for (let i = 0; i < 2; i++) this.fx.emit(hz.x + (Math.random() - 0.5) * 4, hz.y + u * 30, hz.z - u * 20, { color: 0xffb070, i: 2, vy: -30, vz: 20, life: 0.15, s0: 0.12, s1: 0.05 });
    }
    if (m.gust.st === 'blow') for (let i = 0; i < 2 * this.fx.k; i++) this.fx.emit(p.x - m.gust.dir * 8, p.y + Math.random() * 6 - 1, p.z + (m.k === 'climb' ? Math.random() * 1.5 : (Math.random() - 0.8) * 14), { soft: true, k: 1, color: 0xdde4ee, a: m.k === 'climb' ? 0.07 : 0.14, vx: m.gust.dir * 16, life: 1, s0: 0.4, s1: 1.4 });
    if (m.k === 'foot' && m.v > 4 && m.hop <= 0 && Math.random() < dt * 8) this.fx.puff(at(p, 0.1), { n: 1, color: dust, size: 0.3, a: 0.22, life: 0.6 });
    if (m.k === 'drop' || m.k === 'fly') for (let i = 0; i < 2; i++) {
      const a = Math.random() * 6.28, r = 4 + Math.random() * 10;
      if (m.k === 'drop') this.fx.emit(p.x + Math.cos(a) * r, p.y - 20, Math.sin(a) * 4, { color: 0xff9050, i: 2, vy: 10, life: 1.2, s0: 0.08, s1: 0.05 });
      else this.fx.emit(p.x + Math.cos(a) * r * 2, p.y + Math.sin(a) * r, p.z - 80, { soft: true, k: 1, color: 0x9098a8, a: 0.12, life: 2.5, s0: 6, s1: 8, fin: 3 });
    }
    if (m.surge > 0.2 && Math.random() < dt * 40) this.fx.emit(p.x + (Math.random() - 0.5), p.y + 0.5 + Math.random(), p.z, { color: 0xffa040, i: 2, life: 0.3, s0: 0.25, s1: 0 });
  }

  riteFx(m, dt) {
    const g = this.g, p = g.p, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const front = (side, up, d = 1) => tmp.set(p.x + fx * d - fz * side, p.y + up, p.z + fz * d + fx * side);
    if (m.skin === 'firefly') { const q = front(m.tx * 0.6, 1.5 + m.ty * 0.4, 1); this.fx.glowAt(q, 0xc8ff60, m.inside ? 0.35 : 0.2, 0.05, 5); }
    else if (m.skin === 'scan') { const q = front(m.cx * 0.8, 0.1, 1.8).clone(); this.fx.decal('scan', q.x, q.y, q.z, 0.5, 0.6, m.inside ? 0x60ff90 : 0xff6040, 0); this.fx.glowAt(q, m.inside ? 0x60ff90 : 0xff6040, 0.4, 0.05, 3); }
    else if (m.skin === 'cube' && m.lit >= 0 && Math.random() < dt * 10) this.fx.glowAt(front(0, 1.3, 0.45), [0xff4060, 0x40c0ff, 0xffc040, 0x60ff90][m.lit], 0.3, 0.2, 3);
    else if (m.skin === 'dance' && m.lit >= 0) { const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][m.lit], q = front(d[0] * 1.2, 0, d[1] * 1.2); this.fx.decal('dance', q.x, q.y, q.z, 0.5, 1 - (m.left ?? 1), 0xffa040, 0); }
    else if ((m.skin === 'nerve' || m.skin === 'endure') && m.inside && Math.random() < dt * 15) this.fx.emit(p.x + (Math.random() - 0.5) * 0.8, p.y, p.z + (Math.random() - 0.5) * 0.8, { color: 0xff5030, i: 3, vy: 1, life: 1.2, s0: 0.04, s1: 0 });
    else if (m.skin === 'breath' && p.pose === 'wade' && Math.random() < dt * 4) this.fx.decal('wade', p.x, -1.2, p.z, 0.8 + (this.time % 1), 0, 0x406080, 2);
  }

  placePeers(dt) {
    const seen = new Set(), m = this.g.mode, L = this.L;
    for (const pr of this.peers) {
      seen.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        const def = this.lazy(this.B, this.g.ch < 20 && this.g.ch ? 'redA' : 'soldier', loadBody); if (!def) continue;
        f = new Figure(def, { dye: peerLook(pr.id).dye }); this.root.add(f.root); this.peerFigs.set(pr.id, f);
      }
      // keep a stranger out of the player's own body and off the lens
      let x = pr.x, z = pr.z;
      if (!m?.s.coop) {
        const p = this.g.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < 1.1) { const a = d > 0.05 ? Math.atan2(dx, dz) : p.yaw + 1.6; x = p.x + Math.sin(a) * 1.1; z = p.z + Math.cos(a) * 1.1; }
      }
      const vert = L.course && L.course.axis !== 'ground', y = vert || pr.a === 6 ? pr.y : L.course ? L.height(x, z) : L.floorAt(x, z);
      const mt = this.mount(f, pr.a === 3 ? 'horse2' : null), o = mt ? mt.root : f.root;
      o.visible = !!m?.s.coop || Math.hypot(x - this.camPos.x, z - this.camPos.z) > 1.5;
      o.position.set(x, y, z); o.rotation.y = pr.yaw; pr.rx = x; pr.ry = y + (mt ? 1 : 0); pr.rz = z;
      if (mt) mt.update(dt, pr.speed);
      this.gear(f, pr.a === 4 || pr.a === 7 ? 'sword' : null);
      f.sw = (f.sw || 0) + dt; if (pr.a === 7 && f.sw > 0.6) { f.sw = 0; f.k2 = (f.k2 || 0) + 1; }
      f.update(dt, { speed: pr.speed, pose: mt ? 'ride' : pr.a === 6 ? (L.course?.axis === 'up' ? 'climb' : L.course?.axis === 'down' ? 'drop' : 'fly') : null, k: 0.5, combat: pr.a === 4 || pr.a === 7, act: pr.a === 7 ? 'strike' : pr.a === 5 ? 'down' : null, actT: pr.a === 5 ? 2 : f.sw, key: f.k2, move: f.k2 & 1 ? 'slash' : 'slash2', far: true });
    }
    for (const [id, f] of this.peerFigs) if (!seen.has(id)) { this.dropFig(f); this.peerFigs.delete(id); }
  }

  // ---------------------------------------------------------------- events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = 0xffffff) { this.flashV = Math.max(this.flashV, k); this.R.post.grade.uFlashCol.value.set(c); }
  handle(g, e) {
    if (this.g !== g) return;
    const p = g.p, fx = this.fx, dust = this.L.snowy ? 0xe8eef8 : this.L.under ? 0x8a5a40 : 0x8a7a68;
    const fwd = (d = 0.7, h = 0.6) => V3(p.x + Math.sin(p.yaw) * d, p.y + h, p.z + Math.cos(p.yaw) * d);
    switch (e.type) {
      case 'mood': this.st.setLook(e.m).catch(() => {}); break;
      case 'line': this.n++; break;
      case 'cut': this.snap = true; this.shot = null; break;
      case 'cam': this.shot = null; break;
      case 'sfx':
        if (e.n === 'blast') { this.flash(0.5, 0xffa060); this.shake(0.8); fx.puff(fwd(2, 0.5), { n: 14, color: dust, size: 1.5, speed: 5, life: 1.5 }); fx.wave(fwd(2, 0.2), 0xffa060, 8, 0.5); }
        if (e.n === 'thud' || e.n === 'hit' || e.n === 'slap') this.shake(0.4);
        if (e.n === 'zap') { this.flash(0.3, 0x80c0ff); this.shake(0.3); fx.burst(at(p, 1.2), { n: 24, color: 0x80c0ff, speed: 4 }); }
        if (e.n === 'crack') { this.shake(0.4); fx.puff(fwd(6, 0.2), { n: 14, color: dust, size: 2, speed: 4 }); }
        if (e.n === 'sizzle' || e.n === 'clang') fx.burst(fwd(0.6, 1.1), { n: 20, color: 0xffa040, speed: 4 });
        if (e.n === 'chime') fx.burst(at(p, 1.2), { n: 24, color: 0xffd060, speed: 3, life: 1.2, grav: 1 });
        if (e.n === 'howl') fx.wave(at(p, 0.2), 0xff6040, 10, 0.9, 2);
        break;
      case 'play': case 'explore': case 'retry': this.snap = true; this.shot = null; if (!ROAD.has(g.mode?.k)) this.yaw = p.yaw; if (e.type === 'retry') this.fade = 0.8; break;
      case 'cleared': this.shot = null; break;
      case 'hurt': this.hurtV = Math.min(1, 0.4 + e.n / 25); this.shake(0.45); this.figs.get(p.id)?.hit?.(0.6); if (e.kind === 'bump' || e.kind === 'crash') fx.puff(at(p, 0.5), { n: 8, color: dust, size: 0.8, speed: 3 }); if (e.kind === 'gas') { this.flash(0.4, 0xff7020); this.shake(0.8); } break;
      case 'tumble': this.shake(0.6); this.fade = 0.6; break;
      case 'heave': fx.puff(at(p, 1.8), { n: e.perfect ? 4 : 2, color: dust, size: 0.3 }); break;
      case 'pick': fx.burst(V3(e.x, e.y + 0.6, e.z), { n: 16, color: 0x80c8ff, speed: 4, grav: 2, life: 0.7 }); break;
      case 'gate': fx.burst(at(p, 1), { n: 16, color: 0xffd080, speed: 5, grav: 1 }); break;
      case 'jump': case 'land': fx.puff(at(p, 0.1), { n: e.type === 'land' ? 6 : 3, color: dust, size: e.k === 'ride' ? 1 : 0.5 }); break;
      case 'burst': fx.puff(at(p, 0.2), { n: 6, color: dust, size: 0.6, speed: 2 }); break;
      case 'impact': {
        const q = V3(e.x, e.y + 0.5, e.z);
        if (e.kind === 'bolt') { fx.beam(V3(e.x + 3, e.y + 40, e.z), q, 0xa0c0ff, 0.25, 0.25, 8); fx.glowAt(q, 0xa0c0ff, 6, 0.3, 5); fx.burst(q, { n: 20, color: 0xa0c0ff, speed: 8 }); this.R.flashLight(q, 0xa0c0ff, 60, 25, 0.3); }
        else if (e.kind === 'rock') fx.puff(q, { n: 12, color: dust, size: 3, speed: 5, life: 1.6, a: 0.5 });
        else { fx.puff(q, { n: 8, color: dust, size: 1, speed: 3 }); fx.burst(q, { n: 10, color: 0xffb070, speed: 4 }); }
        this.shake(0.25); break;
      }
      case 'aid': case 'furyReady': fx.burst(at(p, 1), { n: 16, color: e.type === 'aid' ? 0xffb060 : 0xff4020, speed: 2, grav: -1, life: 1 }); break;
      case 'hit': case 'kill': case 'clash': {
        const q = V3(e.x, e.y + 1.2, e.z), big = e.type === 'kill' || e.heavy, c = SPARK[e.arm] || 0xffe0c0;
        this.figs.get(e.a.id)?.hit?.(e.type === 'clash' ? 0.4 : 1);
        fx.burst(q, { n: e.type === 'clash' ? 4 : big ? 22 : 10, color: c, speed: big ? 7 : 5, dir: { x: Math.sin(p.yaw), y: 0, z: Math.cos(p.yaw) } });
        if (e.type !== 'clash') { this.shake(e.type === 'kill' ? 0.5 : e.heavy ? 0.35 : 0.18); if (big) fx.glowAt(q, c, 1.6, 0.12, 3); }
        if (e.type === 'kill' && !e.yields) fx.puff(V3(e.x, e.y + 0.2, e.z), { n: 6, color: dust, size: 0.8, speed: 2 });
        break;
      }
      case 'block': case 'break': fx.burst(V3(e.x, e.y + 1.3, e.z), { n: e.type === 'break' ? 30 : 10, color: 0xc0e0ff, speed: 6 }); this.shake(e.type === 'break' ? 0.4 : 0.1); break;
      case 'perfect': fx.wave(at(p, 0.15), 0x80d0ff, 5, 0.4, 2); fx.burst(at(p, 1.1), { n: 10, color: 0x80d0ff, speed: 3, grav: 0 }); this.shiftV = 0.7; break;
      case 'slam': { const q = V3(e.x, e.y + 0.2, e.z); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; fx.emit(q.x, q.y, q.z, { soft: true, k: 1, color: dust, a: 0.4, vx: Math.cos(a) * e.r * 2.5, vz: Math.sin(a) * e.r * 2.5, vy: 1, drag: 3, life: 0.9, s0: 0.6, s1: 1.8 }); } fx.burst(q, { n: 16, color: 0xffa060, speed: 7 }); this.shake(0.5); break; }
      case 'bolt': { const q = V3(e.x, e.y, e.z); fx.beam(V3(e.x, e.y + 25, e.z), q, 0xffc040, 0.3, 0.25, 6); fx.burst(q, { n: 16, color: 0xffc040, speed: 7 }); this.shake(0.3); break; }
      case 'fury': { const q = at(p, 1); fx.wave(at(p, 0.2), 0xff3020, T.furyM * 2, 0.6, 4); fx.wave(at(p, 0.8), 0xff6030, T.furyM * 1.4, 0.45, 3); fx.burst(q, { n: 50, color: 0xff4020, speed: 14, grav: 0, life: 0.6, size: 0.1 }); this.flash(0.25, 0xff3020); this.shake(0.7); this.R.flashLight(q, 0xff3020, 60, 20, 0.5); break; }
      case 'rite':
        if (e.skin === 'dig') fx.puff(fwd(0.7, 0.2), { n: 8, color: 0x6a4a38, size: 0.5, up: 1.5 });
        else if (e.skin === 'cut') fx.burst(fwd(0.8, 0.6), { n: 18, color: g.ch > 20 ? 0xc0e0ff : 0xffa040, speed: 5 });
        else if (e.skin === 'fire') { fx.burst(fwd(0.8, 0.3), { n: 20 + e.n * 6, color: 0xff7020, speed: 3, up: 1 }); fx.glowAt(fwd(0.8, 0.4), 0xff7020, 1 + e.n * 0.3, 0.5); }
        else if (e.skin === 'dirge') fx.wave(at(p, 0.15), 0xff5040, 5, 0.8, 1.5);
        else fx.burst(at(p, 1.2), { n: 14, color: 0xffe0b0, speed: 1.5, grav: -0.5, life: 1, i: 2 });
        break;
      case 'task': fx.burst(V3(e.x, e.y + 1, e.z), { n: 12, color: 0xffc060, speed: 3 }); if (e.burn) { fx.emitter('fire', e.x, e.y, e.z, 2.5); fx.burst(V3(e.x, e.y + 1, e.z), { n: 30, color: 0xff7020, speed: 5, up: 1 }); } break;
      case 'lure': fx.wave(V3(e.x, e.y + 0.3, e.z), 0x60a0ff, 4, 0.6); break;
      case 'gust': this.shake(0.2); break;
      case 'overheat': this.shake(0.5); break;
    }
  }

  // ---------------------------------------------------------------- camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 1.1); this.lookT = 0; this.orbit = clamp(this.orbit - dx, -2.5, 2.5); }
  eye(a) { const f = this.figs.get(a.id); return (f?.height || 1.7) * (LOW[a.pose] || 0.92); }
  inside(q) {
    const L = this.L; if (L.camBox) { const b = L.camBox; return q.x > b[0] && q.x < b[1] && q.z > b[2] && q.z < b[3]; } if (!L.indoor) return true;
    const [hw, hd, h] = L.room.room;
    return Math.abs(q.x) < hw - 0.35 && Math.abs(q.z) < hd - 0.35 && q.y < h - 0.4;
  }
  clampCam(from, to) {
    const L = this.L, d = from.distanceTo(to), n = Math.ceil(d / 0.25), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !this.inside(q);
      if (!hit && !L.indoor && !L.course && !L.air && q.y - from.y < 4) for (const s of L.solids) {
        if (s.r !== undefined ? s.r < 1.2 : Math.max(s.hw, s.hd) < 2.5) continue;
        if (s.r !== undefined && s.r < 2.5 && (q.y - L.height(q.x, q.z) > s.r * 1.3 || Math.hypot(from.x - s.x, from.z - s.z) < s.r)) continue;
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
    const portrait = this.w < this.h, cast = g.actors.filter(a => !a.hidden);
    let pos, look, fov = 40, subj = null, other = null, anchor = at(p, 1.4);
    const fixed = g.cam && L.cams?.[g.cam.k];
    const near = cast.filter(a => a !== p && a.act !== 'down' && dist2(a, p) < 9 && Math.abs(a.y - p.y) < 2).sort((a, b) => dist2(a, p) - dist2(b, p));
    const staged = L.shots && (L.seat || L.room?.standing || (!g.speaker && !g.choice) || (g.speaker === p && !near.length) || (L.wade && p.pose === 'wade' && this.n % 2));
    if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); fov = 55; }
    else if (staged) { const s = L.shots[(this.n >> (L.seat ? 0 : 1)) % L.shots.length]; pos = V3(...s[0]); look = V3(...s[1]); fov = 50; anchor = at(p, 1.2); }
    else if (g.cam?.k === 'wide' || g.cam?.k === 'reveal' || (g.idle && ROAD.has(g.idle.k)) || (g.after && !g.after.flat)) {
      const a = 0.6 + (this.n % 3) * 0.9 - 0.9, d = (g.idle || g.after)?.k === 'drive' ? 11 : (g.idle || g.after)?.k === 'fly' ? 9 : 7;
      pos = V3(p.x + Math.sin(a) * d, p.y + (g.cam ? 6 : 2.2), p.z + Math.cos(a) * d * (this.n % 2 ? 1 : -1)); look = at(p, 1.5); fov = 50;
      if (this.n % 2 === 0 || g.after) { pos = V3(p.x + 2.5, p.y + 2.4, p.z + d); look = V3(p.x, p.y + 3, p.z - 20); }
      if (g.cam && !L.course && !L.indoor) { const f = at(L.focus), dir = f.clone().sub(at(p)).setY(0).normalize(); pos = at(p, 3).addScaledVector(dir, -8); look = f; }
      if (L.indoor) pos = this.clampCam(at(p, 1.5), pos);
      pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1);
    } else {
      subj = g.cam ? g.who(g.cam.k) : g.choice ? (g.parley?.s.remote ? p : (g.choice.q.w && g.who(g.choice.q.w)) || g.who(g.parley?.s.with)) : g.speaker;
      if (subj?.act === 'down') subj = null;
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
        const tight = !!L.room?.tight;
        const dist = tight ? 1.5 : (portrait ? 2.9 : 2.1) + (this.n % 3) * 0.35 + (g.choice ? 0.4 : 0);
        const table = subj.pose === 'table', high = Math.abs(subj.y - p.y) > 2.5;
        pos = this.frame(subj, high ? subj.yaw : face, dist + (subj.horse ? 2 : high ? 2.2 : 0), e + (table ? 0.2 : high ? 0.1 : 0.05), side, cast, tight ? [0.75, 0.95, 0.55, -0.75, -0.95, 1.2] : undefined);
        look = at(subj, e - (subj.horse ? 0.7 : 0) - (portrait ? 0.45 : g.choice ? 0.4 : tight ? 0.15 : 0.22));
        if (g.choice && this.w / this.h >= 1.2) look.y += tight ? 0.12 : 0.25;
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
          pos = this.frame(ctr, a0 + ((this.n >> 1) % 2 ? 0.5 : -0.3), dist, e + (L.indoor ? 0.4 : 0.6), 1, cast.filter(a => !group.includes(a)), [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1]);
          look = c.clone(); look.y += e * 0.75;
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
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = 1000, dof = 0, roll = 0, see = 0;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (m && ROAD.has(m.k)) {
      if (this.lookT > 1.5) this.orbit = damp(this.orbit, 0, 2, dt);
      const tgt = at(p, -m.hop * 0.6);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      // locked along the way of travel, eased across it
      const along = m.k === 'drop' || m.k === 'climb';
      this.pivot.x = damp(this.pivot.x, tgt.x, 8, dt); this.pivot.y = along ? tgt.y : damp(this.pivot.y, tgt.y, m.flat ? 6 : 10, dt); this.pivot.z = along ? tgt.z : tgt.z + m.v * 0.04;
      const P = this.pivot;
      if (m.k === 'drop') {
        pos = V3(P.x * 0.7, P.y + 6 * wide, 5.5 * wide); look = V3(P.x * 0.8, P.y - 6, -1.5); this.yaw = Math.PI;
      } else if (m.k === 'climb') {
        pos = V3(P.x * 0.8 + 1.5, P.y - 0.2, 7 * wide); look = V3(P.x * 0.8, P.y + 2.4, 0); this.yaw = Math.PI;
      } else {
        const [d, h, ahead] = { foot: [m.s.chase ? 6.5 : 5.2, m.s.chase ? 2.8 : 2.2, 8], ride: [7.5, 3.2, 12], drive: [10, 4, 14], fly: [9, 2.5, 20] }[m.k];
        const yaw = Math.PI - m.bend(m.d + 6) - m.steer * 0.08;
        this.ryaw = this.snap || this.ryaw === undefined ? yaw : turn(this.ryaw, yaw, 3, dt);
        const a = this.ryaw + this.orbit, D = d * wide * this.zoom * (1 + m.surge * 0.1), fx = Math.sin(a), fz = Math.cos(a);
        pos = V3(P.x - fx * D, P.y + h * wide + (this.pitch - 0.2) * 4, P.z - fz * D);
        look = V3(P.x + fx * ahead, 0, P.z + fz * ahead);
        if (m.k === 'fly') { pos.y -= (m.C.climb || 0) * D; look.y = P.y + 1 + (m.C.climb || 0) * ahead; }
        else { pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1.2); look.y = lerp(P.y, L.height(look.x, look.z), 0.6) + (m.k === 'foot' ? 1.3 : 1.8); see = 1; }
        this.yaw = this.ryaw;
        if (m.k === 'fly' || m.k === 'ride') roll = -m.steer * 0.04 * this.opts.motion;
      }
      fov += T.speedFovDeg * clamp((m.v - m.pace) / (m.pace * 0.6) + (m.surge || 0) * 0.4, 0, 1) * this.opts.motion;
      this.shot = null;
    } else if (m?.k === 'drill') {
      const c = L.cams.drill, a = Math.sin(this.time * 0.1) * 0.5;
      pos = V3(c[0][0] * Math.cos(a * 3), c[0][1], c[0][2]); look = V3(...c[1]); fov = portrait ? 75 : 60; k = 3; this.shot = null;
    } else if (m?.k === 'rite') {
      const fixed = L.cams?.rite;
      if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); }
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
      if (!fixed) { dof = 0.35; this.dofAt = pos.distanceTo(look); }
    } else if (!m && (g.talk || g.choice || g.cam || (!g.explore && (this.shot || !g.done)) ) && !(g.explore && !g.talk)) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(s.subj ? 0.1 : 0.06, s.t * 0.01) * this.opts.motion); look = s.look;
      fov = s.fov * (portrait ? 1.35 : 1);
      if (s.subj) { dof = 0.6; this.dofAt = pos.distanceTo(look); }
      else if (s.group && s.anchor && pos.distanceTo(s.anchor) < 9) { dof = 0.3; this.dofAt = pos.distanceTo(s.anchor) * 1.2; }
      if (s.anchor) this.focus.copy(s.anchor);
    } else {
      if (this.shot) { this.shot = null; this.snap = true; this.yaw = p.yaw; }
      if (this.autoYaw != null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (m?.k === 'fight' && this.lookT > 0.8) { const f = m.alive.sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (f && dist2(f, p) > 1) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z) + (m.alive.length === 1 ? 0.55 : 0), 2, dt); }
      else if (this.lookT > T.camAutoDelayS && p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 1.8) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (m?.k === 'fight' ? (L.indoor ? 4.6 : T.fightCamM + (m.sky !== null ? 2 : m.alive.length > 2 ? 1 : 0)) : m?.k === 'sneak' ? 6.5 : L.indoor ? T.camIndoorM : T.camDistM) * wide * this.zoom;
      const h = (this.figs.get(p.id)?.height || 1.7) * 0.9, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.pitch + (m ? 0.15 : 0), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sh = m ? (m.k === 'fight' ? (portrait ? 0.3 : 0.9) : 0) : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 18, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 18, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = this.clampCam(this.pivot, V3(this.pivot.x - fx * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist));
      look = V3(this.pivot.x + fx * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      see = L.indoor ? 0 : 1;
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.8;
    }
    U.uSee.value.set(p.x, p.y + 1.1, p.z, see);
    if (this.snap) { this.cut = true; this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, q = T.shakeM * s; cam.position.x += Math.sin(t * 1.1) * q; cam.position.y += Math.sin(t * 1.3 + 1) * q; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture aside to leave room for a panel
    const ui = this.cine || this.noUi ? 0 : m?.k === 'rite' || m?.k === 'drill' ? 1 : g.choice && !m ? 2 : 0, wideUi = this.w / this.h >= 1.2 && this.w >= 560;
    const ox = wideUi && ui ? (ui === 1 ? 0.13 : 0.2) : 0, oy = !wideUi && ui ? (ui === 2 ? 0.12 : 0.14) : portrait && m && !this.cine && !this.noUi && ui !== 1 ? 0.04 : 0;
    this.ox = this.cut ? ox : damp(this.ox || 0, ox, 6, dt); this.oy = this.cut ? oy : damp(this.oy || 0, oy, 6, dt); this.cut = false;
    if (Math.abs(this.ox) + Math.abs(this.oy) > 0.002) cam.setViewOffset(this.w, this.h, this.ox * this.w, this.oy * this.h, this.w, this.h); else if (cam.view?.enabled) cam.clearViewOffset();
    this.dof = damp(this.dof, dof, 8, dt);
    if (this.R.keyCol) {
      this.keyK = damp(this.keyK ?? 0.5, this.shot?.subj || (dof && this.cine) ? 1 : this.shot ? 0.8 : 0.45, 6, dt);
      actorLook.key.value.copy(this.R.keyCol).multiplyScalar(this.R.keyBase * this.keyK);
    }
  }

  render(g, dt) {
    if (this.g !== g || !this.root || this.L !== g.L) return;
    this.time += dt;
    this.place(dt); this.camera(dt);
    const R = this.R, G = R.post.grade, m = g.mode, fl = this.opts.flash;
    this.st.update(); this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    this.shiftV = damp(this.shiftV, g.slowT > 0 ? 0.4 : 0, 4, dt);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    const low = m && m.hp !== undefined && m.hp < 30 ? 0.25 : 0;
    const fast = m && ROAD.has(m.k) && m.k !== 'climb' && m.v > m.pace * 1.2 ? 0.03 * this.opts.motion : 0;
    G.uFx.value.set(fast, Math.max(this.hurtV * 0.7, low) * Math.max(0.3, fl), this.flashV * fl * 0.6, Math.max(this.fade, g.dark));
    G.uDof.value.set(this.dofAt, this.dof);
    R.render(dt, this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
