// Houses, flats and the small towns around them.
import { def, rolling, trees, frontage, lamps, traffic, parked, strollers, gather, seat, sofa, bedAt, onTable, shelfRow, pics, doorAt, mass, earth, L90, PI, fbm } from './kit.js';

const country = (L, o = {}) => {
  L.terrain(L.x0, L.x1, { back: rolling(o.amp ?? 18, 4), flat: 14, g: { a: 'grass', b: 'lawn', tintA: 0xb8d890, ...o.g }, surf: 'grass' });
  L.grass = { color: 0x3a5a18, tip: 0x90a048, tall: 0.35, mask: (x, z) => (Math.abs(z) < 1.2 ? 0.4 : o.bare?.(x, z) ? 0 : 1) };
};

def('house', { name: 'Stanville, Ohio', x0: -26, x1: 30, cam: 13, view: 1, amb: 'suburb', watcher: 'dad', x: { home: 'bed', familiar: true } }, L => {
  country(L, { bare: (x, z) => x > -13 && x < 22 && z > -12 && z < 2 });
  const ext = { ext: 'siding', ec: 0xb8b0a0, h: 2.9 };
  // ground floor: kitchen, living room, garage
  L.room(-12, -5, 0, { ...ext, left: 'door', right: 'door', wc: 0xc8c098, floor: 'lino', win: [[-9.5, 1.4, 1.1, 1.2]], roof: false });
  L.put('counter', -9.5, 0, -2.85); L.put('cooker', -7.9, 0, -2.85); L.put('fridge', -6.2, 0, -2.8); L.put('ktable', -9, 0, -1.3); L.put('chair', -10, 0, -1.3, { ry: L90 });
  L.mark('kitchen', -8.5); L.mark('fridge', -6.3); L.mark('backdoor', -11.2);
  L.room(-5, 5, 0, { ...ext, left: 'none', right: 'door', wc: 0xa89878, wains: 'panel', floor: 'carpet', fc: 0x6a5a48, win: [[2.5]], roof: false });
  L.put('sofa', -1.5, 0, -2.6); L.put('tv', 1, 0.55, -2.8); L.put('sideTable', 1, 0, -2.8); L.put('armchair', 3.6, 0, -2.2, { ry: -0.6 }); L.put('filing', -4.2, 0, -2.8); L.put('desk', 2.6, 0, -1.2, { s: 0.7 });
  pics(L, [-1.5], 0); L.put('floorLamp', -3, 0, -2.8);
  L.room(5, 12, 0, { ...ext, left: 'none', right: 'wall', wall: 'block', wc: 0xb0b0a8, floor: 'slab', fixture: 'tube', lamp: 0xe0e8ff, li: 0.8, roofWalk: true });
  L.put('workbench', 8, 0, -2.8); L.put('chest', 10, 0, -2.8); L.put('rack', 11.2, 0, -2.9, { s: 0.1 }); L.mark('garage', 8.5);
  // upstairs
  L.room(-12, -6, 3.2, { ...ext, right: 'door', wc: 0x8a9aa8, floor: 'boards', win: [[-10.5, 1.2, 1.3]], roof: false });
  bedAt(L, 'bed', -10.6, 3.2); onTable(L, -9.1, 3.2, -2.8, ['tableLamp'], 'nightstand', 0.7); L.put('bookcase2', -7.4, 3.2, -2.95); L.put('frame', -7.4, 4.8, -3.17, { s: 0.7 });
  L.mark('door', -6.8, 3.2);
  L.room(-6, -1, 3.2, { ...ext, left: 'none', right: 'door', wc: 0xa89878, floor: 'boards', roof: false, li: 0.7 });
  pics(L, [-4.5, -2.6], 3.2); L.mark('hall', -3.5, 3.2);
  L.room(-1, 5, 3.2, { ...ext, left: 'none', wc: 0x98887a, floor: 'carpet', fc: 0x5a5048, win: [[3.6, 1.1, 1.2]], roof: false, li: 0.5 });
  bedAt(L, 'dadbed', 1.6, 3.2, 'bed2'); L.put('nightstand', 3.1, 3.2, -2.8); L.put('commode', 4.2, 3.2, -2.8, { s: 0.8 }); L.mark('dadroom', 0, 3.2);
  L.floor(-12, 5, 6.4, { walk: false }); L.gable(-12, 5, 6.1, 2.6); L.box('plain', -12.1, 6.1, -3.4, 5.1, 6.4, 1.3, 0x1c1a18);
  L.box('brick', -12.1, -1, -3.4, 12.1, -0.3, 1.3);
  // yard
  L.put('oakTree', -19, 0, -2.2); L.mark('oak', -18); L.mark('yard', -18); L.mark('start', -16);
  L.row('fence', -26, -14, 4, 0, -7); L.put('mailbox', 15, 0, -1); L.box('concrete', 13, -0.2, -14, 17, 0.03, 6);
  L.put('sedan3', 15, 0.03, -6, { ry: L90 });
  L.put('house2', -34, 0, -22); L.put('house3', 30, 0, -24); L.put('house1', 0, 0, -40);
  trees(L, ['elm', 'oakTree', 'tree2', 'autumn'], 40, -80, 80, -16, -100);
  L.scatter('bush', 8, -26, 28, -9, -5, { skip: x => x > -13 && x < 18 });
  L.posts = [[-8, 0], [1, 0], [-3.5, 3.2]];
  L.itemSpots = { case: [-8, 3.2], books: [-7.2, 3.2], medicine: [-3, 0], food: [-10, 0], files: [-4, 0], desk: [2.5, 0], drawer: [4, 3.2], gloves: [7, 0], light: [15, 0], mask: [10.5, 0], card: [-7.5, 3.2] };
});

def('library', { name: 'Stanville Public Library', x0: -14, x1: 34, cam: 13, view: 1, amb: 'library', x: { home: 'stacks' } }, L => {
  country(L, { bare: (x, z) => x < 14 && z > -8 });
  const o = { h: 4.4, d: 4.5, ext: 'stone', ec: 0xb8b0a0, wc: 0xc8b898, wains: 'panel', wainsH: 1.1, floor: 'parquet', fixture: 'pendant', frame: 0x5a4030 };
  L.room(-14, 0, 0, { ...o, right: 'open', roofWalk: true, win: [[-7, 1.6, 2.4, 1.3]] });
  L.room(0, 12, 0, { ...o, roofWalk: true, left: 'none', right: 'door', win: [[3, 1.6, 2.4, 1.3], [9, 1.6, 2.4, 1.3]] });
  L.zones[0].x1 = 12; L.zones.pop(); L.zones[0].span = 6.5; L.zones[0].lx = -10.75;
  for (const x of [-12, -9.8, -4.2, -2]) L.put('stacks', x, 0, -2.6, { ry: x < -7 ? 0.95 : -0.95 });
  L.put('stacksTall', -12.3, 0, -4.25); L.put('stacksTall', -1.8, 0, -4.25);
  L.mark('stacks', -7); L.mark('shelf', -9.2); L.mark('window', 3); L.mark('start', -5);
  L.put('chainedDoor', -13, 0, -4.4); L.mark('back', -12.8);
  L.put('catalog', 1.2, 0, -4.1); L.mark('catalog', 1.2);
  seat(L, 'table', 5.2, 0, 'chair', 1); L.put('readTable', 6.8, 0, -1.6); L.put('chair', 8.3, 0, -1.6, { ry: -L90 });
  L.put('clock', 6, 0, -4.1); L.mark('clock', 6); L.put('microfilm', 9.5, 0, -4); L.put('microfilm', 10.7, 0, -4);
  L.itemSpots = { f1: [9.5, 0], f2: [1.5, 0], f3: [-11, 0] };
  // crawlspace above the ceiling
  L.box('plain', -14, 4.7, -4.7, 12, 6.4, -4.5, 0x3a3630); L.box('plain', -14.1, 6.4, -4.7, 12.1, 6.8, 1.3, 0x1c1a18);
  L.floors.filter(f => f.kind === 'roof').forEach(f => { f.walk = true; f.kind = 'floor'; f.nospot = true; });
  L.wall(-14, 4.7, 6.4); L.wall(12, 4.7, 6.4); L.box('stone', -14.1, 4.7, -4.5, -13.9, 6.4, 1.3); L.box('stone', 11.9, 4.7, -4.5, 12.1, 6.4, 1.3);
  L.zones.push({ x0: -14, x1: 12, y0: 4.65, y1: 6.4, c: 0xffc080, i: 0.5, span: 8, lx: -10, ly: 6 });
  L.mark('ceiling', -4, 4.7); L.put('box', 2, 4.7, -3); L.put('box', 2.6, 4.7, -3.2, { ry: 1 });
  L.box('stone', -14.3, 6.8, -4.8, 12.3, 7.3, 1.5, 0xb8b0a0); L.box('stone', -14.1, -1, -4.7, 12.1, -0.3, 1.3, 0x4a4640);
  // lawn
  L.mark('front', 11); L.mark('lawn', 19); L.mark('exit', 31);
  L.box('paving', 12, -0.2, -1.2, 60, 0.02, 1.2);
  L.put('elm', 17, 0, -5); L.put('elm', 26, 0, -7); L.put('parkBench', 21, 0, -2.2); L.put('parkLamp', 15, 0, -2); L.put('parkLamp', 29, 0, -2);
  L.put('church', 40, 0, -40, { ry: 0.5 }); L.put('house1', 10, 0, -40);
  trees(L, ['elm', 'oakTree', 'tree2'], 40, -60, 90, -14, -100);
});

def('road', { name: 'The open road', x0: -50, x1: 50, cam: 17, amb: 'road', surface: 'hard' }, L => {
  L.sectioned = false;
  L.terrain(-50, 50, { back: rolling(30, 8), flat: 16, g: { a: 'grass', b: 'dirt', tintA: 0xb0b890, tintB: 0x908070 }, surf: 'hard' });
  L.box('asphalt', -400, -0.3, -9, 400, 0.02, -1.5);
  for (let x = -200; x < 200; x += 8) L.box('plain', x, 0.02, -5.3, x + 4, 0.03, -5.15, 0xd8b040);
  L.row('pole', -120, 120, 24, 0, -11); L.row('railFence', -60, 10, 4, 0, -14);
  L.put('barn', -25, 0, -50, { ry: 0.6 }); L.put('sign', 5, 0, -18); L.put('house3', -60, 0, -45);
  trees(L, ['oakTree', 'tree2', 'pine', 'autumn'], 70, -200, 200, -25, -160);
  L.scatter('tuftGrass', 60, -60, 60, -16, -10); L.scatter('tuftGrass', 30, -60, 60, 3, 8);
  L.mark('start', -40); L.mark('mid', -10);
  // roadside steakhouse
  L.box('slab', 14, -0.3, -14, 50, 0.03, -1.5);
  L.room(24, 38, 0, { h: 3.4, left: 'glass', ext: 'planks', ec: 0x8a6040, wc: 0xa08060, wains: 'panel', floor: 'tile', li: 0.35, win: [[28, 2.4, 1.5], [34, 2.4, 1.5]] });
  L.gable(24, 38, 3.7, 2.4, 'roof', 0x806050);
  for (const x of [27, 30.5, 34]) L.put('booth', x, 0, -2.4);
  L.mark('inside', 35.5); L.put('sedan2', 19, 0.03, -2.6); L.mark('car', 19);
  L.put('gasStation', -70, 0, -24);
  traffic(L, 3, -7, ['truck', 'sedan', 'pickup']); L.movers.forEach((m, i) => { m.y = 0.02; m.z = i % 2 ? -7 : -3.5; m.span = 300; });
  L.ride = ['car', 'bus'];
});

def('station', { name: 'Bus station', x0: -16, x1: 24, cam: 13, amb: 'station', watcher: 'agent' }, L => {
  L.street(-16, 24, { back: -30 });
  L.room(-12, 8, 0, { h: 3.6, d: 4, left: 'door', right: 'door', ext: 'brick', wc: 0xb8c0b0, wains: 'walltile', floor: 'terrazzo', fixture: 'tube', lamp: 0xe8f0ff, ceil: 'ceiling', roofWalk: true });
  L.put('reception', 2, 0, -2.6); L.mark('counter', 2); L.put('departures', 2, 1.9, -3.9, { s: 0.8 });
  L.put('airSeats', -5, 0, -3.3); L.put('airSeats', -8, 0, -3.3); L.put('vending', 6.5, 0, -3.5); L.put('payphone', -10.5, 0, -3.6); L.mark('phone', -10.3);
  L.put('wallClock', -6, 2.4, -3.95, { s: 2 }); L.mark('start', -9); L.mark('door', 7);
  L.box('plain', -6, 3.9, -1, 2, 5, -0.7, 0x203a70); L.put('neon', -2, 4.45, -0.6, { c: 0x80b0ff });
  L.put('bus', 16, 0, -3.2); L.mark('bus', 12);
  gather(L, 3, -9, -3, 0, -2.2);
  frontage(L, -60, 60, ['store2', 'store1', 'store4', 'store3'], -16);
  lamps(L, 12, 40, 18, -6); L.put('litterBin', 10, 0, -1.5);
});

def('hotel', { name: 'A Brooklyn hotel', x0: -12, x1: 14, cam: 13, amb: 'room', x: { home: 'room', city: true } }, L => {
  L.street(-12, 14);
  const o = { ext: 'brick', h: 2.9, wall: 'paper', wc: 0xc8b8a0, floor: 'boards', li: 0.8 };
  L.room(-10, 8, 0, { ...o, h: 3.4, right: 'door', wall: 'plaster', wc: 0x8a7a68, wains: 'panel', floor: 'tile', roof: false });
  L.put('door', -8.6, 0, -3.15); L.mark('stair', -8.6); L.stairwell = { at: 'stair', to: 'room' };
  L.put('reception', -4, 0, -2.4); L.mark('desk', -4); L.mark('lobby', 5); L.mark('start', 5);
  L.put('armchair', 2, 0, -2.5); L.put('ficus', 4, 0, -2.8); L.put('radiator', -7.2, 0, -3); pics(L, [0, 2], 0);
  L.box('wood', -5.2, 1.4, -3.2, -2.8, 2.4, -3.1, 0x6a5040);
  mass(L, -10.1, 8.1, 3.48, 6.7); L.box('brick', -10.1, 3.48, 1.2, 8.1, 6.7, 1.31);
  for (let i = 0; i < 6; i++) L.quad('win', -7.9 + i * 3, 4.4, 1.33, 1.2, 1.6, i % 2 ? 0xc89050 : 0x101418);
  // top floor
  const y = 7;
  L.room(-10, -3, y, { ...o, right: 'door', win: [[-7.5, 1.2, 1.4]], roof: false });
  bedAt(L, 'bed', -8.6, y); onTable(L, -6.9, y, -2.8, ['tableLamp'], 'nightstand', 0.7); L.put('commode', -4.6, y, -2.8); L.put('radiator', -7.5, y, -3.05);
  L.mark('room', -6, y); L.mark('pile', -5, y);
  L.room(-3, 3, y, { ...o, left: 'none', right: 'door', wall: 'peel', wc: 0xa0a090, floor: 'carpet', fc: 0x5a3a30, li: 0.6, roof: false });
  L.put('door', 0, y, -3.15); L.mark('bathdoor', 2.2, y);
  L.room(3, 8, y, { ...o, left: 'none', wall: 'walltile', wc: 0xc0c8c0, floor: 'tile', lamp: 0xe0f0e8, roof: false });
  L.put('tub', 6.8, y, -2.7); L.put('sink', 4.8, y, -2.9); L.put('toilet', 5.7, y, -2.8);
  L.mark('bath', 5.5, y); L.mark('bucket', 6.8, y); L.mark('lock', 3.8, y);
  L.box('plain', -10.1, y + 2.96, -3.4, 8.1, y + 3.4, 1.3, 0x1c1a18); L.floor(-10, 8, y + 3.4, { walk: false });
  L.put('waterTower', -4, y + 3.4, -6, { s: 0.6 });
  frontage(L, -70, -11, ['tenement2', 'tenement1', 'tenement4', 'tenement3'], -6); frontage(L, 9, 70, ['tenement3', 'tenement1', 'tenement2', 'tenement4'], -8);
  L.itemSpots = { blanket: [-8, y], bag1: [-5, y], bag2: [-4.2, y] };
});

def('flat', { name: 'East Flatbush, Brooklyn', x0: -14, x1: 24, cam: 14, amb: 'room', watcher: 'cop', x: { city: true, familiar: true } }, L => {
  L.street(-14, 24);
  const o = { ext: 'brick2', h: 3, roof: false };
  // downstairs
  L.room(-12, 4, 0, { ...o, right: 'door', wc: 0xa8a090, floor: 'lino', win: [[-8], [-2]], li: 0.7 });
  L.put('sofa', -5, 0, -2.6); L.mark('down3', -5, 0, { seat: 0.42, z: -2.5, face: 0 }); L.put('tv', -10, 0.55, -2.8); L.put('sideTable', -10, 0, -2.8); L.put('ktable', 0.5, 0, -2.4); L.put('cabinet', 2.8, 0, -2.8);
  L.room(4, 10, 0, { ...o, left: 'none', right: 'door', wc: 0x8a8070, floor: 'tile', li: 0.6 });
  L.mark('down', 4.8); L.mark('down2', 3); L.put('mailbox', 9, 0, -2.9, { s: 0.8 });
  L.stairs(9.6, 0, 5.4, 3.3, 'wood', { z0: -3, z1: -1.8 });
  // Davy's floor
  const y = 3.3;
  L.room(-12, -8, y, { ...o, right: 'door', wall: 'walltile', wc: 0xd0d8d8, floor: 'tile', lamp: 0xf0f4ff });
  L.put('tub', -10.8, y, -2.7); L.put('sink', -9, y, -2.9); L.mark('bath', -9.8, y);
  L.room(-8, -2, y, { ...o, left: 'none', right: 'door', wc: 0xb8c0c8, win: [[-5]] });
  bedAt(L, 'bed', -6.4, y, 'bed2'); L.put('bookcase', -3, y, -2.95); L.mark('bed2', -3.6, y);
  L.room(-2, 10, y, { ...o, floorTo: 5.4, left: 'none', wc: 0xd8ccb4, win: [[1.5, 1.6, 1.6], [6.5, 1.6, 1.6]] });
  shelfRow(L, 3.2, 4.4, y); shelfRow(L, -0.2, 0, y); L.put('rug', 2.5, y, -1.2);
  sofa(L, 'couch', 3.6, y, 'sofa', -2.2); seat(L, 'chair', 1.4, y, 'lounge', 1, -1.6);
  L.put('sideTable', -1.3, y, -2.2); L.put('phone', -1.4, y + 0.55, -2.2); L.put('machine', -1.15, y + 0.55, -2.1);
  L.mark('phone', -1.2, y); L.mark('desk', -0.8, y); L.mark('start', 0.5, y); L.mark('spot', 3, y); L.mark('kitchen', 0, y); L.mark('door', 4.8, y);
  L.put('door', 7.5, y, -3.15, { s: 0.9 });
  L.box('plain', -12.1, y + 3.06, -3.4, 10.1, y + 3.5, 1.3, 0x1c1a18); L.floor(-12, 10, y + 3.5);
  L.put('acUnit', -6, y + 3.5, -2); L.put('waterTower', 4, y + 3.5, -7, { s: 0.6 });
  // the telemarketers next door
  L.room(14, 24, 0, { h: 3, left: 'glass', ext: 'concrete', wc: 0xc0c0b8, floor: 'carpet', fc: 0x505860, fixture: 'tube', lamp: 0xe8f0ff, ceil: 'ceiling', roofWalk: true });
  for (const x of [16.5, 19.5, 22.5]) { L.put('desk', x, 0, -2.5, { s: 0.9 }); L.put('phone', x, 0.71, -2.5); L.put('chair2', x, 0, -1.7, { ry: PI }); }
  L.mark('office2', 19); L.mark('curb', 12); L.put('taxi', 12, 0, -4.2, { ry: 1.2 });
  frontage(L, -70, -13, ['tenement1', 'tenement4', 'tenement2'], -6); frontage(L, 11, 70, ['tenement3', 'tenement2', 'tenement1'], -10);
  L.itemSpots = { purse: [-3, 0], album: [-10, 0], book: [2.5, 0], shelf1: [-1, y], shelf2: [3.5, y], shelf3: [-3, y], desk: [-4.5, y], stash: [-11, y] };
});

def('stillwater', { name: 'Stillwater, Oklahoma', x0: -12, x1: 16, cam: 12, amb: 'room', watcher: 'agent' }, L => {
  L.land(-12, 16, 'grass', { c: 0xb0c890 });
  L.room(-10, 8, 0, { h: 3, right: 'door', ext: 'brick2', wc: 0xd0c8b8, floor: 'carpet', fc: 0x8a8070, win: [[-6, 1.8, 1.4], [3, 1.8, 1.4]] });
  L.put('tv', -8.5, 0.55, -2.7, { s: 1.3 }); L.put('sideTable', -8.5, 0, -2.7); L.mark('tv', -8); L.put('tapeRack', -3.8, 0, -3);
  shelfRow(L, -2.5, 1, 0); L.put('sofa', -0.5, 0, -2.2); L.put('tripod', 4.5, 0, -1.4, { ry: PI }); L.mark('cam', 5.3); L.mark('spot', 0.5);
  L.mark('start', -2); L.mark('door', 7); L.put('counter', 6.3, 0, -2.85, { s: 0.8 }); L.put('rug', 0, 0, -1);
  L.box('brick2', -10.1, 3.3, -8, 8.1, 6.5, 1.3); for (let i = 0; i < 5; i++) L.quad('win', -7.75 + i * 3.5, 4.2, 1.34, 1.5, 1.4, i === 2 ? 0xc89050 : 0x101418);
  L.box('concrete', 8, -0.2, -1.5, 16, 0.02, 1.5); L.row('railing', 10, 14, 4, 0, -1.6);
  L.put('apartments', 30, 0, -25); L.put('apartments', -30, 0, -28);
  trees(L, ['tree2', 'oakTree'], 25, -70, 70, -14, -80);
  L.itemSpots = { pans: [6, 0], tapes: [-3.8, 0], cam: [4.5, 0], books: [-1.5, 0] };
});

def('den', { name: "Millie's apartment", x0: -9, x1: 12, cam: 11, amb: 'room' }, L => {
  L.land(-9, 12, 'grass', { c: 0xb0c890 });
  L.room(-8, 7, 0, { h: 3, right: 'door', ext: 'brick2', wc: 0xc8b8a0, wains: 'panel', wainsH: 0.9, floor: 'floor', win: [[-4.5, 1.8, 1.5], [2.5, 1.6, 1.5]] });
  sofa(L, 'couch', -1, 0, 'sofaLong'); L.put('coffee', -1, 0, -1.3); L.put('rug', -1, 0, -1.3, { s: 1.2 });
  for (const [x, z, s] of [[-7.2, -2.6, 1.3], [-5.5, -2.8, 1.1], [-3.3, -2.8, 1.4], [1.2, -2.8, 1.2], [4, -2.7, 1.3], [-6.5, -1.6, 1]]) L.put('houseplant', x, 0, z, { s, ry: x });
  L.put('ficus', -6.3, 0, -2.6, { s: 1.2 }); L.put('ficus', 5.2, 0, -2.7); L.put('bookcase2', 2.6, 0, -2.95); L.put('houseplant', 2.6, 1.3, -2.95);
  L.put('floorLamp', -2.8, 0, -2.8); pics(L, [-1], 0.2); L.put('armchair', 1.6, 0, -1.8, { ry: -0.8 });
  L.mark('start', 4.5); L.mark('door', 6.2); L.mark('door2', -6.5); L.put('door', -6.5, 0, -3.15);
  L.gable(-8, 7, 3.3, 2.2); L.box('concrete', 7, -0.2, -1.5, 14, 0.02, 1.5);
  L.put('apartments', 25, 0, -25); trees(L, ['tree2', 'elm'], 20, -60, 60, -12, -70);
});

def('party', { name: 'A house party', x0: -16, x1: 22, cam: 13, view: 1, amb: 'party', watcher: 'bully' }, L => {
  country(L, { bare: (x, z) => x > -10 && x < 18 && z > -6 && z < 2 });
  L.box('deck', -12, -0.3, -3.4, -9, 0.02, 1.3); L.mark('porch', -10.5); L.mark('start', -14);
  L.room(-9, 11, 0, { h: 3.2, d: 4, left: 'door', right: 'glass', ext: 'siding', ec: 0x9aa8b0, wc: 0xb09888, floor: 'floor', lamp: 0xff9a70, li: 0.9, win: [[-5, 1.8, 1.5], [7, 1.8, 1.5]] });
  L.gable(-9, 11, 3.5, 3, 'roof', undefined, 4.2);
  L.put('bar', 3, 0, -2.8); L.put('backbar', 3, 0, -3.85); L.mark('bar', 3); L.mark('bar2', 4.6);
  L.put('amp', -7.5, 0, -3.5); L.put('drums', -6, 0, -3.2); L.put('sofa', 8, 0, -3.4); onTable(L, 10, 0, -3.6, ['phone']); L.mark('phone', 9.8);
  L.put('stringLights', -4, 2.9, -2); L.put('stringLights', 5, 2.9, -2.5);
  L.box('plain', -8.3, 1.2, -4, -8.2, 1.35, -3.97, 0xffffff); L.mark('switch', -8.2); L.mark('door', -8);
  gather(L, 8, -7, 9, 0, -1.8, { clip: 'dance' }); gather(L, 3, 0, 6, 0, -1.6, { clip: 'drink' });
  L.box('paving', 11, -0.3, -5, 19, 0.03, 2); L.mark('patio', 14); L.mark('patio2', 15.6); L.mark('patio3', 17);
  L.put('bistro', 16, 0, -3.2); L.put('stringLights', 15, 3, -2); L.put('hedge', 20, 0, -5);
  L.light(15, 2.8, -1.5, 0xffb060, 10, 12);
  trees(L, ['oakTree', 'elm', 'tree2'], 30, -70, 70, -12, -80); L.put('house2', 35, 0, -25);
});

def('main', { name: 'Main Street, Stanville', x0: -36, x1: 36, cam: 16, amb: 'town', watcher: 'man' }, L => {
  L.street(-36, 36, { back: -12 });
  frontage(L, -90, 90, ['store1', 'store3', 'cinema', 'store2', 'store4', 'store1', 'store3', 'store4', 'store2'], -5);
  lamps(L, -40, 40, 14, 1.8, 'parkLamp');
  // ice cream counter and tavern
  L.box('gloss', -6, 0, -4.6, -2, 1.05, -3.8, 0xc02828); L.box('gloss', -6.1, 1.05, -4.7, -1.9, 1.12, -3.7, 0xf0f0f0); L.put('awning', -4, 2.6, -5);
  L.put('neon', -4, 3.9, -4.7, { c: 0xff8060 }); L.mark('counter', -4);
  L.put('neon', 14, 3.4, -4.7, { c: 0xff5030 }); L.mark('door', 14); L.put('door', 14, 0, -4.9);
  L.put('meter', 10, 0, 1.6); L.mark('meter', 10); L.put('sedan3', 10, -0.15, 3.6);
  parked(L, [-28, -16, 26], 3.6, ['pickup', 'wagon', 'sedan']);
  L.put('parkBench', -20, 0, -3.5); L.put('hydrant', 3, 0, 1.7); L.put('litterBin', 20, 0, 1.5); L.put('payphone', 28, 0, -4.5);
  for (const x of [-24, 6, 32]) L.put('tree2', x, 0, -3.8, { s: 0.7 });
  L.mark('start', -22); strollers(L, 5, -34, 34, -2.5);
  L.put('church', 0, 0, -70, { ry: 0.4, s: 1.3 }); trees(L, ['elm', 'oakTree'], 20, -100, 100, -30, -80);
});

def('florida', { name: 'Pine Bluffs, Florida', x0: -30, x1: 30, cam: 16, amb: 'suburb', watcher: 'cop', x: { sunny: true } }, L => {
  country(L, { amp: 4, g: { a: 'lawn', b: 'grass', tintA: 0xc0e090 } });
  L.box('concrete', -1, -0.2, -6, 1, 0.02, 2); L.box('asphalt', -200, -0.3, 3, 200, 0.02, 10);
  L.put('ranch', -0.5, 0, -10.5); L.mark('door', 0); L.put('ranch', -24, 0, -14); L.put('ranch', 24, 0, -13);
  L.put('taxi', -14, 0.02, 4.5); L.mark('car', -14); L.mark('start', -18);
  L.scatter(['palm', 'palm2'], 30, -80, 80, -60, -6, { skip: (x, z) => Math.abs(x) < 9 && z > -16 });
  L.scatter(['bush', 'blooms'], 24, -40, 40, -6, -4); L.put('mailbox', 4, 0, 2, { s: 0.8 });
  trees(L, ['pine', 'tree2'], 30, -120, 120, -30, -120);
});

def('cemetery', { name: 'Olive Branch Cemetery', x0: -30, x1: 30, cam: 15, amb: 'park', watcher: 'cop', x: { home: 'grave' } }, L => {
  country(L, { amp: 10 });
  L.box('gravel', -200, -0.3, -1, 200, 0.02, 1, 0xc8c0b0);
  for (let r = 0; r < 5; r++) for (let x = -40; x < 40; x += 2.6) if (L.r() < 0.8) L.put(L.r() < 0.08 ? 'obelisk' : L.r() < 0.6 ? 'grave' : 'grave2', x + L.r() * 0.5, 0, -3 - r * 3.5, { ry: L.r.range(-0.08, 0.08), many: true });
  L.put('grave2', 6, 0, -1.8, { s: 1.2 }); L.put('bouquet', 6.3, 0, -1.4); L.mark('grave', 5.4); L.mark('side', 9);
  L.put('wreath', 7.6, 0, -2.2); L.mark('start', -20); L.mark('car', -22); L.put('taxi', -26, 0, -3, { ry: 0.2 });
  L.row('ironFence', -60, 60, 4, 0, -22);
  trees(L, ['oakTree', 'elm', 'pine'], 14, -40, 40, -8, -20, { skip: x => Math.abs(x - 6) < 5 }); trees(L, ['oakTree', 'pine', 'palm'], 40, -120, 120, -26, -120);
});

def('campus', { name: 'Campus, Stillwater', x0: -30, x1: 30, cam: 16, amb: 'park' }, L => {
  country(L, { amp: 6 });
  L.box('brick2', -200, -0.3, -1.3, 200, 0.02, 1.3, 0xc0a090);
  L.put('campusHall', 12, 0, -26); L.put('apartments', -16, 0, -12); L.box('concrete', -17, -0.2, -6, -15, 0.02, -1);
  L.put('door', -16, 0, -5.95); L.mark('door', -16); L.mark('start', -19); L.mark('walk', 8);
  lamps(L, -26, 30, 14, -2.2, 'parkLamp');
  for (const x of [-6, 2, 20]) L.put('parkBench', x, 0, -2.4);
  trees(L, ['elm', 'autumn', 'oakTree'], 16, -40, 40, -6, -14, { skip: x => Math.abs(x + 16) < 11 }); trees(L, ['elm', 'oakTree'], 30, -120, 120, -40, -120);
  L.row('hedge', -4, 26, 6, 0, -4.5); strollers(L, 5, -28, 28, -2.8);
});

def('lodge', { name: 'Serenity Lodge, West Texas', x0: -24, x1: 30, cam: 16, view: 2, amb: 'desert', x: { sunny: true } }, L => {
  L.terrain(-24, 30, { back: rolling(60, 5, 0.004, 0.05), flat: 16, g: { a: 'desert', b: 'gravel', rock: 'cliff' } });
  L.room(-8, 4, 0, { h: 3.2, right: 'door', ext: 'stucco', ec: 0xc8a080, wc: 0xd0b090, floor: 'tile', fc: 0xc89878, win: [[-5, 1.4, 1.4], [1.5, 1.4, 1.4]], frame: 0x5a3a28 });
  for (let x = -7.5; x < 4; x += 1.2) L.box('wood', x, 3.0, -3.2, x + 0.18, 3.2, 1.2, 0x6a4a30);
  L.put('daybed', -5.5, 0, -2.6); L.put('ktable', 0.5, 0, -2.2); L.put('paper', 0.5, 0.76, -2.2); L.put('chair', 1.5, 0, -2.2, { ry: -L90 }); L.put('rug', -2, 0, -1.2);
  L.box('glass', -2.5, 1.2, -3.2, -1.7, 2.2, -3.17, 0x8090a0); L.mark('table', 0.5); L.mark('start', 2.5);
  L.box('stucco', -8.2, 3.5, -3.5, 4.2, 4.1, 1.4, 0xc8a080);
  L.put('lodge', -26, 0, -16); L.put('mesa', 200, -10, -900); L.put('mesa', -400, -10, -1200, { s: 1.4 });
  L.scatter(['agave', 'yucca', 'cactus', 'sage', 'ocotillo'], 60, -60, 60, -50, -4, { skip: (x, z) => x > -36 && x < 6 && z > -22 });
  L.scatter(['mesquite'], 8, -50, 50, -40, -8);
});
