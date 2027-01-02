// Turns a layout into lit, batched scenery.
import * as THREE from './three.js';
import { model, instance, Batch } from './kit.js';
import { Builder } from './build.js';
import { terrain, water, grass } from './ground.js';
import { U, noiseTexture, patch } from './materials.js';
import { rng, fbm } from '../util.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const toColor = t => (t === undefined ? undefined : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
const VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv=uv; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
const HEAD = 'uniform float uTime, uPulse; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n';
export const cu = (c, a = 1) => ({ uC: { value: new THREE.Color(c) }, uA: { value: a } });
export function glowMat(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: HEAD + frag, ...extra });
}
export const beamMaterial = (color, a) => glowMat(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.3-uTime*.02)).r;
  float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.8,1.,vUv.y))*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));

// Painted hangings and carpets, drawn once.
const painted = {};
function paint(key, w, h, draw) {
  if (painted[key]) return painted[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rng(key.length * 31 + 5);
  draw(g, w, h, r);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (painted[key] = t);
}
const carpet = () => paint('carpet', 768, 576, (g, w, h, r) => {
  const red = '#5e2220', navy = '#22283a', gold = '#8e7448', ivory = '#a89880', cx = w / 2, cy = h / 2;
  const rect = (m, c) => { g.fillStyle = c; g.fillRect(m, m, w - 2 * m, h - 2 * m); };
  const lozenge = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - a, y); g.quadraticCurveTo(x - a * 0.35, y - b * 0.35, x, y - b); g.quadraticCurveTo(x + a * 0.35, y - b * 0.35, x + a, y); g.quadraticCurveTo(x + a * 0.35, y + b * 0.35, x, y + b); g.quadraticCurveTo(x - a * 0.35, y + b * 0.35, x - a, y); g.fill(); };
  const rose = (x, y, s, c, d) => { g.fillStyle = c; for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.42, s * 0.2, a, 0, 7); g.fill(); } g.fillStyle = d; g.beginPath(); g.arc(x, y, s * 0.3, 0, 7); g.fill(); };
  rect(0, red); rect(10, gold); rect(14, navy); rect(62, gold); rect(66, ivory); rect(70, red);
  for (let x = 38; x <= w - 38; x += (w - 76) / 16) for (const y of [38, h - 38]) rose(x, y, 15, gold, red);
  for (let y = 38 + (h - 76) / 12; y < h - 40; y += (h - 76) / 12) for (const x of [38, w - 38]) rose(x, y, 15, gold, red);
  g.save(); g.beginPath(); g.rect(70, 70, w - 140, h - 140); g.clip();
  for (let j = 0; j < 14; j++) for (let i = 0; i < 20; i++) { const x = 80 + i * 34 + (j % 2) * 17, y = 80 + j * 34; lozenge(x, y, 9, 11, j % 2 ? '#6e2c26' : '#4c1c1a'); g.fillStyle = (i + j) % 3 ? gold : navy; g.fillRect(x - 2, y - 2, 4, 4); }
  for (const [x, y] of [[70, 70], [w - 70, 70], [70, h - 70], [w - 70, h - 70]]) { lozenge(x, y, 190, 150, gold); lozenge(x, y, 180, 142, navy); lozenge(x, y, 110, 86, ivory); lozenge(x, y, 100, 78, red); }
  for (const s of [-1, 1]) { lozenge(cx + s * 215, cy, 40, 30, gold); lozenge(cx + s * 215, cy, 33, 24, navy); rose(cx + s * 215, cy, 14, ivory, red); }
  lozenge(cx, cy, 190, 150, ivory); lozenge(cx, cy, 182, 143, navy); lozenge(cx, cy, 140, 110, gold); lozenge(cx, cy, 132, 104, red);
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; rose(cx + Math.cos(a) * 105, cy + Math.sin(a) * 82, 8, ivory, gold); }
  rose(cx, cy, 62, navy, gold); rose(cx, cy, 30, ivory, red);
  g.restore();
  // wear and the lie of the pile
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,230,200,.07)'; g.fillRect(r() * w, r() * h, 3, 2); }
  const v = g.createRadialGradient(cx, cy, 20, cx, cy, 300); v.addColorStop(0, 'rgba(150,120,90,.22)'); v.addColorStop(1, 'rgba(0,0,0,.15)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
});
const chart = n => paint('chart' + n, 384, 288, (g, w, h, r) => {
  const v = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 260); v.addColorStop(0, '#d8c49a'); v.addColorStop(1, '#8a6c44'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(70,45,25,.25)'; g.lineWidth = 1;
  for (let x = 24; x < w; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 18; y < h; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const im = g.getImageData(0, 0, w, h), land = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) land[y * w + x] = fbm(x / 110 + n * 7.3, y / 110 + n * 3.1, 11 + n, 5) + 0.12 - Math.hypot(x / w - 0.45, y / h - 0.5) * 0.45 > 0.5 ? 1 : 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, edge = land[i] !== land[i + 2] || land[i] !== land[i + 2 * w] || land[i] !== land[i - 1] || land[i] !== land[i - w];
    const k = edge ? 0.35 : land[i] ? ((x + y) % 7 ? 0.86 : 0.78) : 1; for (let c = 0; c < 3; c++) im.data[i * 4 + c] *= k * (land[i] && c === 2 ? 0.9 : 1);
  }
  g.putImageData(im, 0, 0);
  g.strokeStyle = 'rgba(120,30,20,.6)'; g.setLineDash([6, 5]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(30, 40 + n * 60); g.bezierCurveTo(150, 250 - n * 50, 200, 30, w - 110, h - 90); g.stroke(); g.setLineDash([]);
  const x = w - 55, y = h - 50; g.fillStyle = 'rgba(60,35,20,.8)';
  for (let i = 0; i < 8; i++) { const a = i * 0.785, l = i % 2 ? 18 : 32; g.beginPath(); g.moveTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineTo(x + Math.cos(a + 1.57) * 5, y + Math.sin(a + 1.57) * 5); g.lineTo(x - Math.cos(a + 1.57) * 5, y - Math.sin(a + 1.57) * 5); g.fill(); }
  g.strokeStyle = 'rgba(60,35,20,.8)'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
});

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; this.tagged = {}; this.tick = []; this.focus = new THREE.Vector3(); }
  dispose() {
    if (!this.root) return;
    this.root.traverse(o => {
      if (o.userData.own) o.geometry.dispose();
      if (o.userData.ownMat) o.material.dispose();
      if (o.userData.tex) o.userData.tex.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.R.scene.remove(this.root); this.root = null; this.shell = null; this.tagged = {}; this.tick = []; this.fx.clear(); this.R.setLights([]);
  }

  async build(L, env, alive = () => true) {
    const R = this.R, q = R.q;
    await R.setEnv(env);
    const names = [...new Set(L.items.map(i => i.m))];
    const [mods, ground] = await Promise.all([Promise.all(names.map(async n => [n, await model(n)])), L.terrain ? terrain({ height: L.height, ...L.terrain, ...(q.detail ? {} : { n: Math.round((L.terrain.n || 160) * (q.shadow ? 0.7 : 0.5)) }) }) : null]);
    const K = Object.fromEntries(mods);
    const root = new THREE.Group();
    if (ground) root.add(ground);
    const replay = (ops, to, o) => { const B = new Builder(L.seed); for (const [k, ...a] of ops) { if (k === 'beam') B.beam(a[0], a.slice(1, 4), a.slice(4, 7), ...a.slice(7)); else B[k](...a); } return B.build(to, o); };
    const built = await replay(L.ops, root);
    let shell = null;
    if (L.shell) { shell = new THREE.Group(); await replay(L.shell.ops, shell, { shadow: false }); shell.visible = false; root.add(shell); }
    if (L.indoor) for (const m of built) m.castShadow = false; // the key light reaches in through the shell
    this.dispose();
    if (!alive()) return false;
    this.root = root; this.L = L; this.env = env; this.shell = shell;
    if (L.water) root.add(water({ ...L.water, R }));
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass, focus: this.focus }); if (g) root.add(g); }

    const batch = new Batch(), r = rng(L.seed), counts = {};
    for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of L.items) {
      const thin = r();
      if (it.many && (it.clutter || counts[it.m] > 24) && thin > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      if (it.tag || it.spin || it.bob) {
        const o = instance(K[it.m], { shadow: it.shadow !== false }); o.position.set(it.x, it.y, it.z); o.quaternion.copy(Q); o.scale.setScalar(it.s); root.add(o);
        if (it.tag) this.tagged[it.tag] = o;
        if (it.spin || it.bob) this.tick.push((dt, t) => { if (it.spin) o.rotateOnAxis(it.axis === 'z' ? Z : UP, it.spin * dt); if (it.bob) o.position.y = it.y + Math.sin(t * 0.5 + it.x) * it.bob; else if (it.tag) o.position.y = it.y + Math.sin(t * 2) * 0.06; });
        continue;
      }
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s));
      if (it.many) batch.many(K[it.m], m, toColor(it.tint), it.shadow !== false, L.course ? 200 : 0);
      else batch.add(K[it.m], m, toColor(it.tint));
    }
    batch.build(root, 200);
    this.lights = L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z), k: env.lightK ?? 1 }));
    R.setLights(this.lights);
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    this.fx.setWeather(env.weather || null);
    const own = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; root.add(m); return m; };
    for (const e of L.extras) this.extra(e, own);
    R.scene.add(root);
    return true;
  }

  extra(e, own) {
    const lit = this.R.sun.intensity * 0.25 + 0.15;
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, a.distanceTo(b), 16, 1, true), beamMaterial(e.color, e.a * 1.6));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(UP, a.clone().sub(b).normalize()); m.renderOrder = 8; break;
      }
      case 'falls': {
        const g = new THREE.PlaneGeometry(e.w, e.h, 1, 8).translate(0, e.h / 2, 0), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const t = 1 - p.getY(i) / e.h; p.setZ(i, Math.sqrt(t) * e.h * 0.12); }
        const m = own(g, glowMat(`uniform float uK, uF, uL; void main(){ float a=texture2D(tNoise,vec2(vUv.x*1.5*uK,vUv.y*.25*uK*uL+uTime*.35)).r, b=texture2D(tNoise,vec2(vUv.x*4.*uK,vUv.y*.6*uK*uL+uTime*.6)).g;
          float edge=smoothstep(0.,.15,vUv.x)*smoothstep(1.,.85,vUv.x); float f=smoothstep(.3,.8,a*.6+b*.6);
          gl_FragColor=vec4(uC*(.5+f*.9),(.35+f*.6)*edge*smoothstep(1.,.95,vUv.y)*(1.-uF*smoothstep(.6,0.,vUv.y))); }`, { ...cu((e.color ? new THREE.Color(e.color) : new THREE.Color(0.8, 0.9, 1)).multiplyScalar(lit)), uF: { value: e.fade ? 1 : 0 }, uK: { value: Math.max(1, e.w / 3) }, uL: { value: Math.max(1, e.h / Math.max(e.w, 3) / 2.5) } }, { blending: THREE.NormalBlending }));
        m.position.set(e.x, e.y || 0, e.z); m.rotation.y = e.ry || 0; m.renderOrder = 6; if (e.tag) this.tagged[e.tag] = m;
        if (!e.fade) this.fx.emitter('mist', e.x, (e.y || 0) + 0.5, e.z + 1, Math.max(0.4, e.w / 4), 0xc0d0d8); break;
      }
      case 'bunting': {
        const r = rng(Math.round(e.z0 * 10 + 99)), P = [], C = [], n = Math.round(Math.hypot(e.x1 - e.x0, e.z1 - e.z0) / 0.7);
        const cols = [0xc83a2a, 0xe0a030, 0x2a8a80, 0x3a5aa8, 0xe8e0c8, 0xa83a78].map(c => new THREE.Color(c));
        const at = t => [e.x0 + (e.x1 - e.x0) * t, e.y - Math.sin(t * Math.PI) * 1.2, e.z0 + (e.z1 - e.z0) * t];
        for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 0.8) / n), c = at((i + 0.4) / n), col = r.pick(cols); P.push(...a, ...b, c[0], c[1] - 0.6, c[2]); for (let k = 0; k < 3; k++) C.push(col.r, col.g, col.b); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
        mat.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(uTime*3.+position.x*1.7)*.08;'); };
        mat.customProgramCacheKey = () => 'bunting';
        own(g, mat).castShadow = true; break;
      }
      case 'foam': { // broken water around a hull or a body
        const m = own(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 q=vP.xz; float r=length(q); if(r>1.) discard; float a=atan(q.y,q.x);
          float n=texture2D(tNoise,vec2(a*1.2,r*1.6-uTime*.05)).r, f=texture2D(tNoise,q*4.+uTime*.03).b;
          float band=smoothstep(.4,.52,r)*(1.-smoothstep(.55,.9,r)); float ring=smoothstep(.75,1.,sin(r*22.-uTime*1.6+n*5.))*(1.-smoothstep(.6,1.,r))*smoothstep(.5,.6,r);
          gl_FragColor=vec4(uC,clamp(band*smoothstep(.45,.8,n*.6+f*.6)+ring*.25*f,0.,1.)*uA); }`, cu(new THREE.Color(1, 1, 1).multiplyScalar(lit * 1.1), e.a ?? 0.8), { blending: THREE.NormalBlending }));
        m.position.set(e.x, e.y, e.z); m.scale.set(e.r, 1, e.rz || e.r); m.rotation.y = e.ry || 0; m.renderOrder = 5; break;
      }
      case 'swirl': { // souls circling
        const m = own(new THREE.CylinderGeometry(e.r, e.r * 1.15, e.h, 32, 1, true), glowMat(`void main(){ vec2 q=vec2(vUv.x*3.+vUv.y*1.5-uTime*.12,vUv.y*.8-uTime*.1);
          float n=texture2D(tNoise,q).r*texture2D(tNoise,q*vec2(2.,1.5)+.3).g; float f=abs(dot(normalize(vN),normalize(vV)));
          float a=smoothstep(.18,.5,n)*smoothstep(0.,.25,vUv.y)*(1.-smoothstep(.7,1.,vUv.y))*(.3+f); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(e.color, e.a ?? 1)));
        m.position.set(e.x, e.y + e.h / 2, e.z); m.renderOrder = 8; if (e.tag) this.tagged[e.tag] = m; break;
      }
      case 'halo': {
        const m = own(new THREE.SphereGeometry(e.r, 24, 16), glowMat('void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(uC*pow(f,3.)*uA*(.85+.15*sin(uTime*1.3)),1.); }', cu(e.color, e.a ?? 0.5), { side: THREE.FrontSide }));
        m.position.set(e.x, e.y, e.z); m.renderOrder = 8; if (e.tag) this.tagged[e.tag] = m; break;
      }
      case 'clouds': { // a drifting layer of mist seen from above
        const m = own(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 q=vP.xz*.0022; float n=texture2D(tNoise,q+vec2(uTime*.002,0.)).r*.65+texture2D(tNoise,q*3.1-vec2(uTime*.003,uTime*.001)).g*.35;
          float d=length(vP.xz); gl_FragColor=vec4(uC*(.8+.4*n),smoothstep(.48,.75,n)*uA*(1.-smoothstep(500.,1150.,d))*smoothstep(20.,90.,d)); }`, cu(new THREE.Color(e.color ?? 0xffffff).multiplyScalar(lit), e.a ?? 0.6), { blending: THREE.NormalBlending }));
        m.position.y = e.y; m.renderOrder = 4; break;
      }
      case 'volcano': {
        const g = new THREE.CylinderGeometry(30, 260, 220, 40, 12, true), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (fbm(x * 0.02 + y * 0.01, z * 0.02, 4) - 0.5) * 0.3; p.setXYZ(i, x * k, y, z * k); }
        g.computeVertexNormals();
        own(g, new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 1, flatShading: true })).position.set(e.x, 80, e.z);
        const c = own(new THREE.SphereGeometry(34, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.2, 0.2) })); c.scale.y = 0.3; c.position.set(e.x, 190, e.z);
        this.fx.emitter('smoke', e.x, 200, e.z, 30, 0x2a2424); break;
      }
      case 'carpet': {
        const mat = patch(new THREE.MeshStandardMaterial({ map: carpet(), color: e.color ?? 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'carpet', {
          color: 'float pile = texture2D(uNoise, vW.xz*3.).b; diffuseColor.rgb *= .75 + .5*pile; gSSS = .3; gRim = 0.;' });
        const m = own(new THREE.PlaneGeometry(e.w, e.d).rotateX(-Math.PI / 2), mat); m.position.set(e.x, e.y ?? 0.012, e.z); m.rotation.y = e.ry || 0; m.receiveShadow = true; break;
      }
      case 'chart': {
        const m = own(new THREE.PlaneGeometry(e.w, e.h), patch(new THREE.MeshStandardMaterial({ map: chart(e.n || 0), roughness: 0.9 }), 'chart', { color: 'gRim = 0.;' }));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry || 0; if (e.shut && this.shell) this.shell.add(m); break;
      }
      case 'casement': { // a leaded window on a moonlit city
        const m = own(new THREE.PlaneGeometry(e.w, e.h), glowMat(`void main(){ vec2 q=vUv; vec2 p=vec2(q.x*uA,q.y);
          vec3 c=mix(vec3(.10,.15,.30),vec3(.015,.025,.07),smoothstep(.2,1.,q.y));
          float cl=texture2D(tNoise,vec2(p.x*.5+uTime*.004,p.y*.8)).r; c+=vec3(.06,.08,.13)*smoothstep(.45,.8,cl);
          float md=length(p-vec2(.3*uA,.74)); c+=vec3(.9,.95,1.)*(1.-smoothstep(.05,.056,md))*2.+vec3(.2,.28,.5)*exp(-md*7.);
          float col=floor(p.x*9.), hgt=.18+.2*fract(sin(col*91.7)*437.5)+.12*step(.8,fract(sin(col*17.3)*91.1));
          float roof=hgt+.07*(1.-abs(fract(p.x*9.)-.5)*2.);
          if(q.y<roof){ c=vec3(.012,.016,.03); vec2 w=floor(p*vec2(40.,30.)); vec2 f=fract(p*vec2(40.,30.)); if(fract(sin(dot(w,vec2(12.9,78.2)))*4375.5)>.86&&q.y<hgt-.02&&f.x>.3&&f.y>.3) c=vec3(1.,.55,.2)*.8; }
          vec2 l=vec2(p.x+p.y,p.x-p.y)*9.; vec2 g=abs(fract(l)-.5); float lead=smoothstep(.44,.47,max(g.x,g.y));
          c*=.8+.4*fract(sin(dot(floor(l),vec2(7.1,31.7)))*437.5);
          gl_FragColor=vec4(mix(c,vec3(.01),lead),1.); }`, cu(0xffffff, e.w / e.h), { transparent: false, depthWrite: true, blending: THREE.NoBlending, side: THREE.FrontSide }));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry || 0; break;
      }
      case 'drape': { // a heavy curtain hung in folds
        const g = new THREE.PlaneGeometry(e.w, e.h, 32, 12), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const u = p.getX(i) / e.w + 0.5, t = 0.5 - p.getY(i) / e.h, fold = Math.sin(u * (e.folds || 6) * 6.283) * (0.02 + 0.03 * t);
          p.setXYZ(i, (u - 0.5) * e.w * (e.tie ? 1 - 0.45 * Math.exp(-(((t - 0.65) / 0.2) ** 2)) : 1), (0.5 - t) * e.h, fold * 1.6);
        }
        g.computeVertexNormals();
        const m = own(g, patch(new THREE.MeshStandardMaterial({ color: e.color ?? 0x5a1a1a, roughness: 0.95, side: THREE.DoubleSide }), 'drape', { color: 'diffuseColor.rgb *= .7 + .6*texture2D(uNoise, vW.xy*2.+vW.z).g; gSSS = .4; gSSSCol = vec3(1.,.8,.7);' }));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry || 0; m.receiveShadow = true; break;
      }
      case 'below': {
        const m = own(new THREE.CircleGeometry(1500, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1e3014, roughness: 1 })); m.position.y = e.y - 5; break;
      }
    }
  }
  // Close the room around a camera that stands inside it.
  enclose(on, cam) { if (this.shell) this.shell.visible = on && cam.z < this.L.shell.z - 0.3 && cam.y < this.L.shell.y - 0.1; }
  update(dt, t) { for (const f of this.tick) f(dt, t); }
}
const Z = new THREE.Vector3(0, 0, 1);
