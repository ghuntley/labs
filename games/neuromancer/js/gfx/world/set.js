// Presents a baked world to the view: floors, seats, marks for scripted effects and light for people.
import * as THREE from '../three.js';
import { loadWorld, trimPieces } from './world.js';
import { trimBlobs } from './textures.js';
import { skyDome } from './skydome.js';
import { setupEnv, figureLight, gradeFigure, shapeFigure, makeLight } from './light.js';
import { Sight } from './sight.js';
import { layout, inside, LAYOUTS } from '../../../core/layouts.js';

const _a = new Float32Array(12), _b = new Float32Array(12);

export async function buildWorldSet(R, id, variant) {
  const W = await loadWorld(R, id, variant || '');
  const K = new WorldSet(W, R);
  await K.setup();
  trimPieces(W.kitNames); trimBlobs(R.q.detail < 2 ? 150 : 400);
  return K;
}

export class WorldSet {
  constructor(W, R) {
    const m = W.meta, look = W.look;
    this.W = W; this.R = R; this.id = W.id; this.v = W.v; this.q = R.q;
    this.L = LAYOUTS[W.id] ? layout(W.id) : { areas: [[-5, -5, 5, 5]], blocks: [], marks: { start: [0, 0, 0] }, ceil: m.h };
    this.group = W.group; this.static = W.static; this.ticks = []; this.own = [];
    this.amb = m.amb; this.music = m.music; this.crowd = m.crowd; this.h = m.h || 0;
    this.spots = { ...m.spots }; for (const k in W.tagged) if (k[0] === '@') this.spots[k.slice(1)] = W.tagged[k];
    this.seats = m.seats.map(([x, z, y]) => ({ x, z, y })); this.lifts = m.lifts; this.steam = m.steam; this.fires = m.fires;
    for (const k of ['vista', 'camAreas', 'open', 'floatY', 'call', 'umbrellas', 'panic', 'sway']) if (m[k] !== undefined) this[k] = m[k];
    this.vista ||= { pos: [0, 1.7, 4], at: [0, 1.4, 0] };
    if (m.ground) { const g = m.ground; this.ground = (x, z) => sampleGround(g, x, z); }
    this.lamps = W.keys.map(k => ({ x: k.p[0], y: k.p[1], z: k.p[2], c: k.c, i: 1, r: k.r, noReal: true }));
    const sun = W.L.sun;
    // what the renderer and the few plainly shaded things in the set should see
    this.look = { env: look.env || (sun ? 'day' : 'studio'), envI: look.envI ?? 0.5, bg: look.bg || '#000000', fog: null, sun: sun ? ['#ffffff', 1, sun.d] : null,
      grade: { ...(look.grade || {}) }, refl: look.refl ?? null, reflK: look.reflK ?? 1, world: W, rim: look.rim, fill: look.fill, bake: 3, shadowR: look.shadowR || 12 };
    if (sun) { const mx = Math.max(...sun.c); this.look.sun = [new THREE.Color(sun.c[0] / mx, sun.c[1] / mx, sun.c[2] / mx), mx, sun.d]; }
  }
  async setup() {
    const W = this.W, look = W.look;
    if (W.skyTex) {
      const f = W.u.uFog.value; this.skyMesh = skyDome(W.skyTex, W.L.sky.range, { ...W.L.sky, k: look.skyK ?? 1, fog: look.skyFog ? [f.x, f.y, f.z, look.skyFog] : null });
      this.group.add(this.skyMesh);
    }
    for (const g of W.meta.hide || []) W.show(g, false);
    W.env = setupEnv(W); W.shadowDir = new THREE.Vector3(...(W.L.sun ? W.L.sun.d : [0.3, 1, 0.2])).normalize(); W.shadowK = look.shadow ?? 0.45;
    this.fl = makeLight();
    if (look.rim) { const c = new THREE.Color(look.rim[0]).multiplyScalar(look.rim[1] ?? 0.3); this.rimC = [c.r, c.g, c.b]; }
    const { dress } = await import('./dress.js');
    await dress(this);
  }
  // Called once the set is in the scene.
  attach() { if (!this.W.captured) this.W.capture(this.R.scene); if (!this.sight().grid) this.sight().build(); }
  floorAt(x, z) { for (const l of this.lifts) if (x >= l[0] && x <= l[2] && z >= l[1] && z <= l[3]) return l.length > 5 ? l[4] + (l[5] - l[4]) * (l[6] ? (x - l[0]) / (l[2] - l[0]) : (z - l[1]) / (l[3] - l[1])) : l[4]; return this.ground ? this.ground(x, z) : 0; }
  sight() { return this._sight ||= new Sight(this.W.static.children); }
  camFree(x, z) { return this.open || inside(this.L, x, z, 0) || (this.camAreas && this.camAreas.some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3])); }
  lightAt(x, y, z, out = [0, 0, 0]) {
    const V = this.W.vol; V.at(V.ind, x, y, z, _a); V.at(V.dir, x, y, z, _b);
    for (let i = 0; i < 3; i++) out[i] = (_a[i] + _b[i]) * 1.5; return out;
  }
  // Light for one figure. `toward` is a fill direction used while someone is on camera.
  figure(x, y, z, o = {}) {
    const L = figureLight(this.W, x, y, z, o.L || this.fl), k = this.W.look;
    const sun = this.W.L.sun;
    if (o.view && !(sun && L.sun > 0.3)) {
      L.rim = this.rimC || null;
      const target = k.faceKey ?? 0.8 * (k.skinK ?? 1) * Math.sqrt((k.talkFloor ?? 0.3) / 0.3);
      shapeFigure(L, o.view, o.face, { target, ratio: k.faceFill ?? Math.min(0.45, 0.22 * Math.sqrt((k.talkFill ?? 0.08) / 0.08)), keep: Math.max(0.1, 1 - (k.skinGrey ?? 0.3) * 1.6), side: o.side, edge: o.edge });
      const rk = k.rimK ?? 1; L.rim = (this.rimC || [L.sh[0], L.sh[1], L.sh[2]]).map(c => c * rk * 0.25);
      return L;
    }
    L.side = 0;
    gradeFigure(L, { floor: (o.talk ? k.talkFloor ?? 0.3 : k.skinFloor ?? 0.14) * (sun ? 1 - 0.7 * L.sun : 1), ceil: k.skinCeil ?? 1.4, grey: k.skinGrey ?? 0.3, fillDir: o.toward, fill: o.talk ? k.talkFill ?? 0.08 : 0 });
    if (sun && L.sun > 0.02) { const g = L.sun * (k.skinSun ?? 0.8); L.keys.push({ dir: sun.d, col: sun.c.map(c => c * g) }); L.dir.fromArray(sun.d); }
    // rim: the colour the set asks for, or light gathered from behind the figure
    const rk = k.rimK ?? 1;
    if (this.rimC) L.rim = this.rimC.map(c => c * rk * Math.min(1.5, 0.4 + L.level));
    else { const q = L.keys[0]?.col || [0, 0, 0]; L.rim = [0, 1, 2].map(i => (L.sh[i] * 0.12 + q[i] * 0.03) * rk); }
    return L;
  }
  // A loose copy of a piece the set keeps in reserve for scripted moments.
  prop(name) {
    const src = this.W.tagged['#' + name]; if (!src) return null;
    const o = new THREE.Group(), inner = src.children[0].clone(); o.add(inner); o.userData.mat = { userData: { u: { uLoc: { value: new THREE.Vector3() } } }, dispose() {} };
    return o;
  }
  dispose() {
    for (const o of this.own) { if (o.isMaterial || o.isTexture) o.dispose(); else o.traverse?.(c => { if (c.geometry && !c.isSprite) c.geometry.dispose(); c.material?.dispose?.(); }); }
    this.W.dispose();
  }
}
function sampleGround(g, x, z) {
  const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.c)), fz = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.c)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = g.h, k = j * g.nx + i;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + g.nx] * (1 - u) + h[k + g.nx + 1] * u) * v;
}
