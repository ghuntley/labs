// Draws the simulation: places, people, the doorway a jump leaves, and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Stage } from './gfx/stage.js';
import { Figure, loadBody, loadClips, trimBodies, look as actorLook } from './gfx/actors.js';
import { model, instance, trimModels } from './gfx/kit.js';
import { sweep } from './gfx/assets.js';
import { U } from './gfx/materials.js';
import { Doors, Signs } from './gfx/door.js';
import { openBook, BOOK } from './gfx/book.js';
import { lookOf, peerLook, crowdFor, itemOf, PEERS } from './cast.js';
import { stepsOf } from './campaign.js';
import { T, FEEL } from './tuning.js';
import { clamp, damp, turn, smooth, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = V3(), tmp2 = V3();
const BLUE = 0x7cc8ff, GOLD = 0xffc860, RED = 0xff5040, GREEN = 0x70e0a0;
const inBed = a => a.pose === 'sit' && !!a.mark?.bed;
const GOAL_C = { go: GOLD, use: GOLD, item: GOLD, jump: BLUE, recall: BLUE, drop: GREEN, friend: GREEN, foe: RED, mark: 0xc8a0ff, air: BLUE };
export const ready = loadClips;

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.st = new Stage(this.R, this.fx); this.doors = new Doors(this.R);
    this.signRoot = new THREE.Group(); this.R.scene.add(this.signRoot); this.signs = new Signs(this.signRoot);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.B = {}; this.K = {}; this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peers = []; this.peerFigs = new Map(); this.flyers = [];
    this.time = 0; this.fade = 1; this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.shiftV = 0; this.kick = 0; this.ring = null; this.roll = 0; this.stop = 0; this.slow = 0; this.black = 0;
    this.cam = { x: 0, y: 0, d: 14, ahead: 0 }; this.focus = V3(); this.aim = null; this.n = 0; this.zoom = 1;
    this.st.onThunder = () => this.onThunder?.();
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(q) { this.R.setQuality(q); this.fx.k = this.R.q.fx; }
  get crowdMax() { return { min: 3, low: 6, medium: 10, high: 16, ultra: 24 }[this.R.level] || 8; }

  // ------------------------------------------------------------ loading
  async preload(g) {
    const bodies = new Set([g.p.body]), models = new Set();
    const who = w => { if (w && !['truck', 'alarm'].includes(w)) bodies.add(lookOf(w).body); };
    for (const a of g.actors) bodies.add(a.body || lookOf(a.who).body);
    for (const s of stepsOf(g.scene.steps)) {
      if (s.c === 'cast') who(s.who);
      if (!s.k) continue;
      for (const w of String(s.who || s.from || s.person || '').split(',')) if (s.k !== 'fetch' || w === s.person) who(w);
      for (const i of String(s.items || s.item || '').split(',')) if (i && !s.person && itemOf(i).m) models.add(itemOf(i).m);
      if (s.k === 'sneak') who(g.L.watcher);
      if (s.k === 'evade') who('a2');
      if (s.from === 'truck') models.add('pickup');
      if (s.k === 'ride' && g.L.id === 'road') { models.add('bus'); models.add('sedan2'); }
      if (s.k === 'throw') models.add('pebble');
    }
    if (g.p.carry?.m) models.add(g.p.carry.m);
    if (g.relay) { bodies.add('jumper'); bodies.add('jumperF'); }
    if (g.L.crowd.length && !g.relay) crowdFor(g.L.id).slice(0, 4).forEach(b => bodies.add(b));
    await Promise.all([loadClips(), ...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...[...models].map(async m => { this.K[m] = await model(m); })]);
  }
  async load(g) {
    this.clear();
    if (this.lean) { sweep(3); trimModels(3, 12e6); for (const n of trimBodies(3, 12)) delete this.B[n]; }
    const L = g.L;
    await this.preload(g);
    if (!await this.st.build(L, g.look)) return false;
    this.g = g; this.L = L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.snap = true; this.fireLight = null; this.onPhone = false; this.flyers = []; this.ring = null; this.roll = 0;
    this.st.flashK = this.opts.flash;
    const r = rng(L.seed), folk = crowdFor(L.id).slice(0, 4);
    if (!g.relay) {
      const list = L.crowd.slice().sort((a, b) => Math.abs(a.x - g.p.x) - Math.abs(b.x - g.p.x)).slice(0, this.crowdMax);
      for (const c of list) {
        const f = new Figure(this.B[r.pick(folk)], { shadow: this.R.q.detail > 0, tint: r.pick([0xffffff, 0xd8d0c8, 0xc8d0e0, 0xe0c8c0]) });
        f.root.position.set(c.x, c.y, c.z); f.root.rotation.y = c.yaw; this.root.add(f.root);
        const o = { f, ...c, dir: r() < 0.5 ? 1 : -1, clip: c.clip === 'seated' && f.def.female ? 'seatedF' : c.clip || (c.walk ? null : r.pick(['stand', 'listen', 'think', 'say'])) };
        f.update(0.1, { clip: o.clip, pose: o.pose, far: true }); this.crowd.push(o);
      }
    }
    return true;
  }
  clear() {
    this.doors.clear();
    for (const f of this.figs.values()) { f.book?.userData.dispose(); f.dispose(); }
    for (const f of this.peerFigs.values()) f.dispose();
    for (const c of this.crowd) c.f.dispose();
    this.figs.clear(); this.peerFigs.clear(); this.objs.clear(); this.crowd = [];
    if (this.shield) { this.shield.geometry.dispose(); this.shield.material.dispose(); this.shield = null; }
    this.root?.removeFromParent(); this.root = null; this.g = null; this.st.clear(); this.signs.sweep();
  }

  // ------------------------------------------------------------ figures
  body(name) {
    if (this.B[name]) return this.B[name];
    this.want ||= new Set();
    if (!this.want.has(name)) { this.want.add(name); loadBody(name).then(b => { this.B[name] = b; this.want.delete(name); }).catch(() => {}); }
    return null;
  }
  prop(m) {
    if (this.K[m]) { const o = instance(this.K[m]); this.root.add(o); return o; }
    this.wantM ||= new Set();
    if (!this.wantM.has(m)) { this.wantM.add(m); model(m).then(k => { this.K[m] = k; this.wantM.delete(m); }).catch(() => {}); }
    return null;
  }
  figFor(a) {
    let f = this.figs.get(a); if (f) return f;
    const d = a.body ? { body: a.body, dye: a.dye } : lookOf(a.who), def = this.body(d.body); if (!def) return null;
    f = new Figure(def, { dye: d.dye }); f.yaw = this.yawOf(a); f.z = a.z;
    this.root.add(f.root); this.figs.set(a, f); return f;
  }
  // Turned a little toward the camera so faces read.
  yawOf(a) { return a.pose === 'lie' ? (a.face || 1) * -Math.PI / 2 : inBed(a) ? (a.face || 1) * 1.45 : a.act === 'dive' ? 0 : (a.face || 0) * (a.speed > 0.5 ? 1.4 : a.pose === 'sit' && a.mark?.face ? 1.2 : 1.05); }

  animate(f, a, dt, g) {
    const k = g.talk || g.cue, line = k?.l, talking = !!line && k.who === a && line.w !== 'N' && k.t < k.dur;
    const s = f.s ||= {};
    s.speed = a.speed; s.clip = null; s.clipT = undefined; s.pose = null; s.act = null; s.actT = a.actT; s.k = 0; s.crouch = false; s.combat = false; s.shut = false; s.look = 0; s.walk = null; s.fade = undefined;
    s.talk = talking; s.emo = talking ? line.m : a.me && line?.w === 'N' ? line.m : a.foe ? 'stern' : a.folk ? 'fear' : f.emo || null;
    if (talking) f.emo = line.m;
    s.voice = talking && this.voice ? this.voice() ?? undefined : undefined;
    if (inBed(a)) {
      // look up from the book once someone calls
      if (g.task || (line && line.w !== 'N')) f.up = true;
      f.upK = f.init ? damp(f.upK || 0, f.up ? 1 : 0, 5, dt) : f.up ? 1 : 0; s.pose = 'lounge'; s.k = f.upK;
    }
    else if (a.pose === 'sit') { if (a.lift) s.clip = f.def.female ? 'seatedF' : 'seated'; else { s.pose = 'ground'; s.k = talking ? 0.5 : 0; } }
    else if (a.pose === 'ground') s.pose = 'ground';
    else if (a.pose === 'lie') { s.pose = 'lie'; s.shut = !talking; }
    else if (!a.ground && a.air > 0.25 && !a.act) s.clip = 'fall';
    switch (a.act) {
      case 'use': if (a.actT < 0.8) s.act = 'use'; break;
      case 'phone': if (a.actT < 1.5) s.pose = 'phone'; break;
      case 'grab': if (a.actT < 2 || g.task?.busy) s.pose = 'grab'; break;
      case 'look': case 'focus': case 'point': case 'cower': case 'dive': case 'flail': s.pose = a.act; break;
      case 'still': s.clip = 'fret'; break;
      case 'duck': s.crouch = true; break;
      case 'wave': s.clip = 'wave'; s.clipT = (this.time + a.x) % 2.6; break;
      case 'throw': if (a.actT < 0.9) { s.clip = 'throw'; s.clipT = a.actT + 0.2; } break;
      case 'hurt': if (a.actT < 0.4) { s.act = 'hurt'; s.key = 1; } else if (g.task?.stun > 0) s.clip = 'stun'; break;
      case 'wind': s.act = 'wind'; s.move = 'lunge'; s.wind = a.wind || 0.8; s.key = 1; break;
    }
    if (a.me) {
      if (a.charge > 0.05 && !s.pose) s.pose = 'focus';
      if (g.task?.k === 'sneak' && !s.pose) s.lean = 0.15; else s.lean = 0;
      if (g.talk && this.onPhone && !s.pose && !a.pose) s.pose = 'phone';
      if (f.landT > 0) { f.landT -= dt; if (a.speed < 1 && !s.pose && !s.clip) { s.clip = 'land'; s.clipT = 0.5 - f.landT; s.fade = 0.05; } }
    } else if (a.foe && !s.act && !s.pose && g.task?.k !== 'sneak' && !g.relay) s.combat = a.speed < 0.5;
    if (a.carry && !s.pose && !s.clip) s.pose = a.carry.person ? 'hold' : a.carry.keep ? null : 'carry';
    if (a.held) s.pose = 'hold';
    // eyes on whoever is speaking
    const other = g.talk ? (k.who === a ? (a.me ? g.prevWho : g.p) : k.who) : null;
    if (other && other !== a && !other.hidden && a.pose !== 'lie' && a.speed < 0.5 && Math.abs(other.x - a.x) < 12) {
      const want = Math.atan2(other.x - a.x, (other.z || 0) - (a.z || 0)); let rel = want - f.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); s.look = clamp(rel, -1, 1);
    }
    s.far = this.cam.d > 16;
    f.update(dt, s);
  }

  place(dt) {
    const g = this.g, live = new Set();
    const all = [g.p, ...g.actors];
    for (const a of all) {
      if (a.hidden) { const f = this.figs.get(a); if (f) { f.root.visible = false; if (f.book) f.book.visible = false; live.add(a); } continue; }
      const f = this.figFor(a); if (!f) continue; live.add(a);
      f.root.visible = !(a.me && (this.hideHero || g.exit));
      const want = this.yawOf(a);
      f.yaw = f.cut || a.pose === 'lie' || inBed(a) ? want : turn(f.yaw, want, a.me ? 16 : 8, dt);
      const z = a.z + (a.mark?.z < -5 && Math.abs(a.x - a.mark.x) < 1 && Math.abs(a.y - a.mark.y) < 0.5 ? a.mark.z : 0);
      f.z = f.cut || !f.init ? z : damp(f.z, z, 8, dt); f.cut = false;
      const bed = inBed(a);
      if (f.wasBed && !bed) { f.z = z; f.yaw = want; f.init = false; }
      f.wasBed = bed;
      f.root.position.set(a.x + (bed ? -(a.face || 1) * 0.12 : 0), a.y + (a.pose === 'lie' || bed ? a.lift || 0 : a.pose === 'sit' && a.lift ? a.lift - 0.45 : 0), f.z);
      f.root.rotation.set(0, f.yaw, 0);
      if (Math.abs(a.x - this.cam.x) > this.cam.d * 1.4 && f.init) { f.root.visible = false; continue; }
      this.animate(f, a, dt, g);
      const glow = (a.me ? (a.charge || 0) * 0.8 + (g.aid > 0 ? 0.15 : 0) + (f.glowT || 0) : (f.glowT || 0) + (a.act === 'wind' ? 0.3 : 0)) + (this.L.id === 'sky' ? 0.6 : 0);
      f.glowT = Math.max(0, (f.glowT || 0) - dt * 3);
      f.u.uFx.value.w = glow;
      this.carry(f, a, dt);
      if (bed) this.read(f); else if (f.book) f.book.visible = false;
      if (a.me && g.exit) { if (f.held) f.held.visible = false; if (f.rider) f.rider.root.visible = false; continue; }
      if (bed) this.st.contacts.add(a.x, a.y + a.lift + 0.04, f.z, 2, 0.8, 0.5);
      else if (a.ground || a.pose) this.st.contacts.add(a.x, a.y, f.z, a.pose === 'lie' ? 2.2 : 1.1, 0.9, 0.55);
    }
    for (const [a, f] of this.figs) if (!live.has(a)) { f.book?.userData.dispose(); f.dispose(); this.figs.delete(a); }

    // things lying about and passing vehicles
    const seen = new Set();
    for (const it of g.items) {
      if (it.got || !it.m) continue;
      let o = this.objs.get(it); if (!o) { o = this.prop(it.m); if (!o) continue; o.scale.setScalar(it.s); o.position.set(it.x, it.y, -0.5); o.rotation.y = 0.5; this.objs.set(it, o); }
      seen.add(it);
    }
    for (const pr of g.props) {
      let o = this.objs.get(pr); if (!o) { o = this.prop(pr.m); if (!o) continue; this.objs.set(pr, o); }
      o.position.set(pr.x, pr.y, pr.z); seen.add(pr);
      if (pr.lights) { this.fx.glowAt(tmp.set(pr.x + 2.7, 0.9, pr.z + 0.7), 0xfff0d0, 0.9, 0.05, 3); this.fx.glowAt(tmp.set(pr.x + 2.7, 0.9, pr.z - 0.7), 0xfff0d0, 0.9, 0.05, 3); }
    }
    for (const [k, o] of this.objs) if (!seen.has(k)) { o.removeFromParent(); this.objs.delete(k); }

    // the clear cylinder Davy hides inside
    if (g.shield && !g.away) {
      if (!this.shield) {
        this.shield = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.2, 32, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
          vertexShader: 'varying float vF; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vF = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); vY = uv.y; gl_Position = projectionMatrix * mv; }',
          fragmentShader: 'varying float vF; varying float vY; void main(){ float e = smoothstep(.03, 0., min(vY, 1. - vY)); gl_FragColor = vec4(.7, .9, 1., .06 + pow(vF, 3.) * .6 + e * .5); }' }));
        this.root.add(this.shield);
      }
      this.shield.position.set(g.p.x, g.p.y + 1.1, 0);
    }
    if (g.fire && !g.away && this.L.fire && !this.fireLight) {
      const [x, y, z] = this.L.fire; this.fx.emitter('fire', x, y, z, 1.3);
      this.fireLight = { pos: V3(x, y + 1, z + 1), color: 0xff8a40, i: 30, range: 16, flicker: true }; this.R.setLights([this.fireLight, ...this.R.lights]);
    }
  }
  // Hold an open book in front of the face, or lower it to the lap.
  read(f) {
    if (!f.book) { f.book = openBook(); this.root.add(f.book, f.book.userData.pillow); }
    const b = f.book, k = f.upK || 0, sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), p = f.root.position;
    b.visible = f.root.visible;
    const c = f.book.userData.pillow; c.position.set(p.x - sx * 0.56, p.y + 0.12, p.z - sz * 0.56); c.rotation.set(0, f.yaw, 0); c.rotateX(-0.95);
    f.root.updateMatrixWorld(true); f.worldOf('head', tmp);
    const fwd = 0.4 + k * 0.08, down = 0.12 + k * 0.3;
    b.position.set(tmp.x + sx * fwd, Math.max(p.y + 0.27, tmp.y - down), tmp.z + sz * fwd);
    b.rotation.set(0, f.yaw + Math.PI, 0); b.rotateX(-0.3 - k * 1.0); b.updateMatrixWorld(true);
    for (const [s, g] of [['L', -1], ['R', 1]]) f.reach(s, b.localToWorld(tmp2.set(g * BOOK.w * 0.95, -0.04, 0.02)));
  }
  carry(f, a, dt) {
    const c = a.carry, key = c ? c.m || c.person : null;
    if (f.heldKey !== key) {
      f.held?.removeFromParent(); f.rider?.dispose(); f.held = f.rider = null; f.heldKey = null;
      if (c?.m) { const o = this.prop(c.m); if (o) { f.held = o; o.scale.setScalar(c.big ? c.s * 0.8 : Math.min(c.s, 1.2)); f.heldKey = key; } }
      else if (c?.person) { const d = c.person.body ? { body: c.person.body } : lookOf(c.person.who), def = this.body(d.body); if (def) { f.rider = new Figure(def, {}); this.root.add(f.rider.root); f.heldKey = key; } }
    }
    if (f.held) {
      const yaw = f.yaw, p = f.root.position;
      if (c.keep) { f.worldOf('handR', tmp); f.held.position.set(tmp.x, tmp.y - 0.5, tmp.z); f.held.rotation.y = yaw + Math.PI / 2; }
      else { f.held.position.set(p.x + Math.sin(yaw) * 0.38, p.y + (c.big ? 0.6 : 0.95), p.z + Math.cos(yaw) * 0.38); f.held.rotation.y = yaw; }
    }
    if (f.rider) { const p = f.root.position; f.rider.root.position.set(p.x - (a.face || 1) * 0.55, p.y, p.z - 0.35); f.rider.root.rotation.y = f.yaw; f.rider.update(dt, { speed: a.speed, far: true }); }
  }

  // ------------------------------------------------------------ other jumpers
  drawPeers(dt) {
    const live = new Set();
    for (const p of this.peers) {
      let f = this.peerFigs.get(p.id);
      if (!f) { const d = peerLook(p.id), def = this.body(d.body); if (!def) continue; f = new Figure(def, { dye: d.dye, glow: 0.12 }); f.yaw = 1; this.root.add(f.root); this.peerFigs.set(p.id, f); }
      live.add(p.id); f.yaw = turn(f.yaw, p.face * 1.3, 12, dt);
      f.root.position.set(p.x, p.y, 0.5 - (p.id % 3) * 0.5 - 0.4); f.root.rotation.y = f.yaw;
      f.update(dt, { speed: p.speed, pose: p.carry ? 'hold' : null, far: true });
      this.st.contacts.add(p.x, p.y, f.root.position.z, 1.1, 0.9, 0.5);
    }
    for (const [id, f] of this.peerFigs) if (!live.has(id)) { f.dispose(); this.peerFigs.delete(id); }
  }
  peerJump(p, from, to) { const f = this.peerFigs.get(p.id); if (f && this.g) { this.doorway(f, from, to, PEERS[p.id % PEERS.length], 0.7); f.glowT = 1; } }

  // ------------------------------------------------------------ effects
  screen(x, y, z = 0) { tmp2.set(x, y, z).project(this.R.cam); return { x: (tmp2.x * 0.5 + 0.5) * this.w, y: (-tmp2.y * 0.5 + 0.5) * this.h, on: Math.abs(tmp2.x) < 1 && Math.abs(tmp2.y) < 1 }; }
  // The point on the plane of play under a screen position.
  world(sx, sy) {
    const c = this.R.cam; tmp.set(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(c).sub(c.position).normalize();
    const t = -c.position.z / tmp.z; return { x: c.position.x + tmp.x * t, y: c.position.y + tmp.y * t };
  }
  doorway(f, from, to, color = BLUE, k = 1) {
    const gain = (1 / Math.sqrt(this.R.post.grade.uExp.value)) * k;
    if (FEEL.doorway && f.init) {
      if (this.capN !== this.n) { this.doors.capture(); this.capN = this.n; }
      const a = V3(from.x, from.y + 1, 0).project(this.R.cam), b = V3(to.x, to.y + 1, 0).project(this.R.cam);
      this.doors.open(f, { x: clamp((b.x - a.x) / 2, -0.6, 0.6), y: clamp((b.y - a.y) / 2, -0.4, 0.4) }, color, T.doorS * (this.doorK || 1), gain * 0.8);
    }
    const bed = f.wasBed, o = bed ? f.root.position : { x: from.x, y: from.y, z: 0 };
    for (let i = 0; i < 10 * this.fx.k * k; i++) this.fx.emit(o.x + (Math.random() - 0.5) * (bed ? 1.6 : 0.5), o.y + Math.random() * (bed ? 0.6 : 1.8), o.z + (Math.random() - 0.5) * 0.4, { color, i: 2.5, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.3) * 0.6, life: 0.4 + Math.random() * 0.3, s0: 0.035, s1: 0 });
    this.fx.puff(tmp.set(to.x, to.y + 0.1, 0), { n: 3, color: 0x9a9088, size: 0.35, a: 0.18, life: 0.6, speed: 1.2 });
  }
  shake(k) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = 0xffffff) { this.flashV = Math.max(this.flashV, k); this.R.post.grade.uFlashCol.value.set(c); }
  burst(x, y, color = GOLD, n = 14) { this.fx.burst(tmp.set(x, y, 0.2), { n, color, i: 3, speed: 3, life: 0.6, size: 0.05, grav: 2 }); }

  handle(g, e) {
    if (this.g !== g) return;
    const p = g.p, f = this.figs.get(e.a || p);
    switch (e.type) {
      case 'jump': {
        if (f) { this.doorway(f, e.from, e.to, e.kind === 'yank' ? RED : e.a.dye ?? BLUE, e.a.me ? 1 : 0.6); f.cut = true; f.glowT = 0.9; if (e.a.me) f.landT = e.from.fall > 4 ? 0.5 : 0; }
        if (!e.a.me) break;
        this.ring = { x: e.to.x, y: e.to.y + 1, t: 0, k: e.kind === 'hop' ? 0.6 : 1 };
        this.kick = 1; this.chase = 0.5;
        if (Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y) > 30) this.snap = true;
        if (e.kind === 'eyes') { this.roll = 0.25; this.shiftV = 1; }
        if (e.kind === 'yank') { this.shake(0.6); this.hurtV = 0.6; }
        if (e.kind === 'escape' || e.kind === 'instinct') { this.stop = T.hitStopS; this.shiftV = 0.6; }
        break;
      }
      case 'arrive': this.ring = { x: p.x, y: p.y + 1, t: 0, k: 1 }; this.shiftV = 0.8; this.kick = 1; this.arrived = true; break;
      case 'escape': case 'leave': if (f) { this.doorway(f, p, { x: p.x + 8, y: p.y + 3 }, BLUE, 1.3); } this.shiftV = 1; this.slow = T.slowMoS * 0.6; break;
      case 'send': if (f) { this.doorway(f, p, { x: p.x + 6, y: p.y + 2 }); f.glowT = 1; } this.ring = { x: p.x, y: p.y + 1, t: 0, k: 0.7 }; break;
      case 'fizzle': this.burst(p.x, p.y + 1.2, 0x8090a0, 8); this.shake(0.1); break;
      case 'look': this.st.setLook(e.look).then(() => { if (this.fireLight && this.g === g) this.R.setLights([this.fireLight, ...this.R.lights]); }).catch(() => {}); break;
      case 'fade': this.black = 1.2; break;
      case 'cut': this.snap = true; this.fade = 0.8; break;
      case 'line': this.onPhone = e.l.fx === 'phone' || (this.onPhone && e.l.w === 'davy'); break;
      case 'task': this.onPhone = false; break;
      case 'pick': this.burst(e.item.x, e.item.y + 0.5); break;
      case 'deliver': this.burst(e.x, e.y + 0.6, GREEN); break;
      case 'use': this.burst(e.x, e.y + 1.2, GOLD, 6); break;
      case 'marked': case 'site': this.fx.wave(tmp.set(e.x, e.y + 1, 0.3), 0xc8a0ff, 2.5, 0.6, 2); this.burst(e.x, e.y + 1, 0xc8a0ff); break;
      case 'stage': case 'perfect': case 'leg': this.burst(p.x, p.y + 1.4, GOLD, 12); break;
      case 'took': if (f) { this.doorway(f, e.a, { x: e.a.x + 5, y: e.a.y + 4 }, e.friend ? GREEN : BLUE, 1.2); } this.stop = T.hitStopS; this.shake(0.2); this.ring = { x: e.a.x, y: e.a.y + 1, t: 0, k: 0.8 }; if (e.sea) this.fx.puff(tmp.set(e.a.x, e.a.y + 1, 0), { n: 8, color: 0xc0e0ff, size: 0.5, a: 0.4 }); break;
      case 'grab': this.stop = T.hitStopS * 0.6; break;
      case 'haunt': case 'disarm': f?.hit(); this.burst(e.a.x, e.a.y + 1.8, GOLD, 8); this.stop = T.hitStopS; break;
      case 'caught': this.slow = T.slowMoS; this.flash(0.3, 0xa0d0ff); this.ring = { x: p.x, y: p.y + 1, t: 0, k: 1.2 }; break;
      case 'strike': this.shake(0.25); if (e.a) this.burst(e.a.x + e.a.face, e.a.y + 1.2, RED, 8); break;
      case 'lost': case 'stunned': this.hurtV = 0.7; this.shake(0.5); this.figs.get(p)?.hit(); break;
      case 'retry': this.snap = true; this.fade = 0.7; break;
      case 'land': if (e.drop > 2) { this.shake(Math.min(0.4, e.drop * 0.05)); this.fx.puff(tmp.set(p.x, p.y, 0), { n: 5 }); } break;
      case 'splash': this.fx.burst(tmp.set(e.x, e.y, 0), { n: 30, color: 0xc0e0ff, i: 1, speed: 5, up: 1.5, life: 0.8, size: 0.08 }); this.fx.wave(tmp.set(e.x, e.y, 0), 0xa0d0ff, 2, 0.6, 1); break;
      case 'thud': this.fx.puff(tmp.set(e.x, e.y, 0), { n: 10, size: 0.8 }); this.shake(0.3); break;
      case 'throw': { const o = this.prop('pebble'); if (o) { o.scale.setScalar(1.6); this.flyers.push({ o, ...e, t: -0.25 }); } break; }
      case 'rescued': this.burst(g.safeZone.x, g.safeZone.y + 1.2, GREEN, 20); this.fx.wave(tmp.set(g.safeZone.x, g.safeZone.y + 1, 0.3), GREEN, 3, 0.6, 2); break;
      case 'signal': if (e.bang) { this.shake(0.15); this.flash(0.08, 0xff8060); } break;
      case 'wait': this.black = 0.5; break;
      case 'sfx': this.sfx(e.name, g); break;
    }
  }
  sfx(n, g) {
    const p = g.p;
    if (n === 'thunder') { this.st.flashT = 0.5; this.shake(0.3); }
    else if (n === 'boom') { this.flash(1.2, 0xffc080); this.shake(1); }
    else if (n === 'hit' || n === 'crash' || n === 'clang') { this.shake(0.4); if (n === 'hit') this.figs.get(p)?.hit(); if (n === 'clang' && this.st.tagged.hammer) this.hammerT = 0.6; }
    else if (n === 'shot' || n === 'shots' || n === 'ricochet' || n === 'pop') { this.flash(0.15, 0xffd0a0); this.shake(0.3); if (n === 'ricochet') this.burst(p.x + 0.7, p.y + 1.3, 0xffd080, 16); }
    else if (n === 'shutter') this.flash(0.5);
    else if (n === 'dart') { this.hurtV = 0.7; this.figs.get(p)?.hit(); }
    else if (n === 'steam') for (let i = 0; i < 4; i++) this.fx.puff(tmp.set(6 + (i - 1.5), 1.5, 0), { n: 6, color: 0xd0d0e0, size: 1.4, a: 0.5, life: 2.5, up: 1.5 });
    else if (n === 'splash' || n === 'spill' || n === 'shatter') { const a = g.actors.find(a => a.who === 'bruiser') || p; this.fx.burst(tmp.set(a.x, a.y + 1.8, 0), { n: 30, color: 0xa0d0ff, i: 1.2, speed: 3, life: 0.8, size: 0.06 }); }
    else if (n === 'alarm' || n === 'siren') this.siren = 4;
  }

  // ------------------------------------------------------------ markers
  marks() {
    const g = this.g, t = g.task, S = this.signs, p = g.p;
    if (!t || t.lost || g.visit || this.noMarks) { S.sweep(); return; }
    const gain = 1.6 / Math.max(0.6, this.R.post.grade.uExp.value), sc = clamp(this.cam.d / (this.w < this.h ? 24 : 14), 0.8, 3);
    t.goals().forEach((q, i) => {
      const c = GOAL_C[q.kind] || GOLD, z = q.z ?? 0.4, id = 'g' + i;
      if (q.kind === 'foe' || q.kind === 'friend') { if (t.k === 'relay' && g.near(q, 1)) return; S.show(id, 'site', q.x, q.y + 2.35 + Math.sin(this.time * 4) * 0.08, 0.45 * sc, 0.45 * sc, c, 1, gain); if (q.kind === 'foe' && q.land && t.k !== 'relay' && g.dist(q) < 14) S.show(id + 'l', 'land', q.land.x, q.land.y + 0.95, 0.9, 1.9, BLUE, 0, gain * 0.6); return; }
      if (q.kind === 'jump' || q.kind === 'air' || q.kind === 'recall') { S.show(id, 'land', q.x, q.y + 0.95, 1.1 * (q.z ? 3 : 1), 2 * (q.z ? 3 : 1), c, 0, gain, z); if (q.z) S.show(id + 'b', 'site', q.x, q.y + 6, 4, 4, c, 1, gain, z); }
      else if (q.kind === 'item') S.show(id, 'site', q.x, q.y + (q.item?.spot ? 1.2 : 1.1) + Math.sin(this.time * 3 + i) * 0.08, 0.4 * sc, 0.4 * sc, c, 1, gain);
      else if (q.kind === 'mark' && q.noLand) S.show(id, 'ring', q.x, q.y + 1, 1.6 * sc, 1.6 * sc, c, p.charge || 0.999, gain);
      else S.show(id, 'beacon', q.x, q.y + 1.6 * sc, 1.3 * sc, 3.2 * sc, c, 0, gain);
      if (!q.z && q.kind !== 'air') this.fx.decal(id, q.x, q.y, 0, q.kind === 'drop' ? 1.2 : 0.8, 0, c, 2);
    });
    g.actors.forEach((a, i) => {
      if (!a.foe || a.hidden) return;
      const cone = t.k === 'sneak' || t.k === 'drop' || t.k === 'scatter' || t.k === 'relay';
      const many = t.k === 'drop' || t.k === 'scatter', far = g.dist(a);
      if (cone && a.state !== 'wind' && a.state !== 'chase' && (!many || far < 16 || a.alert > 0.05)) {
        let len = many ? (t.hard ? 10 : 7) : t.sight || T.sightM;
        // stop the cone at the first wall
        if (!a.coneAt || Math.abs(a.coneAt - a.x * a.face) > 0.4) { a.coneAt = a.x * a.face; a.coneLen = len; for (let s = 1; s < len; s += 1) if (!this.L.sees(a.x, a.y + 1.5, a.x + a.face * s, a.y + 1.2)) { a.coneLen = s; break; } }
        len = Math.min(len, a.coneLen);
        const k = many && a.alert < 0.05 ? 0.3 : 0.85;
        S.show('c' + i, 'cone', a.x + a.face * len / 2, a.y + 1.3, len, many ? 1.8 : 2.4, a.alert > 0.05 ? RED : a.warn ? 0xff9030 : t.k === 'sneak' && a.face === a.dir ? 0x90d8ff : 0xffc860, a.alert, gain * (a.warn ? 0.6 + 0.4 * Math.sin(this.time * 18) : k), 0.3, a.face < 0);
      }
      if (a.alert > 0.05 || a.act === 'wind') S.show('a' + i, 'alarm', a.x, a.y + 2.9, 0.6, 0.6, RED, 0, gain * 1.3);
      if (a.act === 'wind' && a.wind) this.fx.decal('w' + i, a.x + a.face * 1.2, a.y, 0, 1.3, 1 - a.st / a.wind, RED, 0);
    });
    if (p.charge > 0.02) S.show('charge', 'ring', p.x, p.y + 2.3, 0.6 * sc, 0.6 * sc, BLUE, p.charge, gain * 1.2);
    if (this.aim && !t.noJump && !t.press) { const q = this.aim; S.show('aim', 'land', q.x, q.y + 0.95, 0.9, 1.9, q.why ? RED : 0xffffff, 0, gain * (q.why ? 0.5 : 0.8)); }
    if (g.relay) g.M.sites.forEach(([x, y], i) => {
      const on = g.w.sites & (1 << i);
      if (!i) { this.fx.decal('safe', x, y, 0, T.relaySafeM, 0, GREEN, 2); S.show('safe', 'beacon', x, y + 3, 2.4, 6, GREEN, 0, gain * 0.7, -0.5); }
      else { S.show('s' + i, 'site', x, y + 2.6, 0.7, 0.7, on ? BLUE : 0x9098a0, on ? 1 : 0, gain); this.fx.decal('s' + i, x, y, 0, 1.2, 0, on ? BLUE : 0x606870, 2); }
    });
    S.sweep();
  }

  // ------------------------------------------------------------ camera
  camera(dt) {
    const g = this.g, p = g.p, L = this.L, t = g.task, C = this.cam, asp = this.w / this.h;
    const tanH = Math.tan(T.camFov * Math.PI / 360);
    // keep a useful width in view on tall screens
    const fit = (d, minW) => Math.max(d, minW / 2 / (tanH * asp));
    let x = p.x, y = p.y + T.camHeightM + (L.lift || 0), d = fit(L.cam * this.zoom, 9);
    if (asp < 1) y -= d * tanH * (L.vista === true ? 0.04 : 0.12);
    const talking = (g.talk || g.ask) && !g.relay;
    if (talking) {
      const who = g.talk?.who, other = who && who !== p ? who : g.prevWho && !g.prevWho.hidden ? g.prevWho : g.actors.find(a => !a.hidden && !a.temp && Math.abs(a.x - p.x) < 6);
      const pair = other && !other.hidden && Math.abs(other.x - p.x) < 9 && Math.abs(other.y - p.y) < 3;
      if (pair) { x = (p.x + other.x) / 2; y = (p.y + other.y) / 2 + 1.25 + (L.vista === true ? 1.2 : 0); d = fit(Math.max(T.camTalkM, Math.abs(p.x - other.x) * 1.5 + 4), Math.abs(p.x - other.x) + 3.5); }
      else if (who && who !== p && !who.hidden) { x = who.x; y = who.y + 1.25; d = fit(T.camTalkM * 1.2, 6); }
      else { d = fit(Math.max(T.camTalkM * 1.3, L.cam * (L.vista ? 1 : 0.75)), 8); y = p.y + 1.4 + (L.lift || 0); }
      if (L.id === 'sky') { x = p.x + 2; y = p.y - 1.5; d = fit(16, 10); }
      y -= d * tanH * 0.18; // leave room for subtitles
    } else if (t) {
      if (FEEL.lookAhead) C.ahead = damp(C.ahead, p.speed > 1 ? p.face * T.camLookM : C.ahead * 0.98, T.camLookRate, dt);
      x += C.ahead;
      const gs = t.goals();
      if (gs.length) {
        const q = gs.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
        const dx = q.x - p.x, dy = q.y - p.y, wide = t.def.far || t.k === 'climb' || t.k === 'catch' || t.k === 'jump' || t.k === 'mark' && q.noLand;
        if (wide || Math.hypot(dx, dy) < 16) {
          const k = wide ? 0.5 : 0.25; x = p.x + dx * k + C.ahead * (wide ? 0 : 0.5); y += dy * k;
          if (wide) d = Math.max(d, (Math.abs(dx) + 8) / 2 / (tanH * asp), (Math.abs(dy) + 8) / 2 / tanH);
          if (q.z) d = Math.max(d, 34);
        }
      }
      if (t.k === 'sneak' && t.foes) {
        // keep the next watcher in frame
        const a = t.guards.filter(a => g.dist(a) < 22).sort((a, b) => g.dist(a) - g.dist(b))[0];
        if (a) { const dx = a.x - p.x, dy = a.y - p.y; d = Math.max(d, Math.min(asp < 1 ? 48 : 40, (Math.abs(dx) + (asp < 1 ? 4 : 7)) / 2 / (tanH * asp))); const half = d * tanH * asp; x = p.x + Math.sign(dx) * Math.min(Math.abs(dx) * 0.5, half - 1.5); y = p.y + T.camHeightM + (L.lift || 0) + dy * 0.5 - (asp < 1 ? d * tanH * 0.12 : 0); }
      }
      if (t.k === 'catch') { const gap = p.y - t.a.y; x = (p.x + t.a.x) / 2; y = (p.y + t.a.y) / 2 + 1; d = fit(Math.max(12, (gap + 6) / 2 / tanH), Math.abs(p.x - t.a.x) + 6); }
      if (t.k === 'fall' && t.D) { y = Math.min(y, t.D.y + 1); d = Math.max(d, 20); if (!p.ground) y = p.y + 1; }
      if (t.k === 'bait' || t.k === 'escape' && t.a) { d = Math.max(d, fit(d, 12)); if (t.a && asp < 1) x = (p.x + t.a.x) / 2; }
    }
    // stay inside small interiors
    if (L.sealed && !talking) { const half = d * tanH * asp; if (L.x1 - L.x0 > half * 2) x = clamp(x, L.x0 + half - 1, L.x1 - half + 1); else x = (L.x0 + L.x1) / 2; }
    if (this.snap) { C.x = x; C.y = y; C.d = d; this.snap = false; }
    else { if (t?.k === 'catch') C.y -= T.catchMps * dt; const k = t?.k === 'catch' ? 5 : this.chase > 0 ? T.camJumpFollow : talking ? 2.5 : T.camFollow; C.x = damp(C.x, x, k, dt); C.y = damp(C.y, y, k * 0.8, dt); C.d = damp(C.d, d, T.camZoomRate, dt); }
    this.chase = (this.chase || 0) - dt;
    const cam = this.R.cam, pitch = L.pitch ?? T.camPitch, m = this.opts.motion;
    const side = talking ? Math.sin(this.time * 0.15) * 0.06 * m : 0;
    cam.position.set(C.x + side * C.d, C.y + C.d * pitch, C.d);
    if (L.id === 'heli' || L.id === 'flight') cam.position.y += Math.sin(this.time * 1.3) * 0.15 * m;
    if (L.id === 'train') cam.position.y += Math.sin(this.time * 23) * 0.012 * m;
    tmp.set(C.x, C.y, 0);
    let fov = T.camFov + (FEEL.fovKick ? this.kick * T.fovKick * m : 0);
    let roll = 0; this.cineAt = null;
    if (this.cine) { const c = this.cine(this, g, dt); if (c) { cam.position.copy(c.pos); tmp.copy(c.look); fov = c.fov || fov; roll = c.roll || 0; if (c.track) { C.x = tmp.x; C.y = tmp.y; C.d = this.focusD = cam.position.distanceTo(tmp); this.cineAt = tmp.clone(); } } }
    const sh = this.trauma * this.trauma * this.opts.shake;
    if (sh > 0.001) { cam.position.x += (Math.sin(this.time * 47) + Math.sin(this.time * 31)) * 0.5 * T.shakeM * sh; cam.position.y += (Math.sin(this.time * 53 + 1) + Math.sin(this.time * 37)) * 0.5 * T.shakeM * sh; }
    cam.lookAt(tmp);
    if (roll) cam.rotateZ(roll);
    if (this.roll > 0.001) cam.rotateZ(Math.sin(this.roll * 12) * this.roll * m);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const want = this.dofK ?? (talking ? 0.6 : 0.3) * (L.dof ?? 1); this.dof = this.dof === undefined ? want : damp(this.dof, want, 3, dt);
  }

  // How fast the world should run this frame.
  scale(dt) {
    if (this.stop > 0) { this.stop -= dt; if (FEEL.hitStop) return 0; }
    if (this.slow > 0) { this.slow -= dt; if (FEEL.slowMo) return T.slowMo; }
    return 1;
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt; this.n++;
    const p = g.p, G = this.R.post.grade;
    if (this.arrived) { this.arrived = false; const f = this.figFor(p); if (f) f.glowT = 1.2; }
    this.camera(dt);
    this.st.contacts.begin();
    this.place(dt); this.drawPeers(dt); this.marks();
    for (const c of this.crowd) if (Math.abs(c.x - this.cam.x) < this.cam.d * 1.3) this.st.contacts.add(c.x, c.y, c.z, 1.1, 0.9, 0.5);
    this.st.contacts.flush();
    for (const c of this.crowd) {
      if (c.walk) { c.x += c.dir * 1.2 * dt; if (c.x > c.walk[1]) c.dir = -1; if (c.x < c.walk[0]) c.dir = 1; c.f.root.position.x = c.x; c.f.root.rotation.y = c.dir * 1.5; }
      const vis = Math.abs(c.x - this.cam.x) < this.cam.d * 1.3; c.f.root.visible = vis; if (!vis) continue;
      c.acc = (c.acc || 0) + dt; if ((c.i = ((c.i ?? Math.floor(Math.random() * 2)) + 1) % 2)) continue;
      c.f.update(c.acc, { speed: c.walk ? 1.2 : 0, clip: c.clip, pose: c.pose, far: true }); c.acc = 0;
    }
    this.flyers = this.flyers.filter(o => {
      o.t += dt; const u = clamp(o.t / T.throwS, 0, 1); o.o.visible = o.t > 0;
      o.o.position.set(o.from.x + (o.to.x - o.from.x) * u, o.from.y + (o.to.y - o.from.y) * u + Math.sin(u * Math.PI) * 3, 0);
      if (u >= 1) { o.o.removeFromParent(); this.handle(g, { type: 'splash', x: o.to.x, y: o.to.y }); this.onSplash?.(); return false; }
      return true;
    });
    if (this.hammerT > 0 && this.st.tagged.hammer) { this.hammerT -= dt; this.st.tagged.hammer.position.y = 3.2 - Math.sin(clamp(this.hammerT / 0.6, 0, 1) * Math.PI) * 1.6; }
    if (this.siren > 0 || g.task?.kind === 'alarm') { this.siren = (this.siren || 0) - dt; if (Math.random() < dt * 6) this.R.flashLight(tmp.set(p.x + 4, p.y + 2.5, 2), Math.floor(this.time * 4) % 2 ? 0xff2010 : 0x2040ff, 20 * this.opts.flash, 16, 0.15); }
    if (p.charge > 0.05 && Math.random() < dt * 40) { const a = Math.random() * 6.28; this.fx.emit(p.x + Math.cos(a) * 1.2, p.y + 1 + Math.sin(a) * 1.2, 0.2, { color: BLUE, i: 3, vx: -Math.cos(a) * 3, vy: -Math.sin(a) * 3, life: 0.4, s0: 0.04, s1: 0.01 }); }
    if (this.L.id === 'sky') for (let i = 0; i < 3; i++) this.fx.emit(p.x + (Math.random() - 0.5) * 30, p.y - 20, (Math.random() - 0.5) * 10, { color: 0x8090b0, i: 0.8, vy: 40, life: 1, s0: 0.07, s1: 0.05 });

    this.focus.set(this.cam.x, this.cam.y, this.cineAt ? this.cineAt.z : 0); U.uPlayer.value.set(p.x, p.y, 0);
    this.doors.update(dt); this.st.update(dt, this.time, this.focus); this.fx.update(dt);
    actorLook.key.value.copy(this.R.keyCol).multiplyScalar(this.R.keyBase * (g.talk ? 0.9 : 0.65));

    this.trauma = Math.max(0, this.trauma - dt * T.traumaPerS); this.kick = damp(this.kick, 0, 6, dt); this.roll = damp(this.roll, 0, 1.5, dt);
    this.hurtV = damp(this.hurtV, 0, 2.5, dt); this.flashV = damp(this.flashV, 0, 6, dt); this.shiftV = damp(this.shiftV, (p.charge || 0) * 0.7, 8, dt);
    let fade = this.fade; if (this.black > 0) { this.black -= dt; fade = Math.max(fade, smooth(Math.min(1, this.black * 2.5))); }
    const danger = g.task?.meter?.bad ? g.task.meter.v * 0.25 : 0;
    G.uFx.value.set(this.L.id === 'sky' ? 0.03 * this.opts.motion : 0, Math.max(this.hurtV * 0.8, danger), this.flashV * this.opts.flash, fade);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    if (this.ring && FEEL.ripple) {
      const r = this.ring; r.t += dt; const u = r.t / 0.5;
      if (u >= 1) { this.ring = null; G.uJump.value.w = 0; }
      else { tmp.set(r.x, r.y, r.z || 0).project(this.R.cam); G.uJump.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, u, (1 - u) * r.k * this.opts.motion); }
    } else G.uJump.value.w = 0;
    G.uDof.value.set(this.focusD || this.cam.d, this.dof);
    this.R.render(dt, this.focus);
  }
}
