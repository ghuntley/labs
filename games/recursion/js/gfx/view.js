// Draws the game: sets, people, cameras and the shifts between timelines.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { Fx } from './fx.js';
import { buildSet } from './sets.js';
import { person, preload, lightPerson, dropPerson, receiver } from './people.js';
import { loadBody } from './actors.js';
import { instance } from './models.js';
import { trimTex, canvasTex, freeCanvas } from './assets.js';
import { CourseView, MindView } from './course.js';
import { T, FEEL } from '../../core/tuning.js';
import { CROWD, CAST } from '../../core/cast.js';
import { looksOf, REMOTE } from '../../core/game.js';
import { blocked } from '../../core/nav.js';
import { clamp, sat, damp, dampAngle, wrap, dist2, rng, hashStr, approach } from '../../core/util.js';

const _l = [0, 0, 0], _v = new THREE.Vector3(), _d = new THREE.Vector3();
const coneGeo = (() => {
  const half = T.sightDeg / 2 / 57.3, R = T.sightM, P = [], C = [], n = 12;
  for (let i = 0; i < n; i++) { const a = -half + 2 * half * i / n, b = -half + 2 * half * (i + 1) / n; P.push(0, 0, 0, Math.sin(a) * R, 0, Math.cos(a) * R, Math.sin(b) * R, 0, Math.cos(b) * R); const ea = i === 0 ? 0.5 : 0.12, eb = i === n - 1 ? 0.5 : 0.12; C.push(1, 1, 1, ea, ea, ea, eb, eb, eb); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
})();
const DYES = [null, '#3a3e48', '#6a2a2a', '#2a4a6a', '#5a5a3a', '#8a8070', '#1e1e22', '#4a3a5a'];
const SEATED = p => p === 'sit' || p === 'recline' || p === 'lie';
const headH = p => (p === 'sit' ? 1.25 : p === 'recline' ? 1.15 : p === 'lie' ? 0.3 : p === 'crouch' ? 0.95 : 1.6);

export class View {
  constructor(canvas, tier) {
    this.R = new Renderer(canvas, tier); this.fx = new Fx(this.R.scene, this.R.q.parts);
    this.t = 0; this.wt = 0; this.yaw = 0; this.pitch = 0.16; this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.fov = T.fovDeg;
    this.people = new Map(); this.crowd = []; this.peers = new Map(); this.k = {}; this.tr = 0; this.fl = 0; this.flC = [1, 1, 1];
    this.opt = { shake: 1, flash: 1, motion: 1 }; this.fade = 1; this.gen = 0; this.idleLook = 0; this.loading = false; this.sets = 0; this.frame = 0;
    this.world = new THREE.Group(); this.R.scene.add(this.world); this.reset();
  }
  reset() { this.st = { expo: 1, fade: 0, desat: 0, warp: 0, echo: 0, fog: 0 }; this.k = {}; this.tr = 0; this.fl = 0; this.rip = 0; this.shiftT = 0; this.occl = new Set(); this.shot = null; this.lastWho = null; this.lookUp = false; this.screenFor = null; this.dropScreen(); }
  kick(k, v) { this.k[k] = Math.max(this.k[k] || 0, v); }
  trauma(v) { this.tr = Math.min(1, this.tr + v); }
  flash(c, v) { if (this.t - (this.lastFlash ?? -9) < 0.4) return; this.lastFlash = this.t; this.flC = c; this.fl = Math.max(this.fl, v); }

  // ------------------------------------------------------------ loading
  drop(e) { if (e.f) dropPerson(e.f); e.seat?.removeFromParent(); if (e.cone) { e.cone.removeFromParent(); e.cone.material.dispose(); } e.gone = true; }
  clearPeople() { for (const e of this.people.values()) this.drop(e); this.people.clear(); for (const e of this.peers.values()) this.drop(e); this.peers.clear(); }
  clearCrowd() { for (const c of this.crowd) dropPerson(c.f); this.crowd = []; }
  endCourse() { if (this.cv) { this.cv.dispose(); this.cv = null; } }

  async loadSet(id, variant, looks = []) {
    const key = id + ':' + variant, gen = ++this.gen; this.loading = true;
    try {
      this.endCourse(); this.reset(); this.clearPeople(); this.fx.clear(); this.R.extra = [];
      const need = preload(looks); need.catch(() => {});
      if (this.setKey !== key) {
        this.K?.dispose(); this.K = null; this.clearCrowd(); this.setKey = null; this.sets++;
        const K = await buildSet(id, variant, this.R.q);
        if (gen !== this.gen) { K.dispose(); return false; }
        this.K = K; this.setKey = key; this.R.scene.add(K.group);
        await this.makeCrowd(K, gen);
      }
      await need; if (gen !== this.gen) return false;
      await this.restore();
      if (this.sets >= 6) { this.sets = 0; const keep = new Set(); this.R.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { keep.add(m.map); keep.add(m.normalMap); keep.add(m.userData.height); if (m.uniforms?.map) keep.add(m.uniforms.map.value); } }); trimTex(keep); }
      return gen === this.gen;
    } finally { if (gen === this.gen) this.loading = false; }
  }
  async restore() {
    const K = this.K; if (!K) return;
    K.group.visible = true; this.world.visible = true; await this.R.setLook(K.look); this.R.lamps = K.lamps;
    this.R.cam.near = 0.08; this.R.cam.far = 2500; this.R.cam.up.set(0, 1, 0); this.snap = true;
    if (K.spots.holo) K.spots.holo.visible = K.v !== 'rig';
  }
  async enter(g) {
    this.g = g; this.mode = 'play';
    if (!await this.loadSet(g.sc.set, g.sc.look, looksOf(g.sc))) return false;
    this.yaw = g.camYaw; this.pitch = 0.16; this.intro = 0;
    await Promise.all([this.ensure('me', g.p), ...[...g.actors.values()].map(a => this.ensure(a.id, a))]);
    return true;
  }
  async enterCase(c) {
    this.g = c; this.mode = 'case';
    if (!await this.loadSet(c.room.set, c.room.look, ['barry', 'gwen'])) return false;
    this.yaw = c.camYaw; this.pitch = 0.2; this.st.echo = c.echo ? 1 : 0; await this.ensure('me', c.p); return true;
  }
  async backdrop(id = 'lab', v = 'darpa') { this.g = null; this.mode = 'menu'; return this.loadSet(id, v); }
  // Journeys, memories and stealth take the stage for a while.
  async startGame(eng) {
    const gen = ++this.gen;
    if (eng.kind === 'run' || eng.kind === 'map') {
      this.loading = true; this.endCourse(); this.fx.clear();
      if (this.K) this.K.group.visible = false; this.world.visible = false;
      const cv = eng.kind === 'run' ? await new CourseView(this.R, this.fx).load(eng, this.g.p.look) : await new MindView(this.R, this.fx).load(eng);
      if (gen !== this.gen) { cv.dispose(); return false; }
      this.cv = cv; this.loading = false; this.fade = 1; cv.update(0.016, { snap: true }); return true;
    }
    if (eng.kind === 'sneak') {
      this.back = this.setKey.split(':'); this.loading = true;
      const id = eng.cfg.route === 'rig' ? 'stealth' : 'floor';
      if (!await this.loadSet(id, 'default', [this.g.p.look, 'sec', 'helena2'])) return false;
      this.yaw = eng.p.yaw; this.pitch = 0.28; await this.ensure('me', this.g.p); return true;
    }
    return true;
  }
  async endGame() {
    if (this.cv) { this.gen++; this.endCourse(); this.fx.clear(); await this.restore(); this.fade = 1; }
    else if (this.back) { const [id, v] = this.back; this.back = null; await this.loadSet(id, v, looksOf(this.g.sc)); this.yaw = this.g.p.yaw; this.pitch = 0.16; this.fade = 1; }
  }

  ensure(id, a, extra) {
    let e = this.people.get(id);
    if (e && e.look === a.look && e.a === a) return e.job;
    if (e) this.drop(e);
    e = { id, a, look: a.look, f: null, alpha: this.snap ? 1 : 0 }; this.people.set(id, e);
    e.job = person(a.look, extra).then(f => { if (e.gone) return dropPerson(f); e.f = f; this.world.add(f.root); }).catch(err => console.warn(err));
    return e.job;
  }

  async makeCrowd(K, gen) {
    const r = rng(hashStr(K.id + K.v) + 7), list = [...K.extras], A = K.L.areas[0];
    if (!list.length) for (let i = 0; i < (K.crowd || 0); i++) {
      const s = r() < 0.5 ? -1 : 1; list.push({ x: s * r.range(4.8, 6.8), z: r.range(A[1] - 10, A[3] + 5), yaw: r() < 0.5 ? 0 : Math.PI, walk: K.gaze ? '' : 'z', pose: K.gaze ? r.pick(['', 'idle2', 'talk']) : '' });
      if (K.gaze) { const c = list[list.length - 1]; c.x = r.range(-6, 6); c.z = r.range(-35, -5); c.yaw = Math.PI + r.range(-0.4, 0.4); }
    }
    const n = Math.ceil(list.length * Math.min(1, this.R.q.crowd + 0.2)), use = list.slice(0, n).map(c => ({ ...c, body: c.body || r.pick(CROWD) }));
    await Promise.all([...new Set(use.map(c => c.body))].map(loadBody));
    for (const c of use) {
      const f = await person('x', { body: c.body, dye: c.body.startsWith('civ') ? r.pick(DYES) : null, dyeK: 0.6, h: r.range(0.95, 1.05) });
      if (gen !== this.gen) { dropPerson(f); return; }
      c.f = f; c.sp = r.range(1.1, 1.5); c.x0 = c.x;
      if (c.walk && K.umbrellas) { const u = instance('brolly', { shadow: false }); u.position.set(0.15, 1.15, 0.1); f.root.add(u); f.gear.push(u); }
      lightPerson(f, this.skin(K.lightAt(c.x, 1.2, c.z, _l))); K.group.add(f.root); this.crowd.push(c);
    }
  }
  updateCrowd(dt) {
    const K = this.K, cam = this.R.cam.position, A = K.L.areas[0];
    this.crowd.forEach((c, i) => {
      let sp = 0;
      if (c.walk === 'z') { sp = c.sp; c.z += Math.cos(c.yaw) * sp * dt; if (c.z > A[3] + 8) c.z = A[1] - 12; if (c.z < A[1] - 12) c.z = A[3] + 8; }
      else if (c.walk === 'x') { sp = c.sp; c.x += Math.sin(c.yaw) * sp * dt; if (Math.abs(c.x) > 25) c.x = -c.x * 0.99; }
      const d = Math.hypot(c.x - cam.x, c.z - cam.z);
      c.f.root.visible = d < 70 && d > (this.talking ? 2.2 : 1.2);
      if (!c.f.root.visible) return;
      c.acc = (c.acc || 0) + dt; if (d > 25 && (this.frame + i) % 3 && c.f.init) return;
      const y = K.floorAt(c.x, c.z);
      c.f.update(c.acc, { x: c.x, y: y + (c.lift || 0), z: c.z, yaw: c.yaw, speed: sp, pose: c.pose, clip: c.clip, clipT: c.clipT }); c.acc = 0;
      if (c.walk && (this.frame + i) % 10 === 0) lightPerson(c.f, this.skin(K.lightAt(c.x, 1.2, c.z, _l)));
      if (d < 30) this.fx.shadow(c.x, y + 0.02, c.z, 0.5, 0.45);
    });
  }
  skin(l, lift = 0) {
    const K = this.K, pk = Math.max(l[0], l[1], l[2]), knee = K.look.skin ?? ((K.look.envI ?? 0) >= 0.5 ? 1.3 : 1.9);
    if (pk > knee) { const q = (knee + (pk - knee) / (1 + (pk - knee) / knee)) / pk; for (let i = 0; i < 3; i++) l[i] *= q; }
    const m = (l[0] + l[1] + l[2]) / 3; for (let i = 0; i < 3; i++) l[i] += (m - l[i]) * 0.35;
    const mx = Math.max(l[0], l[1], l[2]); if (mx < lift) for (let i = 0; i < 3; i++) l[i] += (lift - mx) * [1, 0.95, 0.9][i];
    return l;
  }

  // ------------------------------------------------------------ events
  event(e) {
    const g = this.g;
    switch (e.type) {
      case 'cmd': this.cmd(e.c, e.a); break;
      case 'echo': this.rip = 0.001; break;
      case 'use': if (e.s.kind !== 'go') { const y = this.K.floorAt(e.s.x, e.s.z); this.fx.burst(e.s.x, y + 1.2, e.s.z, e.s.layer === 'echo' ? '#60b0ff' : '#ffc870', { n: 24, sp: 1.5, s: 0.04, g: 0.5, life: 0.9 }); this.fx.wave(e.s.x, y + 0.05, e.s.z, '#ffc870', 1.6, 0.6); } break;
      case 'found': { const s = g.sites[e.i]; this.fx.burst(s.x, 1.2, s.z, e.side ? '#60b0ff' : '#ffc870', { n: 20, sp: 1.5, s: 0.04, g: 0.5, life: 0.8 }); break; }
      case 'compared': if (e.diff >= 0) { this.rip = 0.001; this.kick('ghost', 0.6); } break;
      case 'wrong': this.kick('hurt', 0.6); this.trauma(0.3); break;
      case 'over': if (e.won) { this.flash([1, 0.9, 0.7], 0.4); this.rip = 0.001; } else this.cmd('shift'); break;
      case 'step': if (e.st.k === 'explore') { this.yaw = g.p.yaw; const t = g.targets()[0]; if (t && dist2(t, g.p) > 1) this.yaw = Math.atan2(t.x - g.p.x, t.z - g.p.z); } break;
      case 'ev': {
        const v = e.e; this.cv?.event(v);
        if (v.type === 'right') this.kick('good', 1);
        else if (v.type === 'wrong' || v.type === 'late' || v.type === 'fake') { this.kick('hurt', 0.5); this.kick('ghost', 0.7); this.trauma(0.25); }
        else if (v.type === 'hit') { this.kick('hurt', 0.6); this.trauma(0.5); }
        else if (v.type === 'beat') this.trauma(0.12);
        else if (v.type === 'caught') { this.kick('hurt', 0.8); this.shiftT = 0.001; }
        else if (v.type === 'rewind') { this.snap = true; this.yaw = g.eng.p.yaw; this.flash([0.7, 0.85, 1], 0.5); }
        break;
      }
    }
  }
  cmd(c, a = []) {
    const K = this.K, g = this.g; if (!K) return;
    switch (c) {
      case 'shift': this.shiftT = 0.001; this.rip = 0.001; this.trauma(0.5); this.kick('hurt', 0.7); this.flash([0.8, 0.9, 1], 0.35); break;
      case 'deja': this.kick('ghost', 1.6); this.kick('warp', 1.2); this.rip = 0.001; break;
      case 'flash': this.flash([1, 0.97, 0.92], 1.6); this.trauma(0.3); break;
      case 'shake': this.trauma(0.9); break;
      case 'freeze': this.rip = 0.001; this.flash([0.8, 0.9, 1], 0.3); break;
      case 'color': this.rip = 0.001; this.flash([1, 0.85, 0.6], 0.6); break;
      case 'look': this.lookUp = true; break;
      case 'holo': if (K.spots.holo) { K.spots.holo.visible = true; const p = K.spots.holo.position; this.fx.burst(p.x, p.y, p.z, '#60c0ff', { n: 40, sp: 2, s: 0.04, g: 0, life: 1 }); } break;
      case 'sfx':
        if (a[0] === 'carby') { const car = this.passing = instance('sedan', { tint: '#151515' }); car.userData.mat.userData.u.uLoc.value.setScalar(0.3); this.world.add(car); car.userData.t = 0; }
        if (a[0] === 'thunder') this.flash([0.7, 0.8, 1], 0.5);
        if (a[0] === 'boom' || a[0] === 'crash' || a[0] === 'rumble') this.trauma(0.7);
        if (a[0] === 'pound') this.trauma(0.3);
        break;
    }
  }
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.3, 1.1); if (dx || dy) this.idleLook = 0; }

  setPeers(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id); let e = this.peers.get(p.id);
      if (!e) { e = { x: p.x, z: p.z, yaw: p.yaw }; this.peers.set(p.id, e); person(p.look || 'barry', { holo: p.color }).then(f => { if (e.gone) return dropPerson(f); e.f = f; this.world.add(f.root); }).catch(() => {}); }
      e.p = p;
    }
    for (const [id, e] of this.peers) if (!seen.has(id)) { this.drop(e); this.peers.delete(id); }
  }

  // A recorded face on the nearest screen.
  dropScreen() { if (this.screen) { this.screen.removeFromParent(); this.screen.geometry.dispose(); for (const t of this.screen.userData.frames) freeCanvas(t); this.screen.material.dispose(); this.screen = null; } }
  async showScreen(look) {
    const sp = this.K?.spots.screen; if (!sp || this.screenFor === look) return; this.screenFor = look; const gen = this.gen;
    const f = await person(look); if (gen !== this.gen) return dropPerson(f);
    const R = this.R, sc = new THREE.Scene(); sc.background = new THREE.Color('#1a2430'); sc.environment = R.scene.environment;
    const key = new THREE.DirectionalLight('#ffffff', 2.5); key.position.set(1, 2, 2); sc.add(key, new THREE.AmbientLight('#ffffff', 0.8));
    f.update(0.016, { x: 0, y: 0, z: 0, yaw: 0.15 }); sc.add(f.root); f.root.updateMatrixWorld(true); f.u.uLoc.value.set(1.2, 1.2, 1.2);
    const h = f.bone('head').getWorldPosition(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 10); cam.position.set(h.x, h.y + 0.05, h.z + 1.0); cam.lookAt(h.x, h.y + 0.02, h.z);
    const W = 384, H = 216, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), prev = R.r.getRenderTarget();
    const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, 255 * (v / 255) ** (1 / 2.2)));
    const frames = [0, 0.4, 0.8].map(o => {
      f.u.uFace.value.set(o * T.jawOpenRad * 1.3, 0, o * 0.5, o * 0.4);
      R.r.setRenderTarget(rt); R.r.clear(); R.r.render(sc, cam); R.r.readRenderTargetPixels(rt, 0, 0, W, H, px); R.r.setRenderTarget(prev);
      return canvasTex(W, H, x => { const im = x.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W * 4; i++) im.data[j * W * 4 + i] = i % 4 === 3 ? 255 : lut[px[(H - 1 - j) * W * 4 + i]]; x.putImageData(im, 0, 0); x.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1); });
    });
    rt.dispose(); dropPerson(f); this.dropScreen();
    const [x, y, z, ry, w, hh] = sp, m = this.screen = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: frames[0], color: new THREE.Color(1.3, 1.3, 1.3) }));
    m.position.set(x + Math.sin(ry) * 0.01, y, z + Math.cos(ry) * 0.01); m.rotation.y = ry; m.userData.frames = frames; this.world.add(m);
  }

  // ------------------------------------------------------------ people
  get line() { const g = this.g; if (!g || this.mode !== 'play') return null; return g.mode === 'say' ? g.line : g.mode === 'game' && g.eng?.opts ? g.eng.q : g.cue; }

  drawPerson(e, a, dt, isMe, probe = false) {
    const f = e.f, g = this.g, K = this.K; if (!f) return;
    const x = a.x, z = a.z, gy = K.floorAt(x, z); let y = gy, pose = a.pose, floor = false;
    if (e.seat) e.seat.visible = false;
    // someone at work stops to talk
    if (pose === 'work' && this.mode === 'play' && a.face && (g.mode === 'say' || g.mode === 'choose' || g.eng?.opts) && dist2(a, g.p) < 7) pose = '';
    if (pose === 'sit' && !(a.speed > 0.3)) {
      const best = this.seatOf(a);
      if (best) y = gy + best.y;
      else if (a.at === 'floor') floor = true;
      else { if (!e.seat) { e.seat = instance('poolchair', { tint: '#605850' }); e.seat.userData.mat?.userData.u?.uLoc.value.fromArray(K.lightAt(x, 1, z, _l)); this.world.add(e.seat); } e.seat.position.set(x, gy, z); e.seat.rotation.y = a.yaw; e.seat.visible = true; y = gy - 0.04; }
    } else if (pose === 'lie') y += 0.08;
    if (K.float) { pose = 'float'; y += 0.2; }
    const line = this.line, spk = line && g.who(line.w), talk = !!line && spk === a && !line.fx;
    const phone = isMe && !!g.phone && g.mode === 'say' && !K.fixedCam;
    if (phone) receiver(f);
    let look = 0;
    if (this.mode === 'play' && !a.watch) {
      let o = null;
      if (g.mode === 'say' || g.mode === 'choose' || g.eng?.opts) o = this.partner(a);
      else if (isMe && g.mode === 'explore' && a.speed < 3) o = g.focus();
      else if (!isMe) o = g.p;
      if (o && o !== a && dist2(a, o) < 7 && dist2(a, o) > 0.3) { look = wrap(Math.atan2(o.x - x, o.z - z) - a.yaw); if (Math.abs(look) > 2.4) look = 0; }
    }
    const E = g.eng; let st = 'move';
    if (isMe && E?.kind === 'hold' && !E.done && !SEATED(pose) && !E.cfg.to && !E.cfg.still) st = 'use';
    if (isMe && E?.kind === 'hold' && E.cfg.mode === 'embody') pose = 'sit';
    const mouth = talk ? this.mouth : null;
    f.update(dt, { x, y, z, yaw: a.yaw, speed: a.speed, st, pose, floor, talk: talk && (this.speaking ?? true), mouth, look, lookP: phone ? 0.1 : 0, phone, sneak: isMe && E?.kind === 'sneak', hands: isMe && pose === 'sit' ? K.wheel : null });
    if (probe) return;
    if (!f.look.holo) {
      const dark = !K.look.sun || K.look.sun[1] < 1.2;
      this.skin(K.lightAt(x, y + 1.2, z, _l), dark ? (this.talking ? 0.9 : 0.45) : 0);
      lightPerson(f, _l);
      if (!this.R.q.lite) {
        const kd = f.u.uKey.value; K.lightDir(x, y + 1.5, z, _d);
        if (this.talking) { const c = this.R.cam.position, cx = c.x - x, cz = c.z - z, cl = Math.hypot(cx, cz) || 1, sd = this.side || 1; _d.multiplyScalar(0.6); _d.x += (cx * 0.55 - cz * 0.8 * sd) / cl * 0.7; _d.z += (cz * 0.55 + cx * 0.8 * sd) / cl * 0.7; _d.y += 0.35; }
        _d.y = Math.max(_d.y, 0.15); const l = _d.length(); _d.multiplyScalar(Math.min(1, l * 1.6) * 0.85 / (l || 1));
        if (!e.keyed || this.snap) { kd.copy(_d); e.keyed = true; } else kd.lerp(_d, 1 - Math.exp(-6 * dt));
      }
    }
    let target = e.leaving ? 0 : e.want ?? 1;
    if (a.layer === 'echo' && !g.echo) target = 0;
    if (this.occl.has(a) || (isMe && (this.hideMe || K.hideP))) { target = 0; e.alpha = 0; }
    if (isMe && !this.talking) { const dc = Math.hypot(this.R.cam.position.x - x, this.R.cam.position.z - z); if (dc < 0.7) target = Math.min(target, sat((dc - 0.3) / 0.4)); }
    e.alpha = this.snap ? target : damp(e.alpha, target, 8, dt);
    f.u.uAlpha.value = e.alpha; f.root.visible = e.alpha > 0.03;
    if (!K.float && !f.look.holo && e.alpha > 0.3) this.fx.shadow(x, gy + 0.03, z, 0.55, 0.5 * e.alpha);
    if (a.watch) {
      if (!e.cone) { e.cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.world.add(e.cone); }
      e.cone.position.set(x, y + 0.05, z); e.cone.rotation.y = a.yaw; e.cone.scale.setScalar(E.sight / T.sightM); e.cone.material.color.set(a.sees ? '#ff3020' : '#ffc040').multiplyScalar(a.sees ? 1 : 0.6);
      if (a.sees) this.fx.glow(x, y + 2.2, z, 0.3, '#ff3020', 1, 3);
    }
  }

  marker(x, z, c, big = 1, faint = false) {
    const y = this.K.floorAt(x, z), p = 0.5 + 0.5 * Math.sin(this.t * 4 + x);
    if (faint) { this.fx.ring(x, y + 0.05, z, 0.5 + p * 0.2, c, 0.25); this.fx.glow(x, y + 1.3, z, 0.12, c, 0.3, 1.5); return; }
    this.fx.ring(x, y + 0.05, z, 0.6 * big, c, 0.8); this.fx.ring(x, y + 0.05, z, (0.2 + ((this.t * 0.8) % 1) * 0.5) * big, c, 0.5);
    this.fx.glow(x, y + 1.35 + p * 0.06, z, 0.16 * big, c, 1, 3); this.fx.glow(x, y + 1.35 + p * 0.06, z, 0.05 * big, '#ffffff', 1, 3);
    if (big >= 1) this.fx.beam(x, y, z, x, y + 2.2, z, 0.08, c, 0.15 + p * 0.08, 1.5);
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    this.t += dt; this.frame++;
    const R = this.R, g = this.g, F = R.fx, o = this.opt, S = this.st;
    for (const k in this.k) this.k[k] = Math.max(0, this.k[k] - dt * (k === 'warp' || k === 'ghost' ? 1 : 2));
    this.tr = Math.max(0, this.tr - dt * T.traumaDecay); this.fl = Math.max(0, this.fl - dt * 1.6);
    if (this.loading) { F.fade = 1; this.fade = 1; return; }
    this.fade = approach(this.fade, 0, dt / T.fadeSec);
    if (this.rip > 0) { this.rip += dt / 0.9; if (this.rip >= 1) this.rip = 0; }
    let shift = 0; if (this.shiftT > 0) { this.shiftT += dt / T.shiftSec; shift = Math.sin(Math.min(1, this.shiftT) * Math.PI); if (this.shiftT >= 1) this.shiftT = 0; }
    const fx = (this.mode === 'play' && g?.fx) || {}, E = this.mode === 'play' ? g?.eng : null;
    const frozen = !!fx.freeze || !!this.K?.frozen, wdt = frozen ? 0 : dt; this.wt += wdt;

    if (this.cv) {
      this.cv.update(dt, { shake: o.shake, motion: o.motion, camHook: this.camHook });
      F.speed = damp(F.speed || 0, this.cv.c.boost > 0 ? 0.3 * o.motion : 0, 5, dt); F.noAO = !(this.cv.th?.road && R.q.gi); F.dof = 0; this.talking = false;
    } else if (this.K) {
      const K = this.K;
      for (const f of K.ticks) f(this.wt, wdt, R.cam.position);
      this.ambience(wdt); this.updateCrowd(wdt);
      if (this.passing) { const c = this.passing; c.userData.t += dt; c.position.set(2, 0, 40 - c.userData.t * 35); c.rotation.y = Math.PI; if (c.userData.t > 4) { c.removeFromParent(); this.passing = null; } }
      if (g && this.mode !== 'menu') this.drawGame(wdt, dt); else this.menuCam();
      for (const e of this.peers.values()) if (e.f) {
        const ox = e.x, oz = e.z; e.x = damp(e.x, e.p.x, 8, dt); e.z = damp(e.z, e.p.z, 8, dt); e.yaw = dampAngle(e.yaw, e.p.yaw, 8, dt); e.sp = damp(e.sp || 0, Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-3), 6, dt);
        const c = R.cam.position, near = Math.min(g ? dist2(e, g.p) : 9, Math.hypot(e.x - c.x, e.z - c.z) - 0.4), want = sat((near - 0.5) / 1.2) * (this.talking ? 0.3 : 0.8);
        e.alpha = e.alpha === undefined ? want : damp(e.alpha, want, 6, dt); e.f.u.uAlpha.value = e.alpha; e.f.root.visible = e.alpha > 0.03;
        e.f.update(dt, { x: e.x, y: K.floorAt(e.x, e.z), z: e.z, yaw: e.yaw, speed: e.sp });
      }
      F.speed = 0; F.noAO = false;
      this.camHook?.(R.cam, this);
    }
    this.fx.update(frozen && !this.cv ? 0 : dt);

    const echo = !this.cv && g?.echo ? 1 : 0;
    S.echo = approach(S.echo, echo, dt / T.echoFadeSec);
    if (this.K?.layerG) { if (this.K.layerG.echo) this.K.layerG.echo.visible = S.echo > 0.5; if (this.K.layerG.live) this.K.layerG.live.visible = S.echo <= 0.5; }
    const inWorld = !this.cv;
    S.expo = damp(S.expo, inWorld && fx.dark ? 0.25 : inWorld && fx.dim ? 0.5 : 1, 3, dt);
    S.fade = damp(S.fade, inWorld && fx.fade ? 1 : 0, 1.8, dt);
    S.desat = damp(S.desat, inWorld && (fx.freeze || (g?.sc?.opt?.passenger && !(E?.kind === 'hold' && E.done) && g.stepI < 2)) ? (fx.freeze ? 0.85 : 0.6 * (1 - (E?.progress || 0))) : 0, 3, dt);
    S.warp = damp(S.warp, inWorld && fx.warp ? 1.5 : 0, 1.5, dt);
    S.fog = damp(S.fog, fx.fog ? 1 : 0, 1, dt);
    if (inWorld && this.K?.look.fog) R.scene.fog.density = this.K.look.fog[1] * (1 + S.fog * 5);
    if (inWorld && fx.holo && this.K?.spots.holo) this.K.spots.holo.visible = true;

    F.fade = Math.max(this.fade, S.fade * 0.97);
    F.flash = Math.min(1.2, this.fl) * o.flash; F.flashC = this.flC;
    F.night = S.echo; F.ripple = this.rip * o.motion;
    F.ghost = ((this.k.ghost || 0) + shift * 1.5) * Math.max(0.25, o.motion);
    F.glitch = shift * 0.25 * o.flash * o.motion;
    F.warp = ((this.k.warp || 0) + S.warp + shift * 2) * o.motion;
    F.desat = Math.max(S.desat, shift * 0.8);
    F.hurt = Math.min(1, (this.k.hurt || 0) + (E?.kind === 'sneak' ? E.alert * 0.6 : 0)) * (0.4 + 0.6 * o.flash);
    F.expo = S.expo; F.vig = E?.opts ? 0.15 : 0;
    if (E?.kind === 'hold' && E.cfg.alarm && !E.done) { F.tintC = [1, 0.3, 0.25]; F.tintK = 0.15 + 0.12 * Math.sin(this.t * 5) * o.flash; }
    else if (this.k.good > 0) { F.tintC = [1, 0.8, 0.5]; F.tintK = 0.12 * this.k.good; }
    else F.tintK = 0;
  }

  ambience(dt) {
    const K = this.K, c = this.R.cam.position; if (!dt) return;
    this.emT = (this.emT || 0) - dt; const puff = this.emT <= 0; if (puff) this.emT = 0.2;
    for (const [x, y, z, s] of K.flames) {
      if (Math.hypot(x - c.x, z - c.z) > 120) continue;
      const fl = 0.8 + 0.2 * Math.sin(this.t * 13 + x) * Math.sin(this.t * 7.1 + z);
      this.fx.glow(x, y + s * 0.4, z, s * 1.3 * fl, '#ff6a20', 0.7, 2.5); this.fx.glow(x, y + s * 0.2, z, s * 0.6 * fl, '#ffc060', 0.9, 3);
      if (Math.random() < 0.6 * this.R.q.parts + 0.2) this.fx.emit({ x: x + (Math.random() - 0.5) * s, y, z: z + (Math.random() - 0.5) * s, vy: s * 1.8, life: 0.6, s: s * 0.45, s1: s * 0.05, r: 3, gg: 1.1, b: 0.25, a: 0.8 });
      if (puff && s > 1) this.fx.smoke(x, y + s * 1.5, z, '#201c1a', { n: 1, sp: s * 0.5, dir: [0, 1, 0], spread: 0.3, life: 4, s: s, s1: s * 4, a: 0.4, g: s * 0.3 });
    }
    if (puff) for (const s of K.steam) if (Math.hypot(s[0] - c.x, s[2] - c.z) < 40) this.fx.smoke(s[0], s[1], s[2], '#a0a0a8', { n: 1, sp: 0.3, dir: [0, 1, 0], spread: 0.4, life: 2.5, s: 0.2, s1: 1.1, a: 0.14, g: 0.3 });
  }

  drawGame(wdt, dt) {
    const g = this.g, K = this.K, E = this.mode === 'play' ? g.eng : null, live = new Set();
    const draw = (id, a, me, extra, want) => { live.add(id); this.ensure(id, a, extra); const e = this.people.get(id); e.want = want; this.drawPerson(e, a, wdt, me); };
    let p = g.p;
    if (E?.kind === 'sneak') {
      if (!this.back) return;
      p = E.p; Object.assign(p, { look: g.p.look, who: g.p.who, pose: '' });
      draw('me', Object.assign(this.sneaker ||= {}, p), true);
      for (const q of E.guards) draw(q.id, q);
      for (const q of E.ghosts) { q.look = g.p.look; draw(q.id, q, false, { holo: '#8aa0c0' }, 0.5); }
      this.marker(E.goal.x, E.goal.z, '#60c0ff', 1.3);
    } else if (this.mode === 'case') {
      draw('me', p, true);
      if (g.solo && g.partner) draw('gwen', g.partner, false, { holo: '#60b0ff' }, 0.7);
      if (!this.hideMarks) for (const s of g.targets()) this.marker(s.x, s.z, g.echo ? '#50a8ff' : '#ffc060', g.seen(s.i, 1 - g.side) ? 1.1 : 0.8);
    } else {
      draw('me', p, true);
      for (const a of g.actors.values()) draw(a.id, a);
      if (!this.hideMarks) for (const s of g.targets()) {
        const c = s.layer === 'echo' ? '#50a8ff' : s.kind === 'see' ? '#c8d0e0' : '#ffc060';
        this.marker(s.x, s.z, c, s.kind === 'see' ? 0.6 : 1, !g.visible(s));
      }
    }
    for (const [id, e] of this.people) if (!live.has(id)) {
      e.leaving = true; if (!e.f || e.alpha < 0.05) { this.drop(e); this.people.delete(id); continue; }
      this.drawPerson(e, e.a, wdt);
    }
    if (K.torch) { this.R.extra = [{ x: p.x + Math.sin(p.yaw), y: 2.2, z: p.z + Math.cos(p.yaw), c: [1, 0.9, 0.75], i: 4, r: 8, real: 8 }]; this.fx.disc(p.x + Math.sin(p.yaw) * 2, 0.04, p.z + Math.cos(p.yaw) * 2, 3, '#ffe8c0', 0.25); }
    if (this.screen) { const l = this.line, o = l?.fx === 'tv' ? (this.mouth ? this.mouth.open : this.speaking === false ? 0 : Math.abs(Math.sin(this.t * 11))) : 0; this.screen.material.map = this.screen.userData.frames[Math.min(2, Math.round(o * 2.4))]; }
    this.camera(dt, p);
  }

  // ------------------------------------------------------------ camera
  clip(ax, az, bx, bz) {
    const K = this.K; if (K.open) return 1; let t = 0;
    for (let i = 1; i <= 16; i++) { const u = i / 16; if (!K.camFree(ax + (bx - ax) * u, az + (bz - az) * u)) break; t = u; }
    return t;
  }
  reach(x, z, a, max) { let r = 0; while (r < max && this.K.camFree(x + Math.sin(a) * (r + 0.25), z + Math.cos(a) * (r + 0.25))) r += 0.25; return r; }
  head(a, id) {
    const s = { x: a.x, y: this.K.floorAt(a.x, a.z) + headH(a.pose), z: a.z }, e = this.people.get(id), f = e?.f;
    if (f?.init) {
      // settle the figure where it now stands before measuring
      if (this.mode === 'play' && !this.g.eng?.guards) { this.drawPerson(e, a, 0, id === 'me', true); f.root.updateMatrixWorld(true); }
      f.bone('head').getWorldPosition(_v); if (Math.hypot(_v.x - a.x, _v.z - a.z) < 1.5) { s.x = _v.x; s.y = _v.y + 0.08; s.z = _v.z; }
    }
    return s;
  }
  // Choose a camera position around a subject. `face` is the way the subject looks; `lift` raises the lens above B.
  around(B, base, want, A, skip, { face = null, lift = 0.05, pair = null, offs = [0.5, 0.85, 0.25, 1.25, 1.7], least = 1.1 } = {}) {
    const g = this.g, L = this.K.L, S = this.K.sight; let best = null;
    const cy = B.y + lift;
    for (const off of offs) for (const s of [this.side || 1, -(this.side || 1)]) {
      const an = base + off * s, cx = B.x + Math.sin(an) * want, cz = B.z + Math.cos(an) * want;
      let t = this.clip(B.x, B.z, cx, cz), hid = 0;
      if (S && t > 0) {
        const len = want * t, free = S.clear(B.x, B.y, B.z, B.x + (cx - B.x) * t, cy, B.z + (cz - B.z) * t, pair ? 0.5 : 0.4);
        if (free < len) { const keep = free - 0.3; if (keep >= least) t = keep / want; else hid = 3; }
      }
      const px = B.x + (cx - B.x) * t, pz = B.z + (cz - B.z) * t, lx = px - B.x, lz = pz - B.z, ll = Math.hypot(lx, lz) || 0.01;
      if (S && !hid) {
        // something low in the foreground, or a bystander in the pair hidden
        if (pair) for (const q of pair) { const d = Math.hypot(px - q.x, cy - q.y, pz - q.z); if (S.clear(q.x, q.y, q.z, px, cy, pz, 0.4) < d - 0.05) hid += 1.5; }
        else if (S.clear(B.x, B.y - 0.45, B.z, px, cy, pz, 0.45) < Math.hypot(ll, lift + 0.45) - 0.05) hid += 0.8;
      }
      // 2: in the way. 1: crowding the edge of the frame.
      const hits = o => {
        const al = ((o.x - B.x) * lx + (o.z - B.z) * lz) / ll, pe = Math.abs((o.x - B.x) * lz - (o.z - B.z) * lx) / ll;
        if (al < 0.15 || al > ll + 0.5) return 0;
        return pe < 0.3 + 0.25 * al / ll ? 2 : !pair && pe < 0.4 + 0.7 * al / ll ? 1 : 0;
      };
      let sc = Math.min(ll, want) - off * (pair ? 0.35 : 0.8) + (s === this.side ? 0.15 : 0) - hid; const occ = [];
      if (ll < least) sc -= 1.5;
      if (face !== null) { const away = Math.abs(wrap(an - face)); sc -= Math.max(0, away - 0.9) * 1.6; }
      if (pair) for (const q of pair) if (q.yaw !== undefined) sc -= Math.max(0, Math.abs(wrap(an - q.yaw)) - 1.3) * 0.7;
      if (A) { const h = hits(A); if (h) { sc -= h > 1 ? 0.6 : 0.1; occ.push(A); } }
      for (const o of g.actors.values()) if (o !== skip && o !== A && !o.leaving && !(pair && pair.some(q => q.a === o))) { const h = hits(o); if (h) { sc -= h > 1 ? 0.8 : 0.3; occ.push(o); } }
      if (!S && blocked(L, px, pz, 0)) sc -= 0.4;
      if (!best || sc > best.sc) best = { sc, s, x: px, z: pz, ll, occ };
    }
    this.side = best.s; return best;
  }
  frameShot(key, B, base, want, A, subj, tall = 1.3) {
    const cam = this.R.cam, ceil = (this.K.h || this.K.L.ceil || 50) - 0.2, low = B.y - this.K.floorAt(B.x, B.z) < 1.05;
    const lift = Math.min(ceil - B.y, low ? 0.6 : subj?.pose === 'recline' ? 0.35 : 0.05);
    const face = subj && subj.pose !== 'lie' ? this.facing(subj) : null;
    const c = this.around(B, base, want, A, subj, { face, lift });
    const choose = this.g.mode === 'choose' || !!this.g.eng?.opts, short = innerHeight < 520;
    tall *= (short ? 1.3 : 1) * (choose ? 1.25 : 1) * (low ? 1.3 : 1);
    const fov = clamp(2 * Math.atan(tall / 2 / Math.max(0.8, c.ll)) * 57.3, 24, 70), seen = 2 * c.ll * Math.tan(fov / 114.6) * (cam.aspect < 1 ? 1.25 : 1);
    const eye = choose ? 0.2 : short ? 0.22 : 0.3;
    // Looking down at someone on the floor, anyone standing in front of the lens loses their head.
    if (low) for (const o of [this.g.p, ...this.g.actors.values()]) if (o !== subj && !c.occ.includes(o) && !SEATED(o.pose) && ((o.x - B.x) * (c.x - B.x) + (o.z - B.z) * (c.z - B.z)) / (c.ll || 1) > 0.3 && Math.hypot(o.x - c.x, o.z - c.z) < c.ll + 0.5) c.occ.push(o);
    return { key, pos: new THREE.Vector3(c.x, Math.min(ceil, B.y + lift), c.z), at: new THREE.Vector3(B.x, B.y - (low ? 0.1 : seen * (0.5 - eye)), B.z), fov, occ: c.occ, subj, t: 0 };
  }
  seatOf(a) { let best = null, bd = 0.8; for (const s of this.K.seats) { const d = Math.hypot(s.x - a.x, s.z - a.z); if (d < bd) { bd = d; best = s; } } return best; }
  // The way someone's head points once they have turned toward whoever they are talking to.
  facing(a) {
    const g = this.g, o = this.partner(a);
    if (!o || o === a || dist2(a, o) > 7 || dist2(a, o) < 0.3) return a.yaw;
    const d = wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw);
    return Math.abs(d) > 2.4 ? a.yaw : a.yaw + clamp(d, -1.1, 1.1);
  }
  partner(a) {
    const g = this.g, line = this.line, spk = line && g.who(line.w);
    if (spk && spk !== a && !REMOTE.has(line.fx)) return spk;
    if (a !== g.p) return g.p;
    if (this.lastWho && g.actors.get(this.lastWho.id) === this.lastWho) return this.lastWho;
    let best = null; for (const o of g.actors.values()) if (!o.leaving && (!best || dist2(o, a) < dist2(best, a))) best = o;
    return best;
  }
  // Turn a speaker toward the listener as far as their pose allows.
  turn(a, o) {
    if (!o || a.path || a.pose === 'recline' || a.pose === 'lie') return;
    const to = Math.atan2(o.x - a.x, o.z - a.z);
    // on a stool, turn most of the way and leave the rest to the head
    if (a.pose === 'sit') { if (this.seatOf(a)?.swivel) a.yaw = a.home + clamp(wrap(to - a.home) * 0.6, -1.4, 1.4); return; }
    a.yaw = to;
  }
  // People standing in front of the lens of a wide shot.
  crowding(pos, at, r = 2.4) {
    const g = this.g, dx = at[0] - pos[0], dz = at[2] - pos[2], l = Math.hypot(dx, dz) || 1;
    return [g.p, ...g.actors.values()].filter(a => { const al = ((a.x - pos[0]) * dx + (a.z - pos[2]) * dz) / l, pe = Math.abs((a.x - pos[0]) * dz - (a.z - pos[2]) * dx) / l; return al > -0.5 && al < r && pe < 0.6 + al * 0.6; });
  }
  gazeShot(fixed) {
    const p = this.g.p, K = this.K, B = this.head(p, 'me'), [gx, gy, gz] = K.gaze, a = Math.atan2(gx - p.x, gz - p.z);
    return fixed('gaze' + this.n, [p.x - Math.sin(a) * 4 + 1, B.y + 0.3, p.z - Math.cos(a) * 4], [lerp3(p.x, gx, 0.3), lerp3(B.y, gy, 0.3), lerp3(p.z, gz, 0.3)], K.reveal || 60);
  }
  pickShot() {
    const g = this.g, p = g.p, K = this.K, line = this.line, E = g.eng;
    const others = [...g.actors.values()].filter(a => !a.leaving && dist2(a, p) < 14).sort((a, b) => dist2(a, p) - dist2(b, p));
    let subj = line && !REMOTE.has(line.fx) ? g.who(line.w) : null;
    if (subj && subj !== p && dist2(subj, p) > 20) subj = null;
    const fixed = (key, pos, at, fov = 50) => ({ key, pos: new THREE.Vector3(...pos), at: new THREE.Vector3(...at), fov, occ: [], t: 0, wide: true });
    if (K.fixedCam) { const v = K.vista; if (subj) { const h = this.head(subj, subj === p ? 'me' : subj.id); return { ...fixed('car' + subj.who, [-h.x * 0.3, h.y + 0.05, h.z - 0.95], [h.x, h.y - 0.12, h.z], 42), wide: false, occ: [p, ...others].filter(o => o !== subj) }; } return fixed('car', v.pos, v.at, 60); }
    if (K.hideP) { const v = K.vista; return fixed('vista', v.pos, v.at, 55); }
    if (E?.kind === 'hold' && !E.cfg.to) {
      if (this.shot?.key === 'hold') return this.shot;
      const B = this.head(p, 'me'); return this.frameShot('hold', B, p.yaw + 0.4, 2.6, null, p, 1.9);
    }
    if (line?.fx === 'tv' && K.spots.screen && dist2({ x: K.spots.screen[0], z: K.spots.screen[2] }, p) < 12) {
      if (CAST[line.w]) this.showScreen(line.w === 'helena' ? 'helena5' : line.w);
      const [x, y, z, ry, w] = K.spots.screen, d = clamp(w * 1.8, 1.6, 5), cx = x + Math.sin(ry + 0.2) * d, cz = z + Math.cos(ry + 0.2) * d;
      return { ...fixed('tv', [cx, y + 0.1, cz], [x, y - w * 0.15, z], 45), occ: [p, ...others] };
    }
    if (subj) {
      const me = subj === p, other = me ? (this.lastWho && g.actors.get(this.lastWho.id) === this.lastWho ? this.lastWho : others[0]) : p;
      if (!me) this.lastWho = subj;
      if (line.fx === 'inner' && !other && this.shot?.wide && this.n % 2 && !E) return this.shot;
      const key = 'on' + subj.who + (E?.opts ? 'q' : '');
      if (this.shot?.key === key && !subj.path && !this.shot.moving) return this.shot;
      if (other) { this.turn(subj, other); if (!me || this.lastWho === other) this.turn(other, subj); }
      else if (!SEATED(subj.pose) && !subj.path) { let best = -1, pick = subj.yaw; for (const o of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) { const r = this.reach(subj.x, subj.z, subj.yaw + o, 2.5) - Math.abs(o) * 0.3; if (r > best) { best = r; pick = subj.yaw + o; } } subj.yaw = pick; }
      const B = this.head(subj, me ? 'me' : subj.id);
      let base = other && !SEATED(subj.pose) ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
      if (other && subj.pose === 'sit') base = subj.yaw + clamp(wrap(Math.atan2(other.x - subj.x, other.z - subj.z) - subj.yaw), -0.9, 0.9);
      const s = this.frameShot(key, B, base, other ? clamp(dist2(other, subj) * 0.8, 1.6, 2.2) : 1.8, other, subj, line.fx === 'inner' ? 1.0 : 1.3);
      s.moving = !!subj.path; return s;
    }
    // narration, choices, voices from elsewhere
    const up = this.lookUp && K.gaze; this.lookUp = false;
    if (up) return this.gazeShot(fixed);
    if (g.mode === 'choose' && this.shot && !this.shot.wide) return this.shot;
    if (this.shot?.wide && this.shot.t < 9 && this.n % 3 && !(line && REMOTE.has(line.fx) && this.shot.key === 'vista')) return this.shot;
    if (this.n === 0 && K.vista && !g.stepI && !E && !(line && REMOTE.has(line.fx))) return { ...fixed('vista', K.vista.pos, K.vista.at, 55), occ: this.crowding(K.vista.pos, K.vista.at) };
    const B = this.head(p, 'me'), o = others[0] && dist2(others[0], p) < 6 ? others[0] : null;
    if (K.gaze && this.n % 2 === 1) return this.gazeShot(fixed);
    if ((line && REMOTE.has(line.fx)) || (!o && this.n % 2) || (K.tight && !o)) { if (!SEATED(p.pose) && !o) { let best = -1, pick = p.yaw; for (const q of [0, 1.2, -1.2, 2.2, -2.2, 3.14]) { const r = this.reach(p.x, p.z, p.yaw + q, 2.5) - Math.abs(q) * 0.3; if (r > best) { best = r; pick = p.yaw + q; } } p.yaw = pick; } return this.frameShot('listen' + this.n, B, p.yaw, 2, null, p, 1.5); }
    if (o) { if (this.n > 0) { this.turn(o, p); this.turn(p, o); } const T2 = K.twoShot; if (T2 && dist2(p, T2) < 1.5 && dist2(o, T2) < 1.5) { const v = T2.shots[(this.n >> 1) % T2.shots.length]; return fixed('wide' + this.n, v.pos, v.at, (v.fov || 45) * (this.R.cam.aspect < 1 ? 1.4 : 1)); } }
    const H = o && this.head(o, o.id);
    const M = o ? { x: (B.x + H.x) / 2, y: (B.y + H.y) / 2 - 0.2, z: (B.z + H.z) / 2 } : { x: B.x, y: B.y - 0.3, z: B.z };
    const base = o ? Math.atan2(o.x - p.x, o.z - p.z) + (this.n % 2 ? 1.57 : -1.57) : p.yaw + (this.n % 4 ? 2.6 : 0.6);
    const ceil = (K.h || K.L.ceil || 50) - 0.25, pair = o ? [{ ...B, a: p, yaw: p.yaw }, { ...H, a: o, yaw: o.yaw }] : [{ ...B, a: p }];
    const c = this.around(M, base - 0.5 * (this.side || 1), clamp(o ? dist2(o, p) * 1.3 + 1.5 : 3.5, 2.8, 6), null, null, { pair, lift: Math.min(0.3, ceil - M.y), least: 2, offs: [0.5, 0.85, 0.25, 1.25, 1.7, 2.3, 2.9] });
    if (c.ll < 1.6) return this.frameShot('listen' + this.n, B, p.yaw, 2, null, p, 1.6);
    return { ...fixed('wide' + this.n, [c.x, Math.min(ceil, M.y + 0.3), c.z], [M.x, M.y - 0.25, M.z], c.ll < 2.5 ? 65 : 50), occ: c.occ };
  }

  camera(dt, p) {
    const g = this.g, K = this.K, L = K.L, cam = this.R.cam, E = this.mode === 'play' ? g.eng : null;
    const gy = K.floorAt(p.x, p.z), ceil = (K.h || L.ceil || 60) - 0.25;
    const cine = this.mode === 'play' && (g.mode === 'say' || g.mode === 'choose' || !!E?.opts || (E?.kind === 'hold' && !E.cfg.to));
    const pos = new THREE.Vector3(), at = new THREE.Vector3(); let fov = T.fovDeg, cut = false;
    this.occl.clear(); this.hideMe = false;
    if (cine) {
      const line = this.line || g.choice || E;
      if (line !== this.shotLine || !this.shot || (this.shot.moving && !this.shot.subj.path)) {
        if (!this.shot) this.n = -1; if (line !== this.shotLine) this.n++; this.shotLine = line;
        const prev = this.shot; this.shot = this.pickShot(); if (this.shot !== prev) cut = true;
      }
      const s = this.shot; s.t += dt; this.talking = true;
      for (const o of s.occ) o === p ? (this.hideMe = true) : this.occl.add(o);
      if (cut) for (const e of this.people.values()) if (e.f && !e.leaving) {
        const off = e.id === 'me' ? this.hideMe || K.hideP : this.occl.has(e.a);
        if (off) { e.alpha = 0; e.f.root.visible = false; } else if (e.alpha < 0.5 && !(e.a.layer === 'echo' && !g.echo)) { e.alpha = 1; e.f.u.uAlpha.value = 1; e.f.root.visible = true; }
      }
      // a slow push in
      const k = Math.min(0.12, s.t * 0.012) * this.opt.motion;
      pos.lerpVectors(s.pos, s.at, k); at.copy(s.at); fov = s.fov;
      if (s.subj?.path) { const h = this.head(s.subj, s.subj === p ? 'me' : s.subj.id); at.set(h.x, h.y - 0.3, h.z); }
      this.R.fx.dof = s.wide ? 0 : 0.8; this.R.fx.focus = pos.distanceTo(at);
    } else {
      if (this.shot) { this.shot = null; this.shotLine = null; cut = true; }
      this.talking = false; this.R.fx.dof = this.R.q.dof > 8 ? 0.18 : 0; this.R.fx.focus = 6; this.idleLook += dt;
      if (g.mode === 'explore') this.lastWho = null;
      const auto = g.auto || g.route || (E?.kind === 'hold');
      if (p.speed > 1 && (auto || (FEEL.autoCam && this.autoFollow && this.idleLook > T.camAutoIdleSec))) this.yaw = dampAngle(this.yaw, p.yaw, auto ? 2.5 : T.camAuto, dt);
      const sneak = E?.kind === 'sneak', dist = (K.open ? T.camDistM + 0.6 : T.camDistM) + (sneak ? 0.6 : 0) + (p.speed > 4.5 ? 0.4 : 0);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), sh = T.camSideM * (cam.aspect < 1 ? 0.5 : 1), h = Math.min(T.camHeightM, ceil - gy - 0.2);
      let ax = p.x - fz * sh, az = p.z + fx * sh; const ts = this.clip(p.x, p.z, ax, az); ax = p.x + (ax - p.x) * ts; az = p.z + (az - p.z) * ts;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cx = ax - fx * dist * cp, cz = az - fz * dist * cp, cy = gy + h + dist * sp, t = this.clip(ax, az, cx, cz);
      this.clipK = this.snap || cut || t < (this.clipK ?? 1) ? t : damp(this.clipK, t, 4, dt);
      const k = Math.max(this.clipK, 0.12);
      pos.set(ax + (cx - ax) * k, clamp(gy + h + (cy - gy - h) * k + (1 - k) * 0.4, gy + 0.3, Math.max(gy + 0.5, ceil)), az + (cz - az) * k);
      at.set(ax + fx * 4, gy + h - sp * 4 + 0.3, az + fz * 4);
      if (p.speed > 4.5 && this.opt.motion) fov = T.runFovDeg;
    }
    if (this.snap || cut) { this.camPos.copy(pos); this.camAt.copy(at); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-(cine ? T.talkCamLag : 25) * dt); this.camPos.lerp(pos, a); this.camAt.lerp(at, cine ? a : 1); this.fov = damp(this.fov, fov, 4, dt); }
    this.place(Math.min(90, this.fov * (cam.aspect < 1 ? 1.25 : 1)));
    this.R.focus(_v.set(p.x, gy, p.z));
  }
  place(fov) {
    const cam = this.R.cam, s = this.tr * this.tr * this.opt.shake, t = this.t * 30;
    cam.position.copy(this.camPos); cam.position.x += Math.sin(t * 1.1) * s * T.shakeM; cam.position.y += Math.sin(t * 1.3 + 1) * s * T.shakeM;
    if (this.K?.sway) cam.position.y += Math.sin(this.t * 9) * 0.004 * this.K.sway * this.opt.motion;
    cam.up.set(0, 1, 0); cam.lookAt(this.camAt); if (s > 0.001) cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57.3);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  menuCam() {
    const v = this.K.vista, t = this.t * 0.1; this.talking = false;
    if (this.K.id === 'lab') { const a = 0.5 + Math.sin(t) * 0.7; this.camPos.set(Math.sin(a) * 4.2, 1.5 + Math.sin(t * 0.7) * 0.3, -2 + Math.cos(a) * 4.2); this.camAt.set(this.R.cam.aspect > 1 ? -1.1 * Math.cos(a) : 0, this.R.cam.aspect > 1 ? 1.2 : 0.4, -2 + (this.R.cam.aspect > 1 ? 1.1 * Math.sin(a) : 0)); }
    else { this.camPos.set(v.pos[0] + Math.sin(t) * 0.8, v.pos[1], v.pos[2]); this.camAt.set(...v.at); }
    this.R.fx.dof = 0; this.place(this.R.cam.aspect < 1 ? 70 : 50); this.R.focus(this.camAt); this.snap = false;
  }
  project(x, y, z) { _v.set(x, y, z).project(this.R.cam); return { x: _v.x * 0.5 + 0.5, y: -_v.y * 0.5 + 0.5, behind: _v.z > 1 }; }
  render(dt) { this.R.render(dt); }
  dispose() { this.gen++; this.reset(); this.clearPeople(); this.clearCrowd(); this.endCourse(); this.K?.dispose(); this.fx.dispose(); this.R.dispose(); }
}
const lerp3 = (a, b, t) => a + (b - a) * t;
