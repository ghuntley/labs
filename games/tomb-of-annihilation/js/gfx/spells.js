// The living shapes of the challenges: gathered lights, shadows, veils, waves and rings of flight.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';

const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime, uSeed, uWob;
void main(){ vUv=uv; vec3 p=position;
  if(uWob>0.){ vec3 q=p*3.+uSeed; p+=normal*uWob*(sin(q.x*1.7+uTime*2.1)*sin(q.y*2.3-uTime*1.7)+.5*sin(q.z*4.1+q.x*3.+uTime*3.)); }
  vP=p; vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const HEAD = `uniform float uTime, uPulse, uA, uSeed; uniform sampler2D tNoise; uniform vec3 uC, uC2; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
float nz(vec2 p){ return texture2D(tNoise,p).r; }
float fbm3(vec3 p){ vec3 w=abs(normalize(p+1e-4)); w*=w; w/=w.x+w.y+w.z; return texture2D(tNoise,p.yz).r*w.x+texture2D(tNoise,p.zx).g*w.y+texture2D(tNoise,p.xy).b*w.z; }
`;

function mat(frag, c, c2 = c, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, uC: { value: new THREE.Color(c) }, uC2: { value: new THREE.Color(c2) }, uA: { value: o.a ?? 1 }, uSeed: { value: o.seed ?? 0 }, uWob: { value: o.wob ?? 0 } },
    vertexShader: VERT, fragmentShader: HEAD + frag, transparent: true, depthWrite: false, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending, side: o.side ?? THREE.FrontSide,
  });
}
const mesh = (parent, geo, m, order = 12, own = true) => { const o = new THREE.Mesh(geo, m); o.userData.own = own; o.userData.ownMat = true; o.renderOrder = order; parent.add(o); return o; };

let GEO;
function geo() {
  if (GEO) return GEO;
  // a four-pointed star of light
  const star = new THREE.OctahedronGeometry(1, 0); star.scale(0.5, 1, 0.5);
  const star2 = new THREE.OctahedronGeometry(1, 0); star2.scale(0.85, 0.22, 0.22);
  // curling ribbons
  const ribbon = (turns, h, r0, r1, w, n = 40) => {
    const P = [], T = [], I = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * turns * 6.283, r = r0 + (r1 - r0) * t, y = (t - 0.5) * h, k = w * Math.sin(t * 3.1416);
      P.push(Math.cos(a) * r, y - k, Math.sin(a) * r, Math.cos(a) * r, y + k, Math.sin(a) * r); T.push(t, 0, t, 1);
      if (i < n) { const b = i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  // a tendril reaching outward and curling
  const tendril = (() => {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(0.5 + t * 0.9, Math.sin(t * 3) * 0.35, Math.cos(t * 4) * 0.25 * t)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 1, 6), p = g.attributes.position, uv = g.attributes.uv, c = new THREE.CatmullRomCurve3(pts), q = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const t = uv.getX(i); c.getPointAt(t, q); v.fromBufferAttribute(p, i).sub(q).multiplyScalar(0.22 * (1 - t) ** 1.2 + 0.005).add(q); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  })();
  // a draped, hollow figure: the mere appearance of someone
  // a hooded shroud
  const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24, r = t < 0.7 ? 0.8 - 0.42 * (t / 0.7) ** 0.9 + 0.06 * Math.sin(t * 9) * 0.5 : 0.38 * Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2.2)); prof.push(new THREE.Vector2(Math.max(0.001, r), t * 2.5 - 1.0)); }
  const veil = new THREE.LatheGeometry(prof, 40), vp = veil.attributes.position;
  for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), y = vp.getY(i), z = vp.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 9 + y * 2) * 0.12 * Math.max(0, 0.8 - y) * 0.6; vp.setXYZ(i, x * k, y, z * k); }
  veil.computeVertexNormals();
  GEO = { star, star2, ball: new THREE.IcosahedronGeometry(1, 4), soft: new THREE.SphereGeometry(1, 24, 16), swirl: ribbon(1.2, 1.1, 0.55, 0.2, 0.05), orbit: ribbon(0.7, 0.3, 0.5, 0.5, 0.035),
    tendril, veil, wisp: ribbon(0.8, 2.2, 1.0, 0.45, 0.12), ring: new THREE.TorusGeometry(1, 0.012, 6, 96),
    wall: new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), disc: new THREE.RingGeometry(0.6, 1.5, 96, 1).rotateX(-Math.PI / 2),
    gate: new THREE.RingGeometry(0.7, 1.35, 96, 1), beam: new THREE.CylinderGeometry(0.25, 0.6, 1, 16, 1, true).translate(0, 0.5, 0) };
  return GEO;
}

const HALO = 'void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(mix(uC,uC2,f*f)*pow(f,3.)*uA,1.); }';
const RIBBON = `void main(){ float e=1.-abs(vUv.y*2.-1.); float run=.55+.45*sin(vUv.x*14.-uTime*5.+uSeed); gl_FragColor=vec4(mix(uC,uC2,vUv.x)*e*e*run*uA,1.); }`;
const CORE = 'void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(mix(uC,vec3(1.),f*.7)*(1.2+f*2.)*uA,1.); }';

// Something worth gathering: a turning star wrapped in light.
export function makeLight(color, r = 0.4, seed = 0, beam = true) {
  const G = geo(), o = new THREE.Group(), spin = new THREE.Group(); o.add(spin); o.userData.spin = spin;
  const c2 = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.6);
  const core = mat(CORE, color, c2, { a: 1.2 });
  const s = mesh(spin, G.star, core, 14, false); s.scale.setScalar(r * 0.75);
  const s2 = mesh(spin, G.star2, core, 14, false); s2.scale.setScalar(r * 0.75); s2.userData.ownMat = false;
  const s3 = mesh(spin, G.star2, core, 14, false); s3.scale.setScalar(r * 0.75); s3.rotation.y = Math.PI / 2; s3.userData.ownMat = false;
  mesh(o, G.soft, mat(HALO, color, c2, { a: 0.7 }), 13, false).scale.setScalar(r * 1.6);
  for (let i = 0; i < 2; i++) { const b = mesh(spin, G.orbit, mat(RIBBON, color, c2, { a: 1.6, seed: seed + i * 2, side: THREE.DoubleSide }), 14, false); b.scale.setScalar(r * 2.2); b.rotation.set(0.7 - i * 1.4, i * 3, 0.3); }
  if (beam) { const b = mesh(o, G.beam, mat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*f*f*(1.-vUv.y)*(1.-vUv.y)*smoothstep(0.,.2,vUv.y)*uA,1.); }', color, c2, { a: 0.16, side: THREE.DoubleSide }), 12, false); b.scale.set(r * 1.0, 4, r * 1.0); b.position.y = -1; }
  return o;
}

// A knot of the Black Thing, reaching out with tendrils.
export function makeShadow(r, rim, seed = 0) {
  const G = geo(), o = new THREE.Group(), spin = new THREE.Group(); o.add(spin); o.userData.spin = spin;
  const body = mat(`void main(){ vec3 n=normalize(vN); float f=1.-clamp(dot(n,normalize(vV)),0.,1.); float a=fbm3(vP*.35+vec3(uSeed,uTime*.05,0.)), b=fbm3(vP*.9-vec3(0.,uTime*.08,uSeed));
    float vein=(1.-smoothstep(0.,.05,abs(a-.5)))*smoothstep(.4,.7,b);
    vec3 c=vec3(.004,.002,.008)+uC*(pow(f,3.)*.9+vein*.5)*(.6+.8*b);
    gl_FragColor=vec4(c,(1.-smoothstep(.55,1.,f+(b-.5)*.7))*uA); }`, rim, rim, { solid: true, seed, wob: 0.12 });
  mesh(spin, G.ball, body, 11, false).scale.setScalar(r * 0.75);
  const tm = mat(`void main(){ float f=max(1.-abs(dot(normalize(vN),normalize(vV))),0.); float a=nz(vec2(vUv.x*2.-uTime*.3,vUv.y+uSeed));
    gl_FragColor=vec4(vec3(.004,.002,.008)+uC*pow(f,2.5)*.8*(.5+a),(1.-smoothstep(.4,1.,vUv.x+(a-.5)*.5))*(1.-smoothstep(.6,1.,f))*uA); }`, rim, rim, { solid: true, seed, wob: 0.1 });
  for (let i = 0; i < 7; i++) { const t = mesh(spin, G.tendril, tm, 11, false); t.scale.setScalar(r * (0.8 + (i % 3) * 0.2)); t.rotation.set(i * 1.3 + seed, i * 0.9, (i % 2 ? 0.5 : -0.4)); if (i) t.userData.ownMat = false; }
  const aura = mesh(o, G.soft, mat(`void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); float a=fbm3(vP*.5+vec3(uTime*.06,uSeed,0.)); gl_FragColor=vec4(vec3(.01,.0,.02),smoothstep(.1,.9,f+(a-.5)*.8)*.55*uA); }`, rim, rim, { solid: true, seed }), 10, false);
  aura.scale.setScalar(r * 1.5);
  return o;
}

// A hollow semblance, the way things merely look.
export function makeVeil(r, color, seed = 0) {
  const G = geo(), o = new THREE.Group(), spin = new THREE.Group(); o.add(spin); o.userData.spin = spin;
  const v = mesh(spin, G.veil, mat(`void main(){ float f=max(1.-abs(dot(normalize(vN),normalize(vV))),0.); float a=nz(vec2(vUv.x*3.+uSeed,vUv.y*1.2-uTime*.12)), b=nz(vec2(vUv.x*7.,vUv.y*3.-uTime*.2)+uSeed);
    float body=smoothstep(0.,.45,vUv.y+(a-.5)*.6);
    vec3 c=mix(vec3(.03,.03,.04),uC*.6,pow(f,2.5)*.7+smoothstep(.55,.8,b)*.12);
    gl_FragColor=vec4(c,min(body*(.55+.35*f)*(.7+.5*a)*uA,.92)); }`, color, color, { solid: true, seed, wob: 0.05 }), 11, false);
  v.scale.set(r * 0.8, 1, r * 0.8);
  for (let i = 0; i < 3; i++) { const w = mesh(spin, G.wisp, mat(`void main(){ float e=1.-abs(vUv.y*2.-1.); float a=nz(vec2(vUv.x*3.-uTime*.25,vUv.y*.5+uSeed)); gl_FragColor=vec4(mix(vec3(.04,.04,.05),uC*.5,a*.5),e*smoothstep(.3,.7,a)*.5*uA); }`, color, color, { solid: true, seed: seed + i, side: THREE.DoubleSide }), 11, false); w.rotation.y = i * 2.1; w.scale.set(r, 1, r); w.position.y = 0.1; }
  return o;
}

// A ring of force rolling outward. Scale x and z by its radius.
export function makeWave(color) {
  const G = geo(), o = new THREE.Group();
  const w = mesh(o, G.wall, mat(`void main(){ float a=nz(vec2(vUv.x*24.,vUv.y*.6-uTime*1.5)), b=nz(vec2(vUv.x*60.,vUv.y-uTime*2.3));
    float h=1.-smoothstep(0.,1.,vUv.y+(a-.5)*.9+(b-.5)*.4); float base=exp(-vUv.y*7.);
    gl_FragColor=vec4(mix(uC,uC2,base)*(h*.9*(.5+b)+base*1.6)*uA,1.); }`, color, 0xffb0a0, { a: 1.3, side: THREE.DoubleSide }), 13, false);
  w.scale.y = 1.5;
  mesh(o, G.wall, mat(`void main(){ float a=nz(vec2(vUv.x*40.+.3,vUv.y*.8-uTime*2.)); gl_FragColor=vec4(uC*(1.-smoothstep(0.,1.,vUv.y+(a-.5)*.8))*.6*uA,1.); }`, color, color, { side: THREE.DoubleSide }), 13, false).scale.set(0.97, 0.9, 0.97);
  const d = mesh(o, G.disc, mat('void main(){ float r=length(vP.xz); float k=r<1.?smoothstep(.6,1.,r):1.-smoothstep(1.,1.12,r); gl_FragColor=vec4(uC*k*k*.8*uA,1.); }', color, color, { side: THREE.DoubleSide }), 12, false);
  d.position.y = 0.06;
  return o;
}
export function setAlpha(o, a) { for (const c of o.children) if (c.material) c.material.uniforms.uA.value = a; }

// A column of force where a strike lands.
export function makeStrike(color, r) {
  const G = geo(), o = new THREE.Group();
  const c2 = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5);
  const b = mesh(o, G.wall, mat(`void main(){ float a=nz(vec2(vUv.x*6.,vUv.y*.8+uTime*2.5)), s=texture2D(tNoise,vec2(vUv.x*14.,vUv.y*.35+uTime*1.7)).g; float f=abs(dot(normalize(vN),normalize(vV)));
    float streak=smoothstep(.45,.8,s)*.9+.12*a, h=(1.-vUv.y)*(1.-vUv.y)+exp(-vUv.y*12.)*.6;
    gl_FragColor=vec4(mix(uC,uC2,f*f*.6)*h*streak*(.25+.75*f)*.8*uA,1.); }`, color, c2, { side: THREE.DoubleSide }), 13, false);
  b.scale.set(Math.min(r, 1.6) * 0.7, 8, Math.min(r, 1.6) * 0.7);
  const c = mesh(o, G.wall, mat(`void main(){ float a=nz(vec2(vUv.x*3.,vUv.y+uTime*3.)); float f=abs(dot(normalize(vN),normalize(vV)));
    gl_FragColor=vec4(mix(uC,uC2,f)*(1.-vUv.y)*f*f*(.5+a)*.7*uA,1.); }`, color, c2, { side: THREE.DoubleSide }), 13, false);
  c.scale.set(Math.min(r, 1.6) * 0.28, 10, Math.min(r, 1.6) * 0.28);
  return o;
}

// A ring to fly through: a bright core in a turning halo.
export function makeGate(color, r) {
  const G = geo(), o = new THREE.Group(), c2 = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.7);
  const m = mat(`void main(){ float r=length(vP.xy), d=abs(r-1.), an=atan(vP.y,vP.x)/6.2832;
    float n=nz(vec2(an*6.+uTime*.08,r*1.5)), n2=nz(vec2(an*12.-uTime*.12,r*3.));
    float core=exp(-d*70.)*2.2, glow=exp(-d*9.)*.45*(.5+n), wisp=exp(-d*5.)*smoothstep(.5,.8,n2)*.5;
    float ticks=step(.82,fract(an*24.-uTime*.05))*exp(-abs(r-1.12)*60.)*.8;
    float inner=r<1.?smoothstep(.7,1.,r)*.08:0.;
    gl_FragColor=vec4((mix(uC,uC2,min(core,1.))*(core+glow+wisp+ticks+inner))*uA*(1.-smoothstep(1.25,1.35,r)),1.); }`, color, c2, { side: THREE.DoubleSide });
  mesh(o, G.gate, m, 13, false).scale.setScalar(r);
  o.userData.mat = m;
  return o;
}
