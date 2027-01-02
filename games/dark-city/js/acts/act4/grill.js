// The interrogation room: one hard lamp, a scarred table, and walls that lean in over it.
import { rng, lerp, smooth } from '../../core/util.js';
import { model, part, THREE, PI, H, glow, light, image, picMat, mesh, card, motion } from './build.js';
import * as A from './arch.js';
import { N, S, E, W, hull, through, spot, lampAt, grime, floorWear, deco, thingOf } from './kit.js';

const X = 2.8, Z = 2.8, RH = 3.2;
const BRICK = ['brickPainted', { color: 0x5a5644, grime: 1.4 }], DARK = ['brickDark', { color: 0x3e3a32 }], WOOD = ['wood', { color: 0x46362a, wear: 1.4 }], IRON = ['iron', { color: 0x2a2a28 }];

export default function grill(k) {
  k.vary({ look: 'dim', mats: ['brickPainted', 'brickDark', 'wood', 'iron', 'concrete'],
    lookOpts: { amb: [0.05, 0.06, 0.045], gnd: [0.035, 0.035, 0.025], lampCast: 0.5, lampCol: [1, 0.9, 0.6], shadow: [0.9, 1.08, 0.95], mid: [1.0, 1.08, 0.84], high: [1.03, 1.04, 0.92], olive: 0.8, haze: 0.8, vol: 1.1, fog: 0.01, meter: 0.012, fill: [0.06, 0.06, 0.05], neglect: 0.9 },
    env: { probe: [0, 1.5, 0], autoFill: false } });
  hull(k, -X, -Z, X, Z, RH);
  const T = thingOf(k, model);
  model(k, room, { seed: 4 });

  k.box(0, 0, 0, 1.6, 0.78, 1.0, null);
  k.prop('chair', 0, -0.95, S, { solid: false, variant: 'poor' }); k.mark('jSeat', 0, -0.95, S);
  k.prop('chair', 0, 0.95, N, { solid: false }); k.mark('bSeat', 0, 0.95, N);

  // the lamp, which stirs when the book rises
  T('lamp', { at: [0, RH, 0], lift: -1 }, (m, c) => {
    const g = part(m, p => { A.pendant(p, 0, 0, 0, 0.95, { r: 0.3, k: 8, col: 0xfff0d0, mat: ['enamel', { color: 0x2e3a30, side: 'double' }] }); p.noShadow(() => p.cyl(glow(0xfff0d8, 3), 0.27, 0.01, 0, -1.1, 0, { seg: 20 })); });
    const L = light(c, { type: 'spot', pos: [0, -1.15, 0], target: [0, -3, 0], color: 0xfff0d8, intensity: 18, range: 7, angle: 0.85, penumbra: 0.5, shadow: true, priority: 3, vol: 0.6 });
    light(c, { pos: [0, -2.2, 0], color: 0xffe0b0, intensity: 1.6, range: 3.5, haze: 0, bounce: false }); // thrown up off the table
    const book = c.game.things.book; let sw = 0;
    return { update(dt, t) { sw += ((book.v > 0.05 ? 1 : 0.08) - sw) * Math.min(1, dt); const a = Math.sin(t * 1.7) * 0.06 * sw * motion(c); g.rotation.z = a; g.rotation.x = a * 0.5; L.set({ intensity: 18 * (1 - 0.15 * book.v * (0.5 + 0.5 * Math.sin(t * 23)) * motion(c)) }); } };
  });

  k.thing('snap', { at: [-0.35, 0.785, 0.05], yaw: 0.3, lift: 0.05, size: 0.25 }, t => t.picture('portrait', 0, 0.004, 0, 0.16, 0.2, 0, { rx: -H, px: 512 }));

  // the guidebook: opens as it rises and its leaves riffle
  T('book', { at: [0.25, 0.785, 0], lift: 0.05, size: 0.3, move: [-0.1, 0.75, 0] }, async (m, c) => {
    const tex = await Promise.all([1, 2, 3].map(i => image(c, 'guide' + i, { fallback: 'guide', max: 512 })));
    const cover = ['leather', { color: 0x2a4a6a }], body = new THREE.Group(); c.root.add(body);
    const W2 = 0.17, D = 0.23;
    const half = s => part(m, p => {
      p.box(cover, W2 + 0.01, 0.008, D + 0.012, s * W2 / 2, 0, 0); p.box(['paper', 0xd8ccb0], W2 - 0.005, 0.014, D, s * W2 / 2, 0.011, 0);
    }, 0, 0, 0, body);
    const L = half(-1), R = half(1);
    [L, R].forEach((g, i) => { const me = mesh(c, card(W2 - 0.01, D - 0.005).rotateX(-H), picMat(c, tex[i], { lit: 0.05 }), (i ? 1 : -1) * W2 / 2, 0.019, 0, g); me.castShadow = false; });
    const leafM = picMat(c, tex[2], { double: true, lit: 0.05 });
    const leaves = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); g.position.y = 0.02; body.add(g); mesh(c, card(W2 - 0.012, D - 0.01).rotateX(-H).translate(W2 / 2, 0, 0), leafM, 0, 0, 0, g).castShadow = false; return g; });
    return { update(dt, t) {
      const v = c.thing.v, o = smooth(v * 2.5);
      R.rotation.z = 0.25 * o; L.rotation.z = lerp(-PI + 0.02, -0.25, o); L.position.y = 0.045 * (1 - o);
      body.position.x = -W2 / 2 * (1 - o); body.position.y = Math.sin(t * 1.5) * 0.03 * o;
      body.rotation.set((0.35 + 0.2 * Math.sin(t * 0.4)) * o, t * 0.5 * o, Math.sin(t * 0.9) * 0.12 * o);
      leaves.forEach((l, i) => { l.visible = o > 0.5; l.rotation.z = 0.3 + (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.3)) * 2.5; });
    } };
  });
  for (let i = 0; i < 5; i++) T('pg' + i, { at: [-0.6 + i * 0.3, 0.786 + i * 0.001, -0.25 + (i % 2) * 0.45], yaw: i * 1.3 }, async (m, c) => {
    const tex = await image(c, 'guide' + (i % 4 + 1), { fallback: 'guide', max: 512 });
    const g = card(0.18, 0.24, [0, 0, 1, 1], 4, 6).rotateX(-H), P = g.attributes.position;
    for (let j = 0; j < P.count; j++) P.setY(j, 0.004 + Math.abs(P.getX(j)) * 0.08 + Math.sin(P.getZ(j) * 12 + i) * 0.003);
    g.computeVertexNormals();
    const me = mesh(c, g, picMat(c, tex, { double: true, lit: 0.04 }));
    const home = c.thing.pos, r = rng(i + 3), ph = r() * 6, rad = r.range(0.5, 0.9), hgt = r.range(0.5, 1.1);
    return { update(dt, t) {
      const v = smooth(c.thing.v), a = ph + t * 0.5;
      me.position.set((Math.cos(a) * rad - home[0]) * v, (hgt + Math.sin(t + ph) * 0.1) * v, (Math.sin(a) * rad - home[2]) * v);
      me.rotation.set(v * (1 + Math.sin(t * 0.8 + ph) * 0.6), v * t * 0.6 + ph * v, v * Math.sin(t + ph) * 0.5);
    } };
  });

  deco(k, 'ashtray', -0.6, 0.3, 0, { y: 0.78 }); deco(k, 'cup', 0.6, 0.32, 0, { y: 0.78, variant: 'mug' }); deco(k, 'papers', -0.1, -0.3, 1.2, { y: 0.78, variant: 'evidence', s: 0.8 });
  deco(k, 'chair', -2.3, 1.2, 1.9, { variant: 'metal' }); deco(k, 'filing', 2.4, 2.3, -2.4); deco(k, 'trash', -2.4, -1.5, 0);
  k.clutter('police', -2.7, -2.0, -2.0, 2.6, { density: 0.7 });
  floorWear(k, -2.2, -2, 2.2, 2.2, 8, ['stain', 'scuff', 'crack', 'grime']);
  grime(k, -X, 0, E, 4.5, 5, ['stain', 'leak', 'crack', 'scrawl']); grime(k, 0, Z, N, 4.5, 4, ['stain', 'leak', 'grime']);

  // slanted light through the high grilles
  through(k, 1.2, 2.3, -Z + 0.3, S, 1.3, 0.9, { gobo: 'window', i: 150, color: 0xe0b070, skew: 0.5, rise: 0.6, cast: false, vol: 0.8 });
  through(k, X, 2.2, -0.8, W, 1.2, 1.0, { gobo: 'blinds', i: 110, color: 0xd8b078, skew: -0.4, rise: 0.5, cast: false, shadow: false, slats: 10 });
  lampAt(k, -1.8, 1.8, 1.6, 1.5, { range: 4, color: 0xa0b0a0, haze: 0 });
  spot(k, [-2.2, 2.6, -1.8], [0, 1.2, -0.9], 5, { range: 6, angle: 0.4, color: 0xc8d0b0, haze: 0 });
  k.emit('motes', 0, 1.5, 0, { size: [3, 2, 3], rate: 0.3 });

  k.mark('start', 0, -0.95, S); k.mark('pace1', 1.7, 0.9, W); k.mark('pace2', -1.7, 0.5, E); k.mark('lean', 0.35, 0.85, N); k.mark('doorIn', -1.5, 2.1, N);
  k.shot('main', [2.3, 1.7, 2.2], [-0.2, 1.1, -0.6], { fov: 52 }); k.shot('top', [0.75, 1.7, 0.45], [0.0, 0.78, -0.05], { fov: 50 }); k.shot('book', [1.9, 1.35, 1.3], [0.1, 1.35, -0.2], { fov: 48 });
}

function room(m) {
  m.span(['concrete', { color: 0x4a4840, seam: [1.4, 1.4, 0.006] }], -X - 0.3, -0.2, -Z - 0.3, X + 0.3, 0, Z + 0.3, { bevel: 0 });
  m.span(['concrete', { color: 0x3a3a34 }], -X - 0.3, RH, -Z - 0.3, X + 0.3, RH + 0.2, Z + 0.3, { bevel: 0 });
  A.faces(m, -X, -Z, X, Z, (L, side) => {
    A.slab(m, side === 'n' ? DARK : BRICK, L, RH, 0.2, [], { ext: 0.2, bevel: 0 });
    m.span(['painted', { color: 0x34382c, seam: false, wear: 1.5 }], -L / 2, 0, 0, L / 2, 1.2, 0.01, { bevel: 0 });
    m.mould(IRON, A.PROF.skirt(0.12, 0.02), -L / 2, L / 2, 0, 0, { caps: false });
    if (side === 'n') {
      // the wall behind the prisoner leans in, pierced by skewed lights
      m.ext(BRICK, [[0, 1.3], [0.9, RH], [0, RH]], L, 0, 0, 0, { ry: -H });
      const tilt = Math.atan2(0.9, RH - 1.3);
      for (const x of [-1.5, 1.2]) m.at(x, 1.75, 0.24, 0, () => {
        const q = [[-0.6, 0], [0.6, 0.1], [0.45, 1.0], [-0.75, 0.9]];
        m.noShadow(() => m.ext(glow(0xd8a860, 0.35), q, 0.02, 0, 0, 0.01));
        for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; m.beam(IRON, [a[0], a[1], 0.04], [b[0], b[1], 0.04], 0.07, 0.07, { bevel: 0 }); }
        for (let i = 1; i < 4; i++) { const t = i / 4; m.beam(IRON, [lerp(-0.6, 0.6, t), lerp(0, 0.1, t), 0.04], [lerp(-0.75, 0.45, t), lerp(0.9, 1.0, t), 0.04], 0.03, 0.03, { bevel: 0 }); m.beam(IRON, [lerp(-0.6, -0.75, t), lerp(0, 0.9, t), 0.04], [lerp(0.6, 0.45, t), lerp(0.1, 1.0, t), 0.04], 0.03, 0.03, { bevel: 0 }); }
      }, tilt);
      for (const x of [-0.2, 2.4, -2.5]) m.beam(DARK, [x, 0, 0.1], [x + 0.2, RH, 1.0], 0.25, 0.25);
    }
    if (side === 'e') {
      A.windowFrame(m, 1.2, 1.0, 1.7, { x: 0.8, pane: glow(0xd8a860, 0.3), mat: IRON, blinds: 0.8, blindMat: ['woodPainted', 0x6a6048], casing: false });
      // one-way glass
      m.quad(['mirror', 0x404848], 1.8, 1.0, -1.2, 1.6, 0.02); A.frameOn(m, IRON, -1.2, 1.6, 1.8, 1.0, 0.06);
    }
    if (side === 'w') { A.radiator(m, 0.2, 1.1); m.pipe(IRON, [[-2.6, 2.9, 0.12], [2.6, 2.9, 0.12]], 0.05, { flange: 1.5 }); m.pipe(IRON, [[-1.2, 0, 0.1], [-1.2, 2.9, 0.1]], 0.03); A.vent(m, -0.4, 2.3, 0.6, 0.4); m.pipe(IRON, [[1.6, 1.3, 0.04], [1.6, 3.1, 0.04]], 0.015); m.box(IRON, 0.1, 0.14, 0.05, 1.6, 1.3, 0.03); }
    if (side === 's') { A.wallDoor(m, 1.5, { mat: ['painted', { color: 0x3a4038, seam: false, wear: 1.5 }], frame: IRON, plain: true }); A.frameOn(m, IRON, -1, 1.7, 0.5, 0.5); }
  }, 0);
  for (const z of [-1.2, 0.6, 2]) m.box(DARK, X * 2, 0.25, 0.25, 0, RH - 0.12, z);
  // clock
  m.wall(1, Z, PI, () => { m.cyl(IRON, 0.2, 0.06, 0, 1.7, 0.04, { axis: 'z', seg: 20 }); m.cyl(0xb8b0a0, 0.17, 0.01, 0, 1.7, 0.072, { axis: 'z', seg: 20 }); m.box(0x111111, 0.012, 0.13, 0.005, 0, 1.76, 0.08); m.box(0x111111, 0.012, 0.1, 0.005, -0.01, 1.75, 0.08, { rz: 0.15 }); });
  // the table
  m.b(WOOD, 1.6, 0.06, 1.0, 0, 0.72, 0, { bevel: 0.012 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.b(WOOD, 0.08, 0.72, 0.08, a * 0.7, 0, b * 0.4);
  for (const b of [-1, 1]) { m.box(WOOD, 1.4, 0.1, 0.03, 0, 0.67, b * 0.4); m.box(WOOD, 0.03, 0.1, 0.8, b * 0.7, 0.67, 0); }
  m.ring('steel', 0.05, 0.008, -0.2, 0.79, -0.42, { flat: true, seg: 12, sides: 4 });
}
