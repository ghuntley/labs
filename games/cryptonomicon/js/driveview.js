// The moving scenery of a passage.
import { THREE, model, modelSize, PK } from './world.js';
import { SetCtx } from './gfx/setkit.js';
import { Batch, instanced } from './gfx/build.js';
import { grove, water, terrain, density } from './gfx/nature.js';
import { grade } from './gfx/looks.js';
import { settled, plain, U, groundColor } from './gfx/materials.js';
import { cable } from './gfx/trim.js';
import { budget } from './gfx/land/budget.js';
import { sf } from './gfx/land/surfaces.js';
import { fronts } from './gfx/land/windows.js';
import { dress, shaftMat } from './gfx/dress.js';
import { claim, fill, hero, loadHeroes, onCourse } from './gfx/land/heroes.js';
import { ENVS } from './gfx/manifest.js';
import { rng, damp, clamp, noise2, smooth } from '../core/util.js';
import { extraLook } from '../core/cast.js';

const PI = Math.PI, SEG = 120, NSEG = 4;
const LANDS = {
  shanghai: { look: 'golden', x: { sunEl: 24 }, road: 'cobble', city: ['stone', 'stucco', 'brick', 'plaster'], amb: 'city', weather: 'notes', eng: 'car' },
  manila: { look: 'night', road: 'cobble', city: ['stucco', 'fort', 'plaster'], night: true, low: true, amb: 'battle', weather: 'ash' },
  desert: { look: 'tropic', ground: ['sand', 'dirt', 'cliff'], albedo: { sand: [0.36, 0.27, 0.17] }, road: null, trees: ['palm', 'olive'], hills: 20, amb: 'wind', eng: 'car', houses: 'stucco' },
  country: { look: 'golden', x: { sunEl: 22 }, ground: ['grass', 'dirt', 'rock'], trees: ['pine', 'autumn', 'broad'], hills: 10, amb: 'forest' },
  tropic: { look: 'tropic', ground: ['grass', 'dirt', 'mossrock'], trees: ['palm', 'jungle', 'banana'], hills: 30, amb: 'jungle', eng: 'car', huts: true },
  highway: { look: 'golden', x: { sunEl: 20 }, ground: ['grass', 'dirt', 'cliff'], albedo: { grass: [0.2, 0.17, 0.07] }, road: 'asphalt', trees: ['broad', 'olive'], hills: 25, amb: 'wind', eng: 'car', sparse: true },
  pass: { look: 'overcast', ground: ['forest', 'grass', 'rock'], road: 'asphalt', trees: ['pine', 'pine'], hills: 50, amb: 'wind', eng: 'car', weather: 'rain' },
  nightroad: { look: 'night', x: { exposure: 2 }, ground: ['forest', 'dirt', 'mossrock'], trees: ['palm', 'jungle', 'banana'], hills: 20, amb: 'night' },
  airfield: { look: 'smoke', ground: ['grass', 'dirt', 'rock'], road: 'asphalt', wide: 16, trees: ['palm', 'jungle'], hills: 30, amb: 'battle', eng: 'car', planes: true },
  sky: { look: 'day', x: { fog: 0.0007, haze: 0.3 }, sea: -40, amb: 'plane', eng: 'plane', clouds: true, isles: true, water: 0x0c3c5c },
  drop: { look: 'golden', x: { fog: 0.0008, haze: 0.3, sunEl: 25 }, sea: -45, amb: 'wind', isles: true, clouds: true, water: 0x0c3c5c },
  under: { look: 'under', x: { fog: 0.022 }, shafts: true, ground: ['sand', 'coral', 'rock'], floor: -9, amb: 'under', weather: 'bubbles', eng: 'sub' },
  oil: { look: 'fire', x: { exposure: 1.7, fog: 0.008 }, sea: 0, amb: 'battle', weather: 'ash', water: 0x2a1c14, burn: true },
  nightsea: { look: 'night', x: { exposure: 2.2, fog: 0.004 }, sea: 0, amb: 'sea', water: 0x0a2030 },
  sea: { look: 'tropic', sea: 0, amb: 'sea', isles: true, eng: 'car' },
  rise: { look: 'under', x: { fog: 0.03 }, shafts: true, amb: 'under', weather: 'bubbles' },
};

const MARK_VS = 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }';
// burning oil: a ragged pool of flame over a darker crust
const fireMat = k => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uK: { value: k } }, vertexShader: MARK_VS,
  fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uK; varying vec2 vU; varying vec3 vW;
  void main(){ vec2 q = vU * 2.0 - 1.0; float r = length(q);
    float a = texture2D(uNoise, q * 0.35 + vec2(uTime * 0.05, vW.x)).g, b = texture2D(uNoise, q * 0.8 - vec2(uTime * 0.11, uTime * 0.07)).r;
    float m = smoothstep(1.0, 0.55, r + (a - 0.5) * 0.5) * step(r, 1.0), f = smoothstep(0.3, 0.75, a * 0.6 + b * 0.6);
    vec3 c = mix(vec3(0.9, 0.12, 0.01), vec3(1.8, 0.6, 0.1), f * f) * (0.3 + 0.8 * f);
    gl_FragColor = vec4(c * m * uK, 1.0); }` });
// a lane about to be struck: firm edges, a light fill and chevrons running toward the player
const laneMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uA: { value: 0.3 } }, vertexShader: MARK_VS,
  fragmentShader: `uniform float uTime, uA; varying vec2 vU; varying vec3 vW;
  void main(){ float x = abs(vU.x * 2.0 - 1.0), edge = smoothstep(0.86, 0.9, x);
    float ch = step(0.72, fract(vW.z * 0.25 - x * 0.45 - uTime * 1.5));
    float a = max(edge * 1.5, 0.4 + ch * 0.5) * uA * smoothstep(1.0, 0.8, vU.y);
    gl_FragColor = vec4(1.0, 0.08, 0.04, min(a, 0.9));
    #include <colorspace_fragment>
  }` });

// a soft band of light marking safe water
const zoneMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(0x60ffb0) } }, vertexShader: MARK_VS,
  fragmentShader: `uniform float uTime; uniform vec3 uC; varying vec2 vU; varying vec3 vW;
  void main(){ float x = abs(vU.x * 2.0 - 1.0), edge = smoothstep(0.8, 0.97, x) * smoothstep(1.0, 0.97, x), ch = smoothstep(0.75, 0.95, fract(vW.z * 0.12 - x * 0.4 + uTime * 0.8));
    gl_FragColor = vec4(uC * (0.05 + edge * 0.5 + ch * 0.1) * smoothstep(0.0, 0.3, vU.y) * smoothstep(1.0, 0.6, vU.y), 1.0);
    #include <colorspace_fragment>
  }` });
// a gate in the air: a bright rim with a faint halo
const gateMat = k => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uK: { value: k } }, vertexShader: MARK_VS,
  fragmentShader: `uniform float uTime, uK; varying vec2 vU; varying vec3 vW;
  void main(){ vec2 q = (vU * 2.0 - 1.0) * 4.2; float r = length(q) - 3.0, a = atan(q.y, q.x);
    float rim = smoothstep(0.14, 0.05, abs(r)), halo = exp(-abs(r) * 4.0) * 0.22, tick = smoothstep(0.8, 0.9, fract(a * 1.91 + uTime * 0.3)) * smoothstep(1.0, 0.92, fract(a * 1.91 + uTime * 0.3)) * smoothstep(0.1, 0.03, abs(r - 0.35));
    float near = smoothstep(6.0, 16.0, length(vW - cameraPosition));
    gl_FragColor = vec4(vec3(1.8, 1.1, 0.3) * (rim + halo + tick * 0.6) * uK * near * smoothstep(1.2, 0.6, r) * smoothstep(-1.4, -0.8, r), 1.0);
    #include <colorspace_fragment>
  }` });
// a moored mine with contact horns
function mineMesh() {
  const b = new Batch({ age: 1 }), m = plain(0x3a3c3a, 0.55, 0.6), h = plain(0x6a5a40, 0.5, 0.7);
  b.add(new THREE.SphereGeometry(1, 18, 12), m, { cls: 3 }); b.add(new THREE.TorusGeometry(1, 0.07, 6, 24).rotateX(PI / 2), m, { cls: 3 });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, y = i < 5 ? 0.45 : i < 8 ? -0.2 : 1, c = Math.sqrt(1 - y * y), d = [Math.cos(a) * c, y, Math.sin(a) * c]; b.rod(h, d.map(v => v * 0.9), d.map(v => v * 1.45), 0.1, { r2: 0.06, n: 6 }); }
  b.cyl(m, 0.3, 0.3, 0, -1.2, 0, { n: 10 }); b.rod(m, [0, -1.2, 0], [0, -14, 0], 0.04, { n: 4 });
  return b.build({ shadow: false });
}
function cloudTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = rng(9);
  for (let i = 0; i < 40; i++) {
    const x = 50 + r() * 156, y = 78 - r() * 40 * (1 - Math.abs(x - 128) / 110), s = 14 + r() * 26, gr = g.createRadialGradient(x, y, 0, x, y, s);
    const v = 255 - Math.round(clamp((y - 40) / 50, 0, 1) * 70); gr.addColorStop(0, `rgba(${v},${v},${v},0.5)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class DriveView {
  constructor(world, m, hero, sound) { this.w = world; this.m = m; this.hero = hero; this.sound = sound; this.L = LANDS[m.C.land]; this.objs = new Map(); this.segs = []; }
  async init(era = 40) {
    const w = this.w, m = this.m, L = this.L, C = m.C; w.clearStage();
    const g = grade(L.look, era, { ground: L.ground ? groundColor(L.ground[0], L.albedo) : L.city ? [0.16, 0.15, 0.13] : [0.05, 0.1, 0.12], ...(L.x || {}) }); this.era = era; w.R.lens.play = 0.5; if (!g.sunDir) { const E = ENVS[g.env].sun, az = 2.3; g.rot = Math.atan2(E[2], E[0]) - Math.atan2(-Math.cos(az), Math.sin(az)); }
    this.ride = (n, role, i) => onCourse(n, C, era, role, i);
    await Promise.all([w.R.setLook(g), loadHeroes([this.ride(C.ride, 'ride'), ...C.obs.flatMap(n => [this.ride(n, 'obs', 0), this.ride(n, 'obs', 1)]), (C.lead || C.chase) && this.ride(C.lead || C.chase, 'lead'), ...(L.planes ? ['dakotap'] : []), ...(C.strikes && !C.air && C.ride !== 'uboat' ? ['zero'] : []), ...(C.land === 'sky' ? ['warship'] : []), ...(C.lead === 'shadow' || L.burn ? ['freighter'] : [])])]);
    this.root = w.add(new THREE.Group()); this.track = new THREE.Group(); this.root.add(this.track);
    const r = rng(m.def.seed || 3), half = L.wide || m.half + 1.5; this.half = half;
    if (L.sea !== undefined) { this.sea = water({ y: L.sea, size: 3000, amp: C.ride === 'swim' ? 0.08 : C.air ? 0 : 0.3, chop: C.air ? 1.8 : 1, color: L.water || 0x0a3a50, opacity: 1, rough: C.ride === 'swim' ? 0.22 : 0.06, flow: [0.02, -C.speed * 0.045] }); this.root.add(this.sea); }
    // one tileable stretch, repeated
    const tile = this.tile(r, half); await this.filled;
    for (let i = 0; i < NSEG; i++) { const s = i ? tile.clone() : tile; s.traverse(o => { if (o.isMesh) o.userData.shared = true; }); this.track.add(s); this.segs.push(s); }
    if (L.ground) {
      const far = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-PI / 2), plain(L.floor ? 0x6a6450 : 0x4a4a30, 1)); far.position.y = (L.floor || 0) - 1.5; this.root.add(far);
      if (!L.floor) { // a ring of distant hills closes the view down the road
        const b = new Batch({ far: true }), n = noise2(11), geo = new THREE.CylinderGeometry(700, 420, 1, 96, 6, true), P = geo.attributes.position;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), t = 0.5 - P.getY(i), a = Math.atan2(z, x), h = (L.hills || 10) * 2.2 + 30; P.setY(i, t * h * (0.25 + n.fbm(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, 4) * 1.6) - 5); }
        geo.scale(-1, 1, 1); geo.computeVertexNormals();
        b.add(geo, [L.ground[0] === 'sand' ? 'sand' : 'forest', { color: L.ground[0] === 'sand' ? 0xd8b890 : 0x7a8a60, desat: 1, alb: L.ground[0] === 'sand' ? 0.25 : 0.1 }], { scale: 60 });
        this.root.add(b.build({ shadow: false, receive: false }));
      }
    }
    if (L.clouds) {
      const tex = cloudTex(), mat = this.cloudMat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, depthWrite: false, opacity: 0.85 });
      for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(mat), k = r.range(120, 260); s.scale.set(k, k / 2, 1); s.position.set((i % 2 ? 1 : -1) * r.range(90, 500), r.range(30, 110), -r() * 1400 + 100); this.track.add(s); (this.clouds ||= []).push(s); }
    }
    // the vehicle
    this.car = new THREE.Group(); this.root.add(this.car);
    const ride = C.ride; this.alt = C.air ? 20 : 0;
    if (ride === 'foot' || ride === 'swim' || ride === 'chute' || ride === 'bicycle') {
      this.man = w.actor({ ...this.hero, hold: null }, 0, 0, PI);
      if (ride === 'swim' || ride === 'chute') this.man.noShadow = true;
      if (ride === 'swim') { this.man.setRim(0xc0e0ff, 0.3); this.man.play('swim'); this.man.pitch = C.land === 'rise' ? 1.0 : 1.35; }
      if (ride === 'chute') { this.man.play('clip', 'fall'); const c = model('chute'); c.position.y = -0.6; this.car.add(c); }
      if (ride === 'bicycle') { const b = model('bicycle'); b.rotation.y = PI; this.car.add(b); this.man.play('ride'); }
      if (C.carry) { this.mate = w.actor({ body: 'glory', head: 'glory', top: 0xc8b8a0, bot: 0xc8b8a0 }, 1, 0, PI); }
    } else {
      const b = hero(this.ride(ride, 'ride'), { or: ride }); b.rotation.y = PI; const s = { uboat: 0.22, dakota: 0.45, pamboat: 0.6 }[ride] || 1; b.scale.setScalar(s); if (ride === 'pamboat') b.position.y = -0.2; this.car.add(b); this.car.userData.body = b; if (this.onLand) w.cast(b, ride, s, 0.02);
    }
    this.pack = [];
    for (let i = 0; i < (C.pack || 0); i++) { const p = new THREE.Group(), b = model('bicycle'); b.rotation.y = PI; p.add(b); this.root.add(p); const a = w.actor(extraLook('student', i, 40), 0, 0, PI); a.play('ride'); this.pack.push({ p, a, o: i ? 2.6 : -2.6 }); }
    if (m.lead) {
      if (C.lead === 'shadow') { this.leadM = new THREE.Group(); const hull = hero('freighter', { far: true, or: 'workboat' }); hull.userData.def?.name === 'freighter' ? hull.scale.set(0.4, 0.5, 0.4) : hull.scale.set(1.1, 1, 2.2); hull.position.y = 12; hull.rotation.y = PI; this.leadM.add(hull); const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 70).rotateX(-PI / 2), zoneMat()); sh.userData.own = true; sh.position.y = -1.5; this.leadM.add(sh); this.zone = sh; }
      else { this.leadM = hero(this.ride(C.lead || C.chase, 'lead'), { or: C.lead || C.chase, i: 4 }); this.leadM.rotation.y = PI; if (this.onLand) w.cast(this.leadM, C.lead || C.chase, 1, 0.02); }
      this.root.add(this.leadM);
    }
    if (C.sharks) { this.shark = model('shark'); this.shark.visible = false; this.root.add(this.shark); }
    if (C.land === 'sky') for (let i = 0; i < 8; i++) { const s = hero('warship', { far: true, shadow: false }); s.scale.setScalar(0.6); s.position.set((i % 2 ? 1 : -1) * (45 + (i % 3) * 25), L.sea, -200 - i * 240); s.rotation.y = PI; this.track.add(s); (this.fixed ||= []).push(s); }
    if (C.land === 'drop') { const f = new THREE.Group(), b = new Batch(), F = ['concrete', { desat: 0.8, alb: 0.16, macro: 0.6, seam: 4 }];
      b.prism(F, [[-16, -50], [16, -50], [18, 20], [0, 60], [-18, 20]], 24, 0, -12, 0, { rx: -PI / 2 });
      b.put('turret', 0, 0, -30, PI); b.put('turret', 0, 0, 30); b.cyl(F, 5, 3, 0, 0, 5, { n: 16 }); b.put('turret', 0, 3, 5, PI, 0.9);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.rod('rust', [i * 3, 0, 18 + j * 3], [i, 24, 18 + j], 0.3); b.rod('rust', [i * 3, 0, 18 + j * 3], [-i * 2, 12, 18 + j * 2], 0.15); b.rod('rust', [i * 2, 12, 18 + j * 2], [-i, 24, 18 + j], 0.15); }
      b.cyl('rust', 3, 2.5, 0, 24, 18, { n: 10 }); f.add(b.build()); f.position.set(0, L.sea + 18, -m.len - 90); this.track.add(f); this.fixed = [f]; this.smokeAt = f; }
    if (C.land === 'rise') { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.2, '#fff9'); gr.addColorStop(0.5, '#fff3'); gr.addColorStop(1, '#fff0'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      const sun = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(0.8, 1.0, 1.0), fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sun.position.set(0, this.alt + 30, -160); sun.userData.own = true; this.root.add(sun); }
    if (C.strikes && !C.air && ride !== 'uboat') { this.strafer = hero('zero'); this.strafer.visible = false; this.root.add(this.strafer); }
    w.fx.weather(L.weather || null);
    this.lamp = { quiet: true, x: 0, y: 4, z: -8, color: 0xffe0b0, power: L.night || L.look === 'night' || L.look === 'under' || L.burn ? 30 : 0, range: 30 }; if (ride === 'swim' && !C.air) { this.lamp.power = L.burn ? 12 : 22; this.lamp.color = L.burn ? 0xffb070 : 0xa8c0ff; }
    w.R.setLamps(this.lamp.power ? [this.lamp] : []);
    this.ringGeo = C.air ? new THREE.RingGeometry(1.6, 4.2, 48, 1) : new THREE.OctahedronGeometry(0.32).scale(1, 1.6, 1);
    if (C.air) { const P = this.ringGeo.attributes.position, T = this.ringGeo.attributes.uv; for (let i = 0; i < P.count; i++) T.setXY(i, P.getX(i) / 8.4 + 0.5, P.getY(i) / 8.4 + 0.5); }
    this.ringMat = C.air ? gateMat(w.R.q.lite ? 0.6 : 1) : new THREE.MeshBasicMaterial({ color: w.R.q.lite ? new THREE.Color(1, 0.6, 0.1) : new THREE.Color(2.2, 1.3, 0.35), transparent: true, opacity: 0.85 });
    this.padGeo = new THREE.RingGeometry(1.1, 1.25, 40).rotateX(-PI / 2);
    if (C.obs.includes('mine')) this.mine = mineMesh();
    this.fireMat = fireMat(w.R.q.lite ? 0.6 : 1); this.fireGeo = new THREE.PlaneGeometry(4.2, 4.2).rotateX(-PI / 2);
    w.cut = true; this.camX = 0; this.frame(0);
    await settled(); await Promise.all([...w.actors].map(a => a.loaded));
    this.sound?.setAmb(L.amb, L.weather === 'rain');
  }
  get onLand() { return !this.m.C.air && this.L.sea === undefined && !this.L.floor; }
  tile(r, half) {
    const L = this.L, S = new SetCtx({ seed: 5, era: this.era, name: 'drive' }), g = new THREE.Group(), len = SEG;
    claim(S, { set: 'drive' }); S.r = r; S.b.shut = p => Math.abs(p[2]) > len / 2 - 0.01; S.b.age = 0.9;
    if (L.ground) {
      // noise wrapped around the tile so that its ends meet
      const nz = noise2(21), wrap = (x, z, f, o = 3) => { const a = z / len * PI * 2, R = len / (PI * 2) * f; return nz.fbm(Math.cos(a) * R + x * f * 0.8 + 40, Math.sin(a) * R + x * f * 0.6 + 40, o); };
      const fl = L.floor || 0, hgt = (x, z) => {
        const e = Math.max(0, Math.abs(x) - half - (L.floor ? 10 : 6)), n = wrap(x, z, 0.02, 4), ridge = 1 - Math.abs(wrap(x + 90, z, 0.035, 3) * 2 - 1);
        return fl + smooth(e / 70) * (L.hills || 8) * (0.25 + n * 1.1 + ridge * ridge * 0.5) + smooth(e / 8) * (wrap(x, z, 0.12, 2) - 0.5) * 1.6 + (L.floor ? (wrap(x, z, 0.08, 2) - 0.5) * 3 : 0) - 0.05;
      };
      S.height = hgt; S.land = { layers: L.ground }; S.b.ground = hgt;
      const t = terrain({ size: 360, seg: this.w.R.q.detail > 1 ? 80 : 48, inner: 100, height: hgt, layers: L.ground, albedo: L.albedo, cz: 0, splat: (x, z) => [0, 0] });
      const splat = (x, z) => { const q = wrap(x + 30, z, 0.06, 3), out = Math.abs(x) - half; return [L.road || L.floor ? Math.max(L.road ? 1 - clamp((out - 0.5) / 2.5, 0, 1) : 0, smooth((q - 0.5) * 5) * 0.8) : Math.max(1 - clamp((out + (q - 0.5) * 3) / 2, 0, 1), smooth((q - 0.6) * 5) * 0.6), L.floor ? 0 : smooth((wrap(x - 50, z, 0.04, 3) - 0.55) * 6) * clamp((out - 20) / 20, 0, 1)]; };
      // crop to the tile length
      const P = t.geometry.attributes.position, SP = t.geometry.attributes.splat; for (let i = 0; i < P.count; i++) { const z = P.getZ(i) / 360 * len; P.setZ(i, z); P.setY(i, hgt(P.getX(i), z)); SP.setXY(i, ...splat(P.getX(i), z)); }
      // normals from the height field itself, so neighbouring tiles meet without a crease
      const N = t.geometry.attributes.normal; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), nx = hgt(x - 1, z) - hgt(x + 1, z), nz = hgt(x, z - 1) - hgt(x, z + 1), l = Math.hypot(nx, 2, nz); N.setXYZ(i, nx / l, 2 / l, nz / l); }
      t.geometry.computeBoundingSphere(); g.add(t);
      if (L.trees) L.trees.forEach((k, ki) => { const l = []; const n = density(L.sparse ? 10 : L.planes ? 14 : 34); for (let i = 0; i < n; i++) { const x = (i % 2 ? 1 : -1) * (half + (L.planes ? 40 : 5) + r() ** 1.5 * 70), z = r() * len - len / 2; l.push({ x, z, y: hgt(x, z) - 0.2, s: r.range(0.8, 1.4), ry: r() * 6 }); } g.add(grove(k, l, { variants: 1, shadow: ki === 0, lod: Math.min(1, budget().lod) })); });
      if (!L.floor) {
        const d = rng(77), tropic = L.trees.includes('jungle'), dry = L.ground[0] === 'sand';
        const sow = (kind, n, a, c, s0, s1, o = {}) => { const l = []; for (let i = 0; i < density(n); i++) { const x = (i % 2 ? 1 : -1) * (half + a + d() ** 1.3 * (c - a)), z = d() * len - len / 2; l.push({ x, z, y: hgt(x, z) - (o.sink || 0.05), s: d.range(s0, s1), ry: d() * 6 }); } g.add(kind === 'rock' ? instanced(kind, l, { shadow: false }) : grove(kind, l, { shadow: false, variants: 1, tint: o.tint, lod: 0 })); };
        if (!dry) sow(tropic ? 'fern' : 'grass', 260, 1, 28, 0.9, 1.8, { tint: L.sparse ? 0xd8c080 : undefined });
        sow('bush', dry ? 30 : 50, 4, 50, 0.7, 1.6);
        sow('rock', dry ? 30 : 12, 8, 70, 0.6, dry ? 3.5 : 2.2, { sink: 0.4 });
        if (!dry && !L.sparse) sow(L.trees[0] === 'pine' ? 'farpine' : 'far', 70, 60, 170, 1.4, 2.4, { sink: 0.5 });
        if (tropic) sow('under', 24, 12, 60, 0.9, 1.5);
      }
      if (L.floor) { const l = []; for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * (12 + r() * 40), z = r() * len - len / 2; l.push({ x, z, y: hgt(x, z) - 1, s: r.range(2, 6), ry: r() * 6 }); } g.add(instanced('rock', l, { shadow: false })); }
    }
    if (L.road) {
      S.b.box(L.road === 'asphalt' ? 'asphalt' : sf('setts', { alb: 0.2, desat: 0.4 }), half * 2, 0.2, len, 0, -0.18, 0);
      if (L.road === 'asphalt') for (let z = -len / 2; z < len / 2; z += 10) for (const x of L.wide ? [0] : [-half / 3, half / 3]) S.b.box(plain(0xd8d0b0, 0.8), L.wide ? 0.8 : 0.15, 0.02, 4, x, 0.02, z + 2);
      if (L.road === 'asphalt' && !L.wide) for (const s of [-1, 1]) {
        S.b.box(plain(0xc8c8c0, 0.8), 0.14, 0.015, len, s * (half - 0.4), 0.02, 0, { bevel: 0 });
        if (S.ornate) { S.b.box(plain(0x9a9ea0, 0.45, 0.7), 0.06, 0.3, len, s * (half + 1.2), 0.45, 0); for (let z = -len / 2; z < len / 2; z += 5) S.b.box('pine', 0.15, 0.8, 0.15, s * (half + 1.32), -0.05, z, { bevel: 0 }); }
      }
    }
    if (L.city) {
      S.city = this.m.C.land; fronts(S).night = !!L.night;
      for (const s of [-1, 1]) {
        S.b.box(sf('paving', { alb: 0.24, desat: 0.6 }), 4, 0.15, len, s * (half + 2), 0, 0);
        for (let z = -len / 2; z < len / 2; z += 12) S.house(s * (half + 4), z + 6, -s * PI / 2, 12, 10, L.low ? 2 : r.int(3, 6), { wall: r.pick(L.city), color: r.pick([0xd8ccb4, 0xc8b8a0, 0xb0a898]), lit: L.night ? 0.4 : 0, shop: true, roof: L.low ? 'roof' : null, balcony: L.low, y: 0, lod: budget().orn > 1 ? 1 : 0 });
        for (let z = -len / 2 + 10; z < len / 2; z += 30) S.b.put('lamppost', s * (half + 0.6), 0, z);
        if (!L.low) for (let z = -len / 2; z < len / 2; z += 9) r();
      }
      S.b.box('concrete', 400, 0.2, len, 0, -0.4, 0);
    }
    if (L.houses) S.city = 'desert';
    if (L.houses) for (let i = 0; i < 4; i++) S.house((i % 2 ? 1 : -1) * (half + 14), -45 + i * 30, i % 2 ? -PI / 2 : PI / 2, 10, 8, 2, { wall: L.houses, y: 0, alone: true, lod: Math.min(1, budget().orn) });
    if (L.huts) for (let i = 0; i < 3; i++) S.hut((i % 2 ? 1 : -1) * (half + 8), -40 + i * 40, i % 2 ? -PI / 2 : PI / 2);
    if (L.planes) { S.b.put('dakota', -34, 2.2, -20, 0.6, 1, { y: 2.2 }); S.b.put('p38', 30, 1.6, 25, -0.8, 1, { y: 1.6 }); S.b.put('tent', 28, 0, -30); S.b.put('tower', -28, 0, 35); }
    if (this.m.C.land === 'highway' || this.m.C.land === 'pass') for (let z = -len / 2; z < len / 2; z += 40) { S.b.cyl('pine', 0.15, 9, -half - 4, 0, z, { n: 6 }); S.b.box('pine', 2.4, 0.15, 0.15, -half - 4, 8.4, z); if (S.ornate) for (const t of [-1, 1]) cable(S.b, [-half - 4 + t, 8.6, z], [-half - 4 + t, 8.6, z + 40], 0.8, 0.02); }
    if (L.isles) for (let i = 0; i < 2; i++) { const geo = new THREE.SphereGeometry(1, 48, 16, 0, PI * 2, 0, PI / 2), P = geo.attributes.position; for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k), n = 0.2 + S.n.fbm(x * 2.5 + i * 7, z * 2.5, 5) * 1.8; P.setXYZ(k, x * (0.85 + n * 0.3), Math.max(0, y * y * n), z * (0.85 + n * 0.3)); } geo.computeVertexNormals(); geo.scale(70 + r() * 60, 30 + r() * 30, 55); geo.translate((i ? 1 : -1) * (220 + r() * 150), L.sea - 2, r() * 80 - 40); S.far.add(geo, ['forest', { color: 0x6a9a48, desat: 1, alb: 0.14 }], { scale: 30, shade: p => 0.6 + 0.8 * S.n.fbm(p.x * 0.03, p.z * 0.03 + p.y * 0.05, 3) }); }
    if (L.shafts && S.ornate) {
      this.shaft = shaftMat(0x80d0ff, 0.03); const y = this.m.C.air ? 30 : 8;
      for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(1, 4, 40, 10, 1, true), this.shaft); s.position.set((i % 2 ? 1 : -1) * r.range(6, 30), y, r() * len - len / 2); s.rotation.z = 0.2; s.renderOrder = 5; g.add(s); }
    }
    if (L.burn) { S.far.put('workboat', 70, -3, -20, 0.4, 0.4, { rz: 0.3, hero: 'freighter', k: 0.3 }); S.far.put('workboat', -60, -2, 30, 2, 0.35, { rz: -0.3, hero: 'freighter', k: 0.3 }); }
    if (this.onLand) { S.name = L.city ? 'shanghai' : L.road ? 'road' : L.trees?.includes('palm') ? 'jungle' : 'forest'; S.area(-half - 6, half + 6, -len / 2 + 3, len / 2 - 3); S.lane = half; S.grade = {}; g.add(dress(S)); }
    g.add(S.b.build(), S.far.build({ shadow: false }));
    if (S.fronts) g.add(S.fronts.build());
    this.filled = fill(S, g, g);
    return g;
  }
  make(t) {
    const C = this.m.C; let o;
    if (t.pick) {
      o = new THREE.Group(); const g = new THREE.Mesh(this.ringGeo, this.ringMat); g.userData.shared = true; o.add(g); o.userData.gem = g;
      if (!C.air) { g.position.y = 1.2; const pad = new THREE.Mesh(this.padGeo, this.ringMat); pad.userData.shared = true; pad.position.y = 0.08; o.add(pad); if (C.ride === 'pamboat') o.scale.setScalar(1.3); }
    }
    else if (t.kind === 'mine') { o = this.mine.clone(); o.rotation.y = t.id; o.userData.y = 0.6; }
    else if (t.kind === 'fire') { o = new THREE.Mesh(this.fireGeo, this.fireMat); o.userData.shared = true; o.userData.y = 0.12; }
    else {
      const name = t.kind === 'debris' ? 'mcrate' : t.kind; o = hero(this.ride(name, 'obs', t.id), { or: name, i: t.id + 1, far: budget().tier < 2 }); const sx = modelSize(name)[0];
      const veh = ['car40', 'car90', 'truck', 'cart'].includes(name), s = veh ? 1 : clamp(t.r * 2.2 / Math.max(sx, 0.5), 0.6, 3);
      o.scale.setScalar(name === 'moneybox' ? 1.1 : s); o.rotation.y = veh ? (t.id % 3 ? PI : 0) : name === 'sandbags' || name === 'wire' || name === 'moneybox' ? (name === 'moneybox' ? PI / 2 : 0) : t.id;
      if (veh && this.m.half < 6) o.scale.setScalar(0.8);
      if (t.kind === 'debris') { o.scale.setScalar(2.5); o.rotation.set(t.id, t.id * 2, 0); }
      if (C.ride === 'swim' && t.kind === 'crate') { o.scale.setScalar(1.3); o.userData.y = -0.35; }
      if (t.kind === 'buoy') { o.scale.set(1.5, 1.15, 1.5); o.userData.y = -0.1; }
      if (C.ride === 'pamboat' && t.kind === 'rock') o.userData.y = -0.5;
      if (this.onLand && t.kind !== 'debris') this.w.cast(o, name, o.scale.x, 0.02);
    }
    this.root.add(o); return o;
  }
  event(e) {
    const w = this.w, m = this.m, y = this.alt + m.y;
    if (e.type === 'crash') { w.kick(0.8); w.R.fx.hurt = 0.8 * w.flashK; this.onHurt?.(); w.sparks(m.x, y + 1, -1.5, [6, 3, 1], 24); w.dust(m.x, y + 0.5, -1, 10); this.sound?.play('crash'); }
    if (e.type === 'bump') { w.kick(0.3); this.sound?.play('hit'); }
    if (e.type === 'smash') { w.kick(0.15); w.fx.burst(e.x, 1, m.s - e.s, 40, { k: PK.flake, speed: 7, up: 0.3, vy: 3, vz: -m.v * 0.5, s: 0.12, life: 1.6, c: [0.85, 0.8, 0.65], g: 3, drag: 1.5, spin: 8 }); this.sound?.play('smash', { vol: 0.6 }); }
    if (e.type === 'pick') { w.fx.burst(e.x, y + (this.m.C.air ? 0 : 1.2), -1, 14, { speed: 3, up: 0.3, s: 0.08, life: 0.5, c: [4, 3, 1.2], drag: 2 }); this.sound?.play('good'); }
    if (e.type === 'near') this.sound?.play('whoosh');
    if (e.type === 'warn') this.sound?.play('warn', { vol: 2 });
    if (e.type === 'strike') { for (let i = 0; i < 3; i++) if (this.L.look === 'under') w.fx.depthCharge(e.x, y, -8 - i * 9, 0.8); else w.fx.explode(e.x, y, -8 - i * 9, 0.6); w.kick(0.5); this.sound?.play('blast', { vol: 0.7 }); }
    if (e.type === 'shark') this.sound?.play('wave');
    if (e.type === 'passed') this.sound?.play('gold');
  }
  frame(dt) {
    const m = this.m, w = this.w, C = m.C, y0 = this.alt;
    // the world slides past; the vehicle stays near the origin
    U.uScroll.value.z = m.s % (SEG * 50);
    this.segs.forEach((s, i) => { const k = Math.floor(m.s / SEG) - 1 + i; s.position.z = -(k * SEG - m.s); });
    for (const f of this.fixed || []) { f.userData.z0 ??= f.position.z; f.position.z = f.userData.z0 + m.s; }
    for (const c of this.clouds || []) { c.userData.z0 ??= c.position.z; c.position.z = 150 - (((150 - c.userData.z0 - m.s) % 1400) + 1400) % 1400; }
    if (this.smokeAt && Math.random() < dt * 8) w.fx.spawn({ k: PK.smoke, x: 0, y: this.smokeAt.position.y + 2, z: this.smokeAt.position.z, vy: 8, s: 4, s1: 12, life: 5, c: [0.8, 0.1, 0.05], a: 0.7 });
    const view = Math.max(160, C.speed * 7), live = new Set();
    for (const t of m.things) {
      const d = t.s - m.s; if (d > view || d < (C.ride === 'pamboat' ? -9 : -15) || (t.gone && !t.struck) || (t.struck && d < -3)) continue;
      live.add(t.id); let o = this.objs.get(t.id); if (!o) this.objs.set(t.id, o = this.make(t));
      o.position.set(t.x, y0 + t.y + (o.userData.y || 0), -d); if (t.struck) { o.rotation.z += dt * 5; o.position.x += (t.x > m.x ? 1 : -1) * -d * 0.5; }
      if (t.kind === 'buoy') { o.rotation.z = Math.sin(w.time * 1.7 + t.id) * 0.08; o.rotation.x = Math.cos(w.time * 1.3 + t.id) * 0.06; }
      if (t.pick && !C.air) { o.userData.gem.rotation.y += dt * 2.5; o.userData.gem.position.y = 1.2 + Math.sin(w.time * 3 + t.id) * 0.15; }
      if (t.kind === 'fire' && d < 70) for (let k = dt * 10 * Math.max(w.R.q.parts, 0.6) + Math.random(); k > 1; k--) { const a = Math.random() * 6.28, q = Math.random() * 1.5; w.fx.spawn({ k: PK.flame, x: t.x + Math.cos(a) * q, y: 0, z: -d + Math.sin(a) * q, vz: m.v, s: 0.9 + Math.random() * 0.5, life: 0.8, c: [w.R.q.lite ? 0.55 : 1, 1, 1], a: 0.8, fin: 0.2, hold: 0.6 }); }
    }
    for (const [id, o] of this.objs) if (!live.has(id)) { o.removeFromParent(); this.objs.delete(id); }
    // strike lanes
    this.lanes ||= new Map();
    for (const s of m.strikes) { let l = this.lanes.get(s.id); if (!l) { l = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 2, 80).rotateX(-PI / 2), laneMat()); l.userData.own = true; l.renderOrder = 6; this.root.add(l); this.lanes.set(s.id, l); } l.position.set(s.x, y0 + (C.ride === 'uboat' ? -1 : 0.15), -30); l.material.uniforms.uA.value = 0.25 + 0.4 * (1 - s.t / s.T); }
    for (const [id, l] of this.lanes) if (!m.strikes.some(s => s.id === id)) { w.remove(l); this.lanes.delete(id); }
    if (this.strafer) { const s = m.strikes[0]; if (s) this.sf = { x: s.x, t: 1.5 - s.t }; else if (this.sf) this.sf.t += dt; this.strafer.visible = !!this.sf && this.sf.t < 3; if (this.sf) this.strafer.position.set(this.sf.x, 14, -160 + this.sf.t * 110); }

    const lean = m.vx / 12; this.car.position.set(m.x, y0 + m.y, 0);
    this.car.rotation.set(C.air && C.ride !== 'chute' ? m.vy * 0.03 : 0, -lean * 0.15, C.ride === 'chute' ? -lean * 0.12 : C.air ? -lean * 0.6 : C.ride === 'bicycle' ? -lean * 0.3 : lean * 0.04);
    this.car.visible = !(m.mercy > 0 && Math.floor(m.mercy * 10) % 2 && w.flashK > 0.3);
    if (this.man) {
      const a = this.man; a.x = m.x; a.z = 0; a.yaw = PI - lean * 0.3; a.speed = m.v;
      if (C.ride === 'swim') { a.still = !!C.sharks && m.holding; a.y = y0 + m.y - (C.air ? 1 : (C.sharks ? 1.0 + m.under * 0.36 : 1.04 + m.under * 1.2) - Math.sin(w.time * 2) * 0.03); if (C.sharks) a.pitch = m.under > 0.5 ? 0.3 : 1.35; }
      else if (C.ride === 'bicycle') { a.y = 0; a.z = 0; a.yaw = PI; } else a.y = y0 + m.y;
      if (this.mate) { this.mate.x = damp(this.mate.x, m.x + 0.9, 6, dt || 1); this.mate.z = 0.5; this.mate.speed = m.v; this.mate.y = 0; }
    }
    this.pack.forEach((p, i) => { const x = damp(p.x ?? m.x + p.o, clamp(m.x + p.o, -m.half - 1, m.half + 1), 2, dt || 1); p.x = x; const z = -5 - i * 3; p.p.position.set(x, 0, z); p.a.x = x; p.a.y = 0; p.a.z = z; p.a.speed = m.v; });
    if (this.leadM) { this.leadM.position.set(m.lead.x, 0, C.lead === 'shadow' ? -10 : -(m.lead.s - m.s)); if (this.zone) this.zone.material.uniforms.uC.value.set(m.inside ? 0x60ffb0 : 0xff5040); }
    if (this.shark) { this.shark.visible = !!m.shark; if (m.shark) { const a = m.shark.t * 1.6, R = 7 - Math.min(3, m.shark.t * 1.5); this.shark.position.set(m.x + Math.cos(a) * R, -0.35, -6 + Math.sin(a) * R); this.shark.rotation.y = -a; } }
    // chase camera
    const small = ['foot', 'swim', 'bicycle'].includes(C.ride), back = C.ride === 'dakota' ? 20 : C.ride === 'chute' ? 16 : C.ride === 'uboat' || C.ride === 'pamboat' ? 16 : C.ride === 'swim' ? 4.6 : small ? 5.5 : 9, up = C.ride === 'dakota' ? 6 : C.ride === 'swim' && !C.air ? 2.6 : small ? 2.4 : C.ride === 'chute' ? 1.5 : C.ride === 'uboat' ? 4.5 : 3.6;
    this.camX = dt ? damp(this.camX, m.x, 5, dt) : m.x; this.camY = dt ? damp(this.camY ?? m.y, m.y, 4, dt) : m.y;
    const portrait = w.cam.aspect < 1 ? 1.3 : 1;
    w.place(new THREE.Vector3(this.camX * 0.85, y0 + this.camY + up, back * portrait), new THREE.Vector3(this.camX, y0 + this.camY + (C.ride === 'swim' && !C.air ? -0.6 : small ? 1 : 1.5), -12), dt);
    w.R.focus.set(m.x, y0, -10); this.lamp.x = m.x; this.lamp.y = y0 + 5; if (C.ride === 'swim' && !C.air) { this.lamp.x = m.x + 2; this.lamp.y = 3.5; this.lamp.z = 3; }
    w.fovAdd = (m.boosting ? 10 : 3) * (m.v / C.speed);
    if (this.L.eng) this.sound?.engine(m.v / C.speed, this.L.eng);
    if (!C.air && !small && this.L.ground && !this.L.road && !this.L.floor && Math.random() < dt * 20) w.fx.spawn({ k: PK.smoke, x: m.x + (Math.random() - 0.5) * 2, y: 0.3, z: 2, vy: 0.8, vz: m.v * 0.6, s: 0.5, s1: 2, life: 1, c: [0.5, 0.42, 0.32], a: 0.25 });
    if ((C.ride === 'pamboat' || C.ride === 'swim') && !C.air && m.v > 1 && Math.random() < dt * 25) w.fx.spawn({ k: PK.smoke, x: m.x + (Math.random() - 0.5), y: 0.1, z: C.ride === 'pamboat' ? 4 : 0.6, vy: 0.3, vz: m.v * 0.6, s: 0.12, s1: 0.45, life: 0.6, c: this.L.look === 'night' ? [0.12, 0.15, 0.2] : this.L.burn ? [0.3, 0.22, 0.18] : [0.6, 0.65, 0.7], a: 0.22 });
    if (this.L.burn && Math.random() < dt * 6) for (const s of this.segs) for (const [x, z] of [[70, -20], [-60, 30]]) if (s.position.z + z < 20 && s.position.z + z > -200) w.fx.spawn({ k: PK.smoke, x: x + (Math.random() - 0.5) * 6, y: 2, z: s.position.z + z, vy: 7, vx: 2, vz: m.v, s: 5, s1: 16, life: 6, c: [0.03, 0.025, 0.02], a: 0.6, fin: 0.1 });
    if (this.L.burn && Math.random() < dt * 8) w.fx.spawn({ k: PK.fire, x: (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 40), y: 1, z: -Math.random() * 120 + 10, vy: 4, vz: m.v, s: 2.5, s1: 0.5, life: 1, c: [2, 0.6, 0.15], a: 0.5 });
  }
  destroy() {
    this.sound?.engine(null); this.w.fovAdd = 0; U.uScroll.value.z = 0; this.w.fx.clear();
    this.segs[0]?.traverse(o => { if (o.geometry && !o.isInstancedMesh) o.geometry.dispose(); });
    this.w.clearDyn(); this.w.R.setLamps([]);
    for (const k of ['ringGeo', 'padGeo', 'ringMat', 'fireMat', 'fireGeo', 'shaft']) this[k]?.dispose();
    this.mine?.traverse(o => o.geometry?.dispose()); this.cloudMat?.map.dispose(); this.cloudMat?.dispose();
  }
}
