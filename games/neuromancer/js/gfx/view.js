// Draws the Game: sets, people, crowds, camera and feedback.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { trimTex } from './assets.js';
import { buildSet } from './sets.js';
import { CourseView } from './course.js';
import { Fx } from './fx.js';
import { Cues } from './cues.js';
import { loadFlip } from './flip.js';
import { airLight, airLevel } from './world/air.js';
import { Stage, DECK_VOICES } from './stage.js';
import { Director, facing, swivel } from './director.js';
import { Follow, chooseView, inTheWay } from './follow.js';
import { lineInfo, loadLips } from './cast/face.js';
import { person, preload, lightPerson, dropPerson, arm, receiver, holdLine, crowdFor, bodiesOf, trimCast } from './people.js';
import { instance } from './models.js';
import { caster, makeLight } from './world/light.js';
import { loadBody } from './actors.js';
import { T, FEEL, FOES } from '../../core/tuning.js';
import { CAST } from '../../core/cast.js';
import { free, inside, findPath } from '../../core/layouts.js';
import { walk, castOf, calls } from '../../core/script.js';
import { clamp, damp, dampAngle, wrap, rng, hashStr, sat, dist2 } from '../../core/util.js';

const _l = [0, 0, 0], _v = new THREE.Vector3(), _d = new THREE.Vector3();
// What lies underfoot in each place, for the dust and spray that steps and falls raise.
const GROUND = { beach: 'sand', meadow: 'grass', garden: 'sand', port: 'wet' };
// Voices from nowhere in particular, which leave the camera where it is.
const AMBIENT = new Set(['patron', 'doorlock', 'host', 'car', 'surgeon']);
const DYES = [null, null, null, '#3a3e48', '#6a2a2a', '#2a4a6a', '#5a5a3a', '#8a8070', '#1e1e22', '#4a3a5a'];
const LOITER = { chat: ['drink', 'hold', 'talk', 'talk', ''], resto: ['table'], dome: ['cheer', 'clap', 'talk', 'crossed', ''], ninsei: ['', 'talk', 'text', 'look', 'crossed'], freeside: ['', 'talk', 'hold', 'look', 'dance'], lobby: ['', 'text', 'idle2', 'talk'], sprawl: ['', 'text', 'crossed', 'talk', 'look'] };

export class View {
  constructor(canvas, tier) {
    this.R = new Renderer(canvas, tier); this.fx = new Fx(this.R.scene, this.R.q.parts); this.cues = new Cues(this.R.scene, this.R.q.parts); this.R.flashes = this.cues.lights;
    this.cues.light = (x, y, z) => { if (!this.K) return [0.5, 0.5, 0.5]; const L = airLight(this.K.W, x, y, z); return L.amb.map((v, i) => v + L.key[i] * 0.6); }; this.stage = new Stage(this); this.director = new Director(); this.follow = new Follow();
    this.t = 0; this.yaw = 0; this.pitch = 0.18; this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.dist = T.camDistM;
    this.people = new Map(); this.crowd = []; this.peers = new Map(); this.k = {}; this.tr = 0; this.fl = 0; this.flC = [1, 1, 1];
    this.opt = { shake: 1, flash: 1, motion: 1 }; this.fade = 1; this.fadeTo = 0; this.gen = 0; this.idleLook = 0; this.loading = false; this.sets = 0;
    this.world = new THREE.Group(); this.R.scene.add(this.world);
  }
  kick(k, v) { this.k[k] = Math.max(this.k[k] || 0, v); }
  trauma(v) { this.tr = Math.min(1, this.tr + v); }
  flash(c, v) { if (this.t - (this.lastFlash || -9) < 0.34) return; this.lastFlash = this.t; this.flC = c; this.fl = Math.max(this.fl, v); }

  // ------------------------------------------------------------ loading
  clearPeople() { for (const e of this.people.values()) this.drop(e); this.people.clear(); for (const e of this.peers.values()) this.drop(e); this.peers.clear(); }
  drop(e) { if (e.f) dropPerson(e.f); e.seat?.removeFromParent(); e.gone = true; }
  clearCrowd() { for (const c of this.crowd) dropPerson(c.f); this.crowd = []; }
  endCourse() { if (this.cv) { this.cv.dispose(); this.cv = null; } }

  async loadSet(id, variant, looks = []) {
    const key = id + ':' + variant, gen = ++this.gen; this.loading = true;
    try {
      this.endCourse(); this.stage.reset(); this.clearPeople(); this.fx.clear(); this.cues.clear(); this.R.extra = [];
      if (this.setKey !== key || this.dirty) { this.clearCrowd(); trimCast(new Set([...bodiesOf(looks), ...crowdFor(id)])); }
      const need = Promise.all([preload(looks), this.R.q.lite || !looks.length ? null : loadLips(), looks.length ? loadFlip(this.R.q.lite ? 512 : 1024) : null]);
      if (this.setKey !== key || this.dirty) {
        if (this.K) { this.K.dispose(); this.K = null; } this.clearCrowd(); this.setKey = null;
        this.sets++;
        const K = await buildSet(id, variant, this.R);
        if (gen !== this.gen) { K.dispose(); return false; }
        this.K = K; this.setKey = key; this.dirty = false; this.R.scene.add(K.group);
        await this.makeCrowd(K, gen);
      }
      await need; if (gen !== this.gen) return false;
      await this.R.setLook(this.K.look); this.R.lamps = this.K.lamps; this.K.group.visible = true; this.world.visible = true; this.K.attach();
      this.R.cam.near = 0.08; this.R.cam.far = 1500; this.fov = T.fovDeg;
      const W = this.K.W, sun = W.L.sun ? (W.L.sun.c[1] / Math.PI) * 0.5 : 0;
      this.ground = W.look.rain || W.look.wet > 0.4 ? 'wet' : GROUND[id] || 'hard';
      this.cues.gain = clamp(0.8 + (airLevel(W) + sun) * 1.2, 0.9, 2.2);
      return true;
    } finally { if (gen === this.gen) this.loading = false; }
  }
  async enter(g) {
    this.g = g; const sc = g.sc;
    const looks = [g.p.look, ...[...g.actors.values()].map(a => a.look)];
    walk(sc.steps, s => { if (s.t === 'do' && s.cmd === 'show') for (const c of s.args) looks.push(castOf(c).look); if (s.t === 'fight') for (const f of s.foes) looks.push(FOES[f].look); if (s.t === 'sneak') looks.push(sc.opts.watch || 'guard'); if (s.who && (s.t === 'chase' || s.t === 'flee')) looks.push(s.who); });
    const ok = await this.loadSet(sc.set, sc.variant, looks);
    if (!ok) return false;
    this.yaw = g.camYaw; this.pitch = 0.16; this.snap = true; this.lastWho = this.partner = this.focusOn = this.subject = null; this.hideMe = false; this.wasTalking = false; this.solo = null; this.deckN = 0; this.shotLine = null; this.occl = new Set(); this.reveal = false; this.follow.reset(); this.aim = 'enter'; this.aimed = null; this.pinned = false; this.driftT = 0; this.drift = 0; this.idleSince = false; this.calls = calls(sc.steps); this.call = false; this.mode = 'play';
    if (sc.set === 'stacks' && sc.id === '20.2' || sc.id === '15.3') this.stage.run('drone', 1);
    await Promise.all([this.ensure('me', g.p), ...[...g.actors.values()].map(a => this.ensure(a.id, a))]);
    // a long session would otherwise keep every texture ever seen on the GPU
    if (this.sets >= 6) {
      this.sets = 0; const keep = new Set();
      this.R.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { keep.add(m.map); keep.add(m.normalMap); if (m.uniforms?.map) keep.add(m.uniforms.map.value); } });
      trimTex(keep);
    }
    return true;
  }
  async backdrop(id = 'ninsei', variant = '') { this.g = null; const ok = await this.loadSet(id, variant); if (ok) { this.mode = 'menu'; this.snap = true; } return ok; }
  async startCourse(c) {
    const gen = ++this.gen; this.loading = true; this.endCourse(); this.fx.clear(); this.cues.clear(); this.R.extra = [];
    if (!this.g) this.stage.reset(); // a raid entered straight from the menu
    if (this.K) this.K.group.visible = false; this.world.visible = false;
    if (c.id === 'october') preload(['boy', 'linda2', 'case']).catch(() => {});
    const cv = await new CourseView(this.R, this.fx).load(c);
    if (gen !== this.gen) { cv.dispose(); return false; }
    this.cv = cv; this.loading = false; cv.update(0.016, { snap: true }); return true;
  }
  async stopCourse() {
    this.gen++; this.loading = false; this.endCourse(); this.fx.clear(); this.cues.clear();
    for (const f of this.stage.figs) dropPerson(f); this.stage.figs = [];
    if (this.K) { this.K.group.visible = true; this.world.visible = true; await this.R.setLook(this.K.look); this.R.lamps = this.K.lamps; }
    this.R.cam.near = 0.08; this.R.cam.far = 1500; this.fov = T.fovDeg; this.R.cam.up.set(0, 1, 0); this.snap = true; this.aim = 'enter';
  }

  ensure(id, a) {
    let e = this.people.get(id);
    if (e && e.look === a.look && e.a === a) return e.job;
    if (e) this.drop(e);
    e = { id, a, look: a.look, f: null, alpha: this.snap ? 1 : 0, flash: 0 };
    this.people.set(id, e);
    e.job = person(a.look).then(f => { if (!f) return; if (e.gone) { dropPerson(f); return; } e.f = f; caster(f.root); this.world.add(f.root); }).catch(err => console.warn(err));
    return e.job;
  }

  // ------------------------------------------------------------ crowd
  async makeCrowd(K, gen) {
    const n = Math.round((K.crowd || 0) * this.R.q.crowd); if (!n) return;
    const L = K.L, r = rng(hashStr(K.id) + 7), A = L.areas[0];
    let bodies = crowdFor(K.id); if (n < bodies.length || this.R.q.detail < 2) bodies = bodies.slice(0, Math.max(3, Math.min(n, this.R.q.detail < 2 ? 5 : 8)));
    const loiter = LOITER[K.id] || ['', 'talk', 'idle2', 'idle3', ''];
    await Promise.all([...new Set(bodies)].map(loadBody));
    const spot = () => { for (let i = 0; i < 30; i++) { const x = r.range(A[0] + 0.5, A[2] - 0.5), z = r.range(A[1] + 0.5, A[3] - 0.5); if (free(L, x, z, 0.5) && Object.values(L.marks).every(m => Math.hypot(m[0] - x, m[1] - z) > 1.3)) return [x, z]; } return null; };
    const fixed = K.W?.meta.crowdAt || [];
    for (let i = 0; i < n; i++) {
      const fx = fixed[i]; if (fixed.length && !fx && !L.street && !K.W.meta.crowdMore) break;
      const s = fx ? [fx[0], fx[1]] : spot(); if (!s) continue;
      const walk = !fx && (L.street || K.panic || (K.id === 'lobby' && r() < 0.6)), brolly = walk && K.umbrellas && r() < 0.35;
      const f = await person('crowd', { body: bodies[i % bodies.length], crowd: true, brolly, dye: i < bodies.length ? null : r.pick(DYES), dyeK: 0.7, h: r.range(0.94, 1.05) });
      if (gen !== this.gen) { dropPerson(f); return; }
      const c = { f, x: s[0], z: s[1], yaw: r() * 6.28, walk, dir: r() < 0.5 ? 1 : -1, sp: K.panic ? r.range(3, 5) : f.pace * r.range(1, 1.2), pose: walk ? '' : r.pick(loiter), ph: r() * 10 };
      if (fx) { c.yaw = fx[2]; c.pose = fx[3] === 'sit' && (K.id === 'chat' || K.id === 'resto') ? 'table' : fx[3] || (r() < 0.5 ? r.pick(loiter) : ''); c.y = fx[4] || 0; }
      else if (K.id === 'dome') { c.yaw = Math.atan2(-c.x, -c.z); if (Math.hypot(c.x, c.z) < 7) { c.x *= 1.6; c.z *= 1.6; } if (!free(L, c.x, c.z)) { dropPerson(f); continue; } }
      else if (K.id === 'arcade') { c.pose = 'work'; const side = i % 4; c.z = r.range(-8, 4); if (side === 0) { c.x = -3.75; c.yaw = -Math.PI / 2; } else if (side === 1) { c.x = 3.75; c.yaw = Math.PI / 2; } else { c.z = r.range(-5.5, 1.5); c.x = side === 2 ? -1.05 : 1.05; c.yaw = side === 2 ? Math.PI / 2 : -Math.PI / 2; } if (Math.abs(c.z + 3) < 1.2 && c.x < -3 || Math.abs(c.z + 5) < 1.2 && c.x > 3) c.z += 2.5; }
      else if (K.id === 'chat') { const b = L.blocks[1 + (i % 5)], a = i * 2.4; c.x = b[0] + Math.cos(a) * 1.0; c.z = b[1] + Math.sin(a) * 1.0; c.yaw = Math.atan2(b[0] - c.x, b[1] - c.z); if (Object.values(L.marks).some(m => Math.hypot(m[0] - c.x, m[1] - c.z) < 1.1) || !inside(L, c.x, c.z, 0.3)) { c.x = -5 + (i % 6) * 2 + 0.3; c.z = -3.6; c.yaw = Math.PI; if (Math.abs(c.x + 0.5) < 1.8) { dropPerson(f); continue; } } }
      else if (K.id === 'resto') { const b = L.blocks[1 + (i % 4)], j = (i / 4) | 0, a = j * 2.1 + b[0]; c.x = b[0] + Math.sin(a) * 1.15; c.z = b[1] + Math.cos(a) * 1.15; c.yaw = a + Math.PI; c.pose = 'table'; }
      if (brolly) { c.brolly = instance('brolly', { shadow: false }); f.root.add(c.brolly); f.gear.push(c.brolly); }
      if (walk && !L.street) { c.tx = c.x; c.tz = c.z; c.spot = spot; }
      if (i < 10) caster(f.root); this.shade(c, f, c.x, K.floorAt(c.x, c.z) + 1.2, c.z);
      K.group.add(f.root); this.crowd.push(c);
    }
  }
  // Light a figure from the baked world around it.
  shade(e, f, x, y, z, o = {}) {
    const K = this.K; e.L ||= makeLight();
    const L = K.figure(x, y, z, { L: e.L, talk: o.talk, toward: o.toward, view: o.view, face: o.face, side: o.side, edge: o.edge });
    let r = L.sh[0], g = L.sh[1], b = L.sh[2];
    for (const k of L.keys) { r += k.col[0] * 0.4; g += k.col[1] * 0.4; b += k.col[2] * 0.4; }
    if (o.add) { r += o.add; g += o.add; b += o.add; L.sh[0] += o.add; L.sh[1] += o.add; L.sh[2] += o.add; }
    _l[0] = r; _l[1] = g; _l[2] = b;
    lightPerson(f, _l, L);
    if (!o.keep) f.u.uKey.value.copy(L.dir).multiplyScalar(0.8);
    return L;
  }
  updateCrowd(dt) {
    const K = this.K, A = K.L.areas[0], cam = this.R.cam.position, p = this.g?.p;
    this.crowd.forEach((c, i) => {
      let sp = 0;
      if (c.walk) {
        sp = c.sp;
        if (c.spot) { const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz); if (d < 0.3) { const s = c.spot(); if (s) [c.tx, c.tz] = s; } else { c.x += dx / d * sp * dt; c.z += dz / d * sp * dt; c.yaw = dampAngle(c.yaw, Math.atan2(dx, dz), 8, dt); } }
        else {
          c.z += c.dir * sp * dt; c.yaw = c.dir > 0 ? 0 : Math.PI; if (c.z > A[3] + 6) c.z = A[1] - 6; if (c.z < A[1] - 6) c.z = A[3] + 6;
          for (const b of K.L.blocks) { const bx = b.length === 3 ? b[0] : (b[0] + b[2]) / 2, bz = b.length === 3 ? b[1] : (b[1] + b[3]) / 2, br = (b.length === 3 ? b[2] : Math.max(b[2] - b[0], b[3] - b[1]) / 2) + 0.6; if (Math.abs(c.z - bz) < br + 1.5 && Math.abs(c.x - bx) < br) c.x += (c.x > bx || bx < A[0] + 2 ? (bx > A[2] - 2 ? -1 : 1) : -1) * dt * 1.5; }
          if (p && Math.abs(c.z - p.z) < 1.5 && Math.abs(c.x - p.x) < 0.8) c.x += (c.x > p.x ? 1 : -1) * dt * 1.5;
        }
      }
      const d = Math.hypot(c.x - cam.x, c.z - cam.z);
      c.f.root.visible = d < 70 && d > (this.talking || this.mode === 'menu' ? 2.5 : FEEL.followCam ? 0.5 : 1.3);
      if (!c.f.root.visible) return;
      if (FEEL.followCam) {
        const want = p && !this.talking && !this.camHook && this.mode === 'play' ? Math.min(sat((d - 0.6) / 0.8), inTheWay(cam.x, cam.z, p.x, p.z, c) ? 0.15 : 1) : 1;
        c.alpha = this.snap || c.alpha === undefined ? want : damp(c.alpha, want, 10, dt); c.f.u.uAlpha.value = c.alpha > 0.98 ? 1 : c.alpha;
      }
      c.acc = (c.acc || 0) + dt;
      if (d > 25 && (this.frame + i) % 3 && c.f.init) return;
      c.f.update(c.acc, { x: c.x, y: K.floorAt(c.x, c.z) + (c.y || 0), z: c.z, yaw: c.yaw, speed: sp, pose: c.pose, dist: d }); c.acc = 0;
      if (c.brolly) { c.f.root.updateMatrixWorld(true); c.f.root.worldToLocal(c.f.bone('handL').getWorldPosition(_v)); c.brolly.position.set(_v.x - 0.03, _v.y - 0.05, _v.z + 0.06); c.brolly.rotation.z = 0.12; }
      if ((this.frame + i) % 10 === 0 && c.walk) this.shade(c, c.f, c.x, K.floorAt(c.x, c.z) + 1.2, c.z);
      if (d < 30) this.fx.shadow(c.x, K.floorAt(c.x, c.z) + 0.02, c.z, 0.5, 0.3);
    });
  }

  // ------------------------------------------------------------ events
  event(e) {
    const g = this.g, C = this.cues, p = g?.p; if (!g) return;
    const y = this.K ? this.K.floorAt(p.x, p.z) : 0, me = this.people.get('me');
    const ent = f => this.people.get(f.id);
    const molly = p.look.startsWith('molly');
    switch (e.type) {
      case 'fx': if (['cart', 'shatter', 'phones'].includes(e.name) && !e.past) this.reveal = true; if (!['sfx', 'optic'].includes(e.name)) { this.stage.run(e.name, e.v); if (['kickcrab', 'day'].includes(e.name)) this.dirty = true; } else if (e.name === 'sfx') this.sfx(e.v); break;
      case 'cut': this.yaw = g.camYaw; this.snap = true; this.aim = 'cut'; break;
      case 'hide': { const o = this.people.get(e.id); if (o) { o.leaving = true; } break; }
      case 'leave': this.fadeTo = 1; break;
      case 'swing': if (me?.f?.claws) { me.f.claws.visible = true; me.clawT = 0.6; } break;
      case 'hit': case 'kill': {
        const f = e.f, o = ent(f), kill = e.type === 'kill'; if (o) { o.flash = 1; if (o.f) o.f.flinch = 1; }
        const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, holo = CAST[f.look]?.holo, fy = this.K ? this.K.floorAt(f.x, f.z) : y;
        const hx = f.x - ux * 0.2, hy = fy + (e.heavy ? 1.45 : 1.3), hz = f.z - uz * 0.2, k = kill ? 1.6 : e.heavy ? 1.3 : 1;
        if (holo) {
          C.bits(f.x, fy + 1.1, f.z, holo, { n: kill ? 70 : 18, sp: kill ? 3.5 : 2.5, life: kill ? 0.9 : 0.4, d: [ux, 0.3, uz], box: kill ? [0.3, 0.9, 0.3] : [0.2, 0.3, 0.2] });
          C.glow(hx, hy, hz, holo, 0.6 * k, 0.15, 2); if (kill) { C.ripple(f.x, fy, f.z, holo, 2.2, 0.5); C.lamp(f.x, fy + 1.2, f.z, holo, 12, 0.4); }
        } else {
          const ranged = e.ranged || (kill && this.shotAt === this.t);
          C.blow(hx, hy, hz, molly ? '#c8e4ff' : '#ffdcb0', ranged ? T.blowM * 0.65 : T.blowM * k, ranged ? T.blowSec * 0.85 : T.blowSec + 0.05 * k);
          if (molly && !ranged) C.sparks(hx, hy, hz, '#c0e0ff', { n: 6 * k, sp: 5, life: 0.18, s: 0.008, d: [ux, 0.2, uz], e: 3 });
          // sweat and dust knocked loose
          C.drops(hx, hy, hz, { n: 16 * k, sp: 4 * k, d: [ux, 0.4, uz], spread: 0.8, life: 0.45, s: 0.016, a: 0.9, floor: fy, k: 5 });
          C.dust(hx, hy, hz, { n: 2 * k, s: 0.08, s1: 0.35 * k, sp: 1.5, d: [ux, 0.2, uz], spread: 0.6, life: 0.5, a: 0.25 });
          if (ranged) C.sparks(hx, hy, hz, molly ? '#a0e0ff' : '#ffc070', { n: 6, sp: 4, life: 0.2, d: [-ux, 0.3, -uz] });
          if (kill) C.after(T.fallSec, () => { this.thud(f.x + ux * 0.4, f.z + uz * 0.4); });
          else if (e.heavy) C.step(f.x, fy, f.z, this.ground, 1.5, [ux, 0.3, uz]);
        }
        this.trauma(kill ? 0.4 : e.heavy ? 0.3 : e.ranged ? 0.08 : 0.18); break;
      }
      case 'shoot': {
        const col = molly ? '#a0e0ff' : '#ffc070', [mx, my, mz] = this.muzzle(me, p, y);
        this.shotAt = this.t; C.tracer(mx, my, mz, e.x, y + 1.3, e.z, col, { w: molly ? 0.012 : 0.016 });
        if (molly) C.glow(mx, my, mz, col, 0.15, 0.06, 2); else this.gunfire(mx, my, mz, e.x - p.x, e.z - p.z, col);
        if (me) me.gunT = 1.5; this.trauma(0.08); break;
      }
      case 'foeShot': {
        const holo = CAST[e.f.look]?.holo, col = e.f.d.beam ? '#ff1010' : holo || '#ff9040', [mx, my, mz] = this.muzzle(ent(e.f), e.f, y);
        let tx = e.x + (e.x - e.f.x) * 0.5, tz = e.z + (e.z - e.f.z) * 0.5, ty = y + 1.2;
        const hitP = Math.hypot(e.x - p.x, e.z - p.z) < 1;
        if (hitP) { tx = p.x; tz = p.z; } else if (this.K) { const t = this.K.sight().cast(mx, my, mz, tx, ty, tz); tx = mx + (tx - mx) * t; ty = my + (ty - my) * t; tz = mz + (tz - mz) * t; if (t < 1) { C.sparks(tx, ty, tz, '#ffb060', { n: 10, sp: 4, floor: y }); C.dust(tx, ty, tz, { n: 3, s: 0.1, s1: 0.5, a: 0.25 }); } }
        if (e.f.d.beam || holo) { C.beam(mx, my, mz, tx, ty, tz, col, 0.02, e.f.d.beam ? 0.3 : 0.15); C.glow(mx, my, mz, col, 0.4, 0.12); C.lamp(mx, my, mz, col, 8, 0.2); }
        else { C.tracer(mx, my, mz, tx, ty, tz, col); this.gunfire(mx, my, mz, tx - mx, tz - mz, col); }
        break;
      }
      case 'hurt': this.kick('hurt', 0.8); this.trauma(0.45); if (me) me.flash = 0.6; break;
      case 'dash': { const ux = Math.sin(p.yaw), uz = Math.cos(p.yaw); C.step(p.x, y, p.z, this.ground, 2.5, [-ux, 0.4, -uz]); C.after(T.dashSec, () => { if (this.g && this.K) C.step(p.x, this.K.floorAt(p.x, p.z), p.z, this.ground, 1.6, [ux, 0.3, uz]); }); break; }
      case 'counter': C.ripple(e.f.x, y, e.f.z, '#60e0ff', 1.8, 0.35, 0.7); C.flare(e.f.x, y + 1.4, e.f.z, '#60e0ff', 0.5, 0.12, 3); break;
      case 'perfect': C.ripple(p.x, y, p.z, '#60e0ff', 2.6, 0.5, 0.7); C.bits(p.x, y + 1, p.z, '#60e0ff', { n: 16, sp: 1, life: 0.5, s: 0.04 }); this.flash([0.4, 0.8, 1], 0.15); break;
      case 'gathered': case 'goalDone': if (e.pts !== 0) { const t = e.key ? g.where(e.key) : p, ty = this.K ? this.K.floorAt(t.x, t.z) : y; C.ripple(t.x, ty, t.z, e.type === 'gathered' ? '#ffc040' : '#60e0ff', 1.6, 0.5, 0.6); C.sparks(t.x, ty + 0.2, t.z, e.type === 'gathered' ? '#ffc040' : '#60e0ff', { n: 14, sp: 2.2, d: [0, 1, 0], spread: 0.5, g: 0.5, life: 0.7, s: 0.01, e: 3 }); } break;
      case 'cloak': C.bits(p.x, y + 1, p.z, '#c080ff', { n: 26, sp: 1.2, life: 0.5, s: 0.05 }); break;
      case 'runEv': this.cv?.event(e.e); if (e.e.type === 'hurt') { this.kick('hurt', 0.7); if (this.cv?.d.kind === 'matrix') this.kick('glitch', 0.6); } if (e.e.type === 'gate' && e.e.perfect) this.flash([0.5, 0.9, 1], 0.08); break;
    }
  }
  // Where a shot leaves the hand.
  muzzle(e, a, y) {
    const f = e?.f, ux = Math.sin(a.yaw), uz = Math.cos(a.yaw);
    if (f?.init && f.held?.visible) { f.held.getWorldPosition(_v); if (Math.hypot(_v.x - a.x, _v.z - a.z) < 1.2 && _v.y > y + 0.8) return [_v.x + ux * 0.2, _v.y + 0.05, _v.z + uz * 0.2]; }
    return [a.x + ux * 0.55, y + 1.4, a.z + uz * 0.55];
  }
  gunfire(x, y, z, dx, dz, col) {
    const C = this.cues, l = Math.hypot(dx, dz) || 1;
    C.flare(x, y, z, col, 0.3, 0.06, 5); C.lamp(x, y, z, col, T.muzzleLight, T.muzzleSec);
    C.dust(x, y, z, { n: 2, s: 0.05, s1: 0.3, sp: 1.2, d: [dx / l, 0.2, dz / l], spread: 0.3, life: 0.8, a: 0.15, g: 0.3 });
  }
  // A body or a heavy thing meeting the floor.
  thud(x, z, k = 1) {
    if (!this.K) return; const y = this.K.floorAt(x, z), C = this.cues;
    if (this.ground === 'wet') { C.drops(x, y + 0.05, z, { n: 24 * k, sp: 3, spread: 0.9, floor: y }); C.ripple(x, y - 0.02, z, C.lit(x, y + 0.5, z, [1, 1, 1], 2), 1.2 * k, 0.7, 0.6); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047; C.dust(x + Math.cos(a) * 0.3, y + 0.12, z + Math.sin(a) * 0.3, { n: 1.5 * k, s: 0.15, s1: 0.6 * k, sp: 1.6 * k, d: [Math.cos(a), 0.25, Math.sin(a)], spread: 0.4, life: 1.1, a: this.ground === 'hard' ? 0.3 : 0.36, floor: y }); }
    if (this.ground === 'sand' || this.ground === 'grass') C.step(x, y, z, this.ground, 3 * k);
  }
  sfx(n) {
    const p = this.g.p, C = this.cues;
    if (n === 'flip') this.kick('glitch', 1);
    else if (n === 'gunshot' || n === 'shotgun') { this.flash([1, 0.8, 0.5], 0.25); this.trauma(0.3); }
    else if (n === 'boom' || n === 'crash') { this.trauma(0.6); if (n === 'boom') { this.flash([1, 0.6, 0.3], 0.4); C.sparks(0, 2, -8, '#ff8030', { n: 70, sp: 10, life: 1, s: 0.025, spread: 1, floor: 0 }); C.bits(0, 2, -8, '#80d0ff', { n: 60, sp: 6, life: 1.1, s: 0.12, box: [0.5, 1, 0.5] }); C.glow(0, 2, -8, '#ff8030', 3.5, 0.4, 3); C.ripple(0, 0, -8, '#ff8030', 6, 0.7); C.lamp(0, 2.5, -8, '#ff8030', 60, 0.6, 14); C.dust(0, 2, -8, { n: 8, s: 0.6, s1: 2.2, sp: 3, life: 2.2, a: 0.25 }); } }
    else if (n === 'crack') this.kick('glitch', 0.8);
    else if (n === 'slap' || n === 'crunch') this.trauma(0.25);
    else if (n === 'blades') { for (const e of this.people.values()) if (e.f?.claws) { e.f.claws.visible = true; e.clawT = 2.5; } }
    else if (n === 'splash') { const x = clamp(p.x, -2.5, 2.5), z = clamp(p.z - 2.5, -3, -0.3); C.drops(x, -0.1, z, { n: 50, sp: 4, spread: 0.5, life: 0.9, s: 0.018, floor: -0.3, k: 3 }); C.dust(x, 0.1, z, { n: 4, s: 0.15, s1: 0.6, sp: 1.5, d: [0, 1, 0], spread: 0.5, life: 0.7, a: 0.25 }); C.ripple(x, -0.12, z, C.lit(x, 0.5, z, [1, 1, 1], 2), 1.4, 1.0, 0.6); }
  }

  // ------------------------------------------------------------ frame
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.35, 1.1); if (dx || dy) { this.idleLook = 0; this.looked = true; this.aim = null; this.aimed = this.g?.cur; } }

  setPeers(list) {
    if (this.cv) { this.cv.setPeers(list); return; }
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id); let e = this.peers.get(p.id);
      if (!e) { e = { x: p.x, z: p.z, yaw: p.yaw }; this.peers.set(p.id, e); person('ghost', { holo: p.color }).then(f => { if (e.gone) return dropPerson(f); e.f = f; this.world.add(f.root); }); }
      e.p = p;
    }
    for (const [id, e] of this.peers) if (!seen.has(id)) { this.drop(e); this.peers.delete(id); }
  }

  // Height to draw a seated figure at. Low seats put them on the floor or mattress itself.
  seatFor(e, a) {
    const K = this.K; let best = null, bd = 0.8; e.floor = false;
    for (const s of K.seats) { const d = Math.hypot(s.x - a.x, s.z - a.z); if (d < bd) { bd = d; best = s; } }
    if (best && best.y < -0.15) { e.floor = true; return best.y + 0.46; }
    if (best) return best.y;
    const bc = this.stage.chair; if (bc && Math.hypot(a.x - bc.position.x, a.z - bc.position.z) < 0.5) return 0.2;
    if (K.id === 'bunker' || /^(maelcum|linda)/.test(a.look)) { e.floor = true; return K.floorAt(a.x, a.z); }
    if (!e.seat) { e.seat = instance('poolchair', { tint: '#605850' }); e.seat.userData.mat.userData.u.uLoc.value.fromArray(K.lightAt(a.x, 1, a.z, _l)); this.world.add(e.seat); }
    e.seat.position.set(a.x, K.floorAt(a.x, a.z), a.z); e.seat.rotation.y = a.yaw; e.seat.visible = true;
    return K.floorAt(a.x, a.z) - 0.05;
  }

  drawPerson(e, a, dt, isMe) {
    const f = e.f, g = this.g, K = this.K, st = this.stage.s; if (!f) return;
    let x = a.x, z = a.z, y = K.floorAt(x, z), yaw = a.yaw, pose = a.pose, stt = a.st, stT = a.stT;
    const big = (f.look.h || 1) > 3;
    if (isMe) {
      // lean into a blow so that fist or foot meets the body
      let want = 0;
      if (a.st === 'strike' && a.tgt) {
        const kick = /kick/.test((f.look.moves || ['jab', 'cross', 'kick'])[a.act % 3] || '');
        if (!a.hitDone || e.leanFor !== a.act) { e.leanFor = a.act; e.leanTo = clamp(dist2(a, a.tgt) + (a.hitDone ? 0 : Math.max(0, a.lunge) * Math.max(0, 1 - a.stT / 0.1)) - (kick ? 1.1 : 0.85), 0, T.strikeLeanM); }
        want = a.stT < 0.2 ? e.leanTo : 0;
      } else e.leanFor = -1;
      e.lean = damp(e.lean || 0, want, want > (e.lean || 0) ? 40 : 12, dt);
      x += Math.sin(yaw) * e.lean; z += Math.cos(yaw) * e.lean;
    }
    if (big) { const s = a.look === 'holo1' ? 1 : -1; z = s * 1.5; x = s * 3.5; y = 0.9; yaw = Math.atan2(-x, -z); }
    if (st.duel && /^(holo|fighter)/.test(a.look)) { const ph = (this.t * 0.9 + (a.look.endsWith('1') ? 0 : 0.9)) % 1.8; if (ph < 0.6) { stt = 'wind'; stT = ph; } else if (ph < 1.2) { stt = 'act'; stT = ph - 0.6; } }
    else if (st.duelEnd && /^(holo|fighter)/.test(a.look)) { if (a.look.endsWith('2')) { stt = 'dead'; stT = this.t - st.duelEnd; } if (big) e.alpha = Math.max(0, 1 - (this.t - st.duelEnd - 1.5)); }
    if (e.seat) e.seat.visible = false;
    let floor = false;
    if (pose === 'sit' && !(a.speed > 0.3)) { y = this.seatFor(e, a); floor = e.floor; }
    else if (pose === 'lie') y += 0.06;
    const zg = !!K.L.zeroG && pose !== 'sit';
    if (zg) { y += (K.floatY || 0.3) + (isMe ? 0 : ((hashStr(a.id) % 5) - 2) * 0.12); if (!pose) pose = 'float'; }
    const who = g.line && g.actor(g.line.who), talk = !!g.line && g.mode === 'say' && (isMe ? g.line.who && g.line.who === a.look.replace(/\d+$/, '') || g.line.who === a.look : who === a);
    const fighting = g.goal?.t === 'fight' && g.mode === 'play';
    let look = 0, lookP = 0;
    const phone = isMe && this.call;
    if (phone) receiver(f, K.W.phone && Math.hypot(K.W.phone.cord.x - x, K.W.phone.cord.z - z) < 3 ? K.W.phone : null);
    if (!a.d && !talk && !fighting && !phone) {
      // listeners turn toward whoever is speaking; the player glances at what is in reach
      let o = null;
      if (isMe) o = g.mode === 'say' ? who || this.lastWho : g.mode === 'choose' ? this.lastWho : g.mode === 'play' && g.p.speed < 3 ? this.glance : null;
      else o = g.mode === 'say' && who && who !== a && dist2(a, who) < T.gazeRangeM ? who : g.p;
      if (o && dist2(a, o) < T.gazeRangeM) { look = wrap(Math.atan2(o.x - x, o.z - z) - yaw); if (Math.abs(look) > (isMe ? 1.6 : 1.8)) look = 0; }
    } else if (talk && !a.d && !phone) {
      // speakers hold the eye of whoever they address
      const o = isMe ? this.lastWho || this.solo : g.p;
      if (o && dist2(a, o) < 8 && dist2(a, o) > 0.3) { look = wrap(Math.atan2(o.x - x, o.z - z) - yaw); if (Math.abs(look) > 1.8) look = 0; if (o.pose === 'sit' && pose !== 'sit') lookP = 0.2; else if (pose === 'sit' && o.pose !== 'sit') lookP = -0.15; }
    }
    if (pose === 'sit' && !a.d && !floor) {
      // seated people turn in their chairs toward whoever they are talking with
      const o = g.mode === 'say' || g.mode === 'choose' ? (isMe ? (who && who !== a ? who : this.lastWho) : g.p) : null;
      const want = o && dist2(a, o) < 8 && dist2(a, o) > 0.3 ? swivel(yaw, a.x, a.z, o) : 0;
      e.swivel = this.snap || !f.init || e.swivel === undefined ? want : damp(e.swivel, want, 4, dt);
      if (e.swivel) { yaw += e.swivel; if (o) { look = wrap(Math.atan2(o.x - x, o.z - z) - yaw); if (Math.abs(look) > 1.8) look = 0; } }
    } else e.swivel = undefined;
    const saying = g.mode === 'say' && g.line?.who ? g.line : null, cam = this.R.cam.position;
    if (isMe && g.mode === 'task' && g.task.kind !== 'still' && g.task.kind !== 'aim') stt = 'use';
    if (isMe && g.mode === 'task' && g.task.kind === 'aim') pose = 'aim';
    // props
    if (f.held && ['fletcher', 'pistol'].includes(f.prop)) f.held.visible = !!(isMe ? e.gunT > 0 || pose === 'aim' : pose === 'aim' || a.d || f.prop === 'pistol');
    if (isMe && !f.prop && (e.gunT > 0)) arm(f, 'pistol');
    e.gunT = (e.gunT || 0) - dt; e.clawT = (e.clawT || 0) - dt; if (f.claws && e.clawT <= 0) f.claws.visible = false;
    f.update(dt, { x, y, z, yaw, speed: a.speed, st: stt, stT, act: a.act, pose, floor, talk: talk && (g.speaking ?? g.lineT < 4), mouth: talk ? g.mouth : null, line: talk ? saying : null, heard: !talk && !a.d && saying && dist2(a, who || g.p) < 8 ? saying : null, dist: Math.hypot(cam.x - x, cam.z - z), combat: (isMe && fighting) || (!!a.d && !a.watch && !a.d.ranged), wind: a.d?.wind, ranged: a.d?.ranged, hits: a.hits, heavy: a.heavy, look, lookP: phone ? 0.1 : lookP, phone, limp: isMe && g.sc.opts.limp, zeroG: zg });
    // light and fades
    let toward = null;
    if (this.talking) { const c = this.R.cam.position, cx = c.x - x, cz = c.z - z, cl = Math.hypot(cx, cz) || 1, sd = this.side || 1; _d.set((cx * 0.55 - cz * 0.8 * sd) / cl, 0.45, (cz * 0.55 + cx * 0.8 * sd) / cl).normalize(); toward = (e.toward ||= [0, 0, 0]); _d.toArray(toward); }
    let add = 0; if (this.stage.spot) { const s = this.stage.spot.position; add = sat(1 - Math.hypot(s.x - x, s.z - z) / 3) * 2; }
    e.fyaw = yaw + (f.lookA || 0);
    const L = this.shade(e, f, x, y + 1.3, z, { talk: this.talking && (talk || isMe || who === a), toward, add, keep: true });
    _d.copy(L.dir); if (toward) { _d.x = _d.x * 0.6 + toward[0] * 0.6; _d.y += 0.3; _d.z = _d.z * 0.6 + toward[2] * 0.6; }
    _d.y = Math.max(_d.y, 0.15); _d.normalize().multiplyScalar(0.85);
    const kd = f.u.uKey.value; if (!e.keyed || this.snap) { kd.copy(_d); e.keyed = true; } else kd.lerp(_d, 1 - Math.exp(-6 * dt));
    if (!zg && !f.look.holo && e.alpha > 0.3 && !big) this.bodies.push([x, K.floorAt(x, z), z, 0.32]);
    if (isMe && !K.W.L.sun) { const W = K.W; _v.copy(L.dir); _v.y = Math.max(_v.y, 0.9); _v.normalize(); if (this.snap || !W.aimed) { W.shadowDir.copy(_v); W.aimed = true; } else W.shadowDir.lerp(_v, 1 - Math.exp(-3 * dt)).normalize(); }
    let target = e.leaving ? 0 : 1;
    if (!isMe && this.talking && this.occl?.has(a)) { target = 0; e.alpha = 0; }
    if (isMe) { const dc = Math.hypot(this.R.cam.position.x - x, this.R.cam.position.z - z); if (a.cloaked) target = 0.25; if (this.hideMe && this.talking) { target = 0; e.alpha = 0; } if (dc < 0.7 && !this.talking) target = Math.min(target, sat((dc - 0.3) / 0.4)); if (a.safe > 0 && a.st !== 'dash' && fighting && Math.floor(this.t * 16) % 2) target *= 0.6; }
    else if (FEEL.followCam && !this.talking && !this.camHook && !big && !e.leaving) {
      // people between the lens and the player thin out
      const c = this.R.cam.position, dc = Math.hypot(c.x - x, c.z - z);
      if (a.d) { if (dc < 1) target = Math.min(target, 0.3 + 0.7 * sat((dc - 0.4) / 0.6)); }
      else if (a.pose !== 'lie' && a.pose !== 'dead') { target = Math.min(target, sat((dc - 0.4) / 0.6)); if (inTheWay(c.x, c.z, g.p.x, g.p.z, a)) target = Math.min(target, 0.2); }
    }
    if (!(big && st.duelEnd)) e.alpha = this.snap ? target : damp(e.alpha, target, e.leaving ? 6 : 8, dt);
    f.u.uAlpha.value = e.alpha; f.root.visible = e.alpha > 0.03;
    if (f.cord) holdLine(f);
    e.flash = Math.max(0, e.flash - dt * 8);
    if (a.d && a.st === 'wind') { const w = sat(a.stT / a.d.wind); f.u.uFlash.value.set(1, 0.25, 0.1, (0.15 + w * 0.5) * (0.5 + 0.5 * this.opt.flash)); }
    else f.u.uFlash.value.set(1, isMe ? 0.2 : 0.9, isMe ? 0.2 : 0.8, e.flash * this.opt.flash * (isMe ? 1 : T.hitFlash));
    if (!zg && !f.look.holo && e.alpha > 0.3 && !K.W.Q.occ) this.fx.shadow(x, K.floorAt(x, z) + 0.02, z, 0.55, 0.5 * e.alpha);
    // telegraphs
    if (a.d && a.st === 'wind') {
      const w = sat(a.stT / a.d.wind);
      if (a.d.ranged) { const [mx, my, mz] = this.muzzle(e, a, y); this.cues.aim(mx, my, mz, a.ax, y + 1.3, a.az, w); }
      else this.cues.warn(x, y, z, yaw, a.d.reach + 0.5, w);
      this.cues.glint(x, y + 2.05, z, 0.14 + w * 0.14, '#ff4020', 0.6 + w * 0.4);
    }
    if (a.watch && !e.leaving) this.cues.cone(x, y, z, yaw, T.sightM, T.sightDeg / 2 / 57.3, a.sees ? g.alert || 0 : 0, a.sees);
    // steps raise spray or sand
    if (!zg && a.speed > 1.5 && (this.ground === 'wet' || this.ground === 'sand') && e.alpha > 0.5 && (isMe || dist2(a, g.p) < 12)) {
      e.stride = (e.stride || 0) + a.speed * dt;
      if (e.stride > (a.speed > 4 ? T.runStrideM : T.strideM)) { e.stride = 0; e.foot = -(e.foot || 1); this.cues.step(x + Math.cos(yaw) * 0.12 * e.foot, K.floorAt(x, z), z - Math.sin(yaw) * 0.12 * e.foot, this.ground, a.speed > 4 ? 1.2 : 0.7); }
    }
  }

  update(dt) {
    this.t += dt; this.frame = (this.frame || 0) + 1;
    const R = this.R, g = this.g, F = R.fx, o = this.opt;
    for (const k in this.k) this.k[k] = Math.max(0, this.k[k] - dt * (k === 'warp' ? 1 : 2.2));
    this.tr = Math.max(0, this.tr - dt * T.traumaDecay); this.fl = Math.max(0, this.fl - dt * 2.5);
    this.fade = this.loading ? 1 : damp(this.fade, this.fadeTo, this.fadeTo ? 9 : 5, dt);
    if (this.loading) { F.fade = 1; return; }
    this.stage.update(dt); const S = this.stage.s, C = this.stage.cur;

    if (this.cv) {
      this.cv.update(dt, { shake: o.shake, motion: o.motion, calm: o.flash < 0.5, camHook: this.camHook, hideCraft: this.hideCraft });
      F.speed = this.cv.c.boosting || this.cv.c.furyT > 0 ? 0.8 * o.motion : 0.15 * o.motion; 
      F.desat = this.cv.th?.desat || 0;
    } else if (this.K) {
      const K = this.K, wdt = S.freeze > 0 ? 0 : S.slow > 0 ? dt * 0.3 : dt;
      K.calm = o.flash; this.cues.flash = o.flash;
      for (const f of K.ticks) f(this.t, wdt, R.cam.position);
      this.updateCrowd(wdt);
      (this.bodies ||= []).length = 0;
      if (g && this.mode === 'play') this.drawGame(wdt, dt); else this.menuCam(dt);
      const c = R.cam.position, B = this.bodies;
      for (const o of this.crowd) if (o.f.root.visible && Math.abs(o.x - c.x) + Math.abs(o.z - c.z) < 14) B.push([o.x, K.floorAt(o.x, o.z), o.z, 0.3]);
      if (B.length > K.W.Q.occ) B.sort((a, b) => Math.hypot(a[0] - c.x, a[2] - c.z) - Math.hypot(b[0] - c.x, b[2] - c.z));
      K.W.occluders(B); K.W.casters = B.length > 0;
      for (const e of this.peers.values()) if (e.f) {
        const ox = e.x, oz = e.z; e.x = damp(e.x, e.p.x, 8, dt); e.z = damp(e.z, e.p.z, 8, dt); e.yaw = dampAngle(e.yaw, e.p.yaw, 8, dt); e.sp = damp(e.sp || 0, Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-3), 6, dt);
        // echoes thin out where they stand inside the player, crowd the lens or cross a conversation
        const c = R.cam.position, near = Math.min(g ? dist2(e, g.p) : 9, Math.hypot(e.x - c.x, e.z - c.z) - 0.4);
        const want = sat((near - 0.5) / 1.2) * (this.talking ? 0.35 : 1);
        e.alpha = e.alpha === undefined ? want : damp(e.alpha, want, 6, dt);
        e.f.u.uAlpha.value = e.alpha; e.f.root.visible = e.alpha > 0.03;
        e.f.update(dt, { x: e.x, y: K.floorAt(e.x, e.z), z: e.z, yaw: e.yaw, speed: e.sp });
      }
      F.speed = 0; F.noAO = false; F.desat = C.desat;
      if (this.camHook && F.dof > 0) F.dof = 0; // a scripted camera sets its own focus
      if (this.camHook) this.camHook(R.cam, this);
    }
    this.fx.update(dt); this.cues.update(dt);
    F.fade = Math.max(this.fade, C.fade * 0.97);
    F.flash = Math.max(this.fl * o.flash, C.white * (0.35 + 0.5 * o.flash)); F.flashC = C.white > 0.05 ? [1, 1, 1] : this.flC;
    F.glitch = Math.min(1, this.k.glitch || 0) * Math.max(0.2, o.flash) * (o.motion ? 1 : 0.3);
    F.warp = ((this.k.warp || 0) + C.rush * 1.2) * o.motion;
    F.hurt = Math.min(1, (this.k.hurt || 0) + (g && g.mode === 'play' && g.p.hp < 35 ? 0.3 : 0)) * (0.4 + 0.6 * o.flash);
    F.night = C.night * 0.85; F.expo = this.stage.exposure;
    if (S.alarm) { F.tintC = [1, 0.25, 0.2]; F.tintK = 0.25 + 0.2 * Math.sin(this.t * 5) * o.flash; }
    else if (C.rush > 0.02) { F.tintC = [0.5 + 0.5 * Math.sin(this.t * 2), 0.5, 1]; F.tintK = 0.35 * C.rush; }
    else if (g?.buff > 0) { F.tintC = [0.4, 0.9, 1]; F.tintK = 0.12; }
    else F.tintK = 0;
  }

  drawGame(wdt, dt) {
    const g = this.g, p = g.p, K = this.K;
    const live = new Set(['me']);
    this.call = (g.mode === 'say' || g.mode === 'next' || g.mode === 'wait') && !!this.calls?.has(g.cur) && !p.pose;
    if (this.call && K.call && !this.camHook && (p.x !== K.call.at[0] || p.z !== K.call.at[1])) { [p.x, p.z] = K.call.at; this.yaw = K.call.leave; this.cut = true; }
    this.glance = g.mode === 'play' ? g.focus() : null;
    this.ensure('me', p); this.drawPerson(this.people.get('me'), p, wdt, true);
    for (const a of g.actors.values()) { live.add(a.id); this.ensure(a.id, a); this.drawPerson(this.people.get(a.id), a, wdt); }
    for (const f of g.foes) { live.add(f.id); this.ensure(f.id, f); this.drawPerson(this.people.get(f.id), f, wdt); }
    for (const [id, e] of this.people) if (!live.has(id)) {
      if (e.a.d && !e.leaving) { e.linger = (e.linger ?? 4) - dt; if (e.a.st !== 'dead') e.linger = 0; e.a.stT += dt; if (e.linger <= 0) e.leaving = true; }
      else e.leaving = true;
      if (!e.f || (e.leaving && e.alpha < 0.05)) { this.drop(e); this.people.delete(id); continue; }
      this.drawPerson(e, e.a, wdt);
    }
    // markers
    for (const t of this.hideMarks ? [] : g.targets()) { const n = this.cues.n; this.cues.mark(t.x, K.floorAt(t.x, t.z), t.z, dist2(t, p), !!t.actor); if (!(this.cueSeen < 0)) this.cueSeen = this.cues.n > n && Number.isFinite(this.cues.A[0].array[n * 4] + this.cues.A[0].array[n * 4 + 1] + this.cues.A[0].array[n * 4 + 2]) ? 1 : -1; }
    if (g.mode === 'play' && !this.hideMarks) for (const l of g.looks) if (!l.done && dist2(l, p) < 25) this.cues.look(l.x, K.floorAt(l.x, l.z), l.z, dist2(l, p));
    if (g.mode !== 'next' || this.snap) this.camera(dt); else this.place(this.R.cam, this.R.cam.fov, dt);
    this.lightShot();
    this.checkShot();
    this.checkFollow(dt);
  }

  // pull the camera in front of walls
  clip(ax, az, bx, bz) {
    const K = this.K; if (K.open) return 1;
    const n = 16; let t = 0;
    for (let i = 1; i <= n; i++) { const u = i / n; if (!K.camFree(ax + (bx - ax) * u, az + (bz - az) * u)) break; t = u; }
    return t;
  }

  // How much open floor lies ahead of a point.
  reach(x, z, a, max) {
    const L = this.K.L; let r = 0;
    while (r < max && free(L, x + Math.sin(a) * (r + 0.2), z + Math.cos(a) * (r + 0.2), 0.1)) r += 0.2;
    return r;
  }

  camera(dt) {
    const g = this.g, p = g.p, K = this.K, L = K.L, cam = this.R.cam, S = this.stage.s;
    const gy = K.floorAt(p.x, p.z) + (L.zeroG ? K.floatY || 0.3 : 0);
    const ceil = (K.h || L.ceil || 50) - 0.25;
    const line = g.mode === 'say' ? g.line : null, spk = line?.who || '';
    let who = line ? g.actor(spk) : null;
    if (g.camOn) { const m = g.where(g.camOn); who = [...g.actors.values()].find(a => dist2(a, m) < 1) || m; }
    const meTalks = !!spk && !g.actor(spk) && spk === p.look.replace(/\d+$/, '');
    const heard = !!spk && !who && !meTalks; // a voice with no body in the room
    if (line !== this.shotLine) { if (line && heard && DECK_VOICES[spk]) this.deckN = (this.deckN || 0) + 1; if (line) this.shotLine = line; if (line && who && !g.camOn) this.partner = who; }
    const spot = K.spots.screen, atDeck = !!spot && ['loft', 'garvey'].includes(K.id) && Math.hypot(spot[0] - p.x, spot[2] - p.z) < 4.5;
    const deck = this.stage.voicePrint(heard && atDeck && DECK_VOICES[spk] ? spk : null, dt);
    let scr = this.stage.screen, solo = false;
    if (scr && !(heard && (spk === this.stage.call || spk === 'matrix'))) scr = null;
    // constructs on a nearby deck alternate between their voice print and the face listening to it
    if (!scr && deck && (this.deckN % 2 || spk !== 'dixie')) scr = deck;
    const thing = heard && spk === 'head' && K.spots.head?.isObject3D ? K.spots.head : null;
    const staged = this.reveal || S.duel || S.cabaret || S.freeze > 0 || S.fade > 0 || S.white > 0 || this.stage.jarre;
    if (!scr && !thing && (g.mode === 'choose' || (line && !who))) { // keep framing the last speaker, or the nearest listener
      const live = a => a && g.actors.get(a.id) === a ? a : null, prev = live(this.partner) || live(this.lastWho);
      const onLine = this.stage.screen || (atDeck && this.deckN > 0);
      if (this.call && !staged) solo = true;
      else if (heard) solo = !AMBIENT.has(spk) && !staged;
      else if (prev && spk && !onLine) who = prev;
      else if (g.mode === 'choose' || (meTalks && !onLine)) { let bd = meTalks ? (this.solo ? 3.5 : 12) : 6; for (const a of g.actors.values()) { const d = dist2(a, p); if (d < bd && !a.leaving && !['dead', 'lie'].includes(a.pose) && (CAST[a.look]?.h || 1) < 3) { bd = d; who = a; } } }
      if (meTalks && !who && !staged) solo = true;
      if (g.mode === 'choose' && !who && this.solo && !staged) solo = true;
    }
    if (who && !g.camOn && (dist2(who, p) > 32 || dist2(who, p) < 0.3)) { who = null; solo = !staged; }
    if (solo) {
      // an unseen listener in front of the player, fixed for the length of the exchange
      if (this.call && K.call) this.solo = { x: p.x + Math.sin(K.call.yaw) * 2.4, z: p.z + Math.cos(K.call.yaw) * 2.4, o: { x: p.x, z: p.z }, yaw: K.call.yaw, id: 'solo' };
      else if (!this.solo || dist2(this.solo.o, p) > 0.5) {
        const to = this.stage.screen || (atDeck ? { position: { x: spot[0], z: spot[2] } } : null);
        let yaw = to ? Math.atan2(to.position.x - p.x, to.position.z - p.z) : p.yaw;
        if (!p.pose) { // turn away from a wall or desk so there is room for the camera
          let best = -1, pick = yaw;
          for (const o of [0, 0.7, -0.7, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3.14]) { if (to && Math.abs(o) > 1.9) break; const a = yaw + o, r = this.reach(p.x, p.z, a, 2) - Math.abs(o) * 0.25; if (r > best) { best = r; pick = a; } }
          yaw = pick;
        }
        this.solo = { x: p.x + Math.sin(yaw) * 2.4, z: p.z + Math.cos(yaw) * 2.4, o: { x: p.x, z: p.z }, yaw, id: 'solo' };
      }
      who = this.solo;
      if (!p.pose && !this.camHook) p.yaw = this.snap ? who.yaw : dampAngle(p.yaw, who.yaw, 6, dt);
    } else if (who || g.mode === 'play') this.solo = null;
    const onMe = (meTalks || solo) && !g.camOn;
    this.talking = !!who; this.hideMe = false; this.held = false; this.focusOn = null; this.subject = null; (this.occl ||= new Set()).clear();
    const pos = new THREE.Vector3(), at = new THREE.Vector3(); let fov = T.fovDeg, rate = T.camLag; this.following = null;

    if (scr) {
      const ry = scr.rotation.y, w = scr.geometry.parameters.width, dd = Math.max(1.3, w * 1.7), sx = scr.position.x, sz = scr.position.z;
      const ox = sx + Math.sin(ry) * 0.6, oz = sz + Math.cos(ry) * 0.6, cx = sx + Math.sin(ry + 0.25) * dd, cz = sz + Math.cos(ry + 0.25) * dd, t = this.clip(ox, oz, cx, cz);
      pos.set(ox + (cx - ox) * t, scr.position.y + 0.05, oz + (cz - oz) * t); at.set(sx, scr.position.y - w * 0.15, sz); fov = 50;
      if (cam.aspect < 1) fov = clamp(2 * Math.atan(w * 0.62 / Math.max(0.5, pos.distanceTo(at)) / cam.aspect) * 57.3 / 1.25, 50, 72); this.talking = true; this.R.fx.dof = 0;
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < 1.3 || dist2(p, scr.position) < dd) this.hideMe = true;
      if (this.shotOf !== 'screen') this.cut = true; this.shotOf = 'screen';
    }
    else if (thing) {
      const h = thing.position, y = h.y + 0.42, a = 0.35 + Math.sin(this.t * 0.2) * 0.12;
      pos.set(h.x + Math.sin(a) * 1.5, y + 0.05, h.z + Math.cos(a) * 1.5); at.set(h.x, y - 0.12, h.z); fov = 40; this.talking = true; this.hideMe = true;
      this.fx.glow(h.x, h.y + 0.36, h.z + 0.2, 0.2 + this.stage.voice() * 0.1, '#ff3050', 0.25, 1.2);
      this.R.fx.dof = 0.6; this.R.fx.focus = 1.5; if (this.shotOf !== 'thing') this.cut = true; this.shotOf = 'thing';
    }
    else if (S.look && g.mode === 'say') { pos.set(0, gy + 32, p.z); at.set(0, gy + 32 + 7.4, p.z - 10); fov = 60; rate = 2; }
    else if (who) {
      this.lastWho = who.id && !solo ? who : null; rate = T.talkCamLag; fov = 42;
      if (meTalks && !solo && !g.camOn && !p.pose && !this.camHook && who.id) { // face whoever is being spoken to
        const to = Math.atan2(who.x - p.x, who.z - p.z); p.yaw = this.snap || (this.wasTalking && this.shotOf !== who.id + true) ? to : dampAngle(p.yaw, to, 8, dt);
      }
      const wy = K.floorAt(who.x, who.z) + (L.zeroG ? K.floatY || 0.3 : 0), wh = (who.pose === 'sit' ? 1.2 : who.pose === 'lie' || who.pose === 'dead' ? 0.4 : 1.55) * ((CAST[who.look]?.body === 'boy') ? 0.85 : 1);
      const ph = p.pose === 'sit' ? 1.2 : p.pose === 'lie' || p.pose === 'dead' ? 0.4 : 1.55;
      // aim at the head itself, whatever the pose or seat
      const subj = (o, id, y) => {
        const s = { x: o.x, y, z: o.z, pose: o.pose, yaw: o.yaw, known: false, o }, f = id && this.people.get(id)?.f;
        if (f?.init && (f.look?.h || 1) < 3) { f.bone('head').getWorldPosition(_v); if (Math.hypot(_v.x - o.x, _v.z - o.z) < 1.5) { s.y = _v.y + 0.07; s.known = true; if (o.pose === 'lie' || o.pose === 'dead' || o.pose === 'sit') { s.x = _v.x; s.z = _v.z; } } }
        return s;
      };
      let A = subj(p, 'me', gy + ph), B = subj(who, who.id, wy + wh);
      if (onMe) [A, B] = [B, A];
      const d = Math.hypot(B.x - A.x, B.z - A.z) || 1, low = (onMe ? ph : wh) < 1;
      const walking = !onMe && !!who.path?.length && !who.follow;
      const call = solo && this.call && K.call;
      const ahead = walking && (who.path.find(q => Math.hypot(q[0] - who.x, q[1] - who.z) > 0.4) || who.path.at(-1));
      B.face = call ? K.call.yaw : walking ? Math.atan2(ahead[0] - who.x, ahead[1] - who.z) : low ? Math.atan2(A.x - B.x, A.z - B.z) : facing(B.yaw, B.x, B.z, A, B.pose === 'sit');
      const shot = (who.id || 'm') + onMe, D = this.director;
      if (!this.wasTalking) D.end();
      const sight = K.sight();
      const env = { sight: (a, b, c, e, h, i) => sight.cast(a, b, c, e, h, i), open: (x, z) => K.open || K.camFree(x, z) || !K.camFree(B.x, B.z), others: [...g.actors.values()].filter(o => o !== who) };
      let fixed = call ? K.call.cam : null;
      // in a cramped space, look through the listener's eyes
      if (!fixed && L.tight && !onMe) { const r = Math.min(d, 1.8), an = B.face + 0.15; fixed = [B.x + Math.sin(an) * r, B.z + Math.cos(an) * r]; }
      const fr = D.frame({ key: shot, pair: who.id, B, A, line, info: line ? lineInfo(line) : null, choosing: g.mode === 'choose', solo, low, walking, env, fixed, onMe, keepAxis: true,
        room: (B.y - K.floorAt(B.x, B.z)) * 1.3 + 0.1, aspect: cam.aspect, short: innerHeight < 520, ceil, motion: this.opt.motion, cut: this.snap || (B.known && !D.known), snap: this.snap || (B.known && !D.known) }, dt);
      D.known = B.known;
      this.side = fr.side;
      if (call) { if (!this.camHook) p.yaw = K.call.yaw; }
      else if (solo && !p.pose && !this.camHook) {
        // boxed in by furniture: turn with the camera so the face stays in view
        const toCam = Math.atan2(fr.pos[0] - p.x, fr.pos[2] - p.z), off = wrap(toCam - who.yaw), aim = who.yaw + off - clamp(off, -0.5, 0.5);
        p.yaw = this.snap || this.cut || fr.cut || !this.wasTalking ? aim : dampAngle(p.yaw, aim, 6, dt);
      }
      this.hideMe = !onMe && (fr.hit || fr.d < 1.1 || !!L.tight);
      { // anyone else crowding the lens steps out of the shot
        const lx = fr.pos[0] - B.x, lz = fr.pos[2] - B.z, ll = Math.hypot(lx, lz) || 1;
        for (const o of g.actors.values()) {
          if (o === who || (CAST[o.look]?.h || 1) > 3) continue;
          const oa = ((o.x - B.x) * lx + (o.z - B.z) * lz) / ll, op = Math.abs((o.x - B.x) * lz - (o.z - B.z) * lx) / ll;
          if (oa > 0.3 && oa < ll + 0.5 && op < 0.28 + 0.38 * oa / ll) this.occl.add(o);
        }
      }
      pos.fromArray(fr.pos); at.fromArray(fr.at); fov = fr.fov;
      if (fr.cut && this.wasTalking) this.cut = true; this.shotOf = shot; this.held = true; this.subject = B.o;
      this.R.fx.dof = fr.size === 'wide' ? 0.65 : fr.size === 'medium' ? 0.8 : 1.0; this.focusOn = fr.head;
    } else {
      this.R.fx.dof = 0; if (g.mode === 'play' || g.mode === 'task') { this.lastWho = this.partner = null; this.reveal = false; this.deckN = 0; }
      const fight = g.goal?.t === 'fight';
      this.idleLook += dt;
      // drift behind the player when steering without looking
      if ((g.auto || (this.idleLook > 2.5 && this.autoFollow)) && p.speed > 1 && !fight) this.yaw = dampAngle(this.yaw, p.yaw, g.auto ? 3 : 1.2, dt);
      let spread = 0.2;
      if (g.auto && fight) { const f = g.nearest(30); if (f) this.yaw = dampAngle(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), 2.5, dt); }
      else if (fight && FEEL.fightCam) {
        // swing round gently when the nearest threat has left the frame, unless the player is running off
        const f = g.nearest(30, this.yaw);
        if (f && this.idleLook > T.fightCamIdleSec && p.speed < 3) {
          const to = Math.atan2(f.x - p.x, f.z - p.z), off = Math.abs(wrap(to - this.yaw));
          const lim = cam.aspect < 1 ? Math.max(0.45, cam.aspect * 1.1) : 1.0;
          if (off > lim) this.swing = true; else if (off < lim * 0.3) this.swing = false;
          if (this.swing) this.yaw = dampAngle(this.yaw, to, T.fightCamLag, dt);
        } else this.swing = false;
        let far = 0; for (const o of g.foes) if (o.st !== 'dead') far = Math.max(far, Math.min(10, dist2(o, p)));
        spread = this.spread = damp(this.spread ?? 0.2, far * 0.1, 2, dt);
      }
      let dist = (L.cam || T.camDistM) + (fight ? 1.0 + spread : 0) + (p.speed > 4.5 ? 0.4 : 0);
      const sh = (L.tight ? 0.15 : T.camShoulderM) * (cam.aspect < 1 ? 0.5 : 1);
      const h = Math.min(T.camHeightM, ceil - gy - 0.2) - (p.pose === 'sit' ? 0.35 : p.pose === 'lie' || p.pose === 'dead' ? 0.9 : 0);
      if (p.speed > 4.5 && this.opt.motion) fov = T.runFovDeg;
      if (L.tight) fov = 68;
      if (FEEL.followCam) {
        const fr = this.followCam({ gy, h, ceil, dist, sh, fov, fight, staged }, dt);
        pos.fromArray(fr.pos); at.fromArray(fr.at); fov = fr.fov; this.following = gy + h;
      } else {
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      let ax = p.x - fz * sh, az = p.z + fx_ * sh; const ts = this.clip(p.x, p.z, ax, az); ax = p.x + (ax - p.x) * ts; az = p.z + (az - p.z) * ts;
      const cp = Math.cos(this.pitch), spch = Math.sin(this.pitch);
      let cx = ax - fx_ * dist * cp, cz = az - fz * dist * cp, cy = gy + h + dist * spch;
      const t = this.clip(ax, az, cx, cz);
      this.clipK = this.snap || t < this.clipK ? t : damp(this.clipK, t, 4, dt);
      const k = Math.max(this.clipK, 0.12);
      pos.set(ax + (cx - ax) * k, clamp(gy + h + (cy - gy - h) * k + (1 - k) * 0.3, gy + 0.3, Math.max(gy + 0.5, ceil)), az + (cz - az) * k);
      at.set(ax + fx_ * 4, gy + h - spch * 4 + 0.3, az + fz * 4);
      }
      if (this.wasTalking) { this.cut = this.camPos.distanceTo(pos) > 4; }
      if (this.returning > 0) { this.returning -= dt; rate = 5; }
      if (this.wasTalking) this.returning = 0.8;
    }
    if (this.talking && !this.wasTalking && (onMe || this.camPos.distanceTo(pos) > 5)) this.cut = true;
    if (this.wasSolo && !this.talking) this.cut = true;
    if (this.talking && !this.pinned) this.aim ||= 'talk';
    this.wasSolo = solo;
    this.wasTalking = this.talking;
    if (this.snap || this.cut || this.held) { this.camPos.copy(pos); this.camAt.copy(at); this.fov = fov; this.snap = false; this.cut = false; }
    else {
      const a = 1 - Math.exp(-(this.talking || this.returning > 0 ? rate : 30) * dt);
      this.camPos.lerp(pos, a); this.camAt.lerp(at, this.talking || this.returning > 0 ? a : 1);
      this.fov = damp(this.fov, fov, this.talking ? 4 : T.fovLag, dt);
    }
    // portrait screens need a wider lens
    const aspectK = cam.aspect < 1 ? 1.25 : 1, want = Math.min(90, this.fov * aspectK);
    this.place(cam, want, dt);
    // focus on the face itself, measured along the view axis
    if (this.focusOn) {
      this.R.fx.focus = Math.max(0.3, -_v.fromArray(this.focusOn).applyMatrix4(cam.matrixWorldInverse).z);
    }
    this.focusP = (this.focusP || new THREE.Vector3()).set(p.x, gy, p.z); this.R.focus(this.focusP);
  }
  // What the player will head for next, looking past any narration.
  nextGoal() {
    const g = this.g, p = g.p;
    if (g.mode === 'play' && g.goal) {
      if (g.goal.t === 'fight') { let x = 0, z = 0, n = 0; for (const f of g.foes) if (f.st !== 'dead') { x += f.x; z += f.z; n++; } return n ? { x: x / n, z: z / n, direct: true, cur: g.cur } : null; }
      let best = null; for (const t of g.targets()) if (!best || dist2(t, p) < dist2(best, p)) best = t;
      return best && { x: best.x, z: best.z, cur: g.cur };
    }
    for (let i = g.stack.length - 1; i >= 0; i--) {
      const f = g.stack[i]; if (!f?.steps) return null;
      for (let j = f.i; j < f.steps.length; j++) {
        const s = f.steps[j];
        if (s.t === 'say' || s.t === 'note') continue;
        if (s.t === 'do') { if (['put', 'face'].includes(s.cmd)) return null; continue; }
        const at = Array.isArray(s.at) ? s.at[0] : s.at;
        if (typeof at !== 'string' || !(g.actor(at) || g.L.marks[at])) return null;
        const m = g.where(at); return { x: m.x, z: m.z, cur: s };
      }
    }
    return null;
  }
  followCam({ gy, h, ceil, dist, sh, fov, fight, staged }, dt) {
    const g = this.g, p = g.p, K = this.K, L = K.L, sight = K.sight();
    const env = K.camEnv ||= { sight: (a, b, c, d, e, f) => sight.cast(a, b, c, d, e, f), open: K.open ? null : (x, z) => K.camFree(x, z), others: [] };
    const y = gy + h;
    let snap = this.snap || this.cut || this.wasTalking || this.wasSolo;
    const free_ = !this.pinned && !this.camHook && !staged && !L.tight;
    if (this.snap && !this.aim) this.aim = 'enter';
    if (!this.aim && g.mode === 'play' && this.aimed !== g.cur && this.idleSince) this.aim = 'goal';
    if (this.aim && (g.mode !== 'next' || this.snap)) {
      const why = this.aim; this.aim = null;
      if (free_) {
        const to = this.nextGoal(); let goal = null;
        if (to && dist2(to, p) > 1.0) {
          let [tx, tz] = [to.x, to.z];
          if (!to.direct) { const path = findPath(L, p.x, p.z, to.x, to.z), q = path.find(q => Math.hypot(q[0] - p.x, q[1] - p.z) > 2.5) || path.at(-1); if (q) [tx, tz] = q; }
          goal = Math.atan2(tx - p.x, tz - p.z);
        }
        env.others = [...g.actors.values()].filter(o => !o.leaving && dist2(o, p) < 6 && !['lie', 'dead'].includes(o.pose));
        for (const c of this.crowd) if (!c.walk && dist2(c, p) < 6) env.others.push(c);
        const v = chooseView(env, { x: p.x, y, z: p.z }, { yaw: this.yaw, goal, dist, pitch: 0.16, hold: why === 'cut', ceil, aspect: this.R.cam.aspect, aside: !fight && !p.pose });
        const turn = Math.abs(wrap(v.yaw - this.yaw));
        if (why !== 'goal' || turn >= 0.5) {
          if (why === 'goal' || (why === 'talk' && turn > 1.2)) this.cut = true;
          this.yaw = v.yaw; this.pitch = 0.16; snap = true; this.follow.open(v, p.x, p.z); this.looked = false; this.driftT = 0; this.drift = 0;
        }
        this.aimed = to?.cur || g.cur;
      } else this.aimed = g.cur;
    }
    if (g.mode === 'play') { this.aimed = g.cur; this.idleSince = false; } else if (g.mode !== 'next' && g.mode !== 'wait') this.idleSince = true;
    // lean a little into sideways motion, or toward the threats in a fight
    let lx = 0, lz = 0;
    if (fight) {
      let w = 0; for (const o of g.foes) { if (o.st === 'dead') continue; const d = dist2(o, p); if (d > 12) continue; const k = 1 / (1 + d * 0.3); lx += (o.x - p.x) * k; lz += (o.z - p.z) * k; w += k; }
      if (w) { lx = lx / w * 0.25; lz = lz / w * 0.25; const l = Math.hypot(lx, lz); if (l > T.camThreatM) { lx *= T.camThreatM / l; lz *= T.camThreatM / l; } }
    } else if (g.mode === 'play' && !L.tight) {
      const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), side = clamp(((p.vx || 0) * rx + (p.vz || 0) * rz) / 4, -1, 1) * T.camLeadM * this.opt.motion;
      lx = rx * side; lz = rz * side;
    }
    // while the narrator speaks the camera drifts slowly round
    const telling = g.mode === 'say' && free_;
    if (telling) this.driftT += dt;
    const want = telling ? Math.sin(Math.min(1, this.driftT / T.camDriftSec) * Math.PI / 2) * T.camDriftRad * this.opt.motion : 0;
    if (!telling && this.drift) { this.yaw += this.drift; this.drift = 0; this.driftT = 0; }
    else this.drift = want;
    return this.follow.frame({ x: p.x, y, z: p.z, floor: gy, yaw: this.yaw + this.drift, pitch: this.pitch, dist, shoulder: sh, ceil, env, snap, release: this.looked || fight, lead: [lx, lz], fov, motion: L.tight ? 0 : this.opt.motion }, dt);
  }
  // Shape the light on the people in a conversation shot once the camera stands.
  lightShot() {
    const S = this.director.shot, cam = this.R.cam.position, p = this.g.p;
    if (!this.focusOn || !this.subject || !S || this.camHook || this.stage.spot) return;
    const [hx, hy, hz] = this.focusOn;
    const light = (e, main) => {
      const f = e?.f, a = e?.a; if (!f || !f.root.visible || e.fyaw === undefined || (f.look.h || 1) > 3) return;
      if (!main && (a === this.subject || Math.hypot(a.x - hx, a.z - hz) > 4)) return;
      const x = main ? hx : a.x, y = main ? hy - 0.2 : f.root.position.y + 1.3, z = main ? hz : a.z, yaw = main ? S.face : e.fyaw;
      _d.set(cam.x - x, cam.y - y, cam.z - z).normalize();
      const L = this.shade(e, f, x, y, z, { talk: main || a === p, keep: true, toward: e.toward, view: _d.toArray(e.view ||= [0, 0, 0]), face: [Math.sin(yaw), Math.cos(yaw)], side: S.lightSide || 0, edge: main ? 0.5 : 0.3 });
      if (main) S.lightSide = L.side;
    };
    light(this.people.get(this.subject === p ? 'me' : this.subject.id), true);
    for (const e of this.people.values()) light(e, false);
  }
  // Remembers whether conversation shots held their subject in frame and lit: 1 so far, -1 after a miss.
  checkShot() {
    const S = this.director.shot;
    if (!this.focusOn || !this.subject || !S || this.camHook || this.shotSeen < 0) return;
    const e = this.people.get(this.subject === this.g.p ? 'me' : this.subject.id), L = e?.L, q = this.project(...this.focusOn);
    const lit = !L || (Number.isFinite(L.level) && L.level >= 0 && L.keys.every(k => k.col.every(v => Number.isFinite(v) && v >= 0)));
    const held = !q.behind && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1;
    if (!lit || (!held && !S.walking && S.t > 0.5)) this.shotSeen = -1; else if (held) this.shotSeen = 1;
  }
  // The same for the follow camera: 1 while it has kept the player in frame, -1 once it lost them for a second.
  checkFollow(dt) {
    const g = this.g, p = g.p;
    if (this.followSeen < 0) return;
    if (this.following == null || g.mode !== 'play' || this.camHook) { this.lost = 0; return; }
    const q = this.project(p.x, this.following - 0.3, p.z);
    if (!q.behind && q.x > -0.05 && q.x < 1.05 && q.y > -0.05 && q.y < 1.05) { this.lost = 0; this.followSeen = 1; }
    else if (this.returning > 0 || this.pitch < 0 || this.pitch > 0.5 || this.follow.d < 1.2) this.lost = 0;
    else if ((this.lost = (this.lost || 0) + dt) > 1) this.followSeen = -1;
  }
  place(cam, fov, dt) {
    const s = this.tr * this.tr * this.opt.shake, t = this.t * 30;
    cam.position.copy(this.camPos); cam.position.x += Math.sin(t * 1.1) * s * T.shakeM; cam.position.y += Math.sin(t * 1.3 + 1) * s * T.shakeM;
    if (this.K?.sway) cam.position.y += Math.sin(this.t * 9) * 0.004 * this.K.sway * this.opt.motion;
    cam.up.set(0, 1, 0); cam.lookAt(this.camAt); if (s > 0.001) cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57.3);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  menuCam(dt) {
    const v = this.K.vista, t = this.t * 0.08;
    this.camPos.set(v.pos[0] + Math.sin(t) * 1.2, v.pos[1] + Math.sin(t * 0.7) * 0.2, v.pos[2] - (Math.sin(t * 0.5) * 0.5 + 0.5) * 6);
    this.camAt.set(v.at[0] + Math.sin(t * 0.6) * 1.5, v.at[1], v.at[2]);
    this.R.fx.dof = 0; this.place(this.R.cam, this.R.cam.aspect < 1 ? 70 : 55, dt);
    this.R.focus(_v.set(this.camPos.x, 0, this.camPos.z - 8)); this.snap = false;
  }
  // screen position of a world point, for HUD markers
  project(x, y, z) {
    _v.set(x, y, z).project(this.R.cam); const behind = _v.z > 1;
    return { x: (_v.x * 0.5 + 0.5), y: (-_v.y * 0.5 + 0.5), behind };
  }
  // A compact account of what is on screen, for automated checks.
  report() {
    const R = this.R, cv = this.cv, K = this.K, W = R.world, c = R.cam.position;
    let cast = 0; for (const e of this.people.values()) if (e.f) cast++;
    return {
      world: cv ? 'run:' + cv.c.id : K ? K.id + (K.v ? '-' + K.v : '') : '',
      tris: cv ? cv.group.children.length : K ? K.W.tris : 0,
      tex: W ? Math.ceil(W.bank.mb) : 0,
      track: cv?.trackWhole ? (cv.trackWhole() && (!cv.d.ground || cv.model?.userData.wheels?.length) ? 1 : -1) : 0,
      shot: this.shotSeen || 0, follow: this.followSeen || 0, cues: this.cueSeen || 0,
      cast: cv ? (cv.craftId && !cv.kit.has('c_' + cv.craftId) ? -1 : cv.peers.size) : cast,
      sane: Number.isFinite(c.x + c.y + c.z + R.cam.quaternion.w) && (cv ? !K?.group.visible : !!K && W === K.W && K.group.visible) ? 1 : 0,
    };
  }
  render(dt) {
    this.R.render(dt);
  }
  dispose() { this.gen++; this.clearPeople(); this.clearCrowd(); this.endCourse(); this.K?.dispose(); this.fx.dispose(); this.cues.dispose(); this.R.dispose(); }
}
