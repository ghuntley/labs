// Interior sets. North is -z. Anchors: start, a..g (people), named spots (things).
import { N, E, W } from './setkit.js';
const wall = (c, t = 'plaster') => [t, { tint: c, abs: true, grime: 0.12, macro: 0.15 }];
const flat = (c, r = 0.6, m = 0) => `= ${c} ${r} ${m}`;

function frame(k, side, t, y = 1.7, tint = '#8a7a68', s = 1) { k.wp('wallframe', side, t, { y, s, tint, inset: 0.03 }); }
function lampOn(k, x, y, z, i = 4, live = false) { k.p('tablelamp', x, z, 0, { y, cast: false }); k.light(x, y + 0.5, z, '#ffc888', i, 7, { live }); }
function onTop(k, m, x, z, y = 0.775, ry = 0, o = {}) { return k.p(m, x, z, ry, { y, solid: false, ...o }); }
const paper = (c, t = 'damask') => [t, { tint: c, abs: true }];
const boards = (c = '#8a7058') => ['boards', { tint: c, abs: true }];
const view = (k, name, tint = '#ffffff', i = 1.8, o = {}) => { k.over = { ...k.over, view: [name, tint, i], ...o }; };

export const INSIDE = {
  study(k, v) {
    const night = v !== 'day';
    k.look = night ? 'lamplit' : 'warm'; k.amb = 'room'; k.music = 'author'; k.surface = 'wood';
    k.room(7, 6, 2.9, { floor: 'oldfloor', wall: paper('#8a8a74', 'stripe'), wains: 'panels', ceil: wall('#b8b0a0'), panels: false });
    k.p('rug', 0, 0.3);
    k.p('wdesk', 0, -2.2, 0); k.seat('desk', 'wchair', 0, -1.45, N, { pose: 'type' });
    onTop(k, 'typewriter', 0, -2.05); onTop(k, 'telephone', -0.6, -2.2, 0.775, 0.4); onTop(k, 'papers', 0.5, -2.1); onTop(k, 'bottle', 0.65, -2.45); onTop(k, 'glass', 0.5, -2.4);
    lampOn(k, -0.55, 0.775, -2.45, 6, true);
    k.spot('typewriter', 0, -2.05, 1); k.spot('phone', -0.6, -2.2, 0.9); k.spot('papers', 0.5, -2.1, 0.85);
    for (const t of [-2.2, 2.2]) k.win('n', t, { light: night ? '#5070c0' : '#d0e0ff', i: night ? 2 : 8, drapes: '#6a5a40' });
    if (!night) view(k, 'meadow');
    k.wp('bookcase', 'w', -1.2); k.wp('bookcase', 'w', 1.0); k.spot('books', -3.1, 1.2, 1.4);
    k.hearth('e', -0.5, night, 0.7);
    k.p('saber', 3.45, -0.85, 0, { y: 1.95, rx: 1.57, solid: false, side: 'e' }); k.spot('saber', 3.3, -0.5, 1.95);
    k.seat('chair', 'armchair', 1.9, 1.2, 2.4); k.p('sidetable', 2.8, 1.9); onTop(k, 'radio2', 2.8, 1.9, 0.615, -2); k.spot('radio', 2.8, 1.9, 0.8);
    k.p('wallpaper', -1.3, 0.8, 1.3, { y: 0.02 }); k.spot('wallpaper', -1.3, 0.8, 0.2);
    k.doorway('s', 1.5); k.at('start', -1.2, 2.0, N); k.at('a', -1.8, -0.6, 0.8); k.at('dog', 0.8, 1.4, -0.5);
    frame(k, 's', -1.5); k.p('suitcase2', 2.9, -2.5, 0.3); k.p('litter', 0.9, -1.3, 0.4, { y: 0.015, cast: false, lod: 1 }); k.p('stack', 1.05, -2.5, 0.3, { lod: 1 });
  },

  kitchen(k, v) {
    k.look = v === 'home' ? 'warm' : 'lamplit'; k.music = 'author'; k.surface = 'tile';
    k.room(6.5, 5.5, 2.8, { floor: v === 'home' ? 'checker' : ['oldlino', { tint: '#c0c8d0' }], wall: v === 'home' ? paper('#d8c898', 'stripe') : wall('#b8c0b0'), ceil: wall('#d8d8d0') });
    k.box(['tiles', { scale: 0.8 }], -0.7, 0.9, -2.74, 3.4, 0.7, 0.02, { solid: false, cut: 'n' });
    k.wp('counter', 'n', -1.2); k.wp('cooker', 'n', 0.5, { tint: '#e8e8e8' }); k.wp('fridge', 'n', 1.6, { tint: '#f0f0f0' });
    k.wp('wallcab', 'n', -1.2, { y: 1.55, side: 'n', inset: 0.17 }); k.on('kettle', 0.35, -2.4, 0.93, 0.5, { lod: 1 });
    k.spot('sink', -0.7, -2.3, 1); k.spot('stove', 0.5, -2.3, 1); k.spot('fridge', 1.6, -2.2, 1.2);
    k.table(0, 0.6, 0, [['s1', -0.95, 0], ['s2', 0.95, 0]], 'kitchentable');
    if (v === 'home') k.box('check', 0, 0.785, 0.6, 1.24, 0.008, 0.84, { solid: false });
    k.hang(0, 0.6, { m: v === 'home' ? 'domelight' : 'bulb', color: '#fff4e0', i: v === 'home' ? 6 : 14, live: true });
    if (v === 'home') { onTop(k, 'papers', 0.1, 0.6, 0.79); k.hang(-1.5, -1.4, { m: 'domelight', i: 6 }); }
    else { onTop(k, 'bottle', 0.1, 0.5, 0.79); onTop(k, 'glass', 0.35, 0.7, 0.79); }
    k.spot('table', 0, 0.6, 0.9);
    k.win('w', 0, { light: v === 'home' ? '#e0ecff' : '#405080', i: v === 'home' ? 8 : 1.5 }); k.win('e', 1, { drapes: v === 'home' ? '#b86a50' : '#8a9a70' });
    k.doorway('s', -1.8); k.at('start', 1.8, 2.1, N); k.at('a', -0.8, -1.6, 0.3); k.at('b', 1.5, -0.8, -1);
  },

  parlor(k, v) { // O'Hare living room / generic 1940s-60s parlour
    k.look = v === 'party' ? 'warm' : 'lamplit'; k.music = 'author'; k.surface = 'wood';
    k.room(8, 6.5, 3, { floor: 'parquet', wall: paper(v === 'party' ? '#a89878' : '#8a7458'), wains: 'panels', ceil: wall('#c8bca8'), panels: false });
    k.hearth('n', 0, true, 0.8); frame(k, 'n', 0, 2.15, '#8a7a68', 1.3); k.p('rug', 0, -0.6);
    k.wp('bookcase', 'n', -2.6); k.wp('clock', 'n', 2.6); k.spot('books', -2.6, -2.9, 1.4); k.spot('clock', 2.6, -2.9, 1.8);
    k.seat('s1', 'armchair', -1.5, -1.2, 0.9); k.seat('s2', 'armchair', 1.5, -1.2, -0.9);
    k.p('couch', 0, 1.3, N, { tint: '#6a4a3a' }); k.at('s3', -0.4, 1.2, N, { seat: true, pose: 'sit' }); k.at('s4', 0.45, 1.2, N, { seat: true, pose: 'sit' });
    k.p('coffee', 0, 0, E); onTop(k, 'book', 0.1, 0, 0.39, 0.3); k.spot('book', 0.1, 0, 0.5);
    k.p('floorlamp', 2.4, -1.6); k.light(2.4, 1.5, -1.6, '#ffc888', 5, 8, { live: true });
    k.wp('piano', 'w', 0.5); k.p('piano_bench', -2.6, -0.5, E); k.win('e', -1, { drapes: '#7a2a2a' }); frame(k, 'e', 1.5); frame(k, 'w', -2);
    k.doorway('s', 2.5); k.at('start', -2.5, 2.4, 2.6); k.at('a', 0, -1.8, 0);
    if (v === 'party') { k.hang(0, 0, { m: 'chandelier', i: 10 }); k.crowd('guest40', 6, [-3, 1.8, 3, 2.8], { pose: 'drink' }); }
  },

  newsroom(k) {
    k.look = 'office'; k.over = { amb: [0.16, 0.15, 0.13], sat: 0.8, view: ['yard', '#e8e8e0', 1.8] }; k.amb = 'office'; k.music = 'author';
    k.room(12, 9, 3.4, { floor: 'lino', wall: wall('#a8a088'), wains: 'wood' });
    let n = 0;
    for (const x of [-3.5, 0, 3.5]) for (const z of [-1.8, 1.2]) {
      n++; k.p('desk', x, z, 0); onTop(k, 'typewriter', x, z + 0.15, 0.79); onTop(k, 'papers', x + 0.6, z, 0.79); onTop(k, 'telephone', x - 0.65, z, 0.79, 0.5);
      k.seat('s' + n, 'wchair', x, z + 0.85, N, { pose: 'type' });
      if (n !== 2 && n !== 5) k.extra(n % 2 ? 'reporter' : 'reporterf', x, z + 0.85, N, 'type');
    }
    k.spot('desk', 0, -1.7, 1); k.spot('phone', -0.65, 1.2, 0.95);
    k.wp('tubes', 'n', 0, { inset: 0.2 }); k.spot('tubes', 0, -4.1, 1.4);
    for (const t of [-4.3, -2.4, 2.4, 4.3]) { k.win('n', t, { y: 1.1, light: '#d8e4f0', i: 5, blinds: t < 0 }); k.wp('radiator', 'n', t, { inset: 0.14 }); }
    for (let i = 0; i < 6; i++) k.p('litter', k.r.range(-5, 5), k.r.range(-3.5, 3.5), i, { cast: false, lod: 1 });
    k.p('newsbundle', 4.8, 3.9, 0.2); k.p('newsbundle', -4.9, 3.8, 1.2);
    for (let i = 0; i < 4; i++) k.wp('filing', 'w', -2 + i * 0.5);
    for (const x of [-3, 3]) for (const z of [-2, 2]) k.hang(x, z, { i: 6, m: 'lamp' });
    k.sign('CITY NEWS BUREAU', 5.97, 2.4, 0, W, 3, 0.5, { bg: '#2a3a30', fg: '#e8d8a0' });
    k.doorway('s', 0); k.at('start', 0, 3.8, N); k.at('a', 1.6, -1.2, -1.2);
  },

  motel(k, v) {
    const hotel = v === 'hotel';
    k.look = 'lamplit'; k.music = hotel ? 'ilium' : 'author'; k.surface = 'carpet';
    k.room(hotel ? 6 : 5.5, 5, 2.7, { floor: ['carpet', { tint: hotel ? '#6a3a34' : '#5a5040', abs: true }], wall: hotel ? paper('#a89078') : wall('#8a8070'), wains: hotel ? null : 'panels', panels: false });
    if (hotel) view(k, 'cityview', '#c8c0e0', 1.6); else view(k, 'yard', '#8090b0', 0.9, { day: ['#8090b0', 0.8] });
    k.p('bed', -1.2, -1.35, 0); if (!hotel) k.box(['plaid', { tint: '#c0a890' }], -1.2, 0.69, -0.75, 1.66, 0.03, 0.5, { solid: false }); k.at('bed', -1.2, -1.4, 0, { y: 0.62, seat: true, pose: 'lie' }); k.spot('bedside', -0.2, -0.8, 0.8);
    k.p('nightstand', 0.1, -2.2); lampOn(k, 0.1, 0.7, -2.25, 5, true); onTop(k, 'book', 0.15, -2.05, 0.7, 0.2, { tint: '#303030' }); k.spot('book', 0.15, -2.05, 0.8);
    k.wp('dresser', 'e', 0.3); onTop(k, 'tv', (hotel ? 3 : 2.75) - 0.3, 0.3, 0.9, W); k.spot('tv', 2.3, 0.3, 1.2);
    k.win('n', 1.6, { drapes: '#8a6a3a', light: '#6070a0', i: 2, y: hotel ? 0.2 : 0.9, s: hotel ? 1.2 : 1 }); k.spot('window', 1.6, -2.3, 1.5);
    k.p('wallclock', -2.72 + (hotel ? -0.25 : 0), 0.8, E, { y: 1.8, s: 1.3, solid: false, side: 'w' }); k.spot('clock', -2.5, 0.8, 2);
    k.seat('s1', 'lounge', 1.6, -1.3, -0.6); k.p('steamer', 0.6, 1.6, 0.4, { bare: true, s: 0.85 }); onTop(k, 'book', 0.6, 1.6, 0.43, 1, { tint: '#4060a0' }); k.spot('bag', 0.6, 1.6, 0.55);
    k.doorway('s', 1.2); k.at('start', -1.2, 1.7, N);
  },

  rumpus(k) {
    k.look = 'cold'; view(k, 'garden', '#a8b8d0', 1.2); k.music = 'ilium'; k.amb = 'room'; k.surface = 'wood';
    k.room(8, 6.5, 2.6, { floor: ['carpet', { tint: '#6a5a40', abs: true }], wall: 'panels', ceil: wall('#8a8478'), beams: 'wood' });
    k.p('wdesk', -1.5, -2.6, 0); onTop(k, 'typewriter', -1.5, -2.45); onTop(k, 'papers', -0.95, -2.6); onTop(k, 'newspaper', -2.05, -2.55, 0.775, 0.3);
    lampOn(k, -2.1, 0.775, -2.85, 6, true);
    k.seat('desk', 'wchair', -1.5, -1.85, N, { pose: 'type' }); k.spot('typewriter', -1.5, -2.45, 1);
    k.p('stairs', 3.2, 0.6, 0, { s: [1, 0.85, 1] }); k.at('a', 2.2, 1.2, -1.2); k.at('exit', 3.0, 1.3, N);
    k.p('furnace', -3.4, 2.4, E); k.spot('furnace', -3.2, 2.4, 1);
    k.box(flat('#e0d8c0'), -3.97, 1.4, 1.2, 0.04, 0.14, 0.1, { solid: false }); k.spot('thermostat', -3.8, 1.2, 1.45);
    k.p('couch', -3.4, -0.3, E, { tint: '#7a6a3a' }); k.p('homebar', 1.0, -2.8); k.p('barstool', 0.6, -2.1); k.p('barstool', 1.4, -2.1);
    k.hole('w', 2.2, 1.85, 1.1, 0.5, { frame: flat('#c8c8c0'), bars: 2 }); k.hole('s', -1.5, 1.85, 1.1, 0.5, { frame: flat('#c8c8c0'), bars: 2 }); k.sunSide = 'w';
    frame(k, 's', 0.5); k.p('shelfunit', 0.5, 2.95, N); k.wp('pipes', 'n', 1.2, { y: 2.05, inset: 0, side: 'n', cast: false });
    k.hang(0, 0.5, { m: 'domelight', i: 3, color: '#c8d0ff' });
    k.at('start', -0.6, -1.2, 2.2);
  },

  living(k, v) { // Billy's Georgian house
    const night = v === 'night', party = v === 'party';
    k.look = night ? 'moonlit' : party ? 'hall' : 'bright'; k.over = party ? { amb: [0.16, 0.12, 0.09] } : {}; k.music = night ? 'eerie' : 'ilium'; k.amb = party ? 'party' : 'room'; k.surface = 'wood';
    k.room(11, 8, 3.2, { floor: 'parquet', wall: paper('#c4bba4'), wains: wall('#e0dcd0'), ceil: wall('#e8e4dc') }); if (night) k.dark = true;
    k.p('rug', -2, -0.5, 0, { s: [1.4, 1, 1.4] });
    k.p('couch', -2, 1.0, N, { tint: '#8a7a50' }); k.at('s1', -2.4, 0.9, N, { seat: true, pose: 'sit' }); k.at('s2', -1.5, 0.9, N, { seat: true, pose: 'sit' });
    k.p('coffee', -2, -0.4, E); k.p('consoletv', -2, -3.6, 0); k.spot('tv', -2.08, -3.3, 0.6);
    k.sign('', -2.08, 0.57, -3.32, 0, 0.54, 0.41, { id: 'screen', art: 'tv', glow: 1.8, hidden: !night });
    if (night) k.light(-2, 0.8, -2.8, '#90a8ff', 5, 7, { live: true, flicker: 1 });
    k.seat('s3', 'armchair', -4.2, -0.6, 1.3);
    k.hearth('w', -1.8, !night, 0.7); frame(k, 'w', -1.8, 2.2, '#8a7a68', 1.4);
    k.p('floorlamp', -3.6, 1.2); if (!night) k.light(-3.6, 1.5, 1.2, '#ffc888', 5, 8, { live: true });
    for (const t of [0.8, 3.6]) k.win('n', t, { drapes: '#7a6a50', light: night ? '#6080e0' : '#e8f0ff', i: night ? 5 : 9, s: 1.1 });
    k.win('e', -2, { drapes: '#7a6a50', light: night ? '#6080e0' : '#e8f0ff', i: night ? 4 : 7 });
    // dining end
    k.table(2.8, -0.5, E, party ? [] : [['s4', -0.4, 0.75], ['s5', 0.4, -0.75]], 'wtable', 'dchair'); k.items.find(i => i.m === 'wtable').bare = party || night;
    if (party) { onTop(k, 'cake', 2.8, -0.5); onTop(k, 'feast', 2.8, -0.5, 0.775, 0, { s: [0.7, 1, 0.33] }); k.crowd('guest', 9, [-0.5, -3, 4.8, 3.2], { pose: 'mingle' }); k.hang(2.8, -0.5, { m: 'chandelier', i: 9, live: true }); k.hang(-2, -0.5, { m: 'chandelier', i: 8 }); }
    else if (night) { onTop(k, 'bottle', 2.8, -0.5); k.spot('bottle', 2.8, -0.5, 1); }
    else onTop(k, 'papers', 2.8, -0.5);
    k.spot('table', 2.8, -0.5, 0.9);
    k.p('stairs', 4.8, 3.4, 0, { s: [0.9, 1, 0.8] }); k.at('stairs', 3.6, 3.3, E); k.spot('upstairs', 4.2, 3.2, 1.2);
    k.wp('piano', 's', 1.5); k.p('piano_bench', -1.5, 2.75, 0); k.wp('console', 's', -1.2); k.on('eiffel', 1.7, 3.65, 0.95, 0.3); frame(k, 's', -1.2, 1.8, '#6a7a8a', 1.3); frame(k, 'w', 1.5, 1.8, '#7a8a6a', 1.2);
    k.doorway('s', -3.6, 'exit');
    k.at('start', 0.5, 3.0, N); k.at('a', 1.2, -1.8, 0.5); k.at('b', 1.4, 1.2, 2.4); k.at('c', 0.2, -2.6, 0.2);
    for (let i = 0; i < 4; i++) k.at('q' + (i + 1), -0.6 + i * 0.75 - 3.2, -2.2 + (i % 2) * 0.2, 0.3);
  },

  bedroom(k, v) {
    const night = v === 'night', kid = v === 'kid', child = v === 'child', nap = v === 'nap';
    k.look = night ? 'moonlit' : nap ? 'lamplit' : kid ? 'lamplit' : 'bright'; k.music = night ? 'eerie' : 'ilium'; k.surface = 'carpet';
    if (nap) k.over = { win: '#c0b090', winK: 0.5, day: ['#ffd8a0', 3], view: ['garden', '#e0c8a0', 1.0], vol: 0.06 }; if (night) k.dark = true;
    k.room(6.5, 6, 2.9, { floor: ['carpet', { tint: kid ? '#a07880' : child ? '#5a6a7a' : '#8a8070', abs: true }], wall: kid ? paper('#d0a8b0', 'stripe') : child ? paper('#8a9aa8', 'stripe') : 'floral' });
    k.p('rug', 0, 0.6, 0, { s: 0.8, tint: '#c8c0b8' });
    const bs = kid || child ? [0.65, 1, 1] : 1;
    k.p('bed', 0, -1.85, 0, { s: bs }); k.at('bed', kid || child ? 0 : -0.4, -1.8, 0, { y: 0.72, seat: true, pose: 'lie' }); k.at('bed2', 0.4, -1.8, 0, { y: 0.72, seat: true, pose: 'lie' });
    k.spot('bedside', 1.1, -1.6, 0.8);
    const nx = kid || child ? 1.0 : 1.35;
    k.p('nightstand', nx, -2.7); onTop(k, 'clockradio', nx, -2.65, 0.7); k.spot('controls', nx, -2.65, 0.85);
    if (!kid && !child) { k.p('nightstand', -nx, -2.7); if (night) onTop(k, 'tablelamp', -nx, -2.7, 0.7); else lampOn(k, -nx, 0.7, -2.7, 4, true); }
    k.win('w', 0.5, { drapes: kid ? '#e0c0c8' : '#8a6a5a', light: night ? '#7090ff' : '#e8f0ff', i: night ? 7 : nap ? 3 : 10 }); k.spot('window', -3.1, -0.5, 1.6);
    k.wp('dresser', 'e', -0.5); k.spot('dresser', 2.9, -0.5, 1.0); k.wp('wardrobe', 'e', 1.6);
    if (kid) { k.p('console', -2.9, -0.5, E, { s: [0.8, 0.9, 0.8], bare: true }); onTop(k, 'princess', -2.9, -0.3, 0.855, E); onTop(k, 'bottle', -2.9, -0.8, 0.855, 0, { s: 0.7 }); k.spot('phone', -2.9, -0.3, 1); k.light(-2.9, 1.0, -0.3, '#ffd0a0', 0.6, 3, { live: true });
      for (let i = 0; i < 6; i++) k.p(i % 2 ? 'box' : 'suitcase2', 0.6 + (i % 3) * 0.5, 0.6 + (i / 3 | 0) * 0.6, i, { solid: i === 1 }); k.spot('pile', 1.1, 0.9, 0.5); }
    if (child) { k.p('cross', 0, -2.96, 0, { y: 1.9, solid: false, side: 'n' }); k.spot('cross', 0, -2.9, 1.9); }
    else frame(k, 'n', 0, 1.9, '#7a8a90', 1.2);
    k.seat('s1', 'armchair', -2.3, 1.8, 2.2); k.at('dog', 1.8, 0.6, -1);
    k.doorway('s', 0); k.at('start', 0, 2.2, N); k.at('a', 1.3, 0.2, -0.8);
  },

  hall(k) { // upstairs hallway at night
    k.look = 'moonlit'; k.music = 'eerie'; k.surface = 'carpet';
    k.room(2.6, 14, 2.8, { floor: 'floor', wall: paper('#b0a890', 'stripe'), wains: wall('#d0ccc0') }); k.dark = true; k.cam.cut = 1.2; k.cam.yaw = Math.PI + 0.12;
    k.box(['jacquard', { tint: '#6a3a34', abs: true }], 0, 0, 0, 1.3, 0.012, 12.5, { solid: false });
    for (const [side, t] of [['w', 4], ['e', 1], ['w', -2], ['e', -4.5]]) {
      k.hole(side, t, 0, 1.0, 2.15, { frame: flat('#d0ccc0'), depth: 0.15, sun: false, dark: true, room: { color: '#7088e0', k: 1.1, d: 3.4, wide: 2.4, props: [['bed', -0.9, 2.0, 0, 0.8], ['wchair', 0.8, 2.4, -0.5]] } });
      const [lx, lz] = k.onWall(side, t, 0.5); k.light(lx, 1.6, lz, '#7090ff', 4, 4.5);
    }
    k.win('n', 0, { s: 0.8, light: '#7090ff', i: 5 }); k.at('exit', 0, -6, N); k.at('start', 0, 6, N); k.at('a', 0, 3, N); k.at('b', 0, -0.5, N); k.at('c', 0, -3.5, N);
    k.spot('door1', 1.2, 1, 1.3); k.spot('door2', -1.2, 2, 1.3);
  },

  bath(k) {
    k.look = 'lamplit'; k.over = { amb: [0.12, 0.12, 0.12] }; k.music = 'ilium'; k.surface = 'tile';
    k.room(3.6, 3.6, 2.6, { floor: ['checker', { scale: 1.2 }], wall: paper('#c8b8b0', 'stripe'), wains: ['tiles', { tint: '#e8d0d0' }], wh: 1.3, trim: '#e8e4dc', panels: false, ceil: wall('#e0dcd8') });
    k.wp('toilet', 'n', 0.6); k.at('s1', 0.6, -1.45, 0, { seat: true, pose: 'sit' });
    k.wp('sink', 'w', 0.8);
    k.p('tub', -1.35, 0.95, 0, { y: -0.1, solid: 0.9 }); k.p('velvet', -0.95, 1.5, E, { y: 0.5, s: [0.25, 0.36, 0.6], tint: '#a8c8c0', cast: false }); k.box(flat('#cccccc', 0.3, 1), -0.95, 2.0, 0.95, 0.02, 0.02, 1.7, { solid: false });
    k.hang(0, 0, { m: 'domelight', i: 8, live: true }); k.box(flat('#e8e0d0'), 1.79, 1.22, 0.6, 0.02, 0.13, 0.08, { solid: false }); k.doorway('s', -0.6); k.at('start', 0.6, 1.2, N);
  },

  ward(k, v) { // hospital: vet (1948), knoll, vermont, wait
    k.surface = 'tile'; k.amb = 'ward'; k.music = 'ilium';
    if (v === 'vet') {
      k.look = 'bright'; k.over = { gain: [1.03, 1.02, 0.95], view: ['lake', '#ffffff', 1.9], vol: 0.025 }; k.amb = 'birds'; k.sunSide = 'w';
      k.room(9, 18, 3.6, { floor: 'lino', wall: wall('#c8ccb8'), wains: wall('#7a8a78'), panels: false, ceil: wall('#d8d8d0') });
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        const z = -7 + i * 2.8; k.p('hospbed', s * 3.3, z, -s * E); k.p('nightstand', s * 4.1, z + 1.2, -s * E, { s: 0.9 });
        if (i % 2 === 0) k.win(s < 0 ? 'w' : 'e', s < 0 ? -z : z, { y: 1.3, light: '#fff0d8', i: 7 });
        else k.wp('radiator', s < 0 ? 'w' : 'e', s < 0 ? -(z + 0.1) : z + 0.1, { inset: 0.1, solid: false });
        if ((s > 0 && i !== 1 && i !== 4) || (s < 0 && (i === 0 || i === 5))) k.p('sleeping', s * 3.3, z, -s * E, { y: 0.72, tint: '#a8b4c0', cast: false });
        if (s > 0 && i % 2) k.on('flowers', 4.1, z + 1.2, 0.63, i, { lod: 1 });
      }
      for (const z of [-5, 0, 5]) k.p('domelight', 0, z, 0, { y: 3.6, s: 1.4, cast: false });
      k.at('bed', -3.3, -1.4, E, { y: 0.74, seat: true, pose: 'lie' }); k.at('bed2', -3.3, 1.4, E, { y: 0.74, seat: true, pose: 'lie' });
      k.p('steamer', -2.0, 2.3, 0.2); onTop(k, 'paperbacks', -2.15, 2.3, 0.5); k.spot('trunk', -2.0, 2.3, 0.6);
      onTop(k, 'glass', -4.1, -0.2, 0.63); k.spot('stand', -4.0, -0.2, 0.8);
      k.seat('s1', 'wchair', -2.6, 0.0, -2.2); k.spot('window', -4.3, -4.2, 1.8);
      k.doorway('s', 0); k.at('start', -1.4, -1.2, E); k.at('a', 0.5, 0, W); k.at('b', 1, 4, N);
      k.extra('patient', 3.3, -4.2, W, 'lie', { y: 0.74 }); k.extra('patient', 1.5, -5, 2, 'look');
      return;
    }
    if (v === 'wait') {
      k.look = 'office'; view(k, 'garden'); k.room(7, 6, 3, { floor: ['oldlino', { tint: '#c8c8d0' }], wall: wall('#b8b8a0'), wains: 'wood', ceil: wall('#d0ccc0') });
      for (let i = 0; i < 4; i++) k.seat('s' + (i + 1), i % 2 ? 'wchair' : 'armchair', -2.4 + i * 1.6, -2.4, 0);
      k.p('coffee', 0, -0.8, E); onTop(k, 'paperbacks', 0, -0.8, 0.39); k.p('roundtable', -2.8, -0.6, 0, { s: 0.8, bare: true }); k.on('flowers', -2.8, -0.6, 0.625); k.spot('chair', -2.4, -2.4, 0.6);
      k.win('e', 0, { light: '#e0e8f0', i: 7, blinds: true }); frame(k, 'w', 0); k.hang(0, 0, { m: 'domelight', i: 6 }); k.p('rug', 0, -1, 0, { s: 0.9 }); k.p('wheelchair', 2.6, 1.8, -2);
      k.doorway('w', -1.8); k.doorway('s', 1.5, 'door2'); k.at('start', 1.5, 2.2, N); k.at('a', -2.5, 1.6, E); return;
    }
    const vt = v === 'vermont' || v === 'vnight';
    k.look = v === 'vnight' ? 'moonlit' : vt ? 'office' : 'warm'; k.over = vt ? (v === 'vnight' ? {} : { view: ['snowview', '#ffffff', 1.5], day: ['#e8eeff', 4] }) : { amb: [0.16, 0.145, 0.12], view: ['meadow', '#ffffff', 1.8] };
    k.room(7, 6, 3, { floor: 'lino', wall: wall(vt ? '#b0c0b8' : '#c8b8a0'), wains: wall(vt ? '#80988c' : '#a08870'), panels: false, ceil: wall('#d8d8d0') });
    k.p('hospbed', -1.8, -1.8, 0); k.at('bed', -1.8, -1.85, 0, { y: 0.74, seat: true, pose: 'lie' }); k.spot('bedside', -1.0, -1.6, 0.9);
    k.p('nightstand', -2.9, -2.6); lampOn(k, -2.9, 0.7, -2.6, 3, true);
    k.win('n', 0.2, { light: v === 'vnight' ? '#6080e0' : '#e8f0ff', i: v === 'vnight' ? 4 : 9, drapes: '#a8a088' });
    if (vt) {
      k.p('hospbed', 2.0, -1.8, 0); k.at('bed2', 2.0, -1.85, 0, { y: 0.74, seat: true, pose: 'lie' }); k.p('traction', 2.0, -1.8, 0, { solid: false });
      k.p('screenfold', 0.1, -1.6, E); k.p('nightstand', 3.1, -2.6); onTop(k, 'paperbacks', 3.0, -2.6, 0.7, 0, { s: 1.3 }); onTop(k, 'book', 3.1, -2.5, 0.76); k.spot('books', 3.0, -2.5, 0.9);
      k.seat('s1', 'wchair', 1.0, -0.6, 2.6); k.seat('s2', 'wchair', -0.9, -0.9, -2.2);
    } else { k.seat('s1', 'armchair', -0.4, -1.4, -1.3); k.wp('dresser', 'e', 0); k.p('wheelchair', 2.4, 1.6, -2.4); frame(k, 'w', 0); }
    if (v !== 'vnight') k.hang(0, 0.5, { m: vt ? 'tubelight' : 'domelight', i: 5, color: '#f0f4ff' });
    k.dressK = 0.8;
    k.doorway('s', 0); k.at('start', 0, 2.2, N); k.at('a', -0.6, 0.2, -2.6); k.at('b', 0.6, 0.8, -2.4); k.at('c', -2.6, 0.3, 2.8);
  },

  banquet(k, v) {
    k.look = 'hall'; k.amb = 'party'; k.music = 'ilium'; k.surface = 'carpet';
    const lions = v !== 'league' && v !== 'nye';
    k.room(14, 12, 4, { floor: ['carpet', { tint: lions ? '#6a1e1e' : '#4a4a5a', abs: true }], wall: paper(lions ? '#8a3a2a' : v === 'league' ? '#b0a080' : '#6a6a88', v === 'league' ? 'stripe' : 'damask'), wains: 'paneling', ceil: wall('#c8b090'), panels: false });
    k.box('wood', 0, 0, -4.8, 6, 0.3, 2.2, { solid: false }); k.plat(0, -4.8, 6, 2.2, 0.3);
    for (const t of [-3.6, 3.6]) k.wp('velvet', 'n', t, { inset: 0.15, s: [0.6, 0.9, 1], tint: lions ? '#8a1a1a' : v === 'league' ? '#2a3a7a' : '#a08040', side: 'n' });
    if (!lions) for (const z of [-2.5, 1, 4.5]) k.p(v === 'league' ? 'bunting' : 'garland', 0, z, 0, { y: 3.85, s: [2.3, 1, 1], cast: false, side: 'c' });
    k.p('lectern', 0, -4.3, 0); k.at('lectern', 0, -4.95, 0); k.spot('podium', 0, -4.3, 1.5);
    k.sign(lions ? 'ILIUM LIONS CLUB' : v === 'league' ? 'ILIUM LITTLE LEAGUE · 1958' : 'HAPPY NEW YEAR 1962', 0, 2.7, -5.97, 0, 5, 0.9, { bg: lions ? '#1e2a6a' : v === 'league' ? '#f0ece0' : '#1a1a2a', fg: lions ? '#e8c040' : v === 'league' ? '#a02020' : '#e8d080', border: '#c8a040' });
    let n = 0;
    for (const [x, z] of [[-4, -1.5], [4, -1.5], [-4.2, 2.2], [4.2, 2.2], [0, 2.8]]) {
      k.p('banquet', x, z, 0, { solid: false }); k.circ(x, z, 0.8);
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + x, px = x + Math.sin(a) * 1.15, pz = z + Math.cos(a) * 1.15; n++;
        if (n === 3 || n === 8 || n === 22) k.seat('s' + ({ 3: 1, 8: 2, 22: 3 })[n], 'dchair', px, pz, a + N, { pose: 'sittable' });
        else { k.p('dchair', px, pz, a + N, { solid: false }); if (n % 2) k.extra(v === 'league' && n % 3 === 0 ? 'kidball' : v === 'nye' && n % 4 === 1 ? 'guestf' : 'guest', px, pz, a + N, 'sittable'); } }
      k.hang(x, z, { m: lions ? 'clanf' : 'chandelier', i: 7, live: n === 5 });
    }
    if (lions) { k.wp('screen', 'w', 0); k.wp('screen', 'e', 0); } else { onTop(k, 'trophy', 1.2, -4.6, 0.3, 0, { s: 2 }); for (const t of [-5.6, 5.6]) frame(k, 'n', t, 2, '#6a7a8a', 1.5); }
    if (v === 'nye') { k.wp('homebar', 'e', 0); k.crowd('guest', 6, [-2, -3, 2, 0], { pose: 'mingle' }); }
    k.doorway('s', 5); k.at('start', -1.8, 4.8, N); k.at('a', 1.2, -3.0, -0.4); k.at('b', -1.2, -3.0, 0.4); k.at('c', 1.5, 0.3, -1.5);
  },

  ballroom(k) {
    k.look = 'hall'; k.over = { bloom: 0.16, exposure: 1.3 }; k.amb = 'cheer'; k.music = 'waltz'; k.surface = 'ice';
    k.room(26, 26, 9, { floor: ['parquet', { rough: 0.25, grime: 0, refl: 0.45 }], wall: ['damask', { tint: '#d8c0a0', abs: true, scale: 2.4 }], wains: 'marble', ceil: wall('#e0d4b8'), panels: false }); k.cam.keep = true;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { k.p('chandelier', i * 7, j * 7, 0, { y: 5.5, s: 2.5, solid: false, cast: false }); k.box(flat('#806030', 0.4, 1), i * 7, 7.4, j * 7, 0.05, 1.6, 0.05, { solid: false }); k.light(i * 7, 5.5, j * 7, '#ffd8a0', 40, 16, { live: !i && !j }); }
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { k.p('pillar', s * 10, i * 5, 0, { s: [1, 1.5, 1] }); k.p('pillar', i * 5, s * 10.5, 0, { s: [1, 1.5, 1] }); }
    for (const sd of 'nsew') for (const t of [-7.5, -2.5, 2.5, 7.5]) { k.win(sd, t, { y: 1.4, s: 2.6, drapes: '#b03040' }); }
    k.crowd('guest', 16, [-9, -12, 9, -11], { pose: 'clap', face: [0, 0] }); k.crowd('guest', 8, [-12, -8, -11, 8], { pose: 'clap', face: [0, 0] }); k.crowd('guest', 8, [11, -8, 12, 8], { pose: 'clap', face: [0, 0] });
    k.bounds = [-9.5, -9.5, 9.5, 9.5]; k.at('start', 0, 6, N); k.at('mid', 0, 0, 0);
    k.path('loop', [[0, 6], [6, 3], [6, -4], [0, -7], [-6, -4], [-6, 3], [0, 6]]);
  },

  cottage(k) {
    k.look = 'hearth'; k.amb = 'fire'; k.music = 'war'; k.surface = 'stone';
    k.room(8, 7, 3, { floor: 'oldfloor', wall: { n: 'stone', s: 'plasterdmg', e: 'stone', w: 'plasterdmg' }, ceil: boards('#5a4636'), beams: 'planks' });
    k.hearth('n', 0, true, 1.4, 'fireplace', 1.2, { bare: true }); k.p('wchair', 0.1, -3.1, 0.5, { y: 0.15, rz: 1.2, s: 0.7, solid: false, tint: '#302018' });
    k.spot('fire', 0, -2.8, 0.8);
    const seats = [[-3.4, -1.5, E], [-3.4, -0.4, E], [-3.4, 0.8, E], [-3.4, 2, E], [3.4, -1.8, W], [3.4, -0.6, W], [3.4, 1.8, W], [-2, -3, 0], [2.2, -3, 0], [-1.5, 3, N]];
    seats.forEach(([x, z, r], i) => { if (i === 5) k.at('s1', x, z, r, { seat: true, pose: 'sitGround' }); else if (i === 2) k.at('s2', x, z, r, { seat: true, pose: 'sitGround' }); else k.extra('pow', x, z, r, 'sitGround'); });
    k.at('s3', 3.4, 0.3, W, { seat: true, pose: 'sitGround' });
    k.win('e', -2.6, { y: 1.3, s: 0.6, light: '#8098c0', i: 2 }); k.p('barrel', 3.3, 2.9); k.p('crate2', -3.3, -2.9, 0.3);
    k.doorway('s', -1.5, 'exit', { tint: '#6a5040' }); k.at('start', 1.5, 2.6, N);
  },

  office(k, v) {
    k.look = 'office'; k.music = 'ilium'; k.surface = 'carpet'; k.amb = 'room';
    k.room(7, 6, 2.9, { floor: ['carpet', { tint: '#4a5a6a', abs: true }], wall: wall('#b8c4c0'), wains: 'wood', ceil: wall('#d8d8d4') }); view(k, 'yard', '#f0f4ff', 1.8);
    k.p('examchair', -1.5, -1.2, 0.5); k.at('s1', -1.5, -1.2, 0.5, { seat: true, pose: 'sit' });
    k.p('optometer', -1.25, -0.75, 0.5 + N, { y: 1.25, solid: false }); k.spot('owl', -1.25, -0.75, 1.3);
    k.box(flat('#bbbbbb', 0.3, 1), -1.0, 0, -0.6, 0.05, 1.75, 0.05, { solid: false });
    k.at('a', -0.6, -0.2, -2.6);
    k.wp('desk', 'e', -1.2, { inset: 0.55 }); onTop(k, 'book', 2.9, -1.2, 0.79, 1.4, { s: 1.4, tint: '#406080' }); onTop(k, 'amber', 2.9, -0.6, 0.79, 0, { s: 1.3 }); onTop(k, 'telephone', 3.0, -1.9, 0.79, W);
    k.seat('s2', 'wchair', 2.1, -1.2, E, { pose: 'sittable' }); k.spot('desk', 2.9, -1.2, 0.9); k.spot('amber', 2.9, -0.6, 0.9);
    k.win('n', 1.2, { s: 1.3, y: 0.7, light: '#fff4e0', i: 12, drapes: '#5a6a7a' }); k.spot('window', 1.2, -2.8, 1.6);
    k.sign('GOD GRANT ME\nTHE SERENITY TO ACCEPT\nTHE THINGS I CANNOT CHANGE,\nCOURAGE TO CHANGE\nTHE THINGS I CAN,\nAND WISDOM ALWAYS\nTO TELL THE DIFFERENCE.', 3.47, 1.75, 1.2, W, 0.7, 0.9, { bg: '#efe6cc', fg: '#3a2a1a', border: '#6a4a20', res: 2 });
    k.spot('prayer', 3.3, 1.2, 1.7);
    k.wp('frames', 'w', 0.5); k.spot('frames', -3.2, -0.5, 1.3); k.wp('eyechart', 's', 1.5, { y: 1.6, inset: 0.03, side: 's' });
    k.seat('s3', 'wchair', -2.8, 1.5, 1.8); k.hang(0, 0, { m: 'tubelight', i: 5, color: '#f4f8ff' });
    k.doorway('s', -1.8); k.at('start', 1.2, 2.0, N); k.at('b', 0.6, 1.0, -2.4);
  },

  boxcar(k, v) {
    const day = v === 'day';
    k.look = day ? 'hearth' : 'gloom'; k.amb = 'train'; k.music = day ? 'hope' : 'war'; k.surface = 'wood';
    k.over = day ? { amb: [0.14, 0.13, 0.12], win: '#fff0d8', sat: 0.9, day: ['#ffe8c8', 6], scroll: 0.08 } : { amb: [0.04, 0.045, 0.06], day: ['#90a8e0', 5], view: ['snowview', '#6078a8', 0.7], vol: 0.05, scroll: 0.1, el: 38 }; k.cam.cut = 1.0;
    k.room(2.8, 8, 2.6, { floor: 'oldfloor', wall: boards('#6e5a48'), ceil: boards('#5a4a3c'), beams: 'planks' });
    const iron = flat('#2a2622', 0.6, 0.6);
    for (const [sd, t] of [['w', 3.2], ['w', -3.2], ['e', 3.2], ['e', -3.2]]) {
      k.hole(sd, t, 1.95, 0.9, 0.36, { frame: iron, bars: 6, depth: 0.08, color: day ? '#fff0d8' : '#7090d0', i: day ? 5 : 3, range: 6 });
    }
    // daylight through the cracks between boards
    for (const [sd, t, y] of [['w', 1.6, 1.3], ['w', -1.6, 0.7], ['w', -0.4, 1.6], ['e', 1.8, 1.1]]) k.hole(sd, t, y, 0.7, 0.06, { depth: 0.06, dark: true });
    for (const t of [-1.03, 1.03]) k.hole('e', t, 0.1, 0.05, 2.1, { depth: 0.06, dark: true });
    k.sunSide = 'w';
    k.light(-0.9, 2.0, -3.2, day ? '#fff0d8' : '#7090d0', day ? 4 : 2, 5, { live: true });
    for (const s of [-1, 1]) for (const z of [-2.4, -1.15, 1.15, 2.4]) k.box(boards('#5a4838'), s * 1.36, 0, z, 0.08, 2.6, 0.12, { solid: false, cut: s < 0 ? 'w' : 'e' });
    k.box(boards('#7a6450'), 1.37, 0.05, 0, 0.04, 2.25, 2, { solid: false, cut: 'e' }); k.box(iron, 1.33, 2.3, 0.8, 0.06, 0.06, 4, { solid: false, cut: 'e' });
    k.box(iron, 1.33, 1.1, -0.8, 0.05, 0.3, 0.04, { solid: false, cut: 'e' });
    k.p('bucket', 1.0, 3.6, 0, { solid: false }); k.p('duffel', -1.0, 3.7, 0.3, { solid: false, lod: 1 }); k.p('kitbag', 0.2, -3.8, 0.2, { solid: false, lod: 1 });
    k.spot('vent', -1.3, -3.2, 2.1); k.spot('vent2', 1.3, 3.2, 2.1); k.spot('door', 1.3, 0, 1.2);
    k.at('start', -0.8, -2.6, 0.6); k.at('a', -0.7, -3.5, 0.8); k.at('exit', 0.9, 0, E); k.at('b', 0.3, 0.5, N); k.at('c', -0.5, 2.2, 2.5);
    k.at('floor', 0, 1.2, 0, { seat: true, pose: 'lieSide' });
    const n = day ? 5 : 11;
    for (let i = 0; i < n; i++) { const z = -2 + (i / n) * 5.6, x = (i % 2 ? 0.75 : -0.75) + k.r.range(-0.2, 0.2); if (Math.abs(z - 0.5) < 0.5 || Math.abs(z - 1.2) < 0.4) continue;
      k.extra('pow', x, z, k.r() * 6, i % 3 === 0 ? 'lieSide' : i % 3 === 1 ? 'sitGround' : 'mourn'); }
  },

  saucer(k, v) {
    k.look = 'saucer'; k.amb = 'saucer'; k.music = 'space'; k.surface = 'metal'; k.indoor = true;
    k.over = { amb: [0.13, 0.12, 0.2], env: 0.45, glow: 2.2 };
    k.bounds = [-4, -4, 4, 4]; k.cam.r = 5.2;
    k.bakeBox = { w: 13, d: 13, h: 4.6, x: 0, z: 0, floor: '#4a4a5e', wall: '#b8b8cc' };
    k.p('hull', 0, 0, Math.PI / 16, { cast: false }); k.p('hullfloor', 0, 0, 0, { cast: false });
    k.light(0, 3.8, 0, '#d8c8ff', 22, 12, { live: true }); k.light(3, 1, -3, '#a060ff', 6, 8, { pulse: 2, live: true }); k.light(-3.5, 1.5, 2.5, '#60e0a0', 4, 7);
    const port = (a, s = 1) => { const x = Math.sin(a) * 6.05, z = Math.cos(a) * 6.05; k.p('porthole', x, z, a + N, { y: 1.75, s, cast: false });
      k.sign('', x + Math.sin(a) * 0.02, 1.75, z + Math.cos(a) * 0.02, a + N, 2.1 * s, 2.1 * s, { art: 'space', round: true, glow: 1.6, res: 2 }); };
    if (v === 'lock') {
      k.p('airlock', 0, -4.9, 0); k.box(flat('#6a6a84', 0.4, 0.6), 0, 0, -5.7, 3.4, 3.3, 1.3, { solid: false });
      for (const s of [-0.4, 0.4]) k.emit('glow', s, 1.7, -4.6, { color: '#ffd020', size: 0.6, k: 1.5 });
      k.spot('speaker', 0.85, -4.5, 1.2); k.spot('eyes', 0, -4.5, 1.7);
      k.p('canister', -3, 1, 0, { solid: false }); k.circ(-3, 1, 0.6); k.p('canister', -3.9, 2.0, 1, { s: 0.8, solid: false }); k.circ(-3.9, 2, 0.5); k.p('canister', 3.6, -1.5, 2, { solid: false }); k.circ(3.6, -1.5, 0.6);
      k.emit('steam', -2.6, 1.2, 1, { col: [0.7, 1, 0.8], a: 0.15, rate: 2, k: 0.8 });
      port(2.2, 0.8); port(-2.2, 0.8);
      k.at('start', 0, 2, N); k.at('a', 0, -3, 0);
    } else {
      k.p('recliner', 0, 0, 0); k.at('s1', 0, 0.05, 0, { seat: true, pose: 'sit' }); k.spot('chair', 0, 0.3, 0.9);
      k.p('console_alien', -2.8, -2.2); k.p('console_alien', 2.8, -2.2); k.spot('console', 2.8, -2.2, 1.2);
      port(N, 1.1); port(N - 1.1, 0.75); port(N + 1.1, 0.75); k.spot('port', 0, -4.2, 2);
      k.p('sidetable', 1.2, 0.2); onTop(k, 'book', 1.2, 0.2, 0.615, 0.4, { tint: '#e060a0', s: 1.3 }); onTop(k, 'novel', 1.3, 0.35, 0.67, 1, { s: 1.5 }); k.spot('books', 1.2, 0.2, 0.8);
      const cargo = ['crate2', 'fridge', 'couch', 'box', 'consoletv', 'floorlamp', 'armchair'];
      cargo.forEach((m, i) => { const a = -0.75 + i * 0.25, d = 4.9 - (m === 'couch' ? 0.3 : 0); k.p(m, Math.sin(a) * d, Math.cos(a) * d, a + N + (i % 2 ? 0.2 : -0.2)); });
      k.p('box', -1.2, 3.9, 0.4, { solid: false }); k.p('box', 2.6, 3.6, 1, { solid: false }); k.on('box', -0.2 + Math.sin(0) * 4.9, 4.9, 0.88, 0.3, { s: 0.8 });
      k.spot('cargo', 0, 3.8, 1); k.spot('speaker', -2.8, -2.2, 1.3);
      k.at('start', 1.8, 1.8, -2.4); k.at('a', -1.5, -1.2, 0.8);
    }
  },

  showers(k) {
    k.look = 'sterile'; k.amb = 'shower'; k.music = 'war'; k.surface = 'tile';
    k.room(10, 8, 3.4, { floor: ['floortiles', { refl: 0.4 }], wall: wall('#c8ccc8'), wains: ['tiles', { tint: '#d8d8d0' }], wh: 2.0, trim: null, ceil: wall('#b8bcb8') });
    for (let i = 0; i < 7; i++) { const x = -3.6 + i * 1.2; k.p('showerhead', x, -3.95, 0, { side: 'n' }); k.emit('steam', x, 1.2, -3.3, { size: [0.8, 2.5], a: 0.3, rate: 3, k: 1 }); k.emit('drip', x, 2.3, -3.62, { rate: 40, spread: 0.08, a: 0.35, life: 0.55 }); }
    k.box(flat('#8a8a88', 0.4, 0.8), 0, 2.6, -3.93, 8.6, 0.07, 0.07, { solid: false, cut: 'n' }); k.box(flat('#303030', 0.5, 0.6), 0, 0, -3.2, 8, 0.01, 0.15, { solid: false });
    for (const x of [-3, 0, 3]) k.hang(x, 0, { m: 'domelight', color: '#f0f8ff', i: 12, range: 10, live: x === 0 });
    for (const x of [-3, 3]) { k.box('wood', x, 0.42, 2.5, 2.2, 0.06, 0.4, { solid: false }); k.wall(x, 2.5, 2.2, 0.4); for (const o of [-0.9, 0.9]) k.box(flat('#444444', 0.5, 0.6), x + o, 0, 2.5, 0.05, 0.42, 0.35, { solid: false }); } k.p('coathpile', 3.8, 0.5, 0, { s: 0.5 }); k.spot('coats', 3.6, 0.5, 0.6);
    k.spot('valve', -4.8, 0, 1.4); k.hangOn('valve', 'w', 0, 1.4);
    k.doorway('s', 0); k.at('start', 0, 3, N); k.at('a', -1.5, 0.5, 0.5); k.at('b', 1.5, 0.3, -0.5); k.at('c', -2.8, -1, 1); k.at('d', 0.5, -1.5, 0);
  },

  nursery(k) {
    k.look = 'rosy'; k.music = 'hope'; k.surface = 'wood';
    k.room(5, 5, 2.8, { floor: 'floor', wall: paper('#e0b0a8', 'stripe'), wains: wall('#ece4dc'), ceil: wall('#f0e8e4') });
    k.p('crib', 0, -1.6, E); k.win('n', 0, { y: 1.0, s: 0.85, light: '#fff0e0', i: 14, drapes: '#f0d8d8' });
    k.p('rug', 0, 0.5, 0, { tint: '#ffd0d0' }); k.seat('s1', 'rocker', -1.7, 0.5, 1.2); k.wp('dresser', 'e', 0);
    k.at('start', 0.5, 1.5, N); k.at('a', 0.3, -0.8, 0.3); k.spot('crib', 0, -1.6, 0.8);
  },

  shed(k, v) { // the Englishmen's hall
    const cold = v === 'cold';
    k.look = cold ? 'gloom' : 'candle'; k.over = cold ? { amb: [0.07, 0.075, 0.09] } : { amb: [0.07, 0.05, 0.035] }; k.amb = cold ? 'wind' : 'party'; k.music = cold ? 'war' : 'hope'; k.surface = 'wood';
    k.room(11, 22, 5.2, { floor: 'oldfloor', wall: boards('#8a7058'), ceil: boards('#6a5644'), beams: 'planks' });
    for (let z = -8.25; z < 11; z += 2.75) for (const s of [-1, 1]) k.box(boards('#5e4a3a'), s * 5.42, 0, z, 0.16, 5.2, 0.18, { solid: false, cut: s < 0 ? 'w' : 'e' });
    k.box(boards('#7a6048'), 0, 0, -8.5, 10, 0.6, 5, { solid: false }); k.plat(0, -8.5, 10, 5, 0.6); k.box('planks', 0, 0, -5.8, 3, 0.3, 0.4, { solid: false }); k.plat(0, -5.8, 3, 0.4, 0.3);
    k.p('stagearch', 0, -7, 0, { y: 0, s: [1, 0.92, 1], solid: false });
    if (!cold) for (const x of [-2.7, 2.7]) k.p('curtain', x, -7.1, 0, { s: [1, 0.95, 1] });
    if (cold) { k.p('nest', -2.5, -8, 0.3); k.p('nest', 2.6, -8.6, 1); k.p('nest', 0.5, -9.3, 2); }
    k.p('bigclock', 0, -10.85, 0, { y: 3.2, abs: true, side: 'n' }); k.p('throne', -1.3, -9.6, 0.2); k.p('throne', 1.3, -9.6, -0.2);
    k.p('bucket', 3.8, -8.5); k.p('boots', 1.3, -8.9, 0.4, { id: 'boots' }); k.spot('boots', 1.3, -8.9, 0.9); k.spot('stage', 0, -7.5, 1.5); k.spot('clock', 0, -10.5, 3);
    k.at('st1', -1, -7.8, 0); k.at('st2', 1, -7.6, 0); k.at('st3', 0, -8.4, 0);
    k.p('range_stove', -4.9, 4, E); k.spot('stove', -4.6, 4, 1.1);
    if (!cold) { k.light(-4.2, 0.9, 4.4, '#ff6020', 10, 9, { flicker: 1, live: true, pri: 2 }); k.emit('steam', -4.9, 1.3, 3.65); }
    for (const x of [-2.2, 2.2]) for (const z of [-2.5, 3]) {
      if (cold) continue;
      k.p('longtable', x, z); onTop(k, 'feast', x, z, 0.81); k.light(x, 1.5, z, '#ffa850', 7, 8, { flicker: 1, live: z > 0 && x > 0 });
      for (let i = 0; i < 3; i++) k.extra(i === 1 ? 'brit' : 'pow', x + (i % 2 ? 0.85 : -0.85), z - 1.2 + i * 1.2, i % 2 ? W : E, 'sittable');
    }
    k.at('s1', 1.35, 2.4, E, { seat: true, pose: cold ? 'sitGround' : 'sittable' });
    if (cold) { for (let i = 0; i < 16; i++) { const x = k.r.range(-4.5, 4.5), z = k.r.range(-4.5, 8); if (Math.abs(x) < 1) continue; k.p('mattress', x, z, E + k.r.range(-0.3, 0.3)); if (i % 2) k.extra('pow', x, z, E, 'lieSide', { y: 0.1 }); }
      for (const t of [-4.1, -1.4, 1.4, 6.9]) { k.win('e', t, { y: 2.2, s: 0.7, light: '#a0b8e0', i: 8, tint: '#8a8070' }); } k.light(0, 3, -7, '#a0b8e0', 8, 10, { live: true }); k.sunEl = 35; }
    else {
      k.light(0, 3.5, -6, '#ffb0c0', 16, 10, { live: true }); k.p('piano', 4.9, 7, W); k.p('piano_bench', 4.0, 7, W);
      for (let x = -4; x <= 4; x += 1.6) if (Math.abs(x) > 1.5) k.p('footlight', x, -6.2, 0, { cast: false });
      for (const z of [-4, 0.3, 5.8]) { k.p('garland', -2.7, z, 0, { y: 4.3, s: [0.9, 1.5, 1], cast: false }); k.p('garland', 2.7, z, 0, { y: 4.3, s: [0.9, 1.5, 1], cast: false }); }
      k.p('bunting', 0, -5.5, 0, { y: 4.9, s: [1.6, 1, 1], cast: false });
      k.light(0, 3.6, 0.3, '#ffb070', 6, 10); k.light(0, 3.6, 6, '#ffb070', 5, 9);
    }
    k.wp('barndoor', 's', 0, { inset: 0.04, side: 's', s: [0.8, 0.9, 1] }); k.at('exit', 0, 10.1, N); k.at('start', 0, 9.5, N); k.at('a', -3.4, 5.2, -1.8); k.at('b', 0, 6.5, 0.3); k.at('c', 3.8, 0.2, W); k.at('mid', 0, 0.2, N);
  },

  infirmary(k, v) {
    const dawn = v === 'dawn';
    k.look = dawn ? 'gloom' : 'candle'; k.over = dawn ? { amb: [0.06, 0.065, 0.08], day: ['#c8d4ff', 5], view: ['snowview', '#c0c8f0', 1.4], vol: 0.05, el: 22 } : {}; k.music = 'war'; k.surface = 'wood'; k.amb = dawn ? 'wind' : 'room';
    k.room(6, 8, 3, { floor: 'oldfloor', wall: boards('#7a6450'), ceil: boards('#5a4a3c'), beams: 'planks' });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const z = -2.6 + i * 2.4; k.p('cot', s * 1.9, z, -s * E); k.at(`bed${i * 2 + (s > 0 ? 2 : 1)}`, s * 1.9, z, -s * E, { y: 0.5, seat: true, pose: 'lie' });
      if (i === 2 && s > 0) k.extra('pow', s * 1.9, z, -s * E, 'lieSide', { y: 0.45 }); }
    k.seat('s1', 'wchair', -1.1, -1.3, -2.4);
    k.p('crate2', -2.5, -1.4, 0, { s: 0.8 }); onTop(k, 'candle', -2.5, -1.4, 0.48); onTop(k, 'book', -2.4, -1.3, 0.48, 0.5);
    if (!dawn) { k.light(-2.4, 1.0, -1.4, '#ffa050', 6, 8, { flicker: 1, live: true }); k.p('crate2', 2.5, 1.0, 0, { s: 0.8 }); onTop(k, 'candle', 2.5, 1.0, 0.48); k.light(2.4, 1.0, 1.0, '#ffa050', 4, 7, { flicker: 1 }); }
    k.spot('book', -2.4, -1.3, 0.6);
    // the impresario's little coat on a nail
    k.box(['wool', { tint: '#1c1a1e', abs: true }], -2.92, 1.15, -2.6, 0.1, 0.6, 0.42, { solid: false, cut: 'w' });
    for (const s of [-1, 1]) k.box(['wool', { tint: '#1c1a1e', abs: true }], -2.92, 1.2, -2.6 + s * 0.27, 0.09, 0.52, 0.12, { solid: false, cut: 'w' });
    k.p('b_muff', -2.88, -2.6, E, { y: 1.76, s: [1.5, 0.8, 0.8], solid: false, side: 'w' }); k.spot('coat', -2.8, -2.6, 1.6);
    k.win('n', 0, { y: 1.3, s: 0.6, tint: '#7a6a58' });
    if (dawn) {
      k.hole('s', 0, 0, 1.1, 2.15, { frame: 'planks', depth: 0.12, color: '#c0d0ff', i: 7, range: 10 }); k.sunSide = 's'; k.at('exit', 0, 3.1, N);
      k.p('door', 0.62, 3.45, E + 0.25, { tint: '#5a4634' }); k.wall(0.62, 3.45, 0.2, 1);
      k.light(0, 1.6, 3.2, '#c0d0ff', 4, 8, { live: true });
      for (let i = 0; i < 8; i++) k.hole(i % 2 ? 'e' : 'w', k.r.range(-3.5, 3.5), 1.0 + k.r() * 1.5, 0.4, 0.025, { depth: 0.05, dark: true, glow: '#c0d0ff', k: 1.5 });
    } else k.doorway('s', 0, 'exit', { tint: '#5a4634' });
    k.at('start', -0.4, -2.4, 0.5); k.at('a', 0.3, 2.6, N); k.at('b', -0.3, 0.6, 2.8); k.at('c', 0.5, -1.2, -1.5);
  },

  wharf(k) {
    k.look = 'lamplit'; k.over = { bg: { sky: 'night', gain: 0.15, tint: '#8098d0', stars: 1, haze: 0.3 }, fog: '#101828', fogK: 0.6, fogD: 0.004, amb: [0.06, 0.05, 0.05] };
    k.music = 'ilium'; k.amb = 'harbor'; k.surface = 'wood';
    k.room(7, 6, 2.9, { floor: 'floor', wall: ['siding', { tint: '#c8b8a0', abs: true }], wains: 'wood', open: 'n', ceil: wall('#d0c8b8') }); k.p('rug', 0.3, 0.2, 0, { s: 0.9 }); k.keep = [[1.8, 0, 1, 3.5, 3, 3]];
    k.box('planks', 0, -0.2, -4.5, 7, 0.2, 3, { solid: false }); k.bounds = [-3.1, -5.6, 3.1, 2.6]; k.cam.box = [-3.3, -5.9, 3.3, 2.8];
    for (let i = -3; i <= 3; i++) k.box(flat('#e8e4dc'), i * 1.15, 0, -6, 0.08, 1, 0.08, { solid: false }); k.box(flat('#e8e4dc'), 0, 1, -6, 7, 0.07, 0.1, { solid: false });
    for (const s of [-1, 1]) { k.box(flat('#e8e4dc'), s * 3.5, 1, -4.5, 0.1, 0.07, 3, { solid: false }); k.box(flat('#e8e4dc'), s * 3.3, 0, -3, 0.4, 2.9, 0.15, { solid: false }); }
    k.box(flat('#e8e4dc'), 0, 2.5, -3, 7, 0.4, 0.15, { solid: false });
    k.emit('water', 0, -2.5, -200, { w: 800, d: 400, color: '#0a1420', sky: '#2a3a58', skyK: 0.8 });
    const far = []; for (let i = 0; i < 160; i++) { const x = k.r.range(-260, 260), y = k.r() ** 2 * 14; far.push([x, y, -262 - k.r() * 20, k.r.range(1.5, 4), k.r.pick(['#ffc070', '#ffe0a0', '#ffffff'])]); if (i % 3 === 0) far.push([x, -3.5 - k.r() * 3, -250 + k.r() * 30, 5, '#604020']); }
    k.emit('glows', 0, 0, 0, { list: far, k: 2.2 });
    for (let i = 0; i < 9; i++) k.p('mesa', -320 + i * 80, -320, i, { y: -8, s: [70, 30 + (i % 3) * 8, 40], tint: '#101418', solid: false, cast: false });
    k.mover('dragger', [[-160, -2.3, -22], [160, -2.3, -22]], { speed: 5, phase: 0.42, id: 'dragger' });
    k.mover('yacht', [[200, -2.3, -40], [-200, -2.3, -40]], { speed: 6, phase: 0.4, id: 'yacht' });
    k.p('bed', -2.3, 1.2, E); k.at('bed', -2.3, 1.0, E, { y: 0.66, seat: true, pose: 'lie' });
    k.p('nightstand', -3.2, -0.3, E); lampOn(k, -3.2, 0.7, -0.3, 5, true); k.p('tombstone', 2.6, 1.8, -0.8, { id: 'stone', hidden: true, solid: false });
    k.sign('EVERYTHING\nWAS\nBEAUTIFUL,\nAND\nNOTHING\nHURT', 2.6 + Math.sin(-0.8) * 0.085, 0.6, 1.8 + Math.cos(-0.8) * 0.085, -0.8, 0.62, 0.7, { bg: null, fg: '#2a2826', id: 'epitaph', hidden: true, emit: 0.3 });
    k.doorway('e', -1.5, 'exit'); k.at('start', 0.5, 1.5, N); k.at('a', 0.8, -5, N); k.at('b', -0.4, -5, N); k.spot('rail', 0, -5.8, 1.2); k.spot('stone', 2.5, 1.9, 0.8);
    k.light(0, 6, -12, '#7090ff', 30, 25);
  },

  coach(k) {
    k.look = 'hearth'; k.over = { amb: [0.1, 0.09, 0.08], win: '#c8d0d8', view: ['meadow', '#c8c0b0', 1.5], scroll: 0.12, day: ['#ffe8c8', 4], sat: 0.85 }; k.amb = 'train'; k.music = 'war';
    k.room(3, 16, 2.7, { floor: 'oldfloor', wall: ['wood', { tint: '#a08060' }], ceil: wall('#a89c88'), trim: null });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const z = -6.4 + i * 1.6; k.p('benchseat', s * 0.95, z, N, { s: [0.85, 1, 1] });
      k.hole(s < 0 ? 'w' : 'e', (s < 0 ? -z : z) + (s < 0 ? 0.4 : -0.4), 1.05, 1.0, 0.85, { frame: 'panels', slats: 2, depth: 0.1, i: 1.6, range: 5 });
      if (i % 3 === 1) k.p(i % 2 ? 'duffel' : 'suitcase2', s * 1.25, z, E, { y: 2.12, s: 0.7, solid: false, cast: false, side: s < 0 ? 'w' : 'e' });
      if (i === 5 && s > 0) k.at('s1', s * 0.72, z, N, { seat: true, pose: 'sit' }); else if (k.r() < 0.4) k.extra(k.r() < 0.5 ? 'gi' : 'civ40', s * 0.72, z, N, 'sit');
    }
    for (const s of [-1, 1]) k.box(flat('#8a7040', 0.4, 0.8), s * 1.3, 2.1, 0, 0.4, 0.025, 15, { solid: false, cut: s < 0 ? 'w' : 'e' });
    for (const z of [-5, 0, 5]) k.hang(0, z, { m: 'domelight', color: '#ffd8a0', i: 3, range: 8, live: z === 0 }); k.doorway('n', 0); k.at('start', 0, 3, N); k.at('a', 0, 0.8, 0.3); k.p('duffel', 1.2, 1.6, E, { y: 0.48, solid: false, s: 0.7 });
  },

  cabin(k, v) {
    const night = v === 'night';
    k.look = night ? 'lamplit' : 'cabin'; k.amb = 'plane'; k.music = night ? 'author' : 'ilium'; k.surface = 'carpet';
    k.over = night ? { win: '#203050', amb: [0.07, 0.06, 0.06], day: null } : { el: 24 };
    k.room(3.2, 16, 2.3, { floor: ['carpet', { tint: '#3a4a6a', abs: true }], wall: wall('#d8d4c8'), ceil: wall('#e0dcd0'), trim: null });
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
      const z = -6.5 + i * 1.4; k.p('seat', s * 1.0, z, N, { s: [0.85, 1, 1], tint: night ? '#c08070' : '#ffffff' });
      k.hole(s < 0 ? 'w' : 'e', (s < 0 ? -z : z) + (s < 0 ? 0.3 : -0.3), 1.08, 0.38, 0.5, { art: night ? 'nightsky' : 'clouds', k: night ? 1.4 : 1.5, frame: flat('#b8b4a8'), depth: 0.1, i: night ? 0.2 : 1.2, range: 4, res: 2 });
      const id = `p${i}${s < 0 ? 'l' : 'r'}`;
      if (i >= 3 && i <= 6) { k.at(id, s * 0.75, z, N, { seat: true, pose: 'sit' }); k.at(id + 'w', s * 1.25, z, N, { seat: true, pose: 'sit' }); }
      else if (k.r() < (night ? 0.3 : 0.7)) k.extra('guest', s * (k.r() < 0.5 ? 0.75 : 1.25), z, N, 'sit');
    }
    for (const s of [-1, 1]) { const cut = s < 0 ? 'w' : 'e'; k.box(flat('#c8c4b8'), s * 1.3, 1.85, 0, 0.6, 0.3, 16, { solid: false, cut }); k.box(flat('#8a867c'), s * 1.0, 1.84, 0, 0.03, 0.05, 16, { solid: false, cut });
      for (let z = -7; z < 8; z += 1.4) k.box(flat('#9a968c'), s * 0.995, 1.88, z, 0.01, 0.25, 0.02, { solid: false, cut });
      k.box(flat(night ? '#a08070' : '#5a6a8a'), s * 1.59, 0, 0, 0.02, 0.8, 16, { solid: false, cut }); }
    for (let z = -6; z <= 6; z += 4) k.hang(0, z, { m: 'domelight', color: night ? '#ffd8a0' : '#f4f4ff', i: night ? 3 : 4, range: 7, live: z === -2 });
    k.at('s1', 0.75, -0.9, N, { seat: true, pose: 'sit' }); k.at('s2', 1.25, -0.9, N, { seat: true, pose: 'sit' });
    for (let i = 0; i < 4; i++) k.at('q' + (i + 1), (i % 2 ? 0.15 : -0.15), -3.2 - i * 0.7, 0);
    k.wp('velvet', 'n', 0, { inset: 0.1, s: [0.5, 0.52, 0.8], tint: night ? '#8a4a40' : '#3a4a7a', side: 'n' }); k.at('exit', 0, -7.1, 0); k.at('start', 0, 1.5, N); k.at('a', 0, -2.2, 0);
  },

  barn(k) { // inside Slaughterhouse Five
    k.look = 'hearth'; k.over = { amb: [0.07, 0.07, 0.075], sat: 0.75 }; k.music = 'war'; k.surface = 'stone'; k.amb = 'room';
    k.room(12, 18, 4, { floor: 'concrete', wall: 'block', ceil: ['concwall', { tint: '#5a5a58', abs: true }], beams: ['concrete', { tint: '#555555' }] });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -7 + i * 2.7; k.p('bunk', s * 4.8, z, -s * E); const mine = s < 0 && i === 3; if (k.r() < 0.6 && !mine) k.extra('pow', s * 4.8, z, -s * E, 'lie', { y: i % 2 ? 0.58 : 1.48 }); if (k.r() < 0.4) k.extra('pow', s * 3.4, z + 1.2, -s * E, 'sitGround'); }
    for (const [x, z] of [[-2.7, -4.6], [2.7, 4.4]]) { k.p('potbelly', x, z, 0); k.light(x * 0.8, 0.8, z + 0.7, '#ff7a30', 9, 10, { flicker: 1, live: true }); k.emit('glow', x, 0.6, z + 0.45, { color: '#ff7020', size: 0.6, k: 0.5 }); }
    k.spot('stove', 2.7, 4.8, 0.8);
    for (const t of [-5.6, -0.2, 5.2]) { for (const sd of 'we') k.hole(sd, t, 2.5, 1.4, 0.8, { frame: flat('#3a3a3a', 0.5, 0.6), bars: 4, slats: 2, color: '#90a8d0', i: 6, range: 11 }); }
    k.over.vol = 0.07; k.over.day = ['#b0c4e8', 4.5];
    k.box(flat('#888888', 0.4, 1), 2, 0.9, -8.85, 0.05, 0.05, 0.3, { solid: false }); k.box(flat('#6a6a68', 0.5, 0.8), 2, 0.9, -8.95, 0.06, 3.1, 0.06, { solid: false, cut: 'n' }); k.p('bucket', 2, -8.5); k.spot('tap', 2, -8.6, 1);
    k.wp('barndoor', 's', 0, { inset: 0.04, side: 's' });
    for (const [x, z] of [[2.7, 5.4], [-2.7, -5.6]]) { k.p('woodpile', x, z, E, { s: 0.7 }); } k.p('wtable', 2.6, -7.6, 0); k.on('messkit', 2.4, -7.6); k.p('stool', 2.6, -6.8); k.at('exit', 0, 8.2, 0);
    k.at('bed', -4.6, 1.1, E, { y: 0.55, seat: true, pose: 'lie' });
    k.at('start', 0.6, 6.5, N); k.at('a', 0.3, -2.8, -0.1); k.at('b', -1.1, -1.3, 2.4); k.at('c', 1.8, 0, -2.8); k.at('d', -2.2, -0.2, 2.4); k.at('mid', 0.3, 0.6, N);
  },

  mess(k) {
    k.look = 'hearth'; k.over = { amb: [0.1, 0.09, 0.08], exposure: 1.5 }; k.music = 'war'; k.surface = 'tile';
    k.room(9, 7, 3.4, { floor: 'floortiles', wall: 'whitebrick', wains: ['tiles', { tint: '#c8c0a8' }], wh: 1.6, trim: null });
    for (const t of [-3.4, 3]) k.hole('n', t, 1.9, 1.2, 0.9, { frame: flat('#3a3a3a', 0.5, 0.6), bars: 3, slats: 2, color: '#b0c0d8', i: 5 });
    k.box(boards('#6a5440'), 0, 0, -0.8, 5.9, 0.95, 0.7); k.box(['metal', { tint: '#9a9a9a', abs: true, metal: 0.6, rough: 0.5 }], 0, 0.95, -0.8, 6.1, 0.05, 0.9, { solid: false });
    for (let x = -2.9; x <= 3; x += 1.16) k.box(boards('#4e3e30'), x, 0, -0.44, 0.1, 0.95, 0.04, { solid: false });
    k.on('enamel', -2.3, -0.8, 1.0, 0.4); k.box('hessian', 2.05, 1.0, -0.8, 1.0, 0.006, 0.6, { solid: false }); k.on('jug', -1.8, -0.9, 1.0); k.on('messkit', 0.2, -0.7, 1.0, 0.3); k.on('kettle', 2.8, -0.9, 1.0, 1); k.spot('counter', 0.8, -0.8, 1.1);
    k.box(flat('#f0f0f0'), 0.8, 1.0, -0.7, 0.1, 0.02, 0.2, { solid: false }); k.box(flat('#f0f0f0'), 0.95, 1.0, -0.7, 0.1, 0.02, 0.2, { solid: false });
    k.wp('range_stove', 'n', -1.5); k.wp('range_stove', 'n', 0.5); k.emit('steam', -1.8, 1.3, -3); k.light(-1.5, 0.8, -2.4, '#ff7030', 5, 6, { flicker: 1 });
    k.p('soupcan', -1, -0.8, 0, { y: 1.0, s: 0.8 }); k.p('soupcan', -0.5, -0.8, 0, { y: 1.0, s: 0.8 }); onTop(k, 'bread', 1.8, -0.8, 1.0); onTop(k, 'bread', 2.3, -0.8, 1.0, 1);
    k.spot('soup', -0.75, -0.8, 1.4); k.wp('shelfunit', 'e', -1.5); k.wp('shelfunit', 'w', 1.5);
    k.hang(0, -0.5, { m: 'lamp', i: 10, live: true }); k.hang(0, 2, { m: 'lamp', i: 5 });
    k.doorway('s', 0); k.at('start', 0, 2.7, N); k.at('a', 0, -1.7, 0); k.at('b', -1.2, 0.4, N); k.at('c', 1.2, 0.5, N);
  },

  factory(k) {
    k.look = 'hearth'; k.over = { amb: [0.12, 0.1, 0.08], win: '#e8e0d0', winK: 2, exposure: 1.4, sat: 0.95, day: ['#ffe8c8', 6], view: ['yard', '#f0ece4', 1.8], vol: 0.05 }; k.amb = 'factory'; k.music = 'hope';
    k.room(14, 16, 6, { floor: 'concrete', wall: 'brick', ceil: 'planks', beams: 'rust' });
    for (const [x, z] of [[-3.5, -4], [-3.5, 1.5], [1, -5]]) { k.p('vat', x, z, 0.3); k.emit('steam', x, 1.6, z, { size: [0.8, 2.5], a: 0.2 }); }
    k.spot('vat', -2.2, 1.5, 1.5);
    for (const t of [-5, 0, 5]) { k.hole('e', t, 1.2, 2.2, 2.8, { frame: flat('#2e3430', 0.5, 0.6), bars: 4, slats: 5, depth: 0.35 }); const [x, z] = k.onWall('e', t, 1); k.light(x, 2.8, z, '#fff0d8', 16, 12, { win: true, side: 'e' }); }
    for (const t of [-4, 0, 4]) k.wp('pipes', 'w', t, { y: 4.2, inset: 0, side: 'w', cast: false });
    k.hangOn('valve', 'w', -1, 1.4);
    k.spot('window', 6.8, 0, 1.8); k.at('outside', 7.6, 0, W, { out: true });
    k.wp('radiator', 'w', 2, { s: 1.4 }); k.spot('radiator', -6.7, -2, 0.6); k.wp('radiator', 'w', -4, { s: 1.4 }); k.spot('radiator2', -6.7, 4, 0.6);
    k.p('jars', 3, 3.5, 0); k.on('spoon', -4.2, 7.5, 0.78, 0.5, { s: 1.5 }); k.p('jars', 3, -1.5, 0); k.spot('jars', 3, 3.5, 1.2);
    for (let i = 0; i < 10; i++) k.p('box', 5.5 - (i % 3) * 0.5, 6.5 + (i % 2) * 0.6, i, { y: i > 5 ? 0.34 : 0, s: 1.2, solid: i < 6 });
    k.spot('boxes', 5, 6.6, 0.8); k.wp('shelfunit', 'n', 4.5); k.spot('shelf', 4.5, -7.6, 1.2); k.wp('wdesk', 's', 4); k.spot('drawer', -4, 7.4, 0.7);
    for (const [x, z] of [[-3, -1], [3, 1], [0, 5]]) k.hang(x, z, { m: 'lamp', i: 14, range: 12, drop: 1.5, live: x === 3 });
    k.extra('pow', 3, 4.4, N, 'worktable'); k.extra('worker', 2.6, -0.6, N, 'worktable'); k.extra('pow', -1, -3.5, 2, 'work');
    k.wp('barndoor', 's', -1, { inset: 0.04, side: 's' }); k.at('exit', 1, 7.1, N); k.at('start', 1, 6.8, N); k.at('a', 1.5, 0.5, -1.5); k.at('guard', -5.5, 6, 2.4);
  },

  locker(k, v) {
    const raid = v === 'raid';
    k.look = 'candle'; k.over = { amb: [0.045, 0.04, 0.04], fog: '#0a0806', fogD: 0.035, sat: 0.8 }; k.music = raid ? 'dread' : 'war'; k.amb = raid ? 'raid' : 'cellar';
    k.indoor = true; k.bounds = [-4.2, -13, 4.2, 12]; k.cam.box = [-4.6, -14, 4.6, 13.5]; k.cam.h = 4.5;
    k.bakeBox = { w: 10.4, d: 29, h: 7.5, x: 0, z: 0, floor: 'concrete', wall: '#a8a498' };
    k.box(['concrete', { refl: 0.15 }], 0, -0.2, 0, 12, 0.2, 30, { solid: false });
    const lime = ['whitebrick', { tint: '#b8b4a8', abs: true, grime: 0.45 }];
    for (const s of [-1, 1]) { k.box(lime, s * 5.2, 0, 0, 0.4, 2.5, 30, { solid: false }); k.box(lime, 0, 0, s * 14.5, 11, 8, 0.4, { solid: false }); }
    k.custom = [{ type: 'vault', r: 5, len: 30, y: 2.5, inside: true, rough: 0.03, mat: lime }];
    for (let z = -12; z <= 12; z += 6) { k.custom.push({ type: 'vault', r: 4.8, len: 0.6, y: 2.5, z, inside: true, mat: ['brick', { tint: '#a09890' }] }); for (const s of [-1, 1]) k.box(['brick', { tint: '#a09890' }], s * 4.95, 0, z, 0.3, 2.5, 0.6, { solid: false }); }
    for (const x of [-2.5, 0, 2.5]) k.p('hooks', x, -4, 0, { y: 4.2, cast: false }); for (const x of [-2.5, 2.5]) k.p('hooks', x, 5, 0, { y: 4.2, cast: false });
    for (const x of [-2.5, 0, 2.5]) for (const z of [-7, -1, 2, 8]) if (x || z < 0) k.box(flat('#2a2a2a', 0.5, 0.8), x, 4.2, z, 0.025, 3.4, 0.025, { solid: false });
    for (const [x, z] of [[-2.5, -7.6], [2.5, -6], [0, -6.8], [-2.5, -2.8]]) k.p('carcass', x, z, x, { y: 4.2, solid: false });
    for (let i = 0; i < 6; i++) { const z = -9 + i * 3.4; k.box(boards(), -4.6, 0.4, z, 0.45, 0.06, 3, { solid: false }); for (const o of [-1.2, 1.2]) k.box(boards('#5a4838'), -4.6, 0, z + o, 0.35, 0.4, 0.08, { solid: false });
      if (i !== 3) for (let j = 0; j < 2; j++) k.extra('pow', -4.5, z - 0.7 + j * 1.4, E, j ? 'sitthink' : 'sit'); }
    k.at('s1', -4.5, 1.2, E, { seat: true, pose: 'sit' }); k.at('s2', -4.5, 2.0, E, { seat: true, pose: 'sit' });
    for (const [x, z] of [[-3, -6], [3, -1], [-3, 5], [2.5, 8], [0, -10]]) { k.p('crate2', x, z, x, { s: 0.8 }); onTop(k, 'candle', x, z, 0.48, 0, { s: 1.5 }); k.light(x, 1.3, z, '#ffa050', 7, 10, { flicker: 1, live: z === -1 || z === 5 }); }
    k.p('ironstair', 3.5, 9, N, { solid: false }); k.wall(3.5, 11, 1.6, 4.4); k.box(['metal', { tint: '#4a4a4a', abs: true, metal: 0.6, rough: 0.6 }], 3.5, 3.5, 14.2, 1.6, 2.2, 0.2, { solid: false }); k.box(flat('#2a2a2a', 0.5, 0.8), 3.5, 3.4, 13.6, 1.8, 0.1, 1.6, { solid: false });
    for (const [m, x, z, r] of [['barrel', 4.4, -11, 0], ['barrel', 4.3, -10.1, 1], ['crate', 4.5, -4, E], ['kitbag', 4.4, 2, E], ['duffel', -3.6, -11.5, 0.4], ['bucket', 4.5, 4.5, 0], ['crate3', -2, -13.6, 0.2], ['sacks', 1.5, -13.8, 0]]) k.p(m, x, z, r, { lod: 1, solid: false });
    k.at('exit', 3.5, 8.4, 0); k.spot('stairs', 3.5, 9.5, 1.2); k.at('start', 2, 7.5, -2.6);
    k.at('a', 1.5, -3, -1); k.at('b', 2.2, -4, -1.2); k.at('c', 0.8, -4.5, -0.6); k.at('d', 2.6, -2.6, -1.4); k.at('e', -1.5, 0, 1.5);
    if (raid) k.emit('calc', 0, 5, 0, { id: 'dust', rate: 40, spread: 5, on: true, k: 0.5 });
  },

  inn(k, v) {
    if (v === 'stable') {
      k.look = 'candle'; k.music = 'lament'; k.surface = 'dirt'; k.amb = 'night';
      k.room(10, 14, 4, { floor: ['straw', { tint: '#b8b8c0' }], wall: boards('#6e5a46'), ceil: boards('#5a4a3a'), beams: 'planks' });
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const z = -5.5 + i * 2.6; k.box(boards('#7a644c'), s * 3.8, 0, z + 1.3, 2.4, 1.4, 0.08); k.box(boards('#4e3e30'), s * 2.6, 0, z + 1.3, 0.18, 4, 0.18, { solid: false }); k.p('haybale', s * 4.3, z, E + 0.2); if (i !== 2) k.extra('pow', s * 3.2, z, s * E, 'lieSide'); }
      k.at('bed', -3, -0.3, E, { y: 0.05, seat: true, pose: 'lieSide' });
      for (const z of [-4.2, 3.6]) { k.p('lantern', 2.75, z, 0, { y: 1.4, s: 1.2, solid: false, cast: false }); k.light(2.2, 2, z, '#ffa050', 7, 10, { flicker: 1, live: z > 0 }); k.emit('glow', 2.7, 1.75, z, { color: '#ffa040', size: 0.5, k: 0.5 }); }
      k.wp('barndoor', 's', 0, { inset: 0.04, side: 's', s: [0.9, 1, 1] }); k.p('trough', 0, -6.5); k.hole('n', 0, 2.2, 1.2, 0.9, { frame: 'planks', bars: 2 }); k.at('exit', 0, 6.2, 0); k.at('a', 0, 5.5, N); k.at('start', 0, 1, 0); return;
    }
    k.look = 'candle'; k.over = { amb: [0.07, 0.05, 0.035] }; k.music = 'lament'; k.amb = 'fire'; k.surface = 'wood';
    k.room(12, 10, 3.4, { floor: 'oldfloor', wall: ['plasterworn', { tint: '#b8a888', abs: true }], wains: 'paneling', ceil: boards('#6a5440'), beams: 'wood' });
    for (const t of [-3, 3]) k.win('s', t, { y: 1.1, s: 0.8, tint: '#6a5040' }); k.win('e', 3.3, { y: 1.1, s: 0.8, tint: '#6a5040' });
    k.hearth('n', -3, true, 1, 'fireplace'); k.hearth('n', 3, true, 1, 'fireplace'); k.hearth('w', 0, true, 1, 'fireplace');
    k.wp('clock', 'n', 0); k.spot('clock', 0, -4.6, 1.6);
    let n = 0; for (const [x, z] of [[-2.5, -1.5], [2.5, -1.5], [-2.5, 2], [2.8, 2]]) { n++; k.table(x, z, 0, n === 1 ? [['s1', 0, 0.75], ['s2', 0, -0.75]] : []); if (n > 1) { k.p('wchair', x, z + 0.75, N); k.p('wchair', x, z - 0.75, 0); } onTop(k, 'candle', x, z); onTop(k, 'glass', x + 0.3, z + 0.1); onTop(k, 'glass', x - 0.3, z - 0.1); k.light(x, 1.4, z, '#ffa850', 4, 6); }
    k.spot('table', 2.5, -1.5, 0.9); k.wp('homebar', 'e', 0, { inset: 1.2 }); k.wp('cabinet', 'e', -3);
    k.doorway('s', 0, 'exit', { tint: '#5a3a24' }); k.at('start', 0, 4.2, N); k.at('a', 0, 0.5, 0); k.at('b', 1.2, -0.2, -0.4); k.at('c', -1, 0.4, 0.5); k.at('d', 3.8, 0, W);
  },

  bookshop(k) {
    k.look = 'lamplit'; k.over = { amb: [0.1, 0.08, 0.07], gain: [1.05, 1, 0.95] }; k.music = 'ilium'; k.amb = 'city';
    k.room(8, 12, 3.2, { floor: ['oldlino', { tint: '#b0b8c0' }], wall: wall('#6a5a48'), ceil: wall('#5a5048') }); view(k, 'cityview', '#e0c0e0', 1.8, { day: null });
    k.hole('s', -1.8, 0.8, 2.6, 1.6, { frame: flat('#2a2018'), bars: 2, color: '#ff80a0', i: 4 });
    for (let i = 0; i < 4; i++) { k.wp('bookcase', 'w', -3.5 + i * 2.2); k.wp('bookcase', 'e', -3.5 + i * 2.2); }
    for (const z of [-1.5, 1.5]) { k.p('wtable', 0, z, E); onTop(k, 'paperbacks', 0, z - 0.3); onTop(k, 'paperbacks', -0.1, z + 0.3, 0.775, 2); onTop(k, 'book', 0.2, z, 0.775, 1, { tint: '#3080c0', s: 1.3 }); }
    k.spot('book1', 0.2, 1.5, 0.9); k.spot('book2', 0.2, -1.5, 0.9);
    k.p('newsrack', -2.5, 4.8, 2.6); k.p('newsrack', 2.6, -3.8, -0.6); k.spot('rack', 2.5, -3.6, 1.2);
    k.box('wood', 2.2, 0, 4.3, 2, 1, 0.7); onTop(k, 'register', 2.2, 4.3, 1.0, W, { s: 0.8 }); k.spot('register', 2.0, 4.3, 1.3); k.at('a', 2.2, 5.2, N);
    k.p('velvet', 0, -5.85, 0, { tint: '#8a1828', s: [1, 0.62, 1], side: 'n' }); k.sign('ADULTS ONLY', 0, 2.9, -5.95, 0, 1.8, 0.35, { bg: '#200808', fg: '#ff5040', glow: 2, neon: true });
    for (const z of [-3, 0, 3]) k.hang(0, z, { m: 'pendant', i: 7, live: z === 0 });
    k.seat('s1', 'stool', -2.6, -4.6, 0.6); k.seat('s2', 'stool', 2.8, 0, W); k.extra('clerk', -2.6, -4.6, 0.6, 'sit'); k.extra('clerk', 2.8, 0, W, 'sit'); k.extra('civ', -3.2, 1, W, 'read');
    k.doorway('s', 0.5); k.at('start', -0.5, 5, N); k.at('b', -1.2, 0, E);
  },

  studio(k) {
    k.look = 'lamplit'; k.over = { amb: [0.14, 0.13, 0.14], day: null }; k.music = 'ilium'; k.surface = 'carpet';
    k.room(9, 8, 3.2, { floor: ['carpet', { tint: '#3a3a40', abs: true }], wall: ['wool', { tint: '#5a5048', abs: true, scale: 1 }] });
    k.p('oaktable', 0, 0, 0, { solid: false }); k.circ(0, 0, 1.3);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.seat('s' + (i + 1), 'dchair', Math.sin(a) * 1.75, Math.cos(a) * 1.75, a + N, { pose: 'sittable' }); onTop(k, 'mic', Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0.79, a); }
    k.sign('ON AIR', 0, 2.6, -3.97, 0, 1.4, 0.45, { bg: '#300000', fg: '#ff3020', glow: 3, neon: true }); k.light(0, 2.4, -3.5, '#ff3020', 3, 5);
    k.hole('n', 0, 0.95, 4, 1.3, { art: 'booth', k: 1.3, frame: flat('#2a2a2a', 0.4, 0.6), depth: 0.2, color: '#80a0c0', i: 3, sun: false });
    k.hang(0, 0, { m: 'lamp', color: '#ffe0b0', i: 12, range: 9, live: true, drop: 0.2 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.25; k.on(i % 2 ? 'cup' : 'files', Math.sin(a) * 0.95, Math.cos(a) * 0.95, 0.79, a, { lod: 1 }); } k.on('ashtray', 0.2, 0.1, 0.79); k.on('jug', -0.2, -0.1, 0.79);
    k.wp('mixer', 'e', 1); k.light(3, 2.2, 1, '#ffd8a0', 4, 7); k.light(-3, 2.2, 1.5, '#c0d0ff', 3, 7); k.p('shelfunit', -4.2, -1, E); k.doorway('s', 3); k.at('start', -2.6, 2.2, 2.3); k.at('a', -3, -2, 0.8);
  },

  cave(k) {
    k.look = 'cave'; k.music = 'eerie'; k.amb = 'cave'; k.indoor = true; k.bounds = [-5, -12, 5, 12]; k.cam.box = [-8, -14, 8, 14]; k.cam.h = 6;
    k.over = { amb: [0.03, 0.028, 0.03], fogD: 0.028, fog: '#0a0808', sat: 0.85 };
    k.bakeBox = { w: 32, d: 44, h: 13, x: 0, z: 0, floor: 'rock', wall: 'cavewall' };
    k.box(['rock', { tint: '#6a5c50', abs: true }], 0, -0.2, 0, 44, 0.2, 56, { solid: false, seg: 2 });
    k.box(['pavement', { tint: '#7a746c', abs: true }], 0, 0, 0, 10.8, 0.05, 27.4, { solid: false, seg: 1.5 });
    k.custom = [{ type: 'sphere', r: 22, half: true, inside: true, rough: 0.3, freq: 0.12, seg: 72, s: [0.85, 0.75, 1.15], y: -1, mat: ['cavewall', { tint: '#d8c8b8', scale: 8 }] }];
    const roof = (x, z) => 16.5 * Math.sqrt(Math.max(0, 1 - (x / 18.7) ** 2 - (z / 25.3) ** 2));
    for (const [x, z, s] of [[-9, -10, 1.1], [9.5, -4, 1.2], [-10, 4, 1.2], [9, 11, 1.1], [3, -18, 1.3], [-4, 19, 1.2]]) k.p('column_cave', x, z, x, { s: [s * 0.8, (roof(x, z) + 3) / 12.5, s * 0.8], solid: false, tint: '#e0d8d0' });
    k.scatter(34, [-16, -22, 16, 22], (x, z, i) => { const s = k.r.range(0.5, 1.4); k.p('stalag', x, z, i, { s, solid: false, tint: '#e0d8d0' }); }, (x, z) => Math.abs(x) < 7.5 && Math.abs(z) < 15.5);
    k.scatter(40, [-14, -20, 14, 20], (x, z, i) => { const s = k.r.range(0.5, 1.1); k.p('stalag', x, z, i, { y: roof(x, z) + 1.5, rx: N, s, solid: false, cast: false, lod: i % 2, tint: '#e0d8d0' }); });
    for (let z = -12; z <= 12; z += 3) for (const s of [-1, 1]) k.p('railing', s * 5.3, z, E, { solid: false });
    for (let x = -3.75; x <= 4; x += 2.5) for (const s of [-1, 1]) k.p('railing', x, s * 13.5, 0, { s: [0.84, 1, 1], solid: false });
    const L = [[-7.5, -8, '#ffc088'], [7.5, -2, '#ffd8b0'], [-7.5, 5, '#ffc088'], [7.5, 9, '#ffd8b0'], [1, -16, '#ffc088'], [-7, -15, '#f0b080'], [7, -13, '#ffd0a0'], [-7, 14, '#ffc088']];
    L.forEach(([x, z, c], i) => { k.light(x * 1.1, 2.2, z, c, 45, 16, { live: i === 1 || i === 2 }); });
    for (const [x, z] of [[-12, -2], [12, 4], [0, -20], [0, 0]]) k.light(x, 10, z, '#c8c0d0', 30, 18);
    k.emit('glow', -1.2, 1.3, -3, { color: '#60ff80', size: 0.25, k: 4, id: 'dial', hidden: true });
    k.light(0, 4, 2, '#ffd8b0', 8, 14, { live: true }); k.at('start', 0, 6, N); k.at('a', -1.2, -3.2, 0.6); k.at('b', 1.2, -3, -0.6); k.at('c', 0, -7, 0); k.crowd('civ40', 5, [-3, -1, 3, 3], { face: [0, -7] });
  },

  pool(k) {
    k.look = 'under'; k.music = 'dream'; k.amb = 'under'; k.indoor = true; k.bounds = [-6, -10, 6, 10]; k.cam.box = [-7, -12, 7, 12]; k.cam.h = 3.8; k.surface = 'water';
    k.over = { fogD: 0.05, amb: [0.07, 0.18, 0.22], sunI: 1.6 };
    const t = ['tiles', { tint: '#90c8d0', abs: true, scale: 1, caustic: 2.2 }], dark = ['tiles', { tint: '#1c3a58', abs: true, scale: 1, caustic: 1.5 }];
    k.box(t, 0, -0.2, 0, 16, 0.2, 26, { solid: false });
    for (const s of [-1, 1]) { k.box(t, s * 8, 0, 0, 0.3, 4.6, 26, { solid: false }); k.box(t, 0, 0, s * 13, 16, 4.6, 0.3, { solid: false });
      k.box(dark, s * 7.84, 3.6, 0, 0.02, 0.25, 26, { solid: false }); k.box(dark, 0, 3.6, s * 12.84, 16, 0.25, 0.02, { solid: false }); }
    for (const x of [-4, 0, 4]) { k.box(dark, x, 0, 0, 0.3, 0.01, 21, { solid: false }); for (const s of [-1, 1]) { k.box(dark, x, 0, s * 10.5, 1.1, 0.011, 0.3, { solid: false }); k.box(dark, x, 1.5, s * 12.84, 0.3, 2, 0.02, { solid: false }); } }
    // a ladder on the wall
    for (const o of [-0.3, 0.3]) k.box(flat('#c0c8d0', 0.25, 1), 7.7, 1.6, 6 + o, 0.05, 3, 0.05, { solid: false });
    for (let y = 1.8; y < 4.4; y += 0.4) k.box(flat('#c0c8d0', 0.25, 1), 7.72, y, 6, 0.12, 0.03, 0.6, { solid: false });
    k.box(flat('#203040', 0.5, 0.8), 0, 0, -3, 0.6, 0.015, 0.6, { solid: false });
    k.emit('under', 0, 4.4, 0, { w: 16, d: 26, k: 1.1 });
    for (let i = 0; i < 9; i++) k.emit('beam', k.r.range(-6, 6), 4.4, k.r.range(-10, 10), { color: '#a0f0ff', r0: 0.4, r1: 1.4, len: 4.8, k: 0.12, rz: 0.2, rx: 0.1 });
    k.weather = ['bubbles', 300]; k.light(0, 4, 0, '#80e0ff', 20, 20, { live: true });
    k.at('start', 0, 4, N); k.at('a', 0, -4, 0);
  },

  workshop(k) { // Trout's imagined carpenter shop
    k.look = 'hearth'; k.over = { amb: [0.14, 0.11, 0.08], win: '#ffe0b0', winK: 2.5, day: ['#ffd8a0', 7], view: ['meadow', '#ffe0b0', 1.8], vol: 0.04 }; k.music = 'dream'; k.surface = 'dirt';
    k.room(8, 7, 3.4, { floor: 'dirt', wall: { n: 'stone', s: 'yellowplaster', e: 'stone', w: 'yellowplaster' }, ceil: boards('#6a5440'), beams: 'planks' });
    k.p('workbench', 0, -1.5); k.spot('bench', 0, -1.5, 1.1); k.hole('w', 0, 1.0, 1.3, 1.5, { frame: 'wood', depth: 0.4, color: '#ffd8a0', i: 14, range: 10 });
    for (let i = 0; i < 6; i++) k.box('wood', 3.6, 0, -2 + i * 0.3, 0.1, 2.6, 0.25, { solid: false }); k.p('barrel', -3.3, -2.8); k.p('stool', 1.5, -0.5);
    k.light(0, 3, 0, '#ffd8a0', 6, 9, { live: true }); k.wp('barndoor', 's', 0, { inset: 0.04, side: 's', s: [0.6, 0.85, 1] }); k.at('exit', 0, 2.6, N); k.at('start', 0, 2.6, N); k.at('a', -0.6, -2.3, 0); k.at('b', 0.8, -2.3, 0); k.at('c', -2, -0.6, 1.6); k.at('d', 2.2, -0.8, -1.6);
  },
};
