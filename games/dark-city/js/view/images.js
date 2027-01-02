// Photographs, prints and drawings that replace the painted pictures of art.js.
// kind: 'path under assets/' or [paths] chosen by seed, or { src, tall, wide, seen, fit, over(ctx, w, h, rand) }.
// Built by tests/dark-city/pictures/.
const f = n => `pictures/${n}.webp`;
const many = (n, k) => Array.from({ length: k }, (_, i) => f(n + i));

export default {
  postcard: f('postcard'),
  cardback: f('cardback'),
  directory: f('directory'),
  letter: { tall: many('letter', 4), wide: f('ledger'), seen: f('letter0') },
  print: f('print'),
  fingers: f('fingers'),
  card: 'act1/card.webp',
  news: many('news', 4),
  map: f('transit'),
  citymap: f('citymap'),
  drawing: f('drawing'),
  guideCover: f('guidecover'),
  blank: f('blank'),
  guide: { wide: many('guide', 3), tall: many('page', 6), seen: f('guide0') },
  scrawl: many('scrawl', 3),
  spiral: f('spiral'),
  chalk: f('chalk'),
  neptune: f('neptune'),
  board: { src: f('board'), seen: f('files') },
  painting: { src: many('painting', 7), tall: [f('painting6'), f('painting4')] },
  window: { tall: [f('window0'), f('window1')], wide: f('window2') },

  emma: f('emma'),
  may: f('may'),
  couple: { tall: f('couple'), wide: f('couplew'), seen: f('couplev') },
  portrait: { src: [0, 1, 2, 4, 5, 7, 3, 6].map(i => f('portrait' + i)), seen: f('may') },
  beach: { src: f('slideBeach'), tall: f('beach2'), seen: [f('beach'), f('beach2')] },
  slideBoy: { src: f('slideBoy'), seen: f('boy') },
  slideSign: f('slideSign'), slideBook: f('slideBook'), slideBoat: f('slideBoat'), slideFamily: f('slideFamily'), slideMother: f('slideMother'), slideScar: f('slideScar'),
  fire: f('fire'), ferry: f('ferry'), knife: f('knife'),
  shadowKiss: [f('kiss'), f('meet')],
};
