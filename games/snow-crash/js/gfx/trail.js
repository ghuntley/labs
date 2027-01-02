// The streak a swung blade leaves. It follows the arc of the swing, shows only
// while the tip moves fast, and keeps its head on the blade as it fades.
import * as THREE from './three.js';
import { T, FEEL } from '../../core/tuning.js';
import { smooth } from '../../core/util.js';

const MAX = 128, STEP = 0.12; // most points kept, and the longest gap along the arc in metres
const _d0 = new THREE.Vector3(), _d1 = new THREE.Vector3(), _q = new THREE.Quaternion(), _i = new THREE.Quaternion(), _o = new THREE.Vector3();
const ID = new THREE.Quaternion();

// A point u of the way from a to b, swung around a centre that moves from c0 to c1.
function arc(out, a, b, c0, c1, u) {
  _d0.subVectors(a, c0); _d1.subVectors(b, c1);
  const r0 = _d0.length(), r1 = _d1.length();
  if (r0 < 1e-4 || r1 < 1e-4) return out.lerpVectors(a, b, u);
  _q.setFromUnitVectors(_d0.divideScalar(r0), _d1.divideScalar(r1));
  _d0.applyQuaternion(_i.slerpQuaternions(ID, _q, u)).multiplyScalar(r0 + (r1 - r0) * u);
  return out.lerpVectors(c0, c1, u).add(_d0);
}

export class Trail {
  constructor(col) {
    this.pts = []; this.last = null;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(MAX * 6); this.al = new Float32Array(MAX * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('al', new THREE.BufferAttribute(this.al, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(T.trailGain) } },
      vertexShader: 'attribute vec2 al; varying vec2 vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uC; varying vec2 vA;
        void main(){ float e = vA.y * vA.y; float edge = smoothstep(.7, .93, vA.y) * (1. - smoothstep(.93, 1., vA.y));
          gl_FragColor = vec4(uC * vA.x * (e * (1. - smoothstep(.9, 1., vA.y) * .6) + edge * .6), 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  reset() { this.pts.length = 0; this.last = null; this.mesh.visible = false; }

  // Called every frame with the inner and outer ends of the blade and the centre it swings around.
  // `on` is true while a stroke is under way. `dt` is the time the wielder moved through.
  track(a, b, c, dt, on) {
    if (!FEEL.swordTrails || dt <= 0) return;
    const life = T.trailLifeMs / 1000, P = this.pts, L = this.last;
    for (const p of P) p.t += dt;
    while (P.length && P[P.length - 1].t >= life) P.pop();
    if (L && (on || P.length)) {
      // speed of the tip about the body, in blade lengths so short blades count too
      const span = Math.max(0.3, a.distanceTo(b) / (1 - T.trailFromFrac));
      const sp = _d0.subVectors(b, c).distanceTo(_d1.subVectors(L.b, L.c)) / dt / span;
      const w = on ? smooth(T.trailMinPerS, T.trailFullPerS, sp) : 0;
      if (w > 0 || P.length) {
        if (!P.length) P.push({ a: L.a.clone(), b: L.b.clone(), t: dt, w: 0 });
        const w0 = P[0].w, n = Math.min(16, Math.max(1, Math.ceil(L.b.distanceTo(b) / STEP)));
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          P.unshift({ a: arc(new THREE.Vector3(), L.a, a, L.c, c, u), b: arc(new THREE.Vector3(), L.b, b, L.c, c, u), t: dt * (1 - u), w: w0 + (w - w0) * u });
        }
        if (P.length > MAX) P.length = MAX;
        if (!P.some(p => p.w > 0.01)) P.length = 0;
      }
    }
    if (!L) this.last = { a: a.clone(), b: b.clone(), c: c.clone() }; else { L.a.copy(a); L.b.copy(b); L.c.copy(c); }
    this.draw();
  }

  draw() {
    const P = this.pts, life = T.trailLifeMs / 1000;
    this.mesh.visible = P.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], k = Math.max(0, 1 - p.t / life), v = p.w * k * k;
      _o.lerpVectors(p.b, p.a, 0.35 + 0.65 * k); // narrows toward the tip as it fades
      this.pos.set([_o.x, _o.y, _o.z, p.b.x, p.b.y, p.b.z], i * 6);
      this.al.set([v, 0, v, 1], i * 4);
    }
    const g = this.mesh.geometry; g.setDrawRange(0, (P.length - 1) * 6);
    g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true;
  }
}
