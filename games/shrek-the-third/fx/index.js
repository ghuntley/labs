// Effects and cosmetic physics. PLACEHOLDER: the fx owner replaces this.
import * as THREE from '../vendor/three.module.min.js';
import { rng } from '../core/math.js';

const COL = [[/fire|flame|explo|cannon|ember|torch|candle|fuse|spark/, '#ff8a30'], [/magic|poof|zap|spell|lightning/, '#c080ff'], [/splash|water|ripple|rain|tear|drip|wake|fountain/, '#80c0ff'], [/coin|pickup|star|idea|firework/, '#ffd040'], [/heart|petal|confetti/, '#ff6090'], [/stink|fart|burp|goo|leaves|pollen/, '#90c040'], [/mud|debris|splinter|dust|crumb/, '#8a7050'], [/roar|hit|bonk|clang|slash|shock/, '#fff0c0']];
const colOf = (n, c) => new THREE.Color(c ?? COL.find(([r]) => r.test(n))?.[1] ?? '#dddddd');

export async function createFx(R) {
  const MAX = 1500, geo = new THREE.IcosahedronGeometry(1, 0), mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
  mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, new THREE.Color()); R.scene.add(mesh);
  const P = [], E = new Set(), r = rng(7), m4 = new THREE.Matrix4();
  const add = (pos, v, c, s, life, grav = 4) => { if (P.length < MAX) P.push({ p: [...pos], v, c, s, life, t: 0, grav }); };
  const where = o => (o.actor ? (o.onActor ? o.actor.chest : o.pos || o.actor.pos) : o.prop ? o.prop.pos : o.pos) || [0, 1, 0];
  const noop = { remove() {}, set() {}, stop() {} };
  return {
    async preload() {}, setWorld() {},
    spawn(name, o = {}) { const p = where(o), c = colOf(name, o.color), k = o.scale || 1, n = Math.ceil(14 * Math.max(0.3, R.q.particles)); for (let i = 0; i < n; i++) add(p, [r.range(-3, 3) * k, r.range(0, 4) * k, r.range(-3, 3) * k], c, 0.08 * k, r.range(0.4, 0.9)); },
    emit(name, o = {}) { const e = { name, o: { ...o }, c: colOf(name, o.color), acc: 0, object: new THREE.Object3D() }; e.set = p => Object.assign(e.o, p); e.stop = () => E.delete(e); E.add(e); return e; },
    shots(list) { for (const s of list || []) add(s.pos, [0, 0, 0], colOf(s.kind === 'fire' ? 'fire' : 'magic'), 0.15, 0.05, 0); },
    shatter(obj) { obj.visible = false; }, restore(obj) { obj.visible = true; },
    // Cosmetic rigid body: {object, vel, spin, radius, mass, bounce, life} -> {push(v), remove}
    body: () => ({ ...noop, push() {} }),
    // Rope or chain between two points or objects: {from, to, length, kind:'rope'|'chain'|'hair'|'vine'|'string', width} -> {set, remove}
    rope: () => ({ ...noop }),
    // Hanging cloth: {pos, size:[w,h], yaw, color, map, kind:'flag'|'banner'|'curtain'|'sail', pin} -> {object, set, remove}
    cloth: () => ({ ...noop }),
    // Temporary ground mark: {kind:'scorch'|'mud'|'splat'|'crack'|'footprint', pos, normal, size, color, life}
    decal: () => ({ ...noop }),
    burst() {}, // radial impulse on loose bodies: burst(pos, radius, force)
    update(dt) {
      for (const e of E) { e.acc += dt * 12 * (e.o.rate ?? 1) * Math.max(0.3, R.q.particles); const p = where(e.o), sz = Array.isArray(e.o.size) ? e.o.size : [0.3, 0.3, 0.3]; while (e.acc > 1) { e.acc--; add([p[0] + r.range(-0.5, 0.5) * sz[0], p[1] + r.range(-0.5, 0.5) * sz[1], p[2] + r.range(-0.5, 0.5) * (sz[2] ?? sz[0])], [r.range(-0.3, 0.3), 1.2, r.range(-0.3, 0.3)], e.c, 0.07 * (e.o.scale || 1), 1.2, 0); } }
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.t += dt; if (q.t > q.life) { P[i] = P[P.length - 1]; P.pop(); } }
      for (const q of P) { q.v[1] -= q.grav * dt; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt; const s = q.s * (1 - q.t / q.life); m4.makeScale(s, s, s).setPosition(...q.p); mesh.setMatrixAt(n, m4); mesh.setColorAt(n++, q.c); }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    clear() { P.length = 0; }, trim() { P.length = 0; },
  };
}
