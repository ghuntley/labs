// The ruined suburbs on the way to the Conservation Farm.
import { N, S, E, Wd, PI, Q, land, alongPath, billboard, skyline, junk, litter } from './parts.js';
import { pathDist, rectDist, sstep, fbm, smoothPath, mixc } from './build.js';
import { route, inward, poles, pavement, rubble, house, garden, flats, verge } from './roadside.js';
import { rng } from '../util.js';

export default {
  name: 'The Outskirts', look: 'yard', music: 'road', amb: 'wind',
  build(W) {
    const walk = [[0, 300], [0, 220], [15, 160], [10, 100]];
    const drive = [[10, 100], [10, 40], [60, -10], [140, -20], [190, -70], [190, -150], [150, -210], [150, -260]];
    const all = smoothPath([...walk, ...drive.slice(1)], 8);
    const H = land({ paths: [[all, 60]], flats: [[110, -300, 190, -230]], amp: 20 });
    W.terrain(-100, -330, 290, 360, H, { step: 5, s: ['lot', '#5a5850'], mix: (x, z) => sstep(0.4, 0.65, fbm(x * 0.03, z * 0.03)), col: (x, y, z) => mixc('#6a5e52', '#646a4c', sstep(0.4, 0.7, fbm(x * 0.02 + 9, z * 0.02))) });
    W.road([[0, 360], ...all], 11, ['road', '#5a5854'], { wear: 0.75 });
    const R = route(all), r = rng(114);
    W.area(-60, -310, 250, 330);
    const P = (n, pts, t, off = 0, turn = 0) => { const [x, z, a] = alongPath(pts, t, off); return W.spot(n, x, z, a + turn); };
    P('start', walk, 0.02);
    // poster walls beside the walk
    const posters = [['The Farm is hiring!|Join the Conservation Farm Project', 'torn'], ['Notice to Class I–VII benefit recipients|Provision passes to your Charter Company', 'torn2'], ['Mandatory resettlement order|To all residents', 'red']];
    const fronts = [];
    posters.forEach(([t, st], i) => {
      // pasted over the blind gable of a house that has lost its neighbours
      const [x, z, a] = alongPath(walk, 0.3 + i * 0.28, i % 2 ? 8 : -8), f = a + (i % 2 ? -Q : Q);
      fronts.push([x, z]);
      W.block(x, z, 7, 4.2, 0.6, ['brick', '#8a7466'], { ry: f });
      W.local(x, 0, z, f, (m, set) => {
        set(['brick', '#8a7466']).prism([[-3.5, 4.2], [3.5, 4.2], [1.4, 5.9], [-0.6, 6.4]], -0.3, 0.3); m.box(1.6, 4.2, -0.45, 2.8, 7.6, 0.45, 'd');
        set(['brick', '#6e5a50']); m.box(-3.5, 0, -6, -3.1, 2.6, -0.3, 'd', 0.7); m.box(3.1, 0, -4, 3.5, 1.6, -0.3, 'd', 0.7); m.box(-3.5, 0, -6.4, 0.5, 3.4, -6, 'd', 0.7);
        set(['wood', '#2a221c']); m.beam([-3, 4, -0.3], [-1, 0.2, -5], 0.2); m.beam([2.5, 4.4, -0.3], [3, 0.3, -4.5], 0.2); m.beam([-3.3, 2.8, -2], [0, 2.8, -0.4], 0.18);
        set(['concrete', '#6e6a64']).box(-3.6, 3.9, 0.3, 3.6, 4.05, 0.36, 'b');
      });
      for (const u of [-2.2, 0, 2.2]) W.sign(t, x + Math.cos(f) * u + Math.sin(f) * 0.32, 2.1 + (u ? -0.2 : 0.1), z - Math.sin(f) * u + Math.cos(f) * 0.32, 1.6, 2.2, f, st, { back: false });
      W.front('poster' + i, x, z, f, 2.5);
    });
    billboard(W, 'The Farm is hiring!|A place for everyone', -16, 270, 0.5, 'torn');
    billboard(W, 'Conservation Farm Project|Preserving an older way of life', 32, 130, -0.6, 'torn2');
    W.spot('centre', 10, 108, N); W.spot('h7', 10, 128, N); W.spot('h7b', 10, 104, N); W.spot('aside', 16, 106, Wd);
    // the arch of fallen flats
    flats(W, 173, -115, E, { nx: 6, nz: 3, nf: 12, hurt: 0.15, y: 0, col: '#74706a' }); flats(W, 206, -115, Wd, { nx: 6, nz: 3, nf: 6, hurt: 0.5, y: 0, col: '#6c6862' });
    W.local(205, 14.5, -115, 0, (m, set) => {
      m.at(0, 0, 0, 0, 1, -0.42);
      const L = 32, q = rng(119);
      set(['concrete', '#3c3a38']).box(-L, 0.4, -6.6, 0, 8.9, 6.6);
      for (let f = 0; f <= 3; f++) set(['concrete', '#6e6a64']).box(-L - (f % 2) * 1.5, f * 3.1 - 0.2, -7.2, 0.5, f * 3.1 + 0.2, 7.2);
      for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) {
        const u = -L + i * 3.75; set(['concrete', '#827e76']).box(u - 0.35, 0, s * 7 - 0.25, u + 0.35, 9.3, s * 7 + 0.25);
        if (i < 8) for (let f = 0; f < 3; f++) { if (q() < 0.25) continue; set(['concrete', '#7a766e']).box(u + 0.35, f * 3.1 + 0.2, s * 7 - 0.15, u + 3.4, f * 3.1 + 1.1, s * 7 + 0.15); if (q() < 0.4) set(['iron', '#333']).box(u + 1.85, f * 3.1 + 1.1, s * 7 - 0.05, u + 1.95, f * 3.1 + 2.9, s * 7 + 0.05); }
      }
      set(['rust', '#5a4a40']); for (let i = 0; i < 12; i++) { const u = -q.range(4, 26), w = q.range(-6, 6); m.beam([u, 0, w], [u + q.range(-1, 1), -q.range(0.8, 2.5), w + q.range(-1, 1)], 0.05); }
      m.pop();
    });
    rubble(W, 201, -100, 4, { y: 0 }); rubble(W, 180, -130, 4.5, { y: 0 });
    W.emit('steam', 190, 16, -115, 2, { c: [0.5, 0.48, 0.45], a: 0.12, rate: 0.8 });
    W.spot('arch', 190, -115, N);
    // the hatch
    W.yard(122, -292, 178, -238, 0.03, ['yard', '#6e6a64'], { mix: (x, z) => Math.max(1 - sstep(0, 8, Math.min(x - 122, 178 - x, z + 292, -238 - z)), sstep(0.55, 0.7, fbm(x * 0.1, z * 0.1)) * 0.7) * sstep(5, 9, Math.hypot(x - 138, z + 268)) });
    for (const [x, z, s] of [[124, -250, 5], [176, -280, 6], [126, -286, 5], [178, -246, 3.5]]) rubble(W, x, z, s, { y: 0 });
    flats(W, 108, -270, E, { nx: 6, nf: 7, hurt: 0.8, y: 0 }); flats(W, 196, -262, Wd, { nx: 5, nf: 9, hurt: 0.6, y: 0 });
    W.spot('hatch', 138, -268, E); W.spot('drop', 150, -262, Wd); W.spot('adam', 144, -266, E);
    W.ruin(120, -305, 170, -292, 12, { s: ['concrete', '#7a7874'] });
    W.path('drive', [[10, 104], ...drive.slice(1, -1), [153, -262]]);
    // houses along the walk, each behind its own dead garden
    const clear = (x, z, m = 9) => fronts.every(([a, b]) => Math.hypot(a - x, b - z) > m) && Math.hypot(x + 16, z - 270) > 9 && Math.hypot(x - 32, z - 130) > 9;
    const walkEnd = R.near(10, 100);
    pavement(W, R, 5.6, 2.6, { to: walkEnd + 20, gone: 0.25 });
    R.each(13, (x0, z0, a, d, i) => {
      for (const s of [-1, 1]) {
        const off = s * (17 + r.range(0, 2)), [x, z] = R.at(d + (s > 0 ? 5 : 0), off), k = r(), ry = inward(a, off);
        if (!clear(x, z, 11) || k < 0.12 || z < 122) continue;
        const H2 = house(W, x, z, ry, { ruin: r.range(0.25, 0.95), y: 0 });
        garden(W, x + Math.sin(ry) * H2.d / 2, z + Math.cos(ry) * H2.d / 2, ry, H2.w + 2, 17 - H2.d / 2 - 8.6);
        if (k > 0.6) { const [bx, bz] = R.at(d, s * 34); house(W, bx, bz, ry + PI, { ruin: r.range(0.4, 1), y: 0 }); }
      }
      if (i % 2) { const s = i % 4 === 1 ? 1 : -1, [x, z] = R.at(d + 6, s * 6.4); if (clear(x, z, 6)) W.lamppost(x, z, inward(a, s), false); }
      if (i % 3 === 1) { const s = i % 2 ? 1 : -1, [x, z] = R.at(d, s * 4.2); if (clear(x, z, 8) && d > 30 && d < walkEnd - 40) W.prop('wreck', x, z, a + r.range(-0.3, 0.3)); }
    }, 8, walkEnd - 14);
    poles(W, R, -9.2, { to: walkEnd, gap: 30, lean: 0.1, cut: 0.4, ok: (x, z) => clear(x, z, 7) });
    // tower blocks behind the houses and along the drive
    const placed = [[160, -135, 220, -95], [95, -310, 210, -235]];
    const free = (x, z, m) => pathDist(all, x, z) > m && !placed.some(q => x > q[0] - 12 && x < q[2] + 12 && z > q[1] - 12 && z < q[3] + 12);
    R.each(34, (x0, z0, a, d, i) => {
      for (const s of [-1, 1]) {
        const near = d > walkEnd, k = r(), off = s * (near ? r.range(24, 30) : r.range(58, 66)), [x, z] = R.at(d + r.range(-6, 6), off), ry = inward(a, off);
        if (!free(x, z, near ? 21 : 50) || Math.abs(z - 108) < 16) continue;
        placed.push([x - 8, z - 8, x + 8, z + 8]);
        if (near && k < 0.35) { for (const u of [-7, 7]) { const [hx, hz] = R.at(d + u, s * 20); house(W, hx, hz, ry, { ruin: r.range(0.5, 1), y: 0 }); } }
        else flats(W, x, z, ry, { nf: r.int(5, 12), hurt: r.range(0.2, 0.9), y: 0 });
      }
      if (d > walkEnd) for (let j = 0; j < 2; j++) {
        const s = r() < 0.5 ? -1 : 1, [x, z] = R.at(d + r.range(0, 30), s * r.range(10, 13)), k = r(), ry = r() * 6;
        if (pathDist(all, x, z) < 9.5 || Math.abs(z - 108) < 8 || Math.hypot(x - 190, z + 115) < 16 || z < -235) continue;
        if (k < 0.35) W.prop('wreck', x, z, ry, { lod: true }); else if (k < 0.7) rubble(W, x, z, r.range(1.8, 3.2), { y: 0, brick: k < 0.5 }); else if (k < 0.85) W.lamppost(x, z, ry, false); else junk(W, x, z, 0.7, 'junk0');
      }
    }, 10, R.len - 20);
    const fr = rng(77); for (let i = 0; i < 40; i++) { const [x, z] = R.at(fr() * R.len, (i % 2 ? 1 : -1) * fr.range(80, 150)), w = fr.range(14, 24); if (pathDist(all, x, z) > 60) W.building(x - w / 2, z - w / 2, x + w / 2, z + w / 2, fr.range(15, 50), { fac: i % 3 ? 'ruinA' : 'ruinB', tint: [130, 128, 125], far: true, solid: false, y: 0 }); }
    // the empty crossroads where the farm ought to be
    W.road([[-60, 112], [10, 108], [80, 104]], 9, ['road', '#5a5854'], { wear: 0.9, lift: 0.05 });
    for (const [x, z] of [[-2, 96], [24, 96], [-1, 121]]) rubble(W, x, z, 2.2, { y: 0, brick: true });
    W.prop('busstop', 22, 116, Wd - 0.3);
    if (W.geo) for (let i = 0; i < 14; i++) W.prop('papers', 10 + r.range(-9, 9), 108 + r.range(-9, 9), i, { y: 0.1, solid: false, layer: 2, lod: true, tint: '#c8c0a8' });
    skyline(W, 100, 0, 420, 40, { max: 90, tint: [125, 125, 125] });
    verge(W, R, 6, { to: walkEnd + 30, density: 9, depth: 16, k: ['grass1', 'grass1', 'grass0', 'twigs'], tint: [160, 155, 135], bush: 0.08, stones: 0.15, ok: (x, z) => clear(x, z, 4) });
    litter(W, 500, -30, -300, 230, 320, (x, z) => { const d = pathDist(all, x, z); return d > 6 && d < 22; }, { stone: '#6a665e', s: 1.3 });
    verge(W, R, 6, { from: walkEnd + 30, to: R.len - 30, density: 3, k: ['grass1', 'twigs'], tint: [160, 155, 135], bush: 0.05 });
    for (let i = 0; i < 6; i++) W.extra('rat', 4 + (i % 3) * 4 - 6, 280 - i * 30, { wander: 6 });
    W.job(-6, 280, 'Clear rubble from the pavement'); W.job(20, 150, 'Right a fallen barrier'); W.job(160, -250, 'Sweep the annex');
  },
};
