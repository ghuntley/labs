// Signs, decals, glows, flames, light shafts and ambient motes.
import * as THREE from '../../../vendor/three.module.min.js';
import { tex, shared, realGfx, shade } from './mat.js';
import { rng } from '../../../core/math.js';

export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export const SERIF = 'Georgia, "Times New Roman", serif';

// Fit lines of text into a box.
export function fitText(x, lines, cx, cy, w, h, o = {}) {
  lines = [].concat(lines); let size = Math.min(o.max || 200, (h / lines.length) * 0.85);
  const font = s => `${o.style || ''} ${o.weight || 'bold'} ${s}px ${o.font || SERIF}`;
  x.font = font(size); const mw = Math.max(...lines.map(l => x.measureText(l).width)); if (mw > w) size *= w / mw; x.font = font(size);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => { const y = cy + (i - (lines.length - 1) / 2) * size * 1.12; if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = size * 0.12; x.lineJoin = 'round'; x.strokeText(l, cx, y); } x.fillStyle = o.color || '#fff'; x.fillText(l, cx, y); });
  return size;
}

// A painted sign face. Returns a mesh centred on its origin facing +Z.
export function signTex(text, o = {}) {
  const w = o.pw || 512, h = o.ph || Math.round(512 / (o.aspect || 3));
  return canvasTex(w, h, (x, w, h) => {
    const r = rng(text.length * 13 + 1);
    if (o.bg !== null) { x.fillStyle = o.bg || '#3a2a1c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${r() * 0.06})`; x.fillRect(r() * w, r() * h, r() * 60, 1 + r() * 4); } }
    if (o.border !== null && o.bg !== null) { x.strokeStyle = o.border || o.color || '#e8c870'; x.lineWidth = Math.max(2, h * 0.03); x.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); }
    o.under?.(x, w, h);
    const lines = String(text).split('\n');
    if (o.sub) { fitText(x, lines, w / 2, h * 0.4, w * 0.84, h * 0.5, o); fitText(x, o.sub, w / 2, h * 0.76, w * 0.7, h * 0.22, { ...o, color: o.subColor || o.color, weight: o.subWeight || 'bold' }); }
    else fitText(x, lines, w / 2, h / 2, w * 0.86, h * 0.74, o);
    o.over?.(x, w, h);
  });
}
export function sign(text, w, h, o = {}) {
  const t = o.map || signTex(text, { aspect: w / h, color: '#f0d890', ...o });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.6, metalness: o.metal || 0, transparent: !!o.transparent || o.bg === null, alphaTest: o.bg === null ? 0.3 : 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  if (o.glow) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = t; m.emissiveIntensity = o.glow; }
  shade(m, { lite: true });
  const mesh = new THREE.Mesh(o.geo || new THREE.PlaneGeometry(w, h), m); mesh.userData.own = mesh.userData.ownMat = true; mesh.receiveShadow = true; return mesh;
}
export function put(S, obj, x, y, z, yaw = 0, s = 1) { obj.position.set(x, y, z); obj.rotation.y = yaw; if (s !== 1) obj.scale.setScalar(s); S.add(obj); return obj; }

// Many sign faces sharing one atlas, so a street of shops costs one draw call.
export class SignAtlas {
  constructor(cols = 4, rows = 8, cw = 512, ch = 128) { Object.assign(this, { cols, rows, cw, ch, n: 0, P: [], U: [], N: [], I: [] }); this.c = document.createElement('canvas'); this.c.width = cols * cw; this.c.height = rows * ch; this.x = this.c.getContext('2d'); }
  cell(draw) { const i = this.n++ % (this.cols * this.rows), cx = (i % this.cols) * this.cw, cy = Math.floor(i / this.cols) * this.ch; this.x.save(); this.x.beginPath(); this.x.rect(cx, cy, this.cw, this.ch); this.x.clip(); this.x.translate(cx, cy); draw(this.x, this.cw, this.ch); this.x.restore(); return i; }
  label(text, o = {}) { return this.cell((x, w, h) => { x.fillStyle = o.bg || '#2a3a2a'; x.fillRect(0, 0, w, h); x.strokeStyle = o.border || o.color || '#e8c870'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16); fitText(x, String(text).split('\n'), w / 2, h / 2 + 2, w - 50, h - 36, { color: '#f0d890', ...o }); }); }
  quad(i, pos, w, h, yaw = 0) {
    const u0 = (i % this.cols) / this.cols, u1 = u0 + 1 / this.cols, v1 = 1 - Math.floor(i / this.cols) / this.rows, v0 = v1 - 1 / this.rows, c = Math.cos(yaw), s = Math.sin(yaw), b = this.P.length / 3;
    for (const [a, d, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { this.P.push(pos[0] + c * a * w / 2, pos[1] + d * h / 2, pos[2] - s * a * w / 2); this.N.push(s, 0, c); this.U.push(u, v); }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  build(o = {}) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I);
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, ...(o.glow ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.glow } : {}), ...(o.alpha ? { alphaTest: 0.4, side: THREE.DoubleSide } : {}) });
    shade(m, { lite: true });
    const mesh = new THREE.Mesh(g, m); mesh.userData.own = mesh.userData.ownMat = true; mesh.receiveShadow = true; return mesh;
  }
}

// ---------------------------------------------------------------- decals
const GDEC = { crack: 'cracks', grime: 'drips' };
const DEC = { grime: 0, crack: 1, moss: 2, stain: 3, shadow: 4, leaves: 5, scorch: 6, glow: 7 };
export class Decals {
  constructor() { this.P = []; this.U = []; this.N = []; this.I = []; this.C = []; this.G = []; }
  // normal: 'up' | [nx,ny,nz] | yaw number (wall facing that yaw)
  add(kind, pos, w, h = w, normal = 'up', rot = 0, alpha = 1) {
    const k = DEC[kind] ?? 0, n = normal === 'up' ? new THREE.Vector3(0, 1, 0) : typeof normal === 'number' ? new THREE.Vector3(Math.sin(normal), 0, Math.cos(normal)) : new THREE.Vector3(...normal).normalize();
    if (realGfx() && kind !== 'shadow' && kind !== 'glow') { this.G.push({ kind: GDEC[kind] || kind, pos, size: [w, h ?? w], normal: n.toArray(), rot, opacity: Math.round(alpha * 10) / 10 }); return this; }
    h ??= w;
    const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), R = up.clone().cross(n).normalize(), U = n.clone().cross(R);
    R.applyAxisAngle(n, rot); U.applyAxisAngle(n, rot);
    const c = new THREE.Vector3(...pos).addScaledVector(n, 0.015), b = this.P.length / 3, u0 = (k % 4) / 4, v0 = Math.floor(k / 4) / 2;
    for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(R, (a * w) / 2).addScaledVector(U, (d * h) / 2); this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.U.push(u0 + ((a + 1) / 2) * 0.25, v0 + ((1 - d) / 2) * 0.5); this.C.push(1, 1, 1, alpha); }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  async build(S) {
    if (this.G.length) S.decals(this.G);
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 4)); g.setIndex(this.I);
    const m = new THREE.MeshStandardMaterial({ map: await tex('decals', true, false), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    shade(m, { lite: true }); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.own = true; mesh.renderOrder = 1; S.onDispose(() => m.dispose()); return S.add(mesh);
  }
}

// ---------------------------------------------------------------- glows
let glowTex = null;
export function softTex() {
  return (glowTex ||= canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
}
export function halo(color, size = 1, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s;
}
// Many static glows in one draw: [[x,y,z,size,color],...]
export function halos(S, list, o = {}) {
  if (!list.length) return null;
  const P = [], C = [], Q = [], Z = [], I = [], c = new THREE.Color();
  list.forEach(([x, y, z, s, col], i) => { c.set(col || o.color || '#ffb860'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); C.push(c.r, c.g, c.b); Q.push(a, b); Z.push(s); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(Q, 2)); g.setAttribute('size', new THREE.Float32BufferAttribute(Z, 1)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softTex() }, uT: shared.time, k: { value: o.k ?? 0.5 }, fl: { value: o.flicker ?? 0.1 } },
    vertexShader: 'attribute vec2 corner; attribute float size; attribute vec3 color; uniform float uT, fl; varying vec2 vU; varying vec3 vC; void main(){ vU=corner*.5+.5; float f=1.+fl*sin(uT*9.+position.x*7.+position.z*3.)*sin(uT*5.3+position.y); vC=color*f; vec4 mv=modelViewMatrix*vec4(position,1.); mv.xy+=corner*size; mv.z+=size*0.3; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 vU; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*texture2D(map,vU).a*k,1.);\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.own = true; S.onDispose(() => m.dispose()); return S.add(mesh);
}

// Animated flame made of crossed cards.
export async function flame(S, pos, w = 0.8, h = 1, o = {}) {
  const noise = await tex('noise');
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { tN: { value: noise }, uT: shared.time, seed: { value: pos[0] * 3.1 + pos[2] }, tint: { value: new THREE.Color(o.color || '#ff7a20') } },
    vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tN; uniform float uT, seed; uniform vec3 tint; varying vec2 vU;
    void main(){ vec2 p=vU; float n=texture2D(tN,vec2(p.x*0.7+seed,p.y*0.5-uT*0.9)).r; float n2=texture2D(tN,vec2(p.x*1.3-seed,p.y*0.9-uT*1.4)).g;
      float x=abs(p.x-0.5+(n-0.5)*0.5*p.y)*2.; float body=(1.-x*(1.2+p.y*1.5))-(p.y*1.1)+(n2-0.5)*0.9+0.25; body*=smoothstep(0.,0.12,p.y);
      float f=smoothstep(0.05,0.5,body); vec3 c=mix(tint*0.8, vec3(1.,0.85,0.5), smoothstep(0.4,1.,body)); gl_FragColor=vec4(c*f*1.6,1.); }` });
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(geo, m); q.rotation.y = (i * Math.PI) / 3; q.renderOrder = 4; g.add(q); }
  g.position.fromArray(pos); if (S) { S.add(g); S.onDispose(() => { geo.dispose(); m.dispose(); }); }
  return g;
}

// Soft volumetric-looking shaft from `from` to `to`.
export function shaft(S, from, to, r0 = 0.5, r1 = 1.5, color = '#ffe8c0', k = 0.12) {
  if (S.level === 0) return null;
  if (realGfx()) { const v = S.volume({ kind: 'shaft', pos: from, to, radius: r0, radius2: r1, color, density: 0.5, intensity: k * 6 }); return v?.object || null; }
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), L = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r0, r1, L, 20, 1, true);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, uT: shared.time },
    vertexShader: 'varying vec2 vU; varying float vF; void main(){vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 c; uniform float k,uT; varying vec2 vU; varying float vF; void main(){ float s=0.75+0.25*sin(vU.x*40.+uT*0.3)*sin(vU.x*17.-uT*0.2); float a=pow(vF,2.)*smoothstep(0.,0.5,vU.y)*smoothstep(1.,0.85,vU.y)*s; gl_FragColor=vec4(c*a*k,1.); }' });
  const mesh = new THREE.Mesh(g, m); mesh.position.copy(a).lerp(b, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); mesh.renderOrder = 6; mesh.userData.own = true;
  S.onDispose(() => m.dispose()); return S.add(mesh);
}

// Drifting motes (dust, fireflies, embers, snow, rain) in a box, animated on the GPU. follow keeps the box around the camera.
export function motes(S, o = {}) {
  const n = Math.round((o.n || 200) * (S.q.particles ?? 1)), [cx, cy, cz] = o.center || [0, 2, 0], [w, h, d] = o.size || [20, 6, 20], r = rng(n + 5);
  const P = new Float32Array(n * 3), R = new Float32Array(n); for (let i = 0; i < n; i++) { P.set([r() * w, r() * h, r() * d], i * 3); R[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('seed', new THREE.BufferAttribute(R, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { map: { value: softTex() }, uT: shared.time, box: { value: new THREE.Vector3(w, h, d) }, org: { value: new THREE.Vector3(cx - w / 2, cy - h / 2, cz - d / 2) }, vel: { value: new THREE.Vector3(...(o.vel || [0.1, 0.05, 0.05])) }, c: { value: new THREE.Color(o.color || '#ffe8b0') }, sz: { value: o.px || 0.06 }, k: { value: o.k ?? 0.8 }, tw: { value: o.twinkle ?? 0.5 }, wob: { value: o.wobble ?? 0.3 }, stretch: { value: o.stretch || 1 } },
    vertexShader: `attribute float seed; uniform float uT,sz,tw,wob,k; uniform vec3 box,org,vel; varying float vA;
    void main(){ vec3 p=position+vel*uT*(0.6+0.8*seed)+wob*vec3(sin(uT*0.7+seed*40.),sin(uT*0.9+seed*17.),cos(uT*0.6+seed*29.)); p=org+mod(p-org,box);
      vec4 mv=viewMatrix*vec4(p,1.); vA=k*mix(1.,0.5+0.5*sin(uT*(1.+seed*2.)+seed*50.),tw)*smoothstep(60.,20.,-mv.z)*smoothstep(0.2,1.,-mv.z); gl_PointSize=clamp(sz*(0.5+seed)*600./max(-mv.z,0.1),1.,64.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 c; uniform float stretch; varying float vA; void main(){ vec2 q=gl_PointCoord; q.x=(q.x-.5)*stretch+.5; if(q.x<0.||q.x>1.)discard; float a=texture2D(map,q).a*vA; gl_FragColor=vec4(c,a); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; pts.userData.own = true;
  if (o.follow) pts.onBeforeRender = (rr, s, cam) => m.uniforms.org.value.set(cam.position.x - w / 2, cam.position.y - h / 2 + (o.lift || 0), cam.position.z - d / 2);
  S.onDispose(() => m.dispose()); return S.add(pts);
}

// Is the shared effects module still the placeholder? Then stages supply their own ambient particles.
let fxReal = null;
export function hasFx(V) {
  if (fxReal === null) { const src = String(V.fx?.model || ''); fxReal = !!V.fx && !(src.includes('BoxGeometry') && src.includes('onion_carriage')); }
  return fxReal;
}
