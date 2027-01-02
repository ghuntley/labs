// Which pack dresses each kind of crowd, the colours they wear and what they do in each mood.

const pal = s => s.trim().split(/\s+/).map(t => { const [a, b, c] = t.split('/'); return { a: '#' + a, b: '#' + b, c: '#' + c }; });
export const PALETTES = {
  // Fair-day colours of Far Far Away: warm, saturated, a little storybook.
  common: pal(`a8452f/dccfb0/5a4632  4f7a4a/d8ccb0/6a4a30  3f6a94/d6ccb4/5e4a38  c08a2e/e0d4b8/5a4a34  8a4a78/d8c8c0/4e4048  2f7a78/d8ccb0/6a5040
               b8642a/dcc8a4/4e4a3a  7a8a3a/dcd0b0/6a4434  6a5a9a/d4c8c0/54463c  9a3a4a/dccab0/4a4a58`),
  noble: pal(`8a5a2e/e0d2b4/5a4630  3e7a62/dcd2b8/3e4a3a  9a4a62/e2d0c0/4e3a44  3e5a96/d6d0c0/3a3e54  b88a34/e6dabe/6a4a2c  6e8a3a/e0d6b8/52482e  a04a34/e2d0b0/4e3428  6a4a8a/dcd0d4/40384e`),
  jewel: pal(`9a1e36/e4d4b4/d8ccb0  24448e/d8c8a0/d0c4a8  1f7a50/e2d2aa/4a3a2a  6a2a86/d6c4d6/d6cab8  c08a24/eadcc0/5e3a24  16788a/dcd4c4/d0c8b8  b83a6a/ead0c8/e0d0b8  3e3458/c8b890/6e6480  c8502a/ead8b8/e0d4bc`),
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
  idle: W('idle:3 idle2:3 crossed:1.5 hips:1.5 clasp:1.5 look:1.5 chat:1 chat2:1 listen:1.5 gossip:0.7 drink:3 guard:6'),
  chat: W('chat:3 chat2:3 gossip:1 drink:1'),
  listen: W('listen:4 idle:1 idle2:1 crossed:1 drink:1.5'),
  work: W('work:4 work2:4 stir:1 hammer:1 inspect:1.5 idle:0.5 chat:0.4'),
  guard: W('guard:6 idle:1'),
  walk: W('walk:3 walk2:1'),
  cheer: W('cheer:3 cheer2:3 wave:3 wave2:2 hooray:1.5 swoon:1.5 clap3:1 clap:0.6'),
  cheerFine: W('wave:3 wave2:1.5 clap:2 clap3:2 swoon:2 cheer2:1 cheer:0.7 hooray:0.5'),
  cheerRough: W('cheer2:4 cheer:3 hooray:1'),
  gasp: W('gasp:3 gasp2:3 gasp3:3 gasp4:1.5'),
  dance: W('dance:3 dance2:2 dance3:3 dance4:2 dance5:1.5 dance6:2'),
  waltz: W('waltz:1'),
  panic: W('panic:3 panic2:2'),
  applaud: W('clap:4 clap2:3 clap3:1.5'),
  bow: W('bow:1'),
  run: W('run:1'),
  runcheer: W('runcheer:3 run:1'),
};

// Where the film packs people in. Multiplies the count asked for, before the tier scales it.
export const PACKED = { arrival: 2.6, impostor: 2.2, 'red-carpet': 2, siege: 1.8, showdown: 1.7, midnight: 1.7, fiesta: 1.6, factory: 1.5, heist: 1.3, tea: 1.5 };
