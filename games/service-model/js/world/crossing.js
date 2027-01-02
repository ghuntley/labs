// Forty-two days of road between the Farm and the Library.
import { N, Wd, PI, Q, STY, land, forest, on, alongPath, libraryFront, campfire, junk, skyline, studyDesk, litter } from './parts.js';
import { pathDist, sstep, fbm, lerp, mixc, smoothPath, Nat } from './build.js';
import { route, inward, poles, guardrail, pavement, rubble, house, garden, flats, signal, verge, stonewall } from './roadside.js';
import { rng } from '../util.js';

export default {
  name: 'The Long Road', look: 'overcast', music: 'road', amb: 'wind',
  build(W) {
    // Washburn's emptied office
    const X = 1500;
    W.zone(X - 50, -50, X + 50, 50, { look: 'manor', soft: true, amb: 'house' });
    const off = W.room('study', X - 8, -7, X + 8, 7, { ...STY.manor, label: 'The empty office', wall: ['damask', '#5a4a3a'] });
    off.rug(X, 0, 8, 7);
    off.in(() => { studyDesk(W, X, -3); W.prop('wingchair', X - 5.5, 1, 1.3); W.prop('floorlamp', X - 7, -1); W.prop('tallplant', X + 7.2, 5.8); for (const s of [-1, 1]) { const y = W.prop('plinth', X + s * 6.5, -5.5); on(W, 'bust', X + s * 6.5, y, -5.5); } });
    off.put('bookcase', 'n', X + 4.5); off.put('trophy', 'n', X - 4.3); off.put('bookcase', 'e', 3.5); off.put('sideboard', 'w', 3.5);
    off.sign('Knowledge is a lamp against the darkness|19 KB', 'n', X, 2.8, 3.4, 1.8, 'amber'); off.pic('art0', 'w', -2.5, 2.3, 1.5); off.pic('art5', 'e', -2, 2.3, 1.5);
    W.door('leave', X, 7, N, { w: 2.4, h: 3 }); W.spot('study', X, 1, N); W.spot('desk', X + 1.2, -0.6, -0.6);

    // the road runs north
    const road = [[0, 700], [0, 600], [40, 480], [20, 360], [-40, 250], [-30, 120], [30, 0], [40, -120], [0, -240], [-30, -360], [0, -480], [0, -600]];
    const P = smoothPath(road, 10), R = route(P), r = rng(196);
    const XS = new Float32Array(1400);
    for (let i = 0; i < P.length - 1; i++) for (let z = Math.ceil(P[i + 1][1]); z <= P[i][1]; z++) XS[z + 650] = lerp(P[i][0], P[i + 1][0], (P[i][1] - z) / (P[i][1] - P[i + 1][1] || 1));
    const rx = z => XS[Math.round(z) + 650] || 0;
    const span = (a, b) => ({ from: R.near(rx(a), a), to: R.near(rx(b), b) });
    // craters in the first city, a lake beside the third leg, a drop beside the last
    const craters = [[-30, 520, 12], [52, 500, 14], [62, 455, 10], [5, 470, 9], [-20, 560, 10], [30, 545, 8]].filter(([x, z, c]) => pathDist(P, x, z) > c + 8);
    const lake = (x, z) => { if (z < -80 || z > 180) return 0; const u = (x - (rx(z) + 75)) / 58, v = (z - 50) / 95; return 1 - sstep(0.75, 1.05, Math.hypot(u, v) + (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 0.3); };
    const pass = z => sstep(-320, -410, z) * (1 - sstep(-490, -575, z));
    const base = (x, z) => 14 * Math.exp(-(((z + 180) / 70) ** 2)) + 14 * pass(z);
    const H0 = land({ paths: [[P, 14]], flats: [[-70, -700, 70, -560], [-50, 560, 50, 720], [-90, 190, 70, 400], [-60, 430, 90, 560]], amp: 26, fall: 70, base });
    const H = (x, z) => {
      let h = H0(x, z);
      if (z > -80 && z < 180 && x > rx(z)) h = lerp(h, -6, lake(x, z) * sstep(12, 22, x - rx(z)));
      if (z < -320 && z > -580) { const k = pass(z), dx = x - rx(z); h += k * (dx > 0 ? sstep(12, 70, dx + (fbm(z * 0.02, 3.3, 2) - 0.5) * 14 * sstep(12, 30, dx)) * (34 + fbm(x * 0.025, z * 0.025) * 50) : -sstep(9, 40, -dx) * 50); }
      for (const [cx, cz, c] of craters) { const d = Math.hypot(x - cx, z - cz) / c; if (d < 1.5) h += -4 * (1 - sstep(0.3, 1, d)) + 1.2 * Math.exp(-(((d - 1.1) * 4) ** 2)); }
      return h;
    };
    const urban = z => sstep(150, 200, z) * (1 - sstep(395, 410, z) * (1 - sstep(425, 440, z)));
    W.terrain(-160, -720, 200, 760, H, { step: 5, s: ['moor', '#6e6a4e'],
      mix: (x, z, y) => Math.max(urban(z) * 0.9, 1 - sstep(6, 10, pathDist(P, x, z)), sstep(0.55, 0.75, fbm(x * 0.03, z * 0.03)) * 0.7, pass(z) * 0.8, y < -0.3 && z < 200 ? 1 : 0),
      col: (x, y, z) => mixc(mixc(mixc('#66704e', '#7e7458', sstep(0.35, 0.65, fbm(x * 0.02, z * 0.02 + 5))), '#66645f', urban(z)), '#6a6866', pass(z)) });
    W.road(P, 10, ['road', '#5a5854'], { step: 5, wear: (x, z) => 0.55 + 0.35 * pass(z) });
    W.area(-100, -640, 120, 720);
    const cut = (a, b) => P.filter(([, z]) => z <= a && z >= b);
    const legs = [[640, 420], [400, 180], [160, -60], [-80, -300], [-320, -585]];
    legs.forEach(([a, b], i) => { const L = cut(a, b); W.path('leg' + i, L); const [x, z] = L[0], [ex, ez] = L[L.length - 1]; W.spot('h' + i, x, z, N); W.spot('b' + i, x + 4, z, Wd); W.spot('e' + i, ex + 4, ez, N); });
    W.spot('start', 4, 690, N);
    const stops = Object.values(W.spots).map(s => [s.x, s.z]);
    const clear = (x, z, m = 12) => stops.every(([a, b]) => Math.hypot(a - x, b - z) > m);
    const taken = [];
    const claim = (x, z, m) => { if (taken.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + m) || craters.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + m * 0.6)) return false; taken.push([x, z, m]); return true; };
    // line a stretch with buildings on both sides
    const line = (a, b, gap, off, m, fn) => { const S2 = span(a, b); R.each(gap, (x0, z0, h, d, i) => { for (const s of [-1, 1]) { const o = s * (off + r.range(0, 4)), [x, z] = R.at(d + r.range(-gap * 0.15, gap * 0.15), o); if (pathDist(P, x, z) > off - 3 && clear(x, z, m + 6) && claim(x, z, m)) fn(x, z, inward(h, o), i, s); } }, S2.from, S2.to); };
    const debris = (a, b, gap) => { const S2 = span(a, b); R.each(gap, (x0, z0, h, d) => { const s = r() < 0.5 ? -1 : 1, [x, z] = R.at(d, s * r.range(9, 12)), k = r(), ry = r() * 6; if (!clear(x, z)) return; if (k < 0.4) W.prop('wreck', x, z, ry, { lod: true }); else if (k < 0.8) rubble(W, x, z, r.range(1.5, 2.8), { brick: k < 0.6 }); else W.lamppost(x, z, ry, false); }, S2.from, S2.to); };

    // out of the city
    line(700, 590, 30, 26, 12, (x, z, ry) => flats(W, x, z, ry, { nf: r.int(5, 10), hurt: r.range(0.3, 0.8), y: 0 }));
    pavement(W, R, 5.2, 2.5, { ...span(700, 600), gone: 0.3 });
    debris(690, 600, 18);
    skyline(W, 0, 760, 200, 16, { a0: 1.8, a1: 4.4, max: 80, tint: [125, 125, 125] });
    // a city of craters, where almost nothing survived
    line(575, 440, 17, 22, 7, (x, z, ry, i) => { if (i % 3 === 0) flats(W, x, z, ry, { nf: r.int(5, 8), nx: 5, hurt: 0.85, y: 0, col: '#66625c' }); else { W.ruin(x - 5, z - 5, x + 5, z + 5, r.range(3, 6), { y: 0, s: ['concrete', '#6e6a64'], ivy: false, gone: 0.4, beamS: ['rust', '#4a403a'] }); rubble(W, x + 4, z + 5, 3.5, { y: 0 }); } });
    for (const [x, z, c] of craters) for (let i = 0; i < 5; i++) { const a = i * 1.3 + x; rubble(W, x + Math.cos(a) * c * 1.2, z + Math.sin(a) * c * 1.2, 1.8, { solid: false, col: '#5e5a54' }); }
    line(575, 440, 26, 48, 10, (x, z, ry) => flats(W, x, z, ry, { nf: r.int(5, 9), nx: 5, hurt: 0.9, y: 0, col: '#625e58' }));
    for (let i = 0; i < 16; i++) { const [x, z] = R.at(r.range(span(575, 440).from, span(575, 440).to), (i % 2 ? 1 : -1) * r.range(13, 40)); if (clear(x, z)) rubble(W, x, z, r.range(2, 5), { col: '#625e58' }); }
    debris(570, 440, 12);
    litter(W, 300, -40, 430, 90, 700, (x, z) => { const d = pathDist(P, x, z); return d > 5.5 && d < 25; }, { stone: '#625e58', s: 1.4 });
    // the cold hillside
    const e0 = W.spots.e0;
    campfire(W, e0.x + 5, e0.z - 6); W.prop('log', e0.x + 5, e0.z - 8); W.rock(e0.x + 10, e0.z - 12, 2.2); W.rock(e0.x + 12, e0.z + 2, 1.4); W.tree(e0.x + 14, e0.z - 6, 7, { dead: true });
    // a city with its lights still burning for nobody
    const lit = span(385, 265);
    line(385, 265, 28, 24, 11, (x, z, ry) => flats(W, x, z, ry, { nf: r.int(6, 13), hurt: r.range(0.05, 0.3), lit: 0.45, y: 0 }));
    pavement(W, R, 5.2, 3, { ...lit, gone: 0.05 });
    R.each(22, (x, z, h, d, i) => { const s = i % 2 ? 1 : -1, [px, pz] = R.at(d, s * 6.2); W.lamppost(px, pz, inward(h, s), true); }, lit.from, lit.to);
    for (const z of [350, 295]) {
      const d = R.near(rx(z), z), [x, , h] = R.at(d), [ax, az] = R.at(d, 60), [bx, bz] = R.at(d, -60);
      W.road([[ax, az], [x, z], [bx, bz]], 9, ['road', '#5a5854'], { wear: 0.4, lift: 0.05 });
      for (const s of [-1, 1]) { const [px, pz, a] = R.at(d - s * 7, s * 6.5); signal(W, px, pz, s > 0 ? a + PI : a, s > 0 ? 0 : 1); }
      if (W.geo) { const m = W.set(W.m(x, z, 1), ['marking', '#b8b4a8']); m.at(x, 0.11, z, h); for (const q of [-7, 7]) for (let u = -4.5; u < 4.5; u += 1.2) m.top(u, q - 1.5, u + 0.6, q + 1.5, 0); m.pop(); }
    }
    for (let i = 0; i < 24; i++) { const [x, z] = R.at(r.range(lit.from, lit.to), (i % 2 ? 1 : -1) * r.range(60, 130)), w = r.range(14, 24); W.building(x - w / 2, z - w / 2, x + w / 2, z + w / 2, r.range(25, 70), { fac: i % 2 ? 'facC' : 'facD', tint: [140, 140, 145], far: true, solid: false, y: 0 }); }
    // dead suburbs in long lines
    line(258, 196, 12, 17, 5, (x, z, ry) => { const h = house(W, x, z, ry, { w: 8, d: 7, floors: 2, ruin: 0.3, burnt: false, s: ['peel', '#7a766e'], y: 0 }); garden(W, x + Math.sin(ry) * 3.5, z + Math.cos(ry) * 3.5, ry, h.w + 2, 5); });
    line(258, 196, 12, 34, 5, (x, z, ry) => house(W, x, z, ry, { w: 8, d: 7, floors: 2, ruin: 0.35, burnt: false, s: ['peel', '#726e68'], y: 0 }));

    // wilderness, and a lake as still as glass over drowned roofs
    W.water(rx(50) + 10, -60, rx(50) + 150, 160, -1.5, '#1c262c', 'lake');
    for (const [dx, z, a] of [[45, 90, 0.3], [62, 60, 1.2], [50, 25, -0.4], [80, 40, 2], [70, 110, 0.8]]) house(W, rx(z) + dx, z, a, { y: -6.6 - (dx % 3) * 0.4, w: 8, d: 7, floors: 2, ruin: 0.1, burnt: false, solid: false, ivy: false });
    { const x = rx(70) + 95; W.box(x - 2.5, -8, 67.5, x + 2.5, 6, 72.5, ['stone', '#6e6a62']); W.cyl(x, 70, 3, 9, ['slate', '#44464a'], { y: 6, r1: 0.1, seg: 4, flat: true, solid: false }); }
    guardrail(W, R, 7, span(140, -40).from, span(140, -40).to, { gone: 0.2 });
    verge(W, R, 5.5, { ...span(150, -50), density: 3, depth: 6, k: ['reeds', 'grass1'], tint: [150, 150, 130], bush: 0 });
    const wild = (x, z) => pathDist(P, x, z) > 12 && lake(x, z) < 0.05 && clear(x, z, 14) && !(pass(z) > 0.2);
    W.scatter(70, -120, -560, 140, 440, (x, z, q) => W.rock(x, z, q.range(0.8, 3)), (x, z) => wild(x, z) && (z < 190 || (z > 400 && z < 440)));
    forest(W, 70, -120, -330, 140, 190, wild, { min: 4, max: 7, k: 'leaf2', tint: [140, 150, 135] });
    forest(W, 25, -120, -330, 140, 190, wild, { dead: true, min: 5, max: 8 });
    forest(W, 160, -220, -560, 240, 460, (x, z) => pathDist(P, x, z) > 60 && lake(x, z) < 0.05 && pass(z) < 0.2, { far: true, fir: 0.7, min: 9, max: 14, tint: [120, 120, 110] });
    verge(W, R, 5.2, { ...span(190, -330), density: 5, depth: 12, k: ['grass0', 'grass1', 'fern'], tint: [150, 158, 140], bush: 0.1, leaves: ['leaf1', 'leaf2', 'leaf3'], ok: (x, z) => lake(x, z) < 0.1 });
    verge(W, R, 5.2, { ...span(445, 395), density: 8, depth: 14, k: ['grass0', 'grass1'], tint: [160, 150, 120], bush: 0.1 });
    poles(W, R, -9, { ...span(190, -320), gap: 40, lean: 0.12, cut: 0.35, ok: (x, z) => clear(x, z, 8) });
    stonewall(W, R, 12, span(-90, -290).from, span(-90, -290).to);
    guardrail(W, R, 7.5, span(-150, -230).from, span(-150, -230).to, { gone: 0.3 });
    W.prop('pylon', -80, 100); W.prop('pylon', 100, -150); W.prop('pylon', -90, -250);
    // where even parables come to die
    const e3 = W.spots.e3;
    W.sign('The end of all tasks', e3.x + 4, e3.y + 2.5, e3.z - 6, 4, 1.2, 0, 'wood', { posts: true });
    W.extra('tank', e3.x + 9, e3.z - 16, { yaw: 0.8, grime: [1.4, 1, 0], look: { dye: [0.12, 0.11, 0.1, 1] } });
    W.extra('cleaner', e3.x + 6.2, e3.z - 14.5, { yaw: 2, solid: false, grime: [1.2, 0.8, 0] });
    junk(W, e3.x + 6.5, e3.z - 18.5, 0.6, 'junk0');
    for (let i = 0; i < 8; i++) { const [x, z] = alongPath(P, 0.42 + i * 0.045, i % 2 ? 9.5 : -9.5); if (clear(x, z, 15) && lake(x, z) < 0.05) W.prop(i % 3 ? 'wreck' : 'barrel', x, z, i); }

    // the high pass
    const hi = span(-345, -550);
    guardrail(W, R, -6.5, hi.from, hi.to, { gone: 0.25 });
    if (W.geo) R.each(11, (x, z, h, d, i) => {
      const [px, pz] = R.at(d, r.range(17, 30)), s = r.range(3, 7), m = W.set(W.m(px, pz), ['rock2', '#5e5c5a']);
      Nat.shard(m, px, W.y(px, pz) - s * 0.1, pz, s * 1.1, s * r.range(0.8, 1.4), s * 1.3, i + 3, { n: W.det > 1 ? 7 : 3, smooth: 0.35, jit: 0.16, depth: 0.5, strata: 3, taper: 0.35, skip: ['0,-1,0'] });
      if (i % 3 === 0) { const [qx, qz] = R.at(d, -8); Nat.lump(W.set(W.m(qx, qz), ['rock', '#6e6a64']), qx, W.y(qx, qz), qz, 1.2, 0.8, 1, i, 7, 5); }
    }, hi.from, hi.to);
    if (W.geo) Nat.range(W.far(), 0, -500, 1000, 230, '#6e6e74');

    libraryFront(W, 0, -630, { y: 0, door: 'libdoor' });
    W.slab(-30, -622, 30, -575, 0.03, ['flag', '#8a8478'], { walk: false });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 14, z = -612 + i * 10; W.block(x, z, 1.6, 1.4, 1.6, ['trim', '#b8ae98'], { y: 0 }); if (i % 2) on(W, 'statue', x, 1.4, z, -s * Q, { s: 1.4 }); else on(W, 'urn', x, 1.4, z, 0, { s: 1.8 }); }
    W.spot('arrive', 0, -600, N);
    W.job(e0.x + 8, e0.z, 'Gather firewood'); W.job(W.spots.e1.x + 3, W.spots.e1.z - 5, 'Clear the verge'); W.job(8, -605, 'Sweep the approach');
  },
};
