// Volumes of lit air falling through windows and from lamps. Each is a sheared box; the shader
// integrates how much lit air the eye looks through, so the glow has depth from every side.
import * as THREE from './three.js';
import { U } from './mats.js';

const MAX = 12;

export class Shafts {
  constructor() { this.list = []; }
  // o: corner of the opening; a, b: its two edges; d: how far and which way the light travels.
  add(o, a, b, d, col, gain, bars = 0) { if (this.list.length < MAX) this.list.push({ o, a, b, d, col: new THREE.Color(col).multiplyScalar(gain), bars }); }

  build(steps = 8) {
    if (!this.list.length) return null;
    const pos = [], id = [], idx = [], inv = [], col = [];
    this.list.forEach((s, i) => {
      const O = new THREE.Vector3(...s.o), A = new THREE.Vector3(...s.a), B = new THREE.Vector3(...s.b), D = new THREE.Vector3(...s.d);
      const M = new THREE.Matrix4().makeBasis(A, B, D).setPosition(O);
      inv.push(M.clone().invert()); col.push(new THREE.Vector4(s.col.r, s.col.g, s.col.b, s.bars));
      const base = pos.length / 3, flip = new THREE.Vector3().crossVectors(A, B).dot(D) < 0;
      for (let c = 0; c < 8; c++) { const p = new THREE.Vector3(c & 1, (c >> 1) & 1, (c >> 2) & 1).applyMatrix4(M); pos.push(p.x, p.y, p.z); id.push(i); }
      for (const [p, q, r, t] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) idx.push(...(flip ? [p, r, q, p, t, r] : [p, q, r, p, r, t]).map(v => v + base));
    });
    const n = this.list.length;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aId', new THREE.Float32BufferAttribute(id, 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      uniforms: { uInv: { value: inv }, uCol: { value: col }, tNoise: U.tNoise, uTime: U.uTime },
      vertexShader: `attribute float aId; uniform mat4 uInv[${n}]; uniform vec4 uCol[${n}]; varying vec3 vL; varying vec3 vO; varying vec4 vC; varying vec3 vW;
        void main(){ int i = int(aId + .5); mat4 M = uInv[i]; vL = (M * vec4(position, 1.)).xyz; vO = (M * vec4(cameraPosition, 1.)).xyz; vC = uCol[i]; vW = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D tNoise; uniform float uTime; varying vec3 vL; varying vec3 vO; varying vec4 vC; varying vec3 vW;
        void main(){
          vec3 rd = vL - vO; float dist = length(vW - cameraPosition); vec3 dir = rd / dist; // local units per metre
          vec3 inv = 1. / (dir + vec3(equal(dir, vec3(0.))) * 1e-5);
          vec3 t1 = (vec3(0.) - vL) * inv, t2 = (vec3(1.) - vL) * inv, tf = max(t1, t2);
          float len = clamp(min(min(tf.x, tf.y), tf.z), 0., 12.);
          vec3 wd = (vW - cameraPosition) / dist; if (wd.y < -1e-3) len = min(len, max(vW.y, 0.) / -wd.y);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          float acc = 0.;
          for (int i = 0; i < ${steps}; i++) {
            vec3 p = vL + dir * len * (float(i) + j) / ${steps}.;
            vec2 e = smoothstep(0., .18, p.xy) * smoothstep(1., .82, p.xy);
            float bars = vC.a > 0. ? .3 + .7 * smoothstep(.04, .16, abs(fract(p.x * vC.a + .5) - .5)) : 1.;
            float dust = texture2D(tNoise, p.xy * vec2(1.3, .4) + vec2(uTime * .004, p.z * .2)).r;
            acc += e.x * e.y * bars * (1. - p.z * p.z) * smoothstep(0., .06, p.z) * (.4 + 1.2 * dust);
          }
          gl_FragColor = vec4(vC.rgb * acc / ${steps}. * len * smoothstep(.2, 1.5, dist), 1.);
        }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.userData.shafts = this.list; mesh.renderOrder = 4; mesh.name = 'shafts'; mesh.layers.set(1);
    return mesh;
  }
}
