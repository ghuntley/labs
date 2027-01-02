// Level One: the Stacks, Ludus, the Tomb and Middletown.
import { PI, N, S, E, W, face, tint, ring, arcades, posters, forest, rocks, lights, ceilingLights, pillars, street, lampsAlong, cars, stack, camp, portal, fountain, door, telepad, board, vendor, kiosk, cabinet, skyline, casement, hang, CARC } from './build.js';

const Z = (meta, build) => [meta, build];

export const ACT1 = {
  invitation: Z({ name: "Anorak's Invitation", sub: 'A message to every OASIS user', look: 'gilded', indoor: true, safe: true, music: 'mystery', story: true, sector: 0 }, (L, R) => {
    // A chain of dioramas along -z.
    const D = { n: [0, 5], s: [0, 5] };
    L.room(0, 0, 24, 20, 8, { floor: 'floor', wall: 'brick', ceil: 'concrete', n: [0, 5], c: [0.9, 0.8, 0.8], style: 'gym' });
    L.start(0, 7);
    for (let i = 0; i < 4; i++) L.box('wood', -11.5 + i * 0.7, 0, 0.7, 2 - i * 0.5, 14, { y: 0 });
    L.prop('hoop', 11.8, 0, { y: 3, a: W, s: 1.3, solid: false });
    for (const z of [-7, -2.5, 2.5, 7]) L.add('bunting', { x: -11.5, y: 6.4, z, to: [11.5, z * 0.6], sag: 0.8 });
    for (const [x, z] of [[-7.5, -8.5], [7, -8.8], [10.5, -5], [10.5, 5], [6, 8.8], [-6, 8.8]]) L.prop('balloons', x, z, { a: x, s: 1.3, solid: false });
    L.prop('table', 10.8, 7.5, { a: W, s: 1.3 }); L.prop('djbooth', -5.5, -9, { tint: tint(0, 0, '#ff40c0') }); L.prop('speaker', -8, -9.2); L.prop('speaker', 5.5, -9.2); L.prop('trophycase', 9, -9.4);
    L.add('ring', { x: 0, y: 0.02, z: 0, r: 3, c: '#401010' }); L.box('trim', 0, 0, 0.1, 0.01, 19, { y: 0, solid: false });
    L.sign('SCHOOL DANCE 1985', 0, 6, -9.75, { w: 8, h: 1.4, c: '#ff60c0', bg: '#200830' });
    L.add('orb', { x: 0, y: 6.5, z: 0, r: 0.6, mat: 'chrome' });
    L.lamp(-5, 5, 0, '#ff70c8', 22, 18); L.lamp(5, 5, 2, '#6090ff', 22, 18); L.lamp(0, 5, -5, '#ffc040', 22, 16);
    L.spot('dance', 0, -3, S); L.crowd(8, 0, 0, 8, 'teen', { pose: 'dance', wander: 0 });
    L.hall(0, -10, 0, -16, 5, 5, { floor: 'blackmarble', wall: 'darkstone', ceil: 'darkstone' });
    // funeral parlour
    L.room(0, -26, 16, 20, 7, { floor: 'redcarpet', wall: 'panel', ceil: 'plaster', style: 'library', ...D });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) L.prop('pew', s * 4.5, -19 - i * 2.2, { a: N });
    L.prop('coffin', 0, -33.5); L.prop('wreath', -2.6, -34.6, { s: 1.2 }); L.prop('wreath', 2.6, -34.6, { s: 1.2 }); L.prop('lectern', 4.6, -32.5, { a: -0.3 });
    for (const s of [-1, 1]) { L.prop('candelabra', s * 1.7, -32.6); L.prop('wreath', s * 6.6, -34.5, { a: -s * 0.5, s: 1.2 }); L.prop('urn', s * 7, -17.5, { tint: tint('#d8d0c0') }); for (const z of [-21, -26, -31]) L.sign('face', s * 7.6, 3.3, z, { a: -s * E, w: 1.5, h: 1.9, art: 'stained', glow: 0.3 }); }
    hang(L, 'chandelier', 0, -24, 7, 0.6, 1.1);
    L.box('cloth', 0, -26, 0.8, 0.02, 13, { y: 0.01, c: [1.6, 1.5, 1.2], solid: false });
    L.spot('funeral', 0, -30.5, S); lights(L, 0, -26, 16, 20, 5.5, '#ffc890', 16, 10);
    L.hall(0, -36, 0, -42, 5, 5, { floor: 'blackmarble', wall: 'darkstone', ceil: 'darkstone' });
    // vault
    L.room(0, -54, 24, 24, 12, { floor: 'polished', wall: 'steel', ceil: 'darkmetal', style: 'hangar', ...D });
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; if (Math.abs(Math.sin(a)) > 0.5) L.prop('goldpile', Math.sin(a) * 8, -54 + Math.cos(a) * 8, { s: R.range(1.8, 3), solid: 'post', r: 2 }); }
    L.prop('goldpile', -7, -62, { s: 4, solid: 'post', r: 3.5 }); L.prop('goldpile', 7, -62, { s: 4, solid: 'post', r: 3.5 });
    for (const s of [-1, 1]) { L.prop('vault', s * 11.2, -54, { a: -s * E, s: 1.4 }); for (let i = 0; i < 4; i++) L.prop('goldbars', s * (3.6 + (i % 2) * 1.6), -44 - (i >> 1) * 1.5, { a: i * 0.3, s: 1.2 }); L.prop('goldbars', s * 4, -60, { s: 1.5, a: s }); }
    L.sign('GSS · $240,000,000,000', 0, 9, -65.7, { w: 14, h: 2, c: '#ffd060' });
    L.spot('vault', 0, -52, S); lights(L, 0, -54, 24, 24, 8, '#ffd890', 40, 12);
    L.hall(0, -66, 0, -72, 5, 5, { floor: 'blackmarble', wall: 'darkstone', ceil: 'darkstone' });
    // 1979 living room
    L.room(0, -78, 12, 12, 4, { floor: 'orange', wall: 'panel', ceil: 'plaster', s: [0, 5], e: [0, 4], style: 'home' });
    casement(L, 0, -83.8, S, { w: 2.4, h: 1.6 }); L.prop('sidetable', 2.6, -76.3); L.prop('armchair', 0, -74.5, { a: -2.6, tint: tint('#7a5a20') }); L.prop('plant', 5, -73); L.prop('stereo', -5.5, -75.5, { a: E }); L.prop('dresser', -3.5, -83.5); L.sign('land', -3.5, 2.1, -83.76, { w: 1.3, h: 1, art: 'painting', glow: 0 });
    L.prop('tv', -5.3, -78, { a: E }); L.prop('atari', -4.4, -78, { a: E, solid: false }); L.prop('couch', 2.5, -78, { a: W, tint: tint('#6a4a20') });
    L.prop('lamp', -5, -83); L.prop('coffeetable', 0.8, -80.5, { a: E }); L.prop('bookshelf', 4, -83.6);
    L.spot('living', -2.8, -78, E); L.lamp(0, 3.2, -78, '#ffc080', 14, 12); L.lamp(-4.5, 1.2, -78, '#6080ff', 6, 6);
    L.hall(6, -78, 14, -78, 4, 4, { floor: 'flag', wall: 'dungeon', ceil: 'darkstone' });
    // cavern
    L.room(28, -78, 28, 28, 12, { floor: 'flag', wall: 'darkrock', ceil: 'darkrock', w: [0, 4], style: 'cave' });
    for (const [x, z] of [[20, -86], [20, -70], [34, -86], [34, -70]]) L.brazier(x, z);
    L.prop('gate_copper', 41, -78, { a: W, s: 1.3 }); L.prop('goldpile', 37, -72, { s: 1.6, solid: false }); L.prop('goldpile', 37, -84, { s: 1.6, solid: false });
    L.prop('compbank', 34, -70.5, { a: N, tint: tint('#c8bca0', 0, '#40ff60') }); L.prop('compbank2', 34, -85.5, { tint: tint('#c8bca0', 0, '#40ff60') });
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; if (Math.sin(a) < -0.8 || Math.sin(a) > 0.9) continue; L.prop(i % 3 ? 'stalagmite' : 'crystals', 28 + Math.sin(a) * 12, -78 + Math.cos(a) * 12, { s: 1.2 + (i % 4) * 0.4, tint: tint('#ff9040'), solid: 'post', r: 0.6 }); }
    L.prop('chest', 38, -74.5, { a: W }); L.spot('cavern', 32, -78, W); L.lamp(28, 8, -78, '#ff9050', 40, 26);
  }),

  stacks: Z({ name: 'Portland Avenue Stacks', sub: 'West of Oklahoma City, 2045', look: 'stacks', r: 170, real: true, safe: true, music: 'stacks', sector: 0,
    terrain: { amp: 1.5, scale: 60, edge: 10, ground: 'dirt', alt: 'gravel', rock: 'gravel', far: 'dirt' } }, (L, R) => {
    L.flat(0, 0, 120, 0, 30);
    L.path([[0, 20], [40, 30], [80, 50], [120, 60]], 6, 'mud'); L.path([[0, 20], [0, -60], [-10, -130]], 6, 'mud'); L.path([[0, 20], [-60, 0], [-120, -20]], 5, 'mud');
    // home stack
    L.group('home', () => { stack(L, 0, 0, 16, 0); L.prop('airstream', 0, 6, { a: E, y: 0 }); });
    L.start(-6, 16, 0.6); L.spot('home', -6, 14, N); L.spot('gilmore', 2, 9, S);
    for (let i = 0; i < 5; i++) L.npc('cat', R.range(-2, 5), R.range(8, 11), R() * 6, { wander: 3, until: 14 });
    L.group('home', () => { L.prop('lawnchair', 4, 9, { a: -0.5 }); L.prop('firebarrel', -1, 10); L.fire(-1, 0.85, 10, 0.6); });
    L.spot('alice', -8, 6, E); L.spot('miller', 10, 4, W);
    for (let i = -6; i <= 6; i++) for (let j = -7; j <= 7; j++) {
      const x = i * 22 + R.range(-3, 3), z = j * 17 + R.range(-2, 2);
      if (Math.hypot(x, z) < 22 || Math.hypot(x, z) > 135 || !L.free(x, z, 8) || (x > 70 && z > 20)) continue;
      stack(L, x, z, R.int(10) + 8, R() < 0.5 ? 0 : PI / 2);
    }
    L.scatter(40, (x, z) => stack(L, x, z, R.int(12) + 8, R() * 3), { r0: 175, r1: 420, any: true });
    for (const [x, z] of [[-90, -80], [80, -90], [-150, 60], [200, -40], [-60, 220]]) L.prop('crane', x, z, { a: R() * 6, solid: [3, 3, 60] });
    // car mound and the van
    const mx = 128, mz = 62;
    for (let i = 0; i < 46; i++) {
      const a = R() * 6.28, d = R.range(5, 16), h = Math.max(0, (16 - d) * 0.55);
      if (Math.cos(a) < -0.5 && Math.abs(Math.sin(a)) < 0.6 && d > 6) continue;
      L.prop(R.pick(['wreck', 'wreck', 'junkcar', 'pickup']), mx + 8 + Math.cos(a) * d, mz + Math.sin(a) * d, { y: h * R.range(0.3, 1), a: R() * 6, rx: R.range(-0.3, 0.3), rz: R.range(-0.4, 0.4), tint: tint(R.pick(CARC)), solid: false });
    }
    L.rock(mx + 10, mz, 12, { sy: 0.6, mat: 'rust', c: [0.7, 0.7, 0.7] });
    L.prop('van', mx - 4, mz, { a: E, tint: tint('#8a8478') }); L.prop('pickup', mx - 3, mz - 4, { a: 1.2, rz: PI, y: 1.8, tint: tint('#5a3a2a'), solid: [2, 5, 1.8] }); L.prop('pickup', mx - 3, mz + 4.5, { a: 1.9, rz: PI, y: 1.8, tint: tint('#3a4a5a'), solid: [2, 5, 1.8] });
    L.prop('antenna', mx + 10, mz, { y: 6.5, solid: false });
    door(L, 'hideout', mx - 7, mz, W, 'Enter the hideout', { model: null }); L.spot('van', mx - 10, mz, E, { clear: 6 });
    L.spot('midway', 60, 40, E, { clear: 6 });
    // overpass and bus stop to the north
    L.box('concrete', 0, -150, 600, 2, 16, { y: 9, solid: false }); for (let x = -280; x <= 280; x += 30) L.box('concrete', x, -150, 3, 9, 8, { y: 0 });
    L.prop('busstop', -4, -128, { a: W }); L.prop('bus', -16, -124, { a: N, tag: 'bus' }); L.spot('busstop', -7, -128, W, { clear: 8 });
    L.spot('rubble', 20, 30, N, { clear: 8 });
    L.scatter(70, (x, z) => L.prop(R.pick(['junk', 'tires', 'engineblock', 'cartshop', 'barrel', 'wreck', 'junkcar', 'dumpster']), x, z, { a: R() * 6, tint: tint(R.pick(CARC)) }), { r1: 160, pad: 1 });
    L.scatter(10, (x, z) => { L.prop('firebarrel', x, z); L.fire(x, L.y(x, z) + 0.85, z, 0.6); }, { r1: 120 });
    L.scatter(14, (x, z) => L.emit('smoke', x, 40, z, { s: 6 }), { r0: 60, r1: 300, any: true });
    L.crowd(10, 20, 26, 30, 'poor');
    for (let i = 0; i < 6; i++) L.emit('traffic', 0, 10, -150 + (i % 2 ? 4 : -4), { m: 'cab', dir: i % 2 ? 1 : -1, o: i * 90 });
    // what IOI leaves of the home stack
    L.group('ruin', () => {
      L.add('plaza', { x: 0, y: 0, z: 1, r: 15, mat: 'burned' }); L.add('ruin', { x: 0, y: 0, z: 0 }); L.solid(0, 0, 12, 6, 0, 6);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4, d = 2 + (i % 7) * 1.3, m = ['trailer', 'container', 'junk', 'trailer', 'container', 'wreck', 'junk'][i % 7];
        L.prop(m, Math.cos(a) * d * 1.2, Math.sin(a) * d * 0.8, { y: Math.max(-0.3, 5 - d * 0.7) * R.range(0.5, 1), a: R() * 6, rx: R.range(-0.5, 0.5), rz: R.range(-0.6, 0.6), tint: 'char', solid: false });
      }
    });
    L.group('blaze', () => {
      for (const [x, y, z, s] of [[0, 5, 0, 4.5], [-6, 1.5, 3, 3.2], [6, 1.5, 2, 3.6], [2, 0.8, 6.5, 2.4], [-3, 3, -4, 3.2], [9, 0.3, -2, 2], [-10, 0.3, -1, 2], [3, 3.5, -1, 3], [-3, 1, 6, 2.2]]) L.emit('fire', x, y, z, { s });
      L.lamp(0, 7, 6, '#ff7a30', 60, 40, true); L.lamp(-8, 3, 4, '#ff6a20', 30, 24, true); L.lamp(8, 3, 0, '#ff8a40', 30, 24, true);
      for (let i = 0; i < 3; i++) L.emit('smoke', i * 5 - 5, 10, (i % 2) * 3, { s: 11, c: [0.04, 0.035, 0.03] });
    });
  }),

  hideout: Z({ name: 'The Hideout', sub: 'A buried cargo van', look: 'room', indoor: true, real: true, safe: true, music: 'stacks', sector: 0, parent: 'stacks' }, L => {
    L.room(0, 0, 4.4, 8, 3.2, { floor: 'greycarpet', fc: [1.2, 0.9, 0.7], wall: 'tin', c: [1.3, 1.25, 1.2], ceil: 'tin', cc: [1, 1, 1], style: 'van' });
    // the windscreen looks onto the roof of a green compact car
    L.box('darkmetal', 0, -3.78, 3.3, 1.3, 0.04, { y: 1.45, solid: false }); L.sign('', 0, 2.1, -3.75, { w: 3.1, h: 1.1, art: 'wreck', glow: 0.6 });
    L.box('darkmetal', 0, -3.6, 3.4, 0.5, 0.4, { y: 0.95, solid: false }); L.box('darkmetal', 0, -3.5, 3.4, 0.08, 0.6, { y: 1.45, solid: false });
    L.add('ring', { x: -0.9, y: 1.5, z: -3.2, r: 0.2, c: '#050505', up: 1 }); L.box('glow', -0.9, -3.39, 0.5, 0.15, 0.02, { y: 1.2, c: [0.05, 0.2, 0.12], solid: false });
    L.prop('clutter', -1.3, 2.9, { a: 2.4, s: 0.8, solid: false }); L.sign('TRON', 1.9, 1.7, -1.2, { a: W, w: 0.6, h: 0.85, art: 'poster', glow: 0 });
    L.prop('rug', 0, 0.5, { a: E, tint: tint('#6a3a2a', '#a08050'), solid: false });
    L.prop('crate', 1.55, 2.6, { s: 0.5 }); 
    L.start(0, 2.8); door(L, 'stacks', 0, 3.75, N, 'Leave the van', { at: 'van', c: '#6a6458' });
    L.prop('lawnchair', -0.8, -1.5, { a: 0.6 }); L.prop('batteries', 1.6, -2.5, { a: W }); L.prop('bike', 1.3, 0.5, { a: N }); L.prop('heater', -1.6, 0.6, { a: E });
    L.prop('crate', -1.5, -3.2, { s: 0.7 }); L.prop('desklamp', -1.5, -3.2, { y: 0.7, a: 0.8 }); L.prop('laptop', -1.4, -3.1, { y: 0.7, a: 0.8 });
    L.prop('lunchbox', 0.3, -3.4, { y: 0.1, s: 1.5 }); L.prop('cereal', 1.55, 2.6, { y: 0.66, a: -0.6 });
    L.lamp(-1.3, 1.3, -3, '#ffc080', 8, 9); L.lamp(-1.4, 0.5, 0.6, '#ff5020', 4, 5); L.lamp(0, 2.8, 1, '#c0a080', 4, 8);
    L.spot('console', 0.3, -2.4, N); L.spot('chair', -0.6, -0.6, N); L.spot('bike', 0.4, 0.5, E);
  }),

  ludus: Z({ name: 'Ludus', sub: 'OASIS Public School #1873 · Sector One', look: 'ludus', r: 200, safe: true, music: 'explore', sector: 1, rules: 'No PvP', fare: 0, hub: true,
    terrain: { amp: 5, scale: 110, edge: 60, ground: 'grass', alt: 'meadow', rock: 'rock', far: 'meadow', grass: 1 } }, (L, R) => {
    L.flat(0, 0, 70, 0, 40); L.flat(110, 60, 40, 0, 25); L.flat(-100, 70, 30, 0, 20); L.flat(-90, -90, 25, 8, 30);
    L.path([[0, 10], [0, 60], [20, 120], [30, 200]], 5, 'cobble'); L.path([[0, 40], [60, 50], [100, 60]], 4, 'cobble'); L.path([[0, 40], [-60, 60], [-100, 70]], 4, 'cobble'); L.path([[-40, 0], [-70, -50], [-90, -90]], 3, 'dirt');
    // school
    L.add('academy', { x: 0, y: 0, z: -30 });
    L.solid(0, -32, 70, 24, 0, 20); L.solid(0, -18, 30, 6, 0, 15); L.solid(-40, -20, 14, 40, 0, 14); L.solid(40, -20, 14, 40, 0, 14); L.clear(0, -28, 50);
    L.sign('OASIS PUBLIC SCHOOL #1873', 0, 13.5, -17.6, { w: 18, h: 1.6, c: '#3a2c18', glow: 0, font: 'serif' });
    door(L, 'school', 0, -14.8, S, 'Enter OPS #1873', { model: null }); L.spot('doors', 0, -11, S);
    L.add('plaza', { x: 0, y: 0, z: 15, r: 22, mat: 'paving' }); fountain(L, 0, 15);
    L.start(0, 45); board(L, 16, 30, -0.6); telepad(L, -16, 32); kiosk(L, 24, 12, W);
    ring(6, 19, (x, z, a) => L.prop('bench', x, 15 + z, { a: a + PI }), 0.5);
    ring(8, 24, (x, z) => { L.prop('gaslamp', x, 15 + z, { solid: 'post' }); }, 0.39);
    for (let i = 0; i < 6; i++) L.prop('banner', -27 + i * 4 + (i > 2 ? 34 : 0), -14, { tint: tint('#1c3c8c', '#e0b050'), solid: 'post' });
    L.spot('plaza', 8, 26, W); L.spot('todd', -9, 8, E); L.crowd(16, 0, 18, 26, 'student');
    // transport terminal
    L.add('rotunda', { x: -100, y: 0, z: 70, r: 12 });
    ring(12, 11, (x, z) => L.post(-100 + x, 70 + z, 0.7, 0, 9));
    ring(6, 6, (x, z, a) => L.prop('tardis', -100 + x, 70 + z, { a: a + PI }), 0.5);
    L.exit('*map', -100, 70, 0, { label: 'Transport terminal', kind: 'map' }); L.spot('terminal', -100, 70, E); L.spot('termgate', -86, 68, E);
    // stadium
    L.add('stadium', { x: 125, y: 0, z: 60, r: 34 });
    ring(24, 33, (x, z, a) => { if (Math.abs(Math.sin(a) + 1) > 0.08) L.solid(125 + x, 60 + z, 9.5, 6, 0, 12, a); });
    L.clear(125, 60, 40); L.spot('stadium', 118, 60, W); L.spot('field', 130, 60, W);
    // parking lot
    L.flatBox(90, -60, 70, 50, 0, 15); L.box('asphalt', 90, -60, 70, 0.1, 50, { y: -0.02, solid: false }); L.path([[40, 10], [70, -40]], 4, 'cobble');
    ['ufo', 'tie', 'xwing', 'shuttle', 'viper', 'ufo'].forEach((m, i) => { const x = 68 + (i % 3) * 22, z = -72 + Math.floor(i / 3) * 24; L.prop(m, x, z, { y: m === 'tie' ? 3.8 : m === 'shuttle' ? 4.2 : 2, a: R() * 6, solid: false, anim: 'hover' }); L.post(x, z, 2.5, 0, 3, { thin: true }); });
    L.spot('lot', 90, -60, S);
    // lunch field and lone tree hill
    L.spot('lunch', -55, 25, E, { clear: 10 }); L.prop('rug', -55, 25, { tint: tint('#a02020', '#e0e0d0'), solid: false, y: L.y(-55, 25) + 0.05 });
    L.tree('oak', -90, -92, 2.4); L.spot('hill', -90, -84, S, { clear: 8 }); L.prop('bench', -86, -88, { a: 0.6 });
    portal(L, 'forest', 30, 185, N, 'The deep forest', '#60ff90'); L.spot('edge', 28, 172, S);
    // distant schools
    for (const [x, z] of [[-420, 200], [380, 320], [450, -250], [-300, -420]]) L.add('academy', { x, y: L.y(x, z) - 4, z, far: 1 });
    forest(L, 260, ['oak', 'oak', 'maple', 'pine'], { r0: 60, r1: 330, pad: 5 });
    forest(L, 80, ['bush'], { r0: 30, r1: 190 });
    for (const [x, z] of [[-30, 48], [30, 48], [-50, 30], [50, 30], [-55, -5], [55, -5]]) L.tree('oak', x, z, 1.1);
    rocks(L, 30, { r0: 90, r1: 200 });
    L.emit('birds', 0, 40, 0, { n: 8 });
  }),

  school: Z({ name: 'OPS #1873', sub: 'Marble halls and cathedral classrooms', look: 'gilded', indoor: true, safe: true, music: 'explore', sector: 1, parent: 'ludus' }, L => {
    const M = { floor: 'marble', wall: 'ivory', ceil: 'ivory', style: 'academy' };
    L.room(0, 0, 12, 70, 9, { ...M, e: [[-20, 5], [5, 5], [25, 5]], w: [[-20, 5], [5, 5], [25, 5]] });
    L.box('redcarpet', 0, 0, 3, 0.02, 68, { y: 0, solid: false });
    L.start(0, 31); door(L, 'ludus', 0, 34.7, N, 'Leave school', { at: 'doors', model: 'gate_copper' });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -30 + i * 11 + (i === 3 ? 2 : 0); if ([-20, 5, 25].some(d => Math.abs(d - z) < 4)) continue; L.prop('locker', s * 5.5, z, { a: -s * E, tint: tint('#2a4a8a') }); }
    L.prop('locker', 5.5, 15, { a: W, tint: tint('#2a4a8a') }); L.spot('locker', 4, 15, E); L.spot('hall', -2, 12, E); L.spot('todd', -1, 20, S);
    lights(L, 0, 0, 12, 70, 7, '#fff0d8', 30, 12);
    for (let z = -28; z < 30; z += 14) hang(L, 'chandelier', 0, z, 9, 1.2, 1.1);
    for (const s of [-1, 1]) { L.prop('statue', s * 4.3, -33, { s: 0.8 }); L.prop('plant', s * 5, -8, { s: 1.3 }); L.prop('plant', s * 5, 31, { s: 1.3 }); L.prop('bench', s * 5.2, -11, { a: -s * E }); }
    L.sign('', -5.65, 2, 15, { a: E, w: 2.4, h: 1.5, art: 'notice', glow: 0 }); L.prop('trophycase', -5.4, -1, { a: E });
    const cls = (z, s, id, title) => {
      const x = s * 16; L.room(x, z, 20, 18, 10, { ...M, floor: 'floor', [s > 0 ? 'w' : 'e']: [0, 5] });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const dx = x + s * (-5 + i * 2.6), dz = z - 5.5 + j * 3.6; L.prop('schooldesk', dx, dz, { a: -s * E }); if ((i + j) % 2) L.npc('student', dx - s * 0.7, dz, s * E, { st: 'sit', crowd: i * 4 + j }); }
      L.box('wood', x + s * 7.5, z, 4, 0.3, 12, { y: 0 }); L.sign(title, x + s * 9.7, 3.6, z, { a: -s * E, w: 9, h: 3, art: 'chalk', glow: 0.05 });
      L.prop('lectern', x + s * 6.3, z - 2.2, { y: 0.3, a: -s * E }); L.prop('desk', x + s * 8, z + 3.5, { y: 0.3, a: -s * E }); L.prop('bookshelf', x + s * 9.4, z - 7, { a: -s * E }); L.prop('bookshelf', x + s * 9.4, z + 7, { a: -s * E }); hang(L, 'chandelier', x, z, 10, 1.5, 1.2);
      L.spot(id, x + s * 6.5, z, -s * E, { maxY: 1 }); L.spot(id + '_seat', x - s * 7, z + 4, s * E);
      lights(L, x, z, 20, 18, 8, '#fff0d8', 30, 10);
    };
    cls(25, 1, 'history', 'WORLD HISTORY\nMr. Avenovich'); cls(25, -1, 'studies', 'ADVANCED OASIS STUDIES\nMr. Ciders'); cls(5, 1, 'latin', 'LATIN\nPetimus scholam ut\nlitteras discamus');
    // library
    L.room(-18, 5, 24, 18, 10, { ...M, floor: 'floor', wall: 'panel', ceil: 'wood', style: 'library', e: [0, 5] });
    for (let i = 0; i < 8; i++) { L.prop('bookwall', -27.6 + i * 2.7, -3.5); L.prop('bookwall', -27.6 + i * 2.7, 13.5, { a: N }); }
    for (let i = 0; i < 6; i++) L.prop('bookwall', -29.5, -1.75 + i * 2.7, { a: E });
    L.prop('rug', -18, 5, { s: 3, tint: tint('#5a1a1a', '#b09040'), solid: false }); for (const x of [-23, -13]) hang(L, 'chandelier', x, 5, 10, 1.8, 1.2);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) L.prop('chair', -24 + i * 6 + s * 1.2, 5, { a: -s * E, tint: tint('#5a2020'), solid: false });
    for (let i = 0; i < 3; i++) { L.prop('table', -24 + i * 6, 5); L.prop('book', -24 + i * 6, 5, { y: 0.8, rx: -PI / 2, tint: tint('#802020') }); L.prop('desklamp', -23.5 + i * 6, 5, { y: 0.77 }); }
    L.spot('library', -18, 7.5, N); lights(L, -18, 5, 24, 18, 7, '#ffd8a0', 30, 10);
    // zero-g gym
    L.room(20, -20, 28, 26, 16, { floor: 'floor', wall: 'steel', ceil: 'darkmetal', w: [0, 5], style: 'hangar' });
    for (let i = 0; i < 6; i++) { L.add('ring', { x: 12 + (i % 3) * 8, y: 5 + (i % 2) * 4, z: -26 + Math.floor(i / 3) * 12, r: 2, c: '#40c0ff', up: 1 }); L.npc('student', 12 + i * 3, -24 + (i % 3) * 4, i, { st: 'float', y: 3 + i, crowd: i }); }
    L.spot('gym', 12, -20, E); lights(L, 20, -20, 28, 26, 12, '#a0c8ff', 50, 14);
    L.room(-18, -20, 24, 26, 8, { ...M, floor: 'tiles', e: [0, 5] });
    for (let i = 0; i < 6; i++) { const x = -25 + (i % 3) * 6, z = -26 + Math.floor(i / 3) * 11; L.prop('roundtable', x, z, { s: 1.4, tint: tint('#c0c0c0') }); for (let k = 0; k < 4; k++) L.prop('chair', x + Math.sin(k * 1.57 + 0.7) * 1.2, z + Math.cos(k * 1.57 + 0.7) * 1.2, { a: k * 1.57 + 0.7 + PI, tint: tint('#2a4a8a'), solid: false }); }
    for (const z of [-23, -17]) L.prop('servecounter', -28.8, z, { a: E, tint: tint('#2a4a8a') });
    L.spot('cafeteria', -18, -20, W); lights(L, -18, -20, 24, 26, 6, '#fff0e0', 25, 12); L.crowd(6, -18, -20, 8, 'student');
    L.crowd(8, 0, 0, 4, 'student', { wander: 20 });
  }),

  basement: Z({ name: "Aech's Basement", sub: 'Private chat room', look: 'room', indoor: true, safe: true, music: 'chill', sector: 1 }, L => {
    L.room(0, 0, 18, 14, 4.2, { floor: 'carpet', fc: [0.8, 0.6, 0.45], wall: 'panel', ceil: 'plaster', style: 'home' });
    L.prop('pizza', -1.8, 0.1, { y: 0.5, solid: false }); L.prop('clutter', 7.8, -6, { a: -0.5, solid: false }); L.prop('plant', 0.8, 6.2);
    for (let i = 0; i < 8; i++) L.box('carpet', 7.8, 6.5 - (7 - i) * 0.4, 2, 0.3 * (i + 1), 0.4, { y: 0, c: [0.8, 0.6, 0.45] });
    L.start(6, 3, W); door(L, '*back', 8.75, 2, W, 'Leave the Basement', { c: '#4a3020' });
    const C = tint('#6a4a2a');
    L.prop('couch', -2, 2.5, { a: N, tint: C }); L.prop('couch', -4.6, 0, { a: E, tint: C }); L.prop('couch', 0.6, 0, { a: W, tint: C });
    L.prop('coffeetable', -2, 0); L.prop('tv', -2, -6.3); L.prop('stereo', 1, -6.5);
    arcades(L, -8.4, 0, 8, E, 1.1);
    cabinet(L, 'joust', 4, -6.4, S, 'Joust', 'joustcab'); cabinet(L, 'robotron', 5.2, -6.4, S, 'Robotron');
    for (let i = 0; i < 5; i++) L.prop('bookshelf', -6 + i * 1.3, 6.6, { a: N });
    posters(L, ['REVENGE OF THE JEDI', 'TRON', 'KRULL', 'HIGHLANDER', 'LADYHAWKE'], 3.5, 2.2, 6.78, N, 1.5);
    posters(L, ['RUSH 2112', 'BLADE RUNNER', 'WARGAMES'], -5.5, 2.4, -6.78, S, 1.5);
    L.prop('lamp', -6, -6); L.prop('lamp', 2.5, 3); L.prop('armchair', 4, 0.5, { a: W, tint: tint('#7a2a20') });
    L.lamp(-2, 3.5, 0, '#ffc890', 16, 14); L.lamp(-7.5, 1.6, 0, '#8060ff', 10, 8); L.lamp(5, 3.5, -2, '#ffc890', 10, 10); L.lamp(-2, 1.3, -5.5, '#6080ff', 6, 6);
    L.spot('aech', -2, 1.2, N); L.spot('center', 2.5, -2.5, W); L.spot('irok', 5, -3, W); L.spot('seat2', -3.3, 0.2, E); L.spot('seat3', -0.7, -0.3, W); L.spot('door', 6.5, 1, W); L.spot('shelf', -3.5, 5.3, S); L.spot('tv', -2, -4.5, N);
  }),

  forest: Z({ name: 'Ludus Wilds', sub: 'Four hundred kilometres of forest', look: 'forest', r: 180, safe: true, music: 'mystery', sector: 1, rules: 'No PvP', parent: 'ludus',
    terrain: { amp: 7, scale: 70, edge: 50, ground: 'forest', alt: 'grass', rock: 'moss', far: 'forest', grass: 0.6, seed: 4 } }, (L, R) => {
    L.flat(0, 140, 14, 0); L.flat(0, -60, 60, 0, 30);
    L.hill(0, -70, 55, 9, 30);
    L.path([[0, 140], [15, 90], [-10, 40], [0, -5]], 4, 'dirt');
    L.start(0, 140); portal(L, 'ludus', 0, 150, N, 'Back to campus', '#60c0ff', { at: 'edge' });
    L.spot('trail', 12, 90, N, { clear: 6 }); L.spot('glade', -10, 40, N, { clear: 12 });
    // skull of black stones
    const y = 9, skull = [[-14, -10], [-8, -16], [0, -18], [8, -16], [14, -10], [15, 0], [10, 8], [6, 16], [-6, 16], [-10, 8], [-15, 0], [0, 4]];
    skull.forEach(([x, z]) => L.prop('monolith', x, -70 + z, { a: face(x, z, 0, 0), s: 1.2 }));
    L.box('darkrock', -6, -74, 5, 0.3, 5, { y: y - 0.1, solid: false, a: 0.3 }); L.box('darkrock', 6, -74, 5, 0.3, 5, { y: y - 0.1, solid: false, a: -0.3 });
    L.spot('hilltop', 0, -48, N, { clear: 6 }); L.spot('dig', 0, -22, N, { clear: 8 });
    L.add('cave', { x: 0, y: L.y(0, -27), z: -28, a: 0 }); L.solid(0, -31, 10, 5, -2, 8);
    L.exit('tomb', 0, -25, S, { label: 'Enter the Tomb of Horrors', kind: 'cave', need: 7 });
    L.spot('camp', 30, 10, W, { clear: 14 });
    L.scatter(8, (x, z) => L.prop('tent', x, z, { a: R() * 6, tint: tint('#1c2a50', '#c0c0c0'), tag: 'sixers' }), { x: 30, z: 10, r0: 6, r1: 12, any: true });
    L.flat(-80, 20, 15); L.spot('grove', -80, 20, E, { clear: 12 }); L.path([[-10, 40], [-80, 20]], 3);
    for (let i = 0; i < 7; i++) L.prop('mushroom', -80 + Math.cos(i) * 8, 20 + Math.sin(i) * 8, { tint: tint('#40c0ff'), s: 1.5, solid: false });
    forest(L, 700, ['oak', 'maple', 'pine', 'pine', 'spruce'], { r1: 260, pad: 3, s0: 1, s1: 1.9 });
    forest(L, 200, ['fern', 'bush'], { r1: 170, pad: 0.5 });
    rocks(L, 60, { r1: 180, mat: 'moss' });
    L.emit('motes', 0, 2, 40, { c: 'gold', r: 60, amb: 1 });
  }),

  tomb: Z({ name: 'Tomb of Horrors', sub: 'Beneath the skull-faced hill', look: 'tomb', indoor: true, music: 'dungeon', sector: 1, parent: 'forest' }, (L, R) => {
    const T = { floor: 'flag', wall: 'dungeon', ceil: 'darkstone', style: 'tomb' };
    L.room(0, -25, 10, 60, 7, { ...T, floor: 'mosaic', n: [0, 4] });
    L.box('redcarpet', 0, -25, 1.6, 0.02, 58, { y: 0, solid: false });
    L.start(0, 2); L.exit('forest', 0, 4, N, { label: 'Climb out', at: 'dig', kind: 'cave' });
    for (let i = 0; i < 6; i++) { const z = -6 - i * 8; L.prop('spikes', i % 2 ? 3 : -3, z, { solid: false }); L.fx.push({ k: 'trap', x: i % 2 ? 3 : -3, y: 0, z, r: 1.5 }); for (const s of [-1, 1]) { L.sconce(s * 4.78, 3, z - 4, -s * E); L.sign('', s * 4.78, 3.2, z, { a: -s * E, w: 5, h: 3.4, art: 'fresco', glow: 0 }); } }
    L.spot('pits', 0, -8, N); L.spot('lastpit', 0, -48, N);
    L.hall(0, -55, 0, -63, 4, 5, T);
    // monster hall
    L.room(0, -78, 30, 30, 10, { ...T, s: [0, 4], n: [0, 4], e: [0, 4], w: [0, 4] });
    pillars(L, 0, -78, 18, 18, 10, 2, 3, 'dungeon', 0.9);
    for (const [x, z] of [[-13, -65], [13, -65], [-13, -91], [13, -91]]) L.brazier(x, z);
    for (let i = 0; i < 8; i++) L.prop(R.pick(['bones', 'sarcophagus', 'cage']), R.pick([-1, 1]) * R.range(11, 13), -70 - (i % 4) * 5 + (i % 4 > 1 ? -3 : 2), { a: R() * 3, solid: false });
    L.spot('hall', 0, -78, N); L.lamp(0, 7, -78, '#ff9050', 40, 30);
    // chapel of evil
    L.hall(15, -78, 23, -78, 4, 5, T); L.room(35, -78, 24, 20, 10, { ...T, w: [0, 4], floor: 'blackmarble' });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) L.prop('pew', 28 + i * 2.6, -78 + s * 4.5, { a: E });
    L.prop('altar', 44, -78, { a: W, tint: tint('#501060') }); L.prop('chest', 42, -72, { a: W }); L.prop('chest', 42, -84, { a: W }); L.prop('goldpile', 44.5, -74, { solid: false });
    L.lamp(42, 4, -78, '#a040ff', 40, 22); L.lamp(30, 5, -78, '#ff8040', 20, 16); L.spot('chapel', 40, -78, E);
    // sphere of annihilation
    L.hall(-15, -78, -23, -78, 4, 5, T); L.room(-31, -78, 16, 16, 9, { ...T, e: [0, 4] });
    L.prop('devilface', -38, -78, { a: E }); L.lamp(-34, 4, -78, '#40ff60', 30, 18); L.spot('devil', -32, -78, W);
    L.hall(0, -93, 0, -105, 4, 5, T); L.sconce(-1.78, 2.5, -99, E); L.sconce(1.78, 2.5, -99, W);
    // pillared throne room
    L.room(0, -125, 36, 40, 14, { ...T, s: [0, 4], floor: 'blackmarble', wall: 'darkstone' });
    pillars(L, 0, -125, 22, 30, 14, 2, 5, 'blackmarble', 1.1);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) L.brazier(s * 8, -114 - i * 7.5);
    L.prop('throne', 0, -141, { s: 1.3, tag: 'throne' }); L.prop('joustcab', 0, -139, { tag: 'joust', s: 1.3 });
    L.box('redcarpet', 0, -122, 3, 0.02, 32, { y: 0, solid: false });
    L.spot('throne', 0, -136, S); L.spot('kneel', 0, -131, N); L.spot('shadow', 6, -112, N); L.spot('entry', 0, -108, N);
    L.lamp(0, 8, -134, '#ff6040', 60, 30); L.lamp(0, 9, -118, '#ff9050', 40, 30);
  }),

  middletown: Z({ name: 'Middletown', sub: 'Ohio, late autumn 1986 · Sector Seven', look: 'autumn', r: 200, music: 'chill', sector: 7, rules: 'PvP', fare: 100,
    terrain: { amp: 3, scale: 120, edge: 40, ground: 'grass', alt: 'leaves', rock: 'rock', far: 'meadow', grass: 0.7, seed: 8 } }, (L, R) => {
    L.flat(0, 0, 190, 0, 40);
    street(L, 0, 200, 0, -200, 11); street(L, -200, 60, 200, 60, 10); street(L, -200, -60, 200, -60, 10); street(L, 90, 200, 90, -200, 9); street(L, -90, 200, -90, -200, 9);
    lampsAlong(L, 0, 180, 0, -180, 7, 30); lampsAlong(L, -180, -60, 180, -60, 6.5, 36);
    // bus station
    L.house(24, 130, 22, 14, 6, { a: W, wall: 'brick', style: 'shop', floors: 1 }); L.sign('GREYHOUND', 16.8, 5, 130, { a: W, w: 8, h: 1.5, c: '#ffffff', bg: '#1a3a8a' });
    L.prop('phonebooth', 12, 122, { a: W }); L.start(10, 124, N); L.spot('station', 10, 124, N); telepad(L, 12, 142);
    L.prop('bench', 14, 132, { a: W }); L.prop('trashcan', 14, 135);
    // gas station
    L.house(-28, 100, 14, 10, 5, { a: E, wall: 'plaster', style: 'shop' }); L.box('steel', -14, 100, 8, 0.6, 14, { y: 5, solid: false });
    for (const z of [95, 105]) { L.cyl('steel', -14, z, 0.25, 5); L.prop('gaspump', -14, z + 1.5, { a: E }); }
    L.sign('GAS 93¢', -9, 7, 90, { a: E, w: 4, h: 2, c: '#ff3020', bg: '#f0f0e0' }); L.cyl('steel', -9, 90, 0.15, 6); L.spot('gas', -10, 100, W);
    // downtown
    const shops = ['VIDEO FEVER', '20 GRAND PALACE', 'KMART', 'PIZZA', 'RECORDS', 'BOOKS', 'DINER', 'HARDWARE'];
    shops.forEach((t, i) => { const s = i % 2 ? 1 : -1, z = 40 - Math.floor(i / 2) * 22; L.house(s * 20, z, 18, 14, 7, { a: -s * E, wall: 'brick', style: 'shop', c: [R.range(0.8, 1.3), R.range(0.8, 1.1), 1] }); L.sign(t, s * 12.8, 5.2, z, { a: -s * E, w: 9, h: 1.6, c: ['#ff4080', '#ffd040', '#ff3030', '#40ff80'][i % 4], bg: '#101018' }); });
    L.spot('downtown', 0, 20, N); kiosk(L, 10, 50, W); cabinet(L, 'galaga', 11.5, 34, W, 'Galaga');
    L.house(-60, 100, 50, 24, 10, { a: S, wall: 'brick', style: 'shop', floors: 2 }); L.sign('MIDDLETOWN HIGH', -60, 8, 112.2, { w: 14, h: 2, c: '#ffffff', bg: '#602020' }); L.spot('highschool', -60, 118, N);
    // Halliday house on Cleveland Ave
    L.house(40, -80, 14, 10, 6.5, { a: S, wall: 'redsiding', floors: 2 }); L.sign('CLEVELAND AVE', 8, 3, -67, { w: 2.4, h: 0.5, c: '#ffffff', bg: '#1a6a3a', two: 1 }); L.cyl('steel', 8, -67, 0.05, 3);
    L.prop('sedan', 51, -74, { tint: tint('#6a5040') }); L.prop('junkcar', 54.5, -76, { a: 0.2, tint: tint('#4a5a6a') }); L.prop('mailbox', 47, -67, { tint: tint('#202020') });
    door(L, 'halliday', 40, -74.8, S, "Enter Halliday's house", { c: '#e0e0d8' }); L.spot('house', 40, -70, N);
    // bowling alley
    L.house(-130, -85, 36, 24, 8, { a: S, wall: 'concrete', style: 'shop' }); L.sign('MIDDLETOWN LANES', -130, 6.5, -72.8, { w: 16, h: 2.4, c: '#40e0ff', bg: '#200c30' });
    door(L, 'lanes', -130, -72.8, S, 'Enter Middletown Lanes', { c: '#306080', need: 26 }); L.spot('lanes', -130, -69, N);
    for (const x of [-90, 0, 90]) for (let z = -180; z <= 180; z += 24) for (const s of [-1, 1]) {
      const hx = x + s * 20; if (!L.free(hx, z, 5) || Math.abs(z - 60) < 16 || Math.abs(z + 60) < 16 || Math.hypot(hx, z) > 185) continue;
      L.house(hx, z, R.range(10, 13), R.range(8, 10), R() < 0.5 ? 3.6 : 6.2, { a: -s * E, wall: R.pick(['clapboard', 'siding', 'brick', 'clapboard']), c: R.pick([[1, 1, 1], [0.7, 0.85, 1.1], [1.1, 1, 0.7], [0.8, 1, 0.8], [1.2, 0.9, 0.8]]) });
      L.prop('mailbox', x + s * 8, z + 5, { a: -s * E, tint: tint('#303030'), solid: false });
      if (R() < 0.5) L.prop(R.pick(['sedan', 'muscle', 'hatch', 'pickup']), x + s * 12, z + 8.5, { a: s * E, tint: tint(R.pick(CARC)) });
      if (R() < 0.3) { L.npc('raker', x + s * 11, z - 4, R() * 6, { hold: 'rake', crowd: 3 }); L.add('leaves', { x: x + s * 10, y: 0, z: z - 2.5 }); }
    }
    cars(L, 5, 3.5, 150, 3.5, 190); cars(L, 6, -180, 63, -100, 63); cars(L, 5, 100, -57, 180, -57);
    L.spot('raker', -11, -110, E); L.npc('raker', -12, -112, E, { hold: 'rake', name: 'Neighbour' });
    forest(L, 220, ['autumn', 'autumn', 'red', 'oak', 'bare'], { r1: 300, pad: 2 });
    L.mob('sixer', -140, 20, 4, 12, { need: 16 }); L.mob('ganker', 140, 0, 3, 12); L.mob('ganker', 140, -130, 3, 10);
    L.spot('ambush', 60, -60, W); L.crowd(8, 0, 10, 8, 'civ', { wander: 25 });
    L.emit('leaves', 0, 0, 0, { amb: 1 });
  }),

  halliday: Z({ name: "Halliday's House", sub: 'Cleveland Avenue, 1986', look: 'room', indoor: true, safe: true, music: 'chill', sector: 7, parent: 'middletown' }, L => {
    L.room(0, 0, 12, 10, 3.6, { floor: 'orange', wall: 'panel', ceil: 'plaster', n: [3, 3], style: 'home' });
    casement(L, -2.5, -4.8, S, { w: 2.2, h: 1.4, y: 1.2 }); casement(L, -3.5, 4.8, N, { w: 2, h: 1.4, y: 1.2 }); casement(L, 3.5, 4.8, N, { w: 2, h: 1.4, y: 1.2 });
    L.prop('sidetable', 0.1, 1.7); L.prop('coffeetable', -1.5, 0, { a: E, solid: false }); L.prop('bookshelf', 5.55, -2.8, { a: W }); L.prop('bookshelf', 5.55, -1.5, { a: W }); L.prop('dresser', 5.5, 1, { a: W }); L.prop('plant', 5.2, 4.2); L.prop('stereo', -5.5, 3, { a: E });
    L.sign('land', 0.2, 2.1, -4.76, { w: 1.2, h: 0.9, art: 'painting', glow: 0 }); for (let i = 0; i < 5; i++) L.prop('cart', -4.3 + (i % 2) * 0.15, 0.6 + i * 0.12, { y: 0.03 + i * 0.01, rx: -PI / 2, rz: i, solid: false });
    L.start(0, 3.5); door(L, 'middletown', 0, 4.75, N, 'Go outside', { at: 'house', c: '#e0e0d8' });
    L.prop('tv', -5.3, 0, { a: E }); L.prop('atari', -4.4, 0, { a: E, solid: false }); L.prop('couch', 0, 0, { a: W, tint: tint('#5a6a3a') }); L.prop('lamp', -5, -4); L.prop('armchair', -2.5, -3.3, { tint: tint('#8a5a20') });
    L.sign('1984', 5.76, 1.75, 1, { a: W, w: 1.1, h: 0.82, art: 'photo', glow: 0 });
    L.spot('atari', -3.4, 0, W); L.spot('photo', 4.5, 1, E); L.lamp(0, 3, 0, '#ffc890', 12, 12);
    L.hall(3, -5, 3, -9, 3, 3.6, { floor: 'floor', wall: 'plaster' });
    L.room(3, -14, 10, 10, 3.6, { floor: 'carpet', fc: [0.6, 0.5, 0.4], wall: 'wallmustard', ceil: 'plaster', s: [0, 3], style: 'home' });
    casement(L, 0.3, -18.8, S, { w: 1.8, h: 1.4, curtain: [0.4, 0.6, 1.3] }); L.prop('sidetable', -1.3, -12.3, { a: E }); L.prop('dresser', 6.3, -9.5, { a: N }); L.prop('clutter', 0.2, -16.5, { a: 0.8, solid: false }); L.prop('rug', 3, -13.5, { tint: tint('#2a3a6a', '#a08040'), solid: false }); L.prop('bookshelf', 7.5, -17.9, { a: W });
    L.prop('coco', 3, -18.3); L.prop('chair', 3, -17.4, { a: N, tint: tint('#6a4a2a'), solid: false }); L.prop('bed', -1.2, -14, { tint: tint('#2a3a6a') });
    L.prop('boombox', 6.3, -9.5, { y: 1.05, a: N });
    posters(L, ['REAL GENIUS', 'TRON', 'RUSH'], -1.78, 2, -14, E, 1.8); posters(L, ['PINK FLOYD', 'DEVO'], 7.78, 2, -11.5, W, 1.5);
    L.sign('WARGAMES', 7.78, 1.8, -15.5, { a: W, w: 1.2, h: 1.7, art: 'poster', c: '#20c060', glow: 0 }); L.signs[L.signs.length - 1].tag = 'poster';
    L.prop('gate_copper', 7.4, -15.5, { a: W, s: 0.6, tag: 'gate1', solid: false });
    L.prop('bookshelf', 0, -9.4, { a: N });
    L.spot('coco', 3, -16.5, N); L.spot('gate', 6, -15.5, E); L.spot('bedroom', 3, -12, N);
    L.lamp(3, 3, -14, '#ffd8a0', 12, 12); L.lamp(3, 1.3, -17.3, '#60ff80', 1.2, 3.5);
  }),

  gygax: Z({ name: 'Gygax', sub: 'The realms of Greyhawk · Sector Two', look: 'gygax', r: 230, music: 'explore', sector: 2, rules: 'Magic only · PvP', fare: 50, hub: true, raid: [0, -150],
    terrain: { amp: 14, scale: 130, edge: 120, ground: 'grass', alt: 'meadow', rock: 'cliff', far: 'meadow', grass: 1, seed: 21 } }, (L, R) => {
    L.flat(0, 120, 40, 0, 30); L.flat(0, -150, 45, 4, 30); L.flat(-130, 20, 25, 2, 25); L.flat(130, 30, 25, 6, 25); L.flat(-110, -110, 25, 10, 25); L.flat(120, -100, 22, 0, 25);
    L.path([[0, 120], [10, 40], [-10, -50], [0, -150]], 5); L.path([[10, 40], [-60, 30], [-130, 20]], 4); L.path([[10, 40], [70, 40], [130, 30]], 4); L.path([[-10, -50], [-110, -110]], 4); L.path([[-10, -50], [120, -100]], 4);
    // village
    L.start(0, 140); telepad(L, -8, 145); board(L, 9, 138, -0.6); vendor(L, -14, 118, E);
    L.prop('well', 0, 118, { solid: 'post', r: 1.1 });
    ring(9, 30, (x, z, a, i) => { if (i === 4 || i === 5) return; L.house(x, 120 + z, 9, 7, 5, { a: a + PI, wall: i % 2 ? 'stonewall' : 'plaster', roof: 'roof', style: 'medieval', rc: [1.3, 0.9, 0.7], lit: 0.6 }); }, 0.3);
    L.keepT(-40, 100, 4, 16, { roof: 1, rc: [0.5, 0.6, 1.2] }); L.keepT(40, 100, 4, 16, { roof: 1, rc: [0.5, 0.6, 1.2] });
    for (let i = 0; i < 6; i++) { const a = i * 1.05; L.prop('gaslamp', Math.sin(a) * 16, 120 + Math.cos(a) * 16, { solid: 'post' }); L.lamp(Math.sin(a) * 16, 3.4, 120 + Math.cos(a) * 16, '#ffa050', 16, 14); }
    L.prop('keg', 12, 112); L.prop('keg', 13, 113); L.prop('crate', 14, 111, { a: 0.5 }); L.prop('weaponrack', -14, 124, { a: E });
    L.spot('village', 6, 124, W); L.spot('elder', 8, 112, W); L.npc('wizard', 8, 110, S, { name: 'Sage Morden', side: 'gygax' });
    L.crowd(10, 0, 122, 20, 'adventurer');
    // camps
    camp(L, -130, 20, 5, '#7a4a20'); L.mob('kobold', -130, 20, 6, 12); L.spot('kobolds', -112, 22, W);
    camp(L, 130, 30, 6, '#3a4a20'); L.mob('orc', 130, 30, 6, 12); L.spot('orcs', 112, 32, E);
    for (let i = 0; i < 5; i++) L.mob(i % 2 ? 'wolf' : 'kobold', -60 + i * 30, 60 - (i % 2) * 90, 3, 10);
    // ruins
    ring(10, 16, (x, z, a, i) => { if (i % 3) L.cyl('castle', -110 + x, -110 + z, 1.2, R.range(3, 10), { y: 9 }); });
    L.prop('altar', -110, -110, { tint: tint('#203060') }); L.mob('skeleton', -110, -110, 6, 14); L.spot('ruins', -98, -100, W);
    L.mob('spider', 120, -100, 6, 14); L.spot('nest', 108, -92, E); for (let i = 0; i < 8; i++) L.prop('mushroom', 120 + R.range(-15, 15), -100 + R.range(-15, 15), { s: R.range(1.5, 4), tint: tint(R.pick(['#c040ff', '#40ffc0'])), solid: false });
    L.mob('troll', 60, -40, 2, 10); L.mob('golem', -60, -60, 2, 10);
    // dragon arena
    ring(12, 40, (x, z, a) => L.prop('monolith', x, -150 + z, { a, s: 3 }));
    L.prop('goldpile', 0, -175, { s: 5, solid: 'post', r: 4 }); L.prop('bones', 10, -160, { s: 3, solid: false }); L.prop('dragonskull', -25, -170, { a: 0.8, s: 1.2 });
    L.spot('lair', 0, -150, S); L.spot('lairgate', 0, -112, N);
    // far castle
    const cy = L.y(260, -330); L.keepT(260, -330, 14, 90, { y: cy - 10, roof: 1, solid: false }); ring(5, 40, (x, z) => L.keepT(260 + x, -330 + z, 8, 60, { y: cy - 10, roof: 1, solid: false }));
    forest(L, 520, ['oak', 'pine', 'pine', 'maple', 'autumn'], { r1: 380, pad: 6, s0: 1, s1: 2 });
    forest(L, 120, ['bush', 'fern'], { r1: 220 }); rocks(L, 90, { r1: 260, s1: 4 });
    L.emit('birds', 0, 50, 0, { n: 10 });
  }),

  incipio: Z({ name: 'Incipio', sub: 'The crossroads of the OASIS · Sector One', look: 'hub', r: 160, safe: true, music: 'hub', sector: 1, rules: 'No PvP', fare: 0, hub: true,
    terrain: { amp: 0, ground: 'paving', alt: 'paving', rock: 'paving', far: 'concrete' } }, (L, R) => {
    L.add('plaza', { x: 0, y: 0, z: 0, r: 60, mat: 'marble' });
    L.start(0, 30); L.prop('statue', 0, 0, { s: 4, solid: [7, 7, 20] }); L.sign('INCIPIO', 0, 26, 0, { w: 16, h: 4, c: '#ffd890', two: 1 });
    L.add('ring', { x: 0, y: 22, z: 0, r: 14, c: '#ffc060', spin: 1 }); L.add('ring', { x: 0, y: 22, z: 0, r: 17, c: '#60c0ff', spin: -1, tilt: 1 });
    board(L, -18, 22, 0.6); telepad(L, 18, 24); vendor(L, 30, 0, W); kiosk(L, -30, 4, E);
    const gates = [['ludus', 'Ludus', '#60ff90'], ['gygax', 'Gygax', '#ffb040'], ['middletown', 'Middletown', '#ff8040'], ['neonoir', 'Neonoir', '#ff40c0'], ['archaide', 'Archaide', '#40ff60'], ['frobozz', 'Frobozz', '#c0a0ff'], ['tokusatsu', 'Tokusatsu', '#ff4040'], ['chthonia', 'Chthonia', '#a080ff']];
    gates.forEach(([to, label, c], i) => { const a = PI * 0.6 + i / 7 * PI * 0.8; portal(L, to, Math.sin(a) * 50, Math.cos(a) * 50, a + PI, label, c, { need: 'visit' }); L.sign(label.toUpperCase(), Math.sin(a) * 50, 7.5, Math.cos(a) * 50, { a: a + PI, w: 6, h: 1.2, c }); });
    ['joust', 'maze', 'galaga', 'tempest', 'robotron'].forEach((g, i) => cabinet(L, g, -30, -12 + i * 2.4, E, ['Joust', 'Pac-Man', 'Galaga', 'Tempest', 'Robotron'][i]));
    L.spot('plaza', 0, 14, S); L.spot('recruiter', -12, 10, E); L.spot('sponsor', 12, 8, W); L.spot('press', 0, 40, N);
    L.npc('herald', 6, 34, -0.5, { name: 'Gunter Herald', side: 'daily' });
    L.crowd(26, 0, 5, 42, 'adventurer');
    ring(16, 64, (x, z) => { L.prop('streetlamp', x, z, { a: face(x, z, 0, 0), solid: 'post' }); });
    ring(10, 40, (x, z, a) => { if (z > 0) { L.tree('oak', x, z, 1); L.cyl('concrete', x, z, 2, 0.5); } }, 0.3);
    ring(14, 110, (x, z, a, i) => L.tower(x, z, 26, 26, R.range(50, 140), { a, style: i % 3 ? 'glass' : 'spire', glow: R.pick(['#ffc060', '#60c0ff', '#ff60c0']), y: 0 }));
    skyline(L, 70, 180, 600, { h0: 60, h1: 300, w0: 25, w1: 50 });
    for (let i = 0; i < 10; i++) L.emit('flyby', 0, 60 + i * 12, 0, { m: R.pick(['xwing', 'ufo', 'shuttle', 'viper', 'spinner']), r: 120 + i * 25, o: i * 2.1, sp: 0.05 + R() * 0.05 });
  }),

  ioi: Z({ name: 'IOI-1', sub: 'Innovative Online Industries · Sector One', look: 'ioi', r: 90, safe: true, music: 'ioi', sector: 1, story: true, terrain: { amp: 0, ground: 'polished', alt: 'polished', rock: 'steel', far: 'darkmetal' } }, (L, R) => {
    L.add('plaza', { x: 0, y: 0, z: 0, r: 95, mat: 'polished' }); L.add('ring', { x: 0, y: 0.1, z: 0, r: 90, c: '#4080ff' });
    L.start(0, 60); L.prop('reception', 0, 38, { tint: tint(0, 0, '#4080ff'), solid: false }); L.solid(0, 39.8, 5, 1.6, 0, 1.2); L.npc('suitf', 0, 38.8, S, { name: 'Receptionist' });
    L.sign('IOI', 0, 7, 33.6, { w: 10, h: 5, c: '#d0e0ff', font: 'wide' }); L.spot('lobby', 0, 42.5, N); L.spot('greet', 5, 44, S);
    // lobby
    L.box('blackmarble', 0, 33, 18, 11, 1, { y: 0 }); L.box('glow', 0, 33.52, 18, 0.12, 0.05, { y: 10.6, c: [0.4, 1, 3], solid: false }); L.box('glow', 0, 33.52, 18, 0.12, 0.05, { y: 0.3, c: [0.4, 1, 3], solid: false });
    L.box('bluecarpet', 0, 52, 5, 0.03, 20, { y: 0.04, solid: false }); L.box('bluecarpet', 0, 2, 5, 0.03, 60, { y: 0.04, solid: false });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) { const z = 36 + i * 8; L.box('chrome', s * 14, z, 1, 12, 1, { y: 0 }); L.box('glow', s * 13.48, z, 0.05, 10, 0.2, { y: 1, c: [0.4, 1, 3], solid: false }); }
      L.box('chrome', s * 14, 48, 1.2, 1, 25, { y: 12, solid: false });
      L.prop('plant', s * 6, 35.5, { s: 1.6 }); L.prop('bench', s * 10, 48, { a: -s * E }); L.prop('bench', s * 10, 54, { a: -s * E });
      for (let i = 0; i < 5; i++) L.box('glow', s * 3, 32 - i * 12, 0.15, 0.03, 8, { y: 0.04, c: [0.3, 0.8, 2.4], solid: false });
    }
    for (let i = 0; i < 4; i++) L.box('chrome', 0, 36 + i * 8, 29, 0.6, 0.8, { y: 12.2, solid: false });
    L.tower(-45, -60, 16, 16, 220, { style: 'chrome', glow: '#4080ff' }); L.add('orb', { x: 0, y: 120, z: -150, r: 70, mat: 'chrome', ring: 1 }); L.tower(45, -60, 16, 16, 220, { style: 'chrome', glow: '#4080ff' });
    L.prop('shuttle', 40, 40, { y: 4.2, a: -0.8, solid: [5, 12, 6] }); L.spot('shuttle', 32, 44, E);
    // oology floor, open air deck
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) L.prop('habashaw', -50 + j * 5, -10 + i * 6, { a: E, tint: tint(0, 0, '#4080ff') });
    for (let i = 0; i < 4; i++) L.prop('console', -30, -10 + i * 6, { a: W, tint: tint(0, 0, '#4080ff') });
    L.sign('OOLOGY DIVISION · 106', -40, 6, -18, { w: 14, h: 1.6, c: '#80b0ff' }); L.spot('oology', -34, 0, W); L.crowd(6, -36, 0, 8, 'sixer', { wander: 4 });
    L.prop('desk', 0, -20, { s: 1.5 }); L.prop('armchair', 0, -23, { tint: tint('#101828') }); L.prop('chair', 0, -17, { a: N, tint: tint('#202020'), solid: false });
    L.box('glass', 0, -30, 40, 12, 0.3, { y: 0 }); L.spot('office', 0, -15, N); L.spot('sorrento', 0, -22, S);
    for (let i = -4; i <= 4; i++) L.box('chrome', i * 5, -30, 0.3, 12, 0.5, { y: 0, solid: false });
    L.box('chrome', 0, -30, 40.3, 0.6, 0.6, { y: 12, solid: false }); L.box('blackmarble', 0, -30, 40.3, 0.6, 0.6, { y: 0, solid: false });
    L.box('blackmarble', 0, -21, 24, 0.04, 16, { y: 0.04, solid: false }); L.prop('rug', 0, -17, { s: 2, y: 0.08, tint: tint('#1a2a50', '#8090b0'), solid: false });
    for (const s of [-1, 1]) { L.prop('couch', s * 9, -20, { a: -s * E, tint: tint('#e0e0e8') }); L.prop('coffeetable', s * 7, -20, { a: E }); L.prop('plant', s * 11, -28, { s: 1.8 }); L.prop('holo', s * 6, -26, { tint: tint(0, 0, '#4080ff') }); L.emit('holo', s * 6, 0.7, -26, { c: 'cyan' }); }
    L.sign('WADE OWEN WATTS\n700 PORTLAND AVE #56-K', 12, 5, -28, { a: -0.4, w: 8, h: 4, c: '#ff6040', bg: '#200808', art: 'thermal' }); L.signs[L.signs.length - 1].tag = 'dossier';
    for (let i = 0; i < 24; i++) L.npc('sixer', -20 + (i % 8) * 2.2 + (i % 8 > 3 ? 22 : 0), 14 + Math.floor(i / 8) * 3, S, { crowd: i % 12, still: 1 });
    for (let i = 0; i < 8; i++) L.prop('dread', R.range(-900, 900), R.range(-1200, -500), { y: R.range(80, 500), a: R() * 6, s: R.range(1, 2.5), solid: false });
    for (let i = 0; i < 12; i++) L.emit('flyby', 0, 40 + i * 15, 0, { m: 'gunship', r: 150 + i * 20, o: i, sp: 0.06 });
  }),

  holodeck: Z({ name: 'Holodeck Field Trip', sub: 'Mr. Avenovich takes the class anywhere', look: 'holodeck', r: 70, safe: true, music: 'mystery', sector: 1, story: true,
    terrain: { amp: 4, scale: 40, edge: 30, ground: 'moon', alt: 'sand', rock: 'cliff', far: 'moon', tint: [1.5, 1.2, 0.6], seed: 3 } }, (L, R) => {
    L.flat(0, 0, 30, 0, 15); L.start(0, 22);
    // Tut's tomb corner, a museum corner, open Io
    L.room(-18, -10, 14, 14, 7, { floor: 'sand', wall: 'sandstone', ceil: 'sandstone', s: [0, 5], e: [0, 4], style: 'egypt' });
    // pylon gateway and a pair of obelisks
    for (const s of [-1, 1]) {
      L.add('taper', { x: -18 + s * 5.6, y: 0, z: -1.8, w: 6, d: 2.4, h: 9, k2: 0.8, kz: 0.6, mat: 'sandstone', cornice: 1 }); L.solid(-18 + s * 5.6, -1.8, 5.6, 2.2, 0, 9);
      L.add('taper', { x: -18 + s * 4.2, y: 0, z: 3, w: 1.3, d: 1.3, h: 8, k2: 0.65, mat: 'sandstone', c: [1.1, 1, 0.95], cap: 'gold', ch: 0.9 }); L.box('sandstone', -18 + s * 4.2, 3, 1.9, 0.6, 1.9, { y: 0 }); L.solid(-18 + s * 4.2, 3, 1.3, 1.3, 0, 8);
      L.prop('guardian', -18 + s * 3.4, -5, { s: 1.3 }); L.prop('guardian', -18 + s * 2.4, -15.6, { s: 1.4 });
      L.prop('urn', -18 + s * 5.8, -15.8, { s: 1.3, tint: tint('#d8ccb0') }); L.prop('urn', -18 + s * 4.6, -16, { tint: tint('#2a4a8a') });
    }
    L.add('taper', { x: -18, y: 5, z: -1.8, w: 6.4, d: 1.8, h: 1.6, k2: 1, mat: 'sandstone', cornice: 1 }); L.box('sandstone', -18, -1.8, 6, 0.1, 1.8, { y: 4.95, solid: false });
    L.box('gold', -18, -0.88, 3.6, 0.25, 0.08, { y: 5.7, solid: false }); L.box('gold', -18, -0.86, 2.4, 0.2, 0.08, { y: 5.45, solid: false }); L.box('glow', -18, -0.84, 0.6, 0.6, 0.1, { y: 5.5, c: [0.9, 0.35, 0.08], solid: false });
    for (let i = 0; i < 2; i++) { L.sign('', -21.2 + i * 6.4, 3.5, -16.74, { w: 6.2, h: 4, art: 'egypt', glow: 0.02 }); L.sign('', -24.74, 3.5, -13.2 + i * 6.4, { a: E, w: 6.2, h: 4, art: 'egypt', glow: 0.02 }); L.sign('', -11.26, 3.5, -14.6 + i * 9.2, { a: W, w: 4, h: 4, art: 'egypt', glow: 0.02 }); }
    L.lamp(-18, 5, -10, '#ffc070', 30, 16);
    L.prop('goldcoffin', -18, -12, { s: 1.15 }); L.prop('goldpile', -22.5, -13.5, { solid: false }); L.prop('canopic', -13.5, -14.5); L.prop('chest', -22.8, -10, { a: E }); L.prop('chest', -13.2, -5.2, { a: W }); L.prop('goldpile', -13.5, -13, { s: 0.6, solid: false }); L.brazier(-23, -6.5);
    L.spot('tut', -18, -7, N);
    L.wall(10, -20, 28, -20, 8, { mat: 'ivory', y: 0, t: 1 }); L.box('floor', 19, -14, 18, 0.1, 12, { y: 0, solid: false });
    L.box('redcloth', 19, -19.48, 17, 6, 0.04, { y: 0.8, c: [0.6, 0.6, 0.6], solid: false }); L.box('gold', 19, -19.4, 18, 0.3, 0.3, { y: 7, solid: false }); L.box('marble', 19, -19.4, 18, 0.8, 0.3, { y: 0, solid: false });
    for (const x of [10, 28]) { L.add('pillar', { x, y: 0, z: -19.2, r: 0.6, h: 8, mat: 'ivory' }); L.post(x, -19.2, 0.6, 0, 8); L.add('pillar', { x, y: 0, z: -8.5, r: 0.6, h: 8, mat: 'ivory' }); L.post(x, -8.5, 0.6, 0, 8); L.box('ivory', x, -14, 1.4, 1, 12.5, { y: 8, solid: false }); }
    L.box('ivory', 19, -8.5, 19.4, 1, 1.4, { y: 8, solid: false }); L.box('ivory', 19, -20, 19.4, 1, 1.4, { y: 8, solid: false });
    for (let i = 1; i < 6; i++) L.box('darkmetal', 10 + i * 3, -14.2, 0.12, 0.15, 11.5, { y: 8.8, solid: false }); L.box('glass', 19, -14.2, 18, 0.05, 11.5, { y: 8.95, solid: false });
    L.prop('bench', 19, -10.5, { a: N }); L.prop('statue', 12, -11, { s: 0.7, a: 0.6 }); L.prop('statue', 26, -11, { s: 0.7, a: -0.6 });
    [['land', 13.6, 3.9, 4.6, 3.6], ['face', 19, 3.6, 2.6, 3.4], ['sea', 24.4, 3.9, 4.6, 3.6]].forEach(([k, x, y, w, h]) => { L.sign(k, x, y, -19.42, { w, h, art: 'painting', glow: 0.02 }); L.prop('rope', x, -17.8, { s: w / 2.6 }); });
    for (const s of [-1, 1]) { L.box('ivory', 19 + s * 9, -16.5, 0.6, 8, 6, { y: 0 }); L.box('redcloth', 19 + s * 8.68, -16.5, 0.04, 6, 5.4, { y: 0.8, c: [0.6, 0.6, 0.6], solid: false }); L.sign(s < 0 ? 'still' : 'face', 19 + s * 8.62, 3.8, -16.3, { a: -s * E, w: 2.6, h: 3.2, art: 'painting', glow: 0.02 }); }
    L.lamp(19, 6.5, -15, '#ffe0b0', 40, 18);
    L.spot('louvre', 19, -13, N); L.spot('io', 0, 8, N); L.spot('class', 4, 12, N);
    L.crowd(8, 0, 14, 8, 'student', { wander: 3 });
    rocks(L, 50, { r0: 32, r1: 120, mat: 'cliff', s1: 5 });
    for (let i = 0; i < 5; i++) L.emit('smoke', R.range(-150, 150), 0, R.range(-200, -90), { s: 10, c: [0.8, 0.7, 0.3] });
  }),
};
