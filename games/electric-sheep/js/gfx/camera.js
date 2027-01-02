// A camera that lives near the point a plate was rendered from. Shots are
// framed by turning, zooming and a short dolly, always kept inside the plate.
import * as THREE from './three.js';
import { T } from '../../core/tuning.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Rig {
  constructor(cam) {
    this.cam = cam; this.plate = null;
    this.cur = { x: 0, y: 0, s: 1, dolly: 0, ox: 0, oy: 0, roll: 0 };
    this.goal = { ...this.cur };
    this.look = { x: 0, y: 0 }; this.lookC = { x: 0, y: 0 };
    this.rate = 2.5; this.trauma = 0; this.shake = 1; this.sway = 1; this.t = 0; this.dist = 4;
    this.free = false;
  }
  bind(plate) { this.plate = plate; this.look.x = this.look.y = this.lookC.x = this.lookC.y = 0; }

  // Largest half-height (in plate tangent units) that fits the plate.
  maxS() { const p = this.plate; return Math.min(p.ty, p.tx / this.cam.aspect) * 0.985; }

  // Frame a world point so that `size` metres fill the frame height.
  // ax, ay place the subject in the frame (-1..1).
  frame(point, size, o = {}) {
    const p = this.plate; if (!p) return;
    const v = point.clone().sub(p.cam), d = Math.max(0.2, v.dot(p.fwd));
    let s = clamp(size / 2 / d, 0.008, this.maxS());
    // in portrait keep a sensible width
    if (this.cam.aspect < 1) s = clamp(Math.max(s, size * (o.minW ?? 0.75) / 2 / d / this.cam.aspect), 0.008, this.maxS());
    const x = v.dot(p.right) / d - (o.ax || 0) * s * this.cam.aspect, y = v.dot(p.up) / d - (o.ay || 0) * s;
    this.dist = d;
    Object.assign(this.goal, { x, y, s, dolly: o.dolly ?? 0, ox: o.ox || 0, oy: o.oy || 0, roll: o.roll || 0 });
    this.rate = o.rate ?? 2.5; this.subject = point.clone();
    if (o.cut) this.snap();
  }
  wide(o = {}) {
    const s = this.maxS() * (o.zoom ?? 0.92);
    Object.assign(this.goal, { x: (o.x || 0) * this.plate.tx, y: (o.y || 0) * this.plate.ty, s, dolly: o.dolly ?? 0, ox: 0, oy: 0, roll: 0 });
    this.rate = o.rate ?? 2; this.dist = o.dist || 6; this.subject = null;
    if (o.cut) this.snap();
  }
  limit(g) {
    const p = this.plate, s = Math.min(g.s, this.maxS());
    const mx = Math.max(0, p.tx * 0.99 - s * this.cam.aspect), my = Math.max(0, p.ty * 0.99 - s);
    return { x: clamp(g.x, -mx, mx), y: clamp(g.y, -my, my), s };
  }
  snap() { Object.assign(this.cur, this.goal, this.limit(this.goal)); this.apply(); }

  update(dt) {
    if (!this.plate || this.free) return;
    this.t += dt;
    const g = { ...this.goal, ...this.limit(this.goal) };
    for (const k in this.cur) this.cur[k] = k === 's' ? Math.exp(damp(Math.log(this.cur.s), Math.log(g.s), this.rate, dt)) : damp(this.cur[k], g[k], this.rate, dt);
    this.lookC.x = damp(this.lookC.x, this.look.x, 6, dt); this.lookC.y = damp(this.lookC.y, this.look.y, 6, dt);
    this.trauma = Math.max(0, this.trauma - dt * T.traumaDecayPerSec);
    this.apply();
  }
  apply() {
    const p = this.plate, c = this.cur, t = this.t;
    const sw = this.sway * c.s * 0.012, tr = this.trauma * this.trauma * this.shake;
    const x = c.x + this.lookC.x + (Math.sin(t * 0.37) + Math.sin(t * 0.91) * 0.4) * sw + (Math.sin(t * 47) + Math.sin(t * 31)) * tr * c.s * 0.03;
    const y = c.y + this.lookC.y + (Math.sin(t * 0.53 + 1) + Math.sin(t * 1.13) * 0.4) * sw + (Math.sin(t * 41 + 2) + Math.sin(t * 29)) * tr * c.s * 0.03;
    const L = this.limit({ x, y, s: c.s });
    const dir = p.fwd.clone().addScaledVector(p.right, L.x).addScaledVector(p.up, L.y);
    const len = dir.length(); dir.divideScalar(len);
    const focus = p.cam.clone().addScaledVector(dir, this.dist * len);
    // dolly toward the focus, trading zoom for travel so framing holds
    const move = Math.min(c.dolly, this.dist * 0.5);
    const cam = this.cam;
    cam.position.copy(p.cam).addScaledVector(dir, move).addScaledVector(p.right, c.ox).addScaledVector(p.up, c.oy);
    const remain = this.dist * len - move;
    cam.up.set(0, 1, 0); cam.lookAt(focus);
    cam.rotateZ(c.roll + Math.sin(t * 37) * tr * 0.03);
    // rotation foreshortens the tangent plane a little off axis
    const half = L.s * (this.dist * len) / remain / len;
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half * (1 + 0.0)));
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.focusDist = remain;
  }
}
