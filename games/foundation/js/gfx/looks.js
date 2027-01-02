// Light, weather and materials of each kind of world, for js/gfx/site.js.

// amb scales the light the sky sheds; night is how far lamps and windows carry.
const SKY = {
  gold: { sky: 'gold', gain: [.8, .74, .72], sun: [1, .68, .4], power: 9, el: 0.36, amb: 0.6, exp: .6, sat: 1.1, night: .35 },
  day: { sky: 'day', gain: [.8, .85, .9], sun: [1, .94, .86], power: 8, el: 0.62, amb: 0.65, exp: .55, sat: 1.05, night: .1 },
  cloud: { sky: 'cloud', gain: [.85, .88, .95], sun: [1, .85, .7], power: 4.5, el: 0.4, amb: 0.75, exp: .68, sat: .95, night: .4 },
  dusk: { sky: 'dusk', gain: [.42, .3, .36], sun: [1, .5, .26], power: 5, el: 0.24, amb: 0.7, exp: 1.0, sat: 1.15, night: .85 },
  mist: { sky: 'mist', gain: [.7, .78, .92], sun: [.95, .97, 1], power: 5, el: 0.45, amb: 0.65, exp: .6, sat: .9, night: .3 },
  night: { sky: 'night', gain: [.035, .05, .1], sun: [.5, .65, 1], power: 1, el: 0.55, amb: 1, exp: 1.5, sat: 1, night: 1, stars: 1 },
  ash: { sky: 'dusk', gain: [.6, .3, .2], sun: [1, .45, .2], power: 6, el: 0.3, amb: 0.7, exp: .9, sat: 1, night: .75 },
  grey: { sky: 'mist', gain: [.42, .47, .56], sun: [.8, .85, 1], power: 2, el: 0.5, amb: 0.8, exp: .9, sat: .6, night: .65 },
  haze: { sky: 'gold', gain: [.95, .78, .62], sun: [1, .76, .5], power: 8.5, el: 0.42, amb: 0.6, exp: .56, sat: 1, night: .2 },
};
export const skyLook = n => SKY[n] || SKY.gold;

export const BIOMES = {
  terra: {
    skies: ['gold', 'day', 'gold', 'dusk'], cap: 230, soil: ['grass', [.09, .13, .04], 4], alt: ['grass', [.16, .15, .06], 6], rock: ['rock', [.24, .22, .2], 9],
    pave: ['paving', [.3, .29, .27]], wall: ['concrete', [.52, .5, .46]], stone: ['blocks', [.5, .45, .37]], roof: [.16, .2, .24], leaf: [.07, .13, .03],
    fog: 0.00066, vol: 0.00064, dust: [.2, .17, .12, .12], wet: 0, motes: { color: [1, .9, .7], size: .025, fall: -.05, wind: [.4, .2], glow: .5, n: .5 },
  },
  ocean: {
    skies: ['dusk', 'gold', 'day', 'night'], soil: ['grass', [.1, .14, .05], 4], alt: ['grass', [.17, .17, .08], 6], rock: ['rock', [.22, .22, .22], 9],
    pave: ['paving', [.36, .36, .35]], wall: ['concrete', [.62, .62, .6]], stone: ['stone', [.5, .5, .48]], roof: [.2, .3, .36], leaf: [.06, .13, .05],
    fog: 0.00054, vol: 0.00056, dust: [.3, .28, .24, .08], wet: .25, water: { deep: [.01, .04, .06], shallow: [.04, .16, .16] }, shore: ['sand', [.36, .31, .23]],
    motes: { color: [.8, .9, 1], size: .02, fall: 0, wind: [.8, .3], glow: .35, n: .4 },
  },
  desert: {
    skies: ['haze', 'gold', 'day', 'dusk'], soil: ['sand', [.45, .3, .17], 6], alt: ['sand', [.36, .22, .13], 9], rock: ['rock', [.4, .25, .15], 10],
    pave: ['stone', [.42, .35, .27]], wall: ['blocks', [.55, .42, .28]], stone: ['blocks', [.5, .37, .25]], roof: [.35, .2, .12], leaf: [.16, .15, .07],
    fog: 0.00084, vol: 0.00088, dust: [.5, .36, .22, .35], wet: 0, motes: { color: [1, .8, .55], size: .03, fall: 0, wind: [3, 1], glow: .35, n: 1 },
  },
  ice: {
    skies: ['mist', 'gold', 'cloud', 'night'], cap: 60, soil: ['snow', [.75, .78, .84], 6], alt: ['ice', [.5, .65, .78], 8], rock: ['rock', [.2, .21, .24], 9],
    pave: ['paving', [.26, .27, .29]], wall: ['concrete', [.4, .42, .45]], stone: ['stone', [.42, .44, .48]], roof: [.14, .16, .2], leaf: [.04, .08, .06],
    fog: 0.00096, vol: 0.00080, dust: [.8, .83, .9, .5], wet: .15, motes: { color: [.9, .95, 1], size: .05, fall: 1.4, wind: [1, .4], glow: 1, n: 2.5, solid: true },
  },
  ember: {
    skies: ['ash', 'ash', 'night'], soil: ['ash', [.09, .075, .07], 6], alt: ['rock', [.13, .1, .09], 7], rock: ['ash', [.12, .1, .095], 10],
    pave: ['paving', [.16, .15, .15]], wall: ['concrete', [.24, .22, .21]], stone: ['blocks', [.22, .19, .17]], roof: [.1, .09, .09], leaf: [.08, .06, .05],
    fog: 0.00108, vol: 0.00104, dust: [.12, .11, .1, .45], wet: 0, water: { deep: [1, .18, .02], shallow: [1, .6, .15], lava: true }, shore: ['ash', [.05, .04, .04]],
    motes: { color: [1, .45, .12], size: .035, fall: -.8, wind: [.8, .3], glow: 4, n: 1.2 },
  },
  city: {
    skies: ['dusk', 'cloud', 'gold', 'night'], soil: ['paving', [.25, .25, .26], 8], alt: ['paving', [.2, .2, .21], 8], rock: ['concrete', [.3, .3, .3], 8],
    pave: ['paving', [.27, .27, .28]], wall: ['concrete', [.46, .46, .47]], stone: ['stone', [.5, .49, .47]], roof: [.3, .3, .32], leaf: [.07, .13, .04],
    fog: 0.00078, vol: 0.00072, dust: [.2, .2, .2, .1], wet: .3, motes: { color: [1, .9, .8], size: .02, fall: 0, wind: [.3, .1], glow: .3, n: .3 },
  },
};

export const layersFor = B => [...new Set(['hull', 'trim', 'cloth', 'leaf', 'ice', 'concrete', 'paving', 'rock', ...(B.wall[0] === 'blocks' || B.stone[0] === 'blocks' ? ['stone'] : []), B.soil[0], B.alt[0], B.rock[0], B.pave[0], B.wall[0], B.stone[0], ...(B.shore ? [B.shore[0]] : [])])];
