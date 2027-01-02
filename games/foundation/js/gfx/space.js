// Orbital scenes: worlds with scattering atmospheres and the Blender-built ships,
// lit by a sun, the high dynamic range star field and light thrown up by the world below.
import * as THREE from './three.js';
import { tex } from './core.js';
import { skyPass, aimSky } from './galaxy.js';
import { rng } from '../../core/galaxy.js';
import { KINDS, loadPlanet } from './planet.js';
import { Env, Shadow, loadSky } from './env.js';
import { Lighting } from './pbr.js';
import { CLASSES, fleet, Yard, flare, plume } from './ships.js';
import { defaultFx } from './post.js';

export class SpaceView {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, 1, 12000);
    this.sun = new THREE.Vector3(1, 0.3, 0.2).normalize(); this.time = 0; this.planets = {}; this.ships = []; this.look = { x: 0, y: 0 }; this.motion = 1; this.offsetX = 0; this.offsetY = 0;
    this.stage = new THREE.Group(); this.scene.add(this.stage);
    this.fx = Object.assign(defaultFx(), { cam: this.cam, ao: 0.9, aoRadius: 1.6, contact: 0.5, contactLen: 0.6, fogFall: 0, fogSky: 0, fogSun: 0.05, volG: 0.75, volFall: 0, volReach: 260, aperture: 0.5, maxBlur: 0.006 });
  }
  load() {
    return this.loading ||= (async () => {
      const [sky, env, noise, F] = await Promise.all([tex('sky.webp'), loadSky('space'), tex('noise.webp', { srgb: false, repeat: true }), fleet(this.gfx)]);
      this.sky ||= skyPass(sky); this.envSrc = env; this.fx.noise = noise;
      if (!this.dust) {
        // drifting dust for parallax
        const n = 400, p = new Float32Array(n * 3), R = rng(5); for (let i = 0; i < n * 3; i++) p[i] = (R() - .5) * 200;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8899aa, size: 0.25, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
        this.scene.add(this.dust);
      }
      this.rig(F);
    })().catch(e => { this.loading = null; throw e; });
  }
  rig(F) {
    this.clear(); this.yard?.dispose(); this.env?.dispose(); this.shadow?.dispose();
    const q = this.gfx.q;
    this.env = new Env(this.gfx); this.shadow = q.shadow ? new Shadow(this.gfx, q.shadow) : null;
    const L = this.light = new Lighting(this.gfx, this.env, this.shadow); this.fx.light = L;
    L.u.uSunD.value = this.sun; L.u.uSunC.value.set(4.2, 3.95, 3.7); L.u.uGrime.value.set(0.45, 0.4, 0.36, 0.5);
    this.yard = new Yard(this.gfx, F, L); this.F = F; this.level = this.gfx.qname;
  }
  reset() {
    for (const p of Object.values(this.planets)) p.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.planets = {}; this.clear(); this.planet = null; this.loading = null;
  }
  clear() {
    for (const s of this.ships) for (const f of s.userData.fx) { f.material.dispose(); f.geometry.dispose(); }
    this.yard?.clear(); this.stage.clear(); this.ships = [];
  }
  async getPlanet(kind) {
    if (!this.planets[kind]) { const p = await loadPlanet(kind, this.gfx.q, this.sun); this.planets[kind] ||= p; }
    return this.planets[kind];
  }
  addShip(kind, pos, rot, scale = 1, own = false) {
    const g = new THREE.Group(), hull = this.yard.make(kind, own), C = CLASSES[kind];
    g.add(hull);
    const bb = this.F.geo[kind].boundingBox, f = flare(C.pal[5], C.flare); f.position.set(0, 0, bb.max.z + 0.5); g.add(f);
    const fx = [f];
    if (this.gfx.q.vol && (own || this.ships.length < 4)) for (const j of this.F.jets[kind]) { const p = plume(C.pal[5], j.r, j.r * 9); p.position.set(j.x, j.y, j.z); g.add(p); fx.push(p); }
    g.position.set(...pos); g.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0, 'YXZ'); g.scale.setScalar(scale);
    g.userData = { mat: hull.material, f, fx, home: g.position.clone(), kind, ph: this.ships.length * 1.7, r: bb.getSize(new THREE.Vector3()).length() * 0.5 * scale };
    this.stage.add(g); this.ships.push(g); return g;
  }
  // shot: { kind, layout: 'orbit'|'voyage'|'fleet'|'trade'|'approach', seed, power, ruin, lights }
  async show(shot) {
    const id = this.want = (this.want || 0) + 1;
    await this.load();
    const P = await this.getPlanet(KINDS[shot.kind] ? shot.kind : 'terra');
    const G = shot.layout === 'voyage' || shot.moon ? await this.getPlanet('giant') : null;
    if (id !== this.want) return;
    this.clear(); this.shot = shot; this.t0 = this.time;
    const R = rng((shot.seed || 1) * 977 + 3), L = shot.layout || 'orbit';
    const side = R() < .5 ? -1 : 1;
    this.planet = P; this.stage.add(P);
    const u = P.userData.u; P.userData.spin = R() * 6.28;
    u.uRuin.value = shot.ruin || 0; u.uGlow.value = P.userData.K.glow * (shot.lights ?? 1);
    const place = (p, x, y, z, r) => { p.position.set(x, y, z); p.scale.setScalar(r); p.userData.u.uC.value.copy(p.position); p.userData.u.uR.value = r; };
    this.extra = null;
    const asp = this.gfx.w / this.gfx.h, narrow = asp < 1;
    if (L === 'orbit') {
      place(P, narrow ? 0 : (shot.shift ?? 0.42) * 260, narrow ? 60 : -10, -900, narrow ? 170 : 240);
      this.sun.set(-0.8 * (shot.shift < 0 ? -1 : 1), 0.3, 0.15).normalize();
      this.camFrom = new THREE.Vector3(0, 0, 60); this.camTo = new THREE.Vector3(0, 0, 0);
      const k = shot.ship || ['trader', 'escort', 'liner', 'cruiser'][Math.floor(R() * 4)];
      const s = this.addShip(k, narrow ? [-6, -4, -10] : [(shot.shift ?? 0.42) * 40 - 14, -9, -20], [0.05, -1.9, 0.12], k === 'escort' ? 1.1 : 0.55);
      s.userData.drift = new THREE.Vector3(0.5, 0.05, -0.3);
    } else if (L === 'voyage') {
      place(P, -2600, 500, 600, 160); this.stage.add(G); place(G, -2200, -500, 1700, 480); this.extra = G; G.userData.spin = 1;
      this.sun.set(0.2, 0.75, -0.6).normalize();
      this.camFrom = new THREE.Vector3(30, 7, -20); this.camTo = new THREE.Vector3(0, 0, -4); this.orbit = 0.03;
      this.addShip('liner', [0, 0, 0], [0, 0, 0.05], 1.2);
    } else if (L === 'approach') {
      place(P, 250, -760, -1500, 900);
      this.sun.set(0.9, 0.45, -0.25).normalize();
      this.camFrom = new THREE.Vector3(-26, 10, 36); this.camTo = new THREE.Vector3(2, -2, -6); this.orbit = -0.025;
      this.addShip(shot.ship || 'liner', [0, 0, 0], [-0.08, 0, -0.1], 1.1);
      for (let i = 0; i < 3; i++) this.addShip('escort', [18 + i * 9, -6 + i * 5, -30 - i * 25], [0, 0.2, 0.2], 0.8);
    } else if (L === 'fleet') {
      place(P, -1500, -900, 1500, 800);
      this.sun.set(0.3, 0.8, -0.55).normalize();
      this.camFrom = new THREE.Vector3(40, 11, -36); this.camTo = new THREE.Vector3(0, 0, 0); this.orbit = 0.035;
      const c = this.addShip('cruiser', [0, 0, 0], [0, 0, 0], 1.6, true); this.hero = c;
      const n = Math.min(10, this.gfx.q.ships);
      for (let i = 0; i < n; i++) { const sd = i % 2 ? 1 : -1, r = 1 + (i >> 1); this.addShip(i % 4 === 3 ? 'cruiser' : 'escort', [sd * (16 + r * 11 + R() * 6), (R() - .5) * 16, 10 + r * 16 + R() * 10], [0, 0, (R() - .5) * .2], i % 4 === 3 ? 0.9 : 0.9); }
      if (shot.minnow) this.addShip('trader', [-14, 5, -34], [0.1, 2.6, 0.5], 0.35);
    } else { // trade
      place(P, -side * 1100, -500, -1500, 600);
      this.sun.set(side * 0.8, 0.6, -0.1).normalize();
      this.camFrom = new THREE.Vector3(side * 24, 7, 29); this.camTo = new THREE.Vector3(0, 0, -2); this.orbit = 0.04 * side;
      this.hero = this.addShip('trader', [0, 0, 0], [0, 0, 0.06], 1, true);
      if (shot.escort) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; this.addShip('escort', [Math.cos(a) * 26, Math.sin(a) * 14, 6 + (i % 2) * 14], [0, 0, 0], 0.7); }
      else this.addShip('trader', [-side * 22, 3, -16], [0, 0.3, -0.1], 0.8);
    }
    if (L === 'orbit') this.orbit = 0;
    if (L !== 'fleet' && L !== 'trade') this.hero = null;
    this.setPower(shot.power ?? 1);
    const su = this.sky.uniforms; su.uSun.value.set(this.sun.x, this.sun.y, this.sun.z, 1); su.uSky.value = L === 'voyage' ? 0.9 : 0.45;
    su.uSkyRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(R() * 3, R() * 6, R() * 3)));
    su.uNeb.value.set(R() - .5, R() * .5, -1, L === 'orbit' ? 0.05 : 0.12);
    this.camPath = null;
    this.illuminate(G && L === 'voyage' ? G : P, L);
  }
  illuminate(W, L) {
    const K = W.userData.K, u = this.light.u, dir = W.position.clone().normalize(), dist = W.position.length(), rad = W.scale.x;
    const sinA = Math.min(0.95, rad / dist), cosA = Math.sqrt(1 - sinA * sinA);
    // how much of the face turned toward the ships is in daylight
    const lit = 0.5 - 0.5 * dir.dot(this.sun), body = K.alb.map((c, i) => (c * 0.7 + K.atmo[i] * 0.3));
    const shine = body.map(c => c * (0.25 + 1.5 * lit));
    this.env.build({ src: this.envSrc, rot: this.sky.uniforms.uSkyRot.value, gain: [1.5, 1.6, 1.9], sun: this.sun, glow: [0.5, 0.45, 0.4], body: { dir, cos: cosA, col: shine, halo: 0.25 } });
    const cover = sinA * sinA;
    u.uBounceD.value.copy(dir); u.uBounceC.value.set(...shine).multiplyScalar(0.35 + cover * 1.6);
    // a cool kicker from behind the subject, opposite the sun
    const back = this.camTo.clone().sub(this.camFrom).normalize();
    u.uRimD.value.copy(back).addScaledVector(this.sun, -0.6).add(_up).normalize();
    u.uRimC.value.set(0.5 + K.atmo[0] * 0.5, 0.55 + K.atmo[1] * 0.5, 0.7 + K.atmo[2] * 0.5).multiplyScalar(0.9);
    const s = this.ships[0], fx = this.fx;
    if (this.shadow && s) { const r = L === 'fleet' ? 60 : Math.max(12, s.userData.r * 1.5); this.shadow.fit(L === 'fleet' ? new THREE.Vector3(0, 0, 20) : s.position, r, this.sun); }
    const k = s ? s.scale.x : 1;
    fx.aoRadius = 1.4 * k; fx.contactLen = 0.5 * k;
    fx.fog = L === 'orbit' ? 0 : 0.0009; fx.fogStart = 60; fx.fogMax = 0.35; fx.fogTint = K.atmo.map(c => c * 0.05 + 0.01); fx.fogSkyDist = 0;
    fx.vol = 0; // exhaust plumes carry the volumetric light out here
    fx.aperture = L === 'orbit' ? 0 : 0.35; fx.near = 1;
  }
  setPower(p) { this.power = p; }
  update(dt) {
    if (!this.planet || !this.camFrom) return;
    this.time += dt; const t = this.time - this.t0; this.light.u.uTime.value = this.time;
    for (const p of [this.planet, this.extra]) if (p) {
      const d = p.userData; d.u.uTime.value = this.time;
      _m4.makeRotationY(d.spin + this.time * 0.01).premultiply(d.tilt).invert(); d.u.uRot.value.setFromMatrix4(_m4);
    }
    this.cur = this.cur === undefined ? this.power : this.cur + (this.power - this.cur) * (1 - Math.exp(-3 * dt));
    const lights = [];
    for (const s of this.ships) {
      const d = s.userData;
      s.position.copy(d.home); s.position.y += Math.sin(this.time * 0.4 + d.ph) * 0.25;
      if (d.drift) s.position.addScaledVector(d.drift, (t % 60) - 10);
      const pw = s === this.hero ? this.cur : 1;
      if (d.mat !== this.yard.mats[d.kind]) d.mat.uniforms.uPower.value = pw;
      d.f.material.uniforms.uA.value = pw * 0.5;
      for (let i = 1; i < d.fx.length; i++) { const m = d.fx[i].material.uniforms; m.uA.value = pw; m.uTime.value = this.time; }
      if (s === this.hero) s.rotation.z = 0.03 + (1 - pw) * 0.15;
      if (lights.length < 3) {
        // engine light spilling over the stern
        s.updateMatrixWorld(); _v.copy(d.f.position); _v.z += 1.5; _v.applyMatrix4(s.matrixWorld);
        const c = CLASSES[d.kind].pal[5], k = 14 * pw * s.scale.x;
        lights.push({ p: [_v.x, _v.y, _v.z], r: 9 * s.scale.x, c: [c[0] * k, c[1] * k, c[2] * k] });
      }
    }
    this.light.setLights(lights);
    const c = this.cam; c.aspect = this.gfx.w / this.gfx.h; c.fov = c.aspect < 1 ? 58 : 40;
    if (this.camPath) this.camPath(c, t);
    else {
      _v.copy(this.camFrom).sub(this.camTo); if (this.orbit) _v.multiplyScalar(this.pull || 1);
      const m = this.motion, a = this.orbit ? (Math.sin(t * this.orbit * 2) * 0.6 + this.look.x * 0.15) * m : 0;
      _v.applyAxisAngle(_up, a);
      c.position.copy(this.camTo).add(_v);
      if (!this.orbit) { c.position.x += (this.look.x * 4 + Math.sin(t * .1) * 2) * m; c.position.y += this.look.y * 3 * m; }
      else c.position.y += this.look.y * 3 * m;
      c.lookAt(this.camTo);
    }
    if (this.offsetX || this.offsetY) c.setViewOffset(this.gfx.w, this.gfx.h, this.offsetX, this.offsetY, this.gfx.w, this.gfx.h); else c.clearViewOffset();
    c.updateMatrixWorld();
    this.fx.focus = this.focus || c.position.distanceTo(this.camTo);
    if (this.shadow && this.ships[0]?.userData.drift) this.shadow.fit(this.ships[0].position, Math.max(12, this.ships[0].userData.r * 1.5), this.sun);
    this.light.sync(c);
    this.dust.position.set(0, 0, (this.time * 4) % 100 - 50);
    this.dust.visible = this.shot.layout !== 'orbit';
  }
  render() {
    if (!this.sky || !this.planet || !this.yard) return;
    this.shadow?.render(this.scene);
    aimSky(this.sky, this.cam); this.gfx.pass(this.sky, this.gfx.rt); this.gfx.draw(this.scene, this.cam);
    this.gfx.fx = this.fx;
  }
}
const _m4 = new THREE.Matrix4(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
