// Airports, aircraft, ships and foreign shores.
import { def, trees, lamps, strollers, gather, seat, shell, diners, L90, PI, fbm } from './kit.js';

const hall = { h: 6, d: 6, wc: 0xd0ccc4, floor: 'terrazzo', fixture: 'tube', lamp: 0xf0f4ff, ceil: 'ceiling', li: 1.1 };

def('airport', { name: 'Airport terminal', x0: -26, x1: 34, cam: 15, view: 4, amb: 'airport', watcher: 'agent', x: { home: 'gate' } }, L => {
  L.land(-26, 34, 'concrete', { c: 0xa8a8a4 });
  L.room(-24, 20, 0, { ...hall, right: 'door', ext: 'concrete', win: [[-2, 8, 3.6, 1.2], [10, 8, 3.6, 1.2]], frame: 0x50555a });
  L.box('concrete', -24.5, 6.3, -7, 21, 7, 1.6, 0xd8d8d4);
  L.put('checkin', -18, 0, -4.8); L.put('checkin', -14.5, 0, -4.8); L.put('departures', -16, 2.8, -5.85);
  for (const x of [-3, 0, 9, 12]) L.put('airSeats', x, 0, -4.8);
  L.put('payphone', -9, 0, -5.6); L.put('payphone', -8, 0, -5.6); L.mark('phone', -8.5);
  L.box('plain', 14.5, 0, -6, 17.5, 3, -5.8, 0x30343a); L.box('lamp', 15, 3.2, -6, 17, 3.7, -5.9, 0xe0a030); L.mark('gate', 16);
  // observation deck
  L.deck(-6, 6, 3.2, 'concrete', { z0: -3, z1: 1.2, c: 0xb0b0b0 }); L.row('railing', -4, 4, 4, 3.2, -2.9);
  for (const x of [-5.8, 5.8]) L.box('steel', x - 0.1, 0, -2.9, x + 0.1, 3, -2.7, 0x606870);
  L.stairs(-11, 0, -6, 3.2, 'concrete', { z0: -2.6, z1: -1.4 }); L.mark('deck', 2, 3.2);
  L.mark('start', -20);
  strollers(L, 6, -22, 18, -3.4); gather(L, 3, 13, 18, 0, -4.5);
  L.put('limo', 28, 0, -3); L.mark('curb', 25); L.put('ficus', 21.5, 0, -3);
  L.put('controlTower', 60, 0, -60); L.put('terminalBldg', 110, 0, -80);
});

def('terminal', { name: 'International arrivals', x0: -18, x1: 18, cam: 14, view: 4, amb: 'airport', watcher: 'guard', x: { sealed: true } }, L => {
  shell(L, -18, 18, 0, 5, 5);
  L.room(-18, 18, 0, { ...hall, h: 5, d: 5, wc: 0xb8c0b0, wains: 'walltile', wainsc: 0x90a8a0, win: [[11, 9, 3, 1]], frame: 0x40484a, li: 0.9 });
  L.put('checkin', -6, 0, -2.6); L.box('clear', -7.5, 1.1, -2.6, -4.5, 2.3, -2.56, 0xa0c0c0); L.mark('desk', -6);
  L.put('stanchion', -11, 0, -2.5); L.put('stanchion', -13.5, 0, -2.5);
  L.put('checkin', 2, 0, -3.6, { c: 0xc0a0a0 }); L.put('departures', 2, 2.6, -4.85); L.mark('desk2', 2);
  L.put('airSeats', 10, 0, -4); L.mark('window', 12); L.mark('start', -14);
  L.put('suitcase', -10, 0, -3.5); L.put('suitcase', 5, 0, -4, { ry: 1 });
  gather(L, 5, -16, -9, 0, -3.4, { yaw: L90 });
});

def('airfield', { name: 'Pine Bluffs airfield', x0: -26, x1: 26, cam: 17, amb: 'suburb', x: { sunny: true } }, L => {
  L.terrain(-26, 26, { back: () => 0, flat: 80, g: { a: 'lawn', b: 'grass', tintA: 0xc0e090 }, surf: 'hard' });
  L.box('tarmac', -300, -0.3, -40, 300, 0.02, 6, 0xd0d0d0);
  L.put('propPlane', 10, 0, -16, { ry: 0.4 }); L.put('hangar', -30, 0, -50); L.put('windsock', 22, 0, -8);
  L.put('taxi', -8, 0, -3); L.mark('car', -8); L.mark('start', -2);
  L.row('railFence', -60, 60, 4, 0, -70); L.scatter(['palm', 'palm2', 'pine'], 40, -150, 150, -160, -75);
});

def('tarmac', { name: 'Airfield apron', x0: -50, x1: 50, cam: 20, amb: 'tarmac', watcher: 'guard', x: { home: 'cart' } }, L => {
  L.land(-50, 50, 'tarmac', { c: 0xe0e0e0, z0: -1500, z1: 100, ext: 1500 });
  for (let x = -100; x < 100; x += 10) L.box('plain', x, 0, -3, x + 6, 0.01, -2.8, 0xd0a020);
  L.box('plain', -400, 0, -120, 400, 0.02, -119, 0xe0e0e0);
  // the jet sits with its near wing over the lane
  const px = 14, pz = -8;
  L.put('airliner', px, 0, pz);
  L.put('airstair', px + 13.6 - 4.4, 0, pz + 3.0);
  L.floor(px + 12.8, px + 14.6, 3.3, { solid: false, kind: 'perch', nospot: true }); L.mark('door', px + 13.6, 3.3, { z: pz + 3 });
  // wing chord at 8 m out from the fuselage
  L.floor(px - 4.5, px - 0.5, 3.75, { solid: false, kind: 'perch', nospot: true }); L.mark('wing', px - 2.5, 3.75);
  L.floor(px + 4, px + 6, 3.3, { solid: false, kind: 'perch', nospot: true }); L.mark('window', px + 5, 3.3, { z: pz + 2.4 });
  L.put('baggage', -14, 0, -2.4); L.put('baggage', -10.6, 0, -2.4); L.mark('cart', -12);
  L.put('baggage', 40, 0, -3); L.put('generator', 43, 0, -3); L.put('barrel', 44.5, 0, -3.4);
  L.mark('start', -40); L.mark('spot', 0); L.mark('spot2', 6);
  L.cyl('plain', 1, 0, -1.5, 2.2, 0.012, 0x3a3a3a, { n: 20 });
  L.put('payphone', -30, 0, -3); L.mark('phone', -30); L.box('concrete', -32, 0, -6, -28, 3, -3.4, 0xb0aca0);
  L.put('floodlight', -22, 0, -12); L.put('floodlight', 46, 0, -14); L.light(-22, 13, -10, 0xffe0b0, 60, 40); L.light(46, 13, -12, 0xffe0b0, 60, 40);
  L.put('terminalBldg', -60, 0, -110); L.put('controlTower', 60, 0, -160); L.put('hangar', 140, 0, -140);
  L.put('airliner', -90, 0, -70, { ry: 2.6 }); L.put('fireTruck', -60, 0, -30, { ry: 0.3 });
  L.mover('airliner', { x: 0, y: 60, z: -600, v: 50, span: 2400, far: true });
  L.put('hills', 0, 0, -1600, { s: 1.5 }); L.put('hills', 1500, 0, -1800, { s: 1.5 });
});

def('cabin', { name: 'Airliner cabin', x0: -16, x1: 16, cam: 11, view: 4, amb: 'cabin', watcher: 'captor', x: { sealed: true } }, L => {
  shell(L, -16, 16, 0, 2.5, 2.6);
  const o = { h: 2.5, d: 2.6, zf: 1.0, wc: 0xd8d4cc, floor: 'carpet', fc: 0x3a4058, fixture: 'tube', lamp: 0xfff0d8, ceil: 'plaster', cc: 0xe0dcd4, cut: 0x8a8e94 };
  const win = []; for (let x = -12; x < 8; x += 0.9) win.push([x, 0.3, 0.42, 1.05]);
  L.room(-16, 9, 0, { ...o, right: 'open', win });
  L.room(9, 12.5, 0, { ...o, left: 'none', right: 'door', wall: 'plain', wc: 0xa8a8a0, floor: 'lino', fc: 0x808080 });
  L.room(12.5, 16, 0, { ...o, left: 'none', wall: 'plain', wc: 0x50555a, lamp: 0x80c0ff, li: 0.7, fixture: false, win: [[14.5, 1.6, 0.7, 1.2]], frame: 0x303030 });
  L.box('gloss', -16, 1.75, -2.6, 8.5, 2.3, -1.9, 0xd8d4cc); // overhead bins
  for (let x = -16; x < 8.5; x += 1.5) L.box('plain', x, 1.75, -1.9, x + 0.02, 2.3, -1.89, 0x808080);
  for (let x = -13; x < 8; x += 1.0) {
    L.put('cabinSeats', x, 0, -1.6);
    if (L.r() < 0.45) L.folk(x + 0.05, 0, -1.1 - Math.floor(L.r() * 3) * 0.5, { yaw: L90, clip: 'seated' });
  }
  L.put('galley', 10.7, 0, -2.1, { s: [0.9, 0.95, 0.8] }); L.put('curtain', 9, 0, -1.8, { ry: L90, s: 0.8, c: 0x6070a0 });
  L.put('cockpit', 15.4, 0, -0.8); L.mark('cockpit', 14.3, 0, { seat: 0.42, z: -0.3, face: 1 });
  L.mark('start', 10.5); L.mark('mirror', 9.6); L.mark('seat', -13); L.mark('front', 5);
  L.posts = [[-9, 0], [-3, 0], [3, 0]]; L.floors.forEach(f => { if (f.x0 > 12) f.nospot = true; });
});

def('train', { name: 'Night train', x0: -60, x1: 60, cam: 18, view: 1, amb: 'train', x: { speed: 30, sectioned: false } }, L => {
  L.box('gravel', -400, -1, -6, 400, -0.1, 6, 0x807870); L.box('grass', -2000, -3, -2000, 2000, -0.6, 200, 0x607050);
  for (const z of [-0.75, 0.75]) L.box('steel', -400, -0.1, z - 0.04, 400, 0, z + 0.04, 0x909090);
  const stops = [];
  for (let i = 0; i < 5; i++) {
    const x = -46 + i * 23;
    L.room(x - 10.5, x + 10.5, 1.1, { h: 2.6, d: 1.6, zf: 1.2, left: 'door', right: 'door', ext: 'iron', wc: 0xb8b0a0, floor: 'carpet', fc: 0x404858, lamp: 0xffd8a0, cut: 0x70747a, win: [-8, -5, -2, 1, 4, 7].map(k => [x + k, 1.8, 0.9, 1.0]), frame: 0x606468, roofWalk: true });
    L.box('plain', x - 10, 0.4, -1.3, x + 10, 0.8, 1.0, 0x1a1a1c); L.box('gloss', x - 10.5, 1.5, -1.85, x + 10.5, 1.8, -1.8, 0x2a3a7a);
    for (const k of [-8, -6.5, 6.5, 8]) L.box('plain', x + k - 0.45, 0, -0.9, x + k + 0.45, 0.8, 0.9, 0x111111);
    for (let k = -8; k <= 8; k += 2) L.put('cabinSeats', x + k, 1.1, -1.0, { s: [1, 1, 0.6], c: 0xc08070 });
    if (i < 4) L.floor(x + 10.5, x + 12.5, 1.1, { solid: false });
    stops.push([x + (i % 2 ? 4 : -3), i % 2 ? 4.0 : 1.1]);
  }
  L.mark('start', -50, 1.1); L.rideStops = stops.slice(1);
  for (let i = 0; i < 12; i++) L.mover('pole', { x: i * 25, y: -0.6, z: -8, v: -30, span: 300, far: true });
  for (let i = 0; i < 16; i++) L.mover(i % 2 ? 'pine' : 'farTree', { x: i * 31, y: -0.8, z: -30 - (i % 4) * 15, v: -30, span: 500, far: true });
  for (let i = 0; i < 4; i++) L.mover('house' + (1 + i % 3), { x: i * 150, y: -0.6, z: -90, v: -30, span: 600, far: true });
  L.put('hills', 0, -5, -900, { s: 1.3 });
});

def('london', { name: 'London', x0: -34, x1: 34, cam: 17, amb: 'city', grade: { dens: 0.003, fogK: 1.1 }, x: { city: true } }, L => {
  L.deck(-200, 200, 0, 'paving', { z0: -2.6, z1: 20 }); L.floors[0].x0 = -34; L.floors[0].x1 = 34;
  L.box('stone', -200, -6, -3, 200, 0.9, -2.5, 0xa8a090);
  L.water = { y: -5, color: 0x1a2420, shallow: 0x3a4a40, flow: [1, 0] };
  L.box('stone', -800, -8, -400, 800, 0, -160, 0x908878);
  L.put('palace', 40, 0, -200); L.put('clockTower', -75, 0, -190);
  L.put('midrise', -350, -10, -400); L.put('midrise', 400, -10, -420);
  // a bridge across the river
  L.box('stone', -150, 3, -170, -138, 5, 0, 0x8a9a88); for (let z = -150; z < 0; z += 40) L.box('stone', -150, -6, z, -138, 3, z + 6);
  lamps(L, -30, 30, 12, -2.75, 'parkLamp'); L.props.forEach(p => { if (p.m === 'parkLamp') p.y = 0.9; });
  for (const x of [-18, 6]) L.put('parkBench', x, 0, -1.9);
  // red telephone box
  L.box('gloss', -9.5, 0, -2.3, -8.5, 2.5, -1.3, 0xb01818); L.quad('win', -9, 0.8, -1.28, 0.7, 1.3, 0xe0c090); L.box('gloss', -9.55, 2.5, -2.35, -8.45, 2.7, -1.25, 0xb01818);
  for (let i = 1; i < 3; i++) L.box('gloss', -9.35 + i * 0.233, 0.8, -1.3, -9.32 + i * 0.233, 2.1, -1.26, 0xb01818);
  L.mark('phone', -9); L.mark('start', -24); L.mark('end', 20);
  L.mover('fishingBoat', { x: 0, y: -5, z: -60, v: 3, span: 400, s: 2, bob: 0.1, far: true });
  trees(L, ['elm', 'tree2'], 5, -40, 40, -1.8, -1.8, { s0: 0.6, s1: 0.8, skip: x => Math.abs(x + 9) < 6 || Math.abs(x + 18) < 4 || Math.abs(x - 6) < 4 });
  strollers(L, 4, -30, 30, -1.2);
});

def('coast', { name: 'Tigzirt, Algeria', x0: -44, x1: 50, cam: 17, view: 3, amb: 'sea', x: { sunny: true, kill: -8, sectioned: false, home: 'beach' }, watcher: 'guard' }, L => {
  // promenade, then a beach below it, then the pier
  L.deck(-120, -6, 6, 'cobble', { z0: -40, z1: 40, thick: 20 }); L.box('sandstone', -120, -10, -40, -5.9, 5.7, 40.1, 0xd8c8a8); L.floors[0].x0 = -44;
  L.cut(-38, -28); L.room(-38, -28, 6, { h: 3.4, left: 'door', right: 'door', ext: 'stucco', ec: 0xf0ece4, wc: 0xe8dcc8, floor: 'tile', fc: 0xc8a080, wains: 'walltile', wainsc: 0x6080c0, win: [[-35.5, 1.2, 1.6]], frame: 0x2a5a9a });
  L.box('stucco', -38.1, 9.7, -8, -27.9, 15, 1.3, 0xf0ece4); for (let i = 0; i < 3; i++) { L.quad('win', -36 + i * 3, 11, 1.33, 1.1, 1.8, 0x101418); for (const s of [-0.85, 0.85]) L.box('plain', -36 + i * 3 + s - 0.28, 11, 1.3, -36 + i * 3 + s + 0.28, 12.8, 1.36, 0x2a5a9a); }
  L.put('reception', -31.5, 6, -2.4); L.mark('desk', -31.5, 6); L.put('rug', -34, 6, -1); L.put('ficus', -37, 6, -2.7); L.mark('door', -27, 6);
  L.mark('start', -41, 6);
  for (const x of [-22, -17, -12]) { L.put('umbrella', x, 6, -3); L.put('bistro', x, 6, -2.6, { ry: L90 }); }
  L.mark('terrace', -17, 6); gather(L, 3, -24, -10, 6, -3.6);
  L.put('medHouse', -70, 6, -14); L.put('medHouse', -16, 6, -22); L.put('medHouse', -40, 12, -45); L.put('medHouse', -90, 14, -50);
  L.box('rock', -200, -10, -80, 0, 14, -40, 0xc0b0a0);
  L.row('railing', -26, -10, 4, 6, -6);
  for (const x of [-25, -8]) L.put('palm', x, 6, -8);
  L.stairs(-6, 6, 4, 0, 'sandstone', { z0: -2, z1: 1.2, fill: true });
  L.wall(-6, 0, 5.6);
  // beach sloping to the sea, then a pier climbing out over it
  L.rock('sand', -6, 40, -60, 40, (x, v) => { const z = -v; return [x, -Math.max(0, v - 3) * 0.4 - Math.max(0, x - 26) * 0.8, z, 1]; }, { step: 2 });
  L.floor(4, 22, 0, { kind: 'ground', thick: 3, surf: 'dirt' });
  L.mark('beach', 8); L.mark('beach2', 14);
  L.put('umbrella', 12, 0, -2.8); L.put('lounger', 14.5, 0, -2.6); L.put('umbrella', 20, 0, -3); L.put('ruin', 15, -0.5, -4.5, { s: 0.8 });
  L.put('boulderA', 25, -1.5, -6, { s: 1.5 }); L.put('palm2', 6.5, 0, -3.5);
  const py = 5;
  L.stairs(22, 0, 30, py, 'planks', { z0: -1.6, z1: 1.0 });
  L.deck(30, 50, py, 'planks', { z0: -2, z1: 1.6, thick: 0.4 });
  for (let x = 26; x <= 50; x += 4) for (const z of [-1.8, 1.4]) L.cyl('planks', x, -8, z, 0.2, 8 + Math.min(py, (x - 22) * 0.625) - 0.2, 0x807060, { n: 8 });
  for (const x of [33, 41, 49]) L.put('bollard', x, py, -1.7);
  L.put('crate', 37, py, -1.4, { ry: L90 }); L.put('barrel', 38.5, py, -1.5);
  L.mark('dock', 45, py); L.mark('dock2', 46.8, py); L.mark('pier', 35, py);
  L.drop = { x: 48.5, y: py, dir: 1, floor: -2.5, water: true };
  L.water = { y: -2.5, color: 0x0a3a58, shallow: 0x2a90a0, wave: 0.25 };
  L.mover('fishingBoat', { x: 40, y: -2.7, z: -12, bob: 0.15 }); L.mover('fishingBoat', { x: 60, y: -2.7, z: -30, bob: 0.15, ry: 2.5 });
  L.mover('yacht', { x: 120, y: -2.7, z: -260, bob: 0.2, far: true }); L.mover('sailboat', { x: 20, y: -2.7, z: -180, bob: 0.2, far: true });
  L.put('hills', -700, -5, -900, { s: 1.2 });
});

const cockpit = L => {
  // an open-sided cabin so the passengers can be seen
  L.put('heliOpen', 0, 0, 0); L.floor(-2.4, 2.4, 0, { nospot: true });
  L.mover('rotor', { x: -0.6, y: 3.5, z: 0, spin: 23 });
  L.mark('pilot', 1.9, 0, { seat: 0.44, z: -0.5, face: 1 }); L.mark('seat', 0.3, 0, { seat: 0.44, z: 0, face: 1 }); L.mark('back', -1.5, 0, { seat: 0.44, z: -0.4, face: 1 });
  L.mark('start', 0.3);
};
def('heli', { name: 'Off Alexandria', x0: -10, x1: 40, cam: 18, amb: 'heli', grade: { fogY: -30, dens: 0.0006 }, x: { sunny: true, kill: -60, pitch: 0.12 } }, L => {
  cockpit(L);
  L.water = { y: -30, color: 0x0a3450, shallow: 0x1a6a88, wave: 0.6, flow: [-4, 0] };
  // the deck behind the funnel of the ship below
  L.put('cruiseShip', 46, -30, -40);
  L.floor(30, 34, -14, { solid: false, kind: 'perch', nospot: true });
  L.mark('stack', 32, -14, { z: -40 });
});
def('flight', { name: 'Over Egypt', x0: -10, x1: 10, cam: 16, amb: 'heli', grade: { fogY: -60, dens: 0.0005 }, x: { sunny: true, kill: -90, pitch: 0.14 } }, L => {
  cockpit(L);
  L.height = (x, z) => -60 - (Math.abs(z + 80) < 20 ? 0 : 0) + 12 * fbm(x * 0.004, z * 0.006, 3) * Math.min(1, Math.max(0, (-z - 450) / 200));
  L.ground = { a: 'sand', b: 'desert', far: 'sand', tintA: 0xf0d8b0, inner: 200, cx: 0, cz: -200, n: 100 };
  L.box('steel', -4000, -60, -80, 4000, -58.5, -78.5, 0x8a8a88);
  L.put('pyramids', -300, -62, -1500, { s: 1.3 });
  for (let i = 0; i < 14; i++) L.mover(i % 3 ? 'palm' : 'medHouse', { x: i * 90, y: -60, z: -100 - (i % 5) * 60, v: -40, span: 1260, s: i % 3 ? 2 : 1, far: true });
  for (let i = 0; i < 6; i++) L.mover('hoodoo', { x: i * 400, y: -62, z: -500 - (i % 3) * 150, v: -40, span: 2400, s: 4, far: true });
});

def('fort', { name: 'Citadel of Qaitbay', x0: -36, x1: 36, cam: 18, amb: 'sea', watcher: 'guard', x: { sunny: true } }, L => {
  L.land(-36, 36, 'sandstone', { z0: -20, z1: 10, ext: 20, c: 0xe0c8a0 });
  L.water = { y: -4, color: 0x0a3450, shallow: 0x2a7a90, wave: 0.4 };
  L.put('fort', -10, -1, -50, { s: 0.8 });
  L.mark('start', -28);
  // rampart
  L.cut(6, 36);
  L.box('sandstone', 6, 0, -8, 36, 8, 1.3, 0xe0c8a0); L.floor(6, 36, 8, { thick: 8 }); L.wall(6, 0, 7.7);
  for (let x = 6; x < 36; x += 2.4) L.box('sandstone', x, 8, -3.2, x + 1.4, 9.4, -2.6, 0xe0c8a0);
  L.stairs(-6, 0, 6, 8, 'sandstone', { z0: -2.6, z1: -1.2, fill: true, c: 0xd8c098 });
  L.mark('wall', 24, 8); L.mark('wall2', 26, 8);
  L.put('tripod', 14, 8, -2); L.put('tripod', 30, 8, -2); gather(L, 4, 12, 32, 8, -1.8, { yaw: PI });
  L.put('helicopter', -20, 0, -8); L.put('rotor', -20.3, 3.6, -8);
  for (let x = -50; x < 6; x += 3) L.box('sandstone', x, 0, -14, x + 1.6, 1.2, -13.4, 0xe0c8a0);
  L.put('cruiseShip', 250, -4, -900, { s: 1.5 }); L.put('medHouse', -120, -4, -120, { s: 2 });
  L.scatter('palm', 6, -50, -36, -12, -6);
});

def('ship', { name: 'The Argos', x0: -40, x1: 40, cam: 17, view: 3, amb: 'ship', watcher: 'captor', x: { sectioned: false, kill: -12, home: 'stack', through: 4 } }, L => {
  const H = 3.4, W = 0xeeeeea, o = { h: H - 0.3, d: 4, ext: 'gloss', ec: W, cut: 0x5a6068, wc: 0xe0dcd0 };
  L.water = { y: -6, color: 0x0a3450, shallow: 0x1a6a88, wave: 0.5, flow: [-3, 0] };
  L.slab('gloss', [[-46, -9], [40, -9], [50, -1], [52, 3.4], [-46, 3.4]], -14, -4.3, W);
  L.slab('gloss', [[-44, -9], [40, -9], [44, -0.3], [-45, -0.3]], -4.3, 1.3, 0x24365e);
  L.slab('gloss', [[40, -0.3], [44, -0.3], [50, 3.4], [40, 3.4]], -4.3, 1.3, W); L.slab('gloss', [[-45, -0.3], [-40, -0.3], [-40, 3.4], [-46, 3.4]], -4.3, 1.3, W);
  L.box('gloss', -44.8, -1.6, 1.3, 43.4, -1.2, 1.32, 0xc8a040); L.box('gloss', -44.3, -7, 1.3, 41, -5, 1.33, 0x8a2a20);
  // deck 0: engine room, galley, stores
  const ind = { ...o, wall: 'iron', wc: 0x9098a0, floor: 'metal', fixture: 'tube', lamp: 0xd8e8ff, roof: false };
  L.room(-40, -16, 0, { ...ind, right: 'door' }); L.put('engine', -33, 0, -2.6, { s: 0.85 }); L.put('engine', -25, 0, -2.6, { s: 0.85 }); L.put('generator', -19, 0, -3);
  L.box('steel', -40, 2.6, -3.8, -16, 2.8, -3.6, 0xb07040); L.itemSpots = { plans: [-36, 0], jackets: [-12, 0] };
  L.room(-16, -4, 0, { ...ind, left: 'none', right: 'door' }); L.put('jackets', -12, 0, -3); L.put('jackets', -11.3, 0, -3.2); L.put('ring', -8, 1.4, -3.9); L.put('crate', -6, 0, -3); L.put('barrel', -14.5, 0, -3.4);
  L.room(-4, 14, 0, { ...ind, left: 'none', right: 'door', wall: 'walltile', wc: 0xe0e0e0 }); L.put('galley', 0, 0, -3.3); L.put('galley', 4, 0, -3.3); L.put('galley', 8, 0, -3.3); L.put('chainedDoor', 12, 0, -3.9); L.mark('galley', 10);
  L.room(14, 40, 0, { ...ind, left: 'none', wall: 'plaster', wc: 0xc8c0b0, floor: 'carpet', fc: 0x504060 });
  for (let x = 18; x < 38; x += 5) L.put('door', x, 0, -3.95);
  // deck 1: gallery and lounge
  const y1 = H;
  L.room(-40, -10, y1, { ...o, right: 'door', roof: false, nofloorAbove: true, wc: 0x6a7a88, floor: 'parquet', wains: 'panel' });
  for (let i = 0; i < 7; i++) L.put('painting' + (1 + i % 3), -37 + i * 4, y1 + 1.2, -3.95);
  L.mark('gallery', -26, y1); L.box('plain', -12.5, y1 + 1.2, -4, -11, y1 + 2.2, -3.95, 0x2a5a9a); L.mark('map', -11.8, y1);
  L.room(-10, 22, y1, { ...o, left: 'none', right: 'door', roof: false, wc: 0xc8a868, floor: 'carpet', fc: 0x7a2a30, wains: 'panel', fixture: 'chandelier', lamp: 0xffc880, win: [[-4, 3, 1.4, 1.2], [14, 3, 1.4, 1.2]], frame: 0xb08a48 });
  L.put('bar', 5, y1, -3); L.put('backbar', 5, y1, -3.8); diners(L, -6, y1, -3); diners(L, 17, y1, -3); L.put('ficus', 0, y1, -3.5); L.put('ficus', 10, y1, -3.5);
  gather(L, 6, -2, 12, y1, -2.2, { pose: 'ground' });
  L.mark('lounge', -8, y1); seat(L, 'lounge2', 2, y1, 'chair3', 1, -1.2); L.mark('lounge3', 0.8, y1); L.mark('lounge4', 11, y1); L.mark('lounge5', 12.5, y1); L.mark('middle', 6, y1);
  L.room(22, 40, y1, { ...o, left: 'none', right: 'wall', floorTo: 34, ceil: false, floor: 'carpet', fc: 0x504060, win: [[27, 2, 1.3, 1.1]] });
  L.stairs(39.4, y1, 34, y1 + H, 'wood', { z0: -3, z1: -1.6 }); L.mark('stairs', 25, y1);
  // deck 2: boat deck
  const y2 = H * 2;
  L.deck(-40, 34, y2, 'boards', { z0: -8, z1: 1.3, c: 0xd8c8b8 }); L.deck(40, 50, y2, 'boards', { z0: -8, z1: 1.3, c: 0xd8c8b8 });
  L.box('boards', 34, y2 - 0.3, -8, 40, y2, -3.2, 0xd8c8b8);
  L.floors = L.floors.filter(f => f.kind !== 'roof');
  L.box('gloss', -30, y2, -12, 26, y2 + H, -5, W); for (let x = -28; x < 24; x += 2.5) L.quad('win', x, y2 + 1, -4.97, 1.8, 1.2, 0x101418);
  for (const x of [-26, -16, 12, 22]) { L.put('lifeboat', x, y2 + 0.6, -3); for (const s of [-2.5, 2.5]) L.box('gloss', x + s - 0.1, y2, -3.2, x + s + 0.1, y2 + 3, -3, W); }
  L.mark('boats', 6, y2); L.row('shipRail', -38, -34, 4, y2, -7.8); L.row('shipRail', 28, 48, 4, y2, -7.8);
  L.mark('rail', 44, y2); L.x1 = 48;
  for (const x of [-6, -2, 2]) L.put('deckChair', x, y2, -3.5);
  // deck 3: sun deck and funnel
  const y3 = y2 + H;
  L.deck(-30, 26, y3, 'boards', { z0: -12, z1: 1.3, c: 0xd8c8b8 }); L.floors.at(-1).x1 = 14; L.floor(24, 26, y3, { nospot: true }); L.row('shipRail', -28, 24, 4, y3, -11.8);
  L.slab('gloss', [[-12, y3], [-2, y3], [-4, y3 + 10], [-13, y3 + 10]], -9, -3.5, 0x2c3c58); L.slab('plain', [[-12.6, y3 + 6], [-3.2, y3 + 6], [-3.4, y3 + 7], [-12.7, y3 + 7]], -9.05, -3.45, 0x8a3028); L.slab('plain', [[-12.9, y3 + 8.6], [-3.7, y3 + 8.6], [-4, y3 + 10.1], [-13.05, y3 + 10.1]], -9.05, -3.45, 0x1a1a1c);
  L.mark('stack', -16, y3); L.mark('start', -16, y3); L.emit('chimney', -8, y3 + 10, -6, 3);
  L.put('vent', -24, y3, -4); L.put('vent', 4, y3, -5);
  for (const x of [0, 6, 10]) L.put('lounger', x, y3, -3);
  L.room(14, 24, y3, { ...o, left: 'door', roofWalk: true, win: [[19, 7, 1.3, 1.2]], frame: 0x404040, lamp: 0xc0e0ff, li: 0.7 });
  L.put('cockpit', 23, y3, -2); L.cyl('gloss', 18, y3 + H, -3, 0.2, 8, W); L.box('gloss', 16, y3 + 9, -3.1, 20, y3 + 9.3, -2.9, W);
  L.posts = [[-30, y1], [-5, y2], [20, y2], [28, 0]];
  L.pond = [56, -6];
});

// A harbour built for the co-op rescue: quays, warehouses and a crane.
def('harbor', { name: 'Storm harbour', x0: -50, x1: 50, cam: 20, amb: 'sea', watcher: 'guard', x: { sectioned: false, kill: -8, city: true } }, L => {
  L.water = { y: -3, color: 0x0c2430, shallow: 0x1c4a58, wave: 0.4 };
  const quay = (x0, x1) => { L.deck(x0, x1, 0, 'concrete', { z0: -30, z1: 6, thick: 8, c: 0x9a9890 }); L.box('plain', x0, -0.25, 6, x1, 0, 6.02, 0xc8a020); };
  quay(-60, -14); quay(-6, 22); quay(30, 60);
  for (const x of [-16, -4, 20, 32]) L.put('bollard', x, 0, -2.5);
  // containers to climb
  const box = (x0, x1, y0, y1, c, walk = true) => { L.box('shutter', x0, y0, -2.4, x1, y1, 1.2, c); if (walk) { L.floor(x0, x1, y1, { thick: y1 - y0 }); L.wall(x0, y0, y1 - 0.3); L.wall(x1, y0, y1 - 0.3); } };
  const C = [0xa03a2a, 0x2a5a8a, 0x3a7a4a, 0xc08a2a, 0x6a6a70];
  box(-34, -28, 0, 2.6, C[0]); box(-28, -22, 0, 2.6, C[1], false); box(-28, -22, 2.6, 5.2, C[2]);
  box(2, 8, 0, 2.6, C[3]); box(8, 14, 0, 2.6, C[4], false); box(8, 14, 2.6, 5.2, C[0], false); box(8, 14, 5.2, 7.8, C[1]);
  box(36, 42, 0, 2.6, C[2], false); box(36, 42, 2.6, 5.2, C[3]);
  for (let i = 0; i < 26; i++) { const x = -70 + (i % 13) * 11 + (i > 12 ? 3 : 0), z = i > 12 ? -22 : -12, n = 1 + Math.floor(L.r() * 3); if ((x > -20 && x < -2) || (x > 18 && x < 34)) continue; for (let k = 0; k < n; k++) L.box('shutter', x, k * 2.6, z, x + 6, k * 2.6 + 2.6, z + 2.4, C[(i + k) % 5]); }
  // gantry crane over the middle quay
  for (const x of [-2, 18]) for (const z of [-6, -3]) L.box('steel', x - 0.3, 0, z - 0.3, x + 0.3, 12, z + 0.3, 0xc85a20);
  L.box('steel', -12, 12, -6.5, 30, 12.4, 1.2, 0xc85a20); L.floor(-12, 30, 12.4, { thick: 0.4 });
  L.row('railing', -10, 26, 4, 12.4, -6.3); L.box('gloss', 16, 9.6, -5.5, 19, 12, -3.5, 0xd8d8d0); L.quad('win', 17.5, 10.4, -3.48, 2.4, 1.2, 0xc0d0e0);
  L.box('steel', -10.05, 6, -1, -9.95, 12, -0.9, 0x222222); L.box('shutter', -13, 3.4, -2.2, -7, 6, 0.2, C[4]); L.floor(-13, -7, 6, { thick: 2.6, solid: false });
  // lighthouse
  L.cyl('stucco', 46, 0, -5, 2.6, 14, 0xe8e4dc, { r2: 1.8 }); L.cyl('gloss', 46, 5, -5, 2.33, 3, 0xb02a20, { r2: 2.16 });
  L.box('steel', 42, 9.7, -8, 50, 10, 1.2, 0x404448); L.floor(42, 50, 10, { thick: 0.3 }); L.row('railing', 44, 48, 4, 10, -7.8);
  L.cyl('glow', 46, 14, -5, 1.2, 2, 0xffe0a0); L.cyl('gloss', 46, 16, -5, 1.8, 1.5, 0xb02a20, { r2: 0.1 });
  // safe zone: a rescue tent
  L.box('cloth', -48, 3, -6, -40, 3.2, -1.5, 0xe06020); for (const x of [-48, -40]) for (const z of [-6, -1.6]) L.box('steel', x - 0.05, 0, z - 0.05, x + 0.05, 3, z + 0.05, 0x888888);
  L.put('gurney', -46, 0, -4, { ry: L90 }); L.put('medkit', -42, 0, -3); L.light(-44, 2.6, -2, 0xfff0d0, 14, 14);
  L.put('floodlight', -20, 0, -16); L.put('floodlight', 34, 0, -16); L.light(-20, 12, -8, 0xffe0b0, 50, 40); L.light(34, 12, -8, 0xffe0b0, 50, 40);
  L.put('yacht', 26, -3, -40, { ry: 0.3 }); L.put('cruiseShip', -120, -3, -260); L.put('fishingBoat', -10, -3.2, -30, { s: 1.5 });
  L.put('skyline2', 0, -10, -700); L.put('hangar', -90, 0, -60);
  L.mark('start', -44);
});
