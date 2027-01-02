// Draws any simulation: builds its world once, then mirrors entities each frame.
import * as THREE from './three.js';
import { applyEnv } from './env.js';
import { terrain, water, surface, plane, boxGeo, masonry, blockMat, GROUND_TINT } from './world.js';
import { decalMesh, Contacts, Cover } from './decals.js';
import { lens } from './post.js';
import { L } from './shade.js';
import { tex } from './assets.js';
import { layout, floorFinder } from '../../core/masonry.js';
import { plan, arena } from '../../core/dressing.js';
import { Herd, Culler, scatter, models, loadKits } from './models.js';
import { FX, rgb } from './fx.js';
import { Person, loadPeople } from './people.js';
import { T, LOOK } from '../../core/tuning.js';
import { clamp, damp } from '../../core/util.js';
import { SETS } from './sets.js';

const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _ray = new THREE.Raycaster(), _pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const colCache = new Map();
const C = (c, k = 2) => { const key = c + k; let v = colCache.get(key); if (!v) colCache.set(key, v = rgb(c, k)); return v; };

export class View {
  constructor(R) { this.R = R; this.trauma = 0; this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 }; this.time = 0; this.labels = []; }

  async load(sim) {
    this.dispose();
    const token = this.token = {};
    const W = sim.world, scene = new THREE.Scene(), q = this.R.q;
    await loadKits();
    const needPeople = W.people || sim.peer?.p || sim.ents.some(e => e.p || e.parts?.some(p => p.p));
    if (needPeople) await loadPeople();
    this.hasPeople = needPeople;
    const env = await applyEnv(this.R, scene, W.env || 'day', { shadow: W.shadow || 30, ...(W.envOver || {}) });
    if (token !== this.token) return false;
    const waits = [];
    if (W.ground) {
      const g = W.ground;
      if (g.flat) { const m = surface(g.flat, g.mat || {}); plane(scene, m, g.size || 400, g.size || 400, g.y || 0); waits.push(m.userData.ready); }
      else { const holes = sim.blocks.filter(b => !b.ry && b.w > 20 && b.d > 20 && b.opacity === undefined && b.y - b.h / 2 <= sim.h(b.x, b.z) && b.y + b.h / 2 > sim.h(b.x, b.z)).map(b => [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, b.y - b.h / 2, b.y + b.h / 2]);
        const t = terrain({ holes, size: g.size || 400, seg: Math.round(q.terrain * (g.detail || 1)), h: g.h || (() => 0), kind: g.kind, mask: g.mask, cx: g.cx, cz: g.cz, over: g.over, skirt: g.skirt ?? 4 }); scene.add(t); waits.push(t.userData.ready); this.ground = t; }
    }
    if (W.water) { this.water = water(env, W.water); this.water.position.x = W.water.x || 0; this.water.position.z = W.water.z || 0; scene.add(this.water); }
    // light bounced off this ground, and the weather on it
    const G = W.ground, groundAt = G ? (G.flat ? () => G.y || 0 : (x, z) => sim.h(x, z)) : null;
    const c0 = sim.cam.at || (sim.cam.e ? [sim.cam.e.x, sim.cam.e.y, sim.cam.e.z] : [0, 0, 0]);
    let tint = G ? GROUND_TINT[G.flat || G.kind || 'grass'] || GROUND_TINT.stone : W.water ? [.05, .1, .14] : null;
    if (W.set === 'temple') tint = [.36, .28, .2];
    else if (G?.mat?.color !== undefined && tint) { const k = new THREE.Color(G.mat.color); tint = [tint[0] * k.r * 1.6, tint[1] * k.g * 1.6, tint[2] * k.b * 1.6]; }
    this.floorY = groundAt ? (W.set === 'temple' ? 0 : groundAt(c0[0], c0[2])) : 0;
    env.bounce(tint, this.floorY, env.E.inside ? .6 : 1);
    if (W.weather === 'rain') L.uWet.value = .8;
    if (G && !G.flat && /desert|dry/.test(G.kind)) L.uDust.value.w *= .2;
    const post = this.R.post; post.floor = this.floorY; post.noise = tex('noise', { srgb: false }); post.lamps = []; post.spot = null;

    const patches = layout(sim.blocks, { ground: groundAt });
    const D = plan(sim, { patches, density: q.clutter ?? 1 });
    const made = masonry(scene, sim.blocks, blockMat, { patches }).concat(D.trim.length ? masonry(scene, D.trim, blockMat, { ground: groundAt }) : []);
    for (const m of made) waits.push(m.material.userData.ready);
    const carved = made.some(m => m.material.userData.cut);
    const dm = decalMesh(D.decals, G && !G.flat ? groundAt : null); if (dm) { scene.add(dm); waits.push(tex('decals', { srgb: false, repeat: false }).userData.ready); }
    this.cover = D.cover ? new Cover(scene, D, LOOK.clutterReachM * (q.fancy ? 1 : .7)) : null;
    this.coverBox = null;
    const A = arena(sim.cam);
    if (this.cover && A && sim.cam.mode === 'frame' && !sim.cam.k) { const m = A.w * .25; this.coverBox = A.side ? [A.x0 - m, A.x1 + m, A.z0 - 30 * this.cover.plan.scale * .5, A.z1 + 20] : [A.x0 - m, A.x1 + m, A.z0 - m, A.z1 + m]; }
    this.floorAt = groundAt || sim.blocks.length ? floorFinder(sim.blocks, groundAt) : null;
    // with real shadows the soft patch only seats things; without, it stands in for them
    this.contacts = this.floorAt ? new Contacts(scene, 400, q.shadow ? (q.ao ? .55 : .8) : 1.3) : null;

    const props = sim.props.filter((p, i) => !p.lod || (i * .618) % 1 < q.density).concat(D.props);
    if (this.contacts) {
      for (const p of props) { if (this.contacts.n > 150) break; if (p.lod || p.noShadow) continue; this.seat(p, .8); }
      this.contacts.keep();
    }
    const st1 = scatter(scene, props.filter(p => !p.noShadow)), st2 = scatter(scene, props.filter(p => p.noShadow), false); this.statics = { dispose() { st1.dispose(); st2.dispose(); }, cull(c) { st1.cull(c); st2.cull(c); } }; this.culler ||= new Culler(); this.culler.min = q.fancy ? .0015 : q.lean ? .005 : .003;
    this.herd = new Herd(scene); this.glowHerd = new Herd(scene, false); this.herd.cull = this.glowHerd.cull = this.culler;
    this.fx = new FX(scene, q); this.fx.amb = clamp(env.E.I / 3, .15, 1.1);
    this.people = new Map(); this.solid = null;
    this.scene = scene; this.env = env; this.sim = sim; this.camInit = false; this.focused = false; this.trauma = 0; this.fovKick = 0; this.acc = 0;
    this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.override = null;
    this.set = null;
    const cam = this.R.camera; cam.near = W.near || .1; cam.far = W.far || 3000; cam.updateProjectionMatrix();
    if (W.set && SETS[W.set]) { this.set = await SETS[W.set](this, sim); if (this.set?.ready) waits.push(this.set.ready); }
    // fixed lamps
    this.lamps = [];
    this.lampSrc = W.lamps || []; this.lampT = 0;
    for (const l of (W.lamps || []).slice(0, Math.max(q.lights, W.minLamps || 0))) { const L = new THREE.PointLight(l.c || 0xffa860, l.I || 20, l.d || 20, 1.5); L.position.set(l.x, l.y, l.z); scene.add(L); this.lamps.push({ L, ...l }); }
    this.carry = null; if (W.carry) { this.carry = new THREE.PointLight(W.carry.c || 0xffc890, W.carry.I || 15, W.carry.d || 15, 1.4); scene.add(this.carry); }
    if (W.head) { const s = new THREE.SpotLight(W.head.c || 0xfff0d8, W.head.I || 400, W.head.d || 120, W.head.a || .5, .6, 1.2); scene.add(s, s.target); this.head = s; }
    this.R.post.fx.hurt = 0; this.R.post.fx.flash = 0;
    Object.assign(this.R.canvas.dataset, { tier: this.R.tier, lit: this.scene.environment ? 'hdri' : '', relief: carved ? 'cut' : q.pom ? 'pom' : '', clutter: D.props.length + (D.cover ? 1 : 0), decals: D.decals.length, theme: D.theme || '', fx: '' }); this.shown = '';
    await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 6000))]);
    return token === this.token;
  }

  dispose() {
    this.token = null;
    if (!this.scene) return;
    this.set?.dispose?.();
    this.statics.dispose(); this.herd.dispose(); this.glowHerd.dispose(); this.cover?.dispose(); this.contacts?.dispose(); this.cover = this.contacts = null;
    for (const p of this.people.values()) p.dispose();
    this.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) { o.geometry.dispose(); if (o.material.dispose && !o.material.userData.keep) o.material.dispose(); } });
    this.env.sun.shadow.map?.dispose();
    this.scene = this.sim = this.water = this.ground = this.head = this.carry = this.set = null;
    this.R.post.lamps = []; this.R.post.spot = null; this.R.post.light = null;
  }

  /** Handle one simulation event. */
  event(e) {
    const f = this.fx, s = e.s || 1; if (!f) return;
    switch (e.k) {
      case 'boom': f.explode(e.x, e.y, e.z, s, e.ground !== false); this.trauma = Math.min(1, this.trauma + .25 * Math.min(s, 2)); if (e.ground !== false && e.mark !== false) f.mark(e.x, this.sim.h(e.x, e.z), e.z, 5 * s); break;
      case 'spark': f.sparks(e.x, e.y, e.z, e.n || 10, (e.v || 7) * s, e.c ? C(e.c, 5) : undefined, s); break;
      case 'burst': f.burst(e.x, e.y, e.z, C(e.c || '#ffd070', 4), e.n || 14, (e.v || 5) * s, .25 * s); break;
      case 'ring': f.ring(e.x, e.y, e.z, C(e.c || '#ffd070', 3), 4 * s, e.life || .5); break;
      case 'dust': f.dust(e.x, e.y, e.z, e.n || 5, s, e.c); break;
      case 'splash': f.splash(e.x, e.y, e.z, s); break;
      case 'smoke': f.smoke(e.x, e.y, e.z, s); break;
      case 'beam': f.beam(e.a, e.b, e.w || .06, C(e.c || '#ffe0a0', 4), e.life || .1); break;
      case 'flash': f.light(e.x, e.y, e.z, e.c || 0xffc080, (e.I || 80), e.life || .12, e.d || 20); f.burst(e.x, e.y, e.z, C(e.c || '#ffc080', 5), 3, 2, .3 * s); break;
      case 'mark': f.mark(e.x, e.y, e.z, s, e.c || 0x000000, e.ry); break;
      case 'shake': this.trauma = Math.min(1, this.trauma + e.v); break;
      case 'hurt': this.R.post.fx.hurt = Math.min(.8, .35 + e.v) * this.opts.flash; break;
      case 'kick': this.fovKick = e.v ?? 1; break;
      case 'win': this.R.post.fx.flash = .25 * this.opts.flash; this.R.post.fx.flashC = [1, .8, .5]; break;
      case 'white': if (this.time - (this.flashAt ?? -9) < T.flashGapSec) break; this.flashAt = this.time; this.R.post.fx.flash = (e.v || .3) * this.opts.flash; this.R.post.fx.flashC = e.c || [1, 1, 1]; break;
    }
  }

  /** Lay a contact shadow under a person or model. */
  seat(e, k = 1) {
    const s = e.s || 1; let rx, rz, ox = 0, oz = 0, y0 = e.y || 0;
    if (e.p) { rx = rz = .5 * s; }
    else {
      const m = models.get(e.m); if (!m || !m.solid || NO_SEAT.has(e.m)) return;
      const sx = s * (e.sx ?? 1), sz = s * (e.sz ?? 1), tree = m.leaf && m.size.y > 3;
      rx = (tree ? .9 : m.size.x * .62) * sx; rz = (tree ? .9 : m.size.z * .62) * sz;
      if (Math.max(rx, rz) < .08 || Math.max(rx, rz) > 40 || m.size.y * s * (e.sy ?? 1) < .12) return;
      if (!tree) { const c = Math.cos(e.ry || 0), n = Math.sin(e.ry || 0), cx = (m.lo.x + m.hi.x) / 2 * sx, cz = (m.lo.z + m.hi.z) / 2 * sz; ox = cx * c + cz * n; oz = -cx * n + cz * c; }
      y0 += Math.max(m.lo.y, -.5) * s * (e.sy ?? 1);
    }
    const x = e.x + ox, z = e.z + oz, f = this.floorAt(x, y0, z);
    if (f === -Infinity || (this.water && f < this.water.position.y - .3)) return;
    this.contacts.add(x, f, z, rx, rz, e.ry || 0, y0 - f, k);
  }

  draw(e, dt, i) {
    if (e.hide) return;
    if (this.contacts && (e.p || e.m) && !e.noShadow && !e._seated && Math.abs(e.rx || 0) < .6 && Math.abs(e.x - this.camPos.x) + Math.abs(e.z - this.camPos.z) < 160) this.seat(e);
    if (e.m === 'robed' && this.hasPeople) { // the nearest of a crowd become real people
      const near = this.camPos.distanceToSquared(_v.set(e.x, e.y, e.z)) < (e._near ? 900 : 600) && this.crowdN < this.crowdMax;
      e._near = near;
      if (near) { this.crowdN++; const f = e._f ||= { p: FOLK[i % FOLK.length], lo: true, tint: e.tint, idle: i % 2 ? 'idle2' : 'idle3' }; f.x = e.x; f.y = e.y; f.z = e.z; f.ry = e.ry; f.s = e.s; f.speed = e.speed; f.over = e.over; f._seated = true; return this.draw(f, dt, i); }
    }
    if (e.p && this.hasPeople) {
      let P = this.people.get(e);
      if (!P || P.look !== e.p) { P?.dispose(); P = new Person(e.p, { tint: e.tint, lo: !!e.lo || (this.R.q.people < 12 && e !== this.sim.me) }); P.look = e.p; this.scene.add(P.root); this.people.set(e, P); }
      P.seen = this.frame;
      // distant extras animate at a lower rate
      const far = this.camPos.distanceToSquared(_v.set(e.x, e.y, e.z)) > 3600;
      P.acc = (P.acc || 0) + dt;
      if (!far || !P.init || (this.frame + i) % 3 === 0) { P.update(P.acc, e); P.acc = 0; }
      if (typeof e.hold === 'string' && models.has(e.hold)) {
        P.joint(e.holdAt || 'handR', _v);
        const o = e._h ||= {}; o.x = _v.x; o.y = _v.y + (e.holdY || 0); o.z = _v.z; o.ry = e.ry; o.rx = e.holdRx || 0; o.s = e.holdS || 1; o.tint = e.holdTint;
        this.herd.put(e.hold, o);
      }
    }
    if (e.m) {
      if (e.gait) e.ph = (e.ph || 0) + dt * (e.speed ?? 0) * e.gait;
      if (e.spin) e.ph = (e.ph || 0) + dt * e.spin;
      if ((e.gait && e.amp === undefined) || e.autoAmp) { e.autoAmp = true; e.amp = clamp((e.speed || 0) / 1.5, 0, 1); }
      (e.noShadow ? this.glowHerd : this.herd).put(e.m, e);
    }
    if (e.halo) { const g = e.halo; this.fx.glow(e.x, e.y + (g.y || 0), e.z, (g.s || 1) * (1 + (e.pulse || 0) * .25), C(g.c || '#ffc060', (g.k || 2) * (1 + (e.pulse || 0) * 1.2)), g.a ?? 1, g.shape || 0); }
    if (e.emit) this.emit(e, dt);
    if (e.parts) for (const p of e.parts) {
      const c = Math.cos(e.ry), s = Math.sin(e.ry), k = e.s || 1, o = p._o ||= {};
      Object.assign(o, p); o._o = undefined; o.x = e.x + (p.x * c + p.z * s) * k; o.z = e.z + (-p.x * s + p.z * c) * k; o.y = e.y + (p.y || 0) * k; o.ry = e.ry + (p.ry || 0); o.s = (p.s || 1) * k; o.flash = e.flash;
      if (p.p) { if (this.hasPeople) this.draw(p._e ? Object.assign(p._e, o) : (p._e = { ...o }), dt, i); } else this.herd.put(p.m, o);
    }
  }
  emit(e, dt) {
    const m = e.emit, f = this.fx; e._acc = (e._acc || 0) + dt * (m.rate || 20) * (1 + (e.pulse || 0)) * Math.max(.35, this.R.q.density);
    const y = e.y + (m.y || 0), s = m.s || 1; let x = e.x, z = e.z;
    if (m.back) { x -= Math.sin(e.ry) * m.back; z -= Math.cos(e.ry) * m.back; }
    let n = 0;
    while (e._acc >= 1 && n++ < 6) {
      e._acc -= 1;
      if (m.k === 'fire') f.fire(x, y, z, s);
      else if (m.k === 'smoke') f.smoke(x, y, z, s, m.dark);
      else if (m.k === 'trail') f.trail(x, y, z, s);
      else if (m.k === 'dust') f.dust(x, y, z, 1, s);
      else if (m.k === 'burn') { f.fire(x, y, z, s); if (m.wisp) { if (Math.random() < m.wisp) f.smoke(x, y + s, z, s * .6, .4, 3, .16); } else if (Math.random() < .3) f.smoke(x, y + s, z, s); }
      else if (m.k === 'magic') f.add.emit({ x: x + (Math.random() - .5) * s, y: y + Math.random() * s, z: z + (Math.random() - .5) * s, vx: (Math.random() - .5) * .6, vy: .8 + Math.random(), vz: (Math.random() - .5) * .6, life: 1.2, s: .12 * (m.ps || 1), s2: 0, c: C(m.c || '#ffd070', 4) });
      else if (m.k === 'holy') {
        const a = Math.random() * 6.28, u = Math.random(), r = (.8 + .3 * Math.random()) * s * (1 - u * u * .5), R1 = () => Math.random() - .5;
        f.add.emit({ x: x + Math.cos(a) * r, y: y + u * s * 1.3 + .35 * s, z: z + Math.sin(a) * r, vx: -Math.cos(a) * .3, vy: 1.2 + Math.random() * 1.6, vz: -Math.sin(a) * .3, life: .5 + Math.random() * .5, s: (.55 + Math.random() * .4) * s, s2: .25 * s, st: 1.9, rot: R1() * .4, c: C(m.c || ['#ff6a18', '#ff8a20', '#ff4a10'][Math.random() * 3 | 0], 1.9), c2: [.7, .08, .01], k: 7 + Math.random() * .9, a: .8, fin: .2 });
        if (Math.random() < .3) f.add.emit({ x: x + R1() * s, y: y + s, z: z + R1() * s, vx: R1() * 1.5, vy: 2 + Math.random() * 2.5, vz: R1() * 1.5, life: 1.6, s: .09, s2: 0, c: [8, 3, .6] });
      }
      else if (m.k === 'jet') f.add.emit({ x, y, z, vx: (m.vx || 0) + (Math.random() - .5), vy: (m.vy || 0) + (Math.random() - .5), vz: (m.vz || 0) + (Math.random() - .5), life: .25, s, s2: s * .2, c: m.c ? C(m.c, 4) : [4, 1.8, .5], k: 1 });
      else if (m.k === 'spray') f.alpha.emit({ x, y, z, vx: (m.vx || 0) + (Math.random() - .5) * 1.5, vy: (m.vy ?? 5) + Math.random() * 2, vz: (m.vz || 0) + (Math.random() - .5) * 1.5, g: 12, life: 1, s: .25 * s, s2: .7 * s, c: [.75 * f.amb, .85 * f.amb, .95 * f.amb], a: .55, k: 1 + (Math.random() * 4 | 0) });
      else if (m.k === 'wake') f.alpha.emit({ x: x + (Math.random() - .5) * s, y, z: z + (Math.random() - .5) * s, vx: 0, vy: .1, vz: 0, life: 3, s: s * .5, s2: s * 1.5, c: [.8 * f.amb, .85 * f.amb, .9 * f.amb], a: .3, k: 2 });
    }
    if (e._acc > 6) e._acc = 0;
  }

  camera(dt) {
    const c = this.override || this.sim.cam, cam = this.R.camera, k = c.k || T.camFollowPerSec;
    // a side or bottom panel pushes the picture into the free part of the screen
    const [ix, iy] = this.override ? [0, 0] : this.inset || [0, 0], key = ix + ',' + iy + ',' + cam.aspect;
    if (key !== this.insetKey) { this.insetKey = key; if (ix || iy) cam.setViewOffset(1000, 1000, ix * 500, iy * 500, 1000, 1000); else cam.clearViewOffset(); }
    let fov = c.fov || T.fovDeg; const asp = cam.aspect * (1 - ix) / (1 - iy);
    if (c.mode === 'frame') {
      // fit a w x d rectangle seen from the +z side
      const t = Math.tan(THREE.MathUtils.degToRad(fov / 2)), tilt = c.tilt ?? .95;
      const dist = Math.max(c.w / 2 / (t * asp), (c.d / 2 * Math.sin(tilt) + (c.h || 0)) / t) * (c.pad || 1.05) / (1 - iy);
      const yaw = c.yaw || 0; _w.set(...c.at);
      _v.set(Math.sin(yaw) * Math.cos(tilt) * dist, Math.sin(tilt) * dist, Math.cos(yaw) * Math.cos(tilt) * dist).add(_w);
    } else if (c.mode === 'fixed') { _v.set(...c.pos); _w.set(...c.at); if (asp < 1.3 && !c.keep) fov = Math.min(100, Math.max(fov, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.3 / asp) * 180 / Math.PI)); if (iy) fov = Math.min(110, 2 * Math.atan(Math.tan(fov * Math.PI / 360) / (1 - iy * .8)) * 180 / Math.PI); }
    else if (c.mode === 'follow') {
      const e = c.e, yaw = c.yaw ?? e.ry, d = (c.dist || T.camDistM) * (asp < 1 ? 1.25 : 1), p = c.pitch ?? .25;
      _w.set(e.x + Math.sin(yaw) * (c.ahead || 0), e.y + (c.h ?? T.camHeightM), e.z + Math.cos(yaw) * (c.ahead || 0));
      _v.set(e.x - Math.sin(yaw) * Math.cos(p) * d + (c.side || 0) * Math.cos(yaw), e.y + (c.h ?? T.camHeightM) + Math.sin(p) * d, e.z - Math.cos(yaw) * Math.cos(p) * d - (c.side || 0) * Math.sin(yaw));
      const fl = this.sim.h(_v.x, _v.z) + .5; if (_v.y < fl) _v.y = fl;
      if (c.clamp) c.clamp(_v);
    } else if (c.mode === 'fps') {
      const e = c.e, p = e.pitch || 0; _v.set(e.x, e.y + (c.h ?? 1.65), e.z);
      _w.set(_v.x + Math.sin(e.ry) * Math.cos(p), _v.y + Math.sin(p), _v.z + Math.cos(e.ry) * Math.cos(p));
      if (asp < 1) fov = Math.min(95, fov * 1.25);
    }
    if (!this.camInit || c.snap || c.mode === 'fps' || c.cut !== this.cut) { this.camPos.copy(_v); this.camAt.copy(_w); this.camInit = true; this.cut = c.cut; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(_v, a); this.camAt.lerp(_w, c.mode === 'follow' ? 1 - Math.exp(-k * 2.5 * dt) : a); }
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camAt);
    if (c.roll) cam.rotateZ(c.roll * (this.override ? 1 : this.opts.motion));
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    const sh = this.trauma ** 2 * this.opts.shake, t = this.time * 30, sc = c.mode === 'fps' ? .15 : clamp(this.camPos.distanceTo(this.camAt) / 10, .3, 4);
    if (sh > .001) { cam.position.x += Math.sin(t * 1.1) * sh * T.shakeMaxM * sc; cam.position.y += Math.sin(t * 1.7 + 1) * sh * T.shakeMaxM * sc; cam.rotateZ(Math.sin(t * .9) * sh * T.shakeMaxRad); }
    this.fovKick = damp(this.fovKick, 0, 4, dt);
    fov += ((c.kick || 0) + this.fovKick) * T.fovKickDeg * this.opts.motion;
    if (Math.abs(cam.fov - fov) > .01) { cam.fov = this.camInit && dt ? damp(cam.fov, fov, 10, dt) : fov; if (Math.abs(cam.fov - fov) > 30 || !dt) cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  render(dt, peers = []) {
    if (!this.scene) return;
    const s = this.sim; this.time += dt; this.frame = (this.frame || 0) + 1;
    this.camera(dt);
    const focus = s.world.focus ? _f.set(...s.world.focus) : s.cam.mode === 'fps' ? _f.copy(this.camPos).addScaledVector(this.R.camera.getWorldDirection(_w), 12) : _f.copy(this.camAt);
    this.culler.set(this.R.camera, focus, this.R.q.shadow ? (s.world.shadow || 30) * Math.min(4, 1.5 / Math.max(.3, this.env.dir.y)) : 0); this.statics.cull(this.culler);
    this.herd.begin(); this.glowHerd.begin(); this.contacts?.begin();
    let i = 0; this.crowdN = 0; this.crowdMax = Math.max(0, this.R.q.people - 8);
    for (const e of s.ents) this.draw(e, dt, i++);
    for (const e of s.emitters || []) this.draw(e, dt, i++);
    for (const e of peers) { if (e.p && !this.hasPeople) { if (!this.askedPeople) { this.askedPeople = true; loadPeople().then(() => { this.hasPeople = true; }); } continue; } this.draw(e, dt, i++); }
    this.set?.update?.(dt, this);
    let nb = 0;
    for (const l of s.lines) {
      if (l.solid) {
        const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], dz = l.b[2] - l.a[2], L = Math.hypot(dx, dy, dz); if (L < 1e-4) continue;
        const o = (this.rods ||= [])[nb] ||= { q: new THREE.Quaternion() }; nb++;
        o.x = l.a[0]; o.y = l.a[1]; o.z = l.a[2]; o.sx = o.sz = l.w * 2; o.sy = L; o.tint = l.c; o.q.setFromUnitVectors(UP, _v.set(dx / L, dy / L, dz / L));
        this.herd.put('beam', o);
      } else this.fx.beams.add(l.a[0], l.a[1], l.a[2], l.b[0], l.b[1], l.b[2], l.w, C(l.c, 3));
    }
    this.herd.end(); this.glowHerd.end(); this.contacts?.end();
    if (this.cover) { const c = this.cover, ahead = Math.min(c.reach * .4, 14); this.R.camera.getWorldDirection(_w); const l = Math.hypot(_w.x, _w.z) || 1; const far = this.camPos.distanceTo(this.camAt) > c.reach; c.update(far ? this.camAt.x : this.camPos.x + _w.x / l * ahead, far ? this.camAt.z : this.camPos.z + _w.z / l * ahead, this.coverBox, this.culler, this.R.camera); }
    for (const [e, P] of this.people) if (P.seen !== this.frame) { P.dispose(); this.people.delete(e); }
    // weather
    const wx = s.world.weather;
    if (wx) {
      this.acc += dt * (wx === 'snow' ? 160 : wx === 'rain' ? 300 : 30) * this.R.q.density;
      const c = this.camAt.distanceTo(this.camPos) > 60 ? this.camPos : _w.copy(this.camPos).lerp(this.camAt, .6);
      while (this.acc > 1) {
        this.acc--; const x = c.x + (Math.random() - .5) * 50, z = c.z + (Math.random() - .5) * 50, y = c.y + 8 + Math.random() * 8;
        if (wx === 'snow') this.fx.alpha.emit({ x, y, z, vx: 1 + Math.random(), vy: -2.5 - Math.random(), vz: .3, life: 7, s: .12, c: [1.2, 1.2, 1.3].map(v => v * Math.max(.5, this.fx.amb)), a: .9, k: 6 });
        else if (wx === 'rain') this.fx.alpha.emit({ x, y: y + 5, z, vx: 1, vy: -28, vz: 0, life: .9, s: .03, st: 25, rot: 0, c: [.6, .7, .8], a: .4, k: 6 });
        else if (wx === 'motes') this.fx.add.emit({ x: c.x + (Math.random() - .5) * 20, y: c.y + (Math.random() - .3) * 8, z: c.z + (Math.random() - .5) * 20, vx: .1, vy: .05, vz: .05, life: 6, s: .04, c: [3, 2.2, 1.2], fin: .3 });
        else if (wx === 'embers') this.fx.add.emit({ x, y: c.y - 2, z, vx: .5, vy: 1.5, vz: .2, life: 5, s: .08, c: [5, 1.8, .4], fin: .2 });
      }
    }
    if (this.lampSrc.length > this.lamps.length && (this.lampT -= dt) <= 0) { // keep the nearest lamps lit
      this.lampT = .4; const c = s.cam.mode === 'fps' || !this.camAt ? this.camPos : this.camAt, d2 = l => (l.x - c.x) ** 2 + (l.z - c.z) ** 2;
      const near = this.lampSrc.slice().sort((a, b) => d2(a) - d2(b));
      this.lamps.forEach((l, i) => { const n = near[i]; Object.assign(l, { flicker: true, I: 20, d: 20, c: 0xffa860 }, n); l.L.position.set(n.x, n.y, n.z); l.L.color.set(l.c); l.L.distance = l.d; l.L.intensity = l.I; });
    }
    for (const l of this.lamps) if (l.flicker !== false) l.L.intensity = (l.I || 20) * (.88 + .12 * Math.sin(this.time * 11 + l.x) * Math.sin(this.time * 7.3 + l.z));
    if (this.head && s.me) { const e = s.me, H = s.world.head; this.head.position.set(e.x, e.y + (H.y || 1.2), e.z); this.head.target.position.set(e.x + Math.sin(e.ry) * 20, e.y + (H.ty || 0), e.z + Math.cos(e.ry) * 20); }
    if (this.carry && s.me) this.carry.position.set(s.me.x, s.me.y + 3, s.me.z + (s.cam.mode === 'fps' ? 0 : 1));
    if (this.water) this.water.position.y = s.world.water.y || 0;
    if (this.water && s.world.water.follow !== false) { this.water.position.x = Math.round(this.camPos.x / 50) * 50; this.water.position.z = Math.round(this.camPos.z / 50) * 50; }
    this.env.follow(focus);
    this.lensAndAir(dt);
    const F = this.R.post.fx; F.hurt = damp(F.hurt, 0, 3, dt); F.flash = damp(F.flash, 0, 5, dt);
    this.fx.update(dt, this.R.camera);
    this.R.render(this.scene, this.time);
    const on = Object.keys(this.R.post.on).join(' '); if (on !== this.shown) this.R.canvas.dataset.fx = this.shown = on;
  }

  /** Tell the lens where to focus and the air which lamps light it. */
  lensAndAir(dt) {
    const P = this.R.post, s = this.sim, c = this.override || s.cam, F = P.focus;
    let d = this.camPos.distanceTo(this.camAt);
    if (c.mode === 'fps') d = 14;
    else if (c.mode === 'follow' && c.e) d = Math.hypot(c.e.x - this.camPos.x, c.e.y + 1 - this.camPos.y, c.e.z - this.camPos.z);
    if (c.focus) d = c.focus;
    const l = lens(c.mode, { dist: d, extent: c.mode === 'frame' ? Math.max(c.d || 0, (c.h || 0) * .5) : 0, dof: c.dof });
    const jump = !this.focused || !dt || Math.abs(d - F.dist) > F.dist;
    F.dist = jump ? d : damp(F.dist, d, LOOK.focusPerSec, dt); this.focused = true;
    F.k = l.k * (c.mode === 'frame' && s.ctl?.pointer ? .6 : 1); F.band = l.band; F.near = l.near;
    P.userDof = this.opts.dof ?? 1;
    const out = P.lamps; out.length = 0;
    for (const f of this.fx.lights) if (f.l.intensity > 1) out.push(f.l);
    // steady floodlights over a board or a pitch hang far overhead and leave the air clear
    for (const q of this.lamps) if (q.flicker !== false && (q.air ?? true)) out.push(q.L);
    P.spot = this.head && s.me ? this.head : null;
    if (s.world.ground?.h) { P.floor = damp(P.floor, s.h(this.camAt.x, this.camAt.z), jump ? 1e3 : 2, dt || 1); L.uBounce2.value.w = P.floor; }
  }

  /** Screen point (-1..1) to the ground or a vertical plane. */
  pick(nx, ny, out) {
    if (!this.sim) return false;
    _ray.setFromCamera({ x: nx, y: ny }, this.R.camera);
    const P = this.sim.pickPlane;
    if (P?.axis === 'z') _pl.set(_v.set(0, 0, 1), -(P.at || 0)); else _pl.set(_v.set(0, 1, 0), -(P?.at || 0));
    if (!_ray.ray.intersectPlane(_pl, _w)) return false;
    if (!P && this.sim.world.ground?.h) for (let i = 0; i < 4; i++) { _pl.constant = -this.sim.h(_w.x, _w.z); if (!_ray.ray.intersectPlane(_pl, _w)) break; }
    out.gx = _w.x; out.gy = _w.y; out.gz = _w.z; return true;
  }
  project(x, y, z, out = {}) {
    _v.set(x, y, z).applyMatrix4(this.R.camera.matrixWorldInverse); out.front = _v.z < 0; _v.applyMatrix4(this.R.camera.projectionMatrix); out.x = (_v.x * .5 + .5); out.y = (-_v.y * .5 + .5); out.on = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1; return out;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const FOLK = ['pilgrim', 'woman', 'pilgrim2', 'woman2', 'peasant', 'peasant2', 'elder'];
const NO_SEAT = new Set(['ring', 'gloworb', 'disc', 'hex', 'beam', 'panel', 'torch', 'blades', 'straw', 'stones', 'twigs', 'coins', 'shards', 'finial', 'pyramid', 'door', 'veil', 'chain', 'marker', 'fence', 'cable']);
export { models, boxGeo };
