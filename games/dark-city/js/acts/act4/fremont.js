// The Fremont: a picture palace at closing time, its marquee strung with bulbs and a blade of blue neon.
import { smooth } from '../../core/util.js';
import { street } from '../../sets/common.js';
import { model, THREE, PI, H, glow, dimmer, light, glows, mesh, card, image, picMat, std, many, motion } from './build.js';
import * as A from './arch.js';
import { crop } from './signs.js';
import { E, W, collide, lampAt, deco, dial } from './kit.js';

const FX = -12, Y = 0.14, CW = 22; // face of the cinema, pavement height, width of the front
const BZ = 15, BX = -5.3;           // where the bus pulls in
// Cinema frame to world.
export const F = (x, y, z) => [FX + z, Y + y, -x];
const STONE = ['limestone', { color: 0x8a7c64, grime: 1.1 }], STONE2 = ['stone', { color: 0x5a4c40, grime: 1.2 }], MARBLE = ['marble', { color: 0x3a2420, rough: 0.3 }];
const GILT = ['brass', { color: 0xa88448 }], ENAMEL = ['enamel', { color: 0x4a1c18, wear: 0.8 }], DOORW = ['woodDark', { color: 0x3e2618 }];
const BULB = 0xffd08a, NEON = 0x4878ff;

export default function fremont(k) {
  k.vary({ look: 'night', amb: 'street', mats: ['limestone', 'stone', 'marble', 'brass', 'enamel', 'woodDark', 'terrazzo'],
    lookOpts: { fog: 0.014, fogCol: [0.02, 0.024, 0.018], amb: [0.05, 0.062, 0.055], wet: 0.85, haze: 0.8, lampCast: 0.3, coolCast: 0, tame: 0, olive: 0.5, meter: 0.014, fill: [0.07, 0.07, 0.065], rim: [0.08, 0.1, 0.12] },
    env: { ground: 0 } });
  street(k, { len: 110, z0: -55, seed: 707, gaps: [[-1, 0, CW]], cars: 3, noCars: [[-30, 40]], styles: ['tenement', 'deco', 'victorian', 'office', 'hotel', 'brownstone'], low: 16, high: 40 });
  k.strip(o => (o.t === 'street' && o.x < 0 && o.z > 4 && o.z < 26) || (o.t === 'light' && o.pos[0] < 0 && o.pos[2] > 4 && o.pos[2] < 26));
  k.world.solids = k.world.solids.filter(s => !(s.x < -7 && s.x > -8 && s.z > 4 && s.z < 26 && s.hw < 0.5));
  k.area(-13, -40, 10.5, 40);

  // collision in the cinema's frame
  const wall = (x, z, w, d, h = 6, cam = true) => { const p = F(x, 0, z); collide(k, p[0], 0, p[2], d, h, w, { cam }); };
  wall(0, -6, CW, 8, 24); // back of the lobby at z = -2
  for (const s of [-1, 1]) wall(s * 8.5, -1, 5, 2.4, 24);
  wall(0, -0.6, 2.2, 1.8, 3, false);
  k.floor(-14, -6, -10.4, 6, null, { y: Y, cam: false });

  dial(k, 'marquee', 1); dial(k, 'booth', 1);
  model(k, cinema, { seed: 7 });

  // inside the box office
  const inB = (id, x, y, z, yaw = 0, o = {}) => { const p = F(x, y, z); return deco(k, id, p[0], p[2], yaw + H, { y: p[1], ...o }); };
  inB('phone', 0.6, 1.0, -0.05, 0.4); inB('fan', -0.75, 2.0, -1.3, 0.5, { s: 0.8 }); inB('clockWall', 0.55, 1.75, -1.4, 0, { variant: 'station', s: 0.8 });
  inB('papers', -0.55, 1.0, -0.1, 0.3, { s: 0.7, variant: 'letters' }); inB('cup', -0.2, 1.0, -0.15, 0, { variant: 'mug' });
  k.thing('case', { at: F(2.1, 0, -1.6), yaw: H + 0.3, lift: 0.2, size: 0.3 }, t => t.prop('suitcase', 0, 0, 0, { y: 0, variant: 'brown', s: 0.85 }));

  // the bus, and the cabin seen from within
  k.thing('bus', { at: [BX, 0, -60], lift: 1.8, size: 5 }, t => t.car('bus', 0, 0, 0, { y: 0, text: 'SHELL BEACH', color: 0x2c4a3a, color2: 0xc8bc98, clearGlass: true }));
  k.thing('cabin', { at: [BX, 0, BZ], show: false }, t => model(t, cabin, { seed: 3 }));

  // bus stop
  k.prop('bench', -9.9, BZ + 1.5, E, { y: Y });
  k.block(-7.5, 0, BZ + 4.6, 0.3, 3, 0.3);
  k.street('lamp', -7.5, BZ + 8, E, { y: Y }); lampAt(k, -8.3, 4.6, BZ + 8, 60, { range: 18, color: 0xffc080 });
  lampAt(k, -8.5, 4.2, BZ + 2, 22, { range: 12, color: 0xffd8a8, haze: 0.4 });
  k.street('trash', -7.6, BZ - 3, 0, { y: Y }); k.street('hydrant', 7.6, 8, W, { y: Y }); k.street('newsstand', 9.2, -14, W, { y: Y });
  k.crowd(6, 8, -40, 10, 40, { paths: [[[8.7, Y, -45], [8.7, Y, 45]]] });
  for (let i = 0; i < 6; i++) k.decal(i % 2 ? 'papers' : 'stain', -9 - (i % 3), Y + 0.01, -8 + i * 5, 1, { rot: i });

  const mk = (n, x, z, yaw) => { const p = F(x, 0, z); k.mark(n, p[0], p[2], yaw + H, Y); };
  { const p = F(0, 0.42, -0.6); k.mark('seat', p[0], p[2], E, p[1]); } mk('start', -2.0, -0.6, 0); mk('switch', 1.6, -1.45, PI);
  k.mark('stop', -8.4, BZ + 3.2, E, Y); k.mark('board', -7.4, BZ + 3.9, E, Y); k.mark('watcher', -9.9, BZ + 1.2, E, Y);
  k.shot('main', [5, 6, 6], [-10, 12, 0], { to: [5, 2.4, 4], at2: [-11, 5, 0], dur: 6, fov: 58 });
  k.shot('front', [1.5, 2.2, 0], [-12, 3.6, 0], { to: [0.5, 2.2, 0], dur: 8, fov: 52 });
  k.shot('window', F(0.3, 1.8, 2.3), F(0, 1.68, -0.6), { to: F(0.15, 1.78, 1.6), dur: 6, fov: 34, ap: 0.5 });
}

// ---------------------------------------------------------------- the front
async function cinema(m, c) {
  const [sheet, p1, p2] = await Promise.all([image(c, 'signs', { fallback: 'news' }), image(c, 'poster1', { max: 768 }), image(c, 'poster2', { max: 768 })]);
  const lit = picMat(c, sheet, { lit: 1.8, rough: 0.5, color: 0x808080 }), dim = picMat(c, sheet, { lit: 0.12 }), blade = picMat(c, sheet, { lit: 2.2 });
  const posters = [picMat(c, p1, { lit: 0.35 }), picMat(c, p2, { lit: 0.35 })];
  const root = new THREE.Group(); root.position.set(FX, Y, 0); root.rotation.y = H; c.root.add(root);
  const sign = (n, w, h, x, y, z, mat = lit, ry = 0) => { const me = mesh(c, card(w, h, crop(n)), mat, x, y, z, root); me.rotation.y = ry; me.castShadow = false; return me; };
  const bulbs = [[], [], []]; let bi = 0;
  const bulb = (x, y, z) => bulbs[bi++ % 3].push([x, y, z]);
  const neon = dimmer(c, NEON, 5), warm = dimmer(c, 0xffd8a0, 1.6), inner = dimmer(c, 0xfff0d0, 1.4);

  m.at(FX, Y, 0, H, () => {
    // body
    m.span(STONE2, -CW / 2, 0, -24, CW / 2, 20, -2.2, { bevel: 0 });
    m.span(STONE, -CW / 2, 3.8, -2.2, CW / 2, 17, 0, { bevel: 0 });
    for (const s of [-1, 1]) {
      m.span(MARBLE, s * 6, 0, -2.2, s * CW / 2, 3.8, 0.2);
      // splayed cheeks of the lobby
      m.at(s * 6, 0, 0.2, s * -0.5, () => m.b(MARBLE, 0.4, 3.8, 2.6, 0, 0, -1.3));
      // poster cases
      for (const [i, x] of [[0, 7.6], [1, 9.6]]) { m.at(s * x, 0, 0.2, 0, () => { m.box(GILT, 1.5, 2.2, 0.12, 0, 1.9, 0.06); m.box(0x100c0a, 1.36, 2.06, 0.02, 0, 1.9, 0.125, { bevel: 0 }); m.box(GILT, 1.7, 0.12, 0.2, 0, 3.06, 0.1); }); const me = mesh(c, card(1.2, 1.8), posters[(i + (s > 0 ? 1 : 0)) % 2], s * x, 1.9, 0.345, root); me.castShadow = false; }
      // piers rising the full height
      for (const x of [6.3, 10.6]) { m.b(STONE, 0.9, 19, 0.7, s * x, 3.8, 0.3); for (let i = -1; i <= 1; i++) m.b(STONE, 0.12, 13, 0.1, s * x + i * 0.25, 6, 0.7, { bevel: 0 }); m.b(GILT, 1.0, 0.3, 0.8, s * x, 22.8, 0.3); m.b(STONE, 0.5, 1.5, 0.5, s * x, 23.1, 0.3); }
      // tall deco windows over the wings
      for (const x of [7.7, 9.2]) { m.noShadow(() => m.quad(x > 8 ? glow(0xc89050, 0.35) : 0x0c0c10, 0.9, 8, s * x, 11.5, 0.02)); for (let y = 8; y < 15.5; y += 1.3) m.box(GILT, 0.95, 0.08, 0.08, s * x, y, 0.05, { bevel: 0 }); m.ext(GILT, [[-0.5, 0], [0.5, 0], [0, 0.9]], 0.1, s * x, 15.5, 0.05); }
    }
    // great arch over the marquee with a gilded fan
    m.noShadow(() => m.ext(0x14100e, A.archPts(10, 10, { rise: 5, n: 20 }), 0.05, 0, 6, 0.03));
    A.archRing(m, STONE, 10, 16, 0.7, 0.6, { rise: 5, z: 0.3, n: 19, jambs: false });
    for (let i = 1; i < 16; i++) { const a = i / 16 * PI; m.beam(GILT, [Math.cos(a) * 1.2, 11 + Math.sin(a) * 1.2, 0.12], [Math.cos(a) * 4.9, 11 + Math.sin(a) * 4.9, 0.12], 0.1, 0.08, { bevel: 0 }); }
    for (const rr of [2.2, 3.6]) m.ring(GILT, rr, 0.07, 0, 11, 0.14, { arc: PI, seg: 24 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (2.2 + i * 1.1); m.noShadow(() => m.quad(glow(0xd8a060, 0.3), 0.6, 3.6, x, 8.6, 0.07)); m.ext(GILT, [[-0.35, 0], [0.35, 0], [0.35, 0.5], [0, 1.1], [-0.35, 0.5]], 0.12, x, 6.4, 0.14); }
    // stepped crown
    m.mould(STONE, A.PROF.cornice(0.9, 0.7), -CW / 2, CW / 2, 17, 0);
    [[16, 3], [11, 2.5], [6, 2.5], [2.5, 3]].reduce((y, [w, h], i) => { m.b(STONE, w, h, 4, 0, y, -2 - i * 0.3); m.b(GILT, w + 0.1, 0.15, 4.1, 0, y + h - 0.4, -2 - i * 0.3, { bevel: 0 }); for (let x = -w / 2 + 0.6; x < w / 2; x += 1.2) m.b(STONE2, 0.3, h - 0.8, 0.1, x, y + 0.2, 0.02 - i * 0.3, { bevel: 0 }); return y + h; }, 17);
    m.cyl(GILT, 0.3, 5, 0, 28, -3, { r2: 0.03, seg: 8 });

    // lobby
    m.span(['terrazzo', { color: 0x8a7a68, rough: 0.35 }], -6.5, -0.1, -2.2, 6.5, 0.01, 3.5, { bevel: 0 });
    m.cyl(['terrazzo', { color: 0x5a2a22, rough: 0.35 }], 1.8, 0.015, 0, 0, 1.6, { seg: 32 });
    m.span(MARBLE, -6, 0, -2.3, 6, 3.8, -2.0, { bevel: 0 });
    for (const s of [-1, 1]) {
      // double doors with round lights
      m.at(s * 3.6, 0, -2.0, 0, () => {
        A.casing(m, GILT, 2.4, 2.8, { t: 0.14, d: 0.1, grand: true });
        for (const d of [-1, 1]) { m.b(DOORW, 1.18, 2.8, 0.08, d * 0.6, 0, 0.04); m.cyl(GILT, 0.27, 0.1, d * 0.6, 1.9, 0.05, { axis: 'z', seg: 20 }); m.noShadow(() => m.cyl(warm, 0.22, 0.11, d * 0.6, 1.9, 0.05, { axis: 'z', seg: 20 })); m.cyl(GILT, 0.02, 0.7, d * 0.15, 0.9, 0.14, { seg: 8 }); m.box(GILT, 1.1, 0.25, 0.02, d * 0.6, 0.15, 0.09, { bevel: 0 }); }
      });
      m.box(GILT, 0.8, 1.2, 0.08, s * 1.6, 2.4, -1.96);
    }
    // switch plate
    m.box(['enamel', 0x1c2a4a], 0.22, 0.26, 0.03, 1.6, 1.4, -1.985); for (const a of [-1, 1]) for (const b of [-1, 1]) m.cyl(0x0a0a0a, 0.03, 0.04, 1.6 + a * 0.05, 1.4 + b * 0.06, -1.96, { axis: 'z', seg: 10 });

    // box office
    m.at(0, 0, -0.6, 0, () => {
      const w = 2.2, d = 1.8, f = d / 2;
      m.b(MARBLE, w, 0.95, d); m.b(GILT, w + 0.1, 0.05, d + 0.1, 0, 0.95, 0); m.b(GILT, w + 0.06, 0.12, d + 0.06, 0, 0, 0);
      for (const x of [-0.7, 0, 0.7]) m.box(GILT, 0.5, 0.6, 0.02, x, 0.5, f + 0.01);
      m.span(['plaster', { color: 0x8a9a80 }], -w / 2, 1, -f, w / 2, 2.6, -f + 0.08, { bevel: 0 });
      for (let i = 0; i < 11; i++) m.ext(0x4a6a50, [[-0.1, 0], [0.1, 0], [0, 0.12]], 0.01, -1 + i * 0.2, 2.35, -f + 0.09);
      for (const s of [-1, 1]) { m.b(GILT, 0.08, 1.6, 0.08, s * (w / 2 - 0.04), 1, f - 0.04); m.b(GILT, 0.08, 1.6, 0.08, s * (w / 2 - 0.04), 1, -f + 0.04); m.b(GILT, 0.05, 0.05, d, s * (w / 2 - 0.04), 2.3, 0); }
      m.b(MARBLE, w + 0.1, 0.5, d + 0.1, 0, 2.55, 0); m.b(GILT, w + 0.25, 0.1, d + 0.25, 0, 3.05, 0); m.b(MARBLE, w - 0.4, 0.3, d - 0.4, 0, 3.15, 0); m.b(GILT, w - 0.9, 0.35, d - 0.8, 0, 3.45, 0);
      m.noShadow(() => m.box(inner, 1.2, 0.03, 0.5, 0, 2.53, 0));
      m.box(['wood', 0x6a4a30], w - 0.2, 0.04, 0.5, 0, 1.02, f - 0.3);
      m.box('chrome', 0.22, 0.08, 0.16, 0.3, 1.08, f - 0.2); m.box(0xd8a0a0, 0.06, 0.005, 0.12, 0.15, 1.05, f - 0.05, { bevel: 0 }); // ticket machine
      
    });

    // marquee: a rounded canopy
    const MW = 7, MD = 4.2, MY = 3.8, MH = 1.5;
    const outline = (e = 0) => { const pts = [[-MW - e, -2.2], [MW + e, -2.2]]; const R = 1.6; for (let i = 0; i <= 6; i++) { const a = i / 6 * H; pts.push([MW - R + Math.cos(a) * (R + e), MD - R + Math.sin(a) * (R + e)]); } for (let i = 0; i <= 6; i++) { const a = H + i / 6 * H; pts.push([-MW + R + Math.cos(a) * (R + e), MD - R + Math.sin(a) * (R + e)]); } return pts; };
    const slab = (mat, e, y, h) => m.ext(mat, outline(e).map(([x, z]) => [x, -z]), h, 0, y, 0, { up: true });
    slab(ENAMEL, 0, MY, MH); slab(GILT, 0.12, MY - 0.08, 0.16); slab(GILT, 0.12, MY + MH - 0.08, 0.16); slab(ENAMEL, -0.5, MY + MH, 0.4); slab(GILT, -0.45, MY + MH + 0.4, 0.08);
    m.noShadow(() => m.span(['enamel', 0x8a7a60], -MW + 0.3, MY - 0.1, -2, MW - 0.3, MY - 0.07, MD - 0.6, { bevel: 0 }));
    // bulbs along the rim and across the soffit
    const rim = outline(0.16), step = m.lo ? 0.6 : 0.32;
    for (let i = 1; i < rim.length; i++) { const a = rim[i], b = rim[(i + 1) % rim.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n; if (z < 0.2) continue; bulb(x, MY, z); bulb(x, MY + MH, z); } }
    const gs = m.lo ? 1.4 : 0.8; for (let x = -6; x <= 6; x += gs) for (let z = -1.4; z <= 3.4; z += gs) if (Math.abs(x) + Math.max(0, z - 2.6) < 6.6) bulb(x, MY - 0.14, z);
    // tie rods
    for (const s of [-1, 1]) m.rod('iron', [s * 5, MY + MH, MD - 0.8], [s * 5.6, 11, 0.1], 0.04);
    sign('soon', 3.9, 0.62, -3.3, MY + 0.75, MD + 0.03); sign('dreams', 3.9, 0.62, 3.3, MY + 0.75, MD + 0.03);
    for (const s of [-1, 1]) { m.box(GILT, 4.1, 0.82, 0.04, s * 3.3, MY + 0.75, MD - 0.01); sign('night', 2.6, 0.6, s * (MW + 0.02), MY + 0.75, 1.3, lit, s * H); }

    // the blade, its name turned to the street
    const by = 3.9, bh = 13, bz = MD + 0.1;
    m.ext(['enamel', 0x141a30], [[-0.5, 0], [0.5, 0], [1.05, 1.2], [1.05, bh - 1.6], [0.5, bh], [-0.5, bh], [-1.05, bh - 1.6], [-1.05, 1.2]], 0.7, 0, by, bz);
    m.b(GILT, 1.1, 0.3, 0.8, 0, by + bh, bz); m.cyl(GILT, 0.25, 2.2, 0, by + bh + 0.3, bz, { r2: 0.02, seg: 8 });
    for (const y of [9, 13, 16]) { m.box('iron', 0.25, 0.25, bz, 0, y, bz / 2 - 0.2); m.beam('iron', [0, y, bz - 0.4], [0, y + 2.5, 0], 0.12); }
    sign('blade', 1.5, 9.6, 0, by + bh / 2 - 0.2, bz + 0.37, blade);
    m.noShadow(() => { const o = [[-0.5, 0.15], [0.5, 0.15], [0.95, 1.25], [0.95, bh - 1.65], [0.45, bh - 0.15], [-0.45, bh - 0.15], [-0.95, bh - 1.65], [-0.95, 1.25]].map(([x, y]) => [x, by + y, bz + 0.42]); m.tube(neon, [...o, o[0]], 0.045, { seg: 6, straight: true }); for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) m.cyl(neon, 0.035, bh - 3, s * 1.1, by + 1.3, bz + z, { seg: 6 }); });
  });
  sign('tickets', 1.8, 0.27, 0, 2.8, 0.37, dim);
  sign('prices', 0.3, 0.34, -0.45, 1.75, -1.4, dim);
  for (const s of [-1, 1]) { const me = mesh(c, card(0.7, 1.05), posters[s > 0 ? 0 : 1], s * 1.6, 2.4, -1.91, root); me.castShadow = false; }
  const closed = sign('closed', 0.4, 0.16, 0.4, 1.25, 0.33, dim);
  const glass = std(c, { color: 0x8090a0, roughness: 0.1, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[2.1, 0, 0.28, 0], [1.7, -1.08, -0.6, H], [1.7, 1.08, -0.6, H]]) { const g = mesh(c, card(w, 1.55), glass, x, 1.78, z, root); g.rotation.y = ry; g.castShadow = false; }

  // three circuits of bulbs that chase one another
  const bg = new THREE.IcosahedronGeometry(0.055, 1);
  const circuits = bulbs.map(list => { const mat = dimmer(c, BULB, 5); const im = many(c, bg, mat, list.length, { shadow: false, parent: root }); list.forEach((p, i) => im.put(i, ...p)); im.done(); return mat; });
  const halo = glows(c, [[-3.5, 3.6, 2.5, 5, BULB, 0.12], [3.5, 3.6, 2.5, 5, BULB, 0.12], [0, 11, 4.9, 7, NEON, 0.12], [0, 4.6, 5, 3, NEON, 0.2]], { parent: root, fog: 0.01 });

  const L1 = light(c, { type: 'spot', pos: F(-3, 3.5, 1.5), target: F(-3, 0, 1.8), color: 0xffd090, intensity: 40, range: 12, angle: 1.2, penumbra: 0.8, shadow: true, priority: 3, cast: false });
  const L2 = light(c, { type: 'spot', pos: F(3, 3.5, 1.5), target: F(3, 0, 1.8), color: 0xffd090, intensity: 40, range: 12, angle: 1.2, penumbra: 0.8, cast: false });
  const L3 = light(c, { pos: F(0, 4.5, 6), color: 0xffc888, intensity: 50, range: 20, haze: 0.6, cast: false });
  const L4 = light(c, { pos: F(0, 10, 6.5), color: NEON, intensity: 90, range: 22, haze: 0.8, cast: false });
  const L5 = light(c, { pos: F(0, 5.5, 6), color: NEON, intensity: 25, range: 14, haze: 0.5, cast: false });
  const L6 = light(c, { pos: F(0.2, 2.3, -0.3), color: 0xfff0d8, intensity: 3, range: 4, haze: 0, cast: false, priority: 2 });
  const up = light(c, { type: 'spot', pos: F(0, 6, 3.5), target: F(0, 14, 0), color: 0xffc890, intensity: 160, range: 22, angle: 0.8, cast: false, vol: 0.2 });

  // bus stop sign
  m.at(-7.5, Y, BZ + 4.6, 0, () => { m.cyl('iron', 0.05, 2.9, 0, 0, 0, { seg: 10 }); m.cyl('iron', 0.12, 0.5, 0, 0, 0, { seg: 10 }); m.box('iron', 0.05, 0.64, 0.64, 0, 2.7, 0); });
  for (const s of [-1, 1]) { const me = mesh(c, card(0.58, 0.58, crop('stop')), dim, -7.5 + s * 0.03, Y + 2.7, BZ + 4.6); me.rotation.y = s * H; }

  const T = c.game.things;
  return { update(dt, t) {
    const v = T.marquee.v, b = T.booth.v, chase = motion(c) > 0.3 ? Math.floor(t * 4) : 0;
    circuits.forEach((mat, i) => mat.dim(v * (motion(c) > 0.3 && (i + chase) % 3 === 0 ? 0.35 : 1)));
    const n = smooth((v - 0.3) / 0.7) * 0.5 + 0.5; // the neon lingers
    neon.dim(n); warm.dim(0.5 + 0.5 * v); inner.dim(0.1 + 0.9 * b);
    lit.emissiveIntensity = 0.06 + 1.8 * v; blade.emissiveIntensity = 0.2 + 2.0 * v; halo.material.uniforms.uK.value = 0.15 + 0.85 * v;
    for (const p of posters) p.emissiveIntensity = 0.12 + 0.25 * v;
    L1.set({ intensity: 6 + 34 * v }); L2.set({ intensity: 6 + 34 * v }); L3.set({ intensity: 50 * v }); up.set({ intensity: 160 * v });
    L4.set({ intensity: 90 * n }); L5.set({ intensity: 30 * n }); L6.set({ intensity: 0.3 + 3 * b });
    closed.visible = b < 0.5;
  } };
}

// ---------------------------------------------------------------- inside the bus
// Floor at 0.6. The driver sits front left (+x); the door is front right.
async function cabin(m, c) {
  const sheet = await image(c, 'signs', { fallback: 'news' });
  const mat = picMat(c, sheet, { lit: 0.15 });
  const sign = (n, w, h, x, y, z, ry = 0, cr = crop(n)) => { const me = mesh(c, card(w, h, cr), mat, x, y, z); me.rotation.y = ry; me.castShadow = false; };
  const FL = 0.6, HW = 1.2, TOP = 2.75, CREAM = ['enamel', { color: 0xb8b09a }], GREEN = ['enamel', { color: 0x3a5a4a }], SEAT = ['leather', { color: 0x4a3a2a, wear: 1.2 }];
  m.span(['rubber', 0x2a2a28], -HW, FL - 0.1, -4.8, HW, FL, 4.8, { bevel: 0 });
  for (const s of [-1, 1]) {
    m.span(GREEN, s * HW, FL - 0.3, -4.8, s * (HW + 0.06), 1.55, s < 0 ? 3.3 : 4.8, { bevel: 0 });
    m.span(CREAM, s * HW, 2.35, -4.8, s * (HW + 0.06), TOP, 4.8, { bevel: 0 });
    for (let z = -4.8; z <= 4.8; z += 1.2) m.b(CREAM, 0.08, 0.85, 0.1, s * (HW + 0.02), 1.53, z);
    m.box('chrome', 0.08, 0.04, 9.6, s * HW, 1.56, 0);
    // cove for advertisements
    m.box(CREAM, 0.05, 0.5, 9.6, s * (HW - 0.12), 2.55, 0, { rz: s * 0.7 });
    const [u, v, w, h] = crop('ads');
    for (let i = 0; i < 6; i++) { const me = mesh(c, card(0.5, 0.3, [u, v + (i % 3) * h / 3, w, h / 3]), mat, s * (HW - 0.16), 2.52, -3.6 + i * 1.3); me.rotation.order = 'YXZ'; me.rotation.set(0.7, -s * H, 0); me.castShadow = false; }
    // grab rail and stanchions
    m.cyl('chrome', 0.018, 6, s * 0.42, 2.5, -1.5, { axis: 'z', seg: 8 });
    for (const z of [-3.5, -0.5]) m.cyl('chrome', 0.02, TOP - FL, s * 0.36, FL, z, { seg: 8 });
    // seats
    for (let z = 2.6; z > -4.2; z -= 0.8) {
      m.b(SEAT, 0.78, 0.12, 0.45, s * 0.78, 0.95, z, { bevel: 0.03 }); m.box(SEAT, 0.78, 0.6, 0.1, s * 0.78, 1.35, z - 0.27, { rx: -0.12, bevel: 0.03 });
      m.box('chrome', 0.8, 0.03, 0.04, s * 0.78, 1.67, z - 0.31); m.b('iron', 0.04, 0.36, 0.3, s * 0.45, FL, z, { bevel: 0 });
    }
  }
  m.span(CREAM, -HW, TOP, -4.8, HW, TOP + 0.08, 4.8, { bevel: 0 });
  m.noShadow(() => { for (const s of [-1, 1]) m.box(glow(0xfff0d8, 2.2), 0.16, 0.03, 7.5, s * 0.6, TOP - 0.02, -0.5); });
  for (let z = -3; z <= 3; z += 2) { m.cyl(0x6a6458, 0.14, 0.02, 0, TOP - 0.02, z, { seg: 16 }); for (let i = 0; i < 4; i++) m.box(0x1a1a1a, 0.24, 0.01, 0.03, 0, TOP - 0.025, z, { ry: i * PI / 4, bevel: 0 }); }
  // ends
  for (const s of [-1, 1]) { m.span(GREEN, -HW, FL - 0.3, s * 4.8, HW, 1.55, s * 4.86, { bevel: 0 }); m.span(CREAM, -HW, 2.4, s * 4.8, HW, TOP, s * 4.86, { bevel: 0 }); m.b(CREAM, 0.08, 0.9, 0.08, 0, 1.53, s * 4.82); }
  // driver's place
  m.b(SEAT, 0.5, 0.12, 0.45, 0.65, 0.95, 3.8, { bevel: 0.03 }); m.box(SEAT, 0.5, 0.55, 0.1, 0.65, 1.32, 3.53, { rx: -0.1 }); m.cyl('iron', 0.06, 0.36, 0.65, FL, 3.8);
  m.b(0x1c1c1a, 1.0, 0.3, 0.35, 0.65, 1.3, 4.62); m.rod('iron', [0.65, 0.9, 4.5], [0.65, 1.42, 4.25], 0.03); m.ring(0x111111, 0.24, 0.02, 0.65, 1.42, 4.25, { rx: 1.1, seg: 20 });
  m.cyl('chrome', 0.025, 0.8, 0.2, FL, 4.2, { seg: 8 }); m.b('chrome', 0.16, 0.3, 0.16, 0.2, FL + 0.8, 4.2); m.b(['glass', 0x8090a0], 0.14, 0.14, 0.14, 0.2, FL + 1.1, 4.2); // fare box
  m.box(GREEN, 0.8, 0.9, 0.04, 0.8, 1.1, 3.3); m.box(GREEN, 0.8, 0.9, 0.04, -0.8, 1.1, 3.1);
  sign('fare', 0.4, 0.3, 0.5, 2.57, 4.78, PI);
  const glass = std(c, { color: 0x607080, roughness: 0.1, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const g = mesh(c, card(9.6, 0.85), glass, s * (HW + 0.03), 1.95, 0); g.rotation.y = H; g.castShadow = false; }
  const L = [3.4, 1, -2].map(z => light(c, { pos: [0, 2.5, z], color: 0xfff0dc, intensity: 0, range: 5, haze: 0, cast: false, priority: 3 }));
  return { update() { const on = c.thing.show ? 1 : 0; L.forEach((l, i) => l.set({ intensity: on * (i ? 2.2 : 3) })); } };
}
