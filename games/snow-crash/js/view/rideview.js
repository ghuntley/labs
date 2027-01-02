// Draws a Ride: the player's craft, traffic, obstacles and the chase camera.
import * as THREE from '../gfx/three.js';
import { model, Fleet, hasModel } from '../gfx/models.js';
import { Kit } from '../gfx/kit.js';
import { lit, setColorRGB, setOpacity } from '../seam/materials.js';
import { rockGeo, cactus, bush, NEON } from '../gfx/scenery.js';
import { swell } from '../gfx/water.js';
import { Skater, Rider, Hound, person, wield, arm } from '../world/cast.js';
import { PAINTS } from '../world/stage.js';
import { T, FEEL } from '../../core/tuning.js';
import { clamp, damp, lerp, rng } from '../../core/util.js';

const P = {}, _v = new THREE.Vector3(), _w = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const LO = { sedan: 'sedan_lo', cop: 'cop_lo', taxi: 'taxi_lo', suv: 'suv_lo', van: 'van_lo', coupe: 'coupe_lo', pickup: 'pickup_lo', olds: 'olds', wreck: 'sedan_lo' };
const FIXED_PAINT = { taxi: 0xe0a810, cop: 0x15171c, pizza: 0x111111 };
const paintOf = c => FIXED_PAINT[c.kind] ?? (c.kind === 'metabike' ? NEON[Math.floor(c.tint * NEON.length)] : PAINTS[Math.floor((c.tint || 0) * PAINTS.length)]);

// Obstacles without a Blender model.
function custom(kind) {
  const k = new Kit({ chunk: 1e9 }), R = rng(kind.length * 7);
  switch (kind) {
    case 'rock': k.geo('rock', 0xaaaaaa, rockGeo(), 0, 0.3, 0, { sx: 0.95, sy: 1, sz: 0.9, uvk: 2, bend: [0.9, 0.9] }); break;
    case 'log': k.cyl('bark', 0xbbbbbb, -1.5, 0.3, 0, 0.3, 3, { rz: -Math.PI / 2 }); break;
    case 'cactus': cactus(k, 0, 0, 1); break;
    case 'hedge': k.box('matte', 0x1e3018, 0, 0, 0, 2.4, 1, 0.9); for (let i = -1; i <= 1; i++) bush(k, R, i * 0.8, 0, 1, 0.2); break;
    case 'fence': for (let x = -2; x <= 2; x += 0.5) k.box('planks', 0xb09878, x, 0, 0, 0.4, 1.6, 0.06); k.box('planks', 0x907860, 0, 0.4, 0.05, 4, 0.12, 0.05); k.box('planks', 0x907860, 0, 1.2, 0.05, 4, 0.12, 0.05); break;
    case 'pylon': k.box('gloss', 0x101018, 0, 0, 0, 1, 6, 1); for (const y of [0.5, 2, 3.5, 5]) k.box(5, 0xff3040, 0, y, 0, 1.08, 0.25, 1.08); break;
    case 'monolith': k.box('gloss', 0x0c0c14, 0, 0.4, 0, 2.2, 3.6, 2.2); k.box(5, 0xc040ff, 0, 0.3, 0, 2.3, 0.15, 2.3); k.box(5, 0xc040ff, 0, 4, 0, 2.3, 0.15, 2.3); k.box(3, 0x40c0ff, 0, 1.5, 0, 2.25, 1.2, 1.4); break;
    case 'buoy': k.cyl('satin', 0xc02010, 0, -0.5, 0, 0.8, 1.5, { r2: 0.5 }); k.cyl('steel', 0x888888, 0, 1, 0, 0.1, 1.5); k.ball(8, 0xff4020, 0, 2.6, 0, 0.2); break;
    case 'debris': for (let i = 0; i < 6; i++) k.box('planks', 0xa08868, R.range(-1, 1), -0.1 + i * 0.05, R.range(-1, 1), R.range(1, 2.4), 0.2, 0.4, { ry: R() * 3 }); k.cyl('satin', 0x2a5a9a, 0.5, 0, 0.3, 0.35, 0.9, { rz: 1.4 }); break;
    case 'ramp': {
      const w = 1.6, l = 2.5, h = 1.1; // rises toward +z
      k.quad('plate', 0xcccccc, [-w, 0, -l], [-w, h, l], [w, h, l], [w, 0, -l]);
      k.quad('satin', 0xe0a010, [-w, 0, l], [w, 0, l], [w, h, l], [-w, h, l]);
      for (const s of [-1, 1]) { k.quad('satin', 0xe0a010, [s * w, 0, -l * s], [s * w, 0, l * s], [s * w, s > 0 ? h : 0.01, l * s], [s * w, s > 0 ? 0.01 : h, -l * s]); k.rod(4, 0x30d0ff, [s * w, 0.05, -l], [s * w, h + 0.05, l], 0.05); }
      break;
    }
    case 'wire': k.box(3, 0xff4040, 0, 1.7, 0, 60, 0.04, 0.04); break;
  }
  return k;
}
const CUSTOM = new Set(['rock', 'log', 'cactus', 'hedge', 'fence', 'pylon', 'monolith', 'buoy', 'debris', 'ramp', 'wire']);
const protos = {};
function proto(kind) {
  if (protos[kind]) return protos[kind];
  const g = custom(kind).build(); g.traverse(o => { if (o.geometry) o.geometry.userData.shared = true; });
  return protos[kind] = g;
}
const modelFor = kind => LO[kind] || kind;

export class RideView {
  static needs(g) {
    const models = new Set(['props']), cast = new Set();
    const add = k => { if (!CUSTOM.has(k) && hasModel(modelFor(k))) models.add(modelFor(k)); };
    for (const c of g.cars) add(c.kind); for (const o of g.obs) add(o.kind); for (const c of g.chasers) add(c.kind);
    if (g.craft === 'fido') models.add('rathing'); else models.add(g.model);
    if (g.kind === 'skate') cast.add('yt');
    if (g.craft === 'bike') cast.add('hiro'); if (g.craft === 'metabike') cast.add('hirok');
    if (g.craft === 'zodiac') { cast.add('hiro'); }
    if (g.rival) { models.add(g.rival.kind); if (!g.rival.jet) cast.add('raven'); }
    if (g.hanger || g.p.swarm) { cast.add(g.hanger ? 'yt' : 'kourier'); models.add('plank'); }
    if (g.gunship) models.add('gunship');
    if (g.p.raid) models.add('rathing');
    if (g.live || g.bots || g.shared) { models.add('cars'); models.add('bikes'); cast.add('kourier'); cast.add('clint'); }
    return { models: [...models], cast: [...cast], surfs: ['rock', 'bark', 'planks', 'plate'] };
  }

  constructor(V, g, S) {
    this.V = V; this.g = g; this.S = S; this.tr = g.track; this.root = new THREE.Group(); S.group.add(this.root);
    this.night = S.night; this.fleets = {}; this.objs = new Map(); this.flying = []; this.peerV = new Map();
    const cap = {};
    const want = k => { if (!CUSTOM.has(k)) { const m = modelFor(k); cap[m] = (cap[m] || 0) + 1; } };
    g.cars.forEach(c => want(c.kind)); g.obs.forEach(o => want(o.kind)); g.chasers.forEach(c => want(c.kind));
    if (g.kind === 'skate') for (const k of this.tr.def.cars.slice(0, 1)) cap[modelFor(k)] = (cap[modelFor(k)] || 0) + 6;
    for (const m in cap) { const f = this.fleets[m] = new Fleet(m, Math.min(cap[m], 60)); this.root.add(f.mesh); }

    // player craft
    this.me = this.craft(g.craft, g.model, g.pov, g.C.paint);
    this.root.add(this.me.root);
    if (g.kind === 'skate' && g.ch === 4) { const b = model('pizzabox'); b.position.set(0, 0.95, 0.3); b.scale.setScalar(0.8); this.me.rig.a.root.add(b); }
    if (g.rival) { this.rival = g.rival.jet ? this.craft('jet', 'jet') : this.craft('chopper', 'chopper', 'raven'); this.root.add(this.rival.root); }
    if (g.p.joust) wield(this.me.rig.a, 'katana');
    if (g.hanger) { this.hanger = new Skater('yt'); this.root.add(this.hanger.root); }
    if (g.gunship) {
      this.gunship = model('gunship'); this.root.add(this.gunship);
      this.swarm = Array.from({ length: V.R.q.detail ? 6 : 3 }, (_, i) => { const s = new Skater('kourier', { seed: i, shadow: false }); this.root.add(s.root); return s; });
    }
    if (g.p.raid) this.pack = [0, 1, 2].map(() => { const h = new Hound(1.2); this.root.add(h.root); return h; });
    // pickups
    const pg = g.kind === 'boat' || g.craft === 'fido' ? new THREE.OctahedronGeometry(0.45) : new THREE.BoxGeometry(0.7, 0.45, 0.06);
    this.pickCol = g.craft === 'fido' ? 0xff5030 : g.set === 'void' || g.set === 'street' ? 0x40ffb0 : 0x30c8ff;
    this.picks = new THREE.InstancedMesh(pg, lit({ color: this.pickCol }, { gain: 2.8, body: 0.6, rough: 0.2, metal: 0.5, key: 'gem' }), 80);
    this.picks.frustumCulled = false; this.root.add(this.picks);
    if (g.kind === 'fly') {
      const rg = new THREE.TorusGeometry(T.ringRadiusM, 0.5, 8, 48);
      this.rings = g.rings.map(r => { const m = new THREE.Mesh(rg, lit({ color: new THREE.Color(0.4, 2.5, 4), transparent: true }, { key: 'ring' })); this.place(m, r.s, r.x, r.y); this.root.add(m); return m; });
    }
    this.camX = g.me.x; this.camY = g.me.y; this.fov = T.fovDeg; this.snap = true; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.head = { x: 0, y: 0, z: 0, c: new THREE.Color(g.craft === 'pizza' ? 0xffa060 : g.craft === 'metabike' ? 0x40c0ff : g.craft === 'fido' ? 0xff5020 : 0xfff0e0), r: 22, k: 1, p: 60 };
  }

  craft(kind, mdl, pov = 'hiro', paint) {
    const o = { kind };
    if (kind === 'plank') { o.rig = new Skater(pov === 'yt' ? 'yt' : pov); o.root = o.rig.root; }
    else if (kind === 'fido') { o.rig = new Hound(1.5); o.root = o.rig.root; }
    else if (kind === 'bike' || kind === 'metabike' || kind === 'chopper') { o.rig = new Rider(kind, pov, paint ?? 0x30c0ff); o.root = o.rig.root; o.def = o.rig.bike.userData.def; if (pov === 'hiro' && !this.g.p.joust) arm(o.rig.a); }
    else {
      o.root = new THREE.Group(); o.body = model(mdl, paint ?? FIXED_PAINT[kind] ?? 0x808080); o.root.add(o.body); o.def = o.body.userData.def;
      o.wheels = Object.entries(o.body.userData.parts).filter(([n]) => /^w\d/.test(n)).map(([n, m]) => { m.rotation.order = 'YXZ'; return m; });
      if (kind === 'zodiac' && pov === 'hiro') { const a = o.pilot = arm(person('hiro')); a.set('crouch', 0); a.root.position.set(0, 0.2, -0.6); o.body.add(a.root); }
    }
    return o;
  }
  place(o, s, x, y = 0, yaw = 0) { this.tr.at(s, x, P); o.position.set(P.x, y + this.sea(P.x, P.z), P.z); o.rotation.y = Math.PI - P.h + yaw; return o; }
  sea(x, z) { return this.S.water ? swell(x, z, this.V.R.time, this.S.water.amp) : 0; }
  at(s, x, y = 0, out = _v) { this.tr.at(s, x, P); return out.set(P.x, y, P.z); }

  drive(o, s, x, y, v, lean, dt, st = {}) {
    this.place(o.root, s, x, y, -lean * (o.kind === 'plank' ? 0.35 : 0.12));
    if (o.kind === 'fido') o.rig.update(dt, v, { ...st, lean }); else if (o.rig) o.rig.update(dt, { v, lean, ...st });
    if (o.body) {
      const boat = this.g.kind === 'boat' && o.kind !== 'jet';
      if (boat) { const L = o.def.size[2] * 0.4, f = this.tr.at(s + L, x), hf = this.sea(f.x, f.z), b = this.tr.at(s - L, x), hb = this.sea(b.x, b.z); o.body.rotation.x = damp(o.body.rotation.x, -Math.atan2(hf - hb, L * 2) - Math.min(0.08, v * 0.004) * (L < 5 ? 1 : 0.3), 5, dt); o.body.rotation.z = damp(o.body.rotation.z, lean * 0.15, 4, dt); }
      else if (o.kind === 'heli') { o.body.rotation.x = 0.15; o.body.rotation.z = damp(o.body.rotation.z, lean * 0.4, 4, dt); spin(o.body, dt); }
      else { o.body.rotation.z = damp(o.body.rotation.z, -lean * 0.04, 6, dt); for (const w of o.wheels) { w.rotation.x += v * dt / 0.36; if (w.name[1] === '0') w.rotation.y = -lean * 0.25; } }
      if (o.pilot) { o.pilot.set(st.duck ? 'slide' : 'crouch'); o.pilot.update(dt); }
    }
  }

  handle(e) {
    const g = this.g, fx = this.V.fx, p = this.me.root.position, V = this.V, meta = g.set === 'void' || g.set === 'street', boat = g.kind === 'boat';
    switch (e.type) {
      case 'crash': V.shake(0.35 + e.k * 0.4); if (boat) fx.splash(p.x, 0, p.z, 1); else if (meta) fx.pixels(p.x, p.y + 1, p.z, 40, 0x40c0ff, 6); else { fx.sparks(p.x, p.y + 0.7, p.z, 26, 0xffb060, 10); fx.puff(p.x, p.y + 0.5, p.z, 6, { size: 1 }); } if (e.o && !e.o.v) this.knock(e.o); break;
      case 'scrape': V.shake(0.15); fx.sparks(p.x + (e.side || 1) * g.me.hw, p.y + 0.5, p.z, 10); break;
      case 'smash': V.shake(0.12); this.knock(e.o); break;
      case 'pick': { const q = this.at(e.k.s, e.k.x, 1); fx.pixels(q.x, 1, q.z, 8, this.pickCol, 3); break; }
      case 'near': V.kick(0.5); break;
      case 'drop': { const q = this.at(e.d.s, e.d.x, 1.4); fx.pixels(q.x, 1.4, q.z, 40, 0xffc040, 6); V.kick(0.8); break; }
      case 'boost': case 'fling': V.kick(1); break;
      case 'land': if (e.hard > 8) { fx.puff(p.x, 0.2, p.z, 5, { size: 0.5 }); V.shake(0.15); } break;
      case 'bounce': V.shake(0.6); fx.puff(p.x, 0.3, p.z, 12, { size: 1.2, sp: 4 }); break;
      case 'wreck': { const q = this.at(e.c.s, e.c.x, 1); if (boat) fx.explode(q.x, 1, q.z, 1); else { fx.sparks(q.x, 1, q.z, 30, 0xffa040, 12); fx.puff(q.x, 1, q.z, 10, { size: 1.5, col: 0x333333 }); } V.shake(0.25); break; }
      case 'impact': { const q = this.at(e.h.s, e.h.x, 0); if (e.h.kind === 'shell') { fx.splash(q.x, 0, q.z, 1.6); fx.explode(q.x, 1, q.z, 0.8); } else { fx.sparks(q.x, 0.3, q.z, 20, 0xffc080, 9); fx.puff(q.x, 0.3, q.z, 5, { size: 0.8 }); fx.explode(q.x, 0.5, q.z, 0.35); } V.shake(0.25); break; }
      case 'swing': if (this.me.rig) this.me.rig.swingT = 0.4; break;
      case 'clash': { const q = this.rival.root.position; fx.sparks(q.x, 1.2, q.z, 40, 0x80d0ff, 12); fx.pixels(q.x, 1.2, q.z, 40, 0xff4040, 6); V.shake(0.5); break; }
      case 'rivalDown': { const q = this.rival.root.position; if (g.rival.jet) { fx.explode(q.x, 6, q.z, 5); fx.explode(q.x + 5, 10, q.z, 4); this.rival.root.visible = false; this.me.root.visible = false; } else fx.pixels(q.x, 1, q.z, 150, 0xff3030, 10); V.shake(0.8); V.slowmo(); break; }
      case 'ring': V.kick(0.6); break;
      case 'flash': this.flashT = 0.6; break;
      case 'poon': { const q = this.handTarget(); fx.sparks(q.x, q.y, q.z, 10, 0x80c0ff, 5); } break;
    }
  }
  handTarget() { const c = this.g.tow; if (!c) return _w.copy(this.me.root.position); return c === this.g.gunship ? _w.copy(this.gunship.position) : this.at(c.s - c.hl - 0.15, c.x, 0.7, _w); }
  knock(o) {
    if (this.flying.length > 20 || o.v !== undefined) return;
    const q = this.at(o.s, o.x, 0, new THREE.Vector3()), f = this.tr.at(o.s).h, v = this.g.me.v;
    this.flying.push({ o, p: q, v: new THREE.Vector3(Math.sin(f) * v * 0.9 + (Math.random() - 0.5) * 8, 5 + Math.random() * 5, -Math.cos(f) * v * 0.9), r: Math.random() * 6, t: 0 });
    this.V.fx.puff(q.x, 0.5, q.z, 4, { size: 0.7 });
  }

  update(dt) {
    const g = this.g, me = g.me, fx = this.V.fx, t = this.V.R.time, tr = this.tr;
    const far = this.V.R.q.detail ? 320 : 200;
    this.drive(this.me, me.s, me.x, me.y, me.v, me.lean, dt, { air: me.air, tow: !!g.tow, reel: g.reeling, pushing: g.pushT > 0 || (!g.tow && !g.free && me.v < 12), duck: g.duck > 0, heat: g.boosting ? 1 : 0.2, crouch: g.free ? 0.3 : 0 });
    const mp = this.me.root.position;
    if (this.me.rig instanceof Skater && g.tow) { const h = this.me.rig.handPos(new THREE.Vector3()), e = this.handTarget(); fx.beam(h.x, h.y, h.z, e.x, e.y, e.z, 0.018, 0x60c0ff, 3, 0); fx.sprite(e.x, e.y, e.z, 0.16, 0x60c0ff, 2.5); fx.sprite(e.x, e.y, e.z, 0.4, 0x60c0ff, 0.5); }
    if (g.kind === 'skate' && g.target && !g.tow && g.target !== g.gunship && !g.over) { const c = g.target, q = this.at(c.s - c.hl - 0.2, c.x, 0.8); fx.sprite(q.x, q.y, q.z, 0.9 + Math.sin(t * 10) * 0.15, 0x40c0ff, 2, 2); }
    if (g.kind === 'skate' && !me.air && Math.abs(me.lean) > 0.6 && me.v > 12 && Math.random() < 0.5) fx.emit({ x: mp.x, y: 0.05, z: mp.z, vx: (Math.random() - 0.5) * 3, vy: 2, vz: (Math.random() - 0.5) * 3, life: 0.3, size: 0.02, col: 0xffa040, gain: 5, grav: 9, stretch: 0.03 });

    // traffic and obstacles
    for (const m in this.fleets) this.fleets[m].begin();
    const feet = this.feet ||= []; feet.length = 0;
    const grounded = !this.S.water && g.kind !== 'fly';
    const put = (kind, s, x, y, yaw, col, brake = 1, rx = 0, rz = 0) => {
      const f = this.fleets[modelFor(kind)]; if (!f) return; tr.at(s, x, P); f.add(P.x, y + this.sea(P.x, P.z), P.z, Math.PI - P.h + yaw, col, 1, rx, rz, brake);
      if (grounded && s - me.s < 110) feet.push(P.x, P.z, f.def.size[0] * 0.45, f.def.size[2] * 0.46, Math.PI - P.h + yaw);
    };
    let lights = 0;
    for (const c of g.cars) {
      const d = c.s - me.s; if (d < -40 || d > far) continue;
      if (CUSTOM.has(c.kind)) this.obj(c, t); else put(c.kind, c.s, c.x, 0, c.tx !== undefined ? clamp((c.x - c.tx) * 0.08, -0.3, 0.3) : 0, paintOf(c));
      if (this.night && g.kind !== 'boat' && d > 0 && d < 160 && lights++ < 14) for (const sd of [-0.65, 0.65]) { const q = this.at(c.s - c.hl - 0.1, c.x + sd * c.hw, 0.8); fx.sprite(q.x, q.y, q.z, 0.3 + Math.min(0.5, d * 0.008), 0xff2010, 0.9); }
    }
    for (const c of g.chasers) {
      if (c.s < me.s - 60) continue;
      put(c.kind, c.s, c.x, 0, c.spin || 0, paintOf(c));
      if (c.kind === 'cop' && c.st !== 'out') { const q = this.at(c.s, c.x, 1.7); const on = Math.sin(t * 14 + c.id) > 0; fx.sprite(q.x, q.y, q.z, 1.6, on ? 0xff2010 : 0x2040ff, 3 * this.V.opts.flash + 0.5); }
      if (c.st === 'warn') { const q = this.at(me.s, c.x, 0); fx.decal(q.x, 0, q.z, 1.2, 0xff3020, { kind: 1, len: 4, rot: -P.h, fill: 1 - c.t / 1.5, a: 1.5 }); }
    }
    for (const o of g.obs) {
      const d = o.s - me.s; if (d < -30 || d > far) { if (this.objs.has(o)) this.objs.get(o).visible = false; continue; }
      if (o.gone === 1 || o.gone === 3) { if (this.objs.has(o)) this.objs.get(o).visible = false; continue; }
      if (CUSTOM.has(o.kind)) this.obj(o, t); else put(o.kind, o.s, o.x, 0, o.kind === 'barrier' ? 0.5 : o.kind === 'wreck' ? 0.5 : o.rot || 0, o.kind === 'barrel' ? 0xa04020 : 0x4a3a30);
    }
    for (const f of this.flying) {
      f.t += dt; f.v.y -= 20 * dt; f.p.addScaledVector(f.v, dt); f.r += dt * 8; if (f.p.y < 0) { f.p.y = 0; f.v.multiplyScalar(0.5); f.v.y = Math.abs(f.v.y); }
      if (CUSTOM.has(f.o.kind)) { const m = this.objs.get(f.o); if (m) { m.visible = f.t < 1.5 && f.o.kind !== 'wire'; m.position.copy(f.p); m.rotation.set(f.r, f.r * 0.7, 0); m.scale.setScalar(Math.max(0.01, 1 - f.t / 1.5)); } }
      else this.fleets[modelFor(f.o.kind)]?.add(f.p.x, f.p.y, f.p.z, f.r, 0xa04020, 1, f.r, 0);
    }
    this.flying = this.flying.filter(f => f.t < 2);
    for (const m in this.fleets) this.fleets[m].end();

    let n = 0;
    for (const k of g.picks) {
      if (k.got || k.s < me.s - 5) continue; if (k.s > me.s + 180 || n >= 80) break;
      const q = this.at(k.s, k.x, 1 + Math.sin(t * 3 + k.s) * 0.12);
      this.m4.compose(q, this.q.setFromEuler(this.e.set(0, t * 3 + k.s * 0.2, 0)), ONE); this.picks.setMatrixAt(n++, this.m4);
      if (k.s < me.s + 80) fx.sprite(q.x, q.y, q.z, 1.1, this.pickCol, 0.5);
    }
    this.picks.count = n; this.picks.instanceMatrix.needsUpdate = true;

    for (const h of g.haz) if (!h.done) {
      const q = this.at(h.s, h.x, 0), u = 1 - h.t / h.T;
      fx.decal(q.x, this.S.water ? 0.6 : 0, q.z, h.r, h.kind === 'shell' ? 0xff5020 : 0xff2010, { fill: u, a: 2 });
      if (h.kind === 'shell') fx.beam(q.x + 20 * (1 - u), 60 * (1 - u), q.z, q.x + 20 * (1 - u) + 3, 60 * (1 - u) + 9, q.z, 0.3, 0xffa060, 4);
      else fx.beam(q.x, 0, q.z, q.x, 3, q.z, 0.08, 0xff2010, 2 * u);
    }
    if (this.rings) { let next = true; g.rings.forEach((r, i) => { const m = this.rings[i]; m.visible = !r.done && r.s - me.s < 700; if (!r.done) { setColorRGB(m.material, next ? 4 : 0.3, next ? 2.2 : 1.2, next ? 0.4 : 2); setOpacity(m.material, next ? 1 : 0.5); next = false; } }); }

    if (this.rival) {
      const r = g.rival; let y = 0;
      if (r.jet) y = clamp((r.s / g.len - 0.6) * 30, 0, 8);
      this.drive(this.rival, r.s, r.x, y, r.v, 0, dt);
      if (r.spin) this.rival.root.rotation.y += r.spin;
      if (r.jet) { this.rival.body.rotation.x = -y * 0.02; if (r.hp > 0) for (const sd of [-1.7, 1.7]) { const q = this.at(r.s - 6, r.x + sd, y + 2.7); fx.sprite(q.x, q.y, q.z, 1.5, 0xff8030, 2); } }
      else if (r.hp <= 0) this.rival.root.visible = false;
    }
    if (this.hanger) { const h = g.hanger; this.hanger.root.visible = h.on; if (h.on) { this.place(this.hanger.root, h.s, h.x); this.hanger.update(dt, { v: me.v, tow: true, lean: Math.sin(t * 1.3) * 0.5 }); const a = this.hanger.handPos(new THREE.Vector3()), b = this.at(me.s - me.hl, me.x, 0.7); fx.beam(a.x, a.y, a.z, b.x, b.y, b.z, 0.018, 0x60c0ff, 3, 0); } }
    if (this.gunship) {
      const G = g.gunship; this.place(this.gunship, G.s, G.x, G.y); spin(this.gunship, dt); this.gunship.rotation.z = Math.sin(t) * 0.1;
      const gp = this.gunship.position;
      this.swarm.forEach((s, i) => { const a = (i - this.swarm.length / 2); this.place(s.root, G.s - 14 - (i % 3) * 5, clamp(G.x + a * 2.6, -tr.half, tr.half)); s.update(dt, { v: me.v, tow: true, reel: true }); const h = s.handPos(_w); fx.beam(h.x, h.y, h.z, gp.x, gp.y + 1, gp.z, 0.02, 0xff9030, 3, 0); });
      fx.sprite(gp.x, gp.y, gp.z, 3, 0xff2010, Math.sin(t * 8) > 0 ? 2 : 0.2);
    }
    if (this.pack) this.pack.forEach((h, i) => { this.place(h.root, me.s + 8 + i * 7 + Math.sin(t + i) * 3, Math.sin(t * 0.7 + i * 2) * (tr.half - 1)); h.update(dt, me.v, { heat: 0.6 }); if (Math.random() < 0.3) fx.sparks(h.root.position.x, 0.1, h.root.position.z, 2, 0xffa040, 4); });

    // wake, exhaust, headlight
    const f = tr.at(me.s).h, fx_ = Math.sin(f), fz_ = -Math.cos(f);
    if (g.kind === 'boat' && me.v > 4 && this.me.root.visible) {
      for (let i = 0; i < 2; i++) if (Math.random() < fx.k) { const sd = i ? 1 : -1, q = this.at(me.s - me.hl * 0.6, me.x + sd * me.hw, 0.2); fx.emit({ add: false, kind: 1, x: q.x, y: mp.y + 0.2, z: q.z, vx: -fz_ * sd * 3 + fx_ * me.v * 0.3, vy: 1.5 + Math.random() * 2, vz: fx_ * sd * 3 + fz_ * me.v * 0.3, life: 1.1, size: 0.6 + me.hw * 0.4, grow: 3, col: 0xd0dce4, a: 0.35, grav: 3, drag: 1 }); }
    }
    if ((g.craft === 'fido' || g.craft === 'metabike') && me.v > 20 && this.me.root.visible) {
      const q = this.at(me.s - 1.2, me.x, me.y + (g.craft === 'fido' ? 1.5 : 0.6));
      fx.emit({ x: q.x, y: q.y, z: q.z, vx: fx_ * me.v * 0.8, vz: fz_ * me.v * 0.8, life: 0.25, size: g.boosting ? 0.35 : 0.2, grow: 0.1, col: g.craft === 'fido' ? 0xff5010 : 0x30b0ff, gain: 3, stretch: 0.05 });
    }
    if (this.night && g.kind !== 'fly') {
      const q = this.at(me.s + me.hl + 9, me.x, 2.2); Object.assign(this.head, { x: q.x, y: q.y + mp.y, z: q.z });
      this.flashT = (this.flashT || 0) - dt; this.head.p = (g.kind === 'skate' ? 14 : 70) * (this.flashT > 0 && Math.sin(t * 40) > 0 ? 3 : 1);
      this.V.lights.push(this.head);
      if (g.kind === 'drive' && g.craft !== 'fido') { const d = this.at(me.s + me.hl + 10, me.x, 0); fx.decal(d.x, 0.01, d.z, 4, this.head.c, { kind: 3, len: 10, rot: -P.h, a: 0.12 }); }
      if (g.craft === 'pizza') { const d = this.at(me.s + me.hl + 0.2, me.x, 0.35); fx.sprite(d.x, d.y, d.z, 1.6, 0xff6a10, 1.2 + Math.sin(t * 20) * 0.3); }
    }
    if (g.series) {
      for (const d of g.series.drops) {
        if (d.owner || d.s < me.s - 5 || d.s > me.s + 260) continue;
        const q = this.at(d.s, d.x, 1.4 + Math.sin(t * 3 + d.i) * 0.2);
        fx.sprite(q.x, q.y, q.z, 0.45, 0xffc040, 4, 3); fx.sprite(q.x, q.y, q.z, 2.2, 0xffa020, 1); fx.sprite(q.x, q.y, q.z, 1.6 + Math.sin(t * 6) * 0.2, 0xffd060, 1.5, 2);
        fx.beam(q.x, 0, q.z, q.x, 14, q.z, 0.4, 0xffb030, 0.3, 2);
      }
      if (g.len - me.s < 400) { const a = this.at(g.len, -tr.half, 0, new THREE.Vector3()), b = this.at(g.len, tr.half, 0); for (const p of [a, b]) fx.beam(p.x, 0, p.z, p.x, 9, p.z, 0.4, 0xffffff, 2, 1); fx.beam(a.x, 9, a.z, b.x, 9, b.z, 0.5, 0xff5a1f, 3, 1); }
    }
    this.drawPeers(dt);
    this.camera(dt);
  }
  contacts(C) {
    if (this.S.water || this.g.kind === 'fly') return;
    const one = (root, hw, hd) => {
      if (!root.visible) return; const p = root.position, up = Math.max(0, p.y), k = Math.max(0, 1 - up / 4);
      if (k > 0) C.add(p.x, 0.01, p.z, hw, hd, root.rotation.y, 0.3 + hw * 0.4 + up * 0.3, 0.75 * k);
    };
    const craft = o => { if (!o) return; const d = o.def; if (o.kind === 'plank') one(o.root, 0.18, 0.5); else if (o.kind === 'fido') one(o.root, 0.35, 1); else if (o.rig) one(o.root, 0.3, d.size[2] * 0.45); else if (o.kind === 'jet') one(o.root, 2, 6); else one(o.root, d.size[0] * 0.44, d.size[2] * 0.46); };
    craft(this.me); craft(this.rival);
    for (const v of this.peerV.values()) craft(v);
    if (this.hanger) one(this.hanger.root, 0.18, 0.5);
    for (const s of this.swarm || []) one(s.root, 0.18, 0.5);
    for (const h of this.pack || []) one(h.root, 0.3, 0.8);
    const F = this.feet || [];
    for (let i = 0; i < F.length; i += 5) C.add(F[i], 0.01, F[i + 1], F[i + 2], F[i + 3], F[i + 4], 0.3 + F[i + 2] * 0.4, 0.75);
    for (const [o, m] of this.objs) if (m.visible && o.kind !== 'wire' && o.kind !== 'debris' && !o.gone && o.s - this.g.me.s < 100) one(m, Math.min(3, (o.hw || 1) * 0.9), Math.min(3, (o.hl || 1) * 0.9));
  }
  obj(o, t) {
    let m = this.objs.get(o);
    if (!m) { m = proto(o.kind).clone(); this.objs.set(o, m); this.root.add(m); if (o.kind === 'wire') m.scale.x = this.tr.half / 30; }
    m.visible = true; this.place(m, o.s, o.x, o.kind === 'monolith' ? Math.sin(t * 2 + o.s) * 0.2 : 0, o.kind === 'rock' || o.kind === 'debris' ? o.rot || 0 : 0);
  }

  drawPeers(dt) {
    const g = this.g;
    for (const [id, v] of this.peerV) if (!g.peers.has(id)) { v.root.removeFromParent(); this.peerV.delete(id); }
    for (const [id, p] of g.peers) {
      let v = this.peerV.get(id);
      if (!v) {
        const kind = p.craft || g.craft, col = NEON[(p.slot ?? id) % NEON.length];
        v = kind === 'plank' ? this.craft('plank', 'plank', 'kourier') : kind === 'metabike' || kind === 'bike' ? this.craft(kind, kind, 'clint', col) : kind === 'fido' ? this.craft('fido') : this.craft(kind, hasModel(kind) ? kind : g.model, '', col);
        this.root.add(v.root); this.peerV.set(id, v);
      }
      const vis = Math.abs(p.p[0] - g.me.s) < 300; v.root.visible = vis; p.obj = v.root;
      if (vis) this.drive(v, p.p[0], p.p[1], p.p[2], p.p[4], p.p[3], dt, { air: p.p[2] > 0.2, tow: !!p.tow });
    }
  }

  camera(dt) {
    const g = this.g, me = g.me, cam = this.V.R.cam, V = this.V;
    const sk = g.kind === 'skate', big = Math.max(me.hl, 1);
    let dist = sk ? 4.2 : g.kind === 'fly' ? 20 : g.craft === 'fido' ? 6 : me.hl < 1.5 ? 4.6 : T.chaseDistM + Math.max(0, big - 2.3) * 2.2;
    let hgt = sk ? 1.75 : g.kind === 'fly' ? 6 : g.craft === 'fido' ? 2.4 : me.hl < 1.5 ? 1.8 : T.chaseHeightM + Math.max(0, me.h - 1.4) * 1.3;
    if (cam.aspect < 1) { dist *= 1.35; hgt *= 1.25; }
    const sp = clamp(me.v / (g.top * 1.2), 0, 1.2), motion = V.opts.motion;
    if (g.boosting) dist += 0.8 * motion;
    this.dist = this.snap ? dist : damp(this.dist, dist, 3, dt);
    if (this.snap) { this.camX = me.x; this.camY = me.y; }
    this.camX = damp(this.camX, me.x, sk ? 8 : 10, dt); this.camY = damp(this.camY, me.y, g.kind === 'fly' ? 4 : 3, dt);
    const ahead = this.tr.at(me.s + 14 + me.v * 0.3, lerp(this.camX, me.x, 0.7));
    const back = this.tr.at(me.s - this.dist, this.camX);
    const base = this.S.water ? Math.max(0.5, this.sea(back.x, back.z)) * 0.5 : 0;
    V.camPos.set(back.x, base + hgt + this.camY * (g.kind === 'fly' ? 1 : 0.6), back.z);
    V.camLook.set(ahead.x, base * 0.5 + (g.kind === 'fly' ? this.camY : hgt * 0.45 + this.camY * 0.5), ahead.z);
    const fovT = T.fovDeg + (FEEL.speedFov ? T.fovSpeedDeg * motion * (sp * 0.6 + (g.boosting ? 0.5 : 0)) : 0) + V.kickV * 4 * motion;
    this.fov = this.snap ? fovT : damp(this.fov, fovT, 4, dt); V.fov = this.fov;
    V.roll = -me.lean * (sk || me.hl < 1.5 ? 0.04 : 0.015) * motion;
    V.R.fx.blur = (g.boosting ? 0.05 : 0.015 * sp) * motion;
    V.R.focus.copy(this.at(me.s + 12, me.x, 0));
    this.snap = false;
  }
  dispose() { for (const m in this.fleets) this.fleets[m].dispose(); this.root.removeFromParent(); }
}
export function spin(o, dt, k = 25) { const p = o.userData.parts; if (p.r0) p.r0.rotation.y += dt * k; if (p.r1) { if (o.userData.def.name === 'chinook') p.r1.rotation.y -= dt * k; else p.r1.rotation.x += dt * k; } }
