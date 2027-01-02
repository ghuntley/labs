// King Ubot's realm and the battlefield made to fit a manual.
import { N, S, E, Wd, NEUTRAL, PI, Q, land, along, rows, on, scrapfield, junk, campfire, litter, trodden } from './parts.js';
import { pathDist, sstep, fbm, Nat } from './build.js';

export default {
  name: 'The Kingdom of Ubot', look: 'waste', music: 'war', amb: 'war',
  build(W) {
    const p1 = [[0, 220], [10, 180], [-10, 140], [0, 100]], p2 = [[0, 60], [20, 20], [0, -30], [0, -70]], p3 = [[-30, -80], [-80, -100], [-120, -150], [-130, -210]], p4 = [[-130, -210], [-125, -250]];
    const river = [[-92, -156], [-60, -160], [0, -150], [80, -165], [200, -150]];
    const clears = [[0, 220, 10], [5, 160, 12], [0, 80, 32], [0, -80, 26], [20, -170, 70], [-130, -210, 12]];
    const hill = (x, z) => 6 * (1 - sstep(14, 34, Math.hypot(x, z + 78)));
    const H = land({ paths: [[p1, 8], [p2, 14], [p3, 7], [p4, 7]], flats: [[-35, 45, 35, 115], [-80, -250, 110, -50], [-145, -225, -115, -195]], amp: 14, fall: 35, base: (x, z) => hill(x, z) - 2.2 * (1 - sstep(4, 9, pathDist(river, x, z))) });
    const ground = trodden([[...p1, ...p2], p3, p4], 6, '#7a6a58', '#62544a', (x, z) => sstep(0.4, 0.7, fbm(x * 0.04, z * 0.04)));
    W.terrain(-220, -300, 200, 280, H, { step: 4, s: ['waste', '#7a6a58'], mix: ground.mix, col: (x, y, z) => { const c = ground.col(x, y, z), k = 1 - 0.45 * sstep(-0.2, -1.6, y); return [c[0] * k, c[1] * k, c[2] * k]; } });
    W.water(-104, -180, 200, -130, -1.2, '#4a4430', 'sludge');
    W.area(-170, -260, 130, 240);
    const free = scrapfield(W, [p1, p2, p3, p4], clears, [-180, -270, 140, 250], { n: 240, w: 8 });
    litter(W, 700, -160, -260, 110, 235, (x, z) => free(x, z) < 4 && pathDist(river, x, z) > 6);
    W.spot('start', 0, 222, N); W.spot('field', 5, 165, N); W.spot('ambush', 2, 150, N);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 3 + (i % 5) * 2; on(W, 'limbpart', 5 + Math.cos(a) * r, 0.06, 162 + Math.sin(a) * r, a, { s: 1.4 }); }
    for (let i = 0; i < 4; i++) W.extra(i % 2 ? 'soldier' : 'soldier2', -2 + i * 4, 158 + (i % 2) * 8, { pose: 'lie', yaw: i * 2, solid: false });
    for (let i = 0; i < 8; i++) W.extra('bug', i * 1.5 - 2, 160 + (i % 3) * 3, { wander: 6 });

    // the court
    W.spot('king', 0, 68, S); W.spot('court', 0, 86, N); W.spot('gate', 0, 112, N);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; if (Math.abs(Math.cos(a)) < 0.3) continue; const x = Math.cos(a) * 28, z = 80 + Math.sin(a) * 28; W.prop(i % 3 ? 'banner' : 'barricade', x, z, -a - Q, { dye: '#8a2a1a', s: i % 3 ? 1.5 : 1 }); if (i % 2) campfire(W, x * 0.85, 80 + (z - 80) * 0.85); }
    W.sign('Long live King Ubot', -18, 4, 104, 8, 2, 0.3, 'banner', { posts: true }); W.sign('Ongoing War Necessity Directive|In force', 18, 3, 104, 5, 2, -0.3, 'warn', { posts: true });
    W.prop('generator', -20, 70, 1); W.prop('workbench', 20, 72, -1.4); W.prop('mast', 22, 60); W.prop('crates', -18, 92); W.prop('scaffold', 14, 60, -0.5);
    // the workshops of a self-building army
    W.prop('tankv', -24, 62, 0, { s: 0.9, round: true }); W.prop('forklift', 22, 86, -2.2); W.prop('mcrate', -21, 95, 0.4); W.prop('mcrate', -21.5, 93.4, 0.1); W.prop('lcrate', 19, 96, 1);
    for (const [x, z] of [[-22, 73], [-22.8, 72.2], [-22.3, 74], [21, 68.5], [21.8, 69.2]]) W.prop('drum', x, z);
    W.prop('spool', -22, 82, 0.5); W.prop('trolley', 21, 77, -1.2); W.prop('tent', 23, 95, -2.2, { dye: '#6a4a3a' }); W.prop('tent', -23, 87, 1.9, { dye: '#5a5a48' });
    junk(W, -12, 54, 1.3, 'junk1'); junk(W, -17, 58, 1, 'junk0'); junk(W, -6, 50, 1.2, 'junk1');
    for (const s of [-1, 1]) { W.prop('barricade', s * 11, 113, 0.15 * s, { s: 1.3 }); W.prop('banner', s * 8, 111, 0, { dye: '#8a2a1a', s: 1.6 }); }
    W.spot('k1', -16, 74, Wd); W.spot('k2', 17, 74, E); W.spot('k3', -14, 92, Wd);
    W.path('march', ['ambush', [-10, 140], [0, 112], [0, 90]]);
    W.spot('throne0', 0, 62, N); W.path('cortege', [[0, 62], [20, 20], [0, -30], [0, -74]]);

    // the hill and battlefield
    W.spot('throne', 0, -74, N); W.spot('hill', 9, -84, N); W.spot('hill2', -9, -84, N); W.spot('parade', 0, -100, N); W.spot('prince', 0, -88, S);
    W.spot('par0', -40, -104, E); W.spot('par1', 40, -104, E);
    for (const s of [-1, 1]) { W.prop('banner', s * 13, -86, N, { dye: '#8a2a1a', s: 1.4 }); W.prop('barricade', s * 16, -92, 0.2 * s); }
    for (let i = 0; i < 8; i++) { W.prop('barricade', -50 + i * 16, -132 - (i % 2) * 4, i * 0.3); W.prop('barricade', -45 + i * 16, -180 + (i % 2) * 5, i); if (i % 2) W.prop('banner', -45 + i * 16, -200, 0, { dye: '#4a3a7a', s: 1.4 }); }
    for (const [x, z] of [[-30, -140], [25, -175], [60, -190], [-10, -200], [40, -135]]) { W.fire(x, z, 2); W.emit('smoke', x, 3, z, 5, { far: 500, rate: 1.2 }); junk(W, x + 3, z, 1, 'junk1'); }
    W.scatter(14, -60, -230, 90, -115, (x, z, r) => (r() < 0.5 ? W.prop('wreck', x, z, r() * 6) : junk(W, x, z, 0.8, 'junk0')), (x, z) => pathDist(river, x, z) > 10);
    // what is left of a town: a floor plan of broken walls and heaps of rubbish
    [[-70, -128, 9, 8], [-62, -190, 10, 9], [-22, -214, 12, 9], [14, -222, 10, 10], [70, -214, 12, 10], [78, -128, 10, 8], [52, -118, 8, 7], [-48, -226, 10, 8], [86, -190, 9, 9]].forEach(([x, z, w, d], i) => W.ruin(x, z, x + w, z + d, 2.2 + (i % 3), { y: 0, s: [i % 2 ? 'brick' : 'concrete', i % 2 ? '#7a6458' : '#6e6860'], ivy: false, gone: 0.3, beamS: ['rust', '#4a403a'] }));
    [[-40, -200, 6], [8, -196, 5], [44, -212, 7], [-66, -214, 6], [66, -140, 4], [-58, -118, 4], [92, -120, 6], [-8, -236, 8]].forEach(([x, z, R], i) => { if (W.geo) Nat.heap(W.m(x, z), x, -0.2, z, R, R * 0.7, 300 + i, W.det, true); W.post(x, z, R * 0.75, R * 0.7); });
    W.box(-4, -0.6, -162, 4, -0.2, -138, ['planks', '#5a4a3a']); W.G.floor(-4, -162, 4, -138, -0.2);
    for (const s of [-1, 1]) { W.beam([s * 4, -0.3, -162], [s * 4, -0.3, -138], 0.4, ['rust', '#4a403a']); W.beam([s * 4, 0.8, -160], [s * 4, 0.8, -140], 0.1, ['rust', '#4a403a']); for (let z = -160; z <= -140; z += 4) W.beam([s * 4, -2.4, z], [s * 4, 0.85, z], 0.2, ['rust', '#4a403a']); }
    W.spot('bridge', 0, -134, N); W.spot('front', -25, -128, N); W.spot('front2', 28, -128, N);
    for (let i = 0; i < 8; i++) { W.extra(i % 2 ? 'soldier' : 'soldier2', -40 + i * 12, -126, { yaw: N, only: ['c26'], wander: 4, mps: 3 }); W.extra(i % 2 ? 'rebel' : 'rebel2', -40 + i * 12, -176, { yaw: S, only: ['c26'], wander: 4, mps: 3 }); }
    W.group('stump', () => { junk(W, 0, -74, 1.4, 'junk2'); W.emit('smoke', 0, 10, -74, 4, { far: 500 }); });

    // refuge
    W.spot('esc1', -80, -100, -2); W.spot('esc2', -120, -150, -2.98); W.spot('refuge', -130, -210, N);
    W.ruin(-146, -216, -136, -206, 4, { s: ['concrete', '#6a645c'], ivy: false }); campfire(W, -127, -212, 0.6); W.prop('log', -127, -209); W.prop('drum', -134, -218); W.prop('wreck', -117, -222, 0.7); W.prop('tyre', -135, -200); junk(W, -138, -222, 1.2, 'junk1'); junk(W, -118, -214, 0.9, 'junk0');
    W.spot('seat', -129, -208, 2.6); W.spot('onward', -125, -245, N);
    W.group('beacon', () => W.emit('beam', -130, 10, -420, 4, { far: 900 }));
    W.extra('rat', -128, -206, { wander: 4 });
    W.job(12, 90, 'Sort salvage by calibre'); W.job(-8, 60, 'Tighten a royal rivet'); W.job(6, -70, 'Oil the flatbed axles'); W.job(-124, -214, 'Gather kindling');
  },
};
