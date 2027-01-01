// Turns a song descriptor into a score. Same descriptor, same notes, every time.
import { rng, hash, clamp } from './rng.js';
import { GENRES, THEMES, GEAR, RESEARCH } from './data.js';

const SCALES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], hmin: [0, 2, 3, 5, 7, 8, 11], phr: [0, 1, 3, 5, 7, 8, 10] };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], M9: [0, 4, 7, 11, 14], s: [0, 5, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], d: [0, 3, 6, 9], h: [0, 3, 6, 10], 5: [0, 7, 12], a: [0, 4, 7, 14] };
// "0 7 9m 5" = semitones above the key plus a quality; "5,7" splits a bar.
const parse = src => src.trim().split(/\s+/).map(bar => bar.split(',').map(c => { const [, r, q] = /^(\d+)(.*)$/.exec(c); return { r: +r, q, iv: QUAL[q] }; }));

// Progressions: [scale, verse, chorus]
const P = {
  pop: { happy: [['maj', '0 7 9m 5', '0 7 9m 5'], ['maj', '0 9m 5 7', '5 7 0 9m'], ['maj', '0 5 9m 7', '5 0 7 9m'], ['maj', '9m 5 0 7', '0 4m 5 7']],
    sad: [['min', '0m 8 3 10', '8 10 0m 0m'], ['min', '0m 5m 8 7', '8 3 10 0m'], ['min', '0m 10 8 10', '8 10 3 7']],
    dark: [['min', '0m 8 5m 7', '0m 8 3 10'], ['hmin', '0m 0m 8 7', '5m 8 7 0m']] },
  rock: { happy: [['mix', '0 10 5 0', '0 5 10 5'], ['maj', '0 5 7 5', '9m 5 0 7'], ['maj', '0 7 5 0', '5 5 0 7']],
    sad: [['min', '0m 10 8 10', '8 10 0m 10'], ['min', '0m 8 3 10', '5m 8 10 0m']],
    dark: [['min', '0m 0m 8 10', '0m 3 10 8'], ['dor', '0m 3 5 0m', '0m 10 5 0m']] },
  folk: { happy: [['maj', '0 5 0 7', '5 0 7 0'], ['maj', '0 7 9m 5', '5 0 2m 7'], ['maj', '0 4m 5 0', '9m 7 5 0']],
    sad: [['min', '0m 10 8 7m', '3 10 0m 0m'], ['min', '0m 3 10 5m', '8 10 0m 7m'], ['dor', '0m 5 0m 10', '3 5 0m 10']],
    dark: [['min', '0m 8 10 0m', '5m 0m 7 0m']] },
  country: { happy: [['maj', '0 0 5 0', '5 0 7 0'], ['maj', '0 5 7 0', '0 7 5 0'], ['maj', '0 7 7 0', '5 5 0 7']],
    sad: [['maj', '9m 5 0 7', '0 7 9m 5'], ['min', '0m 10 8 7', '3 10 8 7']], dark: [['min', '0m 0m 5m 0m', '8 7 0m 0m']] },
  soul: { happy: [['maj', '0M7 9m7 2m7 7', '5M7 4m7 2m7 7'], ['maj', '0 5 0 5', '5M7 7 4m7,9m7 2m7,7'], ['maj', '0M7 4m7 5M7 5m6', '0 9m7 5M7 7']],
    sad: [['min', '0m7 5m7 10 3M7', '8M7 7m7 5m7 77'], ['min', '0m9 8M7 5m7 77', '5m9 10 3M7 8M7']], dark: [['dor', '0m7 5m7 0m7 5m7', '8M7 10 0m7 77']] },
  jazz: { happy: [['maj', '2m7,77 0M7,9m7 2m7,77 0M7', '5M7 5m7,107 4m7,97 2m7,77'], ['maj', '0M7 97 2m7 77', '4m7 97 2m7 77'], ['maj', '07 57 07 07', '57 6d 07,97 2m7,77']],
    sad: [['min', '0m7 5m7 2h,77 0m6', '8M7 5m7 2h 77'], ['min', '0m6 0m6 5m7 5m7', '8M7 77 0m7 2h,77']], dark: [['dor', '0m7 0m7 1m7 0m7', '5m7 5m7 0m7 77']] },
  funk: { happy: [['dor', '0m7 0m7 59 59', '0m7 0m7 8M7 10'], ['mix', '09 09 09 59', '59 59 09 79'], ['dor', '0m7 57 0m7 57', '3M7 57 0m7 0m7']],
    sad: [['dor', '0m9 0m9 5m7 5m7', '8M7 7m7 5m7 0m7']], dark: [['dor', '0m7 0m7 3 57', '0m7 10 8 77']] },
  reggae: { happy: [['maj', '0 5 0 5', '0 7 5 7'], ['maj', '0 7 9m 5', '5 7 0 0'], ['maj', '2m 7 0 0', '5 0 7 0']],
    sad: [['min', '0m 5m 0m 5m', '0m 10 8 10'], ['dor', '0m 5 0m 5', '10 5 0m 0m']], dark: [['min', '0m 0m 10 10', '8 10 0m 0m']] },
  metal: { happy: [['min', '05 85 105 05', '85 105 05 35'], ['min', '05 35 55 05', '85 35 105 55']],
    sad: [['min', '05 85 35 105', '85 105 55 05']], dark: [['phr', '05 05 15 05', '05 85 65 55'], ['hmin', '05 85 55 75', '05 105 85 75'], ['min', '05 05 35 15', '55 85 105 05']] },
  disco: { happy: [['dor', '0m7 57 0m7 57', '8M7 10 0m7 0m7'], ['maj', '0M7 2m7 4m7 5M7', '5M7 4m7 2m7 7'], ['dor', '0m7 5m7 107 3M7', '8M7 77 0m7 57']],
    sad: [['min', '0m7 5m7 107 3M7', '8M7 5m7 77 0m7'], ['min', '0m 10 8 77', '5m7 0m7 8 77']], dark: [['min', '0m7 0m7 8M7 77', '5m7 10 3M7 77']] },
  punk: { happy: [['maj', '05 75 95 55', '55 05 75 05'], ['maj', '05 55 75 55', '05 75 55 75']], sad: [['min', '05 85 35 105', '85 105 05 05']], dark: [['min', '05 15 05 105', '05 85 105 05'], ['min', '05 65 55 35', '85 85 105 105']] },
  synth: { happy: [['maj', '9m 5 0 7', '5 7 9m 0'], ['maj', '0a 7 9m7 5M7', '5 0 7 9m']], sad: [['min', '0m 8 3 10', '8 10 7m 0m'], ['min', '0m 8M7 5m 7m', '8 10 0m 3']], dark: [['min', '0m 0m 8 7', '0m 8 5m 7'], ['min', '0m 10 8 7', '5m 8 10 0m']] },
  hiphop: { happy: [['dor', '0m7 0m7 5m7 5m7', '8M7 7m7 5m7 7m7'], ['maj', '0M7 9m7 2m7 79', '5M7 4m7 2m9 0M7']],
    sad: [['min', '0m7 8M7 5m7 7m7', '0m9 8M7 3M7 10'], ['min', '0m 0m 8 8', '5m7 3 8M7 7']], dark: [['hmin', '0m 0m 8 7', '0m 1 0m 8'], ['min', '0m 5m 0m 8', '8 8 7 7']] },
  house: { happy: [['dor', '0m7 5m7 0m7 5m7', '8M7 10 0m9 0m9'], ['maj', '5M7 4m7 2m7 0M7', '5M7 7 9m7 0M7'], ['maj', '9m7 2m7 7 0M7', '5M9 79 4m7 9m7']],
    sad: [['min', '0m7 8M7 3M7 10', '5m9 8M7 0m7 10'], ['min', '0m9 0m9 8M7 10a', '8M7 10 7m7 0m7']], dark: [['min', '0m 0m 8 10', '0m7 8 5m 7m']] },
};

// Rhythm cells for one bar of melody, in 16th steps: [start, len].
const cells = src => src.split('|').map(c => c.trim().split(' ').map(x => x.split(':').map(Number)));
const RHY = {
  even: cells('0:4 4:4 8:4 12:4|0:6 6:2 8:8|0:2 2:2 4:4 8:6|2:2 4:4 8:4 12:4|0:4 4:2 6:2 8:8|0:8 8:4 12:4|0:3 3:3 6:2 8:8'),
  lilt: cells('0:6 6:2 8:4 12:4|0:4 4:4 8:8|4:4 8:4 12:4|0:2 2:2 4:4 8:4 12:4|0:6 6:6 12:4|0:4 6:2 8:8'),
  sync: cells('0:3 3:3 6:4 12:2 14:2|2:2 4:2 6:4 10:4|0:2 3:3 6:2 8:6|0:3 3:3 8:3 11:3|2:4 6:2 8:2 10:6|0:2 2:2 6:4 10:2 12:4|3:3 6:4 10:2 12:4'),
  long: cells('0:8 8:8|0:12 12:4|0:6 6:10|4:12|0:4 4:12|2:6 8:8'),
  busy: cells('0:2 2:2 4:2 6:2 8:4 12:4|0:2 2:2 4:4 8:2 10:2 12:4|2:2 4:2 6:2 8:2 10:4|0:4 4:2 6:2 8:2 10:2 12:2|0:3 3:3 6:2 8:2 10:2 12:4'),
  swing: cells('0:3 3:1 4:4 8:3 11:1 12:4|4:3 7:1 8:6|0:6 7:1 8:3 11:1 12:4|3:1 4:3 7:1 8:8|0:3 3:1 4:3 7:1 8:4|6:2 8:3 11:1 12:4'),
  off: cells('2:2 4:4 10:2 12:4|2:4 8:2 10:4|0:2 2:2 6:4 12:4|4:2 6:2 8:6|2:2 6:2 8:4 14:2'),
  rap: cells('0:2 2:2 4:1 5:1 6:2 8:2 10:2 12:3|0:1 1:1 2:2 4:2 7:1 8:2 10:2 12:2 14:2|2:2 4:2 6:1 7:1 8:2 10:1 11:1 12:3|0:3 3:3 6:2 8:2 10:2 12:1 13:1 14:2|0:2 2:1 3:1 4:2 6:2 9:1 10:2 12:4'),
  chant: cells('0:2 2:2 4:4 8:2 10:2 12:4|0:4 4:4 8:8|0:2 4:2 6:2 8:6|0:3 3:3 6:6'),
};
const CADENCE = cells('0:12|0:4 4:10|0:2 2:2 4:8|2:10|0:6 6:8|0:3 3:9');

// Drum grids: x hit, o soft, X accent. 16 steps.
const DR = {
  rock: { kick: 'x.......x.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
  rock2: { kick: 'x.....x.x.......', snare: '....X.......X..o', hat: 'x.x.x.x.x.x.x.x.' },
  rock8: { kick: 'x...x...x...x...', snare: '....X.......X...', hat: '..x...x...x...x.' },
  pop: { kick: 'x......x..x.....', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' },
  pop2: { kick: 'x..x..x...x.....', clap: '....X.......X...', hat: 'x.x.x.x.x.x.x.xo' },
  folk: { stomp: 'x.......x.......', tamb: '....x.......x...', shaker: '..o...o...o...o.' },
  folk2: { kickSoft: 'x.....x.x.......', rim: '....x.......x...', shaker: 'o.o.o.o.o.o.o.o.' },
  soul: { kick: 'x......x..x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', tamb: '....x.......x...' },
  soul2: { kick: 'x.x.......x..x..', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' },
  jazz: { ride: 'x...x..xx...x..x', hat: '....x.......x...', kickSoft: 'o.......o.......', brush: '....o.......o...' },
  country: { kick: 'x.......x.......', snareTight: '....x..o....x..o', hat: 'o.o.o.o.o.o.o.o.' },
  train: { kick: 'x.......x.......', brush: 'o.o.X.o.o.o.X.o.' },
  funk: { kick: 'X..x..x...x..x..', snare: '....X..o.o..X..o', hat: 'xoxoxoxoxoxoxoxo' },
  funk2: { kick: 'X.x.......xX....', snare: '....X..o.o..X...', hat: 'x.xox.xox.xox.x.' },
  reggae: { kick: '........X.......', rim: '........X.......', hat: 'x..ox..ox..ox..o' },
  reggae2: { kick: 'x...x...x...x...', rim: '........X.......', hat: '..x...x...x...x.', shaker: 'o.o.o.o.o.o.o.o.' },
  metal: { kickHard: 'x.x.x.x.x.x.x.x.', snareBig: '....X.......X...', ride: 'x...x...x...x...' },
  metal2: { kickHard: 'xxx.xxx.xxx.xxx.', snareBig: '....X.......X...', crash: 'x.......x.......' },
  metal3: { kickHard: 'x.xx..x.x.xx..x.', snareBig: '........X.......', ride: 'x...x...x...x...' },
  disco: { kick: 'X...X...X...X...', snare: '....x.......x...', clap: '....x.......x...', hatOpen: '..x...x...x...x.', hat: 'o..oo..oo..oo..o' },
  punk: { kick: 'x.x...x.x.x...x.', snare: '....X.......X.x.', crash: 'x...x...x...x...' },
  punk2: { kick: 'x...x.x.x...x.x.', snare: '..x...x...x...x.', hat: 'x.x.x.x.x.x.x.x.' },
  synth: { kick909: 'x.......x.x.....', snareGated: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
  synth2: { kick909: 'x...x...x...x...', snareGated: '....X.......X...', hat: '..x...x...x...x.' },
  boom: { kick: 'X......x..X.....', snareBig: '....X.......X...', hat: 'x.x.x.x.x.x.x.xo' },
  boom2: { kick: 'X.x.......Xx..x.', snareBig: '....X.......X..o', hat: 'x.x.x.x.x.x.x.x.' },
  trap: { kick808: 'X......x..x.....', clap: '........X.......', hat: 'x.x.x.xxx.x.xxxx' },
  house: { kick909: 'X...X...X...X...', clap: '....x.......x...', hatOpen: '..x...x...x...x.', shaker: 'oxoxoxoxoxoxoxox' },
  house2: { kick909: 'X...X...X...X...', clap: '....x.......x..o', hatOpen: '..x...x...x...x.', rim: '...x..x.......x.', hat: 'o..o..o.o..o..o.' },
  ballad: { kickSoft: 'x.......x.x.....', rim: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
};

// Bass figures: [step, len, interval] where interval 'c' means approach next root; 12 = octave.
const B = src => src.split(' ').map(x => { const [s, l, i] = x.split(':'); return [+s, +l, i === 'c' || i === 'w' ? i : +i]; });
const BASS = {
  root8: B('0:2:0 2:2:0 4:2:0 6:2:0 8:2:0 10:2:0 12:2:0 14:2:0'),
  root4: B('0:4:0 4:4:0 8:4:0 12:4:7'),
  rock: B('0:3:0 3:3:0 6:2:0 8:4:0 12:2:7 14:2:c'),
  whole: B('0:14:0'),
  half: B('0:7:0 8:6:7 14:2:c'),
  pop: B('0:3:0 3:3:0 6:4:0 10:2:0 12:4:7'),
  walk: B('0:4:0 4:4:w 8:4:w 12:4:c'),
  country: B('0:3:0 4:3:7 8:3:0 12:3:7'),
  soul: B('0:3:0 3:1:0 6:2:12 8:3:0 11:1:7 12:2:10 14:2:c'),
  funk: B('0:2:0 3:1:12 6:1:0 7:1:10 10:2:0 12:1:12 14:1:7 15:1:c'),
  funk2: B('0:3:0 4:1:12 7:2:0 10:1:3 11:2:5 14:2:7'),
  reggae: B('2:3:0 6:2:4 8:4:7 13:2:4'),
  reggae2: B('0:4:0 6:2:0 8:3:7 12:3:5'),
  disco: B('0:2:0 2:2:12 4:2:0 6:2:12 8:2:0 10:2:12 12:2:0 14:2:12'),
  offbeat: B('2:2:0 6:2:0 10:2:0 14:2:0'),
  house: B('0:2:0 3:2:0 6:2:12 10:2:0 13:2:7'),
  synarp: B('0:2:0 2:2:0 4:2:12 6:2:0 8:2:0 10:2:0 12:2:12 14:2:0'),
  boom: B('0:6:0 7:3:0 10:5:0'),
  trap: B('0:7:0 7:3:0 10:6:12'),
  gallop: B('0:2:0 2:1:0 3:1:0 4:2:0 6:1:0 7:1:0 8:2:0 10:1:0 11:1:0 12:2:0 14:1:0 15:1:0'),
};

// Comping rhythms.
const C = {
  whole: '0:16', half: '0:8 8:8', q: '0:4 4:4 8:4 12:4', e: '0:2 2:2 4:2 6:2 8:2 10:2 12:2 14:2',
  strum: '0:4 4:2 6:4 10:2 12:2 14:2', push: '0:6 6:4 10:6', charleston: '0:3 6:3', skank: '4:1 12:1', skank2: '2:1 6:1 10:1 14:1',
  funk: '0:1 3:1 6:1 8:1 10:1 13:1', funk2: '2:1 4:2 7:1 10:1 12:1 15:1', offbeat: '2:2 6:2 10:2 14:2', stab: '0:2 3:2 6:3 12:2',
  house: '0:3 3:3 6:2 10:2 12:3', backbeat: '4:2 12:2', tres: '0:3 3:3 6:4 10:2 12:4', comp: '0:3 7:2 10:4', gallop: '0:2 2:1 3:1 4:2 6:1 7:1 8:2 10:1 11:1 12:2 14:1 15:1',
  swingc: '0:3 7:3', dotted: '0:6 6:6 12:4',
};
for (const k in C) C[k] = cells(C[k])[0];

// Genre recipes.
const STY = {
  rock: { bpm: [112, 138], drums: ['rock', 'rock2'], chDr: 'rock', bass: ['pickbass', ['root8', 'rock']], comp: [['crunch', 'e', 'pow'], ['crunch', 'strum', 'pow']], comp2: ['clean', 'arp8'], pad: 'organ', lead: ['voice', 'guitar'], chLead: 'voice', rhy: ['even', 'busy'], key: 52, swing: 0 },
  pop: { bpm: [100, 122], drums: ['pop', 'pop2'], bass: ['bass', ['pop', 'root8']], comp: [['piano', 'push'], ['acoustic', 'strum']], comp2: ['pluck', 'arp8'], pad: 'warmpad', lead: ['voice', 'voice', 'whistle'], rhy: ['sync', 'even'], key: 55, swing: 0 },
  folk: { bpm: [88, 116], drums: ['folk', 'folk2'], bass: ['upright', ['half', 'country']], comp: [['acoustic', 'strum'], ['nylon', 'arp8']], comp2: ['banjo', 'arp8'], pad: 'strings', lead: ['voice', 'whistle', 'flute'], rhy: ['lilt', 'even'], key: 55, swing: 0.08 },
  soul: { bpm: [84, 112], drums: ['soul', 'soul2'], bass: ['bass', ['soul', 'pop']], comp: [['rhodes', 'push'], ['piano', 'q']], comp2: ['clean', 'backbeat'], pad: 'strings', horns: 1, lead: ['voice', 'voice', 'sax'], rhy: ['lilt', 'sync'], key: 53, swing: 0.1 },
  jazz: { bpm: [108, 150], drums: ['jazz'], bass: ['upright', ['walk']], comp: [['piano', 'charleston'], ['piano', 'comp'], ['rhodes', 'swingc']], comp2: ['vibes', 'arpq'], pad: null, lead: ['sax', 'trumpet', 'flute'], rhy: ['swing'], key: 53, swing: 0.33, ext: 1 },
  country: { bpm: [96, 128], drums: ['country', 'train'], bass: ['upright', ['country']], comp: [['acoustic', 'strum']], comp2: ['twang', 'arp8'], pad: 'organ', lead: ['voice', 'fiddle', 'harmonica'], rhy: ['lilt', 'even'], key: 55, swing: 0.12 },
  funk: { bpm: [98, 114], drums: ['funk', 'funk2'], bass: ['slap', ['funk', 'funk2']], comp: [['muted', 'funk'], ['clav', 'funk2']], comp2: ['clav', 'funk'], pad: 'organ', horns: 1, lead: ['voice', 'trumpet', 'sax'], rhy: ['sync'], key: 52, swing: 0.06 },
  reggae: { bpm: [70, 84], drums: ['reggae', 'reggae2'], bass: ['bass', ['reggae', 'reggae2']], comp: [['muted', 'skank'], ['clean', 'skank']], comp2: ['organ', 'skank2'], pad: 'organ', lead: ['voice', 'sax', 'whistle'], rhy: ['off', 'sync'], key: 55, swing: 0.16 },
  metal: { bpm: [120, 168], drums: ['metal', 'metal3'], chDr: 'metal2', bass: ['pickbass', ['root8', 'gallop']], comp: [['dist', 'gallop', 'pow'], ['dist', 'e', 'pow']], chComp: ['dist', 'half', 'pow'], comp2: ['chug', 'e'], pad: 'choir', lead: ['guitar', 'voice'], rhy: ['even', 'long'], key: 40, swing: 0 },
  disco: { bpm: [114, 124], drums: ['disco'], bass: ['bass', ['disco']], comp: [['clean', 'funk'], ['rhodes', 'offbeat']], comp2: ['strstab', 'stab'], pad: 'strings', horns: 1, lead: ['voice', 'voice', 'trumpet'], rhy: ['sync', 'even'], key: 55, swing: 0 },
  punk: { bpm: [164, 190], drums: ['punk2', 'punk'], chDr: 'punk', bass: ['pickbass', ['root8']], comp: [['dist', 'e', 'pow']], comp2: null, pad: null, lead: ['voice', 'guitar'], chLead: 'voice', rhy: ['chant', 'busy'], key: 52, swing: 0 },
  synth: { bpm: [96, 118], drums: ['synth', 'synth2'], bass: ['synbass', ['root8', 'synarp']], comp: [['synbrass', 'whole'], ['saw', 'push']], comp2: ['arp', 'arp16'], pad: 'pad', lead: ['moog', 'voice', 'supersaw'], rhy: ['even', 'long'], key: 52, swing: 0 },
  hiphop: { bpm: [86, 98], drums: ['boom', 'boom2'], bass: ['sub', ['boom']], comp: [['rhodes', 'push'], ['piano', 'dotted']], comp2: ['pizz', 'arp8'], pad: 'warmpad', lead: ['talk'], chLead: 'voice', rhy: ['rap'], chRhy: 'sync', key: 50, swing: 0.14 },
  house: { bpm: [120, 126], drums: ['house', 'house2'], bass: ['fmbass', ['offbeat', 'house']], comp: [['housestab', 'house'], ['piano', 'house'], ['stab', 'stab']], comp2: ['pluck', 'arp16'], pad: 'pad', lead: ['voice', 'square', 'supersaw'], rhy: ['sync', 'off'], key: 53, swing: 0.04, pump: 1 },
};

// Mood colouring: bright, tender, dark, wild, dreamy, swagger.
const MOOD = [
  { fam: 'happy', tempo: 1.04, lift: 2, color: ['glock', 'marimba', 'pluck'], dens: 1 },
  { fam: 'sad', tempo: 0.86, lift: 0, color: ['harp', 'musicbox', 'nylon'], dens: -1, soft: 1 },
  { fam: 'dark', tempo: 0.96, lift: -2, color: ['bell', 'pizz', 'choir'], dens: 0 },
  { fam: 'wild', tempo: 1.1, lift: 2, color: ['brass', 'stab', 'organ2'], dens: 1 },
  { fam: 'dreamy', tempo: 0.92, lift: 3, color: ['vibes', 'glass', 'bell'], dens: -1, wash: 1 },
  { fam: 'swagger', tempo: 0.98, lift: -1, color: ['brass', 'clav', 'cowbell'], dens: 0 },
];
// A signature sound for some themes.
const SIG = { 'Outer Space': 'theremin', Robots: 'robot', Ghosts: 'theremin', Cats: 'pizz', Monsters: 'organ2', 'Rainy Days': 'vibes', Treasure: 'harp', Summer: 'marimba', 'The Ocean': 'harp', Dreams: 'musicbox', Fire: 'brass', Midnight: 'bell' };

export const fxSet = fx => new Set(GEAR.filter((_, i) => Math.floor((fx || 0) / 2 ** i) % 2).map(i => RESEARCH[i].fx));

export function compose(d, opts = {}) {
  const gid = GENRES[d.g].id, gid2 = d.g2 >= 0 && d.g2 !== undefined ? GENRES[d.g2].id : null;
  const th = THEMES[d.t], mood = MOOD[th.mood], st = STY[gid], st2 = gid2 ? STY[gid2] : null;
  const r = rng(hash(d.seed, d.g, d.t, 'song'));
  const fx = fxSet(d.fx);
  // Players tend to switch every gadget on, so each genre only borrows the ones that suit it.
  const unsuited = { jazz: 'machine gated fuzz sub autotune pump sampler synth', folk: 'machine gated fuzz sub autotune pump sampler', country: 'machine gated fuzz sub autotune pump sampler',
    soul: 'gated fuzz sub pump', funk: 'fuzz sub gated', reggae: 'fuzz gated pump', metal: 'machine sub autotune pump sampler', punk: 'machine sub autotune pump sampler gated', rock: 'sub autotune pump sampler', disco: 'fuzz sub', hiphop: 'fuzz gated', house: 'fuzz', synth: 'fuzz' }[gid] ?? '';
  for (const f of unsuited.split(' ')) fx.delete(f);
  const mix = d.mix ?? 0b10101010;
  const groove = (mix & 3) / 3, voiceAmt = ((mix >> 2) & 3) / 3, space = ((mix >> 4) & 3) / 3, layers = ((mix >> 6) & 3) / 3;
  const q = clamp((d.score ?? 75) / 100, 0, 1);
  const era = d.era ?? 2;
  const slop = clamp((0.55 - q) * 2.2, 0, 1); // audible roughness on weak songs

  let fam = mood.fam;
  if (fam === 'wild') fam = ['rock', 'punk', 'pop', 'funk', 'disco', 'reggae'].includes(gid) && r.chance(0.6) ? 'happy' : 'dark';
  if (fam === 'dreamy') fam = r.chance(0.5) ? 'happy' : 'sad';
  if (fam === 'swagger') fam = ['hiphop', 'metal', 'synth', 'punk'].includes(gid) ? 'dark' : r.chance(0.6) ? 'happy' : 'dark';
  if (gid === 'disco' && fam === 'dark') fam = 'sad';
  let [scaleName, vSrc, cSrc] = r.pick(P[gid][fam]);
  if (opts.prog) [scaleName, vSrc, cSrc] = opts.prog;
  const scale = SCALES[scaleName];
  let bpm = Math.round(r.range(...st.bpm) * (['house', 'disco', 'punk'].includes(gid) ? 1 + (mood.tempo - 1) * 0.4 : mood.tempo));
  const trap = gid === 'hiphop' && (era >= 4 || fx.has('sub')) && r.chance(0.6);
  if (trap) bpm = r.int(68, 76);
  if (opts.bpm) bpm = opts.bpm;
  const key = opts.key ?? st.key + r.int(-3, 4);
  const tonic = ((key % 12) + 12) % 12;

  // Form. Fast songs double up so every song lasts roughly 20-30 s.
  const barSec = 240 / bpm;
  const reps = barSec < 1.75 ? 2 : 1;
  const form = opts.form ?? (barSec > 2.9 ? [['in', 1], ['v', 4], ['c', 4]] : [['in', reps], ['v', 4 * reps], ['c', 4 * (barSec < 2.3 || reps > 1 ? 2 : 1)]]);
  const verse = parse(vSrc), chorus = parse(cSrc);

  const tracks = [];
  const T = (name, inst, o = {}) => { const t = { name, inst, notes: [], gain: 1, pan: 0, rev: 0.15, del: 0, stem: 1, ...o }; tracks.push(t); return t; };
  const N = (t, step, len, m, v = 0.8) => { t.notes.push({ s: step, l: len, m, v }); };

  // ---- choose players
  const modern = era >= 3;
  let [bassI, bassFigs] = st.bass; let bassFig = r.pick(bassFigs);
  let comp = r.pick(st.comp), comp2 = (st2 ?? st).comp2 ?? st.comp2;
  let pad = st.pad;
  let drV = r.pick(st.drums), drC = st.chDr ?? drV;
  if (trap) { drV = drC = 'trap'; bassFig = 'trap'; }
  if (gid === 'pop' && modern) { bassI = r.pick(['synbass', 'sub', 'bass']); if (r.chance(0.5)) comp = [r.pick(['pluck', 'stab', 'piano']), r.pick(['push', 'tres', 'house'])]; }
  if (gid === 'pop' && era === 0) { comp2 = ['clean', 'arp8']; }
  if (gid === 'pop' && era >= 1 && era <= 2) comp2 = [r.pick(['synbrass', 'clean', 'arp']), 'arp8'];
  if (fx.has('sub') && !['jazz', 'folk', 'country', 'metal'].includes(gid)) bassI = 'sub';
  if (fx.has('synth') && !['synth', 'house'].includes(gid) && !comp2) comp2 = ['arp', 'arp8'];
  else if (fx.has('synth') && ['rock', 'pop', 'disco', 'funk', 'soul'].includes(gid)) comp2 = [r.pick(['arp', 'pluck']), 'arp8'];
  if (mood.soft && ['rock', 'pop', 'soul', 'country'].includes(gid)) { drV = 'ballad'; if (gid === 'rock') { comp = ['clean', 'arp8']; } bassFig = gid === 'country' ? 'country' : 'half'; }
  if (st2 && r.chance(0.5) && !['metal', 'punk'].includes(gid)) bassI = st2.bass[0];

  let leadI = r.pick(st.lead);
  const sig = SIG[th.name];
  if (sig === 'theremin' && r.chance(0.5) && gid !== 'hiphop') leadI = 'theremin';
  if (sig === 'robot' && gid !== 'hiphop') leadI = 'robot';
  if (voiceAmt > 0.9 && leadI !== 'talk' && !['jazz', 'metal', 'house'].includes(gid)) leadI = 'voice';
  if (voiceAmt < 0.2 && leadI === 'voice') leadI = { rock: 'guitar', punk: 'guitar', pop: modern ? 'square' : 'whistle', folk: 'flute', soul: 'sax', country: 'fiddle', funk: 'trumpet', reggae: 'sax', disco: 'trumpet', synth: 'moog', house: 'square', metal: 'guitar' }[gid] ?? 'flute';
  let chLead = st.chLead && leadI === 'talk' ? st.chLead : leadI;
  if ((gid === 'rock' || gid === 'punk') && leadI === 'guitar') chLead = voiceAmt > 0.3 ? 'voice' : 'guitar';
  if (fx.has('autotune') && (gid === 'hiphop' || r.chance(0.5))) { if (leadI === 'voice') leadI = 'robot'; if (chLead === 'voice') chLead = 'robot'; }
  if (opts.lead) { leadI = opts.lead; chLead = opts.chLead ?? opts.lead; }
  if (opts.comp) comp = opts.comp;

  // ---- tracks. stem 0 = sketch (melody + chords), 1 = rhythm, 2 = sweetening
  const drums = T('drums', 'kit', { stem: 1, rev: 0.08, gain: 0.9 + groove * 0.25 });
  const bass = T('bass', bassI, { stem: 1, rev: 0.02, gain: 0.85 + groove * 0.25 });
  const chords = T('chords', comp[0], { stem: 0, pan: -0.3, gain: 0.8, rev: 0.18 });
  const chordsC = st.chComp || (gid === 'rock' && mood.soft) ? T('chords2', (st.chComp ?? ['crunch'])[0], { stem: 1, pan: 0.25, gain: 0.75, rev: 0.15 }) : null;
  const dbl = comp[2] === 'pow' ? T('double', comp[0], { stem: 1, pan: 0.6, gain: 0.6, rev: 0.1 }) : null;
  if (dbl) chords.pan = -0.6;
  const wantLayers = layers + (fx.has('layers') ? 0.4 : 0);
  const second = comp2 && wantLayers > 0.2 ? T('second', comp2[0], { stem: 2, pan: 0.4, gain: 0.5 + layers * 0.2, rev: 0.22, del: 0.1 }) : null;
  if (fx.has('strings')) pad = 'strings';
  const padT = pad ? T('pad', pad, { stem: 2, gain: fx.has('strings') ? 0.75 : 0.55, rev: 0.35, wide: 1 }) : (mood.wash || fx.has('spatial') ? T('pad', 'glass', { stem: 2, gain: 0.5, rev: 0.4, wide: 1 }) : null);
  const horns = (st.horns || fx.has('horns')) ? T('horns', 'brass', { stem: 2, pan: 0.3, gain: 0.6, rev: 0.2 }) : null;
  let colorI = r.pick(mood.color);
  if (sig && !['theremin', 'robot'].includes(sig)) colorI = sig;
  if (colorI === 'cowbell') colorI = 'clav';
  const color = T('color', colorI, { stem: 2, pan: -0.4, gain: 0.42, rev: 0.3, del: 0.2 });
  const leadLo = { guitar: 62, sax: 60, trumpet: 64, flute: 72, whistle: 76, theremin: 70, talk: 50, fiddle: 67, harmonica: 67, supersaw: 67, moog: 64, square: 67 }[leadI] ?? (r.chance(0.5) ? 57 : 62);
  const lead = T('lead', leadI, { lead: true, stem: 0, gain: (0.95 + voiceAmt * 0.25) * (leadI === 'talk' ? 0.8 : 1), rev: 0.22, del: 0.12 });
  const lead2 = chLead !== leadI ? T('lead2', chLead, { lead: true, stem: 0, gain: 1.05, rev: 0.25, del: 0.14 }) : lead;
  const harm = (fx.has('harmony') || voiceAmt > 0.9) && !['talk'].includes(chLead) ? T('harm', chLead === 'guitar' ? 'guitar' : chLead, { lead: true, stem: 2, gain: 0.5, pan: 0.35, rev: 0.3 }) : null;
  const fuzzT = fx.has('fuzz') && !dbl ? T('fuzz', 'fuzz', { stem: 2, pan: 0.5, gain: 0.4, rev: 0.1 }) : null;

  // ---- harmony helpers
  const near = (pc, lo) => lo + ((((pc - lo) % 12) + 12) % 12);
  const inScale = m => scale.includes((((m - tonic) % 12) + 12) % 12);
  const scaleNotes = []; for (let m = 24; m < 108; m++) if (inScale(m)) scaleNotes.push(m);
  const idxOf = m => { let bi = 0; for (let i = 0; i < scaleNotes.length; i++) if (Math.abs(scaleNotes[i] - m) < Math.abs(scaleNotes[bi] - m)) bi = i; return bi; };
  const chordPcs = ch => ch.iv.map(i => (tonic + ch.r + i) % 12);
  const snapChord = (m, ch) => { const pcs = chordPcs(ch); for (let k = 0; k < 6; k++) { if (pcs.includes((m - k + 120) % 12)) return m - k; if (pcs.includes((m + k) % 12)) return m + k; } return m; };
  let lastVoicing = null;
  const voicing = (ch, center = 60) => {
    let ivs = st.ext && ch.iv.length === 4 ? ch.iv.slice(1) : ch.iv;
    if (ch.iv.length === 5) ivs = [ch.iv[1], ch.iv[2], ch.iv[3], ch.iv[4]];
    let best = null, bc = 1e9;
    for (let inv = 0; inv < ivs.length; inv++) for (const base of [center - 12, center - 5, center]) {
      const v = []; let prev = near(tonic + ch.r + ivs[inv], base);
      v.push(prev);
      for (let k = 1; k < ivs.length; k++) { prev = near(tonic + ch.r + ivs[(inv + k) % ivs.length], prev + 1); v.push(prev); }
      const mid = (v[0] + v[v.length - 1]) / 2;
      const cost = Math.abs(mid - center) + (lastVoicing ? v.reduce((a, n, i) => a + Math.abs(n - (lastVoicing[i] ?? n)), 0) * 0.7 : 0);
      if (cost < bc) { bc = cost; best = v; }
    }
    return (lastVoicing = best);
  };

  // ---- melody writing
  const pickR = mood.dens < 0 && !['rap', 'swing'].includes(st.rhy[0]) && r.chance(0.6) ? 'long' : mood.dens > 0 && st.rhy[0] === 'lilt' ? 'even' : r.pick(st.rhy);
  const chR = st.chRhy ?? (mood.soft && r.chance(0.5) ? 'long' : r.pick(st.rhy));
  const rhyFor = sec => RHY[sec === 'c' ? chR : pickR];
  // Melodies: a motif fixes rhythm and a contour in scale steps. Strong notes land on
  // chord tones near the contour; weak notes walk between them.
  const SHAPES = { arch: [0, 1, 2, 3, 2, 1, 0, -1], rise: [0, 1, 2, 2, 3, 4, 5, 5], fall: [4, 3, 2, 2, 1, 0, -1, -1], hook: [0, 2, 1, 3, 2, 0, 1, 0], call: [2, 2, 4, 3, 2, 1, 2, 0], leap: [0, 4, 3, 2, 3, 1, 0, 1], wave: [0, 2, 1, 3, 2, 4, 3, 2], sigh: [3, 2, 3, 1, 2, 0, 1, -1] };
  const tonesNear = (ch, lo, hi) => { const pcs = chordPcs(ch).slice(0, ch.iv.length > 3 && !st.ext ? 3 : 4); if (ch.q === '5') pcs.push((tonic + ch.r + (scale[2] === 3 ? 3 : 4)) % 12); const o = []; for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) o.push(m); return o; };
  const nearest = (list, m, avoid) => { let best = list[0], bd = 1e9; for (const x of list) { const d = Math.abs(x - m) + (x === avoid ? 2.5 : 0); if (d < bd) { bd = d; best = x; } } return best ?? m; };
  const stepFrom = (m, k) => scaleNotes[clamp(idxOf(m) + k, 0, scaleNotes.length - 1)];
  function writeSection(prog, bars, sec, lo) {
    const out = [], rap = leadI === 'talk' && sec === 'v';
    const chAt = (b, s) => { const chs = prog[b % prog.length]; return chs[Math.min(chs.length - 1, Math.floor(s / (16 / chs.length)))]; };
    if (rap) {
      const A = r.pick(RHY.rap), Bc = r.pick(RHY.rap), base = near(tonic, 47);
      for (let b = 0; b < bars; b++) (b % 2 ? (b % 4 === 3 ? r.pick(RHY.rap) : Bc) : A).forEach(([s, l], i) => out.push({ s: b * 16 + s, l, m: base + [0, 2, 0, 3, 2, 0, -2, 0, 4, 2][(i + b * 3) % 10] - (i > 5 ? 2 : 0), v: s % 4 === 0 ? 1 : 0.8 }));
      return out;
    }
    const pool = rhyFor(sec), names = Object.keys(SHAPES);
    const mk = () => ({ cell: r.pick(pool), shape: SHAPES[r.pick(names)] });
    const A = mk(); let Bm = mk(); if (Bm.cell === A.cell) Bm = mk();
    const cad = r.pick(CADENCE), plan = r.pick([[A, A, Bm], [A, Bm, A], [A, A, A], [A, Bm, Bm]]);
    const answer = r.pick([1, -1, 2, 0]), lift = r.pick([1, 2, 2, 3]);
    const floor = lo - 2, ceil = lo + 17;
    const home = nearest(scaleNotes.filter(m => m >= lo && m <= lo + 12), lo + (sec === 'c' ? 8 : 4) + Math.round(mood.lift / 2));
    let prev = home;
    for (let b = 0; b < bars; b++) {
      const k = b % 4, second = b >= 4;
      if (k < 3) {
        const mo = plan[k], off = k === 0 ? 0 : k === 1 ? (plan[1] === A ? answer : 1) : lift + (second ? 1 : 0);
        const anchor = nearest(tonesNear(chAt(b, mo.cell[0][0]), floor, ceil - 5), stepFrom(home, off - Math.round(mo.shape[0] / 2)));
        const base = anchor;
        mo.cell.forEach(([s, l], i) => {
          const ch = chAt(b, s), want = clamp(stepFrom(base, mo.shape[i] - mo.shape[0]), floor, ceil);
          const strong = i === 0 || s % 8 === 0 || l >= 4 || (s % 4 === 0 && l >= 2 && i % 2 === 0);
          let m;
          if (strong) m = nearest(tonesNear(ch, floor, ceil), want, i > 0 && mo.shape[i] !== mo.shape[i - 1] ? prev : -1);
          else { const dir = Math.sign(want - prev) || (i % 2 ? 1 : -1); m = Math.abs(want - prev) > 4 ? stepFrom(prev, dir * 2) : want === prev ? stepFrom(prev, dir) : want; if (m > ceil || m < floor) m = stepFrom(prev, -dir); }
          // Outside-the-chord semitone clashes on held notes get nudged.
          if (!strong && l >= 3 && chordPcs(ch).some(pc => (m - pc + 12) % 12 === 1)) m = nearest(tonesNear(ch, floor, ceil), m);
          out.push({ s: b * 16 + s, l, m, v: strong ? 0.95 : 0.78 }); prev = m;
        });
      } else {
        const fin = chAt(b, cad[cad.length - 1][0]), tones = tonesNear(fin, floor, ceil);
        const rootPc = (tonic + fin.r) % 12, last = b + 4 >= bars || sec === 'v' && bars <= 4;
        const rest = last ? tones.filter(m => m % 12 === rootPc || m % 12 === tonic) : tones;
        const goal = nearest(rest.length ? rest : tones, clamp(prev - 3, floor + 2, home + 4));
        const n = cad.length;
        cad.forEach(([s, l], i) => {
          const left = n - 1 - i; let m = left ? stepFrom(goal, left + (i === 0 && n > 2 ? 1 : 0)) : goal;
          if (left && (s % 8 === 0 || l >= 6)) m = nearest(tonesNear(chAt(b, s), floor, ceil), m, goal);
          out.push({ s: b * 16 + s, l: left ? l : Math.min(l, 10), m, v: 0.85 }); prev = m;
        });
      }
    }
    return out;
  }
  const vBars = Math.max(4, ...form.filter(f => f[0] === 'v').map(f => f[1])), cBars = Math.max(4, ...form.filter(f => f[0] === 'c').map(f => f[1]));
  const melV = writeSection(verse, vBars, 'v', leadLo);
  const lo2 = lead2 === lead ? leadLo : ({ voice: 60, robot: 60, guitar: 62 }[chLead] ?? 62);
  const melC = writeSection(chorus, cBars, 'c', lo2);

  // ---- arrange
  const kitMap = name => {
    if (fx.has('machine') || (gid === 'pop' && era >= 2)) {
      if (!['jazz', 'folk', 'metal', 'punk', 'country'].includes(gid) || fx.has('machine')) return { kick: era >= 4 || gid === 'hiphop' ? 'kick808' : 'kick909', kickSoft: 'kick', snare: 'snare808', snareTight: 'snare808', rim: 'rim' }[name] ?? name;
    }
    return name;
  };
  const drumName = n => { let o = kitMap(n); if (fx.has('gated') && o.startsWith('snare')) o = 'snareGated'; if (o === 'kick808' && gid !== 'hiphop') o = 'kick909'; return o; };
  const sections = [];
  let bar = 0;
  const swing = trap ? 0 : st.swing;
  const hornFig = r.pick([[[0, 2], [3, 2], [6, 4]], [[6, 2], [8, 4]], [[10, 2], [12, 2], [14, 2]], [[0, 6], [14, 2]]]);
  const arpPat = r.pick([[0, 1, 2, 3, 2, 1, 0, 1], [0, 2, 1, 3, 0, 2, 1, 3], [0, 1, 2, 1, 0, 1, 2, 3], [0, 2, 3, 2, 1, 2, 3, 2]]);

  form.forEach(([sec, len], si) => {
    const prog = sec === 'c' ? chorus : verse;
    const isC = sec === 'c', isIn = sec === 'in', isOut = sec === 'out';
    sections.push({ sec, bar, len });
    const energy = isC ? 1 : isIn ? 0.7 : 0.82;
    for (let b = 0; b < len; b++) {
      const s0 = (bar + b) * 16, chs = prog[b % prog.length], span = 16 / chs.length;
      const nextCh = prog[(b + 1) % prog.length][0];
      const chAt = s => chs[Math.min(chs.length - 1, Math.floor(s / span))];
      const fillBar = b === len - 1 && !isOut && si < form.length - 1;

      // drums
      const grid = DR[isC ? drC : drV];
      const sparseIntro = isIn && !['house', 'disco', 'funk', 'hiphop'].includes(gid);
      for (const [dn, pat] of Object.entries(grid)) {
        if (sparseIntro && !(dn.startsWith('hat') || dn === 'shaker' || dn === 'ride' || dn === 'kick' && gid !== 'folk')) continue;
        if (!isC && groove < 0.3 && ['tamb', 'shaker', 'clap', 'rim'].includes(dn) && Object.keys(grid).length > 3) continue;
        for (let s = 0; s < 16; s++) {
          const ch = pat[s]; if (ch === '.') continue;
          if (fillBar && s >= 12 && !['house', 'jazz', 'reggae'].includes(gid)) continue;
          if (isOut && s > 0) continue;
          let v = ch === 'X' ? 1 : ch === 'x' ? 0.8 : 0.4;
          if (dn === 'crash' && gid !== 'metal' && gid !== 'punk') v = 0.5;
          N(drums, s0 + s, 2, drumName(dn), v * (dn.includes('hat') || dn === 'crash' && pat.indexOf('x', 1) > 0 ? 0.55 : 1) * (0.75 + energy * 0.25));
        }
      }
      if (fillBar && !['jazz', 'reggae', 'folk'].includes(gid)) {
        if (['house', 'disco', 'synth', 'pop'].includes(gid) || trap) for (let s = 8; s < 16; s += s < 12 ? 2 : 1) N(drums, s0 + s, 1, drumName(trap ? 'clap' : 'snare'), 0.35 + (s - 8) * 0.08);
        else [['snare', 12], ['tomHi', 13], ['tomMid', 14], ['tomLo', 15]].forEach(([n, s]) => N(drums, s0 + s, 1, drumName(n), 0.85));
      }
      if (isC && b % 4 === 0 && !['jazz', 'reggae', 'folk', 'hiphop'].includes(gid)) N(drums, s0, 8, 'crash', 0.5);
      if (groove > 0.6 && isC && !grid.shaker && !grid.tamb && gid !== 'metal') for (let s = 2; s < 16; s += 4) N(drums, s0 + s, 1, gid === 'funk' || gid === 'reggae' ? 'conga' : 'tamb', 0.35);
      if (th.mood === 5 && isC && ['funk', 'disco', 'rock', 'hiphop'].includes(gid)) for (const s of [0, 6, 10]) N(drums, s0 + s, 1, 'cowbell', 0.25);
      if ((gid === 'hiphop' || fx.has('sampler')) && b % 4 === 3 && !trap) N(drums, s0 + 14, 2, 'scratch', 0.5);

      // bass
      if (!(isIn && (gid === 'house' || (sparseIntro && gid !== 'reggae' && gid !== 'jazz')))) {
        const fig = BASS[isC && gid === 'rock' && !mood.soft ? 'root8' : bassFig];
        fig.forEach(([s, l, iv], i) => {
          if (isOut && s > 0) return;
          const ch = chAt(s), root = near(tonic + ch.r, gid === 'metal' ? 28 + 5 : 33);
          const third = ch.iv[1] === 3 ? 3 : ch.iv[1] === 4 ? 4 : 7;
          let m;
          if (iv === 'c') { const nr = near(tonic + nextCh.r, 33); m = nr === root ? root + 7 : nr + (nr > root ? -1 : 2); if (gid !== 'jazz' && !inScale(m)) m = scaleNotes[idxOf(m)]; }
          else if (iv === 'w') m = root + [0, third, 7, 9][i % 4];
          else m = root + (iv === 4 || iv === 3 ? third : iv === 10 && ch.q === 'M7' ? 11 : iv);
          if (ch.q === '5' && iv === 10) m = root + 12;
          N(bass, s0 + s, isOut ? 16 : l * 0.92, m, (s % 4 === 0 ? 0.95 : 0.8));
        });
      }

      // chords
      const playComp = (tr, [inst, pat, kind], vel) => {
        if (isOut) pat = 'whole';
        chs.forEach((ch, ci) => {
          const off = ci * span;
          if (kind === 'pow' || inst === 'chug' || inst === 'fuzz') {
            const root = near(tonic + ch.r, 40);
            for (const [s, l] of C[pat] ?? C.e) if (s >= off && s < off + span) N(tr, s0 + s, Math.min(l, off + span - s), root, vel * (s % 4 ? 0.8 : 1));
            if (span < 16 && !(C[pat] ?? C.e).some(([s]) => s === off)) N(tr, s0 + off, span, root, vel);
            return;
          }
          const v = voicing(ch, inst === 'piano' ? 62 : 60);
          if (pat.startsWith('arp')) {
            const stepN = pat === 'arp16' ? 1 : pat === 'arpq' ? 4 : 2;
            const ext = [...v, v[0] + 12, v[1] + 12];
            for (let s = 0, i = 0; s < span; s += stepN, i++) N(tr, s0 + off + s, stepN * 1.8, ext[arpPat[i % 8] % ext.length] + (inst === 'arp' || inst === 'pluck' ? 12 : 0), vel * (i % 2 ? 0.7 : 0.9));
            return;
          }
          let hits = C[pat].filter(([s]) => s >= off && s < off + span);
          if (span < 16 && (!hits.length || hits[0][0] > off + 3) && !pat.startsWith('skank')) hits = [[off, Math.min(span, 6)], ...hits];
          for (const [s, l] of hits) {
            const strum = ['acoustic', 'nylon', 'clean', 'twang'].includes(inst);
            const up = strum && s % 4 === 2;
            (up ? [...v].reverse().slice(0, 3) : v).forEach((m, k) => N(tr, s0 + s + (strum ? k * 0.12 : 0), Math.min(l, off + span - s + 2) * (pat === 'whole' ? 1 : 0.95), m, vel * (up ? 0.7 : 1)));
            if (inst === 'piano' && s === off && !isIn) N(tr, s0 + s, Math.min(span, 8), near(tonic + ch.r, 43), vel * 0.8);
          }
        });
      };
      if (isC && chordsC) { playComp(chordsC, st.chComp ?? ['crunch', 'half', 'pow'], 0.9); if (dbl) playComp(dbl, ['dist', 'e', 'pow'], 0.7); else playComp(chords, comp, 0.6); }
      else { playComp(chords, comp, energy); if (dbl && !isIn) playComp(dbl, comp, energy * 0.9); }
      if (second && (isC || (wantLayers > 0.6 && b >= 0) || isIn && gid === 'synth')) playComp(second, comp2[0] === 'chug' ? ['chug', 'e', 'pow'] : comp2, 0.75);
      if (fuzzT && isC) playComp(fuzzT, ['fuzz', 'half', 'pow'], 0.8);
      if (padT && (isC || fx.has('strings') || ['synth', 'house'].includes(gid) || mood.wash || b >= 2 && wantLayers > 0.5)) chs.forEach((ch, ci) => voicing(ch, 64).slice(0, 3).forEach(m => N(padT, s0 + ci * span, span, m, 0.7)));
      if (horns && ((isC && b % 2 === (gid === 'funk' ? 0 : 1)) || (isC && gid === 'funk') || (!isC && !isIn && b % 4 === 3))) {
        const fig = !isC ? [[8, 2], [10, 2], [12, 4]] : hornFig;
        for (const [s, l] of fig) voicing(chAt(s), 67).slice(-3).forEach(m => N(horns, s0 + s, l, m, 0.85));
      }
      // signature colour: answers in the gaps
      if (!isIn || b === len - 1) {
        const ch = chAt(8), v = voicing(ch, 76);
        if (['glass', 'choir', 'organ2', 'strings'].includes(colorI)) { if (isC || isIn) v.slice(0, 2).forEach(m => N(color, s0, 16, m - 12, 0.6)); }
        else if (colorI === 'brass' || colorI === 'stab' || colorI === 'clav') { if (b % 2 === 1 && !horns) for (const s of [10, 12]) voicing(chAt(s), 66).forEach(m => N(color, s0 + s, 2, m, 0.7)); }
        else if (b % 2 === 1 || isIn || mood.wash) [0, 1, 2, 1].forEach((k, i) => { if (i < 3 || isC) N(color, s0 + 8 + i * 2, 3, v[k % v.length] + (i === 3 ? 12 : 0), 0.6); });
      }
    }
    // melody
    if (sec === 'v' || sec === 'c') {
      const mel = isC ? melC : melV, tr = isC ? lead2 : lead;
      for (const n of mel) if (n.s < len * 16) {
        let m = n.m;
        if (slop > 0.2 && r.chance(slop * 0.18)) m += r.chance(0.5) ? 1 : -1;
        N(tr, bar * 16 + n.s, n.l * (tr.inst === 'talk' ? 0.85 : 0.94), m, n.v * (isC ? 1 : 0.9));
        if (harm && isC) { const ch = prog[Math.floor(n.s / 16) % 4][0]; let h = scaleNotes[idxOf(n.m) + 2]; if (n.l >= 4) h = snapChord(h + 1, ch); if (h <= n.m + 1) h = n.m + (ch.iv[1] === 3 ? 3 : 4); N(harm, bar * 16 + n.s, n.l * 0.94, h, 0.7); }
      }
    }
    bar += len;
  });

  const stepSec = 60 / bpm / 4;
  const timeOf = s => { // swing delays the off sixteenths or eighths
    const sw8 = gid === 'jazz' || gid === 'country' && swing > 0.1;
    const unit = sw8 ? 2 : 1, pair = Math.floor(s / (unit * 2)) * unit * 2, ph = (s - pair) / (unit * 2);
    const mid = 0.5 + swing * 0.5;
    const w = ph < 0.5 ? ph * 2 * mid : mid + (ph - 0.5) * 2 * (1 - mid);
    return (pair + w * unit * 2) * stepSec;
  };
  const human = ['house', 'synth'].includes(gid) ? 0.002 : 0.006;
  for (const t of tracks) {
    t.notes = t.notes.map(n => {
      const jit = (r() - 0.5) * 2 * (human + slop * 0.03) * (t.name === 'drums' && n.s % 4 === 0 ? 0.3 : 1);
      const at = Math.max(0, timeOf(n.s) + jit + 0.02);
      return { t: at, d: Math.max(0.04, timeOf(n.s + n.l) - timeOf(n.s)), m: n.m, v: clamp(n.v * (1 + (r() - 0.5) * (0.12 + slop * 0.5)), 0.05, 1.2), s: n.s };
    }).sort((a, b) => a.t - b.t);
    if (t.lead) for (let i = 0; i < t.notes.length - 1; i++) { const a = t.notes[i], b = t.notes[i + 1]; if (a.t + a.d > b.t) a.d = Math.max(0.03, b.t - a.t); }
  }
  const names = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  return {
    bpm, key: names[tonic] + (scale[2] === 3 ? ' minor' : ' major'), tonic, scale, bars: bar, dur: bar * 16 * stepSec, stepSec, sections,
    tracks: tracks.filter(t => t.notes.length),
    mix: { space, slop, q, era, gid, reverb: (fx.has('reverb') ? 0.35 : 0) + (mood.wash ? 0.3 : 0) + space * 0.3 + (fx.has('spatial') ? 0.2 : 0), echo: fx.has('echo') || gid === 'reggae' || gid === 'synth' ? 1 : 0.3 + space * 0.4,
      width: (era === 0 && !fx.has('stereo') ? 0.45 : 1) * (fx.has('stereo') ? 1.25 : 1) * (fx.has('spatial') ? 1.4 : 1), pump: fx.has('pump') || st.pump ? (fx.has('pump') ? 0.6 : 0.4) : 0,
      loud: fx.has('loud') ? 1 : 0, vinyl: era === 0 || gid === 'hiphop' && !trap ? 1 : 0, lofi: fx.has('sampler') ? 1 : 0 },
  };
}
