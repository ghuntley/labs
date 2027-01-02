// Level Three: Syrinx, Columbus, Oregon and Chthonia.
import { PI, N, S, E, W, face, tint, ring, arcades, posters, forest, rocks, lights, ceilingLights, pillars, street, lampsAlong, cars, camp, portal, fountain, door, telepad, board, vendor, kiosk, cabinet, skyline, cityGrid, hang } from './build.js';
const Z = (meta, build) => [meta, build];
const CITY = { amp: 0, ground: 'snowroad', alt: 'snow', rock: 'concrete', far: 'snow' };

export const ACT3 = {
  syrinx: Z({ name: 'Syrinx', sub: 'World of the Solar Federation · Sector Twenty-One', look: 'syrinx', r: 200, music: 'mystery', sector: 21, rules: 'PvP', fare: 250, raid: [-110, 60],
    terrain: { amp: 12, scale: 100, edge: 100, ground: 'gravel', alt: 'moon', rock: 'rock', far: 'gravel', seed: 77, tint: [0.9, 0.9, 1] } }, (L, R) => {
    L.flat(0, 130, 20, 0); L.flat(0, -80, 50, 14, 30); L.flat(60, 40, 22, 0, 15); L.flat(-110, 60, 35, 0, 20);
    L.path([[0, 130], [10, 60], [0, -10], [0, -60]], 5, 'gravel'); L.path([[10, 60], [60, 40]], 3, 'gravel'); L.path([[10, 60], [-110, 60]], 4, 'gravel');
    L.start(0, 140); telepad(L, -8, 144);
    // temple of Syrinx
    L.add('temple', { x: 0, y: 14, z: -90 });
    ring(12, 26, (x, z, a) => { if (Math.abs(x) > 4 || z < 0) L.post(x, -90 + z, 1.6, 14, 40); });
    L.prop('obelisk', 0, -90, { s: 1.6 }); L.prop('altar', 0, -80, { s: 1.5, tint: tint('#a01010') });
    ring(8, 16, (x, z, a) => { if (z < 8) L.prop('mainframe', x, -90 + z, { a: a + PI, s: 1.8 }); });
    L.sign('★', 0, 44, -90, { w: 10, h: 10, c: '#ff2010', glow: 2, two: 1 });
    L.spot('temple', 0, -74, N); L.spot('steps', 0, -55, N); L.lamp(0, 24, -85, '#ff4030', 80, 40);
    for (let i = 0; i < 8; i++) L.prop('obelisk', (i % 2 ? 12 : -12), 110 - (i >> 1) * 30, { s: 0.7 });
    // waterfall cave
    L.add('falls', { x: 75, y: 0, z: 30, a: -1.2, h: 30, w: 12 }); L.solid(84, 26, 30, 14, -5, 30, -1.2);
    L.add('water', { x: 66, y: 0.15, z: 34, r: 12 });
    L.spot('falls', 58, 38, 1.9); L.exit('grotto', 68, 33, -1.2, { label: 'Slip behind the waterfall', kind: 'cave', need: 27 });
    L.spot('lair', -110, 60, S); L.mob('snowdog', -60, 80, 4, 10); L.mob('bat', -40, -20, 4, 10); L.mob('priest', 20, 20, 4, 10); L.mob('snowdog', 100, -60, 4, 10);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; L.add('megadon', { x: Math.sin(a) * 420, y: 0, z: Math.cos(a) * 420, s: R.range(0.8, 1.6) }); }
    rocks(L, 140, { r1: 260, s0: 1, s1: 6 }); forest(L, 40, ['bare'], { r1: 200, pad: 5 });
  }),

  grotto: Z({ name: 'Hidden Grotto', sub: 'Behind the falls', look: 'cave', indoor: true, safe: true, music: 'mystery', sector: 21, parent: 'syrinx' }, (L, R) => {
    const C = { floor: 'gravel', wall: 'rock', ceil: 'darkrock', style: 'cave' };
    L.room(0, 0, 8, 30, 7, { ...C, n: [0, 6] }); L.start(0, 12); L.exit('syrinx', 0, 14, N, { label: 'Back through the falls', at: 'falls', kind: 'cave' });
    L.prop('stalagmite', 2.5, -8, { s: 1.4, solid: 'post', r: 0.8 }); L.spot('push', 1, -6, N); L.lamp(0, 5, 5, '#80a0ff', 20, 20);
    L.room(0, -30, 30, 30, 18, { ...C, s: [0, 6] });
    L.prop('stonetable', 0, -32, { s: 1.6, solid: 'post', r: 1.6 }); L.prop('guitar', 0, -32, { y: 1.9, rz: PI + 0.15, s: 1.8, tag: 'guitar' });
    L.emit('shaft', 0, 0, -32, { r: 2.5, h: 18 }); L.lamp(0, 6, -32, '#fff0d0', 60, 24);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; if (Math.cos(a) < 0.9) L.prop(i % 4 ? 'stalagmite' : 'crystals', Math.sin(a) * 12.5, -30 + Math.cos(a) * 12.5, { s: R.range(1, 2.5), tint: tint('#80c0ff'), solid: 'post', r: 0.6 }); }
    L.spot('guitar', 0, -28.5, N); L.lamp(0, 8, -22, '#6080c0', 30, 30);
  }),

  columbus: Z({ name: 'Columbus, Ohio', sub: 'The fastest-growing city on Earth', look: 'winter', r: 170, real: true, safe: true, music: 'stacks', sector: 0, terrain: CITY }, (L, R) => {
    cityGrid(L, 6, 36, 12, { mat: 'snowroad', walk: 'snow', h0: 15, h1: 80, styles: ['office', 'brick', 'glass'], skip: (i, j) => (i === 2 || i === 3) && j <= 2 });
    // IOI plaza: I O I
    L.tower(-30, -110, 18, 18, 260, { style: 'chrome', glow: '#4080ff', y: 0 }); L.tower(30, -110, 18, 18, 260, { style: 'chrome', glow: '#4080ff', y: 0 }); L.add('orb', { x: 0, y: 200, z: -200, r: 60, mat: 'chrome', ring: 1 });
    L.tower(0, -100, 30, 20, 30, { style: 'glass', glow: '#4080ff', y: 0 });
    L.sign('101 IOI PLAZA', 0, 12, -89.7, { w: 20, h: 3, c: '#c0d8ff', bg: '#081028' });
    L.prop('techdoor', 0, -89.6, { s: 2, tint: tint(0, 0, '#4080ff'), solid: false });
    L.exit('indent', 0, -87, S, { label: 'Enter IOI Indentured Services', need: 29, until: 31 }); L.spot('ioi', 0, -82, N); L.spot('plaza', 0, -50, N);
    L.start(0, 100); L.spot('arrive', 0, 100, N);
    L.prop('postbox', 7, -20, { a: W }); L.spot('mailbox', 5.5, -20, E); L.prop('trashcan', 7, -60); L.spot('trash', 5.5, -60, E);
    L.prop('vending', 53.5, 0, { a: W, tint: tint('#802020') }); L.spot('vend', 52, 0, E); L.sign('VEND-ALL', 54.2, 3.5, 0, { a: W, w: 5, h: 1, c: '#ff4040', bg: '#100404' });
    L.sign('THR3ADS', -54.2, 5, 24, { a: E, w: 8, h: 2, c: '#ff60c0', bg: '#100410' }); L.spot('threads', -52, 24, W);
    L.sign('THE PLUG', -54.2, 5, 72, { a: E, w: 8, h: 2, c: '#40ff80', bg: '#041008' }); L.prop('techdoor', -54.5, 72, { a: E, tint: tint(0, 0, '#40ff80'), solid: false }); L.spot('plug', -52, 72, W);
    L.npc('clerk', -53, 75, E, { name: 'Clerk' });
    L.sign('HOTEL', 54.2, 20, 120, { a: W, w: 10, h: 3, c: '#ffc060' }); L.spot('hotel', 52, 120, W); L.exit('apt', 53, 120, W, { label: 'Go up to apartment 4211' });
    for (let i = 0; i < 10; i++) { const x = (i % 2 ? 1 : -1) * R.range(14, 38), z = R.range(-40, -12); L.prop('tent', x, z, { a: R() * 6, s: 0.8, tint: tint(R.pick(['#3a4a6a', '#5a5a50', '#6a4a3a']), '#333') }); if (i % 3 === 0) { L.prop('firebarrel', x + 3, z + 2); L.fire(x + 3, 0.85, z + 2, 0.6); } }
    for (let i = 0; i < 6; i++) L.prop('charger', 7, 40 + i * 3, { a: W });
    cars(L, 10, 3.5, 10, 3.5, 90, ['cab']); cars(L, 8, -140, 51.5, -60, 51.5, ['cab', 'sedan']);
    lampsAlong(L, 0, 140, 0, -80, 7, 28, 'streetlamp', '#c0d0ff');
    L.crowd(16, 0, 20, 6, 'poor', { wander: 40 }); L.crowd(6, 0, -25, 30, 'poor');
    skyline(L, 70, 190, 600, { h0: 50, h1: 250, w0: 20, w1: 45 });
    L.emit('snow', 0, 0, 0, { amb: 1 });
  }),

  indent: Z({ name: 'IOI Indentured Services', sub: 'Indent #338645', look: 'cold', indoor: true, real: true, safe: true, music: 'ioi', sector: 0 }, (L, R) => {
    const I = { floor: 'vinyl', wall: 'clean', c: [0.85, 0.88, 0.95], ceil: 'clean', style: 'corp' };
    const room = (x, z, w, d, h, o) => { L.room(x, z, w, d, h, { ...I, ...o }); lights(L, x, z, w, d, h - 1, '#d0e0ff', 16, 12); ceilingLights(L, x, z, w, d, h); };
    room(0, 0, 20, 20, 6, { n: [0, 5] }); L.start(0, 7); door(L, 'columbus', 0, 9.6, N, 'Walk out', { model: 'techdoor', at: 'ioi', need: 31 });
    L.sign('YOUR FAST TRACK FROM DEBT TO SUCCESS!', 0, 5, -9.75, { w: 14, h: 1.2, c: '#ffffff', bg: '#103080' });
    L.prop('terminal', -6, -4, { a: E, tint: tint(0, 0, '#4080ff') }); L.prop('terminal', 6, -4, { a: W, tint: tint(0, 0, '#4080ff') });
    L.spot('intake', -4, 2, N); L.spot('test', -4.5, -4, W); L.spot('scan', 4.5, -4, E);
    L.prop('conveyor', 0, -0.5, { tint: tint(0, 0, '#4080ff'), solid: [3.2, 8, 1.3] });
    L.sign('WORK OFF YOUR FUTURE\nEvery hour counts toward freedom', 9.74, 3.4, 3.5, { a: W, w: 5, h: 2.4, art: 'corp', glow: 0.1 }); L.sign('SMILE\nProductivity is happiness', -9.74, 3.6, 3.5, { a: E, w: 5, h: 2.4, art: 'corp', glow: 0.1 });
    for (let i = 0; i < 4; i++) { L.prop('locker', -9.5, 1 + i * 1.7, { a: E, tint: tint('#8090a8') }); L.prop('schooldesk', -8.3, -7.5 + i * 2.2, { a: W }); }
    for (let i = 0; i < 3; i++) { L.prop('bench', 9.2, 1.5 + i * 2.4, { a: W }); L.npc('indent', 8.2, 1.5 + i * 2.4, W, { crowd: i, still: 1 }); }
    L.sign('INDUCTION', -6.5, 3.2, -9.75, { w: 4, h: 0.8, c: '#ffffff', bg: '#103080' }); L.sign('IOI', 6.5, 3.2, -9.75, { w: 3, h: 1.4, c: '#2040a0', glow: 0.3, font: 'wide' });
    L.prop('console', 8.8, -7, { a: W, tint: tint(0, 0, '#4080ff') });
    L.hall(0, -10, 0, -20, 5, 4, I);
    // hab block
    room(0, -40, 12, 40, 14, { s: [0, 5], n: [0, 5], e: [0, 5], w: [0, 5] });
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { const z = -22 - i * 2.7; if (Math.abs(z + 40) < 4) continue; for (let k = 0; k < 9; k++) L.prop('pod', s * 5.2, z, { y: k * 1.4, a: -s * E, solid: k === 0 }); }
    L.sign('BLOCK 05', 0, 10, -59.7, { w: 8, h: 2, c: '#2040a0', glow: 0.5 }); L.spot('hab', -3.5, -30, W); L.spot('block', 0, -40, N);
    L.crowd(8, 0, -40, 3, 'indent', { wander: 12 });
    // cafeteria
    L.hall(6, -40, 12, -40, 5, 4, I); room(24, -40, 24, 20, 6, { w: [0, 5] });
    for (let i = 0; i < 12; i++) { const x = 16.5 + (i % 4) * 4.4, z = [-44.5, -35.5, -32.4][i >> 2]; L.prop('messhall', x, z, { tint: tint('#3a5a9a'), solid: [3, 0.9, 0.8] }); if (i % 3 === 1) L.npc('indent', x + 0.5, z + 0.8, N, { st: 'sit', crowd: i }); }
    for (let i = 0; i < 4; i++) L.prop('servecounter', 17 + i * 4.4, -49, { tint: tint('#5a6a80') });
    L.sign('NUTRITION\nBalanced. Efficient. Deducted.', 23.6, 3.8, -49.74, { w: 7, h: 2.6, art: 'corp', glow: 0.1 });
    L.prop('vending', 35.3, -42, { a: W, tint: tint('#80c020') }); L.prop('vending', 35.3, -38, { a: W, tint: tint('#80c020') });
    L.prop('vending', 35.3, -40, { a: W, tint: tint('#80c020') }); L.spot('cafe', 33, -40, E); L.crowd(5, 24, -40, 8, 'indent', { wander: 2 });
    // records
    L.hall(-6, -40, -12, -40, 5, 4, I); room(-24, -40, 24, 20, 6, { e: [0, 5], wall: 'darkmetal', c: [1, 1, 1] });
    for (let i = 0; i < 16; i++) L.prop('server', -34 + (i % 8) * 2.5, i < 8 ? -48 : -32, { a: i < 8 ? S : N, tint: tint(0, 0, '#4080ff') });
    L.prop('console', -30, -40, { a: E, tint: tint(0, 0, '#ff4040') }); L.spot('records', -28, -40, W); L.prop('monitors', -35, -40, { a: E, s: 1.4 }); for (let i = 0; i < 4; i++) L.prop('server', -20 - i * 1.2, -44.5, { tint: tint(0, 0, '#4080ff') });
    // cubicles
    L.hall(0, -60, 0, -70, 5, 4, I); room(0, -88, 40, 36, 6, { s: [0, 5], floor: 'greycarpet', fc: [1, 1, 1] });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const x = -16 + i * 4.5 + (i > 3 ? 0.5 : -0.5), z = -76 - j * 6; L.prop('cubicle', x, z); if ((i + j) % 3 === 0) L.npc('indent', x, z + 0.2, N, { st: 'sit', crowd: i + j }); }
    L.spot('cube', 2, -74.5, N); L.spot('floor', 0, -72, N);
    L.sign('IOI  ▲ 412.50   GSS  ▼ 98.10   CUSTOMER SATISFACTION TARGET 8.5', 0, 4.8, -105.7, { w: 30, h: 1.2, c: '#40ff80', bg: '#000000' });
  }),

  oregon: Z({ name: 'Wallowa Mountains', sub: "Ogden Morrow's home, Oregon", look: 'oregon', r: 200, real: true, safe: true, music: 'explore', sector: 0,
    terrain: { amp: 10, scale: 120, edge: 260, ground: 'grass', alt: 'meadow', rock: 'rock', far: 'meadow', grass: 1, seed: 50, snow: 120 } }, (L, R) => {
    L.flat(0, 100, 45, 0, 30); L.flat(0, -20, 40, 6, 30); L.flat(100, 20, 42, 2, 20); L.flat(-80, 10, 12, 8, 20);
    L.path([[0, 100], [5, 50], [0, 0]], 4, 'cobble'); L.path([[5, 50], [60, 30], [66, 20]], 3, 'cobble'); L.path([[5, 50], [-80, 10]], 3);
    L.box('asphalt', 0, 130, 180, 0.1, 20, { y: 0, solid: false }); L.prop('jet', -20, 128, { a: 1.2 }); L.prop('rv', 25, 100, { a: -0.5, tint: tint('#6a4a30', '#c0a070') });
    L.start(0, 112); L.spot('tarmac', 5, 108, N); L.spot('rv', 20, 102, E);
    L.add('manor', { x: 0, y: 6, z: -35 }); L.solid(0, -38, 50, 24, 0, 30); L.solid(0, -25, 10, 3, 0, 20); L.clear(0, -35, 32);
    door(L, 'bays', 0, -23.5, S, "Enter Og's house", { c: '#4a2a18', y: 6 }); L.spot('manor', 0, -18, N); L.spot('porch', 6, -18, W);
    L.prop('grave', -80, 8); L.tree('oak', -84, 4, 1.8); L.spot('grave', -80, 11, N);
    // hedge maze
    const n = 9, cs = 6, ox = 100 - n * cs / 2, oz = 20 - n * cs / 2, seen = new Set(), walls = new Set();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { walls.add(`h${i},${j}`); walls.add(`v${i},${j}`); walls.add(`h${i},${j + 1}`); walls.add(`v${i + 1},${j}`); }
    const st = [[4, 4]]; seen.add('4,4');
    while (st.length) { const [i, j] = st[st.length - 1]; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(a + ',' + b)); if (!nb.length) { st.pop(); continue; } const [a, b] = R.pick(nb); walls.delete(a !== i ? `v${Math.max(a, i)},${j}` : `h${i},${Math.max(b, j)}`); seen.add(a + ',' + b); st.push([a, b]); }
    walls.delete('v0,4'); for (let i = 3; i < 6; i++) for (let j = 3; j < 6; j++) { if (i > 3) walls.delete(`v${i},${j}`); if (j > 3) walls.delete(`h${i},${j}`); }
    for (const k of walls) { const [i, j] = k.slice(1).split(',').map(Number); if (k[0] === 'h') L.box('hedge', ox + (i + 0.5) * cs, oz + j * cs, cs + 1, 3.2, 1.2, { y: 2 }); else L.box('hedge', ox + i * cs, oz + (j + 0.5) * cs, 1.2, 3.2, cs + 1, { y: 2 }); }
    L.add('plaza', { x: 100, y: 2, z: 20, r: 8, mat: 'paving' }); fountain(L, 100, 20, 0.7, 0.5);
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { L.prop('bench', 100 + dx * 6.4, 20 + dz * 6.4, { a: face(dx, dz, 0, 0) }); L.prop('gaslamp', 100 + dx * 7.8, 20 + dz * 4.6, { solid: 'post' }); }
    L.clear(100, 20, 40);
    L.spot('maze', 68, 20, E); L.spot('fountain', 94.5, 21, E); L.spot('sam', 99.6, 24.2, -0.6);
    forest(L, 600, ['pine', 'spruce', 'spruce', 'oak'], { r1: 330, pad: 5, s0: 1.2, s1: 2.4 });
    forest(L, 100, ['bush', 'fern'], { r1: 180 }); rocks(L, 40, { r1: 200 });
    L.emit('birds', 0, 50, 0, { n: 8 });
  }),

  bays: Z({ name: "Og's Immersion Bays", sub: 'Beneath the manor', look: 'hangar', indoor: true, safe: true, real: true, music: 'mystery', sector: 0, parent: 'oregon' }, L => {
    L.room(0, 0, 30, 50, 10, { floor: 'polished', wall: 'concrete', ceil: 'darkmetal', style: 'hangar', n: [0, 8] });
    L.start(0, 22); door(L, 'oregon', 0, 24.6, N, 'Go back outside', { model: 'techdoor', at: 'manor' });
    for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, z = 14 - (i >> 1) * 10; L.prop('habashaw', s * 10, z, { a: -s * E, s: 1.6, tint: tint(0, 0, i === 3 ? '#ffc040' : '#40c0ff') }); L.sign(String(i + 1), s * 14.7, 6, z, { a: -s * E, w: 1.5, h: 1.5, c: '#c0d8ff' }); }
    for (const s of [-1, 1]) { L.box('glow', s * 5, 0, 0.12, 0.02, 46, { y: 0, c: [0.2, 0.6, 1.2], solid: false }); L.prop('techcrate', s * 12.5, 21, { tint: tint('#405060', 0, '#40c0ff') }); }
    L.prop('monitors', 11, -22, { a: -0.5, s: 1.3 });
    L.spot('bay4', 6, 4, E); L.spot('bay7', -6, -16, W); L.spot('hall', 0, 5, N); lights(L, 0, 0, 30, 50, 8, '#c0d8ff', 30, 14);
    L.room(0, -40, 36, 30, 10, { floor: 'floor', wall: 'panel', ceil: 'wood', style: 'library', s: [0, 8] });
    for (const x of [-9, 9]) hang(L, 'chandelier', x, -40, 10, 1.5, 1.4);
    arcades(L, -17.3, -40, 14, E, 1.8); arcades(L, 17.3, -40, 14, W, 1.8); arcades(L, 0, -54.3, 16, S, 1.8);
    L.prop('delorean', -6, -40, { a: 0.5 }); L.prop('muscle', 7, -42, { a: -0.5, tint: tint('#c01010') });
    L.spot('collection', 0, -32, N); lights(L, 0, -40, 36, 30, 8, '#ffd8a0', 30, 14);
  }),

  chthonia: Z({ name: 'Chthonia', sub: 'Castle Anorak · Sector Ten', look: 'chthonia', r: 420, music: 'battle', sector: 10, rules: 'PvP · Magic & Tech', fare: 300, giant: 10, raid: [250, 150], navR: 420,
    terrain: { amp: 10, scale: 200, edge: 200, ground: 'burned', alt: 'moon', rock: 'darkrock', far: 'burned', seed: 66, tex: 4, tint: [0.8, 0.78, 0.8] } }, (L, R) => {
    L.flat(0, 0, 260, 0, 80);
    L.add('anorak', { x: 0, y: 0, z: -120 }); L.post(0, -120, 60, 0, 200);
    L.add('dome', { x: 0, y: 0, z: -120, r: 130, c: '#60a0ff', a: 0.35, tag: 'shield', hex: 1 }); L.post(0, -120, 128, -10, 200, { tag: 'shield' });
    L.prop('gate_castle', 0, -58, { s: 3, solid: false }); L.exit('foyer', 0, -52, S, { label: 'Enter Castle Anorak', kind: 'portal', need: 35 });
    L.spot('gate', 0, -45, N); L.spot('wizard', 0, -30, S);
    L.start(0, 300); L.spot('army', 0, 250, N); L.spot('front', 0, 120, N); L.spot('arena', 0, 70, S); L.spot('left', -60, 130, N); L.spot('right', 60, 130, N); L.spot('rear', 0, 180, N);
    L.exit('*map', -60, 320, 0, { label: 'Teleport terminal', kind: 'map' }); L.prop('telepad', -60, 320, { s: 5, tint: tint(0, 0, '#a080ff'), solid: false });
    L.path([[0, 60], [0, -55]], 26, 'flag');
    // clan camps behind the host, and standards lining the road
    const CLAN = ['#802020', '#204080', '#206030', '#806020', '#502070'];
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) L.prop('banner', s * 19, 215 + i * 26, { a: s * 0.4, s: 2.6, tint: tint(CLAN[(i + (s > 0 ? 2 : 0)) % 5], '#e0c060'), solid: false });
    for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * R.range(70, 260), z = R.range(290, 400); L.prop(i % 3 ? 'tent' : 'banner', x, z, { a: R() * 6, s: R.range(2, 3), tint: tint(R.pick(CLAN), '#e0c060'), solid: false }); }
    L.emit('siege', 0, 0, -120, { r: 130 });
    L.spot('raid', 250, 150, S); L.mob('sixer_g', -250, 100, 3, 30);
    rocks(L, 36, { r0: 400, r1: 640, mat: 'darkrock', s0: 8, s1: 26, sy: 0.9, if: (x, z) => Math.abs(x) > 60 || z < 0 });
    for (let i = 0; i < 4; i++) L.emit('flyby', 0, 180 + i * 40, -100, { m: i % 2 ? 'gunship' : 'xwing', r: 240 + i * 50, o: i, sp: 0.08, s: 2.5 });
    L.group('war', () => { for (let i = 0; i < 10; i++) { const a = (i % 2 ? 1 : -1) * (0.7 + (i >> 1) * 0.4), d = R.range(190, 260); L.emit('smoke', Math.sin(a) * d, 0, -120 + Math.cos(a) * d, { s: 16, c: [0.07, 0.065, 0.065] }); } });
  }),

  foyer: Z({ name: 'Castle Anorak', sub: 'The golden foyer', look: 'gilded', indoor: true, safe: true, music: 'mystery', sector: 10, parent: 'chthonia' }, L => {
    L.room(0, 0, 30, 40, 18, { floor: 'marble', fc: [0.5, 0.45, 0.4], wall: 'goldwall', ceil: 'goldwall', style: 'gilded', bare: 'n' });
    pillars(L, 0, 0, 20, 30, 18, 2, 5, 'ivory', 1);
    for (const s of [-1, 1]) L.box('blackmarble', s * 8.6, 0, 0.5, 0.015, 39, { y: 0, solid: false });
    L.box('redcarpet', 0, 2, 5, 0.03, 35, { y: 0.01, solid: false }); for (const s of [-1, 1]) L.box('gold', s * 2.6, 2, 0.15, 0.05, 35, { y: 0, solid: false });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = -11.25 + i * 7.5; L.brazier(s * 7.5, z); if (i % 2) L.prop('statue', s * 12.5, z, { a: -s * E, s: 1.2 }); else L.prop('goldpile', s * 12.5, z, { s: 1.5, solid: false }); }
    // the end wall frames the crystal door
    L.box('blackmarble', 0, -19.6, 16, 17, 0.4, { y: 0, solid: false });
    for (const s of [-1, 1]) { L.box('gold', s * 8, -19.4, 0.5, 17, 0.6, { y: 0, solid: false }); L.prop('banner', s * 11, -19.3, { s: 1.8, y: 3, tint: tint('#1a1a24', '#c0c8d8'), solid: false }); L.prop('crystals', s * 6.6, -18.6, { s: 1.6, tint: tint('#2a4a80'), solid: false }); L.prop('statue', s * 12.5, -18, { s: 1.3 }); }
    L.box('gold', 0, -19.4, 16.5, 0.5, 0.6, { y: 16.8, solid: false });
    for (const z of [-4, 10]) hang(L, 'chandelier', 0, z, 18, 4, 2.4);
    L.start(0, 16); L.prop('gate_crystal', 0, -18.2, { s: 2, anim: 'open', tag: 'gate3' }); L.emit('portal', 0, 5.6, -18.5, { a: 0, c: '#90b0ff', r: 3.2, tag: 'stars' }); L.exit('chthonia', 0, 19, N, { label: 'Return to the battlefield', at: 'gate' });
    L.spot('door', 0, -14, N); L.spot('k1', -2.5, -15.5, N); L.spot('k2', 2.5, -15.5, N);
    lights(L, 0, 0, 30, 40, 12, '#ffe0b0', 25, 15); L.lamp(0, 6, -13, '#a0d0ff', 40, 22);
  }),

  crater: Z({ name: 'The Crater', sub: 'What remains of Chthonia', look: 'crater', r: 120, music: 'sad', sector: 10, story: true,
    terrain: { amp: 1, scale: 30, ground: 'burned', alt: 'gravel', rock: 'darkrock', far: 'burned', fn: (x, z) => Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 70) * 2.5 } }, (L, R) => {
    L.start(0, 50); L.prop('gate_crystal', 0, -30, { y: 12, s: 2, solid: false }); L.emit('portal', 0, 17, -30, { a: 0, c: '#a0d0ff', r: 3 });
    L.spot('door', 0, -27.5, N, { y: 13 }); L.spot('base', 0, 4, N);
    for (let i = 0; i < 60; i++) L.prop('bones', R.range(-60, 60), R.range(-60, 60), { s: R.range(1, 2.5), a: R() * 6, solid: false });
    L.scatter(30, (x, z) => L.rock(x, z, R.range(1, 4), { mat: 'darkrock' }), { box: [-65, -65, 65, 65], if: (x, z) => Math.abs(x) > 12 });
    L.emit('ash', 0, 0, 0, { amb: 1 }); L.lamp(0, 16, -26, '#a0d0ff', 60, 30);
  }),

  third: Z({ name: 'The Third Gate', sub: 'Beat the high score or be destroyed', look: 'void', r: 40, void: true, safe: true, music: 'mystery', sector: 10, story: true }, L => {
    L.cyl('blackmarble', 0, 0, 16, 1, { y: -1, seg: 48 }); L.add('ring', { x: 0, y: 0.05, z: 0, r: 15.5, c: '#6080ff' });
    L.start(0, 10, N, 0); L.prop('arcade', 0, -6, { y: 0, s: 1.3, tint: tint('#101830', '#40a0ff') });
    L.sign('JDH  728,329', 0, 6, -8, { w: 10, h: 2, c: '#60a0ff', glow: 2, font: 'mono' });
    L.spot('tempest', 0, -4, N, { y: 0 }); L.spot('side', 5, 0, W, { y: 0 }); L.lamp(0, 6, 0, '#6080ff', 60, 30);
  }),

  grail: Z({ name: 'The Misty Kingdom', sub: 'A Flicksync of 1975', look: 'fog', r: 110, music: 'explore', sector: 10, story: true,
    terrain: { amp: 6, scale: 60, edge: 40, ground: 'grass', alt: 'mud', rock: 'moss', far: 'meadow', grass: 1, seed: 75 } }, (L, R) => {
    L.flat(0, 70, 12); L.flat(0, 10, 25, 0); L.flat(0, -70, 25, 4); L.path([[0, 70], [8, 40], [0, 10], [-6, -30], [0, -60]], 4, 'mud');
    L.start(0, 75); L.spot('patsy', 2, 68, N); L.spot('village', 0, 10, N); L.spot('ni', 0, -55, N);
    ring(6, 18, (x, z, a, i) => { if (i % 3) L.house(x, 10 + z, 7, 6, 4, { a: a + PI, wall: 'stonewall', style: 'medieval', rc: [1.4, 1.1, 0.6] }); });
    L.prop('well', 6, 8, { solid: 'post', r: 1.1 }); L.crowd(6, 0, 12, 8, 'peasant');
    L.wall(-30, -85, 30, -85, 16, { crenel: 1, t: 4, y: 3 }); L.keepT(-30, -85, 6, 26, { y: 3 }); L.keepT(30, -85, 6, 26, { y: 3 }); L.keepT(0, -100, 8, 40, { y: 3 });
    L.prop('gate_castle', 0, -82.5, { y: 4, solid: false }); L.spot('castle', 0, -78, N);
    forest(L, 300, ['oak', 'bare', 'pine'], { r1: 200, pad: 4, s0: 1, s1: 1.8 }); rocks(L, 40, { r1: 120, mat: 'moss' });
  }),

  office: Z({ name: "Halliday's Office", sub: 'The heart of the OASIS', look: 'room', indoor: true, safe: true, music: 'mystery', sector: 10, story: true }, (L, R) => {
    L.room(0, 0, 36, 36, 9, { floor: 'floor', wall: 'wood', c: [0.8, 0.7, 0.6], ceil: 'wood', cc: [0.6, 0.5, 0.4], style: 'library', n: [0, 5] });
    L.start(0, 15);
    const cases = ['#c8bca0', '#a8a8a4', '#8a7a60', '#d0ccc0'], screens = ['#40ff60', '#ffb040', '#80c0ff', '#e0e0e0'];
    const bank = (n, r, gap, o) => ring(n, r, (x, z, a, i) => {
      if (Math.abs(x) < gap || (o === 1 && Math.abs(z) < 1.5)) return;
      const m = o === 0 && i % 5 === 2 ? 'mainframe' : ['compbank', 'compbank2', 'compbank3'][(i + o) % 3];
      L.prop(m, x, z, { a: a + PI, tint: tint(cases[(i + o) % 4], 0, screens[(i + o * 2) % 4]) });
    }, 0.1 * o);
    bank(32, 14.5, 3.6, 0); bank(26, 11.6, 3.4, 1); bank(18, 8.8, 3.6, 2);
    for (let i = 0; i < 12; i++) { const u = -14.85 + i * 2.7; L.prop('bookwall', -17.5, u, { a: E }); L.prop('bookwall', 17.5, u, { a: W }); if (Math.abs(u) > 4) { L.prop('bookwall', u, -17.5); L.prop('bookwall', u, 17.5, { a: N }); } }
    L.add('plaza', { x: 0, y: -0.02, z: 0, r: 6.5, mat: 'redcarpet' }); L.add('plaza', { x: 0, y: -0.03, z: 0, r: 6.8, mat: 'gold' });
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; hang(L, 'chandelier', Math.sin(a) * 10, Math.cos(a) * 10, 9, 1.2, 1.3); }
    L.emit('motes', 0, 1, -8, { c: 'gold', r: 1.2 });
    L.prop('imsai', -3, -3, { a: 0.5 }); L.prop('tv', 3, -3, { a: -0.5 }); L.prop('atari', 2.6, -2.2, { a: -0.5, solid: false });
    L.prop('pedestal', 0, -8); L.prop('egg', 0, -8, { y: 1.6, s: 1.3, tag: 'egg', spin: 1 }); L.lamp(0, 3, -8, '#c0d8ff', 20, 12);
    L.spot('imsai', -2.2, -1.6, N); L.spot('atari', 2.2, -1.2, N); L.spot('egg', 0, -6, N); L.spot('center', 0, 3, N);
    lights(L, 0, 0, 36, 36, 7, '#ffd8a8', 30, 14);
    L.room(0, -26, 16, 16, 6, { floor: 'redcarpet', wall: 'panel', ceil: 'wood', style: 'library', s: [0, 5] });
    L.prop('fireplace', 0, -33.4); L.fire(0, 0.2, -33.3, 0.7); L.sign('', 0, 3.7, -33.7, { w: 3.6, h: 2.7, art: 'dragon', glow: 0.05 });
    L.prop('chalice', 0.8, -33.3, { y: 1.9 }); L.prop('rug', 0, -29.5, { s: 1.6, tint: tint('#2a1a40', '#b09040'), solid: false }); L.prop('sidetable', 5.2, -23); L.prop('candelabra', -6.5, -20); L.prop('candelabra', 6.5, -31.5); L.prop('armchair', -4.5, -22.5, { a: 2.4, tint: tint('#203a28') }); L.prop('clutter', 2.5, -32.5, { solid: false }); hang(L, 'chandelier', 0, -26, 6, 0, 0.9); L.prop('roundtable', -5, -31); L.prop('potion', -5.2, -30.9, { y: 0.99, s: 1.5, solid: false }); L.prop('orb', -4.8, -31.2, { y: 0.95, solid: false }); L.prop('book', -4, -26.8, { y: 0.85, rx: PI / 2, solid: false }); L.prop('desk', -4, -27, { a: E }); L.prop('cauldron', 5, -30); L.prop('armchair', 4, -24, { a: -2.4, tint: tint('#501818') });
    for (let i = 0; i < 5; i++) { L.prop('bookshelf', -7.6, -32 + i * 1.3 + (i > 2 ? 6 : 0), { a: E }); L.prop('bookshelf', 7.6, -28 + i * 1.3, { a: W }); }
    L.prop('bigbutton', 0, -26, { tag: 'button' });
    L.spot('study', 0, -22.5, N); L.spot('anorak', -2, -29, 0.4); L.spot('button', 0, -24.5, N); L.lamp(0, 5, -26, '#ffc080', 20, 16);
  }),

  dream: Z({ name: 'A Restless Dream', sub: 'Paper armour, a toy sword, a glass egg', look: 'dream', r: 80, music: 'sad', sector: 0, story: true,
    terrain: { amp: 3, scale: 40, edge: 50, ground: 'burned', alt: 'dirt', rock: 'darkrock', far: 'burned', seed: 9 } }, (L, R) => {
    L.flat(0, 0, 40, 0); L.start(0, 30); L.prop('pedestal', 0, -20, { s: 2 }); L.prop('egg', 0, -20, { y: 3.2, s: 3, spin: 1 }); L.lamp(0, 5, -18, '#ffd080', 60, 30);
    L.spot('egg', 0, -15, N); L.spot('mid', 0, 5, N);
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.28; L.prop('monolith', Math.sin(a) * 45, Math.cos(a) * 45, { a, s: R.range(2, 4) }); }
    L.add('anorak', { x: 0, y: 0, z: -400 });
  }),
};
