// Turns simulation state into a rendered scene.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { loadProbes, probe, probeDome, OUTDOOR } from './gfx/probe.js';
import { ENV, variant, std, setTier } from './gfx/shade.js';
import { Sky, LOOKS, mixLook } from './gfx/sky.js';
import { tex, model, instance, cfg, KIT, sweep } from './gfx/assets.js';
import { loadGround, Ground, Tracks, rockMesh } from './gfx/terrain.js';
import { Actor, CAST, loadRig } from './gfx/actor.js';
import { Fx, glow, shafts } from './gfx/fx.js';
import { buildSet, need, P } from './gfx/sets.js';
import { useFloor } from './gfx/dress.js';
import { dressSite, loadSite } from './gfx/site.js';
import { blob, bevelBox } from './gfx/shapes.js';
import { painted } from './gfx/relief.js';
import { T, FEEL } from '../core/tuning.js';
import { clamp, damp, lerp, wrapAngle, smooth, rng } from '../core/util.js';
import { direct } from './director.js';
import { blocked } from '../core/world.js';
import { gestureOf } from '../core/voice.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CREW = ['watney', 'lewis', 'martinez', 'johanssen', 'vogel', 'beck'];
const SUIT_TINT = { lewis: [0.85, 0.9, 1.1], martinez: [1.1, 0.85, 0.8], johanssen: [1, 0.9, 1.1], vogel: [1.1, 1.05, 0.8], beck: [0.85, 1.05, 1] };
export const PEER_TINT = [[0.7, 0.9, 1.3], [1.3, 0.8, 0.7], [0.8, 1.2, 0.8], [1.2, 1.1, 0.6], [1.1, 0.8, 1.3], [0.7, 1.2, 1.2], [1.3, 1, 0.7], [0.9, 0.9, 0.9]];
const CENTRE = { x: 0, y: 0, zoom: 1 };
// How each kind of room takes its light from its photographed probe.
const ROOMS = {
  warm: { tint: [1.1, 0.95, 0.8], gain: 0.42, sat: 0.6, turn: 1, fog: [0.16, 0.12, 0.09] },
  office: { tint: [1.05, 1, 0.95], gain: 0.5, sat: 0.6, turn: 2.2, fog: [0.14, 0.14, 0.15] },
  cool: { tint: [0.85, 0.92, 1.15], gain: 0.3, sat: 0.3, turn: 0.5, fog: [0.06, 0.08, 0.13] },
  red: { tint: [1.6, 0.35, 0.25], gain: 0.35, sat: 0.2, turn: 0, fog: [0.2, 0.03, 0.02] },
  lab: { tint: [1, 1, 1], gain: 0.5, sat: 0.15, turn: 0.8, fog: [0.13, 0.13, 0.13] },
  ship: { tint: [0.95, 1, 1.08], gain: 0.42, sat: 0.4, turn: 1.6, fog: [0.1, 0.12, 0.15] },
  studio: { tint: [1, 0.95, 1], gain: 0.4, sat: 0.7, turn: 0, fog: [0.1, 0.07, 0.08] },
};
const CONTACT = { rover: [5, 8], trailer: [5, 8], mdv: [11, 10], tent: [5.5, 5.5], lander: [3, 2.4], pathfinder: [3.5, 3.5], hab: [17, 17] };
// Gestures by the feeling of a line: [clip, clip for the female rig, rate].
const GESTURE = { hot: ['angry', 'angry', 0.8], up: ['excited', 'talk2', 1.15], low: ['sad', 'sad', 1], muse: ['think', 'think', 1] };
const TOOL = { dig: 'shovel', sweep: 'broom', fix: 'wrench', cut: 'wrench', work: null };

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(T.fovDeg, 1, 0.1, 9000);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.fill = new THREE.PointLight(0xffffff, 0, 30, 1.5); this.scene.add(this.fill);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.orbit = { yaw: 0, pitch: 0.22, dist: 1, idle: 9 };
    this.trauma = 0; this.flash = 0; this.fade = 1; this.time = 0; this.envs = new Map();
    this.focus = V3(); this.camPos = V3(); this.camAt = V3(); this.peers = new Map();
    this.applyQuality();
  }
  applyQuality() {
    const q = (this.q = this.R.q);
    setTier(q.tier);
    for (const t of this.envs.values()) t.dispose(); this.envs.clear();
    cfg.aniso = q.aniso; cfg.half = !!q.half; cfg.keep = q.half ? 4 : 12; cfg.normals = q.detail > 0 || this.R.level === 'low';
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    if (this.fx) this.scene.remove(this.fx.group);
    this.fx = new Fx(q.fx); this.scene.add(this.fx.group);
    this.dropGround();
  }
  setQuality(l) { this.R.setQuality(l); this.applyQuality(); this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); }); }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  async load() {
    const lin = (n) => tex(`t/${n}.webp`, { srgb: false, repeat: true });
    const [noise, stars, wear, grain] = await Promise.all([lin('noise'), tex('stars.webp'), lin('wear'), lin('grain'), loadRig(), loadProbes(['day'])]);
    ENV.uNoise.value = noise; ENV.uWear.value = wear; ENV.uGrain.value = grain; this.R.fx.noise = noise; this.R.fx.light = this.sun; this.sky = new Sky(noise, stars); this.scene.add(this.sky.mesh);
    this.tracks = new Tracks(this.q.detail ? 2400 : 800); this.scene.add(this.tracks.mesh);
    // objective beacon
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: ENV.uTime, uC: { value: new THREE.Color(0.25, 1.0, 1.5) }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ float a = pow(max(1.0 - vUv.y, 0.0), 2.5) * (0.75 + 0.25 * sin(vUv.y * 24.0 - uTime * 3.0)); gl_FragColor = vec4(uC * a * 0.35 * uA, 1.0); }' });
    this.beacon = new THREE.Group();
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1, true).translate(0, 0.5, 0), bm);
    this.ringM = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.3, 2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.beacon.add(this.beam, this.ringM); this.beacon.visible = false; this.beam.renderOrder = this.ringM.renderOrder = 15; this.scene.add(this.beacon);
  }

  // ------------------------------------------------------------ environments
  envFor(key, make) {
    if (!this.envs.has(key)) { if (this.envs.size > (this.q.half ? 3 : 8)) { const k = this.envs.keys().next().value; this.envs.get(k).dispose(); this.envs.delete(k); } this.envs.set(key, make()); }
    return this.envs.get(key).texture;
  }
  setOutdoor(name, L = LOOKS[name] || LOOKS.day, size = 28) {
    this.sky.probeName = OUTDOOR[name] || 'day'; ENV.uFloorBox.value.w = 0;
    this.sky.setLook(L); this.sky.mesh.visible = true; this.look = L; this.lookName = name;
    this.scene.environment = this.envFor('o' + name, () => this.sky.capture(this.R.pmrem)); this.scene.environmentIntensity = L.amb;
    this.scene.background = null;
    this.sun.color.setRGB(...L.sunCol); this.sun.intensity = L.sunI; this.sunDir = ENV.uSunDir.value.clone(); this.shadowSize = size;
    this.hemi.intensity = 0.25 * L.amb; this.hemi.color.setRGB(...L.hor); this.hemi.groundColor.setRGB(0.3, 0.18, 0.1);
    const F = this.R.fx; F.exp = L.exp; F.sun.copy(this.sunDir);
    F.bloom = 0.05; F.thr = 1.4; F.sat = 1.0; F.con = 0.18; F.vig = 0.35; F.lift.set(0.004, 0.004, 0.006); F.gain.set(1, 1, 1);
    Object.assign(F, { ao: 0.75, aoRad: 0.7, contact: L.sunI > 1 ? 0.45 : 0.2, contactLen: 0.3, bounce: 0.5 });
    const low = 1 - smooth(0.15, 0.6, L.sun[1]);
    F.vol.set(L.stars ? 0.0006 : L.clouds !== undefined ? 0.0004 : (0.0016 + low * 0.0016) * (L.fog > 0.005 ? 2.0 : 1), size * 2.2, 0.08, L.base || 0);
    F.volCol.setRGB(...L.sunCol).lerp(new THREE.Color(...L.hor).multiplyScalar(1.6), 0.5).multiplyScalar(Math.max(L.sunI, 0.8)); F.volBox.set(0, 0, 0, 0.85);
    this.dustCol = new THREE.Color(...L.hor).multiplyScalar(0.9);
    this.fx.tint.copy(this.dustCol); this.fx.setDust(L.dust, this.dustCol);
    this.fx.wind.set(-3, 0, 1).multiplyScalar(L.dust > 2 ? 7 : L.dust >= 1 ? 2 : 1);
    ENV.uGlow.value = L.stars ? 1.6 : 1;
    this.cam.near = 0.15; this.cam.far = 9000; this.cam.updateProjectionMatrix();
  }
  async setSpace(kind, o = {}) {
    const earth = kind === 'earth';
    const [planet, clouds] = await Promise.all([tex(earth ? 'earth.webp' : o.globe ? 'mars.webp' : 'mars_hi.webp', { repeat: !earth && !o.globe }), earth ? tex('clouds.webp', { srgb: false }) : null]);
    if (!earth && !o.globe) { planet.wrapS = planet.wrapT = THREE.MirroredRepeatWrapping; planet.needsUpdate = true; }
    const cfgS = { planet, clouds, earth, center: o.center || [0, -2600, -1500], radius: o.radius || 2200, swath: earth || o.globe ? 0 : 1.6, sun: o.sun || [0.8, 0.6, 0.3], rot: o.rot || (earth ? [0.4, 2.2, 0] : [1.2, 0.3, 0]) };
    ENV.uFloorBox.value.w = 0;
    this.sky.setSpace(cfgS); this.sky.mesh.visible = true; this.look = null; this.lookName = 'space';
    this.scene.environment = this.envFor('s' + kind, () => this.sky.capture(this.R.pmrem)); this.scene.environmentIntensity = 1.2; this.scene.background = null;
    this.sun.color.setRGB(1, 0.97, 0.93); this.sun.intensity = 4.2; this.sunDir = ENV.uSunDir.value.clone(); this.shadowSize = o.size || 70;
    this.hemi.color.setRGB(0.3, 0.35, 0.45); this.hemi.groundColor.setRGB(...(earth ? [0.3, 0.45, 0.8] : [0.8, 0.45, 0.25])); this.hemi.intensity = 0.5;
    const F = this.R.fx; F.exp = 1.0; F.sun.copy(this.sunDir); F.vol.set(0, 0, 0, 0);
    Object.assign(F, { aoRad: 1.2, contact: 0.5, contactLen: 0.5, bounce: 0.4 }); F.bloom = 0.07; F.thr = 1.3; F.sat = 1.05; F.con = 0.15; F.vig = 0.3; F.lift.set(0, 0, 0.002); F.gain.set(1, 1, 1); F.ao = 0.6;
    this.fx.setDust(0, new THREE.Color()); this.fx.wind.set(0, 0, 0); this.fx.tint.setRGB(0.8, 0.85, 0.9);
    ENV.uGlow.value = 1.5; this.cam.near = 0.2; this.cam.far = 6000; this.cam.updateProjectionMatrix();
  }
  setIndoor(o) {
    this.sky.mesh.visible = false; this.look = null; this.lookName = 'in';
    this.scene.background = new THREE.Color(0x000000);
    const E = ROOMS[o.env] || ROOMS.warm;
    this.scene.environment = probe(o.env) ? this.envFor('i' + o.env, () => { const sc = new THREE.Scene(); sc.add(probeDome(o.env, E)); return this.R.pmrem.fromScene(sc, 0.03); }) : null;
    useFloor(o.bakeFloor?.());
    this.scene.environmentIntensity = o.envI;
    this.sun.color.set(o.key.col); this.sun.intensity = o.key.i; this.sunDir = V3(...o.key.dir).normalize(); this.shadowSize = o.key.size;
    this.hemi.color.set(o.amb[0]); this.hemi.groundColor.set(o.amb[1]); this.hemi.intensity = o.amb[2] * 0.7;
    const key = new THREE.Color(o.key.col), fl = new THREE.Color(o.floorCol ?? o.amb[1]);
    ENV.uBounce.value.copy(fl).multiply(key).multiplyScalar(0.22 * o.key.i); ENV.uBounce2.value.copy(new THREE.Color(o.amb[0])).multiplyScalar(0.05 * o.amb[2]);
    ENV.uRim.value.copy(key).lerp(new THREE.Color(o.rim ?? 0xbfd4ff), 0.5).multiplyScalar(0.35 + 0.3 * o.key.i);
    ENV.uGlow.value = 1;
    // a thin haze gives every room depth
    const fog = o.fog || [E.fog[0] * o.amb[2], E.fog[1] * o.amb[2], E.fog[2] * o.amb[2], o.haze ?? 0.006];
    ENV.uFogCol.value.setRGB(fog[0], fog[1], fog[2]); ENV.uFogSun.value.copy(ENV.uFogCol.value); ENV.uFog.value.set(fog[3], 0.01, 0, 0.8);
    ENV.uSunDir.value.copy(this.sunDir); ENV.uSunCol.value.copy(key).multiplyScalar(o.key.i * 0.5);
    const F = this.R.fx; F.exp = 1.15; F.bloom = 0.07; F.thr = 1.1; F.sat = 1.05; F.con = 0.15; F.vig = 0.4; F.lift.set(0.003, 0.004, 0.006); F.gain.set(1, 1, 1);
    Object.assign(F, { ao: 0.9, aoRad: 0.5, contact: 0.4, contactLen: 0.18, bounce: 0.8 }); F.sun.copy(this.sunDir);
    const room = o.room || [6, 4, 6];
    F.vol.set(o.shafts ?? 0.002, 30, 0.05, 0); F.volCol.copy(key).multiplyScalar(o.key.i); F.volBox.set(room[0], room[1], room[2], 0);
    this.fx.setDust(0, new THREE.Color()); this.fx.wind.set(0, 0, 0); this.fx.tint.setRGB(0.3, 0.25, 0.22);
    this.cam.near = 0.08; this.cam.far = 400; this.cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ staging
  dropGround() { if (this.ground) { this.scene.remove(this.ground.group); this.ground.dispose(); this.ground = null; } }
  clear() {
    if (this.stage) {
      for (const a of this.stage.actors) a.dispose();
      this.stage.group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose();
        if (o.userData.own && o.material?.map?.isCanvasTexture) o.material.map.dispose();
      });
      this.scene.remove(this.stage.group);
    }
    for (const p of this.peers.values()) p.obj?.removeFromParent();
    this.peers.clear(); this.stage = null; this.fx.clear(); this.beacon.visible = false; this.fill.intensity = 0; this.fill.distance = 30; this.fill.decay = 1.5; this.cine = null; this.reveal = null;
    this.frame = null; this.frameK = null; this.trauma = 0; this.flash = 0; Object.assign(this.R.fx, { hurt: 0, frost: 0, blur: 0 });
    if (this.sky) this.sky.mars.uniforms.uFlash.value = 0;
  }
  // Soft shadow where something meets the ground.
  contact(st, o, w, d) { const m = blob(w, d, this.q.ao ? 0.45 : 0.65); m.userData.of = o; st.group.add(m); (st.blobs ||= []).push(m); }
  updContacts(st) {
    const G = st.S.ground;
    const lay = (m, o, lift) => {
      const p = o.position, y = G(p.x, p.z), h = Math.max(0, p.y - y);
      m.visible = o.visible && o.parent === st.group && h < 2.5; if (!m.visible) return;
      m.position.set(p.x, y + lift, p.z); m.rotation.set(0, o.rotation.y, 0, 'YXZ');
      if (st.S.terrain) { const e = 0.8, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y); m.rotation.x = -Math.atan2(G(p.x + s * e, p.z + c * e) - G(p.x - s * e, p.z - c * e), 2 * e); m.rotation.z = Math.atan2(G(p.x + c * e, p.z - s * e) - G(p.x - c * e, p.z + s * e), 2 * e); }
      m.material.uniforms.uK.value = m.userData.k * (1 - h / 2.5);
    };
    for (const a of st.actors) if (a.blob) {
      if (a.spot?.float) { a.blob.visible = false; continue; }
      const p = a.root.position; lay(a.blob, a.root, st.S.terrain ? 0.06 : (st.set?.under?.(p.x, p.z) || 0) + 0.012);
      if (a.spot && a.spot.y > 0.05) { a.blob.position.y = a.spot.y + 0.012; a.blob.material.uniforms.uK.value = a.blob.userData.k; }
    }
    for (const m of st.blobs || []) lay(m, m.userData.of, 0.08);
  }
  async actor(st, who, o = {}) {
    const a = await Actor.create(who, { tint: o.suit ? SUIT_TINT[who] : undefined, ...o });
    st.actors.push(a); st.group.add(a.root);
    if (st.S.set !== 'space') { a.blob = blob(1.3, 1.3, this.q.ao ? 0.4 : 0.6); st.group.add(a.blob); } if (!st.cast[who]) st.cast[who] = a; return a;
  }

  async show(sim) {
    const token = (this.token = {});
    const b = sim.beat, S = sim.S;
    const st = { group: new THREE.Group(), actors: [], cast: {}, ids: {}, sim, b, S, t: 0, later: [], drops: [] };
    // preload before tearing down so the old frame stays up
    if (S.terrain || S.set === 'pad') await loadProbes([OUTDOOR[S.set === 'pad' ? (S.look === 'cold' ? 'cold' : 'earth') : S.look] || 'day']).catch(() => {});
    if (S.terrain) await Promise.all([loadGround(), loadSite(), need(['tools', 'habkit', 'farmkit']), ...[...new Set(S.props.map((p) => p.m))].filter((m) => MODELS.has(m)).map(model), ...(b.kind === 'drive' ? [model('rover'), model('trailer')] : [])]);
    if (token !== this.token) return false;
    this.clear(); this.stage = st; this.scene.add(st.group);
    if (S.terrain) await this.stageOutdoor(st);
    else if (S.set === 'space' || S.set === 'pad') { if (this.ground) this.ground.group.visible = false; this.tracks.mesh.visible = false; }
    else {
      if (this.ground) this.ground.group.visible = false; this.tracks.mesh.visible = false;
      const o = (st.set = await buildSet(S, b, this.q)); st.group.add(o.group); Object.assign(st.ids, o.ids);
      await loadProbes([o.env]).catch(() => {});
      this.setIndoor(o);
      if (!this.q.vol && this.q.tier > 0) { // stand-ins for the traced light in the air
        if (o.window) o.group.add(shafts(...o.window, this.sunDir, o.key.col, 0.035 * o.key.i));
        for (const l of o.lights.slice(0, this.q.lights)) { const s = glow(l.color, 2.5, 0.05 * Math.min(1, l.intensity / 6)); s.position.copy(l.position); o.group.add(s); }
      }
      await this.stageCast(st);
    }
    await direct(this, st);
    if (token !== this.token) return false;
    this.snap = true; this.fade = 1; sweep(this.scene);
    return true;
  }

  async stageOutdoor(st) {
    const { S, b, sim } = st;
    const gkey = S.terrain.seed + ':' + (S.route ? b.id : '');
    if (!this.ground || this.ground.key !== gkey) { this.dropGround(); this.ground = new Ground(S, this.q); this.ground.key = gkey; this.scene.add(this.ground.group); this.tracks.clear(); }
    this.ground.group.visible = true; this.tracks.mesh.visible = true;
    const L = { ...(LOOKS[S.look] || LOOKS.day), base: S.ground(S.bound.x, S.bound.z) };
    this.setOutdoor(S.look, L, b.kind === 'drive' ? 40 : b.kind === 'fly' ? 50 : 26);
    const solar = {};
    for (const p of S.props) {
      if (p.hidden || p.m === 'boulder') continue;
      const y = S.ground(p.x, p.z) + (p.y || 0);
      if (p.m === 'solar') { (solar[p.bank || 'x'] ||= []).push(p); continue; }
      let o;
      if (MODELS.has(p.m)) { o = instance(await model(p.m), p.parts || {}); if (p.core) this.coreOnly(o); }
      else if (KIT[p.m]) o = P(p.m);
      else if (p.m === 'mound') { o = new THREE.Group(); for (let i = 0; i < 4; i++) { const r = rockMesh(i, 1.3 - i * 0.2); r.scale.y *= 0.4; r.position.set(Math.cos(i * 2) * 0.5, -0.08, Math.sin(i * 2) * 0.5); o.add(r); } }
      else if (p.m === 'ramp') { o = new THREE.Group(); const R = rng(4); for (let i = 0; i < 26; i++) { const u = R(), r = rockMesh(i, 0.7 + R() * 0.4); r.position.set(u * 2.6 - 1.1, (1 - u) * 2.0 * R(), (R() - 0.5) * 1.6); r.rotation.y = R() * 6; o.add(r); } }
      else continue;
      o.position.set(p.x, y, p.z); o.rotation.set(0, p.yaw, p.roll || 0, 'YXZ'); if (p.s) o.scale.setScalar(p.s);
      if (p.lopsided) o.scale.set(1, 0.93, 0.97);
      if (p.cargo) { const c = instance(await model('lander')); this.coreOnly(c); c.position.set(0, 2.5, -1.6); o.add(c); }
      if (p.text) o.add(this.label(p.text));
      if (p.live) { const h = o.userData.parts.hga; h.rotation.x = -0.6; }
      st.group.add(o); st.ids[p.id || p.m] ||= o; o.userData.p = p;
      const fp = CONTACT[p.m]; if (fp && !p.hidden && !p.later) this.contact(st, o, ...fp);
      if (p.later) { o.visible = false; st.later.push({ o, n: p.later }); }
    }
    if (Object.keys(solar).length) {
      const M = await model('solar'), geo = M.parts.body.geo, m4 = new THREE.Matrix4();
      st.banks = {};
      for (const k in solar) {
        const L2 = solar[k], dusty = L2[0].dusty || (b.kind === 'field' && b.items.some((i) => i.verb === 'sweep' && i.at === k));
        const im = new THREE.InstancedMesh(geo, dusty ? variant(M.mat, { dust: 0.9 }) : M.mat, L2.length);
        L2.forEach((p, i) => im.setMatrixAt(i, m4.makeRotationY(p.yaw).setPosition(p.x, S.ground(p.x, p.z), p.z)));
        im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); st.group.add(im); st.banks[k] = im;
      }
    }
    if (S.look === 'night' || S.look === 'storm') { const r = st.ids.rover2; if (r) { const l = new THREE.PointLight(0xffe0c0, S.look === 'night' ? 45 : 30, 25, 1.5); l.position.set(r.position.x - 3, r.position.y + 3.5, r.position.z); st.group.add(l); st.lamps = [l]; } }
    if (b.kind === 'field') {
      st.hero = await this.actor(st, b.pov, { suit: true });
      st.mates = [];
      for (const [i, w] of (b.cast || '').split(',').filter(Boolean).entries()) { const a = await this.actor(st, w, { suit: true }); a.off = [(i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 1.3), 2.5 + (i >> 1) * 2 - (b.id === '12.searchwest' ? 3 : 0)]; a.root.position.set(sim.p.x + a.off[0], 0, sim.p.z + a.off[1]); a.root.rotation.y = sim.p.yaw; st.mates.push(a); }
      if (b.look === 'storm' || b.look === 'night') { const l = new THREE.PointLight(0xfff0e0, 6, 14, 1.5); l.position.set(0, 2.2, 0.8); st.hero.root.add(l); }
      this.orbit.yaw = sim.p.yaw; this.orbit.pitch = 0.2;
    }
    dressSite(st, this.q);
    if (b.kind === 'drive') await this.stageDrive(st);
  }
  coreOnly(o) { // hide the bench: clip everything below the core
    const body = o.userData.parts.body, g = body.geometry;
    if (!g.userData.core) {
      const pos = g.attributes.position, idx = g.index.array, keep = [];
      for (let i = 0; i < idx.length; i += 3) { const ok = [0, 1, 2].every((k) => pos.getY(idx[i + k]) > 0.9 && Math.abs(pos.getX(idx[i + k])) < 0.8 && !(pos.getX(idx[i + k]) > 0.5 && pos.getZ(idx[i + k]) > 0.25 && pos.getY(idx[i + k]) < 1.15)); if (ok) keep.push(idx[i], idx[i + 1], idx[i + 2]); }
      const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(keep); c.computeBoundingSphere(); c.userData.shared = true; g.userData.core = c;
    }
    body.geometry = g.userData.core;
  }
  label(text, w = 0.34, h = 0.24) {
    const c = document.createElement('canvas'); c.width = 256; c.height = Math.round((256 * h) / w); const g = c.getContext('2d');
    g.fillStyle = '#eee8dc'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n'); g.font = `700 ${Math.min(c.height * 0.7, (c.height / lines.length) * 0.8, (c.width / Math.max(...lines.map((l) => l.length))) * 1.5)}px sans-serif`;
    lines.forEach((l, i) => g.fillText(l, c.width / 2, (c.height * (i + 0.5)) / lines.length));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: t, roughness: 0.9 })); m.position.set(0, 1.5, 0.025); m.userData.own = true; return m;
  }

  async stageDrive(st) {
    const { S, sim, b } = st, s = S.st;
    st.car = instance(await model('rover'), { kit: s.has('rovermod') || s.has('rig2') || !!b.tow, racks: s.has('rig2') }); st.group.add(st.car); this.contact(st, st.car, ...CONTACT.rover);
    if (s.has('cargo')) { const c = instance(await model('lander')); this.coreOnly(c); c.position.set(0, 2.5, -1.6); st.car.add(c); }
    if (sim.trailer) {
      st.tow = instance(await model('trailer'), { lid: false, balloon: s.has('balloon') }); st.group.add(st.tow); this.contact(st, st.tow, ...CONTACT.rover);
      st.bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6).rotateX(Math.PI / 2), painted(0x333333, 0.5, 0.8)); st.bar.position.set(0, 0.7, 3.7); st.tow.add(st.bar);
    }
    for (const x of [-0.7, 0.7]) { const g = glow(0xfff0d8, 1.6, 1.5); g.position.set(x, 1.3, 3.2); st.car.add(g); }
    if (b.nav === 'phobos') {
      const t = await tex('phobos.webp'); const g = new THREE.IcosahedronGeometry(30, 4); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i); v.multiply(V3(1.25, 0.9, 1)).multiplyScalar(1 + Math.sin(v.x * 0.2) * Math.sin(v.z * 0.17) * 0.06); p.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals(); st.phobos = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 4, roughness: 1, emissive: 0x554433, emissiveMap: t, fog: false })); st.phobos.userData.own = true; st.group.add(st.phobos);
    }
    this.orbit.yaw = sim.v.yaw; this.orbit.pitch = 0.16; this.orbit.off = 0; st.lastTrack = 0;
  }

  async stageCast(st) {
    const { b, S, sim } = st, o = st.set;
    if (b.kind === 'field') { st.hero = await this.actor(st, b.pov, { suit: S.st.has('depress') }); this.orbit.yaw = sim.p.yaw; this.orbit.pitch = 0.3; return; }
    let who = [b.pov, ...(b.cast || '').split(',')].filter((w) => w && CAST[w]?.[0]);
    if (S.set === 'hermes') { // family on the line; crewmates who speak join in
      who = who.filter((w) => CREW.includes(w));
      for (const it of b.items) if (CREW.includes(it.who) && !who.includes(it.who)) who.push(it.who);
    } else if (S.set !== 'hab' && S.set !== 'cabin' && S.set !== 'lock') who = who.filter((w) => !CREW.includes(w));
    who = [...new Set(who)];
    const used = new Set();
    let spots = o.spots;
    if (S.set === 'hab' && who.length === 1) { const a = S.anchors[b.at] || S.anchors.center; spots = [{ x: a.x, z: a.z, y: 0, yaw: Math.atan2(a.lx - a.x, a.lz - a.z), anim: b.kind === 'talk' ? 'idle' : 'table' }]; st.solo = true; }
    else if (S.set === 'hermes' && who.length <= 2 && !spots[0].anim.startsWith('s')) spots = [{ ...spots[0], x: -0.7, z: 0.3, yaw: 1.9 }, { ...spots[1], x: 0.7, z: 0, yaw: -1.3 }];
    const made = await Promise.all(who.slice(0, spots.length).map(async (w, i) => {
      let body = CAST[w][0];
      if (used.has(body)) body = ['mitch', 'rich', 'teddy', 'bruce', 'venkat', 'cathy'].find((x) => !used.has(x) && !who.some((q) => CAST[q][0] === x)) || body;
      used.add(body);
      const a = await this.actor(st, body, { suit: !!o.suit }); st.cast[w] = a; a.who = w; return [a, spots[i]];
    }));
    for (const [a, s] of made) this.seat(a, s);
    const pool = ['cathy', 'rich', 'annie', 'mitch', 'mindy', 'bruce'].filter((x) => !used.has(x));
    await Promise.all(o.extras.map(async (s, i) => { const a = await Actor.create(pool[i % pool.length] || 'rich'); st.actors.push(a); st.group.add(a.root); this.seat(a, s); a.extraNpc = true; }));
  }
  seat(a, s) { a.root.position.set(s.x, s.y || 0, s.z); a.root.rotation.y = s.yaw; a.spot = s; a.idle = s.anim || 'idle'; a.play(a.idle === 'idle' && !a.B.suit ? 'listen' : a.idle, 0); if (a.idle === 'idle') a.idle = a.anim; }

  // ------------------------------------------------------------ events
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  flashUp(a, c = 0xffffff) { this.flash = Math.min(1, this.flash + a); this.R.fx.flashCol.set(c); }
  handle(e) {
    const st = this.stage; if (!st) return;
    const { sim, S } = st, G = S.ground, out = !!S.terrain;
    st.onEvent?.(e);
    switch (e.type) {
      case 'step': if (out) { const s = e.foot ? 0.14 : -0.14; this.tracks.quad(G, e.x + Math.cos(e.yaw) * s, e.z - Math.sin(e.yaw) * s, e.yaw, 0.09, 0.16, 0); if (sim.p.speed > 3.5) this.fx.puff(e.x, G(e.x, e.z), e.z, { n: 1, s: 0.5, a: 0.25, life: 1.2 }); } break;
      case 'land': if (out) this.fx.puff(sim.p.x, sim.p.y, sim.p.z, { n: 6, s: 0.7, sp: 1.5 }); break;
      case 'task': this.syncDrops(); break;
      case 'pickup': this.syncDrops(); this.fx.puff(e.x, G(e.x, e.z), e.z, { n: 5, s: 0.6 }); break;
      case 'lift': this.setCarry(true, e.item); break;
      case 'drop': this.setCarry(false); if (out) this.fx.puff(sim.p.x, sim.p.y + 0.2, sim.p.z, { n: 5, s: 0.7 }); break;
      case 'workStart': this.setTool(TOOL[e.verb]); break;
      case 'taskDone': {
        this.setTool(null); this.setCarry(false);
        for (const l of st.later) if (e.i + 1 >= l.n && !l.o.visible) { l.o.visible = true; l.t = 0; if (out) this.fx.puff(l.o.position.x, l.o.position.y, l.o.position.z, { n: 10, s: 1.5, sp: 3 }); }
        if (st.banks?.[e.item.at]?.material.userData.U) st.banks[e.item.at].material.userData.U.uDust.value = 0;
        if (e.remote && FEEL.reveal) this.reveal = { at: V3(e.at.lx, G(e.at.lx, e.at.lz) + (e.at.tall || 3), e.at.lz), t: 0 };
        if (st.b.id === '12.evac' && e.i === 1) { this.shake(1); this.flashUp(0.8); }
        break;
      }
      case 'knocked': this.shake(0.6); this.hurt = 0.8; break;
      case 'gust': this.shake(0.3); break;
      case 'bump': this.shake(clamp(e.v / 14, 0.25, 0.8)); if (e.x !== undefined) this.fx.puff(e.x, G(e.x, e.z) + 0.5, e.z, { n: 12, s: 2, sp: 4 }); break;
      case 'thump': this.shake(clamp(e.v / 15, 0.1, 0.4)); break;
      case 'recover': this.snap = true; break;
      case 'line': if (!this.voiced?.() || !e.line) this.speak(e.line && { who: e.line.who, gest: gestureOf(st.b, e.line.j !== undefined ? `/r${e.line.i}.${e.line.j}` : `/i${sim.i}`) }); break;
    }
  }
  syncDrops() {
    const st = this.stage, sim = st.sim;
    for (const d of st.drops) d.removeFromParent(); st.drops = [];
    if (!sim.drops || sim.over) return;
    const at = sim.item.at;
    for (const d of sim.drops) {
      if (d.got) continue;
      let o;
      if (at === 'waste') o = P('sack'); else if (at === 'inhab') o = P('spuds'); else if (at === 'panels') { o = new THREE.Mesh(bevelBox(1.6, 0.05, 0.9, 0.01), this.panelMat ||= painted(0x1a2a50, 0.3, 0.6)); o.rotation.z = 0.15; o.userData.own = true; }
      else if (at === 'site2') o = new THREE.Group(); else { o = glow(0xffd0a0, 0.8, 2); }
      o.position.set(d.x, st.S.ground(d.x, d.z) + (at === 'center' ? 1 : 0.05), d.z); o.rotation.y = d.x * 3; st.group.add(o); st.drops.push(o);
    }
  }
  setCarry(on, item) {
    const st = this.stage, h = st.hero; if (!h) return;
    h.holdT = on ? 1 : 0;
    if (st.carried) { st.carried.removeFromParent(); st.carried = null; }
    if (!on) return;
    const l = item.label.toLowerCase();
    const name = /soil|load|container|dirt|live/.test(l) ? 'soilbag' : /tank/.test(l) ? 'canister' : /strut/.test(l) ? 'strut' : /rock/.test(l) ? null : /seedling/.test(l) ? 'sack' : 'carry';
    const o = name ? P(name) : rockMesh(1, 0.5);
    o.position.set(0, name === 'soilbag' || name === 'sack' ? 0.95 : 1.1, 0.5); if (name === 'strut') { o.rotation.y = Math.PI / 2; o.scale.setScalar(0.7); }
    h.root.add(o); st.carried = o;
  }
  setTool(name) {
    const st = this.stage, h = st.hero; if (!h) return;
    if (st.tool) { st.tool.removeFromParent(); st.tool = null; }
    if (!name) return;
    const o = (st.tool = P(name)); o.position.set(-0.1, name === 'broom' ? 0.85 : 0.8, 0.55); o.rotation.x = -0.5; h.root.add(o);
  }
  speak(line) {
    const st = this.stage; if (!st) return;
    const who = line?.who, was = st.speaker; st.speaker = st.cast[who] || null; st.lineT = 0;
    const puzzle = st.b.kind !== 'talk';
    for (const a of st.actors) {
      if (a.extraNpc || !a.spot) continue;
      const on = a === st.speaker; a.talk = on && !a.B.suit; a.voice = on ? line.level || null : null;
      const g = on ? GESTURE[line.gest] : null, clip = g && (g[a.g === 'f_' ? 1 : 0] || g[0]);
      if (on && was === a && a.voice && a.gest === line.gest) continue;
      a.jaw = 0; a.gest = on ? line.gest : undefined;
      if (a.idle !== 'sit' && !(puzzle && a.idle === 'table')) { a.play(on ? clip || (Math.random() < 0.5 ? 'talk' : 'talk2') : a.idle, 0.4); a.rate = g?.[2] || 1; }
      if (st.speaker && !on) { const d = st.speaker.root.position.clone().sub(a.root.position); a.lookT = clamp(wrapAngle(Math.atan2(d.x, d.z) - a.root.rotation.y), -1.1, 1.1); } else a.lookT = 0;
    }
    if (!puzzle && st.speaker && st.speaker !== st.shotOf) { st.shotOf = st.speaker; st.cut = (st.cut || 0) + 1; st.cutT = 0; }
  }

  // Applies what happened before a restored checkpoint, without effects.
  replay(events) {
    const st = this.stage; if (!st) return;
    for (const e of events) {
      st.onEvent?.(e);
      if (e.type === 'taskDone') {
        for (const l of st.later) if (e.i + 1 >= l.n) l.o.visible = true;
        if (st.banks?.[e.item.at]?.material.userData.U) st.banks[e.item.at].material.userData.U.uDust.value = 0;
      } else if (e.type === 'task') this.syncDrops();
      else if (e.type === 'line') this.handle(e);
    }
  }

  // ------------------------------------------------------------ peers
  setPeer(id, p) {
    const st = this.stage; if (!st) return;
    let e = this.peers.get(id);
    if (!e) {
      e = { id, p }; this.peers.set(id, e);
      const tint = PEER_TINT[id % 8];
      if (st.car) model('rover').then((M) => { if (this.peers.get(id) !== e) return; e.obj = instance(M, { kit: true, racks: false }, variant(M.mat)); e.obj.children[0].material.userData.U.uTint.value.setRGB(...tint); st.group.add(e.obj); });
      else if (st.hero) Actor.create(st.S.terrain ? 'watney' : CREW[1 + (id % 5)], { suit: !!st.S.terrain, tint: st.S.terrain ? tint : undefined }).then((a) => { if (this.peers.get(id) !== e) return; e.a = a; e.obj = a.root; st.group.add(a.root); });
    }
    e.p = p;
  }
  dropPeer(id) { const e = this.peers.get(id); if (e) { e.a ? e.a.dispose() : e.obj?.removeFromParent(); this.peers.delete(id); } }
  updatePeers(dt) {
    const st = this.stage;
    for (const e of this.peers.values()) {
      if (!e.obj) continue; const p = e.p, o = e.obj;
      const sp = e.last ? Math.hypot(p.x - e.last.x, p.z - e.last.z) / Math.max(dt, 1e-3) : 0; e.sp = lerp(e.sp || 0, sp, damp(8, dt)); e.last = { x: p.x, z: p.z };
      o.position.set(p.x, st.S.ground(p.x, p.z) + (p.y || 0), p.z); o.rotation.y = p.yaw;
      if (e.a) { if (p.act === 1) { e.a.play('work'); e.a.rate = 1; } else if (p.act === 2) { e.a.play('wave'); e.a.rate = 1; } else e.a.loco(e.sp); e.a.update(dt); }
    }
  }

  // ------------------------------------------------------------ frame
  render(dt) {
    const st = this.stage; if (!st) return;
    this.time += dt; st.t += dt; ENV.uTime.value = this.time;
    const { b } = st;
    if (b.kind === 'field' && st.hero) this.updField(st, dt);
    if (b.kind === 'drive' && st.car) this.updDrive(st, dt);
    for (const a of st.actors) {
      if (a === st.hero || st.mates?.includes(a)) continue;
      if (a.spot?.float) { a.root.position.y = a.spot.y + Math.sin(this.time * 0.8 + a.spot.x * 3) * 0.06; a.inner.rotation.z = Math.sin(this.time * 0.5 + a.spot.z) * 0.08; a.inner.rotation.x = 0.12; }
      a.update(dt);
    }
    st.set?.tick?.(this.time, this);
    st.update?.(dt);
    this.updatePeers(dt);
    this.updContacts(st);
    const cut = this.snap || (!this.cine && st.lastCut !== st.cut);
    if (this.cine) this.cine(this.cam, dt, this);
    else if (b.kind === 'field' && st.hero) this.camField(st, dt);
    else if (b.kind === 'drive' && st.car) this.camDrive(st, dt);
    else if (st.camera) st.camera(this.cam, dt);
    else this.camTalk(st, dt);
    this.snap = false;
    // keep the subject in the part of the screen that panels leave clear
    const F0 = (!this.cine && this.frame) || CENTRE, fk = this.frameK ? damp(T.framePerS, dt) : 1, K0 = (this.frameK ||= { ...F0 });
    K0.x = lerp(K0.x, F0.x, fk); K0.y = lerp(K0.y, F0.y, fk); K0.zoom = lerp(K0.zoom, F0.zoom, fk);
    if (Math.abs(K0.x) + Math.abs(K0.y) + Math.abs(1 - K0.zoom) > 0.002) { const a = 1000 * this.cam.aspect; this.cam.zoom = K0.zoom; this.cam.setViewOffset(a, 1000, -K0.x * a, -K0.y * 1000, a, 1000); }
    else if (this.cam.view?.enabled) { this.cam.zoom = 1; this.cam.clearViewOffset(); }
    // shake
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    const sh = (this.trauma * this.trauma + (st.rumble || 0)) * this.opts.shake;
    if (sh > 0.001) { const t = this.time * 30, k = sh * (st.shakeK || 1); this.cam.position.x += Math.sin(t * 1.1) * T.shakeMaxM * k; this.cam.position.y += Math.sin(t * 1.3 + 2) * T.shakeMaxM * k; this.cam.rotateZ(Math.sin(t * 0.9 + 4) * T.shakeMaxRad * sh); }
    this.cam.updateMatrixWorld();
    // shadow frustum follows the focus, snapped to texels
    const sz = this.shadowSize, c = this.sun.shadow.camera;
    if (c.right !== sz) { c.left = c.bottom = -sz; c.right = c.top = sz; c.near = 1; c.far = sz * 6 + 100; c.updateProjectionMatrix(); }
    const tx = (sz * 2) / (this.q.shadow || 1024) * 4;
    this.sun.target.position.set(Math.round(this.focus.x / tx) * tx, Math.round(this.focus.y / tx) * tx, Math.round(this.focus.z / tx) * tx);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, sz * 3 + 40);
    if (this.ground?.group.visible) this.ground.update(this.cam);
    this.tracks.flush();
    if (this.tracks.mesh.visible && this.ground?.group.visible) this.tracks.press(this.R.r, this.focus.x, this.focus.z);
    this.fx.update(dt, st.S.terrain ? st.S.ground(this.cam.position.x, this.cam.position.z) : 0);
    const F = this.R.fx; this.flash = Math.max(0, this.flash - dt * 2.5); F.flash = this.flash * this.opts.flash; F.time = this.time;
    this.fade = Math.max(0, this.fade - dt / T.fadeS); F.fade = this.fade;
    this.hurt = Math.max(0, (this.hurt || 0) - dt);
    F.hurt = Math.max(this.hurt, st.hurtV || 0);
    if (this.look?.wall) this.sky.mars.uniforms.uFlash.value = (Math.sin(this.time * 1.7) > 0.96 ? Math.random() : 0) * this.opts.flash;
    this.light(st, dt, cut);
    this.R.render(this.scene, this.cam);
  }

  // Per-frame lighting and lens state.
  light(st, dt, cut) {
    const F = this.R.fx, cam = this.cam, pe = cam.projectionMatrix.elements, b = st.b;
    ENV.uProj.value.set(pe[10], pe[14]); ENV.uKeyDir.value.copy(this.sunDir);
    ENV.uReach.value = 0.5 + 0.5 * smooth(0.6, 1, this.R.dyn);
    const who = (st.hero || st.actors[0])?.root.position; ENV.uBody.value.set(who ? who.x : 1e4, 0, who ? who.z : 1e4, this.opts.motion);
    // rim light comes from behind the subject, off to the side of the key light
    const fwd = cam.getWorldDirection(this._f ||= V3()), right = (this._r ||= V3()).crossVectors(fwd, cam.up).normalize();
    const side = right.dot(this.sunDir) < 0 ? -1 : 1;
    ENV.uRimDir.value.copy(fwd).multiplyScalar(0.8).addScaledVector(right, 0.7 * side).add(V3(0, 0.6, 0)).normalize();
    // glow in the air around the nearest lamps
    F.lamps.length = 0;
    if (this.q.vol) {
      const k = st.set ? (st.set.glow ?? 0.0015) : 0.001;
      const add = (l, s = 1) => { if (F.lamps.length < 4 && l.intensity > 0.01 && l.parent) { const p = l.getWorldPosition(this._p ||= V3()); F.lamps.push({ x: p.x, y: p.y, z: p.z, k: k * s * Math.min(l.intensity, 12) * (l.userData.glow ?? 1), r: l.color.r, g: l.color.g, b: l.color.b }); } };
      add(this.fill, 0.5); for (const l of st.set?.lights || st.lamps || []) add(l);
    }
    // lens: shallow focus on faces in conversation, a gentle falloff in play
    const d = Math.max(0.3, (this._f).dot((this._p ||= V3()).subVectors(this.focus, cam.position)));
    let ap = 0, near = 0;
    if (this.cine) { ap = this.cineDof ?? (b.kind === 'title' ? T.dofPlay : T.dofCine); near = b.kind === 'title' ? 0 : 0.6; }
    else if (b.kind === 'field') ap = T.dofPlay;
    else if (b.kind === 'drive' || b.kind === 'fly') ap = T.dofFast;
    else if (st.set && b.kind === 'talk') { ap = d < 3.2 ? T.dofClose : T.dofWide; near = 0.7; }
    else if (b.kind === 'talk') { ap = T.dofWide; near = 0.5; }
    else ap = st.dof ?? T.dofPanel;
    if (this.q.tier < 2 && ap < T.dofWide) ap = 0;
    ap *= this.opts.dof;
    const k = cut || !dt ? 1 : damp(T.focusPerS, dt);
    F.focus = lerp(F.focus, d, k); F.aperture = lerp(F.aperture, ap, k); F.near = near;
    if (Math.abs(F.aperture - ap) < 0.005) F.aperture = ap;
  }

  updField(st, dt) {
    const { sim, hero, S } = st, p = sim.p;
    hero.root.position.set(p.x, p.y, p.z); hero.root.rotation.y = p.yaw;
    const it = sim.item;
    if (sim.working) {
      const low = ['dig', 'plant'].includes(it.verb) || it.verb === 'haul' || (it.verb === 'work' && /^farm/.test(it.at));
      hero.play(it.verb === 'dig' ? 'work' : low ? 'crouch' : it.verb === 'sweep' ? 'work' : S.indoor && it.at === 'lab' ? 'table' : 'work', 0.2); hero.rate = 1.4;
      hero.lean = it.verb === 'dig' ? 0.35 : 0;
      if (st.tool) { const w = Math.sin(this.time * 9); st.tool.rotation.z = it.verb === 'sweep' ? w * 0.5 : 0; st.tool.position.y = (it.verb === 'sweep' ? 0.85 : 0.75) + (it.verb === 'dig' ? w * 0.15 : 0); }
      st.fxT = (st.fxT || 0) - dt;
      if (st.fxT <= 0) {
        st.fxT = 0.25; const x = p.x + Math.sin(p.yaw) * 0.9, z = p.z + Math.cos(p.yaw) * 0.9;
        if (['dig', 'sweep'].includes(it.verb) || (it.verb === 'haul' && S.terrain)) this.fx.puff(x, p.y + 0.2, z, { n: 3, s: 0.8, sp: 1.5 });
        if (['fix', 'cut'].includes(it.verb)) this.fx.sparks(x, p.y + 1.1, z, 6);
        if (it.verb === 'plant') this.fx.puff(x, 0.15, z, { n: 2, s: 0.3, a: 0.3 });
      }
      const bank = st.banks?.[it.at]; if (bank && it.verb === 'sweep') bank.material.userData.U.uDust.value = 0.9 * (1 - sim.work);
    } else {
      hero.lean = 0; if (st.tool) this.setTool(null);
      if (sim.bracing) { hero.play('crouch', 0.15); hero.rate = 1; }
      else if (!p.ground) { hero.play('run', 0.15, 0.2); hero.rate = 0.1; }
      else if (st.emote > 0) { st.emote -= dt; hero.play('wave', 0.2); hero.rate = 1; }
      else hero.loco(p.speed, !!st.b.hurt);
    }
    hero.update(dt);
    for (const l of st.later) if (l.t !== undefined && l.t < 1) { l.t = Math.min(1, l.t + dt * 2.5); const s = (l.o.userData.p.s || 1) * (1 + 2.7 * (l.t - 1) ** 3 + 1.7 * (l.t - 1) ** 2); l.o.scale.setScalar(Math.max(0.01, s)); }
    // crewmates walk alongside
    st.mates?.forEach((a, i) => {
      const dirx = Math.sin(p.yaw), dirz = Math.cos(p.yaw);
      let tx = p.x + dirx * a.off[1] + dirz * a.off[0], tz = p.z + dirz * a.off[1] - dirx * a.off[0];
      if (st.b.id === '12.searchwest' && sim.i >= 2) { tx = 28 + i; tz = 55; }
      if (st.b.id === '12.samples') { tx = 14 + i * 9; tz = 36 + i * 3; }
      const o = a.root.position, dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), sp = d > 0.6 ? Math.min(5, d * 1.5) : 0;
      if (sp) { o.x += (dx / d) * sp * dt; o.z += (dz / d) * sp * dt; a.root.rotation.y += wrapAngle(Math.atan2(dx, dz) - a.root.rotation.y) * damp(8, dt); }
      o.y = S.ground(o.x, o.z);
      if (!sp && st.b.id === '12.samples') a.play('crouch'); else a.loco(sp);
      a.update(dt);
    });
    // beacon
    const g = sim.over ? null : sim.target();
    this.beacon.visible = !!g && !g.remote && !this.hideMarks;
    if (g && this.beacon.visible) {
      const r = S.indoor ? 0.45 : g.drop ? 0.8 : 1.1;
      this.beacon.position.set(g.x, S.ground(g.x, g.z) + (S.indoor ? 0.13 : 0.08), g.z);
      this.ringM.scale.setScalar(r * (1 + Math.sin(this.time * 4) * 0.05)); this.beam.scale.set(0.25, 14, 0.25); this.beam.material.uniforms.uA.value = smooth(4, 20, sim.dist);
      this.beam.visible = !S.indoor;
    }
    st.hurtV = sim.o2Max && sim.o2 < sim.o2Max * T.o2WarnFrac ? 0.4 + 0.2 * Math.sin(this.time * 5) : 0;
    if (sim.gust) st.rumble = sim.gust.phase === 'blow' ? 0.12 : 0.02;
  }
  turn(dx, dy) { this.orbit.yaw -= dx; this.orbit.off = (this.orbit.off || 0) - dx; this.orbit.pitch = clamp(this.orbit.pitch + dy, T.pitchMin, T.pitchMax); this.orbit.idle = 0; }
  place(pos, at, k, fov) {
    const f = this.snap ? 1 : k;
    this.camPos.lerp(pos, f); this.camAt.lerp(at, f);
    this.cam.position.copy(this.camPos); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.camAt);
    if (fov && Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = this.snap ? fov : lerp(this.cam.fov, fov, k); this.cam.updateProjectionMatrix(); }
  }
  // Upright screens open the lens so that enough of the scene stays in view.
  get fovK() { const a = this.cam.aspect; return a >= 1.3 ? 1 : 1 + clamp((1.3 - a) / 0.8, 0, 1) * 0.32; }
  camField(st, dt) {
    const { sim, S } = st, p = sim.p, O = this.orbit; O.idle += dt;
    if (FEEL.autoCam && O.idle > T.camAutoDelayS && p.speed > 1 && this.autoCam !== false) { const d = wrapAngle(p.yaw - O.yaw); if (Math.abs(d) < 2.2) O.yaw += d * damp(T.camAutoPerS * (this.touch ? 1 : 0.5), dt); }
    const indoor = !!S.indoor, dist = (indoor ? T.camIndoorDistM : T.camDistM) * O.dist;
    const at = V3(p.x, p.y + (indoor ? 1.45 : T.camHeightM), p.z);
    this.focus.copy(at);
    const cp = Math.cos(O.pitch);
    const pos = V3(at.x - Math.sin(O.yaw) * cp * dist, at.y + Math.sin(O.pitch) * dist, at.z - Math.cos(O.yaw) * cp * dist);
    if (indoor) {
      const r = Math.hypot(pos.x, pos.z), lim = 4.9 - Math.max(0, pos.y - 1.5) * 1.2;
      if (r > lim) { // slide in along the view ray
        let lo = 0, hi = 1; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (Math.hypot(lerp(at.x, pos.x, m), lerp(at.z, pos.z, m)) > lim) hi = m; else lo = m; }
        pos.lerpVectors(at, pos, lo); pos.y = Math.max(pos.y, 1.6 + (1 - lo) * 0.8);
      }
      pos.y = clamp(pos.y, 0.4, 3.0);
      st.hero.root.visible = pos.distanceTo(at) > 0.7;
    } else {
      // pull in ahead of tall structures
      const tall = (st.tall ||= S.shapes.filter((q) => (q.r ?? Math.min(q.hw, q.hd)) >= 0.9 && !q.rock));
      let k = 1;
      for (let i = 2; i <= 12; i++) { const u = i / 12; const y = lerp(at.y, pos.y, u) - p.y; if (y < 3.2 && blocked(lerp(at.x, pos.x, u), lerp(at.z, pos.z, u), 0.25, tall)) { k = Math.max(0.3, (i - 1) / 12); break; } }
      st.camK = this.snap || k < (st.camK ?? 1) ? k : lerp(st.camK, k, damp(3, dt));
      if (st.camK < 0.999) { pos.lerpVectors(at, pos, st.camK); pos.y += (1 - st.camK) * 1.2; }
      pos.y = Math.max(pos.y, S.ground(pos.x, pos.z) + 0.5);
    }
    let look = at;
    if (this.reveal) {
      const R = this.reveal; R.t += dt; const w = Math.sin(clamp(R.t / (T.revealS * 1.5), 0, 1) * Math.PI);
      const dir = R.at.clone().sub(pos).normalize(); look = at.clone().lerp(pos.clone().addScaledVector(dir, 20), smooth(0, 0.6, w));
      if (R.t > T.revealS * 1.5) this.reveal = null;
      this.place(pos, look, damp(8, dt), T.fovDeg * this.fovK); return;
    }
    this.place(pos, look, damp(T.camFollowPerS * 1.5, dt), (T.fovDeg + (FEEL.fovKick && p.speed > 4 ? 4 * this.opts.motion : 0)) * this.fovK);
  }

  poseCar(o, v) {
    o.position.set(v.x, v.y, v.z); o.rotation.set(v.pitch, v.yaw, v.roll, 'YXZ');
    const P_ = o.userData.parts;
    for (const k of ['wfl', 'wfr', 'wrl', 'wrr']) { P_[k].rotation.order = 'YXZ'; P_[k].rotation.x = v.spin; P_[k].rotation.y = k[1] === 'f' ? (v.steer || 0) * 0.4 : 0; }
  }
  updDrive(st, dt) {
    const { sim, S, b } = st, v = sim.v;
    this.poseCar(st.car, v);
    st.car.userData.parts.body.rotation.z = -v.steer * 0.03 * clamp(v.speed / 15, 0, 1);
    if (st.tow) this.poseCar(st.tow, sim.trailer);
    const sp = Math.abs(v.speed);
    if (sim.odo - st.lastTrack > 1) {
      st.lastTrack = sim.odo; const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const k of [-1.42, 1.42]) this.tracks.quad(S.ground, v.x - s * 1.75 + c * k, v.z - c * 1.75 - s * k, v.yaw, 0.26, 0.55, 1);
      if (sp > 4 && !v.air) for (const k of [-1.42, 1.42]) this.fx.puff(v.x - s * 2.2 + c * k, v.y + 0.3, v.z - c * 2.2 - s * k, { n: 1, s: 1.2 + sp * 0.06, a: 0.2, life: 2.0, sp: 1.2, vy: 0.8 });
    }
    const g = sim.gate; this.beacon.visible = !sim.over && !this.hideMarks && !(b.nav && sim.dist > 160);
    this.beacon.position.set(g.x, S.ground(g.x, g.z), g.z); this.ringM.scale.setScalar(T.gateM * 0.6); this.beam.visible = true; this.beam.scale.set(2.2, 120, 2.2); this.beam.material.uniforms.uA.value = 1.5 * smooth(15, 80, sim.dist);
    if (st.phobos) { const a = Math.atan2(g.x - v.x, g.z - v.z); st.phA = st.phA === undefined ? a : st.phA + wrapAngle(a - st.phA) * damp(1, dt); st.phobos.position.set(v.x + Math.sin(st.phA) * 1500, v.y + 420, v.z + Math.cos(st.phA) * 1500); }
    if (b.dim || b.clear) {
      const L = b.dim ? mixLook(LOOKS.haze, { ...LOOKS.storm, fog: 0.014, sun: LOOKS.haze.sun, dust: 1.5 }, sim.progress) : mixLook({ ...LOOKS.day, sun: LOOKS.haze.sun }, LOOKS.haze, 1 - sim.progress);
      L.base = this.look.base; this.sky.setLook(L); this.sun.intensity = L.sunI; this.sun.color.setRGB(...L.sunCol); this.R.fx.exp = L.exp;
    }
    this.R.fx.frost = b.cold ? (1 - sim.warmth) : 0;
    st.rumble = clamp(sp / 20, 0, 1) * 0.012;
  }
  camDrive(st, dt) {
    const v = st.sim.v, O = this.orbit; O.idle += dt;
    if (O.idle > 1.5) O.off *= 1 - damp(2.5, dt);
    O.yaw += wrapAngle(v.yaw - O.yaw) * (this.snap ? 1 : damp(T.chaseFollowPerS * 0.8, dt));
    const yaw = O.yaw + (O.off || 0), d = (T.chaseDistM + (st.tow ? 8 : 0) + v.boost * 1.5) * O.dist * (this.cam.aspect < 1 ? 0.85 : 1), pitch = clamp(O.pitch, 0.02, 1.1);
    const at = V3(v.x, v.y + 2.2, v.z); this.focus.copy(at);
    const pos = V3(v.x - Math.sin(yaw) * Math.cos(pitch) * d, v.y + T.chaseHeightM - 1.5 + (st.tow ? 1.5 : 0) + Math.sin(pitch) * d, v.z - Math.cos(yaw) * Math.cos(pitch) * d);
    pos.y = Math.max(pos.y, st.S.ground(pos.x, pos.z) + 1.2);
    at.x += Math.sin(yaw) * 3; at.z += Math.cos(yaw) * 3;
    this.place(pos, at, 1, (T.fovDeg + 5 + (FEEL.fovKick ? (clamp(v.speed / 20, 0, 1) * 5 + v.boost * T.fovBoostDeg * 0.6) * this.opts.motion : 0)) * this.fovK);
  }

  camTalk(st, dt) {
    const o = st.set; if (!o) return;
    st.cutT = (st.cutT || 0) + dt;
    const a = st.shotOf || st.actors[0];
    let pos, at, fov = o.fov || 45;
    const panel = st.b.kind !== 'talk';
    if (o.close) { const c = panel || (st.cut || 0) % 3 === 0 ? o.wide : o.close; pos = V3(...c.pos); at = V3(...c.at); }
    else if (a && st.solo) {
      const p = a.root.position, yaw = a.root.rotation.y + (panel ? 2.3 : 0.75);
      at = V3(p.x, 1.45, p.z); pos = V3(p.x + Math.sin(yaw) * 2.1, 1.6, p.z + Math.cos(yaw) * 2.1);
      if (st.b.kind === 'talk' && !st.turned) { st.turned = true; a.root.rotation.y += Math.PI; a.baseYaw = a.root.rotation.y; }
      if (a.baseYaw !== undefined) { const y2 = a.baseYaw + 0.5; pos.set(p.x + Math.sin(y2) * 2.0, 1.6, p.z + Math.cos(y2) * 2.0); }
    } else if (a && !panel && st.speaker !== undefined && (st.cut || 0) % 4 !== 0) {
      const p = a.root.position, sit = a.idle === 'sit', h = sit ? 1.2 : 1.55, side = (st.cut % 2 ? 1 : -1) * 0.55;
      at = V3(p.x, p.y + h - 0.12, p.z); const d = 2.1; fov = 38;
      // pick the first angle with a clear line of sight
      for (const off of [side, -side, side * 2, -side * 2, 0.15, side * 3, -side * 3]) {
        const y2 = a.root.rotation.y + off; pos = V3(p.x + Math.sin(y2) * d, p.y + h + 0.05, p.z + Math.cos(y2) * d);
        const clear = st.actors.every((q) => { if (q === a) return true; const r = q.root.position, t = clamp(((r.x - p.x) * (pos.x - p.x) + (r.z - p.z) * (pos.z - p.z)) / (d * d), 0, 1.2); return Math.hypot(p.x + (pos.x - p.x) * t - r.x, p.z + (pos.z - p.z) * t - r.z) > 0.6; });
        const inside = !o.bounds || (Math.abs(pos.x) < o.bounds[0] && Math.abs(pos.z) < o.bounds[1]);
        if (clear && inside) break;
      }
    } else { pos = V3(...o.wide.pos); at = V3(...o.wide.at); fov = 50; }
    if (o.bounds) { pos.x = clamp(pos.x, -o.bounds[0], o.bounds[0]); pos.z = clamp(pos.z, -o.bounds[1], o.bounds[1]); }
    if (o.camR) { const r = Math.hypot(pos.x, pos.z); if (r > o.camR) { pos.x *= o.camR / r; pos.z *= o.camR / r; } }
    const drift = st.cutT * 0.03 * this.opts.motion; pos.x += Math.sin(drift) * 0.3; pos.y += Math.sin(drift * 0.7) * 0.05;
    if (st.lastCut !== st.cut) { st.lastCut = st.cut; this.snap = true; }
    this.focus.copy(at);
    this.place(pos, at, damp(3, dt), fov * this.fovK);
  }
  project(x, y, z, out = {}) {
    const v = (this._v ||= V3()).set(x, y, z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5); out.y = (-v.y * 0.5 + 0.5); out.behind = v.z > 1; return out;
  }
}
export const MODELS = new Set(['rover', 'trailer', 'hab', 'habdown', 'lockbox', 'mav', 'mavtop', 'mdv', 'pathfinder', 'lander', 'sojourner', 'solar', 'tent', 'rtg', 'flag', 'hermes', 'probe', 'booster']);
