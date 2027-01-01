// Renders a Kitchen with three.js and turns simulation events into juice.
import * as THREE from 'three';
import { T, FX as FXT, clamp, damp, rng } from '../core/tuning.js';
import { INGS } from '../core/menu.js';
import { buildWorld, TOP, blobTex } from './world.js';
import { carGeo } from './scenery.js';
import { ChefModel, CHEFS } from './chefs.js';
import { itemGeo, itemMesh, sig, stackGeo } from './food.js';
import { MAT, Kit } from './kit.js';
import { FX } from './fx.js';
import { Hud } from './hud.js';
import { QUIPS, EMOTES, WHY, CAPTIONS } from './content.js';

export const QUALITY = [
  { name: 'Minimal', dpr: 0.6, shadow: 0, aa: false, fx: 0.4 },
  { name: 'Low', dpr: 1, shadow: 0, aa: false, fx: 0.6 },
  { name: 'Medium', dpr: 1.5, shadow: 1024, aa: true, fx: 0.8 },
  { name: 'High', dpr: 2, shadow: 2048, aa: true, fx: 1 },
];
const _v = new THREE.Vector3();
const CHEF_SCALE = 0.9;

export class View {
  constructor(canvas, hudCanvas, prefs, quality = 2) {
    this.canvas = canvas; this.prefs = prefs; this.q = quality;
    const Q = QUALITY[quality];
    this.r = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance', preserveDrawingBuffer: !!prefs.capture, stencil: false });
    this.r.shadowMap.enabled = Q.shadow > 0;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 220);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1.5);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = Q.shadow > 0;
    if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3; }
    const sc = this.sun.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 50;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.fx = new FX(this.scene); this.fx.amount = Q.fx;
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.hud = new Hud(hudCanvas, this);

    this.chefs = [0, 1].map(i => {
      const m = new ChefModel(i, 0); m.root.scale.setScalar(CHEF_SCALE); this.scene.add(m.root);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: CHEFS[i].hex, transparent: true, opacity: 0.9, depthWrite: false }));
      const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 3).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 0, 0.6), ring.material);
      ring.add(arrow); ring.renderOrder = 2; this.scene.add(ring); m.ring = ring;
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: Q.shadow ? 0.6 : 1 }));
      this.scene.add(blob); m.blob = blob;
      // target highlight
      const hk = new Kit();
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { hk.box(0.3, 0.04, 0.08, sx * 0.38, 0, sz * 0.49, 0xffffff, 0.01); hk.box(0.08, 0.04, 0.3, sx * 0.49, 0, sz * 0.38, 0xffffff, 0.01); }
      const hl = new THREE.Mesh(hk.geo(), new THREE.MeshBasicMaterial({ color: CHEFS[i].hex, transparent: true, opacity: 0.95, depthTest: false }));
      hl.renderOrder = 7; this.scene.add(hl); m.hl = hl;
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
      hl.add(fill);
      return m;
    });
    this.carGeos = [carGeo(0xffc21a, 0), carGeo(0xf4f6fa, 0), carGeo(0xe8352a, 1), carGeo(0, 3)];
    this.items = new Map(); this.cars = new Map(); this.stacks = new Map(); this.flames = new Map();
    const fk = new Kit();
    const lick = (r, h, x, z, bend, c, c2) => fk.lathe([[0, 0], [0.7, 0.04], [1, 0.2], [0.92, 0.38], [0.62, 0.58], [0.3, 0.78], [0.1, 0.92], [0, 1]].map(([u, v]) => [u * r, v * h]), x, 0, z, c,
      { seg: 10, c2, warp: v => { const q = v.y / h; v.x += Math.sin(q * 4) * bend * q; } });
    lick(0.24, 0.85, 0, 0, 0.12, 0xff4a14, 0xffb020);
    lick(0.16, 0.55, 0.22, 0.1, -0.1, 0xff6a14, 0xffc030);
    lick(0.16, 0.62, -0.2, -0.1, 0.1, 0xff5a14, 0xffc030);
    lick(0.14, 0.45, 0.05, -0.22, 0.08, 0xff7a1a, 0xffd040);
    lick(0.15, 0.5, 0, 0.17, -0.06, 0xfff0a0, 0xffc030);
    this.flameGeo = fk.geo();
    this.laneMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.3, depthWrite: false });
    this.w = 1; this.h = 1; this.t = 0; this.trauma = 0; this.camOverride = null; this.mode = 'play';
    this.insets = { t: 0, r: 0, b: 0, l: 0 };
    this.mine = [0]; this.names = ['', '']; this.scale = 1;
    this.R = rng(3);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h;
    const Q = QUALITY[this.q];
    this.r.setPixelRatio(this.q === 0 ? Q.dpr : Math.min(dpr, Q.dpr) * this.scale);
    this.r.setSize(w, h, false);
    this.hud.resize(w, h, Math.min(dpr, this.q === 0 ? 1 : 2));
    this.cam.aspect = w / h;
    this.fit();
  }

  // Frame the whole kitchen inside the space the HUD leaves free.
  fit() {
    if (!this.K) return;
    const K = this.K, portrait = this.h > this.w * 1.1;
    this.portrait = portrait;
    const yaw = portrait ? Math.PI / 2 : 0, pitch = portrait ? 1.05 : 0.9;
    const pad = this.hud.padding();
    const cam = this.cam; cam.fov = 32; cam.aspect = this.w / this.h; cam.clearViewOffset(); cam.updateProjectionMatrix();
    const cx = K.w / 2, cz = K.h / 2;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const pts = [];
    for (const x of [0, K.w]) for (const z of [0, K.h]) for (const y of [0, z ? 0.7 : 1.2]) pts.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Vector3(cx, 0, cz);
    // usable NDC box
    const L = -1 + 2 * pad.l / this.w, Rr = 1 - 2 * pad.r / this.w, B = -1 + 2 * pad.b / this.h, Tp = 1 - 2 * pad.t / this.h;
    let dist = 30;
    const right = new THREE.Vector3(), up = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      cam.position.copy(target).addScaledVector(dir, dist); cam.lookAt(target); cam.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { _v.copy(p).project(cam); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
      const s = Math.max((x1 - x0) / (Rr - L), (y1 - y0) / (Tp - B));
      const halfH = Math.tan(cam.fov * Math.PI / 360) * dist, halfW = halfH * cam.aspect;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      const ox = ((x0 + x1) / 2 - (L + Rr) / 2) * halfW, oy = ((y0 + y1) / 2 - (B + Tp) / 2) * halfH;
      target.addScaledVector(right, ox);
      // move along the ground instead of up
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      target.addScaledVector(fwd, oy / Math.sin(pitch));
      dist *= 1 + (s - 1) * 0.8;
    }
    this.home = { target, dir, dist, yaw };
    this.world?.orient(portrait && this.mode === 'play');
  }
  // Screen-space stick to world-space direction.
  toWorld(x, y) { return this.portrait ? [y, -x] : [x, y]; }

  load(K, o = {}) {
    if (this.world && this.worldLevel !== K.li) { this.scene.remove(this.world.root); this.world.dispose(); this.world = null; }
    this.K = K;
    if (!this.world) { this.world = buildWorld(K, this.q); this.worldLevel = K.li; this.scene.add(this.world.root); }
    else this.rebind(K);
    const th = this.world.th;
    this.scene.background = new THREE.Color(th.bg);
    this.scene.fog = new THREE.Fog(th.fog[0], th.fog[1], th.fog[2]);
    this.hemi.color.setHex(th.hemi[0]); this.hemi.groundColor.setHex(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.setHex(th.sun[0]); this.sun.intensity = th.sun[1];
    this.sun.position.set(K.w / 2 - 7, 16, K.h / 2 + 8); this.sun.target.position.set(K.w / 2, 0, K.h / 2);
    for (const m of this.cars.values()) m.userData.lane.material.dispose();
    for (const m of this.items.values()) m.removeFromParent();
    this.dyn.clear();
    this.items.clear(); this.cars.clear(); this.stacks.clear(); this.flames.clear();
    this.fx.reset(K.seed); this.R = rng(K.seed + 11);
    this.trauma = 0; this.quipAt = -3; this.lastQuip = {}; this.idleAt = 0; this.served = 0;
    this.mine = o.mine ?? [0];
    this.chefs.forEach((m, i) => { m.yaw = 0; m.exprT = 0; m.hop = 0; m.sq = m.sqv = 0; m.fallY = 0; m.cheerT = 0; m.setHat(o.hats?.[i] ?? K.chefs[i].hat ?? 0); });
    this.intro = o.intro ? 1 : 0;
    this.hud.reset(K);
    this.fit();
    this.sync(0);
  }
  rebind(K) {
    // Gates in the world read live state from the current kitchen.
    const W = this.world; W.K = K;
    W.gates.forEach(G => { G.open = K.gates[G.g].open ? 1 : 0; });
  }

  project(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.cam);
    out.x = (_v.x * 0.5 + 0.5) * this.w; out.y = (0.5 - _v.y * 0.5) * this.h; out.vis = _v.z < 1;
    return out;
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  quip(i, kind, force = false) {
    if (this.noQuips) return;
    if (!force && this.t - this.quipAt < FXT.quipGapSec) return;
    const list = QUIPS[i][kind]; if (!list) return;
    let n = Math.floor(this.R() * list.length);
    if (this.lastQuip[i + kind] === n) n = (n + 1) % list.length;
    this.lastQuip[i + kind] = n; this.quipAt = this.t;
    this.say(i, list[n]);
  }
  say(i, text, sec = 2.4) { this.hud.bubble(i, text, sec); this.chefs[i].talkT = Math.min(1.2, sec * 0.5); this.onSay?.(i, text); }

  handle(e) {
    const K = this.K, fx = this.fx, t = e.t >= 0 ? K.tiles[e.t] : null, c = K.chefs[e.c], m = this.chefs[e.c];
    const x = t ? t.x + 0.5 : c?.x ?? 0, z = t ? t.z + 0.5 : c?.z ?? 0, y = TOP + 0.15;
    const mine = this.mine.includes(e.c);
    if (this.prefs.captions && CAPTIONS[e.type]) this.hud.caption(CAPTIONS[e.type], x / K.w);
    switch (e.type) {
      case 'go': this.hud.banner('GO!', '', '#7dff6a', 1); this.quip(this.R() < 0.5 ? 0 : 1, 'start', true); break;
      case 'rush': this.hud.banner('FINAL RUSH!', '30 seconds left', '#ffb02a', 1.8); break;
      case 'end': this.hud.banner('TIME!', '', '#ffd23a', 2); this.shake(0.3); break;
      case 'take': m.pop(0.5); this.bump(e.id); break;
      case 'put': m.pop(0.4); this.bump(e.id ?? t?.item?.id); if (t) fx.puff(x, y - 0.1, z, 3, 0xffffff, 0.18, 0.8); break;
      case 'plate': case 'merge': case 'stack': m.pop(0.5); this.bump(e.id ?? (c.held ?? t?.item)?.id); fx.sparkle(x, y + 0.2, z, 4, 0xffffff, 1.5); break;
      case 'cook': m.pop(0.5); this.bump(e.id ?? (c.held ?? t?.item)?.id); fx.puff(x, y + 0.2, z, 5, 0xffffff, 0.3); break;
      case 'pour': m.pop(0.6); this.bump(e.id ?? (c.held ?? t?.item)?.id); fx.sparkle(x, y + 0.3, z, 6, 0xffe066, 1.8); fx.puff(x, y + 0.2, z, 4); break;
      case 'bin': fx.puff(x, y, z, 6, 0x9ab8a0, 0.3); if (this.R() < 0.3) this.quip(e.c, 'bin'); break;
      case 'soak': fx.bits(x, y, z, 0x8ad8ff, 10, 1.5, 0.5); break;
      case 'chop': { const it = t?.item; if (it?.k === 'ing') { fx.bits(x, y, z, INGS[it.g].color, 3, 1.3); this.bump(it.id, 0.5); } break; }
      case 'chopped': fx.bits(x, y, z, INGS[e.g].color, 10, 2); fx.sparkle(x, y + 0.2, z, 4, 0xffffff, 1.5); this.bump(t?.item?.id, 1.4); m.pop(0.6); break;
      case 'scrub': fx.bubbles(x, y, z, 2); break;
      case 'washed': fx.sparkle(x, y + 0.2, z, 5, 0xaee8ff, 1.5); if (this.R() < 0.2) this.quip(e.c, 'wash'); break;
      case 'cooked': fx.sparkle(x, y + 0.4, z, 8, 0x9aff8a, 2); this.bump(t?.item?.id, 1.5); break;
      case 'warn': this.quip(this.nearest(x, z), 'warn'); break;
      case 'fire': this.shake(0.5); fx.ring(x, y + 0.2, z, 0xff7a2a, 18, 5); fx.puff(x, y + 0.5, z, 10, 0x3a3434, 0.7, 2); this.chefs.forEach(q => q.feel('shock', 1.5)); this.quip(this.nearest(x, z), 'fire', true); this.hud.flash('#ff5a1a', 0.25); break;
      case 'spread': fx.ring(x, y, z, 0xff7a2a, 10, 3); break;
      case 'doused': fx.puff(x, y + 0.2, z, 10, 0xdddddd, 0.5, 1.5); if (!K.solidList.some(q => q.fire > 0)) this.quip(e.c, 'doused', true); break;
      case 'serve': {
        fx.confetti(x, y + 0.5, z, 18 + e.combo * 8, 3); fx.sparkle(x, y + 0.4, z, 10);
        m.feel('happy', 1.4); m.jump(3.4);
        this.hud.served(e, x, z);
        this.signPop = 1;
        if (e.combo >= 3) this.shake(0.12);
        if (e.as && this.R() < 0.5) this.quip(1 - e.c, 'assist'); else if (e.combo >= 3 && this.R() < 0.6) this.quip(e.c, 'combo'); else if (this.R() < 0.5) this.quip(e.c, 'serve');
        break;
      }
      case 'fail': this.hud.failed(e); this.shake(0.25); this.chefs.forEach(q => q.feel('sad', 1.5)); this.quip(this.R() < 0.5 ? 0 : 1, 'fail', true); break;
      case 'order': this.hud.added(e.o); break;
      case 'returned': this.bump(t?.item?.id, 1.2); break;
      case 'dash': fx.puff(c.x, 0.1, c.z, 6, 0xffffff, 0.3, 1.5); m.sqv += 4; break;
      case 'bump': m.pop(1.5); m.feel('shock', 0.6); fx.sparkle(c.x, 1, c.z, 5, 0xffffff); break;
      case 'throw': m.sqv += 3; break;
      case 'catch': m.pop(1); m.feel('happy', 1); fx.sparkle(c.x, 0.8, c.z, 8, 0x8ad8ff); this.hud.float(c.x, 1.9, c.z, 'Nice catch!', '#8ad8ff'); this.quip(e.c, 'catch'); break;
      case 'land': if (t) fx.puff(x, y, z, 3, 0xffffff, 0.2); else if (e.x !== undefined) fx.puff(e.x, 0.1, e.z, 3, 0xffffff, 0.2); break;
      case 'lost': if (K.L.theme === 'barge') fx.splash(e.x, -1, e.z); else fx.puff(e.x, 0.2, e.z, 5); break;
      case 'nope': if (mine) { m.sqv -= 2; m.noT = 0.3; if (WHY[e.why]) this.hud.float(c.x, 1.9, c.z, WHY[e.why], '#ffd0c0', 1.3, 'why' + e.c); } break;
      case 'bonk': this.shake(0.45); fx.sparkle(c.x, 1, c.z, 10, 0xffffff, 3); fx.puff(c.x, 0.5, c.z, 8); m.pop(2); this.quip(e.c, 'bonk', true); break;
      case 'fall': m.fallY = 0; m.feel('shock', 2); this.quip(e.c, 'fall', true); this.shake(0.2); break;
      case 'respawn': fx.ring(c.x, 0.2, c.z, CHEFS[e.c].hex, 16, 3); fx.sparkle(c.x, 1, c.z, 10, CHEFS[e.c].hex); m.hop = 1.5; m.hopV = 0; break;
      case 'portal': { const to = K.tiles[e.to]; fx.ring(x, 0.3, z, 0xb45aff, 14, 3); if (to) { fx.ring(to.x + 0.5, 0.3, to.z + 0.5, 0x2ae0c0, 14, 3); fx.sparkle(to.x + 0.5, 0.8, to.z + 0.5, 8, 0xd8a8ff); } m.sqv += 6; break; }
      case 'gustWarn': this.hud.banner('DUST STORM!', this.portrait ? (e.dir === 1 ? 'Wind blowing left ←' : 'Wind blowing right →') : e.dir === 1 ? 'Wind blowing down ↓' : 'Wind blowing up ↑', '#ffb07a', 1.5, true); break;
      case 'emote': this.say(e.c, EMOTES[e.c][e.e] ?? '!', 2); m.jump(2.6); m.feel(e.e === 4 ? 'shock' : 'happy', 1); break;
      case 'join': this.hud.banner('CHEF JOINED!', `${this.names[e.c] || 'A friend'} is cooking as ${CHEFS[e.c].name}`, CHEFS[e.c].color, 2, true); fx.confetti(c.x, 1, c.z, 20, 2.5); break;
      case 'part': this.hud.toast(`${CHEFS[e.c].name} is on autopilot`); break;
    }
  }
  nearest(x, z) { const [a, b] = this.K.chefs; return Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? 0 : 1; }
  bump(id, a = 1) { const m = id && this.items.get(id); if (m) m.userData.pop = a; }

  // ------------------------------------------------------------ per frame
  itemAt(it, parent, x, y, z, dt, s = 1) {
    let m = this.items.get(it.id);
    if (!m) { m = itemMesh(it); m.userData.pop = 0.8; m.castShadow = this.q > 1; this.items.set(it.id, m); }
    const sg = sig(it);
    if (m.userData.sig !== sg) { m.geometry = itemGeo(it); m.userData.sig = sg; }
    if (m.parent !== parent) parent.add(m);
    m.userData.seen = this.frame;
    m.position.set(x, y, z);
    const u = m.userData;
    u.pop = Math.max(0, (u.pop ?? 0) - dt * 5);
    u.ph = (u.ph ?? 0) + dt * 30;
    const p = Math.sin(u.pop * Math.PI) * 0.25 * Math.min(1.5, u.pop + 0.3);
    m.scale.set(s * (1 + p), s * (1 - p * 0.6 + (u.pop > 0 ? 0.1 : 0)), s * (1 + p));
    m.rotation.set(0, 0, 0);
    return m;
  }

  sync(dt) {
    const K = this.K, fx = this.fx;
    this.frame = (this.frame ?? 0) + 1;
    const emit = rate => dt > 0 && this.fx.R() < rate * dt * fx.amount;

    for (const t of K.solidList) {
      const it = t.item, x = t.x + 0.5, z = t.z + 0.5;
      if (it) {
        let y = TOP, ox = 0, oz = 0, s = it.k === 'ing' ? 1.4 : it.k === 'ext' ? 1.3 : 1.15;
        if (t.k === 'board') { y += 0.06; }
        if (t.k === 'stove') y += it.k === 'ware' ? (it.w === 2 ? -0.04 : 0.05) : 0.05;
        if (t.k === 'ret') y += 0.04;
        if (t.k === 'belt' && t.next) { const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][t.dir]; const b = t.next.item ? 0 : t.belt; ox = d[0] * b; oz = d[1] * b; }
        const m = this.itemAt(it, this.dyn, x + ox, y, z + oz, dt, s);
        if (it.k === 'ware') {
          if (it.w === 1) m.rotation.y = -Math.PI / 2 + 0.5;
          if (t.k === 'stove' && it.n && !it.bn) {
            const burn = it.ck - 1;
            if (emit(it.ck < 1 ? 5 : 8)) fx.steam(x, y + 0.4, z, burn > T.warnAt ? 1 : burn > 0.25 ? 0.3 : 0);
            if (it.w > 0 && emit(6)) fx.chunk({ x: x + fx.r(-0.15, 0.15), y: y + 0.15, z: z + fx.r(-0.15, 0.15), vx: fx.r(-0.5, 0.5), vy: 2, vz: fx.r(-0.5, 0.5), c: 0xffe0a0, s: 0.03, life: 0.3, floor: 0.6 });
            const jig = burn > T.warnAt ? 0.06 : 0.012;
            m.position.x += Math.sin(this.t * 60) * jig; m.rotation.z = Math.sin(this.t * 45) * jig * 1.5;
          }
        }
        if (t.k === 'board' && it.k === 'ing' && it.p > 0) m.rotation.y = it.p * 2;
      }
      const ring = this.world.stoves.get(t.i);
      if (ring) { const on = it?.k === 'ware' && it.n && !it.bn; ring.material.opacity = damp(ring.material.opacity, on ? 0.55 + Math.sin(this.t * 12 + t.i) * 0.15 : 0, 10, dt || 1); }
      // fire
      let fl = this.flames.get(t.i);
      if (t.fire > 0) {
        if (!fl) { fl = new THREE.Mesh(this.flameGeo, MAT.glow); fl.position.set(x, TOP, z); this.dyn.add(fl); this.flames.set(t.i, fl); }
        const k = 0.7 + t.fire * 0.9;
        fl.scale.set(k * (1 + Math.sin(this.t * 20 + t.i) * 0.1), k * (1 + Math.sin(this.t * 27 + t.i * 2) * 0.2), k);
        fl.rotation.y = this.t * 2 + t.i;
        if (emit(30)) fx.fire(x, TOP + 0.1, z, k);
      } else if (fl) { fl.removeFromParent(); this.flames.delete(t.i); }
      if (t.k === 'rack' || t.k === 'sink') {
        let st = this.stacks.get(t.i);
        const n = Math.min(t.n, 6);
        if (n && !st) { st = new THREE.Mesh(stackGeo(n), MAT.char); st.castShadow = this.q > 1; this.dyn.add(st); this.stacks.set(t.i, st); }
        if (st) {
          st.visible = n > 0;
          if (n) {
            st.geometry = t.k === 'sink' ? itemGeo({ k: 'dirty', n: Math.min(n, 3) }) : stackGeo(n);
            st.position.set(x, t.k === 'sink' ? TOP - 0.1 : TOP + 0.04, z); st.scale.setScalar(1.1);
            st.rotation.z = t.k === 'sink' ? 0.25 : 0;
          }
        }
      }
    }
    for (const it of K.loose) {
      let y = 0.02;
      if (it.air > 0) { const p = 1 - it.air / (it.air0 || 1); y = 0.6 + Math.sin(p * Math.PI) * (0.5 + (it.air0 || 0.4) * 1.6); }
      const m = this.itemAt(it, this.dyn, it.x, y, it.z, dt, 1.25);
      if (it.air > 0) { m.rotation.x = this.t * 14; m.rotation.z = this.t * 9; if (emit(40)) fx.trail(it.x, y + 0.1, it.z, 0xfff0c0); }
    }

    // chefs
    K.chefs.forEach((c, i) => {
      const m = this.chefs[i];
      const sp = Math.hypot(c.vx, c.vz) / T.runSpeed;
      const want = Math.atan2(c.fx, c.fz);
      let da = want - m.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      m.yaw += dt ? da * (1 - Math.exp(-20 * dt)) : da;
      m.talkT = (m.talkT ?? 0) - dt; m.noT = Math.max(0, (m.noT ?? 0) - dt); m.cheerT -= dt;
      let y = 0, vis = true;
      if (c.fall > 0) {
        m.fallY = (m.fallY ?? 0) + dt;
        y = -m.fallY * m.fallY * 9;
        if (!m.splashed && y < -1) { m.splashed = true; if (K.L.theme === 'barge') fx.splash(c.x, -1, c.z); }
        vis = y > -6;
      } else { m.fallY = 0; m.splashed = false; }
      if (c.hat !== undefined && this.liveHats) m.setHat(c.hat);
      m.root.visible = vis;
      m.root.position.set(c.x + (m.noT > 0 ? Math.sin(m.noT * 60) * 0.04 : 0), y, c.z);
      m.root.rotation.y = m.yaw + (c.fall > 0 ? m.fallY * 8 : 0);
      let pose = this.poses?.[i] ?? null;
      if (K.over && !pose) pose = K.rating() > 0 ? 'cheer' : 'sad';
      const o = K.chefs[1 - i];
      let look = 0;
      if (sp < 0.1 && !c.work && c.idle > 1.5) { let la = Math.atan2(o.x - c.x, o.z - c.z) - m.yaw; la = Math.atan2(Math.sin(la), Math.cos(la)); look = clamp(la, -0.9, 0.9); }
      if (c.idle > FXT.idleSec + 4 && !c.work && K.t > 0 && !K.over && this.t - this.idleAt > 14 && this.mode === 'play') { this.idleAt = this.t; this.quip(i, 'idle'); }
      const nearFire = !pose && K.solidList.some(t => t.fire > 0 && Math.abs(t.x - c.x) + Math.abs(t.z - c.z) < 4);
      m.update(dt, { speed: c.fall > 0 ? 0 : sp, carry: !!c.held, work: c.work, dash: c.dashT > 0, stun: c.stun > 0, pose: c.fall > 0 ? 'panic' : pose, talk: m.talkT > 0, look, mood: nearFire ? 'shock' : undefined, tilt: this.mode === 'play' && !this.camOverride ? 0.28 : 0.05, holdUp: m.holdUp });
      if (c.held) {
        const s = (c.held.k === 'ing' ? 1.2 : 1.05) / CHEF_SCALE;
        const im = this.itemAt(c.held, m.hold, 0, c.held.k === 'ext' ? -0.15 : -0.05, 0.08, dt, s);
        if (c.held.k === 'ware' && c.held.w === 1) im.rotation.y = Math.PI / 2;
        if (c.held.k === 'ware' && c.held.w === 2) im.rotation.y = Math.PI;
        if (c.held.k === 'ext') im.rotation.y = -Math.PI / 2;
      }
      if (c.spray && dt > 0) fx.spray(c.x + c.fx * 0.5, 0.75, c.z + c.fz * 0.5, c.fx, c.fz);
      if (c.dashT > 0 && dt > 0) { if (i === 1) { fx.trail(c.x - c.fx * 0.3, 0.5, c.z - c.fz * 0.3, 0xff8a2a); fx.trail(c.x - c.fx * 0.3, 0.45, c.z - c.fz * 0.3, 0x5ab8ff); } else { fx.trail(c.x - c.fx * 0.3, 0.5, c.z - c.fz * 0.3, 0xff5fa2); if (emit(30)) fx.sparkle(c.x, 0.6, c.z, 1, 0xffc531, 1); } }
      else if (sp > 0.8 && emit(5)) fx.puff(c.x, 0.05, c.z, 1, 0xffffff, 0.2, 0.4);
      const mine = this.mine.includes(i) && this.mode === 'play';
      m.ring.visible = vis && c.fall <= 0 && this.mode === 'play';
      m.ring.position.set(c.x, 0.03, c.z); m.ring.rotation.y = m.yaw;
      m.ring.material.opacity = mine ? 0.95 : 0.45;
      m.ring.scale.setScalar(mine ? 1 + Math.sin(this.t * 5) * 0.04 : 0.85);
      m.blob.visible = m.ring.visible || (vis && this.mode !== 'play'); m.blob.position.set(c.x, 0.02, c.z);
      const tt = K.tiles[c.work ? c.workTile : c.target];
      m.hl.visible = !!(mine && tt && !c.floorT && K.t >= 0 && !K.over && c.fall <= 0 && !this.hideHl);
      if (m.hl.visible) { m.hl.position.set(tt.x + 0.5, TOP + 0.03 + i * 0.01, tt.z + 0.5); const s = 1 + Math.sin(this.t * 8) * 0.025 - i * 0.04; m.hl.scale.set(s, 1, s); }
    });
    for (const [id, m] of this.items) if (m.userData.seen !== this.frame) { m.removeFromParent(); this.items.delete(id); }

    // traffic
    const live = new Set();
    for (const car of K.cars) {
      live.add(car.id);
      let m = this.cars.get(car.id);
      if (!m) {
        m = new THREE.Group();
        const body = new THREE.Mesh(this.carGeos[car.v % 4], MAT.char); body.castShadow = true; body.rotation.y = car.dir > 0 ? -Math.PI / 2 : Math.PI / 2; body.scale.set(1.15, 1.15, 1.02);
        const lane = new THREE.Mesh(this.laneGeo ??= new THREE.PlaneGeometry(0.9, 1).rotateX(-Math.PI / 2), this.laneMat.clone());
        lane.scale.z = K.h + 2; lane.position.set(car.x, 0.03, K.h / 2);
        m.add(body); this.dyn.add(m, lane); m.userData = { body, lane };
        this.cars.set(car.id, m);
      }
      const { body, lane } = m.userData;
      body.visible = car.warn <= 0; body.position.set(car.x, Math.abs(Math.sin(this.t * 30)) * 0.02, car.z);
      lane.visible = car.warn > 0 || (car.z > -3 && car.z < K.h + 3);
      lane.material.opacity = car.warn > 0 ? 0.18 + 0.2 * (Math.sin(this.t * 16) * 0.5 + 0.5) : 0.1;
    }
    for (const [id, m] of this.cars) if (!live.has(id)) { m.removeFromParent(); m.userData.lane.removeFromParent(); m.userData.lane.material.dispose(); this.cars.delete(id); }

    if (K.gust.on > 0 && dt > 0) for (let i = 0; i < 3; i++) { const d = K.gust.dir === 1 ? 1 : -1; fx.add(fx.soft, { x: fx.r(-3, K.w + 3), y: fx.r(0.2, 2.5), z: fx.r(-2, K.h + 2), vz: d * fx.r(8, 13), vx: 1, life: 0.7, s0: 0.4, s1: 1.4, c: 0xe8a070, a: 0.35 }); }
    if (this.world.serveSign) { this.signPop = Math.max(0, (this.signPop ?? 0) - dt * 3); const s = 0.85 * (1 + Math.sin(this.signPop * Math.PI) * 0.3); this.world.serveSign.scale.set(s, s, 1); }
  }

  update(dt, real = dt) {
    if (!this.K) return;
    this.t += dt;
    this.world.K = this.K;
    this.world.update(this.t, dt);
    this.sync(dt);
    this.fx.update(dt);
    this.trauma = Math.max(0, this.trauma - FXT.shakeDecay * real);
    this.hud.update(real);
    this.placeCamera(real);
  }

  placeCamera(dt) {
    const cam = this.cam, H = this.home;
    if (this.camOverride) {
      const o = this.camOverride;
      cam.fov = o.fov ?? 35; cam.position.set(...o.pos); cam.up.set(0, 1, 0); cam.lookAt(...o.at);
      if (o.roll) cam.rotateZ(o.roll);
    } else if (this.mode === 'title' || this.mode === 'stage') {
      const s = this.stage ?? { x: this.K.w / 2, z: this.K.h / 2 };
      const sway = (this.prefs.motion ?? 1);
      const a = Math.sin(this.t * 0.25) * 0.12 * sway + (s.yaw ?? 0);
      const portrait = this.h > this.w, tan = Math.tan(17.5 * Math.PI / 180);
      cam.fov = 35;
      if (portrait) {
        const d = (s.d ?? 7.5) * 1.45;
        cam.position.set(s.x + Math.sin(a) * d, (s.y ?? 2.6) + 0.6, s.z + Math.cos(a) * d);
        cam.lookAt(s.x, s.py ?? -0.6, s.z);
      } else {
        // Stand the pair in the middle of the space the menu leaves free.
        const [f0, f1] = s.free ?? [0, 1], span = Math.max(0.2, f1 - f0), aspect = this.w / this.h;
        const d = Math.max(s.d ?? 7.5, 3.1 / (span * 2 * tan * aspect));
        const off = ((f0 + f1) / 2 - 0.5) * 2 * tan * aspect * d;
        const rx = Math.cos(a), rz = -Math.sin(a);
        cam.position.set(s.x + Math.sin(a) * d - rx * off, (s.y ?? 2.6) + (d - (s.d ?? 7.5)) * 0.35, s.z + Math.cos(a) * d - rz * off);
        cam.lookAt(s.x - rx * off, (s.ly ?? 0.9) + (d - (s.d ?? 7.5)) * 0.05, s.z - rz * off);
      }
    } else {
      cam.fov = 32;
      this.intro = Math.max(0, this.intro - dt * 0.7);
      const k = this.intro * this.intro * (this.prefs.motion ?? 1);
      _v.copy(H.dir); if (k > 0) { _v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, k * 0.5); }
      cam.position.copy(H.target).addScaledVector(_v, H.dist * (1 + k * 0.25));
      cam.lookAt(H.target);
    }
    const sh = this.trauma * this.trauma * (this.prefs.shake ?? 1) * FXT.shakeMax * 2;
    if (sh > 0.001) { const t = this.t * 40; cam.position.x += Math.sin(t * 1.1) * sh + Math.sin(t * 2.3) * sh * 0.5; cam.position.y += Math.sin(t * 1.7 + 1) * sh; cam.rotateZ(Math.sin(t * 0.9) * sh * 0.03); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  draw() {
    if (!this.K) return;
    this.r.render(this.scene, this.cam);
    this.hud.draw();
  }
}

// Render a small portrait of a chef wearing a hat, for menus.
View.prototype.snapshot = function (who, hat, size = 168) {
  this.snaps ??= new Map();
  const key = who + '.' + hat;
  if (this.snaps.has(key)) return this.snaps.get(key);
  if (!this.studio) {
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x998877, 2));
    const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(2, 4, 5); s.add(d);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0.5, 1.6, 2.9); cam.lookAt(0, 1.5, 0);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.studio = { s, cam, rt, px: new Uint8Array(size * size * 4), models: [new ChefModel(0), new ChefModel(1)] };
  }
  const { s, cam, rt, px, models } = this.studio, m = models[who];
  m.setHat(hat); m.update(0.016, {}); m.setMood('happy'); m.root.rotation.y = 0.25;
  s.add(m.root);
  const r = this.r, prev = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color());
  r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(s, cam);
  r.readRenderTargetPixels(rt, 0, 0, size, size, px);
  r.setRenderTarget(null); r.setClearColor(cc, prev);
  s.remove(m.root);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d'), img = c.createImageData(size, size);
  for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  c.putImageData(img, 0, 0);
  const url = cv.toDataURL();
  this.snaps.set(key, url);
  return url;
};
