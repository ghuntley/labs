// Soft contact shadows that follow people and vehicles, drawn in one batch.
import * as THREE from './three.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Contact {
  constructor(scene, max = 96) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    for (const a of [this.A, this.B]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec2 vU; varying float vK;
        void main(){ vU = position.xz; vK = iA.w; float c = cos(iB.z), s = sin(iB.z); vec2 q = position.xz * iB.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(q.x * c + q.y * s, 0., q.y * c - q.x * s), 1.); }`,
      fragmentShader: `varying vec2 vU; varying float vK;
        void main(){ float r = clamp(1. - dot(vU, vU), 0., 1.); gl_FragColor = vec4(vec3(1. - vK * r * r), 1.); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.layers.set(1);
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, rx, rz, k, a = 0) {
    if (this.n >= this.max || k <= 0.01) return;
    const i = this.n++ * 4, A = this.A.array, B = this.B.array;
    A[i] = x; A[i + 1] = y + 0.015; A[i + 2] = z; A[i + 3] = k; B[i] = rx; B[i + 1] = rz; B[i + 2] = a;
  }
  // A broad pool under the body and a tight one under each foot.
  body(a, y, k, feet = true) {
    a.bone('hips').getWorldPosition(_v);
    const h = Math.max(0, _v.y - y), lie = h < 0.4;
    if (h > 2.5) return;
    this.add(_v.x, y, _v.z, lie ? 0.6 : 0.55, lie ? 1.1 : 0.55, k * 0.75 * (1 - Math.max(0, h - 1.1) / 1.4), a.root.rotation.y);
    if (feet && !lie) for (const s of ['ftL', 'ftR']) {
      a.bone(s).getWorldPosition(_w); const up = Math.max(0, _w.y - y - 0.08);
      if (up < 0.4) this.add(_w.x, y, _w.z, 0.16 + up * 0.3, 0.22 + up * 0.3, k * (1 - up / 0.4), a.root.rotation.y);
    }
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.A.needsUpdate = true; this.B.needsUpdate = true; } }
}
