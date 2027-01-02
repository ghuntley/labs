// The dead capital: the channel, the avenue of adverts, the civic offices and God's courtroom.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, land, along, rows, on, scrapfield, junk, billboard, skyline, workstation, campfire, lancet, curtain, flowerbed, festoon, litter } from './parts.js';
import { pathDist, sstep, fbm, mixc, Nat, smoothPath, lerp } from './build.js';
import { route, inward, pavement, rubble, flats, verge, cable } from './roadside.js';
import { rng } from '../util.js';

const ADS = ['Eternity|The scent of forever', 'Old Barrel|Aged twelve years', 'Vogue-9|Wear tomorrow', 'Volta GT|Drive into the future', 'Lifeline Assurance|Peace of mind', 'Escape to the Maldives|Book now', 'QuickCash|Loans in 60 seconds', 'Mega Lotto|It could be you', 'BetKing|Accumulator boost', 'Smile+|Happiness in a bottle', 'SecureHome|Sleep soundly', 'Fizz Cola|Taste the dream'];

export default {
  name: 'The Capital', look: 'neon', music: 'city', amb: 'city',
  build(W) {
    const chan = [[0, 330], [8, 290], [-6, 250], [0, 215]], ave = [[0, 215], [0, 40]];
    const H = land({ paths: [[chan, 6]], flats: [[-120, -160, 120, 215]], amp: 8, fall: 20, base: (x, z) => -1.2 * (1 - sstep(3, 7, pathDist(chan, x, z))) * sstep(212, 225, z) });
    W.terrain(-160, -200, 160, 380, H, { step: 4, s: ['ash', '#5e5a56'], mix: (x, z) => sstep(0.45, 0.7, fbm(x * 0.05, z * 0.05)) });
    W.area(-60, -60, 60, 340);
    // the channel under a canopy of scrap
    W.water(-14, 222, 16, 335, -0.95, '#2e2c22', 'sludge');
    scrapfield(W, [chan], [], [-50, 222, 50, 350], { n: 120, w: 5, depth: 25 });
    const r = rng(326), CH = route(smoothPath(chan, 4));
    // walls of detritus slumped together overhead
    CH.each(5, (x, z, a, d, i) => {
      const [lx, lz] = CH.at(d, -8), [qx, qz] = CH.at(d + 2, 8), h = r.range(5, 7.5), k = r();
      W.beam([lx, -0.5, lz], [lerp(lx, qx, 0.65), h, lerp(lz, qz, 0.65)], r.range(0.3, 0.6), ['rust', '#5a4a40']);
      W.beam([qx, -0.5, qz], [lerp(qx, lx, 0.6), h + 0.4, lerp(qz, lz, 0.6)], r.range(0.3, 0.5), ['rust', '#4a4a48']);
      if (k < 0.75) W.block(x + r.range(-1.5, 1.5), z, r.range(5, 9), 0.15, r.range(3, 5), [k < 0.4 ? 'corrust' : 'plate', r.pick(['#5e524a', '#4e4c4a', '#5a5048'])], { y: h - 0.2, ry: a + r.range(-0.5, 0.5), rz: r.range(-0.2, 0.2), rx: r.range(-0.15, 0.15), solid: false });
      if (i % 2 && W.det) cable(W, [lx, 3, lz], [qx, 3.5, qz], 1, 0.04);
      for (const s of [-1, 1]) if (r() < 0.6 && W.geo) { const [px, pz] = CH.at(d, s * 7.5); Nat.heap(W.m(px, pz), px, -0.6, pz, 3.5, 3.2, 500 + i * 2 + (s > 0 ? 1 : 0), W.det, true); }
      if (r() < 0.5) { const [px, pz] = CH.at(d, (k < 0.5 ? -1 : 1) * 3.2); W.rock(px, pz, r.range(0.3, 0.55), { s: ['rock', '#4a4640'] }); }
    }, 6, CH.len - 14);
    W.spot('start', 0, 326, N); W.spot('rest', 6, 280, Wd); W.spot('mouth', 0, 212, N);
    W.extra('kevin', 9, 281, { yaw: Wd, st: { down: 1 }, solid: false, name: 'Rusted Fixit Kevin' });
    for (let i = 0; i < 5; i++) W.extra('rat', (i % 2) * 4 - 2, 320 - i * 20, { wander: 5 });

    // avenue of adverts
    W.yard(-64, -60, 64, 216, 0.02, ['yard', '#5a5854'], { step: 3, mix: (x, z) => Math.max(sstep(0.5, 0.7, fbm(x * 0.06, z * 0.06)) * 0.8, sstep(14, 24, Math.abs(x)) * 0.6 * sstep(50, 60, z), sstep(205, 216, z)) });
    W.road([[0, 218], [0, 50]], 16, ['road', '#48484a'], { y: 0.02, wear: 0.8 });
    const AV = route([[0, 215], [0, 50]]);
    pavement(W, AV, 8.2, 3.5, { gone: 0.3, col: '#5e5c58' });
    // towers riddled with empty windows
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const z = 200 - i * 27 - (s > 0 ? 8 : 0); if (Math.abs(z - 133) < 14) continue;
      flats(W, s * (30 + (i % 2) * 4), z, -s * Q, { nx: 6, nz: 3, nf: 9 + ((i * 5 + (s > 0 ? 3 : 0)) % 9), hurt: 0.3 + ((i * 7) % 5) * 0.12, y: 0, lit: 0.04, lc: '#ffc890' });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = s * r.range(62, 90), z = 230 - i * 36, w = r.range(16, 26); W.building(x - w / 2, z - w / 2, x + w / 2, z + w / 2, r.range(30, 80), { fac: i % 2 ? 'ruinA' : 'ruinB', tint: [140, 138, 136], far: true, solid: false, y: 0 }); }
    skyline(W, 0, 60, 260, 36, { max: 120, fac: ['ruinA', 'ruinB', 'facC', 'facD'] });
    const cols = ['#ff4fa0', '#40e0ff', '#ffc040', '#80ff90'];
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, z = 200 - Math.floor(i / 2) * 24 - (s > 0 ? 10 : 0), x = s * 13, ry = -s * 1.1;
      billboard(W, ADS[i], x, z, ry, 'ad' + (i % 4), { screen: true, em: 1.3, y: 0 });
      W.light(x - s * 4, 5, z + 2, cols[i % 4], 1.6, 18, { bake: false });
      const ny = 11 + (i % 3) * 3;
      W.sign(['BUY', 'NOW', 'SALE', 'NEW', 'WIN', 'LIVE'][i % 6], s * 10, ny, z - 8, 5, 2.2, -s * 0.6, ['neon', 'neon2', 'neon3'][i % 3], { both: true });
      W.cyl(s * 10 - Math.sin(-s * 0.6) * 0.2, z - 8 - Math.cos(-s * 0.6) * 0.2, 0.14, ny - 1, ['iron', '#2a2c30']);
    }
    for (let i = 0; i < 10; i++) W.prop(i % 3 ? 'wreck' : 'barrier', (i % 2 ? 1 : -1) * (7 + (i % 3)), 195 - i * 14, i * 1.3);
    for (let i = 0; i < 6; i++) W.lamppost(i % 2 ? 9.5 : -9.5, 190 - i * 25, i % 2 ? Wd : E, i % 3 === 0);
    // an overpass fallen across the road
    const OC = ['concrete', '#6a6864'];
    const deck = (x, y, len, tilt) => W.local(x, y, 133, 0, (m, set) => {
      m.at(0, 0, 0, 0, 1, tilt);
      set(OC).box(-len / 2, 0, -5, len / 2, 1.2, 5);
      for (const q of [-3.5, -1.2, 1.2, 3.5]) set(['concrete', '#5c5a56']).box(-len / 2, -1, q - 0.3, len / 2, 0, q + 0.3);
      set(['asphalt', '#3e3e40']).top(-len / 2, -4.6, len / 2, 4.6, 1.22);
      for (const q of [-4.8, 4.8]) { set(OC).box(-len / 2, 1.2, q - 0.2, len / 2, 2.1, q + 0.2); set(['iron', '#444']).box(-len / 2, 2.5, q - 0.05, len / 2, 2.6, q + 0.05); for (let u = -len / 2; u <= len / 2; u += 3) m.box(u - 0.05, 2.1, q - 0.05, u + 0.05, 2.5, q + 0.05); }
      set(['rust', '#5a4a40']); for (let i = 0; i < 14; i++) { const q = -4.5 + i * 0.7; m.beam([len / 2, 0.6, q], [len / 2 + 0.8 + (i % 4) * 0.4, 0.6 - (i % 3) * 0.5, q + 0.2], 0.05); }
      m.pop();
    });
    deck(-24, 10, 72, 0); deck(23.6, 4.9, 26, -0.4);
    for (const x of [-44, -20, 9]) { W.block(x, 133, 2.2, 9, 3, OC, { y: 0 }); W.block(x, 133, 2.6, 1.2, 9, OC, { y: 8, solid: false }); }
    W.solid(26, 128, 37, 138, 4); rubble(W, 37, 133, 5, { y: 0 }); rubble(W, 14, 140, 2.5, { y: 0 }); rubble(W, -13, 126, 2.2, { y: 0 });
    on(W, 'wreck', -6, 11.2, 132, 1.4);
    for (const [x, z, s] of [[-19, 185, 3.5], [20, 160, 4], [-20, 105, 4], [19, 80, 3], [-18, 70, 3]]) rubble(W, x, z, s, { y: 0 });
    verge(W, AV, 6, { density: 6, depth: 16, k: ['grass1', 'grass0', 'twigs'], s: 0.8, tint: [170, 160, 120], bush: 0.05, stones: 0.15 });
    litter(W, 150, -20, 55, 20, 212, x => Math.abs(x) > 2, { stone: '#5e5a56', y: 0.08 });
    W.spot('ave1', 0, 170, N); W.spot('ave2', 0, 110, N); W.spot('ave3', 0, 62, N);
    W.extra('steve', -10, 150, { yaw: Wd, st: { act: 0.8 } }); W.extra('kevin', 10, 100, { yaw: E, st: { act: 0.8 } });

    // civic square
    W.yard(-40, -30, 40, 50, 0.05, ['plaza', '#6a665e'], { mix: (x, z) => Math.max(sstep(0.55, 0.75, fbm(x * 0.08, z * 0.08)) * 0.75, sstep(30, 40, Math.abs(x)) * 0.6, sstep(44, 50, z) * 0.5), col: (x, z) => mixc('#5e5a54', '#726c62', sstep(0.3, 0.7, fbm(x * 0.1 + 3, z * 0.1))) });
    // bands of darker stone laid out around the statue
    if (W.geo) {
      const m = W.set(W.m(0, 12, 1), ['paving', '#4a4846']);
      for (const R0 of [6, 13, 22]) for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2, b = (i + 1) / 64 * PI * 2, P = (t, q) => [Math.cos(t) * q, 0.06, 12 - Math.sin(t) * q]; if (P(a, R0)[2] > -10 && P(b, R0)[2] > -10) m.quad(P(a, R0), P(a, R0 + 0.8), P(b, R0 + 0.8), P(b, R0), [0, 1, 0]); }
      for (let i = 0; i < 16; i++) { m.at(0, 0.062, 12, i / 16 * PI * 2); if (Math.cos(i / 16 * PI * 2) > -0.8) m.top(-0.25, 6.8, 0.25, 22, 0); m.pop(); }
      for (const s of [-1, 1]) m.top(s * 36 - 0.5, -24, s * 36 + 0.5, 50, 0.06);
      m.top(-40, 47, 40, 48, 0.06);
    }
    W.cyl(0, 12, 3.2, 0.3, ['stone', '#7e7a72'], { seg: 24, solid: false }); W.cyl(0, 12, 2.4, 0.6, ['stone', '#8a867c'], { seg: 24 });
    // ministries flank the square, their fronts hung with adverts
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = -14 + i * 26, x0 = s > 0 ? 42 : -62, x1 = s > 0 ? 62 : -42;
        W.building(x0, z - 12, x1, z + 12, 18 + i * 4, { s: ['ashlar', i % 2 ? '#847e74' : '#8e887e'], trim: ['trim', '#a09a8c'], y: 0, fh: 5, bay: 4, ww: 1.8, wh: 3, sill: 1.4, broken: 0.75, bands: true, sides: s > 0 ? 'wsn' : 'esn' });
        for (let k = 0; k < 6; k++) W.column(s * 40.5, z - 10 + k * 4, 6, 0.4, ['trim', '#a09a8c'], { y: 0 });
        W.box(s * 39.8, 6, z - 11.5, s * 42, 7, z + 11.5, ['trim', '#a09a8c']);
        const n = (i * 2 + (s > 0 ? 1 : 0) + 5) % 12;
        if (i !== 1) { W.sign(ADS[n], s * 41.6, 12, z, 11, 5.5, -s * Q, 'ad' + (n % 4), { screen: true, em: 0.9 }); W.light(s * 34, 8, z, cols[n % 4], 1.2, 22, { bake: false }); }
        else for (let k = 0; k < 5; k++) W.ivy(s * 41.8, 20, z - 9 + k * 4.5, -s * Q, 6 + (k % 3) * 3);
      }
      flats(W, s * 27, 62, N, { nx: 6, nz: 3, nf: 8 + (s > 0 ? 3 : 0), hurt: 0.45, y: 0 });
      for (let k = 0; k < 4; k++) W.lamppost(s * 36, -6 + k * 16, 0, k % 2 === 0, 'gaslamp');
    }
    W.group('decay', () => {
      for (const [x, z, q] of [[-33, -18, 4], [34, 44, 4], [-34, 46, 3], [35, -20, 3], [26, 46, 2]]) rubble(W, x, z, q, { y: 0 });
      if (W.geo && W.det) for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = r.pick([6.4, 13.4, 22.4, 30, 36]) + r.range(-0.5, 0.5), x = Math.cos(a) * d, z = 12 + Math.sin(a) * d; if (z > -9 && z < 49) for (let j = 0; j < 3; j++) Nat.tuft(W.m(x, z), r, x + r.range(-0.8, 0.8), 0.05, z + r.range(-0.8, 0.8), j ? 'grass1' : 'grass0', 0.7, [160, 155, 125]); }
      litter(W, 60, -38, -8, 38, 48, (x, z) => Math.hypot(x, z - 12) > 8, { stone: '#625e58', y: 0.05 });
      W.prop('wreck', 30, 40, 0.7); W.prop('wreck', -31, 8, 2.2); W.prop('barricade', 27, -4, 0.4); W.prop('barricade', -28, -6, -0.3);
      // a toppled column
      for (let i = 0; i < 4; i++) { const x = 22 + i * 2.3, z = -1 + i * 0.5; W.local(x, 0.85, z, -0.2 + i * 0.1, (m, set) => { m.at(0, 0, 0, 0, 1, Q); set(['trim', '#a09a8c']).cyl(0, -1, 0, 0.85, 0.85, 2, 14, 2); m.pop(); }); W.post(x, z, 1, 1.7).cam = false; }
    }, true);
    W.prop('justice', 0, 12, 0, { s: 1.8, y: 0.6, solid: false }); W.spot('justice', 0, 16, N);
    W.spot('square', 0, 36, N); W.spot('tank', 14, 30, -2.6); W.spot('squad', 8, 28, -2); W.spot('escort', 0, -6, N); W.spot('safe', -18, 34, 2.8);
    const st = ['ashlar', '#9a948a'], tr = ['trim', '#b0aa9c'];
    W.building(-36, -80, 36, -24, 20, { s: st, trim: tr, y: 0, fh: 6.5, bay: 5, ww: 2, wh: 4, sill: 1.5, broken: 0.7, bands: true, skipMid: 12 });
    W.box(-16, -1, -24, 16, 1.2, -14, tr); W.G.floor(-16, -24, 16, -14, 1.2);
    W.stairs(-14, -14, 14, -10, 1.2, 0, 'z', tr);
    for (let i = 0; i < 6; i++) W.column(-12.5 + i * 5, -15.5, 14, 0.9, tr, { y: 1.2 });
    W.box(-16, 15.2, -25, 16, 18.5, -13.5, tr);
    W.local(0, 18.5, -13.5, 0, (m, set) => set(tr).prism([[-17, 0], [17, 0], [0, 6]], -12, 0));
    W.sign('CIVIC OFFICES', 0, 16.8, -13.45, 22, 2.4, 0, 'carved');
    W.door('civic', 0, -24, 0, { w: 6, h: 8, y: 1.2, s: ['wood', '#3a2a20'], frame: tr }); W.spots.civic.y = 1.2;
    for (let i = 0; i < 10; i++) W.ivy(-34 + i * 7.5, 20, -23.8, 0, 5 + (i % 3) * 3);
    // transmitters
    const tx = [[-26, -40], [0, -60], [26, -40]];
    tx.forEach(([x, z], i) => { W.group('tx' + i, () => { W.prop(i === 1 ? 'mast' : 'dish', x, z, 0, { y: 20.4, s: i === 1 ? 2.5 : 2, solid: false }); W.emit('beacon', x, i === 1 ? 49 : 30, z, 1.5, { far: 600 }); }, true); W.group('txd' + i, () => { W.prop('junk0', x, z, i, { y: 20.4, s: 1.5, solid: false }); W.emit('smoke', x, 22, z, 3, { far: 600 }); }); W.spot('tx' + i, x, z, 0, 24); });
    for (const s of [-1, 1]) W.prop('mast', s * 45, -20, 0, { s: 1.6 });
    W.spot('t1', -22, 8, -2.6); W.spot('t2', 20, 14, 2.8);
    // rebuilding, for the epilogue
    W.group('rebuild', () => {
      for (const [x, z, r] of [[-30, 0, Q], [30, 5, Wd], [-28, 20, Q], [32, -10, Wd]]) { W.prop('scaffold', x, z, r, { s: 1.5 }); W.prop('crates', x * 0.85, z + 4, r); }
      for (const z of [0, 24]) { W.prop('bunting', -8, z, 0, { y: 6, sx: 2, solid: false }); W.prop('bunting', 8, z, 0, { y: 6, sx: 2, solid: false }); for (const x of [-16, 0.01, 16]) if (x !== 0.01) W.cyl(x, z, 0.08, 6.2, ['wood', '#6a5040']); }
      for (const s of [-1, 1]) { flowerbed(W, s * 20 - 2.5, -7, s * 20 + 2.5, -5.6); W.prop('flagpole', s * 20, -10, 0, { dye: '#3a7a6a' }); flowerbed(W, s * 6 - 0.7, 18, s * 6 + 0.7, 23); }
      W.sign('New World Government|Better than nothing', 0, 12, -13.4, 14, 3.4, 0, 'banner2');
      W.prop('podium', 6, 4, 0.3);
      // somewhere to sit of an evening, in the first garden the square has had in years
      W.prop('parkbench', -10, 32, N); on(W, 'clothes', -10.6, 0.47, 32, 0.2, { tint: '#a8a498' });
      W.prop('cafetable', -8.5, 31.9, 0);
      flowerbed(W, -15, 33.2, -5, 35); flowerbed(W, -16.6, 27, -15.2, 35);
      W.tree(-14, 34.1, 6.5, { wide: 0.4 }); W.tree(-6, 34.1, 5.5, { wide: 0.4 }); W.tree(-15.9, 28, 6, { wide: 0.4 });
      flowerbed(W, 10, 43.2, 14, 44.6); W.prop('parkbench', 12, 42, N); W.tree(13.4, 43.9, 5.5, { wide: 0.4 });
      for (const [x, z] of [[-14.6, 32.8], [-5.4, 32.8], [-14.6, 26.5], [-5.4, 26.5]]) W.cyl(x, z, 0.06, 3.6, ['wood', '#5a4434']);
      festoon(W, [-14.6, 3.5, 32.8], [-5.4, 3.5, 32.8]); festoon(W, [-14.6, 3.5, 26.5], [-5.4, 3.5, 26.5]); festoon(W, [-14.6, 3.5, 26.5], [-14.6, 3.5, 32.8], 0.4); festoon(W, [-5.4, 3.5, 26.5], [-5.4, 3.5, 32.8], 0.4);
      W.light(-10, 2.8, 30, '#ffc080', 1.3, 12, { bake: false });
      W.prop('gaslamp', -3.5, 36); W.light(-3.5, 3, 36, '#ffc888', 1.2, 14, { bake: false });
      // the serving table
      W.prop('cafetable', -3, 24, 0); on(W, 'airtray', -3, 0.75, 24, 0.4, { s: 1.2 });
    });
    W.spot('site1', -24, 2, Wd); W.spot('site2', 24, 7, E); W.spot('site3', -22, 22, Wd); W.spot('bench', -9.8, 31.92, N); W.spot('teatable', -3, 25.1, N);
    W.group('served', () => on(W, 'aircup', -8.7, 0.75, 31.85, 0, { s: 1.3 }));

    // ---------------- interior
    const X = 1000;
    W.zone(X - 80, -120, X + 80, 80, { look: 'court', soft: true, amb: 'hall' });
    const Cv = o => ({ ...STY.library, dado: ['panels', '#5a4a3a'], dadoH: 2, wall: ['peel', '#8a8478'], floor: ['marble', '#7a766e'], ceil: ['ceil', '#8a867e'], ...o });
    const lob = W.room('lobby', X - 12, 0, X + 12, 40, Cv({ label: 'Colonnade', h: 11, doors: { n: [[X, 4, 5]] }, drop: 4, ls: 1.6, lk: 1.2 }));
    W.door('lout', X, 40, N, { w: 5, h: 6, s: ['wood', '#3a2a20'] });
    W.portal('civic', 'lout', 'Enter the civic offices', 'Leave the civic offices', { gate: 'shut' }); W.group('shut', () => {});
    lob.in(() => {
      for (const s of [-1, 1]) for (let z = 6; z < 38; z += 7) { W.column(X + s * 6, z, 11, 0.6, ['marble', '#a8a294']); workstation(W, X + s * 9.5, z + 3, -s * Q, { glow: 0, turn: z }); W.prop('papers', X + s * 8, z + 1, z); }
      for (let i = 0; i < 6; i++) W.ivy(X - 10 + i * 4, 11, 0.1 + (i % 2) * 39.8, i % 2 ? N : 0, 5);
      for (let i = 0; i < 16; i++) W.box(X + (i % 2) * 0.4 - 0.3 + Math.sin(i) * 0.5, 0, 34 - i * 2, X + (i % 2) * 0.4 - 0.15 + Math.sin(i) * 0.5, 0.01, 34.3 - i * 2, ['matte', '#3a3630']);
    });
    W.spot('lobby', X, 30, N); W.spot('prints', X, 20, N); W.spot('wdoor', X, 2, N);

    const wr = W.room('waiting', X - 11, -16, X + 11, -0.6, { ...STY.office, label: 'Waiting room', h: 5, doors: { s: [[X, 4, 5]], n: [[X, 3, 3.6]] } });
    W.gate('gdoor', X - 1.6, -16.7, X + 1.6, -15.9, 3.6, ['wood', '#4a3020'], true);
    const kinds = ['labour', 'courier', 'cleaner', 'footman', 'maid', 'orderly', 'diag', 'labour', 'endo2', 'chef', 'courier', 'footman', 'cleaner', 'maid', 'trooper', 'labour'];
    const seats = [];
    for (let i = 0; i < 9; i++) { seats.push([X - 10.3, -14 + i * 1.4, E]); seats.push([X + 10.3, -14 + i * 1.4, Wd]); }
    for (let i = 0; i < 4; i++) { seats.push([X - 8 + i * 1.4, -15.3, S]); seats.push([X + 4 + i * 1.4, -15.3, S]); }
    seats.forEach(([x, z, r], i) => { W.prop('pchair', x, z, r, { solid: false }); if (i < 16) W.extra(kinds[i], x + Math.sin(r) * 0.3, z + Math.cos(r) * 0.3, { yaw: r, pose: 'sitc', solid: false, only: ['c28', 'c29'] }); });
    ['steve', 'pars', 'rary', 'esc1', 'esc2', 'adm', 'seat'].forEach((n, i) => { const [x, z, r] = seats[16 + i + (i > 3 ? 1 : 0)]; W.spot(n, x + Math.sin(r) * 0.4, z + Math.cos(r) * 0.4, r); });
    W.group('disp', () => { W.prop('dispenser', X + 3.5, -3, Wd); }, true); W.spot('disp', X + 2.4, -3, E);
    W.group('chits', () => { for (let i = 0; i < 12; i++) W.prop('papers', X - 8 + (i * 5.3) % 16, -14 + (i * 3.7) % 12, i, { s: 0.7 }); W.prop('dispenser', X + 3, -3.5, 0, { rz: 1.5, y: 0.15, solid: false }); });
    wr.sign('Please take a number|and wait to be called', 'n', X + 6, 3.2, 4, 1.4, 'civic'); wr.sign('Now serving|—', 'n', X - 6, 3.2, 3, 1.4, 'amber');
    wr.sign('All grievances will be heard|In due course', 'w', -8, 3.3, 4, 1.3, 'poster2'); wr.sign('Justice is patient|So are you', 'e', -8, 3.3, 4, 1.3, 'poster3'); wr.sign('9:00', 's', X - 6, 3.4, 0.9, 0.9, 'clock');
    wr.put('cooler', 's', X + 6); wr.put('plant', 's', X - 8); wr.put('cabinet', 's', X - 5); wr.put('cabinet', 's', X - 4.4);
    wr.in(() => { W.prop('roundtable', X - 5, -9, 0, { s: 0.8 }); on(W, 'paperstack', X - 5, 0.61, -9); for (let i = 0; i < 5; i++) W.prop('papers', X - 7 + i * 3.3, -5 - (i * 7) % 8, i * 2, { s: 0.6 }); });
    W.spot('waiting', X, -7, N); W.spot('gdoor', X, -14.5, N);

    const ct = W.room('court', X - 14, -50, X + 14, -16.6, Cv({ label: 'The courtroom', h: 14, floor: ['parquet', '#5a4030'], wall: ['ashlar', '#8a8478'], dado: ['panelw', '#4a3020'], dadoH: 3, doors: { s: [[X, 3, 3.6]] }, drop: 5, ls: 2, lk: 1.3, gapL: 12, bare: 'ew' }));
    ct.rug(X, -28.5, 3, 23.5);
    ct.in(() => {
      W.prop('judgebench', X, -42.3, 0, { s: 1.2 });
      // God's superstructure fills the wall behind the bench
      W.box(X - 3.6, 0, -50, X + 3.6, 9.2, -49.6, ['racks', NEUTRAL]);
      W.prop('reredos', X, -49.6, 0, { solid: false }); W.solid(X - 6, -50, X + 6, -49);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) W.prop('server', X + s * (7 + i * 0.75), -49.4, 0);
        for (let i = 0; i < 4; i++) W.prop('pew', X + s * 6.2, -20.2 - i * 2.1, N);
        W.prop('bar', X + s * 4.6, -28.6, N); W.prop('bar', X + s * 8.7, -28.6, N);
        W.prop('counsel', X + s * 8.6, -31.6, N + s * 0.12);
        for (const z of [-21, -29, -37, -45]) W.column(X + s * 11.5, z, 14, 0.7, ['marble', '#a8a294']);
        [-25, -33, -41].forEach((z, i) => lancet(W, X + s * 14, 4.2, z, -s * Q, 7.5, i % 2 ? 'glassw2' : 'glassw', s > 0 ? { col: '#a8c0ff', a: 0.04, em: 0.45, tint: [150, 150, 155] } : { em: 0.6, tint: [165, 155, 145] }));
        for (const z of [-21, -29, -37, -45]) { W.box(X + s * 14, 0, z - 0.5, X + s * 13.6, 14, z + 0.5, ['trim', '#a8a090']); W.box(X + s * 14, 12.4, z - 0.7, X + s * 13.4, 13.2, z + 0.7, ['trim', '#a8a090']); }
        W.box(X + s * 14, 3, -50, X + s * 13.85, 3.2, -16.6, ['wood', '#3a2416']); W.box(X + s * 14, 13.2, -50, X + s * 13.5, 14, -16.6, ['trim', '#a8a090']);
        // cables creeping out across the floor from the machinery
        for (let i = 0; i < 3; i++) W.tube([[X + s * (7.2 + i * 0.6), 0.05, -49], [X + s * (7 + i), 0.05, -47.5], [X + s * (9 + i * 0.8), 0.05, -46 - i], [X + s * 13.8, 0.05, -44 + i * 3]], 0.05, ['rubber', ['#1a1a1a', '#3a2a20', '#22282e'][i]]);
        W.prop('standard', X + s * 6.4, -45.5, -s * 0.35, { solid: false });
      }
      W.prop('dock', X + 9.3, -38.5, -1.1);
      W.door(null, X - 13.9, -41, E, { w: 2, h: 3, s: ['wood', '#3a2416'], frame: ['trim', '#a8a090'] });
      for (const [x, z] of [[-3.5, -27], [4, -37.5], [-8, -24.8], [2.5, -24]]) W.prop('papers', X + x, z, x, { tint: '#a8a090' });
      W.group('usher', () => W.prop('remains', X - 3.1, -35, 0.3, { solid: false }), true);
      W.group('exA', () => { W.prop('exhibit', X - 5.6, -37.6, 0.6, { s: 1.15 }); W.sign('Exhibit A', X - 5.0, 0.35, -36.9, 0.7, 0.25, 0.6, 'paper'); W.light(X - 5.6, 4, -37, '#fff0d0', 1.2, 7, { bake: false }); });
      W.group('slider', () => { W.prop('slider', X + 3.5, -38, -0.4, { s: 1.15 }); W.light(X + 3.3, 3, -37, '#ffe0b0', 0.8, 6, { bake: false }); });
      W.group('curtain', () => { curtain(W, X, -40, 16, 9); W.solid(X - 8, -40.3, X + 8, -39.7); W.prop('bunting', X, -39.4, 0, { y: 8.6, sx: 2, solid: false }); });
    });
    W.shaft(X, 13, -40.5, 0, -12, 0, 3, '#ffe8c0', 0.07); W.light(X, 6, -39, '#ffe0b0', 1.6, 14); W.light(X, 5, -47, '#ffb860', 1.2, 10, { glow: 3, ga: 0.2 });
    W.sign('Justice', X, 9.4, -49.08, 5, 0.6, 0, 'gilt');
    W.spot('god', X, -43.4, S, 1.3); W.spot('court', X, -33, N); W.spot('bench0', X, -39.6, N); W.spot('exA', X - 4.5, -36.3, -2.4); W.spot('slider', X + 3, -36.5, 2.8); W.spot('usher', X - 2, -35, Wd); W.spot('corner', X - 10.5, -42.5, 0.9); W.spot('cin', X, -19, N); W.spot('petition', X, -37.5, S);

    W.job(5, 150, 'Clear weeds from the road'); W.job(-20, 20, 'Sweep the square'); W.job(X - 4, 12, 'File the scattered papers'); W.job(X - 4, -10, 'Straighten the chairs');
  },
};
