// Tumbling fragments: shards of hull and flakes of carbon, lit by the scene and cooling from incandescence.
import * as THREE from '../three.js';
import { LIB, shared, rnd, rr } from './shared.js';
import { makeLight } from './light.js';
import { rng } from '../../util.js';
import { VFX } from './tuning.js';

function shard() {
  const r = rng(11), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, r.range(0.6, 1.25));
    const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  g.computeVertexNormals(); return g;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), DQ = new THREE.Quaternion();

export class Debris {
  constructor(max, probe) {
    this.max = max; this.p = []; this.probe = probe; this.L = makeLight();
    const g = this.g = shard();
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('iAmb', 4); this.Kc = mk('iKey', 4); this.D = mk('iDir', 3); this.C = mk('iCol', 3);
    this.mat = new THREE.ShaderMaterial({
      uniforms: shared(),
      vertexShader: LIB + `attribute vec4 iAmb,iKey; attribute vec3 iDir,iCol; varying vec3 vN,vW,vO,vD,vC; varying vec4 vA,vK;
        void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=nrmz(mat3(instanceMatrix)*normal); vO=position; vA=iAmb; vK=iKey; vD=iDir; vC=iCol; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: LIB + `uniform sampler2D tN; varying vec3 vN,vW,vO,vD,vC; varying vec4 vA,vK;
        void main(){ vec3 n=nrmz(vN), v=nrmz(cameraPosition-vW); float d=max(dot(n,vD),0.);
          vec3 h=nrmz(vD+v); float sp=pow(max(dot(n,h),0.),24.)*vK.a;
          float rim=pow(1.-sat(dot(n,v)),3.);
          vec3 c=vC*(vA.rgb*(.7+.3*n.y)+vK.rgb*d)*.3183+vK.rgb*sp*.25+vA.rgb*rim*.15;
          float cr=texture2D(tN,vO.xy*.7+vO.z*.4).g; float t=vA.a*(.5+cr*1.5);
          c+=heat(t*1.6)*t*4.*uGain;
          gl_FragColor=vec4(min(c,60.),1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  add(o) {
    if (this.p.length >= this.max) return null;
    const s = o.s || 0.05, flat = o.flat ?? 0.35;
    const p = { x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: 0, life: o.life || VFX.debrisLifeS, grav: o.grav ?? 9.8, drag: o.drag ?? 0.2,
      sc: new THREE.Vector3(s * rr(0.7, 1.4), s * flat * rr(0.6, 1.4), s * rr(0.6, 1.2)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(3), rnd(3), rnd(3))),
      ax: new THREE.Vector3(rnd(), rnd(), rnd()).normalize(), w: rr(4, 16) * (o.spin ?? 1), heat: o.heat || 0, cool: o.cool || 1.2, fl: o.fl, c: o.c || [0.12, 0.12, 0.13], spec: o.spec ?? 0.6, trail: o.trail || 0, acc: 0, rest: false };
    this.p.push(p); return p;
  }
  update(dt, fx) {
    let n = 0; const L = this.L;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      if (!p.rest) {
        const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.q.multiply(DQ.setFromAxisAngle(p.ax, p.w * dt));
        if (p.fl !== undefined && p.y < p.fl + p.sc.y * 0.5) {
          p.y = p.fl + p.sc.y * 0.5; p.vy = -p.vy * VFX.debrisBounce; p.vx *= 0.6; p.vz *= 0.6; p.w *= 0.5;
          if (p.vy < 0.4) { p.rest = true; p.w = 0; }
        }
        if (p.trail && fx) { p.acc += dt * p.trail; while (p.acc > 1) { p.acc--; fx.trailOf(p); } }
      }
      p.heat = Math.max(0, p.heat - p.cool * dt);
      const shrink = Math.min(1, (p.life - p.t) / 0.4);
      M.compose(P.set(p.x, p.y, p.z), Q.copy(p.q), S.copy(p.sc).multiplyScalar(shrink)); this.mesh.setMatrixAt(n, M);
      this.probe.live(p.x, p.y, p.z, L);
      this.A.setXYZW(n, L.amb[0], L.amb[1], L.amb[2], p.heat); this.Kc.setXYZW(n, L.key[0], L.key[1], L.key[2], p.spec);
      this.D.setXYZ(n, L.dir[0], L.dir[1], L.dir[2]); this.C.setXYZ(n, p.c[0], p.c[1], p.c[2]);
      this.p[n++] = p;
    }
    this.p.length = n; this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; for (const a of [this.A, this.Kc, this.D, this.C]) a.needsUpdate = true; }
  }
  clear() { this.p.length = 0; this.mesh.count = 0; this.mesh.visible = false; }
  dispose() { this.g.dispose(); this.mat.dispose(); this.mesh.dispose(); }
}
