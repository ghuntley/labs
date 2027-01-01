// Scene, camera and frame rendering.
import * as THREE from 'three';
import { Post, QUALITY } from './post.js';
import { Kit } from './kit.js';
import { G } from './atmos.js';
import { setTexSize } from './tex.js';
import { habitat, inside, groundAt } from './layout.js';
import { T, F, clamp, ease, wrap, lerp } from './tuning.js';
import { glasshouse } from './h-glasshouse.js';

const BUILDERS = { glasshouse };
export function registerHabitat(id, fn) { BUILDERS[id] = fn; }

export function detectQuality(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'lite';
  if (matchMedia('(pointer: coarse)').matches) return 'medium';
  return 'high';
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class View {
  constructor(canvas, { quality = 'auto', preserve = false } = {}) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: preserve }));
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    this.auto = detectQuality(r);
    this.post = new Post(r);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(T.camFovDeg, 16 / 9, 0.5, 3000);
    this.cam = { yaw: Math.PI, pitch: 0, dist: T.camDistCm, pos: new THREE.Vector3(), look: new THREE.Vector3(), focus: new THREE.Vector3(), y: 0, manual: 0, mode: 0, high: 0, fov: T.camFovDeg, orbit: 0, lift: 0 };
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.trauma = 0; this.time = 0; this.scale = 1; this.hurtK = 0; this.fade = 0; this.speedK = 0;
    this.setQuality(quality);
    this.override = null; // scripted camera
    this.shift = 0;
    // A soft kicker that keeps the hero readable in shade.
    this.fill = new THREE.PointLight(0xfff0e0, 0, 40, 1.2);
    this.scene.add(this.fill);
    this.heroPos = new THREE.Vector3();
  }

  setQuality(name) {
    const q = QUALITY[name] ? name : this.auto;
    if (q === this.qName) return false;
    this.qName = q; this.q = QUALITY[q];
    setTexSize(this.q.tex);
    this.renderer.shadowMap.enabled = this.q.shadow > 0;
    this.scale = 1;
    if (this.w) this.resize(this.w, this.h);
    if (this.kit) { const s = this.stage; this.stage = -1; this.load(s); }
    return true;
  }

  resize(w, h) {
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr) * this.q.scale * this.scale;
    let pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
    const cap = this.fixedRes ? 1e9 : 2560 * 1440;
    if (pw * ph > cap) { const k = Math.sqrt(cap / (pw * ph)); pw = Math.round(pw * k); ph = Math.round(ph * k); }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(pw, ph, false);
    this.post.setup(this.q, pw, ph);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.pw = pw; this.ph = ph;
  }

  load(stage) {
    if (this.stage === stage && this.kit) return;
    if (this.kit) { this.scene.remove(this.kit.scene); this.kit.dispose(); this.onUnload?.(); }
    this.stage = stage;
    const L = (this.L = habitat(stage));
    const K = (this.kit = new Kit(L, this.renderer, this.q));
    (BUILDERS[L.id] || glasshouse)(K);
    K.finish();
    this.scene.add(K.scene);
    this.scene.environment = K.envRT.texture;
    this.scene.environmentIntensity = K.env.envI ?? 1;
    this.scene.fog = K.fog;
    const lk = K.env.look, U = this.post.U;
    U.uExp.value = lk.exp; U.uBloom.value = lk.bloom; U.uSat.value = lk.sat; U.uCon.value = lk.con; U.uVig.value = lk.vig;
    U.uLift.value.setRGB(...lk.lift); U.uGain.value.setRGB(...lk.gain); U.uUnder.value = lk.under ?? 0;
    this.post.look.thr = lk.thr; this.post.look.shaft.setRGB(...lk.shaft);
    this.baseDof = lk.dof;
    this.onLoad?.(K);
  }

  // ---------------------------------------------------------------- camera
  snapCamera(p) {
    const c = this.cam;
    c.yaw = p.yaw; c.focus.set(p.x, p.y, p.z); c.y = p.y; c.manual = 0; c.lift = 0; c.orbit = 0;
    this.updateCamera(0, p, true);
  }
  orbit(dx, dy) {
    const c = this.cam;
    c.yaw = wrap(c.yaw - dx * T.camOrbitRadPerPx);
    c.lift = clamp(c.lift + dy * 0.004, -0.25, 0.9);
    c.manual = T.camManualHoldSec;
  }
  addTrauma(v) { this.trauma = Math.min(1, this.trauma + v); }

  updateCamera(dt, p, snap = false) {
    const c = this.cam, L = this.L;
    c.manual -= dt;
    c.highK = (c.highK ?? 0) + ((c.mode ? 1 : 0) - (c.highK ?? 0)) * (snap ? 1 : ease(4, dt));
    c.high = Math.max(c.highK, (this.intro || 0) * 0.8);
    // Swing in behind the direction of travel.
    if (!snap && c.manual <= 0 && p.speed > 6 && !p.down) {
      const heading = p.climb ? Math.atan2(-p.climb.nx, -p.climb.nz) : Math.atan2(p.vx, p.vz);
      const d = wrap(heading - c.yaw);
      // Running toward the camera shouldn't whip it around.
      const k = T.camYawPerSec * (Math.abs(d) > 2.3 && !p.climb ? 0.15 : 1) * clamp(p.speed / T.runSpeedCmS, 0.3, 1.3) * (this.opts.follow ?? 1);
      c.yaw = wrap(c.yaw + d * ease(k, dt));
      c.lift += (0 - c.lift) * ease(0.8, dt);
    }
    const kf = snap ? 1 : ease(T.camFollowPerSec * 1.6, dt);
    c.focus.x += (p.x - c.focus.x) * kf; c.focus.z += (p.z - c.focus.z) * kf;
    // Vertical: lazy in the air, prompt on the ground.
    const grounded = p.ground || p.climb || p.down;
    let ty = grounded ? p.y : c.y;
    if (!grounded) { if (p.y < c.y - 1) ty = p.y; else if (p.y > c.y + 9 || p.gliding) ty = lerp(c.y, p.y, 0.5) + (p.gliding ? (p.y - c.y) * 0.5 : 0); }
    c.y += (ty - c.y) * (snap ? 1 : ease(grounded ? T.camVertPerSec * 1.5 : T.camVertPerSec, dt));
    c.focus.y = c.y;

    const portrait = clamp(1.1 / this.camera.aspect, 1, 1.35);
    const fast = clamp((p.speed - T.runSpeedCmS) / 40, 0, 1);
    this.speedK += ((p.dashT > 0 ? 1 : fast * 0.6) - this.speedK) * ease(p.dashT > 0 ? 12 : 3, dt);
    const dist = lerp(T.camDistCm, T.camHighDistCm, c.high) * portrait * (1 + this.speedK * 0.12 * this.opts.motion) + (p.climb ? 5 : 0);
    c.dist += (dist - c.dist) * (snap ? 1 : ease(4, dt));
    const height = lerp(T.camHeightCm, T.camHighHeightCm, c.high) * (0.6 + 0.4 * portrait) + c.lift * c.dist + (this.camLift || 0);
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const ahead = F.lookAhead ? T.camLookAheadCm * (1 - c.high * 0.6) : 0;

    // Pull in when scenery blocks the view.
    const ax = c.focus.x, ay = c.y + 2.2, az = c.focus.z;
    let want = 1, over = 0;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, x = ax - fx * c.dist * t, y = ay + (height - 2.2) * t, z = az - fz * c.dist * t;
      const s = L.solids.find(s => s.y1 - s.y0 > 2 && (s.r ?? Math.min(s.hw, s.hd) * 2) > 2.6 && y < s.y1 + 0.5 && y > s.y0 - 0.5 && inside(s, x, z, 0.8));
      if (!s) continue;
      // Hop over low clutter; pull in ahead of tall walls.
      if (s.y1 - c.y < 16 && s.y0 <= c.y + 1) { over = Math.max(over, (s.y1 + 3 - ay - (height - 2.2) * t) / Math.max(t, 0.5)); continue; }
      if (c.high > 0.5) continue;
      want = Math.max(0.25, (i - 1) / 12); break;
    }
    over = Math.min(over, 14);
    c.over = snap || c.over === undefined ? over : c.over + (over - c.over) * ease(over > c.over ? 6 : 2, dt);
    c.pull = snap || c.pull === undefined ? want : c.pull + (want - c.pull) * ease(want < c.pull ? 14 : 2.5, dt);
    const dd = c.dist * c.pull;
    _v.set(ax - fx * dd, ay + (height - 2.2) * (0.5 + 0.5 * c.pull) + (1 - c.pull) * 5 + c.over, az - fz * dd);
    const floor = groundAt(L, _v.x, _v.z, _v.y, 3) + 1.2;
    if (_v.y < floor) _v.y = floor;
    _w.set(ax + fx * ahead * c.pull, c.y + lerp(T.camLookUpCm, 0, c.high) + (p.climb ? 3 : 0), az + fz * ahead * c.pull);
    c.pos.copy(_v);
    if (snap) c.look.copy(_w); else c.look.lerp(_w, ease(14, dt));
    const fovT = T.camFovDeg + (portrait - 1) * 40 + (F.fovKick ? this.speedK * T.camFovBoostDeg * this.opts.motion : 0);
    c.fov += (fovT - c.fov) * (snap ? 1 : ease(6, dt));
  }

  applyCamera(dt) {
    const cam = this.camera, c = this.cam, o = this.override;
    let fov = c.fov, focus;
    if (o) {
      cam.position.set(...o.pos); cam.up.set(0, 1, 0); cam.lookAt(_v.set(...o.look));
      if (o.roll) cam.rotateZ(o.roll);
      fov = o.fov ?? 50; focus = o.focus ?? cam.position.distanceTo(_v);
    } else {
      cam.position.copy(c.pos); cam.up.set(0, 1, 0); cam.lookAt(c.look);
      focus = cam.position.distanceTo(_v.set(c.focus.x, c.focus.y + 1, c.focus.z));
    }
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0) {
      const t = this.time * 38;
      cam.position.x += (Math.sin(t) + Math.sin(t * 1.7)) * 0.5 * s * T.shakeMaxCm;
      cam.position.y += (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1)) * 0.5 * s * T.shakeMaxCm;
      cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeMaxRad);
    }
    if (Math.abs(cam.fov - fov) > 0.01) cam.fov = fov;
    if (this.shift && !o) cam.setViewOffset(this.w, this.h, -this.shift * this.w, -(this.shiftY || 0) * this.h, this.w, this.h);
    else if (this.shiftY && !o) cam.setViewOffset(this.w, this.h, 0, -this.shiftY * this.h, this.w, this.h);
    else if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.focusDist = focus;
  }

  render(dt) {
    this.time += dt; G.uTime.value = this.time;
    this.applyCamera(dt);
    const K = this.kit, cam = this.camera, U = this.post.U;
    const focus = this.override ? _w.set(...this.override.look) : _w.copy(this.cam.focus);
    // Centre shadows a little ahead of the subject.
    cam.getWorldDirection(_v); _v.y = 0; _v.normalize();
    K.follow(_v.multiplyScalar(K.shadowSpan * 0.35).add(focus));
    K.update(dt, this.time, cam, this.cam.focus);
    this.fill.intensity = this.fillOn === false ? 0 : (K.env.fill ?? 28);
    this.fill.color.set(K.env.fillCol ?? 0xfff0e0);
    _v.subVectors(cam.position, this.heroPos).setY(0).normalize();
    this.fill.position.set(this.heroPos.x + _v.x * 6 - _v.z * 6, this.heroPos.y + 9, this.heroPos.z + _v.z * 6 + _v.x * 6);
    if (K.points) for (const m of K.points) m.uniforms.uScale.value = this.ph / (2 * Math.tan((cam.fov * Math.PI) / 360));
    // Sun on screen for light shafts.
    _v.copy(G.uSkySun.value).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = cam.getWorldDirection(_w).dot(G.uSkySun.value);
    this.post.sun.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, facing > 0 ? clamp(1.6 - Math.hypot(_v.x, _v.y) * 0.8, 0, 1) * clamp(facing * 3, 0, 1) : 0);
    U.uTime.value = this.time;
    U.uFocus.value = this.focusDist;
    U.uDof.value = (this.override?.dof ?? this.baseDof * (this.dofBoost ?? 1)) * this.opts.dof;
    U.uDofMax.value = (this.ph / 1080) * (this.override?.dofMax ?? 7) * (this.dofBoost > 1 ? 1.6 : 1);
    U.uSpeed.value = this.override ? this.override.blur || 0 : this.speedK * 0.8 * this.opts.motion;
    this.hurtK = Math.max(0, this.hurtK - dt * 2.5);
    U.uHurt.value = this.hurtK * 0.6 * this.opts.flash;
    U.uFade.value = this.fade;
    this.post.render(this.scene, cam);
  }

  // World -> CSS pixels. Returns null behind the camera.
  project(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.camera);
    out.x = (_v.x * 0.5 + 0.5) * this.w; out.y = (-_v.y * 0.5 + 0.5) * this.h; out.behind = _v.z > 1; out.vis = !out.behind && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1;
    return out;
  }
}
