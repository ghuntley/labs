// The builder handed to every set view. Static geometry is merged per material when the build ends.
import * as THREE from './three.js';
import { model, instance, Batch, attach, noShadow } from './kit.js';
import { material, U, noiseTexture, measured, carved, tierKey, gainOf, mapsOf } from './materials.js';
import { LIB, canon, baseOf } from './library.js';
import { chamferBox } from './relief.js';
import { terrain, terrainSurface, water, grass } from './ground.js';
import { decalMeshes, DECALS } from './decals.js';
import { Contacts } from './contact.js';
import { ALBEDO } from './baked.js';
import { rng, hashStr } from '../core/util.js';
import { install, PROFILES } from './dress.js';
import { MARKS, MARK_NAMES, markName } from './marks.js';
import { font as fontCss, fontName, fontReady, loadFonts, FONTS } from './fonts.js';

export { fontCss as font, loadFonts, FONTS, PROFILES };
// Every decal name B.decal and B.wallDecal accept.
export const ALL_DECALS = [...DECALS, ...MARK_NAMES];

export const TILE = { cloth: 1, leather: 1, wood: 1.5, deck: 2.5, planks: 2.5, brick: 2.2, concrete: 6, cliff: 10, rock: 6, bark: 3, tiles: 4, floor: 5, sand: 4, drape: 0.8 };
for (const [n, s] of Object.entries(LIB)) TILE[n] = s.tile;
const tileOf = m => TILE[canon(m)] || 3;
const tintOf = (m, t) => (t === undefined || t === null ? baseOf(m) : t);
export const toColor = t => (t === undefined || t === null ? new THREE.Color(1, 1, 1) : t.isColor ? t.clone() : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
// Average colour of a surface, as it is drawn.
export function albedo(m, tint) {
  m = canon(m); const a = ALBEDO[mapsOf(m)] || ALBEDO[m], c = toColor(tintOf(m, tint));
  if (!a) return c.multiplyScalar(0.6);
  const k = gainOf(m);
  return c.multiply(new THREE.Color(a[0] * k[0], a[1] * k[1], a[2] * k[2]));
}

function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
}
// Give any geometry the attributes the shared surfaces expect.
export function dress(g, m, tint, o = {}) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.uv || o.box) {
    const p = g.attributes.position, nr = g.attributes.normal, uv = new Float32Array(n * 2), tile = o.tile || tileOf(m);
    for (let i = 0; i < n; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)); const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const c = toColor(tintOf(m, tint)), col = new Float32Array(n * 4), p = g.attributes.position;
  for (let i = 0; i < n; i++) { col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = o.occ ?? (o.ao && p.getY(i) < 0 ? o.ao : 1); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (measured(m) && !g.attributes.aEdge) attach(g);
  return g;
}
export function boxGeometry(m, w, h, d, tint, o = {}) {
  const tile = o.tile || tileOf(m); let g;
  if (measured(m)) {
    const thin = Math.min(w, h, d), r = o.bevel ?? (carved(m) ? 0 : Math.min(0.04, Math.max(0.004, thin * 0.08)));
    const b = chamferBox(w, h, d, r, tile, o.off || [0, 0]);
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
    g.setIndex(new THREE.BufferAttribute(b.idx, 1)); attach(g, b);
  } else {
    g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  }
  return dress(g, m, tint, o);
}
export function cylGeometry(m, r, h, tint, o = {}) {
  const tile = o.tile || tileOf(m), r2 = o.r2 ?? r;
  const g = new THREE.CylinderGeometry(r2, r, h, o.n || (r > 2 ? 40 : r > 0.3 ? 24 : 14), 1, !!o.open, o.a0 || 0, o.arc || Math.PI * 2);
  const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * r / tile));
  for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * h / tile); }
  if (o.inside) flipInside(g);
  return dress(g, m, tint, o);
}
export function ballGeometry(m, r, tint, o = {}) {
  const g = new THREE.SphereGeometry(r, o.n || 32, o.n ? o.n / 2 : 16, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
  g.scale(o.sx || 1, o.sy || 1, o.sz || 1);
  const uv = g.attributes.uv, lib = LIB[canon(m)] || o.tile, ru = lib ? Math.max(1, Math.round(Math.PI * 2 * r / tileOf(m) * (o.tile ? tileOf(m) / o.tile : 1))) : Math.max(1, Math.round(r * 1.5)), rv = lib ? Math.max(0.5, ru / 2) : Math.max(1, r * 0.7);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  if (o.inside) flipInside(g);
  return dress(g, m, tint, o);
}

const add = (frag, uniforms) => new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform float uTime; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;\n' + frag,
});
const cu = (c, a = 1) => ({ uC: { value: new THREE.Color(c) }, uA: { value: a } });
export const fieldMaterial = (color, a = 1) => add(`void main(){ vec2 p=vUv-.5; float n=texture2D(tNoise,vUv*vec2(1.,1.4)+vec2(0.,-uTime*.15)).r; float n2=texture2D(tNoise,vUv*2.3+vec2(uTime*.07,uTime*.1)).g;
  float edge=smoothstep(.3,.5,max(abs(p.x),abs(p.y))); float rip=sin(length(p)*40.-uTime*3.+n*6.)*.5+.5; gl_FragColor=vec4(uC*(.25+n*.7+edge*1.5+rip*.25*n2)*uA,1.); }`, cu(color, a));
export const beamMaterial = (color, a = 0.5) => add(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.3-uTime*.02)).r;
  float rays=texture2D(tNoise,vec2(vUv.x*5.,uTime*.01)).g, mote=texture2D(tNoise,vUv*vec2(3.,2.)+vec2(uTime*.01,-uTime*.015)).b;
  float a=pow(f,2.2)*smoothstep(0.,.4,vUv.y)*smoothstep(1.,.85,vUv.y)*(.45+n*.7)*(.7+.6*rays)*(.85+.3*mote); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));
export const domeMaterial = (color, a = 1) => add(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); vec2 g=vUv*vec2(40.,12.); vec2 h=abs(fract(g+vec2(floor(g.y)*.5,0.))-.5);
  float hex=smoothstep(.42,.5,max(h.x,h.y)); float n=texture2D(tNoise,vUv*3.+uTime*.05).r; gl_FragColor=vec4(uC*(pow(f,3.)*1.2+hex*.25*(.3+n)+.03)*uA,1.); }`, cu(color, a));

const E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
const mat4 = (x, y, z, o = {}) => new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.yaw ?? o.ry ?? 0, o.rz || 0, 'YXZ')), Array.isArray(o.s) ? S.set(...o.s) : S.setScalar(o.s || 1));

export class Builder {
  constructor(V, def, id, look) {
    this.V = V; this.R = V.R; this.q = V.R.q; this.THREE = THREE; this.def = def; this.id = id; this.variant = def.variant || '';
    this.root = new THREE.Group(); this.rand = rng(hashStr(id)); this.look = look || V.look; this.indoors = !!this.look.indoors;
    this.jobs = []; this.batch = new Batch(); this.shell = new Batch(); this.lights = []; this.ticks = []; this.hooks = {}; this.decals = []; this.blobs = []; this.mats = new Map();
    this.stats = { decals: 0, clutter: 0, models: 0, tier: tierKey() }; this.screens = {};
    this.stack = new THREE.Matrix4();
  }
  get g() { return this.V.g; }
  mat(m) { if (!this.mats.has(m)) this.mats.set(m, material(m)); return this.mats.get(m); }
  ground(x, z) { return this.surf ? this.surf(x, z) : this.def.terrain ? this.def.terrain(x, z) : this.def.floor || 0; }
  // Run fn inside a local frame.
  at(x, y, z, yaw, fn) { const was = this.stack; this.stack = was.clone().multiply(mat4(x, y, z, { yaw })); try { fn(this); } finally { this.stack = was; } return this; }
  put(m, geo, M, o) {
    M.premultiply(this.stack);
    const md = { name: 'prim', parts: [{ name: m, geo, mat: null }] };
    const noShadow = o.shadow === false || (o.shadow === undefined && this.indoors && o.shell);
    (noShadow ? this.shell : this.batch).add(md, M);
    if (o.shadow === true) this.batch.items[this.batch.items.length - 1].keep = true;
    if (!this.floorC && M.elements[13] < 0.05 && M.elements[13] > -1) this._guessFloor(m, geo, M);
    this.jobs.push(this.mat(m).then(mt => { md.parts[0].mat = mt; }));
    return this;
  }
  // Boxes sit on y unless o.mid.
  box(m, x, y, z, w, h, d, tint, o = {}) { return this.put(m, boxGeometry(m, w, h, d, tint, { off: [x * 0.37, z * 0.21], ao: h > 1.5 && y < 0.5 && !o.rx && !o.rz ? 0.65 : 0, ...o }), mat4(x, o.mid ? y : y + h / 2, z, o), o); }
  cyl(m, x, y, z, r, h, tint, o = {}) { return this.put(m, cylGeometry(m, r, h, tint, o), mat4(x, o.mid ? y : y + h / 2, z, o), o); }
  ball(m, x, y, z, r, tint, o = {}) { return this.put(m, ballGeometry(m, r, tint, o), mat4(x, y, z, o), o); }
  geo(m, g, x = 0, y = 0, z = 0, tint, o = {}) { return this.put(m, dress(g, m, tint, { box: true, ...o }), mat4(x, y, z, o), o); }
  // A Blender model from assets/<owner>/<name>.bin, merged into the static set.
  model(name, x, y, z, o = {}) {
    const M = mat4(x, y, z, o).premultiply(this.stack); this.stats.models++;
    this.jobs.push(model(name).then(md => { const t = o.tint !== undefined ? toColor(o.tint) : null; if (o.many || o.shadow === false) this.batch.many(md, M, t, o.shadow !== false); else this.batch.add(md, M, t); }).catch(e => console.warn(e.message)));
    return this;
  }
  // A movable instance of a model.
  async object(name, x = 0, y = 0, z = 0, o = {}) { const ob = instance(await model(name), o); ob.position.set(x, y, z); ob.rotation.y = o.yaw || 0; ob.scale.setScalar(o.s || 1); (o.parent || this.root).add(ob); return ob; }
  // A movable mesh with a shared surface.
  async mesh(m, geo, tint, parent = this.root) { if (!geo.attributes.color) dress(geo, m, tint, { box: true }); const me = new THREE.Mesh(geo, await this.mat(m)); me.castShadow = !noShadow(m); me.receiveShadow = true; me.userData.own = true; parent.add(me); return me; }
  add(o) { this.root.add(o); return o; }
  own(geo, mat, parent = this.root) { const me = new THREE.Mesh(geo, mat); me.userData.own = me.userData.ownMat = true; parent.add(me); return me; }
  group(x = 0, y = 0, z = 0, yaw = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g); return g; }

  // An enclosed room centred on (x, z). Walls do not block the key light.
  room(w, h, d, { x = 0, z = 0, y = 0, floor = 'floor', wall = 'metal', ceil = 'metal', ft, wt, ct, t = 0.3, open = [], mirror, trim } = {}) {
    const o = { shell: true };
    if (mirror) this.mirror(floor, x, y, z, w + t * 2, d + t * 2, ft, { t, ...(mirror === true ? {} : mirror) });
    else this.box(floor, x, y - t, z, w + t * 2, t, d + t * 2, ft, o);
    this.floorC ||= albedo(floor, ft);
    const vol = w * h * d;
    if (!this.roomBox || vol > this.roomVol) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.stack); this.roomVol = vol; this.roomBox = [p.x - w / 2, p.y, p.z - d / 2, p.x + w / 2, p.y + h, p.z + d / 2]; }
    if (trim) { const T = trim === true ? {} : trim; this.moulding(T.m || 'paint', w, d, y, { x, z, skip: open, tint: T.tint ?? 0x40444a, ...T }); if (!open.includes('ceil')) this.moulding(T.m || 'paint', w, d, y + h - (T.crownH || 0.2), { x, z, skip: open, profile: 'crown', h: T.crownH || 0.2, depth: T.crownD || 0.15, tint: T.tint ?? 0x40444a }); }
    if (!open.includes('ceil')) this.box(ceil, x, y + h, z, w + t * 2, t, d + t * 2, ct, o);
    if (!open.includes('n')) this.box(wall, x, y, z + d / 2 + t / 2, w + t * 2, h, t, wt, o);
    if (!open.includes('s')) this.box(wall, x, y, z - d / 2 - t / 2, w + t * 2, h, t, wt, o);
    if (!open.includes('e')) this.box(wall, x + w / 2 + t / 2, y, z, t, h, d, wt, o);
    if (!open.includes('w')) this.box(wall, x - w / 2 - t / 2, y, z, t, h, d, wt, o);
    return this;
  }
  // o (optional): { pulse: radians per second, phase, pri: priority over other lights, haze: glow in the air, k }
  light(x, y, z, color = 0xffc890, i = 14, range = 14, flicker = false, o) { const l = { pos: new THREE.Vector3(x, y, z).applyMatrix4(this.stack), color, i, range, flicker, ...(flicker && typeof flicker === 'object' ? { flicker: false, ...flicker } : o) }; this.lights.push(l); return l; }
  // A visible shaft of light from a to b.
  shaft(a, b, r = 1, color = 0xffe0b0, k = 0.3, r2 = r * 1.6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const me = this.own(new THREE.CylinderGeometry(r, r2, len, 20, 1, true), beamMaterial(color, k));
    me.position.copy(A).lerp(B, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(B).normalize()); me.renderOrder = 12; return me;
  }
  terrain(o) { const height = o.height || this.def.terrain || (() => 0); this.floorC ||= albedo(o.a || 'grass', o.tintA); this.surf = terrainSurface({ height, ...o }); this.land = true; const j = terrain({ height, ...o }).then(t => this.add(t)); this.jobs.push(j); return j; }
  water(o = {}) { const w = this.add(water({ ...o, R: this.R })); if (w.userData.follow) this.tick(() => { w.position.x = Math.round(this.R.cam.position.x / 50) * 50; w.position.z = Math.round(this.R.cam.position.z / 50) * 50; }); return w; }
  grass(o = {}) { if (this.q.grass) { const g = grass({ height: this.def.terrain || (() => 0), ...o, density: (o.density || 1) * this.q.grass }); if (g) this.add(g); } }

  // Decals: on the floor, or on a wall facing `yaw`.
  decal(k, x, z, size = 1, o = {}) {
    if (!DECALS.includes(k)) { const n = markName(k); if (!n) return this; const D = MARKS[n]; return this.mark(n, x, o.y ?? this.ground(x, z), z, o.yaw ?? (D.up ? 0 : this.rand() * 6.28), size, { a: 0.8, ...o, flat: true, ground: this.land && o.y === undefined ? (px, pz) => this.ground(px, pz) : undefined }); } this.decals.push({ k, x, z, y: o.y, w: size, h: o.h || size, ry: o.yaw ?? this.rand() * 6.28, a: o.a ?? 0.8 }); return this; }
  wallDecal(k, x, y, z, yaw, size = 1, o = {}) { if (!DECALS.includes(k)) return this.mark(k, x, y, z, yaw, size, { a: 0.8, ...o }); this.decals.push({ k, x, y, z, w: size, h: o.h || size, ry: 0, a: o.a ?? 0.8, wall: [Math.sin(yaw), Math.cos(yaw)] }); return this; }
  blob(x, z, rx, rz = rx, a = 0.5, yaw = 0) { this.blobs.push([x, z, rx, rz, a, yaw]); return this; }
  // Scatter n things over [x0,z0,x1,z1], thinned on low quality and kept clear of marks.
  scatter(n, area, fn, clear = 1) {
    const count = Math.round(n * (this.q.dress || 0.3)), marks = Object.values(this.def.marks || {}).map(m => (m.length === 2 ? m : [m[0], m[2]]));
    for (let i = 0, tries = 0; i < count && tries < count * 6; tries++) {
      const x = this.rand.range(area[0], area[2]), z = this.rand.range(area[1], area[3]);
      if (marks.some(m => Math.hypot(m[0] - x, m[1] - z) < clear)) continue;
      if (fn(x, this.ground(x, z), z, this.rand, i) !== false) { i++; this.stats.clutter++; }
    }
    return this;
  }

  // A canvas drawn in the world. draw(ctx, w, h). Returns the mesh; mesh.userData.redraw(fn) repaints.
  // o.fonts: names of signage faces the drawing uses; it is repainted once they arrive.
  canvas(w, h, draw, { px = 512, glow = 1, lit = false, alpha = false, parent, fonts } = {}) {
    const c = document.createElement('canvas'), k = this.q.detail ? 1 : 0.5; c.width = Math.round(px * k); c.height = Math.max(8, Math.round(px * k * h / w));
    const ctx = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = lit ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: alpha, alphaTest: alpha ? 0.3 : 0 }) : new THREE.MeshBasicMaterial({ map: t, transparent: alpha, color: new THREE.Color(glow, glow, glow) });
    const me = this.own(new THREE.PlaneGeometry(w, h), mat, parent || this.root); me.userData.tex = t; me.userData.ctx = ctx;
    let last = draw;
    me.userData.redraw = (fn = draw) => { last = fn; ctx.clearRect(0, 0, c.width, c.height); fn(ctx, c.width, c.height); t.needsUpdate = true; };
    if (draw) me.userData.redraw();
    if (fonts && ![].concat(fonts).every(fontReady)) this.jobs.push(loadFonts(fonts).then(() => { if (last) me.userData.redraw(last); }));
    return me;
  }
  // Lettering in the world. lines: string or array.
  // font: a CSS font with {s} for the size, or a face name: tech stencil condensed terminal royal script retro.
  // style: neon | lightbox | plaque | marquee | screen fills in fitting defaults. o.depth gives the sign a body.
  sign(lines, x, y, z, w, h, opt = {}) {
    const { yaw = 0, bg = '#101014', fg = '#f4f0e6', font = 'condensed', size = font === 'condensed' && !opt.font ? 0.68 : 0.6, glow = 1, lit = false, border, px, neon, bulbs, scan, depth, body = 0x202226, rx = 0 } = { ...SIGN[opt.style], ...opt };
    lines = [].concat(lines).flatMap(l => String(l).split('\n'));
    const face = fontName(font), css = s => (face ? fontCss(face, s) : font.replace('{s}', s));
    const me = this.canvas(w, h, (c, W, H) => {
      if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H); }
      if (opt.style === 'lightbox') { const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
      if (border) { c.strokeStyle = border; c.lineWidth = H * 0.05; c.strokeRect(c.lineWidth, c.lineWidth, W - c.lineWidth * 2, H - c.lineWidth * 2); }
      if (bulbs) { const r = H * 0.035, n = Math.round(W / (r * 4)), m = Math.round(H / (r * 4)); c.fillStyle = bulbs; for (let i = 0; i <= n; i++) for (const yy of [r * 2, H - r * 2]) { c.beginPath(); c.arc(r * 2 + (W - r * 4) * i / n, yy, r, 0, 7); c.fill(); } for (let j = 1; j < m; j++) for (const xx of [r * 2, W - r * 2]) { c.beginPath(); c.arc(xx, r * 2 + (H - r * 4) * j / m, r, 0, 7); c.fill(); } }
      const room = bulbs ? 0.78 : 0.9;
      let s = (H / lines.length) * size; c.font = css(s);
      const wide = Math.max(...lines.map(l => c.measureText(l).width)); if (wide > W * room) { s *= W * room / wide; c.font = css(s); }
      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      const each = f => lines.forEach((l, i) => f(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * s * 1.25));
      if (neon) { c.shadowColor = fg; c.shadowBlur = s * 0.3; c.lineJoin = 'round'; c.strokeStyle = fg; c.lineWidth = s * 0.06; each((l, a, b) => { c.fillText(l, a, b); c.strokeText(l, a, b); }); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,.35)'; each((l, a, b) => c.fillText(l, a, b)); }
      else each((l, a, b) => c.fillText(l, a, b));
      if (scan) { c.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < H; i += 4) c.fillRect(0, i, W, 1.5); }
    }, { px: px || (w > 4 ? 1024 : 512), glow, lit, alpha: !bg, fonts: face || undefined });
    me.position.set(x, y, z); me.rotation.set(rx, yaw, 0, 'YXZ');
    if (depth) this.frame(x, y, z, { yaw, rx }, () => this.box('paint', 0, 0, -depth / 2 - 0.005, w + 0.04, h + 0.04, depth, body, { mid: true }));
    return me;
  }
  // A video screen that can show a live caller. See V.feed.
  monitor(name, x, y, z, w, h, { yaw = 0, idle } = {}) {
    const me = this.canvas(w, h, idle || ((c, W, H) => { c.fillStyle = '#05080c'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(80,160,255,.08)'; for (let i = 0; i < H; i += 4) c.fillRect(0, i, W, 1); }), { px: 512, glow: 1.3 });
    me.position.set(x, y, z); me.rotation.y = yaw; me.userData.idle = me.material.map; this.screens[name] = me;
    // a faint raster over whatever the screen shows
    me.material.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vMapUv - .5; float l = .9 + .1 * sin(vMapUv.y * 700.); float roll = smoothstep(.0, .1, abs(fract(vMapUv.y * .5 - uTime * .08) - .5));
        diffuseColor.rgb *= l * (.94 + .06 * roll) * (1. - dot(q, q) * .9); }`); };
    me.material.customProgramCacheKey = () => 'monitor';
    return me;
  }

  tick(fn) { this.ticks.push(fn); return this; }
  on(hook, fn) { this.hooks[hook] = fn; return this; }

  async finish() {
    await Promise.all(this.jobs);
    if (this.indoors && this.lit?.overhead !== true) this._clearOverhead();
    this.batch.build(this.root, this.indoors ? 200 : 120);
    for (const b of this.shell.build(this.root, 400)) b.castShadow = false;
    if (this.decals.length && this.q.dress) {
      const flat = this.decals.filter(d => d.y === undefined || d.wall), raised = this.decals.filter(d => d.y !== undefined && !d.wall);
      for (const m of await decalMeshes(flat, (x, z) => this.ground(x, z), !!this.land)) this.add(m);
      const byY = new Map(); for (const d of raised) { if (!byY.has(d.y)) byY.set(d.y, []); byY.get(d.y).push(d); }
      for (const [y, l] of byY) for (const m of await decalMeshes(l, () => y, false)) this.add(m);
      this.stats.decals = this.decals.length;
    }
    if (this.blobs.length) { const c = new Contacts(this.blobs.length, false); for (const [x, z, rx, rz, a, yaw] of this.blobs) c.add(x, this.ground(x, z) + 0.02, z, rx, rz, yaw, a, 0.6); c.end(); c.mesh.userData.own = c.mesh.userData.ownMat = true; this.add(c.mesh); }
    await this._finishDressing();
    if (this.refl) for (const m of this.root.children) if (m.material?.transparent || m.material?.blending === THREE.CustomBlending) this.refl.hide.push(m);
    this.R.stages?.add(this);
    return this;
  }
  // The key light of an interior shines down through the roof. Beams and ducts hung just under the ceiling
  // would throw hard bars across the floor, so they stop casting shadows.
  _clearOverhead() {
    const box = this.stageInfo().room; if (!box) return;
    const H = box[4] - box[1], cut = box[1] + Math.max(2.3, H * 0.62); if (cut >= box[4]) return;
    const keep = [], v = new THREE.Vector3();
    for (const it of this.batch.items) {
      let low = Infinity;
      for (const p of it.md.parts) {
        if (it.keep) { low = -Infinity; break; }
        const b = p.geo.boundingBox || (p.geo.computeBoundingBox(), p.geo.boundingBox);
        for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(it.matrix); if (v.y < low) low = v.y; }
      }
      if (low > cut) this.shell.items.push(it); else keep.push(it);
    }
    this.batch.items = keep;
  }
  // The first broad slab at ground level tells the bounce light its colour.
  _guessFloor(m, geo, M) {
    if (noShadow(m) || this.guessed > 40) return; this.guessed = (this.guessed || 0) + 1;
    geo.computeBoundingBox(); const b = geo.boundingBox;
    if (b.max.x - b.min.x > 4 && b.max.z - b.min.z > 4 && b.max.y - b.min.y < 1.5 && Math.abs(b.max.y + M.elements[13] - (this.def.floor || 0)) < 0.1) {
      const c = geo.attributes.color; this.floorC = albedo(m, [c.getX(0), c.getY(0), c.getZ(0)]);
    }
  }
  dispose() {
    this.R.stages?.delete(this);
    for (const md of this._kinds?.values() || []) for (const p of md.parts) p.geo.dispose();
    this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); o.userData.tex?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
    this.root.removeFromParent();
  }
}

const SIGN = {
  neon: { bg: null, fg: '#ff4a8a', font: 'script', glow: 1.6, neon: true, size: 0.62 },
  lightbox: { bg: '#f4f0e4', fg: '#b01818', font: 'condensed', glow: 1.3, depth: 0.12 },
  plaque: { bg: '#b08a40', fg: '#2a1c08', font: 'royal', lit: true, border: '#6a5020', depth: 0.03, body: 0x6a5020 },
  marquee: { bg: '#1a0c10', fg: '#ffe0a0', font: 'retro', glow: 1.5, bulbs: '#fff0c0', depth: 0.2, size: 0.5 },
  screen: { bg: '#04100a', fg: '#60ff90', font: 'terminal', glow: 1.6, scan: true },
};
install(Builder, { boxGeometry, cylGeometry, dress, toColor, tileOf, mat4, albedo });
