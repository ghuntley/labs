// Level Two: Neonoir, Falco, Archaide, Frobozz and the Second Gate.
import { PI, N, S, E, W, face, tint, ring, arcades, posters, forest, rocks, lights, ceilingLights, pillars, street, lampsAlong, cars, camp, portal, door, telepad, board, vendor, kiosk, cabinet, skyline, cityGrid, arcTint, casement, hang, screen } from './build.js';
const Z = (meta, build) => [meta, build];
const NEON = ['#ff2a90', '#20d0ff', '#a040ff', '#ffb020', '#20ff90'];
const CITY = { amp: 0, ground: 'asphalt', alt: 'asphalt', rock: 'concrete', far: 'concrete' };

export const ACT2 = {
  goonies: Z({ name: 'Goondocks', sub: 'Astoria, Oregon · a co-op quest', look: 'frobozz', r: 130, music: 'explore', sector: 20, rules: 'Co-op', fare: 80,
    terrain: { amp: 6, scale: 70, ground: 'grass', alt: 'sand', rock: 'moss', far: 'meadow', grass: 0.6, seed: 12, water: -3, fn: (x, z) => (z < -20 ? (z + 20) * 0.15 : 0) } }, (L, R) => {
    L.flat(0, 70, 30, 4, 25); L.flat(0, -40, 30, -1.5, 20); L.path([[0, 70], [10, 20], [0, -30]], 4);
    L.start(0, 85); telepad(L, 8, 90);
    L.house(-14, 70, 12, 10, 7, { a: E, wall: 'clapboard', c: [0.8, 0.9, 1.1], floors: 2 }); L.house(16, 60, 10, 9, 6, { a: W, wall: 'siding', c: [1.1, 0.9, 0.7] });
    L.spot('house', -5, 70, W); L.spot('map', 6, 50, N);
    L.house(30, 10, 16, 10, 5, { a: W, wall: 'oldwood', style: 'medieval', lit: 0.8 }); L.sign('LIGHTHOUSE LOUNGE', 24.8, L.y(30, 10) + 4.3, 10, { a: W, w: 7, h: 1, c: '#ff5030', bg: '#100808' });
    L.spot('lounge', 20, 10, E); L.mob('thug', 12, 12, 4, 6);
    L.keepT(-60, -10, 4, 26, { mat: 'whitestone', glow: '#ffe0a0' });
    // pirate cove
    L.add('galleon', { x: 0, y: -3, z: -85, a: 0.4 }); L.box('planks', 0, -62, 5, 0.4, 30, { y: -1.6 });
    L.prop('goldpile', 0, -74, { y: -1.2, s: 2, solid: false }); L.prop('chest', 1.5, -70, { y: -1.2 }); L.prop('chest', -1.5, -68, { y: -1.2, a: 0.5 });
    L.spot('cove', 0, -40, N); L.spot('treasure', 0, -70, N, { maxY: 0 });
    L.mob('skeleton', 0, -40, 5, 12); L.mob('bat', -30, -30, 3, 8);
    for (let i = 0; i < 14; i++) { const a = PI * 0.6 + i / 13 * PI * 0.8; L.rock(Math.sin(a) * 75, -50 + Math.cos(a) * 75, R.range(14, 24), { sy: 1.6, y: -6 }); }
    forest(L, 200, ['pine', 'spruce'], { r1: 200, pad: 4, s0: 1.2, s1: 2.2, if: (x, z) => z > 0 });
    rocks(L, 30, { r1: 120, mat: 'moss', if: (x, z) => z > -30 });
  }),

  neonoir: Z({ name: 'Neonoir', sub: 'A city that never sees the sun · Sector Sixteen', look: 'neon', r: 170, music: 'club', sector: 16, rules: 'PvP · Magic & Tech', fare: 150, hub: true, raid: [0, 110], terrain: { ...CITY, ground: 'wetroad', alt: 'wetroad' } }, (L, R) => {
    cityGrid(L, 6, 36, 12, { mat: 'wetroad', h0: 30, h1: 140, styles: ['neon', 'neon', 'glass'], glow: NEON, skip: (i, j) => (i === 2 || i === 3) && (j === 2 || j === 3 || j === 4 || j === 5) });
    L.box('polished', 0, 0, 84, 0.2, 84, { y: 0, solid: false });
    L.add('globe', { x: 0, y: 48, z: 0, r: 30 });
    for (let i = 0; i < 40; i++) { const a = i * 0.16, r = 14; L.box('glass', Math.sin(a) * r, Math.cos(a) * r, 4, 0.3, 1.6, { y: i * 0.45, a: a + PI / 2, solid: false }); }
    L.cyl('chrome', 0, 0, 3, 20); L.emit('motes', 0, 0, 8, { c: 'cyan', r: 3 });
    L.exit('globe', 0, 17, S, { label: 'Climb the crystal stairs', kind: 'portal' }); L.prop('telepad', 0, 17, { tint: tint(0, 0, '#ff40c0'), solid: false });
    L.sign('THE DISTRACTED GLOBE', 0, 14, 34, { w: 30, h: 4, c: '#ff50c0' });
    L.spot('stairs', 0, 22, N); L.npc('doorman', 3, 18, S, { name: 'Doorman' });
    L.start(0, 60); L.spot('curb', 14, 56, W); L.prop('delorean', 18, 56, { a: -0.3, tag: 'delorean' });
    telepad(L, -14, 60); kiosk(L, -20, 50, E); board(L, 26, 44, -0.5);
    L.spot('raid', 0, 110, N); L.add('plaza', { x: 0, y: 0.2, z: 110, r: 26, mat: 'darkmetal' });
    for (let i = 0; i < 40; i++) { const k = R.int(7) * 48 - 144, t = R.range(-130, 130), v = R() < 0.5; const txt = R.pick(['NOODLES', 'HOTEL', 'SYNTH', 'BAR 88', 'CHROME', 'ARCADE', 'RAMEN', 'NEON', 'CLUB', 'DATA']); if (Math.abs(k) < 50 && t > -50) continue; L.sign(txt, v ? k + 6.5 : t, R.range(5, 14), v ? t : k + 6.5, { a: v ? W : N, w: 6, h: 1.6, c: R.pick(NEON), bg: '#08040c', glow: 2 }); }
    cars(L, 8, -100, -44, -60, -44, ['spinner', 'cab', 'muscle']); cars(L, 6, 60, 44, 130, 44, ['spinner', 'cab']);
    L.mob('ganger', -96, 0, 4, 8); L.mob('ganger', 96, -48, 4, 8); L.mob('drone', 0, -96, 4, 8); L.mob('ganger', -48, -96, 3, 8);
    L.spot('alley', -96, 20, N); L.crowd(20, 0, 30, 30, 'punk');
    skyline(L, 80, 190, 600, { h0: 80, h1: 350, w0: 25, w1: 50, style: 'neon', glow: NEON });
    for (let i = 0; i < 16; i++) L.emit('flyby', 0, 25 + i * 8, 0, { m: 'spinner', r: 70 + i * 12, o: i * 1.7, sp: 0.1 + R() * 0.08 });
    L.emit('rain', 0, 0, 0, { amb: 1 });
  }),

  globe: Z({ name: 'The Distracted Globe', sub: "Og's zero-gravity nightclub", look: 'club', indoor: true, music: 'club', sector: 16, parent: 'neonoir', zeroG: true }, (L, R) => {
    L.room(0, 0, 60, 60, 30, { floor: 'blackmarble', wall: 'darkmetal', ceil: 'darkmetal', style: 'club' });
    L.add('dancefloor', { x: 0, y: 0.02, z: 0, w: 30 });
    L.start(0, 25); L.exit('neonoir', 0, 28, N, { label: 'Leave the club', at: 'stairs', kind: 'portal' }); L.prop('telepad', 0, 28, { tint: tint(0, 0, '#ff40c0'), solid: false });
    L.box('darkmetal', 0, -22, 14, 1.5, 8, { y: 0 }); L.prop('djbooth', 0, -20, { y: 1.5, s: 1.5, tint: tint(0, 0, '#ff40c0') });
    for (const s of [-1, 1]) { L.prop('speaker', s * 10, -24, { s: 2.5 }); L.prop('speaker', s * 14, -24, { s: 2 }); }
    L.sign("DON'T PANIC", 0, 14, -29.5, { w: 20, h: 4, c: '#40e0ff', glow: 2 }); L.sign('HAPPY 73RD, OG', 0, 20, -29.5, { w: 22, h: 3, c: '#ff50c0', glow: 2 });
    L.spot('dj', 0, -22.5, S, { maxY: 3 }); L.spot('stage', 0, -15, N);
    L.prop('bar', -24, 0, { a: E, s: 1.5, tint: tint(0, 0, '#40c0ff'), solid: [7.5, 1.4, 1.7] }); L.npc('klingon', -25.6, 0, E, { name: 'Klingon bartender' }); L.spot('bar', -21, 2, W);
    L.spot('floor', 0, 0, N); L.spot('art3mis', 8, 8, W); L.spot('aech', -8, 10, E); L.spot('breach', 26, -10, W);
    for (let i = 0; i < 24; i++) { const a = R() * 6.28, d = R.range(3, 14); L.npc(R.pick(['punk', 'adventurer', 'civ']), Math.sin(a) * d, Math.cos(a) * d, R() * 6, { pose: 'dance', crowd: i }); }
    for (let i = 0; i < 14; i++) { const a = R() * 6.28, d = R.range(4, 20); L.npc(R.pick(['punk', 'adventurer']), Math.sin(a) * d, Math.cos(a) * d, R() * 6, { pose: 'dance', y: R.range(6, 18), crowd: i, orbit: 1 }); }
    L.add('orb', { x: 0, y: 22, z: 0, r: 2.5, mat: 'chrome', spin: 1 });
    [[-12, -12, '#ff30c0'], [12, -12, '#30c0ff'], [-12, 12, '#8040ff'], [12, 12, '#30ff90'], [0, 0, '#ff8040']].forEach(([x, z, c]) => L.lamp(x, 8, z, c, 90, 30));
    L.emit('lasers', 0, 28, 0);
  }),

  apt: Z({ name: 'Apartment 4211', sub: 'Columbus, Ohio', look: 'cold', indoor: true, real: true, safe: true, music: 'stacks', sector: 0 }, L => {
    L.room(0, 0, 12, 12, 5, { floor: 'cfloor', wall: 'concrete', ceil: 'concrete', style: 'bunker' });
    L.start(0, 4.5); L.prop('techdoor', 0, 5.6, { a: N, tint: tint(0, 0, '#ff3020'), solid: false });
    L.sign('', 0, 2.4, -5.76, { w: 5.6, h: 2.8, art: 'blackout', glow: 0.02 });
    L.prop('weights', -3.4, -0.6, { a: 0.4 }); L.prop('pizzaboxes', -4.2, -1.9, { a: 0.3, solid: false }); L.prop('clutter', 4.6, 4.6, { a: 3, solid: false }); L.prop('pizzaboxes', 2.2, -5.2, { solid: false });
    L.prop('monitors', 3.9, -5.3, { s: 0.8 }); L.box('greycarpet', 0, -1, 4.5, 0.02, 4.5, { y: 0, solid: false });
    posters(L, ['BLADE RUNNER', 'TRON'], -5.76, 2.2, -3.6, E, 1.3);
    L.prop('rig', 0, -1, { tint: tint(0, 0, '#40c0ff'), solid: false }); L.prop('bed', -5, -3.8, { tint: tint('#404850') });
    L.prop('console', 4.8, -3, { a: W, tint: tint(0, 0, '#40c0ff') }); L.prop('server', 5.2, 0, { a: W, tint: tint(0, 0, '#40c0ff') }); L.prop('server', 5.2, 1, { a: W, tint: tint(0, 0, '#40ff80') });
    L.prop('fridge', -5.3, 4.6, { a: E }); L.prop('counter', -5.4, 2.6, { a: E, tint: tint('#606870') });
    L.prop('holo', 3, 3, { tint: tint(0, 0, '#40c0ff') }); L.emit('holo', 3, 0.7, 3, { c: 'cyan' });
    L.spot('rig', 0, -1, S); L.exit('columbus', 0, 5, N, { label: 'Go down to the street', at: 'hotel' }); L.spot('max', 3, 1.6, S); L.spot('door', 0, 4, S); L.spot('window', 0, -4.5, N); L.spot('desk', 3.5, -3, E);
    L.lamp(0, 4.2, 0, '#c0d8ff', 18, 14); L.lamp(3, 1.5, 3, '#40c0ff', 6, 6); ceilingLights(L, 0, 0, 12, 12, 5);
  }),

  falco: Z({ name: 'Falco', sub: "Parzival's asteroid stronghold · Sector Fourteen", look: 'space', r: 110, safe: true, music: 'mystery', sector: 14, rules: 'Private', fare: 0,
    terrain: { amp: 8, scale: 50, edge: 40, ground: 'moon', alt: 'gravel', rock: 'darkrock', far: 'moon', seed: 5 } }, (L, R) => {
    L.flat(0, 0, 60, 0, 20);
    L.add('plaza', { x: 0, y: 0, z: 0, r: 60, mat: 'polished' }); L.add('dome', { x: 0, y: 0, z: 0, r: 62, c: '#60a0ff', a: 0.12 });
    L.start(0, 10); telepad(L, 8, 14);
    // the ribs of the stronghold
    for (let i = 0; i < 6; i++) { const z = -42 + i * 16, r = Math.sqrt(60 * 60 - z * z); L.add('rib', { x: 0, y: 0, z, r, h: r * 0.75, th: 0.8, glow: [0.3, 0.9, 2.2] }); }
    L.add('ring', { x: 0, y: 0.08, z: 0, r: 59, c: '#2050a0' });
    // command centre
    L.add('plaza', { x: 0, y: 0.02, z: -20, r: 11, mat: 'darkmetal' }); L.add('ring', { x: 0, y: 0.08, z: -20, r: 11, c: '#1a4a90' });
    ring(9, 7, (x, z, a) => { if (z < 3) L.prop('console', x, -20 + z, { a: a + PI, tint: tint(0, 0, '#40c0ff') }); });
    for (const s of [-1, 1]) { L.prop('monitors', s * 6.5, -31.5, { a: -s * 0.35, s: 1.3 }); L.prop('server', s * 11.5, -22, { a: -s * E, tint: tint(0, 0, '#40c0ff') }); L.prop('server', s * 11.5, -23.2, { a: -s * E, tint: tint(0, 0, '#40c0ff') }); }
    L.prop('holo', 0, -20, { s: 2, tint: tint(0, 0, '#40c0ff') }); L.emit('holo', 0, 1.4, -20, { c: 'cyan', s: 3 });
    screen(L, 'PARZIVAL-TV', -17, 7, -33, { a: 0.5, w: 12, h: 6.75, c: '#ffb020', bg: '#101830', art: 'tv', glow: 0.5 }); screen(L, 'ART3MIVISION', 17, 7, -33, { a: -0.5, w: 12, h: 6.75, c: '#ff40a0', bg: '#301028', art: 'tv', glow: 0.5 });
    L.spot('command', 0, -15, N); L.spot('tv', -10, -25, N); L.spot('mail', 5, -18, N); L.prop('terminal', 6.5, -17, { a: W, tint: tint(0, 0, '#ffc040') });
    board(L, 0, -34, S); L.lamp(0, 6, -20, '#60a0ff', 40, 24);
    // armoury
    L.box('darkmetal', -32, 2, 1, 6, 26, { y: 0 }); L.box('glow', -31.45, 2, 0.06, 0.1, 26, { y: 5.6, c: [2.4, 1.4, 0.4], solid: false }); L.box('steel', -28, 2, 8, 0.03, 26, { y: 0.04, solid: false });
    for (const z of [-11, 15]) L.box('darkmetal', -29, z, 6, 6, 0.8, { y: 0 });
    for (let i = 0; i <= 6; i++) { const z = -11 + i * 26 / 6; L.box('steel', -27.2, z, 0.3, 6.4, 0.3, { y: 0 }); L.box('darkmetal', -29.5, z, 5, 0.4, 0.4, { y: 6, solid: false }); if (i < 6) L.box('glow', -29.5, z + 2.17, 2.5, 0.05, 0.3, { y: 5.9, c: [2, 1.5, 1], solid: false }); }
    L.box('darkmetal', -29.5, 2, 5.4, 0.3, 26.8, { y: 6.4, solid: false });
    for (let i = 0; i < 4; i++) L.prop('weaponrack', -31, -6 + i * 2.6, { a: E, s: 1.3 });
    ['#a0a8b8', '#c8a040', '#802020'].forEach((c, i) => L.prop('armour', -30.6, 4.5 + i * 2.2, { a: E, s: 1.1, tint: tint(c, 0, '#40c0ff') }));
    L.prop('trophycase', -31, -9.2, { a: E, s: 1.3 }); kiosk(L, -30.8, 12.5, E);
    [['crownitem', -8], ['gem', 8]].forEach(([m, z]) => { L.prop('vitrine', -24, z, { tint: tint(0, 0, '#ffc060') }); L.prop(m, -24, z, { y: 1.3, s: 1.6, spin: 1, solid: false }); });
    L.spot('armory', -26, 0, W); L.sign('ARMOURY', -31.45, 4.4, 0, { a: E, w: 6, h: 1.2, c: '#ffc060' }); L.lamp(-26, 5, 0, '#ffc080', 30, 16);
    // hangar
    L.add('plaza', { x: 30, y: 0.02, z: -10, r: 15, mat: 'darkmetal' }); L.add('ring', { x: 30, y: 0.08, z: -10, r: 14, c: '#a06010' }); L.add('plaza', { x: 34, y: 0.02, z: 22, r: 8, mat: 'darkmetal' }); L.add('ring', { x: 34, y: 0.08, z: 22, r: 7.5, c: '#a06010' });
    L.prop('vonnegut', 30, -10, { y: 5, a: -0.6, solid: [8, 16, 8] }); L.prop('xwing', 34, 22, { y: 1.8, a: -1.2, solid: [8, 10, 3] }); L.prop('delorean', 18, 26, { a: -0.5 });
    for (let i = 0; i < 6; i++) L.prop('techcrate', 44 + (i % 2) * 1.6, 4 + (i >> 1) * 1.4, { tint: tint('#405060', 0, '#40c0ff') });
    for (let i = 0; i < 3; i++) L.prop('techcrate', 22 + i * 1.7, -27, { a: 0.3, tint: tint('#605040', 0, '#ffb040') });
    for (const [x, z] of [[46, -14], [40, -28], [46, 24]]) { L.box('darkmetal', x, z, 1, 12, 1, { y: 0 }); L.box('glow', x, z, 1.6, 0.5, 1.6, { y: 12, c: [2, 2.2, 2.6], solid: false }); }
    L.spot('hangar', 18, -4, E); L.lamp(28, 12, 0, '#a0c0ff', 80, 40);
    // a place to sit out the long evenings
    L.prop('rug', -6, 22, { s: 2.2, y: 0.05, tint: tint('#1a2440', '#806030'), solid: false }); L.prop('couch', -6, 25, { a: N, tint: tint('#4a3a30') }); L.prop('coffeetable', -6, 22.5); L.prop('armchair', -9.5, 22, { a: E, tint: tint('#4a3a30') });
    portal(L, 'archaide', -20, 36, PI * 0.8, 'Stargate to Sector Seven', '#4080ff', { need: 21 });
    rocks(L, 60, { r0: 68, r1: 200, mat: 'darkrock', s0: 2, s1: 10 });
    for (let i = 0; i < 10; i++) L.add('asteroid', { x: R.range(-900, 900), y: R.range(150, 500), z: R.range(-1200, -700), s: R.range(20, 70) });
  }),

  tokusatsu: Z({ name: 'Tokusatsu', sub: 'Shodai Urutoraman, 1966 · Sector Twenty-Two', look: 'kaiju', r: 260, music: 'battle', sector: 22, rules: 'Giant zone', fare: 200, giant: 8, raid: [0, -60], terrain: CITY }, (L, R) => {
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const x = i * 36, z = j * 36; if (Math.hypot(x, z + 60) < 90 || Math.hypot(x, z - 150) < 50 || (Math.abs(x) < 40 && z > 0 && z < 160) || Math.hypot(x, z) > 250) continue;
      L.tower(x, z, R.range(16, 24), R.range(16, 24), R.range(15, 60), { y: 0, style: R.pick(['office', 'office', 'brick']) });
    }
    for (let i = -6; i < 6; i++) { street(L, i * 36 + 18, -234, i * 36 + 18, 234, 10, 'asphalt', 36); street(L, -234, i * 36 + 18, 234, i * 36 + 18, 10, 'asphalt', 36); }
    L.keepT(150, -150, 8, 160, { mat: 'redsiding', glow: '#ff4020' });
    L.start(0, 160); L.spot('meet', 0, 130, S); L.spot('arena', 0, -60, S); L.spot('edge', 0, 40, N);
    L.exit('*map', 30, 170, 0, { label: 'Teleport terminal', kind: 'map' }); L.prop('telepad', 30, 170, { s: 4, tint: tint(0, 0, '#ff4040'), solid: false });
    L.mob('kaiju_s', -150, 60, 2, 20); L.mob('kaiju_s', 150, 80, 2, 20);
    skyline(L, 60, 280, 600, { h0: 30, h1: 120, style: 'office' });
    for (let i = 0; i < 8; i++) L.emit('smoke', R.range(-200, 200), 20, R.range(-250, -100), { s: 14 });
  }),

  archaide: Z({ name: 'Archaide', sub: 'The arcade planet · Sector Seven', look: 'vector', r: 150, safe: true, music: 'arcade', sector: 7, rules: 'Chaos zone', fare: 150,
    terrain: { amp: 0, ground: 'vector', alt: 'vector', rock: 'vector', far: 'vector' } }, (L, R) => {
    L.start(0, 60); telepad(L, 10, 64);
    L.add('vtube', { x: 0, y: 0, z: -20, r: 8, h: 30 }); L.post(0, -20, 8, 0, 30);
    L.exit('arcade', 0, -10, S, { label: 'Descend into the underground arcade', kind: 'portal' }); L.spot('tube', 0, -6, N);
    L.sign("ALADDIN'S CASTLE", 0, 36, -20, { w: 30, h: 5, c: '#40ff80', glow: 2, two: 1 });
    L.scatter(40, (x, z) => L.add('vshape', { x, y: 0, z, s: R.range(3, 10), kind: R.int(3), a: R() * 6 }), { r0: 30, r1: 200, any: true, if: (x, z) => Math.abs(x) > 15 });
    for (const it of L.items) if (it.k === 'vshape') L.post(it.x, it.z, it.s * 0.8, 0, it.s);
    L.add('vshape', { x: -200, y: 150, z: -500, s: 120, kind: 3 });
    L.crowd(8, 0, 20, 20, 'adventurer');
  }),

  arcade: Z({ name: 'Happytime Pizza', sub: 'Beneath Archaide', look: 'arcade', indoor: true, safe: true, music: 'arcade', sector: 7, parent: 'archaide' }, (L, R) => {
    const A = { floor: 'cosmic', wall: 'darkmetal', ceil: 'darkmetal', style: 'arcade' };
    L.room(0, 0, 50, 60, 8, { ...A, n: [0, 8] });
    L.start(0, 26); L.exit('archaide', 0, 29, N, { label: 'Back to the surface', at: 'tube', kind: 'portal' }); L.prop('telepad', 0, 28.5, { tint: tint(0, 0, '#40ff60'), solid: false });
    for (let r = 0; r < 4; r++) for (const s of [-1, 1]) { const z = 16 - r * 11; arcades(L, s * 14, z, 12, S, 1.1); arcades(L, s * 14, z - 1, 12, N, 1.1); L.lamp(s * 14, 4, z + 4, NEON[(r + (s > 0 ? 1 : 0)) % 5], 30, 18); }
    arcades(L, -24.3, 0, 30, E, 1.6); arcades(L, 24.3, 0, 30, W, 1.6);
    cabinet(L, 'joust', -5, 20, E, 'Joust', 'joustcab'); cabinet(L, 'galaga', -5, 18, E, 'Galaga'); cabinet(L, 'tempest', 5, 20, W, 'Tempest'); cabinet(L, 'robotron', 5, 18, W, 'Robotron');
    // museum
    L.prop('statue', -14, -24, { s: 1.3 }); L.prop('mainframe', -20, -28); L.prop('mainframe', -22, -28); L.prop('tv', -8, -28.5); L.prop('compbank', -17.5, -28.8, { tint: tint('#c8bca0', 0, '#40ff60') }); L.prop('compbank2', -10.8, -28.8, { tint: tint('#a0a0a0', 0, '#ffb040') }); L.prop('rope', -14, -22.4, { s: 1.2 }); L.sign('GSS MUSEUM\nTennis for Two 1958 · Spacewar! 1962', -14, 6, -29.7, { w: 12, h: 2, c: '#ffd080' });
    L.spot('museum', -14, -21, N); L.spot('aisle', 0, 0, N); lights(L, 0, 0, 10, 60, 6, '#c0a0ff', 20, 15);
    L.crowd(16, 0, 0, 20, 'adventurer');
    L.hall(0, -30, 0, -36, 8, 6, A);
    L.room(0, -50, 36, 28, 6, { floor: 'checker', fc: [0.6, 0.55, 0.5], wall: 'brick', ceil: 'panel', s: [0, 8], style: 'retro' });
    L.sign('HAPPYTIME PIZZA', 0, 4.8, -63.7, { w: 12, h: 1.6, c: '#ff4030', glow: 2 });
    L.prop('servecounter', -10, -62.6, { tint: tint('#a02020') }); L.prop('servecounter', -14.4, -62.6, { tint: tint('#a02020') }); L.npc('cook', -6.8, -61, S, { name: 'Pizza cook' });
    L.sign('MENU\nCHEESE SLICE|1.25\nPEPPERONI|8.95\nPITCHER OF SODA|2.50\nFOUR TOKENS|1.00', -12, 4.3, -63.7, { w: 5, h: 2.6, art: 'menu', glow: 0.1 });
    for (let i = 0; i < 5; i++) { L.prop('booth', -16.8, -40 - i * 3.6, { a: E, tint: tint('#a01818') }); L.prop('pizza', -16.8, -40 - i * 3.6, { y: 0.8, solid: false }); hang(L, 'pendant', -16.6, -40 - i * 3.6, 6, 2.2, 1.2, '#a02020'); }
    for (let i = 0; i < 4; i++) { L.prop('booth', 8, -42 - i * 4, { a: W, tint: tint('#a01818') }); hang(L, 'pendant', 8, -42 - i * 4, 6, 2.2, 1.2, '#a02020'); }
    L.box('panel', 9.2, -48, 0.3, 1.4, 16, { y: 0 }); L.prop('vending', 12, -63.2, { tint: tint('#c02020') }); arcades(L, 6, -63.2, 5, S, 1.2); L.spot('counter', -8, -58.5, N);
    for (let i = 0; i < 6; i++) { const x = -12 + (i % 3) * 6, z = -44 - Math.floor(i / 3) * 7; if (i === 4) { L.prop('cocktail', x, z, { tint: tint('#a02020') });  } else { L.prop('roundtable', x, z, { tint: tint('#c03030') }); L.prop('pizza', x, z, { y: 0.79 }); hang(L, 'pendant', x, z, 6, 2.2, 1.2, '#a02020'); for (const s of [-1, 1]) L.prop('chair', x + s, z, { a: -s * E, tint: tint('#e0a020'), solid: false }); } }
    L.spot('table', -6, -49.5, N);
    L.prop('arcade', 17.3, -48, { a: W, tint: tint('#2040c0', '#ff4040') }); L.prop('arcade', 17.3, -50, { a: W, tint: tint('#e0b010', '#2040c0') }); L.prop('arcade', 17.3, -52, { a: W, tint: tint('#e0e0e0', '#2060c0') });
    L.sign('OUT OF ORDER', 16.8, 1.3, -50, { a: W, w: 0.5, h: 0.25, c: '#c00000', bg: '#f0f0e0', glow: 0.3 }); L.signs[L.signs.length - 1].tag = 'ooo';
    L.spot('pacman', 15.8, -50, E); lights(L, 0, -50, 36, 28, 5, '#ffc890', 22, 12);
  }),

  frobozz: Z({ name: 'Frobozz', sub: 'The XYZZY cluster · Sector Seven', look: 'frobozz', r: 170, music: 'mystery', sector: 7, rules: 'PvP', fare: 150, raid: [-90, -80],
    terrain: { amp: 8, scale: 90, edge: 60, ground: 'forest', alt: 'grass', rock: 'moss', far: 'forest', grass: 0.7, seed: 31 } }, (L, R) => {
    L.flat(0, 0, 35, 0, 25); L.flat(80, -60, 20, 2, 20); L.flat(-90, -80, 35, 0, 20); L.flat(-70, 70, 15, 0, 15);
    L.path([[-60, 0], [-10, 0]], 3); L.path([[0, -15], [40, -40], [80, -60]], 3); L.path([[-10, 10], [-70, 70]], 3); L.path([[0, -15], [-90, -80]], 3);
    L.house(8, 0, 12, 10, 7, { a: W, wall: 'clapboard', floors: 2, lit: 0.1, style: 'boarded' });
    L.prop('mailbox', -14, 2, { a: W, tint: tint('#e0e0e0'), s: 1.3 });
    L.start(-40, 0, E); telepad(L, -50, 8); L.spot('west', -17, 0, E); L.spot('mailbox', -15.5, 2, E);
    L.box('glow', 13.05, 2, 0.05, 1.2, 1, { y: 1.2, c: [1.5, 1.1, 0.6], solid: false });
    L.exit('zork', 14.5, 2, E, { label: 'Climb through the open window', need: 23 }); L.spot('window', 16, 2, W);
    L.spot('north', 8, -12, S); L.spot('south', 8, 12, N);
    for (let i = 0; i < 8; i++) { L.prop('woodfence', -4 + i * 3.1, 22); }
    // barrow
    L.hill(90, -70, 18, 6, 3); L.add('cave', { x: 80, y: 2, z: -62, a: -0.8 }); L.spot('barrow', 76, -58, 2.3);
    for (let i = 0; i < 5; i++) L.prop('monolith', 70 + i * 4, -50 - (i % 2) * 3, { s: 0.8 });
    L.prop('well', -70, 70, { solid: 'post', r: 1.1 }); L.spot('well', -66, 68, W);
    camp(L, -90, -80, 6, '#1c2a50'); L.mob('sixer', -90, -80, 6, 16, { need: 23 }); L.spot('battle', -70, -62, -2.3);
    L.mob('wolf', 60, 60, 4, 10); L.mob('troll', 100, 40, 2, 8); L.mob('wraith', -110, 0, 3, 10); L.mob('thief', 30, 100, 3, 10);
    forest(L, 600, ['oak', 'pine', 'bare', 'spruce', 'maple'], { r1: 280, pad: 4, s0: 1, s1: 2 });
    forest(L, 120, ['fern', 'bush'], { r1: 160 }); rocks(L, 50, { r1: 170, mat: 'moss' });
  }),

  zork: Z({ name: 'The Great Underground Empire', sub: 'Inside the white house', look: 'cave', indoor: true, music: 'dungeon', sector: 7, parent: 'frobozz' }, (L, R) => {
    L.room(0, 0, 10, 10, 3.6, { floor: 'floor', wall: 'plaster', w: [0, 3], style: 'home' });
    casement(L, 4.8, 0, W, { y: 0.9, w: 1.6, h: 1.6, c: [0.5, 0.55, 0.6], c2: [0.25, 0.3, 0.45], curtain: [1.3, 1.2, 1] }); casement(L, 0, 4.8, N, { c: [0.5, 0.55, 0.6], c2: [0.25, 0.3, 0.45], curtain: [1.3, 1.2, 1] });
    L.prop('counter', -2.45, -4.4, { tint: tint('#c8c0a0') }); L.prop('fridge', 2, -4.4); L.prop('dresser', 3.9, -4.5); for (const s of [-1, 1]) L.prop('chair', s * 1.15, 1, { a: -s * E, tint: tint('#6a4a2a'), solid: false }); L.prop('clutter', -4, 4, { solid: false }); hang(L, 'pendant', 0, 1, 3.6, 0, 1, '#6a5a30');
    L.start(3, 0, W); L.exit('frobozz', 4.3, 0, W, { label: 'Climb back out', at: 'window' });
    L.prop('counter', 0, -4.4, { tint: tint('#c8c0a0') }); L.prop('table', 0, 1); L.prop('bag', 0, 1, { y: 0.95 }); L.prop('cereal', 0.5, -4.4, { y: 1.09 });
    L.spot('kitchen', 1.5, -1, W); L.spot('cupboard', 0.5, -3, N); L.lamp(0, 3, 0, '#ffd8a0', 12, 10);
    L.room(-11, 0, 12, 10, 3.6, { floor: 'floor', wall: 'panel', e: [0, 3], n: [0, 3], style: 'home' });
    L.prop('fireplace', -14.5, -4.45); L.prop('armchair', -15.5, -2.6, { a: 2.2, tint: tint('#3a4a2a') }); L.prop('bookshelf', -7.5, -4.55); L.prop('bookshelf', -16.5, 3.6, { a: E }); L.prop('couch', -12.5, 4.2, { a: N, tint: tint('#4a3a2a') }); L.sign('land', -14.5, 2.6, -4.76, { w: 1.3, h: 1, art: 'painting', glow: 0 });
    L.prop('trophycase', -16.5, 0, { a: E }); L.prop('rug', -11, 1, { tint: tint('#802020', '#d0a040'), solid: false }); L.prop('trapdoor', -11, -2.5, { solid: false });
    L.prop('lantern', -12.5, 3, { y: 0.62 }); L.prop('coffeetable', -12.5, 3); L.prop('sword', -9, 4.7, { y: 1.6, rz: 1.2 });
    L.spot('living', -9, 0, W); L.spot('case', -14.5, 0, W); L.spot('trapdoor', -11, -1, N); L.lamp(-11, 3, 0, '#ffc080', 12, 10);
    const C = { floor: 'gravel', wall: 'rock', ceil: 'darkrock', style: 'cave' };
    L.hall(-11, -5, -11, -25, 3, 3.6, C);
    L.room(-11, -40, 30, 30, 10, { ...C, s: [0, 3], n: [0, 5], e: [0, 5], w: [0, 5] });
    L.spot('cellar', -11, -28, N); L.spot('troll', -11, -42, S);
    const cave = (x, z, w, d, id, doors, c) => {
      L.room(x, z, w, d, 10, { ...C, ...doors }); L.spot(id, x, z, S);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + 0.3, px = x + Math.sin(a) * w * 0.42, pz = z + Math.cos(a) * d * 0.42; L.prop(i % 3 ? 'stalagmite' : 'crystals', px, pz, { s: R.range(0.8, 1.8), tint: tint(c), solid: 'post', r: 0.5 }); }
      L.lamp(x, 6, z, c, 50, 28); L.prop('pedestal', x + 5, z - 5); L.spot(id + '2', x + 5, z - 3.5, N);
    };
    for (let i = 0; i < 8; i++) L.prop('stalagmite', -11 + (i % 2 ? 13 : -13), -52 + i * 3.4, { s: R.range(1, 2), solid: 'post', r: 0.5 });
    L.lamp(-11, 6, -40, '#ffa060', 50, 28); L.brazier(-20, -32); L.brazier(-2, -48);
    L.hall(4, -40, 16, -40, 5, 6, C); cave(30, -40, 28, 28, 'cyclops', { w: [0, 5] }, '#ff8040');
    L.hall(-26, -40, -38, -40, 5, 6, C); cave(-52, -40, 28, 28, 'thief', { e: [0, 5] }, '#c080ff'); L.prop('goldpile', -60, -46, { s: 2, solid: false });
    L.hall(-11, -55, -11, -67, 5, 6, C); cave(-11, -83, 32, 32, 'grue', { s: [0, 5] }, '#4080ff');
    L.prop('altar', -11, -94, { tint: tint('#206040') });
  }),

  dojo: Z({ name: "Shoto's Sanctum", sub: 'A private chat room', look: 'room', indoor: true, safe: true, music: 'sad', sector: 22, story: true }, L => {
    L.room(0, 0, 14, 14, 4.5, { floor: 'trim', wall: 'plaster', c: [0.8, 0.72, 0.6], ceil: 'wood', style: 'washitsu' });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const s of [-0.5, 0.5]) { // tatami, laid in alternating pairs
      const x = i * 2 - 5, z = j * 2 - 5, t = (i + j) % 2, c = [1.05, 1.0, 0.62].map(v => v * (t ? 1 : 0.9));
      L.box('carpet', x + (t ? 0 : s), z + (t ? s : 0), t ? 1.94 : 0.94, 0.02, t ? 0.94 : 1.94, { y: 0, c });
    }
    L.start(0, 5); L.prop('lowtable', 0, 0); L.prop('cushion', 0, 1.4, { tint: tint('#202020'), solid: false }); L.prop('cushion', 0, -1.4, { tint: tint('#202020'), solid: false });
    // alcove for the memorial
    L.box('trim', 0, -6.2, 3.6, 0.2, 1.3, { y: 0 }); L.box('plaster', 0, -6.7, 3.4, 4, 0.12, { y: 0, c: [0.55, 0.48, 0.38], solid: false }); for (const s of [-1, 1]) L.box('trim', s * 1.8, -6.2, 0.18, 4.5, 1.3, { y: 0 });
    L.prop('butsudan', 0, -6.1, { y: 0.2, solid: false }); L.sign('大刀', 0, 3, -6.62, { w: 0.9, h: 1.5, c: '#101010', bg: '#e0d6c0', glow: 0.05, font: 'serif' });
    L.prop('swordstand', -4.5, -6.2, { s: 1.3 }); L.prop('bonsai', 4.6, -6, { s: 1.3 }); L.sign('', -6.68, 1.65, 0, { a: E, w: 1, h: 2, art: 'ink', glow: 0.02 }); L.sign('', 6.68, 1.65, 3.5, { a: W, w: 1, h: 2, art: 'ink', glow: 0.02 });
    for (const [x, z] of [[-5.5, -3], [5.5, -3], [-5.5, 3], [5.5, 3]]) { L.prop('andon', x, z, { s: 1.2 }); L.lamp(x * 0.9, 1.2, z, '#ffb070', 6, 9); }
    L.spot('shoto', 0, -1.4, S); L.spot('seat', 0, 1.6, N); L.spot('altar', 2, -4.5, N); L.lamp(0, 3.8, 0, '#ffd8b0', 10, 14);
  }),

  axrenox: Z({ name: 'Axrenox', sub: 'A Tyrell Building template · Sector Twenty-Two', look: 'blade', r: 200, music: 'ioi', sector: 22, rules: 'Tech only · PvP', fare: 200, terrain: CITY }, (L, R) => {
    L.add('pyramid', { x: 0, y: 0, z: -260, w: 400, h: 300 }); L.add('pyramid', { x: 420, y: 0, z: -420, w: 300, h: 240 });
    L.solid(0, -260, 400, 400, 0, 300);
    L.start(0, 120); telepad(L, 10, 124); street(L, 0, 200, 0, -60, 16, 'wetroad');
    for (let i = 0; i < 5; i++) { const z = 90 - i * 32; for (const s of [-1, 1]) { L.prop('barrier', s * 6, z, { a: E }); L.box('darkmetal', s * 12, z, 4, 6, 4, { y: 0 }); L.box('glow', s * 12, z + 2.02, 3, 0.3, 0.05, { y: 5, c: [4, 1.5, 0.3], solid: false }); } L.spot('cp' + i, 0, z - 6, N); L.sign('CHECKPOINT ' + (i + 1), 0, 7, z, { w: 8, h: 1.2, c: '#ffb040', two: 1 }); }
    L.prop('techdoor', 0, -59.5, { s: 2.5, tint: tint(0, 0, '#ffb040'), solid: false });
    L.exit('tyrell', 0, -57, S, { label: 'Ride to the 440th floor', need: 26 }); L.spot('gate', 0, -54, N);
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1; L.tower(s * R.range(40, 180), R.range(-40, 200), R.range(14, 26), R.range(14, 26), R.range(30, 120), { y: 0, style: R.pick(['neon', 'office']), glow: R.pick(['#ffb040', '#40c0ff']) }); }
    for (let i = 0; i < 6; i++) L.emit('smoke', R.range(-400, 400), 60, R.range(-600, -300), { s: 30, fire: 1 });
    for (let i = 0; i < 10; i++) L.emit('flyby', 0, 40 + i * 10, 0, { m: 'spinner', r: 100 + i * 20, o: i, sp: 0.08 });
    L.mob('guard', 60, 100, 3, 8); L.mob('drone', -60, 60, 3, 8);
  }),

  tyrell: Z({ name: 'Tyrell Corporation', sub: '440th floor', look: 'gilded', indoor: true, music: 'mystery', sector: 22, parent: 'axrenox' }, L => {
    const G = { floor: 'blackmarble', wall: 'sandstone', ceil: 'sandstone', cc: [0.7, 0.7, 0.7], style: 'deco' };
    L.room(0, 0, 14, 40, 10, { ...G, n: [0, 8] }); L.start(0, 17); door(L, 'axrenox', 0, 19.6, N, 'Take the lift down', { model: 'techdoor', at: 'gate' });
    pillars(L, 0, 0, 10, 32, 10, 2, 5, 'sandstone', 0.7); L.spot('corridor', 0, 0, N); lights(L, 0, 0, 14, 40, 8, '#ffb060', 30, 12);
    L.room(0, -40, 44, 40, 16, { ...G, s: [0, 8], bare: 'n' });
    pillars(L, 0, -40, 30, 26, 16, 2, 4, 'sandstone', 1.3);
    L.sign('', 0, 8, -59.75, { w: 30, h: 12, art: 'sunset', glow: 1.8 });
    for (let i = 0; i < 7; i++) L.box('darkmetal', -15 + i * 5, -59.6, 0.5, 12, 0.3, { y: 2, solid: false });
    for (const y of [1.7, 14]) L.box('darkmetal', 0, -59.6, 30.5, 0.4, 0.4, { y, solid: false });
    for (const s of [-1, 1]) { L.prop('candelabra', s * 5, -47, { s: 1.3 }); L.prop('candelabra', s * 5, -40, { s: 1.3 }); L.prop('urn', s * 9, -56, { s: 2.2, tint: tint('#8a6a40') }); }
    L.prop('table', 0, -44, { s: 1.6 }); L.prop('vk', 0, -44, { y: 1.22, s: 1.5 }); for (const s of [-1, 1]) L.prop('armchair', s * 2.6, -44, { a: -s * E, tint: tint('#3a2a20') });
    L.prop('owl', -10, -50, { s: 1.4, a: 0.6 }); L.prop('gate_jade', 0, -48, { tag: 'gate2', solid: false });
    L.spot('owl', -7.5, -48, W); L.spot('vk', 0, -41.5, N); L.spot('gate', 4, -47, W);
    L.lamp(0, 8, -54, '#ffa040', 120, 45); L.lamp(0, 6, -36, '#ffc080', 40, 30);
  }),

  lanes: Z({ name: 'Middletown Lanes', sub: 'Behind the Second Gate', look: 'arcade', indoor: true, safe: true, music: 'arcade', sector: 7, parent: 'middletown' }, L => {
    L.room(0, 0, 30, 40, 6, { floor: 'carpet', fc: [0.45, 0.5, 0.25], wall: 'panel', ceil: 'plaster', e: [10, 5], style: 'retro', bare: 'n' });
    L.start(0, 16); door(L, 'middletown', 0, 19.75, N, 'Leave the lanes', { at: 'lanes', c: '#306080' });
    L.add('lanes', { x: 0, y: 0, z: 4, n: 8, gap: 3.4, len: 22.5, h: 6 });
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 3.4; L.prop('pins', x, -16.9, { y: 0.05, s: 1.25, solid: false }); if (i % 2 === 0) { L.prop('ballreturn', x + 1.7, 6.2); L.prop('settee', x + 1.7, 9.6, { a: N, tint: tint('#d06018') }); } }
    L.sign('8', 0, 2.5, -16.45, { w: 27.2, h: 1.8, art: 'mask', glow: 0.25 });
    L.sign('MIDDLETOWN LANES', 0, 4.6, -16.45, { w: 16, h: 1.8, c: '#40e0ff', glow: 2 }); lights(L, 0, -4, 30, 30, 5, '#ffe8d0', 40, 12); for (const x of [-8, 0, 8]) L.lamp(x, 1.4, -15.5, '#fff0e0', 10, 10);
    L.prop('servecounter', -13.8, 14, { a: E, tint: tint('#1a7a80') }); L.sign('SNACK BAR\nHOT DOG|1.00\nNACHOS|1.50\nSHOE RENTAL|1.25', -14.7, 4.5, 14, { a: E, w: 3.6, h: 2, art: 'menu', glow: 0.1 });
    L.prop('trophycase', -8, 19.4, { a: N }); L.prop('vending', 8, 19.3, { a: N, tint: tint('#c02020') }); L.prop('vending', 9.2, 19.3, { a: N, tint: tint('#2040a0') });
    L.spot('lanes', 0, 12, N); L.crowd(5, 0, 14, 6, 'civ', { wander: 3 });
    L.sign('GAME ROOM', 14.75, 4.2, 10, { a: W, w: 5, h: 1, c: '#ff4040', glow: 2 });
    L.room(23, 10, 16, 16, 5, { floor: 'cosmic', wall: 'darkmetal', ceil: 'darkmetal', w: [0, 5], style: 'arcade' });
    arcades(L, 23, 2.6, 8, S, 1.5); arcades(L, 23, 17.4, 8, N, 1.5);
    L.prop('arcade', 30.3, 10, { a: W, s: 1.2, tint: tint('#101010', '#ff6020') }); L.emit('portal', 29.8, 1.6, 10, { a: W, c: '#ff6020', r: 0.5 });
    L.spot('tiger', 28.5, 10, E); L.lamp(23, 4, 10, '#a080ff', 20, 16); L.lamp(29, 2, 10, '#ff6020', 10, 8);
  }),

  tiger: Z({ name: 'Black Tiger', sub: 'Inside the Second Gate', look: 'abyss', r: 200, void: true, music: 'battle', sector: 7, story: true, jump: 2.2, navR: 200 }, (L, R) => {
    // A chain of floating discs. Gaps are short enough for the boosted jump.
    const pts = [[0, 150], [8, 134], [-4, 118], [6, 102], [0, 80], [-10, 58], [4, 42], [-6, 26], [0, 4], [10, -18], [-2, -34], [8, -50], [0, -72], [0, -120]];
    pts.forEach(([x, z], i) => {
      const big = i % 4 === 0, last = i === pts.length - 1, r = last ? 32 : big ? 14 : 6.5;
      L.prop('disc', x, z, { y: 0, s: r / 4, solid: false, a: i }); L.post(x, z, r * 0.97, -3, 0);
      if (big || last) { L.spot(last ? 'dragon' : 'stage' + i / 4, x, z, N, { y: 0 }); L.lamp(x, 8, z, '#ff6030', 80, r * 2.5); }
      if (i < pts.length - 1) { const [nx, nz] = pts[i + 1], nr = i + 1 === pts.length - 1 ? 32 : (i + 1) % 4 === 0 ? 14 : 6.5, d = Math.hypot(nx - x, nz - z), gap = d - r - nr;
        // stepping stones keep every gap under 4 m
        const n = Math.max(0, Math.ceil((gap - 3.5) / 7));
        for (let k = 1; k <= n; k++) { const t = (r + gap * k / (n + 1)) / d, sx = x + (nx - x) * t, sz = z + (nz - z) * t; L.prop('disc', sx, sz, { y: 0, s: 0.6, solid: false }); L.post(sx, sz, 2.35, -3, 0); }
      }
      if (big && !last && i) { L.npc('sage', x + 8, z + 4, W, { name: 'Wise man', shop: 1 }); L.brazier(x - 9, z, 0); L.brazier(x + 9, z - 6, 0); }
    });
    L.start(0, 156, N, 0); L.prop('dragonskull', -40, 110, { y: 4, s: 4, a: 1.2, solid: false }); L.sign('GO!', 0, 6, 138, { w: 6, h: 3, c: '#ffd040', glow: 2 });
    L.spot('reward', 0, -135, S, { y: 0 });
    for (let i = 0; i < 30; i++) L.add('asteroid', { x: R.pick([-1, 1]) * R.range(50, 250), y: R.range(-80, 60), z: R.range(-250, 250), s: R.range(5, 25) });
  }),
};
