// Draws the Game: places, people, the camera and feedback.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { trimTex, canvasTex, freeCanvas } from './assets.js';
import { U } from './materials.js';
import { buildSet } from './sets.js';
import { Fx } from './fx.js';
import { solid } from './pbr.js';
import { instance } from './models.js';
import { person, preload, lightPerson, dropPerson, hold } from './people.js';
import { CoreView } from './coreview.js';
import { NetView } from './netview.js';
import { T } from '../../core/tuning.js';
import { CAST, owner, isInner } from '../../core/cast.js';
import { blocked, findPath } from '../../core/layouts.js';
import { each } from '../../core/game.js';
import { BRAWLS } from '../../core/brawl.js';
import { clamp, damp, dampAngle, wrap, sat, dist2, lerp, smooth, hashStr } from '../../core/util.js';

const _l = [0, 0, 0], _v = new THREE.Vector3(), _p = new THREE.Vector3(), _a = new THREE.Vector3();
const GOLD = '#ffc860', PALE = '#a8d8ff';
const ABSTRACT = { core: CoreView, net: NetView };

function coneGeo() {
  const half = T.sightDeg / 2 / 57.3, P = [], C = [], n = 14;
  for (let i = 0; i < n; i++) { const a = -half + 2 * half * i / n, b = -half + 2 * half * (i + 1) / n; P.push(0, 0, 0, Math.sin(a), 0, Math.cos(a), Math.sin(b), 0, Math.cos(b)); C.push(1, 1, 1, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const CONE = coneGeo();

export class View {
  constructor(canvas, tier) {
    this.R = new Renderer(canvas, tier); this.fx = new Fx(this.R.scene, this.R.q.parts);
    this.t = 0; this.yaw = 0; this.pitch = 0.16; this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.fov = T.fovDeg;
    this.people = new Map(); this.extras = []; this.leaving = []; this.peers = new Map(); this.k = {}; this.tr = 0; this.fl = 0; this.flC = [1, 1, 1];
    this.opt = { shake: 1, flash: 1, motion: 1 }; this.fade = 1; this.fadeTo = 0; this.gen = 0; this.idleLook = 9; this.loading = false; this.sets = 0; this.voice = 0; this.mouth = null;
    this.world = new THREE.Group(); this.R.scene.add(this.world); this.hide = new Set();
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), solid(GOLD, 2.5, { flat: true, rough: 0.2 })); this.marker.scale.y = 1.5;
    this.marks = new THREE.Group(); this.world.add(this.marks);
  }
  kick(k, v) { this.k[k] = Math.max(this.k[k] || 0, v); }
  trauma(v) { this.tr = Math.min(1, this.tr + v); }
  flash(c, v) { if (this.t - (this.lastFlash || -9) < 0.34) return; this.lastFlash = this.t; this.flC = c; this.fl = Math.max(this.fl, v); }
  get amb() { return this.alt?.amb || this.abs?.amb || this.K?.amb || 'room'; }

  // ------------------------------------------------------------ loading
  drop(e) { e.gone = true; if (e.f) dropPerson(e.f); if (e.cone) { e.cone.removeFromParent(); e.cone.material.dispose(); } }
  dropRam() { if (this.ram) { this.ram.removeFromParent(); this.ram.userData.mat?.dispose(); this.ram = null; } }
  clearPeople() { this.dropRam(); for (const e of this.people.values()) this.drop(e); this.people.clear(); for (const e of this.leaving) this.drop(e); this.leaving = []; this.peers.clear(); this.marks.clear(); }
  clearSet() {
    this.abs?.dispose(); this.abs = null; this.alt?.dispose(); this.alt = null;
    if (this.screen) { this.screen.mesh.removeFromParent(); freeCanvas(this.screen.tex); this.screen.mesh.geometry.dispose(); this.screen.mesh.material.dispose(); this.screen = null; }
    if (this.hole) { this.hole.removeFromParent(); this.hole.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.hole = null; }
    this.K?.dispose(); this.K = null; this.setKey = null; for (const e of this.extras) dropPerson(e.f); this.extras = [];
  }
  async loadSet(id, look, cast = [], chapter = 1, c = null, level) {
    const key = id + ':' + look + (level || ''), gen = ++this.gen; this.loading = true;
    try {
      this.clearPeople(); this.fx.clear(); this.R.extra = []; this.k = {}; this.tr = 0; this.fl = 0; this.dark = 0; this.darkTo = null; this.alarm = 0; this.hush = 0; this.R.fx = {};
      if (this.alt) { this.alt.dispose(); this.alt = null; }
      const need = preload(cast, chapter);
      if (ABSTRACT[id]) {
        this.clearSet();
        const A = await new ABSTRACT[id](this).load(look, c, level);
        if (gen !== this.gen) { A.dispose(); return false; }
        this.abs = A; this.R.cam.near = 0.3; this.R.cam.far = 1500; this.R.cam.updateProjectionMatrix(); U.uLamps.value.set(1, 1, 0, 0);
        return true;
      }
      if (this.setKey !== key) {
        this.clearSet(); this.sets++;
        const K = await buildSet(id, look, this.R.q);
        if (gen !== this.gen) { K.dispose(); return false; }
        this.K = K; K.R = this.R; this.setKey = key; this.R.scene.add(K.group); this.spin0 = K.spin;
        const n = Math.ceil(K.extras.length * Math.min(1, this.R.q.crowd + 0.3));
        const figs = await Promise.all(K.extras.slice(0, n).map(e => person(e.body).then(f => f && { f, e })));
        for (const x of figs) if (x) { if (gen !== this.gen) dropPerson(x.f); else { K.group.add(x.f.root); this.extras.push(x); } }
        if (gen !== this.gen) return false;
        if (K.spots.screen) this.makeScreen(K.spots.screen);
        if (K.spots.wall) this.makeHole(K.spots.wall);
      }
      await need; if (gen !== this.gen) return false;
      await this.R.setLook(this.K.look); this.R.lamps = this.K.lamps; this.K.group.visible = true; this.world.visible = true;
      this.R.cam.near = 0.08; this.R.cam.far = 1500; this.fov = T.fovDeg; this.R.cam.updateProjectionMatrix();
      return true;
    } finally { if (gen === this.gen) this.loading = false; }
  }
  async enter(g) {
    this.g = g; const sc = g.sc, cast = [sc.me, ...sc.cast].filter(Boolean).map(a => [a.who, a.model]); let first = null;
    each(sc.steps, s => {
      if (s.cue?.startsWith('enter ')) cast.push([s.cue.split(' ')[1]]);
      if (s.stealth) for (const w of g.L.watch || []) if (w.kind !== 'sweep') cast.push([w.kind]);
      if (s.play) { first ||= s; if (s.play === 'brawl') for (const f of BRAWLS[s.level].foes || []) cast.push([f.who]); }
    });
    const ok = await this.loadSet(sc.set, sc.look, cast, g.ch.n, null, sc.set === 'core' ? (first?.play === 'core' ? first.level : 'library') : undefined);
    if (!ok) return false;
    this.mode = 'game'; this.snap = true; this.shot = null; this.shotN = 0; this.shotT = 0; this.side = 1; this.brawl = null; this.revealed = false; this.yaw = g.me?.yaw || 0; this.pitch = 0.16;
    this.dark = g.power ? 0 : this.darkFor(); this.darkTo = null; this.lines = 0; this.screenText('');
    if (this.hole) this.setHole(0);
    await Promise.all([...g.actors.values()].map(a => this.ensure(a)));
    if (this.sets >= 6) {
      this.sets = 0; const keep = new Set();
      this.R.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { keep.add(m.map); keep.add(m.normalMap); keep.add(m.userData.height); if (m.uniforms?.map) keep.add(m.uniforms.map.value); } });
      trimTex(keep);
    }
    return true;
  }
  darkFor() { return this.g?.sc.id === '1.call' ? 0 : this.g?.sc.look === 'wreck' ? 0.15 : 0.55; }
  async backdrop(set = 'gallery', look = 'day', level) { this.g = null; this.brawl = null; const ok = await this.loadSet(set, look, [], 1, null, level); if (ok) { this.mode = 'menu'; this.snap = true; this.dark = 0; } return ok; }
  async coop(c) { this.g = null; this.brawl = null; const ok = await this.loadSet('net', 'coop', [], 1, c); if (ok) { this.mode = 'coop'; this.snap = true; } return ok; }

  // A challenge in another world than the scene's.
  async startAlt(c) {
    const gen = this.gen; this.loading = true;
    try {
      this.alt?.dispose(); this.fx.clear();
      const A = await new NetView(this).load('nation', c);
      if (gen !== this.gen) { A.dispose(); return false; }
      this.alt = A; if (this.K) this.K.group.visible = false; this.world.visible = false; this.R.cam.near = 0.3; this.R.cam.updateProjectionMatrix(); this.fade = 1;
      return true;
    } finally { if (gen === this.gen) this.loading = false; }
  }
  async stopAlt() {
    if (!this.alt) return; this.alt.dispose(); this.alt = null; this.fx.clear();
    if (this.K) { this.K.group.visible = true; this.world.visible = true; await this.R.setLook(this.K.look); this.R.lamps = this.K.lamps; }
    this.R.cam.near = 0.08; this.R.cam.updateProjectionMatrix(); this.snap = true; this.fade = 0.8;
  }
  get space() { return this.alt || this.abs; }

  ensure(a) {
    let e = this.people.get(a.id);
    if (e && e.a === a) return e.job;
    if (e) this.drop(e);
    e = { a, f: null, alpha: this.snap ? 1 : 0, prop: null }; this.people.set(a.id, e);
    if (a.light) return e.job = Promise.resolve();
    e.job = person(a.id, { model: a.model, chapter: this.g?.ch.n || 1 }).then(f => { if (!f) return; if (e.gone) { dropPerson(f); return; } e.f = f; this.world.add(f.root); }).catch(err => console.warn(err));
    return e.job;
  }

  // ------------------------------------------------------------ live screen
  makeScreen([x, y, z, ry, w, h]) {
    let c; const tex = canvasTex(256, 192, q => { c = q; });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.8, 1.8, 1.8) }));
    mesh.position.set(x + Math.sin(ry) * 0.004, y, z + Math.cos(ry) * 0.004); mesh.rotation.y = ry; mesh.visible = false; this.K.group.add(mesh);
    this.screen = { mesh, tex, c, text: '', n: 0, rows: [], at: [x, y, z, ry, w, h] };
  }
  screenText(t, who) {
    const s = this.screen; if (!s) return;
    if (!t) { s.rows = []; s.text = ''; s.mesh.visible = false; return; }
    s.mesh.visible = true; s.text = (who ? '> ' : '') + t.toUpperCase(); s.n = 0; s.dirty = true;
  }
  drawScreen(dt) {
    const s = this.screen; if (!s?.mesh.visible) return;
    const before = Math.floor(s.n); s.n = Math.min(s.text.length, s.n + dt * 28); const blink = Math.floor(this.t * 2.5) % 2;
    if (Math.floor(s.n) === before && !s.dirty && blink === s.blink) return; s.dirty = false; s.blink = blink;
    const c = s.c, rows = []; let row = '';
    for (const w of s.text.slice(0, Math.floor(s.n)).split(' ')) { if ((row + ' ' + w).length > 22) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w; }
    rows.push(row + (blink ? '█' : ' '));
    c.fillStyle = '#020a05'; c.fillRect(0, 0, 256, 192); c.fillStyle = '#70ffa0'; c.font = '24px VT323, monospace'; c.shadowColor = '#40ff80'; c.shadowBlur = 6;
    rows.slice(-6).forEach((r, i) => c.fillText(r, 14, 36 + i * 26));
    c.shadowBlur = 0; c.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 0; y < 192; y += 3) c.fillRect(0, y, 256, 1);
    s.tex.needsUpdate = true;
  }
  makeHole([x, , z]) {
    const g = this.hole = new THREE.Group(); g.position.set(x + 0.03, 0, z); g.rotation.y = Math.PI / 2; this.K.group.add(g);
    const sh = new THREE.Shape(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, r = 0.8 + ((i * 7) % 5) * 0.08; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.4 * r, Math.sin(a) * 0.6 * r); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 1 })); m.position.y = 1.1; g.add(m);
    const rim = new THREE.Mesh(m.geometry, new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 1, emissive: 0x0c0a08 })); rim.scale.set(1.25, 1.2, 1); rim.position.z = -0.008; rim.rotation.z = 0.2; m.add(rim);
    const rub = new THREE.MeshStandardMaterial({ color: 0x8a8a80, roughness: 0.9, emissive: 0x1a1814 }), bg = new THREE.BoxGeometry(0.2, 0.12, 0.14);
    for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(bg, rub); b.position.set(((i * 37) % 13 - 6) * 0.09, 0.06 + (i % 3) * 0.05, 0.15 + ((i * 17) % 7) * 0.09); b.rotation.set(i, i * 2, i * 3); g.add(b); }
    this.setHole(0);
  }
  setHole(k) { if (!this.hole) return; this.hole.visible = k > 0; this.hole.children[0].scale.setScalar(0.15 + k * 0.85); this.hole.children.forEach((b, i) => { if (i) b.visible = i / 16 <= k; }); }

  // ------------------------------------------------------------ events
  event(e) {
    const g = this.g;
    switch (e.type) {
      case 'say': {
        const l = e.line; this.lines++;
        if (CAST[l.w]?.machine || l.how === '>') this.screenText(l.t, l.how === '>');
        this.direct(l); break;
      }
      case 'ask': this.direct(null); break;
      case 'sfx': this.sfx(e.name); break;
      case 'enter': this.ensure(e.a); break;
      case 'leave': { const p = this.people.get(e.a.id); if (p) { this.people.delete(e.a.id); if (p.f && e.to && !this.snap) { p.path = findPath(g.L, e.a.x, e.a.z, e.to[0], e.to[1]); this.leaving.push(p); } else this.drop(p); } break; }
      case 'cut': this.cut = true; this.shot = null; if (g.mode === 'walk' && g.me) this.yaw = g.me.yaw; break;
      case 'reveal': this.revealed = true; this.revealT = 0; this.cut = true; break;
      case 'walk':
        if (!e.again) { const it = g.target, p = it && g.itemPos(it); this.yaw = p && dist2(p, g.me) > 3 ? Math.atan2(p.x - g.me.x, p.z - g.me.z) : g.me.yaw; this.pitch = e.w.stealth ? 0.42 : 0.16; }
        this.shot = null; this.revealed = false; break;
      case 'use': { const p = g.itemPos(e.it); this.fx.wave(p.x, this.K.floorAt(p.x, p.z) + 0.05, p.z, GOLD, 1.2, 0.5); break; }
      case 'caught': this.kick('hurt', 0.8); this.kick('fadeK', 1); break;
      case 'play': this.startPlay(e.c); break;
      case 'ev': this.playEvent(e.e, e.c); break;
      case 'playEnd':
        if (this.abs) this.abs.bind(null);
        if (this.brawl) { for (const f of this.brawl.foes) { f.f2 = null; if (f.temp) { this.people.delete(f.a.id); this.drop(f); } } if (e.c.L.wall) { this.setHole(1); this.dropRam(); } this.brawl = null; this.cut = true; this.shot = null; }
        break;
    }
  }
  startPlay(c) {
    if (this.abs && ((c.kind === 'core') === (this.abs instanceof CoreView)) && (c.kind === 'core' || c.kind === 'net')) { this.abs.bind(c); this.fade = Math.max(this.fade, 0.6); }
    if (c.kind === 'brawl') {
      const me = this.people.get(this.g.me.id);
      this.brawl = { c, me, foes: c.foes.map(f => { let e = this.people.get(f.who); if (!e) { this.ensure({ id: f.who, x: f.x, z: f.z, yaw: f.yaw, pose: 'idle' }); e = this.people.get(f.who); e.temp = true; } return Object.assign(e, { f2: f }); }) };
      this.cut = true; this.shot = null;
      if (c.L.wall) { this.dropRam(); this.ram = instance('strut', { wear: 0.6 }); this.world.add(this.ram); }
    }
  }
  playEvent(e, c) {
    if (this.space && this.space.c === c) return this.space.event(e);
    if (c.kind !== 'brawl') return;
    const fx = this.fx;
    switch (e.type) {
      case 'hit': fx.burst(e.x, 1.3, e.z, '#ffe0b0', { n: e.big ? 20 : 10, sp: 4, s: 0.04 }); fx.flash(e.x, 1.3, e.z, '#ffd8a0', e.big ? 0.8 : 0.5); this.trauma(e.big ? 0.4 : 0.2); break;
      case 'hurt': this.trauma(0.5); this.kick('hurt', 0.8); break;
      case 'evade': fx.wave(c.p.x, 0.05, c.p.z, '#a0d8ff', 1.6, 0.4); break;
      case 'smash': case 'chip': { const big = e.type === 'smash'; fx.smoke(e.x + 0.2, 1.1, e.z, '#a09888', { n: big ? 8 : 3, s: 0.2, s1: 0.9 }); fx.burst(e.x + 0.1, 1.1, e.z, '#c8c0b0', { n: big ? 18 : 6, sp: 3, s: 0.03, e: 1, dir: [1, 0.3, 0], spread: 0.7, g: -9, life: 0.7 }); this.trauma(big ? 0.45 : 0.15); this.setHole(c.progress); break; }
      case 'breach': fx.smoke(e.x + 0.3, 1, e.z, '#a09888', { n: 20, s: 0.4, s1: 1.8, life: 2.5 }); this.trauma(0.8); this.setHole(1); this.g.me.prop = null; break;
    }
  }
  sfx(n) {
    const g = this.g;
    switch (n) {
      case 'powerdown': this.darkTo = 0.8; this.kick('glitch', 0.4); break;
      case 'spinup': this.darkTo = 0; this.flash([1, 0.95, 0.85], 0.12); break;
      case 'reset': this.darkTo = 0; this.kick('glitch', 0.5); break;
      case 'alarm': this.alarm = 4; break;
      case 'glitch': this.kick('glitch', 1); this.alarm = 3; break;
      case 'static': this.kick('glitch', 0.7); break;
      case 'bang': this.flash([1, 0.9, 0.7], 0.4); this.trauma(0.6); this.darkTo = 0.4; break;
      case 'boom': this.flash([1, 0.7, 0.4], 0.6); this.trauma(1); if (g.me) for (let i = 0; i < 6; i++) this.fx.smoke(g.me.x + (Math.random() - 0.5) * 4, 2.5, g.me.z + (Math.random() - 0.5) * 4, '#8a8070', { n: 3, g: -0.5, life: 3 }); break;
      case 'thud': case 'clunk': this.trauma(0.3); break;
      case 'hush': this.hush = 4; break;
      case 'splash': for (let i = 0; i < 3; i++) { this.fx.burst(-0.2 + i * 0.3, 0, -1.1, '#d0f0ff', { n: 30, sp: 4, s: 0.05, e: 1.5, dir: [0, 1, 0], spread: 0.6, g: -9, life: 1 }); this.fx.wave(-0.2, -0.1, -1.1, '#ffffff', 2 + i, 0.8 + i * 0.3); } break;
    }
  }
  setPeers(list) {
    const sp = this.space; if (sp) return sp.setPeers(list);
    const seen = new Set();
    for (const p of list) { seen.add(p.id); let o = this.peers.get(p.id); if (!o) this.peers.set(p.id, o = { x: p.x, z: p.z }); o.p = p; }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
  }

  // ------------------------------------------------------------ people
  headOf(a) {
    const f = this.people.get(a.id)?.f, y0 = this.K.floorAt(a.x, a.z);
    if (f?.init) { f.root.updateMatrixWorld(true); f.bone('head').getWorldPosition(_v); if (Math.hypot(_v.x - a.x, _v.z - a.z) < 1.2) return { x: _v.x, y: _v.y + 0.08, z: _v.z }; }
    return { x: a.x, y: y0 + (a.floor ? 0.85 : this.g.seated(a) ? 1.2 : 1.62), z: a.z };
  }
  drawPerson(e, dt) {
    const a = e.a, f = e.f, g = this.g, K = this.K; if (!f) return;
    if (e.prop !== (a.prop || null)) { e.prop = a.prop || null; hold(f, e.prop); }
    const y = K.floorAt(a.x, a.z);
    let s;
    const B = this.brawl, b = B && (B.me === e ? B.c.p : e.f2);
    if (b) s = { x: b.x, y: K.floorAt(b.x, b.z), z: b.z, yaw: b.yaw, speed: b.speed || 0, st: b.st, stT: b.stT, act: B.c.L.wall ? 1 : b.act, hits: b.hits, wind: b.windT, combat: true, mood: 'cross' };
    else {
      const l = g.mode === 'say' ? g.line : g.aside?.l, mine = l && owner(l.w) === a.id, typing = mine && l.how === '>';
      const talk = !!mine && !isInner(l.w) && !typing && (this.mouth !== null || g.lineT < g.hold(l) - 0.3);
      let look = 0, lookP = 0;
      const sp = g.speaker && g.actors.get(g.speaker.id) === g.speaker ? g.speaker : null;
      let to = null;
      if (g.mode !== 'walk' && !a.path) {
        if (mine) to = a === g.me ? g.actors.get(g.lastOther) || [...g.actors.values()].find(o => o !== a) : g.me;
        else if (sp && sp !== a) to = sp; else if (a !== g.me && g.me && g.mode === 'say' && l?.w !== 'n') to = g.me;
        if (l && (CAST[l.w]?.machine || typing) && this.screen) { const [x, , z] = this.screen.at; to = { x, z }; }
      } else if (g.mode === 'walk' && a !== g.me && g.me && dist2(a, g.me) < 4 && !g.walk.stealth) to = g.me;
      if (to && !typing) { const off = wrap(Math.atan2(to.x - a.x, to.z - a.z) - a.yaw); if (Math.abs(off) < 2.2) look = off; if (to.floor && !a.floor) lookP = 0.3; else if (a.floor && to.pose && !to.floor) lookP = -0.3; }
      let pose = a.pose; if (mine && l.how === '~' && !g.seated(a)) pose = 'phone';
      s = { x: a.x, y, z: a.z, yaw: a.yaw, speed: a.speed, pose, floor: a.floor, talk, mouth: talk ? this.mouth : null, mood: a.mood, look, lookP, type: typing };
    }
    f.update(dt, s);
    if (b && this.ram) {
      // the strut is driven at the wall like a ram
      f.root.updateMatrixWorld(true); f.bone('handR').getWorldPosition(_v);
      const [x, , z] = K.spots.wall || [-2.1, 1.2, 7.8]; this.ram.position.copy(_v); this.ram.lookAt(x, 1.2 + (b.st === 'strike' ? 0 : 0.15), z); this.ram.translateZ(Math.min(0, _v.x - x - 1.05));
      const u = this.ram.userData.mat?.userData.u; if (u) { u.uLoc.value.set(0.6, 0.55, 0.5); u.uLocK.value.copy(f.u.uKey.value); }
    }
    e.alpha = Math.min(1, e.alpha + dt * 3);
    const near = Math.hypot(this.camPos.x - s.x, this.camPos.z - s.z);
    const vis = !this.hide.has(a.id) && !(g.mode === 'walk' && a === g.me && near < 0.45);
    f.root.visible = vis; f.u.uAlpha.value = e.alpha;
    lightPerson(f, K.lightAt(s.x, s.y + 1.3, s.z, _l).map(v => v * (1 - this.dark * 0.7)), 0.22);
    K.lightDir(s.x, s.y + 1.3, s.z, f.u.uKey.value);
    if (b && b.st === 'wind') f.u.uFlash.value.set(1, 0.25, 0.1, 0.25 + 0.4 * sat(b.stT / b.windT)); else f.u.uFlash.value.w = 0;
    if (vis && s.y > -1) this.ground(f, s.x, s.y, s.z);
  }
  // Contact shade under the body and each foot.
  ground(f, x, y, z) {
    const sun = this.R.sun.castShadow && this.R.sun.intensity > 1;
    this.fx.shadow(x, y + 0.02, z, 0.55, sun ? 0.25 : 0.45);
    if (!this.R.q.detail || !f.init) return;
    for (const b of ['ftL', 'ftR']) { f.bone(b).getWorldPosition(_v); const h = _v.y - y; if (h < 0.4) this.fx.shadow(_v.x, y + 0.025, _v.z, 0.16 + h * 0.3, 0.7 * (1 - h / 0.4)); }
  }

  // ------------------------------------------------------------ direction
  // Choose a shot for the line about to be spoken.
  direct(l) {
    const g = this.g; if (!this.K || !g) return;
    if (g.L.vista || !g.me) { if (!this.shot || this.shotT > 9) this.setShot(this.vistaShot()); return; }
    if (this.revealed && this.revealT < 9 && l?.w === 'n') return;
    if (this.revealed && this.revealT >= 1) this.revealed = false;
    const who = l && g.actors.get(owner(l.w));
    let next;
    if (!l) next = this.single(g.me, true);
    else if (l.w === 'n') { if (this.shot?.kind === 'wide' && this.shotT < 12) return; next = this.wide(); }
    else if (CAST[l.w]?.machine) {
      // alternate between the machine and the face reading it
      if (this.screen && (this.shot?.kind !== 'screen') && (this.lines % 3 !== 0 || !g.me)) next = this.screenShot();
      else if (this.shot?.kind === 'screen' && this.shotT < T.shotMinSec) return;
      else next = this.single(this.reader(), false, true);
    } else if (who) {
      if (this.shot?.who === who.id && this.shotT < 10) return;
      if (this.shot && this.shotT < 1.2 && this.shot.kind === 'two') return;
      next = this.single(who, false, isInner(l.w) || l.how === '>' || l.how === '~');
    } else { if (this.shot && this.shotT < 8) return; next = this.single(g.me, false, true); }
    if (next) this.setShot(next);
  }
  reader() { const g = this.g; return [...g.actors.values()].find(a => a.pose === 'table') || g.me; }
  setShot(s) { if (!s) return; this.shot = s; this.shotT = 0; this.shotN++; this.cut = true; }
  clip(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.15));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.K.camFree(ax + (bx - ax) * t, az + (bz - az) * t)) return Math.max(0, (i - 1) / n - 0.1 / Math.max(d, 0.2)); }
    return 1;
  }
  camOk(x, z) { return this.K.open || !this.K.L.ceil || this.K.camFree(x, z); }
  vistaShot() {
    const K = this.K, list = K.shots.length ? K.shots : [K.vista, ...(K.reveal ? [K.reveal] : [])];
    const v = list[this.shotN % list.length];
    return { kind: 'vista', pos: v.pos.slice(), at: v.at.slice(), fov: 50, drift: 0.06 };
  }
  wide() {
    const g = this.g, K = this.K, all = [...g.actors.values()].filter(a => !a.light);
    const me = g.me, group = all.filter(a => dist2(a, me) < 7);
    if (this.lines <= 1 && K.vista && (K.L.areas.length === 1 || group.some(a => Math.hypot(a.x - K.vista.at[0], a.z - K.vista.at[2]) < 6))) return { kind: 'wide', pos: K.vista.pos.slice(), at: K.vista.at.slice(), fov: 55, drift: 0.08 };
    let cx = 0, cz = 0, cy = 0; for (const a of group) { const h = this.headOf(a); cx += a.x / group.length; cz += a.z / group.length; cy += h.y / group.length; }
    const spread = Math.max(1, ...group.map(a => Math.hypot(a.x - cx, a.z - cz))), want = clamp(spread * 2.2 + 2, 3, 7);
    let best = null; const seed = (hashStr(g.sc.id) % 16) + this.shotN * 5;
    for (let i = 0; i < 16; i++) {
      const an = (i + seed) / 16 * 6.283, dx = Math.sin(an), dz = Math.cos(an);
      const t = K.L.ceil ? this.clip(cx, cz, cx + dx * want, cz + dz * want) : 1, d = t * want;
      // favour angles that see faces
      let face = 0; for (const a of group) face += Math.cos(a.yaw - an) / group.length;
      const sc = d + face * 1.2 - i * 0.03; if (!best || sc > best.sc) best = { sc, x: cx + dx * d, z: cz + dz * d, d };
    }
    if (best.d < 2 && K.vista) return { kind: 'wide', pos: K.vista.pos.slice(), at: K.vista.at.slice(), fov: 55, drift: 0.08 };
    const ceil = K.L.ceil ? K.L.ceil - 0.3 : 99;
    return { kind: 'wide', pos: [best.x, Math.min(ceil, cy + 0.35 + best.d * 0.06), best.z], at: [cx, cy - 0.45, cz], fov: 50, drift: 0.08 };
  }
  screenShot() {
    const [x, y, z, ry, w] = this.screen.at, d = clamp(w * 3.2, 1.0, 3.2), s = this.shotN % 2 ? 1 : -1, an = ry + s * 0.5;
    // over the shoulder, beside whoever sits there
    const px = x + Math.sin(an) * d, pz = z + Math.cos(an) * d;
    const hide = [...this.g.actors.values()].filter(a => this.between(px, pz, x, z, a, 0.45)).map(a => a.id);
    return { kind: 'screen', pos: [px, y + 0.12 * d, pz], at: [x, y - 0.12 * d, z], fov: 38, drift: 0.1, hide, dof: 0.8 };
  }
  between(px, pz, x, z, a, r = 0.35) {
    const lx = x - px, lz = z - pz, ll = Math.hypot(lx, lz) || 1, al = ((a.x - px) * lx + (a.z - pz) * lz) / ll, pe = Math.abs((a.x - px) * lz - (a.z - pz) * lx) / ll;
    return al > -0.3 && al < ll - 0.2 && pe < r;
  }
  single(a, ask = false, close = false) {
    if (!a) return this.wide();
    const g = this.g, K = this.K, L = K.L;
    // settle facing before framing
    if (a.path && a.land) a.land();
    if (a.face !== undefined && !g.seated(a)) a.yaw = a.face;
    const e = this.people.get(a.id); if (e?.f) { this.drawPerson(e, 0.5); this.drawPerson(e, 0.5); }
    const B = this.headOf(a), low = a.floor;
    const others = [...g.actors.values()].filter(o => o !== a && !o.light);
    const other = a === g.me ? (g.actors.get(g.lastOther) || others.slice().sort((p, q) => dist2(p, a) - dist2(q, a))[0]) : g.me;
    let base = a.yaw;
    if (other && !close && dist2(other, a) < 8) { const to = Math.atan2(other.x - a.x, other.z - a.z), off = wrap(to - a.yaw); base = a.yaw + clamp(off, -0.8, 0.8) * 0.8; }
    const want = ask ? 2.3 : close ? 1.5 : 1.9; let best = null;
    for (const off of [0.5, 0.8, 0.3, 1.1, 1.5]) for (const s of [this.side, -this.side]) {
      const an = base + off * s, cx = B.x + Math.sin(an) * want, cz = B.z + Math.cos(an) * want;
      const t = L.ceil ? this.clip(a.x, a.z, cx, cz) : 1, px = lerp(a.x, cx, t), pz = lerp(a.z, cz, t), d = Math.hypot(px - B.x, pz - B.z);
      let sc = d - off * 0.5 + (s === this.side ? 0.15 : 0);
      const blk = blocked(L, px, pz, 0); if (blk && blk !== blocked(L, a.x, a.z, 0.1)) sc -= 0.3;
      if (K.tall) for (const q of [0.5, 0.75, 1]) if (blocked(L, lerp(a.x, px, q), lerp(a.z, pz, q), 0.2)) sc -= 1.5;
      const hid = others.filter(o => this.between(px, pz, B.x, B.z, o)); sc -= hid.length * 1.2;
      if (!best || sc > best.sc) best = { sc, s, x: px, z: pz, d, hid };
    }
    this.side = best.s;
    const tall = ask ? 1.5 : close ? 1.0 : 1.3, d = Math.max(0.8, best.d);
    const fov = clamp(2 * Math.atan(tall / 2 / d) * 57.3, 24, 70), seen = 2 * d * Math.tan(fov / 114.6);
    const ceil = L.ceil ? L.ceil - 0.25 : 99;
    return { kind: 'single', who: a.id, pos: [best.x, Math.min(ceil, B.y + (low ? 0.35 : 0.03)), best.z], at: [B.x, B.y - seen * (ask ? 0.28 : 0.17), B.z], fov, drift: 0.05, hide: best.hid.map(o => o.id), dof: 0.8 };
  }

  // ------------------------------------------------------------ frame
  look(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 0.9); this.idleLook = 0; }
  update(dt) {
    this.t += dt; const R = this.R, g = this.g;
    this.fade = this.fade < this.fadeTo ? Math.min(this.fadeTo, this.fade + dt / T.fadeSec) : Math.max(this.fadeTo, this.fade - dt / T.fadeSec);
    this.tr = Math.max(0, this.tr - dt * T.traumaDecay); this.fl = damp(this.fl, 0, 8, dt);
    for (const k in this.k) this.k[k] = damp(this.k[k], 0, k === 'fadeK' ? 1.5 : 4, dt);
    const F = R.fx, fl = this.opt.flash, mo = this.opt.motion;
    F.fade = Math.max(this.fade, (this.k.fadeK || 0) * 0.8); F.flash = this.fl * fl; F.flashC = this.flC; F.hurt = (this.k.hurt || 0) * fl; F.glitch = (this.k.glitch || 0) * fl; F.speed = (this.k.speed || 0) * mo; F.dof = 0;
    F.noAO = false;
    const sp = this.space;
    if (sp) { F.expo = 1; F.tintK = 0; F.warp = 0; F.desat = 0; sp.showCursor = this.showCursor; sp.update(dt, this.voice); this.fx.update(dt); return; }
    const K = this.K; if (!K) return;
    // power and alarms
    const target = g && !g.power ? this.darkTo ?? this.darkFor() : 0;
    this.dark = damp(this.dark || 0, target, 3, dt);
    this.alarm = Math.max(0, (this.alarm || 0) - dt); this.hush = Math.max(0, (this.hush || 0) - dt);
    const off = g && !g.power;
    K.spin = damp(K.spin, off ? 0 : 1, 2, dt);
    U.uLamps.value.set(off ? (g.sc.id === '1.call' ? 0.3 : 0.05) : 1, off ? 0.2 : 1, this.alarm > 0 ? 0.8 : 0, 0);
    F.expo = 1 - this.dark * 0.75; R.light.volK = 1 - this.dark * 0.8; F.dofNear = 1; F.tintC = [1, 0.25, 0.2]; F.tintK = this.alarm > 0 ? (0.25 + 0.2 * Math.sin(this.t * 8)) * Math.min(1, this.alarm) * fl : 0;
    F.warp = Math.min(1, this.hush) * mo * (g?.sc.id === '1.four' ? 1 : 0);
    for (const f of K.ticks) f(dt, this.t, this.fx);
    for (const gt of K.gates) { const open = g && g.gatesOpen && (!g.me || g.me.z < gt.z + 3.5 || g.mode !== 'walk'); gt.o.position.y = damp(gt.o.position.y, open ? 2.9 : 0, 3, dt); }
    this.drawScreen(dt);
    for (const x of this.extras) {
      const e = x.e, y = K.floorAt(e.x, e.z); x.f.update(dt, { x: e.x, y, z: e.z, yaw: e.ry, pose: e.pose });
      if (!x.lit) { x.lit = true; lightPerson(x.f, K.lightAt(e.x, y + 1.3, e.z), 0.22); K.lightDir(e.x, y + 1.3, e.z, x.f.u.uKey.value); }
      if (Math.hypot(this.camPos.x - e.x, this.camPos.z - e.z) < 25) this.ground(x.f, e.x, y, e.z);
    }
    if (this.mode === 'menu' || !g) { const h = this.camHook?.(this); if (h) { this.camPos.fromArray(h.pos); this.camAt.fromArray(h.at); this.place(R.cam, h.fov || 55, dt); F.dof = h.dof || 0; F.focus = h.focus || this.camPos.distanceTo(this.camAt); R.focus(_v.copy(this.camAt).setY(0)); } else this.menuCam(dt); this.fx.update(dt); return; }
    for (const a of g.actors.values()) this.ensure(a);
    for (const [id, e] of this.people) if (!e.temp && g.actors.get(id) !== e.a) { this.drop(e); this.people.delete(id); }
    this.camera(dt);
    this.hide = new Set(this.shot?.hide && g.mode !== 'walk' && !this.brawl ? this.shot.hide : []);
    if (this.brawl) for (const a of g.actors.values()) if (a !== g.me && !this.brawl.foes.some(f => f.a === a)) this.hide.add(a.id);
    for (const e of this.people.values()) this.drawPerson(e, dt);
    this.leaving = this.leaving.filter(e => {
      const a = e.a; e.t = (e.t || 0) + dt; const [x, z] = e.path[0] || [a.x, a.z], d = Math.hypot(x - a.x, z - a.z), st = 1.8 * dt;
      if (d <= st) { e.path.shift(); } else { a.x += (x - a.x) / d * st; a.z += (z - a.z) / d * st; a.yaw = dampAngle(a.yaw, Math.atan2(x - a.x, z - a.z), 8, dt); }
      e.f.update(dt, { x: a.x, y: K.floorAt(a.x, a.z), z: a.z, yaw: a.yaw, speed: 1.8 }); e.f.root.visible = true; e.f.u.uAlpha.value = sat(2.5 - e.t);
      if (!e.path.length || e.t > 2.5) { this.drop(e); return false; } return true;
    });
    this.drawMarks(dt);
    this.fx.update(dt);
  }
  drawMarks(dt) {
    const g = this.g, K = this.K, fx = this.fx, W = g.mode === 'walk' ? g.walk : null;
    let n = 0;
    if (W && !this.hideMarks) for (const it of W.items) {
      if (!g.open(it)) continue;
      const p = g.itemPos(it), y = K.floorAt(p.x, p.z), person_ = g.actors.get(it.at), main = it.k !== 'see', c = main ? GOLD : PALE;
      const top = person_ ? this.headOf(person_).y + 0.35 : y + 1.3;
      let m = this.marks.children[n]; if (!m) { m = this.marker.clone(); m.material = solid(GOLD, 2.5, { flat: true, rough: 0.2 }); this.marks.add(m); } n++;
      m.visible = true; m.position.set(p.x, top + Math.sin(this.t * 3 + n) * 0.06, p.z); m.rotation.y = this.t * 2; m.scale.set(main ? 1 : 0.6, main ? 1.5 : 0.9, main ? 1 : 0.6);
      m.material.set(c, 2.5);
      fx.glow(p.x, m.position.y, p.z, main ? 0.5 : 0.3, c, 0.6, 1.2);
      if (!person_) fx.ring(p.x, y + 0.04, p.z, W.near === it ? 0.7 : 0.5, c, main ? 0.8 : 0.4, 1.5);
    }
    for (let i = n; i < this.marks.children.length; i++) this.marks.children[i].visible = false;
    for (const w of g.watchers) {
      const e = this.people.get(w.a.id); if (!e) continue;
      if (!e.cone) { e.cone = new THREE.Mesh(CONE, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.world.add(e.cone); }
      const a = w.a, y = K.floorAt(a.x, a.z); e.cone.visible = !!W; e.cone.position.set(a.x, y + 0.05, a.z); e.cone.rotation.y = a.yaw; e.cone.scale.setScalar(g.sight(w));
      e.cone.material.color.set(w.seeing ? '#ff3020' : '#ffc860').multiplyScalar(w.seeing ? 1 : 0.6);
      if (w.light) { fx.glow(a.x, 1.3, a.z, 0.5, '#fff0d0', 1, 4); fx.beam(a.x, 1.3, a.z, a.x + Math.sin(a.yaw) * 4, 0.3, a.z + Math.cos(a.yaw) * 4, 0.5, '#fff0d0', 0.25, 1); }
    }
    const B = this.brawl;
    if (B) {
      const c = B.c;
      for (const f of c.foes) if (f.st === 'wind') { const k = sat(f.stT / f.windT); fx.ring(f.x, 0.05, f.z, 2.3 * (1.2 - k * 0.2), '#ff4020', 0.7, 1.2); fx.disc(f.x, 0.04, f.z, 2.1 * k, '#ff4020', 0.35, 1); }
      if (c.counter > 0) fx.ring(c.p.x, 0.05, c.p.z, 0.8, '#a0d8ff', 1, 2.5);
      if (c.L.wall && c.state === 'play') {
        const r = c.ring, good = Math.abs(r - 0.75) < 0.13, [x, , z] = K.spots.wall || [-2.1, 1.2, 7.8];
        this.wallRings ||= [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; m.renderOrder = 30; this.world.add(m); return m; });
        const [a, b] = this.wallRings; a.visible = b.visible = true; a.position.set(x + 0.1, 1.25, z); b.position.copy(a.position);
        a.scale.setScalar(0.3); b.scale.setScalar(Math.max(0.05, 0.3 + (0.75 - r) * 0.9));
        a.material.color.set(good ? '#80ff90' : '#ffffff').multiplyScalar(good ? 3 : 1.2); b.material.color.set(good ? '#80ff90' : GOLD).multiplyScalar(2);
      }
    }
    if (this.wallRings && !(B?.c.L.wall && B.c.state === 'play')) for (const m of this.wallRings) m.visible = false;
    for (const o of this.peers.values()) {
      o.x = damp(o.x, o.p.x, 6, dt); o.z = damp(o.z, o.p.z, 6, dt); const y = K.floorAt(o.x, o.z) + 1.9 + Math.sin(this.t * 2 + o.p.id) * 0.1;
      fx.glow(o.x, y, o.z, 0.35, o.p.color, 0.9, 2.5); fx.glow(o.x, y, o.z, 0.1, '#ffffff', 1, 3); fx.ring(o.x, y - 1.85, o.z, 0.4, o.p.color, 0.5, 1.5);
    }
  }

  camera(dt) {
    const g = this.g, K = this.K, cam = this.R.cam, L = K.L, ceil = L.ceil ? L.ceil - 0.25 : 1e9; let fov = T.fovDeg, rate = T.camLag, follow = false;
    this.shotT += dt; this.revealT = (this.revealT || 0) + dt;
    const B = this.brawl;
    if (B) {
      const c = B.c;
      if (c.L.wall) { _p.set(0.5, 1.75, 10.8); _a.set(-1.35, 1.15, 7.8); fov = 55; }
      else {
        const live = [c.p, ...c.foes.filter(f => f.hp > 0)]; let cx = 0, cz = 0; for (const o of live) { cx += o.x / live.length; cz += o.z / live.length; }
        const [ax, az] = c.arena, d = 4.6 * (cam.aspect < 1 ? 1.35 : 1);
        cx = lerp(ax, cx, 0.7); cz = lerp(az, cz, 0.7);
        const t = this.clip(cx, cz, cx, cz + d); _p.set(cx, Math.min(ceil, 1.4 + d * 0.42), cz + d * t); _a.set(cx, 1.0, cz); fov = t < 0.8 ? 66 : 55; rate = 4;
      }
    } else if (g.mode === 'walk' && g.me) {
      const p = g.me, gy = K.floorAt(p.x, p.z), sneak = g.walk.stealth; follow = true;
      this.idleLook += dt;
      if ((g.auto || (this.idleLook > 1.5 && this.autoFollow)) && p.speed > 1) this.yaw = dampAngle(this.yaw, p.yaw, g.auto ? 3 : 1.3, dt);
      const dist = (L.cam || T.camDistM) + (sneak ? 1.2 : 0), fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), sh = sneak ? 0 : T.camShoulderM * (cam.aspect < 1 ? 0.4 : 1);
      const h = Math.min(T.camHeightM, ceil - gy - 0.2);
      const cl = (ax, az, bx, bz) => (L.ceil ? this.clip(ax, az, bx, bz) : 1);
      let ax = p.x - fz * sh, az = p.z + fx_ * sh; const ts = cl(p.x, p.z, ax, az); ax = lerp(p.x, ax, ts); az = lerp(p.z, az, ts);
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cx = ax - fx_ * dist * cp, cz = az - fz * dist * cp, cy = gy + h + dist * sp;
      const t = cl(ax, az, cx, cz); this.clipK = this.snap || this.cut || t < (this.clipK ?? 1) ? t : damp(this.clipK, t, 4, dt);
      const k = Math.max(this.clipK, 0.1);
      _p.set(lerp(ax, cx, k), clamp(gy + h + (cy - gy - h) * k + (1 - k) * 0.35, gy + 0.3, Math.max(gy + 0.5, ceil)), lerp(az, cz, k));
      _a.set(ax + fx_ * 4, gy + h - sp * 4 + 0.2, az + fz * 4);
      if (k < 0.6) fov += (0.6 - k) * 25;
      if (this.R.q.rich) { this.R.fx.dof = 0.22; this.R.fx.focus = Math.max(6, dist * k * 3); this.R.fx.dofNear = 0; }
      if (this.wasShot) { this.wasShot = false; if (this.camPos.distanceTo(_p) > 5) this.cut = true; else this.blend = 0.7; }
      if (this.blend > 0) { this.blend -= dt; rate = 7; follow = false; }
    } else {
      this.wasShot = true;
      let s = this.shot;
      if (this.revealed && K.reveal) s = { kind: 'reveal', pos: K.reveal.pos, at: K.reveal.at, fov: 55, drift: 0.12 };
      if (!s) { if (g.mode === 'play' || g.mode === 'failed' || g.mode === 'cue' || g.mode === 'end') this.setShot(g.me && !L.vista ? this.wide() : this.vistaShot()); else this.direct(g.line); s = this.shot || this.vistaShot(); }
      _p.fromArray(s.pos); _a.fromArray(s.at); fov = s.fov; rate = T.talkCamLag;
      const age = s.kind === 'reveal' ? this.revealT : this.shotT, push = smooth(age / 12) * (s.drift || 0) * this.opt.motion;
      _p.lerp(_a, push);
      if (s.kind === 'vista' || s.kind === 'reveal') { const d = _p.distanceTo(_a) * 0.004 * this.opt.motion; _p.x += Math.sin(age * 0.2) * d * 6; _p.y += Math.cos(age * 0.15) * d; }
      const F = this.R.fx, far = _p.distanceTo(_a);
      if (s.dof) { F.dof = s.dof; F.focus = far; }
      else if (g.mode === 'play' && !this.brawl) { F.dof = 0.7; F.focus = 0.6; } // the room softens behind a board
      else if (s.kind === 'wide') { F.dof = 0.35; F.focus = far; F.dofNear = 0.6; }
      else { F.dof = 0.2; F.focus = far; F.dofNear = 0.5; }
    }
    if (this.camHook) { const h = this.camHook(this); if (h) { _p.fromArray(h.pos); _a.fromArray(h.at); fov = h.fov || fov; this.cut = true; this.R.fx.dof = h.dof || 0; this.R.fx.focus = h.focus || _p.distanceTo(_a); this.R.fx.dofNear = 1; } }
    if (this.snap || this.cut) { this.camPos.copy(_p); this.camAt.copy(_a); this.fov = fov; this.snap = false; this.cut = false; }
    else { const a = 1 - Math.exp(-rate * dt); this.camPos.lerp(_p, a); this.camAt.lerp(_a, follow ? 1 : a); this.fov = damp(this.fov, fov, T.fovLag, dt); }
    this.place(cam, Math.min(95, this.fov * (cam.aspect < 1 ? 1.3 : 1)), dt);
    this.R.focus(g.me && !L.vista ? _v.set(g.me.x, 0, g.me.z) : _v.copy(this.camAt).setY(0));
  }
  place(cam, fov, dt) {
    const s = this.tr * this.tr * this.opt.shake, t = this.t * 30;
    cam.position.copy(this.camPos); cam.position.x += Math.sin(t * 1.1) * s * T.shakeM; cam.position.y += Math.sin(t * 1.3 + 1) * s * T.shakeM;
    cam.up.set(0, 1, 0); cam.lookAt(this.camAt); if (s > 0.001) cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57.3);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  menuCam(dt) {
    const t = this.t * 0.05;
    this.camPos.set(-6 + Math.sin(t) * 1.5, 0.2 + Math.sin(t * 0.6) * 0.6, 6 + Math.sin(t * 0.7) * 6); this.camAt.set(-20, -4, -4 + Math.sin(t * 0.5) * 5);
    this.place(this.R.cam, this.R.cam.aspect < 1 ? 70 : 55, dt); this.R.focus(_v.set(-10, -5, -4)); this.snap = false;
  }
  project(x, y, z) { _v.set(x, y, z).project(this.R.cam); return { x: _v.x * 0.5 + 0.5, y: -_v.y * 0.5 + 0.5, behind: _v.z > 1 }; }
  // Where the next objective is on screen.
  goalOnScreen() {
    const g = this.g; if (!g || g.mode !== 'walk' || !this.K) return null; const it = g.target; if (!it) return null;
    const p = g.itemPos(it); return this.project(p.x, this.K.floorAt(p.x, p.z) + 1.3, p.z);
  }
  render(dt) { this.R.render(dt); }
  dispose() { this.gen++; this.clearPeople(); this.clearSet(); this.fx.dispose(); this.R.dispose(); }
}
