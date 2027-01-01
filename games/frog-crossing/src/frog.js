// The frog: a jointed toy with springs for squash, blinking eyes that
// follow things, and a scarf that trails behind. Model space faces +Z.
import * as THREE from 'three';
import { Kit, G, toyMaterial, blend } from './kit.js';
import { SKINS } from './skins.js';
import { T } from './tuning.js';

const geos = new Map();
function cached(key, make) {
  let g = geos.get(key);
  if (!g) { const k = new Kit(); k.hull = []; make(k); g = k.build(); geos.set(key, g); }
  return g;
}

function skinPaint(s, bellyBias = 0) {
  const body = new THREE.Color(s.body), dark = new THREE.Color(s.dark), belly = new THREE.Color(s.belly);
  const light = body.clone().lerp(new THREE.Color(0xffffc0), 0.18);
  return (x, y, z, out) => {
    const under = THREE.MathUtils.smoothstep(-y + z * 0.35 + bellyBias, 0.12, 0.3);
    out.copy(body).lerp(light, THREE.MathUtils.smoothstep(y, 0.2, 1) * 0.6);
    out.lerp(dark, THREE.MathUtils.smoothstep(-z, 0.3, 1) * 0.35 * (1 - Math.max(0, y)));
    return out.lerp(belly, under);
  };
}

function hat(k, s) {
  const top = 0.63;
  switch (s.hat) {
    case 'cap':
      k.add(G.hemi(14, 6), 0x2f6bff, 0, top - 0.06, -0.08, 0.2, 0.17, 0.21);
      k.ball(0xffffff, 0, top - 0.05, -0.3, 0.15, 0.025, 0.13);
      k.ball(0xffffff, 0, top + 0.11, -0.08, 0.035);
      break;
    case 'bow':
      for (const i of [-1, 1]) k.cone(0xfff04a, i * 0.1, top + 0.06, -0.05, 0.1, 0.18, 8, 0, 0, i * Math.PI / 2);
      k.ball(0xffb000, 0, top + 0.06, -0.05, 0.055);
      break;
    case 'tophat':
      k.cyl(0x2a2238, 0, top + 0.0, -0.08, 0.24, 0.03, 1, 16);
      k.cyl(0x2a2238, 0, top + 0.15, -0.08, 0.15, 0.3, 1.1, 16);
      k.cyl(0xffc928, 0, top + 0.06, -0.08, 0.158, 0.06, 1, 16);
      break;
    case 'propeller':
      k.add(G.hemi(12, 6), (x, y, z, o) => o.set(x > 0 ? (z > 0 ? 0xff4b3e : 0x2f6bff) : (z > 0 ? 0x2fbf5a : 0xff4bd0)), 0, top - 0.05, -0.08, 0.19, 0.16, 0.19);
      k.cyl(0x444444, 0, top + 0.15, -0.08, 0.015, 0.1);
      break;
    case 'mohawk':
      for (let i = 0; i < 5; i++) k.cone(i % 2 ? 0xff3d9a : 0xffe23d, 0, top + 0.08 - i * 0.035, 0.12 - i * 0.11, 0.07, 0.26 - Math.abs(i - 1.5) * 0.03, 6, -0.3 - i * 0.2);
      break;
    case 'viking':
      k.add(G.hemi(14, 6), 0xaab4c0, 0, top - 0.06, -0.08, 0.21, 0.2, 0.21);
      k.add(G.torus(0.15, 6, 18), 0xc98a2a, 0, top - 0.05, -0.08, 0.21, 0.21, 0.21, Math.PI / 2);
      for (const i of [-1, 1]) k.cone(0xfff4dc, i * 0.25, top + 0.1, -0.08, 0.06, 0.24, 8, 0, 0, -i * 0.8);
      break;
    case 'flower':
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.ball(0xffffff, Math.cos(a) * 0.1, top + 0.04, -0.06 + Math.sin(a) * 0.1, 0.07, 0.03, 0.07); }
      k.ball(0xffb000, 0, top + 0.06, -0.06, 0.065, 0.045, 0.065);
      break;
    case 'crown':
      k.fx(0.15);
      k.cyl(0xffc928, 0, top + 0.04, -0.08, 0.16, 0.12, 1.15, 12);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cone(0xffd84a, Math.cos(a) * 0.16, top + 0.16, -0.08 + Math.sin(a) * 0.16, 0.045, 0.13, 6); }
      k.ball(0xff2a55, 0, top + 0.05, 0.1, 0.04);
      k.fx(0);
      break;
  }
}

function parts(si) {
  const s = SKINS[si] ?? SKINS[0];
  const spot = s.spots ?? s.dark;
  const limbC = [s.dark, s.body];
  return {
    body: cached(`body${si}`, k => {
      // Squat pear of a body with a wide, flat head.
      k.ball(skinPaint(s, -0.05), 0, 0.27, -0.08, 0.35, 0.26, 0.36, -0.25, 0, 0, 2);
      k.ball(skinPaint(s, 0.12), 0, 0.4, 0.13, 0.4, 0.21, 0.31, 0.08, 0, 0, 2);
      // Wide grin that wraps right round the snout.
      k.fine();
      k.add(G.custom('grin', () => {
        const pts = [];
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16 - 0.5) * 2.3, u = Math.abs(i / 8 - 1);
          const lift = u * u * u * 0.09 - 0.03;
          const ring = Math.sqrt(1 - (lift / 0.21) ** 2) * (1.0 - u * u * 0.03);
          pts.push(new THREE.Vector3(Math.sin(a) * 0.4 * ring, 0.4 + lift - Math.cos(a) * 0.02, 0.13 + Math.cos(a) * 0.31 * ring));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.017, 5);
      }), 0x4a0f1e);
      for (const i of [-1, 1]) {
        k.ball(s.cheek, i * 0.262, 0.468, 0.318, 0.07, 0.022, 0.045, 0.75, i * 0.72, 0);
        k.ball(0x1a2a1a, i * 0.065, 0.548, 0.352, 0.016, 0.01, 0.014, 0.6, 0, 0, 0);
        k.fine(false).ball(s.body, i * 0.2, 0.55, 0.1, 0.165, 0.16, 0.165).fine(); // eye mound
      }
      // Back spots, placed by hand so they stay crisp.
      // Decals sitting on the body ellipsoid.
      const onBody = (c, ax, ay, r, lift = 0) => {
        const d = new THREE.Vector3(Math.sin(ax) * Math.cos(ay), Math.sin(ay), -Math.cos(ax) * Math.cos(ay));
        const pos = new THREE.Vector3(d.x * 0.35, d.y * 0.26, d.z * 0.36);
        const n = new THREE.Vector3(d.x / 0.35, d.y / 0.26, d.z / 0.36).normalize();
        const tilt = new THREE.Euler(-0.25, 0, 0);
        pos.applyEuler(tilt).add(new THREE.Vector3(0, 0.27, -0.08));
        n.applyEuler(tilt);
        pos.addScaledVector(n, lift);
        const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(1, 1, 1));
        k.stack.push(m.premultiply(k.m));
        k.ball(c, 0, 0, 0, r, 0.03, r, 0, 0, 0, r > 0.08 ? 1 : 0);
        k.stack.pop();
      };
      const spots = s.spots ? [[0.9, 0.5, 0.075], [-0.85, 0.55, 0.07], [0.5, 0.05, 0.06], [-0.55, 0.1, 0.065], [1.4, 0.2, 0.05], [-1.4, 0.25, 0.05]]
        : [[0.85, 0.45, 0.06], [-0.8, 0.5, 0.055], [0.45, 0.0, 0.04], [-0.5, 0.05, 0.045]];
      for (const [ax, ay, r] of spots) onBody(spot, ax, ay, r);
      onBody(spot, 0, 0.55, 0.07);
      onBody(spot, 0.1, 0.12, 0.045);
      k.fine(false);
      // A snug racing scarf in the crease behind the head.
      k.add(G.custom('kerchief', () => {
        const pts = [];
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2, c = Math.cos(a);
          // c = 1 at the throat, -1 at the nape.
          pts.push(new THREE.Vector3(Math.sin(a) * 0.325, 0.335 - c * 0.175, 0.035 + c * 0.2));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 36, 0.048, 6, true);
      }), s.scarf);
      k.ball(s.scarf, 0, 0.515, -0.165, 0.085, 0.07, 0.075);
      hat(k, s);
    }),
    leg: cached(`leg${si}`, k => {
      k.ball(limbC, 0, 0, 0, 0.14, 0.14, 0.21);
      k.fine().ball(spot, 0, 0.125, -0.02, 0.06, 0.025, 0.07, 0, 0, 0, 0);
    }),
    foot: cached(`foot${si}`, k => {
      const web = s.feet ?? blend(s.body, s.dark, 0.35);
      k.ball(blend(s.body, s.dark, 0.4), 0, 0.02, -0.02, 0.075, 0.06, 0.17);
      k.add(G.custom('web', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, -1.1, 2.2)), web, 0, 0, 0.08, 0.2, 0.03, 0.2);
      for (const a of [-0.75, 0, 0.75]) {
        k.limb(web, 0, 0.005, 0.08, Math.sin(a) * 0.2, 0.005, 0.08 + Math.cos(a) * 0.2, 0.035, 0.03, 5);
        k.ball(web, Math.sin(a) * 0.21, 0.01, 0.08 + Math.cos(a) * 0.21, 0.05, 0.035, 0.05, 0, 0, 0, 0);
      }
    }),
    arm: cached(`arm${si}`, k => {
      const web = s.feet ?? blend(s.body, s.belly, 0.25);
      k.limb(s.body, 0, 0, 0, 0, -0.17, 0.05, 0.07, 0.055);
      k.ball(s.body, 0, 0, 0, 0.075, 0.075, 0.075, 0, 0, 0, 0);
      for (const a of [-0.7, 0, 0.7]) k.ball(web, Math.sin(a) * 0.07, -0.19, 0.08 + Math.cos(a) * 0.05, 0.042, 0.03, 0.05, 0, 0, 0, 0);
    }),
    throat: cached(`thr${si}`, k => k.ball(blend(s.belly, s.cheek, 0.25), 0, 0, 0, 1, 1, 1)),
    prop: s.hat === 'propeller' ? cached('prop', k => { k.box(0xffe23d, 0, 0, 0, 0.42, 0.015, 0.07); k.ball(0xff4b3e, 0, 0.01, 0, 0.03); }) : null,
  };
}

const eyeGeo = si => cached('eye' + si, k => {
  const s = SKINS[si] ?? SKINS[0];
  k.ball(0xffffff, 0, 0, 0, 1, 1, 1, 0, 0, 0, 2);
  // Hood over the back of the eyeball.
  k.add(G.custom('hood', () => new THREE.SphereGeometry(1.07, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)), s.body, 0, 0, 0, 1, 1, 1, -1.75, 0, 0);
});
const pupilGeo = iris => cached('pupil' + iris, k => {
  k.ball(iris, 0, 0, -0.05, 0.74, 0.8, 0.36, 0, 0, 0, 2);
  k.ball(0x120c18, 0, 0, 0.08, 0.56, 0.62, 0.34, 0, 0, 0, 2);
  k.fx(1).ball(0xffffff, 0.2, 0.26, 0.36, 0.2, 0.2, 0.12, 0, 0, 0, 0).ball(0xffffff, -0.2, -0.22, 0.38, 0.09, 0.09, 0.06, 0, 0, 0, 0).fx(0);
});
const mouthGeo = () => cached('mouth', k => { k.ball(0x7a1030, 0, 0, 0, 1, 1, 1); k.ball(0xff6f8f, 0, -0.4, 0.3, 0.6, 0.4, 0.7); });
const xGeo = () => cached('xeye', k => { for (const a of [-0.8, 0.8]) k.box(0x15101c, 0, 0, 0, 1.5, 0.32, 0.3, 0, 0, a); });

// Inverted hull: a soft dark contour that lifts frogs off busy ground.
let hullMat;
function outlineMaterial() {
  return (hullMat ??= new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uW: { value: 0.018 } },
    vertexShader: 'uniform float uW; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uW, 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.09, 0.07, 0.13, 1.0); }',
  }));
}

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const dampAngle = (a, b, k, dt) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
};
export const dampF = damp;

const SCARF_N = 6;

export class FrogRig {
  constructor(skin = 0, scene) {
    this.root = new THREE.Group();
    this.spin = new THREE.Group(); // yaw + flips about the centre
    this.body = new THREE.Group(); // squash from the feet
    this.root.add(this.spin);
    this.spin.add(this.body);
    this.scene = scene;
    this.mat = toyMaterial({
      rim: 1.5, key: 'frogfx',
      extra: {
        uniforms: (this.u = { uFlash: { value: new THREE.Vector4(1, 1, 1, 0) } }),
        patch: sh => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uFlash;')
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);\n#include <opaque_fragment>');
        },
      },
    });
    this.sq = 0; this.sqV = 0;
    this.yaw = Math.PI; this.yawT = Math.PI;
    this.legExt = 0; this.pitch = 0; this.roll = 0;
    this.blink = 2; this.blinkT = 0;
    this.look = new THREE.Vector2(); this.lookT = new THREE.Vector2();
    this.mouth = 0; this.wide = 0; this.croak = 0;
    this.twirl = 0;
    this.time = Math.random() * 10;
    this.dead = null; this.deadT = 0;
    this.cheer = 0; this.wobble = 0;
    this.scarf = [0, 1].map(() => Array.from({ length: SCARF_N }, () => new THREE.Vector3()));
    this.setSkin(skin);
    scene.add(this.root);
  }

  mesh(g, parent, x = 0, y = 0, z = 0, hull = false) {
    const m = new THREE.Mesh(g, this.mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    if (hull && FrogRig.outlines) m.add(new THREE.Mesh(g.userData.hull, outlineMaterial()));
    return m;
  }

  setSkin(si) {
    this.skin = si;
    this.body.clear();
    const p = parts(si), s = SKINS[si] ?? SKINS[0];
    this.torso = this.mesh(p.body, this.body, 0, 0, 0, true);
    this.throat = this.mesh(p.throat, this.body, 0, 0.25, 0.3);
    this.mouthM = this.mesh(mouthGeo(), this.body, 0, 0.35, 0.39);
    this.eyes = []; this.pupils = []; this.xs = [];
    for (const i of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(i * 0.205, 0.6, 0.15);
      this.body.add(e);
      const ball = this.mesh(eyeGeo(si), e);
      ball.rotation.y = i * 0.25;
      ball.scale.setScalar(0.14);
      const gaze = new THREE.Group();
      e.add(gaze);
      const pu = this.mesh(pupilGeo(s.eyes ?? 0xffb21f), gaze, 0, 0, 0.112);
      pu.scale.setScalar(0.125);
      pu.castShadow = false;
      const x = this.mesh(xGeo(), e, 0, 0.03, 0.14);
      x.scale.setScalar(0.09); x.visible = false;
      this.eyes.push(e); this.pupils.push(gaze); this.xs.push(x);
    }
    this.legs = []; this.arms = [];
    for (const i of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(i * 0.27, 0.19, -0.16);
      this.body.add(hip);
      const thigh = this.mesh(p.leg, hip, i * 0.04, 0, 0.04, true);
      const foot = this.mesh(p.foot, hip, i * 0.06, -0.16, 0.02);
      this.legs.push({ hip, thigh, foot, i });
      const arm = new THREE.Group();
      arm.position.set(i * 0.21, 0.21, 0.17);
      this.body.add(arm);
      this.mesh(p.arm, arm);
      this.arms.push({ arm, i });
    }
    this.prop = p.prop ? this.mesh(p.prop, this.body, 0, 0.84, -0.08) : null;
    // Scarf ribbon lives in world space.
    if (this.ribbon) { this.scene.remove(this.ribbon); this.ribbon.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    // Two tails, each a pair of crossed strips so it has body from any side.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SCARF_N * 24), 3));
    const idx = [];
    for (let t = 0; t < 4; t++) for (let i = 0; i < SCARF_N - 1; i++) { const a = (t * SCARF_N + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.ribbonMat ??= new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.ribbonMat.color.set(s.scarf);
    this.ribbonMat.emissive.set(s.scarf).multiplyScalar(0.25);
    this.ribbon = new THREE.Mesh(g, this.ribbonMat);
    this.ribbon.frustumCulled = false;
    this.ribbon.castShadow = true;
    this.scene.add(this.ribbon);
    this.scarfInit = false;
  }

  kick(v) { if (T.feel.squash) this.sqV += v; }
  setVisible(v) { this.root.visible = v; this.ribbon.visible = v && T.feel.scarf; }
  dispose() {
    this.scene.remove(this.root, this.ribbon);
    this.ribbon.geometry.dispose();
    this.mat.dispose(); this.ribbonMat.dispose();
  }
  resetScarf() { this.scarfInit = false; }

  // pose: { x,y,z, yaw, air (0..1 or -1), ext, charge, look:[x,y], mouth, panic, flash }
  update(dt, p) {
    this.time += dt;
    const t = this.time;
    this.root.position.set(p.x, p.y, p.z);
    const scale = p.scale ?? 1;
    this.root.scale.setScalar(scale);

    // Spring for squash (+) and stretch (-).
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    const target = (p.charge ?? 0) * 0.32 + (p.squash ?? 0);
    for (let i = 0; i < steps; i++) {
      this.sqV += ((target - this.sq) * T.springStiffness - this.sqV * T.springDamping) * h;
      this.sq += this.sqV * h;
    }
    this.sq = Math.max(-0.45, Math.min(0.6, this.sq));
    const breathe = Math.sin(t * 3.2) * 0.018;
    let sy = 1 - this.sq + breathe, sxz = 1 + this.sq * 0.6 - breathe * 0.5;

    this.yawT = p.yaw;
    this.yaw = p.snap ? p.yaw : dampAngle(this.yaw, this.yawT, 22, dt);
    this.legExt = damp(this.legExt, p.ext ?? 0, p.ext > this.legExt ? 30 : 16, dt);
    this.pitch = damp(this.pitch, p.pitch ?? 0, 18, dt);
    this.roll = damp(this.roll, p.roll ?? 0, 12, dt);
    this.wide = damp(this.wide, p.wide ?? 0, 14, dt);
    this.mouth = damp(this.mouth, p.mouth ?? 0, 30, dt);
    this.wobble = Math.max(0, this.wobble - dt * 1.8);
    this.twirl = damp(this.twirl, 0, 9, dt);

    const flipA = p.flip ?? 0;
    let flat = 1, shiver = 0;
    if (p.charge > 0.6) shiver = Math.sin(t * 70) * 0.012 * p.charge;
    const wob = Math.sin(t * 38) * this.wobble * 0.35;

    if (this.dead) {
      this.deadT += dt;
      if (this.dead === 'car') { flat = damp(1, 0.16, 30, this.deadT); }
    }
    if (this.dead === 'car') { sy = flat; sxz = 1 + (1 - flat) * 0.75; }

    this.body.scale.set(sxz * (1 + wob * 0.3), sy, sxz * (1 - wob * 0.2) * (1 + this.legExt * 0.12));
    this.body.position.set(shiver, -0.3 + (p.bob ?? 0), 0);
    this.spin.position.y = 0.3;
    this.spin.rotation.set(this.pitch + flipA, this.yaw + this.twirl + (p.turn ?? 0), this.roll + wob + (p.tilt ?? 0), 'YXZ');

    // Legs trail in the air and fold on the ground.
    const e = this.legExt;
    for (const L of this.legs) {
      const scr = p.panic ? Math.sin(t * 30 + L.i * 2) * 0.5 : 0;
      L.hip.rotation.set(e * 0.25 + scr * 0.3, L.i * (0.25 - e * 0.15), 0);
      L.thigh.position.set(L.i * (0.05 - e * 0.03), -e * 0.03, 0.05 - e * 0.17);
      L.thigh.scale.set(1 - e * 0.2, 1 - e * 0.2, 1 + e * 0.45);
      L.thigh.rotation.x = -0.2 + e * 0.2;
      L.foot.position.set(L.i * (0.1 - e * 0.06), -0.16 + e * 0.1, 0.06 - e * 0.52);
      L.foot.rotation.set(e * (Math.PI - 0.25) + scr, L.i * 0.35 * (1 - e), 0);
    }
    this.cheer = Math.max(0, this.cheer - dt);
    for (const A of this.arms) {
      let rx = -e * 1.5 + (p.charge ?? 0) * -0.5, rz = A.i * (0.2 + e * 0.45);
      if (p.panic) { rx = -2.6 + Math.sin(t * 28 + A.i) * 0.7; rz = A.i * 0.7; }
      if (this.cheer > 0 || p.cheer) { rx = -2.8 + Math.sin(t * 16 + A.i * 1.5) * 0.35; rz = A.i * 0.6; }
      A.arm.rotation.set(rx, 0, rz, 'ZXY');
      A.arm.position.z = 0.17 + e * 0.08;
    }

    // Face.
    this.blink -= dt;
    if (this.blink < 0) { this.blinkT = 0.13; this.blink = 1.8 + Math.random() * 3.2; }
    this.blinkT -= dt;
    const lid = this.blinkT > 0 && !this.dead ? 0.12 : 1;
    const squint = 1 - (p.charge ?? 0) * 0.35;
    if (p.look) this.lookT.set(p.look[0], p.look[1]); else this.lookT.set(Math.sin(t * 0.7) * 0.3, Math.sin(t * 0.43) * 0.15);
    this.look.x = damp(this.look.x, this.lookT.x, 14, dt);
    this.look.y = damp(this.look.y, this.lookT.y, 14, dt);
    const es = 1 + this.wide * 0.4;
    this.eyes.forEach((E, i) => {
      E.scale.set(es, es * lid * squint, es);
      const gz = this.pupils[i];
      gz.rotation.set(-this.look.y - (p.lookUp ?? 0.3), this.look.x * 0.8 + (i ? 0.22 : -0.22), 0, 'YXZ');
      gz.visible = !this.dead;
      gz.children[0].scale.setScalar(0.125 * (1 - this.wide * 0.35));
      this.xs[i].visible = !!this.dead;
    });
    const puff = (p.puff ?? 0) + Math.max(0, Math.sin(t * 3.2)) * 0.15 + (this.croak > 0 ? Math.sin(this.croak * Math.PI) : 0);
    if (this.croak > 0) this.croak = Math.max(0, this.croak - dt * 2.5);
    const th = 0.06 + Math.min(1, puff) * 0.075;
    this.throat.visible = puff > 0.25;
    this.throat.scale.set(th * 1.35, th * 0.9, th);
    this.throat.position.set(0, 0.25, 0.27 + Math.min(1, puff) * 0.07);
    const mo = Math.max(this.mouth, p.panic ? 0.8 : 0, this.wide * 0.7);
    this.mouthM.visible = mo > 0.05;
    this.mouthM.scale.set(0.2 * (0.6 + mo * 0.4), 0.1 * mo, 0.08);

    if (this.prop) this.prop.rotation.y += dt * (8 + e * 30);

    const f = this.u.uFlash.value;
    if (p.flash) f.set(p.flash[0], p.flash[1], p.flash[2], p.flash[3]); else f.w = 0;

    this.updateScarf(dt, p, scale);
  }

  updateScarf(dt, p, scale) {
    if (!this.ribbon.visible) return;
    const a = (this._a ??= new THREE.Vector3()), back = (this._b ??= new THREE.Vector3()), tmp = (this._t ??= new THREE.Vector3());
    this.root.updateMatrixWorld(true);
    a.set(0, 0.54, -0.2);
    this.body.localToWorld(a);
    const yaw = this.yaw + this.twirl + (p.turn ?? 0);
    back.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    const reset = !this.scarfInit || this.scarf[0][0].distanceToSquared(a) > 9;
    this.scarfInit = true;
    const k = 1 - Math.exp(-14 * dt);
    const arr = this.ribbon.geometry.attributes.position.array;
    this.scarf.forEach((pts, n) => {
      const side = n ? 1 : -1, seg = (n ? 0.075 : 0.095) * scale;
      if (reset) pts.forEach((q, i) => q.copy(a).addScaledVector(back, i * seg));
      pts[0].copy(a);
      for (let i = 1; i < SCARF_N; i++) {
        const q = pts[i], prev = pts[i - 1];
        const air = this.legExt;
        const fl = Math.sin(this.time * (6 + air * 10) - i * 1.1 + n * 2) * (0.008 + air * 0.03) * scale;
        tmp.copy(prev).addScaledVector(back, seg * (0.75 + air * 0.25));
        const lat = side * seg * (0.42 - i * 0.05) + fl;
        tmp.x += sx * lat; tmp.z += sz * lat;
        // Drapes down the back at rest, streams out behind in the air.
        tmp.y += seg * ((i === 1 ? 0.05 : -0.62) * (1 - air) + Math.sin(this.time * 16 - i * 1.3) * 0.25 * air);
        q.lerp(tmp, i === 1 ? 1 : k);
        tmp.subVectors(q, prev);
        q.copy(prev).addScaledVector(tmp, seg / (tmp.length() || 1));
        if (q.y < 0.03) q.y = 0.03;
      }
      for (let i = 0; i < SCARF_N; i++) {
        const w = (0.062 - i * 0.002) * scale, q = pts[i], o = (n * SCARF_N + i) * 6;
        arr[o] = q.x - sx * w; arr[o + 1] = q.y; arr[o + 2] = q.z - sz * w;
        arr[o + 3] = q.x + sx * w; arr[o + 4] = q.y + 0.01; arr[o + 5] = q.z + sz * w;
        const o2 = o + SCARF_N * 12, w2 = w * 0.6;
        arr[o2] = q.x - sx * w2 * 0.5; arr[o2 + 1] = q.y - w2; arr[o2 + 2] = q.z - sz * w2 * 0.5;
        arr[o2 + 3] = q.x + sx * w2 * 0.5; arr[o2 + 4] = q.y + w2; arr[o2 + 5] = q.z + sz * w2 * 0.5;
      }
    });
    this.ribbon.geometry.attributes.position.needsUpdate = true;
    this.ribbon.geometry.computeVertexNormals();
  }
}
FrogRig.outlines = true;
