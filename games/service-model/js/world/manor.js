// The manor and its grounds.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, manorHouse, estateGate, land, forest, along, rows, stairwell, on, sideLamp, shutter, shroud, hearth } from './parts.js';
import { pathDist, rectDist, sstep, fbm } from './build.js';

export default {
  name: 'The Manor', look: 'morning', music: 'manor', amb: 'birds',
  build(W) {
    const M = (o) => ({ ...STY.manor, ...o });
    const U = 4; // upper floor
    W.zone(-100, -100, 100, 100, { look: 'manor', soft: true, amb: 'house' });

    // ---------------- ground floor
    const hall = W.room('hall', -8, -8, 8, 10, M({ label: 'Grand hall', h: 8, floor: ['marble', '#8e887e'], wall: ['damask', '#6e5a44'], drop: 2.5, ls: 1.6, lk: 1.4, gapL: 9,
      doors: { n: [[0, 5, 8]], w: [[3, 2.6, 3.2]], e: [[3, 2.6, 3.2]] }, win: { s: [[-5, 1.8, 4, 1.5], [5, 1.8, 4, 1.5]] } }));
    hall.rug(0, 1, 3, 17);
    W.door('frontdoor', 0, 10, N, { w: 2.8, h: 3.8, s: ['wood', '#3a2216'], frame: ['trim', '#c8bca4'] });
    for (const s of [-1, 1]) {
      for (const z of [-5, 0, 6.5]) W.column(s * 6.2, z, 8, 0.35, ['marble', '#c8c0b0']);
      hall.put('kconsole', s < 0 ? 'w' : 'e', -3.5); on(W, 'vase', s * 7.6, 0.95, -3.5);
      hall.pic(s < 0 ? 'art2' : 'art0', s < 0 ? 'w' : 'e', -3.5, 2.6, 1.6);
      hall.pic(s < 0 ? 'tap0' : 'tap1', 'n', s * 5.2, 3.6, 4, { frame: false });
      hall.in(() => { const y = W.prop('plinth', s * 5.2, -7.3); on(W, 'bust', s * 5.2, y, -7.3); });
      hall.sconce('n', s * 3.2, 2.6); hall.sconce(s < 0 ? 'w' : 'e', 0.8); hall.sconce(s < 0 ? 'w' : 'e', 5.2);
    }
    hall.in(() => { for (const s of [-1, 1]) { W.prop('tallplant', s * 7.3, -7.3); W.prop('tallplant', s * 3.3, 9.4); } });
    hall.put('clock', 'w', 8); hall.put('coatrack', 's', 2.6); hall.station('house', 'console', 'e', 8);
    W.spot('stairfoot', 0, -6.5, S); W.spot('visitors', 0, 7, N); W.spot('greet', 0, 4.5, S); W.spot('rank', -3, 0, E);
    along(6, -4, 6, (z, i) => W.spot('rank' + i, -3.5, z, E));
    W.group('uniform', () => W.prop('clothes', 1.8, 9.2, 0.3, { s: 1.3 }));

    // dining room
    const din = W.room('dining', -24, -6, -8.6, 10, M({ label: 'Dining room', wall: ['damask', '#6a3a36'], doors: { e: [[3, 2.6, 3.2]], w: [[-2, 2]] }, win: { s: [[-20, 1.8, 2.6], [-13, 1.8, 2.6]] } }));
    din.rug(-16.3, 2, 8, 5);
    din.in(() => {
      W.prop('longtable', -16.3, 2, 0); W.group('feast', () => on(W, 'feast', -16.3, 0.02, 2));
      W.group('candles', () => { on(W, 'candelabra', -17.3, 0.79, 2); on(W, 'candelabra', -15.3, 0.79, 2); }, true);
      for (const x of [-17.5, -16.3, -15.1]) { W.prop('chair', x, 0.9, S, { solid: false }); W.prop('chair', x, 3.1, N, { solid: false }); }
      W.prop('armchair', -19, 2, E, { solid: false });
      for (const [x, z] of [[-23.3, -5.3], [-9.3, -5.3], [-23.3, 9.3], [-9.3, 9.3]]) W.prop('tallplant', x, z, x);
      W.prop('roundtable', -21.2, 7.3, 0, { s: 0.8 }); on(W, 'wine', -21.2, 0.61, 7.3); on(W, 'bottle', -21, 0.61, 7.4);
    });
    W.spot('head', -19, 2, E); W.spot('serve', -19.2, 3.4, N); W.spot('dining', -13, 5, Wd);
    hearth(W, din, 'n', -16.3, 'art3'); din.sconce('n', -18.5); din.sconce('n', -14.1);
    din.put('sideboard', 'n', -21.5); din.put('sideboard', 'n', -11); din.put('bookcase', 'w', 3); din.put('bookcase', 'w', 5); din.face(11, 'n', -21.5, 2.3); din.face(12, 'n', -11, 2.3);
    din.put('clock', 's', -16.5); din.face(13, 'w', 8, 2.3); din.face(14, 'e', 7.5, 2.3); din.face(15, 'e', -2, 2.3); din.put('sideboard', 'w', 8); din.put('kconsole', 'e', -2); on(W, 'vase', -8.95, 0.95, -2, Wd); din.put('kconsole', 'e', 7.5); on(W, 'kclock', -8.95, 0.95, 7.5, Wd); din.sconce('w', 0.8); din.sconce('e', -4);

    // kitchen
    const kit = W.room('kitchen', -36, -6, -24.6, 8, { ...STY.service, label: 'Kitchen', h: 4.2, doors: { e: [[-2, 2]], s: [[-30, 2.4, 3]] } });
    along(3, -33.5, -27.5, (x, i) => (i === 1 ? kit.station('range', 'kitchen', 'n', x) : kit.put('kitchen', 'n', x)));
    kit.put('larder', 'w', -1); kit.put('larder', 'w', 1.2); kit.put('shelf', 'w', 4); kit.put('shelf', 'w', 5.4);
    kit.in(() => { W.prop('island', -30.5, 3.1, 0, { sx: 1.4 }); on(W, 'bowl', -30.6, 0.93, 3); on(W, 'bottle', -28.6, 0.93, 3); W.prop('sacks', -34.8, 7); W.prop('bucket', -33.2, 7.4); });
    kit.put('fridge', 'e', 4.5); kit.put('larder', 's', -26.8);
    W.spot('counter', -30.5, 4.6, N); W.spot('chef', -30.5, 1.4, S); W.spot('kitchen', -26.5, 5.5, Wd);
    W.emit('steam', -33.5, 1.2, -5.4, 0.6, { vx: 0 });

    // drawing room
    const drw = W.room('drawing', 8.6, -8, 26, 10, M({ label: 'Drawing room', wall: ['damask', '#4e5e50'], doors: { w: [[3, 2.6, 3.2]] }, win: { s: [[13, 1.8, 2.6], [21.5, 1.8, 2.6]] }, drape: '#4a3a2a' }));
    drw.rug(18, 1, 9, 8);
    hearth(W, drw, 'e', 1, 'art5'); drw.sconce('e', -1.3); drw.sconce('e', 3.3);
    for (const z of [-5.5, -3.6, 5.6, 7.5]) drw.put('bookcase', 'e', z);
    drw.in(() => {
      W.prop('chesterfield', 20, -4.5, S, { s: 1.1 }); W.prop('chesterfield', 20, 6.5, N, { s: 1.1 }); W.prop('lowtable', 22.6, 1, E); W.prop('floorlamp', 18.2, -5); W.prop('floorlamp', 18.2, 7); for (const [x, z] of [[9.3, -7.3], [25.3, -7.3], [17.2, 9.4], [9.3, 9.4]]) W.prop('tallplant', x, z, z); W.prop('wingchair', 23.2, -2.3, -0.9, { tint: '#d8c8a0' }); W.prop('wingchair', 23.2, 4.3, -2.2, { tint: '#d8c8a0' });
      W.prop('piano', 11.5, 7.5, 2.4); sideLamp(W, 22, -4.8); sideLamp(W, 22, 6.8); W.prop('globe', 24, 9);
      const y = W.prop('sidetable', 16, -7.6); on(W, 'gramophone', 16, y, -7.6);
    });
    drw.pic('art7', 'n', 20, 2.5, 1.5); drw.put('bookcase', 'n', 11); drw.put('bookcase', 'n', 13); drw.put('bookcase', 'n', 24); drw.face(21, 'w', -3, 2.3); drw.face(22, 'w', -5.5, 2.3);
    W.spot('reveal', 20.5, 1, Wd); W.spot('drawing', 14, 1, E);
    for (let i = 0; i < 10; i++) { const a = -1.1 + i * 0.245, r = i % 2 ? 7.5 : 6; W.spot('aud' + i, 20.5 - Math.cos(a) * r, 1 + Math.sin(a) * r, Math.atan2(Math.cos(a), -Math.sin(a))); }

    // garage, south of the kitchen
    const gar = W.room('garage', -40, 8.6, -20, 22, { ...STY.service, label: 'Garage', h: 5, floor: ['cfloor', '#6e6c68'], wall: ['brick', '#8a6e5e'], dado: null, doors: { n: [[-30, 2.4, 3]] }, win: { e: [[14, 2.4, 1.2, 3], [19, 2.4, 1.2, 3]] }, beams: 4 });
    [-36, -30, -24].forEach((x, i) => { W.spot('car' + i, x, 16, N); W.spot('polish' + i, x + 2, 16, Wd); shutter(W, x, 22, N, 4, 3); });
    gar.put('workbench', 'w', 12); gar.put('shelf', 'n', -36); gar.put('locker', 'n', -25); gar.in(() => { W.prop('tyre', -39, 21); W.prop('jerry', -21, 10, 1); W.prop('drum', -21, 21); });
    W.spot('garage', -30, 11, S); W.spot('gdoor', -30, 20.5, S);

    // ---------------- stairs and upper floor
    const land_ = W.room('landing', -26, -21, 20, -16.6, M({ label: 'Landing', y: U, h: 4, wall: ['paper', '#7a6a58'], doors: { s: [[0, 5, 4]], n: [[-22, 2], [-12, 2], [0, 2.4, 3], [13, 2]] }, gapL: 7, drop: 0, ls: 0.8 }));
    stairwell(W, -2.5, -16.6, 2.5, -8, U, 0, { runner: ['rug', [150, 146, 142]], wall: ['damask', '#6e5a44'], dado: ['panelw', '#5a3824'] });
    W.spot('stairs', 0.8, -11.5, S); W.spot('stairhead', 0, -18, S); W.spot('landing', 4, -18.8, Wd);
    land_.rug(-3, -18.8, 42, 1.8);
    [-25, -18, -16, -8, -5, 5, 8, 17].forEach((x, i) => land_.face(30 + i, 'n', x, 2.1, 1.0));
    [-20, -12, 10, 16].forEach((x, i) => { land_.put('kconsole', 's', x); on(W, i % 2 ? 'vase' : 'bust', x, U + 0.95, -16.95, N); land_.pic('art' + [0, 3, 5, 7][i], 's', x, U * 0 + 2.3, 1.2); land_.sconce('s', x + 2); });
    land_.put('clock', 'e', -18.8);
    W.spot('portraits', -17, -19.5, N);

    const val = W.room('valet', -26, -28, -18.6, -21.6, { ...STY.service, label: 'Valet alcove', y: U, doors: { s: [[-22, 2]], e: [[-25, 2]] }, floor: ['boards', '#6a5040'], dado: null });
    val.put('charger', 'n', -24, { solid: false }); W.spot('charger', -24, -26.9, S);
    val.station('console', 'console', 'n', -20.5); val.put('locker', 'w', -24); val.sign('CHARLES|Valet', 'w', -22.6, 1.8, 0.8, 0.3, 'brass');
    val.in(() => { const y = W.prop('desk', -24.5, -22.2, N); on(W, 'tablet', -24.5, y, -22.2, N); on(W, 'lamp', -25.1, y, -22.1, 0, { s: 0.7 }); W.prop('coatrack', -19.2, -27.4); on(W, 'suitcase', -19.3, U, -22.3, 0.3); });
    val.put('shelf', 'w', -26.6); val.put('cabinet', 's', -20); val.sign('Duties|07:00 Tea · 07:30 Dressing · 08:00 Breakfast', 'n', -22.2, 1.9, 1.0, 0.7, 'paper'); W.spot('tablet', -24.5, -23.3, S);

    const drs = W.room('dressing', -18, -32, -6.6, -21.6, M({ label: 'Dressing room', y: U, h: 4, wall: ['paper', '#5a6070'], doors: { s: [[-12, 2]], w: [[-25, 2]], e: [[-25, 2]] }, win: { n: [[-12.3, 1.8, 2.2]] } }));
    drs.station('wardrobe', 'wardrobe', 'n', -16); drs.put('wardrobe', 'n', -8.6); drs.put('wardrobe', 'w', -29); drs.put('wardrobe', 'e', -29);
    drs.station('washstand', 'washstand', 's', -15.5); drs.face(22, 's', -10, 2.3, 1.1); drs.put('sideboard', 's', -10); drs.face(23, 'e', -22.8, 2.2, 0.8); drs.sconce('n', -14); drs.sconce('n', -10.6); drs.rug(-12.3, -27, 5, 4);
    drs.in(() => { W.prop('ottoman', -12.3, -27.5, 0, { s: 1.3 }); W.lathe(-8.5, U, -23, [[0.25, 0], [0.32, 0.6], [0.3, 0.6], [0.24, 0.05]], ['thatch', '#a08050']); W.prop('wingchair', -16.6, -26.8, 1.4); W.prop('floorlamp', -17.4, -27.6); W.prop('tallplant', -7.3, -31.3); on(W, 'suitcase', -14.3, U, -31.5, 0.1); W.post(-8.5, -23, 0.32, U + 0.6).cam = false; });
    W.group('travel', () => on(W, 'clothes', -12.3, U + 0.8, -27.5, 0.2, { s: 1.3 }), true);
    W.spot('laid', -12.3, -26.2, N); W.spot('basket', -9.4, -23.3, E); W.spot('dressing', -12.3, -24.5, N);

    const bed = W.room('bedroom', -6, -34, 6, -21.6, M({ label: 'Master bedroom', y: U, wall: ['damask', '#5e4a5a'], doors: { s: [[0, 2.4, 3]], w: [[-25, 2]] }, win: { e: [[-30, 1.8, 2.6], [-25, 1.8, 2.6]] } }));
    bed.rug(0, -29, 6, 5);
    bed.in(() => { W.prop('bed', 0, -32.4, S); sideLamp(W, -1.9, -33.6); sideLamp(W, 1.9, -33.6); W.prop('wingchair', 4, -27.5, -2.2); W.prop('floorlamp', 5.3, -27.5); W.prop('tallplant', -5.3, -33.3); W.prop('tallplant', 5.3, -33.3); });
    W.group('shroud', () => shroud(W, 0.1, U + 0.83, -32.35));
    W.spot('bed', 0.4, -32.2, S, U + 0.75); W.spot('bededge', -0.8, -32.1, Wd, U + 0.3); W.spot('bedside', -1.9, -31.6, E); W.spot('bedfoot', 0, -29.8, N); W.spot('bedroom', 0, -26, N);
    hearth(W, bed, 'w', -29.5, 'art1'); bed.put('sideboard', 's', 3.8); bed.sconce('n', -3.4); bed.sconce('n', 3.4); bed.face(42, 'n', -4.4, 2.3); bed.face(44, 'n', 4.4, 2.3); bed.face(40, 's', 3.8, 2.3); bed.put('wardrobe', 's', -3.8);

    const lady = W.room('lady', 6.6, -32, 20, -21.6, M({ label: 'Her ladyship\'s rooms', y: U, wall: ['damask', '#7a6a70'], doors: { s: [[13, 2]] }, win: { n: [[10, 1.8, 2.6], [16.5, 1.8, 2.6]] }, drape: '#6a5a6a' }));
    lady.in(() => { W.prop('bed', 13.3, -30.5, S); W.box(12.1, U + 0.3, -31.8, 14.5, U + 1.0, -29.2, ['cloth', '#c8c4bc']); W.prop('sofa', 17.5, -24, Wd, { tint: '#e0e0e0' }); sideLamp(W, 15.2, -31.5); });
    lady.in(() => { W.prop('lowtable', 16, -24, E); W.prop('wingchair', 9.5, -24, 1.8, { tint: '#e8c0c8' }); W.prop('floorlamp', 8.6, -23); W.prop('tallplant', 19.3, -22.3); W.prop('chair', 7.9, -26.5, Wd, { solid: false }); });
    lady.station('phone', 'desk', 'w', -26.5, { d: 1.3 }); on(W, 'telephone', 7.1, U + 0.79, -26.5, E);
    lady.rug(13.3, -26, 5, 4); lady.face(41, 'e', -27, 2.2, 1.3); lady.face(43, 's', 17, 2.2, 1.1); lady.put('sideboard', 's', 17); lady.put('wardrobe', 'e', -30);

    W.path('up', [[0, 6], [0, -6], [0, -18.5], [0, -26]]); W.path('up2', [[0, -19], [0, -6.5]]);

    // ---------------- grounds
    const X = 1000, drive = [[X, 8], [X + 2, 25], [X - 6, 45], [X, 62], [X, 80]];
    const H = land({ flats: [[X - 45, -40, X + 45, 70]], paths: [[drive, 6]], amp: 16 });
    W.terrain(X - 160, -160, X + 160, 160, H, { s: ['meadow', '#5e7a40'], mix: (x, z) => (1 - sstep(3, 5, pathDist(drive, x, z))) * 0.8 + sstep(0.6, 0.8, fbm(x * 0.05, z * 0.05)) * 0.4 });
    W.area(X - 44, -38, X + 44, 76);
    manorHouse(W, X, -14, 36, 16, { door: 'porch', y: 0 });
    W.portal('frontdoor', 'porch', 'Go outside', 'Enter the manor', { gate: 'locked' });
    W.group('locked', () => {});
    W.slab(X - 16, -6, X + 16, 10, 0.03, ['gravel', '#9a9284'], { walk: false });
    W.road(drive, 6, ['gravel', '#9a9284']);
    W.prop('fountain', X, 16, 0, { round: true });
    for (const s of [-1, 1]) {
      W.hedge(X + s * 17, -4, X + s * 17, 10); W.hedge(X + s * 8, 12, X + s * 17, 12);
      // parterre
      const cx = X + s * 28, cz = 28;
      W.hedge(cx - 9, cz - 9, cx - 2, cz - 9, 0.8, 0.6); W.hedge(cx + 2, cz - 9, cx + 9, cz - 9, 0.8, 0.6); W.hedge(cx - 9, cz + 9, cx + 9, cz + 9, 0.8, 0.6);
      W.hedge(cx - 9, cz - 9, cx - 9, cz + 9, 0.8, 0.6); W.hedge(cx + 9, cz - 9, cx + 9, cz + 9, 0.8, 0.6);
      for (const [a, b] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) { W.cyl(cx + a, cz + b, 0.9, 1, ['foliage', '#3e5a30'], { r1: 0.1, seg: 10 }); W.cyl(cx + a, cz + b, 0.08, 0.6, ['bark', '#4a3a2a'], { solid: false }); }
      W.prop('statue', cx, cz, s > 0 ? Wd : E, { s: 1.3 });
      along(5, 24, 60, z => W.tree(X + s * 12 + (z > 35 && z < 55 ? -4 : 0), z, 8, { wide: 0.28 }));
      W.prop('kbench', X + s * 20, 4, -s * Q);
    }
    estateGate(W, X, 66, 46);
    W.spot('drive', X, 6, S); W.spot('van', X - 8, 3, E); W.spot('medvan', X + 8, 3, Wd); W.spot('gate', X, 70, S); W.spot('garden', X + 28, 24, S); W.spot('garden2', X - 28, 24, S);
    forest(W, 40, X - 90, -90, X + 90, 90, (x, z) => rectDist(x, z, X - 42, -36, X + 42, 64) > 2 && pathDist(drive, x, z) > 8);
    forest(W, 140, X - 160, -160, X + 160, 160, (x, z) => Math.max(Math.abs(x - X), Math.abs(z)) > 85, { far: true, min: 10, max: 16 });
    W.grass(2500, X - 50, -40, X + 50, 80, ['grass0', 'grass1', 'grass2'], (x, z) => pathDist(drive, x, z) > 4 && rectDist(x, z, X - 27, -23, X + 27, 10) > 0.5, 0.7);
    W.extra('crab', X + 28, 32, { wander: 5, not: ['c4'] });
    W.extra('maid', -15, -18.8, { wander: 6, not: ['c4'], hold: 'duster' });
    W.extra('footman', 4, 2, { wander: 4, not: ['c4'] });
    W.extra('chef', -33.5, -3.5, { yaw: N, not: ['c4'], st: { act: 0.6 } });
    W.extra('drone', -33, 6, { wander: 3, not: ['c4'] });
    W.extra('mechanic', -38.4, 12, { yaw: Wd, pose: 'work', not: ['c4'] });
    W.extra('car', -30, 16, { yaw: N, only: ['c3', 'c4'] }); W.extra('car2', -36, 16, { yaw: N }); W.extra('car3', -24, 16, { yaw: N });
    W.job(X + 20, 6, 'Trim the topiary', { pose: 'dust' }); W.job(-7, -3.5, 'Polish the silver'); W.job(16, -6.6, 'Wind the gramophone'); W.job(-30.5, 4.8, 'Scrub the pans'); W.job(10, -19.8, 'Straighten a portrait', { pose: 'reach' }); W.job(X - 28, 30, 'Rake the gravel');
  },
};
