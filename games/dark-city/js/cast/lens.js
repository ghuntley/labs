// The glass of spectacles: all but clear, catching a little of each lamp and of the room.
import * as THREE from '../vendor/three.js';
import { TUNE } from './tuning.js';

// L: [cx, cy, cz, rx, ry, squareness, wrap, lean] of the left lens in the space of the body. o: where the head bone rests.
export function lensGeometry(L, o) {
  const [cx, cy, cz, rx, ry, sq, wrap, lean] = L, N = 32, R = 4, P = [], Nn = [], I = [];
  for (const sg of [1, -1]) {
    const b = P.length / 3;
    for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), t = r / R;
      const x = Math.sign(c) * Math.abs(c) ** (2 / sq) * rx * t, y = Math.sign(s) * Math.abs(s) ** (2 / sq) * ry * t;
      P.push(sg * (cx + x) - o.x, cy + y - o.y, cz - wrap * x + lean * y + 0.0015 * (1 - t * t) - o.z);
      // ground glass bends the light more than its shape shows
      const n = new THREE.Vector3(sg * (wrap + (x / rx) * 0.45), -lean + (y / ry) * 0.45, 1).normalize(); Nn.push(n.x, n.y, n.z);
      if (r < R) { const p = b + r * N + i, q = b + r * N + ((i + 1) % N); if (sg > 0) I.push(p, p + N, q + N, p, q + N, q); else I.push(p, q + N, p + N, p, q, q + N); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(I);
  return g;
}

export function lensMaterial(R, U, { extend, patch }) {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const out = extend(R, m, 'lens', U, (s) => {
    s.fragmentShader = patch(s.fragmentShader, 'lights_physical_fragment', 'material.specularColor = vec3(0.04); material.specularF90 = 0.5; cRimK = 0.0;');
    s.fragmentShader = patch(s.fragmentShader, 'opaque_fragment', `{ reflectedLight.directDiffuse = vec3(0.0); reflectedLight.indirectDiffuse = vec3(0.0);
      reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(3.0)) * ${TUNE.lensGlint.toFixed(2)}; reflectedLight.indirectSpecular *= ${TUNE.lensGlint.toFixed(2)}; }`, 'before');
  }, { rim: 0, fill: 0 });
  out.userData.noShadow = true;
  return out;
}
