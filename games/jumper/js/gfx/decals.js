// Decals and the soft contact shadows under feet and furniture.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './materials.js';

let mat;
async function decalMaterial() {
  const map = await tex('tex/decals.webp', { repeat: false });
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return patch(m, 'decal', { vhead: 'attribute float aA; varying float vA;', vbegin: 'vA = aA;', fhead: 'varying float vA;', color: 'diffuseColor.a *= vA; if (diffuseColor.a < .01) discard;' });
}

export async function decalMesh(list) {
  if (!list.length) return null;
  const m = await (mat ||= decalMaterial());
  const P = [], N = [], T = [], C = [], A = [], I = [];
  list.forEach((d, i) => {
    const cu = (d.cell % 4) / 4, cv = 1 - (Math.floor(d.cell / 4) + 1) / 4, c = Math.cos(d.rot), s = Math.sin(d.rot);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = (u - 0.5) * d.w, b = (v - 0.5) * d.h;
      if (d.up) { P.push(d.x + a * c - b * s, d.y, d.z - (a * s + b * c)); N.push(0, 1, 0); } else { P.push(d.x + a, d.y + b, d.z); N.push(0, 0, 1); }
      T.push(cu + u / 4, cv + v / 4); C.push(1, 1, 1, 1); A.push(d.a);
    }
    const o = i * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1));
  g.setIndex(I);
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.userData.own = true;
  return mesh;
}

// Darkening where things meet the ground, drawn as one instanced batch.
export class Contacts {
  constructor(max = 256) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('aK', this.k);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      vertexShader: 'attribute float aK; varying vec2 vP; varying float vK; void main(){ vP=position.xz*2.; vK=aK; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vP; varying float vK; void main(){ float r=length(vP); float a=(1.-smoothstep(.15,1.,r)); gl_FragColor=vec4(0.,0.,0.,a*a*vK); }' });
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.count = 0;
    this.max = max; this.fixed = 0; this.n = 0; this.M = new THREE.Matrix4();
  }
  add(x, y, z, w, d, k) {
    if (this.n >= this.max) return;
    this.M.makeScale(w, 1, d).setPosition(x, y + 0.015, z); this.mesh.setMatrixAt(this.n, this.M); this.k.setX(this.n++, k);
  }
  keep() { this.fixed = this.n; this.flush(); }
  begin() { this.n = this.fixed; }
  flush() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true; }
  reset() { this.n = this.fixed = 0; this.mesh.count = 0; }
}
