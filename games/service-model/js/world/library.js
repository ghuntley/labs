// The Central Library Archive, carved into a mountain.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, land, forest, along, rows, on, stairwell, brazier, junk, workstation } from './parts.js';
import { pathDist, rectDist, sstep, fbm, Nat } from './build.js';

function stack(W, x, z, len, h, alongZ = true, s = ['books', NEUTRAL], y) {
  y ??= W.y(x, z);
  const [w, d] = alongZ ? [1.2, len] : [len, 1.2];
  W.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, s, { solid: true, sub: 2 });
  W.box(x - w / 2 - 0.1, y + h, z - d / 2 - 0.1, x + w / 2 + 0.1, y + h + 0.25, z + d / 2 + 0.1, ['wood', '#3a2416']);
  W.box(x - w / 2 - 0.08, y, z - d / 2 - 0.08, x + w / 2 + 0.08, y + 0.3, z + d / 2 + 0.08, ['wood', '#3a2416']);
}

export default {
  name: 'Central Library Archive', look: 'morning', music: 'library', amb: 'wind',
  env: { library: { vista: 'waste', vistaGain: 1.3 } },
  build(W) {
    // ---------------- the mountainside
    const X = 1000, road = [[X, 20], [X + 10, 60], [X - 20, 110], [X, 200]];
    const H = land({ flats: [[X - 40, -20, X + 40, 40]], paths: [[road, 8]], amp: 30, fall: 40, base: (x, z) => (z > 40 ? -(z - 40) * 0.25 : 0), edge: (x, z) => sstep(-15, -60, z) * (90 + fbm(x * 0.02, z * 0.02) * 80) + sstep(60, 140, Math.abs(x - X)) * 50 });
    W.terrain(X - 180, -120, X + 180, 220, H, { step: 4, s: ['scree', '#8a847a'], mix: (x, z, y) => sstep(2, 20, Math.abs(y)) });
    W.road([[X, 30], ...road.slice(1)], 8, ['road', '#5a5854'], { wear: 0.6 });
    W.area(X - 38, -14, X + 38, 70);
    W.slab(X - 34, -14, X + 34, 30, 0.03, ['flag', '#a8a090'], { walk: false });
    const wh = ['marble', '#c8c2b6'], tr = ['trim', '#d8d2c4'];
    W.box(X - 50, -2, -40, X + 50, 34, -14, wh, { solid: true });
    W.box(X - 52, 34, -42, X + 52, 37, -12, tr);
    if (W.geo) { const m = W.set(W.m(X, -30), ['cliff', '#7a746c']); Nat.crag(m, [X - 160, -10, -48], [320, 0, 0], 140, [0, 0, 1], 14, W.det > 1 ? 5 : 10, 4); }
    // seventy-eight alcoves
    let n = 0;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 30 && n < 78; i++) {
      const x = X - 46.4 + i * 3.2, y = 3 + r * 9; if (Math.abs(x - X) < 9 && r < 2) continue; n++;
      W.arch(x, -13.6, 2.2, 6, 0.8, 0, tr, 0.3, y); W.box(x - 1.1, y, -14, x + 1.1, y + 5.5, -13.95, ['stone', '#8a8478']);
      if (W.det || r === 0) on(W, 'statue', x, y, -13.5, 0, { s: 2.1, lod: true, tint: '#f0ece4' });
    }
    for (let r = 0; r <= 3; r++) W.box(X - 50, 2.4 + r * 9, -14, X + 50, 3 + r * 9, -12.8, ['brass', '#b89858']);
    W.arch(X, -13, 12, 17, 3, 0, tr, 1.6, 0);
    W.door('gates', X, -14, 0, { w: 11, h: 11, s: ['brass', '#8a6a3a'], frame: tr, y: 0 });
    W.sign('Neque porro quisquam est', X, 19.5, -11.4, 14, 1.2, 0, 'gilt');
    W.spot('arrive', X + 4, 26, N); W.spot('hauler', X - 6, 28, N); W.spot('peter', X, -6, S); W.spot('carve1', X - 20, -9, N); W.spot('carve2', X + 22, -9, N); W.spot('unload', X - 12, 18, E);
    for (const s of [-1, 1]) { brazier(W, X + s * 10, -8); W.column(X + s * 30, 20, 10, 0.8, tr); }
    forest(W, 60, X - 150, 40, X + 150, 200, (x, z) => pathDist(road, x, z) > 12, { fir: 1, min: 8, max: 14 });

    // ---------------- inside, descending northward
    W.zone(-60, -220, 60, 80, { look: 'library', soft: true, amb: 'hall' });
    W.zone(0, -96, 32, -60, { look: 'library', soft: true, amb: 'hall', y: -6 });
    const L = o => ({ ...STY.library, ...o });
    const cor = W.room('passage', -4, 30.6, 4, 60, L({ label: 'Entrance passage', h: 7, dado: null, doors: { n: [[0, 6, 6]] }, gapL: 10, drop: 1.5, ls: 1.2 }));
    W.door('inner', 0, 60, N, { w: 6, h: 6, s: ['brass', '#8a6a3a'], frame: ['stone', '#999'] });
    W.portal('gates', 'inner', 'Enter the Archive', 'Leave the Archive', { gate: 'shut' }); W.group('shut', () => {});
    for (let i = 0; i < 6; i++) for (const s of ['e', 'w']) cor.pic('tap' + ((i + (s === 'e' ? 1 : 0)) % 3), s, 34 + i * 4.6, 3.4, 4.2, { frame: false });
    cor.rug(0, 45, 3, 28);

    // First Hall
    const h1 = W.room('hall1', -24, -20, 24, 30, L({ label: 'First Hall', h: 16, dadoH: 8, doors: { s: [[0, 6, 6]], n: [[0, 5, 6]] }, drop: 6, ls: 2.4, gapL: 14, lk: 2 }));
    for (const s of [-1, 1]) { for (const z of [-12, 4, 20]) stack(W, s * 15, z, 10, 8, true, (z + s) % 2 ? ['racks', NEUTRAL] : ['books', NEUTRAL]); for (const z of [-4, 12]) W.column(s * 8, z, 16, 0.9, ['castle', '#9a9080']); }
    // the universal reader
    h1.in(() => {
      W.box(-23.5, 0, -8, -21, 3, 16, ['brass', '#8a7040'], { solid: true });
      for (let i = 0; i < 40; i++) { const z = -7.5 + i * 0.58, y = 0.6 + ((i * 7) % 5) * 0.5; W.box(-21, y, z, -20.9, y + 0.12 + (i % 3) * 0.1, z + 0.3, i % 4 ? ['matte', '#111'] : ['glow', '#80ffb0', 1.5]); }
      for (const z of [-6, 0, 6, 12]) { W.prop('longtable', -10.5, z + 2, Q); on(W, 'reader', -10.5, 0.79, z + 1.5, E); on(W, 'bookpile', -10.5, 0.79, z + 3, 0, { s: 0.5 }); }
      // shredder pit
      W.box(8, 0, 14, 12, 0.9, 14.4, ['iron', '#444'], { solid: true }); W.box(8, 0, 21.6, 12, 0.9, 22, ['iron', '#444'], { solid: true }); W.box(8, 0, 14, 8.4, 0.9, 22, ['iron', '#444'], { solid: true }); W.box(11.6, 0, 14, 12, 0.9, 22, ['iron', '#444'], { solid: true });
      W.box(8.4, 0, 14.4, 11.6, 0.02, 21.6, ['matte', '#050505']); W.prop('shredder', 10, 18, 0, { y: 0.4, solid: false }); W.solid(8, 14, 12, 22, 1);
      W.prop('crates', 4, 24); W.prop('trolley', -5, 24, 1); W.prop('globe', 20, 26, 0, { s: 1.6 });
    });
    W.spot('reader', -19.5, 4, Wd); W.spot('pit', 6.8, 18, E); W.spot('hall1', 0, 8, N); W.spot('hallin', 0, 24, N); W.spot('away', 20, -16, E);
    h1.sign('Knowledge is a lamp against the darkness', 'n', 0, 10, 20, 2, 'gilt');
    const early = ['c17', 'c18', 'c19'];
    W.extra('steed', -12.5, -10, { only: early, st: { lift: 3 } }); W.extra('steed', 12.5, 4, { only: early, yaw: N, st: { lift: 2 } });
    for (let i = 0; i < 4; i++) W.extra('scribe', -8.8, -4 + i * 6, { yaw: Wd, pose: 'type', only: early });
    for (let i = 0; i < 3; i++) W.extra('librarian', -3 + i * 3, -8 + i * 9, { wander: 6, only: early });

    // scriptorium passage and the Chief's chamber
    const sc = W.room('scriptorium', -8, -44, 8, -20.6, L({ label: 'Scriptorium', h: 8, dadoH: 4, doors: { s: [[0, 5, 6]], n: [[0, 5, 6]] }, drop: 2, ls: 1.4 }));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -25 - i * 5; sc.in(() => W.prop('copydesk', s * 5.5, z, -s * Q)); W.extra('scribe', s * 4.8, z, { yaw: s * Q, pose: 'sitc', only: early, solid: false }); }
    const ch = W.room('sanctum', -12, -64, 12, -44.6, L({ label: 'The Chief Librarian\'s chamber', h: 10, dadoH: 3, doors: { s: [[0, 5, 6]], e: [[-50, 4, 5]] }, win: { n: [[0, 14, 7, 1]] }, view: ['vista2', NEUTRAL], pane: 3.5, shafts: '#ffb070', drop: 3, ls: 1.6 }));
    ch.rug(0, -54, 6, 14); ch.pic('art2', 'w', -54, 5.5, 4); ch.pic('art0', 'e', -59, 5.5, 3.5); ch.pic('art3', 's', -7, 5.5, 3.5); ch.pic('art5', 's', 7, 5.5, 3.5);
    ch.in(() => { W.prop('lectern', -7, -58, E); W.prop('globe', 8, -60, 0, { s: 1.5 }); W.prop('throne', -10.5, -54, E); });
    W.spot('chief', 0, -61, N); W.spot('window', 2.5, -61.5, N); W.spot('sanctum', 0, -50, N);

    // down to the Second Hall
    const D1 = -6, D2 = -12, D3 = -18, D4 = -24;
    W.room('stair1', 12.6, -52.5, 18, -47.5, L({ label: null, h: 5, dado: null, doors: { w: [[-50, 4, 5]], n: [[15, 4, 5]] }, drop: 0, ls: 0.8 }));
    const h2 = W.room('hall2', 2, -90, 30, -64.6, L({ label: 'Second Hall', y: D1, h: 8, dadoH: 3, doors: { s: [[15, 4, 5]], n: [[15, 4, 5]] }, drop: 2, ls: 1.4, lc: '#e0ffd8' }));
    stairwell(W, 13, -64.6, 17, -52.5, D1, 0, { wall: ['castle', '#8a8070'], s: ['flag', '#8a8070'], ceil: ['castle', '#6a645a'] });
    rows(4, 4, 6, -86, 6.5, 5, (x, z, i, j) => { if (Math.abs(x - 15) < 4) x += x < 15 ? -2 : 2; h2.in(() => { W.prop('longtable', x, z, 0, { sx: 0.9 }); for (const u of [-1, 1]) { on(W, 'terminal', x + u, D1 + 0.79, z, 0, { glowCol: '#60ff90' }); if ((i + j + u) % 2 === 0 || i === 1) W.extra('scribe', x + u, z + 1.1, { yaw: N, pose: 'type', solid: false, only: ['c19', 'c20'] }); } }); });
    h2.sign('01001011 01101110 01101111 01110111', 'w', -77, 5, 10, 2, 'term'); h2.sign('One record. No copies.', 'e', -77, 5, 8, 1.6, 'gilt');
    W.spot('hall2', 15, -76, N); W.spot('copyist', 12.5, -74, Wd);

    const h3 = W.room('hall3', 2, -126, 30, -102.6, L({ label: 'Conversion vault', y: D2, h: 10, dado: ['racks', NEUTRAL], dadoH: 4, doors: { s: [[15, 4, 5]], n: [[15, 4, 5]] }, drop: 3, ls: 1.6 }));
    stairwell(W, 13, -102.6, 17, -90, D2, D1, { wall: ['castle', '#8a8070'], s: ['flag', '#8a8070'], ceil: ['castle', '#6a645a'] });
    h3.in(() => { for (const x of [6, 9.5, 21, 25]) for (let z = -122; z <= -107; z += 1.2) if (Math.abs(z + 114) > 2) W.prop('server', x, z, x < 15 ? E : Wd); for (const z of [-108, -120]) { brazier(W, 12, z); brazier(W, 18, z); } });
    W.zone(0, -130, 32, -96, { look: 'vault', soft: true, amb: 'hum', y: D2 });
    W.spot('hall3', 15, -114, N);
    for (let i = 0; i < 4; i++) W.extra('scribe', i % 2 ? 19.8 : 10.7, -110 - i * 3, { yaw: i % 2 ? E : Wd, pose: 'type', only: ['c19', 'c20'] });

    const ar = W.room('archive', 0, -162, 30, -138.6, { ...STY.crypt, label: 'The Archive', y: D3, h: 12, doors: { s: [[15, 4, 5]], w: [[-150, 4, 5]] }, lamp: null });
    for (const x of [8, 22]) for (const z of [-145, -153]) W.light(x, D3 + 6, z, '#60ffa0', 1.0, 16);
    stairwell(W, 13, -138.6, 17, -126, D3, D2, { wall: ['castle', '#6a645a'], s: ['flag', '#6a645a'], ceil: ['castle', '#5a544a'], lc: '#a0ffc0' });
    W.zone(-2, -170, 32, -132, { look: 'vault', soft: true, amb: 'hum', y: D3 });
    ar.in(() => {
      W.box(2, D3, -162, 28, D3 + 10, -159, ['racks', NEUTRAL], { solid: true });
      W.box(9, D3, -159, 21, D3 + 1.1, -157.5, ['iron', '#2a2c2e'], { solid: true });
      for (let i = 0; i < 24; i++) W.box(9.5 + i * 0.47, D3 + 1.1, -158.4, 9.7 + i * 0.47, D3 + 1.15, -158.1, ['glow', i % 3 ? '#60ff90' : '#ffb040', 1.5]);
      for (const x of [5, 25]) for (const z of [-145, -153]) W.column(x, z, 12, 0.8, ['castle', '#5e5a54']);
    });
    const bits = c => Array(6).fill(c.repeat(16)).join('\n');
    W.sign('THE ARCHIVE', 15, D3 + 8.5, -158.9, 10, 1.4, 0, 'term');
    W.box(8, D3 + 2.5, -159, 22, D3 + 7.5, -158.8, ['binary', NEUTRAL]);
    W.group('zeros', () => W.sign(bits('0'), 11.5, D3 + 5, -158.7, 6, 4, 0, 'term')); W.group('ones', () => W.sign(bits('1'), 18.5, D3 + 5, -158.7, 6, 4, 0, 'term'));
    W.spot('archive', 15, -148, N); W.spot('scr0', 11.5, -156.3, N); W.spot('scr1', 18.5, -156.3, N); W.spot('down', 2, -150, Wd);

    // furnaces
    W.room('stair4', -8, -152.5, -0.6, -147.5, { ...STY.crypt, label: null, y: D3, h: 5, doors: { e: [[-150, 4, 5]], n: [[-5, 4, 5]] }, lamp: 'none', lc: '#ff9040' });
    const fu = W.room('furnaces', -26, -200, 14, -164.6, { ...STY.works, label: 'Furnace hall', y: D4, h: 12, wall: ['castle', '#5a4a40'], floor: ['flag', '#4a403a'], dado: null, doors: { s: [[-5, 4, 5]], w: [[-190, 4, 5]] }, lamp: 'none', lc: '#ff8030', gapL: 12 });
    stairwell(W, -7, -164.6, -3, -152.5, D4, D3, { wall: ['castle', '#5a4a40'], s: ['flag', '#5a4a40'], ceil: ['castle', '#4a3a30'], lc: '#ff9040' });
    W.zone(-28, -210, 16, -158, { look: 'foundry', amb: 'fire', y: D4 });
    fu.in(() => {
      for (const x of [-18, -6, 6]) { W.prop('furnace', x, -195, 0, { s: 1.4, round: true }); W.fire(x, -191.3, 1.6); W.emit('smoke', x, D4 + 4, -191, 1.5); }
      for (const [x, z] of [[-14, -176], [4, -178], [-4, -184]]) { W.box(x - 2, D4, z - 2, x + 2, D4 + 1.2, z + 2, ['rust', '#6a5040'], { solid: true }); W.cyl(x, z, 1.2, 8, ['rust', '#5a4a40'], { y: D4 + 4, r1: 1.8, solid: false }); for (let i = 0; i < 4; i++) on(W, 'bookpile', x - 1 + (i % 2) * 2, D4 + 1.1, z - 1 + (i >> 1) * 2, i, { s: 1.6 }); }
      W.prop('crucible', 10, -170, Wd); W.prop('trolley', -20, -182, 1); W.prop('trolley', 0, -172, 2);
    });
    W.spot('furnaces', -6, -170, N); W.spot('fexit', -24, -190, Wd); W.spot('mouth', -6, -189, N);

    // crypt
    W.door('fdoor', -26, -190, E, { w: 3, h: 4, y: D4, s: ['iron', '#3a3430'] });
    const K = 600;
    const cr = W.room('crypt', K - 6, -5, K + 6, 5, { ...STY.crypt, label: 'The crypt', h: 4.5, doors: { n: [[K, 3, 3.4]] } });
    W.zone(K - 50, -50, K + 50, 50, { look: 'crypt', amb: 'cave' });
    W.spot('cryptin', K + 1.5, 3.2, -1.9); W.door('cryptback', K, 5, N, { w: 2.4, h: 3, s: ['iron', '#3a3430'] });
    W.portal('fdoor', 'cryptback', 'Descend further', null);
    const titles = ['Chief Systems Architect', 'Lead Acquisitions Manager', 'Head Shelver', 'Database Manager', 'Cataloguer'];
    rows(5, 4, -3.2, 0.6, 1.6, 0.9, (z, y, i, j) => {
      W.box(K - 6, y, z - 0.65, K - 5.97, y + 0.7, z + 0.65, ['matte', '#0a0908']); W.box(K - 6, y - 0.2, z - 0.8, K - 5.45, y, z + 0.8, ['stone', '#7a746a'], { bevel: 0.02 });
      W.box(K - 6, y, z + 0.65, K - 5.45, y + 0.7, z + 0.95, ['stone', '#7a746a']);
      if (j * 5 + i < 17) on(W, 'skull', K - 5.68, y, z + ((i * 7 + j * 3) % 5 - 2) * 0.06, E + ((i + j * 2) % 3 - 1) * 0.3, { s: 1.3, lod: j > 2 });
      if (j === 1) W.sign(titles[i] + '|Retired', K - 5.44, y - 0.1, z, 0.9, 0.18, E, 'brass', { back: false });
    });
    W.box(K - 6, 0, -4, K - 5.45, 4.2, -3.85, ['stone', '#7a746a']); W.box(K - 6, 4.0, -4, K - 5.4, 4.2, 4, ['stone', '#7a746a']); W.box(K - 6, 0, -4, K - 5.45, 0.4, 4, ['stone', '#6e685e']); W.solid(K - 6, -4, K - 5.45, 4);
    cr.in(() => { W.prop('sarcophagus', K + 4.6, -1.5); W.prop('sarcophagus', K + 4.6, 2); brazier(W, K - 2.6, -4.3); });
    W.light(K - 2.5, 2.6, 0, '#ffd8a0', 1.4, 10); W.light(K - 3.5, 1.5, -2.5, '#ffc890', 0.8, 6, { dyn: false }); W.light(K - 3.5, 1.5, 2.5, '#ffc890', 0.8, 6, { dyn: false });
    W.spot('niches', K - 3.6, 0, Wd);
    for (let i = 0; i < 6; i++) on(W, 'limbpart', K + 1.2 + (i % 3) * 0.9, 0.06, -2.5 + (i >> 1) * 1.2, i * 2);
    W.gate('d17', K - 1.5, -5.5, K + 1.5, -5, 3.4, ['plate', '#6a6458'], true);
    cr.sign('17', 'n', K + 2.6, 2, 0.6, 0.6, 'stencil'); W.spot('d17', K, -3.6, N);
    W.group('daylight', () => { W.box(K - 1.5, 0, -6.5, K + 1.5, 3.4, -6.4, ['glow', '#ffd8a0', 3]); W.light(K, 2, -4, '#ffd8a0', 2.5, 14, { bake: false }); });
    W.solid(K - 2, -7, K + 2, -6.2); W.box(K - 2, -0.1, -7, K + 2, 0, -5, ['flag', '#555']);
    W.spot('outside', K, -5.6, N);

    W.job(X + 14, 10, 'Sweep the forecourt'); W.job(-6, 14, 'Reshelve returned media'); W.job(18, 8, 'Sort the datasticks'); W.job(0, -32, 'Tidy the scribes\' pages'); W.job(15, -84, 'Proofread a line of binary', { pose: 'type' });
  },
};
