// Scene, camera and the bridge from simulation state to pictures.
import * as THREE from 'three';
import { T, QUALITY } from '../tuning.js';
import * as R from '../realm.js';
import { NPCS, RARITY, CLASSES } from '../data.js';
import { lookBits } from '../hero.js';
import { height, solids, areaWeights, WATER_Y } from '../world.js';
import { initPaint, painted, U, canvasTex } from './paint.js';
import { buildTerrain, buildScenery, buildSky, buildWater, Grass } from './land.js';
import { Actor } from './actor.js';
import { MOB_MODELS } from './models.js';
import { FX } from './fx.js';
import { Post } from './post.js';
import { Kit, octa, torus, bevel, cyl, cone, box } from './kit.js';

const { clamp, wrap } = R;
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
//            top       mid       horizon   sun glow  sun light  hemi sky  hemi gnd  fogDen  rim
const MOODS = {
  town: [0x10163a, 0x4a3a70, 0xc8706a, 0xffa070, 0xffd2b0, 0x8890d0, 0x4a3430, 0.0036, 0xffa080],
  wood: [0x18142e, 0x6a3050, 0xd87050, 0xff9050, 0xffc8a0, 0xa8a0c8, 0x6a4a34, 0.0052, 0xffa070],
  fen: [0x0a1420, 0x24404a, 0x6a8a80, 0xd88a70, 0xa8d0d0, 0x70a0b0, 0x1e2a24, 0.0095, 0x60e0c0],
  reach: [0x0e1430, 0x3a3a78, 0xa07098, 0xff98a8, 0xffe0d8, 0x90a0d8, 0x3c3440, 0.0042, 0xc0a8ff],
  sanctum: [0x0c0a1c, 0x3a1838, 0x8a3a50, 0xff7050, 0xffd8c8, 0x8090c8, 0x3a2830, 0.004, 0xff7060],
  hollow: [0x08141c, 0x1c4a4a, 0x5aa088, 0xffc080, 0xc0ffd8, 0x70b0a0, 0x203028, 0.007, 0x60ffb0],
};
const MOOD_IDS = ['town', 'wood', 'fen', 'reach', 'sanctum', 'hollow'];
const CLASS_FX = [0xff6a40, 0xff2040, 0xc070ff, 0xffc050];
const ease = (k, dt) => 1 - Math.exp(-k * dt);

export class View {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!settings.capture });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    initPaint();
    const s = this.scene = new THREE.Scene();
    s.fog = new THREE.FogExp2(0x000000, 0.008);
    this.cam = new THREE.PerspectiveCamera(T.camFovDeg, 1, 0.3, 900);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 2.3); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.shadow.intensity = 0.8; s.add(this.sun, this.sun.target);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -34; this.sun.shadow.camera.right = this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 160; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
    this.sunDir = new THREE.Vector3(-0.55, 0.62, -0.56).normalize();
    U.uSunDir.value.set(-0.35, 0.16, -0.92).normalize();
    U.uRimDir.value.set(0.3, 0.5, -0.8).normalize();
    this.sky = buildSky(s);
    buildTerrain(s, settings.quality);
    const sc = buildScenery(s, settings.quality === 'low'); this.scenery = sc.meshes; this.lamps = sc.lights;
    this.water = buildWater(s, this.sky);
    this.points = [0, 1, 2, 3].map(() => { const p = new THREE.PointLight(0xff0000, 0, 20, 1.5); s.add(p); return p; });
    this.fx = new FX(s);
    this.mood = MOODS.town.map((v, i) => (i === 7 ? v : new THREE.Color(v)));
    this.applyQuality(settings.quality);

    this.actors = new Map(); this.nodes = new Map(); this.drops = new Map();
    this.camYaw = Math.PI; this.camPitch = T.camPitchRad; this.camDist = T.camDistM; this.curDist = T.camDistM;
    this.focus = new THREE.Vector3(); this.trauma = 0; this.time = 0; this.hurt = 0; this.fovK = 0; this.sinceDrag = 9; this.stop = 0; this.pulse = new THREE.Vector4();
    this.scaleK = 1; this.slow = 0; this.cine = null;
    this.buildMarkers();
    this.npcs = NPCS.map((n) => { const a = Actor.npc(n.look); a.root.position.set(n.x, height(n.x, n.z), n.z); a.root.rotation.y = n.yaw; a.npc = n; a.yaw = n.yaw; s.add(a.root); return a; });
    this.resize();
  }

  applyQuality(name) {
    const q = this.q = QUALITY[name] || QUALITY.medium; this.qName = name;
    this.post?.dispose(); this.post = q.bloom ? new Post(this.r, q) : null;
    this.r.toneMapping = this.post ? THREE.NoToneMapping : THREE.CustomToneMapping;
    this.r.toneMappingExposure = 1.1;
    const sh = q.shadows > 0;
    if (this.sun.castShadow !== sh) { this.sun.castShadow = sh; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
    if (sh && this.sun.shadow.mapSize.x !== q.shadows) { this.sun.shadow.mapSize.set(q.shadows, q.shadows); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.grass) { for (const c of this.grass.chunks.values()) if (c.m) { c.m.removeFromParent(); c.m.geometry.dispose(); } }
    this.grass = new Grass(this.scene, q.grass);
    this.fx.density = name === 'low' ? 0.5 : 1;
    this.points.forEach((p, i) => (p.visible = name !== 'low' || i < 2));
    this.scaleK = 1; this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    let pr = Math.min(devicePixelRatio || 1, this.q.pixelRatio) * this.scaleK;
    if (this.settings.capture) pr = 1; else pr = Math.min(pr, Math.sqrt(this.q.maxPixels / (w * h)));
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false);
    const v = this.r.getDrawingBufferSize(new THREE.Vector2()); this.post?.size(v.x, v.y);
    this.cam.aspect = w / h; this.w = w; this.h = h; this.cam.updateProjectionMatrix();
  }
  // Trade resolution for frame rate.
  adapt(dt) {
    if (this.settings.capture || !dt) return;
    this.acc = (this.acc || 0) + dt; this.frames = (this.frames || 0) + 1;
    if (this.acc < 2.5) return;
    const avg = this.acc / this.frames; this.acc = this.frames = 0;
    if (avg > 1 / 26 && this.scaleK > 0.6) { this.scaleK -= 0.15; this.resize(); }
    else if (avg < 1 / 55 && this.scaleK < 1) { this.scaleK = Math.min(1, this.scaleK + 0.05); this.resize(); }
  }

  buildMarkers() {
    const ringTex = canvasTex(128, 128, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.shadowColor = '#fff'; x.shadowBlur = 8; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke(); x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 64); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(-9, 62); x.lineTo(0, 46); x.lineTo(9, 62); x.fill(); x.restore(); } });
    this.sel = new THREE.Mesh(this.fx.plane, this.fx.mat(ringTex, 0xff4030, 1.6, { opacity: 0.85 })); this.sel.renderOrder = 6; this.scene.add(this.sel);
    this.blobMat = new THREE.MeshBasicMaterial({ map: this.fx.soft, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const glyph = (ch, c) => canvasTex(128, 128, (x) => { x.font = '900 104px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = c; x.shadowBlur = 18; x.lineWidth = 10; x.strokeStyle = '#2a1000'; x.strokeText(ch, 64, 68); const g = x.createLinearGradient(0, 20, 0, 110); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, c); g.addColorStop(1, '#c86a00'); x.fillStyle = g; x.fillText(ch, 64, 68); });
    this.glyphs = { open: glyph('!', '#ffc020'), ready: glyph('?', '#ffc020'), active: glyph('?', '#a0a0a8') };
    // objective beacon
    this.beacon = new THREE.Mesh(this.fx.beamGeo, this.fx.beamMat(0xffb040, 2.5)); this.beacon.scale.set(0.7, 40, 0.7); this.beacon.renderOrder = 9; this.scene.add(this.beacon);
    // node & loot geometry
    const propMat = this.propMat = painted('char');
    const mk = (f) => { const k = new Kit(); f(k); return k.geometry(); };
    this.geo = {
      relic: mk((k) => { k.add(bevel(0.9, 0.6, 0.6, 0.06), 0x6a3a20, { at: [0, 0.3, 0], c2: 0xa06a30 }); k.add(bevel(0.96, 0.14, 0.66, 0.04), 0xe0a848, { at: [0, 0.62, 0] }); k.add(octa(), 0xffc040, { at: [0, 0.4, 0.33], s: 0.12, glow: 3 }); for (const s of [-1, 1]) k.add(box(), 0xe0a848, { at: [s * 0.3, 0.3, 0], s: [0.08, 0.62, 0.63] }); }),
      sigil: mk((k) => { k.add(torus(0.55, 0.05, 6.283, 5, 6), 0x60ffc0, { at: [0, 1.4, 0], glow: 3 }); k.add(octa(), 0xb0ffe0, { at: [0, 1.4, 0], s: [0.22, 0.36, 0.22], glow: 3 }); for (const s of [-1, 1]) k.add(torus(0.8, 0.04, 1.6, 4, 8), 0x60ffc0, { at: [0, 1.4, 0], rot: [0, 0, s > 0 ? -0.8 : 2.34], glow: 2.5 }); }),
      lantern: mk((k) => { k.add(cyl(0.04, 0.05, 1.6, 5), 0x2a2a30, { at: [0, 0.8, 0] }); k.add(cyl(0.2, 0.16, 0.4, 6), 0xffb040, { at: [0, 1.7, 0], glow: 3.5 }); k.add(cone(0.3, 0.3, 6), 0x2a2a30, { at: [0, 1.9, 0] }); k.add(cyl(0.24, 0.2, 0.08, 6), 0x2a2a30, { at: [0, 1.48, 0] }); }),
      loot: mk((k) => { k.add(octa(), 0xffffff, { s: [0.28, 0.4, 0.28], glow: 1.6 }); k.add(torus(0.42, 0.03, 6.283, 4, 16), 0xffffff, { glow: 1.5 }); }),
      orb: new THREE.SphereGeometry(0.16, 8, 6),
    };
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: C(0xff3050, 1.5) } },
      vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uC; varying vec3 vN,vV,vP; void main(){ float f=pow(max(0.,1.-abs(dot(normalize(vN),normalize(vV)))),2.5); float h=sin(vP.y*18.-uTime*3.)*.5+.5; float g=sin(atan(vP.x,vP.z)*12.+uTime)*.5+.5; gl_FragColor=vec4(uC*(f*1.2+h*g*.12*f*4.+.03),1.);
#ifdef TONE_MAPPING
gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(.6))*1.1;
#endif
}` }));
    this.shield.visible = false; this.shield.renderOrder = 13; this.scene.add(this.shield);
    this.ward = new THREE.Mesh(this.shield.geometry, this.shield.material.clone()); this.ward.material.uniforms.uTime = U.uTime; this.ward.visible = false; this.ward.renderOrder = 13; this.scene.add(this.ward);
    this.tethers = [];
  }

  // ------------------------------------------------------------ lifecycle
  bind(game) {
    for (const a of this.actors.values()) a.dispose();
    this.actors.clear();
    for (const m of [...this.nodes.values(), ...this.drops.values()]) m.removeFromParent();
    this.nodes.clear(); this.drops.clear();
    for (const o of this.orbMeshes || []) o.removeFromParent(); this.orbMeshes = [];
    this.fx.clear(); this.game = game; this.me = null; this.snapCam();
  }
  snapCam() { const p = this.game.p; this.camYaw = p.yaw; this.focus.set(p.x, p.y + T.camHeightM, p.z); this.curDist = this.camDist; this.snap = true; }

  actor(key, make, sig) {
    let a = this.actors.get(key);
    if (a && a.sig !== sig) { const old = a; a = make(); a.root.position.copy(old.root.position); a.phase = old.phase; old.dispose(); this.adopt(a, key, sig); }
    else if (!a) { a = make(); this.adopt(a, key, sig); }
    a.seen = this.frame;
    return a;
  }
  adopt(a, key, sig) {
    a.sig = sig; this.actors.set(key, a); this.scene.add(a.root);
    const b = new THREE.Mesh(this.fx.plane, this.blobMat); const s = a.type === 'boss' ? 9 : Math.max(1.8, a.height * 0.9); b.scale.setScalar(s); b.position.y = 0.08; b.renderOrder = 1; a.root.add(b); a.blob = b;
  }

  shake(v) { if (T.on.shake) this.trauma = Math.min(1, this.trauma + v); }
  hitStop(ms) { if (T.on.hitStop) this.stop = Math.max(this.stop, ms / 1000); }

  // ------------------------------------------------------------ events -> effects
  event(type, d) {
    const g = this.game, fx = this.fx, p = g.p, cc = CLASS_FX[g.hero.cls];
    const hand = () => ({ x: p.x + Math.sin(p.yaw) * 0.7 - Math.cos(p.yaw) * 0.4, y: p.y + 1.7, z: p.z + Math.cos(p.yaw) * 0.7 + Math.sin(p.yaw) * 0.4 });
    const mid = (m) => (MOB_H[m.kind] || 2) * 0.55;
    switch (type) {
      case 'jump': this.me?.squash(-3); fx.smoke(p.x, p.y + 0.2, p.z, 0x8a7068, 4, { size: 0.5 }); break;
      case 'land': this.me?.squash(d.heavy ? 6 : 4); fx.smoke(p.x, p.y + 0.2, p.z, 0x8a7068, d.heavy ? 12 : 6, { size: 0.6, speed: d.heavy ? 6 : 3 }); if (d.heavy) { fx.ring(p.x, p.y, p.z, cc, 0.5, 4); this.shake(0.3); } break;
      case 'dodge': fx.smoke(p.x, p.y + 0.3, p.z, 0x9a8078, 8, { size: 0.6, speed: 3 }); for (let i = 0; i < 10; i++) fx.p(fx.glow, p.x, p.y + 0.5 + Math.random() * 1.5, p.z, cc, { vx: -p.dx * 8, vz: -p.dz * 8, life: 0.3, s: 0.12, k: 1 }); this.fovK = 1; break;
      case 'castStart': this.castFx = fx.rune(p.x, p.y, p.z, cc, 1.5, p.cast.dur + 0.1, p); break;
      case 'ability': {
        const { a, m, ally } = d, col = a.heal || a.groupHeal ? 0xffc860 : cc;
        if (this.castFx) { this.castFx.stop = true; this.castFx = null; }
        if (a.anim === 'swing' || a.anim === 'cross' || a.anim === 'stab') {
          const big = a.anim === 'cross' ? 1.35 : 1, dir = p.animSeq % 2 ? 1 : -1;
          fx.slash(p.x + Math.sin(p.yaw) * 0.5, p.y + 1.3, p.z + Math.cos(p.yaw) * 0.5, p.yaw, a.anim === 'cross' ? 0xff2040 : cc, 2.3 * big, (a.anim === 'stab' ? 1.3 : 0.5) * dir, 0.24, dir);
          if (a.anim !== 'swing') fx.slash(p.x, p.y + 1.3, p.z, p.yaw, cc, 2.1 * big, -0.7 * dir, 0.3, -dir);
        }
        if (a.bolt && a.bolt !== 'none' && a.bolt !== 'drain' && m) { const h = hand(); fx.flash(h.x, h.y, h.z, cc, 1.2); fx.bolt(h, m, cc, { ty: mid(m), size: a.id === 'exsang' ? 2.4 : 1.2, arc: 0.3 }); }
        if (a.bolt === 'drain' && m) { fx.beam(p, m, 0xff2040, 0.5, 0.12); fx.drain(m, p, 0xff3050, 22); }
        if (a.burst && m) { fx.spikes(m.x, m.y, m.z, 1.2 + m.k.r * 0.5, 0xd01030, a.id === 'exsang' ? 14 : 7); fx.ring(m.x, m.y, m.z, 0xff2040, 0.5, 3.5); if (a.id === 'exsang') { fx.pillar(m.x, m.y, m.z, 0xff2040, 1.6, 16, 0.9, 2.5, 0.3); fx.flare(m.x, m.y + 3, m.z, 0xff2040, 80); } }
        if (a.aoe) {
          const c = a.atTarget && m ? m : p, r = Math.min(a.aoe, 12);
          if (a.seek && g.valid(g.tgt) && R.dist(g.tgt, p) > a.aoe) { fx.beam(p, g.tgt, col, 0.4, 0.14); fx.ring(g.tgt.x, g.tgt.y, g.tgt.z, col, 0.5, 4); }
          fx.ring(c.x, c.y, c.z, col, 0.5, r, 0.5, 2.5); fx.ring(c.x, c.y, c.z, 0xff2040, 0.3, r * 0.7, 0.4);
          fx.flare(c.x, c.y + 2.5, c.z, col, 50);
          if (a.anim === 'spin') { for (let i = 0; i < 3; i++) fx.slash(p.x, p.y + 0.8 + i * 0.45, p.z, p.yaw + i * 2.1, i === 1 ? 0xff2040 : cc, 3.6 + i * 0.5, 0.1 * i, 0.4); fx.smoke(p.x, p.y + 0.3, p.z, 0x8a7068, 10, { speed: 7, size: 0.7 }); }
          else { fx.rune(c.x, c.y, c.z, col, Math.min(6, r * 0.7), 0.9); fx.motes(c.x, c.y, c.z, col, 40, r * 0.8, { up: 5, size: 0.2 }); if (a.atTarget) { fx.spikes(c.x, c.y, c.z, r * 0.7, 0xc01028, 16); for (let i = 0; i < 26; i++) fx.p(fx.glow, c.x + (Math.random() - 0.5) * r * 1.6, c.y + 9 + Math.random() * 4, c.z + (Math.random() - 0.5) * r * 1.6, 0xff2040, { vy: -34, life: 0.3, s: 0.14, k: 1 }); } else fx.pillar(c.x, c.y, c.z, col, 2.5, 7, 0.6); }
          this.shake(0.28);
        }
        if (a.heal || (a.ward && ally) || a.groupHeal) for (const t of a.groupHeal ? [p, ...g.allies()] : [ally || p]) { fx.motes(t.x, t.y, t.z, 0xffd070, 22, 1, { up: 3.5, swirl: 3, size: 0.16 }); fx.ring(t.x, t.y, t.z, 0xffc860, 0.4, 2.2, 0.6); fx.pillar(t.x, t.y, t.z, 0xffb040, 0.9, 5, 0.6, 1); if (t !== p && !a.groupHeal) fx.beam(p, t, a.price ? 0xff3050 : 0xffc860, 0.45, 0.1); }
        if (a.ward && !ally) { fx.ring(p.x, p.y, p.z, cc, 3, 0.8, 0.35); fx.burst(p.x, p.y + 1.2, p.z, cc, 16); }
        if (a.buff) { fx.pillar(p.x, p.y, p.z, 0xff2040, 1.3, 9, 0.8, 2); fx.ring(p.x, p.y, p.z, 0xff2040, 0.5, 6, 0.6, 3); fx.burst(p.x, p.y + 1.3, p.z, 0xff3050, 30, { speed: 9 }); fx.flare(p.x, p.y + 2, p.z, 0xff2040, 60); this.shake(0.3); this.pulse.set(1, 0.1, 0.15, 0.5); }
        if (a.charge) this.fovK = 1;
        break;
      }
      case 'blink': for (const q of [d.from, d.to]) { const y = height(q.x, q.z); fx.smoke(q.x, y + 1, q.z, 0x2a1838, 10, { size: 0.9, speed: 2.5 }); fx.burst(q.x, y + 1.2, q.z, 0xc070ff, 16); } fx.beam({ x: d.from.x, y: height(d.from.x, d.from.z), z: d.from.z }, d.to, 0xc070ff, 0.25, 0.15); break;
      case 'hit': {
        const { m, crit, heavy, a } = d, y = m.y + Math.min(mid(m), 3.2), dd = Math.hypot(m.x - p.x, m.z - p.z) || 1, dx = (m.x - p.x) / dd, dz = (m.z - p.z) / dd;
        const hx = m.x - dx * m.k.r * 0.6, hz = m.z - dz * m.k.r * 0.6;
        const act = this.actors.get('m' + m.i); if (act) { act.hitK = 1; if (!m.k.boss) act.squash(heavy ? 5 : 2.5); }
        if (a.dotTick) { fx.blood(hx, y, hz, 0, 0, 3, m.y); break; }
        const goo = GOO[m.kind] || 0xb0102a;
        if (a.id === 'auto') { fx.slash(p.x, p.y + 1.2, p.z, p.yaw, 0xffd0c0, 1.7, (Math.random() - 0.5) * 1.5, 0.18); fx.burst(hx, y, hz, 0xffc0a0, 5, { speed: 5 }); break; }
        fx.flash(hx, y, hz, crit ? 0xffd080 : cc, heavy || crit ? 2.4 : 1.4);
        fx.burst(hx, y, hz, crit ? 0xffc060 : cc, heavy ? 22 : T.hitParticles, { speed: heavy ? 11 : 7, dx: dx * 0.5, dz: dz * 0.5 });
        if (!m.k.dummy) fx.blood(hx, y, hz, dx * 0.6, dz * 0.6, heavy ? 16 : 7, m.y, goo); else fx.burst(hx, y, hz, 0xd0b070, 8);
        if (g.cls.melee || heavy) { this.hitStop(heavy ? T.hitStopHeavyMs : crit ? 55 : T.hitStopLightMs * (g.cls.melee ? 1 : 0)); this.shake(heavy ? 0.32 : crit ? 0.2 : 0.1); }
        break;
      }
      case 'mobDie': {
        if (Math.hypot(d.x - p.x, d.z - p.z) > 60) break;
        const goo = GOO[d.kind] || 0xb0102a, y = d.y + mid(d), big = d.k.elite ? 2 : 1;
        fx.blood(d.x, y, d.z, 0, 0, 22 * big, d.y, goo); fx.burst(d.x, y, d.z, goo === 0xb0102a ? 0xff2040 : goo, T.killParticles * big * 0.7, { speed: 8 * big, life: 0.7 });
        fx.decal(d.x, d.z, (2.5 + d.k.r * 1.5), goo === 0xb0102a ? 0x3a040c : 0x14240c);
        if (d.k.boss) { for (let i = 0; i < 4; i++) fx.ring(d.x, d.y + i * 0.5, d.z, i % 2 ? 0xffc060 : 0xff2040, 1, 26, 1 + i * 0.3, 1.6); fx.pillar(d.x, d.y, d.z, 0xffa060, 5, 80, 3, 2.5, 0.5); fx.burst(d.x, d.y + 5, d.z, 0xff6040, 200, { speed: 26, life: 1.6, size: 0.4 }); fx.flare(d.x, d.y + 8, d.z, 0xff6040, 400); this.shake(1); }
        break;
      }
      case 'kill': if (!d.k.boss) { this.hitStop(T.hitStopKillMs * (d.k.elite ? 2 : 1)); this.shake(d.k.elite ? 0.6 : 0.25); fx.ring(d.x, d.y, d.z, 0xff3050, 0.5, 3 + d.k.r * 2, 0.4); } break;
      case 'price': fx.burst(p.x, p.y + 1.3, p.z, 0xff1030, 14, { speed: 4, g: -2 }); fx.blood(p.x, p.y + 1.3, p.z, 0, 0, 6, p.y); break;
      case 'hurt': { this.hurt = Math.min(0.8, this.hurt + 0.15 + (d.n / g.st.maxHp) * 2.5); if (this.me) this.me.hitK = 0.8; this.shake(Math.min(0.5, 0.12 + (d.n / g.st.maxHp) * 2)); fx.blood(p.x, p.y + 1.4, p.z, 0, 0, 5, p.y); break; }
      case 'heal': if (d.n > g.st.maxHp * 0.08) fx.motes(p.x, p.y, p.z, 0x80ff90, 10, 0.8, { up: 3 }); break;
      case 'flask': fx.motes(p.x, p.y, p.z, 0xff5070, 26, 1, { up: 4, swirl: 4 }); fx.ring(p.x, p.y, p.z, 0xff5070, 0.5, 3); break;
      case 'mobAttack': {
        const { m, to } = d, a = this.actors.get('m' + m.i); if (a) { a.atk = 0; a.seq = (a.seq || 0) + 1; }
        if (d.bolt && to) fx.bolt({ x: m.x, y: m.y + 2, z: m.z }, to, m.kind === 'seer' ? 0xd080ff : 0x50ffa0, { size: d.big ? 2.2 : 1, life: 0.25 });
        else if (m.k.boss && to) fx.slash(m.x, m.y + 3, m.z, m.yaw, 0xff2040, 7, 0.5, 0.3);
        break;
      }
      case 'botHit': { const { e, m } = d, c = CLASS_FX[e.cls]; if (e.cls === 1 || e.cls === 3) fx.bolt({ x: e.x, y: e.y + 1.8, z: e.z }, m, c, { ty: Math.min(3, mid(m)), size: 0.8 }); else { fx.slash(e.x, e.y + 1.3, e.z, e.yaw, c, 2, Math.random() - 0.5, 0.2); fx.burst(m.x, m.y + Math.min(3, mid(m)), m.z, c, 5); } break; }
      case 'botHeal': fx.motes(d.to.x, d.to.y, d.to.z, 0xffd070, 12, 0.9, { up: 3, swirl: 3 }); if (d.e !== d.to) fx.beam(d.e, d.to, 0xffc860, 0.3, 0.06); break;
      case 'peerAct': { const m = g.mobs[d.target], c = CLASS_FX[d.cls]; if (d.act === 7 || !d.act) break; if (m && (d.cls === 1 || d.cls === 3) && d.act !== 2) fx.bolt({ x: d.x, y: d.y + 1.8, z: d.z }, m, c, { ty: Math.min(3, mid(m)) }); else if (m && Math.hypot(m.x - d.x, m.z - d.z) < 8) fx.slash(d.x, d.y + 1.3, d.z, d.yaw, c, 2.3, 0.4, 0.22); else fx.ring(d.x, d.y, d.z, c, 0.5, 4); break; }
      case 'kicked': fx.burst(d.m.x, d.m.y + mid(d.m) + 0.5, d.m.z, 0xffe080, 26, { speed: 10 }); fx.ring(d.m.x, d.m.y, d.m.z, 0xffe080, 0.5, 5); if (d.mine) { this.hitStop(90); this.shake(0.3); } break;
      case 'burst': this.teleBurst(d); break;
      case 'nova': fx.ring(d.x, d.y, d.z, 0xff2040, 1, 40, 0.8, 4); fx.pillar(d.x, d.y, d.z, 0xff2040, 6, 40, 1, 3); fx.burst(d.x, d.y + 5, d.z, 0xff3050, 120, { speed: 30, life: 1, size: 0.35 }); this.shake(0.8); this.pulse.set(1, 0, 0.1, 0.8); break;
      case 'pact': for (const t of [p, ...g.allies()]) { fx.pillar(t.x, t.y, t.z, 0xff1838, 1.0, 9, 1.0, 1.6); fx.rune(t.x, t.y, t.z, 0xff2040, 1.8, 1.2, t); fx.burst(t.x, t.y + 1.4, t.z, 0xff2040, 24, { speed: 8 }); if (t !== p) fx.beam(p, t, 0xff2040, 0.9, 0.14); } fx.flare(p.x, p.y + 3, p.z, 0xff1838, 90); this.pulse.set(1, 0.05, 0.12, 0.7); this.shake(0.35); break;
      case 'levelUp': fx.pillar(p.x, p.y, p.z, 0xffb040, 1.5, 14, 1.8, 3); fx.pillar(p.x, p.y, p.z, 0xffd080, 2.4, 8, 1.2, 2); for (let i = 0; i < 2; i++) fx.ring(p.x, p.y + i * 0.6, p.z, 0xffc040, 0.5, 4 + i * 2, 0.8 + i * 0.3, 1.6); fx.rune(p.x, p.y, p.z, 0xc08020, 2.6, 2, p); fx.motes(p.x, p.y, p.z, 0xffd060, 70, 2.2, { up: 7, swirl: 4, life: 1.6, size: 0.2, h: 2 }); fx.flare(p.x, p.y + 3, p.z, 0xffb040, 120); this.pulse.set(1, 0.7, 0.2, 0.5); break;
      case 'questDone': case 'questAccept': fx.motes(p.x, p.y, p.z, 0xffc860, type === 'questDone' ? 30 : 12, 1.2, { up: 3, k: 2, size: 0.25 }); break;
      case 'gathered': fx.burst(d.x, height(d.x, d.z) + 1, d.z, d.kind === 'sigil' ? 0x60ffc0 : 0xffc040, 24, { speed: 6 }); fx.ring(d.x, height(d.x, d.z), d.z, 0xffc040, 0.3, 3); break;
      case 'infused': fx.pillar(p.x, p.y, p.z, 0xff2040, 1.2, 8, 1, 2); fx.motes(p.x, p.y, p.z, 0xff3050, 40, 1.5, { up: 4, swirl: 5 }); fx.flare(p.x, p.y + 2, p.z, 0xff2040, 60); break;
      case 'loot': if (d.it.rarity >= 2) fx.burst(p.x, p.y + 1.5, p.z, RARITY[d.it.rarity].color, 20 + d.it.rarity * 10, { speed: 6, k: 2, size: 0.3, life: 0.9 }); break;
      case 'placed': case 'respawn': case 'travel': this.snapCam(); if (type !== 'placed') { fx.pillar(p.x, p.y, p.z, 0xff4060, 1.2, 10, 1); fx.motes(p.x, p.y, p.z, 0xff6070, 30, 1.5, { up: 4 }); } break;
      case 'recallStart': fx.rune(p.x, p.y, p.z, 0xff4060, 2.2, T.recallSec, p); break;
      case 'bossStart': case 'bossPhase': { const m = g.mobs[R.BOSS]; fx.ring(m.x, m.y, m.z, 0xff2040, 1, 26, 1.2, 3); fx.burst(m.x, m.y + 5, m.z, 0xff2040, 80, { speed: 18, life: 1.2, size: 0.3 }); fx.flare(m.x, m.y + 6, m.z, 0xff2040, 250); this.shake(0.6); break; }
      case 'died': fx.blood(p.x, p.y + 1, p.z, 0, 0, 20, p.y); fx.decal(p.x, p.z, 3); break;
    }
  }
  teleBurst(t) {
    const fx = this.fx, y = Math.max(height(t.x, t.z), WATER_Y), col = t.shape === 'soak' ? 0xffb020 : t.kind === 'pool' ? 0x70e020 : t.kind === 'ring' ? 0xc040ff : 0xff2838;
    const near = Math.hypot(t.x - this.game.p.x, t.z - this.game.p.z);
    const a = this.actors.get('m' + t.src); if (a) { a.atk = 0; a.seq = 0; }
    if (near < 30) this.shake(t.src === R.BOSS ? 0.45 : 0.25);
    fx.flare(t.x, y + 3, t.z, col, 60);
    if (t.shape === 'circle' || t.shape === 'pool' || t.shape === 'soak') {
      fx.ring(t.x, y, t.z, col, t.r * 0.3, t.r * 1.15, 0.5, 3); fx.burst(t.x, y + 0.5, t.z, col, 30, { speed: 9, up: 5, spread: t.r * 0.4 });
      fx.smoke(t.x, y + 0.4, t.z, 0x4a3038, 10, { r: t.r * 0.6, speed: 5, size: 1.3, life: 1 });
      if (t.kind === 'rain') { fx.pillar(t.x, y, t.z, col, t.r * 0.5, 25, 0.5, 2.5, 0); fx.spikes(t.x, y, t.z, t.r * 0.7, 0xc01028, 8); }
      if (t.shape === 'soak') fx.pillar(t.x, y, t.z, col, t.r, 30, 0.8, 2.5);
      if (t.kind === 'slam') fx.spikes(t.x, y, t.z, t.r * 0.8, 0x6a5060, 10);
    } else if (t.shape === 'ring') { fx.ring(t.x, y, t.z, col, t.r2, t.r, 0.6, 3); for (let i = 0; i < 60; i++) { const an = Math.random() * 6.28, d = t.r2 + Math.random() * Math.min(18, t.r - t.r2); fx.p(fx.glow, t.x + Math.cos(an) * d, y + 0.3, t.z + Math.sin(an) * d, col, { vy: 8 + Math.random() * 10, life: 0.6, s: 0.25, k: 1 }); } }
    else {
      const n = 40; for (let i = 0; i < n; i++) {
        let x, z; if (t.shape === 'cone') { const an = t.yaw + (Math.random() - 0.5) * 2 * t.r2, d = 2 + Math.random() * t.r; x = t.x + Math.sin(an) * d; z = t.z + Math.cos(an) * d; }
        else { const d = Math.random() * t.r2, o = (Math.random() - 0.5) * 2 * t.r; x = t.x + Math.sin(t.yaw) * d + Math.cos(t.yaw) * o; z = t.z + Math.cos(t.yaw) * d - Math.sin(t.yaw) * o; }
        fx.p(fx.glow, x, height(x, z) + 0.4, z, col, { vy: 5 + Math.random() * 8, vx: Math.sin(t.yaw) * 6, vz: Math.cos(t.yaw) * 6, life: 0.6, s: 0.25, k: 1, drag: 2 });
        if (i % 8 === 0) fx.smoke(x, height(x, z) + 0.4, z, 0x4a3038, 2, { size: 1.4, life: 0.9 });
      }
      if (t.shape === 'cone') for (let i = 0; i < 3; i++) fx.slash(t.x, y + 1.5 + i, t.z, t.yaw, col, 8 + i * 3, 0.15 - i * 0.15, 0.35 + i * 0.05);
    }
  }

  // ------------------------------------------------------------ frame
  setMood(x, z, dt) {
    const w = areaWeights(x, z); let tot = w.reduce((a, b) => a + b, 0);
    const ws = tot < 0.05 ? [0.5, 0.5, 0, 0, 0, 0] : w; tot = ws.reduce((a, b) => a + b, 0);
    const k = this.snap ? 1 : ease(1.5, dt), tmp = this._c || (this._c = new THREE.Color());
    for (let i = 0; i < 9; i++) {
      if (i === 7) { let v = 0; ws.forEach((q, j) => (v += MOODS[MOOD_IDS[j]][7] * q)); this.mood[7] += (v / tot - this.mood[7]) * k; continue; }
      tmp.setRGB(0, 0, 0); ws.forEach((q, j) => { if (q > 0) { const c = MOOD_C[j][i]; tmp.r += (c.r * q) / tot; tmp.g += (c.g * q) / tot; tmp.b += (c.b * q) / tot; } });
      this.mood[i].lerp(tmp, k);
    }
    const [top, mid, hor, glow, sun, hs, hg, den, rim] = this.mood;
    this.sky.uTop.value.copy(top); this.sky.uMid.value.copy(mid); this.sky.uHor.value.copy(hor);
    U.uFogSun.value.copy(glow); U.uRim.value.copy(rim);
    this.scene.fog.color.copy(hor).lerp(mid, 0.5); this.scene.fog.density = den;
    this.sun.color.copy(sun); this.hemi.color.copy(hs); this.hemi.intensity = 2.3 - ws[4] / tot * 0.7; this.hemi.groundColor.copy(hg);
    this.water.material.uniforms.uFog.value.copy(this.scene.fog.color); this.water.material.uniforms.uDen.value = den;
    U.uFogH.value.set(this.focus.y - 6, 0.22);
  }

  draw(dt, rawDt = dt) {
    const g = this.game; if (!g) return;
    this.frame = (this.frame || 0) + 1;
    // hit stop freezes bodies only
    let adt = dt; if (this.stop > 0) { this.stop -= rawDt; adt = dt * 0.08; }
    this.time += dt; U.uTime.value = this.time;
    const p = g.p, fl = T.on.flash ? this.settings.flash ?? 1 : 0;

    // hero
    const look = lookBits(g.hero);
    const me = this.me = this.actor('me', () => Actor.hero(g.hero.cls, look), g.hero.cls + '.' + look);
    me.root.position.set(p.x, p.y, p.z);
    const turn = wrap(p.yaw - me.root.rotation.y); me.bank += (clamp(-turn * 0.5, -0.15, 0.15) * (p.speed > 2 ? 1 : 0) - me.bank) * ease(8, dt);
    me.root.rotation.y = p.yaw; me.hitK = Math.max(0, (me.hitK || 0) - dt * 5);
    let anim = p.anim, at = p.animT; if (p.gather) { anim = 'gather'; at = 0.3 + (p.gather.t % 0.3); }
    if (this.cheer > 0) { this.cheer -= dt; if (p.speed < 1 && at > 0.6) { anim = 'cheer'; at = 0.4; } }
    me.update(adt, this.time, { speed: p.dodge > 0 ? 0 : p.speed, anim, t: at, seq: p.animSeq, cast: p.cast ? p.cast.t / p.cast.dur + 0.01 : p.recall ? 0.5 : 0, air: !p.ground, dead: !p.alive, combat: g.inCombat || p.auto, hit: me.hitK, lookAt: g.dialog ? wrap(Math.atan2(g.dialog.npc.x - p.x, g.dialog.npc.z - p.z) - p.yaw) : undefined });
    const buff = p.buffs.length || g.pactOn ? 0.10 + Math.sin(this.time * 8) * 0.04 : 0;
    me.setFlash(me.hitK * 0.3 * fl + buff, buff * 0.05, buff * 0.1);
    me.blob.position.y = height(p.x, p.z) - p.y + 0.08;
    if (p.alive && dt > 0) {
      if ((p.buffs.length || g.pactOn) && Math.random() < dt * 30) this.fx.motes(p.x, p.y + 0.2, p.z, 0xff2040, 1, 0.6, { up: 3, h: 1.6, life: 0.6, size: 0.16 });
      if (p.cast && Math.random() < dt * 40) { const a = Math.random() * 6.28; this.fx.p(this.fx.glow, p.x + Math.cos(a) * 1.4, p.y + Math.random() * 2, p.z + Math.sin(a) * 1.4, CLASS_FX[g.hero.cls], { vx: -Math.cos(a) * 4, vz: -Math.sin(a) * 4, vy: 1, life: 0.33, s: 0.13, k: 1 }); }
      if (p.striding && p.speed > 9 && Math.random() < dt * 25) this.fx.p(this.fx.glow, p.x + (Math.random() - 0.5), p.y + 0.2 + Math.random() * 1.2, p.z + (Math.random() - 0.5), 0xff4050, { life: 0.5, s: 0.12, vy: 0.5 });
      if ((p.dash || p.dodge > 0)) for (let i = 0; i < 2; i++) this.fx.p(this.fx.glow, p.x, p.y + 0.6 + Math.random() * 1.4, p.z, CLASS_FX[g.hero.cls], { life: 0.3, s: 0.5, s1: 0, k2: 0.8 });
      this.stepT = (this.stepT || 0) - dt * p.speed;
      if (this.stepT < 0 && p.ground && p.speed > 3) { this.stepT = 2.2; this.fx.smoke(p.x, Math.max(p.y, WATER_Y) + 0.15, p.z, p.wading ? 0x9ac0c0 : 0x7a6458, 1, { size: 0.35, a: 0.35, speed: 0.6 }); if (p.wading) this.fx.ring(p.x, WATER_Y - 0.1, p.z, 0x608080, 0.2, 1.4, 0.7, 0.6); }
    }
    this.ward.visible = p.ward > 0 && p.alive;
    if (this.ward.visible) { this.ward.position.set(p.x, p.y + 1.25, p.z); this.ward.scale.setScalar(1.55); this.ward.material.uniforms.uC.value.set(g.hero.cls === 3 ? 0xffb040 : 0xff3050); }

    // others
    const range = this.qName === 'low' ? 55 : 85, cx = this.cine ? this.cine.x : p.x, cz = this.cine ? this.cine.z : p.z;
    for (const e of g.others.values()) {
      if (Math.abs(e.x - cx) > range || Math.abs(e.z - cz) > range) continue;
      const a = this.actor('o' + e.id, () => Actor.hero(e.cls, e.look), e.cls + '.' + e.look);
      a.root.position.set(e.x, e.y, e.z); a.root.rotation.y = e.yaw;
      // Companions drifting between the lens and the hero turn to glass.
      const cd = Math.hypot(e.x - this.cam.position.x, e.y + 1.2 - this.cam.position.y, e.z - this.cam.position.z);
      let fade = this.cine ? 1 : clamp((cd - 3) / 3, 0, 1);
      if (!this.cine && fade > 0) {
        const ax = p.x - this.cam.position.x, az = p.z - this.cam.position.z, L = Math.hypot(ax, az) || 1, rx = e.x - this.cam.position.x, rz = e.z - this.cam.position.z;
        const al = (rx * ax + rz * az) / L, off = Math.abs(rx * az - rz * ax) / L;
        if (al > 0 && al < L - 1.5) fade = Math.min(fade, clamp(0.35 + (off - 0.6) / 1.2, 0.35, 1));
      } a.mat.userData.u.uFade.value = fade; a.root.visible = fade > 0.05;
      const ab = e.bot ? null : CLASSES[e.cls].abilities[e.act - 1];
      const an = e.bot ? (e.cls === 1 || e.cls === 3 ? (e.act === 1 ? 'channel' : e.act === 3 ? 'raise' : 'cast') : e.act === 3 ? 'spin' : e.act === 1 ? 'charge' : e.cls === 2 ? 'stab' : 'swing') : e.act === 7 ? 'dodge' : e.act === 6 ? 'roar' : ab ? ab.anim : 'swing';
      a.update(dt, this.time, { speed: e.speed, anim: an, t: e.animT, seq: e.actSeq, dead: e.hp <= 0, combat: e.target >= 0 && g.mobs[e.target]?.state === 'fight', cast: e.flags & 2 ? 0.5 : 0, air: !!(e.flags & 4) });
    }
    // mobs
    for (const m of g.mobs) {
      const lim = m.k.boss || m.k.elite ? range + 30 : range;
      if (m.state === 'gone' || Math.abs(m.x - cx) > lim || Math.abs(m.z - cz) > lim) continue;
      const deadFor = m.state === 'dead' ? g.t - (m.diedT ?? -99) : 0;
      if (m.state === 'dead' && deadFor > (m.k.boss ? 12 : 5)) continue;
      const a = this.actor('m' + m.i, () => Actor.mob(m.kind), m.kind);
      a.atk = (a.atk ?? 9) + adt; a.hitK = Math.max(0, (a.hitK || 0) - dt * 6);
      const sink = Math.max(0, deadFor - (m.k.boss ? 9 : 3.5));
      a.root.position.set(m.x + m.kx, m.y - sink * 1.2, m.z + m.kz); a.root.rotation.y = m.yaw;
      a.blob.visible = !sink;
      const far = Math.abs(m.x - cx) + Math.abs(m.z - cz) > 70;
      if (far && (this.frame + m.i) % 3 && m.state !== 'dead') { } else
        a.update(far ? adt * 3 : adt, this.time, { speed: m.state === 'dead' ? 0 : m.speed, anim: m.k.boss ? (m.lastCast && m.lastCast !== 'cleave' ? 'roar' : 'swing') : a.style === 'staff' ? 'cast' : 'swing', t: a.atk, seq: a.seq, cast: m.cast ? clamp(1 - (m.castEnd - g.t) / m.cast.dur, 0.02, 1) : 0, castKind: m.cast?.kind, dead: m.state === 'dead', combat: m.state === 'fight', hit: m.k.boss ? 0 : a.hitK * 0.7 });
      if (m.cast) m.lastCast = m.cast.kind;
      const f = m.flash * (m.k.boss ? 0.07 : m.k.elite ? 0.18 : 0.32) * fl, castG = m.cast ? (0.08 + 0.06 * Math.sin(this.time * 20)) * (m.k.boss ? 0.5 : 1) : 0;
      a.setFlash(f + castG, f * 0.8 + (m.cast?.interrupt ? castG : 0), f * 0.7 + (m.exposed ? 0.08 : 0));
      if (m.cast?.interrupt && Math.random() < dt * 30) this.fx.motes(m.x, m.y, m.z, 0xffc040, 1, m.k.r + 0.5, { up: 5, size: 0.2 * (m.k.boss ? 2 : 1) });
      if (m.k.boss && m.state !== 'dead' && Math.random() < dt * 20) this.fx.motes(m.x, m.y, m.z, 0xff2040, 1, 3, { up: 4, h: 6, size: 0.25, life: 1.5 });
    }
    const boss = g.mobs[R.BOSS];
    this.shield.visible = !!g.view?.boss.shield && boss.state === 'fight';
    if (this.shield.visible) { this.shield.position.set(boss.x, boss.y + 4, boss.z); this.shield.scale.setScalar(6.5); }
    for (const [k, a] of this.actors) if (a.seen !== this.frame) { a.dispose(); this.actors.delete(k); }

    // npcs
    for (const a of this.npcs) {
      const n = a.npc, d = Math.hypot(n.x - p.x, n.z - p.z);
      a.root.visible = Math.hypot(n.x - cx, n.z - cz) < range && !(this.stage && Math.hypot(n.x - this.cine.px, n.z - this.cine.pz) < 9);
      if (!a.root.visible) continue;
      const want = d < 9 ? Math.atan2(p.x - n.x, p.z - n.z) : n.yaw;
      a.yaw += wrap(want - a.yaw) * ease(5, dt); a.root.rotation.y = a.yaw;
      const talking = g.dialog?.npc === n;
      a.update(dt, this.time, { speed: 0, talk: talking, work: n.look === 'smith' && !talking && d > 6, lookAt: d < 9 ? 0 : undefined });
      if (!a.glyph) { a.glyph = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glyphs.open, depthWrite: false, fog: false, transparent: true })); a.glyph.scale.setScalar(1.5); a.glyph.renderOrder = 20; a.root.add(a.glyph); }
      if ((this.frame + n.x) % 10 < 1 || !a.mk || this.snap) a.mk = g.marker(n.id) || 'none';
      a.glyph.visible = a.mk !== 'none' && !talking;
      if (a.glyph.visible) { a.glyph.material.map = this.glyphs[a.mk]; a.glyph.material.color.setScalar(this.post ? 1.8 : 1); a.glyph.position.y = a.height + 1.0 + Math.sin(this.time * 3) * 0.12; const s = clamp(d / 18, 1, 2.6) * 1.3; a.glyph.scale.setScalar(s); }
    }
    this.syncProps(dt);

    // selection
    const t = g.tgt; this.sel.visible = !!t && g.valid(t);
    if (this.sel.visible) { this.sel.position.set(t.x, Math.max(t.y, WATER_Y) + 0.15, t.z); this.sel.scale.setScalar(t.k.r * 2.6 + 1.2); this.sel.rotation.y = this.time; }

    this.fx.syncTeles(g.teles, g.t);
    for (const tl of g.teles) if (tl.shape === 'soak' && Math.random() < dt * 30) this.fx.motes(tl.x, height(tl.x, tl.z), tl.z, 0xffc040, 1, tl.r, { up: 5, size: 0.2 });
    // pact tethers
    this.syncTethers();
    this.ambient(dt);
    this.fx.update(dt);
    this.camera(rawDt);
    this.setMood(this.focus.x, this.focus.z, dt);
    U.uHero.value.set(p.x, p.y, p.z); U.uCut.value = this.cine ? 0 : 1;
    this.grass.update(this.focus.x, this.focus.z, this.snap || this.settings.capture ? 99 : 1);
    this.lights();
    const cull = this.qName === 'low' ? 110 : 240;
    for (const m of this.scenery) { const s = m.geometry.boundingSphere; m.visible = m.userData.big || Math.hypot(s.center.x - this.cam.position.x, s.center.z - this.cam.position.z) - s.radius < cull; }
    this.snap = false;

    // post
    this.hurt = Math.max(0, this.hurt - rawDt * 1.5); this.pulse.w = Math.max(0, this.pulse.w - rawDt * 1.2);
    const low = p.alive && p.hp < g.st.maxHp * 0.3 ? 0.35 + Math.sin(this.time * 5) * 0.12 : 0;
    this.desat = (this.desat || 0) + ((p.alive ? 0 : 0.85) - (this.desat || 0)) * ease(3, rawDt);
    if (this.noDraw) return;
    if (this.post) {
      const u = this.post.u; u.hurt.value = Math.max(low, this.hurt * fl); u.desat.value = this.desat; u.pulse.value.copy(this.pulse); u.pulse.value.w *= fl; u.time.value = (this.frame % 60); u.fade.value = this.fade || 0;
      this.post.render(this.scene, this.cam);
    } else { this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); }
  }

  syncTethers() {
    const g = this.game, list = g.pactOn ? g.allies().filter((a) => a.hp > 0) : [];
    while (this.tethers.length < list.length) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), this.fx.mat(null, 0xff2040, 2.5)); m.frustumCulled = false; this.scene.add(m); this.tethers.push(m); }
    this.tethers.forEach((m, i) => { const a = list[i]; m.visible = !!a; if (!a) return; m.position.set(g.p.x, g.p.y + 1.3, g.p.z); m.lookAt(a.x, a.y + 1.3, a.z); const w = 1 + Math.sin(this.time * 10 + i) * 0.4; m.scale.set(w, w, Math.hypot(a.x - g.p.x, a.y - g.p.y, a.z - g.p.z)); });
  }

  syncProps(dt) {
    const g = this.game;
    if (this.frame % 15 === 1 || this.snap || this.nodeN !== g.taken.size) {
      this.nodeN = g.taken.size;
      const live = new Set();
      for (const n of g.nodes()) {
        live.add(n.id);
        if (this.nodes.has(n.id)) continue;
        const grp = new THREE.Group(), m = new THREE.Mesh(this.geo[n.kind], this.propMat); m.castShadow = true; grp.add(m);
        const c = n.kind === 'sigil' ? 0x60ffc0 : 0xffc040;
        const halo = new THREE.Mesh(this.fx.plane, this.haloMat?.[c] || ((this.haloMat ||= {})[c] = this.fx.mat(this.fx.soft, c, 0.8))); halo.scale.setScalar(4); halo.position.y = 0.15; grp.add(halo);
        grp.position.set(n.x, Math.max(height(n.x, n.z), WATER_Y - 0.2), n.z); grp.userData = { kind: n.kind, c };
        this.scene.add(grp); this.nodes.set(n.id, grp);
      }
      for (const [id, m] of this.nodes) if (!live.has(id)) { m.removeFromParent(); this.nodes.delete(id); }
      const ob = this.objective = g.objective();
      this.beacon.visible = !!ob && ob.x !== undefined && !this.cine && this.settings.guide !== false;
      if (this.beacon.visible) this.beacon.position.set(ob.x, height(ob.x, ob.z), ob.z);
    }
    if (this.beacon.visible) { const d = Math.hypot(this.beacon.position.x - g.p.x, this.beacon.position.z - g.p.z); this.beacon.material.uniforms.uA.value = 2 * clamp((d - 18) / 30, 0, 0.5) * (g.inCombat ? 0.3 : 1); this.beacon.scale.x = this.beacon.scale.z = 0.5 + d * 0.008; }
    for (const n of this.nodes.values()) {
      const m = n.children[0];
      if (n.userData.kind === 'sigil') { m.rotation.y = this.time * 1.5; m.position.y = Math.sin(this.time * 2 + n.position.x) * 0.2; }
      if (Math.random() < dt * 4 && n.position.distanceTo(this.focus) < 50) this.fx.motes(n.position.x, n.position.y + 0.3, n.position.z, n.userData.c, 1, 0.7, { up: 1.8, k: 2, size: 0.22, life: 1.2 });
    }
    const live = new Set();
    const dropList = g.corpse ? [...g.loot, g.corpse] : g.loot;
    for (const l of dropList) {
      live.add(l); let m = this.drops.get(l);
      if (!m) {
        const c = l.it ? RARITY[l.it.rarity].color : '#ff2040', rar = l.it ? l.it.rarity : 2;
        m = new THREE.Group(); const mat = painted('char'); mat.userData.u.uTint.value.set(c);
        const gem = new THREE.Mesh(this.geo.loot, mat); m.add(gem);
        const beam = new THREE.Mesh(this.fx.beamGeo, this.fx.beamMat(c, 1.6 + rar * 0.5)); beam.scale.set(0.22 + rar * 0.06, 2.5 + rar * 2.2, 0.22 + rar * 0.06); m.add(beam);
        m.position.set(l.x, Math.max(height(l.x, l.z), WATER_Y), l.z); this.scene.add(m); this.drops.set(l, m);
      }
      m.children[0].position.y = 0.8 + Math.sin(this.time * 3) * 0.15 + Math.max(0, 1 - (l.t ?? 1) * 2.5) * 1.5; m.children[0].rotation.y = this.time * 2;
    }
    for (const [l, m] of this.drops) if (!live.has(l)) { m.removeFromParent(); m.children.forEach((c) => c.material.dispose()); this.drops.delete(l); }
    this.orbMat ||= new THREE.MeshBasicMaterial({ color: C(0xff2040, 4) });
    while (this.orbMeshes.length < g.orbs.length) { const m = new THREE.Mesh(this.geo.orb, this.orbMat); this.scene.add(m); this.orbMeshes.push(m); }
    this.orbMeshes.forEach((m, i) => { const o = g.orbs[i]; m.visible = !!o; if (o) { m.position.set(o.x, o.y + Math.sin(Math.min(1, o.t / 0.45) * Math.PI) * 1.2, o.z); this.fx.p(this.fx.glow, m.position.x, m.position.y, m.position.z, 0xff2040, { life: 0.3, s: 0.3 }); } });
  }

  ambient(dt) {
    if (dt <= 0) return;
    const f = this.focus, fx = this.fx, R_ = Math.random;
    this.ambT = (this.ambT || 0) + dt * 22 * fx.density;
    const w = areaWeights(f.x, f.z), top = w.indexOf(Math.max(...w));
    while (this.ambT > 1) {
      this.ambT--;
      const x = f.x + (R_() - 0.5) * 50, z = f.z + (R_() - 0.5) * 50, y = Math.max(height(x, z), WATER_Y);
      if (top === 1) fx.p(fx.solid, x, y + 6 + R_() * 5, z, R_() < 0.5 ? 0xc02838 : 0xe07030, { vx: 1 + R_(), vy: -1.2, vz: 0.5, life: 6, s: 0.09, s1: 0.09, fadeIn: true, k: 1 });
      else if (top === 2) { if (R_() < 0.5) fx.p(fx.glow, x, y + 0.5 + R_() * 2.5, z, 0x70ffc0, { vx: R_() - 0.5, vy: 0.2, vz: R_() - 0.5, life: 4, s: 0.12, s1: 0.12, fadeIn: true }); else if (R_() < 0.3) fx.p(fx.solid, x, y + 0.8, z, 0x8ab0a8, { vx: 0.6, life: 7, s: 4, s1: 6, a: 0.12, k: 2, fadeIn: true }); }
      else if (top === 5) fx.p(fx.glow, x, y + R_() * 4, z, 0x80ffb0, { vy: 0.4, life: 4, s: 0.12, s1: 0.1, fadeIn: true });
      else fx.p(fx.glow, x, y + R_() * 5, z, top === 3 ? 0xc080ff : 0xff5030, { vx: 0.5 + R_() * 0.5, vy: 0.5 + R_() * 0.8, vz: (R_() - 0.5), life: 4, s: 0.07, s1: 0.03, fadeIn: true, k2: 3 });
    }
    for (const l of this.lamps) if (l.fire && Math.abs(l.x - f.x) < 50 && Math.abs(l.z - f.z) < 50 && R_() < dt * 40) {
      const y = l.y - (l.fire === 1 ? 1.2 : 1.1);
      fx.p(fx.glow, l.x + (R_() - 0.5) * 0.6, y, l.z + (R_() - 0.5) * 0.6, R_() < 0.5 ? 0xff6020 : 0xffa030, { vy: 1.5 + R_() * 1.5, vx: (R_() - 0.5) * 0.4, life: 0.6, s: 0.4 * l.fire + 0.1, s1: 0.05, k2: 1.6 });
      if (R_() < 0.15) fx.p(fx.glow, l.x, y + 0.5, l.z, 0xff8030, { vy: 3, vx: (R_() - 0.5) * 1.5, vz: (R_() - 0.5) * 1.5, life: 1.5, s: 0.05, s1: 0.02 });
      if (R_() < 0.1) fx.p(fx.solid, l.x, y + 1.5, l.z, 0x302830, { vy: 1.5, vx: 0.4, life: 3, s: 0.4, s1: 1.6, a: 0.3, k: 2 });
    }
  }

  lights() {
    const f = this.focus;
    // snap the shadow frustum to texels to stop shimmering
    const sz = 68 / (this.q.shadows || 1024);
    const c = this._sc || (this._sc = new THREE.Vector3());
    c.set(Math.round(f.x / sz) * sz, Math.round(f.y), Math.round(f.z / sz) * sz);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, 80);
    if (this.frame % 20 === 1 || this.snap) this.near = this.lamps.map((l) => [Math.hypot(l.x - f.x, l.z - f.z) - l.d, l]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((e) => e[1]);
    this.points.forEach((p, i) => { const l = this.near[i]; if (!l) { p.intensity = 0; return; } p.position.set(l.x, l.y, l.z); p.color.set(l.c); p.distance = l.d * 1.3; p.intensity = l.i * 0.6 * (l.fire ? 0.85 + Math.sin(this.time * 13 + i) * 0.08 + Math.sin(this.time * 7.3) * 0.07 : 1); });
  }

  orbit(dx, dy) { this.camYaw = wrap(this.camYaw - dx); this.camPitch = clamp(this.camPitch + dy, T.camMinPitchRad, T.camMaxPitchRad); this.sinceDrag = 0; }
  zoom(f) { this.camDist = clamp(this.camDist * f, T.camMinM, T.camMaxM); }

  camera(dt) {
    const g = this.game, p = g.p, cam = this.cam;
    let fov = T.camFovDeg + (cam.aspect < 1 ? 14 : 0);
    if (this.cine) {
      const c = this.cine; cam.position.set(c.px, c.py, c.pz); this.focus.set(c.x, c.y, c.z); cam.up.set(0, 1, 0); cam.lookAt(this.focus); if (c.roll) cam.rotateZ(c.roll); fov = c.fov || 50;
    } else {
      this.sinceDrag += dt;
      const inp = g.input;
      if (T.on.camFollow && this.settings.follow !== false && this.sinceDrag > T.camAutoDelaySec && p.speed > 3 && (inp.z > 0.3 || p.approach || g.pilotYaw !== undefined && this.autoCam)) {
        const want = p.approach || this.autoCam ? Math.atan2(p.vx, p.vz) : this.camYaw - inp.x * 0.9;
        this.camYaw = wrap(this.camYaw + wrap(want - this.camYaw) * ease(this.autoCam ? 2.5 : T.camAutoPerSec * (p.approach ? 1 : 0.8), dt));
      }
      const k = this.snap ? 1 : ease(T.camFollowPerSec, dt), kv = this.snap ? 1 : ease(p.ground ? T.camVertPerSec * 1.5 : T.camVertPerSec * 0.5, dt);
      const gy = p.ground ? p.y : Math.max(height(p.x, p.z), p.y - 1.5);
      this.focus.x += (p.x + p.vx * T.lookAheadSec - this.focus.x) * k; this.focus.z += (p.z + p.vz * T.lookAheadSec - this.focus.z) * k;
      this.focus.y += (gy + T.camHeightM - this.focus.y) * kv;
      const inBoss = g.view?.boss.phase && Math.hypot(p.x - R.ARENA.x, p.z - R.ARENA.z) < 35;
      let want = this.camDist + (inBoss ? T.bossZoomM : 0) + (cam.aspect < 1 ? 2 : 0);
      const cp = Math.cos(this.camPitch), dx = -Math.sin(this.camYaw) * cp, dz = -Math.cos(this.camYaw) * cp, dy = Math.sin(this.camPitch + (inBoss ? 0.12 : 0));
      // pull in ahead of walls and terrain
      let lim = want;
      for (let s = 1.5; s <= want; s += 0.75) {
        const x = this.focus.x + dx * s, y = this.focus.y + dy * s, z = this.focus.z + dz * s;
        if (y < height(x, z) + 0.5) { lim = Math.max(2, s - 0.75); break; }
        let hit = false;
        for (const o of this.camSolids ||= solids.filter((o) => o.cam)) if (Math.abs(o.x - x) < o.r + 0.5 && Math.abs(o.z - z) < o.r + 0.5 && Math.hypot(o.x - x, o.z - z) < o.r + 0.4 && y < (o.y ??= height(o.x, o.z)) + o.h) { hit = true; break; }
        if (hit) { lim = Math.max(2.5, s - 0.5); break; }
      }
      this.curDist = this.snap ? lim : this.curDist + (lim - this.curDist) * ease(lim < this.curDist ? 18 : 3, dt);
      cam.position.set(this.focus.x + dx * this.curDist, this.focus.y + dy * this.curDist, this.focus.z + dz * this.curDist);
      cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 0.4);
      cam.up.set(0, 1, 0); cam.lookAt(this.focus);
      this.me.mat.userData.u.uFade.value = clamp((this.curDist - 1.2) / 2, 0.2, 1);
      this.fovK = Math.max(0, this.fovK - dt * 2.5);
      if (T.on.fovKick && this.settings.motion !== false) fov += T.fovKickDeg * (Math.max(this.fovK * 0.7, p.stride || 0) );
    }
    if (this.cine && this.me) this.me.mat.userData.u.uFade.value = 1;
    const sh = (this.settings.shake ?? 1) * this.trauma * this.trauma;
    this.trauma = Math.max(0, this.trauma - dt * T.traumaDecayPerSec);
    if (sh > 0.001) { this.shakeT = (this.shakeT || 0) + dt; const n = (this.shakeT % 100) * 38; cam.rotateZ(Math.sin(n * 1.1) * T.shakeMaxRad * sh); cam.rotateX(Math.sin(n * 1.7 + 1) * T.shakeMaxRad * sh); cam.translateX(Math.sin(n * 1.3 + 2) * T.shakeMaxM * sh); cam.translateY(Math.sin(n * 1.9) * T.shakeMaxM * sh); }
    this.fov = this.fov === undefined || this.snap || this.cine ? fov : this.fov + (fov - this.fov) * ease(6, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  project(x, y, z, out = {}) {
    const v = (this._p ||= new THREE.Vector3()).set(x, y, z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; out.behind = v.z > 1;
    return out;
  }
  // Screen-space picking is kinder to fingers than ray casts.
  pick(sx, sy, pad = T.tapPickPadPx) {
    const g = this.game; let best = null, bs = 1e9; const o = {}, o2 = {};
    const test = (type, e, h, r) => {
      const d = Math.hypot(e.x - g.p.x, e.z - g.p.z); if (d > 60) return;
      const y = e.y ?? height(e.x, e.z);
      this.project(e.x, y, e.z, o); this.project(e.x, y + h, e.z, o2); if (!o.vis && !o2.vis) return;
      const hpx = Math.max(10, o.y - o2.y), wpx = Math.max(hpx * 0.3, (hpx / h) * r) + pad;
      const cy = clamp(sy, o2.y, o.y), dd = Math.hypot(sx - o.x, (sy - cy) * 1.5);
      if (dd < wpx && dd + d * 2 < bs) { bs = dd + d * 2; best = { type, e }; }
    };
    for (const m of g.mobs) if (g.valid(m)) test('mob', m, MOB_H[m.kind], m.k.r);
    for (const n of NPCS) test('npc', n, 2.4, 0.6);
    for (const n of g.nodes()) test('node', n, 1.8, 0.8);
    for (const e of g.others.values()) if (!e.roam) test('ally', e, 2.4, 0.5);
    return best;
  }
}
const MOOD_C = MOOD_IDS.map((id) => MOODS[id].map((v) => new THREE.Color(v)));
export const MOB_H = Object.fromEntries(Object.entries(MOB_MODELS).map(([k, v]) => [k, v[3]]));
const GOO = { leech: 0x7a1a50, maw: 0x6a9a20, golem: 0xff4060, twins: 0xb060ff, seer: 0x9040e0, acolyte: 0xb0102a };
