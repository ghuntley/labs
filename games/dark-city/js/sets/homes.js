// Where people live and work.
import { def, N, S, E, W, win, fakeDoor, hang, wear, seat, body, held, card } from './common.js';
import { at, swingBulb } from './pieces.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };

// ---------------------------------------------------------------- police station offices
add('precinct', { look: 'office', amb: 'office', name: 'Police headquarters', surface: 'stepTile' }, (k, o) => {
  // bullpen z 0..10, Walenski's office west, Bumstead's east, chief's north-east handled elsewhere
  k.room(-8, 0, 8, 8, { h: 3.6, wall: 'plasterWorn', floor: 'linoleum', trim: 'woodPainted', color: 0x8a9480, n: [[-5, 1.2], [4, 1.2]] });
  k.room(-8, -6, -2, 0, { h: 3.6, wall: 'plasterWorn', floor: 'floorboards', s: false, color: 0x7a8070 });
  k.room(1, -6, 8, 0, { h: 3.6, wall: 'plaster', floor: 'floorboards', s: false, trim: 'woodDark', color: 0x8a9080 });
  k.sign('DET. WALENSKI', -3.6, 2.3, 0.12, S, { h: 0.16, fg: '#222', bg: '#cfc8b0' }); k.sign('INSP. BUMSTEAD', 5.6, 2.3, 0.12, S, { h: 0.16, fg: '#222', bg: '#cfc8b0' });
  for (let i = 0; i < 4; i++) { const x = -5.5 + i * 3.6, d = k.prop('desk', x, 4.5, i % 2 ? S : N); k.on(d, 'typewriter', 0, 0); k.on(d, 'papers', 0.5, 0.1); k.on(d, 'phone', -0.55, 0); k.prop('chair', x, i % 2 ? 3.8 : 5.2, i % 2 ? S : N, { solid: false }); k.lamp('ceilingLamp', x, 4, { i: 12, range: 9, glow: 0xe8f0d8 }); }
  for (let i = 0; i < 5; i++) k.prop('filing', 7.6, 1 + i * 0.5, W);
  k.prop('bench', -7.5, 6.5, E); fakeDoor(k, 0, 8, N, { id: 'doorDouble' }); win(k, -8, 2.5, E, { blinds: true, w: 1.6 });
  // Walenski's wreck of an office
  const d = k.prop('desk', -5, -3.5, 0.15); k.on(d, 'files', -0.3, 0); k.on(d, 'papers', 0.4, 0.1); k.on(d, 'cup', 0.1, 0.2);
  for (let i = 0; i < 9; i++) k.prop(i % 3 ? 'files' : 'boxes', -7.4 + (i * 1.7) % 5, -5.5 + ((i * 2.3) % 1) * 0.5, i, { s: i % 3 ? 1.6 : 0.8, solid: false });
  for (let i = 0; i < 8; i++) k.decal('papers', -7 + (i % 4) * 1.3, 0.01, -2.4 + Math.floor(i / 4) * 1.2, 1.2, { rot: i });
  k.thing('cabinet', { at: [-2.5, 0, -2.5], yaw: W, lift: 1.1, size: 0.6, solid: [0.45, 1.35, 0.65] }, t => { t.prop('filing', 0, 0, 0, { y: 0 }); });
  k.item('trap', 'mousetrap', -4.6, 0.77, -3.3, 0.4, { s: 1.5, show: false });
  hang(k, 'citymap', -5, 1.9, -6, S, 2.2, 1.5, { frame: false }); hang(k, 'scrawl', -8, 1.8, -3, E, 3, 2, { frame: false });
  for (let i = 0; i < 6; i++) hang(k, 'news', -2.02, 1.3 + (i % 2) * 0.6, -5.3 + i * 0.4, W, 0.35, 0.45, { frame: false, seed: i });
  k.draw(at(-5, 3.6, -3, swingBulb(0.8)));
  k.mark('wIn', -5, -1, N); k.mark('wDesk', -5, -2.6, N); k.mark('wMap', -6.5, -4.5, 2.6); k.mark('wWall', -7.2, -2.6, W); k.mark('wSide', -3.8, -1.4, N + 0.5); k.mark('wCab', -3.3, -2.5, E);
  // Bumstead's tidy office
  const b = k.prop('desk', 4.5, -3.6, S); k.on(b, 'lampDesk', 0.55, -0.2); k.on(b, 'phone', -0.55, -0.2); k.on(b, 'files', 0.3, 0.15);
  k.light(5, 1.5, -3.7, { intensity: 8, range: 6, color: 0xffd8a0 });
  seat(k, 'bSeat', 4.5, -4.4, S, 'deskChair'); seat(k, 'gSeat', 4.5, -2.6, N);
  k.item('coffee', 'cup', 4.1, 0.76, -3.6); card(k, 'print', 'print', 4.4, 0.765, -3.75, 0.2, 0.26);
  card(k, 'list', 'letter', 4.7, 0.765, -3.4, 0.21, 0.28, 0, { show: false });
  win(k, 4.5, -6, S, { w: 2, blinds: 0.8, cast: 40 }); hang(k, 'board', 8, 1.8, -3, W, 2.4, 1.4); k.prop('filing', 1.5, -5.4, E); k.prop('coatRack', 7.5, -0.6);
  k.item('accordion', 'accordion', 6.8, 0, -5.3, -0.5);
  k.lamp('ceilingLamp', 4.5, -2.5, { i: 8 });
  k.mark('bIn', 4, -0.8, N); k.mark('bStand', 5.8, -2.4, W - 0.6); k.mark('bDoor', 4, 0.8, N); k.mark('start', 0, 6.8, N); k.mark('pen', -1.5, 2, N); k.mark('pen2', 0.5, 2.2, W); k.mark('copdesk', 2, 6.5, W); k.mark('exit', 0, 7.2, S);
  k.shot('wreck', [-2.6, 2.6, -0.5], [-6, 0.8, -4.5], { fov: 60 }); k.shot('cup', [4.1, 1.25, -3.3], [4.25, 0.78, -3.68], { fov: 40, ap: 0.8 }); k.shot('wide', [7, 3, 7.5], [-3, 1, 1], { fov: 60 });
});

// ---------------------------------------------------------------- May's rooms
add('may', { look: 'warm', amb: 'room', name: "Above the Automat" }, (k, o) => {
  k.room(-3.5, -3, 3.5, 3, { h: 3, wall: 'wallpaper', floor: 'carpetWorn', color: 0xb08878, e: [[-1, 1.1]] });
  k.room(3.5, -3, 7.5, 1.5, { h: 3, wall: 'wallpaper2', floor: 'floorboards', w: false, color: 0xa08080 });
  k.prop('beads', 3.5, -1, E);
  k.prop('sofa', -1, -2.4, S, { variant: 'poor' }); k.mark('sofa', -1, -2.3, S);
  const t = k.prop('coffeeTable', -1, -1.2); k.on(t, 'ashtray', 0.2, 0); k.on(t, 'bottle', -0.3, 0.1);
  k.prop('sideboard', -3.15, 0.8, E); k.item('radio', 'radio', -3.15, 0.95, 0.6, E);
  k.item('phone', 'phone', -3.15, 0.95, 1.3, E);
  k.lamp('lampFloor', -2.8, -2.5, { i: 9, glow: 0xff7050 }); k.lamp('lampTable', -3.15, 0.1, { y: 0.95, i: 4, glow: 0xff6040 });
  win(k, 1.8, -3, S, { curtains: 0x7a1a1a, light: 0xff4030, cast: 25 });
  k.light(1.8, 2, -2.3, { color: 0xff3020, intensity: 8, range: 7, flicker: 0.2 });
  k.item('teddy', 'teddy', 1.2, 0, 1.2, 2.5);
  k.prop('screen', 2.2, 1.6, -0.6); seat(k, 'chair', 0.8, -0.6, W - 0.5);
  fakeDoor(k, -1, 3, N); hang(k, 'painting', -1, 1.8, -3, S, 1, 0.7);
  // bedroom
  k.prop('bed', 6.3, -1.2, W); k.prop('vanity', 5, 1.15, N); k.prop('nightstand', 7.2, 0.2, W); k.lamp('lampTable', 7.2, 0.2, { y: 0.65, i: 5, glow: 0xff8060 });
  k.mark('under', 5.6, -0.2, N); k.mark('bedside', 5.2, -0.1, 2.6); k.mark('vanity', 5, 0.5, S); k.mark('bedroom', 4.6, -1.6, E);
  card(k, 'drawing', 'drawing', 5.9, 0.6, -1.0, 0.3, 0.22, 0.3, { show: !!o.after });
  if (o.after) { body(k, 'victim', 0.2, 0.9, 0.4); k.decal('blood', 0.4, 0.01, 1.0, 1.2); }
  wear(k, -3, -2, 3, 2.5, 4);
  k.mark('start', -1, 2.2, N); k.mark('door', -1, 2.4, S); k.mark('mid', 0.3, 0.3, N); k.mark('host', 0.2, -0.2, -0.8); k.mark('inner', 2.8, -1, W); k.mark('a', -2, 0.6, 1.2); k.mark('b', 1.6, -1.8, -0.6); k.mark('c', -0.4, 1.6, 2.8); k.mark('byphone', -2.5, 1.4, W); k.mark('corner', 2.8, -2.4, -0.8);
  k.shot('wide', [3, 2.5, 2.6], [-1.5, 0.8, -1.5], { fov: 60 }); k.shot('main', [-3, 2.2, 2.5], [1.5, 1, -1.5], { fov: 60 });
});

// ---------------------------------------------------------------- the Murdochs' apartment
add('home', { look: 'warm', amb: 'room', name: 'The Murdoch apartment' }, (k, o) => {
  k.room(-4, -3.5, 4, 3.5, { h: 3.2, wall: 'wallpaper2', floor: 'parquet', color: 0xa8a088, w: [[1.5, 1.1]] });
  k.room(-6.5, 0.3, -4, 3, { h: 3.2, wall: 'tileWhite', floor: 'tile', e: false }); k.prop('sink', -6.1, 1.6, E); k.light(-5.2, 2.6, 1.6, { intensity: 5, range: 5 });
  win(k, -1.5, -3.5, S, { w: 1.6, h: 2, blinds: 0.5, cast: 35, curtains: o.bare ? false : 0x6a5a3a }); win(k, 4, 0.5, W, { w: 1.4, h: 2, curtains: o.bare ? false : 0x6a5a3a });
  fakeDoor(k, 1.5, 3.5, N);
  if (!o.bare) {
    k.prop('bed', 2.9, -2.3, S, { variant: 'plain' }); k.prop('nightstand', 1.8, -3.2);
    const t = k.prop('tableRound', -1.6, -1.2); k.on(t, 'ashtray', 0.1, 0.1); k.on(t, 'vase', -0.15, -0.1);
    seat(k, 'seatA', -1.6, -2.05, S); seat(k, 'seatB', -0.75, -1.2, W);
    k.prop('counter', -3.6, -2, E); k.prop('stove', -3.55, -0.5, E);
    k.prop('dresser', 3.65, 2.4, W);
    k.thing('photo', { at: [3.6, 0.9, 2.3], yaw: W - 0.3, lift: 0.15, size: 0.25 }, t => { t.box(0, 0, 0, 0.26, 0.32, 0.03, 'brass'); t.picture('couple', 0, 0.16, 0.02, 0.21, 0.27); });
    k.item('phone', 'phone', 3.65, 0.9, 2.75, W);
    k.prop('sofa', -1.2, 2.9, N); k.prop('rug', 0.3, 0.6); k.prop('wardrobe', 0.6, -3.1, S);
    k.lamp('lampFloor', -2.6, 3, { i: 9 }); k.lamp('lampTable', 1.8, -3.2, { y: 0.65, i: 5 });
    for (let i = 0; i < 3; i++) hang(k, i === 1 ? 'emma' : 'portrait', -1.9 + i * 0.7, 1.9, 3.5, N, 0.4, 0.5, { seed: i + 20 });
    k.prop('coatRack', 2.6, 3.1);
  } else { for (const [x, z] of [[2.9, -2.3], [-1.2, 2.9], [0.3, 0.6]]) k.decal('stain', x, 0.01, z, 2); k.draw(at(0, 3.2, 0, swingBulb(0.7))); }
  k.light(0, 2.8, 0.5, { intensity: 5, range: 9, color: 0xffd0a0 });
  k.mark('start', 1.5, 2.7, N); k.mark('door', 1.5, 2.9, S); k.mark('bath', -4.6, 1.5, E); k.mark('bathOut', -3.2, 1.4, E); k.mark('mid', 0.2, 0.4, -2.2); k.mark('near', -0.9, 0.6, 1.4); k.mark('near2', 0.3, 0.5, W);
  k.mark('window', -1.5, -2.9, N); k.mark('windowE', 3.3, 0.5, E); k.mark('byphoto', 2.9, 2.2, E); k.mark('seatA2', -1.6, -2.05, S); k.mark('g1', -2, -1.5, 0.8); k.mark('g2', 2.5, -1, -0.8); k.mark('pics', -2.3, 2.0, S);
  if (!o.bare) { k.mark('window', -0.4, -2.8, N); k.mark('pics', -1.2, 2.1, S); }
  k.shot('wide', [3.5, 2.7, 3], [-1.5, 0.8, -1.5], { fov: 60 }); k.shot('main', [-3.4, 2.4, -0.2], [2, 1, 1.5], { fov: 60 });
});

// ---------------------------------------------------------------- stairwell and the dead end
add('stairwell', { look: 'dim', amb: 'hotel', name: 'The stairwell', surface: 'stepWood' }, k => {
  // three flights descending northward in a switchback, ending in a storeroom
  k.world.ground = null;
  const H = 3.2;
  const landing = (y, z0, z1) => k.floor(-2.5, z0, 2.5, z1, 'floorboards', { y });
  landing(2 * H, 0, 4); landing(H, -9, -6); landing(0, 0, 3);
  k.stairs(1.25, H, -6, 2.4, 6, H, S, 'wood'); k.stairs(-1.25, 0, 0, 2.4, 6, H, N, 'wood');
  k.box(0, 0, -3, 0.15, 3 * H, 6, 'plasterWorn');
  for (const s of [-1, 1]) k.wall(s * 2.5, -9, s * 2.5, 4, 'wallpaper', { y: 0, h: 3 * H + 0.5, gaps: s < 0 ? [[10.5, 1.4, 2.3]] : [] });
  k.wall(-2.5, -9, 2.5, -9, 'wallpaper', { y: 0, h: 3 * H + 0.5 }); k.wall(-2.5, 4, 2.5, 4, 'wallpaper', { y: 0, h: 3 * H + 0.5 });
  k.floor(-2.5, 3, 2.5, 4, 'floorboards'); k.box(0, 3 * H + 0.5, -2.5, 5, 0.2, 13, 'plaster', { solid: true });
  k.box(1.25, 0, -3, 2.4, H, 6, null, { solid: true });
  fakeDoor(k, -1.2, 4, N, { y: 2 * H, label: '3C' });
  for (const [y, z] of [[2 * H, 2], [H, -7.5], [0, 1.5]]) { k.prop('bulb', 0, z, 0, { y: y + 3 }); k.light(0, y + 2.3, z, { intensity: 9, range: 9 }); }
  // storeroom to the west
  k.room(-7.5, -0.5, -2.5, 3.5, { h: 3, wall: 'brick', floor: 'concrete', e: false, ceil: 'concrete' });
  k.prop('crate', -7, 0, 0.2); k.prop('crate', -6.9, 3, 1); k.prop('boxes', -4, 3.1); k.prop('barrel', -3.2, -0.1); k.prop('bookshelf', -5, -0.2, S);
  k.light(-5, 2.6, 1.5, { intensity: 6, range: 7, color: 0xffc890 });
  k.thing('exitdoor', { at: [-7.38, 0, 1.5], yaw: E, show: false, lift: 1.1, size: 1, swing: 1.6, hinge: 0.5 }, t => t.prop('door', 0, 0, 0, { y: 0 }));
  k.thing('exitglow', { at: [-7.39, 0, 1.5], yaw: E, show: false }, t => { t.box(0, 0, 0, 1, 2.15, 0.02, 'plaster', { glow: 0xffd8a0, k: 2 }); t.light(0, 1.2, 0.8, { intensity: 20, range: 8 }); });
  k.mark('wallspot', -7.3, 1.5, E);
  held(k, 'cardDrop', 'card', -6, 0.02, 1.8, 0.5, { show: false, s: 2 });
  k.mark('start', -1.2, 3, N, 2 * H); k.mark('top', 1.2, 1.2, N, 2 * H); k.mark('top2', -0.5, 1.8, 2.5, 2 * H); k.mark('top3', 1.5, 3.2, N, 2 * H); k.mark('emmaTop', 0, 2.4, 2.2, 2 * H);
  k.mark('mid', 0, -7.5, S, H); k.mark('mid2', -1.25, -6.8, S, H); k.mark('bottom', -1.25, 1.5, W, 0); k.mark('store', -5.5, 1.5, W, 0); k.mark('storeIn', -3.5, 1.5, W, 0); k.mark('out', -6.8, 1.5, W, 0);
  k.bounds = [-8, 0, -9, 3, 10, 4];
  k.shot('down', [2, 9.5, 3.5], [-1, 2, -6], { fov: 65 });
});

// ---------------------------------------------------------------- bathhouse
add('baths', { look: 'bath', amb: 'bath', name: 'The public baths', surface: 'stepTile', reverb: 'bath' }, (k, o) => {
  k.world.ground = 0;
  // hall x -9..9 z -12..8, pool x -5..5 z -9..3
  const T = 'tileWhite';
  k.room(-9, -12, 9, 8, { h: 7, wall: T, floor: null, ceil: 'plaster', trim: 'tileGreen', trimH: 1.4, e: [[6, 1.6, 2.6], [-4, 1.2, 2.4]] });
  k.floor(-9, -12, 9, -9, 'tile'); k.floor(-9, 3, 9, 8, 'tile'); k.floor(-9, -9, -5, 3, 'tile'); k.floor(5, -9, 9, 3, 'tile');
  k.box(0, -1.6, -3, 10, 0.2, 12, 'tileGreen', { solid: false });
  for (const s of [-1, 1]) { k.box(s * 5.1, -1.6, -3, 0.2, 1.6, 12, 'tileGreen', { solid: false }); k.box(0, -1.6, -3 + s * 6.1, 10, 1.6, 0.2, 'tileGreen', { solid: false }); }
  k.block(0, -2, -3, 10, 4, 12, { walk: false });
  k.water('pool', 0, -0.25, -3, 10, 12); k.emit('steam', 0, 0, -3, { size: 9, rate: 0.6 }); k.emit('caustics', 0, 3, -3, { size: 10 });
  for (let z = -9; z <= 3; z += 4) for (const s of [-1, 1]) { k.cyl(s * 6.2, 0, z, 0.35, 7, 'marble', { solid: true }); }
  for (let z = -8; z <= 4; z += 6) { k.lamp('ceilingLamp', 0, z, { i: 40, range: 16, glow: 0xd8f0e0, s: 2 }); }
  for (let z = -9; z <= 3; z += 4) { win(k, -9, z, E, { w: 2, h: 2.5, sill: 3.5, light: 0x90c0c0 }); }
  k.shaft([-8.5, 5, -5], [0.8, -0.6, 0.1], { length: 10, radius: 1.5, color: 0xa0d0d0, intensity: 0.4 });
  k.thing('ladder', { at: [4.9, -1.4, -1], yaw: W, show: !o.noLadder, lift: 1.6, size: 0.6 }, t => { for (const s of [-0.3, 0.3]) t.cyl(s, 0, 0, 0.03, 2.3, 'chrome'); for (let i = 0; i < 5; i++) t.box(0, 0.3 + i * 0.3, 0, 0.6, 0.03, 0.08, 'chrome'); });
  held(k, 'dose', 'syringe', 0.6, 0.5, 7.3, 0.3, { s: 1.6, show: false });
  k.prop('benchPlain', -8.3, -3, E); k.prop('benchPlain', 0, 7.4, N); seat(k, 'benchS', 0, 7.3, N, null); seat(k, 'benchS2', 1.2, 7.3, N, null); k.prop('benchPlain', 1.6, 7.4, N);
  // changing rooms east
  k.room(9, -8, 15, 8, { h: 3.2, wall: 'tileGreen', floor: 'tile', w: false });
  for (let i = 0; i < 4; i++) { k.prop('locker', 14.6, -6.5 + i * 1.25, W); k.prop('locker', 14.6, 2 + i * 1.25, W); }
  k.box(12, 0, -1, 0.9, 2, 4, 'woodPainted', { color: 0x4a6a5a }); // partition of cubicles
  k.prop('benchPlain', 10.6, -2, E); k.prop('benchPlain', 13.2, 4, W);
  k.wall(9, 1.5, 11, 1.5, 'tile', { h: 2.2 }); k.wall(13, 1.5, 15, 1.5, 'tile', { h: 2.2 });
  k.item('bag', 'doctorBag', 10.6, 0.45, -2.2, E);
  k.item('bucket', 'bucket', 10.2, 0, -5.2, 0, { turn: [0, 0, 1.5] });
  k.light(12, 2.8, -4, { intensity: 8, range: 8 }); k.light(12, 2.8, 5, { intensity: 8, range: 8 });
  fakeDoor(k, 12, 8, N); fakeDoor(k, -5, 8, N, { id: 'doorDouble' });
  k.mark('start', 12, 7, N); k.mark('hallIn', -5, 7, N); k.mark('swim', 3.8, -1, E, -1.35); k.mark('swimFar', -3.5, -6, E, -1.35); k.mark('edge', 5.7, -1.5, W); k.mark('edge2', 5.8, 0.2, W - 0.4); k.mark('edge3', 5.6, -3, W);
  k.mark('peek1', 9.8, 4, W); k.mark('peek2', 10.2, -0.6, W); k.mark('bagF', 10.0, -2.6, E); k.mark('grille', 9.7, -6, W); k.mark('hideout', 13.3, -3, W); k.mark('gap', 12, 1.5, N);
  k.mark('deck', -3, 5, N); k.mark('deck2', -1.5, 5.6, W - 0.5); k.mark('deck3', 2.5, 5, W); k.mark('cornerNE', 7.5, -10.5, -0.8); k.mark('patrolA', 7.5, -9); k.mark('patrolB', 7.5, 5);
  k.mark('leave', 12, 7.2, S); k.mark('bather1', -7.5, 5, 0.5); k.mark('bather2', -7, -6, S);
  k.shot('wide', [-8, 5.5, 7], [3, 0, -4], { fov: 60, to: [-7, 4.5, 5], dur: 6 }); k.shot('pool', [1, 0.6, 2], [4.5, 0.4, -1.5], { fov: 50 }); k.shot('grille', [10.5, 1.6, -6.5], [4, 0.5, -1.5], { fov: 45 });
});

// ---------------------------------------------------------------- Walenski's room
add('eddie', { look: 'dim', amb: 'room', name: "Walenski's home" }, k => {
  k.room(-3, 0, 3, 4, { h: 2.9, wall: 'wallpaper', floor: 'carpetWorn', n: [[0, 1.1]] });
  k.room(-2.5, -5, 2.5, 0, { h: 2.9, wall: 'plasterWorn', floor: 'floorboards', s: false });
  k.door('door', 0, 0, S, { swing: -1.6 });
  k.prop('sofa', -2.4, 2.2, E, { variant: 'poor' }); k.lamp('lampFloor', -2.5, 3.6, { i: 7 }); const t = k.prop('tableRound', 2, 2.5); k.on(t, 'plate', 0, 0); k.on(t, 'cup', 0.2, 0.2);
  hang(k, 'couple', 3, 1.7, 1.5, W, 0.5, 0.4); fakeDoor(k, 0.5, 4, N);
  k.picture('scrawl', 0, 1.45, -4.89, 4.8, 2.8, S, { seed: 1, px: 1024 }); k.picture('scrawl', -2.39, 1.45, -2.5, 4.8, 2.8, E, { seed: 2, px: 1024 }); k.picture('scrawl', 2.39, 1.45, -2.5, 4.8, 2.8, W, { seed: 3, px: 1024 });
  k.picture('spiral', 0, 2.88, -2.5, 4, 4, 0, { rx: N / 2 });
  k.picture('citymap', 1.2, 1.6, -4.87, 1.2, 0.9, S); k.picture('map', -2.37, 1.5, -1.5, 1, 0.75, E);
  k.prop('bedSingle', 1.8, -3.8, S, { variant: 'poor' });
  for (let i = 0; i < 6; i++) k.decal('papers', -1.5 + (i % 3) * 1.2, 0.01, -1.5 - Math.floor(i / 3) * 1.8, 1.1, { rot: i * 2 });
  k.draw(at(0, 2.9, -2.5, swingBulb(0.5)));
  k.mark('start', 0.5, 3.2, N); k.mark('kate', -1.2, 1.6, 0.8); k.mark('atDoor', 0, 0.8, N); k.mark('in', 0, -1, N); k.mark('eddie', -1.5, -4, 0.6); k.mark('eddie2', -0.6, -3, 0.3);
  k.mark('wallN', -0.8, -4.3, N); k.mark('wallE', 1.9, -1.6, E); k.mark('wallW', -1.9, -1.6, W);
  k.shot('wide', [2, 2.5, -0.4], [-1.5, 1, -4], { fov: 65 }); k.shot('spin', [0, 1.2, -2.5], [0, 2.9, -2.6], { fov: 75 });
});

export default sets;
