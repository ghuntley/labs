// Hosts one scene at a time on the shared stage and adds the camera, shake and fades.
import { Stage, V3, THREE } from './gfx/stage.js';
import { T } from './tuning.js';
import { clamp, damp, lerp, noise } from './util.js';

export class Scene {
  constructor(view, m, o = {}) { this.v = view; this.S = view.S; this.fx = view.S.fx; this.m = m; this.o = o; this.t = 0; this.focus = null; this.focusR = 100; this.dof = 0.35; }
  async load() {}
  update() {}
  draw() {}
  handle() {}
  cue() {}
  // Where a simulation mark sits in the world.
  place(k) { return k; }
  aim() { return null; }
  pickAt() { return null; }
  // Camera helpers -------------------------------------------------------
  cam(px, py, pz, lx, ly, lz, fov = 50, roll = 0) { const c = this.v.c; c.pos.set(px, py, pz); c.look.set(lx, ly, lz); c.fov = fov; c.roll = roll; }
  // Distance at which a w by h rectangle fills the free part of the screen.
  fit(w, h, fov = 45) {
    const f = this.v.free, t = Math.tan(fov * Math.PI / 360), kw = f.w / this.S.w, kh = f.h / this.S.h, asp = this.S.w / this.S.h;
    return Math.max(h / 2 / (t * kh), w / 2 / (t * asp * kw));
  }
  // Look at a ground rectangle from above and in front.
  table(cx, cz, w, d, pitch = 0.95, fov = 45, yaw = 0) {
    const D = this.fit(w, d * Math.sin(pitch) + d * 0.12, fov), o = this.v.orbit;
    yaw += o.yaw; pitch = clamp(pitch + o.pitch, 0.3, 1.5); const R = D * o.zoom;
    this.cam(cx + Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, cz + Math.cos(yaw) * Math.cos(pitch) * R, cx, 0, cz, fov);
    return R;
  }
  // Look straight at an upright rectangle in the z = 0 plane.
  front(w, h, fov = 40, lift = 0) { const D = this.fit(w, h, fov); this.cam(0, lift * D, D, 0, 0, 0, fov); return D; }
  // Point on the z = 0 plane under the pointer, in units of `s`.
  aimFront(sx, sy, s) { const r = this.S.ray(sx, sy); if (Math.abs(r.direction.z) < 1e-4) return null; const t = -r.origin.z / r.direction.z; return { x: (r.origin.x + r.direction.x * t) / s, y: (r.origin.y + r.direction.y * t) / s }; }
  aimGround(sx, sy, s, y = 0) { const p = this.S.onPlane(sx, sy, y); return p ? { x: p.x / s, y: -p.z / s } : null; }
  get tall() { return this.v.free.w < this.v.free.h; }
}

export class View {
  constructor(canvas, level) {
    this.S = new Stage(canvas, level); this.R = this.S.R; this.scene = null; this.want = null;
    this.c = { pos: V3(0, 0, 10), look: V3(), fov: 50, roll: 0 };
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.trauma = 0; this.flashV = 0; this.hurtV = 0; this.fade = 1; this.fadeTo = 0; this.blur = 0; this.warp = 0;
    this.free = { x: 0, y: 0, w: 1, h: 1 }; this.orbit = { yaw: 0, pitch: 0, zoom: 1 };
    this.peers = []; this.cine = null; this.chain = Promise.resolve(); this.gen = 0; this.mouth = 0;
  }
  get w() { return this.S.w; } get h() { return this.S.h; }
  async init() { await this.S.init(); await this.S.need(['debris']); }
  resize(w, h, dpr) { this.S.resize(w, h, dpr); this.setFree(this.inset || [0, 0, 0, 0]); }
  // Insets (left, top, right, bottom) taken by panels.
  setFree([l, t, r, b]) {
    this.inset = [l, t, r, b]; const W = this.S.w, H = this.S.h;
    const w = Math.max(W * 0.4, W - l - r), h = Math.max(H * 0.35, H - t - b);
    this.free = { x: l, y: t, w, h };
    this.S.setShift(l + w / 2 - W / 2, t + h / 2 - H / 2);
  }
  // Builds a scene; only the latest request survives.
  show(make) {
    const g = ++this.gen;
    const job = this.chain.then(async () => {
      if (g !== this.gen) return false;
      this.scene = null; this.S.clear(); this.orbit = { yaw: 0, pitch: 0, zoom: 1 }; this.trauma = this.flashV = this.hurtV = this.blur = this.warp = 0;
      this.S.cam.near = 1; this.S.cam.far = 60000; this.S.cam.up.set(0, 1, 0);
      const s = make(this);
      await s.load();
      if (g !== this.gen) return false;
      this.scene = s; this.fade = 1; this.fadeTo = 0; return true;
    });
    this.chain = job.catch(() => {});
    return job;
  }
  setQuality(l) { this.S.setQuality(l); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  flash(a) { this.flashV = Math.min(1.5, this.flashV + a); }
  hurt(a) { this.hurtV = Math.min(1, this.hurtV + a); }
  handle(e) { this.scene?.handle(e); }

  render(dt) {
    const S = this.S, s = this.scene; if (!s) return;
    s.t += dt; s.update(dt);
    if (this.cine) { const c = this.cine(this, s, dt); this.cineDof = c?.dof ? [c.pos.distanceTo(c.look), c.dof] : null; if (c) { this.c.pos.copy(c.pos); this.c.look.copy(c.look); this.c.fov = c.fov || 45; this.c.roll = c.roll || 0; } }
    const cam = S.cam, c = this.c;
    cam.position.copy(c.pos); cam.up.set(0, 1, 0); cam.lookAt(c.look);
    if (c.roll) cam.rotateZ(c.roll);
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    const k = this.trauma * this.trauma * this.opts.shake * T.shakeMaxDeg * Math.PI / 180;
    if (k > 0) { const t = S.time * 22; cam.rotateX((noise(t, 1) - 0.5) * 2 * k); cam.rotateY((noise(t, 7) - 0.5) * 2 * k); cam.rotateZ((noise(t, 13) - 0.5) * 2 * k); }
    if (Math.abs(cam.fov - c.fov) > 1e-3) cam.fov = c.fov;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.flashV = damp(this.flashV, 0, 6, dt); this.hurtV = damp(this.hurtV, 0, 3, dt);
    this.fade = this.fadeTo > this.fade ? Math.min(this.fadeTo, this.fade + dt * 3) : Math.max(this.fadeTo, this.fade - dt * 2);
    const u = this.R.post.grade.uFx.value; u.set(this.blur * this.opts.motion, this.hurtV * Math.max(0.3, this.opts.flash), this.flashV * this.opts.flash, this.fade);
    this.R.post.grade.uFx2.value.y = this.warp * this.opts.motion;
    const F = this.R.post.focus; F.d = this.cineDof ? this.cineDof[0] : s.dofAt || c.pos.distanceTo(c.look); F.k = this.cineDof ? this.cineDof[1] : s.dof;
    S.begin(dt); s.draw(dt);
    for (const q of S.fx.debris) S.ship('debris', q.x, q.y, q.z, q.s * 1.5, q.t * q.spin, q.t * q.spin * 0.7, q.ax.x * 3, { max: 128, dmg: 0.6 });
    S.end(s.focus, s.focusR);
  }
}
export { V3, THREE, lerp };
