// Soft contact shadows where feet and furniture meet the ground. One draw for every figure.
import * as THREE from './three.js';

const VERT = `attribute vec4 at; attribute vec4 shape; attribute vec2 tilt; varying vec2 vP; varying vec2 vS;
void main(){
  vP = position.xy; vS = vec2(shape.w, at.w);
  float c = cos(shape.z), s = sin(shape.z); vec2 q = position.xy * shape.xy; vec2 o = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  vec3 w = vec3(at.x + o.x, at.y + dot(o, tilt), at.z + o.y);
  vec4 mv = viewMatrix * vec4(w, 1.); mv.xyz *= .995; // drawn a touch nearer than the floor it lies on
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform float uK; varying vec2 vP; varying vec2 vS;
void main(){
  float r = mix(length(vP), max(abs(vP.x), abs(vP.y)) * .85 + length(vP) * .15, vS.y);
  float a = (1. - smoothstep(mix(.0, .55, vS.y), 1., r)); a *= a * (3. - 2. * a);
  gl_FragColor = vec4(0., 0., 0., a * vS.x * uK);
}`;

const V = new THREE.Vector3(), W = new THREE.Vector3();

export class Contacts {
  constructor(max, dynamic = true) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); if (dynamic) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('at', 4); this.S = mk('shape', 4); this.T = mk('tilt', 2); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uK: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  set strength(k) { this.mesh.material.uniforms.uK.value = k; }
  begin() { this.n = 0; }
  // `box` 0 is round, 1 is squarer.
  add(x, y, z, rx, rz, yaw, a, box = 0, tx = 0, tz = 0) {
    if (this.n >= this.max || a <= 0.01) return;
    const i = this.n++;
    this.A.array.set([x, y, z, box], i * 4); this.S.array.set([rx, rz, yaw, a], i * 4); this.T.array.set([tx, tz], i * 2);
  }
  // A broad pool under the body and a tight one under each foot.
  figure(f, L, feet = true) {
    const p = f.root.position, k = f.height / 1.75, yaw = f.root.rotation.y;
    f.root.updateMatrixWorld(true);
    const hip = f.worldOf('hips', V), gy = L.ground(hip.x, hip.z), lift = Math.max(0, p.y - gy);
    if (lift > 3) return;
    const fade = 1 - lift / 3, low = Math.max(0, Math.min(1, 1 - (hip.y - gy) / k));
    let tx = 0, tz = 0;
    if (L.terrain && !L.walk) { tx = (L.ground(hip.x + 0.5, hip.z) - L.ground(hip.x - 0.5, hip.z)); tz = (L.ground(hip.x, hip.z + 0.5) - L.ground(hip.x, hip.z - 0.5)); tx = Math.max(-0.6, Math.min(0.6, tx)); tz = Math.max(-0.6, Math.min(0.6, tz)); }
    const r = (0.62 + low * 0.5 + lift * 0.2) * k;
    this.add(hip.x, gy + 0.03, hip.z, r, r * (1 + low * 0.6), yaw, 0.5 * fade, 0, tx, tz);
    if (!feet) return;
    for (const s of ['L', 'R']) {
      f.worldOf('ft' + s, W); f.worldOf('toe' + s, V); W.lerp(V, 0.5);
      const y = L.ground(W.x, W.z), h = Math.max(0, W.y - y - 0.08 * k);
      this.add(W.x, y + 0.035, W.z, 0.17 * k + h * 0.3, 0.26 * k + h * 0.3, yaw, 0.7 * Math.max(0, 1 - h / (0.4 * k)), 0, tx, tz);
    }
  }
  end() {
    this.g.instanceCount = this.n;
    for (const a of [this.A, this.S, this.T]) a.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}
