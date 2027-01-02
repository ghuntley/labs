// Solid fragments that tumble, bounce and settle, and the marks blasts leave behind. Both are pooled.
import * as THREE from '../gfx/three.js';
import { COMMON } from '../gfx/glsl.js';
import { FXT, rand } from './tuning.js';
import { rng } from '../core/util.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3(), C = new THREE.Color();

function chunk() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, r = rng(5), seen = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; if (!seen.has(k)) seen.set(k, 0.65 + r() * 0.6); const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
  g.computeVertexNormals(); return g;
}

// kinds: 0 rock, 1 plate (hull panel), 2 splinter
export class Debris {
  constructor(max) {
    this.max = max; this.list = []; this.free = [];
    const geos = [chunk(), new THREE.BoxGeometry(1.6, 0.25, 1.1), new THREE.BoxGeometry(0.35, 0.35, 2.2)];
    this.kinds = geos.map(g => {
      const heat = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); heat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHeat', heat);
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2, flatShading: true });
      mat.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeat;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .35, .08) * vHeat * vHeat * 3. + diffuseColor.rgb * .12;');
      };
      mat.customProgramCacheKey = () => 'fxdebris';
      const m = new THREE.InstancedMesh(g, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, C.set(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.frustumCulled = false; m.visible = false; m.receiveShadow = false;
      return { m, heat, n: 0 };
    });
    this.group = new THREE.Group(); for (const k of this.kinds) this.group.add(k.m);
  }
  add(kind, x, y, z, vx, vy, vz, size, color, o = {}) {
    if (!this.kinds[kind]) kind = 0;
    if (this.list.length >= this.max) this.free.push(this.list.shift());
    const d = this.free.pop() || {};
    C.set(color);
    Object.assign(d, { kind, x, y, z, vx, vy, vz, size, r: C.r, g: C.g, b: C.b, rx: rand() * 6, ry: rand() * 6, rz: rand() * 6, wx: (rand() - 0.5) * (o.spin ?? 14), wy: (rand() - 0.5) * (o.spin ?? 14), wz: (rand() - 0.5) * (o.spin ?? 14),
      t: 0, life: o.life ?? 3, grav: o.grav ?? FXT.gravityMps2, floor: o.floor ?? -Infinity, heat: o.heat || 0, drag: o.drag || 0, rest: false, trail: o.trail || 0, acc: 0, sx: o.sx || 1, sy: o.sy || 1, sz: o.sz || 1 });
    this.list.push(d); return d;
  }
  update(dt, onTrail) {
    for (const k of this.kinds) k.n = 0;
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      const d = this.list[i]; d.t += dt;
      if (d.t >= d.life) { this.free.push(d); continue; }
      if (!d.rest) {
        const k = Math.exp(-d.drag * dt); d.vx *= k; d.vy = d.vy * k - d.grav * dt; d.vz *= k;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
        const f = d.floor + d.size * (d.kind === 1 ? 0.15 : 0.5);
        if (d.y < f) {
          d.y = f;
          if (d.vy < -1.2) { d.vy *= -FXT.debrisBounceK; d.vx *= FXT.debrisFrictionK; d.vz *= FXT.debrisFrictionK; d.wx *= 0.5; d.wy *= 0.5; d.wz *= 0.5; }
          else { d.rest = true; if (d.kind === 1) { d.rx = 0; d.rz = 0; } }
        }
        if (d.trail && onTrail && d.t < d.trail) { d.acc += dt * 30; while (d.acc > 1) { d.acc--; onTrail(d); } }
      }
      d.heat = Math.max(0, d.heat - dt * 0.6);
      const K = this.kinds[d.kind], s = d.size * Math.min(1, (d.life - d.t) / 0.4);
      M4.compose(P.set(d.x, d.y, d.z), Q.setFromEuler(E.set(d.rx, d.ry, d.rz)), SC.set(s * d.sx, s * d.sy, s * d.sz));
      K.m.setMatrixAt(K.n, M4); K.m.instanceColor.setXYZ(K.n, d.r, d.g, d.b); K.heat.array[K.n] = d.heat; K.n++;
      this.list[n++] = d;
    }
    this.list.length = n;
    for (const k of this.kinds) { k.m.count = k.n; k.m.visible = k.n > 0; if (k.n) { k.m.instanceMatrix.needsUpdate = true; k.m.instanceColor.needsUpdate = true; k.heat.needsUpdate = true; } }
  }
  clear() { this.free.push(...this.list); this.list.length = 0; for (const k of this.kinds) { k.m.count = 0; k.m.visible = false; } }
  dispose() { this.group.removeFromParent(); for (const k of this.kinds) { k.m.geometry.dispose(); k.m.material.dispose(); k.m.dispose(); } }
}

// Marks left on floors and walls: 0 scorch, 1 splat, 2 wet, 3 skid, 4 crack, 5 frost.
export const SCAR = { scorch: 0, splat: 1, wet: 2, skid: 3, crack: 4, glow: 5 };
export class Scars {
  constructor(max, U) {
    this.max = max; this.list = []; this.dirty = false;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iC', 'iX', 'iY', 'iK', 'iS'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 iC, iX, iY, iK, iS; uniform float uTime; varying vec2 vQ; varying vec4 vK; varying vec4 vS; varying float vAge;
        void main(){ vQ=position.xy; vK=iK; vS=iS; vAge=uTime-iX.w; float grow=iC.w>.5&&iC.w<2.5?min(1.,.3+vAge*6.):1.;
          vec3 w=iC.xyz+(iX.xyz*position.x+iY.xyz*position.y)*grow; vS.w=iC.w; vS.z*=clamp((iY.w-vAge)/${FXT.scarFadeS.toFixed(1)},0.,1.);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: COMMON + `uniform sampler2D tNoise; uniform vec3 uAmb, uKey; varying vec2 vQ; varying vec4 vK; varying vec4 vS; varying float vAge;
        void main(){ vec2 q=vQ; float r=length(q), an=atan(q.y,q.x), sd=vS.x, k=vS.w; float a; vec3 c=vec3(0.); vec3 e=vec3(0.);
          float n=texture2D(tNoise,q*.4+sd*7.).r, n2=texture2D(tNoise,q*1.3+sd*3.).g;
          if(k<.5){ float ray=texture2D(tNoise,vec2(an*.8+sd,sd*.7)).r; float m=r/(.55+ray*.6)+(n-.5)*.5;
            a=smoothstep(1.,.2,m)*.9; float hot=max(vS.y-vAge*.6,0.)*smoothstep(.6,.05,m)*smoothstep(.55,.85,texture2D(tNoise,q*.8+sd).b);
            e=(vK.rgb)*hot*2.5; }
          else if(k<2.5){ float ray=texture2D(tNoise,vec2(an*1.1+sd,sd*.3)).r; float edge=.5+(ray-.5)*.9+max(ray-.62,0.)*1.5;
            a=smoothstep(edge,edge-.04,r); a=max(a,step(.68,n2)*step(r,.95)*step(.5,n));
            float hl=smoothstep(.62,.7,texture2D(tNoise,q*.9+sd).b)*.5;
            c=vK.rgb*(uAmb+uKey*.8)*(.7+.5*n)+(uAmb+uKey)*hl*.5; if(k>1.5){ a*=.55; } e=vK.rgb*vK.a; }
          else if(k<3.5){ float lane=abs(abs(q.x)-.55); a=smoothstep(.3,.18,lane)*(.55+.6*texture2D(tNoise,vec2(q.x*2.,q.y*.1+sd)).r)*smoothstep(1.,.6,abs(q.y)); }
          else if(k<4.5){ float s=abs(fract(an*1.3+n*.8+sd)-.5); a=smoothstep(.05,0.,s)*smoothstep(1.,.3,r)*.9+smoothstep(.3,.1,r+(n-.5)*.3)*.7; }
          else { a=0.; e=vK.rgb*max(1.-r,0.)*max(1.-r,0.)*vK.a; }
          a=sat(a)*vS.z*step(r,1.5); if(k<2.5||k>3.5) a*=step(r,1.);
          gl_FragColor=vec4(c*a+e*vS.z,a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.userData.reactive = 0; this.mesh.visible = false;
  }
  // n: surface normal. along: optional direction for the long axis.
  add(kind, p, n, size, { color = 0xff6020, glow = 0, heat = 0, life = FXT.scarS, a = 1, len = size, along, now = 0 } = {}) {
    if (this.list.length >= this.max) this.list.shift();
    const N = new THREE.Vector3(n.x, n.y, n.z).normalize();
    let Y = along ? new THREE.Vector3(along.x, along.y, along.z) : new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5);
    Y.addScaledVector(N, -Y.dot(N)); if (Y.lengthSq() < 1e-6) Y.set(N.y, N.z, N.x).addScaledVector(N, -(N.y * N.x + N.z * N.y + N.x * N.z)); Y.normalize();
    const X = new THREE.Vector3().crossVectors(Y, N);
    this.list.push({ kind, p: new THREE.Vector3(p.x, p.y, p.z).addScaledVector(N, 0.015 + size * 0.004), X: X.multiplyScalar(size), Y: Y.multiplyScalar(len), c: Array.isArray(color) ? new THREE.Color(color[0], color[1], color[2]) : new THREE.Color(color), glow, heat, life, a, t0: now, seed: rand() });
    this.dirty = true;
  }
  update(now) {
    if (this.list.length && this.list.some(s => now - s.t0 > s.life)) { this.list = this.list.filter(s => now - s.t0 <= s.life); this.dirty = true; }
    if (!this.dirty) return; this.dirty = false;
    const [c, x, y, k, s] = this.attrs;
    this.list.forEach((d, i) => { c.setXYZW(i, d.p.x, d.p.y, d.p.z, d.kind); x.setXYZW(i, d.X.x, d.X.y, d.X.z, d.t0); y.setXYZW(i, d.Y.x, d.Y.y, d.Y.z, d.life); k.setXYZW(i, d.c.r, d.c.g, d.c.b, d.glow); s.setXYZW(i, d.seed, d.heat, d.a, 0); });
    for (const a of this.attrs) a.needsUpdate = true;
    this.g.instanceCount = this.list.length; this.mesh.visible = this.list.length > 0;
  }
  clear() { this.list = []; this.dirty = true; this.update(0); }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}
