// Effects, weather and destruction. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { MAGIC_FX } from './magic.js';
import { Engine } from './engine.js';
import { COMBAT_FX, dustOf } from './combat.js';
import { LIQUID_FX } from './liquid.js';
import { WORLD_FX } from './world.js';
import { EMITTER_FX } from './emitters.js';
import { C, UP, clamp, mix, mul, up, vec, norm, color } from './kit.js';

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
  const K = E.kit, r = E.rand, s = clamp(W.size / 3, 0.4, 4), heavy = (o.force ?? 6) > 10;
  const cols = W.bodies.map(b => b.c), avg = mul(cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]), 1 / cols.length);
  const g = [W.mid[0], E.floorAt(W.mid[0], W.mid[1], W.mid[2]) ?? W.base, W.mid[2]];
  E.smashed = { p: W.mid, t: E.time, r: W.size };
  const dust = mix(dustOf(K, { p: g, surface: o.surface === 'wood' ? null : o.surface }), avg, 0.2), dir = vec(o.dir);
  K.dustRing(g, dust, heavy ? 12 : 6, W.size * (heavy ? 1.1 : 0.7), 0.35 * s + 0.25, { life: heavy ? 1.6 : 1, drag: heavy ? 2.4 : 3, a: 0.4 });
  K.cloud(W.mid, dust, heavy ? 4 : 3, 0.4 * s + 0.25, 2 + s * 1.5, { dust: true, a: 0.35, life: heavy ? 1.3 : 0.9, rad: W.size * 0.3 });
  const kind = o.surface === 'glass' ? 'shard' : !o.surface || o.surface === 'wood' ? 'plank' : 'rock';
  K.chunks(kind, W.mid, cols, heavy ? 16 : 6, heavy ? 10 : 5, 0.12 + 0.12 * s, { rad: W.size * 0.3, dir: dir ? norm([dir[0] * 0.5, 1, dir[2] * 0.5]) : UP, spread: 1.2, life: heavy ? 5 : 2.5, g: heavy ? 1.2 : 1 });
  if (heavy) {
    K.ring(up(g, 0.15), mix(dust, [1, 1, 1], 0.5), W.size * 0.3, W.size * 1.6, 0.5, { n: UP, cell: C.shock, a: 0.5, gain: 1.4, add: 0.6 });
    K.glow(W.mid, [1, 0.85, 0.6], W.size * 0.6, 0.25, { a: 0.5, gain: 2, fin: 0 });
    // bright scraps from stalls and parade floats
    const bright = cols.filter(c => Math.max(...c) - Math.min(...c) > 0.12);
    if (bright.length > 2) K.flutter([C.confetti, C.paper], W.mid, bright, 30, 11, 0.16, { floor: g[1], rad: W.size * 0.3, grav: 5, drag: 1.8, spread: 1.2, life: 3.5, sway: 1.5 });
    for (let i = 0; i < 3; i++) K.puff(up(g, 0.5 + r() * W.size * 0.3), [r.sym(3), r.range(2, 4), r.sym(3)], dust, W.size * 0.25, 1.5, { dust: true, a: 0.3, drag: 1.5, delay: 0.1 + i * 0.05 });
  }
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
