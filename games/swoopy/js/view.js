// Scene, camera direction and the bridge from simulation state to pictures.
import { THREE, V3 } from './kit.js';
import { U, setMood } from './light.js';
import { makeSky } from './sky.js';
import { buildWorld, districtX, LANES, KERB, ROAD_Y } from './world.js';
import { Post } from './post.js';
import { Parts } from './parts.js';
import { Magpie } from './bird.js';
import { Particles, Trail, Decals } from './fx.js';
import { anim, drawPerson, drawProp, drawCassowary, lookOf } from './people.js';
import { T, ARC } from './tuning.js';
import { CAST, PLUMAGE } from './cast.js';
import { clamp, mix } from './course.js';
import { threatening, launchVelocity } from './sim.js';

export const QUALITY = {
  low: { ratio: 1, maxPx: 700e3, shadow: 0, cards: 3, density: 0.35, post: false, cardShadows: false, octaves: 3, aa: false, fx: 0.5 },
  medium: { ratio: 1.5, maxPx: 1.5e6, shadow: 1024, cards: 5, density: 0.65, post: false, cardShadows: false, octaves: 4, aa: true, fx: 0.8 },
  high: { ratio: 2, maxPx: 3.7e6, shadow: 2048, cards: 8, density: 1, post: true, cardShadows: true, octaves: 5, aa: false, fx: 1 },
};

const BIRD_Z = 0.35, BIRD_S = 1.45;
const groundY = z => (z > KERB ? ROAD_Y : 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = u => u * u * (3 - 2 * u);
const R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

export function laneZ(p) {
  const c = CAST[p.kind];
  if (c.ride === 'road') return LANES[4];
  if (c.ride === 'moto') return LANES[3];
  if (c.ride) return 0.35;
  return LANES[p.lane % 3];
}

export class View {
  constructor(canvas, level = 'high', opts = {}) {
    this.canvas = canvas; this.level = level; this.q = QUALITY[level] ?? QUALITY.high; this.opts = opts;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!opts.preserve });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.2, 3000);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    if (this.q.shadow) {
      this.sun.castShadow = true;
      const s = this.sun.shadow; s.mapSize.set(this.q.shadow, this.q.shadow);
      Object.assign(s.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 5, far: 110 });
      s.bias = -0.0005; s.normalBias = 0.035;
    }
    this.scene.add(this.sun, this.sun.target);
    this.sky = makeSky(this.q.octaves); this.scene.add(this.sky);
    this.world = buildWorld(this.scene, this.q);
    if (this.q.post && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'))) this.post = new Post(r, 4);
    this.parts = new Parts(this.scene, 1400, this.q.shadow > 0);
    this.soft = new Particles(this.scene, 700, false);
    this.glow = new Particles(this.scene, 700, true);
    this.decals = new Decals(this.scene, 128);
    this.hero = null; this.setPlumage(0);
    this.rivals = new Map();
    this.anims = new Map(); this.debris = [];
    this.scale = 1; this.time = 0; this.trauma = 0; this.hurtK = 0; this.flashK = 0; this.kick = 0; this.speedK = 0;
    this.cx = 0; this.cy = 0; this.originX = 0; this.snap = true;
    this.comfort = { shake: 1, flash: 1, motion: 1 };
    this.v = V3(); this.v2 = V3(); this.look = V3();
    this.moteT = 0; this.fade = 1;
    this.resize();
  }

  setPlumage(i) {
    if (this.plumage === i && this.hero) return;
    this.plumage = i;
    if (this.hero) { this.scene.remove(this.hero.root); if (this.hero.scarf) { this.scene.remove(this.hero.scarf); this.hero.scarf.geometry.dispose(); } }
    const L = PLUMAGE[i] ?? PLUMAGE[0];
    this.hero = new Magpie(L).attach(this.scene);
    if (!this.trails) this.trails = [0, 1, 2].map(k => new Trail(this.scene, 0xffffff, 48, k === 2 ? 0.5 : 0.09, k === 2 ? 0.35 : 0.55));
    this.trails[0].color(0xffffff, 0.9); this.trails[1].color(0xffffff, 0.9); this.trails[2].color(L.scarf, 0.35);
  }

  resize(w = innerWidth, h = innerHeight) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    const ratio = this.opts.ratio ?? Math.max(0.5, Math.min(devicePixelRatio || 1, this.q.ratio, Math.sqrt(this.q.maxPx / (this.w * this.h))) * this.scale);
    this.r.setPixelRatio(ratio); this.r.setSize(this.w, this.h, false);
    const v = this.r.getDrawingBufferSize(new THREE.Vector2());
    this.post?.size(v.x, v.y);
    this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
  }

  reset() {
    this.anims.clear(); this.debris.length = 0; this.soft.clear(); this.glow.clear();
    for (const t of this.trails) t.reset();
    for (const r of this.rivals.values()) { r.bird.show(false); r.trail.reset(); }
    this.trauma = this.hurtK = this.flashK = this.kick = this.speedK = 0;
    this.snap = true; this.hero.fresh = true; this.hero.tumble = 0;
  }

  mood(i, j, t, cx) {
    const ex = setMood(i, j, t);
    this.exposure = ex;
    if (this.post) this.post.u.exposure.value = ex; else this.r.toneMappingExposure = ex * 0.6;
    // Snap the shadow camera to coarse steps to limit shimmering.
    const tgt = this.sun.target.position.set(Math.round(cx / 2) * 2, 0, -3);
    this.sun.position.copy(tgt).addScaledVector(U.uSunDir.value, 55);
    this.sun.target.updateMatrixWorld();
  }

  // ---------- events ----------
  animOf(p) { let a = this.anims.get(p.id); if (!a) this.anims.set(p.id, (a = anim(p))); return a; }
  wx(x, z = 0) {
    // Keep actors in other lanes visually over their simulation x.
    if (this.cine) return this.originX + x;
    const d = this.camDist || 16;
    return this.camX0 + (this.originX + x - this.camX0) * ((d - z) / d);
  }

  burst(x, y, z, n, f) { n = Math.max(1, Math.round(n * this.q.fx)); for (let i = 0; i < n; i++) f(i, n); }

  feathers(x, y, z, n, power = 1, c = 0xffffff) {
    this.burst(x, y, z, n, () => this.soft.add({ x, y, z, vx: R(-4, 4) * power, vy: R(-1, 5) * power, vz: R(-2, 2) * power, drag: 3.2, grav: 2.2, flut: 5, life: R(1.2, 2.2), s: R(0.05, 0.08), asp: 2.6, shape: 2, c, rot: R(6), floor: 0.03 }));
  }
  puff(x, y, z, n, c = 0xe8dcc8, s = 0.4, sp = 1.5) {
    this.burst(x, y, z, n, () => this.soft.add({ x: x + R(-0.2, 0.2), y, z: z + R(-0.2, 0.2), vx: R(-sp, sp), vy: R(0.2, 1.2), vz: R(-0.5, 0.5), drag: 2.5, life: R(0.5, 0.9), s: s * 0.5, s1: s * 1.4, a: 0.5, c }));
  }
  sparks(x, y, z, n, c, sp = 6, k = 3) {
    this.burst(x, y, z, n, () => { const a = R(6.283), v = R(0.4, 1) * sp; this.glow.add({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: R(-1, 1), drag: 4, grav: 3, life: R(0.25, 0.5), s: 0.05, s1: 0.01, asp: 4, shape: 1, c, k, align: true }); });
  }
  stars(x, y, z, n, c = 0xffd040) {
    this.burst(x, y, z, n, i => { const a = (i / n) * 6.283 + R(0.5); this.glow.add({ x, y, z: z + 0.3, vx: Math.cos(a) * 3.5, vy: Math.sin(a) * 3.5 + 1, drag: 4, life: R(0.4, 0.7), s: R(0.14, 0.24), s1: 0.02, shape: 3, c, k: 2.2, vr: R(-8, 8) }); });
  }
  ring(x, y, z, c, s = 1.6, k = 2) { this.glow.add({ x, y, z, life: 0.35, s: 0.2, s1: s, shape: 4, c, k, a: 0.9 }); }

  drop(p, a, kind, dir) {
    if (!kind) return;
    const L = lookOf(p), z = laneZ(p), x = this.wx(p.x, z);
    a.lost = true;
    if (kind === 'cap' || kind === 'hat' || kind === 'tub') a.hatless = true;
    const add = (k, o = {}) => this.debris.push({ k, L, x: x + (o.dx || 0), y: o.y ?? 1.3, z: z + 0.2, vx: dir * R(1, 3.5) + R(-1, 1), vy: R(3.5, 6), vz: R(0.2, 1.6), rx: 0, rz: 0, vr: R(-12, 12), life: 0, c: o.c, s: o.s || 1 });
    if (kind === 'groceries') for (let i = 0; i < 7; i++) add('groc', { dx: -0.9, y: 1, c: [0xffffff, 0x4a8a2a, 0xffa020, 0xe8c080, 0xd0202a, 0x3a8ae0, 0xffe040][i], s: i });
    else if (kind === 'letters' || kind === 'tickets') {
      for (let i = 0; i < 10; i++) this.soft.add({ x, y: 1.3, z: z + 0.3, vx: R(-3, 3) + dir * 2, vy: R(2, 6), vz: R(-1, 1.5), drag: 2.5, grav: 3, flut: 6, life: R(1.5, 2.5), s: 0.08, asp: 1.5, shape: 5, c: 0xffffff, rot: R(6), floor: groundY(z) + 0.03 });
    } else add(kind, { y: a.hatless ? 1.95 : 1.25 });
    if (kind === 'coffee' || kind === 'pie' || kind === 'bottle') {
      const c = kind === 'coffee' ? 0x8a5a30 : kind === 'pie' ? 0xd0202a : 0x80d8ff;
      for (let i = 0; i < 10; i++) this.soft.add({ x, y: 1.4, z: z + 0.3, vx: R(-2, 2) + dir * 1.5, vy: R(1, 5), vz: R(-1, 1), grav: 14, life: 0.7, s: R(0.03, 0.06), shape: 5, c });
    }
    if (this.debris.length > 40) this.debris.splice(0, this.debris.length - 40);
  }

  event(e, g) {
    const F = T.feel, p = e.id !== undefined ? g.people.find(q => q.id === e.id) : null;
    const a = p && this.animOf(p), z = p ? laneZ(p) : BIRD_Z, x = e.x !== undefined ? this.wx(e.x, z) : 0;
    const shake = k => { this.trauma = Math.min(1, this.trauma + k); };
    switch (e.type) {
      case 'swoop':
        this.hero.squash = F.squashRatio; this.kick = 1;
        this.ring(x, e.y, BIRD_Z, 0xffffff, 0.9, 0.4);
        this.feathers(x, e.y, BIRD_Z, 2, 0.5);
        break;
      case 'pull':
        this.hero.squash = -F.squashRatio;
        this.burst(x, e.y, BIRD_Z, 8, () => this.glow.add({ x: x + R(-0.5, 0.5), y: e.y, z: BIRD_Z + R(-0.5, 0.5), vx: e.dir * R(0, 3), vy: R(-5, -2), drag: 3, life: 0.35, s: 0.04, asp: 6, shape: 6, a: 0.5, align: true }));
        break;
      case 'hit': {
        if (a) { a.flinch = this.time; a.dir = e.dir; a.react = (a.react + 1 + (e.chain % 2)) % 4; this.drop(p, a, e.drop, e.dir); }
        const big = e.ambush ? 2 : 1 + Math.min(e.chain, 6) * 0.15;
        this.stars(x, e.y, z, Math.round(5 * big), e.ambush ? 0xff7a30 : e.perfect ? 0x7af0ff : 0xffd040);
        this.ring(x, e.y, z + 0.4, e.ambush ? 0xff8a30 : 0xfff0c0, 1.0 * big, 1.0);
        this.sparks(x, e.y, z + 0.3, 6 * big, 0xffc860, 6 * big);
        this.hero.squash = -0.12; this.hero.peck = 1;
        shake(e.ambush ? F.traumaAmbush : F.traumaHit * (0.6 + e.chain * 0.15));
        if (e.ambush) { this.flashK = 0.12; this.kick = 1.5; }
        break;
      }
      case 'hurt':
        if (a) a.whack = this.time;
        this.feathers(x, e.y, BIRD_Z, 26, 1.4);
        this.sparks(x, e.y, BIRD_Z, 16, 0xff5030, 8);
        this.ring(x, e.y, BIRD_Z, 0xff4020, 2.6, 2.5);
        shake(F.traumaHurt); this.hurtK = 1; this.hero.tumble = 1;
        break;
      case 'splat':
        if (a) { a.splat = true; a.flinch = this.time; a.react = 1; this.drop(p, a, e.drop, 1); this.stars(x, e.y + 0.2, z, 6, 0xffffff); }
        for (let i = 0; i < 10; i++) this.soft.add({ x, y: Math.max(0.1, e.y), z: z + 0.1, vx: R(-2.5, 2.5), vy: R(1, 4), vz: R(-1, 1), grav: 14, life: 0.6, s: R(0.04, 0.08), shape: 5, c: 0xffffff });
        if (e.kind === 'cassowary') { this.ring(x, 2.4, 1, 0xffd040, 4, 3); this.stars(x, 2.4, 1, 16); }
        break;
      case 'bowl':
        if (a) { a.bowled = this.time; a.dir = 1; a.flinch = this.time - 0.2; this.drop(p, a, e.drop, 1); }
        this.stars(x, 1.5, z, 6, 0xff8a40); this.puff(x, 0.3, z, 5); shake(0.25);
        break;
      case 'cassowary': shake(0.5); this.kick = 1.5; break;
      case 'points':
        if (e.kind === 'streak' || e.kind === 'jackpot') { this.stars(x, e.y, BIRD_Z, 12, 0xffc020); this.ring(x, e.y, BIRD_Z, 0xffc020, 3, 2); }
        if (e.kind === 'shave') this.ring(x, e.y - 0.6, BIRD_Z, 0x60e0ff, 2, 2);
        break;
      case 'transit': this.anims.clear(); this.debris.length = 0; break;
      case 'arrive': this.anims.clear(); break;
    }
  }

  // A rival clipped someone: show it without touching our own run.
  rivalHit(g, id, dir) {
    const p = g.people.find(q => q.id === id); if (!p) return;
    const a = this.animOf(p);
    if (this.time - a.flinch < 1) return;
    a.flinch = this.time; a.dir = dir || 1; a.react = (a.react + 1) % 4; a.soft = true;
  }

  // ---------- camera ----------
  frame() {
    const asp = this.cam.aspect;
    // Fit the arena width on landscape; on portrait keep people a readable size and pan.
    const fov = asp < 1 ? mix(50, 44, clamp((asp - 0.45) / 0.55)) : 36;
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * asp;
    const halfW = asp >= 1.3 ? T.arena.viewHalfM : mix(4.4, T.arena.viewHalfM, clamp((asp - 0.5) / 0.8));
    const halfH = 4.9;
    const d = Math.max(halfW / th, halfH / tv);
    return { fov, d, halfW: d * th, halfH: d * tv, tv };
  }

  direct(g, dt) {
    const F = T.feel, b = g.bird, fr = this.frame(), mo = this.comfort.motion;
    const slack = Math.max(0, T.arena.viewHalfM - fr.halfW);
    const swoop = b.state === 'swoop';
    let tx, ty = 0;
    if (slack > 0.3) {
      // Portrait: look toward where the next (or current) swoop is headed.
      const ahead = b.state === 'hover' ? b.x + b.dir * (fr.halfW - 1.15) : b.x + b.dir * 1.8;
      tx = clamp(ahead, -slack - 0.3, slack + 0.3);
    } else tx = b.x * 0.12 * mo + (swoop ? b.dir * F.camLeadM * 0.5 * mo : 0);
    if (swoop) ty = -F.camDropM * clamp((T.arena.perchYM - b.y) / T.flight.dropM) * mo;
    if (this.snap) { this.cx = tx; this.cy = ty; }
    const k = slack > 0.3 ? 4.5 : F.camFollowPerSec;
    this.cx = damp(this.cx, tx, k, dt); this.cy = damp(this.cy, ty, 3, dt);

    const sp = swoop ? Math.hypot(b.vx, b.vy) : g.transit ? 14 : 0;
    this.speedK = damp(this.speedK, g.transit ? 0.8 : swoop ? clamp((sp - F.speedFxFromMps + 3) / (F.speedFxFullMps - F.speedFxFromMps + 3)) * (b.vy < 2 ? 1 : 0.5) : 0, 6, dt);
    this.kick = damp(this.kick, 0, F.fovEasePerSec, dt);

    // Vertical placement: keep the road just above the bottom edge.
    const portrait = clamp((1.2 - this.cam.aspect) / 0.7);
    // On tall screens sit the street just above the thumb buttons.
    const floor = mix(-1.6, -Math.max(2.2, (fr.halfH * 2 * 150) / this.h), portrait);
    const centreY = fr.halfH > 4.8 ? floor + fr.halfH : 3.55;
    let d = fr.d, lift = 0, orbit = 0;
    if (g.transit) { const u = Math.sin(clamp((g.t - g.transit.at) / g.transit.dur) * Math.PI); d += u * 5 * mo; lift = u * 2.5 * mo; orbit = -u * 5 * mo; }
    this.camDist = fr.d; this.camX0 = this.originX + this.cx;
    const cam = this.cam;
    cam.fov = fr.fov + (this.kick * F.fovKickDeg * 0.6 + this.speedK * F.fovKickDeg) * mo;
    // Lens shift instead of tilting up, so tall frames keep a natural horizon.
    const aimY = Math.min(centreY, 4.2), shift = centreY - aimY;
    const ex = this.camX0 + orbit + this.cx * 0.25 * (slack > 0.3 ? 0 : 1), ey = aimY + 0.9 + lift + this.cy + portrait * 1.6;
    cam.position.set(ex, ey, d);
    this.look.set(this.camX0, aimY + this.cy * 0.6 + lift * 0.3, 0);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    this.shift = shift / (2 * fr.halfH);
    this.applyShake(dt);
  }

  applyShake(dt) {
    const F = T.feel;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.comfort.shake, t = this.time * 38;
    if (s > 0.0001) {
      this.cam.position.x += (Math.sin(t) + Math.sin(t * 1.7 + 1)) * 0.5 * s * F.shakeM;
      this.cam.position.y += (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.3)) * 0.5 * s * F.shakeM;
      this.cam.rotateZ(Math.sin(t * 0.9) * s * F.shakeRollRad);
    }
    this.cam.updateProjectionMatrix();
    if (this.shift && !this.cine) { const c = this.cam; c.projectionMatrix.elements[9] += this.shift * 2; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
    this.cam.updateMatrixWorld();
  }

  // ---------- per frame ----------
  draw(g, dt, o = {}) {
    this.time += dt;
    const t = this.time, b = g.bird;
    // travel between districts
    let di = g.district, dj = g.district, mu = 0;
    this.originX = districtX(g.district);
    if (g.transit) {
      const u = clamp((g.t - g.transit.at) / g.transit.dur);
      di = g.transit.from; dj = g.transit.to; mu = smooth(u);
      this.originX = mix(districtX(di), districtX(dj), mu);
    }
    this.cine = !!o.camera;
    if (o.camera) { this.camDist = 16; this.camX0 = this.originX; o.camera(this, dt); this.speedK = damp(this.speedK, o.speed ?? 0, 8, dt); this.applyShake(dt); }
    else this.direct(g, dt);
    this.mood(di, dj, mu, this.cine ? this.look.x : this.originX);
    U.uRecede.value = o.recede ?? (this.cine ? 0.3 : 1);
    for (const c of this.world.chunks) if (c.near) c.g.visible = Math.abs(c.x - this.look.x) < 75 || this.cine;

    const B = this.parts, D = this.decals;
    B.begin(); D.begin();
    const shadows = !this.q.shadow;

    // hero
    const hb = this.hero, at = o.heroAt, hx = at ? at.x : this.wx(b.x, BIRD_Z), hz = at ? at.z : BIRD_Z;
    const down = g.over && g.mode !== 'race' || g.t < g.groundedUntil;
    hb.tumble = Math.max(0, hb.tumble - dt * 1.6); hb.peck = Math.max(0, (hb.peck || 0) - dt * 5);
    let hy = at ? at.y : b.y, spin = hb.tumble > 0 ? smooth(hb.tumble) * 6.283 : 0;
    if (down) { this.downT = (this.downT || 0) + dt; hy = Math.max(0.5, b.y - this.downT * this.downT * 6); spin = this.downT * 9 * (hy > 0.5 ? 1 : 0) + (hy > 0.5 ? 0 : 2.6); }
    else this.downT = 0;
    const blink = !down && !o.noBlink && g.t - b.hurtAt < T.hit.mercySec && g.t - b.hurtAt > 0.3 && Math.floor(t * 14) % 2 === 0 && this.comfort.flash > 0;
    hb.show(!o.hideHero);
    if (!o.hideHero) {
      const mode = at ? 'hover' : b.state === 'swoop' ? 'swoop' : b.state === 'transit' ? 'glide' : 'hover';
      const low = mode === 'swoop' && b.y < 3.2;
      hb.update({ x: hx, y: hy + (mode === 'hover' ? Math.sin(t * 2.2) * 0.08 : 0), z: hz, dir: b.dir, vx: b.vx, vy: b.vy, mode, scale: (o.heroScale ?? BIRD_S) * (blink ? 0.92 : 1),
        beak: down ? 0.6 : Math.max(hb.peck, low ? 0.7 : 0, o.beak || 0), legs: low && !b.pulled ? 1 : mode === 'hover' ? 0.45 : 0, spin, ...(o.heroPose || {}) }, this.snap ? 0 : dt, t);
      hb.root.visible = !(blink && this.comfort.flash > 0.5);
      const st = o.trail ?? (mode === 'swoop' && !down ? 0.35 + this.speedK * 0.65 : mode === 'glide' ? 0.6 : 0);
      // Flapping wingtips would scribble loops, so their trails fade out.
      const tipK = st * clamp(1.2 - hb.flap * 1.6);
      this.trails[0].update(hb.tip(0, this.v), tipK, dt, this.cam);
      this.trails[1].update(hb.tip(1, this.v), tipK, dt, this.cam);
      this.trails[2].update(this.v.set(hx, hy, hz), st * (b.chain > 1 || g.charged ? 1.6 : 0.7), dt, this.cam);
      if (!at) D.add(hx, 0, BIRD_Z, 0.7, 0x000000, (shadows ? 0.35 : 0.18) * clamp(1.2 - hy / 8), 0, 0.6);
      // speed streaks shed by the dive
      if (mode === 'swoop' && this.speedK > 0.25 && dt > 0 && Math.random() < this.speedK * this.q.fx * this.comfort.motion * dt * 60) {
        this.glow.add({ x: hx + R(-1.5, 1.5), y: hy + R(-1.2, 1.2), z: BIRD_Z + R(-1.5, 1.5), vx: -b.vx * 0.5, vy: -b.vy * 0.5, life: 0.28, s: 0.025, asp: 22, shape: 6, a: 0.55, align: true });
      }
      if (g.charged && dt > 0 && Math.random() < dt * 30) this.glow.add({ x: hx + R(-0.6, 0.6), y: hy + R(-0.5, 0.5), z: BIRD_Z + R(-0.4, 0.4), vy: R(0.5, 1.5), life: 0.6, s: 0.09, s1: 0, shape: 3, c: 0xffb020, k: 2.5 });
    } else for (const tr of this.trails) tr.reset();

    // swoop guide for newcomers: dotted preview of the arc
    if (o.guide && b.state === 'hover' && !g.over && !down) {
      const v = launchVelocity(b);
      for (let i = 1; i < 26; i++) {
        const tt = (i / 26) * ARC.fullSec + ((t * 0.25) % (ARC.fullSec / 26));
        const y = T.arena.perchYM + v.vy * tt + 0.5 * ARC.liftMps2 * tt * tt;
        if (y > 4.6) continue;
        const hot = y < 2.25;
        B.glow = hot ? 2.0 : 1.8;
        B.add('bead', hot ? 0xffb000 : 0xffffff, this.wx(b.x + v.vx * tt, BIRD_Z), y, BIRD_Z, hot ? 0.17 : 0.11);
      }
      B.glow = 0;
    }

    // crowd
    const seen = this.seen || (this.seen = new Set()); seen.clear();
    const bInfo = { x: b.x, swoop: b.state === 'swoop' };
    if (!g.transit || g.mode !== 'race') for (const p of g.people) {
      const z = laneZ(p), base = g.transit ? districtX(g.transit.from) : this.originX;
      const x = g.transit ? base + p.x : this.wx(p.x, z);
      seen.add(p.id);
      if (Math.abs(x - this.look.x) > 26 && !this.cine) continue;
      const a = this.animOf(p);
      const since = t - a.flinch;
      B.flash = since < T.feel.flashSec && !a.soft ? 0.75 * this.comfort.flash : 0;
      if (since > 0.2) a.soft = false;
      drawPerson(B, p, a, t, dt, x, z, bInfo);
      B.flash = 0;
      const gy = groundY(z), ride = CAST[p.kind].ride;
      D.add(x, gy, z, ride && ride !== 'skate' ? 1.0 : 0.5, 0x000000, shadows ? 0.4 : 0.25, 0, ride ? 0.4 : 0.7);
      if (threatening(p) && !o.clean) D.add(x, gy, z, ride ? 1.35 : 0.95, 0xff2a1a, 0.6 + Math.sin(t * 8) * 0.15, 3, 0.5, 1.2);
      else if (p.hits > 0 && !o.clean && since < 6) D.add(x, gy, z, 0.6, 0xffc21a, 0.5, 2, 0.7, 1.3);
    }
    if (this.anims.size > seen.size + 8) for (const id of this.anims.keys()) if (!seen.has(id)) this.anims.delete(id);

    // droppings
    for (const d of g.drops) {
      const x = this.wx(d.x, 0);
      if (d.landed >= 0) { D.add(x, 0, 0.1, 0.42, 0xffffff, 0.9 * clamp(T.poop.splatSec - (g.t - d.landed)), 1, 0.8, 1.1); continue; }
      B.add('ball', 0xffffff, x, d.y, 0.1, 0.17, 0.24, 0.17); B.add('bead', 0x9a9a80, x, d.y + 0.1, 0.1, 0.1);
      D.add(x, 0, 0.1, 0.3, 0x000000, 0.25);
    }
    // cassowary
    if (g.cass) {
      const k = g.cass, z = 0.9, x = this.wx(k.x, z), kick = clamp(1 - (g.t - k.kickAt) / 0.3);
      drawCassowary(B, x, groundY(z) + 0.06, z, t, kick);
      D.add(x, groundY(z), z, 1.3, 0, shadows ? 0.45 : 0.3, 0, 0.5);
      if (dt > 0) {
        if (Math.random() < 42 * dt * this.q.fx) this.puff(x - 0.6, 0.15, z, 1, 0xd8c8a8, 0.6, 1);
        if (Math.random() < dt * 30) this.glow.add({ x: x - R(0.5, 2), y: R(0.4, 2.4), z: z + R(-0.5, 0.5), vx: -8, life: 0.3, s: 0.03, asp: 20, shape: 6, c: 0xffa040, k: 2, a: 0.7 });
        this.trauma = Math.max(this.trauma, 0.22);
      }
    }
    // debris
    for (const d of this.debris) {
      d.life += dt;
      const gy = groundY(d.z) + 0.06;
      if (d.y > gy || d.vy > 0) {
        d.vy -= 16 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rz += d.vr * dt; d.rx += d.vr * 0.6 * dt;
        if (d.y <= gy) { d.y = gy; if (d.vy < -3) { d.vy *= -0.35; d.vx *= 0.5; d.vr *= 0.5; } else { d.vy = 0; d.vx = 0; } }
      }
      const s = clamp((5 - d.life) * 2);
      if (s <= 0) continue;
      B.push(d.x, d.y, d.z, d.rx, 0, d.rz, s * 1.3);
      if (d.k === 'groc') B.add(d.s % 2 ? 'ball' : 'box', d.c, 0, 0, 0, 0.16, d.s % 2 ? 0.16 : 0.22, 0.14);
      else drawProp(B, d.k, d.L);
      B.pop();
    }
    if (this.debris.length && this.debris[0].life > 5) this.debris = this.debris.filter(d => d.life <= 5);

    this.drawRivals(o.rivals, dt, g);
    if (o.extra) o.extra(B, this);
    B.end(); D.end();

    this.ambient(dt, mu > 0.5 ? dj : di);
    this.soft.update(dt); this.glow.update(dt);
    this.hurtK = Math.max(0, this.hurtK - dt * 2.2); this.flashK = Math.max(0, this.flashK - dt * 0.8);
    if (this.post) {
      const u = this.post.u, sp = Math.hypot(b.vx, b.vy) || 1;
      u.speed.value = this.speedK * this.comfort.motion * (o.blur ?? 0.4);
      if (o.blurDir) u.dir.value.set(o.blurDir[0], o.blurDir[1]); else u.dir.value.set(b.vx / sp, b.vy / sp);
      this.project(b.x, b.y, this.v2); u.focus.value.set(clamp(this.v2.x / this.w), clamp(1 - this.v2.y / this.h));
      u.hurt.value = this.hurtK * this.comfort.flash; u.flash.value = this.flashK * this.comfort.flash; u.fade.value = this.fade;
    }
    this.snap = false;
    if (!o.quiet) this.render();
  }

  drawRivals(list, dt, g) {
    const live = new Set();
    (list || []).forEach((r, i) => {
      live.add(r.id);
      let R_ = this.rivals.get(r.id);
      if (!R_) {
        const tint = new THREE.Color(r.color).lerp(new THREE.Color(0xffffff), 0.45).getHex();
        const bird = new Magpie({ body: 0x3a3d4a, nape: tint, scarf: r.color }, { detail: 0 }).attach(this.scene);
        const trail = new Trail(this.scene, r.color, 32, 0.16, 0.5); trail.color(r.color, 1.3);
        this.rivals.set(r.id, (R_ = { bird, trail }));
      }
      const z = r.z ?? -0.9 - (i % 4) * 0.55 - (i > 3 ? 0.3 : 0);
      if (r.free) { // placed directly by the capture director
        R_.bird.show(true);
        R_.bird.update({ x: r.x, y: r.y, z, dir: r.dir ?? 1, vx: r.vx ?? 6, vy: r.vy || 0, mode: r.mode || 'glide', scale: r.scale ?? BIRD_S * 0.85, ...(r.pose || {}) }, this.snap ? 0 : dt, this.time + i);
        R_.trail.update(this.v.set(r.x, r.y, z), r.trail ?? 0.8, dt, this.cam);
        r.sx = r.x; r.sy = r.y; r.sz = z;
        return;
      }
      // Rivals idle a little apart so a shared perch never becomes one blob.
      const idle = r.swoop ? 0 : 1;
      R_.off = damp(R_.off ?? idle, g.transit ? 1 : idle, 3, dt || 1);
      const slot = (r.slot ?? i) % 7;
      const ox = g.transit ? (slot % 2 ? 1 : -1) * (1.5 + slot * 0.9) + 2 : -Math.sign(r.x || 1) * (0.9 + (slot % 4) * 1.05) * R_.off;
      const oy = g.transit ? ((slot % 3) - 1) * 1.1 : (0.5 - (slot % 3) * 0.65) * R_.off + (r.swoop ? 0.12 * (slot % 3) : 0);
      R_.x = this.wx(r.x + ox, z); R_.y = r.y + oy - (r.down ? 1.5 : 0); R_.z = z;
      R_.bird.show(true);
      R_.bird.update({ x: R_.x, y: R_.y, z, dir: r.dir, vx: r.dir * 6, vy: r.vy || 0, mode: g.transit ? 'glide' : r.swoop ? 'swoop' : 'hover', scale: BIRD_S * 0.8, spin: r.down ? this.time * 8 : 0, legs: r.swoop && r.y < 3 ? 1 : 0.2 }, this.snap ? 0 : dt, this.time + i);
      R_.trail.update(this.v.set(R_.x, R_.y, z), r.swoop || g.transit ? 0.9 : 0, dt, this.cam);
      r.sx = R_.x; r.sy = R_.y; r.sz = z;
    });
    for (const [id, R_] of this.rivals) if (!live.has(id)) { R_.bird.show(false); R_.trail.reset(); this.scene.remove(R_.bird.root, R_.bird.scarf, R_.trail.mesh); R_.bird.scarf.geometry.dispose(); R_.trail.mesh.geometry.dispose(); R_.trail.mat.dispose(); this.rivals.delete(id); }
  }

  ambient(dt, di) {
    if (dt <= 0) return;
    this.moteT -= dt;
    if (this.moteT > 0) return;
    this.moteT = 0.09 / this.q.fx;
    const cx = this.look.x;
    if (di === 0) { // drifting jacaranda petals and pollen
      this.soft.add({ x: cx + R(-14, 10), y: R(5, 9), z: R(-6, 3), vx: R(0.4, 1.4), vy: R(-0.9, -0.5), flut: 2.5, life: 9, s: 0.045, asp: 1.3, shape: 5, c: Math.random() < 0.8 ? 0xa888ff : 0xffe060, rot: R(6), floor: 0.03 });
      if (Math.random() < 0.5) this.glow.add({ x: cx + R(-12, 12), y: R(0.5, 7), z: R(-5, 5), vx: R(0.1, 0.5), vy: R(-0.1, 0.2), flut: 0.5, life: 5, s: 0.035, c: 0xfff0c0, k: 1.5, a: 0.6 });
    } else if (di === 1) {
      this.glow.add({ x: cx + R(-12, 12), y: R(0.3, 7), z: R(-5, 5), vx: R(0.1, 0.5), vy: R(0, 0.25), flut: 0.6, life: 5, s: R(0.03, 0.06), c: 0xffc070, k: 2, a: 0.7 });
      if (Math.random() < 0.3) this.soft.add({ x: cx + R(-14, 8), y: R(6, 9), z: R(-6, 2), vx: R(0.8, 1.8), vy: -1, flut: 3, life: 8, s: 0.06, asp: 1.8, shape: 5, c: 0xd89a30, rot: R(6), floor: 0.03 });
    } else {
      this.glow.add({ x: cx + R(-12, 12), y: R(0.3, 6), z: R(-6, 4), vx: R(0.3, 0.9), vy: R(0, 0.3), flut: 0.8, life: 5, s: R(0.03, 0.06), c: 0xffa080, k: 2, a: 0.6 });
    }
  }

  // World-space projection of a sim coordinate on the play plane.
  project(x, y, out = this.v2, z = 0) {
    out.set(this.originX + x, y, z).project(this.cam);
    out.x = (out.x * 0.5 + 0.5) * this.w; out.y = (-out.y * 0.5 + 0.5) * this.h;
    return out;
  }
  projectW(x, y, z, out = this.v2) {
    out.set(x, y, z).project(this.cam);
    out.x = (out.x * 0.5 + 0.5) * this.w; out.y = (-out.y * 0.5 + 0.5) * this.h;
    return out;
  }

  render() {
    U.uTime.value = this.time;
    if (this.post) { this.post.u.time.value = this.time % 10; this.post.render(this.scene, this.cam); }
    else { this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); }
  }

  dispose() {
    this.post?.dispose();
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.r.dispose(); this.r.forceContextLoss();
  }
}
