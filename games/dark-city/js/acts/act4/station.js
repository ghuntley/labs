// Police headquarters: a marble foyer, a corridor of frosted glass, the Chief's office and the cells.
import { model, part, PI, glow, paint, picMat, mesh, card } from './build.js';
import * as A from './arch.js';
import { N, S, E, W, hull, collide, through, spot, lampAt, grime, floorWear, deco, pic, thingOf } from './kit.js';

const MARBLE = ['marble', { color: 0x8a8478 }], DMARBLE = ['marble', { color: 0x3a403c }], STONE = ['plaster', { color: 0x7c7462 }];
const OAK = ['woodDark', { color: 0x4a3020 }], GREEN = ['plaster', { color: 0x4e5a48 }], CREAM = ['plaster', { color: 0x8c8670 }], DADO = ['tileGreen', { color: 0x4a5e50 }];
const CONC = ['concrete', { color: 0x5e605a, seam: [1.2, 0.6, 0.006] }], IRON = ['iron', { color: 0x34383a }], FROST = glow(0x8a9a84, 0.16);

// foyer, corridor, office, cells (inner faces)
const F = [-7, 0.1, 7, 10], FH = 5.2, C = [-1.5, -22, 1.5, -0.1], CH = 3.3, O = [1.7, -9, 7.2, -3], OH = 3.3, J = [-4.5, -28.5, 4.5, -22.2], JH = 3.2;
const CZ = -25.6; // line of the cell fronts

export default function station(k) {
  k.vary({ look: 'office', mats: ['marble', 'limestone', 'woodDark', 'plaster', 'tileGreen', 'concrete', 'iron', 'terrazzo', 'linoleum', 'carpet'],
    lookOpts: { amb: [0.08, 0.105, 0.09], gnd: [0.05, 0.06, 0.05], lampCast: 0.6, lampCol: [1, 0.9, 0.65], shadow: [0.92, 1.08, 0.98], mid: [0.98, 1.07, 0.9], high: [1.0, 1.03, 0.96], haze: 0.7, vol: 1, meter: 0.014, fog: 0.008, neglect: 0.5 },
    env: { probe: [0, 2, 5] } });
  const T = thingOf(k, model);

  // ---- collision
  hull(k, ...F, FH, { n: [[0, 3, 3.4]] });
  hull(k, ...C, CH, { s: false, n: false, e: [[5.05, 1.4, 2.4]] });
  hull(k, ...O, OH, { w: false });
  hull(k, ...J, JH, { s: [[0, 3, 3]] });
  k.floor(-1.6, -0.3, 1.6, 0.3, null); k.floor(-1.6, -22.4, 1.6, -21.8, null); k.floor(1.3, -6.8, 1.9, -5.2, null);
  for (const x of [-4.6, 4.6]) for (const z of [2.6, 7.4]) collide(k, x, 0, z, 0.8, FH, 0.8, { cam: true });
  collide(k, 0, 0, 3.4, 4.4, 1.15, 1.0);
  // cells
  collide(k, -2.6, 0, CZ, 3.8, JH, 0.1, { cam: false, see: true }); collide(k, 2.6, 0, CZ, 3.8, JH, 0.1, { cam: false, see: true });
  for (const x of [-1.5, 1.5]) collide(k, x, 0, (CZ + J[1]) / 2, 0.15, JH, CZ - J[1], { cam: true });

  model(k, (m, c) => { foyer(m); corridor(m); office(m); cells(m); crest(c); }, { seed: 2 });

  // front doors swing for the visitors
  T('front', { at: [0, 0, F[3]], lift: 1.4, size: 1.2 }, m => {
    const leaves = [-1, 1].map(s => part(m, p => p.at(-s * 0.55, 0, 0, s < 0 ? 0 : PI, () => A.doorLeaf(p, OAK, 1.1, 2.8, { glass: glow(0x8aa0a8, 0.5) })), s * 1.1, 0, 0));
    return { set(v) { leaves[0].rotation.y = v * 1.5; leaves[1].rotation.y = -v * 1.5; } };
  });
  // sliding cell door
  T('cell', { at: [0, 0, CZ], solid: [1.4, 2.4, 0.15], solidWhen: 'off', cam: false, lift: 1.2, size: 0.8 }, m => {
    const leaf = part(m, p => { A.bars(p, -0.7, 0.7, 0.05, 2.4, 0, { mat: IRON, r: 0.018, rails: [0.1, 1.1, 2.38] }); for (const s of [-1, 1]) p.b(IRON, 0.06, 2.4, 0.05, s * 0.7, 0.03, 0); p.box(IRON, 0.2, 0.28, 0.1, -0.55, 1.1, 0); p.box('brass', 0.03, 0.06, 0.02, -0.55, 1.1, 0.055); }, 0, 0, 0.08);
    return { set(v) { leaf.position.x = v * 1.35; } };
  });

  // ---- furnishing
  const P = (id, x, z, yaw = 0, o) => k.prop(id, x, z, yaw, o);
  // foyer
  for (const s of [-1, 1]) { P('bench', s * 6.55, 5, s > 0 ? W : E, { variant: 'grand' }); P('bench', s * 6.55, 8.6, s > 0 ? W : E); P('plant', s * 2.3, 0.6, 0, { solid: false }); }
  P('clockWall', -3.3, 0.16, S, { y: 2.6, s: 1.8, variant: 'station' }); P('frame', 3.3, 0.16, S, { y: 2.2, s: 1.4, variant: 'gent' });
  deco(k, 'books', -0.3, 3.3, 0.1, { y: 1.16, variant: 'ledger' }); deco(k, 'phone', 1.2, 3.3, 2.8, { y: 1.16 }); deco(k, 'papers', -1.3, 3.35, 0.4, { y: 1.16 }); deco(k, 'lampDesk', -1.8, 3.3, PI, { y: 1.16 }); deco(k, 'cup', 0.6, 3.25, 0, { y: 1.16, variant: 'mug' });
  for (const x of [-5.6, -5.1, 5.1, 5.6]) P('filing', x, 0.5, S);
  deco(k, 'files', 5.1, 0.5, 0.2, { y: 1.35, variant: 'box' }); deco(k, 'files', -5.6, 0.5, -0.3, { y: 1.35 });
  pic(k, 'board', -6.97, 2.3, 5, E, 2.2, 1.2, { out: 0.04 });
  k.sign('POLICE HEADQUARTERS', 0, 3.95, 0.2, S, { h: 0.36, w: 4.2, fg: '#c8a050', bg: null, font: 'serif' });
  k.clutter('police', -6.8, 0.3, -5.4, 3, { density: 0.8 }); k.clutter('police', 5.4, 9, 6.8, 9.8, { density: 1, seed: 3 });
  // corridor
  P('benchPlain', -1.25, -9.5, E); P('benchPlain', -1.25, -15.5, E); P('filing', 1.15, -13, W); P('filing', 1.15, -13.5, W); deco(k, 'files', 1.15, -13, 0.3, { y: 1.35, variant: 'box' });
  pic(k, 'board', 1.5, 1.7, -17.5, W, 1.4, 0.9, { out: 0.04, seed: 4 });
  k.sign('CHIEF INSPECTOR', 1.5 - 0.02, 2.72, -6, W, { h: 0.16, w: 1.3, fg: '#d8b868', bg: '#1a120c', font: 'serif' });
  [['RECORDS', -3.2], ['DETECTIVES', -12.5], ['EVIDENCE', -18.5]].forEach(([t, z]) => k.sign(t, -1.5 + 0.075, 1.65, z, E, { h: 0.1, w: 0.7, fg: '#1a1a14', bg: null, font: 'serif' }));
  k.sign('PROPERTY', 1.5 - 0.075, 1.65, -15.3, W, { h: 0.1, w: 0.7, fg: '#1a1a14', bg: null, font: 'serif' });
  k.clutter('police', 0.9, -21.5, 1.45, -18.5, { density: 0.8, seed: 5 });
  // chief's office
  const d = P('desk', 5.0, -6, E, { variant: 'grand' });
  k.on(d, 'lampDesk', 0.5, -0.15, PI); k.on(d, 'phone', -0.5, -0.1, 0.3); k.on(d, 'papers', 0.05, 0.05, 0.2, { variant: 'evidence' }); k.on(d, 'files', -0.2, -0.2, 0, { variant: 'tray', s: 0.8 }); k.on(d, 'ashtray', 0.3, 0.2); k.on(d, 'photo', -0.62, 0.2, 2.6, { variant: 'family' });
  P('deskChair', 6.2, -6, W, { solid: false, variant: 'grand' });
  P('bookshelf', 3.5, -8.8, S, { variant: 'grand' }); P('cabinet', 2.3, -8.75, S, { s: 0.9 });
  P('sofa', 4.4, -3.5, N, { color: 0x4a2a1c }); P('coatRack', 2.2, -3.5); P('filing', 6.85, -3.6, W); P('filing', 6.85, -4.1, W); deco(k, 'fan', 6.85, -3.8, W, { y: 1.35 });
  P('rug', 3.6, -6, E, { color: 0x5a2a24 }); P('chair', 3.9, -7.6, 1.9, { solid: false });
  pic(k, 'a4map', 7.2, 1.95, -6, W, 2.4, 1.6, { out: 0.04, px: 1024 });
  P('frame', 4.4, -3.02, N, { y: 1.4, variant: 'gent', s: 1.3 });
  k.clutter('office', 5.5, -8.8, 7, -7.2, { density: 0.8, seed: 8 });
  // cells
  for (const x of [-2.3, 0.9, 3.8]) deco(k, 'bedSingle', x, -27.4, 0, { variant: 'poor', s: 0.95 });
  deco(k, 'toilet', -4.1, -26.4, E); deco(k, 'bucket', 4.0, -26.3, 0); deco(k, 'sink', -0.9, -28.2, S);
  P('table', 3.6, -23.2, W, { s: 0.8 }); deco(k, 'papers', 3.6, -23.2, 0.5, { y: 0.61 }); deco(k, 'cup', 3.5, -22.9, 0, { y: 0.61, variant: 'mug' }); deco(k, 'chair', 2.9, -23.3, E, { variant: 'metal' });
  k.sign('EXIT', -4.5 + 0.12, 2.72, -23.6, E, { h: 0.22, w: 0.6, fg: '#ff5040', bg: '#180404', lit: 2.5 });
  k.clutter('derelict', -4.3, -28.3, 4.3, -25.8, { density: 0.4, seed: 2 });

  // ---- wear
  floorWear(k, -6, 1, 6, 9, 8, ['scuff', 'grime']); floorWear(k, -1.2, -21, 1.2, -1, 10, ['scuff', 'stain', 'grime']); floorWear(k, -4, -28, 4, -22.5, 10, ['stain', 'crack', 'grime']);
  grime(k, -1.5, -11, E, 20, 6, ['scuff', 'stain']); grime(k, 1.5, -15, W, 12, 4, ['scuff', 'crack']);
  grime(k, 0, J[1], S, 8, 8, ['scrawl', 'chalk', 'stain', 'leak', 'crack'], { top: 3 }); grime(k, J[2], -25, W, 5, 4, ['scrawl', 'leak', 'stain']);

  // ---- light
  // foyer: globes on the desk, a cold wash through the tall windows
  for (const x of [-2.0, 2.0]) lampAt(k, x, 2.6, 3.6, 12, { range: 9, color: 0xffd8a0 });
  spot(k, [0, 5, 6.5], [0, 0, 6.5], 70, { range: 10, angle: 0.9, color: 0xffe0b0, shadow: true, priority: 2 });
  for (const x of [-4.6, 4.6]) through(k, x, 2.8, F[3], N, 1.8, 3, { i: 260, color: 0x98b0b8, gobo: 'window', skew: x > 0 ? 0.3 : -0.3, rise: 0.5, shadow: x > 0 });
  through(k, 0, 1.6, F[3], N, 2, 2.8, { i: 200, color: 0xa8c0c8, gobo: 'bars', skew: 0, rise: 0.25, back: 6 });
  lampAt(k, 0, 3, 1.6, 10, { range: 8, color: 0xffd8a0 });
  for (const s of [-1, 1]) lampAt(k, s * 6.4, 2.8, 5, 6, { range: 6 });
  // corridor
  [-2.5, -8, -13.5, -19].forEach((z, i) => lampAt(k, 0, 2.6, z, 7, { range: 7, color: 0xe8f0d0, flicker: i === 2 ? 0.35 : 0 }));
  // office
  lampAt(k, 5.1, 1.35, -6.5, 5, { range: 5, color: 0xffc880 });
  spot(k, [4.2, 3.1, -6], [5, 0.8, -6], 22, { range: 7, angle: 0.8, color: 0xffe0b0, shadow: true, priority: 1 });
  through(k, 5.4, 1.9, O[1], S, 1.0, 1.6, { gobo: 'blinds', i: 120, color: 0xa0b8c0, skew: 0.35, rise: 0.45, slats: 14, vol: 0.4 });
  // cells
  lampAt(k, 0, 2.7, -23.8, 12, { range: 9, color: 0xd8e8d0 });
  through(k, 0, 2.5, J[1], S, 0.9, 0.6, { gobo: 'bars', i: 260, color: 0x98b0c8, rise: 0.7, skew: 0.3, priority: 2 });
  lampAt(k, -4.1, 2.6, -23.6, 3, { range: 4, color: 0xff4030, cast: false });
  lampAt(k, 3, 2.6, -27, 3, { range: 5, color: 0xc8d8c8 });
  k.emit('motes', 0, 1.6, -27, { size: [2.5, 2.5, 2.5] }); k.emit('motes', 0, 2, 7, { size: [6, 3, 4] });

  k.bounds = [-7, 0, -28.5, 7.2, FH, 10];
  k.mark('start', 0, -1.5, N); k.mark('doors', 0, 9.2, N); k.mark('in1', 0, 5.4, N); k.mark('in2', -1.4, 6.6, N); k.mark('in3', 1.3, 6.6, N); k.mark('in4', 1.1, 6.9, N);
  k.mark('sergeant', 0, 2.4, S); k.mark('copA', -3.2, 5.6, E); k.mark('copB', 3.2, 6.8, W); k.mark('copC', 3.0, 2.2, -0.5); k.mark('chief', 5.85, -6, W); k.mark('chiefF', 3.9, -6, E); k.mark('chiefF2', 3.6, -4.9, E);
  k.mark('corr1', 0, -4, N); k.mark('corr2', 0, -14, N); k.mark('corr3', 0, -20, N); k.mark('cellIn', -0.2, -26.6, S); k.mark('cellF', 0, -24.8, N); k.mark('exit', -3.8, -23.6, W); k.mark('foyerN', 0, 1.2, N);
  k.shot('main', [0.6, 1.75, 1.7], [0, 1.5, 9.5], { fov: 50 }); k.shot('corr', [0.9, 1.7, -21.5], [0, 1.4, 0], { fov: 50 });
  k.shot('gallery', [3.6, 4.3, 1.2], [-0.5, 0.8, 6.5], { fov: 58 });
}

function foyer(m) {
  const [x0, z0, x1, z1] = F;
  A.shell(m, x0, z0, x1, z1, FH, { wall: STONE, floor: ['terrazzo', { color: 0x6a665c, rough: 0.35 }], ceil: CREAM, n: [[0, 3, 3.4]], s: [[0, 2.2, 2.8]], each(L, side, gaps) {
    for (const [a, b] of A.runs(L, gaps)) {
      m.span(DMARBLE, a, 0, 0, b, 1.3, 0.04, { bevel: 0 }); m.mould(MARBLE, A.PROF.rail(0.1, 0.08), a, b, 1.28, 0, { caps: false }); m.mould(DMARBLE, A.PROF.skirt(0.25, 0.08), a, b, 0, 0, { caps: false });
    }
    m.mould(CREAM, A.PROF.cornice(0.5, 0.4), -L / 2, L / 2, FH, 0, { caps: false });
    if (side === 'e' || side === 'w') m.mould(MARBLE, A.PROF.band(0.25, 0.12), -L / 2, L / 2, 4.3, 0, { caps: false });
    const n = side === 'n' || side === 's' ? 4 : 3;
    for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.3 + i * (L - 0.6) / n; if (Math.abs(x) < 2 && (side === 'n' || side === 's')) continue; A.pilaster(m, MARBLE, x, 0.6, FH - 0.4, 0.14); }
    if (side === 's') {
      for (const x of [-4.6, 4.6]) A.windowFrame(m, 1.8, 3, 1.5, { x, cols: 3, rows: 6, pane: glow(0x58707a, 0.5), mat: 'brass', casingMat: MARBLE });
      A.casing(m, MARBLE, 2.2, 2.8, { t: 0.3, d: 0.15, grand: true });
      m.noShadow(() => m.quad(glow(0x68808a, 0.6), 2.2, 0.8, 0, 3.75, 0.02)); for (let i = -2; i <= 2; i++) m.box('brass', 0.04, 0.8, 0.04, i * 0.4, 3.75, 0.05);
    }
    if (side === 'n') { A.casing(m, MARBLE, 3, 3.4, { t: 0.35, d: 0.2 }); m.box(DMARBLE, 4.6, 0.5, 0.08, 0, 3.95, 0.04); m.mould(MARBLE, A.PROF.band(0.25, 0.12), -L / 2, L / 2, 4.3, 0, { caps: false }); }
    if (side === 'w') A.frameOn(m, OAK, 0.05, 2.3, 2.2, 1.2);
    if (side === 'e' || side === 'w') for (const x of [-1.7, 1.7]) { m.box('brass', 0.12, 0.4, 0.1, x, 2.8, 0.2); m.noShadow(() => m.cyl(glow(0xffd8a0, 2.5), 0.09, 0.4, x, 2.7, 0.32, { seg: 10, r2: 0.13 })); }
  } });
  // inlay in the floor
  for (const [w, d] of [[9, 6], [8.4, 5.4]]) for (const s of [-1, 1]) { m.box(DMARBLE, w, 0.004, 0.15, 0, 0.002, 6.6 + s * d / 2, { bevel: 0 }); m.box(DMARBLE, 0.15, 0.004, d, s * w / 2, 0.002, 6.6, { bevel: 0 }); }
  A.coffers(m, CREAM, x0, z0, x1, z1, FH, 5, 4, 0.35, 0.35);
  for (const x of [-4.6, 4.6]) for (const z of [2.6, 7.4]) A.column(m, MARBLE, 0.32, FH, x, 0, z, { flutes: true });
  for (const [x, z] of [[-2.8, 6.3], [2.8, 6.3], [0, 8.8]]) A.schoolLamp(m, x, FH, z, 0.5, { r: 0.24, k: 1.6 });
  // the sergeant's desk, raised and bowed
  m.at(0, 0, 3.4, 0, () => {
    m.b(OAK, 4.4, 1.1, 0.9, 0, 0, 0); m.b(DMARBLE, 4.6, 0.06, 1.1, 0, 1.1, 0); m.b(OAK, 4.5, 0.15, 1.0, 0, 0, 0);
    m.at(0, 0, 0.45, 0, () => { A.panels(m, OAK, -2.1, 2.1, 0.22, 0.98, 0.84, 0); m.mould(OAK, A.PROF.cap(0.1, 0.08), -2.2, 2.2, 1.0, 0); });
    for (const s of [-1, 1]) { m.b(OAK, 0.3, 1.6, 0.3, s * 2.0, 0, 0.45); m.cyl('brass', 0.03, 0.9, s * 2.0, 1.6, 0.45); A.globe(m, s * 2.0, 2.5, 0.45, 0.18, { mat: 'brass', k: 2.5 }); }
    // brass rail before it
    m.rod('brass', [-1.8, 0.25, 0.75], [1.8, 0.25, 0.75], 0.025);
  });
  // beyond the front doors, the night
  m.noShadow(() => m.quad(glow(0x405868, 0.5), 6, 5, 0, 2, z1 + 3, { ry: PI }));
}

// A gilded badge over the desk.
function crest(c) {
  const t = paint(c, 256, 256, (x, w) => {
    x.translate(w / 2, w / 2); x.fillStyle = '#c8a048'; x.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 70 : 120; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
    x.fillStyle = '#6a4a18'; x.beginPath(); x.arc(0, 0, 52, 0, 7); x.fill(); x.strokeStyle = '#e8c870'; x.lineWidth = 6; x.beginPath();
    for (let i = 0; i < 80; i++) { const a = i * 0.25, r = i * 0.55; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.stroke();
  });
  mesh(c, card(0.7, 0.7), picMat(c, t, { alpha: true, metal: 0.6, rough: 0.35 }), 0, 0.6, 3.4 + 0.5).castShadow = false;
}

function corridor(m) {
  const [x0, z0, x1, z1] = C;
  A.shell(m, x0, z0, x1, z1, CH, { wall: CREAM, floor: ['linoleum', { color: 0x4a4c44, rough: 0.4 }], n: false, s: false, e: [[5.05, 1.4, 2.4]], each(L, side, gaps) {
    const X = z => (side === 'e' ? -(z - (z0 + z1) / 2) : z - (z0 + z1) / 2);
    for (const [a, b] of A.runs(L, gaps)) { m.span(DADO, a, 0, 0, b, 1.3, 0.02, { bevel: 0 }); m.mould(OAK, A.PROF.rail(0.07, 0.05), a, b, 1.28, 0, { caps: false }); m.mould(OAK, A.PROF.skirt(0.16, 0.04), a, b, 0, 0, { caps: false }); }
    m.mould(CREAM, A.PROF.cornice(0.2, 0.16), -L / 2, L / 2, CH, 0, { caps: false });
    const doors = side === 'w' ? [-3.2, -12.5, -18.5] : [-15.3];
    for (const z of doors) { A.wallDoor(m, X(z), { mat: OAK, glass: FROST, transom: FROST }); }
    // glazed partitions
    const glaze = side === 'w' ? [[-6.5, 3], [-15.5, 2.4]] : [[-3.9, 1.4], [-8.1, 1.4], [-11, 2.6], [-20, 2]];
    for (const [z, w] of glaze) A.windowFrame(m, w, 1.3, 1.4, { x: X(z), cols: Math.round(w / 0.8), rows: 1, pane: FROST, mat: OAK, bar: 0.05 });
    if (side === 'e') { A.casing(m, OAK, 1.4, 2.4, { x: X(-6), t: 0.12, d: 0.06 }); A.frameOn(m, OAK, X(-17.5), 1.7, 1.4, 0.9, 0.05); }
    else { A.radiator(m, X(-6.5), 1.2); }
    m.pipe(IRON, [[-L / 2, 3.0, 0.12], [L / 2, 3.0, 0.12]], 0.03);
  } });
  for (const z of [-2.5, -8, -13.5, -19]) A.schoolLamp(m, 0, CH, z, 0.3);
  A.beams(m, CREAM, x0, z0, x1, z1, CH, 2.75, { w: 0.25, h: 0.18 });
}

function office(m) {
  const [x0, z0, x1, z1] = O;
  A.shell(m, x0, z0, x1, z1, OH, { wall: GREEN, floor: ['parquet', 0x6a4a30], w: [[0, 1.4, 2.4]], each(L, side, gaps) {
    for (const [a, b] of A.runs(L, gaps)) { m.span(OAK, a, 0, 0, b, 1.1, 0.02, { bevel: 0 }); A.panels(m, OAK, a, b, 0.2, 1.0, 0.7); m.mould(OAK, A.PROF.rail(0.08, 0.05), a, b, 1.08, 0, { caps: false }); m.mould(OAK, A.PROF.skirt(0.18, 0.05), a, b, 0, 0, { caps: false }); }
    m.mould(OAK, A.PROF.cornice(0.25, 0.2), -L / 2, L / 2, OH, 0, { caps: false });
    if (side === 'w') { A.casing(m, OAK, 1.4, 2.4, { t: 0.12 }); for (const x of [-2.1, 2.1]) A.windowFrame(m, 1.4, 1.3, 1.4, { x, cols: 2, rows: 1, pane: glow(0x8a9a84, 0.22), mat: OAK, bar: 0.05 }); m.at(0.7, 0, 0.05, -1.75, () => m.at(0.5, 0, 0, 0, () => A.doorLeaf(m, OAK, 1.0, 2.35, { glass: FROST }))); }
    if (side === 'e') A.frameOn(m, OAK, 0, 1.95, 2.4, 1.6, 0.08);
    if (side === 'n') A.windowFrame(m, 1.0, 1.6, 1.2, { x: 0.95, pane: glow(0x58707a, 0.5), mat: OAK, blinds: 0.7 });
  } });
  A.schoolLamp(m, 4.2, OH, -6, 0.25);
  // flag in the corner
  m.cyl('brass', 0.02, 2.4, 6.8, 0, -8.2); m.cyl('brass', 0.15, 0.05, 6.8, 0, -8.2); m.at(6.8, 0, -8.2, 0.8, () => A.drape(m, ['fabric', { color: 0x2a3a5a, side: 'double' }], 0.5, 1.3, 0.25, 1.05, 0, { folds: 4 }));
}

function cells(m) {
  const [x0, z0, x1, z1] = J;
  A.shell(m, x0, z0, x1, z1, JH, { wall: CONC, floor: ['concrete', { color: 0x4a4a46, seam: [1.5, 1.5, 0.006] }], ceil: CONC, s: [[0, 3, 3]], each(L, side, gaps) {
    for (const [a, b] of A.runs(L, gaps)) m.span(['painted', { color: 0x3e4a44, seam: false }], a, 0, 0, b, 1.4, 0.01, { bevel: 0 });
    if (side === 'n') for (const x of [-3, 0, 3]) A.windowFrame(m, 0.9, 0.6, 2.2, { x, pane: glow(0x58708a, x ? 0.2 : 0.7), mat: IRON, bars: true, casing: false, cols: 1, rows: 1 });
    if (side === 'w') A.wallDoor(m, -23.6 - (z0 + z1) / 2, { mat: ['painted', { color: 0x4a2a24, seam: false }], frame: IRON, plain: true, w: 1.1, h: 2.3 });
    if (side === 'e') { A.vent(m, 1.5, 2.5, 0.8, 0.5); m.box(OAK, 0.6, 0.5, 0.05, 1.6, 1.6, 0.03); for (let i = 0; i < 6; i++) m.box('brass', 0.02, 0.08, 0.02, 1.4 + (i % 3) * 0.2, 1.7 - (i > 2) * 0.2, 0.07, { bevel: 0 }); }
  } });
  for (const x of [-1.5, 1.5]) m.span(CONC, x - 0.08, 0, z0, x + 0.08, JH, CZ);
  const o = { mat: IRON, r: 0.016, rails: [0.1, 1.1, 2.4] };
  A.bars(m, x0, -1.5, 0, 2.45, CZ, o); A.bars(m, 1.5, x1, 0, 2.45, CZ, o); A.bars(m, -1.5, -0.72, 0, 2.45, CZ, o); A.bars(m, 0.72, 1.5, 0, 2.45, CZ, o);
  m.span(IRON, x0, 2.45, CZ - 0.06, x1, 2.65, CZ + 0.14); A.bars(m, x0, x1, 2.65, JH, CZ, { ...o, gap: 0.26, rails: [] });
  for (const x of [-3, 3]) { m.box(IRON, 0.2, 0.28, 0.1, x + 0.5, 1.1, CZ); for (const s of [0, 1]) m.b(IRON, 0.06, 2.4, 0.05, x - 0.5 + s * 1.1, 0, CZ); }
  A.pendant(m, 0, JH, -23.8, 0.3, { col: 0xd8e8d0 }); A.pendant(m, 3, JH, -27, 0.2, { r: 0.15, k: 3 });
  m.pipe(IRON, [[x0, 2.95, -22.6], [x1, 2.95, -22.6]], 0.05, { flange: 2 }); m.pipe(IRON, [[x0, 2.95, -28.2], [x1, 2.95, -28.2]], 0.04);
}
