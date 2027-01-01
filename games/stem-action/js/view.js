// Renders a Game: scene, actors, effects and camera.
import * as THREE from 'three';
import { T, F } from './tuning.js';
import { shared, kitMaterial, mesh } from './kit.js';
import { makeRover, makeDrone, foeGeo, guardGeo, coreGeo, coreRingGeo, shellGeo, bossModel, relayGeo, couplerGeo, pickupGeo, CORE_Y, MAT_COL, SEAT_COLORS, PAINTS } from './models.js';
import { buildScenery, THEMES } from './scenery.js';
import { FX, zoneMat } from './fx.js';
import { Post } from './post.js';
import { ST, ZK, shotPos, isOpen, ACTS } from './world.js';
import { FOE_IDS, SHELL, WORLDS } from './content.js';

const H = Math.PI / 2, _v = new THREE.Vector3(), _c = new THREE.Color();
const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const QUALITY = { low: 0, medium: 1, high: 2 };
const SCI_COL = { magnet: [0, 0xff4058, 0x3a86ff], circuit: [0, 0x7fd8ff], thermal: [0, 0xff7a2a, 0x7fd8ff], light: [0, 0xffe2a0] };
const KIND_COL = [0xffd23f, 0x4dffc3, 0xff8ad8, 0x7fd4ff];

export class View {
  constructor(canvas, { quality = 2, preserve = false } = {}) {
    this.canvas = canvas; this.q = quality;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = quality > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.post = new Post(r, quality);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(T.camFov, 16 / 9, 0.5, 900);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.castShadow = quality > 0;
    const sc = this.sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 90;
    this.sun.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.flashLight = new THREE.PointLight(0xffffff, 0, 16, 1.5); if (quality > 0) this.scene.add(this.flashLight);
    this.fx = new FX(this.scene, quality);
    this.actors = new THREE.Group(); this.scene.add(this.actors);
    this.worlds = {}; this.foes = new Map(); this.zones = new Map(); this.peers = new Map(); this.relays = []; this.couplers = []; this.picks = [];
    this.settings = { shake: 1, flash: 1, motion: 1 };
    this.trauma = 0; this.kick = 0; this.time = 0; this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.cine = null; this.scale = 1; this.hurtV = 0; this.flashV = 0; this.aberr = 0;
    this.common = kitMaterial({ rough: 0.4, metal: 0.2, rim: 0.5 });

    // shared instanced projectiles
    const inst = (geo, n, mat) => { const m = new THREE.InstancedMesh(geo, mat || new THREE.MeshBasicMaterial({ color: 0xffffff }), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, _c.set(1, 1, 1)); m.count = 0; m.frustumCulled = false; this.scene.add(m); return m; };
    const zg = new THREE.CapsuleGeometry(0.09, 0.7, 3, 8); zg.rotateZ(H);
    this.iZap = inst(zg, 80); this.iShot = inst(new THREE.SphereGeometry(0.3, 12, 8), 80); this.iShotCore = inst(new THREE.OctahedronGeometry(0.42, 0), 80);
    this.iRound = inst(new THREE.IcosahedronGeometry(0.34, 1), 16);
    this.dummy = new THREE.Object3D();
    // blob shadows ground everything, even without shadow maps
    const bg = new THREE.PlaneGeometry(2, 2); bg.rotateX(-H);
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vP; void main(){ float a=smoothstep(1.,.2,length(vP)); gl_FragColor=vec4(0.,0.,.05,a*.4); }' });
    this.blobs = new THREE.InstancedMesh(bg, this.blobMat, 64); this.blobs.frustumCulled = false; this.blobs.renderOrder = 2; this.blobs.count = 0; this.scene.add(this.blobs);
    this.zoneGeo = new THREE.PlaneGeometry(2, 2); this.zoneGeo.rotateX(-H);
    // lock reticle
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.12, 4, 1, 0.3, 1.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.3), side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    const rg = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(1, 1.13, 12, 1, i * H + 0.25, 1.07), this.reticle.material); m.rotation.x = -H; rg.add(m); }
    this.reticle = rg; rg.renderOrder = 4; this.scene.add(rg);
    // shield bubble
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0.3, 1, 0.8) }, uTime: shared.uTime },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vN=normalMatrix*normal; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 c; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.5); float h=step(.92,fract(vP.y*4.-uTime*.8))*.25; gl_FragColor=vec4(c*(f*1.6+h),1.); }' }));
    this.bubble.visible = false; this.scene.add(this.bubble);
    this.preview = []; this.dronePos = new THREE.Vector3();
  }

  setSize(w, h, dpr) {
    this.w = w; this.h = h;
    const pr = Math.min(dpr, [1, 1.5, 2][this.q]) * this.scale;
    const W = Math.max(2, Math.round(w * pr)), Hh = Math.max(2, Math.round(h * pr));
    this.r.setPixelRatio(1); this.r.setSize(W, Hh, false); this.post.setSize(W, Hh); this.pxH = Hh;
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  setWorld(i) {
    const id = WORLDS[i].id;
    if (this.worldId === id) return;
    if (this.sc) this.scene.remove(this.sc.group);
    this.sc = this.worlds[id] ||= buildScenery(id, this.q);
    this.scene.add(this.sc.group); this.worldId = id; this.wi = i;
    const th = THEMES[id];
    this.sun.color.set(th.sun); this.sun.intensity = th.sunI; this.sun.position.set(...th.sunDir).normalize().multiplyScalar(45);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.scene.fog = new THREE.Fog(th.fog, 70, 260);
    this.post.u.expo.value = th.exposure; if (this.post.mips.length) this.post.u.bloom.value = th.bloom * 0.55;
    this.clearActors();
  }
  clearActors() {
    for (const v of this.foes.values()) this.dropFoe(v);
    this.foes.clear();
    for (const z of this.zones.values()) this.scene.remove(z);
    this.zones.clear();
    for (const p of this.peers.values()) this.actors.remove(p.g);
    this.peers.clear();
    for (const o of [...this.relays, ...this.couplers, ...this.picks]) this.actors.remove(o);
    this.relays = []; this.couplers = []; this.picks = [];
    this.fx.clear();
  }
  attach(game, paint = 0) {
    this.game = game; this.clearActors();
    if (this.rover) this.actors.remove(this.rover, this.drone);
    this.rover = makeRover(paint); this.drone = makeDrone(0x6dffc4); this.drone.scale.setScalar(1.5);
    this.actors.add(this.rover, this.drone);
    this.setWorld(game.def.world); this.stage = game.w.stage;
    this.snapCam = true; this.trauma = 0; this.recoil = 0; this.sq = 0; this.sqV = 0;
    this.dronePos.set(game.drone.x, 2.2, game.drone.z);
  }

  // ------------------------------------------------------------ actors
  foeView(f) {
    let v = this.foes.get(f.id);
    if (v) return v;
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    v = { g, inner, f, flash: 0, pop: 0, born: this.time, x: f.x, z: f.z, face: f.face, shellId: -1, sq: 0 };
    if (f.type === 'boss') {
      v.boss = bossModel(this.wi); inner.add(v.boss); v.mat = v.boss.userData.mat;
    } else {
      v.mat = kitMaterial({ rough: 0.45, metal: 0.2, rim: 0.8, rimColor: f.core ? 0xffe0a0 : 0xff90e0 });
      const body = mesh(f.core ? guardGeo(f.type, this.wi) : foeGeo(f.type, f.mat), v.mat); if (!f.core) body.scale.setScalar(1.3); inner.add(body);
    }
    if (f.core) {
      v.coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      v.core = new THREE.Mesh(coreGeo(), v.coreMat); v.core.position.y = CORE_Y[f.type] + (f.type === 'boss' ? 1.6 : 0);
      if (f.type === 'boss') v.core.scale.setScalar(1.7);
      v.ring = new THREE.Mesh(coreRingGeo(), v.coreMat); v.ring.position.copy(v.core.position); v.ring.scale.copy(v.core.scale);
      g.add(v.core, v.ring);
      v.shell = new THREE.Group(); v.shell.position.y = f.type === 'boss' ? 3 : f.type === 'brute' ? 1.9 : 1.5; g.add(v.shell);
      v.shellMat = kitMaterial({ rough: 0.3, metal: 0.3, rim: 0.8 });
      const s = { guard: 1, brute: 1.55, vault: 1.15, boss: 1.7 }[f.type]; v.shell.scale.setScalar(s);
      if (f.type === 'boss') { v.dome = new THREE.Mesh(this.bubble.geometry, this.bubble.material.clone()); v.dome.material.uniforms.uTime = shared.uTime; v.dome.scale.setScalar(3.3); v.dome.position.y = 2.6; g.add(v.dome); }
    }
    g.position.set(f.x, 0, f.z);
    this.actors.add(g); this.foes.set(f.id, v);
    return v;
  }
  dropFoe(v) { this.actors.remove(v.g); v.dome?.material.dispose(); v.mat.dispose(); v.coreMat?.dispose(); v.shellMat?.dispose(); }

  addShake(a) { if (F.shake) this.trauma = Math.min(1, this.trauma + a); }
  lightAt(x, y, z, col, i = 30) { this.flashLight.position.set(x, y, z); this.flashLight.color.set(col); this.flashLight.intensity = i * (0.3 + 0.7 * this.settings.flash); }

  // ------------------------------------------------------------ events → effects
  handle(e) {
    const fx = this.fx, g = this.game, me = g.host.me, mine = e.by === me, p = g.p;
    const v = e.id !== undefined ? this.foes.get(e.id) : null;
    const cy = v?.core ? v.core.position.y : 1.5;
    switch (e.type) {
      case 'stage': this.setWorld(g.def.world); this.clearActors(); this.snapCam = true; break;
      case 'zap': this.recoil = 1; if (fx.r() < 0.5) { const a = p.aim; fx.glow(p.x + Math.cos(a) * 1.2, 1.1, p.z + Math.sin(a) * 1.2, this.rover.userData.c.glow, 0.9, 0.06, 2); } break;
      case 'hit': if (v) { v.flash = Math.max(v.flash, 0.5); v.sq = 0.5; } fx.burst(e.x, 0.9, e.z, 0x9ff4ff, 2, { sp: 7, life: 0.2, size: 0.35, dir: e.ang + Math.PI, spread: 0.9 }); break;
      case 'dash': this.sq = -1; fx.ring(e.x, 0.15, e.z, 0x9fe8ff, 0.4, 2.2, 0.3); fx.puff(e.x, 0.3, e.z, 0xffffff, 5, { sp: 2.5, life: 0.5, size: 0.9, a: 0.35 }); this.kick = 1; break;
      case 'round': this.recoil = 1.6; fx.glow(e.x, 1.3, e.z, 0xffd23f, 2.2, 0.12, 2.5); break;
      case 'kill': {
        const type = FOE_IDS[e.k], big = e.src === 'solve', col = MAT_COL[e.mat] || 0xff3df0;
        if (e.src === 'boss') {
          const cols = [0xffb020, 0xff40c0, 0x30d8ff];
          for (let i = 0; i < 8; i++) fx.burst(e.x + fx.rr(-3, 3), fx.rr(1, 6), e.z + fx.rr(-3, 3), cols[i % 3], 30, { sp: 18, life: 1.5, size: 0.8, k: 1.7, drag: 2.2, up: 0.8 });
          fx.debris(e.x, 3, e.z, [0x888899, 0xffd23f, 0x444466, 0xffffff], 50, 14, 0.4);
          for (let i = 0; i < 3; i++) fx.ring(e.x, 0.3 + i * 0.6, e.z, cols[i], 1, 14 + i * 5, 0.8 + i * 0.3, { k: 1.4, w: 0.06, fill: 0.04 });
          fx.glow(e.x, 4, e.z, 0xffd890, 14, 0.45, 1.2); this.addShake(1); this.flashV = 0.35; this.lightAt(e.x, 5, e.z, 0xffc080, 120);
          break;
        }
        if (big) {
          const n = type === 'brute' ? 1.6 : 1;
          fx.burst(e.x, 1.6, e.z, 0xffd23f, 36 * n, { sp: 13, life: 0.8, size: 0.7, k: 3 });
          fx.burst(e.x, 1.6, e.z, 0x6df0ff, 16 * n, { sp: 9, life: 0.9, size: 0.5, k: 3 });
          fx.debris(e.x, 1, e.z, [0x54407e, 0x35294f, 0xffd23f, 0xcfd6e6], 16 * n, 9, 0.3 * n);
          fx.ring(e.x, 0.2, e.z, 0xffc840, 0.5, 5.5 * n, 0.5, { k: 2.5, w: 0.2 });
          fx.beam(e.x, 0, e.z, e.x, 14, e.z, 0xffd23f, 0.9 * n, 0.45, 2);
          fx.glow(e.x, 1.8, e.z, 0xffe9a0, 7 * n, 0.3, 2.5);
          this.lightAt(e.x, 3, e.z, 0xffc860, 60); this.addShake(mine ? 0.38 : 0.15);
        } else {
          const n = type === 'mite' ? 1 : 1.5;
          fx.burst(e.x, 0.8, e.z, col === MAT_COL[0] ? 0xff8a5c : col, 12 * n, { sp: 9, life: 0.45, size: 0.55 });
          fx.burst(e.x, 0.8, e.z, 0xff3df0, 5, { sp: 6, life: 0.4, size: 0.4 });
          fx.debris(e.x, 0.8, e.z, [0x35294f, 0x54407e, col], 5 * n, 6, 0.2 * n);
          fx.glow(e.x, 0.9, e.z, 0xffb0f0, 3 * n, 0.16, 2);
          fx.ring(e.x, 0.15, e.z, 0xff6ad5, 0.3, 1.8 * n, 0.28, { k: 1.5 });
          if (e.mat === SHELL.water) fx.burst(e.x, 0.8, e.z, 0x4fa8ff, 14, { sp: 7, grav: 18, up: 1.4, k: 1.5 });
          this.addShake(0.06 * n);
        }
        break;
      }
      case 'step': if (v) { v.flash = 1; v.pop = 1; } fx.burst(e.x, cy, e.z, KIND_COL[e.k], 18, { sp: 9, life: 0.5, size: 0.55 }); fx.ring(e.x, cy, e.z, KIND_COL[e.k], 0.5, 2.6, 0.3); if (mine) this.addShake(0.14); break;
      case 'solve': if (v?.boss) { v.flash = 1.5; v.pop = 1; fx.burst(e.x, 4, e.z, 0xffc030, 60, { sp: 18, life: 1.1, size: 0.8, k: 2 }); fx.ring(e.x, 0.3, e.z, 0xffc030, 2, 14, 0.7, { k: 1.6, w: 0.07, fill: 0.05 }); fx.debris(e.x, 4, e.z, [0xffd23f, 0x888899, 0xffffff], 30, 12, 0.4); this.addShake(0.7); this.flashV = 0.25; this.lightAt(e.x, 6, e.z, 0xffc860, 100); } break;
      case 'miss': case 'bust': if (v) { v.nope = 1; } fx.burst(e.x, cy, e.z, 0xff4060, e.type === 'bust' ? 30 : 10, { sp: e.type === 'bust' ? 10 : 5, life: 0.4, size: 0.5 }); if (e.type === 'bust') fx.ring(e.x, 0.2, e.z, 0xff4060, 0.5, 5, 0.4); if (mine) this.addShake(0.15); break;
      case 'blocked': if (v) v.nope = 0.6; if (v) fx.burst(v.x, 1.6, v.z, 0xbfa8ff, 8, { sp: 5, life: 0.3 }); break;
      case 'strip': {
        const col = MAT_COL[e.shell] || 0xffffff, y = v ? v.shell.position.y : 1.5, n = v?.boss ? 2.5 : 1;
        if (v) { v.flash = 1; v.pop = 1; }
        fx.debris(e.x, y, e.z, [col, 0xffffff, col], 14 * Math.min(n, 1.6), 9 * (n > 1 ? 1.4 : 1), 0.26 * Math.min(n, 1.5));
        fx.burst(e.x, y, e.z, col, 26 * n, { sp: 11, life: 0.6, size: 0.6 });
        fx.ring(e.x, y, e.z, col, 0.8, 4 * n, 0.4, { k: 2.5 });
        if (e.how === 'melt') fx.puff(e.x, y, e.z, 0xffffff, 12, { sp: 2, life: 1.2, size: 1.8, rise: 3, a: 0.5 });
        if (e.how === 'freeze') fx.burst(e.x, y, e.z, 0xdff6ff, 30, { sp: 6, life: 1, size: 0.4, grav: 4 });
        if ((e.how === 'attract' || e.how === 'iron') && mine) for (let i = 0; i < 14; i++) { const t = fx.rr(0.25, 0.45); fx.add.spawn(e.x + fx.rr(-1, 1), y + fx.rr(-0.5, 0.5), e.z + fx.rr(-1, 1), (p.x - e.x) / t, (1 - y) / t, (p.z - e.z) / t, t, 0.6, 0.2, col, 3, 0, 0); }
        this.addShake(mine ? 0.25 : 0.1); this.lightAt(e.x, 3, e.z, col, 50);
        break;
      }
      case 'cast': this.sq = 1; break;
      case 'surge': this.surgeFx(e); break;
      case 'crash': fx.burst(e.x, 0.8, e.z, 0xffe0a0, 16, { sp: 10, life: 0.4 }); fx.ring(e.x, 0.2, e.z, 0xffffff, 0.3, 2.5, 0.25); fx.puff(e.x, 0.4, e.z, 0xd8cfc0, 4); if (mine) this.addShake(0.18); break;
      case 'thud': fx.puff(e.x, 0.5, e.z, 0xcfc6d8, 8, { sp: 4 }); this.addShake(v?.boss ? 0.4 : 0.12); break;
      case 'act': if (v && ACTS[e.act] === 'slam') { const R = v.boss ? 6.5 : v.f.r + 2.6; fx.ring(v.x, 0.25, v.z, 0xff3060, 0.5, R, 0.4, { k: 3, w: 0.25 }); fx.puff(v.x, 0.3, v.z, 0xd8c0c8, 10, { sp: R * 1.6, life: 0.6 }); this.addShake(v.boss ? 0.45 : 0.15); v.sq = 1.5; }
        else if (v && ACTS[e.act] === 'ring') { fx.ring(v.x, 1, v.z, 0xff3df0, 1, 8, 0.5, { k: 3 }); this.addShake(0.3); }
        else if (v) { v.sq = 1; if (ACTS[e.act] === 'shoot') fx.glow(v.x + Math.cos(v.face) * v.f.r, 1, v.z + Math.sin(v.face) * v.f.r, 0xff3df0, 2, 0.15, 3); }
        break;
      case 'rest': if (v) fx.ring(v.x, 0.2, v.z, 0x6dffc4, 3, 1, 0.5); break;
      case 'hurt': this.hurtV = 1; this.aberr = 1; this.addShake(0.45); this.sq = 1.2; fx.burst(e.x, 1, e.z, 0xff4060, 20, { sp: 9 }); break;
      case 'ko': fx.burst(e.x, 1, e.z, 0xff4060, 50, { sp: 12, life: 1 }); fx.debris(e.x, 1, e.z, [0xffffff, 0xff7a2f, 0x333344], 20, 8); this.addShake(0.8); break;
      case 'dodge': fx.ring(e.x, 1, e.z, 0xffffff, 0.5, 3, 0.35, { k: 2 }); break;
      case 'dzap': fx.beam(this.dronePos.x, this.dronePos.y, this.dronePos.z, e.tx, 0.8, e.tz, 0x6dffc4, 0.12, 0.12, 2.5); fx.burst(e.tx, 0.8, e.tz, 0x6dffc4, 4, { sp: 6, life: 0.25, size: 0.4 }); if (v) v.flash = 0.7; break;
      case 'dlaser': for (let i = 1; i < e.pts.length; i++) { const [a, b] = [e.pts[i - 1], e.pts[i]]; fx.beam(a[0], 1.1, a[1], b[0], 1.1, b[1], 0x3dffa8, 0.42, 0.32, 2.5); fx.burst(b[0], 1.1, b[1], 0x6dffc4, 8, { sp: 6, life: 0.35 }); } fx.glow(e.pts[0][0], 1.2, e.pts[0][1], 0x6dffc4, 3, 0.2, 3); break;
      case 'dnova': fx.ring(e.x, 0.4, e.z, 0x6dffc4, 0.5, T.droneNovaRadius + 0.5, 0.4, { k: 3, w: 0.3, fill: 0.5 }); fx.burst(e.x, 1, e.z, 0x6dffc4, 30, { sp: 12, up: 0.2, grav: 0 }); fx.glow(e.x, 1, e.z, 0x6dffc4, 6, 0.25); this.addShake(0.15); break;
      case 'shield': case 'absorb': fx.ring(p.x, 1, p.z, 0x6dffc4, e.type === 'shield' ? 3 : 1, e.type === 'shield' ? 1.2 : 2.4, 0.35); break;
      case 'dhack': fx.burst(e.x, 1.5, e.z, 0x39ff88, 14, { sp: 5, grav: -2 }); break;
      case 'relay': fx.beam(e.x, 0, e.z, e.x, 30, e.z, 0x6dffc4, 1.4, 0.9, 2.5); fx.ring(e.x, 0.3, e.z, 0x6dffc4, 1, 9, 0.7, { k: 3 }); fx.burst(e.x, 2.5, e.z, 0x6dffc4, 50, { sp: 12, life: 1 }); this.addShake(0.3); break;
      case 'bridge': { const gp = g.arena.gaps[e.gap]; if (gp) { fx.burst(gp.x, 0.6, gp.z, 0xffc060, 30, { sp: 10 }); fx.ring(gp.x, 0.2, gp.z, 0x7fd8ff, 0.5, 5, 0.5); this.addShake(0.2); } break; }
      case 'pickup': fx.burst(p.x, 1.2, p.z, e.kind === 'heal' ? 0x5dffa0 : 0x6df0ff, e.kind === 'heal' ? 16 : 5, { sp: 4, grav: -4, life: 0.5, size: 0.4 }); break;
      case 'eureka': fx.ring(p.x, 0.3, p.z, 0xffd23f, 1, 22, 1, { k: 3, w: 0.1 }); fx.burst(p.x, 1, p.z, 0xffd23f, 60, { sp: 14, life: 1.2, up: 1.5 }); this.flashV = 0.2; break;
      case 'revive': { const q = g.w.players.get(e.id); if (q) { fx.beam(q.x, 0, q.z, q.x, 12, q.z, 0x6dffc4, 1, 0.6); fx.ring(q.x, 0.2, q.z, 0x6dffc4, 0.5, 4, 0.5); } break; }
      case 'boss': this.addShake(0.5); break;
      case 'phase2': if (v) { fx.ring(v.x, 0.3, v.z, 0xff3060, 1, 18, 0.8, { k: 3 }); this.addShake(0.6); } break;
    }
  }

  surgeFx(e) {
    const fx = this.fx, col = SCI_COL[e.sci][e.mode] || 0xffffff, R = T.surgeRadius, g = this.game;
    const at = id => this.foes.get(id) || g.w.foes.find(f => f.id === id);
    this.lightAt(e.x, 3, e.z, col, 70);
    if (e.by === g.host.me) this.addShake(0.2);
    if (e.sci === 'magnet') {
      for (let i = 0; i < 3; i++) fx.ring(e.x, 0.3 + i * 0.35, e.z, col, 0.6, R + 0.5 - i, 0.35 + i * 0.12, { k: 2.5, w: 0.12, fill: i ? 0 : 0.35 });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; for (let j = 1; j < 5; j++) fx.add.spawn(e.x + Math.cos(a) * j * 0.6, 0.8, e.z + Math.sin(a) * j * 0.6, Math.cos(a) * 16, 0, Math.sin(a) * 16, 0.4, 0.45, 0.1, col, 2.5, 3, 0); }
      for (const id of e.hits) { const f = at(id); if (f) fx.bolt(e.x, 1, e.z, f.x, 1, f.z, col, 0.25, 0.06); }
    } else if (e.sci === 'circuit') {
      fx.ring(e.x, 0.3, e.z, col, 0.5, T.zapReachM + 0.5, 0.3, { k: 3 });
      for (const i of e.net || []) { const m = this.sc.pads[i]; if (m) m.material.uniforms.uOn.value = 1; const pd = g.arena.pads[i]; for (let k = 0; k < 2; k++) { const a = fx.r() * 6.28, rr = (pd.r || Math.min(pd.w, pd.h) / 2) * 0.9; fx.bolt(pd.x, 0.3, pd.z, pd.x + Math.cos(a) * rr * (pd.w ? pd.w / Math.min(pd.w, pd.h) : 1), 0.3, pd.z + Math.sin(a) * rr * (pd.h ? pd.h / Math.min(pd.w, pd.h) : 1), 0x9fe8ff, 0.4); } }
      for (const l of this.sc.links) if (e.net?.includes(l.a) && e.net.includes(l.b)) l.hot = 1;
      e.hits.forEach((id, i) => { const f = at(id); if (!f) return; if (i < 8) fx.bolt(e.x, 1.2, e.z, f.x, 1, f.z, 0xbfeaff, 0.35, 0.1); fx.burst(f.x, 1, f.z, 0x9fe8ff, 10, { sp: 8, life: 0.35 }); });
      for (let i = 0; i < 5; i++) { const a = fx.r() * 6.28; fx.bolt(e.x, 1.2, e.z, e.x + Math.cos(a) * 3, 0.1, e.z + Math.sin(a) * 3, col, 0.2, 0.06); }
    } else if (e.sci === 'thermal') {
      const hot = e.mode === 1;
      fx.ring(e.x, 0.3, e.z, col, 0.6, R + 0.5, 0.45, { k: 3, w: 0.3, fill: 0.6 });
      fx.ring(e.x, 0.8, e.z, hot ? 0xffc040 : 0xffffff, 0.4, R * 0.8, 0.35, { k: 2 });
      const n = Math.round(70 * fx.mul);
      for (let i = 0; i < n; i++) { const a = fx.r() * 6.283, s = fx.rr(8, 20); fx.add.spawn(e.x, fx.rr(0.3, 1.4), e.z, Math.cos(a) * s, hot ? fx.rr(1, 5) : fx.rr(-1, 2), Math.sin(a) * s, fx.rr(0.35, 0.7), hot ? 1.3 : 0.6, hot ? 0.2 : 0.1, hot ? (i % 3 ? 0xff6a1a : 0xffc040) : (i % 2 ? 0x8fdcff : 0xffffff), hot ? 2.2 : 2, 3.2, hot ? -3 : 2); }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; fx.puff(e.x + Math.cos(a) * 3, 0.5, e.z + Math.sin(a) * 3, hot ? 0x6a5a60 : 0xe8f6ff, 1, { sp: 5, life: 0.9, size: 2, a: 0.3 }); }
    } else if (e.path) {
      for (let i = 1; i < e.path.length; i++) {
        const [a, b] = [e.path[i - 1], e.path[i]];
        fx.beam(a[0], 1.2, a[1], b[0], 1.2, b[1], 0xffd890, 0.75, 0.5, 2.5);
        fx.beam(a[0], 1.2, a[1], b[0], 1.2, b[1], [0xff6a8a, 0x6affc8, 0x8a8aff][i % 3], 1.25, 0.35, 0.8);
        fx.glow(b[0], 1.2, b[1], 0xfff0c0, 5, 0.4, 3); fx.burst(b[0], 1.2, b[1], 0xffe0a0, 16, { sp: 9, life: 0.5 });
        if (i > 1) fx.ring(a[0], 0.2, a[1], 0x9fe8ff, 0.3, 2.5, 0.4);
      }
    }
  }

  // ------------------------------------------------------------ frame
  render(dt, realDt = dt) {
    const g = this.game; if (!g) return;
    this.time += dt; shared.uTime.value = this.time;
    if (WORLDS[g.def.world].id !== this.worldId) { this.setWorld(g.def.world); this.snapCam = true; }
    for (const a of this.sc.anim) a(this.time);
    this.nBlob = 0;
    this.drawPlayer(dt); this.drawPeers(dt); this.drawFoes(dt); this.drawShots(dt); this.drawZones(); this.drawProps(dt); this.ambient(dt);
    this.blobs.count = this.nBlob; this.blobs.instanceMatrix.needsUpdate = true;
    this.fx.update(dt);
    this.flashLight.intensity *= Math.exp(-10 * dt);
    this.drawCamera(realDt);
    const u = this.post.u, fl = this.settings.flash;
    this.hurtV = Math.max(0, this.hurtV - realDt * 2.5); this.flashV = Math.max(0, this.flashV - realDt * 1.8); this.aberr = Math.max(0, this.aberr - realDt * 3);
    const low = g.p.hp < 35 && !g.p.down ? 0.35 + 0.15 * Math.sin(this.time * 5) : 0;
    u.hurt.value = Math.max(low, this.hurtV * 0.8) * (0.35 + 0.65 * fl) * (this.cine?.clean ? 0 : 1);
    u.flash.value = this.flashV * fl * 0.5; u.aberr.value = this.aberr * this.settings.motion;
    const boost = g.w.eureka > 0 ? 1 : 0; this.boostV = (this.boostV || 0) + (boost - (this.boostV || 0)) * damp(4, realDt);
    u.boost.value = this.boostV * (0.4 + 0.6 * fl); this.sc.floor.userData.u.uPulse.value = this.boostV * 0.5 * fl;
    this.fx.setScale(this.pxH, this.cam.fov);
    this.post.render(this.scene, this.cam);
  }
  blob(x, z, r) { if (this.nBlob >= 64) return; const d = this.dummy; d.position.set(x, 0.04, z); d.rotation.set(0, 0, 0); d.scale.set(r, 1, r); d.updateMatrix(); this.blobs.setMatrixAt(this.nBlob++, d.matrix); }

  poseRover(rv, x, z, face, aim, vx, vz, t, dt, st) {
    const { tilt, gun, barrel } = rv.userData;
    rv.position.set(x, 0, z);
    rv.rotation.y = -face;
    const c = Math.cos(face), s = Math.sin(face), fwd = (vx * c + vz * s) / T.moveSpeed, side = (-vx * s + vz * c) / T.moveSpeed;
    st.lf = (st.lf || 0) + (fwd - (st.lf || 0)) * damp(10, dt); st.ls = (st.ls || 0) + (side - (st.ls || 0)) * damp(10, dt);
    tilt.rotation.set(st.ls * 0.16, 0, -st.lf * 0.12);
    tilt.position.y = 0.18 + Math.sin(t * 4) * 0.06;
    gun.rotation.y = -(aim - face);
    return barrel;
  }
  drawPlayer(dt) {
    const g = this.game, p = g.p, rv = this.rover, t = this.time;
    this.pst ||= {};
    if (p.down) this.pface = this.pface ?? p.face; else this.pface = p.face;
    const barrel = this.poseRover(rv, p.x, p.z, p.face, p.aim, p.vx, p.vz, t, dt, this.pst);
    const { tilt, mat, c } = rv.userData;
    this.recoil = Math.max(0, this.recoil - dt * 9); barrel.position.x = -this.recoil * 0.12;
    // squash spring
    for (let n = Math.ceil(dt * 60 - 1e-6), h = dt / n; n > 0; n--) { this.sqV += (-this.sq * 260 - this.sqV * 16) * h; this.sq += this.sqV * h; }
    const q = Math.max(-0.3, Math.min(0.3, this.sq * 0.22)), st = p.dashT > 0 ? 0.25 : 0;
    tilt.scale.set(1 + q * 0.5 + st, 1 - q - st * 0.4, 1 + q * 0.5 - st * 0.4);
    if (p.down) { tilt.rotation.x = 0.5; tilt.position.y = -0.1; if (Math.random() < 0.1) this.fx.puff(p.x, 1, p.z, 0x555566, 1, { size: 0.8 }); }
    const blink = p.iframes > 0 && !p.down && p.sinceHurt < T.mercySec ? (Math.sin(t * 50) > 0 ? 0.5 : 0) : 0;
    mat.userData.u.uFlash.value = blink * this.settings.flash * 0.6; mat.userData.u.uFlashCol.value.set(1, 0.4, 0.4);
    this.blob(p.x, p.z, 1.5);
    if (dt > 0) {
      const sp = Math.hypot(p.vx, p.vz);
      if (p.dashT > 0) for (let i = 0; i < 3; i++) this.fx.add.spawn(p.x + this.fx.rr(-0.4, 0.4), 0.8 + this.fx.rr(-0.2, 0.3), p.z + this.fx.rr(-0.4, 0.4), 0, 0, 0, 0.3, 1.1, 0.1, c.glow, 2, 0, 0);
      else if (sp > 3 && this.fx.r() < 0.5 * this.fx.mul) this.fx.add.spawn(p.x - Math.cos(p.face), 0.75, p.z - Math.sin(p.face), -p.vx * 0.2, 0.3, -p.vz * 0.2, 0.25, 0.4, 0, c.glow, 1.6, 2, 0);
      if (g.surf === 'water' && sp > 3 && this.fx.r() < 0.4) this.fx.burst(p.x, 0.2, p.z, 0xbfeaff, 1, { sp: 4, up: 1.5, grav: 14, k: 1.2, size: 0.35 });
      if (g.w.eureka > 0 && this.fx.r() < 0.6) this.fx.add.spawn(p.x + this.fx.rr(-1, 1), 0.2, p.z + this.fx.rr(-1, 1), 0, 4, 0, 0.6, 0.5, 0, 0xffd23f, 3, 0, 0);
    }
    this.bubble.visible = p.shield > 0 && !p.down; if (this.bubble.visible) { this.bubble.position.set(p.x, 0.9, p.z); this.bubble.scale.setScalar(1 + Math.sin(t * 6) * 0.03); }

    // drone
    const d = g.drone, dp = this.dronePos, k = damp(d.task && !d.task.hack ? 30 : 14, dt);
    const ty = (d.vm ? 1.5 : 2.3) + Math.sin(t * 3) * 0.12;
    if (this.snapCam) dp.set(d.x, ty, d.z);
    dp.x += (d.x - dp.x) * k; dp.z += (d.z - dp.z) * k; dp.y += (ty - dp.y) * damp(6, dt);
    this.drone.position.copy(dp); this.drone.visible = !p.down || !g.over;
    let want = d.vm ? -d.face : -p.face + Math.sin(t * 0.7) * 0.8;
    let dr = want - this.drone.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); this.drone.rotation.y += dr * damp(18, dt);
    this.drone.userData.m.rotation.z = Math.sin(t * 2.3) * 0.08;
    if (d.hacking && dt > 0 && this.fx.r() < 0.5) this.fx.bolt(dp.x, dp.y, dp.z, d.hacking.x, 1.4, d.hacking.z, 0x39ff88, 0.08, 0.05);
    if (d.vm && d.task && dt > 0 && this.fx.r() < 0.5) this.fx.add.spawn(dp.x, dp.y - 0.3, dp.z, 0, -1, 0, 0.35, 0.35, 0, 0x6dffc4, 1.5, 0, 0);
  }
  drawPeers(dt) {
    const g = this.game, seen = new Set();
    let i = 0;
    for (const q of g.w.players.values()) {
      i++;
      if (q.id === g.host.me) continue;
      seen.add(q.id);
      let v = this.peers.get(q.id);
      if (!v) { const paint = q.paint ?? (q.bot ? 2 : (q.id * 3 + 1) % PAINTS.length); v = { g: makeRover(paint), x: q.x, z: q.z, face: q.face, st: {}, col: SEAT_COLORS[(q.seat ?? i) % 4], shootT: 0 }; this.actors.add(v.g); this.peers.set(q.id, v);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.25, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(v.col).multiplyScalar(2), transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -H; ring.position.y = 0.06; v.g.add(ring); }
      const k = q.bot && g.host.local ? 1 : damp(18, dt), ox = v.x, oz = v.z;
      if (Math.hypot(q.x - v.x, q.z - v.z) > 8) { v.x = q.x; v.z = q.z; }
      v.x += (q.x - v.x) * k; v.z += (q.z - v.z) * k;
      if (dt > 0) { v.vx = (v.vx || 0) + ((v.x - ox) / dt - (v.vx || 0)) * damp(10, dt); v.vz = (v.vz || 0) + ((v.z - oz) / dt - (v.vz || 0)) * damp(10, dt); }
      let df = q.face - v.face; df = Math.atan2(Math.sin(df), Math.cos(df)); v.face += df * damp(12, dt);
      const tg = q.tgt ? this.foes.get(q.tgt) : null, aim = tg ? Math.atan2(tg.z - v.z, tg.x - v.x) : v.face;
      this.poseRover(v.g, v.x, v.z, v.face, aim, v.vx || 0, v.vz || 0, this.time + i, dt, v.st);
      if (q.down) v.g.userData.tilt.rotation.x = 0.5;
      this.blob(v.x, v.z, 1.2);
      if (tg && !q.down && (v.shootT -= dt) < 0 && (q.bot ? Math.hypot(tg.x - v.x, tg.z - v.z) < T.zapRange : true)) { v.shootT = q.bot ? 0.5 : 0.22; this.fx.beam(v.x, 1.1, v.z, tg.x, 0.9, tg.z, v.col, 0.1, 0.1, 2.5); tg.flash = Math.max(tg.flash, 0.4); }
    }
    for (const [id, v] of this.peers) if (!seen.has(id)) { this.actors.remove(v.g); this.peers.delete(id); }
  }

  drawFoes(dt) {
    const g = this.game, t = this.time, live = new Set(), net = !g.host.local;
    for (const f of g.w.foes) {
      live.add(f.id);
      const v = this.foeView(f); v.f = f;
      const k = net ? damp(20, dt) : 1;
      const ox = v.x, oz = v.z;
      v.x += (f.x - v.x) * k; v.z += (f.z - v.z) * k;
      let df = f.face - v.face; df = Math.atan2(Math.sin(df), Math.cos(df)); v.face += df * damp(f.st === ST.ACT ? 30 : 12, dt);
      const sp = dt > 0 ? Math.hypot(v.x - ox, v.z - oz) / dt : 0; v.sp = (v.sp || 0) + (sp - (v.sp || 0)) * damp(10, dt);
      v.g.position.set(v.x, 0, v.z); v.inner.rotation.y = -v.face;
      const age = t - v.born, ph = f.id * 1.7;
      // spawn: drop in with overshoot
      let s = 1, y = 0;
      if (f.st === ST.SPAWN) { const u = Math.min(1, Math.max(0, 1 - f.stT / T.spawnTellSec)); s = Math.max(0.01, u < 0.6 ? 0.01 : (u - 0.6) / 0.4); y = (1 - u) * 6; if (dt > 0 && this.fx.r() < 0.3) { const a = this.fx.r() * 6.28; this.fx.add.spawn(v.x + Math.cos(a) * f.r * 1.5, 0.1, v.z + Math.sin(a) * f.r * 1.5, 0, 3, 0, 0.5, 0.4, 0, 0xff3df0, 2.5, 0, 0); } }
      v.spawnU = f.st === ST.SPAWN ? 1 - f.stT / T.spawnTellSec : -1;
      v.flash = Math.max(0, v.flash - dt * 9); v.sq = Math.max(0, v.sq - dt * 6); v.pop = Math.max(0, v.pop - dt * 4); v.nope = Math.max(0, (v.nope || 0) - dt * 3);
      let sx = 1 + v.sq * 0.15, sy = 1 - v.sq * 0.15, lean = 0, roll = 0, shake = 0;
      const wind = f.st === ST.WIND;
      if (f.type === 'mite') { const hop = Math.abs(Math.sin(t * 14 + ph)); y += hop * 0.25 * Math.min(1, v.sp / 3); sy *= 0.92 + hop * 0.14; }
      else if (f.type === 'spitter') { y += 0.3 + Math.sin(t * 3 + ph) * 0.18; roll = Math.sin(t * 2 + ph) * 0.1; }
      else if (f.type === 'guard') { y += 0.1 + Math.sin(t * 2.5 + ph) * 0.08; lean = -Math.min(0.15, v.sp * 0.04); }
      else if (f.type === 'brute' || f.type === 'boss') { const w8 = Math.min(1, v.sp / 2); roll = Math.sin(t * 7 + ph) * 0.06 * w8; y += Math.abs(Math.cos(t * 7 + ph)) * 0.12 * w8; sy *= 1 + Math.sin(t * 2 + ph) * 0.015; }
      if (wind) { shake = 0.05; sy *= 0.9 + Math.sin(t * 40) * 0.03; sx *= 1.08; lean = 0.18; }
      if (f.st === ST.ACT) { lean = -0.25; sx *= 1.15; if (dt > 0 && f.type !== 'mite') this.fx.puff(v.x, 0.3, v.z, 0xe0d8e8, 1, { size: f.r * 1.3, life: 0.5, a: 0.35 }); }
      if (f.st === ST.STUN) { roll = Math.sin(t * 18) * 0.18; if (dt > 0 && this.fx.r() < 0.08) this.fx.add.spawn(v.x, f.r * 2 + 0.4, v.z, this.fx.rr(-1, 1), 1, this.fx.rr(-1, 1), 0.4, 0.4, 0, 0xffe066, 2, 0, 0); }
      if (f.st === ST.REST) { sy *= 0.9; lean = -0.12; if (dt > 0 && this.fx.r() < 0.15) this.fx.puff(v.x, f.r * 1.8, v.z, 0xffffff, 1, { size: 0.9, life: 0.9, rise: 2, a: 0.4 }); }
      v.inner.scale.set(s * sx, s * sy, s * (1 + v.sq * 0.15));
      v.inner.position.set((Math.sin(t * 90) * shake) + Math.sin(t * 60) * v.nope * 0.25, y, 0);
      v.inner.rotation.order = 'YZX'; v.inner.rotation.z = lean; v.inner.rotation.x = roll;
      const u = v.mat.userData.u, fl = F.hitFlash ? this.settings.flash : 0;
      if (wind && v.flash < 0.2) { u.uFlashCol.value.setRGB(1, 0.1, 0.35); u.uFlash.value = (0.16 + 0.14 * Math.sin(t * 30)) * (v.boss ? 0.35 : 1) * (0.4 + 0.6 * fl); }
      else { u.uFlashCol.value.setRGB(1, 1, 1); u.uFlash.value = Math.min(1, v.flash) * (v.boss ? 0.4 : 0.75) * fl; }
      if (v.boss) {
        const b = v.boss.userData, rage = f.hp <= f.maxHp / 2 ? 2.2 : 1;
        b.spin.rotation.y += dt * 1.2 * rage; b.spin2.rotation.x = 0.5 + Math.sin(t * 0.8) * 0.4; b.spin2.rotation.z += dt * 0.7 * rage;
        if (this.wi === 3) { b.spin.rotation.y = H + Math.sin(t) * 0.9; b.body.position.y = Math.sin(t * 1.5) * 0.25; }
        if (this.wi === 2 && dt > 0 && this.fx.r() < 0.5) { const c = Math.cos(v.face), sn = Math.sin(v.face); this.fx.add.spawn(v.x - sn * 2.3, 6.5, v.z + c * 2.3, 0, 4, 0, 0.7, 1.2, 0, 0xff6a1a, 2.5, 0, 0); this.fx.add.spawn(v.x + sn * 2.3, 6, v.z - c * 2.3, 0, -1, 0, 0.9, 0.5, 0, 0x9fe8ff, 2, 0, 0); }
      }
      if (v.core) {
        const open = isOpen(f), base = f.type === 'boss' ? 1.7 : 1;
        const col = open ? KIND_COL[f.core.k] : 0x777788;
        v.coreMat.color.set(col).multiplyScalar(open ? 2.2 + Math.sin(t * 6) * 0.5 + v.pop * 2 : 0.8);
        if (v.nope > 0) v.coreMat.color.setRGB(3, 0.3, 0.4);
        v.core.rotation.y += dt * (open ? 2.5 : 0.5); v.core.rotation.x = 0.6;
        const cs = base * s * (1 + v.pop * 0.6) * (open ? 1 : 0.7); v.core.scale.setScalar(Math.max(0.01, cs));
        v.ring.visible = open; v.ring.scale.setScalar(Math.max(0.01, cs * 1.1)); v.ring.rotation.set(t * 1.7 + ph, t * 1.1, 0);
        v.core.position.y = v.ring.position.y = CORE_Y[f.type] + (f.type === 'boss' ? 1.6 : 0) + Math.sin(t * 3 + ph) * 0.12 + (f.type === 'boss' && this.wi === 0 ? 0.6 : 0);
        if (v.shellId !== f.shell) { v.shellId = f.shell; v.shell.clear(); if (f.shell) { v.shell.add(mesh(v.boss ? shellGeo(f.shell, 9, 2.5) : shellGeo(f.shell), v.shellMat)); v.shellIn = 0; } if (v.dome) { v.dome.visible = !!f.shell; if (f.shell) v.dome.material.uniforms.c.value.set(MAT_COL[f.shell]).multiplyScalar(0.8); } }
        if (v.dome) v.dome.visible = !!f.shell && s > 0.5;
        if (f.shell) { v.shellIn = Math.min(1, (v.shellIn || 0) + dt * 3); v.shell.visible = s > 0.5; v.shell.rotation.y += dt * (f.shell === SHELL.water ? 2 : 0.9); const ch = v.shell.children[0]; const e = 1 + (1 - v.shellIn) * 1.5; ch.scale.setScalar(f.shell === SHELL.water ? e * (1 + Math.sin(t * 5) * 0.05) : e); if (f.shell === SHELL.volt && dt > 0 && this.fx.r() < 0.06) this.fx.burst(v.x, v.shell.position.y, v.z, 0xffd080, 3, { sp: 5, life: 0.3 }); }
      }
      this.blob(v.x, v.z, f.r * 1.35);
    }
    for (const [id, v] of this.foes) if (!live.has(id)) { this.dropFoe(v); this.foes.delete(id); }
    const tg = this.foes.get(g.lock);
    this.reticle.visible = !!tg && !this.cine?.clean && !g.over;
    if (tg) { this.reticle.position.set(tg.x, 0.08, tg.z); const r = tg.f.r + 0.55 + Math.sin(t * 6) * 0.08; this.reticle.scale.setScalar(r); this.reticle.rotation.y = t * 1.5; }
  }

  drawShots(dt) {
    const g = this.game, d = this.dummy, now = g.host.now;
    let nz = 0, nr = 0, ns = 0;
    const zc = _c.set(this.rover.userData.c.glow).multiplyScalar(3);
    for (const b of g.bolts) {
      d.position.set(b.x, b.k === 'zap' ? 1.1 : 1.5, b.z); d.rotation.set(0, -(b.ang || 0), 0); d.scale.setScalar(1); d.updateMatrix();
      if (b.k === 'zap') { if (nz < 80) { this.iZap.setMatrixAt(nz, d.matrix); this.iZap.setColorAt(nz++, zc); } }
      else if (nr < 16) {
        d.scale.setScalar(1.2 + Math.sin(this.time * 40) * 0.2); d.updateMatrix(); this.iRound.setMatrixAt(nr, d.matrix); this.iRound.setColorAt(nr++, _c.set(0xffd23f).multiplyScalar(4)); _c.set(this.rover.userData.c.glow).multiplyScalar(3);
        if (dt > 0) for (let i = 0; i < 2; i++) this.fx.add.spawn(b.x, 1.5, b.z, this.fx.rr(-1, 1), this.fx.rr(-1, 1), this.fx.rr(-1, 1), 0.3, 0.8, 0, 0xffb020, 2.5, 1, 0);
      }
    }
    for (const s of g.w.shots) {
      if (ns >= 80 || g.hitShots.has(s.id)) continue;
      const [x, z] = shotPos(s, now);
      d.position.set(x, 1, z); d.rotation.set(this.time * 8, this.time * 6, 0); d.scale.setScalar(1); d.updateMatrix();
      this.iShot.setMatrixAt(ns, d.matrix); this.iShot.setColorAt(ns, _c.setRGB(4, 3.2, 3.6));
      d.scale.setScalar(1.25); d.updateMatrix(); this.iShotCore.setMatrixAt(ns, d.matrix); this.iShotCore.setColorAt(ns, _c.setRGB(3.2, 0.15, 0.9)); ns++;
      if (dt > 0 && this.fx.r() < 0.5) this.fx.add.spawn(x, 1, z, 0, 0, 0, 0.22, 0.8, 0, 0xff2d8a, 1.6, 0, 0);
    }
    // mortar shells in flight
    for (const z of g.w.zones) if (z.lob && now < z.at && ns < 80) {
      const u = Math.max(0, (now - z.t0) / (z.at - z.t0)); d.position.set(z.sx + (z.x - z.sx) * u, 1.5 * (1 - u) + Math.sin(u * Math.PI) * 7, z.sz + (z.z - z.sz) * u); d.rotation.set(u * 9, u * 7, 0); d.scale.setScalar(1.3); d.updateMatrix();
      this.iShot.setMatrixAt(ns, d.matrix); this.iShot.setColorAt(ns, _c.setRGB(4, 2, 1)); this.iShotCore.setMatrixAt(ns, d.matrix); this.iShotCore.setColorAt(ns, _c.setRGB(3, 0.5, 0.2)); ns++;
      if (dt > 0) this.fx.add.spawn(d.position.x, d.position.y, d.position.z, 0, 0, 0, 0.3, 0.7, 0, 0xff6a2a, 2, 0, 0);
    }
    for (const [m, n] of [[this.iZap, nz], [this.iRound, nr], [this.iShot, ns], [this.iShotCore, ns]]) { m.count = n; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  }

  drawZones() {
    const g = this.game, now = g.host.now, live = new Set();
    const put = (id, kind, fn) => { live.add(id); let m = this.zones.get(id); if (!m) { m = new THREE.Mesh(this.zoneGeo, zoneMat(kind)); m.renderOrder = 3; m.userData.fresh = true; this.zones.set(id, m); this.scene.add(m); } fn(m, m.material.uniforms); };
    for (const z of g.w.zones) {
      put(z.id, z.kind === ZK.LINE ? 1 : 0, (m, u) => {
        const after = now - z.at;
        u.u.value = Math.min(1, Math.max(0, (now - z.t0) / (z.at - z.t0)));
        u.hit.value = after > 0 ? Math.max(0, 1 - after * 4) : 0;
        m.visible = after < 0.25 && !(after > 0 && !z.dmg);
        if (after > 0 && !m.userData.done) { m.userData.done = 1;
          if (z.lob) { this.fx.burst(z.x, 0.4, z.z, 0xff6a2a, 22, { sp: 10, up: 1.2, life: 0.5, size: 0.8 }); this.fx.puff(z.x, 0.5, z.z, 0x4a4050, 6, { sp: 3, size: 1.6 }); this.fx.ring(z.x, 0.2, z.z, 0xff6a2a, 0.5, z.r + 0.5, 0.3, { k: 3 }); this.addShake(0.12); }
          else if (z.kind === ZK.LINE && z.dmg) { this.fx.beam(z.x, 1.2, z.z, z.x2, 1.2, z.z2, 0xff3d8a, 1.6, 0.45, 3); this.addShake(0.35); } }
        if (z.kind === ZK.LINE) { const dx = z.x2 - z.x, dz = z.z2 - z.z, L = Math.hypot(dx, dz); m.position.set(z.x + dx / 2, 0.06, z.z + dz / 2); m.rotation.y = -Math.atan2(dz, dx); m.scale.set(L / 2, 1, z.r); u.asp.value = L / (2 * z.r); if (!z.dmg) u.c.value.setRGB(1, 0.35, 0.1); }
        else { m.position.set(z.x, 0.06, z.z); m.scale.setScalar(z.r); if (z.lob) u.c.value.setRGB(1, 0.4, 0.08); }
      });
    }
    for (const [id, v] of this.foes) if (v.spawnU >= 0) put('s' + id, 0, (m, u) => { m.position.set(v.x, 0.06, v.z); m.scale.setScalar(v.f.r * 1.5 + 0.3); u.u.value = v.spawnU; u.c.value.setRGB(0.75, 0.2, 1.6); });
    for (const q of g.w.players.values()) if (q.down && g.w.squad) put('r' + q.id, 0, (m, u) => { m.position.set(q.x, 0.07, q.z); m.scale.setScalar(T.reviveRadius); u.u.value = q.rev || 0.02; u.c.value.setRGB(0.2, 1.4, 0.7); });
    for (const [id, m] of this.zones) if (!live.has(id)) { this.scene.remove(m); m.material.dispose(); this.zones.delete(id); }
  }

  drawProps(dt) {
    const g = this.game, w = g.w, t = this.time, a = g.arena;
    // relays
    while (this.relays.length > w.relays.length) this.actors.remove(this.relays.pop());
    w.relays.forEach((r, i) => {
      let m = this.relays[i];
      if (!m) { m = new THREE.Group(); const body = mesh(relayGeo(false), this.common); const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshBasicMaterial()); tip.position.y = 3.1; const ring = new THREE.Mesh(new THREE.RingGeometry(T.manualHackRadius - 0.12, T.manualHackRadius, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false })); ring.rotation.x = -H; ring.position.y = 0.06; m.add(body, tip, ring); this.actors.add(m); this.relays.push(m); }
      const [body, tip, ring] = m.children; m.position.set(r.x, 0, r.z);
      if (m.userData.on !== r.done) { m.userData.on = r.done; body.geometry = relayGeo(r.done); tip.material.color.set(r.done ? 0x6dffc4 : 0xff3df0).multiplyScalar(3); ring.material.color.copy(tip.material.color); ring.visible = !r.done; }
      tip.rotation.y = t * 2; tip.position.y = 3.1 + Math.sin(t * 3 + i) * 0.15;
    });
    // circuit floor
    if (a.gaps.length || this.sc.links.length) {
      a.gaps.forEach((gp, i) => {
        let m = this.couplers[i];
        if (!m) { m = new THREE.Group(); m.add(mesh(couplerGeo(false), this.common)); const A = a.pads[gp.a], B = a.pads[gp.b]; m.rotation.y = -Math.atan2(B.z - A.z, B.x - A.x); m.position.set(gp.x, 0, gp.z); this.actors.add(m); this.couplers.push(m); }
        const on = !!(w.closed & (1 << i)), c = m.children[0];
        c.geometry = couplerGeo(on); c.position.set(0, on ? -0.2 : 0.25 + Math.sin(t * 4 + i) * 0.12, 0); c.rotation.y = on ? 0 : Math.sin(t * 2 + i) * 0.5 + 1.2;
      });
      this.sc.pads.forEach((p, i) => { const u = p.material.uniforms; u.uOn.value = Math.max(0, u.uOn.value - dt * 2.2) ; u.uLive.value = 0.12; });
      for (const l of this.sc.links) { const on = w.closed & (1 << l.gap); l.hot = Math.max(0, (l.hot || 0) - dt * 2.2); if (on) l.mat.color.setRGB(1.6 + l.hot, 0.7 + l.hot * 1.5, 0.2 + l.hot * 2.5); else l.mat.color.setRGB(0.16, 0.1, 0.1); }
    }
    // pickups
    while (this.picks.length < g.pickups.length) { const m = new THREE.Mesh(pickupGeo('cell'), this.common); this.actors.add(m); this.picks.push(m); }
    this.picks.forEach((m, i) => { const k = g.pickups[i]; m.visible = !!k && (k.t < T.pickupLifeSec - 3 || Math.sin(t * 20) > 0); if (!k) return; m.geometry = pickupGeo(k.kind); m.position.set(k.x, 0.7 + Math.sin(t * 5 + i) * 0.15 + Math.max(0, 1 - k.t * 3) * 1.5, k.z); m.rotation.y = t * 3 + i; });
    // beam preview
    const show = g.beam && g.world.sci === 'light' && !g.p.down && g.fighting() && !this.cine?.clean && g.cd.surge <= 0.3;
    const n = show ? g.beam.pts.length - 1 : 0;
    while (this.preview.length < n) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 4; this.scene.add(m); this.preview.push(m); }
    this.preview.forEach((m, i) => {
      m.visible = i < n; if (i >= n) return;
      const [p, q] = [g.beam.pts[i], g.beam.pts[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      m.position.set(p[0], 1.2, p[1]); m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]); m.scale.set(L, 1, g.beam.hit ? 0.16 : 0.07);
      m.material.color.set(g.beam.hit ? 0xffd890 : 0x8a80c0); m.material.opacity = g.beam.hit ? 0.55 + Math.sin(t * 10) * 0.2 : 0.3;
    });
  }

  ambient(dt) {
    if (dt <= 0 || this.q === 0) return;
    const fx = this.fx; this.ambT = (this.ambT || 0) + dt * 14 * fx.mul;
    while (this.ambT > 1) {
      this.ambT--;
      const x = fx.rr(-24, 24), z = fx.rr(-16, 14);
      switch (this.wi) {
        case 0: fx.add.spawn(x, fx.rr(0.5, 4), z, fx.rr(0.2, 1), fx.rr(-0.1, 0.3), fx.rr(-0.3, 0.3), 4, 0.22, 0.1, 0xfff0a0, 1.6, 0, 0); break;
        case 1: fx.add.spawn(x, fx.rr(0, 2), z, fx.rr(-0.5, 0.5), fx.rr(1, 2.5), 0, 3, 0.2, 0, 0xff9a40, 2.5, 0, 0); break;
        case 2: if (x > 8) fx.add.spawn(x, 0, z, fx.rr(-0.5, 0.5), fx.rr(1.5, 3), 0, 3, 0.25, 0, 0xff6a1a, 3, 0, 0); else for (let i = 0; i < 2; i++) fx.smoke.spawn(x - 6 + i * 9, 10, z, 1, -2.2, 0.3, 4.5, 0.16, 0.16, 0xffffff, 1, 0, 0, 0.9); break;
        default: fx.add.spawn(x, fx.rr(0.2, 5), z, 0, fx.rr(0.2, 0.7), 0, 3.5, 0.25, 0, fx.r() < 0.5 ? 0xc08bff : 0x8fe3ff, 2.2, 0, 0);
      }
    }
  }

  // ------------------------------------------------------------ camera
  drawCamera(dt) {
    const g = this.game, p = g.p, cam = this.cam, asp = cam.aspect;
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt); this.kick = Math.max(0, this.kick - dt * 3);
    if (this.cine) {
      const c = this.cine; cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(_v.set(...c.at)); if (c.roll) cam.rotateZ(c.roll);
      if (cam.fov !== (c.fov || 45)) { cam.fov = c.fov || 45; cam.updateProjectionMatrix(); }
      this.applyShake(0.5); this.sc.sky.position.copy(cam.position); return;
    }
    // Fit roughly the arena width on landscape; follow more tightly on portrait.
    const portrait = asp < 1;
    const fitW = portrait ? 14 : T.camFitW * Math.min(1.15, Math.max(0.8, asp / 1.78)), visH = fitW / asp;
    const fov = portrait ? 50 : T.camFov;
    let dist = (visH / 2) / Math.tan((fov * Math.PI) / 360) * (portrait ? 0.95 : 1.08);
    dist = Math.max(portrait ? 20 : 22, Math.min(dist, 46));
    const boss = g.w.bossId && this.foes.get(g.w.bossId);
    if (boss) dist *= 1.18;
    let tx = p.x, tz = p.z;
    if (F.lookAhead) { tx += (p.vx / T.moveSpeed) * T.camLookAhead * this.settings.motion; tz += (p.vz / T.moveSpeed) * T.camLookAhead * 0.7 * this.settings.motion; }
    const th = boss || this.foes.get(g.lock);
    if (th) { const wgt = boss ? 0.42 : T.camThreatWeight; tx += (th.x - tx) * wgt; tz += (th.z - tz) * wgt; }
    const halfVis = (dist * Math.tan((fov * Math.PI) / 360)) * asp;
    const lx = Math.max(0, T.arenaHalfW + 2 - halfVis), lz = portrait ? 9 : 6;
    tx = Math.max(-lx, Math.min(lx, tx)); tz = Math.max(-lz - (boss ? 3 : 0), Math.min(lz, tz)) + (portrait ? 4.5 : boss ? -1 : 0.8);
    if (this.snapCam) { this.look.set(tx, 0, tz); this.dist = dist; this.snapCam = false; }
    this.look.x += (tx - this.look.x) * damp(T.camFollow, dt); this.look.z += (tz - this.look.z) * damp(T.camFollow, dt); this.dist += (dist - this.dist) * damp(2, dt);
    const pitch = ((portrait ? 60 : T.camPitchDeg) * Math.PI) / 180;
    cam.position.set(this.look.x, Math.sin(pitch) * this.dist, this.look.z + Math.cos(pitch) * this.dist);
    cam.up.set(0, 1, 0); cam.lookAt(this.look);
    const f2 = fov + (F.fovKick ? this.kick * T.fovKickDeg * 0.5 * this.settings.motion : 0);
    if (Math.abs(cam.fov - f2) > 0.01) { cam.fov = f2; cam.updateProjectionMatrix(); }
    this.applyShake(1);
    this.sc.sky.position.copy(cam.position);
  }
  applyShake(k) {
    const s = this.trauma * this.trauma * this.settings.shake * k; if (s < 1e-4) return;
    const t = this.time * 38, n = i => Math.sin(t + i * 12.9) * 0.6 + Math.sin(t * 1.73 + i * 7.1) * 0.4;
    this.cam.translateX(n(1) * s * T.shakeMaxM); this.cam.translateY(n(2) * s * T.shakeMaxM); this.cam.rotateZ(n(3) * s * T.shakeMaxDeg * Math.PI / 180);
  }
  // world → css pixels
  project(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.cam);
    out.x = (_v.x * 0.5 + 0.5) * this.w; out.y = (-_v.y * 0.5 + 0.5) * this.h; out.vis = _v.z < 1 && _v.z > -1; return out;
  }
  // css pixels → ground plane
  unproject(sx, sy, h = 0.8) {
    _v.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position).normalize();
    const t = (h - this.cam.position.y) / _v.y; if (t < 0) return null;
    return [this.cam.position.x + _v.x * t, this.cam.position.z + _v.z * t];
  }
}
