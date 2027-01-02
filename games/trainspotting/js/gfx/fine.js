// Close-up models. On the high tiers a second pack of props (assets/props/fine.bin) holds richer versions of shared
// models. Cars near the lens wear them and fall back to the plain model further off.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { decode, toGeometry } from './geo.js';
import { R } from './tuning.js';

let F = null, loading = null;
const live = new Set();
const _v = new THREE.Vector3();

export function loadFine() {
  return (loading ||= pack('props/fine.bin').then(d => {
    const cache = {};
    const get = n => {
      if (cache[n]) return cache[n];
      if (n.endsWith('#w')) { // all four wheels of a parked car in one piece
        const c = d.cars[n.slice(0, -2)];
        return (cache[n] = get(c.wheel).map(g => {
          const N = g.pos.length, o = { m: g.m, pos: new Float32Array(N * 4), nor: new Float32Array(N * 4), uv: new Float32Array(N / 3 * 8), col: new Float32Array(N * 4), bake: new Float32Array(N / 3 * 16), edge: new Float32Array(N / 3 * 16).fill(160), idx: new Uint32Array(g.idx.length * 4) };
          c.w.forEach(([x, y, z], k) => {
            const f = x < 0 ? -1 : 1;
            for (let i = 0; i < N; i += 3) { o.pos[k * N + i] = g.pos[i] * c.r * f + x; o.pos[k * N + i + 1] = g.pos[i + 1] * c.r + y; o.pos[k * N + i + 2] = g.pos[i + 2] * c.r * f + z; o.nor[k * N + i] = g.nor[i] * f; o.nor[k * N + i + 1] = g.nor[i + 1]; o.nor[k * N + i + 2] = g.nor[i + 2] * f; }
            o.uv.set(g.uv, k * g.uv.length); o.col.set(g.col, k * N); o.bake.set(g.bake, k * g.bake.length);
            for (let i = 0; i < g.idx.length; i++) o.idx[k * g.idx.length + i] = g.idx[i] + k * N / 3;
          });
          return o;
        }));
      }
      const c = d.cars[n];
      if (c?.like) return (cache[n] = get(c.like).map(g => {
        if (g.m !== 'lacquer') return g;
        const col = g.col.slice(); for (let i = 0; i < col.length; i++) col[i] *= c.tint[i % 3];
        return { ...g, col };
      }));
      return (cache[n] = d.props[n] ? decode(d, d.props[n]) : []);
    };
    return (F = { get, cars: d.cars, geos: {} });
  }).catch(() => (F = null)));
}
export const fineCar = n => F?.cars[n];
export const fineMats = n => { const c = F?.cars[n]; return c ? [...new Set([...F.get(n), ...F.get(c.wheel), ...F.get('driver0'), ...F.get(n + '_open')].map(g => g.m))] : []; };

const SEE = new Set(['carglass', 'clear', 'headlamp', 'glow', 'lit']);
let glow = null, count = 0;
const unlit = new THREE.MeshBasicMaterial({ visible: false }); // lamps show only when lit

function model(n, mat) {
  const geos = F.geos[n] ||= F.get(n).map(g => ({ m: g.m, g: toGeometry(g) }));
  const grp = new THREE.Group(); grp.name = n;
  for (const { m, g } of geos) {
    const me = new THREE.Mesh(g, mat(m)); me.userData.m = m; me.castShadow = !SEE.has(m) && !n.startsWith('driver'); me.receiveShadow = !SEE.has(m);
    if (m === 'carglass') me.renderOrder = 2;
    grp.add(me);
  }
  return grp;
}

// Dresses a plain car `grp` with its close-up model. `mat(name)` supplies materials.
export function dressCar(grp, name, lit, mat, parked = false) {
  const c = F?.cars[name]; if (!c) return grp;
  const pick = m => (m === 'headlamp' ? (lit ? (glow ||= new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 4, 4) })) : unlit) : mat(m));
  const plain = grp.children.slice(), near = new THREE.Group(); near.visible = false;
  const body = model(name, pick); near.add(body);
  const wheels = [];
  if (parked) near.add(model(name + '#w', pick));
  else for (const [x, y, z] of c.w) {
    const w = new THREE.Group(); w.position.set(x, y, z); const s = new THREE.Group(); w.add(s);
    const m = model(c.wheel, pick); m.scale.setScalar(c.r); if (x < 0) m.rotation.y = Math.PI; s.add(m); near.add(w); wheels.push(w);
  }
  let driver = null;
  if (c.driver && !parked) { driver = model('driver' + (count++ % 3), pick); driver.position.set(c.driver[0], c.driver[1], c.driver[2]); driver.scale.setScalar(c.driver[3]); driver.visible = false; near.add(driver); }
  grp.add(near);
  const S = { grp, name, plain, near, body, wheels, driver, on: false, d: 0, open: null, pick, driven: false };
  // kept out of userData, which is copied as plain data when a group is cloned
  Object.defineProperty(grp, 'fine', { value: S, configurable: true });
  if (!parked) { const b = new THREE.Box3(); for (const me of body.children) { if (!me.geometry.boundingBox) me.geometry.computeBoundingBox(); b.union(me.geometry.boundingBox); } b.min.y = Math.min(b.min.y, 0); grp.userData.touchBox = b; }
  live.add(S);
  return grp;
}

// A parked car whose plain model stays merged into the set. `ranges` locates its triangles there.
export function parkCar(grp, name, mat, ranges, built) {
  dressCar(grp, name, false, mat, true);
  const S = grp.fine; if (!S) return grp;
  S.cut = ranges.map(([m, at, n]) => { const I = built.get(m).index; return { I, at, keep: I.array.slice(at, at + n) }; });
  return grp;
}
function show(S, on) {
  S.on = on; S.near.visible = on; for (const o of S.plain) o.visible = !on;
  for (const { I, at, keep } of S.cut || []) {
    if (on) I.array.fill(keep[0], at, at + keep.length); else I.array.set(keep, at);
    I.addUpdateRange(at, keep.length); I.needsUpdate = true;
  }
}

// Swaps in the body with its door open, for scenes that open one.
export function openDoor(grp, on) {
  const S = grp.fine; if (!S || !F.cars[S.name + '_open']) return false;
  if (!!S.opened === on) return true;
  if (on && !S.open) { S.open = model(S.name + '_open', S.pick); S.near.add(S.open); }
  S.opened = on; S.body.visible = !on; if (S.open) S.open.visible = on;
  return true;
}

// Follows a car from (x, z) as it travels. `v` is its stated speed; `out` says someone has stepped out beside it.
export function driveCar(grp, x, z, ry, v, dt, out) {
  const S = grp.fine; if (!S) return;
  let dist = v * dt;
  if (!v && S.x !== undefined) { const dx = x - S.x, dz = z - S.z, l = Math.hypot(dx, dz); if (l > 1e-4 && l < 3) dist = dx * Math.sin(ry) + dz * Math.cos(ry); }
  S.x = x; S.z = z;
  const moving = !!v || Math.abs(dist) > 1e-3;
  if (moving) S.driven = true;
  if (S.driver) S.driver.visible = S.driven && (moving || !out || !out());
  if (dist && S.on) for (const w of S.wheels) w.children[0].rotation.x += dist / F.cars[S.name].r;
}

const rooted = o => { while (o.parent) { if (!o.visible) return false; o = o.parent; } return !!o.isScene; };
const attached = o => { while (o.parent) o = o.parent; return !!o.isScene; };
const cand = [];
// Chooses which cars wear their close-up model this frame.
export function updateFine(cam) {
  if (!live.size) return;
  cand.length = 0;
  const zoom = Math.max(1, 50 / cam.fov);
  for (const S of live) {
    if (!attached(S.grp)) { if (S.seen) live.delete(S); continue; }
    S.seen = true;
    if (!rooted(S.grp)) continue;
    S.grp.getWorldPosition(_v);
    S.d = _v.distanceTo(cam.position) / Math.min(zoom, 2.5) * (S.on ? 0.9 : 1) / Math.max(0.3, S.grp.scale.x);
    cand.push(S);
  }
  cand.sort((a, b) => a.d - b.d);
  cand.forEach((S, i) => {
    const on = !!S.opened || (i < R.fineCars && S.d < R.fineCarM);
    if (on !== S.on) show(S, on);
  });
}
export function clearFine() { for (const S of live) if (!attached(S.grp)) live.delete(S); }
