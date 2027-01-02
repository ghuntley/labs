// Uncle Karl's rooms above the aquarium, and the bedroom kept for a boy who never slept in it.
import { PI, TAU, H, arc, rrect, lerp } from './geo.js';
import { N, S, E, W, glow, wipe, unsolid, block, dressWith, flicker } from './kit.js';
import { PROF, holed, runs, sides, casing, surround, leaf, drape } from './parts.js';
import { trophy, trophyFinish, sharkJaw, sawbill, starfish, shell, conch, coral, wheel, lifebuoy, anchor, net, helmet } from './sea.js';
import { sheet, cell, show } from './art.js';
import { T } from './tuning.js';

const WOOD = 'lacquer', HT = 3;
// Where the two sit for the slide show, either side of the projector.
export const SEAT = { john: [0.05, 0.95, N + 0.3], karl: [-2.05, 0.95, N - 0.3] };
const PIC = { herring: 0, fan: 1, bass: 2, stow: 3, manet: 4, coast: 5, flowers: 6, beach: 7, board: 8, fam: 9, chart: 10, plate: 11, crayon: 12, pennant: 13, travel: 14, neptune: 15 };

export const def = { look: 'warm', env: { wear: 0.45, probe: [0, 1.5, 0] } };

export function dress(k, o) {
  const dim = !!o.slides;
  k.vary({ lookOpts: dim
    ? { amb: [0.08, 0.08, 0.05], gnd: [0.06, 0.05, 0.03], lamps: 0.9, haze: 0.25, vol: 0.2, fog: 0.006, fogCol: [0.02, 0.018, 0.01], meter: 0.011, con: 1.14, vig: 0.9, fill: [0.04, 0.038, 0.03], mid: [1.04, 1.06, 0.84] }
    : { amb: [0.11, 0.12, 0.08], gnd: [0.08, 0.075, 0.045], haze: 0.7, meter: 0.016, mid: [1.03, 1.07, 0.86] } });
  wipe(k);
  unsolid(k, s => s.y1 < 2.9 && s.y0 > -0.1 && !s.tag);
  // living room
  const t = k.prop('tableRound', -1, 1.2, 0, { color: 0x3a2416 });
  k.on(t, 'projector', 0, -0.05, N, { state: { on: dim ? 1 : 0 } });
  const [jx, jz, jy] = SEAT.john;
  k.prop('armchair', jx, jz, jy, { solid: false, color: 0x5a4a2a }); k.mark('johnSeat', jx, jz, jy); k.mark('karlSeat', ...SEAT.karl);
  k.prop('sofa', -3.4, -1.2, E, { variant: 'poor', color: 0x4a4a30 });
  k.prop('bookshelf', 2.6, -3.2, S, { color: 0x3a2416 });
  k.prop('sideboard', 1.5, 3.15, N, { color: 0x3a2416 });
  k.prop('radio', 1.85, 3.22, N, { y: 0.95, variant: 'cathedral' });
  k.prop('lampFloor', 3.5, -2.9, 0, { state: { on: dim ? 0.4 : 1 } });
  k.prop('rug', -0.8, -0.8, 0, { s: 1.3 });
  k.prop('door', -3.86, 2.2, E, { color: 0x3a2416 });
  k.prop('coatRack', -3.6, 3.1, 0, { solid: false });
  k.prop('cabinet', -3.65, 0.6, E, { color: 0x3a2416 });
  k.prop('clockGrand', 3.7, -1.6, W);
  k.prop('coffeeTable', -2.4, -1.4, E, { solid: false, s: 0.9 });
  // bedroom
  k.prop('bedSingle', 7.85, -1.35, S, { color: 0x3a5a7a });
  k.prop('desk', 6, 2.0, N, { color: 0x6a4a2c });
  k.prop('lampDesk', 6.5, 2.15, N + 0.5, { y: 0.76 });
  k.prop('books', 5.45, 2.15, 0.3, { y: 0.76 });
  k.prop('nightstand', 7.05, -2.15, S, { color: 0x6a4a2c });
  k.prop('teddy', 7.85, -1.95, 0.4, { y: 0.58 });
  k.prop('radiator', 8.28, 1, W, { solid: false });
  k.prop('rug', 6.2, 0, 0, { s: 0.8, color: 0x4a5a6a });
  k.prop('dresser', 4.75, -2.13, S, { s: 0.9, color: 0x5a6a78 });
  block(k, 4.4, 0, 2.1, 0.6, 1.8, 0.5);
  const gd = k.things.guide; for (const op of gd.ops) if (op.t === 'prop') { op.variant = 'guide'; op.s = 1; delete op.color; }
  gd.drive = false;
  k.things.phone.drive = v => ({ open: v });
  const bl = k.things.beamL; bl.ops.length = 0;
  for (const op of k.things.screen.ops) if (op.t === 'pic') { op.lit = 1.1; op.px = 1024; }
  k.shot('screen', [-0.55, 1.55, 2.5], [-1, 1.6, -3.3], { to: [-0.7, 1.55, 2.0], dur: 8, fov: 40, ap: 0.2 });
  k.shot('wide', [3.5, 2.1, 2.5], [-1.5, 1.1, -1.2], { fov: 58 });
  k.shot('clock', [6.05, 2.05, -1.1], [6.2, 2.16, -2.35], { to: [6.12, 2.12, -1.45], dur: 4, fov: 36, ap: 0.6 });
  dressWith(k, D => draw(D, dim), { mats: ['woodDark', 'paneling', 'plaster', 'floorboards'], shared: ['window#0'] });
}

function picture(g, F, i, x, y, w, o = {}) {
  const h = o.h || w * 0.75, f = o.f ?? 0.045, z = o.z ?? 0;
  g.at(x, y, z, { rz: o.tilt || 0 }, () => {
    g.use(o.m || (o.gilt ? 'brass' : WOOD), () => { if (g.hi) surround(g, -w / 2, -h / 2, w / 2, h / 2, 0, PROF.gilt(f, 0.035)); else g.frame(-w / 2 - f, -h / 2 - f, w / 2 + f, h / 2 + f, 0, 0.03, f, { skip: 'b' }); });
    const m = o.mat || 0;
    if (m) g.use('paperC#cfc4a8', () => g.rect(0, 0, 0.006, w, h));
    show(g, F, 0, 0, 0.01, w - 2 * m, h - 2 * m, cell(i, 4, 4));
  });
}
// A model ship on a stand.
function modelShip(g, x, y, z, yaw, s = 1) {
  g.at(x, y, z, { ry: yaw, s }, () => {
    g.use(WOOD, () => { g.cb(0, 0, 0, 0.4, 0.025, 0.12); for (const q of [-0.1, 0.1]) g.cyl(q, 0.02, 0, 0.01, 0.06, { seg: 6 }); });
    g.use('paint#5a2a1c', () => g.loft([0, 0.1, 0.3, 0.6, 0.85, 1].map(t => { const w = 0.07 * Math.sin(Math.min(1, t * 1.3 + 0.25) * PI * 0.98) + 0.004; return arc(0, 0, 1, PI, TAU, 6).map(([a, b]) => [(t - 0.5) * 0.55, 0.15 + b * 0.08 * (0.4 + w * 9), a * w]); }), { caps: 'ab' }));
    g.use('timber#8a6a40', () => { for (const q of [-0.14, 0, 0.13]) g.rod([q, 0.14, 0], [q, 0.5 - Math.abs(q), 0], 0.006); });
    g.use('cloth#d8ccb0', () => { for (const q of [-0.14, 0, 0.13]) for (let j = 0; j < 2; j++) { const y0 = 0.2 + j * 0.12, w = 0.09 - j * 0.025; g.surf(3, 2, (u, v) => [q + Math.sin(u * PI) * 0.03 * Math.sin(v * PI * 0.8 + 0.3), y0 + v * 0.1, (u - 0.5) * 2 * w], { both: true, out: [1, 0, 0] }); } });
  });
}
function shadeLamp(g, x, y, z, top, on = 1) { // fringed or fluted hanging shade
  g.use('matte#151210', () => g.rod([x, y + 0.2, z], [x, top, z], 0.006));
  g.use(on ? glow(0xffc890, 1.6 * on) : 'cloth#c8b8a0', () => g.lathe([[0.24, 0], [0.2, 0.06], [0.12, 0.16], [0.06, 0.24], [0.03, 0.27]], x, y, z, { seg: 20, both: true, flute: g.hi ? 10 : 0, fd: 0.05 }));
  if (on) { g.use(glow(0xffe0b0, 6 * on), () => g.ball(x, y + 0.06, z, 0.04, { seg: 8 })); g.halo(x, y, z, 0.9, 0xffc080, 0.14 * on); }
}
function sconce(g, x, y, on = 1, c = 0xffc890) {
  g.use('brass', () => { g.at(x, y, 0, { rx: H }, () => g.cyl(0, 0, 0, 0.05, 0.015, { seg: 10 })); g.wire([[x, y, 0.01], [x, y - 0.05, 0.1], [x, y + 0.03, 0.16]], 0.01); });
  g.use(on ? glow(c, 1.8 * on) : 'cloth#c8b8a0', () => g.lathe([[0.1, 0], [0.06, 0.14]], x, y + 0.03, 0.16, { seg: 14, both: true }));
  if (on) g.halo(x, y + 0.1, 0.2, 0.6, c, 0.14 * on);
}

async function draw(D, dim) {
  const { g, r } = D, F = await sheet(D, 'karl', { rough: 0.45 });
  D.def('lacquer', 'woodDark', { grime: 0.8 }, 0x4a2c1a);
  D.def('panelK', 'paneling', { color: 0x4a2e1c });
  D.def('upper', 'wallpaper2', { color: 0x5a5038, grime: 1.2 });
  D.def('blue', 'plaster', { grime: 1.1 }, 0x5d7a8c);
  D.def('ceilK', 'plaster', { grime: 1.3 }, 0x8a8068);
  D.def('boards', 'floorboards', { color: 0x5a3c26, rough: 0.4 });
  trophyFinish(D);
  D.P.sub({ cloth: 'matte', paperC: 'matte', ...(D.lo ? { bone: 'paint', bronze: 'paint', brass: 'paint#a08040', iron: 'paint#2a2a2a' } : {}) });
  const on = dim ? 0.35 : 1;

  // ------------------------------------------------------------ living room
  g.m('boards'); g.floor(-4, -3.5, 4.1, 3.5, 0);
  g.m('ceilK'); g.ceil(-4, -3.5, 4, 3.5, HT);
  g.m(WOOD); for (let x = -3; x <= 3; x += 1.5) g.cb(x, HT - 0.16, 0, 0.14, 0.16, 7, { skip: 't' });
  const I = 0.1;
  sides(g, -4 + I, -3.5 + I, 4 - I, 3.5 - I, (side, half, u) => {
    const holes = side === 'e' ? [[u(0), 1.2, 0, 2.2]] : [];
    g.m('panelK'); holed(g, -half, half, 0, 2.25, holes);
    g.m('upper'); holed(g, -half, half, 2.25, HT, holes);
    g.m(WOOD);
    for (const [a, b] of runs(-half, half, holes)) { g.run(a, b, 0, 0, PROF.skirt(0.2, 0.03)); g.run(a, b, 0.95, 0, PROF.rail(0.06, 0.035)); g.shade((a + b) / 2, 0, 0, b - a, 0.05, 0.5, 0.35); }
    g.run(-half, half, 2.22, 0, PROF.rail(0.07, 0.04)); g.run(-half, half, HT - 0.18, 0, PROF.cornice(0.18, 0.16));
    if (side === 'e') { casing(g, -0.6, 0.6, 0, 2.2, 0, PROF.casing(0.12, 0.035)); g.box(-0.62, 0, -0.2, -0.6, 2.2, 0); g.box(0.6, 0, -0.2, 0.62, 2.2, 0); g.box(-0.6, 2.2, -0.2, 0.6, 2.22, 0); }
    g.at(0, 0, 0.005, () => {
      if (side === 'n') { // x = world x
        // the screen on its roller
        g.m('paint#1a1a1a'); g.cb(-1, 0.72, 0.03, 2.56, 1.96, 0.02, { bev: 0 }); g.m('paperC#d8d4c8'); g.rect(-1, 1.7, 0.042, 2.4, 1.8);
        g.m('paint#6a6458'); g.at(-1, 2.74, 0.06, { rz: H }, () => g.cyl(0, -1.35, 0, 0.05, 2.7, { seg: 12 }));
        g.m('paint#1a1a1a'); g.cb(-1, 0.69, 0.04, 2.6, 0.04, 0.04); g.rod([-1, 0.69, 0.04], [-1, 0.55, 0.04], 0.004);
        g.m('velvet#4a1a16'); drape(g, -2.85, -2.35, 0.3, 2.8, 0.12, { tie: -1 }); drape(g, 0.35, 0.85, 0.3, 2.8, 0.12, { tie: 1 });
        sharkJaw(g, 1.45, 1.65, 1.05);
        sawbill(g, 1.45, 2.5, 1.1, 0.05);
        trophy(g, -3.35, 1.6, 0.8, 'tuna', 0x4a5a68, { tilt: 1.2 });
        picture(g, F, PIC.plate, 2.6, 2.55, 0.6, { h: 0.4 });
        picture(g, F, PIC.beach, 3.5, 1.6, 0.45, { mat: 0.04 });
      } else if (side === 's') { // x = -world x
        g.m(WOOD); g.ext(rrect(1.3, 0.36, 0.15, 3, 1.5, 1.9), 0, 0.03);
        trophy(g, 1.4, 1.9, 1.9, 'marlin', 0x4c6c90, { tilt: 0.1, plaque: false });
        picture(g, F, PIC.herring, -1.5, 1.75, 1.1, { gilt: true, f: 0.07 });
        picture(g, F, PIC.fam, -2.75, 1.85, 0.5, { mat: 0.04, tilt: 0.03 }); picture(g, F, PIC.board, -2.7, 1.3, 0.4, { mat: 0.03 });
        picture(g, F, PIC.manet, -0.25, 1.7, 0.6, { gilt: true });
        wheel(g, 3.2, 1.7, 0.08, 0.36);
        trophy(g, 0.75, 1.42, 0.42, 'perch', 0x8a6a30, { flip: true }); trophy(g, 2.3, 1.45, 0.45, 'perch', 0x5a6a40);
        sconce(g, -2.25, 1.75, on); sconce(g, -0.75, 1.75, on);
        g.m(WOOD); g.cb(1.6, 1.02, 0.12, 2.0, 0.04, 0.24);
        conch(g, 0.9, 1.06, 0.12, 0.08); shell(g, 1.3, 1.06, 0.12, 0.09); coral(g, 1.8, 1.06, 0.12, 0.22, 0xc86a50, 'matte', 2); starfish(g, 1.5, 1.42, 0.02, 0.12);
      } else if (side === 'w') { // x = -world z
        picture(g, F, PIC.chart, 1.2, 1.7, 1.3, { f: 0.06 });
        trophy(g, 2.75, 1.75, 0.9, 'shark', 0x6a7078, { tilt: -0.3 });
        trophy(g, -0.6, 2.4, 1.0, 'tuna', 0x3a4a5a, { flip: true, plaque: false });
        lifebuoy(g, 0.25, 1.75, 0.08, 0.24);
        g.m(WOOD); casing(g, -2.7, -1.7, 0, 2.15, 0, PROF.casing(0.1, 0.03));
        net(g, [0.4, 2.75, 0.06], [2.2, 2.7, 0.06], 0.45, { out: [0, 0, 0.08] });
      } else { // x = world z
        picture(g, F, PIC.coast, 1.9, 1.7, 1.0, { gilt: true, f: 0.06 });
        trophy(g, 0, 2.6, 1.1, 'tuna', 0x50606a, { plaque: false });
        anchor(g, 3.0, 1.6, 0.06, 0.8);
        sconce(g, 1.0, 1.8, on);
        picture(g, F, PIC.flowers, -2.6, 1.9, 0.5, { tilt: -0.06 });
      }
    });
  });
  // things on the furniture
  modelShip(g, -3.65, 1.8, 0.6, H, 1.3);
  g.at(0.92, 0.95, 3.18, { s: 0.8 }, () => helmet(g, 0, 0, 0, PI + 0.4));
  modelShip(g, 2.6, 2.0, -3.2, 0.2, 1.2);
  g.at(-2.4, 0.405, -1.4, () => { // slide boxes
    for (let i = 0; i < 4; i++) { g.m(i % 2 ? 'paint#c8a030' : 'paint#8a2a20'); g.at(r.range(-0.1, 0.1), (i > 1 ? 0.05 : 0), (i % 2) * 0.3 - 0.15, r() * 0.5, () => g.cb(0, 0, 0, 0.16, 0.05, 0.12, { bev: 0.003 })); }
  });
  D.prop('ashtray', -2.35, 0.405, -1.08, 0); D.prop('bottle', -2.5, 0.405, -1.72, 0); D.prop('cup', -2.3, 0.405, -1.7, 0, { variant: 'glass' });
  D.prop('papers', -3.3, 0.47, -0.8, 1.2, { variant: 'news' });
  D.prop('photo', 2.18, 0.95, 3.2, N - 0.3, { variant: 'family' }); D.prop('papers', 1.5, 0.95, 3.1, 0.4, { variant: 'letters', s: 0.8 });
  D.prop('fishbowl', 4.6, 0.81, -2.1, 0, { lv: 1 }); D.prop('books', 5.0, 0.81, -2.15, 0.3, { lv: 1 });
  D.prop('suitcase', -3.0, 0, -3.05, 0.2, { variant: 'brown' }); D.prop('c:basket', -2.2, 0, -3.0, 0.4, { lv: 1 }); D.prop('c:hatbox', 2.75, 0, 3.1, 0.3, { lv: 1 });
  D.prop('books', -0.3, 0, 2.6, 0.8, { lv: 1 }); D.prop('c:bookpile', -0.75, 0, 3.05, 1.2, { lv: 1 }); D.prop('c:slippers', -2.9, 0, -2.4, 2.2, { lv: 1 });
  D.prop('plant', 3.45, 0, 2.95, 0); D.prop('books', 3.6, 0, 1.3, 0.4, { lv: 1 }); D.prop('c:bookpile', -3.55, 0, -2.75, 0.5, { lv: 1 }); D.prop('c:newspaper', 1.0, 0.02, -1.4, 1, { lv: 1 });
  D.prop('shoes', -3.5, 0, 1.55, 1.3, { variant: 'slippers', lv: 1 });
  D.prop('c:wastebin', 3.6, 0, 2.2, 0, { lv: 1 });
  // slide trays beside the projector
  g.at(-1, 0.76, 1.2, () => { g.m('paint#c8a030'); g.at(0.22, 0, 0.12, 0.4, () => g.cb(0, 0, 0, 0.14, 0.05, 0.1, { bev: 0.003 })); g.m('paint#d8d0b8'); for (let i = 0; i < 5; i++) g.at(-0.22 + i * 0.012, i * 0.003, 0.1, i * 0.3, () => g.cb(0, 0, 0, 0.05, 0.003, 0.05, { bev: 0 })); g.m('matte#111111'); g.wire([[0, 0.05, 0.15], [0.05, 0, 0.42], [0.1, -0.75, 0.5], [0.6, -0.755, 2.1]], 0.005); });

  // light
  shadeLamp(g, -0.6, 2.35, -0.6, HT, dim ? 0 : 1);
  if (!dim) D.light([-0.6, 2.25, -0.6], { color: 0xffc080, intensity: 9, range: 9, priority: 1 });
  D.light([3.3, 1.5, -2.7], { color: 0xffb870, intensity: dim ? 3 : 6, range: 6 });
  D.light([1.5, 1.9, 2.9], { color: 0xffb870, intensity: dim ? 2 : 4, range: 5 });
  D.light([3.5, 1.9, 1.0], { color: 0xffb870, intensity: dim ? 1 : 2.5, range: 4, lv: 1 });
  D.litter(['scuff', 'stain'], 5, -3, -3, 3, 3, 0, 0.6, 1.2);

  // the projector's beam and the light thrown back off the screen
  const bl = D.th('beamL'), scr = D.th('screen'), lens = [-1, 0.885, 0.93];
  const beam = D.light(lens, { target: [-1, 1.7, -3.3], color: 0xfff0dc, intensity: 0, range: 7, angle: 0.32, penumbra: 0.3, shadow: true, vol: 0, haze: 0, priority: 2, cast: false, dynamic: true });
  const back = D.light([-1, 1.7, -2.5], { color: 0xc8d8f0, intensity: 0, range: 6.5, cast: false, dynamic: true, haze: 0 });
  const cone = D.shaft(lens, { target: [-1, 1.7, -3.3], size: [2.4, 1.8], shape: 'box', spread: 1, radius0: 0.04, radius: 1.2, color: 0xfff0dc, intensity: 0 });
  const tints = [0xd8e0f0, 0xe8d8c0, 0xb0d0ff, 0xe0d8c8, 0xc0d0e0, 0xf0d8b8, 0xe8d0c0, 0xc8d8f0];
  let last = scr.v, blink = 0;
  D.tick((dt, t) => {
    if (scr.v !== last) { last = scr.v; blink = T.slideBlinkSec; }
    blink = Math.max(0, blink - dt);
    const v = (bl.show ? 1 : 0) * (1 - 0.8 * blink / T.slideBlinkSec), f = flicker(t, 2, 0.08);
    beam.set({ intensity: 14 * v * f }); back.set({ intensity: 6 * v * f, color: tints[Math.round(scr.v) % 8] }); cone.set({ intensity: 0.16 * v * f });
  });
  if (dim && D.hi) D.emit('cigarette', [-2.35, 0.45, -1.08], { size: 0.05 });

  bedroom(D, F, dim);
  D.faces({ k: dim ? 0.55 : 0.4, color: dim ? 0xe8e4d0 : 0xffd8a8, rimColor: dim ? 0xffc080 : 0xffc890, rim: 0.6 });
}

function bedroom(D, F, dim) {
  const { g, r } = D;
  g.m('boards*1.2'); g.floor(4.1, -2.5, 8.5, 2.5, 0);
  g.m('ceilK*0.9'); g.ceil(4, -2.5, 8.5, 2.5, HT);
  sides(g, 4.1, -2.4, 8.4, 2.4, (side, half, u) => {
    const holes = side === 'w' ? [[u(0), 1.2, 0, 2.2]] : side === 'e' ? [[u(1), 1.2, 0.95, 2.45]] : [];
    g.m('blue'); holed(g, -half, half, 1.0, HT, holes);
    g.m('board#3e5464'); for (const [a, b] of runs(-half, half, holes, 0.5)) { g.wall(a, 0, b, 1.0, 0.005); g.shade(a + (b - a) / 2, 0, 0, b - a, 0.05, 0.5, 0.3); }
    g.m('board#b8b4a4');
    for (const [a, b] of runs(-half, half, holes)) { g.run(a, b, 0, 0, PROF.skirt(0.16, 0.025)); g.run(a, b, 0.98, 0, PROF.rail(0.05, 0.03)); }
    g.run(-half, half, HT - 0.12, 0, PROF.cornice(0.12, 0.1));
    if (side === 'w') { // x = -z
      casing(g, -0.6, 0.6, 0, 2.2, 0, PROF.casing(0.1, 0.03));
      // height marks in fresh pencil
      const it = D.paint('marks', 128, 512, (x, w, h, q) => { x.strokeStyle = x.fillStyle = '#1a1a1a'; x.lineWidth = 3; x.font = '22px "Courier New", monospace'; for (let i = 0; i < 7; i++) { const y = h - 30 - i * 68 - q() * 15; x.beginPath(); x.moveTo(4, y); x.lineTo(50, y + q() * 3); x.stroke(); x.fillText(String(6 + i), 58, y + 8); } });
      g.art(it, 0.86, 1.25, 0.012, 0.14, 0.56);
      picture(g, F, PIC.fan, -1.5, 1.75, 0.7, { m: 'board#b8b4a4' });
      // the door stands open against the wall
      g.at(0.62, 0, 0.05, -1.75, () => leaf(g, 0, 0.01, 1.0, 2.15, { m: 'board#b0ac9c', both: true }));
    } else if (side === 'n') { // x = world x - 6.25
      picture(g, F, PIC.travel, u(4.75), 1.65, 0.7, { m: 'timber#7a5a3a' });
      picture(g, F, PIC.crayon, u(5.55), 1.5, 0.36, { f: 0.01, m: 'matte#c8c0a8', tilt: 0.05 });
      g.at(u(7.85), 1.75, 0.01, { rz: -0.1 }, () => g.use(F, () => { const [u0, v0, u1, v1] = cell(PIC.pennant, 4, 4); g.poly([[-0.45, -0.2], [0.45, 0], [-0.45, 0.2]], 0, { uv: (x, y) => [lerp(u0, u1, (x + 0.45) / 0.9), lerp(v0, v1, (y + 0.2) / 0.4)] }); }));
      sconce(g, u(7.0), 1.5, dim ? 0 : 1);
    } else if (side === 'e') { // x = z
      const x = u(1);
      // window onto the alley
      g.m('board#b8b4a4'); surround(g, x - 0.6, 0.95, x + 0.6, 2.45, 0, PROF.casing(0.09, 0.03)); g.cb(x, 0.9, 0.04, 1.45, 0.05, 0.14);
      g.box(x - 0.62, 0.95, -0.25, x - 0.6, 2.45, 0, { bev: 0 }); g.box(x + 0.6, 0.95, -0.25, x + 0.62, 2.45, 0, { bev: 0 }); g.box(x - 0.6, 2.45, -0.25, x + 0.6, 2.47, 0, { bev: 0 }); g.box(x - 0.6, 0.93, -0.25, x + 0.6, 0.95, 0, { bev: 0 });
      g.frame(x - 0.6, 0.95, x + 0.6, 2.45, -0.16, -0.12, 0.05); g.box(x - 0.6, 1.68, -0.16, x + 0.6, 1.73, -0.11, { bev: 0 }); g.box(x - 0.015, 0.95, -0.15, x + 0.015, 2.45, -0.12, { bev: 0 });
      const view = D.pic('window#0', 0.8, 384);
      g.art(view, x, 1.7, -0.24, 1.2, 1.5, { lit: 0.7 });
      g.m('glass'); g.rect(x, 1.7, -0.14, 1.2, 1.5);
      g.m('matte#6a5a48'); drape(g, x - 1.0, x - 0.5, 0.5, 2.65, 0.12, { tie: -1 }); drape(g, x + 0.5, x + 1.0, 0.5, 2.65, 0.12, { tie: 1 });
      g.m('brass'); g.rod([x - 1.05, 2.67, 0.12], [x + 1.05, 2.67, 0.12], 0.012);
      picture(g, F, PIC.stow, u(-1.3), 1.75, 1.0, { m: 'timber#7a5a3a' });
    } else { // x = 6.25 - world x
      // shelves over the desk
      g.m('timber#6a4a2c'); for (const y of [1.35, 1.8]) { g.cb(u(6), y, 0.13, 1.6, 0.03, 0.26); for (const s of [-0.6, 0.6]) g.extX([[0, y], [0.2, y], [0, y - 0.18]], u(6) + s - 0.015, u(6) + s + 0.015); }
      modelShip(g, u(6.3), 1.83, 0.13, 0.2, 0.8);
      g.use('paint#2a5a8a', () => g.ball(u(5.6), 2.0, 0.14, 0.12, { seg: 14 })); g.use('brass', () => { g.cyl(u(5.6), 1.83, 0.14, 0.05, 0.05, { seg: 8 }); g.at(u(5.6), 2.0, 0.14, { rx: H }, () => g.ring(0, 0, 0, 0.135, 0.006, { seg: 16 })); });
      conch(g, u(6.6), 1.38, 0.13, 0.07); shell(g, u(6.35), 1.38, 0.13, 0.07); starfish(g, u(8.05), 1.6, 0.02, 0.1);
      picture(g, F, PIC.bass, u(7.45), 1.5, 0.6, { m: 'timber#7a5a3a' });
      // pinned snapshots
      for (let i = 0; i < 6; i++) g.at(u(7.6) + (i % 3) * 0.17, 2.12 - Math.floor(i / 3) * 0.16 + r() * 0.03, 0.012, { rz: r.range(-0.15, 0.15) }, () => { g.m('matte#d8d0c0'); g.rect(0, 0, 0, 0.14, 0.11); show(g, F, 0, 0, 0.002, 0.12, 0.09, cell(7 + i % 3, 4, 4)); });
      picture(g, F, PIC.neptune, u(4.6), 2.2, 0.5, { f: 0.02 });
    }
  });
  D.prop('books', 5.6, 1.38, 2.27, N, { variant: 'row' }); D.prop('books', 6.0, 1.38, 2.27, N, { variant: 'row', s: 0.9 });
  D.prop('bookshelf', 4.45, 0, 2.2, N, { s: [0.6, 0.85, 1], color: 0x6a4a2c });
  D.prop('papers', 6.15, 0.765, 1.85, 0.5, { variant: 'drawing', lv: 1 }); D.prop('cup', 5.7, 0.76, 1.85, 0, { variant: 'mug', lv: 1 });
  D.prop('photo', 7.05, 0.65, -2.15, -0.4, { variant: 'family' });
  D.prop('c:toys', 5.6, 0, -2.05, 0.6, { lv: 1 }); D.prop('c:bookpile', 7.1, 0, 2.1, 0.3, { lv: 1 }); D.prop('shoes', 7.2, 0, -0.6, 2, { lv: 1 }); D.prop('clothes', 7.8, 0.6, -0.8, 0.3, { variant: 'folded', lv: 1 });
  D.prop('chair', 4.95, 1.55, 0.9, { variant: 'bentwood', lv: 1 });
  // a model aeroplane hung from the ceiling
  g.at(5.4, 2.45, -0.6, { ry: 0.7, rz: 0.15 }, () => {
    g.m('paint#a03a2a'); g.at(0, 0, 0, { rx: H }, () => g.lathe([[0.01, -0.25], [0.04, 0], [0.045, 0.15], [0.03, 0.2], [0, 0.2]], 0, 0, 0, { seg: 8 }));
    g.m('paint#d8d0b8'); g.cc(0, 0.07, 0.05, 0.6, 0.012, 0.11, { bev: 0 }); g.cc(0, -0.03, 0.05, 0.55, 0.012, 0.1, { bev: 0 }); g.cc(0, 0, -0.22, 0.2, 0.01, 0.07, { bev: 0 }); g.cc(0, 0.04, -0.22, 0.01, 0.08, 0.07, { bev: 0 });
    g.m(WOOD); for (const s of [-0.2, 0.2]) g.rod([s, -0.03, 0.05], [s, 0.07, 0.05], 0.005); g.cc(0, 0, 0.21, 0.16, 0.02, 0.01, { bev: 0 });
  });
  g.m('matte#222222'); g.rod([5.4, 2.5, -0.6], [5.4, HT, -0.6], 0.002);
  shadeLamp(g, 6.2, 2.3, 0.2, HT, dim ? 0 : 0.8);
  if (!dim) {
    D.light([6.2, 2.2, 0.2], { color: 0xffc890, intensity: 3.5, range: 6 });
    D.light([6.4, 1.15, 1.9], { color: 0xffc080, intensity: 4, range: 4 });
    D.light([7.0, 1.6, -2.1], { color: 0xffc080, intensity: 2, range: 4, lv: 1 });
  }
  D.through([8.45, 1.7, 1], [-1, -0.45, -0.25], [1.2, 1.5], { gobo: 'window', color: 0x8aa8c8, intensity: 90, back: 3, range: 10, cast: false, shadow: !dim, vol: 0.6 });
  D.light([8.0, 1.8, 1], { color: 0x7a98c0, intensity: 1.5, range: 4, cast: false, haze: 0 });
}
