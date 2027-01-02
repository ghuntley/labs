// Things made of light: the projections of ConSensus, flight gates, hazards and markers.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';
import { screenMat } from './extras.js';
import { rng } from '../util.js';

const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime, uSeed, uWob;
void main(){ vUv=uv; vec3 p=position;
  if(uWob>0.){ vec3 q=p*3.+uSeed; p+=normal*uWob*(sin(q.x*1.7+uTime*2.1)*sin(q.y*2.3-uTime*1.7)+.5*sin(q.z*4.1+q.x*3.+uTime*3.)); }
  vP=p; vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const HEAD = `uniform float uTime, uPulse, uA, uSeed; uniform sampler2D tNoise; uniform vec3 uC, uC2; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
float nz(vec2 p){ return texture2D(tNoise,p).r; }
float fbm3(vec3 p){ vec3 w=abs(normalize(p+1e-4)); w*=w; w/=w.x+w.y+w.z; return texture2D(tNoise,p.yz).r*w.x+texture2D(tNoise,p.zx).g*w.y+texture2D(tNoise,p.xy).b*w.z; }
`;
export function mat(frag, c, c2 = c, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, uC: { value: new THREE.Color(c) }, uC2: { value: new THREE.Color(c2) }, uA: { value: o.a ?? 1 }, uSeed: { value: o.seed ?? 0 }, uWob: { value: o.wob ?? 0 }, ...(o.u || {}) },
    vertexShader: VERT, fragmentShader: HEAD + frag, transparent: true, depthWrite: false, depthTest: o.depth ?? true, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending, side: o.side ?? THREE.FrontSide,
  });
}
const mesh = (parent, geo, m, order = 12, own = true) => { const o = new THREE.Mesh(geo, m); o.userData.own = own; o.userData.ownMat = true; o.renderOrder = order; parent.add(o); return o; };
export function drop(o) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); o.removeFromParent(); }
export function setAlpha(o, a) { o.traverse(c => { const u = c.material?.uniforms?.uA; if (u) { c.userData.a0 ??= u.value; u.value = c.userData.a0 * a; } else if (c.material?.isLineBasicMaterial) { c.userData.a0 ??= c.material.opacity; c.material.opacity = c.userData.a0 * a; } }); }

let GEO;
function geo() {
  if (GEO) return GEO;
  const quad = new THREE.PlaneGeometry(2, 2);
  GEO = { quad, ball: new THREE.IcosahedronGeometry(1, 4), soft: new THREE.SphereGeometry(1, 32, 20), ring: new THREE.TorusGeometry(1, 0.012, 6, 96),
    gate: new THREE.RingGeometry(0.7, 1.35, 96, 1), cone: new THREE.CylinderGeometry(1, 0.35, 1, 32, 1, true).translate(0, 0.5, 0), gem: new THREE.OctahedronGeometry(1, 0),
    taper: new THREE.CylinderGeometry(0.3, 1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), beam: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2) };
  return GEO;
}
const HALO = 'void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(mix(uC,uC2,f*f)*pow(f,3.)*uA,1.); }';
// The look of every projection: bright edges, scan lines, a slow sweep.
const HOLO = `void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float y=(vP.y+1.)*.5;
  float scan=.6+.4*sin(vP.y*90.-uTime*4.); float sweep=exp(-abs(fract(uTime*.3+uSeed)-y)*14.);
  gl_FragColor=vec4(mix(uC,uC2,f)*(pow(f,2.)*1.3+.08+sweep*.5)*scan*uA,1.); }`;
const holo = (c, c2 = c, a = 1) => mat(HOLO, c, c2, { a, side: THREE.DoubleSide });
function lines(parent, g, c, a = 0.6, i = 1.6) { const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false })); l.userData.own = l.userData.ownMat = true; l.renderOrder = 12; parent.add(l); return l; }
function dots(parent, P, c, size, a = 1.5) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(c) }, uA: { value: a }, uTime: U.uTime, uS: { value: size } },
    vertexShader: 'uniform float uTime,uS; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5); vA=.6+.4*sin(uTime*3.+s*40.); gl_PointSize=clamp(uS*(.6+s*.8)/max(-mv.z,.2),1.,14.); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*uA*vA*pow(max(1.-d,0.),1.5),1.); }' }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = 13; parent.add(m); return m;
}
const circle = (r, n = 64, dash = 0) => { const P = []; for (let i = 0; i < n; i++) { if (dash && i % dash === 0) continue; const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; P.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(b) * r, 0, Math.sin(b) * r); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g; };
// A model drawn as a cloud of its own vertices.
function cloudOf(md, max = 5000) {
  const P = []; let n = 0; for (const p of md.parts) n += p.geo.attributes.position.count;
  const step = Math.max(1, Math.floor(n / max));
  for (const p of md.parts) { const a = p.geo.attributes.position.array; for (let i = 0; i < a.length; i += 3 * step) P.push(a[i], a[i + 1], a[i + 2]); }
  return P;
}
const GLOBE = `uniform sampler2D tMap; void main(){ vec3 n=normalize(vN); float f=1.-abs(dot(n,normalize(vV)));
  vec3 t=texture2D(tMap,vUv).rgb; float scan=.7+.3*sin(vP.y*70.-uTime*3.);
  vec2 g=abs(fract(vUv*vec2(24.,12.))-.5); float grid=smoothstep(.46,.5,max(g.x,g.y))*.25;
  gl_FragColor=vec4((t*uC*2.+uC2*(pow(f,2.5)*.9+grid))*scan*uA,1.); }`;

export const HOLO_NEEDS = { ben: { tex: 'tex/ben.webp' }, herd: { tex: 'tex/ben.webp' }, cloak: { tex: 'tex/ben.webp' }, rorschach: { model: 'rorschachfar' } };

// Builds a projection about `r` in radius. Returns a group whose userData.tick(dt, t) keeps it moving.
export function makeHolo(kind, r, A = {}) {
  const G = geo(), o = new THREE.Group(), spin = new THREE.Group(), R = rng(kind.length * 31); o.add(spin);
  let tick = (dt) => { spin.rotation.y += dt * 0.2; };
  const base = new THREE.Group(); base.position.y = -r * 1.05; o.add(base);
  if (kind !== 'call') {
    lines(base, circle(r * 1.1), 0x60a0ff, 0.7); const d = lines(base, circle(r * 1.25, 64, 4), 0x60a0ff, 0.5); o.userData.dash = d;
    mesh(base, G.cone, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*f*f*(1.-vUv.y)*uA,1.); }', 0x4080ff, 0x4080ff, { a: 0.12, side: THREE.DoubleSide }), 11, false).scale.set(r, r * 1.4, r);
  }
  const globe = (s, c = 0xffa0a0, c2 = 0xff5040) => { const m = mesh(spin, G.soft, mat(GLOBE, c, c2, { a: 0.9, u: { tMap: { value: A.tex } } }), 12, false); m.scale.setScalar(s); m.rotation.z = 0.3; return m; };
  const panel = (x, y, z, w, h, c, k, ry = 0) => { const m = mesh(o, new THREE.PlaneGeometry(w, h), screenMat(c, k, R() * 10), 12); m.position.set(x, y, z); m.rotation.y = ry; return m; };
  switch (kind) {
    case 'ben': {
      globe(r * 0.5);
      for (let i = 0; i < 3; i++) { const c = lines(o, circle(r * (0.8 + i * 0.15), 80, 6), 0x80b0ff, 0.6); c.rotation.set(0.3 + i * 0.2, i, 0.2 * i); }
      const P = []; for (let i = 0; i < 60; i++) { const a = R() * 6.28, d = r * R.range(0.8, 1.1); P.push(Math.cos(a) * d, R.range(-0.05, 0.05) * r, Math.sin(a) * d); }
      dots(spin, P, 0x80c0ff, 12);
      break;
    }
    case 'herd': {
      globe(r * 0.5);
      const P = []; for (let i = 0; i < 900; i++) { const a = R() * 6.28, d = r * (0.62 + R() ** 2 * 0.6), e = R.range(-0.5, 0.5); P.push(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d); }
      const sw = dots(o, P, 0xffa050, 9, 1.2);
      tick = dt => { spin.rotation.y += dt * 0.15; sw.rotation.y -= dt * 0.35; };
      break;
    }
    case 'cloak': {
      globe(r * 0.55, 0xff9080, 0xff4030);
      // the flaw: a lens where the clouds fail to line up
      const flaw = mesh(o, G.soft, mat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float w=.5+.5*sin(f*30.-uTime*6.); gl_FragColor=vec4(uC*(pow(f,2.)+w*.2)*uA,1.); }', 0x80c0ff, 0x80c0ff, { a: 1 }), 13, false);
      flaw.scale.setScalar(r * 0.22);
      tick = (dt, t) => { spin.rotation.y += dt * 0.2; flaw.position.set(Math.cos(t * 0.5) * r * 0.85, Math.sin(t * 0.7) * r * 0.2, Math.sin(t * 0.5) * r * 0.85); };
      break;
    }
    case 'rorschach': {
      if (A.model) {
        const inner = new THREE.Group(); inner.scale.setScalar(r / 9); inner.rotation.x = 0.4; spin.add(inner);
        dots(inner, cloudOf(A.model), 0xff6040, 8, 1);
        for (const p of A.model.parts) { mesh(inner, p.geo, holo(0xff3020, 0xffa060, 0.5), 12, false); }
      }
      lines(o, circle(r * 1.3, 80, 5), 0x80b0ff, 0.6).rotation.x = 0.3;
      break;
    }
    case 'septum': {
      const P = []; for (let i = 0; i < 1400; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, k = 1 - d / r, w = a + k * 1.5; P.push(Math.cos(w) * d, Math.sin(w) * d, k * k * r * 0.4); }
      dots(spin, P, 0x60a0ff, 8, 1);
      for (let i = 0; i < 2; i++) { const b = mesh(spin, G.soft, holo(i ? 0xff4030 : 0xc080ff, 0xffffff, 1.2), 13, false); b.scale.setScalar(r * (i ? 0.14 : 0.18)); b.position.set((i ? 0.35 : -0.2) * r, (i ? -0.25 : 0.1) * r, -r * 0.2); }
      const rings = mesh(o, G.quad, mat('void main(){ vec2 p=vUv*2.-1.; float d=length(p); float w=pow(.5+.5*sin(d*40.-uTime*3.),6.)*(1.-smoothstep(.6,1.,d)); gl_FragColor=vec4(uC*w*.3*uA,1.); }', 0x60a0ff, 0x60a0ff, { side: THREE.DoubleSide }), 11, false); rings.scale.setScalar(r * 1.3);
      tick = (dt, t) => { spin.rotation.y = Math.sin(t * 0.4) * 0.6; rings.rotation.y = spin.rotation.y; };
      break;
    }
    case 'scrambler': case 'pens': {
      for (let i = 0; i < 3; i++) { const c = lines(o, circle(r * 1.05, 64, 8), kind === 'pens' ? 0xff5040 : 0x60c0ff, 0.6); c.rotation.set(i * 1.05, 0, i * 0.5); }
      if (kind === 'pens') { lines(o, new THREE.EdgesGeometry(new THREE.BoxGeometry(r * 1.7, r * 1.7, r * 1.7)), 0xff5040, 0.8); }
      o.userData.slot = spin;
      tick = dt => { spin.rotation.y += dt * 0.4; };
      break;
    }
    case 'catalogue': case 'feeds': case 'faces': case 'news': {
      const cols = { catalogue: [0x70c0ff, 0x90e0c0], feeds: [0x70c0ff, 0xffb060], faces: [0xff5040, 0xff9060], news: [0xff8060, 0x70c0ff] }[kind];
      const n = kind === 'faces' ? 12 : kind === 'news' ? 0 : 6, ps = [];
      for (let i = 0; i < n; i++) {
        const a = (i % (n / 2)) / (n / 2) * 6.283 + (i >= n / 2 ? 0.4 : 0), y = (i < n / 2 ? -0.35 : 0.4) * r;
        const m = mesh(spin, new THREE.PlaneGeometry(r * 0.8, r * 0.5), screenMat(cols[i % 2], i, i * 1.7), 12); m.position.set(Math.sin(a) * r, y, Math.cos(a) * r); m.rotation.y = a; ps.push(m);
      }
      if (kind === 'news') { // Earth under a grid of falling lights
        const P = []; for (let i = 0; i < 24; i++) for (let j = 1; j < 12; j++) { const a = i / 24 * 6.283, b = j / 12 * 3.1416; P.push(Math.cos(a) * Math.sin(b) * r * 0.6, Math.cos(b) * r * 0.6, Math.sin(a) * Math.sin(b) * r * 0.6); }
        dots(spin, P, 0xffa060, 12); mesh(spin, G.soft, holo(0x3060ff, 0x80c0ff, 0.8), 12, false).scale.setScalar(r * 0.5);
      } else mesh(o, G.gem, holo(cols[0], 0xffffff, 0.8), 12, false).scale.setScalar(r * 0.25);
      break;
    }
    case 'call': {
      const c = lines(o, circle(0.5, 64, 6), 0x60a0ff, 0.8); c.position.y = -r * 2.5 + 0.03;
      const col = mesh(o, G.cone, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float s=.7+.3*sin(vUv.y*80.-uTime*5.); gl_FragColor=vec4(uC*f*f*(1.-vUv.y)*s*uA,1.); }', 0x4080ff, 0x4080ff, { a: 0.25, side: THREE.DoubleSide }), 11, false);
      col.scale.set(0.6, 2, 0.6); col.position.y = -1.55;
      panel(0.75, 0.05, 0, 0.5, 0.32, 0x60a0ff, 0, -0.4);
      tick = dt => { c.rotation.y += dt; };
      break;
    }
    default: mesh(spin, G.gem, holo(0x60a0ff, 0xffffff), 12, false).scale.setScalar(r * 0.5);
  }
  o.userData.tick = (dt, t) => { tick(dt, t); if (o.userData.dash) o.userData.dash.rotation.y -= dt * 0.3; };
  return o;
}

// A gate to fly through: a bright core, turning ticks and chevrons.
export function makeGate(color, r) {
  const G = geo(), o = new THREE.Group(), c2 = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.7);
  const m = mat(`void main(){ float r=length(vP.xy), d=abs(r-1.), an=atan(vP.y,vP.x)/6.2832;
    float core=exp(-d*80.)*2.4, glow=exp(-d*10.)*.35;
    float seg=step(.25,fract(an*12.+uTime*.06))*exp(-abs(r-1.1)*70.)*1.2;
    float ticks=step(.85,fract(an*48.-uTime*.04))*exp(-abs(r-1.2)*50.)*.6;
    float br=step(.9,fract(an*4.+.05))*exp(-abs(r-.9)*40.)*.8;
    float inner=r<1.?smoothstep(.75,1.,r)*.1:0.;
    gl_FragColor=vec4((mix(uC,uC2,min(core,1.))*(core+glow+seg+ticks+br+inner))*uA*(1.-smoothstep(1.28,1.35,r)),1.); }`, color, c2, { side: THREE.DoubleSide });
  mesh(o, G.gate, m, 13, false).scale.setScalar(r);
  o.userData.mat = m;
  return o;
}
// A warning ring around a hazard.
export function makeWarn(color, r) {
  const G = geo(), o = new THREE.Group();
  const m = mat(`void main(){ float r=length(vP.xy), an=atan(vP.y,vP.x)/6.2832; float d=abs(r-1.05);
    float dash=step(.4,fract(an*16.+uTime*.1)); gl_FragColor=vec4(uC*(exp(-d*60.)*dash*1.6+exp(-d*8.)*.2)*uA,1.); }`, color, color, { side: THREE.DoubleSide });
  mesh(o, G.gate, m, 13, false).scale.setScalar(r); o.userData.mat = m; return o;
}
// A knot of charged plasma or a burning trail.
export function makePlasma(color, r, seed = 0, c2 = 0xffffff) {
  const G = geo(), o = new THREE.Group();
  mesh(o, G.ball, mat(`void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); float a=fbm3(vP*.4+vec3(uSeed,uTime*.4,0.)), b=fbm3(vP*.9-vec3(0.,uTime*.6,uSeed));
    float arc=1.-smoothstep(0.,.06,abs(a-.5)); float arc2=1.-smoothstep(0.,.05,abs(b-.5));
    gl_FragColor=vec4((uC*(f*f*.5+arc*1.4)+uC2*(arc2*.5+pow(f,8.)*.8))*smoothstep(0.,.3,f)*uA,1.); }`, color, c2, { seed, wob: 0.15 }), 13, false).scale.setScalar(r * 0.8);
  mesh(o, G.soft, mat(HALO, color, c2, { a: 0.3 }), 12, false).scale.setScalar(r * 1.4);
  return o;
}
// A streak trailing behind something fast. Lies along +z from the origin.
export function makeTrail(color, w, len, a = 1) {
  const G = geo(), o = mesh(new THREE.Group(), G.taper, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=nz(vec2(vUv.x*3.,vUv.y*2.+uTime*2.)); gl_FragColor=vec4(mix(mix(uC2,uC,.6),uC,vUv.y)*f*f*pow(1.-vUv.y,3.)*(.6+n*.8)*uA,1.); }', color, 0xffffff, { a, side: THREE.DoubleSide }), 13, false);
  o.scale.set(w, w, len); return o.parent;
}
// A steady beam between two points.
export function makeBeam(color, w) {
  const G = geo(), o = new THREE.Group();
  const m = mesh(o, G.beam, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=.7+.6*nz(vec2(vUv.y*8.-uTime*6.,uTime)); gl_FragColor=vec4(mix(uC,uC2,pow(f,4.))*f*f*n*uA,1.); }', color, 0xffffff, { a: 3, side: THREE.DoubleSide }), 14, false);
  o.userData.set = (a, b, k = 1) => { m.position.copy(a); m.lookAt(b); m.scale.set(w * k, w * k, a.distanceTo(b)); };
  return o;
}
// A marker in the world: a small turning gem in a halo.
export function makeMark(color, r = 0.12) {
  const G = geo(), o = new THREE.Group();
  const g = mesh(o, G.gem, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(mix(uC,uC2,f*.6)*(1.+f)*uA,1.); }', color, 0xffffff, { a: 1.2 }), 14, false); g.scale.set(r * 0.6, r, r * 0.6);
  mesh(o, G.soft, mat(HALO, color, color, { a: 0.6 }), 13, false).scale.setScalar(r * 2.6);
  o.userData.spin = g; return o;
}
// Another observer's presence in ConSensus.
export function makePeer(color, r = 0.15) {
  const G = geo(), o = new THREE.Group();
  mesh(o, G.soft, mat('void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(mix(uC,vec3(1.),f*.6)*2.*uA,1.); }', color, color), 14, false).scale.setScalar(r * 0.3);
  mesh(o, G.soft, mat(HALO, color, color, { a: 0.8 }), 13, false).scale.setScalar(r * 1.6);
  const s = new THREE.Group(); o.add(s); o.userData.spin = s;
  for (let i = 0; i < 2; i++) { const t = mesh(s, G.ring, mat('void main(){ gl_FragColor=vec4(uC*2.*uA,1.); }', color, color), 14, false); t.scale.setScalar(r * (0.8 + i * 0.25)); t.rotation.set(i * 1.4, i, 0); }
  return o;
}
// A bubble of shelter.
export function makeShelter(color, r) {
  const G = geo(), o = new THREE.Group();
  mesh(o, G.soft, mat(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); vec2 g=abs(fract(vUv*vec2(24.,12.))-.5); float grid=smoothstep(.45,.5,max(g.x,g.y));
    float sw=exp(-abs(fract(uTime*.5)-vUv.y)*10.); gl_FragColor=vec4(uC*(pow(f,4.)*.35+grid*.1*(.3+f)+sw*.12)*uA,1.); }`, color, color, { side: THREE.DoubleSide, a: 0.8 }), 12, false).scale.setScalar(r);
  return o;
}
// Something the eye refuses to resolve.
export function makeSmudge(r) {
  const G = geo(), o = new THREE.Group();
  mesh(o, G.ball, mat(`void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); float a=fbm3(vP*.5+vec3(uTime*.1,0.,uTime*.07));
    gl_FragColor=vec4(vec3(.01,.005,.005)+vec3(.25,.05,.03)*smoothstep(.5,.2,f)*.5,smoothstep(.05,.7,f+(a-.5)*.9)*.9*uA); }`, 0, 0, { solid: true, wob: 0.25 }), 11, false).scale.setScalar(r);
  return o;
}
export function makeGlow(color, r, a = 1) { const G = geo(), o = new THREE.Group(); mesh(o, G.soft, mat('void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(uC*pow(f,5.)*uA,1.); }', color, color, { a }), 13, false).scale.setScalar(r); return o; }
