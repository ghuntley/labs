// Draws a Shift: owns the scene, the actors, loose coal and the camera.
import * as THREE from 'three';
import { Engine, loadTextures } from './engine.js';
import { World, groundAt } from './world.js';
import { Faces } from './faces.js';
import { Fx } from './fx.js';
import { Miner } from './miner.js';
import { PackModel } from './frame.js';
import { lumpGeometry } from './lumps.js';
import { buildSigns } from './signs.js';
import { makeLight, QUALITY } from './light.js';
import * as M from '../mine.js';
import { T, F, clamp, damp, mix, wrap, smooth } from '../tuning.js';
import { decode, SHAPES, rng, hash } from '../coal.js';
import { slotWork, claimable } from '../pit.js';
import { makePack, place, findSpot } from '../pack.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function createView(canvas, quality, settings) {
  const tex = await loadTextures(QUALITY[quality].tex, quality === 'high' ? 8 : quality === 'minimal' ? 1 : 4);
  return new View(canvas, quality, tex, settings);
}

// A plausible load for someone whose packing we cannot see.
function fakePack(kg, seed) {
  const tier = kg > 60 ? 3 : kg > 44 ? 2 : kg > 28 ? 1 : 0, p = makePack(tier), r = rng(seed);
  let left = kg / 2.6, guard = 0;
  while (left > 1.5 && guard++ < 20) {
    const opts = SHAPES.filter((s) => s.n <= Math.max(2, Math.min(6, left + 1)));
    const sh = opts[Math.floor(r() * opts.length)], s = findSpot(p, sh.id);
    if (!s) break;
    place(p, sh.id | ((seed % 3) << 6) | ((guard & 15) << 11), s.o, s.x, s.y); left -= sh.n;
  }
  return p;
}

export class View {
  constructor(canvas, quality, tex, settings) {
    this.settings = settings;
    this.e = new Engine(canvas, quality, tex);
    this.cam = this.e.camera;
    this.world = new World(this.e);
    buildSigns(this.e, this.world);
    this.faces = new Faces(this.e);
    this.fx = new Fx(this.e);
    this.lamp = makeLight(0, 0, 0, 0xffe4c4, 9, 22, { outer: 0.72, inner: 0.93, volK: 0.35 });
    this.e.rig.moving = [this.lamp];
    this.me = null; this.coat = -1;
    this.mates = new Map();
    this.drops = new Map();
    this.yaw = 0; this.pitch = 0.12; this.camPos = V(); this.camLook = V(); this.orbitT = 9; this.dist = T.camDistM;
    this.trauma = 0; this.kick = 0; this.fov = T.fovDeg;
    this.mode = 'follow'; this.blend = 1;
    this.override = null;
    this.needle = 0; this.needleV = 0; this.needleT = 0;
    this.time = 0; this.dripT = 0; this.rumbleT = 20;
    this.lod = this.e.q.cheap ? 0.5 : this.e.q.maxL >= 5 ? 0.8 : 0.6;
    this.ground = (x, z) => M.floorAt(x, z);
    this.exposure = 1.7;
    this.held = null;
    this.ray = new THREE.Raycaster();
    this.tmp = V();
    this.flying = [];
    this.shadows();
  }

  // soft contact shadows
  shadows() {
    const n = 48, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.blobs = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float r=length(vUv); gl_FragColor=vec4(0,0,0,.6*smoothstep(1.,.1,r)); }',
    }), n);
    this.blobs.frustumCulled = false; this.blobs.renderOrder = 1; this.blobs.count = 0;
    this.e.scene.add(this.blobs);
    this.bm = new THREE.Matrix4();
  }
  blob(x, y, z, s) {
    if (this.blobs.count >= 48) return;
    this.blobs.setMatrixAt(this.blobs.count++, this.bm.makeScale(s, 1, s).setPosition(x, y + 0.04, z));
  }

  actor(coat, tier = 0, hero = false) {
    const m = new Miner(this.e, coat, { lod: hero && this.lod >= 0.8 ? 1 : Math.min(0.7, this.lod), tier, fill: hero ? 0.03 : 0.025 });
    m.pack = new PackModel(m.mat, m.mat, this.e.q.cheap ? 2 : hero ? 4 : 3);
    m.back.add(m.pack.group);
    m.lamp = hero ? this.lamp : makeLight(0, 0, 0, 0xffdcb4, 5, 14, { outer: 0.75, inner: 0.93, volK: 0.6 });
    m.dyn.own = m.lamp;
    if (!hero) this.e.rig.moving.push(m.lamp);
    m.carryMesh = new THREE.Mesh(new THREE.BufferGeometry(), m.mat); m.carryMesh.visible = false; m.carry.add(m.carryMesh);
    m.st = { swing: 0, wrench: 0 };
    return m;
  }
  drop(m) {
    const i = this.e.rig.moving.indexOf(m.lamp);
    if (i > 0) this.e.rig.moving.splice(i, 1);
    m.dispose(this.e);
  }
  setCoat(coat, tier) {
    if (this.me && coat === this.coat) { this.me.setTier(tier); return; }
    if (this.me) this.me.dispose(this.e);
    this.coat = coat; this.me = this.actor(coat, tier, true);
    if (!this.loose) {
      const g = new THREE.Group(); this.looseDyn = this.e.addDynamic(g, { r: 1 });
      this.loose = new PackModel(this.looseDyn.mat()); g.add(this.loose.group); g.visible = false;
    }
  }
  reset(game) {
    for (const m of this.mates.values()) this.drop(m);
    this.mates.clear();
    for (const d of this.drops.values()) this.e.removeDynamic(d.dyn);
    this.drops.clear();
    for (const f of this.flying) f.m.removeFromParent();
    this.flying = [];
    this.fx.clear();
    this.yaw = game.p.yaw; this.pitch = 0.12; this.snap = true; this.trauma = 0;
    if (this.me) this.me.first = true;
    this.needleT = this.needle = this.needleV = 0; this.falls = []; this.timers = [];
  }
  resize(w, h, fixed) { this.e.resize(w, h, fixed); this.w = w; this.h = h; }

  // ------------------------------------------------------------ events from the simulation
  onFx(type, d, g) {
    if (!this.me) return;
    const fx = this.fx, p = g.p, shake = (a) => (this.trauma = Math.min(1, this.trauma + a));
    switch (type) {
      case 'hit': {
        const s = M.SLOTS[d.slot], f = M.FACES[s.face];
        const good = d.q === 'clean' || d.q === 'perfect';
        const pw = d.q === 'weak' ? 0.3 : d.q === 'perfect' ? 1.3 : good ? 1 : 0.65;
        const at = { x: d.x + f.nx * 0.22, y: d.y, z: d.z + f.nz * 0.22 };
        fx.impact(at, { x: f.nx, y: 0.1, z: f.nz }, pw, f.y, { sparks: d.cleat || d.grade === 3 ? (good ? 12 : 5) : d.q === 'perfect' ? 6 : 0 });
        this.faces.strike(d.slot, g.hew ? g.hew.u : s.u, g.hew ? g.hew.v : s.v, pw);
        shake(0.12 + pw * 0.2); this.kick = pw;
        if (d.frac > 0.6 && Math.random() < 0.5) fx.trickle(at.x + f.nx * 0.4, f.y + f.h, at.z + f.nz * 0.4, f.y, 5);
        break;
      }
      case 'glance': fx.impact(d, { x: d.nx, y: 0, z: d.nz }, 0.5, d.y - 1, { rock: true, sparks: 16 }); shake(0.25); break;
      case 'break': {
        const s = M.SLOTS[d.slot], f = M.FACES[s.face];
        if (Math.hypot(s.x - this.cam.position.x, s.z - this.cam.position.z) > 30) break;
        fx.impact({ x: s.x + f.nx * 0.15, y: s.y, z: s.z + f.nz * 0.15 }, { x: f.nx, y: 0, z: f.nz }, 2.2, f.y);
        fx.cloud(s.x + f.nx * 0.4, s.y - 0.3, s.z + f.nz * 0.4, 1.1, 12);
        fx.trickle(s.x + f.nx * 0.6, f.y + f.h, s.z + f.nz * 0.6, f.y, 14);
        (this.falls ||= []).push({ x: s.x, y: s.y, z: s.z, dx: s.dx, dz: s.dz, t: this.time, f });
        if (d.mine) { shake(0.6); this.kick = 1.6; }
        break;
      }
      case 'creak': { const s = M.SLOTS[d.slot], f = M.FACES[s.face]; fx.impact({ x: s.x + f.nx * 0.1, y: s.y - 0.2, z: s.z + f.nz * 0.1 }, { x: f.nx, y: 0, z: f.nz }, 0.3, f.y); this.faces.strike(d.slot, s.u, s.v, 0.5); shake(0.08); break; }
      case 'wrench': if (g.hew) { this.me.st.wrench = d.side; const s = M.SLOTS[g.hew.slot]; if (s) { const f = M.FACES[s.face]; fx.impact({ x: s.x + f.nx * 0.2, y: s.y, z: s.z + f.nz * 0.2 }, { x: f.nx, y: 0, z: f.nz }, 0.25, f.y); } } shake(0.1); break;
      case 'matehit': if (Math.hypot(d.x - this.cam.position.x, d.z - this.cam.position.z) < 22) fx.impact({ x: d.x + d.nx * 0.2, y: d.y, z: d.z + d.nz * 0.2 }, { x: d.nx, y: 0, z: d.nz }, 0.5, M.floorAt(d.x + d.nx, d.z + d.nz)); break;
      case 'step': {
        const y = p.y;
        if (d.surf === M.SURF.water) { this.world.ripple(d.x, d.z, 0.6 + d.kg / 40); fx.splash(d.x, y, d.z, 0.6 + d.kg / 50); }
        else if (d.surf === M.SURF.mud) fx.splash(d.x, y, d.z, 0.4, [0.12, 0.09, 0.06]);
        else if (d.kg > 15 || d.surf === M.SURF.rubble) fx.puff(d.x, y + 0.08, d.z, { vx: fx.r(0.2), vy: 0.12, vz: fx.r(0.2), s0: 0.08, s1: 0.4, life: 1.4, a: 0.13 });
        break;
      }
      case 'fall':
        shake(0.7); fx.cloud(p.x, p.y, p.z, 1, 10, [0.36, 0.33, 0.3]);
        for (const s of d.spilled) (this.falls ||= []).push({ x: p.x, y: p.y + 1.2, z: p.z, dx: s.x, dz: s.z, t: this.time, toss: true });
        break;
      case 'split': case 'knap': { const y = M.floorAt(d.x, d.z); fx.impact({ x: d.x, y: y + 0.15, z: d.z }, { x: 0, y: 1, z: 0 }, type === 'split' ? 1.4 : 0.8, y, { rock: type === 'knap' }); shake(0.25); break; }
      case 'effort':
        if (d.kind === 'split' || d.kind === 'knap') { const y = M.floorAt(d.x, d.z); fx.impact({ x: d.x, y: y + 0.15, z: d.z }, { x: 0, y: 1, z: 0 }, 0.35, y, { rock: d.kind === 'knap', sparks: 4 }); }
        if (d.kind === 'heave') fx.puff(d.x, M.floorAt(d.x, d.z) + 0.1, d.z, { vy: 0.2, s0: 0.1, s1: 0.5, life: 1.5, a: 0.15 });
        break;
      case 'setdown': fx.cloud(p.x, p.y, p.z, 0.6, 5); break;
      case 'shoulder': shake(0.15 + d.kg / 150); break;
      case 'unload': {
        this.toss(d.code, V(p.x, p.y + 1.3, p.z), V(4.95 + fx.r(0.2), 1.0, 0.2 + fx.r(0.4)));
        this.needleT += d.kg; this.needleHold = 0;
        break;
      }
      case 'paid': this.needleHold = 3; break;
      case 'lurch': shake(0.08); break;
    }
  }
  toss(code, a, b) {
    const m = new THREE.Mesh(lumpGeometry(code, 3), this.me.mat);
    m.scale.setScalar(M.CELL_M * 0.8);
    this.e.scene.add(m);
    this.flying.push({ m, a, b, t: 0 });
  }

  // ------------------------------------------------------------ per frame
  look(dx, dy) {
    this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.45, 0.9);
    if (dx || dy) this.orbitT = 0;
  }

  heroState(g, dt) {
    const p = g.p, m = this.me, st = m.st;
    Object.assign(st, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed, stride: p.stride, load: g.ratio, lean: p.lean, stoop: p.stoop, effort: p.effort, tired: 1 - p.wind / 100, steady: p.steady,
      ground: this.ground, strideM: mix(T.strideM, T.loadedStrideM, clamp(g.ratio)) * 1.25, charge: 0, rest: 0, fast: false, tremble: 0, lever: 0, k: 0, lookY: 0, lookP: 0, fallSide: p.fallSide, wave: Math.max(0, (st.wave || 0) - dt) });
    st.packW = g.dropped ? 0 : m.pack.width;
    let carry = -1;
    st.wrench *= Math.exp(-8 * dt);
    switch (g.mode) {
      case 'hew': {
        const h = g.hew, f = M.FACES[h.face];
        // the point stays where it bit until the pick is drawn back
        if (h.phase === 'down' || !st.bit || (h.phase !== 'recover' && h.phase !== 'lodged' && h.phase !== 'hang') || (h.phase === 'recover' && h.t > (h.rec || 0.5) * 0.5)) st.bit = [h.u, h.v];
        const [bu, bv] = st.bit;
        const wx = f.x + f.rx * bu + f.nx * 0.28 - p.x, wz = f.z + f.rz * bu + f.nz * 0.28 - p.z;
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
        st.aimX = wx * c - wz * s; st.aimZ = -(wx * s + wz * c); st.aimY = f.y + h.v - p.y;
        st.mode = 'hew';
        st.restK ??= 1;
        let restT = 0;
        if (h.phase === 'lift') { st.mode = 'lift'; st.charge = 0.25 + 0.75 * (1 - (1 - h.charge) ** 2); st.tremble = h.over > 0 ? 1 + h.over * 2 : 0; st.fast = true; st.restK = Math.min(st.restK, 1 - h.charge * 4); }
        else if (h.phase === 'down') { const u = clamp(h.t / T.downswingSec); st.charge = (0.25 + 0.75 * h.from) * (1 - u * u); st.fast = true; }
        else if (h.phase === 'recover') { const u = h.t / (h.rec || 0.5); st.charge = u < 0.25 ? 0.04 * Math.sin(u * 12) + 0.04 : 0.25 * smooth(0.25, 1, u); restT = u > 0.6 ? 0.6 : 0; st.fast = u < 0.3; }
        else if (h.phase === 'lodged') st.mode = 'lodged';
        else if (h.phase === 'hang') { st.mode = h.lever > 0 || h.t < 0.6 ? 'lever' : 'hew'; st.lever = h.lever; restT = st.mode === 'hew' ? 1 : 0; }
        else { restT = 1; st.charge = 0.25; }
        st.restK = h.phase === 'lift' || h.phase === 'down' ? Math.max(0, st.restK - dt * 8) : mix(st.restK, restT, damp(h.phase === 'ready' ? 5 : 9, dt));
        if (st.mode === 'lever' || st.mode === 'lodged') st.restK = 0;
        st.rest = clamp(st.restK);
        break;
      }
      case 'task': {
        const k = g.task, u = clamp(k.t / k.dur);
        st.k = u;
        st.mode = { heave: 'heave', shoulder: 'heave', setdown: 'heave', unload: 'weigh', drink: 'drink', helpup: 'kneel', split: 'kneel', knap: 'kneel', sharpen: 'grind' }[k.kind];
        if (k.kind === 'setdown') st.k = 1 - u * 0.6;
        if (k.kind === 'heave') { carry = k.f.code; st.k = u; }
        if (k.kind === 'unload') { const it = g.topItem(); if (it) carry = it.code; }
        break;
      }
      case 'pack': st.mode = 'pack'; break;
      case 'fall': st.mode = g.modeT < T.fallSec ? 'fall' : 'idle'; break;
      default: st.mode = g.act === 'carry' ? 'carry' : g.act;
        if (g.mode !== 'walk') st.mode = 'idle';
        if (g.helping) { const o = g.mates.find((q) => q.id === g.helping); if (o) st.helpSide = ((o.x - p.x) * Math.cos(p.yaw) - (o.z - p.z) * Math.sin(p.yaw)) > 0 ? 1 : -1; }
        if (p.idle > 6) st.lookY = Math.sin(this.time * 0.4) * 0.6 * smooth(6, 8, p.idle);
    }
    this.carry(m, carry);
    return st;
  }
  carry(m, code) {
    m.carryMesh.visible = code >= 0;
    if (code >= 0 && m.carryCode !== code) {
      m.carryCode = code; m.carryMesh.geometry = lumpGeometry(code, 4);
      const sh = SHAPES[decode(code).shape], k = Math.min(M.CELL_M * 0.75, 0.5 / sh.w);
      m.carryMesh.scale.setScalar(k); m.carryMesh.rotation.set(-1.1, 0, 0);
      m.st.holdW = clamp((sh.w * k) / 2, 0.12, 0.26);
    }
  }

  mateState(m, o, dt, g) {
    const st = m.st;
    const sp = o.speed || 0;
    Object.assign(st, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: sp, stride: o.stride || 0, load: (o.kg || 0) / 36, lean: o.lean || 0, stoop: o.stoop || 0, effort: o.kg > 10 ? 0.6 : 0.2, tired: 0.3,
      ground: this.ground, strideM: 0.75, rest: 0, fast: false, lever: 0, k: 0, lookY: 0, lookP: 0, tremble: 0, fallSide: o.id % 2 ? 1 : -1, wave: Math.max(0, (st.wave || 0) - dt), charge: 0 });
    st.packW = m.pack.tier >= 0 ? m.pack.width : 0.5;
    st.mt = st.lastAct === o.act ? (st.mt || 0) + dt : 0; st.lastAct = o.act;
    let carry = -1;
    const lump = o.lump ?? (o.load && o.load.length ? o.load[o.load.length - 1] : 4 | ((o.id % 16) << 11));
    switch (o.act) {
      case 'hew': case 'lift': case 'lever': {
        // find the face they are working
        let f = null, bd = 4;
        for (const q of M.FACES) { const d = Math.hypot(q.x - o.x, q.z - o.z); if (d < bd) { bd = d; f = q; } }
        if (!f) { st.mode = 'kneel'; break; }
        let c;
        if (o.ai) { const ph = (o.swing || 0) % 1; c = ph < 0.55 ? 0.25 + 0.75 * (ph / 0.55) : ph < 0.62 ? 1 - (ph - 0.55) / 0.07 : 0.25 * smooth(0.75, 1, ph); st.fast = ph > 0.5 && ph < 0.7; }
        else {
          if (o.act === 'lift') st.mc = Math.min(1, (st.mc || 0.25) + dt * 1.1); else st.mc = Math.max(0, (st.mc || 0) - dt * 9);
          if (o.act === 'hew' && st.mt > 0.4) st.mc = mix(st.mc, 0.25, damp(5, dt));
          c = st.mc; st.fast = true; st.rest = o.act === 'hew' ? smooth(0.8, 1.6, st.mt) : 0;
        }
        const s = o.slot >= 0 ? M.SLOTS[o.slot] : null;
        const u = s ? s.u : (o.x - f.x) * f.rx + (o.z - f.z) * f.rz + 0.35, v = s ? s.v : f.district === 3 ? 0.75 : 1.2;
        const wx = f.x + f.rx * u + f.nx * 0.2 - o.x, wz = f.z + f.rz * u + f.nz * 0.2 - o.z, cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
        st.aimX = wx * cy - wz * sy; st.aimZ = clamp(-(wx * sy + wz * cy), 0.5, 1.4); st.aimY = v;
        st.mode = o.act === 'lever' ? 'lever' : 'hew'; st.charge = clamp(c); st.lever = o.act === 'lever' ? (st.mt % 1.5) / 1.5 : 0;
        break;
      }
      case 'heave': st.mode = 'heave'; st.k = (st.mt % 2.2) / 2.2; carry = lump; break;
      case 'weigh': st.mode = 'weigh'; st.k = (st.mt % 1.3) / 1.3; carry = lump; break;
      case 'drink': st.mode = 'drink'; st.k = clamp(st.mt / 1.8); break;
      case 'help': {
        st.mode = sp > 0.1 || o.helping ? 'help' : 'idle';
        const t = o.helping === g.seat ? g.p : g.mates.find((q) => q.id === o.helping);
        if (t) st.helpSide = ((t.x - o.x) * Math.cos(o.yaw) - (t.z - o.z) * Math.sin(o.yaw)) > 0 ? 1 : -1;
        break;
      }
      default: st.mode = o.act;
        if (o.act === 'idle' || o.act === 'rest') {
          const dx = g.p.x - o.x, dz = g.p.z - o.z;
          if (Math.hypot(dx, dz) < 5) st.lookY = clamp(wrap(Math.atan2(-dx, -dz) - o.yaw), -1.1, 1.1);
        }
    }
    this.carry(m, carry);
    return st;
  }

  placeLamp(m, k = 1, on = 1) {
    const l = m.lamp;
    l.x = m.lampPos.x; l.y = m.lampPos.y; l.z = m.lampPos.z;
    // steady the beam a little against head bob
    if (!m.ld || m.first) m.ld = m.lampDir.clone(); else m.ld.lerp(m.lampDir, 0.25).normalize();
    l.dx = m.ld.x; l.dy = m.ld.y; l.dz = m.ld.z; l.k = k; l.on = on;
  }

  syncDrops(g, dt) {
    const seen = new Set(), cp = this.cam.position;
    this.falls = (this.falls || []).filter((f) => this.time - f.t < 3);
    for (const d of g.world.drops) {
      const [id, code, xc, zc] = d, x = xc / 100, z = zc / 100;
      seen.add(id);
      let o = this.drops.get(id);
      if (o && o.code !== code) { this.e.removeDynamic(o.dyn); this.drops.delete(id); o = null; }
      if (!o) {
        if (Math.hypot(x - cp.x, z - cp.z) > 40) continue;
        const grp = new THREE.Group(), dyn = this.e.addDynamic(grp, { r: 0.6, bakeK: 2, fill: 0.02 });
        const mat = dyn.mat(), mesh = new THREE.Mesh(lumpGeometry(code, this.e.q.cheap ? 3 : 5), mat);
        const k = M.CELL_M * 0.85, r = rng(hash(id, code));
        mesh.scale.set(k, k, k * 1.5);
        mesh.rotation.order = 'YXZ'; mesh.rotation.set(-Math.PI / 2 + 0.12, r() * 6.28, 0);
        grp.add(mesh);
        const y = Math.max(groundAt(x, z), M.floorAt(x, z) - 0.05) + mesh.geometry.userData.thick * k * 1.2;
        o = { id, code, dyn, grp, mesh, mat, x, y, z, t: 9, from: null, r: 0.25 + SHAPES[decode(code).shape].n * 0.04 };
        const fi = this.falls.findIndex((f) => Math.hypot(f.dx - x, f.dz - z) < 0.5);
        if (fi >= 0) { o.from = this.falls.splice(fi, 1)[0]; o.t = 0; o.spin = (r() - 0.5) * 8; o.rx = mesh.rotation.x; }
        grp.position.set(x, y, z);
        this.drops.set(id, o);
      }
      o.grp.visible = Math.hypot(x - cp.x, z - cp.z) < 40;
      if (!o.grp.visible) continue;
      let lift = 0;
      if (o.from && o.t < 1) {
        const f = o.from, dur = f.toss ? 0.5 + Math.hypot(f.x - x, f.z - z) * 0.25 : 0.75;
        o.t = Math.min(1, o.t + dt / dur);
        const u = o.t;
        if (f.toss) {
          const e = 1 - (1 - u) ** 2;
          o.grp.position.set(mix(f.x, x, e), mix(f.y, o.y, Math.min(1, u * 2.2)) + Math.abs(Math.sin(u * Math.PI * 3)) * 0.25 * (1 - u) + (u > 0.45 ? (M.floorAt(mix(f.x, x, e), mix(f.z, z, e)) - M.floorAt(x, z)) : 0), mix(f.z, z, e));
          o.mesh.rotation.x = o.rx + (1 - e) * o.spin;
        } else {
          // tip out of the face, drop, bounce once
          const a = clamp(u / 0.6), b = clamp((u - 0.6) / 0.4);
          const hx = mix(f.x + f.f.nx * 0.15, x, a * 0.85 + b * 0.15), hz = mix(f.z + f.f.nz * 0.15, z, a * 0.85 + b * 0.15);
          const hy = a < 1 ? mix(f.y, o.y, a * a) + Math.sin(a * Math.PI) * 0.12 : o.y + Math.sin(b * Math.PI) * 0.1;
          o.grp.position.set(hx, hy, hz);
          o.mesh.rotation.x = mix(0, o.rx, a);
          if (a >= 1 && !o.landed) { o.landed = true; this.fx.cloud(x, o.y - 0.1, z, 0.8, 8); this.onLand?.(o, g); if (Math.hypot(x - g.p.x, z - g.p.z) < 4) this.trauma = Math.min(1, this.trauma + 0.3); }
        }
      } else {
        const held = g.task && g.task.kind === 'heave' && g.task.f.id === id;
        o.mesh.visible = !held;
        if (g.task && (g.task.kind === 'split' || g.task.kind === 'knap') && g.task.f.id === id) lift = Math.sin(this.time * 50) * 0.004;
        o.grp.position.set(x + lift, o.y, z);
      }
      const foc = g.focus && g.focus.kind === 'lump' && g.focus.id === id;
      const mine = claimable(d, g.seat, g.clock);
      const gl = (foc ? 0.10 : mine && d[4] === g.seat ? 0.035 : 0.012) * (0.75 + 0.25 * Math.sin(this.time * 3 + id)) * (this.override ? 0 : 1);
      if (mine) o.mat.uniforms.uGlow.value.setRGB(gl * 1.0, gl * 0.72, gl * 0.4); else o.mat.uniforms.uGlow.value.setRGB(gl * 0.3, gl * 0.5, gl);
      this.blob(o.grp.position.x, o.y - 0.08, o.grp.position.z, o.r * 2.6);
    }
    for (const [id, o] of this.drops) if (!seen.has(id)) { this.e.removeDynamic(o.dyn); this.drops.delete(id); }
  }

  frame(g, dt, inp = {}) {
    this.time += dt;
    const S = this.settings, p = g.p;
    this.setCoat(g.coat ?? 0, g.save.pick);
    this.fx.flash = S.flash; this.faces.flashK = S.flash; this.e.flickerK = S.flash;
    if (this.world.works !== g.works) this.world.setWorks(g.works);
    this.blobs.count = 0;

    // hero
    const me = this.me;
    me.pack.set(g.pack);
    me.pack.group.visible = !g.dropped;
    const st = this.heroState(g, dt);
    me.root.visible = !this.hideHero;
    me.update(st, dt);
    // the load rides a little loose on the back
    me.pack.group.rotation.z = mix(me.pack.group.rotation.z, -(p.lean) * 0.12 + Math.sin(p.stride * Math.PI) * 0.015 * clamp(g.ratio), damp(10, dt));
    const lampK = [1, 1.35, 1.75][g.save.lamp] || 1;
    this.lamp.outer = [0.74, 0.68, 0.6][g.save.lamp]; this.lamp.range = 16 + lampK * 6;
    if (g.mode === 'hew') { // look straight at the work so the beam sits on it
      const h = g.hew, f = M.FACES[h.face];
      this.tmp.set(f.x + f.rx * h.u - me.lampPos.x, f.y + h.v - me.lampPos.y, f.z + f.rz * h.u - me.lampPos.z).normalize();
      me.lampDir.lerp(this.tmp, 0.8).normalize();
    } else if (g.mode === 'walk') {
      // bias the beam toward where the camera looks, as a player expects
      this.tmp.set(-Math.sin(p.yaw), -0.16 - this.pitch * 0.25, -Math.cos(p.yaw)).normalize();
      me.lampDir.lerp(this.tmp, 0.6).normalize();
    }
    this.placeLamp(me, lampK * (g.mode === 'hew' ? 0.55 : 1) * (this.lampScale ?? 1), this.hideHero ? 0 : 1);
    if (!this.hideHero) this.blob(p.x, p.y, p.z, 1.1);
    this.looseDyn.obj.visible = !!g.dropped;
    if (g.dropped) {
      this.loose.set(g.pack);
      this.looseDyn.obj.position.set(g.dropped.x, M.floorAt(g.dropped.x, g.dropped.z) + 0.02 - this.loose.inner.position.y, g.dropped.z);
      this.looseDyn.obj.rotation.set(-0.25, g.dropped.yaw + Math.PI, 0, 'YXZ');
    }

    // mates
    const seen = new Set();
    for (const o of g.mates) {
      seen.add(o.id);
      let m = this.mates.get(o.id);
      if (!m) { m = this.actor(o.coat ?? o.id % 8, o.id % 3); this.mates.set(o.id, m); }
      const far = Math.hypot(o.x - this.cam.position.x, o.z - this.cam.position.z);
      m.root.visible = far < 45;
      m.lamp.on = far < 30 ? 1 : 0;
      if (!m.root.visible) continue;
      const bucket = Math.round((o.kg || 0) / 6);
      if (o.pack) m.pack.set(o.pack);
      else if (m.bucket !== bucket) { m.bucket = bucket; m.pack.set(fakePack(bucket * 6, o.id * 7 + 1 + (o.trips || 0))); }
      // distant figures animate at a lower rate
      m.acc = (m.acc || 0) + dt;
      if (far > 18 && (m.skip = !m.skip) && !m.first) continue;
      m.update(this.mateState(m, o, m.acc, g), m.acc); m.acc = 0;
      this.placeLamp(m, 1, 1);
      if (far < 20) this.blob(o.x, o.y, o.z, 1.1);
    }
    for (const [id, m] of this.mates) if (!seen.has(id)) { this.drop(m); this.mates.delete(id); }

    this.syncDrops(g, dt);
    this.blobs.instanceMatrix.needsUpdate = true;

    // faces
    let focus = null;
    if (g.mode === 'hew' && g.hew) {
      const h = g.hew, sl = h.slot >= 0 ? g.world.slots[h.slot] : null;
      const under = g.slotUnder(h.u, h.v);
      const c = sl && sl[1] > 1 && F.cleat ? g.cleat(h.slot) : null;
      focus = { face: h.face, slot: h.slot, u: h.u, v: h.v, cleat: c, r: g.cleatR, lever: h.phase === 'hang' ? h.lever : 0, valid: under >= 0,
        onCleat: !!c && Math.hypot(c.u - h.u, c.v - h.v) <= g.cleatR, reticle: !this.override && h.phase !== 'hang' && h.phase !== 'lodged', frac: sl ? 1 - sl[1] / slotWork(h.slot, sl[0]) : 0 };
      if (this.override && !this.override.glint) focus.cleat = null;
    }
    this.faces.sync(g.world, this.cam.position, dt, focus);
    this.faces.aim(focus, g.world);

    // gates, scale, grindstone, cage
    for (const G of this.world.gates) {
      const by = (o, r) => Math.hypot(o.x - G.g.x, o.z - G.g.z) < r;
      const open = (g.rank >= M.DISTRICTS[G.g.district].rank && by(p, G.open > 0.5 ? 9 : 5)) || g.mates.some((o) => by(o, 3.5));
      if (open && !G.wasOpen && by(p, 8)) this.onGate?.(G.g);
      G.wasOpen = open;
      G.open = mix(G.open, open ? 1 : 0, this.snap ? 1 : damp(2.5, dt));
      G.pivot.rotation.y = G.open * 1.75;
    }
    if (this.needleHold > 0) { this.needleHold -= dt; if (this.needleHold <= 0) this.needleT = 0; }
    this.needleV += ((this.needleT - this.needle) * 60 - this.needleV * 7) * Math.min(dt, 0.03); this.needle += this.needleV * Math.min(dt, 0.03);
    this.world.setNeedle(Math.max(0, this.needle));
    if (g.task && g.task.kind === 'sharpen') {
      this.world.grind.mesh.rotation.z -= dt * 9;
      if (Math.random() < 0.5) { const s = M.STATIONS.stone; this.fx.sparks({ x: s.x + 0.25, y: 1.08, z: s.z - 0.08 }, { x: 0.3, y: 0.2, z: 0.9 }, 2); }
    }
    for (const f of this.flying) {
      f.t += dt / 0.45; const u = Math.min(1, f.t);
      f.m.position.lerpVectors(f.a, f.b, u); f.m.position.y += Math.sin(u * Math.PI) * 0.5; f.m.rotation.x += dt * 8;
      if (u >= 1) { f.m.removeFromParent(); this.fx.cloud(f.b.x, f.b.y, f.b.z, 0.6, 5); }
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    this.world.cage.obj.position.y = this.cageY || 0;

    // ambience
    this.dripT -= dt;
    if (this.dripT < 0 && this.world.drips.length) {
      this.dripT = 0.25 + Math.random() * 0.5;
      const d = this.world.drips[Math.floor(Math.random() * this.world.drips.length)];
      if (Math.hypot(d[0] - this.cam.position.x, d[2] - this.cam.position.z) < 16) {
        this.fx.puff(d[0], d[1] + 2.3, d[2], { kind: 2, vy: -1, g: 9.8, drag: 0, s0: 0.05, s1: 0.07, life: 0.62, a: 0.8, col: [0.8, 0.8, 0.8] });
        later(this, 0.6, () => { this.world.ripple(d[0], d[2], 0.5); this.onDrip?.(d); });
      }
    }
    if (this.timers) { for (const t of this.timers) if ((t.t -= dt) <= 0) t.f(); this.timers = this.timers.filter((t) => t.t > 0); }

    this.camera(g, dt, inp);

    // lights that feed the dust
    const cp = this.cam.position, ls = [];
    if (this.lamp.on) ls.push(this.lamp);
    const near = this.e.rig.fixed.filter((l) => l.on > 0).map((l) => [Math.hypot(l.x - cp.x, l.y - cp.y, l.z - cp.z), l]).filter((e) => e[0] < 16).sort((a, b) => a[0] - b[0]);
    for (const e of near) { if (ls.length >= 4) break; ls.push(e[1]); }
    this.fx.update(dt, ls);

    // eye adaptation: open up in the dark headings, stop down at pit bottom
    const b = this.e.rig.bounce(cp.x, cp.z), lum = b[0] + b[1] + b[2];
    const target = (this.exposure * clamp(1.3 - lum * 2.5, 0.85, 1.3)) * (S.bright || 1);
    this.exp = this.exp === undefined || this.snap ? target : mix(this.exp, target, damp(1.5, dt));
    if (this.e.post) {
      const u = this.e.post.u;
      u.uExp.value = this.exp * (this.expK || 1);
      const distress = Math.max(p.winded ? 0.5 + 0.2 * Math.sin(this.time * 5) : 0, g.mode === 'fall' ? 0.6 * (1 - clamp(g.modeT / 3)) : 0, smooth(0.6, 1, Math.abs(p.lean)) * 0.5);
      this.hurt = mix(this.hurt || 0, this.override ? 0 : distress, damp(6, dt));
      u.uHurt.value = this.hurt * 0.8;
      u.uVig.value = 0.7 + (1 - p.wind / 100) * 0.25;
      this.blur = mix(this.blur || 0, this.menuBlur ? 1 : 0, damp(8, dt));
      u.uFade.value = (this.fade ?? 1) * (1 - this.blur * 0.45);
      u.uGrain.value = 0.03 * (S.grain ?? 1);
    }
    this.snap = false;
    this.e.render(dt);
  }

  camera(g, dt, inp) {
    const p = g.p, cam = this.cam, S = this.settings;
    if (this.override) {
      const o = this.override;
      cam.position.copy(o.pos); cam.up.set(0, 1, 0); cam.lookAt(o.look);
      if (o.roll) cam.rotateZ(o.roll);
      this.applyShake(dt, o.shake ?? 0.5);
      if (cam.fov !== o.fov) { cam.fov = o.fov; cam.updateProjectionMatrix(); }
      return;
    }
    const aspect = cam.aspect, portrait = aspect < 1;
    let fovT = T.fovDeg + (portrait ? 14 : 0);
    const pos = V(), look = V();
    let k = T.camFollowK;
    this.orbitT += dt;

    if (g.mode === 'hew' && g.hew) {
      const h = g.hew, f = M.FACES[h.face];
      const su = h.slot >= 0 ? M.SLOTS[h.slot].u : 0, sv = h.slot >= 0 ? M.SLOTS[h.slot].v : 1.2;
      this.hf = this.hf && this.hf.face === h.face ? this.hf : { face: h.face, u: su, v: sv };
      if (h.slot >= 0) { this.hf.u = mix(this.hf.u, su, damp(3, dt)); this.hf.v = mix(this.hf.v, sv, damp(3, dt)); }
      const low = f.district === 3;
      const at = (u, v, out) => V(f.x + f.rx * u + f.nx * out, f.y + v, f.z + f.rz * u + f.nz * out);
      const cu = this.hf.u;
      if (portrait) { pos.copy(at(Math.min(1.5, cu + 1.0), low ? 1.1 : 2.0, 3.0)); look.copy(at(cu - 0.15, this.hf.v - (low ? 0.3 : 0.45), 0)); fovT = 64; }
      else { const edge = clamp((cu - 0.4) / 0.8); pos.copy(at(Math.min(1.38, cu + 1.05), low ? 1.05 : clamp(this.hf.v + 0.4 + edge * 0.25, 1.5, 2.0), 2.35 + edge * 0.45)); look.copy(at(cu - 0.22 - edge * 0.1, this.hf.v - (low ? 0.05 : 0.12), 0.2)); fovT = 55 + edge * 3; }
      k = 5;
      this.yaw = wrap(this.yaw + wrap(Math.atan2(f.nx, f.nz) - this.yaw) * damp(3, dt));
      this.camMode = 'hew';
    } else {
      if (this.camMode === 'hew') { this.camMode = 'follow'; this.settle = 1; }
      // drift back behind a walking miner
      if (F.camAuto && S.autoCam !== false && p.speed > 0.4 && this.orbitT > T.camAutoDelaySec && g.mode === 'walk' && (inp.mz ?? 0) > -0.3) {
        const diff = wrap(p.yaw - this.yaw);
        if (Math.abs(diff) < 2.2) this.yaw = wrap(this.yaw + diff * damp(T.camAutoK * (inp.touch ? 1.3 : Math.abs(inp.mx || 0) > 0.5 ? 0.35 : 0.8), dt));
      }
      const stoop = p.stoop, fallen = g.mode === 'fall' ? 1 : 0;
      this.fallK = mix(this.fallK || 0, fallen, damp(3, dt));
      const task = g.mode === 'task' || g.mode === 'pack' ? 1 : 0;
      this.taskK = mix(this.taskK || 0, task, damp(2.5, dt));
      const hgt = T.camHeightM - stoop * 0.6 - this.fallK * 0.7 - this.taskK * 0.25 + clamp(g.ratio - 0.8, 0, 0.6) * 0.1;
      const lean = this.fallK * (p.fallSide || 1) * 1.0;
      const pivot = V(p.x + Math.cos(p.yaw) * lean, p.y + hgt, p.z - Math.sin(p.yaw) * lean);
      if (lean) { const c = M.collide({ x: pivot.x, z: pivot.z }, 0.45); pivot.x = c.x; pivot.z = c.z; }
      if (!this.piv || this.snap) this.piv = pivot.clone();
      this.piv.x = pivot.x; this.piv.z = pivot.z; this.piv.y = mix(this.piv.y, pivot.y, damp(10, dt));
      const cpch = Math.cos(this.pitch), dir = V(Math.sin(this.yaw) * cpch, Math.sin(this.pitch), Math.cos(this.yaw) * cpch);
      const right = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      let want = T.camDistM + clamp(g.ratio, 0, 1.4) * 0.35 + (portrait ? 0.6 : 0) - this.taskK * 0.5 - stoop * 0.5;
      const shoulder = (portrait ? 0.25 : T.camShoulderM) * (1 - this.fallK);
      // keep out of the rock
      const ceil = (q) => { const d = M.sdf(q.x, q.z), rf = M.roofAt(q.x, q.z); return M.floorAt(q.x, q.z) + Math.min(rf - 0.42, rf < 2 ? 1.08 : 9) - Math.max(0, d + 1.0) * 0.3; };
      const clearAt = (q, m = 0.42) => M.sdf(q.x, q.z) <= -m && q.y > M.floorAt(q.x, q.z) + 0.25 && q.y < ceil(q);
      let sh = shoulder;
      const side = V();
      for (let i = 0; i < 6; i++) { side.copy(this.piv).addScaledVector(right, sh); if (clearAt(side, 0.3)) break; sh *= 0.6; }
      this.sh = this.snap ? sh : mix(this.sh ?? sh, sh, damp(sh < (this.sh ?? 0) ? 12 : 3, dt));
      side.copy(this.piv).addScaledVector(right, this.sh);
      let free = want;
      const q = V();
      // Under a low roof the boom slides along beneath the timbers instead of collapsing.
      // On inclines the boom rides parallel to the floor.
      const fl0 = M.floorAt(p.x, p.z);
      const duck = (v) => {
        const fl = M.floorAt(v.x, v.z);
        v.y += clamp(fl - fl0, -1.2, 1.2) * 0.85;
        if (stoop > 0.05 || M.roofAt(v.x, v.z) < 2.2) v.y = Math.min(v.y, ceil(v) - 0.03);
        else v.y = clamp(v.y, fl + 0.3, Math.max(fl + 0.35, ceil(v) - 0.03));
        return v;
      };
      for (let s = 0.2; s <= want + 0.01; s += 0.15) { duck(q.copy(side).addScaledVector(dir, s)); if (!clearAt(q)) { free = Math.max(0.3, s - 0.2); break; } }
      this.dist = this.snap ? free : free < this.dist ? mix(this.dist, free, damp(18, dt)) : mix(this.dist, free, damp(2.5, dt));
      duck(pos.copy(side).addScaledVector(dir, this.dist));
      // dip beneath the ventilation duct
      let dip = 0;
      for (let s = 0.5; s <= 1.01; s += 0.25) { q.copy(side).lerp(pos, s); if (this.world.inDuct(q.x, q.y, q.z)) dip = Math.max(dip, pos.y - (M.floorAt(pos.x, pos.z) + 1.7)); }
      this.dip = this.snap ? dip : mix(this.dip || 0, dip, damp(dip > (this.dip || 0) ? 10 : 3, dt));
      pos.y -= this.dip;
      look.copy(side).addScaledVector(dir, -4);
      look.y += clamp(M.floorAt(look.x, look.z) - fl0, -1.2, 1.2) * 0.45 * (1 - stoop);
      // when squeezed, rise and look over the helmet
      const tight = clamp(1 - this.dist / 1.6);
      pos.y += tight * 0.25 * (1 - stoop);
      if (stoop > 0.05) look.y = mix(look.y, Math.max(look.y, side.y - 0.6), stoop);
      this.me.root.visible = !this.hideHero && this.dist > 0.55;
      if (F.headBob && S.bob > 0 && g.mode === 'walk') {
        const a = T.bobM * S.bob * clamp(p.speed / 1.5) * (0.6 + g.ratio);
        pos.y += Math.sin(p.stride * Math.PI * 2) * a; look.y += Math.sin(p.stride * Math.PI * 2) * a * 0.5;
      }
      fovT -= clamp(g.ratio - 0.5, 0, 1) * 4 * (S.bob > 0 ? 1 : 0);
    }
    this.settle = Math.max(0, (this.settle || 0) - dt * 1.2);
    if (this.snap || !this.inited) { this.camPos.copy(pos); this.camLook.copy(look); this.inited = true; this.fov = fovT; }
    else if (this.camMode === 'hew' || this.settle > 0) {
      const kk = damp(this.camMode === 'hew' ? k : 6 + (1 - this.settle) * 30, dt);
      this.camPos.lerp(pos, kk); this.camLook.lerp(look, kk);
    } else { this.camPos.copy(pos); this.camLook.copy(look); }
    this.fov = mix(this.fov, fovT, damp(4, dt));
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camLook);
    if (S.bob > 0) cam.rotateZ(-p.lean * 0.05 * S.bob);
    this.applyShake(dt, 1);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  applyShake(dt, k) {
    this.trauma = Math.max(0, this.trauma - dt * T.shakeDecayPerSec);
    this.kick = Math.max(0, this.kick - dt * 8);
    const s = this.trauma * this.trauma * (this.settings.shake ?? 1) * k, t = this.time * 38;
    if (s > 0.0001) {
      const n = (o) => Math.sin(t + o) * 0.6 + Math.sin(t * 1.73 + o * 2) * 0.4;
      this.cam.translateX(n(1) * T.shakeMaxM * s); this.cam.translateY(n(4) * T.shakeMaxM * s);
      this.cam.rotateZ(n(7) * T.shakeMaxRad * s); this.cam.rotateX(n(9) * T.shakeMaxRad * 0.6 * s);
    }
  }

  // Screen helpers
  project(x, y, z, out = {}) {
    const v = this.tmp.set(x, y, z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.behind = v.z > 1; out.vis = !out.behind && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    return out;
  }
  // Where on the current face a screen point falls.
  pickFace(g, sx, sy) {
    if (!g.hew) return null;
    const f = M.FACES[g.hew.face];
    this.ray.setFromCamera({ x: (sx / this.w) * 2 - 1, y: -(sy / this.h) * 2 + 1 }, this.cam);
    const n = V(f.nx, 0, f.nz), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, V(f.x + f.nx * 0.34, f.y, f.z + f.nz * 0.34));
    const hit = this.ray.ray.intersectPlane(pl, V());
    if (!hit) return null;
    return { u: (hit.x - f.x) * f.rx + (hit.z - f.z) * f.rz, v: hit.y - f.y };
  }
}
function later(view, t, f) { (view.timers ||= []).push({ t, f }); }
