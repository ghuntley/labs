// Horses, wolves and the bloodback: one shared rig moved by procedural gaits.
import * as THREE from './three.js';
import { unpack, tex } from './assets.js';
import { look } from './actors.js';
import { clamp, damp, lerp } from '../util.js';

const cache = new Map();
export function loadBeast(name) {
  if (!cache.has(name)) {
    const job = (async () => {
      const [pk, map] = await Promise.all([unpack(`beast/${name}.bin`), tex(`beast/${name}.webp`, { repeat: false })]);
      const m = pk.meta, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pk.i16(m.p), v => v / 32767 * m.sc), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(pk.i8(m.n), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(pk.u16(m.uv), 2, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(pk.u8(m.j), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(pk.u8(m.w), 4, true));
      g.setIndex(new THREE.BufferAttribute(pk.u16(m.i), 1));
      return { name, g, map, m };
    })();
    job.catch(() => cache.delete(name)); cache.set(name, job);
  }
  return cache.get(name);
}

// phase offsets for front left, front right, back left, back right
const WALK = [0.25, 0.75, 0, 0.5], GALLOP = [0.5, 0.62, 0, 0.12];

export class Beast {
  constructor(def, o = {}) {
    this.def = def; const m = def.m, J = m.J;
    this.mat = new THREE.MeshStandardMaterial({ map: def.map, roughness: 0.75, color: o.tint ?? 0xffffff });
    this.mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uRim: look.rim, uFill: look.fill, uKey: look.key, uKeyD: look.keyDir });
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform vec3 uFill; uniform vec3 uKey; uniform vec3 uKeyD;')
        .replace('#include <opaque_fragment>', `{ float nv = saturate(dot(normal, normalize(vViewPosition))); float kl = saturate(dot(normal, uKeyD) * .6 + .4);
          outgoingLight += diffuseColor.rgb * (uFill + uKey * kl * kl * .8) + uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y); }
          #include <opaque_fragment>`);
    };
    this.mat.customProgramCacheKey = () => 'beast';
    this.bones = m.bones.map((n, i) => { const b = new THREE.Bone(), p = m.par[i]; b.name = n; b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2])); return b; });
    this.bones.forEach((b, i) => { if (m.par[i] >= 0) this.bones[m.par[i]].add(b); });
    this.B = Object.fromEntries(m.bones.map((n, i) => [n, this.bones[i]]));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, this.mat);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = o.shadow !== false;
    this.root = new THREE.Group(); this.root.add(mesh); this.root.rotation.order = 'YXZ';
    this.scale = o.scale || 1; mesh.scale.setScalar(this.scale);
    this.height = m.h * this.scale; this.leg = J[1] * this.scale; this.y0 = J[1];
    this.saddle = new THREE.Group(); this.saddle.position.set(0, m.seat[1] - J[1], m.seat[2] - J[2]); this.bones[0].add(this.saddle);
    this.t = Math.random() * 10; this.ph = Math.random(); this.v = 0; this.bob = 0;
  }
  seat(f) { this.saddle.add(f.root); f.root.position.set(0, -0.02, 0); f.root.rotation.set(0, 0, 0); f.root.scale.setScalar(1 / this.scale); }
  update(dt, speed) {
    const B = this.B; this.t += dt; this.v = damp(this.v, speed, 6, dt);
    const v = this.v / this.leg, mv = clamp(v / 1.2, 0, 1), run = clamp((v - 3) / 4, 0, 1);
    const stride = lerp(1.5, 3.6, run);
    this.ph = (this.ph + dt * Math.min(v / stride, 3.2)) % 1;
    const amp = lerp(0.32, 0.62, run) * mv;
    ['fl', 'fr', 'bl', 'br'].forEach((l, i) => {
      const a = (this.ph + lerp(WALK[i], GALLOP[i], run)) * Math.PI * 2, s = Math.sin(a), lift = Math.max(0, Math.cos(a)) * mv, front = i < 2;
      // negative x rotation swings a leg forward
      B[l + '0'].rotation.x = -s * amp * (front ? 0.8 : 1) - (front ? 0.1 * lift : 0);
      B[l + '1'].rotation.x = front ? -lift * (0.5 + run * 0.7) : lift * 0.5 + 0.1 * run;
      B[l + '2'].rotation.x = front ? lift * (0.9 + run * 0.9) : -lift * (0.6 + run * 0.4);
    });
    const c = this.ph * Math.PI * 2;
    this.bob = (Math.sin(c * lerp(2, 1, run)) * lerp(0.015, 0.06, run)) * mv * this.y0;
    B.body.position.y = this.y0 + this.bob;
    B.body.rotation.x = Math.sin(c + 1) * 0.07 * run;
    B.chest.rotation.x = -Math.sin(c + 1) * 0.04 * run + Math.sin(this.t * 1.5) * 0.006;
    const idle = 1 - mv;
    B.neck.rotation.set(0.12 * run + Math.sin(c + 2) * 0.1 * mv + idle * (0.1 + Math.sin(this.t * 0.4) * 0.12) * (this.graze ? 4 : 1), idle * Math.sin(this.t * 0.31) * 0.25, 0);
    B.head.rotation.x = -0.08 * run + Math.sin(c + 2.6) * 0.08 * mv;
    B.tail.rotation.set(0.5 * run, 0, Math.sin(this.t * 2.1) * 0.15 * (0.4 + idle));
    B.tail2.rotation.set(0.3 * run + Math.sin(c) * 0.1 * mv, 0, Math.sin(this.t * 2.1 - 1) * 0.2);
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
