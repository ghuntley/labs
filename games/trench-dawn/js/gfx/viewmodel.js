// What the sentry sees of himself: sleeves, muddy hands and a short magazine rifle.
import * as THREE from 'three';
import { Geo, M } from './soldier.js';
import { Sculpt, surface } from './sdf.js';
import { litMaterial } from './shade.js';
import { clamp, damp, lerp, smooth } from '../rng.js';
import { vnoise } from '../layout.js';

const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const SKIN = lin(0x8f6e5a), SLEEVE = lin(0x4a4130);

const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
// A fist closed around a bar of radius R running along z through the origin.
// `under` is the direction the palm sits in; `elbow` is where the forearm heads.
function fist(R, under, elbow, thumbDir = 1) {
  const s = new Sculpt(), o = { col: SKIN, mat: 1, k: 0.01 };
  const base = Math.atan2(under[1], under[0]);
  const at = (ang, rad, z) => [Math.cos(ang) * rad, Math.sin(ang) * rad, z];
  const wrap = thumbDir; // which way the fingers curl
  // Palm
  for (let i = 0; i < 3; i++) s.limb(at(base - wrap * 0.5, R + 0.016, -0.028 + i * 0.028), at(base + wrap * 0.5, R + 0.014, -0.03 + i * 0.028), 0.019, 0.017, { ...o, k: 0.02 });
  for (let i = 0; i < 4; i++) {
    const z = -0.032 + i * 0.0205, rr = 0.0105 - Math.abs(i - 1.2) * 0.0006, len = i === 3 || i === 0 ? 2.3 : 2.7;
    let prev = at(base + wrap * 0.5, R + 0.012, z);
    for (let k = 1; k <= 5; k++) {
      const p = at(base + wrap * (0.5 + len * k / 5), R + rr * 0.9, z + k * 0.001);
      s.limb(prev, p, rr, rr * 0.96, { ...o, k: 0.004 }); prev = p;
    }
  }
  // Thumb comes round the other way.
  let prev = at(base - wrap * 0.5, R + 0.016, 0.02);
  for (let k = 1; k <= 3; k++) { const p = at(base - wrap * (0.5 + k * 0.5), R + 0.012, 0.02 - k * 0.016); s.limb(prev, p, 0.013 - k * 0.001, 0.012 - k * 0.001, { ...o, k: 0.006 }); prev = p; }
  const heel = at(base - wrap * 0.2, R + 0.02, 0.035);
  const dl = Math.hypot(...elbow), d = elbow.map(v => v / dl);
  const wrist = add3(heel, d, 0.06);
  s.limb(heel, wrist, 0.026, 0.027, { ...o, k: 0.02 });
  s.limb(add3(wrist, d, 0.01), add3(wrist, d, 0.45), 0.036, 0.05, { col: SLEEVE, mat: 0, k: 0.008 });
  s.limb(add3(wrist, d, 0.012), add3(wrist, d, 0.06), 0.04, 0.041, { col: SLEEVE.map(v => v * 0.8), mat: 0, k: 0.004 });
  return s;
}

function openHand(side) {
  const s = new Sculpt(), o = { col: SKIN, mat: 1, k: 0.012 };
  s.ball([0, 0, 0], [0.042, 0.016, 0.048], o);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.02 * side, len = [0.07, 0.08, 0.075, 0.06][i];
    s.limb([x, 0, -0.03], [x * 1.15, -0.008, -0.03 - len * 0.55], 0.0105, 0.0095, { ...o, k: 0.006 });
    s.limb([x * 1.15, -0.008, -0.03 - len * 0.55], [x * 1.2, -0.03, -0.03 - len], 0.0095, 0.008, { ...o, k: 0.004 });
  }
  s.limb([-side * 0.035, 0, 0.01], [-side * 0.07, -0.01, -0.035], 0.013, 0.01, o);
  s.limb([0, 0, 0.03], [side * 0.01, -0.01, 0.09], 0.027, 0.028, o);
  s.limb([side * 0.01, -0.01, 0.09], [side * 0.06, -0.12, 0.6], 0.037, 0.05, { col: SLEEVE, mat: 0, k: 0.01 });
  s.limb([side * 0.012, -0.013, 0.1], [side * 0.016, -0.022, 0.14], 0.041, 0.042, { col: SLEEVE.map(v => v * 0.8), mat: 0, k: 0.004 });
  return s;
}

export class ViewModel {
  constructor(U, scene, q) {
    const mat = this.mat = litMaterial(U, { defines: { CHARACTER: 1, VIEWMODEL: 1 }, extra: new THREE.Vector4(-0.3, 0, 1, 0.25) });
    this.root = new THREE.Group(); this.root.userData.noShadow = true; this.root.userData.noRefl = true;
    scene.add(this.root);
    const wood = lin(0x5a3a24), iron = lin(0x2c2e31), brass = lin(0xb08a40);
    const g = new Geo();
    const X = Math.PI / 2;
    // Rifle axis along -z; origin near the wrist of the stock.
    g.box(0.042, 0.12, 0.3, 0, -0.06, 0.26, wood, 3, 0.1);
    g.cyl(0.02, 0.024, 0.16, 0, -0.022, 0.08, wood, 3, X + 0.15, 0, 0, 10);
    g.add(new THREE.CylinderGeometry(0.024, 0.027, 0.62, 12), M(0, -0.005, -0.33, X, 0, 0, 1, 1, 1.25), wood, 3);
    g.add(new THREE.CylinderGeometry(0.02, 0.022, 0.36, 10), M(0, 0.018, -0.42, X), wood, 3);
    g.box(0.036, 0.04, 0.17, 0, 0.012, -0.06, iron, 2);
    g.box(0.03, 0.075, 0.085, 0, -0.07, -0.1, iron, 2, 0.08);
    g.add(new THREE.TorusGeometry(0.025, 0.004, 5, 10, Math.PI), M(0, -0.045, -0.02, 0, X, Math.PI), iron, 2);
    g.box(0.04, 0.012, 0.03, 0, 0.036, -0.1, iron, 2); // charger bridge
    for (const s of [-1, 1]) g.box(0.006, 0.03, 0.05, s * 0.016, 0.045, -0.36, iron, 2);
    g.box(0.012, 0.012, 0.06, 0, 0.042, -0.36, iron, 2);
    g.cyl(0.026, 0.026, 0.025, 0, 0.005, -0.5, iron, 2, X, 0, 0, 12);
    g.cyl(0.024, 0.022, 0.07, 0, 0.005, -0.67, iron, 2, X, 0, 0, 12);
    g.cyl(0.009, 0.009, 0.05, 0, 0.012, -0.72, iron, 2, X);
    for (const s of [-1, 1]) g.box(0.005, 0.035, 0.03, s * 0.014, 0.04, -0.69, iron, 2);
    g.box(0.003, 0.022, 0.006, 0, 0.04, -0.69, iron, 2);
    // Sling
    g.rod([0.0, -0.04, -0.5], [0.03, -0.16, -0.25], 0.006, 0.006, lin(0x6b5d40), 4, 4);
    g.rod([0.03, -0.16, -0.25], [0.0, -0.11, 0.25], 0.006, 0.006, lin(0x6b5d40), 4, 4);
    this.rifle = new THREE.Group(); this.root.add(this.rifle);
    const rm = new THREE.Mesh(g.build(), mat); this.rifle.add(rm);

    const b = new Geo();
    b.cyl(0.011, 0.011, 0.13, 0, 0, -0.02, lin(0x55585c), 2, X, 0, 0, 10);
    b.cyl(0.013, 0.012, 0.03, 0, 0, 0.06, iron, 2, X);
    b.rod([0, 0, 0.03], [0.05, -0.012, 0.04], 0.006, 0.006, iron, 2);
    b.ball(0.012, 0.055, -0.016, 0.042, lin(0x44474a), 2);
    this.bolt = new THREE.Mesh(b.build(), mat); this.bolt.position.set(0.004, 0.036, -0.03); this.rifle.add(this.bolt);

    const cell = q > 1 ? 0.0065 : q ? 0.008 : 0.012;
    const mud = (c, x, y, z, p) => { if (p.mat !== 1) return c; const g = vnoise(x * 45 + z * 20, y * 45 + z * 37) * 0.7 + vnoise(x * 130, z * 130 + y * 90) * 0.3; const k = smooth(0.4, 0.8, g) * 0.55 + smooth(-0.05, -0.11, z) * 0.2; return c.map((v, i) => lerp(v, [0.09, 0.065, 0.045][i], k)); };
    const folds = (x, y, z) => Math.sin(x * 60 + y * 80 + z * 70) * 0.0015;
    this.rHome = new THREE.Vector3(0, -0.028, 0.075);
    this.handR = new THREE.Mesh(surface(fist(0.021, [0.8, -0.6], [0.35, -0.45, 0.8], -1), cell, { paint: mud, noise: folds }), mat);
    this.handR.position.copy(this.rHome);
    this.handL = new THREE.Mesh(surface(fist(0.027, [-0.45, -0.9], [-0.5, -0.85, 0.45], 1), cell, { paint: mud, noise: folds }), mat);
    this.handL.position.set(0, -0.008, -0.33);
    this.rifle.add(this.handL, this.handR);

    // Charger of five rounds
    const c = new Geo();
    for (let i = 0; i < 5; i++) { c.cyl(0.0058, 0.0058, 0.05, 0, i * 0.0115, 0, brass, 2, X); c.cyl(0.005, 0.001, 0.025, 0, i * 0.0115, -0.037, lin(0x9a6a48), 2, X); }
    c.box(0.014, 0.06, 0.006, 0, 0.023, 0.027, iron, 2);
    this.clip = new THREE.Mesh(c.build(), mat); this.rifle.add(this.clip); this.clip.visible = false;

    // Bare hands for work and crawling.
    this.free = [-1, 1].map(s => { const m = new THREE.Mesh(surface(openHand(s), cell, { paint: mud }), mat); m.visible = false; this.root.add(m); return m; });
    // Fists closed over the pump handle. The handle runs along x here and
    // the forearms trail back toward +z.
    this.grip = [-1, 1].map(s => {
      const geo = surface(fist(0.026, [0.3, 1], [1, 0.1, -s * 0.3], -1), cell, { paint: mud, noise: folds });
      geo.rotateY(-Math.PI / 2);
      const m = new THREE.Mesh(geo, mat); m.visible = false; this.root.add(m); return m;
    });
    this.inv = new THREE.Matrix4(); this.basis = new THREE.Matrix4(); this.basis2 = new THREE.Matrix4();
    // Dressing pad
    const d = new Geo(); d.ball(0.06, 0, 0, 0, lin(0x9a907c), 0, 1.25, 0.25, 1.1);
    this.pad = new THREE.Mesh(d.build(), mat); this.pad.visible = false; this.root.add(this.pad);

    this.root.traverse(o => { o.frustumCulled = false; o.renderOrder = 5; });
    this.st = { raise: 0, kick: 0, bolt: -1, low: 1, sway: 0, jab: 0, free: 0, t: 0, mode: '' };
  }

  kick() { this.st.kick = 1; this.st.bolt = 0; }
  work() { this.st.bolt = 0.25; }

  // mode: 'rifle' | 'none' | 'work' | 'press' | 'crawl' | 'drag' | 'fight' | 'reach'
  update(dt, cam, o) {
    const s = this.st; s.t += dt;
    this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const showRifle = o.mode === 'rifle' || o.mode === 'fight';
    s.raise = damp(s.raise, showRifle ? 1 : 0, showRifle ? 9 : 12, dt);
    s.low = damp(s.low, o.mode === 'rifle' ? 1 - o.ready : 0.3, 10, dt);
    s.kick = damp(s.kick, 0, 14, dt);
    s.jab = damp(s.jab, 0, 9, dt);
    this.rifle.visible = s.raise > 0.02;

    const tr = o.fear, t = s.t;
    const tremble = (Math.sin(t * 31) * 0.5 + Math.sin(t * 47.3) * 0.5) * 0.0025 * tr;
    const br = Math.sin(t * (1.6 + tr * 2)) * (0.003 + tr * 0.004);

    // Bolt cycle after each shot: lift, draw, push, drop.
    let lift = 0, pull = 0, reach = 0;
    if (s.bolt >= 0) {
      s.bolt += dt / (o.boltSec ?? 1);
      const b = s.bolt;
      reach = smooth(0.15, 0.3, b) * (1 - smooth(0.8, 0.95, b));
      lift = smooth(0.3, 0.4, b) * (1 - smooth(0.7, 0.8, b));
      pull = smooth(0.4, 0.52, b) * (1 - smooth(0.56, 0.68, b));
      if (b > 0.5 && !s.ejected) { s.ejected = true; o.onEject?.(); }
      if (b >= 1) { s.bolt = -1; s.ejected = false; }
    }
    let clipOn = false, push = 0;
    if (o.reload > 0) {
      const k = o.reload; // 0..1
      const open = smooth(0, 0.15, k) * (1 - smooth(0.85, 1, k));
      lift = pull = open; reach = Math.max(open, 0);
      clipOn = k > 0.25 && k < 0.8; push = smooth(0.4, 0.7, k);
      this.clip.position.set(0, 0.06 - push * 0.05 + (1 - smooth(0.25, 0.4, k)) * 0.1, -0.1);
    }
    this.clip.visible = clipOn;
    this.bolt.position.z = -0.03 + pull * 0.09; this.bolt.rotation.z = lift * 1.2;
    const tilt = Math.max(reach * 0.6, o.reload > 0 ? 1 : 0);
    s.tilt = damp(s.tilt ?? 0, tilt, 10, dt);

    const narrow = clamp(cam.aspect / 1.6, 0.55, 1);
    const R = this.rifle;
    const fight = o.mode === 'fight' ? 1 : 0; s.fight = damp(s.fight ?? 0, fight, 10, dt);
    R.position.set(
      lerp(0.15, 0.17, s.low) * narrow + tremble + (o.lagX ?? 0) - s.fight * 0.02,
      lerp(-0.165, -0.3, s.low) - (1 - s.raise) * 0.4 + br + s.kick * 0.012 - s.tilt * 0.03 + tremble,
      lerp(-0.36, -0.3, s.low) + s.kick * 0.07 - s.jab * 0.25 + s.fight * 0.05);
    R.rotation.set(lerp(0.02, -0.25, s.low) + s.kick * 0.09 + s.tilt * 0.12 + (o.lagY ?? 0) + s.fight * 0.25 - s.jab * 0.2,
      lerp(0.07, 0.45, s.low) + s.fight * 0.3 + 0.02, s.tilt * 0.35 + Math.sin(t * 0.9) * 0.01, 'YXZ');
    // Right hand leaves the wrist for the bolt.
    const hb = clipOn ? [0.0, 0.13 - push * 0.05, -0.09] : [0.06 - lift * 0.025, 0.02 + lift * 0.045, 0.015 + pull * 0.09];
    const h0 = this.rHome;
    this.handR.position.set(lerp(h0.x, hb[0], reach), lerp(h0.y, hb[1], reach), lerp(h0.z, hb[2], reach));

    // Free hands
    const fm = ['work', 'press', 'crawl', 'drag', 'pump'].includes(o.mode) ? o.mode : '';
    if (fm) { s.mode = fm; s.hold = o.hold ?? null; }
    s.free = damp(s.free, fm ? 1 : 0, 10, dt);
    const vis = s.free > 0.02;
    this.pad.visible = vis && !!o.pad;
    for (const h of this.grip) h.visible = false;
    if (vis && s.hold) { this.holdOn(s.hold, cam, t); return; }
    this.free.forEach((h, i) => {
      h.visible = vis; if (!vis) return;
      const sd = i ? 1 : -1, ph = o.phase ?? t * 3;
      let x = sd * 0.13 * narrow, y = -0.2, z = -0.42, rx = -0.3, rz = 0, ry = -sd * 0.2;
      switch (s.mode) {
        case 'press': x = sd * 0.045; y = -0.19 + Math.sin(t * 5) * 0.006 - i * 0.015; z = -0.48; rx = 0.1; ry = sd * 0.25; break;
        case 'work': x = sd * 0.12 * narrow + Math.sin(t * 7 + i * 2) * 0.02; y = -0.2 + Math.sin(t * 9 + i * 3) * 0.02; z = -0.46 + Math.cos(t * 7 + i) * 0.03; rx = 0.1; ry = sd * 0.2; break;
        case 'crawl': { const c = Math.sin(ph + i * Math.PI); x = sd * 0.2 * narrow; y = -0.24 + Math.max(0, Math.cos(ph + i * Math.PI)) * 0.04; z = -0.42 - c * 0.1; rx = -0.15; ry = sd * 0.3; break; }
        case 'drag': x = sd * 0.11; y = -0.25; z = -0.48 + Math.sin(ph) * 0.04; rx = 0.0; ry = sd * 0.2; break;
      }
      h.position.set(x + tremble, y - (1 - s.free) * 0.3 + br, z);
      h.rotation.set(rx, ry, rz, 'YXZ');
    });
    if (this.pad.visible) { this.pad.position.set(0, -0.22 - (1 - s.free) * 0.3, -0.52); this.pad.rotation.set(0.1, 0.3, 0); }
  }
  // Put the hands on something in the world. hold: { at, n, fists, gap }.
  // `at` is the point held, `n` the way the backs of the hands face, `axis` the bar.
  holdOn(hold, cam, t) {
    const s = this.st, V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.inv.copy(cam.matrixWorld).invert();
    const at = hold.at.clone().applyMatrix4(this.inv);
    // Hands arrive from below the frame.
    const k = smooth(0, 1, s.free);
    at.lerp(V(0, -0.6, -0.35), 1 - k);
    const n = hold.n.clone().transformDirection(this.inv);
    const back = at.clone().negate(); // toward the eye
    let ax = hold.axis ? hold.axis.clone().transformDirection(this.inv) : V().crossVectors(n, back);
    if (ax.x < 0) ax.negate();
    ax.normalize();
    const zAx = V().crossVectors(ax, n).normalize();
    if (zAx.dot(back) < 0) { ax.negate(); zAx.negate(); }
    const yAx = V().crossVectors(zAx, ax).normalize();
    this.basis.makeBasis(ax, yAx, zAx);
    const set = hold.fists ? this.grip : this.free;
    for (const h of hold.fists ? this.free : this.grip) h.visible = false;
    set.forEach((h, i) => {
      const sd = i ? 1 : -1;
      h.visible = true;
      h.position.copy(at).addScaledVector(ax, sd * (hold.gap ?? 0.05));
      if (hold.fists) { h.quaternion.setFromRotationMatrix(this.basis); return; }
      if (s.mode === 'press') h.position.addScaledVector(yAx, 0.035 + i * 0.03 + Math.sin(t * 4) * 0.005).addScaledVector(zAx, 0.03);
      else h.position.addScaledVector(yAx, 0.04 + Math.max(0, Math.sin(t * 8 + i * 3)) * 0.05).addScaledVector(zAx, Math.cos(t * 6 + i * 2) * 0.04).addScaledVector(ax, Math.sin(t * 5 + i) * 0.02);
      // Each forearm runs back toward its own shoulder.
      const arm = V(sd * (s.mode === 'press' ? 0.42 : 0.24), -0.42, 0.05).sub(h.position).normalize();
      arm.addScaledVector(yAx, -0.17); // the sleeve is modelled dipping below the palm
      arm.normalize();
      const hx = V().crossVectors(yAx, arm).normalize(), hy = V().crossVectors(arm, hx).normalize();
      h.quaternion.setFromRotationMatrix(this.basis2.makeBasis(hx, hy, arm));
    });
    if (this.pad.visible) { this.pad.quaternion.setFromRotationMatrix(this.basis); this.pad.position.copy(at).addScaledVector(yAx, 0.01); }
  }
  muzzle(out) { this.root.updateMatrixWorld(true); return out.set(0, 0.012, -0.78).applyMatrix4(this.rifle.matrixWorld); }
}
