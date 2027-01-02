// The Conservation Farm Project, underground.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, along, rows, on, sideLamp, workstation, stairwell, studyDesk } from './parts.js';

const FOLK = ['worker', 'worker2', 'worker3', 'worker4', 'worker5', 'worker6'];
const folk = (W, i, x, z, o = {}) => W.extra(FOLK[i % 6], x, z, { solid: false, ...o });

export default {
  name: 'The Conservation Farm', look: 'clinic', music: 'farm', amb: 'hum',
  build(W) {
    const C = o => ({ ...STY.clinic, ...o });
    // arrival
    const arr = W.room('arrival', -6, 20.6, 6, 32, C({ label: 'Receiving bay', wall: ['concrete', '#80807c'], floor: ['cfloor', '#70706c'], dado: null, h: 5, doors: { n: [[0, 3, 3.2]] }, lamp: 'indlamp' }));
    arr.put('crates', 'w', 28); arr.put('crates', 'e', 24); W.prop('pallet', 3, 29); W.prop('cardboard', 3, 29, 0.3, { y: 0.14 });
    W.door('surface', 0, 32, N, { w: 4, h: 3.6, s: ['plate', '#5a5e58'], frame: ['iron', '#333'], sign: 'Surface access' });
    W.spot('start', 0, 28, N);

    // induction
    const ind = W.room('induction', -7, 6.6, 7, 20, C({ label: 'Induction Experience', h: 5, doors: { s: [[0, 3, 3.2]], n: [[0, 3, 3.2]] }, wall: ['plaster', '#b8b4a0'], dado: ['paint', '#5a7a4a'], lamp: 'panelL' }));
    W.gate('g1', -1.6, 19.9, 1.6, 20.7, 3.2, ['plate', '#7a8080'], false); W.gate('g2', -1.6, 5.9, 1.6, 6.7, 3.2, ['plate', '#7a8080'], false);
    W.sign('Welcome to making humans history|The Conservation Farm Project', -6.88, 2.8, 13.3, 8, 3.4, E, 'screen', { em: 1.0 });
    ind.station('menu', 'kiosk', 'w', 17.5);
    ['Sharewatch Scheme|Academic access', 'Ethics Council|Humanitarian observers welcome', 'Manorial observers|Thank you for your generosity'].forEach((t, i) => ind.sign(t, 'e', 9.5 + i * 3.8, 2.4, 2.4, 3, ['poster', 'poster2', 'poster3'][i]));
    ind.sign('1 Deliveries  2 Research  3 Ethics  4 Manorial  5 Repeat', 'n', 0, 4.1, 8, 0.8, 'amber');
    W.spot('induction', 0, 13.3, Wd);
    ind.in(() => {
      for (const z of [10.5, 13.3, 16.1]) { W.prop('bench3', 2.5, z, Wd, { dye: '#6a8a5a' }); W.prop('bench3', 4.3, z, Wd, { dye: '#6a8a5a' }); }
      for (const [x, z] of [[-6.3, 7.3], [6.3, 7.3], [6.3, 19.3], [-3, 7.3], [3, 7.3], [-6.3, 19.3]]) W.prop('tallplant', x, z, x);
      W.prop('podium', -4.6, 10.2, 1.2, { tint: '#a0c090' });
      W.prop('cooler', 6.5, 11.4, Wd);
    });
    ind.rug(-1.5, 13.3, 5, 8, ['carpet', '#4e5a48']); W.box(-7, 0.95, 9.1, -6.9, 4.65, 17.5, ['gloss', '#151515']); W.box(-7, 0, 9.1, -6.5, 0.9, 17.5, ['wood', '#6a5040'], { solid: true, bevel: 0.02 });
    ind.sign('The Induction Experience|Please take a seat', 'n', -4.4, 2.3, 3, 1.6, 'farm'); ind.sign('Preserving an older way of life', 'n', 4.4, 2.3, 3, 1.6, 'poster3');
    ind.sign('Visitors remain with their orderly', 's', -4.4, 2.3, 3, 1, 'white'); ind.sign('Donations gratefully received', 's', 4.4, 2.3, 3, 1, 'white');

    // lounge and creche
    const lng = W.room('lounge', -10, -8, 10, 6, C({ label: 'Donor lounge', h: 4.5, floor: ['carpet', '#5e4a40'], wall: ['paper', '#8a8070'], dado: ['panels', '#5a4030'], doors: { s: [[0, 3, 3.2]], n: [[0, 3, 3.2]], w: [[-1, 4, 3.2]] }, lamp: 'chandelier', ls: 0.8, dress: 'manor', ceil: ['plaster', '#a8a090'], cornice: ['trim', '#a89c88'], trim: ['wood', '#4a3424'] }));
    lng.in(() => { rows(2, 2, 4, -4, 3.5, 6, (x, z, i, j) => { W.prop('roundtable', x, z); W.prop('kchair', x, z - 1.2, S); W.prop('kchair', x + 1.2, z, Wd); on(W, i + j ? 'teacup' : 'vase', x, 0.76, z); }); W.prop('ksofa', -5, 4.8, N); W.prop('lowtable', -6, 2.6); W.prop('floorlamp', -9.4, -7.4); W.prop('floorlamp', -3.4, 5.4); });
    lng.put('vending', 'e', -6, { glow: 0.2 }); lng.put('vending', 'e', -4.8, { glow: 0 }); lng.put('coffee', 'e', 4.5);
    lng.sign('Welcome, generous donor|Leave all children at the crèche', 'n', -5.5, 2.8, 5, 1.4, 'screen');
    lng.in(() => { W.prop('ksofa', -6.5, -6.9, S); W.prop('karmchair', -8.8, -5.6, E); for (const [x, z] of [[-9.3, 5.3], [-2.4, 5.3], [9.3, 2.6], [2.4, -7.3]]) W.prop('tallplant', x, z, z); });
    lng.rug(-6, 2.5, 5, 4); lng.pic('art3', 's', 5, 2.4, 1.5); lng.pic('art5', 's', -5, 2.4, 1.5); lng.pic('art7', 'e', 0.5, 2.4, 1.6); lng.pic('art2', 'n', 5.5, 2.4, 1.5);
    W.spot('lounge', -2, 0, Wd); W.spot('exitl', 0, -6.5, S);
    const cr = W.room('creche', -20, -6, -10.6, 4, C({ label: 'Crèche', floor: ['lino', '#8a9aa8'], wall: ['plaster', '#c8b8a0'], dado: ['paint', '#c87a6a'], doors: { e: [[-1, 4, 3.2]] }, lk: 0.6 }));
    cr.sign('Hoppity Jack\'s Crèche|Fun and games!', 'w', -1, 2.7, 5, 1.4, 'farm'); cr.sign('Fuzzy friends forever', 'n', -15, 2.4, 3, 1.2, 'farm');
    cr.in(() => { W.prop('kidtable', -15, -3.5); W.prop('toys', -17, 1.5, 1); W.prop('toys', -13, 2.5, 2); W.prop('toys', -18.5, -4.5); for (let i = 0; i < 6; i++) W.ball(-19 + (i % 2) * 0.6, 0.15, -2 + i * 0.7, 0.35, 0.2, 0.3, ['fur', ['#c8b8a8', '#a89888', '#d8d0c0'][i % 3]], 8); });
    W.spot('jack', -16, -0.5, E); W.spot('corner', -18.5, 2.8, 2.4);

    // observation gallery
    const obs = { view: null, pane: 4, daylight: false, mullion: ['iron', '#555'] };
    const gal = W.room('gallery', -3, -80, 3, -8.6, C({ label: 'Observation gallery', h: 4, ...obs, doors: { s: [[0, 3, 3.2]], n: [[0, 3, 3.2]] }, win: { w: [[-20, 12, 2.6, 0.6], [-62, 12, 2.6, 0.6]], e: [[-40, 14, 2.8, 0.5]] }, gapL: 8 }));
    for (const z of [-30, -50]) { gal.put('bench3', 'e', z + (z === -30 ? 14 : -4)); }
    gal.put('bench3', 'w', -32); gal.put('bench3', 'w', -48); gal.put('plant', 'e', -24); gal.put('plant', 'e', -70); gal.put('plant', 'w', -12); gal.put('plant', 'w', -72);
    gal.sign('Observe quietly|Do not tap on the glass', 'e', -20, 2.1, 2.6, 1.2, 'white'); gal.sign('A day in the life|Sleep · Commute · Work · Repeat', 'w', -31, 2.1, 3, 1.4, 'farm'); gal.sign('Authenticity is our product', 'w', -48, 2.1, 2.6, 1.2, 'poster'); gal.sign('Conscripted volunteers|13,783 and content', 'e', -52, 2.1, 2.6, 1.2, 'screen');
    // living quarters
    const lq = W.room('quarters', -20, -28, -3.6, -12, C({ label: null, h: 3.2, floor: ['boards', '#6a5a4a'], wall: ['peel', '#9a9484'], dado: null, open: 'e', lc: '#ffd8a0', lamp: 'strip', lk: 0.7 }));
    for (const z of [-24, -20, -16]) W.box(-20, 0, z - 0.08, -9, 2.4, z + 0.08, ['peel', '#8a8478']);
    W.box(-14, 0, -28, -13.85, 2.4, -25.5, ['peel', '#8a8478']);
    [-26, -22, -18, -14].forEach((z, i) => { W.prop('cot', -18.5, z, Q, { solid: false }); W.prop('roundtable', -11.5, z, 0, { s: 0.7, solid: false }); on(W, 'bowl', -11.5, 0.53, z); W.prop('chair', -11.5, z + 0.8, N, { solid: false }); on(W, 'terminal', -16, 0.6, z - 1.5); W.block(-16, z - 1.5, 0.8, 0.6, 0.5, ['wood', '#5a4a3a'], { solid: false }); folk(W, i, -11.5, z + 0.8, { yaw: N, pose: 'sitc' }); folk(W, i + 2, -7 - (i % 2), z, { wander: 1.5 }); });
    folk(W, 5, -18.5, -22, { yaw: Q, pose: 'lie', lift: 0.55 });
    W.spot('o1', -1.5, -20, Wd); gal.sign('Primary living quarters', 'w', -20, 3.6, 5, 0.5, 'white');
    // commute
    W.room('platform', 3.6, -54, 16, -26, C({ label: null, h: 6, floor: ['tiles', '#7a7c80'], wall: ['tiles', '#8a9090'], dado: null, open: 'w', lc: '#c0d0ff', gapL: 7 }));
    W.box(11, 0, -54, 11.2, 0.02, -26, ['paint', '#d0b020']);
    W.extra('train', 13.5, -40, { solid: false });
    for (let i = 0; i < 12; i++) folk(W, i, 8 + (i % 3) * 1.1, -47 + Math.floor(i / 3) * 4 + (i % 2), { yaw: E + (i % 3 - 1) * 0.4, pose: i % 4 ? undefined : 'slump' });
    for (let z = -50; z <= -30; z += 5) W.emit('steam', 9, 5.5, z, 0.5, { vx: 0, a: 0.15 });
    W.sign('Next service|Delayed', 16 - 0.1, 4.6, -40, 4, 1, Wd, 'amber');
    W.spot('o2', 1.5, -40, E); gal.sign('The commute', 'e', -40, 3.65, 4, 0.5, 'white');
    gal.sign('Transit map|Residence → (47 stops) → Workplace, next door', 'w', -40, 2, 3.4, 1.6, 'screen'); W.spot('map', -1.8, -40, Wd);
    // office floor
    W.room('floor', -22, -72, -3.6, -52, { ...STY.office, label: null, h: 3.4, open: 'e', dado: null });
    rows(3, 4, -19, -69, 4.5, 4.5, (x, z, i, j) => { workstation(W, x, z, E, { screen: 'monitor', chair: false }); W.prop('ochair', x + 0.9, z, Wd, { solid: false }); if ((i + j) % 3) folk(W, i * 4 + j, x + 0.9, z, { yaw: Wd, pose: 'sitc' }); });
    W.prop('cooler', -21.5, -54, E, { solid: false }); W.prop('coffee', -21.4, -56, E, { solid: false }); folk(W, 1, -20, -55, { yaw: Wd }); folk(W, 4, -7, -60, { wander: 3 });
    W.sign('5:00', -21.9, 2.7, -62, 0.8, 0.8, E, 'clock');
    W.spot('o3', -1.5, -62, Wd); gal.sign('Workplace module', 'w', -62, 3.6, 5, 0.5, 'white');
    gal.sign('Outdoor facilities|−217% complete', 'e', -62, 2, 3.4, 1.4, 'alarm');
    // stamping panel
    W.box(-1.5, 0, -77, 1.5, 0.03, -73, ['glow', '#c8b890', 0.5]); W.box(-1.6, 0, -77.1, 1.6, 0.02, -72.9, ['iron', '#333']);
    W.group('cracks', () => { for (let i = 0; i < 7; i++) W.beam([0, 0.04, -75], [Math.cos(i) * 1.4, 0.04, -75 + Math.sin(i) * 1.8], 0.03, ['matte', '#111']); });
    W.spot('panel', 0, -75, N); W.spot('o4', 0, -71.5, N);
    W.gate('g3', -1.6, -80.7, 1.6, -79.9, 3.2, ['plate', '#7a8080'], false);

    // Washburn's domain
    const R = o => ({ ...STY.manor, h: 4.4, wall: ['damask', '#5a4a3a'], drape: null, ...o });
    W.zone(-60, -160, 60, -80.3, { look: 'manor', soft: true, amb: 'house' });
    const off = W.room('study', -9, -96, 9, -80.6, R({ label: 'Doctor Washburn\'s office', doors: { s: [[0, 3, 3.2]], w: [[-86, 2.2]], e: [[-86, 2.2]] } }));
    off.rug(0, -89, 8, 7);
    off.in(() => {
      studyDesk(W, 0, -91.5);
      [[-7.5, -94.5, 'bust'], [7.5, -94.5, 'vase'], [-7.5, -82, 'vase'], [7.5, -82, 'bust']].forEach(([x, z, k], i) => { const y = W.prop('plinth', x, z); on(W, k, x, y, z, i); W.spot('art' + i, x * 0.85, z + (z < -88 ? 1.3 : -1.3), z < -88 ? N : S); });
      W.prop('globe', -8.1, -88.3);
      W.prop('floorlamp', 2.5, -95.3); W.light(2.5, 1.6, -95, '#ffc080', 0.6, 5, { dyn: false, glow: 0.8 });
      W.prop('wingchair', -6.4, -90.6, 1.3); W.prop('wingchair', 6.2, -83.4, -2.4, { tint: '#e0b0a0' });
      W.prop('tallplant', 8.4, -88.4); W.prop('bookpile', -5.4, -94.9, 1, { s: 0.8 });
    });
    W.spot('wb', 0, -92.75, S); W.spot('wbfront', 0, -89.6, S); W.spot('desk', 0, -89.6, N); W.spot('study', 0, -86, N); W.spot('held', 3.5, -87, -2.4);
    for (const x of [-5.5, 5.5, 3.7]) off.put('bookcase', 'n', x); off.put('trophy', 'n', -3.8); off.put('trophy', 'e', -90.4); off.put('bookcase', 's', -6.5); off.put('bookcase', 's', 6.5); off.put('sideboard', 's', -3.6); off.put('clock', 'w', -83.2);
    off.pic('art2', 'n', 0, 2.9, 1.6);
    ['Certificate|Bronze swimming award', 'Doctorate|Socio-historiography', 'Third place|Squash', 'Winner|Football (team of one)', 'Half marathon|Finisher', 'Commended|Public speaking', 'Honourable mention|Poetry', 'Participant|Boxing'].forEach((t, i) => off.sign(t, i < 4 ? 'w' : 'e', (i < 4 ? -93.4 : -94) + (i % 2) * 1.5, 1.9 + ((i >> 1) % 2) * 1.0, 1.1, 0.75, 'paper', { frame: '#8a6a30' }));
    off.pic('art1', 's', -3.6, 2.6, 1.3); off.pic('face6', 's', 3.8, 2.3, 1.5); off.put('kcabinet', 'w', -92.6); on(W, 'gramophone', -8.6, 0.68, -92.6, E); off.sconce('n', -2.3, 2.4); off.sconce('n', 2.3, 2.4);
    W.group('cla', () => W.sign('Knowledge is a lamp against the darkness|Central Library Archive · Insecure Data Repository', 0, 2.9, -95.85, 3.4, 1.8, 0, 'amber'));

    const kit = W.room('kitchen', -22, -94, -9.6, -82, { ...STY.service, label: 'Kitchen', h: 4.4, doors: { e: [[-86, 2.2]], n: [[-16, 2.2]] } });
    kit.station('stove', 'kitchen', 'w', -90); kit.put('kitchen', 'w', -86.5);
    kit.in(() => { W.prop('island', -15.75, -87.9); W.prop('fridge', -11, -93.5); });
    kit.put('larder', 's', -19.5); kit.put('larder', 's', -17.5); kit.put('shelf', 's', -12.5); kit.put('kitchen', 'n', -13.6);
    kit.in(() => { on(W, 'bottle', -14.4, 0.93, -88.1); on(W, 'tin', -14.7, 0.93, -88.2); W.prop('sacks', -21.3, -83, 1); W.prop('bucket', -21.4, -84.3); });
    W.spot('fridge', -11, -92, N); W.spot('prep', -15.7, -86.4, N); W.spot('kitchen', -13, -84.5, Wd);
    W.box(-19, 3.2, -94, -17, 4.4, -92.6, ['metal', '#77797c']); W.box(-18.8, 3.19, -93.8, -17.2, 3.2, -92.8, ['matte', '#080808']); for (const x of [-18.9, -18, -17.1]) W.box(x - 0.04, 3.17, -94, x + 0.04, 4.4, -92.57, ['iron', '#55575a']);
    W.spot('vent', -18, -92.4, S, 2.75);
    const lar = W.room('larder', -21, -102, -11, -94.6, { ...STY.service, label: 'Larder', doors: { s: [[-16, 2.2]] }, lk: 0.7 });
    for (const x of [-19.5, -17.5, -13]) lar.put('larder', 'n', x); lar.put('larder', 'w', -98); lar.put('shelf', 'e', -99);
    W.prop('sacks', -20, -96); W.prop('cardboard', -12.5, -96.5);
    W.box(-15.8, 0.3, -102, -14.6, 1.3, -101.97, ['matte', '#050505']); W.block(-15.2, -101, 1.2, 0.04, 1, ['plate', '#888'], { ry: 0.3, solid: false });
    W.spot('duct', -15.2, -100.3, N);

    const lo = W.room('den', 9.6, -96, 24, -82, R({ label: 'Lounge', wall: ['damask', '#4a4a5a'], doors: { w: [[-86, 2.2]], n: [[20, 2]] } }));
    lo.rug(17, -89, 7, 6); W.sign('News|Archive footage', 23.88, 2.2, -89, 5, 2.8, Wd, 'screen', { em: 0.9 });
    lo.in(() => {
      W.prop('chesterfield', 14, -89, E, { s: 1.2 }); W.prop('sidetable', 14.2, -86.8, E); on(W, 'wine', 14.2, 0.79, -86.8); W.prop('wingchair', 18, -84, 2.6); sideLamp(W, 14, -91.3);
      W.prop('lowtable', 16.5, -90.2, E); W.prop('wingchair', 17.5, -93.8, 0.7, { tint: '#e0b0a0' }); W.prop('floorlamp', 16.2, -95); W.prop('tallplant', 23.3, -95.3); W.prop('tallplant', 23.3, -82.7); W.prop('tallplant', 10.3, -95.3);
      W.box(23.4, 0, -91.5, 24, 0.6, -86.5, ['wood', '#3a2416'], { solid: true, bevel: 0.02 }); W.box(23.9, 0.7, -91.6, 24, 3.7, -86.4, ['gloss', '#111']);
    });
    W.spot('sofa', 14.1, -88.6, E); W.spot('wake', 15.6, -87.8, Wd); W.spot('den', 18, -90, Wd);
    lo.put('bookcase', 's', 13); lo.put('bookcase', 's', 15); lo.put('sideboard', 'n', 14); lo.put('trophy', 'w', -91.5); lo.pic('art0', 's', 20, 2.3, 1.5); lo.pic('art3', 'n', 14, 2.3, 1.5);
    const sp = W.room('spare', 16, -104, 24, -96.6, R({ label: 'Spare room', h: 3.6, doors: { s: [[20, 2]] } }));
    sp.put('wardrobe', 'n', 18); sp.station('shave', 'washstand', 'e', -100); sp.in(() => { W.prop('ottoman', 20.5, -101.5, 0, { s: 1.2 }); W.prop('wingchair', 17.2, -99, 1.2); W.prop('floorlamp', 16.6, -97.6); W.prop('tallplant', 23.4, -97.2); W.prop('tallplant', 16.6, -103.4); }); sp.rug(20, -100.5, 4, 3.5); sp.pic('face5', 'w', -100, 2.3, 1); sp.put('sideboard', 'n', 21.5); sp.put('bookcase', 'w', -102.2);
    W.group('outfit', () => on(W, 'clothes', 20.5, 0.75, -101.5)); W.spot('outfit', 20.5, -100.2, N);

    W.extra('orderly', 4, 27, { yaw: Wd, pose: 'work' });
    W.job(-4, 24, 'Stow a pallet'); W.job(8, 0, 'Plump the donor cushions'); W.job(0, -30, 'Wipe a viewing pane'); W.job(-6, -90, 'Dust the trophies', { pose: 'dust' }); W.job(-19, -84, 'Scour the pans'); W.job(21, -93, 'Fluff the sofa');
  },
};
