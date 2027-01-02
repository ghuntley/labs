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
export const MIRROR = { tCube: { value: null }, tStars: { value: null }, uSpace: { value: 0 }, uGain: { value: 1 },
  uRanks: { value: new THREE.Vector4(0, 0, -1, 0) }, // direction of the reflected fleet and its strength
  uFire: { value: 0 }, uSkyM: { value: new THREE.Matrix3() } };
export async function loadProps() { MIRROR.tStars.value = await tex('tex/stars.webp', { clampV: true }); }

const MV = 'varying vec3 vN; varying vec3 vW; varying vec3 vP; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }';
export function mirrorMat(R) {
  return new THREE.ShaderMaterial({
    uniforms: { ...MIRROR, uSun: { value: R.sunDir }, uHeat: { value: 0 }, uTint: { value: new THREE.Color(0.95, 0.96, 0.98) }, uTime: U.uTime },
    vertexShader: MV,
    fragmentShader: `uniform samplerCube tCube; uniform sampler2D tStars; uniform float uSpace,uGain,uHeat,uTime,uFire; uniform vec3 uSun,uTint; uniform vec4 uRanks; uniform mat3 uSkyM; varying vec3 vN; varying vec3 vW; varying vec3 vP;
      float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
      vec3 halo(float u){ return mix(mix(vec3(.25,.45,1.),vec3(1.,.72,.2),smoothstep(.1,.5,u)),vec3(1.,.18,.04),smoothstep(.5,.95,u)); }
      void main(){ vec3 n=normalize(vN), v=normalize(vW-cameraPosition), r=reflect(v,n);
        vec3 c=min(textureCube(tCube,r).rgb,vec3(12.));
        if(uSpace>0.){ vec3 m=normalize(uSkyM*r); vec2 mu=vec2(atan(m.z,m.x)/6.2832+.5,.5+asin(clamp(m.y,-1.,1.))/3.14159);
          vec3 st=textureLod(tStars,mu,1.).rgb; c+=st*st*2.5*uSpace;
          { vec2 g=mu*vec2(240.,120.), id=floor(g); float h=h21(id); vec2 o=(vec2(h21(id+7.1),h21(id+3.3))-.5)*.5; float px=min(length(fwidth(g)),.5);
            float d=length(fract(g)-.5-o); c+=vec3(.85,.9,1.)*step(.86,h)*exp(-d*d/max(.006,px*px*.6))*(h-.86)*30.*min(1.,.012/max(px*px,.012))*uSpace; }
          // a broad, dim surround so that the form reads against black
          float up=r.y; c+=(vec3(.05,.065,.1)*smoothstep(-.3,1.,up)+vec3(.07,.05,.04)*smoothstep(.1,1.,-up)+vec3(.35,.42,.55)*exp(-abs(up-.3)*14.)*.4)*uSpace;
          // the ranks of the fleet, a wall of small lights
          if(uRanks.w>0.){ vec3 F=uRanks.xyz, T=normalize(cross(F,vec3(0,1,0))), B=cross(T,F); float z=dot(r,F);
            if(z>.05){ vec2 q=vec2(dot(r,T),dot(r,B))/z; vec2 g=q*vec2(14.,16.); vec2 id=floor(g), f=fract(g)-.5;
              float inside=step(abs(id.x),50.)*step(abs(id.y),10.); float h=h21(id);
              float px=length(fwidth(g)); float d=length(f); float pt=exp(-d*d/max(.004,px*px*.5))*min(1.,.02/max(px*px,.02)+.15);
              vec3 lc=mix(vec3(.7,.82,1.),vec3(1.,.5,.2),step(1.-uFire,h)*uFire*1.5+uFire*.3);
              c+=lc*pt*inside*(2.+3.*h)*uRanks.w; } } }
        float f=pow(1.-clamp(dot(-v,n),0.,1.),5.);
        c*=mix(uTint,vec3(1.),f)*uGain;
        float sd=max(dot(r,uSun),0.); c+=vec3(1.,.96,.9)*(pow(sd,2500.)*40.+pow(sd,200.)*.6);
        if(uHeat>0.){ float tail=smoothstep(-.2,-1.,vP.z); float ph=fract(uTime*2.5), life=(1.-ph)*(1.-ph);
          vec3 h=halo(ph);
          c+=h*(tail*tail*2.5+pow(1.-clamp(dot(-v,n),0.,1.),2.5)*.8)*(.25+life)*min(1.,uHeat*2.5); }
        gl_FragColor=vec4(min(c,vec3(60.)),1.); }`,
  });
}

let dropGeo;
// A teardrop two units long, its round head toward +z.
export function dropletGeometry() {
  if (dropGeo) return dropGeo;
  const NU = 96, NV = 128, P = [], N = [], I = [];
  // radius along the axis, u = 0 at the nose and 1 at the tail: a round head drawn out to a fine point
  const rad = u => 1.12 * Math.sqrt(Math.max(u, 0)) * Math.pow(Math.max(1 - u, 0), 1.15) * (1 - 0.2 * u);
  for (let i = 0; i <= NU; i++) {
    const u = (1 - Math.cos(i / NU * Math.PI)) / 2, r = rad(u), e = 1e-4, dr = (rad(Math.min(1, u + e)) - rad(Math.max(0, u - e))) / (Math.min(1, u + e) - Math.max(0, u - e));
    // surface (r, z = 1 - 2u): normal (2, dr) in (radial, z)
    let nr = 2, nz = dr; if (i === 0) { nr = 0; nz = 1; } const l = Math.hypot(nr, nz); nr /= l; nz /= l;
    for (let j = 0; j <= NV; j++) { const a = j / NV * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(c * r, s * r, 1 - 2 * u); N.push(c * nr, s * nr, nz); }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dropGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const uv = new Float32Array(P.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = (i % (NV + 1)) / NV; uv[i * 2 + 1] = Math.floor(i / (NV + 1)) / NU; }
  dropGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); dropGeo.setIndex(I);
  return dropGeo;
}

// A halo leaves the tail two or three times a second, swelling from blue through gold to red.
let haloGeo;
function halos(u) {
  if (!haloGeo) {
    haloGeo = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(2, 2);
    haloGeo.index = base.index; haloGeo.setAttribute('position', base.attributes.position);
    haloGeo.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1)); haloGeo.instanceCount = 2;
  }
  const m = new THREE.Mesh(haloGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uHeat: u.uHeat, uTime: U.uTime },
    vertexShader: `attribute float k; uniform float uTime,uHeat; varying vec2 vQ; varying float vU,vK; varying mat2 vM;
      void main(){ float t=uTime*2.5; vU=fract(t+k*.5); vK=k; vQ=position.xy*1.8;
        float sc=length(modelMatrix[0].xyz), s=(.08+.72*pow(vU,.75))*sc;
        vec3 ax=normalize(mat3(modelViewMatrix)*vec3(0,0,1)); vec4 mv=modelViewMatrix*vec4(0,0,-1.02-vU*.35,1.);
        // the ring lies across the axis, but never quite edge-on
        vec2 d=length(ax.xy)>.01?normalize(ax.xy):vec2(1,0); float sq=max(abs(ax.z),.45);
        vM=mat2(d.x/sq,-d.y,d.y/sq,d.x);
        mv.xy+=position.xy*s*1.8; gl_Position=projectionMatrix*mv; if(uHeat<=.01) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `uniform float uHeat; varying vec2 vQ; varying float vU,vK; varying mat2 vM;
      void main(){ float r=length(vM*vQ), w=.07+.16*vU, e=(r-1.)/w;
        vec3 c=mix(mix(vec3(.2,.45,1.),vec3(1.,.7,.18),smoothstep(.12,.5,vU)),vec3(1.,.16,.03),smoothstep(.5,.9,vU));
        float core=exp(-e*e), soft=exp(-abs(r-1.)*3.5)*.35+exp(-r*r*1.5)*.12;
        float fade=(1.-vU)*(1.-vU)*smoothstep(0.,.06,vU)*smoothstep(1.8,1.3,length(vQ))*min(1.,uHeat*3.)*(vK>.5?.45:1.);
        gl_FragColor=vec4((c*(core*3.+soft*1.5)+vec3(1.)*core*core*(1.-vU)*1.5)*fade,1.); }` }));
  m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = 20; return m;
}
export function makeDrop(R, r, parent, holo = false) {
  const g = new THREE.Group(); parent?.add(g);
  const mat = holo ? glowMat(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float l=smoothstep(.7,1.,sin(vP.z*40.-uTime*3.)); float sw=exp(-abs(fract(vP.z*.5-uTime*.3)-.5)*20.);
    gl_FragColor=vec4(uC*(pow(f,2.)*1.6+l*.4+sw*1.+.25)*uA,1.); }`, cu(0x50a8ff, 1.6), { side: THREE.FrontSide }) : mirrorMat(R);
  const m = new THREE.Mesh(dropletGeometry(), mat); m.userData.ownMat = true; m.scale.setScalar(r); g.add(m); g.userData.mesh = m; g.userData.u = mat.uniforms;
  if (!holo) m.add(halos(mat.uniforms));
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
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); this.fd = new THREE.BufferAttribute(new Float32Array(max * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('fade', this.fd);
    const I = []; for (let i = 0; i < max - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I);
    this.mesh = own(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...cu(color, gain), tNoise: { value: noiseTexture() }, uTime: U.uTime, uDr: { value: dragon ? 1 : 0 } },
      vertexShader: 'attribute float fade; varying vec2 vUv; varying float vFd; void main(){ vUv=uv; vFd=fade; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uA,uTime,uDr; uniform sampler2D tNoise; varying vec2 vUv; varying float vFd;
        void main(){ float y=vUv.y*2.-1., u=vUv.x, k=1.-u, x=abs(y);
          float n=texture2D(tNoise,vec2(u*2.-uTime*.3,vUv.y*.6)).r, n2=texture2D(tNoise,vec2(u*6.+uTime*.2,vUv.y*2.5)).g;
          // filaments that wander apart as the wake ages
          float wob=(n-.5)*1.2*u; float xx=abs(y+wob*.6);
          float core=exp(-xx*xx*(60.+u*40.))*(1.-u*.6);
          float fil=pow(texture2D(tNoise,vec2(u*1.5-uTime*.15,vUv.y*5.+wob)).b,3.)*3.;
          float body=exp(-xx*xx*5.)*(.25+n2*.9+fil*.6);
          vec3 c=mix(uC,vec3(1.,.35,.12),smoothstep(.35,1.,u)*(.4+.5*uDr));
          vec3 o=c*body*(.5+.7*uDr)+mix(uC,vec3(1.),.75)*core*1.6;
          gl_FragColor=vec4(o*k*k*uA*vFd*smoothstep(1.,.7,x),1.); }` }), parent, 19);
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
      const dist = P.length(), w = Math.min(Math.max(this.width * (this.dragon ? 0.6 + u * 3 : 0.5 + u * 1.4), dist * 0.005), dist * 0.12); D.normalize(); P.normalize();
      const fd = Math.min(1, Math.max(0, (dist - this.width * 2) / (this.width * 10))) * Math.min(1, (1 - Math.abs(D.dot(P))) * 6 + 0.15); this.fd.setX(i * 2, fd); this.fd.setX(i * 2 + 1, fd);
      S.crossVectors(D, P).normalize().multiplyScalar(w);
      this.pos.setXYZ(i * 2, p.x - S.x, p.y - S.y, p.z - S.z); this.pos.setXYZ(i * 2 + 1, p.x + S.x, p.y + S.y, p.z + S.z);
      this.uv.setXY(i * 2, u, 0); this.uv.setXY(i * 2 + 1, u, 1);
    }
    this.pos.needsUpdate = this.uv.needsUpdate = this.fd.needsUpdate = true; this.g.setDrawRange(0, (n - 1) * 6);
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
