// Which pack dresses each kind of crowd, the colours they wear and what they do in each mood.

const pal = s => s.trim().split(/\s+/).map(t => { const [a, b, c] = t.split('/'); return { a: '#' + a, b: '#' + b, c: '#' + c }; });
export const PALETTES = {
  // Dyed wool and linen of a market day: madder, woad, weld and walnut, with a few brighter coats.
  common: pal(`9a4a36/d8cbb0/5a4632  5a7448/d6cab0/6a4a30  4a6488/d4cab2/5e4a38  b88a3a/dccfb4/5a4a34  7e5272/d4c6b8/4e4048  3e7270/d4c8ae/6a5040
               a8663a/d8c6a6/4e4a3a  7c8444/d8ccae/6a4434  665e8e/d0c6ba/54463c  8e3e48/d8c6ae/4a4a58  8a6a4a/cfc2a6/4a5040  6a7a8a/d8ccb4/6a4a3a`),
  trade: pal(`7a5a3e/cfc2a6/4e463a  6a6a58/c8bca4/5a4636  8a6a48/b8b0a0/4a4a50  5e6a6a/d0c4aa/5a4a3a  a89878/9aa4a8/5a4a3a  6e4a3a/b8a888/44443c`),
  noble: pal(`8a5a2e/dccfb2/5a4630  3e6e5c/d8ceb4/3e4a3a  8e4a5e/dccabc/4e3a44  42588a/d2ccbc/3a3e54  a8843a/e0d4b8/6a4a2c  6a7e40/dcd2b4/52482e  94483a/dccaae/4e3428  64508a/d6ccd0/40384e`),
  parti: pal(`9a3a34/d8b050/5a3a30  34508a/d8c8a0/3a3a50  3a6a48/d0a848/4a3a2a  6a3a78/c8b8a0/40344a  b0602e/e0d0b0/5a3a2a  2e6a78/d88a50/34404a`),
  robe: pal(`7a5c44/c8b890/6e5440  6e6c70/c8b890/64626a  8a7a5c/c8b890/7e6e54  a89a80/c8b890/9a8c74`),
  jewel: pal(`9a1e36/e4d4b4/d8ccb0  24448e/d8c8a0/d0c4a8  1f7a50/e2d2aa/4a3a2a  6a2a86/d6c4d6/d6cab8  c08a24/eadcc0/5e3a24  16788a/dcd4c4/d0c8b8  b83a6a/ead0c8/e0d0b8  3e3458/c8b890/6e6480  c8502a/ead8b8/e0d4bc`),
  court: pal(`8a1e30/d8b060/3a2a40  26407e/d8c8a8/7a2a3a  24684a/d8b868/5a2a4a  5e2a78/d0b8d0/2e4a6a  b07a28/7a2a30/3a4a6a  1e6a7a/e0c890/6a2a4a  a83a5e/e8c8a0/3a5a5a  d8ccb4/b08a40/7a2a3a`),
  pastel: pal(`d88aa0/f0e4dc/e8dcc8  8ab0d8/f0ece0/d8d0c0  a8c890/f0e8d0/d8ccb0  c0a0d8/f0e6ec/e0d8c8  e8c070/f4ead4/e4d8c0  80c0b8/f0ece0/d8d0c0`),
  earth: pal(`6e6a48/5a4a36/5a4e3e  7a6448/4e4a36/4a4036  5e6448/6a5038/5e5444  84765a/5a3e30/46443a  6a5a50/56583e/54483a  7a5a40/4a4436/50463a`),
  rogue: pal(`4a3a30/7a2a2a/8a2a2a  3a3a44/2e3e6a/6a5a2a  5a3a2a/3a5a4a/3a5a4a  4e4034/6a5a3a/5a2e4a`),
  witch: pal(`3a3040/6a5a70/2a2630  3a4030/5a6a50/2a2e26  4a2e30/7a5a50/30222a`),
  works: pal(`4e5e7c/6a5040/4a3e48  56607a/5a4a40/3e3a44  46586a/7a5a48/4a4048  5a5e74/6a5444/403c46`),
  bright: pal(`c83a3a/f0e0b0/2e5aa8  2e6ab8/f0d060/d04a3a  e0a020/f4ecd8/3a8a4a  8a3aa0/f0d8e0/e0b030`),
};
export const FOLK = {
  witch: [['#a8a880', '#2a2624'], ['#b8a48c', '#8a8680'], ['#b0a488', '#6a2a1a']],
};

// pack: file in assets/folk/crowd. h: typical height. gap: personal space in metres.
export const KINDS = {
  town: { pack: 'town', h: 1.72, gap: 0.62, folk: 'any', pal: 'common' },
  gala: { pack: 'gala', h: 1.72, gap: 0.78, folk: 'any', pal: 'jewel', fine: true },
  elves: { pack: 'works', h: 1.25, gap: 0.7, folk: 'elves', pal: 'works', work: true },
  workers: { pack: 'works', h: 1.25, gap: 0.7, folk: 'elves', pal: 'works', work: true },
  mob: { pack: 'rough', h: 1.75, gap: 0.75, folk: 'rustic', pal: 'earth', rough: true },
  guards: { pack: 'rough', h: 1.9, gap: 0.9, folk: 'any', pal: 'jewel', still: true },
  tavern: { pack: 'rough', h: 1.75, gap: 0.8, folk: 'rustic', pal: 'rogue', rough: true },
};

// Clips per mood, with weights. Missing clips are skipped.
const W = s => s.trim().split(/\s+/).map(t => { const [n, w] = t.split(':'); return [n, w ? +w : 1]; });
export const ACTS = {
  idle: W('idle:3 idle2:3 fidget:1 fidget2:1 fidget3:0.7 crossed:1.5 hips:1.5 clasp:1.5 look:1.5 chat:1 chat2:1 chat3:0.7 listen:1.5 gossip:0.7 drink:3 laugh:0.4'),
  back: W('idle:2 idle2:2 peer:3 look:1.5 crossed:1 gossip:1 chat:1 drink:2'),
  uneasy: W('uneasy:4 fret:3 crossed:2.5 gossip:2 gasp3:0.5 idle:1 clasp:1'),
  chat: W('chat:3 chat2:3 chat3:3 gossip:1 drink:1 laugh:0.7'),
  listen: W('listen:4 idle:1 idle2:1 crossed:1 drink:1.5 laugh:0.6'),
  work: W('work:4 work2:4 inspect:0.6 idle:0.3 chat:0.3'),
  taste: W('inspect:4 idle:0.6 look:0.5'),
  gauge: W('gauge:5 idle:0.4 look:0.4'),
  guard: W('guard:6 idle:1'),
  walk: W('walk:3 walk2:1 walk3:2'),
  cheer: W('cheer:3 cheer2:3 wave:3 wave2:2 hooray:1.5 swoon:1.5 jump:1.2 call:1.2 clap3:1 clap:0.6'),
  cheerFar: W('idle:1 wave:3 wave2:1.5 clap:2 peer:1.5 cheer2:1.5 cheer:0.7 look:0.5'),
  cheerFine: W('wave:3 wave2:1.5 clap:2 clap3:2 swoon:2 cheer2:1 cheer:0.7 hooray:0.5 call:0.5'),
  cheerRough: W('shake:4 cheer2:4 cheer:3 hooray:1'),
  gasp: W('gasp:3 gasp2:3 gasp3:3 gasp4:1.5 cower:1'),
  dance: W('dance:3 dance2:2 dance3:3 dance4:2 dance5:1.5 dance6:2 sway:2.5'),
  panic: W('panic:3 panic2:2'),
  applaud: W('clap:4 clap2:3 clap3:1.5'),
  bow: W('bow:1'),
  run: W('run:1'),
  runcheer: W('runcheer:3 run:1'),
};
// Tools that appear only while their clip plays.
export const TOOLS = { hammer: 1, stir: 1, ladle: 1 };
// Music under which onlookers grow wary.
export const TENSE = /awkward|tension|showdown|rampage|siege|sorrow|fight|escape/;

// Where the film packs people in. Multiplies the count asked for, before the tier scales it.
export const PACKED = { arrival: 2.6, impostor: 2.2, 'red-carpet': 2, siege: 1.8, showdown: 1.7, midnight: 1.7, fiesta: 1.6, factory: 1.5, heist: 1.3, tea: 1.5 };
