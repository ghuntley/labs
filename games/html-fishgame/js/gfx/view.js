// Owns the renderer and turns simulation state and events into pictures.
import * as THREE from 'three';
import { G, initTextures, surface, worldMat, useLite } from './mat.js';
import { Sky, MOODS } from './sky.js';
import { Post } from './post.js';
import { terrain, ocean, seabedMap } from './sea.js';
import { buildWorld } from './world.js';
import { FX, Ribbons, SPR } from './fx.js';
import { Life, oddityGeo, chestGeo, pickupGeos } from './life.js';
import { FishView } from './fishanim.js';
import { Person } from './people.js';
import { ViewModel, bobberGeo } from './viewmodel.js';
import { Kit } from './kit.js';
import * as P from './props.js';
import * as I from '../island.js';
import { T } from '../tuning.js';
import { SPECIES, ZONES, GUNS, CHAMPS, RARITY } from '../content.js';
import { MOVES, isFoe } from '../foes.js';
import { clamp, lerp, damp, sat, sstep, smooth, DEG, spring } from '../util.js';

export const QUALITY = {
  min: { q: 0.4, scale: 0.4, shadow: 0, post: false, detail: 0.5, tex: 128 },
  low: { q: 0.55, scale: 0.75, shadow: 0, post: false, detail: 0.7, tex: 256 },
  medium: { q: 0.8, scale: 1, shadow: 1024, post: true, samples: 0, levels: 4, detail: 0.85, tex: 256 },
  high: { q: 1, scale: 1, shadow: 2048, post: true, samples: 4, levels: 5, detail: 1, tex: 256 },
};

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);

export class View {
  constructor(canvas, quality, tex) {
    this.canvas = canvas; this.qname = quality; const Q = (this.Q = QUALITY[quality] || QUALITY.high);
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: !Q.post && quality !== 'min', powerPreference: 'high-performance', stencil: false }));
    r.autoClear = false; r.shadowMap.enabled = Q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    if (!Q.post) useLite(); r.toneMapping = Q.post ? THREE.NoToneMapping : THREE.CustomToneMapping; r.toneMappingExposure = 1;
    initTextures(tex.all, tex.N, tex.noise, 256, Math.min(4, r.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(T.fovDeg, 1.6, 0.08, 2400); this.cam.rotation.order = 'YXZ';
    this.sky = new Sky(r); this.scene.add(this.sky.mesh, this.sky.sun, this.sky.sun.target, this.sky.hemi);
    const sun = this.sky.sun;
    if (Q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); this.shadowR = 34; Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 220 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.camera.updateProjectionMatrix(); }
    this.post = Q.post ? new Post(r, { samples: Q.samples, levels: Q.levels }) : null;
    this.ground = terrain(Q.q); this.scene.add(this.ground);
    this.sea = ocean(this.sky, seabedMap(Q.q < 0.7 ? 128 : 256), Q.q); this.scene.add(this.sea.mesh);
    this.world = buildWorld(this.scene, Q.q);
    this.life = new Life(this.scene, this.world, Q.q);
    this.fx = new FX(this.scene, Q.q); this.lines = new Ribbons(this.scene);
    this.vm = new ViewModel(this.fx.tex);
    // a couple of pooled point lights for fire, lamps and muzzle flash
    this.plights = [];
    if (Q.q > 0.7) for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffa050, 0, 14, 1.6); this.scene.add(l); this.plights.push(l); }

    this.opts = { shake: 1, flash: 1, motion: 1, fov: T.fovDeg };
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.fishes = new Map(); this.people = new Map(); this.pool = {};
    this.geos = pickupGeos(); this.odd = {};
    this.pickMat = surface({ char: true, rim: 0.6 });
    this.coinMesh = new THREE.InstancedMesh(this.geos.coin, this.pickMat, 160); this.coinMesh.frustumCulled = false; this.coinMesh.count = 0; this.scene.add(this.coinMesh);
    this.shellMesh = new THREE.InstancedMesh(this.geos.shell, worldMat(), 60); this.shellMesh.frustumCulled = false; this.shellMesh.count = 0; this.scene.add(this.shellMesh); this.shells = [];
    this.shotGeo = new THREE.SphereGeometry(0.22, 10, 8); this.shotMeshes = [];
    this.waveGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); this.waveGeo.translate(0, 0.5, 0); this.waveMeshes = [];

    // the player's bobber and the shadow under it
    this.bobber = new THREE.Mesh(bobberGeo(0), this.pickMat); this.bobTier = 0; this.bobber.castShadow = true; this.scene.add(this.bobber);
    this.shadow = this.life.makeShadow(); this.scene.add(this.shadow);

    // keeper
    this.keeper = new Person('mae', { detail: Q.detail }); const [kx, kz] = I.shopPt(0, 0.35);
    this.keeper.root.position.set(kx, I.height(kx, kz) + 0.2, kz); this.keeper.root.rotation.y = I.SHOP.rot; this.keeper.root.scale.setScalar(1.08); this.scene.add(this.keeper.root);

    // stashes, bottles, trophies
    const cg = chestGeo(0.9, '#7a4a2a');
    this.caches = I.PROPS.caches.map(c => { const m = new THREE.Mesh(cg, this.pickMat); m.position.set(c.x, I.ground(c.x, c.z) - 0.05, c.z); m.rotation.y = c.i * 1.3; m.castShadow = true; this.scene.add(m); return m; });
    this.bottles = I.PROPS.targets.map((t, i) => { const k = new Kit(); P.bottle(k, 0, -0.19, 0, ['#3a9a5a', '#c8782a', '#3a7ac8'][i % 3]); const m = new THREE.Mesh(k.geometry(), worldMat()); m.position.set(t.x, t.y, t.z); m.castShadow = true; this.scene.add(m); return m; });
    this.trophies = []; this.trophyMask = -1;

    this.M4 = new THREE.Matrix4(); this.Qt = new THREE.Quaternion(); this.Eu = new THREE.Euler(); this.Sv = new THREE.Vector3();
    this.light = new THREE.Color();
    this.moodK = 0; this.stormK = 0; this.scaleK = 1;
    this.resetFx();
    this.setMood(0, 0, true);
  }

  resetFx() {
    this.trauma = 0; this.hurtK = 0; this.kickP = { x: 0, v: 0 }; this.kickY = { x: 0, v: 0 }; this.dip = { x: 0, v: 0 }; this.roll = 0; this.fovK = 0; this.bobT = 0; this.flashA = 0; this.flashC = [1, 1, 1];
    this.mflash = 0; this.time = this.time || 0; this.lookDX = this.lookDY = 0; this.shells = []; this.fx?.clear(); this.sea?.clear(); this.lightning = 0; this.eyeY = null; this.zoom = 0; this.lastFlash = -1;
    this.emitAcc = 0; this.slowFx = 0;
  }
  clear() {
    for (const f of this.fishes.values()) this.dropFish(f); this.fishes.clear();
    for (const p of this.people.values()) this.dropPerson(p); this.people.clear();
    this.life.reset(); this.shotN = 0; this.eN = 0; this.boltT = 2; this.bolt = null; this.downK = 0; this.dashF = 0; this.bobA = 0; this.fzK = 0; this.rt = 0; this.rollV = 0; this.bobDip = 0; this.splT = 0; this.greeted = false;
    this.sea.U.uShowBands.value = 0;
    this.resetFx();
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    const s = Math.min(dpr, this.qname === 'high' ? 2 : 1.5) * this.Q.scale * this.scaleK;
    // cap total pixels so 4k screens stay smooth
    const cap = Math.sqrt(3.7e6 / (w * h)), k = Math.min(s, Math.max(cap, 0.5));
    const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    this.r.setSize(W, H, false); this.post?.size(W, H);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.pw = W; this.ph = H;
  }

  // ------------------------------------------------------------ mood
  // day: 0 noon .. 1 golden .. 2 dusk ; storm 0..1
  setMood(dayK, stormK, snap) {
    const key = Math.round(dayK * 20) + ':' + Math.round(stormK * 10);
    if (key === this.moodKey && !snap) return; this.moodKey = key;
    const names = ['day', 'golden', 'dusk'], i = Math.min(1, Math.floor(dayK)), f = dayK - i;
    const envKey = stormK > 0.5 ? 'storm' : names[Math.round(dayK)];
    // reflections are baked from the nearest preset so slow blends stay cheap
    if (envKey !== this.sky.envKey) { this.sky.set(envKey); this.sky.bakeEnv(this.scene, envKey); }
    let m = this.sky.set(names[i], names[i + 1], f);
    if (stormK > 0.01) { MOODS._mix = m; m = this.sky.set('_mix', 'storm', stormK); }
    this.m = m;
    this.scene.environmentIntensity = m.env; this.vm.scene.environment = this.scene.environment; this.vm.scene.environmentIntensity = m.env * 1.3;
    if (this.post) this.post.U.uExp.value = m.exp; else this.r.toneMappingExposure = m.exp;
    this.light.copy(m.hor).lerp(WHITE, 0.5).multiplyScalar(0.55 + 0.45 * clamp(m.sunI / 3.6, 0, 1));
    this.sea.U.uChop.value = 1 + stormK * 1.6; G.uWind.value = 1 + stormK * 1.5;
  }

  // ------------------------------------------------------------ helpers
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  screenFlash(c, a) { if (this.time - this.lastFlash < 1 / T.maxFlashesPerS) return; this.lastFlash = this.time; this.flashC = c; this.flashA = a * this.opts.flash; }
  project(x, y, z, out = {}) { _v.set(x, y, z).project(this.cam); out.x = (_v.x * 0.5 + 0.5) * this.w; out.y = (-_v.y * 0.5 + 0.5) * this.h; out.vis = _v.z < 1 && _v.z > -1; out.behind = _v.z > 1; return out; }
  nearK(x, z, r = 30) { return sat(1 - Math.hypot(x - this.cam.position.x, z - this.cam.position.z) / r); }

  fishFor(f) {
    let v = this.fishes.get(f.id);
    if (v) return v;
    if (f.odd) {
      const geo = this.odd[f.odd] || (this.odd[f.odd] = oddityGeo(f.odd)); const m = new THREE.Mesh(geo, this.pickMat); m.castShadow = true; m.scale.setScalar(1.5); this.dyn.add(m);
      v = { odd: true, root: m };
    } else {
      const list = this.pool[f.sp] || (this.pool[f.sp] = []);
      const fv = list.pop() || new FishView(f.sp, { detail: this.Q.detail, shadow: this.Q.shadow > 0 });
      fv.wasUp = false; fv.lieYaw = undefined; fv.U.uDissolve.value = 0; fv.U.uGold.value = f.c?.golden ? 0.85 : 0; fv.fl = 0; fv.mv = 0; fv.sq.x = fv.sq.v = fv.flinch.x = fv.flinch.v = 0; fv.seed = (f.id * 7.13) % 10 || 1;
      const sp = SPECIES[f.sp]; fv.setScale(sp.len * (f.scale || 1), f.size / (sp.len * (f.scale || 1)));
      this.dyn.add(fv.root); v = { fv, root: fv.root, sp: f.sp };
    }
    this.fishes.set(f.id, v); return v;
  }
  warm(i) { const list = this.pool[i] || (this.pool[i] = []); if (!list.length) list.push(new FishView(i, { detail: this.Q.detail, shadow: this.Q.shadow > 0 })); }
  dropFish(v) { v.root.removeFromParent(); if (v.fv) { const l = this.pool[v.sp]; if (l.length < 4) l.push(v.fv); else v.fv.dispose(); } }
  personFor(a) {
    let v = this.people.get(a.id);
    if (!v) { const p = new Person(a.look || 0, { detail: Math.min(0.8, this.Q.detail) }); this.dyn.add(p.root); const b = new THREE.Mesh(bobberGeo((a.look || 0) % 5), this.pickMat); b.scale.setScalar(1.6); this.dyn.add(b); v = { p, b }; this.people.set(a.id, v); }
    return v;
  }
  dropPerson(v) { v.p.dispose(); v.b.removeFromParent(); }

  syncTrophies(mask) {
    if (mask === this.trophyMask) return; this.trophyMask = mask;
    for (const t of this.trophies) t.dispose(); this.trophies = [];
    CHAMPS.forEach((c, i) => {
      if (!((mask >> i) & 1)) return;
      const fv = new FishView(c.i, { detail: 0.7, shadow: false }); fv.swim(1, 0.25, 3, 0.25); fv.hideLimbs(0); if (fv.b.brow) fv.b.brow.scale.setScalar(1); if (fv.b.jaw) fv.b.jaw.rotation.x = 0.5;
      _v.set(-2 + i, 1.95, 0.3).applyMatrix4(this.world.trophy); fv.root.position.copy(_v); fv.root.rotation.set(0, I.TROPHY.rot + Math.PI / 2, 0); fv.inner.rotation.set(-0.5, 0, 0); fv.inner.scale.setScalar(0.95);
      this.scene.add(fv.root); this.trophies.push(fv);
    });
  }

  // ------------------------------------------------------------ events
  event(e, g) {
    const fx = this.fx, p = g.p, f = e.f, sp = f && f.sp >= 0 ? SPECIES[f.sp] : null;
    const fv = f && this.fishes.get(f.id)?.fv;
    switch (e.type) {
      case 'cast': this.vm.castFlick(); break;
      case 'plop': fx.splash(e.x, e.z, 0.6); this.sea.ripple(e.x, e.z, 1); break;
      case 'nibble': this.sea.ripple(e.x, e.z, 0.5); this.bobDip = 0.5; break;
      case 'bite': fx.splash(e.x, e.z, 0.9); this.sea.ripple(e.x, e.z, 1.6); this.shake(0.15); break;
      case 'hook': this.vm.hookJolt(); fx.splash(e.x, e.z, 1.3); this.sea.ripple(e.x, e.z, 2); this.shake(e.perfect ? 0.3 : 0.18); if (e.perfect) fx.glitter(e.x, 0.6, e.z, '#ffe14a', 16, 1.5); break;
      case 'surge': fx.splash(g.line.x, g.line.z, 1.1); this.shake(0.15); break;
      case 'snap': this.shake(0.35); this.vm.yank(); fx.splash(e.x, e.z, 1); break;
      case 'yank': this.vm.yank(); fx.splash(e.x, e.z, e.big ? 3.5 : 1.6); this.sea.ripple(e.x, e.z, 3); this.shake(e.big ? 0.5 : 0.2); break;
      case 'allyYank': if (this.nearK(e.x, e.z, 60) > 0) { fx.splash(e.x, e.z, 1.2); this.sea.ripple(e.x, e.z, 1.5); } break;
      case 'thud': { fv?.land(1); const s = clamp((f.size || 1) * 0.7, 0.6, 4); if (this.nearK(e.x, e.z, 50) > 0) { fx.dust(e.x, f.gy, e.z, s, '#e6d2a8', 8); fx.goo(e.x, f.gy + 0.3, e.z, '#bfeaff', 8, 4); } if (f.owner === g.me) this.shake(e.big ? 0.6 : 0.12); break; }
      case 'bounce': if (f.big || this.nearK(e.x, e.z, 25) > 0) fx.dust(e.x, f.y, e.z, f.big ? 2 : 0.6); break;
      case 'caught': {
        const c = e.odd ? '#ffe9a0' : e.golden ? '#ffd700' : RARITY[e.sp.rar].color;
        if (!e.killed) { fx.glitter(f.x, f.y + 0.6, f.z, c, 10 + (e.sp?.rar || 0) * 8, 1); fx.ring(f.x, f.y, f.z, 1.6, c, 0.6, 1.5); }
        if (e.golden || e.first) fx.glitter(f.x, f.y + 1, f.z, '#fff2a0', 14, 1.3);
        break;
      }
      case 'twitch': fx.dust(e.x, f.gy, e.z, 0.8, '#e6d2a8', 5); break;
      case 'rise': {
        const s = clamp(f.size * 0.6, 0.7, 4);
        fx.puff(e.x, f.y + f.h * 0.3, e.z, '#ffffff', s * 0.6, 6); fx.goo(e.x, f.y + f.h * 0.5, e.z, sp.look.side, 14, 6 * Math.sqrt(s), null, Math.sqrt(s) * 1.3);
        fx.ring(e.x, f.gy, e.z, 2 * s, '#ff5a3a', 0.5, 2);
        if (f.owner === g.me) { this.shake(e.big ? 0.7 : 0.3); this.fovK = Math.max(this.fovK, e.big ? 1 : 0.5); }
        if (e.big) { fx.dust(e.x, f.gy, e.z, 4, '#e6d2a8', 20); this.screenFlash([1, 0.5, 0.3], 0.18); }
        break;
      }
      case 'swap': this.vm.onSwap(); break;
      case 'shot': this.onShot(e, g); break;
      case 'allyShot': {
        const v = this.people.get(e.a.id); if (!v) break; v.p.kick = 1; const t = v.p.tip;
        if (this.nearK(t.x, t.z, 70) <= 0) break;
        fx.tracer(t.x, t.y, t.z, e.x, e.y, e.z, '#ffe0a0', 0.05, 3); fx.emit(true, { x: t.x, y: t.y, z: t.z, life: 0.05, s0: 0.6, s1: 0.4, c: '#ffb050', k: 4 * Math.max(0.3, this.opts.flash), spr: SPR.flash });
        break;
      }
      case 'hit': {
        const heavy = GUNS[p.gun].rps < 10;
        fv?.hit(heavy ? 1 : 0.35);
        if (heavy || fx.R() < 0.5) {
          const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1;
          if (e.armor) fx.sparks(e.x, e.y, e.z, heavy ? 8 : 4, '#cfe8ff', 8, [-dx / l, 0.3, -dz / l]);
          else { fx.goo(e.x, e.y, e.z, sp.look.side, heavy ? 7 : 3, 5, [(-dx / l) * 0.6, 0.4, (-dz / l) * 0.6], f.big ? 1.8 : 1.1); }
          fx.emit(true, { x: e.x, y: e.y, z: e.z, life: 0.07, s0: e.crit ? 0.7 : 0.4, s1: 0.1, c: e.crit ? '#ffcf3a' : '#ffffff', k: 1.6, spr: SPR.star });
        }
        break;
      }
      case 'kill': {
        const s = clamp(f.size * 0.7, 0.8, 5);
        fx.goo(e.x, e.y, e.z, sp.look.side, 22, 8 * Math.sqrt(s), null, 1.5 * Math.sqrt(s)); fx.goo(e.x, e.y, e.z, sp.look.back, 10, 6, null, 1.6);
        fx.puff(e.x, e.y, e.z, '#ffffff', s, 10); fx.glitter(e.x, e.y, e.z, '#ffd24a', 10, s);
        fx.emit(true, { x: e.x, y: e.y, z: e.z, life: 0.25, s0: 1.5 * s, s1: 4 * s, c: '#fff0c0', k: 2.5 * Math.max(0.25, this.opts.flash), spr: SPR.star, fo: 0 });
        fx.ring(e.x, f.gy, e.z, 2.5 * s, '#ffd24a', 0.45, 2);
        if (e.mine) this.shake(e.big ? 0.9 : 0.25);
        if (e.big) { fx.confetti(e.x, e.y + 1, e.z, 120); fx.boom(e.x, e.y, e.z, 4, '#ffcf5a'); this.screenFlash([1, 0.9, 0.7], 0.3); }
        break;
      }
      case 'bottle': fx.sparks(e.x, e.y, e.z, 6, '#ffffff', 5); for (let i = 0; i < 12; i++) fx.emit(false, { x: e.x, y: e.y, z: e.z, vx: fx.R.range(-3, 3), vy: fx.R.range(1, 5), vz: fx.R.range(-3, 3), life: 0.8, s0: 0.07, c: '#7ad8a0', spr: SPR.shard, grav: 14, vr: 10 }); break;
      case 'wind': if (f.owner === g.me || f.raid) { if (e.move === 'zap' || e.move === 'burst') fx.glow(e.x, f.y + f.h * 0.6, e.z, f.size, sp.look.glow || '#ff6a3a', 0.3, 1.5); } break;
      case 'act': if (MOVES[e.move].shape === 'arc' || MOVES[e.move].shape === 'lane') fx.dust(e.x, f.gy, e.z, clamp(f.size * 0.5, 0.6, 3)); if (e.move === 'summon') fx.ring(e.x, f.gy, e.z, 5, sp.look.glow || '#c080ff', 0.8, 3); break;
      case 'blast': {
        const y = Math.max(0, I.ground(e.x, e.z)), c = sp?.look.glow || '#ff7a3a';
        if (e.move === 'zap') { fx.ring(e.x, y, e.z, e.r, c, 0.4, 4); fx.glow(e.x, y + 1, e.z, e.r * 1.6, c, 0.25, 2 * Math.max(0.3, this.opts.flash)); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; fx.emit(true, { x: e.x + Math.cos(a) * e.r * 0.5, y: y + 0.8, z: e.z + Math.sin(a) * e.r * 0.5, life: 0.25, s0: 2.2, s1: 2.6, c, k: 4, spr: SPR.bolt, delay: (i % 3) * 0.04 }); } fx.sparks(e.x, y + 1, e.z, 20, c, 12); }
        else if (e.move === 'quake' || e.move === 'leap') { fx.dust(e.x, y, e.z, e.r * 0.5, '#e0c8a0', 18); fx.ring(e.x, y, e.z, e.r, '#ffcf90', 0.4, 2); }
        this.shake(0.5 * this.nearK(e.x, e.z, 25));
        break;
      }
      case 'splashHit': { const y = Math.max(0, I.ground(e.x, e.z)), c = sp?.look.glow || '#6ac8ff'; fx.splash(e.x, e.z, 1.6, y); fx.ring(e.x, y, e.z, e.r, c, 0.4, 3); fx.emit(true, { x: e.x, y: y + 4, z: e.z, life: 0.2, s0: 1.2, s1: 0.4, c, k: 3, spr: SPR.spark, ax: [0, 9, 0] }); break; }
      case 'pop': fx.boom(e.x, f.y + 0.8, e.z, e.r, '#ffb03a'); fx.goo(e.x, f.y + 0.8, e.z, sp.look.side, 24, 10, null, 1.8); this.shake(0.6 * this.nearK(e.x, e.z, 20)); break;
      case 'bonk': fx.glitter(e.x, f.y + f.h, e.z, '#ffffff', 8, 0.8); fx.dust(e.x, f.gy, e.z, 1.2); break;
      case 'spit': fx.glow(e.x, e.y, e.z, 1.2, sp.look.glow || '#ff5a3c', 0.15, 3); break;
      case 'splat': fx.sparks(e.x, e.y, e.z, 6, e.color, 5); fx.glow(e.x, e.y, e.z, 1.4, e.color, 0.15, 2); break;
      case 'escape': fx.splash(e.x, e.z, 1.5); break;
      case 'hurt': this.hurtK = Math.min(1, 0.5 + e.dmg / 40); this.shake(0.55); this.kickP.v += 2.5; this.rollV = fx.R.sign() * 0.06; break;
      case 'down': this.shake(0.8); this.hurtK = 1; break;
      case 'respawn': this.eyeY = null; this.downK = 0; this.screenFlash([1, 1, 1], 0.5); break;
      case 'heal': case 'revived': for (let i = 0; i < 14; i++) { const a = i * 0.45; fx.emit(true, { x: p.x + Math.cos(a) * 0.9, y: p.y + 0.3 + (i % 4) * 0.3, z: p.z + Math.sin(a) * 0.9, vy: 1.8, life: 0.8, s0: 0.25, s1: 0, c: '#6aff8a', k: 2.5, spr: SPR.star }); } break;
      case 'dash': fx.dust(e.x, p.y, e.z, 0.8, I.surface(e.x, e.z) === 'water' ? '#ffffff' : '#e6d2a8', 6); break;
      case 'land': this.dip.v -= Math.min(2.5, e.v * 0.25); this.vm.jumpY.v -= 0.4; if (e.surf === 'water') fx.splash(p.x, p.z, 0.6); break;
      case 'step': if (e.surf === 'water') { this.sea.ripple(p.x, p.z, 0.6); } break;
      case 'perfectDodge': this.slowFx = 1; break;
      case 'frenzy': fx.ring(p.x, p.y, p.z, 6, '#ffa020', 0.6, 4); this.fovK = 1; this.shake(0.3); break;
      case 'cache': fx.glitter(e.c.x, I.ground(e.c.x, e.c.z) + 0.6, e.c.z, '#ffd24a', 30, 1.4); fx.confetti(e.c.x, I.ground(e.c.x, e.c.z) + 0.5, e.c.z, 30); break;
      case 'buy': this.keeper.gesture(e.gun !== undefined || e.id === 'lure' ? 'cheer' : 'give', 1.3); this.keeper.talk = 1.2; break;
      case 'refuse': if (e.why === 'poor' || e.why === 'locked') { this.keeper.gesture('no', 1); this.keeper.talk = 1; } break;
      case 'bossDown': for (let i = 0; i < 6; i++) fx.confetti(p.x + Math.sin(p.yaw + i - 2.5) * 6, p.y + 4, p.z + Math.cos(p.yaw + i - 2.5) * 6, 60); break;
      case 'raidStart': fx.splash(f.x, f.z, 4); this.shake(0.5 * this.nearK(f.x, f.z, 50)); break;
      case 'raidWon': fx.confetti(f.x, f.y + 3, f.z, 140); fx.boom(f.x, f.y + 2, f.z, 5, '#ffcf3a'); fx.glitter(f.x, f.y + 2, f.z, '#ffd700', 50, 3); this.shake(0.7); break;
      case 'emote': this.people.get(e.a.id)?.p.gesture(e.k ? 'cheer' : 'wave', 1.8); break;
    }
  }

  onShot(e, g) {
    const fx = this.fx, p = g.p, G0 = GUNS[p.gun];
    this.vm.fire(p.gun);
    const k = G0.kick * (1 - p.aiming * 0.4);
    this.kickP.v += 1.5 * k; this.kickP.x = Math.min(0.08, this.kickP.x + 0.006 * k); this.kickY.v += (fx.R() - 0.5) * 1.2 * k;
    this.shake(0.05 + k * 0.07); this.mflash = 1;
    const m = this.muzzle(g, _v2);
    const fast = G0.rps > 15; this.shotN = (this.shotN || 0) + 1;
    if (!fast || this.shotN % 2 === 0) fx.tracer(m.x, m.y, m.z, e.x, e.y, e.z, p.frenzyT > 0 ? '#ff8a2a' : '#ffd890', fast ? 0.06 : 0.045, 4);
    if (!fast || this.shotN % 4 === 0) fx.emit(false, { x: m.x, y: m.y, z: m.z, vx: fx.R.range(-0.2, 0.2), vy: 0.5, vz: fx.R.range(-0.2, 0.2), life: 0.6, s0: 0.08, s1: 0.4, c: '#dddddd', a: 0.18, spr: SPR.smoke, drag: 1, fo: 0.1 });
    if (this.third) fx.emit(true, { x: m.x, y: m.y, z: m.z, life: 0.05, s0: 0.8, s1: 0.5, c: '#ffb050', k: 5, spr: SPR.flash });
    // brass
    if (this.Q.q > 0.5 && (!fast || this.shotN % 3 === 0)) {
      const ej = this.third ? _v.copy(m) : this.vm.ejectWorld(this.cam, _v), rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
      if (this.shells.length > 50) this.shells.shift();
      this.shells.push({ x: ej.x, y: ej.y, z: ej.z, vx: rx * 2.2 + p.vx + fx.R.range(-0.3, 0.3), vy: 2 + fx.R(), vz: rz * 2.2 + p.vz, t: 0, r: fx.R() * 6 });
    }
    if (e.hit === 'ground') { if (!fast || this.shotN % 2) { fx.dust(e.x, e.y, e.z, 0.45, I.surface(e.x, e.z) === 'grass' ? '#8a7a5a' : '#e0c8a0', 3); fx.sparks(e.x, e.y, e.z, 3, '#ffd8a0', 5); } }
    else if (e.hit === 'water') { if (!fast || this.shotN % 3 === 0) { for (let i = 0; i < 6; i++) fx.emit(false, { x: e.x, y: 0.05, z: e.z, vx: fx.R.range(-0.8, 0.8), vy: fx.R.range(3, 6), vz: fx.R.range(-0.8, 0.8), life: 0.7, s0: 0.12, s1: 0.05, c: '#eaf8ff', spr: SPR.drop, grav: 14, str: 0.03 }); fx.emit(false, { x: e.x, y: 0.05, z: e.z, life: 0.7, s0: 0.2, s1: 1.6, a: 0.6, spr: SPR.ring, flat: true, fo: 0 }); } }
  }
  muzzle(g, out) {
    if (this.third) { const v = this.people.get('self'); if (v) return out.copy(v.p.tip); }
    return this.vm.muzzleWorld(this.cam, out);
  }

  // ------------------------------------------------------------ frame
  // o: { cam: {eye, at, fov} override, third, hideVm, lower, dtReal, menu }
  frame(g, dt, o = {}) {
    const rdt = o.rdt ?? dt; this.time += dt; G.uTime.value = this.time;
    const p = g?.p;
    // mood follows progress; storms roll in for the big fights
    let dayT = o.day ?? (g ? [0.15, 0.45, 0.8, 1.15, 1.6][g.tier] : 0.6), stormT = o.storm ?? 0;
    if (g && o.storm === undefined) { const b = g.fish.find(f => f.boss && f.st !== 'dead' && (f.owner === g.me || isFoe(f))); const lure = g.line.st === 'reel' && g.line.c.lure === 6; if (b || lure) stormT = 1; else if (g.raid) stormT = 0.35; }
    if (o.snapMood) { this.moodK = dayT; this.stormK = stormT; } else { this.moodK += clamp(dayT - this.moodK, -rdt * 0.15, rdt * 0.15); this.stormK += clamp(stormT - this.stormK, -rdt * 0.3, rdt * 0.4); }
    this.setMood(clamp(this.moodK, 0, 2), this.stormK);

    this.third = !!o.third; this.clean = !!o.clean;
    this.updateCamera(g, rdt, o);

    // viewmodel before effects so tracers start at the muzzle
    if (g) {
      const L = this.sky.lightDir; _v.copy(L).transformDirection(this.cam.matrixWorldInverse);
      this.vm.sun.position.copy(_v).multiplyScalar(5); this.vm.sun.position.y = Math.abs(this.vm.sun.position.y) + 1.5; this.vm.sun.position.x -= 1.5;
      this.vm.sun.color.copy(this.sky.sun.color); this.vm.sun.intensity = this.sky.sun.intensity * 0.75; this.vm.hemi.color.copy(this.sky.hemi.color); this.vm.hemi.groundColor.copy(this.sky.hemi.groundColor); this.vm.hemi.intensity = 0.9;
      this.vm.update(g, rdt, { dx: this.lookDX, dy: this.lookDY, aspect: this.cam.aspect, hide: this.third || o.hideVm, motion: this.opts.motion, flash: this.opts.flash, lower: o.lower || 0, strafe: g.inp?.mx || 0 });
      this.lookDX = this.lookDY = 0;
    } else this.vm.root.visible = false;

    this.lines.begin(this.cam, this.h); this.fx.decals.begin();
    if (g) { this.syncTrophies(g.save.k); this.drawGame(g, dt, o); }
    else { this.bobber.visible = this.shadow.visible = false; this.coinMesh.count = 0; }

    // keeper
    const kd = p ? Math.hypot(p.x - this.keeper.root.position.x, p.z - this.keeper.root.position.z) : 99;
    if (g && kd < 9 && !this.greeted) { this.greeted = true; this.keeper.gesture('wave', 1.6); this.keeper.talk = 1; }
    if (kd > 16) this.greeted = false;
    if (g && kd < 25 && !this.keeper.gest && g.fish.some(f => isFoe(f) && Math.hypot(f.x - I.SHOP.x, f.z - I.SHOP.z) < 14)) this.keeper.gesture('duck', 1.5);
    if (this.nearK(I.SHOP.x, I.SHOP.z, 80) > 0) this.keeper.updateKeeper(dt, o.cam || !p ? this.cam.position : _v2.set(p.x, p.y + 1.6, p.z), kd < 6 || o.shop);

    this.lines.end(); this.fx.decals.end();
    this.ambient(g, dt);
    this.life.update(dt, this.cam, p, this.fx, this.sea, this.m.glow);
    this.fx.update(dt, this.light);
    this.sea.update(this.cam, this.m);
    this.placeSun(o.focus);
    this.render(g, rdt, o);
  }

  updateCamera(g, dt, o) {
    const cam = this.cam, O = this.opts;
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    spring(this.kickP, 0, 220, 20, dt); spring(this.kickY, 0, 220, 20, dt); spring(this.dip, 0, 160, 16, dt);
    this.fovK = Math.max(0, this.fovK - dt * 2.5); this.hurtK = Math.max(0, this.hurtK - dt * 1.8); this.flashA = Math.max(0, this.flashA - dt * 2.5); this.mflash = Math.max(0, this.mflash - dt * 18); this.slowFx = Math.max(0, this.slowFx - dt * 1.5);
    this.rollV = (this.rollV || 0) * Math.exp(-8 * dt);
    const sh = this.trauma * this.trauma * O.shake, t = this.time * 30 + (this.rt = (this.rt || 0) + dt) * 10;
    const n1 = Math.sin(t * 1.1) * 0.6 + Math.sin(t * 2.3 + 1) * 0.4, n2 = Math.sin(t * 1.3 + 4) * 0.6 + Math.sin(t * 2.9) * 0.4, n3 = Math.sin(t * 0.9 + 9);
    if (o.cam) {
      cam.position.set(...o.cam.eye); cam.up.set(0, 1, 0); cam.lookAt(_v.set(...o.cam.at));
      const k = (o.cam.shake ?? 0.5) * sh; cam.rotateX(n1 * k * 0.03); cam.rotateY(n2 * k * 0.03); cam.rotateZ((o.cam.roll || 0) + n3 * k * 0.03);
      cam.fov = o.cam.fov || 55; cam.near = o.cam.near || 0.1;
    } else if (g) {
      const p = g.p, sp = Math.hypot(p.vx, p.vz), I3 = o.at || p;
      if (this.eyeY === null || Math.abs(this.eyeY - I3.y) > 3) this.eyeY = I3.y;
      this.eyeY = p.ground && dt > 0 ? lerp(this.eyeY, I3.y, damp(22, dt)) : dt > 0 ? I3.y : this.eyeY;
      this.bobT += dt * sp * 1.55 * (p.ground ? 1 : 0);
      this.bobA = lerp(this.bobA || 0, p.ground ? sat(sp / 6) : 0, damp(8, dt));
      const bob = Math.sin(this.bobT * 2) * T.bobM * this.bobA * O.motion * (1 - p.aiming * 0.7);
      this.downK = lerp(this.downK || 0, p.down ? 1 : 0, damp(p.down ? 5 : 12, dt));
      const L = g.line, lean = L.st === 'reel' ? L.lean : 0;
      this.roll = lerp(this.roll, (-(g.inp?.mx || 0) * 0.012 - lean * 0.03) * O.motion, damp(8, dt));
      cam.position.set(I3.x + n1 * sh * T.shakeM, this.eyeY + T.eyeM - this.downK * 1.15 + bob + this.dip.x * 0.5 * O.motion + n2 * sh * T.shakeM, I3.z);
      const km = 0.35 + 0.65 * O.shake;
      cam.rotation.set(p.pitch + this.kickP.x * km * 0.6 + n2 * sh * T.shakeDeg * DEG + this.downK * 0.25, p.yaw + Math.PI + this.kickY.x * km * 0.5 + n1 * sh * T.shakeDeg * DEG, this.roll + this.rollV * O.shake + n3 * sh * T.shakeDeg * DEG * 1.5 + this.downK * 0.5, 'YXZ');
      // portrait screens get a taller view so the sides aren't cramped
      const asp = cam.aspect, base = asp < 1.2 ? Math.min(100, O.fov * lerp(1.3, 1.08, sat((asp - 0.45) / 0.75))) : O.fov;
      const zoomT = L.st === 'reel' || L.st === 'bite' || L.st === 'wait' ? sat((L.dist || 10) / 60) : 0; this.zoom = lerp(this.zoom, zoomT, damp(3, dt));
      this.dashF = lerp(this.dashF || 0, p.dashT > 0 ? 1 : 0, damp(p.dashT > 0 ? 20 : 6, dt));
      const ads = p.held === 'gun' ? smooth(p.aiming) : 0;
      cam.fov = base * lerp(1, GUNS[p.gun].spinS ? 0.92 : T.aimFovK, ads) * (1 - this.zoom * 0.22) + (this.dashF * T.dashFovDeg + this.fovK * 5 + (p.frenzyT > 0 ? 4 : 0)) * O.motion;
      cam.near = 0.08;
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }

  placeSun(focus) {
    const sun = this.sky.sun, c = this.cam;
    if (focus) _v.set(...focus); else { c.getWorldDirection(_v); _v.y = 0; _v.normalize().multiplyScalar(this.shadowR ? 14 : 0).add(c.position); }
    _v.y = 0;
    if (this.Q.shadow) { // snap to shadow texels to stop shimmering
      const L = this.sky.lightDir, tx = (this.shadowR * 2) / this.Q.shadow;
      const rt = _v2.set(0, 1, 0).cross(L).normalize(), up = new THREE.Vector3().crossVectors(L, rt);
      const a = Math.round(_v.dot(rt) / tx) * tx, b = Math.round(_v.dot(up) / tx) * tx, d = _v.dot(L);
      _v.copy(rt).multiplyScalar(a).addScaledVector(up, b).addScaledVector(L, d);
    }
    sun.target.position.copy(_v); sun.position.copy(_v).addScaledVector(this.sky.lightDir, 100); sun.target.updateMatrixWorld();
  }

  render(g, dt, o) {
    const r = this.r, p = g?.p;
    if (this.post) {
      const U = this.post.U, low = p && !o.cam ? sat(1 - p.hp / (g.st.maxHp * 0.35)) : 0;
      U.uHurt.value = o.cam && !o.hurtFx ? 0 : clamp(this.hurtK * 0.55 * (0.4 + 0.6 * this.opts.flash) + low * (0.3 + 0.1 * Math.sin(this.time * 5)), 0, 0.8);
      U.uFlash.value.set(this.flashC[0], this.flashC[1], this.flashC[2], this.flashA);
      U.uSpeed.value = (this.dashF || 0) * this.opts.motion * (o.cam ? 0 : 1) + (o.blur || 0);
      U.uDesat.value = (this.downK || 0) * 0.7 * (o.cam ? 0 : 1) + this.slowFx * 0.4;
      const fz = p && p.frenzyT > 0 ? 1 : 0; this.fzK = lerp(this.fzK || 0, fz, damp(5, dt)); U.uTintC.value.set(1, 0.6, 0.2, this.fzK * 0.6);
      U.uFade.value = o.fade || 0; U.uTime.value = this.time % 10;
      this.post.begin();
    } else { r.setRenderTarget(null); r.clear(); }
    r.render(this.scene, this.cam);
    if (this.vm.root.visible) { r.clearDepth(); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(this.vm.scene, this.vm.cam); r.shadowMap.autoUpdate = au; }
    if (this.post) this.post.end();
  }

  // ------------------------------------------------------------ world dressing per frame
  ambient(g, dt) {
    const fx = this.fx, c = this.cam.position, W = this.world;
    this.emitAcc += dt;
    const stepE = 1 / 30;
    let n = 0;
    while (this.emitAcc >= stepE && n++ < 4) {
      this.emitAcc -= stepE; this.eN = (this.eN || 0) + 1;
      for (const f of W.flames) { const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < 70 && (f.s > 0.5 || this.eN % 2 === 0)) { fx.flame(f.x, f.y, f.z, f.s * (f.s < 0.5 ? 1.5 : 1.2)); if (f.s > 0.5) fx.flame(f.x, f.y, f.z, f.s); } }
      if (this.eN % 9 === 0) for (const s of W.smoke) if (Math.hypot(s.x - c.x, s.z - c.z) < 120) fx.smoke(s.x, s.y, s.z, 1, '#cfcfcf', 0.22);
      if (g && g.hot && this.eN % 3 === 0) { const a = fx.R() * 6.28, d = fx.R() * g.hot.r; const x = g.hot.x + Math.cos(a) * d, z = g.hot.z + Math.sin(a) * d; fx.emit(true, { x, y: 0.2, z, vy: fx.R.range(0.8, 2), life: 1.4, s0: 0.5, s1: 0, c: '#ffd24a', k: 3, spr: SPR.star, vr: 2 }); if (this.eN % 12 === 0) fx.emit(false, { x, y: 0.05, z, life: 1.2, s0: 0.3, s1: 2, a: 0.5, spr: SPR.ring, flat: true, fo: 0 }); }
      if (g && this.eN % 10 === 0) for (const cc of I.PROPS.caches) if (!((g.save.s >> cc.i) & 1) && Math.hypot(cc.x - c.x, cc.z - c.z) < 30) fx.emit(true, { x: cc.x + fx.R.range(-0.4, 0.4), y: I.ground(cc.x, cc.z) + 0.5, z: cc.z + fx.R.range(-0.4, 0.4), vy: 0.6, life: 1.2, s0: 0.35, s1: 0, c: '#ffe080', k: 3, spr: SPR.star });
    }
    if (n >= 4) this.emitAcc = 0;
    // storm lightning
    if (this.stormK > 0.6) { this.boltT = (this.boltT ?? 2) - dt; if (this.boltT < 0) { this.boltT = fx.R.range(3, 7); this.lightning = 1; this.onThunder?.(); const a = fx.R() * 6.28; let x = Math.cos(a) * 160, y = 120, z = Math.sin(a) * 160; this.bolt = []; while (y > 0) { const nx = x + fx.R.range(-10, 10), ny = y - fx.R.range(10, 22), nz = z + fx.R.range(-10, 10); this.bolt.push([x, y, z, nx, ny, nz]); x = nx; y = ny; z = nz; } } }
    this.lightning = Math.max(0, this.lightning - dt * 3);
    const lk = this.lightning * this.opts.flash; this.sky.U.uFlashL.value = lk * (0.6 + 0.4 * Math.sin(this.lightning * 30)); this.sky.hemi.intensity = 0.55 * this.m.hemi + lk * 1.5;
    // lights
    if (this.plights.length) {
      const gl = this.m.glow, night = sstep(0.8, 2.2, gl);
      const L0 = this.plights[0]; L0.position.copy(W.fire); L0.color.set(0xff8a3a); L0.intensity = (6 + night * 22) * (0.85 + Math.sin(this.time * 13) * 0.08 + Math.sin(this.time * 7.7) * 0.07); L0.distance = 16;
      let best = W.lights[0], bd = 1e9; for (const l of W.lights) { const d = l.distanceToSquared(c); if (d < bd) { bd = d; best = l; } }
      const L1 = this.plights[1]; L1.position.copy(best); L1.color.set(0xffb060); L1.intensity = 2 + night * 16; L1.distance = 13;
      const L2 = this.plights[2];
      if (g && this.mflash > 0) { this.muzzle(g, L2.position); L2.color.set(0xffa850); L2.intensity = 14 * this.mflash * this.opts.flash; L2.distance = 12; } else L2.intensity = 0;
    }
  }

  // ------------------------------------------------------------ entities
  drawGame(g, dt, o) {
    const p = g.p, fx = this.fx, D = fx.decals, t = this.time;
    I.PROPS.caches.forEach((c, i) => (this.caches[i].visible = !((g.save.s >> i) & 1)));
    this.bottles.forEach((b, i) => (b.visible = !(g.targetsDown[i] > 0)));
    if (this.bolt && this.lightning > 0.3 && this.opts.flash > 0) { _c.setRGB(6, 6, 9); for (const s of this.bolt) this.lines.seg(...s, 1.2, _c, this.lightning * this.opts.flash); }

    // hot spot and band guides
    const U = this.sea.U; U.uHot.value.set(g.hot.x, g.hot.z, g.hot.r, o.noHot ? 0 : 1);
    const L = g.line; U.uShowBands.value = lerp(U.uShowBands.value, L.st === 'charge' ? 1 : 0, damp(6, dt));

    // ---- self avatar for outside cameras
    const seenP = new Set();
    const people = [...g.allies.values()];
    if (this.third && !o.hideSelf) {
      const s = this.self || (this.self = { id: 'self', look: 0 });
      const pose = p.down ? 'down' : p.held === 'gun' ? 'shoot' : { idle: Math.hypot(p.vx, p.vz) > 1 ? 'run' : 'idle', charge: 'cast', fly: 'cast', wait: 'fish', bite: 'fish', reel: 'reel', yank: 'yank' }[L.st];
      Object.assign(s, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, pose: o.selfPose || pose, gun: p.gun, firing: g.inp?.fire, look: g.look || 0 });
      people.push(s);
    }
    for (const a of people) {
      if (a.hidden) continue;
      seenP.add(a.id); const v = this.personFor(a);
      const far = this.nearK(a.x, a.z, 140) <= 0; v.p.root.visible = !far; if (far) { v.b.visible = false; continue; }
      v.p.updateAngler(a, dt);
      if (a.id === 'self' && L.st === 'charge') v.p.pt = Math.min(v.p.pt, 0.2);
      if (a.id === 'self' && L.st === 'fly') v.p.pt = Math.max(v.p.pt, 0.35);
      const on = a.lineOn && a.id !== 'self';
      v.b.visible = !!on;
      if (on) {
        let y = 0.05 + Math.sin(t * 3 + a.x) * 0.04, x = a.bx, z = a.bz;
        if (a.pose === 'cast') { const u = sat((v.p.pt - 0.35) / 0.7); x = lerp(v.p.tip.x, a.bx, u); z = lerp(v.p.tip.z, a.bz, u); y = lerp(v.p.tip.y, 0, u) + Math.sin(u * Math.PI) * 4; }
        if (a.pose === 'reel') { y -= 0.05; if (fx.R() < dt * 8) fx.splash(x, z, 0.35); }
        v.b.position.set(x, y, z); v.b.visible = a.pose !== 'reel';
        this.lines.line(v.p.tip, _v.set(x, y + 0.1, z), a.pose === 'reel' ? 0.1 : 0.8, 0.012, _c.setRGB(1, 1, 1), 0.7, 10);
      }
      if (a.down && a.revives !== false) D.draw(3, a.x, a.z, T.reviveRangeM, { c: '#5affa0', a: 0.8 });
    }
    for (const [id, v] of this.people) if (!seenP.has(id)) { this.dropPerson(v); this.people.delete(id); }

    // ---- the player's line
    this.drawLine(g, dt, o);

    // ---- fish
    const seen = new Set();
    const all = g.raid ? [...g.fish, g.raid] : g.fish;
    for (const f of all) {
      if (f.gone) continue;
      seen.add(f.id);
      const v = this.fishFor(f);
      if (v.odd) {
        const m = v.root; m.position.set(f.x, f.y, f.z); m.rotation.set(0, f.yaw, 0);
        let s = 1.6; if (f.st === 'fly') { m.rotation.x = f.t * 9; m.position.y += 0.3; } else if (f.st === 'settle') { const u = sstep(0.8, 1.6, f.t); m.position.y += u; m.rotation.y += u * 8; s *= 1 - u; }
        m.scale.setScalar(Math.max(0.01, s)); continue;
      }
      const far = Math.hypot(f.x - this.cam.position.x, f.z - this.cam.position.z) > 130; v.root.visible = !far; if (far) continue;
      v.fv.update(f, dt, { flash: this.opts.flash, small: f.big ? 0.9 : 0.85 });
      if (f.st === 'fly' && fx.R() < dt * 40) fx.emit(false, { x: f.x, y: f.y + 0.4, z: f.z, vx: fx.R.range(-1, 1), vy: fx.R.range(-1, 1), vz: fx.R.range(-1, 1), life: 0.6, s0: 0.1 * (f.big ? 3 : 1), s1: 0.03, c: '#dff4ff', spr: SPR.drop, grav: 9 });
      if (f.st === 'fly' && f.owner === g.me && f.t < f.dur * 0.6 && !f.minion) this.lines.line(this.tipPos(g), _v.set(f.x, f.y + 0.4, f.z), 0.2, 0.012, _c.setRGB(1, 1, 1), 0.8, 8);
      if ((f.c?.golden) && f.st !== 'dead' && fx.R() < dt * 10) fx.emit(true, { x: f.x + fx.R.range(-0.5, 0.5), y: f.y + fx.R.range(0.2, 1.2), z: f.z + fx.R.range(-0.5, 0.5), life: 0.6, s0: 0.3, s1: 0, c: '#ffd700', k: 3, spr: SPR.star });
      if (isFoe(f) || f.raid) this.telegraph(f, g, dt);
      if (f.st === 'stun' && fx.R() < dt * 12) { const a = t * 8; fx.emit(true, { x: f.x + Math.cos(a) * 0.4, y: f.y + f.h + 0.2, z: f.z + Math.sin(a) * 0.4, life: 0.3, s0: 0.35, s1: 0.1, c: '#ffe14a', k: 3, spr: SPR.star }); }
    }
    for (const [id, v] of this.fishes) if (!seen.has(id)) { this.dropFish(v); this.fishes.delete(id); }

    // ---- enemy shots
    g.shots.forEach((s, i) => {
      let m = this.shotMeshes[i]; if (!m) { m = this.shotMeshes[i] = new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })); this.scene.add(m); }
      m.visible = true; m.position.set(s.x, s.y, s.z); m.material.color.set(s.color).multiplyScalar(this.post ? 4 : 1.5); m.scale.setScalar(1 + Math.sin(t * 30 + i) * 0.15);
      if (dt > 0) { fx.emit(true, { x: s.x, y: s.y, z: s.z, life: 0.05, s0: 1.5, s1: 1.3, c: s.color, k: 2.2, spr: SPR.glow }); fx.emit(true, { x: s.x, y: s.y, z: s.z, life: 0.25, s0: 0.5, s1: 0, c: s.color, k: 2, spr: SPR.glow }); }
    });
    for (let i = g.shots.length; i < this.shotMeshes.length; i++) this.shotMeshes[i].visible = false;
    // ---- shockwaves
    g.waves.forEach((w, i) => {
      let m = this.waveMeshes[i];
      if (!m) { m = this.waveMeshes[i] = new THREE.Mesh(this.waveGeo, new THREE.ShaderMaterial({ uniforms: { uA: { value: 1 }, uT: G.uTime, uN: G.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uA, uT; uniform sampler2D uN; varying vec2 vU; void main(){ float n = texture2D(uN, vec2(vU.x * 6.0, vU.y * 0.3 - uT)).r; float a = (1.0 - vU.y) * (0.5 + n); gl_FragColor = vec4(vec3(1.0, 0.55, 0.25) * a * a * 2.5 * uA, 1.0); }' })); m.frustumCulled = false; m.renderOrder = 6; this.scene.add(m); }
      const y = Math.max(0, I.ground(w.x, w.z)); m.visible = true; m.position.set(w.x, y - 0.3, w.z); m.scale.set(w.r, 0.95, w.r); m.material.uniforms.uA.value = 1 - sstep(w.max * 0.7, w.max, w.r);
      if (dt > 0) for (let k = 0; k < 3 * this.Q.q + 1; k++) { const a = fx.R() * 6.28, x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r; fx.emit(false, { x, y: Math.max(0, I.ground(x, z)) + 0.2, z, vy: 1.5, life: 0.5, s0: 0.5, s1: 1.2, c: '#e6d2a8', a: 0.5, spr: SPR.smoke }); }
    });
    for (let i = g.waves.length; i < this.waveMeshes.length; i++) this.waveMeshes[i].visible = false;

    // ---- pickups
    let nc = 0; const live = new Set();
    this.pick ||= new Map();
    for (const d of g.drops) {
      if (d.kind === 'coin') { if (nc >= 160 || d.t < 0) continue; this.Eu.set(0.3, t * 9 + nc, 0); this.M4.compose(_v.set(d.x, d.y, d.z), this.Qt.setFromEuler(this.Eu), this.Sv.setScalar(d.fly ? Math.max(0.4, 1.1 - d.fly) : 1.1)); this.coinMesh.setMatrixAt(nc++, this.M4); continue; }
      live.add(d); let m = this.pick.get(d); if (!m) { m = new THREE.Mesh(this.geos[d.kind], this.pickMat); m.castShadow = true; this.dyn.add(m); this.pick.set(d, m); }
      m.position.set(d.x, d.y + 0.25 + Math.sin(t * 4) * 0.1, d.z); m.rotation.y = t * 2.5; m.scale.setScalar(d.kind === 'heal' ? 1.5 : 1.6);
      if (fx.R() < dt * 10) fx.emit(true, { x: d.x + fx.R.range(-0.4, 0.4), y: d.y + fx.R.range(0, 0.6), z: d.z + fx.R.range(-0.4, 0.4), vy: 1, life: 0.7, s0: 0.3, s1: 0, c: d.kind === 'heal' ? '#6aff8a' : '#ffd24a', k: 3, spr: SPR.star });
      if (d.kind === 'purse') { D.draw(3, d.x, d.z, 1.6, { c: '#ffd24a' }); this.lines.seg(d.x, d.y, d.z, d.x, d.y + 30, d.z, 0.25, _c.setRGB(3, 2.2, 0.6), 0.35, 3); }
    }
    for (const [d, m] of this.pick) if (!live.has(d)) { m.removeFromParent(); this.pick.delete(d); }
    this.coinMesh.count = nc; this.coinMesh.instanceMatrix.needsUpdate = true;
    // brass
    let ns = 0;
    for (const s of this.shells) { s.t += dt; s.vy -= 12 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const gy = (s.gy ??= I.ground(s.x, s.z)) + 0.01; if (s.y < gy) { s.y = gy; s.vy *= -0.35; s.vx *= 0.5; s.vz *= 0.5; } else s.r += dt * 20; this.Eu.set(s.r, s.r * 0.7, 0); this.M4.compose(_v.set(s.x, s.y, s.z), this.Qt.setFromEuler(this.Eu), this.Sv.setScalar(s.t < 0.05 ? 0.01 : 0.8)); this.shellMesh.setMatrixAt(ns++, this.M4); }
    if (this.shells.length && this.shells[0].t > 2.5) this.shells = this.shells.filter(s => s.t <= 2.5);
    this.shellMesh.count = ns; this.shellMesh.instanceMatrix.needsUpdate = true;
  }

  tipPos(g) {
    if (this.third) { const v = this.people.get('self'); if (v) return v.p.tip; return _v2.set(g.p.x, g.p.y + 2.5, g.p.z); }
    return this.vm.tipWorld(this.cam, this._tip || (this._tip = new THREE.Vector3()));
  }

  drawLine(g, dt, o) {
    const L = g.line, fx = this.fx, t = this.time, D = fx.decals, p = g.p;
    const tier = g.lv('cast'); if (tier !== this.bobTier) { this.bobTier = tier; this.bobber.geometry.dispose(); this.bobber.geometry = bobberGeo(tier); }
    this.bobber.visible = false; this.shadow.visible = false;
    if (p.held !== 'rod' || p.down) return;
    const tip = this.tipPos(g), end = this._end || (this._end = new THREE.Vector3());
    const bs = d => 1.3 + Math.min(2.2, d / 22);
    if (L.st === 'idle' || L.st === 'charge') {
      if (!o.hideVm || this.third) { // dangle
        const sw = Math.sin(t * 2.2) * 0.03, len = this.third ? 0.6 : 0.28;
        end.set(tip.x + sw + (L.st === 'charge' ? -Math.sin(p.yaw) * 0.1 : 0), tip.y - len, tip.z + Math.cos(t * 1.7) * 0.03);
        if (!(this.vm.raise < 1 && !this.third)) { this.lines.seg(tip.x, tip.y, tip.z, end.x, end.y, end.z, 0.004, _c.setRGB(1, 1, 1), 0.7, 1); this.bobber.visible = true; this.bobber.position.copy(end); this.bobber.scale.setScalar(this.third ? 1 : 0.32); this.bobber.rotation.set(sw * 3, 0, 0); }
      }
      if (L.st === 'charge' && L.pv && !o.clean) {
        const pv = L.pv, c = pv.ok ? (pv.hot ? '#ffd24a' : ZONES[pv.zone].color) : '#ff4040';
        const rr = 1.4 + pv.dist * 0.05;
        D.draw(0, pv.x, pv.z, rr, { c, a: 0.9, p: Math.max(0.15, L.charge), minY: 0.25 });
        _c.set(c).multiplyScalar(1.6);
        // a beacon over the landing spot reads even at a grazing angle
        const bh = 1.5 + pv.dist * 0.06; this.lines.seg(pv.x, 0.2, pv.z, pv.x, bh, pv.z, 0.12 + pv.dist * 0.006, _c, 0.75, 5);
        const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw), aw = bh * 0.3, bobY = bh + 0.3 + Math.sin(t * 8) * 0.15 * (1 + pv.dist * 0.05);
        this.lines.seg(pv.x - rx * aw, bobY + aw, pv.z - rz * aw, pv.x, bobY, pv.z, 0.1 + pv.dist * 0.005, _c, 1, 5); this.lines.seg(pv.x + rx * aw, bobY + aw, pv.z + rz * aw, pv.x, bobY, pv.z, 0.1 + pv.dist * 0.005, _c, 1, 5);
        const n = 22, h = 0.8 + pv.dist * 0.06, sx = p.x + Math.sin(p.yaw) * 1.5 + rx * 0.7, sz = p.z + Math.cos(p.yaw) * 1.5 + rz * 0.7, sy = p.y + 1.5;
        const A = q => [lerp(sx, pv.x, q), lerp(sy, 0.2, q) + Math.sin(q * Math.PI) * h, lerp(sz, pv.z, q)];
        for (let i = 1; i < n; i++) { const u = (i + ((t * 2) % 1)) / n; this.lines.seg(...A(u), ...A(Math.min(1, u + 0.55 / n)), 0.05 + pv.dist * 0.002, _c, 0.95, 4); }
      }
      return;
    }
    if (L.st === 'yank') return;
    const d = Math.hypot(L.x - p.x, L.z - p.z);
    this.bobDip = Math.max(0, (this.bobDip || 0) - dt * 3);
    let y = L.y, sag = 0.3 + d * 0.05, colr = _c.setRGB(1, 1, 1), wob = 0;
    if (L.st === 'fly') { sag = 0.4; if (tier >= 3 && dt > 0) fx.emit(true, { x: L.x, y: L.y, z: L.z, life: 0.4, s0: 0.5, s1: 0, c: tier === 3 ? '#ff8a3a' : '#7ae8ff', k: 3, spr: SPR.glow }); if (tier === 3 && dt > 0) fx.emit(false, { x: L.x, y: L.y, z: L.z, life: 0.8, s0: 0.2, s1: 0.8, a: 0.35, spr: SPR.smoke }); }
    else if (L.st === 'wait') {
      y = 0.04 + Math.sin(t * 2.6) * 0.04 - Math.sin(this.bobDip * 6) * 0.08 * (this.bobDip > 0 ? 1 : 0);
      // something circles closer as the bite approaches
      const u = sat(L.t / Math.max(0.1, L.biteAt)), a = t * 1.5 + u * 3, r = lerp(5, 0.8, u * u);
      this.shadow.visible = u > 0.25; this.shadow.position.set(L.x + Math.cos(a) * r, 0.04, L.z + Math.sin(a) * r); this.shadow.rotation.y = Math.atan2(-Math.sin(a) - Math.cos(a) * 0.5, Math.cos(a) - Math.sin(a) * 0.5); this.shadow.scale.setScalar(1.1 + L.zone * 0.35 + d * 0.012); this.shadow.material.uniforms.uA.value = 0.5 * sstep(0.25, 0.6, u);
      if (fx.R() < dt * 0.8) this.sea.ripple(L.x, L.z, 0.35);
    } else if (L.st === 'bite') {
      y = -0.12 + Math.sin(t * 40) * 0.06; sag = 0.15; colr = _c.setRGB(3, 2.4, 0.6);
      this.shadow.visible = true; this.shadow.position.set(L.x, 0.04, L.z); this.shadow.scale.setScalar(1.2 + L.zone * 0.35 + d * 0.012);
      if (!o.clean) D.draw(3, L.x, L.z, 1 + ((L.t * 3) % 1) * 1.5 + d * 0.03, { c: '#ffe14a', minY: 0.25 });
    } else if (L.st === 'reel') {
      const ten = L.ten; y = 0; sag = lerp(0.5, 0.02, sat(ten * 2 + 0.3)); wob = ten > 0.6 ? 0.03 : 0.008;
      colr = ten > 0.75 ? _c.setRGB(4, 0.5 + Math.sin(t * 40) * 0.4, 0.3) : _c.setRGB(1 + ten, 1, 1 - ten * 0.6);
      const sz = (L.c.sp !== undefined && (SPECIES[L.c.sp].boss ? 5 : SPECIES[L.c.sp].champ ? 2.6 : 1.1 + L.zone * 0.3)) || 0.9;
      const away = Math.atan2(L.x - p.x, L.z - p.z) + (L.swing || 0) * -1.0;
      this.shadow.visible = true; this.shadow.position.set(L.x, 0.05, L.z); this.shadow.rotation.y = away; this.shadow.scale.setScalar(sz * (1 + d * 0.01)); this.shadow.material.uniforms.uA.value = 0.6;
      this.splT = (this.splT || 0) - dt;
      if (this.splT < 0) { const hard = L.mode === 'surge'; this.splT = hard ? 0.09 : 0.22; const s = (hard ? 0.8 : 0.45) * Math.sqrt(sz) * (1 + d / 40); for (let i = 0; i < 5; i++) fx.emit(false, { x: L.x, y: 0.1, z: L.z, vx: fx.R.range(-2, 2) * s, vy: fx.R.range(2, 5) * s, vz: fx.R.range(-2, 2) * s, life: 0.7, s0: 0.16 * s + 0.05, s1: 0.05, c: '#f0faff', spr: SPR.drop, grav: 13, str: 0.03 }); fx.emit(false, { x: L.x, y: 0.06, z: L.z, life: 0.9, s0: 0.5 * s, s1: 3 * s, a: 0.55, spr: SPR.ring, flat: true, fo: 0.1 }); if (hard || fx.R() < 0.4) this.sea.ripple(L.x, L.z, hard ? 1.2 : 0.6); if (hard) fx.emit(false, { x: L.x, y: 0.3, z: L.z, vy: 1.5, life: 0.5, s0: 0.6 * s, s1: 1.6 * s, a: 0.5, spr: SPR.smoke }); }
    }
    if (L.st !== 'reel') { this.bobber.visible = true; this.bobber.position.set(L.x, y, L.z); this.bobber.scale.setScalar(L.st === 'fly' ? lerp(0.4, bs(d), sat(L.t / 0.3)) : bs(d)); this.bobber.rotation.set(L.st === 'fly' ? t * 8 : Math.sin(t * 2) * 0.15, 0, Math.cos(t * 1.7) * 0.15); }
    end.set(L.x, y + (L.st === 'reel' ? 0.05 : 0.15), L.z);
    this.lines.line(tip, end, sag, L.st === 'reel' ? 0.014 : 0.01, colr, 0.9, 20, wob, t);
  }

  telegraph(f, g, dt) {
    const D = this.fx.decals, m = MOVES[f.move], fx = this.fx;
    if (!m || (f.st !== 'wind' && f.st !== 'act')) { if (f.st === 'chase' && f.moving && f.big && fx.R() < dt * 6) fx.dust(f.x, f.gy, f.z, 1.5, '#e6d2a8', 2); return; }
    const mine = f.tgt === g.me || f.raid || f.big, k = f.mk || 1, u = f.st === 'wind' ? sat(f.t / (f.wind || m.wind)) : 1, a = mine ? 1 : 0.35;
    const sp = SPECIES[f.sp], c = f.move === 'zap' ? '#ffd21a' : '#ff3a2a';
    if (f.st === 'act' && m.shape === 'lane' && fx.R() < dt * 40) fx.dust(f.x, f.gy, f.z, clamp(f.size * 0.6, 0.7, 3), '#e6d2a8', 2);
    if (f.st === 'wind' && (f.move === 'burst' || f.move === 'zap') && fx.R() < dt * 30) fx.sparks(f.x, f.y + f.h * 0.6, f.z, 1, sp.look.glow || '#ffb03a', 5);
    if (this.clean || f.remote && !f.mk) return;
    switch (m.shape) {
      case 'arc': if (f.st === 'wind') D.draw(2, f.x, f.z, m.reach * k + f.r + (m.lunge * m.act) * 0.6, { yaw: f.yaw, arc: m.arc, p: u, c, a: a * 0.8 }); break;
      case 'ring': if (f.st === 'wind') D.draw(0, f.x, f.z, m.rad * k, { p: u, c, a }); break;
      case 'lane': if (f.st === 'wind') D.draw(1, f.x, f.z, 1, { yaw: f.yaw, len: m.len * (f.big ? 1.3 : 1), w: m.width * k + f.r * 1.2, p: u, c, a }); break;
      case 'target': D.draw(0, f.tx, f.tz, m.rad * k, { p: f.st === 'act' ? 1 : u * 0.8, c, a }); break;
      case 'rain': if (f.marks) for (const q of f.marks) if (!q.done) D.draw(0, q.x, q.z, q.r, { p: u, c: '#ff6a2a', a }); break;
      case 'aim': if (f.st === 'wind' && !m.nova && mine) { const tg = g.targetById(f.tgt) || g.p; _c.setRGB(3, 0.6, 0.4); const n = m.fan ? 5 : 1; for (let i = 0; i < n; i++) { const an = f.yaw + (m.fan ? (i - 2) * m.fan : 0), d = Math.min(25, Math.hypot(tg.x - f.x, tg.z - f.z) + 2); this.lines.seg(f.x, f.y + f.h * 0.7, f.z, f.x + Math.sin(an) * d, (tg.y || 0) + 1.1, f.z + Math.cos(an) * d, 0.03 + u * 0.04, _c, 0.25 + u * 0.5, 1.5); } } break;
    }
  }
}
