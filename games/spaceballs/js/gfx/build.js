// The builder handed to every set view. Static geometry is merged per material when the build ends.
import * as THREE from './three.js';
import { model, instance, Batch, attach } from './kit.js';
import { material, U, noiseTexture, measured, carved, tierKey } from './materials.js';
import { chamferBox } from './relief.js';
import { terrain, terrainSurface, water, grass } from './ground.js';
import { decalMeshes, DECALS } from './decals.js';
import { Contacts } from './contact.js';
import { ALBEDO } from './baked.js';
import { rng, hashStr } from '../core/util.js';

const TILE = { cloth: 1, leather: 1, wood: 1.5, deck: 2.5, planks: 2.5, brick: 2.2, concrete: 6, cliff: 10, rock: 6, bark: 3, tiles: 4, floor: 5 };
export const toColor = t => (t === undefined || t === null ? new THREE.Color(1, 1, 1) : t.isColor ? t.clone() : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
// Average colour of a surface, as it is drawn.
export function albedo(m, tint) {
  const a = ALBEDO[m], c = toColor(tint);
  if (!a) return c.multiplyScalar(0.6);
  const k = Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / (a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1))));
  return c.multiply(new THREE.Color(a[0] * k, a[1] * k, a[2] * k));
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
    const p = g.attributes.position, nr = g.attributes.normal, uv = new Float32Array(n * 2), tile = o.tile || TILE[m] || 3;
    for (let i = 0; i < n; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)); const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const c = toColor(tint), col = new Float32Array(n * 4), p = g.attributes.position;
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, o.ao && p.getY(i) < 0 ? o.ao : 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (measured(m) && !g.attributes.aEdge) attach(g);
  return g;
}
export function boxGeometry(m, w, h, d, tint, o = {}) {
  const tile = o.tile || TILE[m] || 3; let g;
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
  const tile = o.tile || TILE[m] || 3, r2 = o.r2 ?? r;
  const g = new THREE.CylinderGeometry(r2, r, h, o.n || (r > 2 ? 40 : r > 0.3 ? 24 : 14), 1, !!o.open, o.a0 || 0, o.arc || Math.PI * 2);
  const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * r / tile));
  for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * h / tile); }
  if (o.inside) flipInside(g);
  return dress(g, m, tint, o);
}
export function ballGeometry(m, r, tint, o = {}) {
  const g = new THREE.SphereGeometry(r, o.n || 32, o.n ? o.n / 2 : 16, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
  g.scale(o.sx || 1, o.sy || 1, o.sz || 1);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r * 1.5)), uv.getY(i) * Math.max(1, r * 0.7));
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
  float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*smoothstep(1.,.8,vUv.y)*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));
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
  async mesh(m, geo, tint, parent = this.root) { if (!geo.attributes.color) dress(geo, m, tint, { box: true }); const me = new THREE.Mesh(geo, await this.mat(m)); me.castShadow = m !== 'glow'; me.receiveShadow = true; me.userData.own = true; parent.add(me); return me; }
  add(o) { this.root.add(o); return o; }
  own(geo, mat, parent = this.root) { const me = new THREE.Mesh(geo, mat); me.userData.own = me.userData.ownMat = true; parent.add(me); return me; }
  group(x = 0, y = 0, z = 0, yaw = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g); return g; }

  // An enclosed room centred on (x, z). Walls do not block the key light.
  room(w, h, d, { x = 0, z = 0, y = 0, floor = 'floor', wall = 'metal', ceil = 'metal', ft, wt, ct, t = 0.3, open = [] } = {}) {
    const o = { shell: true };
    this.box(floor, x, y - t, z, w + t * 2, t, d + t * 2, ft, o);
    if (!open.includes('ceil')) this.box(ceil, x, y + h, z, w + t * 2, t, d + t * 2, ct, o);
    if (!open.includes('n')) this.box(wall, x, y, z + d / 2 + t / 2, w + t * 2, h, t, wt, o);
    if (!open.includes('s')) this.box(wall, x, y, z - d / 2 - t / 2, w + t * 2, h, t, wt, o);
    if (!open.includes('e')) this.box(wall, x + w / 2 + t / 2, y, z, t, h, d, wt, o);
    if (!open.includes('w')) this.box(wall, x - w / 2 - t / 2, y, z, t, h, d, wt, o);
    return this;
  }
  light(x, y, z, color = 0xffc890, i = 14, range = 14, flicker = false) { const l = { pos: new THREE.Vector3(x, y, z).applyMatrix4(this.stack), color, i, range, flicker }; this.lights.push(l); return l; }
  // A visible shaft of light from a to b.
  shaft(a, b, r = 1, color = 0xffe0b0, k = 0.3, r2 = r * 1.6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const me = this.own(new THREE.CylinderGeometry(r, r2, len, 20, 1, true), beamMaterial(color, k));
    me.position.copy(A).lerp(B, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(B).normalize()); me.renderOrder = 12; return me;
  }
  terrain(o) { const height = o.height || this.def.terrain || (() => 0); this.surf = terrainSurface({ height, ...o }); this.land = true; const j = terrain({ height, ...o }).then(t => this.add(t)); this.jobs.push(j); return j; }
  water(o = {}) { const w = this.add(water({ ...o, R: this.R })); if (w.userData.follow) this.tick(() => { w.position.x = Math.round(this.R.cam.position.x / 50) * 50; w.position.z = Math.round(this.R.cam.position.z / 50) * 50; }); return w; }
  grass(o = {}) { if (this.q.grass) { const g = grass({ height: this.def.terrain || (() => 0), ...o, density: (o.density || 1) * this.q.grass }); if (g) this.add(g); } }

  // Decals: on the floor, or on a wall facing `yaw`.
  decal(k, x, z, size = 1, o = {}) { if (!DECALS.includes(k)) return this; this.decals.push({ k, x, z, y: o.y, w: size, h: o.h || size, ry: o.yaw ?? this.rand() * 6.28, a: o.a ?? 0.8 }); return this; }
  wallDecal(k, x, y, z, yaw, size = 1, o = {}) { if (!DECALS.includes(k)) return this; this.decals.push({ k, x, y, z, w: size, h: o.h || size, ry: 0, a: o.a ?? 0.8, wall: [Math.sin(yaw), Math.cos(yaw)] }); return this; }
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
  canvas(w, h, draw, { px = 512, glow = 1, lit = false, alpha = false, parent } = {}) {
    const c = document.createElement('canvas'), k = this.q.detail ? 1 : 0.5; c.width = Math.round(px * k); c.height = Math.max(8, Math.round(px * k * h / w));
    const ctx = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = lit ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: alpha, alphaTest: alpha ? 0.3 : 0 }) : new THREE.MeshBasicMaterial({ map: t, transparent: alpha, color: new THREE.Color(glow, glow, glow) });
    const me = this.own(new THREE.PlaneGeometry(w, h), mat, parent || this.root); me.userData.tex = t; me.userData.ctx = ctx;
    me.userData.redraw = (fn = draw) => { ctx.clearRect(0, 0, c.width, c.height); fn(ctx, c.width, c.height); t.needsUpdate = true; };
    if (draw) me.userData.redraw();
    return me;
  }
  // Lettering in the world. lines: string or array.
  sign(lines, x, y, z, w, h, { yaw = 0, bg = '#101014', fg = '#f4f0e6', font = 'bold {s}px "Arial Black", Impact, sans-serif', size = 0.6, glow = 1, lit = false, border, px } = {}) {
    lines = [].concat(lines);
    const me = this.canvas(w, h, (c, W, H) => {
      if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H); }
      if (border) { c.strokeStyle = border; c.lineWidth = H * 0.05; c.strokeRect(c.lineWidth, c.lineWidth, W - c.lineWidth * 2, H - c.lineWidth * 2); }
      let s = (H / lines.length) * size; c.font = font.replace('{s}', s);
      const wide = Math.max(...lines.map(l => c.measureText(l).width)); if (wide > W * 0.9) { s *= W * 0.9 / wide; c.font = font.replace('{s}', s); }
      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      lines.forEach((l, i) => c.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * s * 1.25));
    }, { px: px || 512, glow, lit, alpha: !bg });
    me.position.set(x, y, z); me.rotation.y = yaw; return me;
  }
  // A video screen that can show a live caller. See V.feed.
  monitor(name, x, y, z, w, h, { yaw = 0, idle } = {}) {
    const me = this.canvas(w, h, idle || ((c, W, H) => { c.fillStyle = '#05080c'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(80,160,255,.08)'; for (let i = 0; i < H; i += 4) c.fillRect(0, i, W, 1); }), { px: 512, glow: 1.3 });
    me.position.set(x, y, z); me.rotation.y = yaw; me.userData.idle = me.material.map; this.screens[name] = me; return me;
  }

  tick(fn) { this.ticks.push(fn); return this; }
  on(hook, fn) { this.hooks[hook] = fn; return this; }

  async finish() {
    await Promise.all(this.jobs);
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
    return this;
  }
  dispose() {
    this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); o.userData.tex?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
    this.root.removeFromParent();
  }
}
