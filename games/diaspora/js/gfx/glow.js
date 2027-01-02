// Luminous things: beams, halos, stars, worlds and galaxies.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';
import { tex } from './assets.js';
import { rng } from '../util.js';

export const VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW; void main(){ vUv=uv; vP=position; vW=(modelMatrix*vec4(position,1.)).xyz; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
export const HEAD = `uniform float uTime, uPulse, uA, uK; uniform sampler2D tNoise; uniform vec3 uC, uC2; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW;
float nz(vec2 p){ return texture2D(tNoise,p).r; }
float nz3(vec3 p){ vec3 w=abs(normalize(p+1e-4)); w*=w; w/=w.x+w.y+w.z; return texture2D(tNoise,p.yz).r*w.x+texture2D(tNoise,p.zx).g*w.y+texture2D(tNoise,p.xy).b*w.z; }
float facing(){ return abs(dot(normalize(vN),normalize(vV))); }
`;
export const cu = (c, a = 1, c2 = c, k = 0) => ({ uC: { value: new THREE.Color(c) }, uC2: { value: new THREE.Color(c2) }, uA: { value: a }, uK: { value: k } });
export function glowMat(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, ...cu(0xffffff), ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: HEAD + frag, ...extra });
}
export const solidMat = (frag, uniforms, extra = {}) => glowMat(frag, uniforms, { transparent: false, depthWrite: true, blending: THREE.NormalBlending, side: THREE.FrontSide, ...extra });
export const beamMaterial = (color, a) => glowMat(`void main(){ float f=facing(); float n=nz(vec2(vUv.x*2.,vUv.y*.3-uTime*.02));
  float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.8,1.,vUv.y))*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));
export const haloMat = (color, a = 1, p = 3) => glowMat(`void main(){ gl_FragColor=vec4(uC*pow(facing(),${p.toFixed(1)})*uA,1.); }`, cu(color, a), { side: THREE.FrontSide });
export const rimMat = (color, a = 1, p = 2.5) => glowMat(`void main(){ gl_FragColor=vec4(uC*pow(1.-facing(),${p.toFixed(1)})*uA,1.); }`, cu(color, a), { side: THREE.FrontSide });

export function own(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; m.position.set(x, y, z); parent.add(m); return m;
}
export function dispose(root) {
  root.traverse(o => {
    if (o.userData.own) o.geometry.dispose();
    if (o.userData.ownMat) o.material.dispose();
    if (o.userData.tex) o.userData.tex.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  root.removeFromParent();
}
// A camera-facing glow that keeps its size in the world.
export function flare(parent, color, r, a = 1) {
  const m = own(parent, new THREE.PlaneGeometry(2, 2), glowMat(`void main(){ vec2 p=vUv*2.-1.; float d=length(p); float g=exp(-d*5.)*.8+exp(-d*18.)*2.;
    float s=exp(-abs(p.y)*60.)*exp(-abs(p.x)*3.)*.5+exp(-abs(p.x)*60.)*exp(-abs(p.y)*4.)*.3; gl_FragColor=vec4(uC*(g+s)*uA*(1.-smoothstep(.8,1.,d)),1.); }`, cu(color, a),
  { vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW; void main(){ vUv=uv; vP=position; vN=vec3(0.,0.,1.); vV=vN; vW=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vec4 mv=viewMatrix*vec4(vW,1.); mv.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*mv; }' }));
  m.scale.setScalar(r); m.frustumCulled = false; m.renderOrder = 14; return m;
}

// A star with a boiling surface and a corona.
export function makeStar(parent, r, color, a = 1) {
  const g = new THREE.Group(); parent.add(g);
  const c2 = new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), 0.6);
  const body = own(g, new THREE.SphereGeometry(r, 40, 24), solidMat(`void main(){ float n=nz3(normalize(vP)*.6+vec3(0.,uTime*.02,0.)), m=nz3(normalize(vP)*1.7-vec3(uTime*.03));
    float f=facing(); gl_FragColor=vec4(mix(uC*.8,uC2*1.6,smoothstep(.3,.8,n*.6+m*.5))*(.5+f)*2.2*uA,1.); }`, cu(color, a, c2)));
  own(g, new THREE.SphereGeometry(r * 1.8, 32, 20), haloMat(color, 1.6 * a, 4), 0, 0, 0).renderOrder = 6;
  flare(g, color, r * 6, 0.5 * a);
  g.userData.body = body;
  return g;
}

export const planetTex = e => (e.tex === 'world' ? ['tex/world.webp'] : [`tex/${e.tex}.webp`, ...(e.clouds ? ['tex/earthclouds.webp'] : [])]);
export async function loadPlanetTex(e) { return Promise.all(planetTex(e).map(n => tex(n, { srgb: !/cloud|world/.test(n), clampV: true }))); }

// A world lit by the sun. Invented worlds are coloured from a baked height field.
export function makePlanet(parent, e, maps, sunDir) {
  const g = new THREE.Group(); parent.add(g);
  const inv = e.tex === 'world';
  const u = { tMap: { value: maps[0] }, tC: { value: maps[1] || maps[0] }, uSun: { value: sunDir }, uTime: U.uTime, uK: { value: new THREE.Vector4(e.clouds ? 1 : 0, e.rust || 0, e.sea ?? 0.5, e.lava || 0) },
    uAt: { value: new THREE.Color(e.atmo ?? 0x4080ff) }, u1: { value: new THREE.Color(e.c1 ?? 0) }, u2: { value: new THREE.Color(e.c2 ?? 0) }, u3: { value: new THREE.Color(e.c3 ?? 0) } };
  const m = own(g, new THREE.SphereGeometry(e.r, 64, 40), new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${inv ? '#define INV' : ''}
      uniform sampler2D tMap,tC; uniform vec3 uSun,uAt,u1,u2,u3; uniform float uTime; uniform vec4 uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 n=normalize(vN), v=normalize(vV); float d=dot(n,uSun); float lit=smoothstep(-.12,.5,d);
        vec3 t=texture2D(tMap,vUv).rgb, col, em=vec3(0.); float sea=0., cl=0.;
        #ifdef INV
        float h=t.r; sea=1.-smoothstep(uK.z-.01,uK.z+.01,h);
        vec3 land=mix(u2,u3,smoothstep(uK.z,1.,h))*(.7+.6*t.g);
        col=mix(land,u1*(.6+.8*smoothstep(0.,uK.z,h))*(.8+.4*t.g),sea);
        if(uK.w>0.){ float hot=sea*(.6+.8*t.g)+t.b*(1.-sea)*.8; em=mix(u1,vec3(1.,.8,.4),smoothstep(.8,1.4,hot))*hot*1.4*uK.w; col*=1.-sea; sea=0.; }
        #else
        col=t*1.3; cl=texture2D(tC,vUv+vec2(uTime*.003,0.)).r*uK.x; sea=step(t.r*1.2,t.b)*uK.x;
        if(uK.y>0.){ float l=dot(col,vec3(.33)); col=mix(col,vec3(.9,.42,.2)*(.35+l*1.6),uK.y*.85); }
        col=mix(col,mix(vec3(1.),vec3(.85,.5,.3),uK.y),cl*.85);
        #endif
        vec3 o=col*lit*1.8+col*.015+em+vec3(1.,.9,.8)*pow(max(dot(reflect(-uSun,n),v),0.),40.)*sea*(1.-cl)*.8;
        float f=pow(1.-clamp(dot(n,v),0.,1.),2.5); o+=uAt*f*(.15+lit+uK.w*.6)*1.3;
        gl_FragColor=vec4(o,1.); }` }));
  m.rotation.set(0.3, 2.5, 0.15);
  const halo = own(g, new THREE.SphereGeometry(e.r * 1.07, 48, 24), glowMat('void main(){ gl_FragColor=vec4(uC*pow(facing(),2.4)*uA,1.); }', cu(e.atmo ?? 0x4080ff, 2.4), { side: THREE.BackSide }));
  halo.renderOrder = 4;
  g.userData.body = m;
  return g;
}

export async function makeGalaxy(parent, r, mono, a = 1) {
  const t = await tex('tex/galaxy.webp', { srgb: false, repeat: false });
  const m = own(parent, new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), glowMat(`uniform sampler2D tG; void main(){ vec3 g=texture2D(tG,vUv).rgb; g*=g;
    vec3 c=uK>.5 ? vec3(g.r*1.6+g.g*3.+g.b) : vec3(.6,.7,1.)*g.r*1.6+vec3(1.,.75,.45)*g.g*3.+vec3(1.,.4,.6)*g.b*1.5;
    gl_FragColor=vec4(c*uA,1.); }`, { ...cu(0xffffff, a, 0xffffff, mono ? 1 : 0), tG: { value: t } }));
  m.renderOrder = 3; return m;
}

// Twinkling points.
export function points(parent, P, color, size = 160, a = 1.5, colors) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (colors) g.setAttribute('col', new THREE.BufferAttribute(colors, 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(color, a), uTime: U.uTime, uS: { value: size } },
    vertexShader: `${colors ? 'attribute vec3 col;' : ''} uniform float uTime,uS; uniform vec3 uC; varying float vA; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5);
      vA=.7+.3*sin(uTime*(1.+s*2.)+s*40.); vA*=smoothstep(uS*.02,uS*.12+3.,-mv.z); vC=${colors ? 'col' : 'uC'}; gl_PointSize=clamp(uS*(.4+s)/max(-mv.z,1.),1.,32.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform float uA; varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*uA*vA*pow(max(1.-d,0.),2.),1.); }' }));
  pts.userData.own = pts.userData.ownMat = true; pts.frustumCulled = false; parent.add(pts); return pts;
}

// Glowing lines with real thickness, built from camera-facing strips.
export class Lines {
  constructor(max = 2000) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.A = mk('la', 3); this.B = mk('lb', 3); this.C = mk('lc', 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 1 }, uTime: U.uTime, uRun: { value: 0 }, uSoft: { value: 0 } },
      vertexShader: `attribute vec3 la, lb; attribute vec4 lc; varying vec4 vC; varying vec2 vQ; varying float vS;
        void main(){ vec3 a=(modelViewMatrix*vec4(la,1.)).xyz, b=(modelViewMatrix*vec4(lb,1.)).xyz;
          if(a.z>-.2&&b.z<-.2) a=mix(a,b,(-.2-a.z)/(b.z-a.z)); if(b.z>-.2&&a.z<-.2) b=mix(b,a,(-.2-b.z)/(a.z-b.z));
          vec3 p=mix(a,b,position.x);
          vec3 d=normalize(b-a+1e-5), s=normalize(cross(d,normalize(p))+1e-5);
          float sc=length(modelMatrix[0].xyz), w=max(lc.w*sc,-p.z*.0012);
          vC=vec4(lc.rgb*min(1.,lc.w*sc/w+.3),1.); vQ=position.xy; vS=fract(dot(la,vec3(.13,.71,.37)));
          p+=s*position.y*w; gl_Position=projectionMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uA,uTime,uRun,uSoft; varying vec4 vC; varying vec2 vQ; varying float vS;
        void main(){ float e=1.-abs(vQ.y); float run=mix(1.,.5+2.*pow(.5+.5*sin(vQ.x*6.-uTime*4.+vS*40.),8.),uRun); gl_FragColor=vec4(vC.rgb*(e*e+.6*(1.-uSoft)*smoothstep(.6,1.,e))*uA*run,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.userData.own = this.mesh.userData.ownMat = true;
    g.instanceCount = 0;
  }
  clear() { this.n = 0; return this; }
  seg(ax, ay, az, bx, by, bz, c, w = 0.02, k = 1) {
    if (this.n >= this.max) return this; const i = this.n++;
    const A = this.A.array, B = this.B.array, C = this.C.array;
    A[i * 3] = ax; A[i * 3 + 1] = ay; A[i * 3 + 2] = az; B[i * 3] = bx; B[i * 3 + 1] = by; B[i * 3 + 2] = bz;
    C[i * 4] = c.r * k; C[i * 4 + 1] = c.g * k; C[i * 4 + 2] = c.b * k; C[i * 4 + 3] = w; return this;
  }
  // f(t) -> [x, y, z]
  path(n, f, c, w, k = 1) { let p = f(0); for (let i = 1; i <= n; i++) { const q = f(i / n); this.seg(p[0], p[1], p[2], q[0], q[1], q[2], c, w, k); p = q; } return this; }
  circle(cx, cy, cz, r, c, w, k = 1, n = 64, flat = false) { return this.path(n, t => { const a = t * 6.2832; return flat ? [cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r] : [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz]; }, c, w, k); }
  done() { this.g.instanceCount = this.n; for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } return this.mesh; }
}

// A web of nodes joined to their neighbours.
export function webLines(n, r, color, seed = 1, tree = false) {
  const R = rng(seed * 7 + 3), L = new Lines(n * 4), P = [], c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    if (tree) { const lv = Math.floor(Math.log2(i + 1)), k = i + 1 - 2 ** lv, w = 2 ** lv; P.push([(k + 0.5) / w * 2 * r - r + R.range(-2, 2), r * 0.6 - lv * r * 0.18, R.range(-r, r) * 0.3]); if (i) L.seg(...P[i], ...P[(i - 1) >> 1], c, r * 0.004, 0.8); continue; }
    const u = R() * 2 - 1, a = R() * 6.283, d = r * (0.5 + 0.5 * R()), s = Math.sqrt(1 - u * u); P.push([Math.cos(a) * s * d, u * d * 0.8, Math.sin(a) * s * d]);
  }
  if (!tree) P.forEach((p, i) => { P.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), j]).sort((a, b) => a[0] - b[0]).slice(1, 4).forEach(([, j]) => { if (j > i || R() < 0.3) L.seg(...p, ...P[j], c, r * 0.003, 0.7); }); });
  const g = new THREE.Group(); g.add(L.done()); L.mesh.material.uniforms.uRun.value = 1;
  points(g, new Float32Array(P.flat()), color, r * 14, 3);
  return g;
}
