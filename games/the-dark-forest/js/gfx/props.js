// Shared living shapes: perfect mirrors, the droplet and its wake, instanced fleets and waymarks.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';
import { tex } from './assets.js';
import { glowMat, cu } from './scenery.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
export function own(geo, mat, parent, order) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; if (order) m.renderOrder = order; parent?.add(m); return m; }
export function dispose(root) { root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); if (o.userData.tex) o.userData.tex.dispose(); if (o.isInstancedMesh) o.dispose(); o.userData.free?.(); }); root.removeFromParent(); }
export const basic = (c, i = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), ...o });
export const additive = (c, i = 1, o = {}) => basic(c, i, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });

// ---------------------------------------------------------------- mirrors
// Every mirror reflects a cube map taken from where it stands.
export const MIRROR = { tCube: { value: null }, tStars: { value: null }, uSpace: { value: 0 }, uGain: { value: 1 } };
export async function loadProps() { MIRROR.tStars.value = await tex('tex/stars.webp', { clampV: true }); }

const MV = 'varying vec3 vN; varying vec3 vW; varying vec3 vP; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }';
export function mirrorMat(R) {
  return new THREE.ShaderMaterial({
    uniforms: { ...MIRROR, uSun: { value: R.sunDir }, uHeat: { value: 0 }, uTint: { value: new THREE.Color(0.92, 0.95, 1) }, uTime: U.uTime },
    vertexShader: MV,
    fragmentShader: `uniform samplerCube tCube; uniform sampler2D tStars; uniform float uSpace,uGain,uHeat,uTime; uniform vec3 uSun,uTint; varying vec3 vN; varying vec3 vW; varying vec3 vP;
      void main(){ vec3 n=normalize(vN), v=normalize(vW-cameraPosition), r=reflect(v,n);
        vec3 c=textureCube(tCube,r).rgb;
        if(uSpace>0.){ vec2 mu=vec2(atan(r.z,r.x)/6.2832+.5,.5+asin(clamp(r.y,-1.,1.))/3.14159); c+=textureLod(tStars,mu,0.).rgb*2.5*uSpace;
          // a broad cool fill so the form reads against black
          c+=vec3(.10,.13,.2)*smoothstep(-.2,1.,r.y)*uSpace+vec3(.12,.08,.06)*smoothstep(.2,1.,-r.y)*uSpace+vec3(.5,.6,.8)*exp(-abs(r.y-.35)*9.)*.35*uSpace+vec3(.6,.5,.45)*pow(max(dot(r,normalize(vec3(-.8,.2,.5))),0.),12.)*.5*uSpace; }
        float f=pow(1.-clamp(dot(-v,n),0.,1.),5.);
        c*=mix(uTint,vec3(1.),f)*uGain;
        c+=vec3(1.,.95,.9)*pow(max(dot(r,uSun),0.),900.)*30.;
        if(uHeat>0.){ float tail=smoothstep(.6,-1.,vP.z); vec3 h=mix(vec3(.3,.5,1.),mix(vec3(1.,.7,.2),vec3(1.,.2,.05),smoothstep(.6,1.,uHeat)),smoothstep(.2,.6,uHeat)); c+=h*(tail*1.5+f*2.)*uHeat*3.; }
        gl_FragColor=vec4(min(c,vec3(60.)),1.); }`,
  });
}

let dropGeo;
// A teardrop two units long, its round head toward +z.
export function dropletGeometry() {
  if (dropGeo) return dropGeo;
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64, a = t * Math.PI;
    // NACA-like profile, tail at -1 and nose at +1
    const u = 1 - (1 - Math.cos(a)) / 2; // 1 at tail .. 0 at nose
    const r = 5 * 0.42 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
    pts.push(new THREE.Vector2(Math.max(0, r) * 1.9, (0.5 - u) * 2));
  }
  dropGeo = new THREE.LatheGeometry(pts, 64).rotateX(Math.PI / 2);
  dropGeo.computeVertexNormals();
  return dropGeo;
}
export function makeDrop(R, r, parent, holo = false) {
  const g = new THREE.Group(); parent?.add(g);
  const mat = holo ? glowMat(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float l=smoothstep(.7,1.,sin(vP.z*40.-uTime*3.)); float sw=exp(-abs(fract(vP.z*.5-uTime*.3)-.5)*20.);
    gl_FragColor=vec4(uC*(pow(f,2.)*1.6+l*.4+sw*1.+.25)*uA,1.); }`, cu(0x50a8ff, 1.6), { side: THREE.FrontSide }) : mirrorMat(R);
  const m = new THREE.Mesh(dropletGeometry(), mat); m.userData.ownMat = true; m.scale.setScalar(r); g.add(m); g.userData.mesh = m; g.userData.u = mat.uniforms;
  return g;
}

// ---------------------------------------------------------------- instancing
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = V3(), S = V3(), C = new THREE.Color(), W = new THREE.Color(1, 1, 1);
export class Swarm {
  constructor(parent, md, max, shadow = false) {
    this.max = max; this.n = 0; this.md = md;
    this.parts = md.parts.map(p => {
      let geo = p.geo;
      if (p.mat.userData.hull) {
        // each hull carries its own heat, seed and breach
        geo = new THREE.BufferGeometry(); geo.setIndex(p.geo.index); for (const k in p.geo.attributes) geo.setAttribute(k, p.geo.attributes[k]); geo.boundingSphere = p.geo.boundingSphere;
        this.H = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, max) * 4), 4).setUsage(THREE.DynamicDrawUsage);
        this.T = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, max) * 3), 3).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('iHull', this.H); geo.setAttribute('iHit', this.T);
      }
      const im = new THREE.InstancedMesh(geo, p.mat, Math.max(1, max)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; im.visible = false;
      if (!this.H) im.setColorAt(0, W); else im.userData.free = () => { for (const k in p.geo.attributes) geo.deleteAttribute(k); geo.setIndex(null); geo.dispose(); };
      im.castShadow = shadow && p.name !== 'glow'; im.receiveShadow = shadow && p.name !== 'glow';
      parent.add(im); return im;
    });
  }
  add(x, y, z, yaw, pitch, roll, s, tint = 1, g = tint, b = tint) {
    if (this.n >= this.max) return;
    E.set(pitch, yaw, roll); Q.setFromEuler(E); M4.compose(P.set(x, y, z), Q, S.setScalar(s));
    if (this.H) { const o = this.n * 4, H = this.H.array; H[o] = 0; H[o + 1] = 0.37; H[o + 2] = 0; H[o + 3] = 1; this.parts[0].setMatrixAt(this.n++, M4); return; }
    C.setRGB(tint, g, b);
    for (const im of this.parts) { im.setMatrixAt(this.n, M4); im.setColorAt(this.n, C); }
    this.n++;
  }
  // A hull with its own state. `sz` stretches it along its length.
  hull(x, y, z, yaw, pitch, roll, s, heat, seed, vary = 1, lit = 1, hx = 0, hy = 0, hz = -8, sz = 1) {
    if (this.n >= this.max) return;
    if (!this.H) return this.add(x, y, z, yaw, pitch, roll, s, 1 + heat * 4, 1 + heat * 0.5, 1 - heat * 0.6);
    E.set(pitch, yaw, roll); Q.setFromEuler(E); M4.compose(P.set(x, y, z), Q, S.set(s, s, s * sz));
    const o = this.n * 4, H = this.H.array, T = this.T.array, k = this.n * 3;
    H[o] = heat; H[o + 1] = seed; H[o + 2] = vary; H[o + 3] = lit; T[k] = hx; T[k + 1] = hy; T[k + 2] = hz;
    this.parts[0].setMatrixAt(this.n++, M4);
  }
  done() {
    for (const im of this.parts) {
      im.count = this.n; im.visible = this.n > 0; if (!this.n) continue;
      for (const a of this.H ? [im.instanceMatrix, this.H, this.T] : [im.instanceMatrix, im.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    }
    this.n = 0;
  }
}

// ---------------------------------------------------------------- waymarks
let gateGeo;
export function makeGate(color, r) {
  gateGeo ||= new THREE.RingGeometry(0.7, 1.35, 96, 1);
  const m = glowMat(`void main(){ float r=length(vP.xy), d=abs(r-1.), an=atan(vP.y,vP.x)/6.2832;
    float core=exp(-d*60.)*2., glow=exp(-d*10.)*.35;
    float seg=step(.25,fract(an*8.+uTime*.05));
    float ticks=step(.8,fract(an*32.-uTime*.04))*exp(-abs(r-1.12)*50.)*.7;
    gl_FragColor=vec4(mix(uC,vec3(1.),min(core*.4,1.))*(core*(.5+.5*seg)+glow+ticks)*uA*(1.-smoothstep(1.25,1.35,r)),1.); }`, cu(color, 1));
  const o = new THREE.Mesh(gateGeo, m); o.userData.ownMat = true; o.scale.setScalar(r); o.renderOrder = 13;
  return o;
}
export const shellMat = (c, a = 1) => glowMat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vUv*vec2(6.,3.)+uTime*.05).r; gl_FragColor=vec4(uC*pow(f,3.)*(.6+.8*n)*uA,1.); }', cu(c, a), { side: THREE.FrontSide });

// A camera-facing ribbon through a list of points: the silver dragon.
export class Trail {
  constructor(parent, max = 64, color = 0xffa050, width = 10, { dragon = false, gain = 2 } = {}) {
    this.max = max; this.pts = []; this.width = width; this.dragon = dragon;
    const g = this.g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv);
    const I = []; for (let i = 0; i < max - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I);
    this.mesh = own(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...cu(color, gain), tNoise: { value: noiseTexture() }, uTime: U.uTime, uDr: { value: dragon ? 1 : 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uA,uTime,uDr; uniform sampler2D tNoise; varying vec2 vUv;
        void main(){ float y=vUv.y*2.-1., u=vUv.x, k=1.-u, x=abs(y);
          float n=texture2D(tNoise,vec2(u*2.-uTime*.3,vUv.y*.6)).r, n2=texture2D(tNoise,vec2(u*6.+uTime*.2,vUv.y*2.5)).g;
          // filaments that wander apart as the wake ages
          float wob=(n-.5)*1.2*u; float xx=abs(y+wob*.6);
          float core=exp(-xx*xx*(60.+u*40.))*(1.-u*.6);
          float fil=pow(texture2D(tNoise,vec2(u*1.5-uTime*.15,vUv.y*5.+wob)).b,3.)*3.;
          float body=exp(-xx*xx*5.)*(.25+n2*.9+fil*.6);
          vec3 c=mix(uC,vec3(1.,.35,.12),smoothstep(.35,1.,u)*(.4+.5*uDr));
          vec3 o=c*body*(.5+.7*uDr)+mix(uC,vec3(1.),.75)*core*1.6;
          gl_FragColor=vec4(o*k*k*uA*smoothstep(1.,.7,x),1.); }` }), parent, 19);
    this.mesh.frustumCulled = false;
  }
  push(x, y, z, life = 1.5, corner = false) {
    const a = this.pts[0], b = this.pts[1];
    // straight runs need only their ends, so long wakes keep their corners
    if (a && b && !a.corner && b.t < 0.3) {
      const ux = a.x - b.x, uy = a.y - b.y, uz = a.z - b.z, vx = x - a.x, vy = y - a.y, vz = z - a.z, l = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
      if (l < 1e-6 || (ux * vx + uy * vy + uz * vz) / l > 0.995) { a.x = x; a.y = y; a.z = z; a.t = 0; a.corner = corner; return; }
    }
    this.pts.unshift({ x, y, z, t: 0, life, corner }); if (this.pts.length > this.max) this.pts.pop();
  }
  update(dt, cam) {
    for (const p of this.pts) p.t += dt;
    while (this.pts.length && this.pts.at(-1).t > this.pts.at(-1).life) this.pts.pop();
    const n = this.pts.length; this.mesh.visible = n > 1; if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(n - 1, i + 1)], u = Math.min(1, p.t / p.life);
      D.set(b.x - a.x, b.y - a.y, b.z - a.z); P.set(cam.x - p.x, cam.y - p.y, cam.z - p.z);
      const dist = P.length(); S.crossVectors(D, P).normalize().multiplyScalar(Math.max(this.width * (this.dragon ? 0.6 + u * 3 : 0.5 + u * 1.4), dist * 0.005));
      this.pos.setXYZ(i * 2, p.x - S.x, p.y - S.y, p.z - S.z); this.pos.setXYZ(i * 2 + 1, p.x + S.x, p.y + S.y, p.z + S.z);
      this.uv.setXY(i * 2, u, 0); this.uv.setXY(i * 2 + 1, u, 1);
    }
    this.pos.needsUpdate = this.uv.needsUpdate = true; this.g.setDrawRange(0, (n - 1) * 6);
  }
}
const D = V3();

// Soft billboards of glowing gas, fixed in the world.
export function nebula(parent, list, color, a = 0.2) {
  const g = new THREE.InstancedBufferGeometry(), n = list.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('c', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(q => [q[0], q[1], q[2], q[3]])), 4));
  g.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q, i) => [i * 0.37, q[4] ?? 1])), 2)); g.instanceCount = n;
  const m = own(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(color, a), tNoise: { value: noiseTexture() }, uTime: U.uTime },
    vertexShader: `attribute vec4 c; attribute vec2 k; varying vec2 vUv; varying vec2 vK; varying float vF;
      void main(){ vUv=position.xy; vK=k; vec4 mv=viewMatrix*modelMatrix*vec4(c.xyz,1.); vF=smoothstep(c.w*.3,c.w*1.5,-mv.z); mv.xy+=position.xy*c.w; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uA,uTime; uniform sampler2D tNoise; varying vec2 vUv; varying vec2 vK; varying float vF;
      void main(){ float r=length(vUv); if(r>1.) discard; float n=texture2D(tNoise,vUv*.35+vK.x+uTime*.004).r*.65+texture2D(tNoise,vUv*.9+vK.x*1.7).g*.35;
        float a=smoothstep(.25,.85,n*(1.2-r))*(1.-r); gl_FragColor=vec4(uC*a*uA*vF*vK.y,1.); }` }), parent, 7);
  m.frustumCulled = false; return m;
}

// A field of points of light.
export function points(parent, P, { color = 0xffffff, size = 200, a = 1.5, colors, max = 20 } = {}) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: !!colors,
    uniforms: { ...cu(color, a), uTime: U.uTime, uS: { value: size }, uM: { value: max } },
    vertexShader: `uniform float uTime,uS,uM; varying float vA; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5);
      vA=.7+.3*sin(uTime*(1.+s*2.)+s*40.); vC=vec3(1.);
      #ifdef USE_COLOR
      vC=color;
      #endif
      float px=uS*(.5+s)/max(-mv.z,.1); vA*=clamp(px,0.,1.); gl_PointSize=clamp(px,1.,uM); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform vec3 uC; uniform float uA; varying float vA; varying vec3 vC; void main(){ float d=max(1.-length(gl_PointCoord-.5)*2.,0.); gl_FragColor=vec4(uC*vC*uA*vA*d*d,1.); }' }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = 9; parent.add(m); return m;
}
