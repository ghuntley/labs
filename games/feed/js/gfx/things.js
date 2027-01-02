// Light-made things for the games: sky gates, thrusters, beacons and the shapes the feed throws at you.
import * as THREE from './three.js';
import { U, noiseTexture, patch } from './materials.js';
import { card, adAtlas } from './ads.js';
import { shell } from './stage.js';

const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const VERT = 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const HEAD = 'uniform float uTime; uniform sampler2D tN; uniform vec3 uC; uniform float uK; uniform float uS; varying vec2 vU; varying vec3 vP;\n';

export function glow(color, body, { k = 1, seed = 0, solid = false } = {}) {
  return new THREE.ShaderMaterial({ transparent: !solid, depthWrite: solid, side: THREE.DoubleSide, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(color) }, uK: { value: k }, uS: { value: seed } },
    vertexShader: VERT, fragmentShader: HEAD + `void main(){ vec2 p=vU*2.-1.; ${body} }` });
}
const quad = () => once('quad', () => new THREE.PlaneGeometry(2, 2));
const ball = () => once('ball', () => new THREE.SphereGeometry(1, 24, 16));

// A gate in the sky, one unit in radius.
export function gate(color = 0x40d0ff) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(once('ring', () => new THREE.TorusGeometry(1, 0.035, 8, 72)), glow(color, 'float d=step(.5,fract(vU.x*24.-uTime*1.5)); gl_FragColor=vec4(uC*(1.2+d*1.6)*uK,1.);'));
  const halo = new THREE.Mesh(quad(), glow(color, `float r=length(p)*1.3; float a=atan(p.y,p.x);
    float h=exp(-abs(r-1.)*9.)*.5 + smoothstep(.55,1.,r)*step(r,1.)*.18;
    float tick=step(.8,fract(a*1.91+uTime*.3))*smoothstep(.03,0.,abs(r-1.12));
    float core=smoothstep(.02,0.,abs(r-.36))*.35*step(.5,fract(a*.95-uTime*.5));
    gl_FragColor=vec4(uC*(h+tick+core)*uK,1.);`));
  halo.scale.setScalar(1.3);
  g.add(ring, halo); g.userData.mats = [ring.material, halo.material];
  return g;
}
// The glow behind an engine, pointing down -z.
export function thrust(color = 0x40c8ff) {
  const m = new THREE.Mesh(once('thrust', () => new THREE.CylinderGeometry(0.05, 1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2)),
    glow(color, 'float n=texture2D(tN,vec2(vU.x*2.,vU.y-uTime*4.)).r; gl_FragColor=vec4(uC*(1.-vU.y)*(1.-vU.y)*(.6+n)*uK*3.,1.);'));
  return m;
}
// A soft column of light rising from the ground.
export function beacon(color, h = 3) {
  const m = new THREE.Mesh(once('beacon', () => new THREE.CylinderGeometry(0.6, 0.8, 1, 20, 1, true).translate(0, 0.5, 0)),
    glow(color, 'float n=texture2D(tN,vec2(vU.x*3.,vU.y*.5-uTime*.4)).r; float s=step(.92,fract(vU.x*12.)); gl_FragColor=vec4(uC*pow(1.-vU.y,2.)*(.12+.3*n+s*.15)*uK,1.);'));
  m.scale.y = h; return m;
}
// A curtain of advertisements across a walkway.
export function banner(seed) {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const c = card(seed * 3 + i * 5), a = i / 7 * Math.PI * 2;
    c.position.set(i ? Math.cos(a) * 1.3 : 0, 1.6 + (i ? Math.sin(a) * 0.8 : 0), (i % 2) * 0.3);
    c.scale.setScalar(i ? 1.5 : 2.4); c.rotation.z = (i % 3 - 1) * 0.12; c.userData.home = c.position.clone(); g.add(c);
  }
  return g;
}

// ---------------------------------------------------------------- swarm shapes, about one unit across
function wingGeo() {
  return once('wing', () => {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.1, 0.5, 0.6, 0.6, 0.6, 0.25); s.bezierCurveTo(0.6, 0.05, 0.4, 0, 0.3, -0.02);
    s.bezierCurveTo(0.5, -0.15, 0.4, -0.45, 0.2, -0.4); s.bezierCurveTo(0.08, -0.36, 0.02, -0.15, 0, 0);
    const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.62, (p.getY(i) + 0.45) / 1.0);
    return g;
  });
}
const HUES = [0xff40a0, 0x40c0ff, 0xffc040, 0x60ff90, 0xb060ff, 0xff7040];
export function shape(look, color, kind) {
  const g = new THREE.Group(), hue = HUES[kind % 6];
  if (look === 'card') {
    const c = card(kind); c.scale.setScalar(1.5); g.add(c);
    const back = new THREE.Mesh(quad(), glow(hue, 'vec2 q=abs(p); float e=max(q.x,q.y); gl_FragColor=vec4(uC*smoothstep(1.,.7,e)*.8*uK,1.);'));
    back.scale.set(0.95, 0.58, 1); back.position.z = -0.03; g.add(back);
  } else if (look === 'wing') {
    const mat = glow(hue, `vec2 q=vU; float v=smoothstep(.9,1.,abs(sin(atan(q.y-.45,q.x)*14.)));
      vec3 c=mix(uC*2.,vec3(1.5),.3*q.x)*(.5+.8*texture2D(tN,q*1.5+uS).r); c*=1.-v*.6; c+=uC*smoothstep(.06,0.,abs(length(q-vec2(.6,.7))-.1))*2.;
      gl_FragColor=vec4(c*uK,1.);`, { seed: kind * 0.37 });
    const L = new THREE.Mesh(wingGeo(), mat), R = new THREE.Mesh(wingGeo(), mat); R.scale.x = -1;
    const body = new THREE.Mesh(ball(), once('wbody', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2) }))); body.scale.set(0.03, 0.25, 0.03);
    g.add(L, R, body); g.userData.flap = t => { const a = 0.3 + Math.sin(t * 14 + kind) * 0.7; L.rotation.y = -a; R.rotation.y = a; };
  } else if (look === 'shard') {
    const geo = once('shard', () => { const s = new THREE.IcosahedronGeometry(0.5, 1), p = s.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.7 + 0.6 * Math.abs(Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7)); p.setXYZ(i, v.x * k, v.y * k * 1.3, v.z * k * 0.6); } s.computeVertexNormals(); return s; });
    const core = new THREE.Mesh(geo, once('shardM', () => new THREE.MeshStandardMaterial({ color: 0x1a0806, roughness: 0.5, metalness: 0.3, flatShading: true, emissive: 0x400800 })));
    const skin = new THREE.Mesh(geo, once('shardS', () => shell(0xff3010, 2.5, 'c+=uC*smoothstep(.62,.7,texture2D(tN,vU*3.+uTime*.2).g)*1.5;')));
    skin.scale.setScalar(1.08); g.add(core, skin);
    g.userData.flap = t => { core.rotation.set(t * 1.3 + kind, t * 1.7, 0); skin.rotation.copy(core.rotation); };
  } else if (look === 'orb') {
    const tint = new THREE.Color(color).lerp(new THREE.Color(hue), 0.25);
    const o = new THREE.Mesh(ball(), shell(tint, 2.2, 'float w=texture2D(tN,vU*2.+vec2(uTime*.05,uTime*.03)).r; c+=uC*(.25+.9*smoothstep(.4,.8,w))*(1.-f*.5);')); o.scale.setScalar(0.42);
    const core = new THREE.Mesh(ball(), once('core' + color, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) }))); core.scale.setScalar(0.1);
    const ring = new THREE.Mesh(once('oring', () => new THREE.TorusGeometry(0.55, 0.008, 4, 48)), core.material); ring.rotation.x = 1.2;
    g.add(o, core, ring); g.userData.flap = t => { ring.rotation.set(1.2 + Math.sin(t + kind) * 0.4, t * 0.8, 0); core.scale.setScalar(0.1 + Math.sin(t * 3 + kind) * 0.02); };
  } else if (look === 'slab') {
    const m = new THREE.Mesh(once('slab', () => new THREE.BoxGeometry(0.9, 0.6, 0.12)), glow(hue, `float n=texture2D(tN,vU*1.5+uTime*.1+uS).r;
      vec3 c=.5+.5*cos(6.283*(n*1.5+uTime*.3+uS+vec3(0.,.33,.67))); float e=max(abs(p.x),abs(p.y)); gl_FragColor=vec4(c*1.6+smoothstep(.9,1.,e),1.);`, { solid: true, seed: kind * 0.21 }));
    g.add(m); g.userData.flap = t => m.rotation.set(Math.sin(t + kind) * 0.5, Math.sin(t * 0.7 + kind) * 0.7, kind);
  }
  return g;
}
export function halo(color) {
  const m = new THREE.Mesh(quad(), once('halo' + color, () => glow(color, 'float r=length(p); gl_FragColor=vec4(uC*pow(max(1.-r,0.),2.)*.7,1.);')));
  m.position.z = -0.3; m.scale.setScalar(0.9); return m;
}

// A globe of juice hanging in low gravity.
export function juice() {
  return new THREE.Mesh(once('juice', () => new THREE.SphereGeometry(1, 40, 28)), patch(new THREE.MeshPhysicalMaterial({ color: 0x8a20b0, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 }), 'juice', {
    vhead: 'varying vec3 vJ;', vbegin: 'vJ = position; transformed *= 1. + .05 * sin(position.y * 5. + uTime * 3.) + .04 * sin(position.x * 4. + uTime * 2.3);',
    fhead: 'varying vec3 vJ;',
    color: `float ja = atan(vJ.z, vJ.x) * .159 + uTime * .03; float jw = texture2D(uNoise, vec2(ja * 2., vJ.y * .6)).r; float js = texture2D(uNoise, vec2(ja * 3. + jw, vJ.y * 1.4 + jw * .5)).g;
      diffuseColor.rgb = mix(vec3(.25, .02, .4), vec3(.9, .25, .9), smoothstep(.3, .7, js));`,
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * .45;' }));
}
// The grid Violet imagines over a face.
export function grid(color) {
  return new THREE.Mesh(quad(), glow(color, `vec2 g=abs(fract(vU*8.)-.5); float l=smoothstep(.47,.5,max(g.x,g.y));
    float e=smoothstep(.96,1.,max(abs(p.x),abs(p.y))); float ax=smoothstep(.015,0.,min(abs(p.x),abs(p.y)));
    float r=smoothstep(.02,0.,abs(length(p)-.6)); gl_FragColor=vec4(uC*(l*.35+e*1.5+ax*.8+r*.8)*uK,1.);`));
}
// A target on the anatomy chart.
export function bullseye(color) {
  return new THREE.Mesh(quad(), glow(color, 'float r=length(p); if(r>1.) discard; float b=step(.5,fract(r*2.5)); gl_FragColor=vec4(mix(vec3(1.2),uC*2.5,b)*uK,1.);', { solid: true }));
}
// A small picture cut from the ad atlas for the interface.
export function adThumb(kind) {
  return once('thumb' + kind, () => {
    const src = adAtlas().image, cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
    const k = kind % 16; cv.getContext('2d').drawImage(src, (k % 4) * 512, Math.floor(k / 4) * 288, 512, 288, 0, 0, 320, 180);
    return cv.toDataURL('image/jpeg', 0.8);
  });
}

// A length of network cable, sagging between two hands one unit apart along x.
export function cable() {
  const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new THREE.Vector3(u - 0.5, -Math.sin(u * Math.PI) * 0.12, 0)); }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(once('cable', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 6)), once('cableM', () => new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.45 }))));
  return g;
}
export function basketball() {
  const m = once('hoopball', () => patch(new THREE.MeshStandardMaterial({ color: 0xd8601c, roughness: 0.7 }), 'hoopball', {
    vhead: 'varying vec3 vB;', vbegin: 'vB = position;', fhead: 'varying vec3 vB;',
    color: 'vec3 bq = abs(normalize(vB)); float seam = min(min(bq.x, bq.y), abs(bq.z - .55)); diffuseColor.rgb *= mix(.08, 1., smoothstep(.02, .05, seam));' }));
  return new THREE.Mesh(ball(), m);
}
// A ring that marks where the eye is looking.
export function sight(color) {
  return new THREE.Mesh(quad(), glow(color, 'float r=length(p); float a=atan(p.y,p.x); float ring=smoothstep(.07,0.,abs(r-.8))*step(.25,fract(a*.6366+uTime*.2)); float dot_=smoothstep(.12,0.,r); gl_FragColor=vec4(uC*(ring*1.6+dot_)*uK,1.);'));
}
