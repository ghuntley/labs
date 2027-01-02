// Effects, weather and destruction. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { MAGIC_FX } from './magic.js';
import { Engine } from './engine.js';
import { COMBAT_FX, dustOf } from './combat.js';
import { LIQUID_FX } from './liquid.js';
import { WORLD_FX } from './world.js';
import { EMITTER_FX } from './emitters.js';
import { C, T, UP, GOLD, clamp, mix, mul, add, up, vec, norm } from './kit.js';

export const EFFECTS = { ...COMBAT_FX, ...MAGIC_FX, ...LIQUID_FX, ...WORLD_FX };
export const EMITTERS = EMITTER_FX;

const url = (R, p) => (R.assets?.url ? R.assets.url(p) : new URL('../' + p, import.meta.url).href);

async function texture(R, path, repeat, max) {
  const img = new Image(); img.decoding = 'async'; img.src = url(R, path);
  await img.decode();
  let src = img;
  if (img.width > max) { const c = document.createElement('canvas'); c.width = c.height = max; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, max, max); src = c; }
  const t = new THREE.Texture(src);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; t.name = path;
  return t;
}
// A plain soft dot, should the atlas fail to load.
function fallback() {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot((x % 32) - 15.5, (y % 32) - 15.5) / 15, a = clamp(1 - r), i = (y * n + x) * 4;
    d[i] = a * a * 255; d[i + 1] = 160; d[i + 2] = a ** 4 * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// Dust and chips thrown up when a prop breaks.
function smashFx(E, W, o) {
  const K = E.kit, r = E.rand, s = clamp(W.size / 3, 0.4, 4), heavy = (o.force ?? 6) > T.heavyForce;
  const cols = W.bodies.map(b => b.c), avg = mul(cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]), 1 / cols.length);
  const g = [W.mid[0], E.floorAt(W.mid[0], W.mid[1], W.mid[2]) ?? W.base, W.mid[2]];
  E.smashed = { p: W.mid, t: E.time, r: W.size };
  const dust = mix(dustOf(K, { p: g, surface: o.surface === 'wood' ? null : o.surface }), avg, 0.2), dir = vec(o.dir);
  const kind = o.surface === 'glass' ? 'shard' : !o.surface || o.surface === 'wood' ? 'plank' : 'rock';
  if (!heavy) {
    K.dustRing(g, dust, 6, W.size * 0.7, 0.35 * s + 0.25, { life: 1, drag: 3, a: 0.4 });
    K.cloud(W.mid, dust, 3, 0.4 * s + 0.25, 2 + s * 1.5, { dust: true, a: 0.35, life: 0.9, rad: W.size * 0.3 });
    K.chunks(kind, W.mid, cols, 6, 5, 0.12 + 0.12 * s, { rad: W.size * 0.3, dir: dir ? norm([dir[0] * 0.5, 1, dir[2] * 0.5]) : UP, spread: 1.2, life: 2.5 });
    return;
  }
  // flattened by a giant: everything bursts out sideways and high, sized to read from far off
  const f = dir ? norm([dir[0], 0, dir[2]], [0, 0, 1]) : [0, 0, 1], side = [f[2], 0, -f[0]], Z = Math.max(W.size, 3);
  const out = (i, lift = 1) => norm(add(add(mul(side, i % 2 ? 1 : -1), f, r.sym(0.6)), UP, lift));
  K.dustRing(g, dust, 12, Z * 1.6, Z * 0.32, { life: 1.4, drag: 2.2, a: 0.35, r0: Z * 0.5 });
  for (let i = 0, n = K.n(6); i < n; i++) K.puff(up(g, Z * 0.3), mul(out(i, 0.4), r.range(8, 14)), dust, Z * 0.4, 1.2, { dust: true, a: 0.35, drag: 2, grav: -1 });
  const lit = cols.map(c => mix(c, [1, 0.9, 0.75], 0.25));
  for (let i = 0; i < 2; i++) {
    K.chunks(kind, W.mid, lit, 12, 26, Z * 0.16, { rad: Z * 0.3, dir: out(i, 1.3), spread: 0.55, life: 5, g: 1.5 });
    // splinters that catch the light
    for (let j = 0, n = K.n(14); j < n; j++) K.shape(C.splinter, W.mid, mul(r.cone(out(i, 1.2), 0.6), r.range(14, 26)), r.pick(lit), Z * r.range(0.1, 0.18), r.range(1.2, 1.8), { lit: 0.5, gain: 1.2, grav: 21, drag: 0.3, rot: r() * 6, spin: r.sym(12), floor: g[1] + 0.1 });
  }
  K.ring(up(g, 0.2), mix(dust, [1, 1, 1], 0.5), Z * 0.4, Z * 2.4, 0.45, { n: UP, cell: C.shock, a: 0.5, gain: 1.4, add: 0.7 });
  // a crunch on either flank
  const B = Math.min(Z, K.room(g) * 0.22);
  for (let i = 0; i < 2; i++) {
    const p = add(up(g, Z * 0.4), side, (i ? 1 : -1) * Z * 1.1);
    K.shape(C.burst2, p, [0, 0, 0], GOLD, B * 0.4, 0.25, { lit: 0, gain: 1.6, add: 0.3, k: 0.8, fin: 0, fout: 0.6, rot: r() * 6, to: B * 0.55, grow: 3, pop: 0.06, push: Z * 0.5 });
    K.sparks(p, [1, 0.85, 0.55], 8, 22, { dir: out(i, 0.8), spread: 0.7, size: Z * 0.025, life: 0.5, grav: 15, drag: 2, str: 0.06 });
    for (let j = 0, n = K.n(2); j < n; j++) K.shape(C.star, p, mul(out(i, 1.2), r.range(12, 18)), GOLD, B * 0.12, 0.8, { lit: 0.2, gain: 1.6, drag: 1.5, grav: 10, spin: r.sym(10), pop: 0.1, push: Z * 0.5 });
  }
  K.light(up(g, Z), [1, 0.8, 0.5], 80, 0.3, Z * 5);
  // bright scraps from stalls and parade floats
  const bright = cols.filter(c => Math.max(...c) - Math.min(...c) > 0.12);
  if (bright.length > 2) K.flutter([C.confetti, C.paper], W.mid, bright, 40, 18, Z * 0.06, { floor: g[1], rad: Z * 0.3, grav: 6, drag: 1.6, spread: 1.2, life: 3.5, sway: 1.5 });
}

export async function createFx(R) {
  const E = new Engine(R, EFFECTS, EMITTERS);
  const max = (R.q?.level ?? 3) === 0 ? 512 : (R.q?.level ?? 3) === 1 ? 1024 : 4096;
  const [atlas, noise] = await Promise.all([texture(R, 'assets/fx/atlas.webp', false, max), texture(R, 'assets/fx/noise.webp', true, 512)].map(p => p.catch(err => { console.warn('fx: texture failed', err?.message || err); return fallback(); })));
  E.U.tAtlas.value = atlas; E.U.tNoise.value = noise;
  let thuds = 0;
  E.onThud = (b, v) => {
    const size = Math.max(b.hx, b.hy, b.hz); if (size < 0.4 || thuds > 3) return; thuds++;
    E.kit.puff([b.x, b.floor + size * 0.5, b.z], [E.rand.sym(1.5), 1, E.rand.sym(1.5)], mix(dustOf(E.kit, { p: [b.x, b.y, b.z] }), b.c, 0.3), Math.min(size * 1.3, 2.5), 1, { dust: true, a: 0.3 });
  };
  let warmed = false;

  return {
    engine: E,
    async preload(names = []) {
      if (warmed) return; warmed = true;
      try { await R.loadMaterials?.(['wood_rough', 'rock', 'ceramic', 'gingerbread']); } catch { /* chips fall back to plain colour */ }
    },
    setWorld(world, def) { E.setWorld(world, def); },
    // o: { pos, actor, fig, dir, normal, to, surface, scale, color, dur, radius, count, size }
    spawn(name, o = {}) { return E.spawn(name, o); },
    // o: { pos, actor (follow), offset, size, scale, color, rate, to, dir }
    emit(name, o = {}) { return E.emit(name, o || {}); },

    // Break an object into physical pieces. restore(obj) puts it back.
    shatter(obj, o = {}) {
      if (!obj) return;
      o = o || {};
      E.wrecks.remove(obj);
      if (!o.quiet && obj.visible !== false) {
        const W = E.safe('shatter', () => E.wrecks.add(obj, { ...o, dir: vec(o.dir), point: vec(o.point) }, E.rand));
        if (W) E.safe('shatter fx', () => smashFx(E, W, o));
      }
      obj.visible = false;
    },
    restore(obj) { if (!obj) return; E.wrecks.remove(obj); obj.visible = true; },

    // Not used by any act; kept so the interface holds.
    rope(o) { return { set() {}, remove() {} }; },
    cloth(o) { return { object: new THREE.Group(), remove() {} }; },
    physics: { add(obj, o) { return { obj }; }, push() {}, clear() {} },
    bubble(o = {}) { const object = new THREE.Group(); return { object, pop() { object.visible = false; }, remove() { object.removeFromParent(); } }; },
    hasModel: () => false,
    async model(id, p = {}) { const g = new THREE.Group(); g.name = 'fx:' + id; return g; },

    update(dt, rdt, camera) { thuds = 0; E.update(dt, rdt, camera); },
    clear() { E.clear(); },
    trim() { E.wrecks.dispose(); },
    stats() { return { sprites: E.sprites.count, drawn: E.sprites.drawn || 0, ribbon: E.ribbons.n, runs: E.runs.length, emitters: E.emitters.size, fields: E.fields.size, chunks: E.chunks.total, pieces: E.wrecks.live, errors: E.errors || 0 }; },
  };
}
