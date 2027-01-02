// Soft contact shadows where feet and props meet the ground. One draw call for all of them.
import * as THREE from '../vendor/three.module.min.js';

const VERT = `attribute vec4 aAt; attribute vec4 aShape; attribute vec2 aTilt; varying vec2 vP; varying vec2 vS;
void main(){
  vP = position.xy; vS = vec2(aShape.w, aAt.w);
  float c = cos(aShape.z), s = sin(aShape.z); vec2 q = position.xy * aShape.xy; vec2 o = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  vec4 mv = viewMatrix * vec4(aAt.x + o.x, aAt.y + dot(o, aTilt), aAt.z + o.y, 1.);
  mv.xyz *= .996;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform float uK; uniform vec3 uC; varying vec2 vP; varying vec2 vS;
void main(){
  float r = mix(length(vP), max(abs(vP.x), abs(vP.y)) * .8 + length(vP) * .2, vS.y);
  float a = 1. - smoothstep(mix(.1, .6, vS.y), 1., r); a = a * a * (3. - 2. * a);
  gl_FragColor = vec4(mix(vec3(1.), uC, a * vS.x * uK), 1.);
}`;
const A = new THREE.Vector3(), B = new THREE.Vector3();
const FEET = { biped: [['foot_l', 'toe_l'], ['foot_r', 'toe_r']], quad: [['fhoof_l'], ['fhoof_r'], ['bhoof_l'], ['bhoof_r']] };

export class Contacts {
  constructor(max = 160) {
    this.max = max; this.n = 0; this.fixed = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('aAt', 4); this.S = mk('aShape', 4); this.T = mk('aTilt', 2); g.instanceCount = 0;
    // multiplied in, so the floor keeps its hue
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uK: { value: 1 }, uC: { value: new THREE.Color(0.1, 0.08, 0.08) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.name = 'gfx:contacts';
  }
  add(x, y, z, rx, rz, yaw, a, box = 0, tx = 0, tz = 0) {
    if (this.n >= this.max || a <= 0.01) return;
    const i = this.n++, p = this.A.array, s = this.S.array, t = this.T.array;
    p[i * 4] = x; p[i * 4 + 1] = y; p[i * 4 + 2] = z; p[i * 4 + 3] = box;
    s[i * 4] = rx; s[i * 4 + 1] = rz; s[i * 4 + 2] = yaw; s[i * 4 + 3] = a;
    t[i * 2] = tx; t[i * 2 + 1] = tz;
  }
  // A lasting shadow under a prop: { pos, size:[x,z]|r, yaw, strength, box, follow }
  place(d) {
    const e = { d, remove: () => { const i = this.fixed.indexOf(e); if (i >= 0) this.fixed.splice(i, 1); } };
    this.fixed.push(e); return e;
  }
  update(figs, world, cam, groundAt, feet) {
    this.n = 0;
    const ground = (x, y, z) => (world ? world.ground(x, y, z, 0.5) : { y: groundAt(x, z) });
    if (figs) for (const [actor, f] of figs) {
      const fig = f.fig || f, root = fig.root;
      if (!root || !root.visible || actor.mount || root.userData.noContact || actor.data?.noContact) continue;
      const p = root.position, h = actor.height || fig.height || 1.8, k = h / 1.8;
      const dist = p.distanceTo(cam.position); if (dist > 60 * Math.max(1, k)) continue;
      const bones = fig.bones || {};
      if (bones.hips) bones.hips.getWorldPosition(A); else A.copy(p).setY(p.y + h * 0.5);
      const gr = ground(A.x, p.y, A.z); if (!gr || gr.y === null || gr.y === undefined) continue;
      const gy = gr.y, lift = Math.max(0, p.y - gy), reach = 3 * Math.max(k, 0.5);
      if (lift > reach) continue;
      let tx = 0, tz = 0;
      if (world?.terrain && !gr.solid) { const e = 0.4 * Math.max(k, 0.5); tx = THREE.MathUtils.clamp((world.terrain(A.x + e, A.z) - world.terrain(A.x - e, A.z)) / (2 * e), -0.7, 0.7); tz = THREE.MathUtils.clamp((world.terrain(A.x, A.z + e) - world.terrain(A.x, A.z - e)) / (2 * e), -0.7, 0.7); }
      const fade = 1 - lift / reach, low = THREE.MathUtils.clamp(1 - (A.y - gy) / (0.9 * k), 0, 1), yaw = root.rotation.y;
      const quad = fig.rig === 'quad', wide = Math.max(0.55 * k, (actor.radius || 0.3) * 1.7);
      const r = wide * (1 + low * 0.5) + lift * 0.15, off = 0.02 + 0.01 * k;
      this.add(A.x + (quad ? Math.sin(yaw) * 0.4 * k : 0), gy + off, A.z + (quad ? Math.cos(yaw) * 0.4 * k : 0), r, r * (quad ? 1.7 : 1 + low * 0.8), yaw, 0.55 * fade, 0, tx, tz);
      const F = FEET[fig.rig];
      if (feet && F && dist < 25 * Math.max(1, k)) for (const [a, b] of F) {
        if (!bones[a]) continue;
        bones[a].getWorldPosition(B); if (b && bones[b]) B.lerp(bones[b].getWorldPosition(A), 0.5);
        const up = Math.max(0, B.y - gy - 0.08 * k), s = (quad ? 0.16 : 0.17) * k + up * 0.3;
        this.add(B.x, gy + off * 1.2 + (tx || tz ? world.terrain(B.x, B.z) - gy : 0), B.z, s, s * (quad ? 1 : 1.5), yaw, 0.75 * Math.max(0, 1 - up / (0.4 * k)), 0, tx, tz);
      }
    }
    for (const { d } of this.fixed) {
      let x, y, z, yaw = d.yaw || 0;
      if (d.follow) { if (!d.follow.visible || !d.follow.parent) continue; d.follow.getWorldPosition(A); x = A.x; y = A.y; z = A.z; yaw += d.follow.rotation.y; } else [x, y, z] = d.pos;
      const s = d.size ?? 1, rx = Array.isArray(s) ? s[0] / 2 : s, rz = Array.isArray(s) ? (s[2] ?? s[1]) / 2 : s;
      this.add(x, y + 0.02, z, rx * 1.25, rz * 1.25, yaw, d.strength ?? 0.5, d.box ?? (Array.isArray(s) ? 0.7 : 0));
    }
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of [this.A, this.S, this.T]) a.needsUpdate = true;
  }
}
