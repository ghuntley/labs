import { TREES, BUSHES, COVER, LANES, EDGE, STANDS, MODEL, MODEL_LO, ground, seats, inStand, vista } from './arena.js';
import { rng, noise2, fbm2, smooth, clamp } from '../core/math.js';
import { scatter, distToPath } from '../core/kit.js';

const HUES = ['#8e2430', '#27457f', '#3c6a34', '#6a3a78'];
const at = (a, r, y = 0) => [Math.sin(a) * r, y, Math.cos(a) * r];
const on = (x, z, dy = 0) => [x, ground(x, z) + dy, z];

function woods(root, world, q, list = TREES) {
  const k = clamp(0.2 + 0.8 * (q.foliage ?? 1), 0.3, 1), by = { oak: [], pine: [], birch: [], apple_tree: [] };
  list.forEach(([x, z, yaw, s], i) => {
    if (i % 10 >= k * 10) return;
    const d = Math.hypot(x, z), n = noise2(x * 0.03, z * 0.03, 5);
    const kind = d < 50 ? (i % 3 ? 'oak' : i % 2 ? 'birch' : 'apple_tree') : n > 0.55 ? 'pine' : n < 0.3 ? 'birch' : 'oak';
    by[kind].push([x, ground(x, z) - 0.3, z, yaw, s * (kind === 'apple_tree' ? 1.5 : 1.35 + d / 160)]);
  });
  for (const kind in by) if (by[kind].length) root.add(world.scatter(kind, by[kind]));
}

// A few cottages down the valley toward the castle.
function hamlet(bits, r, z0 = -70) {
  const kinds = ['cottage', 'tudor', 'gable', 'cottage'];
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1, z = z0 - i * 11 - r.range(0, 5), x = s * r.range(12, 16 - z * 0.22);
    bits.push({ kind: 'house', variant: kinds[i % 4], pos: on(x, z, -0.4), yaw: -s * r.range(0.6, 1.3), scale: r.range(0.9, 1.15) });
  }
}

export async function build(ctx) { return ctx.variant === 'title' ? meadow(ctx) : lists(ctx); }

async function lists({ R, root, world, cast, fx, variant, q }) {
  const r = rng(21), dark = variant === 'dusk' || variant === 'night', race = variant === 'day';
  const model = R.loadModel((q.detail ?? 2) >= 2 ? MODEL : MODEL_LO);
  const worn = (x, z) => {
    const d = Math.hypot(x, z), n = noise2(x * 0.18, z * 0.18, 3) * 3;
    if (race) return Math.max(clamp((3 - Math.abs(d - 17) - n * 0.3) / 1.2), clamp((4 - d + n) / 2) * 0.7);
    return clamp((17.5 - d + n * 1.6) / 4);
  };
  const trod = (x, z) => { const d = Math.hypot(x, z); return clamp(1 - Math.abs(d - 27) / 7) * (0.6 + 0.4 * noise2(x * 0.3, z * 0.3, 7)); };
  const t = world.terrain({ bounds: [-220, -220, 220, 220], height: ground, res: 160, seed: 4, layers: [
    'grass', { mat: 'meadow', noise: 0.5, noiseScale: 18, amount: 0.85 },
    { mat: 'forest_floor', mask: (x, z) => smooth((Math.hypot(x, z) - 42) / 10) * (vista(x, z) ? 0 : 0.8) },
    { mat: 'dirt', mask: (x, z) => Math.max(worn(x, z), trod(x, z)), amount: 1, tint: '#8c6c4c' },
    { mat: 'sand', mask: (x, z) => (race ? 0 : clamp((12 - Math.hypot(x, z) + noise2(x * 0.25, z * 0.25, 2) * 4) / 5) * 0.55), tint: '#b89a70' },
    { mat: 'mud', mask: (x, z) => worn(x, z) * smooth((fbm2(x * 0.2, z * 0.2, 2, 4) - 0.55) * 6) * 0.5 },
    { mat: 'rock', slope: [34, 90], scale: 1.6 },
  ], paths: LANES.map(path => ({ path, width: 4 })) });
  root.add(t);
  root.add(world.grass({ on: t, bounds: [-50, -50, 50, 50], kind: 'grass', density: 0.9, flowers: 0.03, mask: (x, z) => (inStand(x, z) ? 0 : 1 - Math.max(worn(x, z), trod(x, z) * 0.8)) }));
  root.add(world.backdrop({ kind: 'village', radius: 420, castle: Math.PI + 0.08, seed: 6, haze: 0.6 }));
  woods(root, world, q);
  root.add(world.scatter('bush', BUSHES.filter((_, i) => i % 3), { height: ground }));
  root.add(world.scatter('flowers', BUSHES.filter((_, i) => !(i % 3)).map(([x, z, yaw, s]) => [x, ground(x, z), z, yaw, s * 1.6])));
  if ((q.detail ?? 2) >= 2) root.add(world.scatter('fern', TREES.slice(0, 60).map(([x, z, yaw, s]) => [x + 2, ground(x + 2, z + 1), z + 1, yaw, s * 1.5])));
  root.add(await model);

  const put = (k, pos, yaw = 0, o) => { const p = world.prop(k, o); p.position.set(...pos); p.rotation.y = yaw; root.add(p); return p; };
  const bits = [], add = (kind, a, d, o = {}) => bits.push({ kind, pos: at(a, d, o.y || 0), yaw: a + Math.PI + (o.turn || 0), ...o });

  // Braziers flank each gateway and the ends of the stands.
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const a = i * Math.PI / 2 + s * 0.21;
    put('brazier', at(a, EDGE + 1.1), a, { lit: true, light: dark ? 1.3 : 0.4, scale: 1.3 });
  }
  // The fair fills the gaps between stands and lanes.
  const stalls = ['fruit', 'bread', 'pottery', 'cloth'];
  for (let i = 0; i < 8; i++) {
    const lane = (i >> 1) * Math.PI / 2, s = i % 2 ? 1 : -1, a = lane + s * 0.27;
    add('stall', a, 30.5, { variant: stalls[i % 4], turn: -s * 0.5 });
    add(i % 2 ? 'c_crates' : 'c_kegs', a + s * 0.075, 32.5, { turn: r.range(-1, 1) });
    add(i % 3 ? 'c_produce' : 'c_sacks', a - s * 0.07, 32, { turn: r.range(-1, 1) });
    add(['weapon_rack', 'target', 'dummy', 'haybale'][i % 4], a + s * 0.02, 27.6, { turn: r.range(-0.4, 0.4), variant: i % 4 === 2 ? 'knight' : undefined });
    // tents and wagons further down each lane
    const b = lane + s * 0.2;
    bits.push({ kind: i % 3 === 0 ? 'wagon' : 'tent', pos: on(at(b, 40)[0], at(b, 40)[2]), yaw: b + Math.PI - s * 0.8, tint: HUES[i % 4], scale: i % 3 === 0 ? 1 : 1.3, variant: i % 3 === 0 ? 'caravan' : 'pavilion' });
  }
  // Thrones in the royal box.
  const box = STANDS.find(s => s.royal);
  for (const o of [-0.05, 0.05]) add('throne', box.a + o, box.r + box.step * 2.5, { y: box.base + 2 * box.rise, scale: 0.8 });
  for (const [x, z, k, v] of COVER) bits.push({ kind: k, pos: [x, 0, z], yaw: 0, variant: v, scale: k === 'boulder' ? 0.7 : 1 });
  for (const [x, z, k] of COVER) if (k !== 'boulder') bits.push({ kind: 'c_straw', pos: [x + 1.1, 0, z + 0.7], yaw: x, scale: 1.2 });
  for (let i = 0; i < ((q.detail ?? 2) >= 2 ? 40 : 10); i++) { const a = r.range(0, 6.28), d = r.range(19.5, 21.8); bits.push({ kind: i % 3 ? 'c_pebbles' : 'c_weeds', pos: at(a, d), yaw: a * 3, scale: r.range(0.7, 1.3) }); }
  for (let i = 0; i < 16; i++) { const a = r.range(0, 6.28), [x, , z] = at(a, r.range(44, 80)); bits.push({ kind: ['boulder', 'rocks', 'log', 'stump'][i % 4], pos: on(x, z, -0.15), yaw: a, scale: r.range(0.8, 1.6) }); }
  if ((q.detail ?? 2) >= 2) hamlet(bits, r);
  root.add(world.batch(bits));

  const decals = [];
  if (!race) decals.push({ kind: 'medallion', pos: [0, 0, 0], size: 8, opacity: 0.3, tint: '#c8b088' });
  for (let i = 0; i < 34; i++) {
    const kind = race ? ['ruts', 'footprints', 'dirt', 'mud'][i % 4] : ['scuff', 'straw', 'dirt', 'footprints', 'mud', 'leaves'][i % 6], a = r.range(0, 6.28);
    decals.push({ kind, pos: at(a, race ? r.range(15.5, 18.5) : r.range(3, 20)), size: r.range(1.5, 3.5), rot: race ? a + Math.PI / 2 : r.range(0, 6.28), opacity: 0.6 });
  }
  root.add(world.decals(decals));
  if (dark) for (const s of STANDS) R.addLight?.({ pos: at(s.a, s.r - 1.5, 4.5), color: '#ffb070', intensity: 30, range: 16, flicker: 'fire' });

  // Banners over the stands.
  if (fx?.cloth && (q.detail ?? 2) > 0) STANDS.forEach((s, i) => { for (const o of [-0.5, 0.5]) { const a = s.a + o * s.half, top = s.base + (s.rows - 1) * s.rise; fx.cloth({ kind: 'banner', pos: at(a, s.r + s.rows * s.step - 0.25, top + (s.royal ? 4.1 : 3.5)), size: [1.5, 2.6], yaw: a + Math.PI, color: s.royal ? '#c89a2a' : HUES[i], trim: '#e0b040', emblem: ['crown', 'sun', 'crown', 'fleur'][i] }); } });

  // Spectators fill the stands and line the barrier, and cheer whenever someone is knocked flat.
  const crowds = []; let cheer = 0, kos = 0;
  if ((q.crowd ?? 1) > 0.25) {
    const fill = (list, p) => list.filter(() => r() < p).map(([x, y, z, yaw]) => [x + r.range(-0.12, 0.12), y, z + r.range(-0.08, 0.08), yaw + r.range(-0.15, 0.15)]);
    const k = clamp((q.crowd ?? 1) * ((q.detail ?? 2) < 2 ? 0.6 : 1), 0.2, 1.2);
    const folk = STANDS.filter(s => !s.royal).flatMap(s => fill(seats(s), 0.62 * k));
    const court = fill(seats(box, 1.1).filter(p => Math.abs(Math.atan2(Math.sin(p[3] - Math.PI - box.a), Math.cos(p[3] - Math.PI - box.a))) > 0.09 || p[1] < box.base + 0.8), 0.7 * k);
    const rail = [];
    for (let i = 0; i < 60 * k; i++) { const a = r.range(0, 6.28), g = Math.abs(Math.sin(a * 2)); if (g < 0.5) continue; rail.push([...at(a, EDGE + r.range(1.3, 2.4)), a + Math.PI + r.range(-0.3, 0.3)]); }
    for (const [kind, anim, list, seed] of [['townsfolk', 'sit', folk, 7], ['nobles', 'idle', court, 8], ['townsfolk', 'idle', rail, 9]]) {
      const c = list.length && cast.crowd(list.length, { kind, anim, spots: list, seed, scaled: true, shadows: false, staySeated: anim === 'sit' });
      if (c) { root.add(c.object); crowds.push({ c, anim, wait: 0 }); }
    }
  }
  return {
    update(dt, rdt, g) {
      if (!crowds.length) return;
      if (g.stats.kos > kos || g.ui.activity) { if (cheer <= 0) crowds.forEach((o, i) => { o.wait = 0.05 + i * 0.25; }); cheer = 2.8; }
      kos = g.stats.kos;
      for (const o of crowds) { if (o.wait > 0 && (o.wait -= dt) <= 0) o.c.play('cheer'); o.c.update(dt); }
      if (cheer > 0 && (cheer -= dt) <= 0) for (const o of crowds) { o.wait = 0; o.c.play(o.anim); }
    },
    dispose() { for (const o of crowds) o.c.dispose(); },
  };
}

// Behind the main menu: a hillside meadow above the road to Far Far Away.
function meadow({ root, world, q }) {
  const r = rng(5);
  const road = [[-9, 6], [-5, 1], [-2.5, -4], [1.5, -9], [4, -16], [0, -26], [-5, -36], [-1, -50], [8, -70], [6, -110]];
  const hill = (x, z) => {
    const near = smooth((Math.hypot(x, z * 0.8) - 6) / 14);
    const roll = (fbm2(x * 0.035, z * 0.035, 3, 12) - 0.4) * 7 * near;
    const sides = smooth((Math.abs(x - 4) - 16) / 50) * 7;
    const fall = smooth((-z - 30) / 80) * 3;
    return Math.max(roll, -0.5) + sides * near + fall + smooth((z - 20) / 40) * 6;
  };
  const P = (x, z, dy = 0) => [x, hill(x, z) + dy, z];
  const t = world.terrain({ bounds: [-220, -260, 220, 120], height: hill, res: 160, seed: 4, layers: [
    'grass', { mat: 'meadow', noise: 0.55, noiseScale: 14, amount: 0.9 },
    { mat: 'forest_floor', mask: (x, z) => smooth((Math.abs(x - 4) - 24) / 12) * 0.7 },
  ], paths: [{ path: road, width: 2.2 }] });
  root.add(t);
  const off = (x, z) => smooth((distToPath(x, z, road) - 1.2) / 1.5);
  root.add(world.grass({ on: t, bounds: [-30, -50, 34, 16], kind: 'meadow', density: 1.1, flowers: 0.06, mask: (x, z) => off(x, z) * (z > -1 && Math.abs(x) < 6 ? 0 : 1) }));
  root.add(world.grass({ on: t, bounds: [-6, -1, 6, 12], kind: 'lawn', density: 1, flowers: 0.02, mask: off }));
  root.add(world.backdrop({ kind: 'village', radius: 420, castle: Math.PI - 0.12, seed: 6, haze: 0.6 }));

  // Woods close in on both sides and leave the valley open.
  const open = (x, z) => Math.abs(x - 6 - (-z) * 0.05) < 13 + Math.max(0, -z) * 0.3;
  const k = clamp(0.45 + 0.55 * (q.foliage ?? 1), 0.5, 1);
  const trees = scatter(Math.round(170 * k), [-110, -170, 120, 30], { seed: 3, gap: 5, ok: (x, z) => !open(x, z) && Math.hypot(x, z) > 16, size: [1, 1.7] });
  const by = { oak: [], pine: [], birch: [] };
  trees.forEach(([x, z, yaw, s], i) => by[Math.abs(x) > 50 && i % 2 ? 'pine' : i % 5 === 0 ? 'birch' : 'oak'].push([...P(x, z, -0.3), yaw, s * 1.3]));
  for (const kind in by) root.add(world.scatter(kind, by[kind]));
  const bits = [], add = (kind, x, z, yaw = 0, o = {}) => bits.push({ kind, pos: P(x, z, o.dy || 0), yaw, ...o });
  // Framing trees.
  add('oak', 11, -9, 1, { variant: 'umbrella', scale: 1.5, dy: -0.2 }); add('oak', -12, -14, 2, { scale: 1.9, dy: -0.2 }); add('oak', 17, -24, 4, { scale: 1.7 }); add('birch', -9, -24, 1, { scale: 1.4 }); add('apple_tree', 10, -30, 0, { scale: 1.6 });
  add('signpost', 5.4, -9, -0.5); add('boulder', 7.5, -11, 0.4, { variant: 'mossy', scale: 0.8, dy: -0.2 }); add('rocks', 6.2, -12.5, 1); add('log', -7, -12, 0.7); add('stump', -3.5, -13, 0); add('mushrooms', -3.1, -12.3, 0, { scale: 1.5 });
  add('boulder', -8, -17, 2, { variant: 'mossy', scale: 1.1, dy: -0.3 });
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = r.range(-34, -3), x = s * r.range(5, 16) + 2; if (off(x, z) > 0.9) add(i % 3 ? 'bush' : 'fern', x, z, r.range(0, 6), { scale: r.range(0.9, 1.8), variant: i % 3 === 1 ? 'flowering' : undefined }); }
  for (let i = 0; i < 22; i++) { const x = r.range(-9, 10), z = r.range(-16, 0); if (off(x, z) > 0.9 && Math.hypot(x, z) > 3.2) add('flowers', x, z, r.range(0, 6), { scale: r.range(0.7, 1.1), variant: ['mixed', 'yellow', 'white', 'red', 'blue'][i % 5] }); }
  for (let i = 0; i < 6; i++) add('fence', -9 - i * 0.6 + (i > 2 ? -3 : 0), -27 - i * 3, Math.PI / 2 + 0.2, { variant: 'rail' });
  const kinds = ['cottage', 'tudor', 'gable'];
  for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = -62 - i * 10, x = 6 + s * r.range(11, 14 - z * 0.15); add('house', x, z, -s * r.range(0.5, 1.2), { variant: kinds[i % 3], dy: -0.5 }); }
  root.add(world.batch(bits));
  return {};
}
