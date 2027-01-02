// Every place in the story: what stands where, and where each character stands.
import { Layout } from './world.js';
import { lookFor } from './looks.js';
import { fbm, ridge, smooth, lerp, clamp } from './util.js';

const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// A window on a wall, with optional dressing.
function win(L, x, z, ry, y = 0.95, dress = 'curtains', o = {}) {
  L.put('window', x, z, { y, ry, s: o.s || 1 });
  if (dress) L.put(dress, x, z, { y, ry, s: o.s || 1, tint: dress === 'curtains' ? [0.75, 0.8, 0.9] : undefined });
  if (o.flowers) L.put('geraniums', x + Math.sin(ry) * 0.2, z + Math.cos(ry) * 0.2, { y: y + 0.01, ry });
  if (o.shaft) { const fx = Math.sin(ry), fz = Math.cos(ry); L.shaft(x, y + 1, z, x + fx * 3.2, 0, z + fz * 3.2, 0.7, o.shaft, 0.08); }
}
const frame = (L, x, z, w = 1.6, tint) => { L.put('doorframe', x, z, { ry: E, s: w / 1.6, tint }); };
const lamp = (L, x, z, h = 2.9, i = 10, c = 0xffc080) => { L.put('pendant', x, z, { y: h - 1 }); L.light(x, h - 1.15, z, c, i, 11); };
const stand = (L, x, z, i = 6) => { L.put('floorlamp', x, z); L.light(x, 1.5, z, 0xffb870, i, 8); };

const SETS = {
  // ------------------------------------------------------------ Earth
  attic(L) {
    L.room(9, 7, 3.8, { wall: 'plaster', tint: 0xb8b0a8, floor: 'floor', ceil: false, trim: 0x806048, cam: 3.0, speed: 0.65, dress: 'attic' });
    L.amb = 'storm';
    // sloping roof over low knee walls
    const ang = Math.atan2(2.2, 3.5), len = Math.hypot(2.2, 3.5) + 0.2;
    for (const s of [-1, 1]) {
      L.box('planks', 0, 2.64, s * 1.75, 9.4, 0.12, len, { rx: s * ang, tint: 0xc0b0a0 });
      for (let x = -4; x <= 4; x += 1.0) L.box('darkwood', x, 2.5, s * 1.75, 0.1, 0.16, len - 0.1, { rx: s * ang });
    }
    L.box('darkwood', 0, 3.55, 0, 9, 0.2, 0.2);
    for (const x of [-1.5, 1.5]) L.box('darkwood', x, 2.85, 0, 0.1, 0.14, 2.8);
    L.ceilAt = (x, z) => 3.7 - Math.abs(z) * 0.63;
    L.put('bed', -3.3, -0.5, { ry: E });
    L.seat('bed', null, -2.9, 0.02, S, { seat: 0.56 });
    L.marks.bed.out = [-2.9, 0.9];
    L.put('nightstand', -4.1, -1.55, E); L.light(-4.0, 1.25, -1.5, 0xffa860, 8, 9);
    L.put('painting3', -4.39, -0.5, { y: 1.9, ry: E });
    L.put('trunk', -1.8, -0.5, { ry: E, s: 0.9 });
    L.put('chest', -2.6, -3.05, S); L.put('painting2', -2.6, -3.39, { y: 1.25, s: 0.6 });
    L.put('rug', -0.6, 0.2, { s: 1.3 });
    win(L, 4.39, -0.3, W, 0.9, 'curtains', { shaft: 0x6080d0 });
    L.light(3.8, 1.8, -0.3, 0x6080e0, 6, 8, { storm: true });
    L.mark('window', 3.6, -0.3, E);
    L.put('wardrobe', -4.05, 1.5, { ry: E, s: 0.95 });
    L.mark('mirror', -3.1, 1.5, W);
    L.put('desk', 0.2, -3.0, S); L.put('kchair', 0.2, -2.45, { ry: N + 0.3, solid: false });
    L.light(0.6, 1.35, -2.8, 0xffb070, 5, 6);
    L.mark('desk', 0.9, -2.2, [0.2, -3.0]);
    L.put('oldshelf', -1.2, -3.15, { s: 0.8 });
    L.put('lowtable', 1.5, -3.1, S);
    L.put('sidetable', 3.2, 2.9, N);
    L.put('photo', 3.1, 2.85, { y: 0.62, ry: N + 0.3, s: 1.3 });
    L.light(3.0, 1.5, 2.4, 0xffb070, 3, 4);
    L.mark('photo', 3.1, 2.1, S);
    L.put('rockhorse', 1.6, 2.7, 1.2); L.put('dollhouse', -0.2, 3.05, N); L.put('teddy', 0.75, 3.0, N - 0.4); L.put('trains', -1.6, 2.75, 0.05);
    L.mark('kitten', -1.2, 0.7, 0.6, { pose: 'sit' }); L.mark('toys', 1.2, 1.8, [1.6, 2.7]);
    L.put('pingpong', 2.9, -2.6, { s: 0.9 });
    L.put('crate', 4.0, -1.6, E); L.put('suitcases', 4.0, 1.5, W); L.put('crate', 4.05, 2.6, 0.3); L.put('crate', 4.05, 2.6, { y: 0.7, ry: 0.8, s: 0.7, solid: false });
    // stairwell
    const X = -3.6, Z = 2.95;
    L.box('plain', X, 0, Z, 1.5, 0.01, 0.9, { tint: 0x050404 });
    for (let i = 0; i < 4; i++) L.box('wood', X + 0.62 - i * 0.28, 0, Z, 0.26, 0.012 + (4 - i) * 0.002, 0.86, { tint: [0.5 - i * 0.12, 0.36 - i * 0.09, 0.25 - i * 0.06] });
    L.box('darkwood', X, 0, Z - 0.45, 1.6, 0.08, 0.08); L.box('darkwood', X + 0.77, 0, Z, 0.08, 0.08, 0.95);
    L.box('wood', X + 0.77, 0, Z - 0.45, 0.09, 1.0, 0.09, { tint: 0x806048 }); L.box('wood', X - 0.05, 0.9, Z - 0.45, 1.7, 0.06, 0.07, { tint: 0x806048 });
    for (let i = 0; i < 8; i++) L.box('wood', X - 0.75 + i * 0.2, 0, Z - 0.45, 0.03, 0.9, 0.03, { tint: 0xc8b8a0 });
    L.solid(X, Z, [0.8, 0.48]); L.keepClear = [[X, Z, 1.6], [X + 1, Z, 1.2]];
    L.light(X + 0.3, 0.4, Z, 0xffa050, 3, 3);
    L.mark('stairs', -2.3, 2.0, [X + 0.4, Z]);
  },

  home(L, look) {
    const H = 2.9, day = look === 'day', sh = day ? 0xfff0d0 : look === 'dusk' ? 0xffa060 : null;
    L.inside(H, { cam: 3.0, speed: 0.65 }); L.area(-12, 11, -4, 4); L.roomOf = x => (x < -4 ? 0 : x < 4 ? 1 : 2); L.amb = look === 'night' ? 'storm' : 'room';
    // kitchen
    L.shell(-4, 4, -4, 4, H, { wall: 'wallpaper', tint: 0xf0e0c0, tile: 1.6, floor: 'checker', ftint: 0xd8c8b8, ftile: 2, trim: 0x8a6848, dado: 'wainscot', dadoTint: 0x9aa888, crown: 0xd8ccb0, dress: 'kitchen', gaps: { e: [[1.5, 1.6]], w: [[1.2, 1.6]] } });
    frame(L, 4, 1.5); frame(L, -4, 1.2);
    // parlour
    L.shell(-12, -4, -4, 4, H, { wall: 'wallpaper', tint: 0xc8a890, tile: 1.6, floor: 'floor', trim: 0x6a4a34, dado: 'wainscot', dadoTint: [0.36, 0.14, 0.06], crown: 0xc8b8a0, dress: 'parlour', gaps: { e: null } });
    // laboratory in the old dairy
    L.shell(4, 11, -4, 4, H, { wall: 'fieldstone', tint: 0xd0c8c0, tile: 1.4, floor: 'paving', ftint: 0xb0a8a0, ceil: 'planks', ctint: 0xa09080, dress: 'lab', gaps: { w: null } });
    for (let x = 5; x < 11; x += 1.5) L.box('darkwood', x, H - 0.22, 0, 0.18, 0.22, 8);

    // kitchen fittings along the north wall
    L.put('fridge', -3.3, -3.5, S); L.mark('fridge', -3.2, -2.6, N);
    L.put('counter', -1.7, -3.58, S);
    L.put('stove', -0.2, -3.55, S); L.mark('stove', -0.2, -2.7, N); L.mark('bystove', 0.7, -2.7, [-0.3, -1]);
    L.put('sink', 1.0, -3.6, S); win(L, 1.0, -3.89, S, 1.15, 'curtains', { flowers: true, shaft: sh });
    L.put('pantry', 2.9, -3.7, S); L.mark('pantry', 2.9, -2.9, N);
    // table
    const T = [0, 0.2];
    L.put('ktable', ...T); lamp(L, T[0], T[1], H, 12);
    L.seat('seatcw', 'kchair', -0.4, -0.6, S); L.seat('seatsandy', 'kchair', 0.4, -0.6, S);
    L.seat('seatden', 'kchair', -0.4, 1.0, N); L.seat('seatmom', 'kchair', 1.25, 0.2, W);
    L.put('kchair', 0.4, 1.0, { ry: N, solid: false }); L.put('kchair', -1.25, 0.2, { ry: E, solid: false });
    L.mark('undtable', 0.1, 1.75, 0.4, { pose: 'sit' });
    L.mark('bytable', -2.0, 0.9, T); L.mark('puller', 2.1, -1.5, [1.3, -1.0]); L.cam('game:boots', [0.6, 1.5, -2.9], [1.7, 0.9, -1.2], 55, [[0.2, 2.3, -3.0], [1.7, 0.7, -1.2], 80]); L.cam('game:math', [2.3, 1.7, 2.6], [-0.5, 0.9, 0.1], 50, [[1.2, 2.0, 3.0], [-0.4, 0.8, 0.2], 72]); L.mark('bymom', 1.5, 1.15, [1.25, 0.2]); L.mark('byguest', 1.3, -1.0, T);
    // stairs and doors
    L.put('stairs', -1.0, 3.3, { ry: E, solid: false }); L.solid(-2.4, 3.3, [1.55, 0.58]); L.keepClear = [[-3.2, 3.3, 1.3], [-1.8, 3.3, 1.3], [-0.6, 3.2, 1], [2.2, 3.6, 0.9], [9, 3.6, 0.9]];
    L.mark('stairs', -0.3, 3.1, [0, 0]);
    L.put('door', 2.2, 3.89, N); L.mark('door', 2.2, 3.2, N);
    win(L, 0.6, 3.89, N, 0.95, 'curtains', { flowers: true });
    L.put('wallclock', -0.2, -3.89, { y: 2.0 });
    L.mark('labdoor', 3.4, 1.5, W); L.mark('bylab', 2.9, 2.4, [2, 1]);
    L.put('rug', 0.2, 0.3, { s: 1.3, ry: 0 });
    L.put('hutch', 3.5, -1.5, W);
    L.put('sideboard', -3.6, -1.4, E); L.put('painting', -3.89, -1.4, { y: 1.95, ry: E });
    L.put('coatrack', 3.89, 3.15, { ry: W, s: 0.9 });
    L.light(-2.5, 2.4, 2, 0xffc090, 5, 8);

    // parlour
    L.put('hearth', -11.6, 0, E); L.fire(-11.55, 0.15, 0, 0.6, 16);
    L.put('shelf', -11.7, -2.4, E); L.put('shelf', -11.7, 2.4, E); L.mark('shelf', -10.8, 2.4, W);
    L.put('rug', -9.2, 0, { s: 1.5, ry: E });
    L.put('sofa', -7.4, 0, W); L.put('coffeetable', -9.0, 0, W);
    L.put('armchair', -9.6, -2.0, yawTo(-9.6, -2.0, -9.5, 0)); L.put('armchair', -9.6, 2.0, yawTo(-9.6, 2.0, -9.5, 0));
    stand(L, -10.6, -1.4); stand(L, -10.4, 3.4);
    L.put('piano', -6.2, -3.55, S); L.put('photo', -6.0, -3.62, { y: 1.345, s: 1.4, ry: 0.2 }); L.put('painting', -6.2, -3.89, { y: 2.15, s: 0.9 }); L.mark('piano', -6.2, -2.2, N);
    win(L, -8.6, -3.89, S, 0.9, 'drapes', { shaft: sh }); win(L, -8.6, 3.89, N, 0.9, 'drapes');
    L.put('phone', -5.6, 3.6, N); L.mark('phone', -5.6, 2.9, S);
    L.put('painting2', -5.6, 3.89, { y: 1.75, ry: N, s: 0.9 }); L.put('dresser', -6.9, 3.55, N); L.put('mirrorframe', -6.9, 3.89, { y: 2.05, ry: N, s: 0.9 });
    L.put('clock', -4.4, -0.6, W); L.put('painting3', -4.11, -2.3, { y: 1.7, ry: W }); L.put('painting3', -4.11, 3.0, { y: 1.7, ry: W });
    L.put('greychair', -4.8, -3.3, -0.6); L.solid(-4.8, -3.3, 0.35);
    lamp(L, -8, 0, H, 6);

    // laboratory
    L.put('labbench', 7.6, -3.4, S); L.put('microscope', 7.0, -3.3, { y: 0.93 });
    L.mark('bench', 7.9, -2.5, [7.5, 0]);
    L.light(8.45, 1.4, -3.2, 0x6080ff, 2, 4); L.emit('sparkle', 8.45, 1.5, -3.35, 0.15, 0xc0c0c0);
    L.put('labbench2', 10.4, 0.5, W); L.put('stool', 9.6, 0.9); L.put('stool', 6.8, -2.7);
    L.put('oldshelf', 4.4, -0.2, { ry: E, s: 0.95 }); L.put('officedesk', 5.9, 3.45, { ry: N, s: 0.8 }); L.put('oldchair', 5.9, 2.9, { ry: S, solid: false });
    L.put('wallclock', 10.89, 0.5, { y: 2.1, ry: W }); L.put('bucket', 10.0, 2.4);
    L.put('blackboard', 5.4, -3.88, { y: 1.1, s: 0.8 }); L.put('jars', 10.7, -2.4, { y: 1.1, ry: W }); L.put('jars', 5.9, 3.72, { y: 1.3, ry: N });
    win(L, 9.6, -3.89, S, 1.1, null, { s: 0.8, shaft: sh });
    L.put('door', 9.0, 3.89, N); L.mark('backdoor', 8.6, 2.9, [7.8, -2.5]); L.mark('lab2', 7.4, 2.6, [7.9, -2.5]);
    L.put('crate', 4.8, -3.4, 0.2); L.put('barrel', 10.4, 3.3); L.put('cabinet', 4.5, -1.8, E);
    lamp(L, 7.6, -1.5, H, 10, 0xffd8b0); lamp(L, 8, 1.8, H, 6, 0xffd8b0);
  },

  school(L) {
    const H = 3.4;
    L.inside(H, { cam: 3.2, speed: 0.8 }); L.area(-6, 14, -4, 4); L.roomOf = x => (x < 4 ? 0 : x < 8 ? 1 : 2); L.amb = 'room';
    L.shell(-6, 4, -4, 4, H, { wall: 'plaster', tint: 0xc8d0b8, floor: 'floor', trim: 0x7a6048, dado: 'wainscot', dadoTint: 0x8a7050, crown: 0xd8d8c8, dress: 'school', gaps: { e: [[2.8, 1.6]] } });
    L.shell(4, 8, 1.6, 4, H, { wall: 'plaster', tint: 0xd8d0b8, floor: 'checker', ftint: 0xa0a098, trim: 0x7a6048, dress: 'cell', gaps: { e: null, w: null } });
    L.shell(8, 14, -2, 4, H, { wall: 'wallpaper', tint: 0xa8b0a0, tile: 1.6, floor: 'carpet', ftint: 0x6a5a50, trim: 0x5a4030, dado: 'wainscot', dadoTint: [0.36, 0.14, 0.06], dress: 'office', gaps: { w: [[2.8, 1.6]] } });
    L.put('blackboard', -1, -3.88, { y: 1.0, s: 1.5 }); L.put('globe', 1.6, -3.3);
    L.put('officedesk', -2.6, -2.6, { s: 0.85 }); L.put('wallclock', -1, -3.89, { y: 3.1, s: 1.1 });
    L.put('noticeboard', 3.89, -1.2, { y: 1.75, ry: W }); L.put('noticeboard', 2.6, -3.89, { y: 1.9, s: 0.8 }); L.put('shelf', 3.65, 0.9, { ry: W, s: 0.85 });
    L.put('cabinet', -5.4, -3.5); L.put('cabinet', -4.9, -3.5); L.put('oldshelf', 1.5, 3.65, { ry: N, s: 0.9 }); frame(L, 4, 2.8); frame(L, 8, 2.8);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = -4.4 + i * 1.7, z = -0.6 + j * 1.4; if (i === 2 && j === 1) continue;
      L.put('schooldesk', x, z);
      if ((i + j) % 2 === 0 && i < 3) L.person((i + j * 3) % 4 ? 'kidgirl' : 'paperboy', x, z + 0.38, N, { pose: 'sit', seat: 0.44, scale: (i + j * 3) % 4 ? 1.15 : 0.92 });
    }
    L.mark('class', -1.0, 0.9, N); L.mark('teacher', -0.6, -2.8, [-1, 0.9]);
    for (const z of [-2, 0.5, 2.8]) win(L, -5.89, z, E, 1.0, null, { s: 1.2, shaft: 0xe0e8ff });
    for (const x of [-3.5, 1.5]) for (const z of [-1.5, 1.8]) lamp(L, x, z, H, 7, 0xfff0e0);
    L.put('lockers', 6, 1.95, S); lamp(L, 6, 3, H, 5, 0xfff0e0);
    // principal's office
    L.put('bigdesk', 11.5, 0.6, S); L.put('greychair', 11.5, -1.0, { solid: false });
    L.mark('desk', 11.5, -0.25, S); L.mark('front', 11.3, 2.0, N); L.cam('game:temper', [8.7, 1.6, 1.2], [11.6, 1.2, 0.9], 58, [[10.0, 2.2, 3.6], [11.5, 1.0, 0.4], 72]);
    L.put('cabinet', 13.5, -1.4, W); L.put('cabinet', 13.5, -0.9, W); L.put('shelf', 9.6, -1.7, S);
    win(L, 11.6, -1.89, S, 1.0, 'drapes'); win(L, 13.89, 1.5, W, 1.0, 'drapes');
    L.put('painting', 11.5, 3.89, { y: 2.0, ry: N }); L.put('painting2', 8.11, 0.2, { y: 1.9, ry: E }); L.put('wallclock', 9.6, -1.89, { y: 2.7 }); L.put('clock', 8.5, -1.2, E);
    L.put('sideboard', 11.5, 3.6, N); L.put('kchair', 12.6, 2.2, N + 0.4); L.put('rug', 11.5, 1.8, { s: 1.1 }); stand(L, 13.3, 3.3, 5);
    lamp(L, 11.5, 1, H, 10);
  },

  woods(L) {
    const px = z => Math.sin(z * 0.07) * 5 * smooth(-z / 15) * smooth((z + 78) / 12);
    L.area(-16, 16, -92, 8);
    L.path = { z0: -92, z1: 6, x: z => (z < -62 ? 0 : px(z)), w: z => lerp(5, 13, smooth((-z - 56) / 10)) };
    const house = [2, -80];
    L.land({ amp: 8, bumps: 0.5, fn: (x, z, h) => h * smooth((Math.hypot(x - house[0], z - house[1]) - 8) / 8),
      tex: { a: 'leaves', b: 'needles', tintA: [1.2, 1.1, 1.05], tintB: [1.3, 1.25, 1.2], forest: 0.8, forestC: [0.06, 0.06, 0.03], mask: (x, z) => clamp(1 - Math.abs(x - px(z)) / 2.2, 0, 1) * 0.9 + (fbm(x * 0.1, z * 0.1, 3, 2) > 0.6 ? 0.5 : 0) },
      grass: { color: 0x4a4a20, tip: 0x9a8a48, tall: 0.4, density: 0.8, span: 60, spanZ: 130, mask: (x, z) => (Math.abs(x - 2) < 6 && Math.abs(z + 79) < 6.5 ? 0 : z < -60 ? 1 : smooth((Math.abs(x - px(z)) - 1.5) / 2) * smooth((fbm(x * 0.12, z * 0.12, 8, 2) - 0.42) * 5)) } });
    L.amb = 'woods'; L.surface = 'earth'; L.reach = 3; L.speed = 1.05;
    L.mark('start', 0, 2, N); L.mark('start2', 0.8, -0.5, N); L.mark('start3', -1, -1, N);
    L.mark('p1', px(-16), -16, N); L.mark('p2', px(-34), -34, N); L.mark('p3', px(-50), -50, N);
    L.mark('edge', 0, -64, house); L.mark('calvin', 1.5, -68.5, [0, -64]); L.mark('bycal', 0.4, -67.3, [1.5, -68.5]);
    L.mark('backdoor', 2, -86, S);
    L.put('haunthouse', ...house, { cam: true }); L.solid(house[0], house[1] + 4.6, [4.4, 1]);
    L.light(4.5, 2.4, -84.5, 0xffa050, 6, 8); L.keepClear = [[house[0], house[1], 7.5]];
    L.focus = { x: 2, y: 4, z: -80 };
    for (const [x, z, s] of [[-7, -76, 1.1], [11, -82, 1.2], [-5, -90, 1], [10, -72, 0.9]]) L.put('elm', x, z, { s, ry: x });
    for (let i = 0; i < 4; i++) L.put('fence', -9 + i * 3.1 - (i > 1 ? -9 : 0), -71.5 + (i % 2) * 0.3, { ry: (i - 1.5) * 0.06, rz: (i % 2 ? 0.05 : -0.04) });
    const off = (x, z, d) => Math.abs(x - px(z)) < d || Math.hypot(x - house[0], z - house[1]) < 15;
    L.scatter(['pine', 'pine2', 'pine', 'maple', 'maple2'], 150, [-45, 45, -120, 30], { skip: (x, z) => off(x, z, 3.5), pad: 4 });
    L.scatter(['pinefar', 'pinefar', 'maplefar'], 220, [-140, 140, -220, 100], { skip: (x, z) => Math.abs(x) < 40 && z > -120 && z < 30, s0: 1, s1: 1.6, shadow: false });
    L.scatter(['bush', 'sumac'], 50, [-30, 30, -100, 15], { skip: (x, z) => off(x, z, 2.5) });
    L.scatter(['rock1', 'rock2', 'rock3'], 18, [-25, 25, -100, 10], { skip: (x, z) => off(x, z, 4) });
    L.scatter('log', 5, [-20, 20, -60, 0], { skip: (x, z) => off(x, z, 5) });
    L.scatter('fern', 160, [-22, 22, -70, 12], { skip: (x, z) => off(x, z, 1.6), s0: 0.6, s1: 1.3, shadow: false, tint: [0.75, 0.6, 0.4] });
    L.scatter('stump', 8, [-20, 20, -65, 8], { skip: (x, z) => off(x, z, 5.5), ghost: true });
    L.scatter('pebble', 40, [-15, 15, -65, 8], { skip: (x, z) => off(x, z, 1.5), s0: 0.6, s1: 1.6, shadow: false });
    L.scatter('drytuft', 160, [-14, 14, -95, -60], { skip: (x, z) => Math.abs(x - 2) < 5.5 && Math.abs(z + 80) < 6, s0: 0.6, s1: 1.1, shadow: false, tint: [0.8, 0.75, 0.6] });
    L.scatter('tufts', 90, [-20, 20, -70, 10], { skip: (x, z) => off(x, z, 2), s0: 0.5, s1: 0.9, shadow: false, tint: [0.6, 0.55, 0.4] });
    for (let i = 0; i < 5; i++) { const z = -10 - i * 12, x = px(z); L.shaft(x - 8, 16, z - 6, x + 1, 0, z, 1.6, 0xffd8a0, 0.07); }
  },

  haunt(L) {
    const H = 3.1;
    L.room(8, 7, H, { wall: 'oldplaster', tint: 0xd8d0c0, floor: 'planks', ftint: 0xc0b0a0, ceil: 'planks', ctint: 0x908070, cam: 3, dress: 'haunt' });
    L.keepClear = [[0.6, 3.2, 0.9]];
    L.amb = 'fire';
    for (let x = -3; x <= 3; x += 1.5) L.put('beam', x, 0, { y: H - 0.15, s: 1.15 });
    L.put('inglenook', 0, -2.9, S); L.fire(0, 0.15, -2.85, 0.8, 18);
    L.put('cauldron', 0, -2.85, { y: 0.42, s: 0.85 }); L.emit('sparkle', 0, 1.0, -2.8, 0.25, 0x80ff90);
    L.mark('cauldron', -0.3, -1.5, N);
    L.seat('rocker', 'rocker', 2.2, -1.5, [-0.5, 1.5], { seat: 0.45 });
    L.put('sheets', 3.0, -0.2, { s: 1.15, tint: [0.8, 0.78, 0.74] }); L.put('sheets', 2.6, -2.6, { s: 0.9, ry: 2, tint: [0.75, 0.72, 0.68] });
    L.mark('sheets', 2.3, 0.5, [3, -0.2]);
    for (const [x, z, r] of [[-3.0, -1.8, 0.8], [-3.1, 0.9, 1.4], [3.2, 1.9, -1.6]]) L.put('ghost', x, z, { y: 1.35, ry: r, s: 0.7, tag: 'sway' + x, tint: [0.8, 0.8, 0.78] });
    L.put('oldtable', -2.6, 2.4, { ry: 0.3 }); L.light(-2.5, 1.4, 2.3, 0xffb060, 5, 6); L.put('oldchair', -2.3, 1.75, { ry: 0.5, solid: false });
    L.put('barrel', -3.4, -2.9); L.put('firewood', -2.4, -3.1); L.put('bucket', 1.95, -3.0); L.put('barrel', 3.4, 2.9); L.put('crate', 3.4, 2.9, { y: 0.9, s: 0.6, ry: 0.5, solid: false });
    L.put('oldshelf', 2.2, 3.15, N); L.put('crate', -1.0, 3.05, 0.1); L.put('oldchair', -3.4, -0.4, { ry: 1.3, solid: 0.25 }); L.put('rug', 0.3, 0.2, { s: 1.2, tint: [0.6, 0.55, 0.5] });
    L.put('painting2', -3.89, 2.3, { y: 1.9, ry: E, rz: 0.12, tint: [0.6, 0.55, 0.5] });
    win(L, -3.89, -0.4, E, 1.0, null, { shaft: 0xa0b090 }); win(L, 3.89, 0.8, W, 1.0, null);
    L.put('door', 0.6, 3.39, N);
    L.mark('door', 0.5, 2.5, [1.5, -1.5]); L.mark('a', 1.3, 1.6, [2.2, -1.5]); L.mark('b', -0.6, 2.0, [2, -1.5]); L.mark('c', -1.1, 1.0, [1, -1]);
    L.cam('enter', [-2.3, 1.9, 0.6], [1.2, 0.9, -0.6], 62, [[-2.6, 2.2, 1.4], [1.4, 0.9, -1.2], 75]);
  },

  yard(L) {
    L.area(-22, 22, -50, 12);
    const G = [0, -14];
    const inG = (x, z) => Math.abs(x - G[0]) < 6 && Math.abs(z - G[1]) < 4.5;
    L.land({ amp: 10, rim: 60, bumps: 0.25, tex: { a: 'grass', b: 'soil', tintA: [0.6, 1.1, 0.8], forest: 0.8, mask: (x, z) => (inG(x, z) ? 1 : 0) }, grass: { color: 0x3a5a28, tip: 0x80904a, tall: 0.35, mask: (x, z) => (inG(x, z) || (Math.abs(x) < 11 && z > 13) ? 0 : 1) } });
    L.amb = 'night'; L.reach = 3; L.noDress = (x, z) => (Math.abs(x - G[0]) < 13 && Math.abs(z - G[1]) < 6) || (Math.abs(x) < 12 && z > 13);
    // the house faces the garden (-z)
    L.put('farmhouse', 0, 22, { ry: N, cam: true }); L.solid(0, 16.5, [3.6, 1.5]); L.solid(-7.7, 21, [2.4, 2.6]);
    L.light(-0.9, 2.8, 15, 0xffa850, 8, 18); L.light(3, 2.5, 15.5, 0xffa050, 4, 12); L.light(-8, 2, 18, 0xffb060, 4, 10);
    L.emit('smoke', 3, 10.6, 23, 0.5, 0x30343c);
    L.put('barn', 30, 14, { ry: -1.2 });
    L.mark('porch', 0, 12 - 0.6, N); L.mark('porch2', 1.2, 11.6, N); L.mark('porch3', -1.3, 11.6, N);
    L.mark('lawn', 0, 1, S);
    const M = [0, 5];
    [['meet', 0, 0.4], ['meet2', 0.1, 1.2], ['meet3', 1.1, 1.1], ['meet4', -1.0, 1.2], ['meet5', -0.9, -0.2], ['meet6', 1.3, -0.6], ['meet7', 0.3, 2.3]].forEach(([n, x, z]) => L.mark(n, M[0] + x, M[1] + z, [M[0], M[1] + 0.8]));
    L.marks.meet.yaw = 0; L.marks.meet2.yaw = PI;
    L.mark('g1', -4.5, 2.5, M); L.mark('g2', -5.8, 4.2, M); L.mark('g3', -5.6, 0.8, M);
    L.light(0, 4, 4, 0x90a8ff, 10, 18);
    // vegetable garden
    for (let i = -5; i <= 5; i++) if (Math.abs(i) > 0) L.put('vegrow', G[0] + i * 1.05, G[1], { many: true });
    L.put('pumpkins', 8, -12, 0.4); L.put('pumpkins', 8.5, -16, 2);
    for (let i = 0; i < 3; i++) { L.put('corn', -8.5, -11 - i * 3.2, i); L.put('corn', -11.3, -11.5 - i * 3.2, i + 2); }
    L.mark('meet8', -2.2, 6.2, [0, 5.8]);
    L.mark('garden', 0, -14, N); L.mark('garden2', 1.55, -15.2, [0, -14]); L.mark('garden3', -1.55, -12.6, [0, -14]); L.mark('garden4', 1.55, -12.4, [0, -14]);
    L.light(0, 5, -14, 0x90a8ff, 12, 20);
    L.put('treefort', 13, -3, -1.9); L.mark('fort', 10.3, -3.6, [13, -3]);
    // orchard
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 3; j++) { if (i === 0 || (i === 1 && j === 1) || (i === -1 && j === 2)) continue; L.put('appletree', i * 5 + (j % 2), -25 - j * 6, { ry: i * 2 + j, s: 0.9 + ((i + j + 9) % 3) * 0.1 }); }
    L.mark('orchard', 0.5, -30, N);
    for (let i = -6; i <= 6; i++) L.put('stonewall', i * 4, -46, { ry: (i % 2) * PI, many: true });
    L.mark('wall', 0, -44.8, S); L.mark('wall2', 1.2, -44.8, [-0.5, -44]);
    L.mark('w1', -2.5, -40.5, [0.5, -44.8]); L.mark('w2', 3.5, -40.8, [0.5, -44.8]); L.mark('w3', 0.6, -39, [0.5, -44.8]);
    L.light(0.5, 5, -42, 0x90a8ff, 14, 22);
    for (let i = 0; i < 12; i++) { L.put('fence', -21, 8 - i * 3.1, { ry: E, many: true }); L.put('fence', 21, 8 - i * 3.1, { ry: E, many: true }); }
    L.put('mailbox', -14, 10, N); L.put('maple', -14, 4, 1); L.put('oak', 16, 8, 2);
    L.scatter(['maple', 'maple2', 'oak', 'pine', 'pine2'], 80, [-70, 70, -110, 60], { skip: (x, z) => Math.abs(x) < 25 && z > -52 && z < 30 || Math.hypot(x - 30, z - 14) < 12 });
    L.scatter(['pinefar', 'oakfar', 'maplefar'], 200, [-200, 200, -250, 150], { skip: (x, z) => Math.abs(x) < 60 && z > -100 && z < 50, s0: 1.1, s1: 1.7, shadow: false });
    L.scatter(['bush', 'sumac'], 30, [-40, 40, -60, 30], { skip: (x, z) => Math.abs(x) < 20 && z > -47 && z < 28 });
    L.scatter('rock2', 6, [-30, 30, -60, -48]);
  },

  // ------------------------------------------------------------ between worlds
  void(L) { L.area(-5, 5, -5, 5); L.mark('start', 0, 0, 0, { pose: 'float' }); L.float = true; L.amb = 'void'; L.light(1.5, 2.5, 2.5, 0x90a0ff, 6, 10); L.light(-2, 2, -2, 0xc080ff, 6, 10); L.extra('dust', { n: 600, r: 30, color: 0x6070ff }); },

  uriel(L, look) {
    L.area(-24, 24, -26, 14);
    const rx = z => 30 + Math.sin(z * 0.03) * 8;
    L.land({ amp: 10, flat: 40, rim: 90, rimAt: 400, bumps: 0.5,
      fn: (x, z, h) => {
        const d = Math.abs(x - rx(z)); h = lerp(-2.2, Math.max(h, 0.2), smooth((d - 4) / 8));
        const k = Math.max(0, 1 - Math.hypot(x + 120, z + 1100) / 850);
        return h + (k > 0 ? 640 * k ** 1.5 * (0.72 + 0.6 * ridge(x * 0.003, z * 0.003, 9, 4)) : 0);
      },
      tex: { a: 'grass', b: 'grass', rock: 'cragrock', tintA: [0.5, 1.35, 0.7], tintB: [0.85, 1.35, 0.6], tintR: [0.75, 0.78, 0.9], snow: 380, size: 2400, n: 220, forest: 0.7, slope: 0.86 },
      grass: { color: 0x3a7a28, tip: 0xb8c860, tall: 0.35, density: 1.2, mask: (x, z) => (Math.abs(x - rx(z)) < 9 ? 0 : 1) } });
    L.water = { y: -0.9, x: 30, z: 0, w: 60, d: 1600, color: 0x0a4a60, shallow: 0x40b0c0, wave: 0, chop: 0.6, flow: [0, 1.5] };
    L.amb = look === 'night' ? 'night' : 'meadow'; L.reach = 3; L.focus = { x: -120, y: 300, z: -1100 };
    const C = [0, -2];
    L.mark('start', 0, 3, N); L.mark('a', -1.3, 2.2, [0, -5]); L.mark('b', 1.4, 2.4, [0, -5]);
    L.mark('w1', 0.5, -4.5, C); L.mark('w2', -3.6, -3.2, C); L.mark('w3', 4.2, -3.6, C);
    L.mark('mount', 0.8, -7.5, [0, 3]); L.mark('near', 0.6, -2.6, [0, 3]);
    L.mark('flowers', -11, -10, [-12, -11]); L.mark('river', 22, -6, E);
    for (let i = 0; i < 9; i++) L.put('bellflower', -12.5 + Math.cos(i * 2.4) * (0.5 + i * 0.25), -11.5 + Math.sin(i * 2.4) * (0.5 + i * 0.25), { ry: i, s: 1 + (i % 3) * 0.3 });
    L.emit('sparkle', -12.5, 1, -11.5, 1.5, 0xffc0e0);
    if (look === 'night') { L.light(0, 5, 0, 0xa0b8ff, 14, 24); L.light(-12, 2, -11, 0xff90c0, 8, 10); L.light(1, 4, -6, 0xc0d0ff, 10, 16); }
    const dry = (x, z) => Math.abs(x - rx(z)) < 10;
    L.scatter('flowers', 420, [-40, 40, -45, 30], { skip: dry, s0: 0.7, s1: 1.3, shadow: false });
    L.scatter('bellflower', 40, [-40, 40, -45, 30], { skip: (x, z) => dry(x, z) || Math.hypot(x, z) < 9, s0: 1, s1: 2.2, shadow: false });
    L.scatter(['blossom', 'blossom', 'oak'], 70, [-120, 140, -160, 80], { skip: (x, z) => dry(x, z) || (Math.abs(x) < 26 && z > -30 && z < 18) || (z < -20 && Math.abs(x + 10) < 30), s0: 0.9, s1: 1.6 });
    L.scatter(['blossomfar', 'oakfar', 'oakfar'], 260, [-450, 450, -500, 150], { skip: (x, z) => dry(x, z) || (Math.abs(x - 10) < 130 && z > -160 && z < 80) || fbm(x * 0.012, z * 0.012, 5, 2) < 0.45, s0: 1.2, s1: 2.2, shadow: false });
    L.scatter('bush', 30, [-80, 80, -90, 50], { skip: (x, z) => dry(x, z) || (Math.abs(x) < 25 && z > -28 && z < 16), s0: 1, s1: 2, shadow: false });
    L.scatter('monolith', 10, [-500, 400, -600, -260], { s0: 1.5, s1: 3, skip: dry });
    L.put('arch', 30, -220, { s: 1.8, ry: 0.2, solid: false });
    L.scatter(['rock4', 'rock5'], 14, [15, 45, -60, 30], { skip: (x, z) => Math.abs(x - rx(z)) < 5 || Math.hypot(x - 22, z + 6) < 6, tint: [0.9, 0.95, 1.1] });
    L.extra('flock', { n: 5, x: 70, y: 35, z: -90, r: 40 });
  },

  flight(L) {
    // A long valley flown toward -z, ending in a climb to the summit.
    const len = 2600; L.flight = { len, course: 'uriel' }; L.area(-60, 60, -len, 50); L.amb = 'flight';
    const rx = z => Math.sin(z * 0.004) * 60 + 20;
    L.height = (x, z) => {
      const side = Math.max(0, Math.abs(x) - 260), d = -z;
      let h = (fbm(x * 0.006, z * 0.006, 4, 4) - 0.45) * 30;
      if (side > 0) h += Math.min(440, side * 0.65) * (0.35 + 1.0 * ridge(x * 0.0022, z * 0.0022, 8, 4));
      h = lerp(-6, h + 4, smooth((Math.abs(x - rx(z)) - 14) / 30));
      const k = Math.max(0, 1 - Math.hypot(x, d - (len + 250)) / 950);
      return h + (k > 0 ? 950 * k ** 1.5 * (0.75 + 0.55 * ridge(x * 0.003, z * 0.003, 2, 4)) : 0);
    };
    L.terrain = { a: 'grass', b: 'grass', rock: 'cragrock', tintA: [0.5, 1.35, 0.7], tintB: [0.9, 1.35, 0.6], tintR: [0.72, 0.75, 0.88], snow: 420, cx: 0, cz: -len / 2, inner: 600, innerZ: len / 2 + 300, size: 3200, n: 280, scale: 3, forest: 0.75, slope: 0.86 };
    L.water = { y: -1, x: 0, z: -len / 2, w: 400, d: len + 800, color: 0x0a4a60, shallow: 0x40b0c0, wave: 0, chop: 0.8 };
    const dry = (x, z) => L.height(x, z) < 2;
    L.scatter('monolith', 26, [-300, 300, -650, -150], { s0: 1.0, s1: 2.2, ghost: true, skip: (x, z) => dry(x, z) || Math.abs(x) < 100 });
    for (const d of [300, 640]) L.put('arch', Math.sin(d * 0.0035) * 22, -d, { s: 5.2, y: -20, solid: false, tint: [0.8, 0.82, 0.9] });
    const grove = (x, z) => dry(x, z) || fbm(x * 0.01, z * 0.01, 6, 2) < 0.42;
    L.scatter(['blossomfar', 'blossomfar', 'oakfar', 'oakfar'], 1400, [-340, 340, -1700, -600], { s0: 1.4, s1: 2.6, ghost: true, skip: grove, shadow: false, dy: -1 });
    L.scatter(['oakfar', 'blossomfar'], 300, [-340, 340, -600, 100], { s0: 1.3, s1: 2.2, ghost: true, skip: grove, shadow: false, dy: -1 });
    L.scatter('monolith', 16, [-300, 300, -2000, -1500], { s0: 2, s1: 4, ghost: true, skip: (x, z) => Math.abs(x) < 110 });
    L.extra('flock', { n: 6, x: 0, y: 45, z: -1050, r: 70 });
    L.extra('clouds', { n: 50, y: 300, rise: 120, z0: -1400, z1: -3400, spread: 1100, s0: 80, s1: 180, a: 0.8 });
    L.extra('clouds', { n: 40, y: 520, rise: 200, z0: 200, z1: -2600, spread: 1600, s0: 150, s1: 300, a: 0.7 });
    for (const m of ['start', 'mount', 'a', 'b']) L.mark(m, 0, 0, N);
  },

  summit(L) {
    L.area(-9, 9, -9, 9); L.circle = 9;
    const peaks = [[-420, 300, 260, 150], [380, 420, 300, 190], [620, -100, 200, 120], [-650, -250, 220, 110], [150, 800, 350, 220], [-900, 600, 400, 260], [800, -600, 300, 90]];
    L.height = (x, z) => {
      const d = Math.hypot(x, z); let h = (fbm(x * 0.2, z * 0.2, 5, 2) - 0.5) * 0.3 - Math.min(400, Math.max(0, d - 11) ** 1.3 * 1.6 * (0.8 + 0.5 * fbm(x * 0.05, z * 0.05, 3, 3)));
      if (d > 150) for (const [px, pz, r, top] of peaks) { const k = 1 - Math.hypot(x - px, z - pz) / r; if (k > 0) h = Math.max(h, -200 + (top + 200) * k ** 1.4 * (0.7 + 0.6 * ridge(x * 0.008, z * 0.008, 4, 4))); }
      return h;
    };
    L.terrain = { a: 'smooth', b: 'cragrock', rock: 'cragrock', far: 'aerialrock', tintA: [0.7, 0.72, 0.78], tintB: [0.75, 0.76, 0.82], tintR: [0.55, 0.57, 0.66], inner: 60, size: 1600, n: 200, scale: 1.3 };
    L.amb = 'wind'; L.surface = 'stone'; L.reach = 2.5;
    L.extra('cloudsea', { y: -90 });
    L.extra('clouds', { n: 90, y: -125, rise: 30, ring: [160, 1800], s0: 60, s1: 130, a: 0.85 });
    L.mark('start', 0, 2, S); L.mark('a', -1.4, 2.6, S); L.mark('b', 1.5, 2.8, S); L.mark('mount', 4.5, 1, [-1, 2]);
    L.mark('edge', 0, -7, N); L.mark('edge2', -1.3, -6.6, N); L.mark('edge3', 1.4, -6.6, N);
    L.cam('view', [0.8, 1.5, -1.8], [0, 11, -60], 62, [[0.3, 1.8, 0.5], [0, 9, -60], 75]); L.cam('gold', [-3.5, 2.2, -4.5], [3, 3.5, 30], 60, [[-1.5, 2.2, -4], [0.5, 2.5, 30], 75]); L.cam('game:shadow', [0.9, 2.5, -1.2], [0, 1.2, -20], 60, [[0.2, 2.6, 0.8], [0, 2.0, -20], 75]);
    for (let i = 0; i < 12; i++) { const a = i * 0.52 + 0.3; if (Math.abs(Math.sin(a)) < 0.6) continue; L.put(i % 2 ? 'rock4' : 'rock5', Math.sin(a) * 11.5, Math.cos(a) * 11.5, { ry: a, s: 0.7 + (i % 3) * 0.25, solid: false, tint: [0.8, 0.9, 1.2] }); }
    for (let i = 0; i < 7; i++) L.put('bellflower', -6.5 + (i % 3) * 0.9 + (i > 4 ? 12 : 0), 5.5 + (i * 0.7) % 2 - (i > 4 ? 8 : 0), { ry: i * 2, s: 1.1 + (i % 2) * 0.3 });
  },

  flat(L) {
    L.area(-8, 8, -2, 2); L.flat = true; L.amb = 'void';
    L.mark('start', 0, 0, 0); L.mark('a', -1.6, 0, 0); L.mark('b', 1.7, 0, 0);
    L.extra('paper', {});
  },

  cave(L) {
    // A misty path running toward -z, into a cavern.
    const C = [0, -62], R = 11;
    L.area(-12, 12, -74, 6);
    L.path = { z0: -72, z1: 5, x: z => Math.sin(z * 0.12) * 2 * smooth((-z) / 8) * smooth((z + 40) / 8), w: z => (z > -40 ? 5 : z > -50 ? lerp(5, 3, smooth((-z - 40) / 5)) : Math.max(3, Math.sqrt(Math.max(0, (R - 1) ** 2 - (z - C[1]) ** 2)))) };
    L.land({ amp: 6, bumps: 0.3, fn: (x, z, h) => (z < -44 ? -0.02 : (h + smooth((Math.abs(x) - 8) / 22) * (10 + 14 * fbm(x * 0.05, z * 0.05, 4, 3))) * smooth((z + 44) / 6)), tex: { a: 'cragrock', b: 'soil', rock: 'cragrock', tintA: [0.42, 0.43, 0.5], tintB: [0.9, 1.0, 1.3], tintR: [0.4, 0.41, 0.48], mask: (x, z) => (z < -44 ? 0.8 : clamp(1 - Math.abs(x - L.path.x(z)) / 3, 0, 1) * 0.8) } });
    L.amb = 'mist'; L.surface = 'stone'; L.reach = 3; L.caveAt = -46; L.cave = { x: C[0], z: C[1], r: R - 0.5 };
    L.put('cavemouth', 0, -46, { solid: false });
    L.extra('cavern', { x: C[0], z: C[1], r: R + 2, h: 9, tunnel: [-44, -54], mat: 'cragrock', tint: 0x8a8090 });
    L.mark('start', 0, 2, N); L.mark('a', -1.2, 1.2, N); L.mark('b', 1.3, 1.5, N);
    L.mark('w1', 0.4, -2.5, S); L.mark('w2', -2.2, -2, [0, 2]); L.mark('w3', 2.6, -1.8, [0, 2]);
    L.mark('path1', L.path.x(-20), -20, N); L.mark('path2', 0, -38, N);
    const F = [0, -61];
    L.put('bonfire', ...F); L.fire(F[0], 0.3, F[1], 1.4, 50); L.light(0, 5, -60, 0xffa060, 30, 26); L.light(0, 3, -64, 0xffb070, 12, 14); L.emit('embers', F[0], 1, F[1], 1);
    L.mark('fire', -1.8, -60, F);
    L.put('cushions', 0, -66.5, { solid: 0.6 }); L.seat('seat', null, 0, -66.4, S, { seat: 0.4 });
    L.put('orbstand', 1.3, -65.6); L.extra('orb', { x: 1.3, y: 1.08, z: -65.6 }); L.light(1.3, 1.6, -65.2, 0xa0c0ff, 6, 8);
    L.mark('c', 0.6, -56.5, F); L.mark('d', -0.8, -56, F); L.mark('e', 2.0, -56, F);
    L.mark('w4', -3.6, -61.5, F); L.mark('byw4', -3.0, -60.9, [-3.6, -61.5]); L.mark('w5', 3.8, -62, F); L.mark('w6', -3.2, -65.5, F);
    L.put('rug', 0, -65.5, { s: 1.6, y: 0.01 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; const x = Math.sin(a) * (R + 0.5), z = C[1] + Math.cos(a) * (R + 0.5); if (Math.abs(x) < 4 && z > C[1]) continue; L.put('stalag', x, z, { s: 0.6 + (i % 4) * 0.3, ry: i, solid: false, many: true }); }
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 3 + (i % 5) * 1.6; L.put('stalag', Math.sin(a) * r, C[1] + Math.cos(a) * r, { y: 8.6 - r * 0.35, rx: PI, s: 0.5 + (i % 3) * 0.25, solid: false, many: true }); }
    for (let i = 0; i < 6; i++) { const a = 1 + i * 0.85; L.light(Math.sin(a) * 8, 1, C[1] + Math.cos(a) * 8, i % 2 ? 0xc060ff : 0xff9040, 8, 10); }
    L.put('canopy', 0, -66.2, { y: 0, solid: false });
    for (const [x, z, r] of [[-5.5, -60, 1.2], [5.8, -60.5, -1.2]]) L.put('lanterns', x, z, { y: 0.2, ry: r, s: 0.9, solid: false, tint: [0.3, 0.3, 0.3] });
    for (let i = 0; i < 9; i += 2) { const a = 0.9 + i * 0.56; if (Math.abs(a - PI) < 0.5) continue; L.put('crystals', Math.sin(a) * 9.8, C[1] + Math.cos(a) * 9.8, { y: 0, ry: i * 2, s: 0.8 + (i % 3) * 0.3, solid: false, tint: [0.28, 0.28, 0.28] }); }
    L.put('rug', -4.5, -63.5, { s: 0.9, y: 0.015, ry: 0.7 }); L.put('rug', 4.6, -63.8, { s: 0.9, y: 0.015, ry: -0.6 });
    L.scatter(['rock2', 'rock4', 'rock5', 'rock4'], 60, [-30, 30, -42, 20], { skip: (x, z) => Math.abs(x) < 7.5, s0: 1, s1: 2.6, tint: [0.6, 0.62, 0.78] });
    L.scatter('stalag', 14, [-16, 16, -40, 10], { skip: (x, z) => Math.abs(x) < 7.5, s0: 0.6, s1: 1.4 });
    L.scatter('pebble', 60, [-8, 8, -42, 8], { skip: (x, z) => Math.abs(x - L.path.x(z)) < 2.5, s0: 0.6, s1: 1.8, shadow: false, tint: [0.6, 0.62, 0.75] });
    for (const [x, z] of [[-6.8, -12], [7, -24], [-6.5, -33], [5.5, -41]]) { L.put('crystals', x, z, { ry: z, s: 1.1, tint: [0.45, 0.45, 0.45] }); L.light(x * 0.9, 1.2, z, 0x9070ff, 5, 9); }
    for (let i = 0; i < 6; i++) L.emit('mist', (i % 2 ? 4 : -4), 0.6, -i * 8, 1.2, 0x80848e);
    // visions seen in the crystal, staged far away
    const V = 300;
    const stage = (x, wall, floor) => { L.box(floor, x, -0.3, 0, 8, 0.3, 8, { tile: 2.5 }); L.box(wall, x, 0, -3, 8, 4, 0.2, { tile: 1.4 }); L.box(wall, x - 3.5, 0, 0, 0.2, 4, 8, { tile: 1.4 }); L.box(wall, x + 3.5, 0, 0, 0.2, 4, 8, { tile: 1.4 }); };
    stage(V, 'oldplaster', 'checker');
    L.put('oldtable', V + 0.8, -1.2, { y: 0, ry: 0.2, solid: false }); L.put('stove', V - 2.4, -2.5, { y: 0, solid: false }); L.put('counter', V + 1.8, -2.55, { y: 0, solid: false });
    L.put('kchair', V - 0.6, -0.4, { y: 0, ry: 1, rz: 0 }); L.put('crate', V + 2.6, -0.5, { y: 0, ry: 0.5, solid: false }); L.put('sheets', V - 2, 0.2, { y: 0.05, tint: [0.7, 0.6, 0.5] });
    L.person('okeefe', V - 0.8, -1.4, 0.6, { vision: 'okeefe', talk: true }); L.person('kid', V + 0.5, 0.3, -2.3, { vision: 'okeefe', scale: 0.85 }); L.person('kidgirl', V + 1.2, -0.1, -2.0, { vision: 'okeefe', scale: 0.8 });
    L.light(V, 2.6, 0.5, 0xd0c090, 12, 10, { vision: true });
    L.cam('okeefe', [V + 0.3, 1.6, 3.6], [V, 1.0, -1], 45);
    stage(V + 40, 'fieldstone', 'paving');
    L.put('labbench', V + 40, -2.4, { y: 0, solid: false }); L.put('jars', V + 40, -2.75, { y: 1.7 }); L.put('desk', V + 40.3, -0.6, { y: 0, ry: PI, solid: false });
    L.person('mother', V + 40.3, -1.25, 0, { vision: 'mother', pose: 'sit', lookUp: -0.5 });
    L.light(V + 40.5, 1.6, 0, 0xffb070, 8, 8, { vision: true }); L.light(V + 38, 2.5, 1, 0x6080c0, 5, 8, { vision: true });
    L.cam('mother', [V + 41.2, 1.5, 1.8], [V + 40.3, 1.0, -1.1], 40);
  },

  cosmos(L) {
    L.area(-30, 30, -30, 30); L.float = true; L.vision = true; L.amb = 'cosmos'; L.arena = { x: 0, z: 0 };
    L.mark('start', 0, 0, N);
    L.flight = { len: 1500, course: 'cosmos' };
    L.extra('planet', { tex: 'mars', x: 160, y: 30, z: -1750, r: 160, when: 'galaxy' });
    L.extra('planet', { tex: 'earth', x: 0, y: 0, z: -60, r: 18, when: 'earth', clouds: true, shroud: true });
    L.extra('dust', { n: 1500, r: 120, len: 1700, color: 0xa0b8ff });
    L.extra('disc', { r: 13, color: 0x6080ff });
  },

  // ------------------------------------------------------------ Camazotz
  camazotz(L, look) {
    const night = look === 'night', dim = look !== 'default';
    // hill (z>0) -> houses -> blocks -> plaza -> CENTRAL, with an avenue east to the dome
    const hill = z => 14 * smooth((z - 5) / 50);
    const aveZ = -150;
    L.area(-30, 150, -200, 70);
    L.inside2 = (x, z) => (Math.abs(x) < (z > 0 ? 9 : z > -75 ? 9.5 : z > -125 ? 7 : 26) && z < 68 && z > -186) || (Math.abs(z - aveZ) < 7 && x > 0 && x < 128);
    L.height = (x, z) => hill(z) + (z > 10 ? (fbm(x * 0.03, z * 0.03, 3, 3) - 0.4) * 10 * smooth((Math.abs(x) - 12) / 40) : 0) + 60 * smooth((Math.hypot(x, z + 100) - 350) / 300) * fbm(x * 0.005, z * 0.005, 1, 3);
    L.terrain = { a: 'grass', b: 'asphalt', rock: 'rock', tintA: [0.55, 0.95, 0.7], tintB: 0xffffff, cx: 40, cz: -70, inner: 200, innerZ: 220, n: 200, mask: (x, z) => (z < -78 ? 1 : 0) };
    L.grass = { cx: 0, cz: -5, span: 90, spanZ: 150, color: 0x4a6a38, tip: 0x7a9058, tall: 0.14, root: 0.7, mask: (x, z) => (z < -78 || (Math.abs(x) < 5 && z < 8) ? 0 : 1) };
    L.amb = night ? 'hollow' : 'city'; L.surface = 'stone'; L.reach = 4; L.speed = night ? 1.9 : 1.35; L.camDist = 4.6;
    L.shape = p => {
      if (L.inside2(p.x, p.z)) return;
      const w = (p.z > 0 ? 9 : p.z > -75 ? 9.5 : p.z > -125 ? 7 : 26) - 0.01;
      const a = { x: clamp(p.x, -w, w), z: clamp(p.z, -185.9, 67.9) }, b = { x: clamp(p.x, 0.1, 127.9), z: clamp(p.z, aveZ - 6.99, aveZ + 6.99) };
      const q = Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b; p.x = q.x; p.z = q.z;
    };
    L.via = [{ x: 0, z: aveZ }];
    // road and pavements
    L.box('asphalt', 0, -0.2, -60, 8, 0.23, 136, { tile: 6 });
    for (const s of [-1, 1]) L.box('paving', s * 4.8, -0.2, -60, 1.6, 0.3, 136, { tint: 0xd0d0d0, tile: 4.8 });
    L.box('paving', 0, -0.2, -160, 70, 0.25, 70, { tint: 0x9098a8, tile: 5 });
    L.box('asphalt', 80, -0.2, aveZ, 100, 0.26, 14, { tile: 6 });
    // hilltop
    L.mark('hill', 0, 58, N); L.mark('hill2', -1.3, 57.2, N); L.mark('hill3', 1.4, 57.5, N); L.mark('hill4', 0.3, 54.5, S);
    L.mark('slope', 0, 26, N); L.mark('street', 0, -4, N);
    L.cam('game:bounce', [3.2, 1.5, -5.5], [7.6, 0.8, -13], 55, [[3.6, 1.7, -6.2], [7.6, 0.8, -10.5], 72]);
    L.scatter(['birch', 'maple', 'birch', 'maple2'], 70, [-70, 70, 14, 110], { skip: (x, z) => Math.abs(x) < 11 });
    L.scatter(['rock1', 'rock3'], 10, [-30, 30, 15, 80], { skip: x => Math.abs(x) < 10 });
    // identical houses
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const x = s * 13.5, z = -8 - i * 12, ry = s > 0 ? W : E;
      L.put('boxhouse', x, z, { many: true, ry });
      if (night) L.put('boxlight', x, z, { ry, tag: 'lights' });
      for (let k = 1; k < 3; k++) { L.put('boxhouse', x + s * k * 16, z, { many: true, ry, solid: false }); if (night) L.put('boxlight', x + s * k * 16, z, { ry, tag: 'lights' }); }
      if (!dim && i < 5) {
        L.person(i % 2 ? 'kidgirl' : 'kid', s * 7.6, z + (i % 2 ? 1.6 : -1.6), ry, { pose: i % 2 ? 'skip' : 'bounce', group: 'kids', home: [s * 10.3, z], ball: !(i % 2), keep: i < 3 });
        if (i < 2) L.person(i % 2 ? 'kid' : 'kidgirl', s * 7.6, z + (i % 2 ? -1.6 : 1.6), ry, { pose: i % 2 ? 'bounce' : 'skip', group: 'kids', home: [s * 10.3, z], ball: !!(i % 2), keep: true });
        L.person('matron', s * 9.9, z, ry, { group: 'moms', hidden: true });
      }
      if (i % 2 === 0) { L.put('streetlamp', s * 4.4, z - 6, { ry, many: true }); if (night) L.light(s * 3.3, 4.6, z - 6, 0xa0b8ff, 14, 18); }
    }
    L.mark('boy', 7.4, -32, W, { pose: 'bounce', odd: true }); L.mark('ballspot', 4.6, -31, E); L.mark('door', 9.2, -32, W);
    L.ballAt = { x: 7.0, z: -31.6 };
    // apartment blocks
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { L.put('apartments', s * 15, -90 - i * 22, { ry: s > 0 ? W : E, many: true, cam: true }); L.put('apartments', s * 40, -90 - i * 22, { ry: s > 0 ? W : E, many: true, solid: false }); }
    L.mark('blocks', 0, -88, N); L.mark('paper', 2.5, -93, [0, -88]); L.mark('away', 2, -140, N);
    L.put('cycle', 3.3, -93.3, { ry: 0.2, tag: 'cycle' });
    if (night) for (let i = 0; i < 3; i++) L.light(0, 6, -90 - i * 25, 0x90a8e0, 20, 30);
    // plaza
    L.mark('plaza', 0, -140, N); L.mark('late', 8, -146, [0, -180]); L.mark('central', 0, -184, N);
    L.put('central', 0, -200, { solid: false, s: 0.75 });
    for (const s of [-1, 1]) { L.put('office', s * 48, -124, { ry: s > 0 ? W : E, solid: false, s: 0.7 }); L.put('office', s * 48, -178, { ry: s > 0 ? W : E, solid: false, s: 0.7 }); }
    for (let i = 0; i < 14; i++) { const a = PI + (i / 13 - 0.5) * 3.6 + PI / 2; L.put('office', 40 + Math.cos(a) * 300, -220 + Math.sin(a) * 220, { s: 0.8 + (i % 3) * 0.4, ry: a, solid: false, many: true, shadow: false, y: 0 }); }
    for (const [x, z] of [[-120, -60], [-150, -140], [120, -50], [90, -20]]) { L.put('smokestack', x, z, { y: 0, solid: false }); L.emit('smoke', x, 62, z, 5, 0x505050); }
    if (!dim) for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; L.person(i % 3 ? 'citizen' : 'citizeness', s * (6 + (i % 4) * 4), -135 - i * 3.5, s > 0 ? W : E, { walk: [s * -40, 0], march: true }); }
    L.focus = { x: 0, y: 60, z: -200 };
    // avenue to the dome
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) L.put('office', 80 + i * 28, aveZ + s * 22, { ry: s > 0 ? N : S, solid: false, many: true, s: 0.8 });
    L.put('itdome', 154, aveZ, { ry: W, solid: false, y: 0 });
    L.extra('aura', { x: 154, y: 0, z: aveZ, r: 25, color: 0x8040ff });
    L.light(128, 6, aveZ, 0x9050ff, 60, 50, { pulse: true });
    for (let i = 0; i < 4; i++) { for (const s of [-1, 1]) L.put('streetlamp', 66 + i * 16, aveZ + s * 7.5, { ry: s > 0 ? N : S, many: true, solid: false }); if (dim) L.light(66 + i * 16, 5, aveZ, 0x9080d0, 14, 22); }
    L.mark('ave', 72, aveZ, E); L.mark('ave2', 75, aveZ - 0.5, E); L.mark('ave3', 71, aveZ + 1.5, E); L.mark('ave4', 71.5, aveZ - 1.6, E);
    L.mark('dome', 122, aveZ, E);
    if (look === 'dome') L.focus = { x: 154, y: 12, z: aveZ };
  },

  central(L) {
    const H = 9, G = 0x88a898;
    L.inside(H, { cam: 4, speed: 1.05, reach: 2.6, surface: 'stone' }); L.area(-10, 10, -78, 8); L.amb = 'hum';
    L.shell(-8, 8, -12, 8, H, { wall: 'marble', tint: G, tile: 4, floor: 'marble', ftint: 0x607868, ftile: 4, ctint: 0x506058, t: 0.5, dress: 'hall', gaps: { n: [[0, 5, 5]] } });
    L.shell(-10, 10, -78, -12, H, { wall: 'cladding', tint: 0x707a80, tile: 4.5, floor: 'marble', ftint: 0x4a5054, ftile: 5, ceil: 'cladding', ctint: 0x40464a, t: 0.5, dress: 'works', gaps: { s: [[0, 5, 5]] } });
    L.box('cladding', 0, 0, 7.7, 5, 6, 0.3, { tint: 0xc09050 });
    L.keepClear = [[0, -62, 6], [0, -70, 7], [0, -13, 4]]; L.noDress = (x, z) => z < -54; // the throne end is kept bare
    L.box('plain', 0, 0, 7.54, 0.06, 6, 0.04, { tint: 0x201810 }); L.box('marble', 0, 6, 7.6, 6.4, 0.6, 0.5, { tint: 0x709080 });
    for (const s of [-1, 1]) { L.box('marble', s * 2.85, 0, 7.6, 0.7, 6, 0.5, { tint: 0x709080 }); L.box('marble', s * 2.85, 0, -11.6, 0.7, 5, 0.5, { tint: 0x709080 }); }
    L.box('marble', 0, 5, -11.6, 6.4, 0.6, 0.5, { tint: 0x709080 });
    L.box('marble', 0, 0, -2, 3, 0.01, 19, { tint: 0x30403a, tile: 3 });
    for (const s of [-1, 1]) { L.box('marble', s * 7.7, 0, -2, 0.2, 0.5, 20, { tint: 0x405048 }); L.box('marble', s * 7.6, H - 0.6, -2, 0.4, 0.6, 20, { tint: 0x709080 }); }
    L.box('marble', 0, 0, -12, 5, 5, 0.4, { tint: 0x9ab8a8, tile: 4, solid: true, tag: 'gate', cam: true });
    L.tags = { gate: true, table: false };
    L.mark('door', 0, 5.5, N); L.mark('door2', -1.1, 5.8, N); L.mark('door3', 1.2, 6, N);
    L.mark('wall', 0, -10.6, N); L.mark('bywall', 2.2, -10.4, [0, -8]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = 3 - i * 3.6; L.put('mbench', s * 6.6, z, s > 0 ? W : E);
      for (let k = -1; k <= 1; k++) {
        if (s < 0 && i === 2 && k === 0) { L.seat('clerk', null, s * 6.6, z, E, { seat: 0.48 }); continue; }
        if ((i + k + (s > 0 ? 1 : 0)) % 2 === 0) L.person((i + k) % 3 ? 'citizen' : 'citizeness', s * 6.6, z + k, s > 0 ? W : E, { pose: 'sit', seat: 0.48 });
      }
    }
    for (const z of [4, -3, -9]) { L.box('glow', 0, H - 0.1, z, 3, 0.1, 0.6, { tint: 0x80a898 }); L.light(0, 6, z, 0xb0e0d0, 22, 20); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) L.box('marble', s * 7.6, 0, 5 - i * 5, 0.8, H, 0.8, { tint: 0x709080 });
    L.put('console', -5, -11.2, S);
    // hall of machines
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) {
      const z = -17 - i * 3.4;
      L.put('mainframe', s * 4.6, z, { ry: s > 0 ? W : E, many: true }); L.put('mainframe', s * 9.2, z, { ry: s > 0 ? W : E, many: true });
      if (i % 2 === 0 && s > 0) L.light(0, 5, z, i % 4 ? 0x80b0d0 : 0x90d0b0, 22, 18);
      if (s > 0) { L.box('metal', 0, 6.5, z, 20, 0.4, 0.4, { tint: 0x50565c }); L.box('glow', 0, 6.44, z, 2.4, 0.06, 0.25, { tint: 0x507068 }); }
      L.box('metal', s * 9.6, 0, z + 1.7, 0.5, H, 0.5, { tint: 0x50565c });
    }
    for (const s of [-1, 1]) {
      L.box('glow', s * 2.6, 0, -34, 0.06, 0.012, 40, { tint: 0x2a5048 });
      for (let k = 0; k < 3; k++) L.box('metal', s * (6.6 + k * 0.3), 7.2 + (k % 2) * 0.3, -45, 0.18, 0.18, 64, { tint: k === 1 ? 0x806050 : 0x606870 });
      L.box('metal', s * 4.6, 6.9, -34, 0.8, 0.12, 40, { tint: 0x40464c });
      L.put('pylon', s * 5.6, -70.5); L.put('pylon', s * 7.2, -75.5, 0.4 * s);
      L.box('marble', s * 9.7, 0, -66, 0.2, 1.2, 24, { tint: 0x3a4044 });
    }
    L.box('marble', 0, 0, -77.5, 9, H, 0.6, { tint: 0x3a3e46, tile: 3 });
    for (let i = -3; i <= 3; i++) if (i) L.box('glow', i * 1.1, 1.5, -77.18, 0.08, 6 - Math.abs(i), 0.05, { tint: 0x701010 });
    L.cyl('glow', 0, 0.12, -70, 4.22, 0.04, { tint: 0x601010, n: 48 }); L.cyl('glow', 0, 0.42, -70.5, 3.22, 0.04, { tint: 0x601010, n: 48 });
    [[1, 1], [-1, 3], [1, 5], [-1, 7], [1, 9]].forEach(([s, i]) => { L.person('attendant', s * 3.55, -17 - i * 3.4 + 0.4, s > 0 ? E : W, { keep: i < 6, pose: 'tend' }); L.solid(s * 3.55, -17 - i * 3.4 + 0.4, 0.3); });
    L.mark('m1', 0, -19, N); L.mark('m2', 0, -38, N); L.mark('c', 0, -58, N);
    // platform
    L.cyl('marble', 0, 0, -70, 4.2, 0.3, { tint: 0x404448, n: 48 }); L.cyl('marble', 0, 0.3, -70.5, 3.2, 0.3, { tint: 0x4a4e54, n: 48 });
    L.pad(0, -70, 0.3, 4.2); L.pad(0, -70.5, 0.6, 3.2);
    L.seat('red', 'throne', 0, -71, S, { y: 0.6, seat: 0.5 });
    L.extra('orbglow', { x: 0, y: 4.6, z: -71, r: 0.45, color: 0xff2010 });
    L.light(0, 4.2, -69.5, 0xff2010, 30, 22, { pulse: true }); L.light(1.5, 3.5, -67, 0xa0b0d0, 16, 14);
    L.shaft(0, 9, -71, 0, 0.5, -71, 1.6, 0xff3020, 0.12);
    L.mark('front', 0, -69.6, N);
    L.focus = { x: 0, y: 2, z: -71 };
    L.cam('game:tables', [3.4, 2.0, -53.8], [-0.8, 1.9, -66], 55); L.cam('game:gaze', [3.6, 2.2, -54.5], [-0.6, 2.3, -68], 55); L.cam('game:grip', [-4.4, 1.6, -60.0], [-1.2, 1.1, -61.8], 50, [[-3.4, 2.0, -58.4], [-1.3, 1.0, -61.8], 70]);
    // the conjured feast
    const F = [0, -62];
    L.put('feast', ...F, { tag: 'table' });
    L.seat('t1', 'steelchair', -1.25, -62, F, { tag: 'table' }); L.seat('t2', 'steelchair', 1.25, -62, F, { tag: 'table' });
    L.mark('t3', 0.3, -60.3, F); L.mark('grip', -1.7, -60.9, [-1.25, -62]); L.mark('g1', 1.0, -59.8, F); L.mark('g2', 2.0, -61.4, F);
    L.light(0, 3.5, -61, 0xffd0a0, 16, 14); L.light(0, 4, -57, 0x8090b0, 12, 16);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) L.put('mainframe', s * 9.2, -60 - i * 5, { ry: s > 0 ? W : E, many: true });
  },

  corridor(L) {
    const H = 3.6, Wt = 0xd8dce0;
    L.inside(H, { cam: 3, speed: 1.05, reach: 2.4, surface: 'stone' }); L.area(-2.5, 10, -96, 4); L.amb = 'hum';
    L.shell(-2.5, 2.5, -96, 4, H, { wall: 'wallpanel', tint: Wt, tile: 3.6, floor: 'marble', ftint: 0xa8b0b8, ftile: 3, ceil: 'wallpanel', ctint: 0xc0c4c8, dress: 'corridor', gaps: { e: [[-66, 5, 3], [-78, 6, 3.2]] } });
    for (let z = 0; z > -96; z -= 6) {
      L.box('glow', 0, H - 0.05, z, 0.5, 0.05, 3, { tint: 0x90a0b0 }); L.box('metal', 0, H - 0.03, z, 0.7, 0.03, 3.2, { tint: 0x808890 });
      if (z % 12 === 0) L.light(0, 3, z, 0xe0ecff, 7, 14);
      const open = z < -58 && z > -84, lift = z < -26 && z > -36;
      for (const s of [-1, 1]) {
        if (s > 0 && open) continue;
        L.box('metal', s * 2.36, 0, z - 3, 0.1, H, 0.3, { tint: 0x9098a0 });
        L.box('metal', s * 2.38, 0, z, 0.05, 0.9, 5.7, { tint: 0xa8b0b8, tile: 2 }); L.box('metal', s * 2.36, 0.9, z, 0.08, 0.05, 5.7, { tint: 0x707880 });
        if (!lift && (z / 6 + (s > 0 ? 1 : 0)) % 2 === 0) L.put('celldoor', s * 2.38, z, { ry: s > 0 ? W : E, many: true });
        else if (!lift) L.box('panel', s * 2.385, 1.3, z, 0.03, 0.8, 1.6, { tile: 1.6 });
      }
      L.box('metal', 0, H - 0.25, z - 3, 4.8, 0.25, 0.3, { tint: 0x9098a0 });
    }
    L.box('glow', -2.35, 0.12, -46, 0.03, 0.04, 100, { tint: 0x305070 });
    for (const s of [-1, 1]) L.box('metal', s * 1.2, 0, -46, 0.05, 0.008, 100, { tint: 0x606870 });
    L.mark('start', 0, 1.5, N); L.mark('start2', 1, 2, N); L.mark('lead0', 0, -2, N);
    L.mark('c1', 0, -14, N); L.mark('c2', 0, -32, N); L.mark('c3', 0, -54, N);
    // the lift
    for (const z of [-29, -35]) L.box('metal', 0, 3.0, z, 5, 0.6, 0.4, { tint: 0x707880 });
    L.extra('lift', { x: 0, z: -32 }); L.keepClear = [[0, -32, 5], [0, -29, 4], [0, -35, 4], [1, -66, 4], [1, -78, 5], [0, -94, 4]];
    L.mark('c3b', 0.3, -57, N); L.mark('c3c', -1, -53.5, N);
    // cells behind clear walls
    const cell = (z, w, d) => {
      L.shell(2.5, 2.5 + d, z - w / 2, z + w / 2, H, { wall: 'wallpanel', dress: 'cell', tint: 0xc8d0d8, floor: 'marble', ftint: 0x98a0a8, ctint: 0xb0b8c0, gaps: { w: null } });
      L.extra('pane', { x: 2.5, y: 1.6, z, w, h: 3.2, ry: E });
      const b = L.solid(2.5, z, [0.1, w / 2]); b.tag = 'cell';
      L.light(2.5 + d / 2, 3, z, 0xc0d8ff, 8, 10);
      for (const s of [-1, 1]) L.box('metal', 2.5, 0, z + s * w / 2, 0.3, H, 0.25, { tint: 0x808890 });
      L.box('metal', 2.5, 3.2, z, 0.3, 0.4, w, { tint: 0x808890 }); L.box('metal', 2.5, 0, z, 0.3, 0.03, w, { tint: 0x808890 });
      L.box('metal', 2.5 + d - 0.12, 0, z, 0.05, 0.9, w, { tint: 0xa0a8b0, tile: 2 });
      for (const s of [-1, 1]) L.box('metal', 2.5 + d / 2, 0, z + s * (w / 2 - 0.12), d, 0.9, 0.05, { tint: 0xa0a8b0, tile: 2 });
      L.box('glow', 2.5 + d / 2, H - 0.05, z, 1.2, 0.05, 1.2, { tint: 0x7088a8 });
    };
    cell(-66, 5, 5); cell(-78, 6, 7);
    L.mark('c4', 0.8, -66, E); L.mark('cell1', 5, -66, W, { pose: 'bounce' });
    L.mark('c5', 0.9, -78, E); L.mark('c5b', 0.2, -79.3, N); L.mark('c5c', -1, -77.2, N);
    const K = [6.5, -78];
    L.put('columnbase', ...K, { solid: false }); L.extra('column', { x: K[0], z: K[1], r: 1.15, h: 3.3 });
    L.light(K[0], 3, K[1], 0x80b0ff, 8, 8);
    L.mark('inside', 6.8, -78.2, W, { y: 0.3 }); L.mark('inside2', 6.1, -77.6, [6.8, -78.2], { y: 0.3 });
    L.mark('cell2', 4.0, -80, K); L.mark('cell2b', 4.2, -78.6, [4, -80]); L.mark('cell2c', 4.6, -77.4, [4, -80]);
    L.cam('column', [-1.2, 1.6, -76.6], [6.6, 1.4, -78.1], 42);
    L.cam('game:glasses', [-1.8, 2.2, -75.4], [4, 1.2, -78.8], 60, [[-2.0, 2.2, -77.6], [5, 1.3, -78.6], 75]); L.cam('game:ariel', [-1.9, 1.7, -75.2], [1.5, 1.1, -78.6], 58, [[-1.2, 2.0, -73.5], [1.4, 1.0, -78.4], 72]);
    L.mark('c6', 0, -92, N);
    L.box('glow', 0, 0, -95.85, 3, 3, 0.05, { tint: 0x5030a0 }); L.box('metal', 0, 3, -95.8, 3.6, 0.3, 0.2, { tint: 0x707880 }); for (const s of [-1, 1]) L.box('metal', s * 1.65, 0, -95.8, 0.3, 3, 0.2, { tint: 0x707880 });
  },

  dome(L) {
    L.round(20, 16, { floor: 'marble', ftint: 0x3a3440, cam: 4.5, speed: 1.1, reach: 3, surface: 'stone' });
    L.amb = 'pulse'; L.arena = { x: 0, z: 4 };
    L.cyl('slabs', 0, 0, 0, 20.5, 4, { open: true, tint: 0x3a3444, n: 64, tile: 4 }); L.keepClear = [[0, 18, 5]];
    L.extra('shell', { r: 20.5, y: 4, color: 0xff2040 });
    const D = [0, -6];
    L.put('dais', ...D); L.mark('dais', ...D, S, { y: 1.0 });
    L.light(0, 5, -3, 0xff3040, 40, 30, { pulse: true }); L.light(0, 7, 10, 0x8070c0, 12, 26); L.light(-8, 5, -8, 0x8040ff, 14, 20); L.light(8, 5, -8, 0x8040ff, 14, 20); L.light(7, 3, 0, 0xffc8a0, 10, 12);
    L.shaft(0, 18, -6, 0, 1, -6, 2.4, 0xff3050, 0.1);
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * 6.283, b = i / 16 * 6.283;
      L.put('rib', Math.sin(a) * 20, Math.cos(a) * 20, { ry: a, many: true });
      if (i) { L.box('glow', Math.sin(b) * 20.4, 0.8, Math.cos(b) * 20.4, 0.5, 2.4, 0.1, { ry: b, tint: 0x240a48 }); L.box('marble', Math.sin(b) * 20.35, 0.6, Math.cos(b) * 20.35, 1.1, 0.2, 0.3, { ry: b, tint: 0x5a5264 }); L.box('marble', Math.sin(b) * 20.35, 3.2, Math.cos(b) * 20.35, 1.1, 0.2, 0.3, { ry: b, tint: 0x5a5264 }); }
    }
    L.cyl('marble', 0, 3.8, 0, 20.3, 0.4, { open: true, tint: 0x5a5264, n: 64 });
    L.extra('inlay', { x: 0, z: -6, r: 16, color: 0xff2040 });
    L.box('glow', 0, 0, 20.3, 4, 4, 0.1, { tint: 0x1c0c3c });
    L.mark('door', 0, 15, N); L.mark('a', 1.2, 12.5, N); L.mark('b', -1.4, 15.5, N); L.mark('c', 1.6, 15.8, N);
    L.mark('d', 0, 3, N); L.mark('d2', 2.0, 1.2, N); L.mark('d3', -1.8, 3.8, D); L.mark('d4', 1.9, 4.2, D); L.mark('d5', -2.6, 2.6, D); L.mark('d6', 2.6, 3.0, D); L.mark('near', 2.6, -1.6, [0, 12]); L.mark('close', 4.6, 1.0, [4.3, -1.4]); L.mark('near2', 4.3, -1.4, [4.6, 1.0]);
    L.cam('game:love', [8.6, 1.2, 0.4], [4.2, 1.0, -0.4], 50, [[6.4, 2.0, 4.2], [4.0, 1.2, -1.2], 70]);
    L.cam('game:pulse', [1.0, 2.3, 8.0], [0, 1.2, -6], 55, [[0.2, 2.6, 11.5], [0, 1.2, -6], 78]); L.cam('game:elements', [0.6, 2.0, 7.6], [0, 1.6, -6], 55, [[0.4, 2.4, 10], [0, 1.4, -6], 75]);
    L.cam('it', [2.5, 2.6, 2.5], [0, 2.6, -6], 45); L.cam('enter', [-3.4, 1.5, 19], [0.4, 2.6, 2], 55, [[-0.6, 2.6, 19.2], [0, 2.2, 2], 70]);
    L.focus = { x: 0, y: 3, z: -6 }; L.core = { x: 0, z: -6 };
  },

  // ------------------------------------------------------------ Ixchel
  ixchel(L) {
    L.area(-20, 20, -30, 15);
    L.land({ amp: 12, rim: 80, bumps: 0.4, tex: { a: 'drygrass', b: 'soil', tintA: [1.0, 0.7, 0.6], tintB: 0x908880, tintR: 0x9098a8 }, grass: { color: 0x6a5040, tip: 0xa08870, tall: 0.28, root: 0.6, mask: (x, z) => smooth((Math.hypot(x, z) - 1.5) / 3) } });
    L.amb = 'wind';
    L.mark('start', 0, 0, 0); L.mark('a', 0.9, -0.3, [0, -0.3]); L.mark('b', -0.95, 0.1, [0, 0]);
    L.mark('far1', -4, -15, S); L.mark('far2', 5, -16, S); L.mark('far3', 0.5, -13, S);
    L.mark('b1', -3, -4.5, [0, 0]); L.mark('b2', 3.4, -4.8, [0, 0]); L.mark('b3', 0.1, -2.3, [0, 0]);
    L.cam('beasts', [2.2, 1.2, 4], [0, 2.0, -10], 50);
    L.scatter('greytree', 16, [-70, 70, -90, 40], { skip: (x, z) => Math.abs(x) < 14 && z > -36 && z < 12, s0: 0.8, s1: 1.3 });
    L.scatter('ixtree', 40, [-80, 80, -100, 50], { skip: (x, z) => Math.abs(x) < 10 && z > -34 && z < 10, s0: 0.8, s1: 1.6 });
    L.scatter('ixplant', 60, [-30, 30, -40, 20], { skip: (x, z) => Math.hypot(x, z) < 5, s0: 0.6, s1: 1.5 });
    L.scatter('drytuft', 260, [-30, 30, -40, 20], { skip: (x, z) => Math.hypot(x, z) < 2, s0: 0.5, s1: 1.0, shadow: false, tint: [0.9, 0.8, 0.75] });
    L.scatter(['rock4', 'rock5'], 16, [-40, 40, -50, 30], { skip: (x, z) => Math.hypot(x, z) < 8, tint: [0.6, 0.65, 0.8] });
    for (let i = 0; i < 5; i++) L.put('greatarch', -60 + i * 25, -120 - (i % 2) * 20, { s: 1.6, ry: i * 0.4, solid: false });
  },

  den(L) {
    L.round(6.5, 5, { floor: 'fur', ftile: 1.2, ftint: 0x8a7a6c, cam: 3.4, speed: 0.7, reach: 2.4, surface: 'soft' });
    L.amb = 'den';
    L.extra('cavern', { x: 0, z: 0, r: 7.5, h: 5.5, tint: 0x8a7c70, mat: 'cragrock', closed: true });
    L.put('nest', 0, -2.5, { solid: 1.5 });
    L.mark('bed', 0, -2.3, 0, { seat: 0.45, out: [0.5, 0.4] });
    L.mark('beast', 2.5, -1.6, [0, -2.3]); L.mark('a', 0.6, 0.8, [2.5, -1.6]);
    L.put('chimes', -4.2, -1.5, 1.2); L.mark('chimes', -3.0, -1.0, [-4.2, -1.5]);
    L.cam('wake', [1.2, 2.0, 5.2], [1.4, 1.4, -0.6], 52, [[1.0, 2.6, 5.6], [1.6, 1.2, -0.4], 72]);
    L.put('bowl', -2.4, -4.2, { s: 0.8 });
    for (let i = 0; i < 7; i++) { const a = 1.2 + i * 0.65; L.put('ixplant', Math.sin(a) * 6, Math.cos(a) * 6, { ry: i, s: 1 + (i % 3) * 0.3 }); }
    for (const a of [1.9, 3.0, 4.1, 5.3]) L.put('roots', Math.sin(a) * 6.9, Math.cos(a) * 6.9, { ry: a + PI, solid: false });
    L.put('rug', 0.4, 1.2, { s: 1.1, tint: [0.5, 0.45, 0.42] });
    L.extra('doorway', { x: 0, z: 6.6, ry: N }); L.keepClear = [[0, 5.5, 2.5]];
    L.mark('door', 0, 5, S);
    L.light(0, 3.5, 0, 0xffb880, 12, 14); L.light(-3, 2, -2, 0xff9060, 5, 8); L.light(0, 2.5, 5, 0xc0c8e0, 6, 9);
    L.extra('song', {});
  },

  council(L) {
    L.inside(16, { cam: 4.5, speed: 1.05, reach: 3, surface: 'stone' }); L.circle = 17; L.area(-17, 17, -17, 17); L.amb = 'hall';
    L.cyl('granite', 0, -0.4, 0, 22, 0.4, { n: 64, tint: 0x8a847e, tile: 4 });
    L.cyl('paving', 0, -0.39, 0, 9, 0.4, { n: 64, tint: 0xc0b8b0, tile: 3 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; L.put('greatarch', Math.sin(a) * 19.5, Math.cos(a) * 19.5, { ry: a, solid: false, many: true }); }
    L.cyl('blocks', 0, 14.5, 0, 21, 2, { n: 64, tint: 0x908880, tile: 4 });
    L.cyl('blocks', 0, 14.2, 0, 21.4, 0.4, { n: 64, tint: 0xa09890, tile: 4 }); L.cyl('blocks', 0, 16.4, 0, 21.5, 0.5, { n: 64, tint: 0xa09890, tile: 4 });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * 6.283; L.put('pillar', Math.sin(a) * 23.5, Math.cos(a) * 23.5, { s: 1.1, many: true, solid: false }); }
    L.cyl('blocks', 0, -0.8, 0, 23, 0.6, { n: 64, tint: 0x8a847e, tile: 4 });
    L.cyl('granite', 0, -0.385, 0, 6, 0.4, { n: 48, tint: 0x9a948c, tile: 3 });
    L.ball('blocks', 0, 16, 0, 20, { half: true, inside: true, sy: 0.4, tint: 0x807870 });
    const T = [0, -8];
    L.put('roundtable', ...T);
    for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.75; L.put('stonebench', T[0] + Math.sin(a) * 5, T[1] + Math.cos(a) * 5, { ry: a + PI, tint: [0.8, 0.8, 0.8] }); }
    L.height = () => 0;
    L.extra('plain', { y: -0.6, color: 0x5a5048 });
    L.scatter('greytree', 16, [-70, 70, -90, 40], { skip: (x, z) => Math.abs(x) < 14 && z > -36 && z < 12, s0: 0.8, s1: 1.3 });
    L.scatter(['ixtree', 'ixtree', 'greytree'], 50, [-90, 90, -90, 90], { skip: (x, z) => Math.hypot(x, z) < 30, s0: 1, s1: 2, ghost: true, dy: -0.6 });
    for (let i = 0; i < 4; i++) { const a = -2.2 + (i - 1.5) * 0.5; const x = Math.cos(a) * 20, z = Math.sin(a) * 20; L.shaft(x, 11, z, x - Math.cos(-2.2) * 16, 0, z - Math.sin(-2.2) * 16, 2.2, 0xffe8d0, 0.1); }
    L.arena = { x: 0, z: 6 };
    const C = [0, 0];
    L.mark('start', 0, 13, N); L.mark('start2', 3, 11.5, N);
    L.mark('c', 0, 1.5, T); L.mark('c2', -1.8, 0.2, C); L.mark('c3', 2.8, 2.2, [0, 1.5]);
    L.mark('d', -2.6, -2.6, C); L.mark('e', 2.4, -2.4, C);
    L.mark('f', -6, -6, C); L.mark('g', 6.2, -7, C); L.mark('h', 5.6, -11.5, C);
    L.mark('w1', -6.5, 5, [0, 1.5]); L.mark('w2', -8, 3.2, [0, 1.5]); L.mark('w3', -8.2, 6.8, [0, 1.5]);
    L.light(0, 6, 0, 0xffe0c0, 20, 30); L.light(-7, 4, 5, 0xc0d0ff, 10, 14);
    for (let i = 0; i < 6; i++) { const a = 0.5 + i * 1.05; L.put('bowl', Math.sin(a) * 15.5, Math.cos(a) * 15.5, { s: 1.3 }); }
    for (let i = 0; i < 2; i++) L.person('beast', [-11, 12][i], [-9, -4][i], yawTo([-11, 12][i], [-9, -4][i], 0, -4), { scale: 0.95 + i * 0.08, tint: 0xd0c8c0 });
  },
};

export const SET_NAMES = Object.keys(SETS);
export function buildLayout(set, look = 'default') {
  const L = new Layout(set, look);
  if (!SETS[set]) throw new Error('Unknown set ' + set);
  SETS[set](L, look);
  L.env = lookFor(set, look);
  for (const [t, on] of Object.entries(L.tags || {})) L.toggle(t, on);
  return L;
}
