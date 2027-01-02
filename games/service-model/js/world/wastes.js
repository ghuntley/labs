// The scrap wastes beyond the mountain: Jul's hollow, the bunker manor, the clan's camp.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, land, along, rows, on, sideLamp, scrapfield, campfire, junk, workstation, litter, trodden, hearth } from './parts.js';
import { pathDist, sstep, fbm, Nat } from './build.js';

export default {
  name: 'The Wasteland', look: 'ash', music: 'waste', amb: 'wind',
  build(W) {
    const p1 = [[0, 200], [0, 170], [-25, 140], [-20, 110]], p2 = [[-20, 110], [15, 85], [30, 50], [10, 20]], p3 = [[10, 20], [-20, -15], [-50, -40], [-60, -80]], p4 = [[-60, -80], [-20, -110], [30, -120], [60, -150]], p5 = [[60, -150], [40, -200], [0, -240]];
    const paths = [p1, p2, p3, p4, p5], clears = [[0, 195, 12], [-20, 110, 11], [10, 20, 9], [-60, -80, 14], [60, -150, 22], [0, -240, 10]];
    const H = land({ paths: paths.map(p => [p, 8]), flats: clears.map(([x, z, r]) => [x - r, z - r, x + r, z + r]), amp: 10, fall: 30, edge: (x, z) => sstep(205, 260, z) * 80 });
    W.terrain(-180, -320, 180, 300, H, { step: 3, s: ['ash', '#6e645a'], ...trodden(paths, 4, '#6e645a', '#5a4c40', (x, z) => sstep(0.35, 0.65, fbm(x * 0.05, z * 0.05))) });
    W.area(-110, -260, 110, 205);
    const free = scrapfield(W, paths, clears, [-120, -270, 120, 210], { n: 260 });
    litter(W, 420, -110, -260, 110, 200, (x, z) => { const d = free(x, z); return d < 4 && d > -6; }, { stone: '#6a625a' });

    // door 17
    W.box(-8, -1, 204, 8, 8, 212, ['concrete', '#6e6a64'], { solid: true }); W.door(null, 0, 204, N, { w: 3, h: 3.4, s: ['plate', '#6a6458'], frame: ['iron', '#333'] });
    W.sign('17', 3, 2.5, 203.95, 1, 1, N, 'stencil'); W.spot('start', 0, 198, N);
    W.spot('w1', -12, 155, N);

    // Jul's hollow
    W.ruin(-30, 100, -22, 108, 4, { y: 0, s: ['mossbrick', '#7a7068'], ivy: false });
    W.prop('drum', -16, 104, 0, { tint: '#a08070' }); W.cyl(-16, 104, 0.4, 0.04, ['chrome', '#999'], { y: 0.9, solid: false }); on(W, 'tin', -16, 0.94, 104, 0, { s: 1.6, tint: '#c09070' }); on(W, 'teatray', -18, 0.76, 110, 0.5, { tint: '#a89888' });
    W.prop('wingchair', -14, 108, -2, { tint: '#a09080' }); W.prop('roundtable', -18, 110); W.prop('bedroll', -22, 115, 1);
    W.spot('jul', -17, 106.5, S); W.spot('urn', -16, 105.4, N); W.spot('hollow', -19, 113, N);
    W.extra('rat', -24, 112, { wander: 5 }); W.extra('rat', -13, 112, { wander: 5 });

    W.spot('w2', 15, 85, N); W.spot('camp', 10, 22, N); W.spot('sleep', 12, 19, E); W.prop('bedroll', 12, 19, E); campfire(W, 8, 19, 0.7);
    W.spot('w3', -20, -15, -2.4); W.spot('w4', -50, -40, -2.6);
    W.extra('dog', -24, -18, { wander: 8, mps: 1.5 }); for (let i = 0; i < 4; i++) W.extra('bird', -40 + i * 20, -30 + i * 40, { wander: 20, lift: 14 + i * 2 });

    // bunker entrance
    W.box(-70, -1, -98, -50, 6, -88, ['concrete', '#7a7874'], { solid: true }); W.box(-72, 6, -100, -48, 7, -86, ['concrete', '#6a6864']);
    W.prop('bunkerdoor', -60, -87.8, 0, { solid: false }); W.spot('bdoor', -60, -86.3, N); W.spot('bfront', -60, -76, N);
    W.sign('Private residence', -54, 3, -87.95, 3, 0.8, 0, 'brass'); W.prop('mast', -66, -93, 0, { y: 7, solid: false });
    W.group('beacon1', () => W.emit('beam', -60, 7, -92, 2, { far: 600 }));

    // the clan
    const cx = 60, cz = -150;
    W.spot('w5', 10, -116, 1.8); W.spot('approach', 44, -134, 2.36);
    W.prop('effigy', 52, -140, -0.8, { round: true, shrink: 0.6 }); W.spot('effigy', 50, -136, 2.4);
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, b = a + PI / 10; if (i === 7 || i === 13) continue; const P = t => [cx + Math.cos(t) * 17, cz + Math.sin(t) * 17]; W.wall(...P(a), ...P(b), 2.6, ['corrust', i % 2 ? '#7a6a5a' : '#6a6a60'], 0.3, { broken: true, y: 0 }); W.beam([P(a)[0], 1.5, P(a)[1]], [cx + Math.cos(a) * 19, 3, cz + Math.sin(a) * 19], 0.1, ['rust', '#555']); }
    W.prop('cauldron', cx, cz, 0, { round: true }); W.fire(cx, cz, 0.8); W.spot('stew', cx - 2, cz + 1, 2);
    W.prop('shack', cx + 8, cz - 8, -0.8); W.prop('shack', cx + 10, cz + 5, -1.9); W.prop('tent', cx - 6, cz - 10, 0.5, { dye: '#7a6a50' }); W.prop('tent', cx - 10, cz - 3, 1.3, { dye: '#5a6a6a' });
    W.prop('workbench', cx + 2, cz + 11, N); W.prop('spool', cx + 5, cz + 11); W.prop('sacks', cx - 1, cz + 12); W.spot('bench', cx + 2, cz + 9.5, S);
    for (let i = 0; i < 5; i++) W.prop('bedroll', cx + 4 + (i % 3) * 1.2, cz - 1 + (i > 2 ? 2.5 : 0), 0.2);
    for (let i = 0; i < 3; i++) {
      const x = cx - 8.25 + i * 2.5; W.box(x - 0.75, 0, cz + 6, x + 0.75, 0.25, cz + 10, ['dirt', '#4a3e30']);
      for (const s of [-1, 1]) { W.box(x + s * 0.75 - 0.04, 0, cz + 6, x + s * 0.75 + 0.04, 0.32, cz + 10, ['planks', '#5a4a3a']); W.box(x - 0.79, 0, cz + 8 + s * 2 - 0.04, x + 0.79, 0.32, cz + 8 + s * 2 + 0.04, ['planks', '#5a4a3a']); }
      W.grass(26, x - 0.6, cz + 6.2, x + 0.6, cz + 9.8, ['fern', 'grass0'], null, 0.7, [170, 180, 130]);
    }
    // the clutter of a camp
    W.prop('log', cx + 2.6, cz + 2.2, 0.9); W.prop('log', cx + 1.5, cz - 4.5, -0.3); W.prop('drum', cx + 5.5, cz - 10.5); W.prop('barrel', cx + 4.7, cz - 11.2); W.prop('crates', cx + 12.5, cz - 1.5, -1.6);
    W.prop('trough', cx - 5.5, cz + 12, 0.2); W.prop('bucket', cx - 3.6, cz + 10.6); W.prop('generator', cx + 8.5, cz + 10, -2.3, { s: 0.7 }); W.prop('tyre', cx - 12, cz + 2); W.prop('wreck', cx - 1, cz - 13.5, 0.2);
    W.prop('tent', cx - 12.8, cz + 5.5, 1.9, { dye: '#6a5a48', s: 0.85 });
    for (const [x, z] of [[-6.5, -6], [6, 7.5], [-11, -8]]) { W.cyl(cx + x, cz + z, 0.05, 2.4, ['wood', '#4a3a2a']); on(W, 'lantern', cx + x, 2.4, cz + z, 0, { s: 1.4 }); W.light(cx + x, 2.6, cz + z, '#ffa850', 0.8, 8, { bake: false }); }
    W.spot('clan', cx - 4, cz + 3, 2.36); W.spot('hengis', cx - 2, cz - 2, -0.8); W.spot('huddle', cx + 5, cz - 5, -0.8);
    W.spot('flee', 40, -200, N); W.spot('end', 0, -240, N);
    W.group('beacon2', () => W.emit('beam', cx, 5, cz, 2, { far: 600 })); W.group('beacon3', () => W.emit('beam', 0, 5, -250, 2, { far: 600 }));
    for (const [x, z] of [[-100, 60], [90, 0], [-90, -200], [120, -60]]) { W.emit('smoke', x, 10, z, 6, { far: 400, rate: 1 }); W.glow(x, 8, z, 20, '#ff7020', 0.4); }

    // ---------------- the bunker manor
    const X = 1000;
    W.zone(X - 80, -80, X + 80, 80, { look: 'bunker', amb: 'house' });
    const B = o => ({ ...STY.bunker, ...o });
    const hall = W.room('bhall', X - 5, -20, X + 5, 16, B({ label: 'Bunker hall', h: 4, doors: { w: [[8, 2.4], [-8, 2.4]], e: [[8, 2.4], [-8, 2.4]], n: [[X, 3, 3]] } }));
    hall.rug(X, -2, 2.4, 32);
    W.prop('bunkerdoor', X, 15.8, N, { s: 0.9, solid: false }); W.spot('bin', X, 14.4, S);
    W.portal('bdoor', 'bin', 'Enter the bunker', 'Leave the bunker');
    for (const z of [2, -2, -14]) for (const s of [-1, 1]) W.block(X + s * 4.3, z, 1, 4, 1, ['concrete', '#8a8884']);
    hall.station('bhouse', 'console', 'e', 13); hall.pic('art0', 'w', 0, 2.2, 1.3); hall.pic('art2', 'e', 0, 2.2, 1.1); hall.face(4, 'w', -17, 2.2, 1.2); hall.face(6, 'e', -11.5, 2.2, 1.2); hall.face(1, 'e', -17, 2.2, 1.2); hall.face(7, 'w', 12, 2.2, 1.2); hall.face(2, 'e', -4.8, 2.2, 1.1); hall.face(3, 'w', -4.8, 2.2, 1.1);
    W.spot('bhall', X, 6, N);
    for (let i = 0; i < 10; i++) W.extra(i % 2 ? 'maid' : 'bstaff', X + (i % 2 ? 2.6 : -2.6), [5.5, 3, 0.5, -2, -4.5][i >> 1], { yaw: i % 2 ? Wd : E, pose: 'attend', only: ['c23'] });
    // linen closet
    W.group('shut', () => W.prop('closetshut', X - 4.55, -11.5, E, { solid: false }), true);
    W.group('ajar', () => W.prop('closet', X - 4.55, -11.5, E, { solid: false }));
    W.solid(X - 5, -12.4, X - 4.15, -10.6, 2.5).cam = false;
    W.spot('finlay', X - 4.5, -11.2, E); W.spot('closet', X - 2.2, -10.4, Wd - 0.33);
    W.light(X - 3.2, 2.6, -11.2, '#ffe8c8', 0.9, 5, { dyn: false });

    const liv = W.room('living', X - 20, 2, X - 5.6, 14, B({ label: 'Living room', doors: { e: [[8, 2.4]] } }));
    liv.rug(X - 13, 8, 6, 5); liv.in(() => { W.prop('chesterfield', X - 13, 11, N, { s: 1.1 }); W.prop('wingchair', X - 16.5, 8, E); W.prop('lowtable', X - 13, 9); W.prop('floorlamp', X - 17.5, 9.6); W.prop('tallplant', X - 19.3, 13.3); W.prop('tallplant', X - 19.3, 2.7); W.prop('piano', X - 9, 4.5, 0.5); sideLamp(W, X - 11, 11); });
    hearth(W, liv, 'n', X - 14, 'art7'); liv.pic('art2', 'w', 8, 2.2, 1.6); liv.put('bookcase', 's', X - 17); liv.put('bookcase', 's', X - 15); liv.put('sideboard', 's', X - 10); liv.face(5, 's', X - 10, 2.4, 1.1); liv.face(0, 'n', X - 18, 2.2, 1.1); liv.put('clock', 'w', 11.5); W.spot('living', X - 10, 9, Wd);
    const bd = W.room('bbed', X - 18, -14, X - 5.6, -2, B({ label: 'Master bedroom', doors: { e: [[-8, 2.4]] } }));
    bd.put('bed', 'w', -8); bd.station('bward', 'wardrobe', 'n', X - 10); bd.put('wardrobe', 'n', X - 12.5); bd.put('washstand', 's', X - 10); bd.rug(X - 12, -8, 5, 5); bd.in(() => { sideLamp(W, X - 17.5, -10); sideLamp(W, X - 17.5, -6); W.prop('wingchair', X - 14, -3.6, 2.6); W.prop('floorlamp', X - 15.4, -2.8); W.prop('tallplant', X - 17.3, -13.3); }); bd.face(3, 's', X - 14, 2.4, 1); bd.put('sideboard', 'e', -11.5);
    const st = W.room('bstudy', X + 5.6, -14, X + 16, -2, B({ label: 'Study', doors: { w: [[-8, 2.4]] } }));
    st.rug(X + 11, -8, 6, 6);
    st.in(() => {
      W.prop('bigdesk', X + 12, -8, Wd, { sx: 0.8, sz: 0.85 }); on(W, 'laptop', X + 12.1, 0.79, -8.5, E); on(W, 'paperstack', X + 11.9, 0.8, -7.6, 0.3, { s: 0.6 }); on(W, 'clipboard', X + 11.85, 0.805, -8.05, Wd + 0.2); on(W, 'lamp', X + 12.2, 0.8, -7.3, 0, { s: 0.8 });
      W.light(X + 12, 1.6, -7.5, '#ffc080', 0.7, 5, { dyn: false });
      W.prop('execchair', X + 13.1, -8, Wd); W.prop('globe', X + 14.8, -12.5); W.prop('wingchair', X + 8, -4, 2.4); W.prop('floorlamp', X + 6.6, -3);
    });
    for (const x of [9, 11, 13]) st.put('bookcase', 'n', X + x); st.put('bookcase', 'e', -5); st.put('bookcase', 'e', -11); st.face(4, 'e', -8, 2.3, 1.3);
    for (const x of [12, 12.6, 13.2]) st.put('cabinet', 's', X + x); st.put('sideboard', 's', X + 10.2); st.pic('art1', 's', X + 10.2, 2.5, 1.1);
    W.spot('papers', X + 10.6, -7.8, E); W.spot('bstudy', X + 8.5, -8, E);
    const sq = W.room('squash', X + 5.6, 3, X + 17, 13, B({ label: 'Squash court', h: 5, wall: ['plaster', '#d8d8d4'], dado: null, trim: null, doors: { w: [[8, 2.4]] } }));
    W.box(X + 16.95, 0.5, 3, X + 17, 0.56, 13, ['paint', '#b02020']); W.box(X + 16.95, 4, 3, X + 17, 4.06, 13, ['paint', '#b02020']); W.box(X + 11, 0, 3, X + 11.06, 0.01, 13, ['paint', '#b02020']);
    sq.sign('Squash', 'n', X + 11, 3, 2, 0.6, 'white');
    const pool = W.room('pool', X - 14, -40, X + 14, -20.6, B({ label: 'Pool and golf', h: 5, floor: ['tiles', '#a8b0b0'], wall: ['tiles', '#9aa8a8'], dado: null, trim: null, doors: { s: [[X, 3, 3]] }, gapL: 7 }));
    W.water(X - 12, -37, X - 2, -25, 0.05, '#2a7a90'); W.solid(X - 12, -37, X - 2, -25, 0.1).cam = false;
    for (const [a, b, c, d] of [[-12.3, -37.3, -1.7, -37], [-12.3, -25, -1.7, -24.7], [-12.3, -37, -12, -25], [-2, -37, -1.7, -25]]) W.box(X + a, 0, b, X + c, 0.15, d, ['trim', '#ddd']);
    W.box(X + 3, 0, -38, X + 12, 0.08, -24, ['grass', '#4a8a40']); W.cyl(X + 8, -34, 0.03, 2, ['paint', '#eee'], { solid: false }); W.box(X + 8, 1.6, -34, X + 8.6, 2, -33.98, ['cloth', '#c02020']);
    W.cyl(X + 6, -29, 1.2, 0.1, ['sand', '#c8b890'], { solid: false }); W.spot('golf', X + 5, -26, N); W.spot('pool', X, -30, Wd);
    pool.sign('Hole 1 · Par 2', 'n', X + 8, 3, 3, 0.8, 'green');

    W.job(-5, 190, 'Salvage a useful part'); W.job(-24, 106, 'Tidy Jul\'s hollow'); W.job(X - 12, 6, 'Dust the mantel', { pose: 'dust' }); W.job(X + 10, -27, 'Rake the bunker sand'); W.job(cx - 6, cz + 5, 'Weed the vegetable plot');
  },
};
