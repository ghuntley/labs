// Soft occlusion on the ground beneath each person.
import * as THREE from '../vendor/three.module.min.js';

export class GroundLayer {
  constructor(tier) {
    this.max = tier.blobs ? [0, 60, 120, 300, 400][tier.detail] : 0; this.range = tier.detail > 2 ? 45 : 25;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, this.max) * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, this.max) * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec3 vQ;
        void main(){ vec2 q = position.xz; vec2 f = vec2(sin(iB.x), cos(iB.x)), r = vec2(f.y, -f.x);
          vec2 o = (r * q.x * iB.y + f * q.y * iB.z) * iA.w; vQ = vec3(q, iB.w);
          gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(o.x, 0.015, o.y), 1.0); }`,
      fragmentShader: `varying vec3 vQ; void main(){ float d = dot(vQ.xy, vQ.xy); float a = clamp(1.0 - d, 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vQ.z); }`,
    });
    this.mat.userData.noMx = true; this.mat.userData.atmosphere = false;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -1; this.mesh.name = 'crowd-ground';
    Object.assign(this.mesh.userData, { noGI: true, noAO: true, noReflect: true, reactive: false, keepGpu: true });
    this.k = 0.55;
  }
  begin(cr) { if (!this.mesh.parent) cr.root.add(this.mesh); this.n = 0; }
  add(p, row, level) {
    if (this.n >= this.max || p.d > this.range || p.crowd.o.grounding === false) return;
    const i = this.n++ * 4, A = this.a.array, Bv = this.b.array, walk = p.anim.gait;
    A[i] = p.wx; A[i + 1] = p.wy; A[i + 2] = p.wz; A[i + 3] = p.s;
    Bv[i] = p.wyaw; Bv[i + 1] = 0.42 * p.w; Bv[i + 2] = walk ? 0.62 : 0.42;
    Bv[i + 3] = this.k * (p.cast ? 0.6 : 1) * Math.min(1, (this.range - p.d) / 8) * p.alpha * (p.crowd.o.grounding ?? 1);
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.a.needsUpdate = this.b.needsUpdate = true; } }
  clear() { this.mesh.visible = false; }
  dispose() { this.g.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
