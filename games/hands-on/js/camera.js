// First-person framing for each activity, plus free look and shake.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T } from './tuning.js';
import { BODY, SEAT_R } from './layout.js';
import { clamp, damp, wobble } from './motion.js';

// look targets in seat space; `fit` is the half-width (m) that must stay in view at that distance
const SHOTS = {
  idle: { at: [0, 0.85, -0.62], fit: 0.40 },
  reach: { at: [0, 0.83, -0.6], fit: 0.38 },
  pad: { at: [0, 1.0, -0.72], fit: 0.30 },
  mug: { at: [0.04, 0.95, -0.62], fit: 0.30 },
  ball: { at: [0.05, 0.985, -0.62], fit: 0.26 },
  drawer: { at: [-0.14, 0.84, -0.55], fit: 0.30 },
  lamp: { at: [-0.14, 0.9, -0.6], fit: 0.30 },
  wave: { at: [0.04, 1.0, -0.8], fit: 0.32 },
  cheer: { at: [0.04, 0.98, -0.8], fit: 0.30 },
};

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _d = new THREE.Vector3(), _t = new THREE.Vector3();

export class HeadCam {
  constructor(camera) {
    this.cam = camera;
    this.eye = new THREE.Vector3(...BODY.eye);
    this.yaw = 0; this.pitch = -0.5; this.fov = T.fovDeg; this.back = 0; this.rise = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.dragging = false; this.idleLook = 0;
    this.trauma = 0; this.shake = 1; this.motion = 1; this.t = 0;
    this.offset = new THREE.Vector3(); this.bias = 0; // vertical framing bias for touch layouts
    this.snap = true;
  }
  drag(dx, dy) {
    this.lookYaw = clamp(this.lookYaw + dx * T.dragRadPerPx, -T.lookYawMaxRad, T.lookYawMaxRad);
    this.lookPitch = clamp(this.lookPitch + dy * T.dragRadPerPx, -T.lookPitchMaxRad, T.lookPitchMaxRad);
    this.idleLook = 0;
  }
  recenter() { this.recentering = true; }
  kick(a) { this.trauma = Math.min(1, this.trauma + a); }

  update(dt, a) {
    this.t += dt;
    const carry = a.current === 'pad' || a.current === 'mug' || a.current === 'ball';
    let key = a.current && SHOTS[a.current] ? a.current : 'idle';
    // watch the hands meet the object before looking up
    if (carry && (a.phase === 'reach' || a.phase === 'lower' || a.phase === 'drop' || !a.holding)) key = 'reach';
    const shot = SHOTS[key];
    _t.set(...shot.at);
    const m = this.motion;
    if (key === 'pad') {
      const d = a.drone.pos;
      _t.x += d.x * 0.3 * m; _t.y += clamp(d.y - 0.98, -0.1, 0.3) * 0.3 * m;
    } else if (key === 'ball') {
      _t.y += clamp(a.ball.xf.pos.y - 0.95, 0, 0.3) * 0.12 * m;
    } else if (key === 'mug') {
      _t.y += (a.sipK || 0) * 0.1 * m;
    } else if (key === 'reach') { if (a.lookW > 0) _t.lerp(a.look, 0.3 * m); }
    else if (a.lookW > 0 && key !== 'idle') _t.lerp(a.look, 0.15 * m);

    // Fit narrow screens: widen the lens, then lean back.
    const aspect = this.cam.aspect, dist = _t.distanceTo(this.eye);
    let fov = T.fovDeg, back = 0;
    const need = (2 * Math.atan(shot.fit / dist / aspect) * 180) / Math.PI;
    if (need > fov) {
      fov = Math.min(need, T.fovMaxDeg);
      const half = Math.tan((fov * Math.PI) / 360) * aspect;
      back = clamp(shot.fit / half - dist, 0, T.camBackMaxM);
    }
    // In portrait, slide the picture up so touch controls sit below the hands.
    const shiftGoal = aspect < 1 ? (key === 'pad' ? this.bias * 2.6 : this.bias) : 0;
    this.shift = this.snap ? shiftGoal : damp(this.shift || 0, shiftGoal, T.lookRate, dt);

    _d.subVectors(_t, this.eye);
    const yaw = Math.atan2(-_d.x, -_d.z), pitch = Math.atan2(_d.y, Math.hypot(_d.x, _d.z));
    const k = this.snap ? 1 : 1 - Math.exp(-T.lookRate * dt);
    this.snap = false;
    this.yaw += (yaw - this.yaw) * k; this.pitch += (pitch - this.pitch) * k;
    this.fov += (fov - this.fov) * k; this.back += (back - this.back) * k;
    this.offset.lerp(_d.copy(a.lean).multiplyScalar(0.6 * m), k);

    if (!this.dragging) {
      this.idleLook += dt;
      if (this.recentering || (this.idleLook > T.lookReturnSec && key !== 'idle')) {
        this.lookYaw = damp(this.lookYaw, 0, 5, dt); this.lookPitch = damp(this.lookPitch, 0, 5, dt);
        if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) < 0.002) { this.lookYaw = this.lookPitch = 0; this.recentering = false; }
      }
    } else this.recentering = false;

    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const s = this.trauma * this.trauma * T.shakeMaxRad * this.shake;
    const c = this.cam;
    c.position.copy(this.eye).add(this.offset);
    c.position.y += Math.sin(this.t * T.breathHz * 6.283) * T.headBobM * m + this.back * 0.45;
    c.position.z += SEAT_R + this.back;
    _e.set(clamp(this.pitch + this.lookPitch, -1.3, 0.6) + wobble(this.t * 30, 1) * s, this.yaw + this.lookYaw + wobble(this.t * 30, 2) * s, wobble(this.t * 25, 3) * s * 0.5);
    c.quaternion.setFromEuler(_e);
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    if (!this.fixedView) {
      const sh = Math.round(this.shift * 1000) / 1000;
      if (sh > 0.001) { if (sh !== this.applied || !c.view?.enabled) { c.setViewOffset(1000 * aspect, 1000, 0, sh * 1000, 1000 * aspect, 1000); this.applied = sh; } }
      else if (c.view?.enabled) c.clearViewOffset();
    }
    c.updateMatrixWorld();
  }
}
