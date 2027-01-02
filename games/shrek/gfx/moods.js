// Lighting moods. Colours are sRGB hex. Sky and fog colours are close to what reaches the screen.
// sun: [elevation°, azimuth°, colour, intensity]   azimuth 0 puts the sun toward +Z, 90 toward +X.
// sky: [zenith, horizon, glow around the sun]      amb: [sky fill, ground bounce, strength]
// fog: [colour, density per metre, height falloff]  clouds: [cover, lit, shade]

const DAY = {
  sun: [48, 140, '#fff0d8', 3.2], sky: ['#3d62b8', '#a9c2e4', '#fff0d0'], amb: ['#a8c0e8', '#6a5a3a', 1.0], hdri: 'meadow', hdriMix: .5,
  fog: ['#a8bcd4', .0022, .03], fogSun: .5, mist: null, clouds: [.4, '#fff8ee', '#8a96b0'], cirrus: .3,
  exposure: 1, key: .2, ev: [-.6, .6], sat: 1.05, contrast: 1.06, lift: [0, 0, 0], gain: [1, 1, 1], bloom: 1, vignette: .28,
  rim: ['#fff0d8', .5], fill: ['#c8d8f0', .22], vol: .25, dapple: 0, stars: 0, moon: 0, disc: 1, under: null, interior: 0, glow: 1, soft: 1, halo: .5, shadow: 1, wet: 0, rays: 0,
};
const NIGHT = {
  ...DAY, sun: [38, 150, '#8fb4ff', .9], sky: ['#020a1c', '#0c2c48', '#3a6a9a'], amb: ['#4a6ea8', '#1a2030', .55], hdri: 'night', hdriMix: .4,
  fog: ['#0c2034', .006, .05], fogSun: .3, clouds: [.25, '#3a5878', '#08121f'], cirrus: .15,
  exposure: 1.25, key: .07, ev: [-.5, .7], sat: .95, contrast: 1.08, lift: [0, .004, .012], gain: [.96, 1, 1.06], bloom: 1.5, vignette: .4,
  rim: ['#7aa8ff', .9], fill: ['#6a88c0', .16], vol: .35, stars: 1, moon: 1, disc: 0, halo: 1.2, glow: 1.2,
};
const ROOM = {
  ...DAY, sun: [40, 120, '#ffd8a8', 2.2], sky: ['#6a80a0', '#c8c0b0', '#ffe0b0'], amb: ['#b09a80', '#5a4634', .7], hdri: 'hall', hdriMix: .75,
  fog: ['#3a3028', .006, .02], fogSun: .2, clouds: [.3, '#fff8ee', '#8a96b0'],
  exposure: 1.15, key: .13, ev: [-.6, .8], sat: 1.02, contrast: 1.08, bloom: 1.2, vignette: .36,
  rim: ['#ffd8a8', .6], fill: ['#e0c8b0', .2], vol: .6, interior: 1, halo: 1, glow: 1.1,
};
const D = o => ({ ...DAY, ...o }), N = o => ({ ...NIGHT, ...o }), I = o => ({ ...ROOM, ...o });

export const MOODS = {
  neutral: D({ sun: [45, 135, '#fff6ea', 3], amb: ['#c0c8d8', '#605850', 1], hdri: 'studio', hdriMix: .3, sat: 1, contrast: 1 }),
  storybook: D({ sun: [35, 120, '#ffd9a0', 2.6], sky: ['#1a120c', '#3a2a1a', '#c89050'], amb: ['#c8a070', '#4a3020', .6], hdri: 'fire', hdriMix: .6, fog: ['#2a1e14', .01, .05], clouds: [0, '#000000', '#000000'], cirrus: 0, disc: 0, key: .16, gain: [1.06, 1, .9], vignette: .5, interior: 1, vol: .8, sat: 1.05 }),

  swamp_day: D({ sun: [50, 150, '#ffe6b8', 3.8], sky: ['#4e5440', '#8a8468', '#e8d8b0'], amb: ['#7c8470', '#3a3220', .6], hdri: 'swamp', hdriMix: .55,
    fog: ['#4e4c3a', .011, .08], fogSun: .7, mist: ['#5c5a48', .015, 2], clouds: [.3, '#c8c0a0', '#5a5a48'], cirrus: 0,
    key: .08, ev: [-.8, .5], sat: .95, contrast: 1.16, gain: [1.03, 1.01, .94], vignette: .45, rim: ['#ffe0a0', .7], fill: ['#c0c098', .2], vol: .8, dapple: .55 }),
  swamp_dusk: D({ sun: [12, 160, '#ffb870', 3.0], sky: ['#6a6070', '#e0b080', '#ffc080'], amb: ['#8a7880', '#4a3420', .7], hdri: 'dusk', hdriMix: .5,
    fog: ['#a08068', .009, .06], fogSun: 1.2, mist: ['#a08870', .025, 2], clouds: [.4, '#f0a878', '#5a4858'], cirrus: .4,
    key: .14, sat: 1.05, contrast: 1.1, lift: [.008, .002, .004], gain: [1.06, .98, .9], vignette: .4, rim: ['#ffb070', .9], fill: ['#b098a0', .2], vol: 1.1, dapple: .3, bloom: 1.3 }),
  swamp_night: N({ sun: [45, 150, '#7a98c8', .55], sky: ['#03070c', '#0e1a22', '#2a4050'], amb: ['#3e5470', '#141810', .5], fog: ['#0c1418', .012, .06], mist: ['#142028', .03, 2],
    key: .06, stars: .4, moon: .6, clouds: [.2, '#1c2a36', '#05080c'], rim: ['#6a90c8', .8], fill: ['#5870a0', .13], vol: .4, halo: 1.4 }),
  swamp_party: N({ sun: [45, 150, '#8098d0', .5], sky: ['#05070e', '#1a1a24', '#604028'], amb: ['#6a5868', '#3a2410', .6], hdri: 'fire', hdriMix: .35, fog: ['#1c1410', .01, .06], mist: ['#2a1c14', .02, 2],
    key: .08, stars: .6, moon: .6, sat: 1.12, lift: [.006, .002, 0], gain: [1.08, 1, .92], rim: ['#ffb060', .9], fill: ['#e0a070', .16], halo: 1.5, bloom: 1.7 }),
  hearth: I({ sun: [30, 120, '#ffa860', 1.2], sky: ['#0a0c14', '#1a1a20', '#402818'], amb: ['#c08048', '#4a2a14', .5], hdri: 'fire', hdriMix: .8, fog: ['#2a180c', .012, .02],
    key: .09, ev: [-.5, .8], sat: 1.08, contrast: 1.1, gain: [1.08, .98, .86], vignette: .45, rim: ['#ff9a48', .9], fill: ['#e0a068', .16], halo: 1.3, bloom: 1.5, disc: 0, shadow: .8 }),

  forest_day: D({ sun: [48, 140, '#ffe8c8', 4], sky: ['#5878b0', '#b4b8b8', '#fff0d8'], amb: ['#a0a8b0', '#5a4a30', .75], hdri: 'pines', hdriMix: .55,
    fog: ['#6e7070', .006, .04], fogSun: .6, mist: ['#7a7a74', .006, 4], key: .12, ev: [-.8, .7], contrast: 1.12, sat: 1.08, gain: [1.04, 1.01, .95], vol: .6, dapple: .5, rim: ['#fff0d8', .6], fill: ['#d8d0c0', .22], vignette: .38 }),
  forest_gold: D({ sun: [14, 160, '#ffb060', 3.4], sky: ['#7a8098', '#f0b888', '#ffc070'], amb: ['#9088a0', '#5a3c20', .7], hdri: 'golden', hdriMix: .5,
    fog: ['#b08868', .008, .05], fogSun: 1.4, clouds: [.35, '#ffb080', '#6a5870'], cirrus: .5, key: .14, sat: 1.1, contrast: 1.1, gain: [1.07, 1, .9], lift: [.006, .002, .004],
    rim: ['#ffb060', 1.1], fill: ['#c0a0a0', .2], vol: 1.3, dapple: .4, bloom: 1.3, vignette: .38 }),
  forest_night: N({ sun: [50, 150, '#80a8c0', .6], sky: ['#020608', '#0c1818', '#284040'], amb: ['#40605e', '#101810', .5], fog: ['#0c1616', .012, .06], mist: ['#122020', .025, 3],
    key: .06, stars: .5, moon: .5, rim: ['#70a0b0', .8], fill: ['#58807e', .14], dapple: .4, vol: .5, lift: [0, .006, .008] }),

  meadow_day: D({ sun: [52, 140, '#fff0d8', 3.6], sky: ['#3458b4', '#8ca8d8', '#fff4e0'], amb: ['#a0b8f0', '#6a6030', .9], hdri: 'field', clouds: [.25, '#f4f4f4', '#8494b8'], cirrus: .3, fog: ['#8ca4c8', .0012, .02], key: .15, ev: [-.8, .5], sat: 1.15, contrast: 1.12 }),
  sunrise: D({ sun: [16, 200, '#ffe0b8', 3.0], sky: ['#6a88c0', '#e8d8c8', '#fff0d0'], amb: ['#a0b0d0', '#5a5038', .95], hdri: 'dawn', hdriMix: .5,
    fog: ['#b8bcc0', .006, .06], fogSun: 1.3, mist: ['#c8c8c4', .03, 3], clouds: [.3, '#ffe8d0', '#8a90a8'], cirrus: .4, key: .18, sat: 1.0, contrast: 1.04, vol: 1.2, dapple: .3, rim: ['#ffe8c8', .9], bloom: 1.3, rays: .4 }),
  golden: D({ sun: [14, 165, '#ffb868', 3.8], sky: ['#6c80a8', '#e8b080', '#ffc070'], amb: ['#98a0b8', '#6a4a28', .85], hdri: 'golden', hdriMix: .5,
    fog: ['#b89880', .0025, .04], fogSun: 1, clouds: [.4, '#ffb880', '#7a6880'], cirrus: .5, key: .14, ev: [-.8, .5], sat: 1.05, contrast: 1.12, gain: [1.04, 1, .94], rim: ['#ffb060', 1.2], fill: ['#d0a898', .22], vol: .5, bloom: 1.3, rays: .4 }),
  sunset: D({ sun: [6, 170, '#ff9a50', 3.4], sky: ['#5a6c94', '#f0a060', '#ffc050'], amb: ['#9890b0', '#6a4424', .85], hdri: 'sunset', hdriMix: .5,
    fog: ['#b88870', .0025, .04], fogSun: 1.1, clouds: [.5, '#ff9068', '#5a4a70'], cirrus: .7, key: .15, ev: [-.8, .6], sat: 1.08, contrast: 1.1, gain: [1.04, 1, .95], lift: [.006, .002, .006],
    rim: ['#ff9050', 1.4], fill: ['#c0a0b0', .24], vol: .5, bloom: 1.5, rays: .5, vignette: .34 }),
  moonlit: N({}),
  overcast: D({ sun: [40, 140, '#f0ece8', 1.9], sky: ['#7890b8', '#c4c8cc', '#f0ece4'], amb: ['#b8c0cc', '#6a6058', 1.3], hdri: 'overcast', hdriMix: .6,
    fog: ['#b4b8bc', .004, .03], fogSun: .3, clouds: [.7, '#e4e4e4', '#80848c'], key: .2, sat: .95, contrast: 1.04, shadow: .75, soft: 2, vol: .2, disc: .3 }),

  duloc_day: D({ sun: [50, 130, '#fff4e4', 3.6], sky: ['#3c4cae', '#a4b0dc', '#ffffff'], amb: ['#b0b8e8', '#7a6a58', 1.0], hdri: 'clear', clouds: [.35, '#ffffff', '#98a0c8'], cirrus: .2,
    fog: ['#a8b0d4', .0012, .02], key: .22, sat: 1.12, contrast: 1.1, vol: .1, vignette: .24 }),
  duloc_dusk: D({ sun: [7, 160, '#ff9a58', 3.0], sky: ['#4c5488', '#f0a878', '#ffb060'], amb: ['#9088b8', '#5a3c30', .8], hdri: 'dusk', fog: ['#b08890', .003, .03], fogSun: 1.2,
    clouds: [.4, '#ffa070', '#5a4c78'], cirrus: .6, key: .17, sat: 1.1, rim: ['#ffa060', 1.1], fill: ['#b0a0c8', .22], bloom: 1.4, vol: .6, rays: .4 }),

  dungeon: I({ sun: [60, 120, '#ffd8b0', 1.6], sky: ['#100c0c', '#201818', '#403028'], amb: ['#a08878', '#3a2c28', .6], hdri: 'cellar', fog: ['#1c1414', .015, .02],
    key: .1, sat: .95, contrast: 1.12, lift: [.006, 0, .002], vignette: .45, rim: ['#ffc890', .8], fill: ['#c8b0a0', .18], vol: .9, disc: 0 }),
  bedchamber: I({ sun: [35, 120, '#90a8e0', 1.0], sky: ['#04060e', '#101828', '#304060'], amb: ['#907868', '#3a2a20', .6], hdri: 'cottage', fog: ['#1c1614', .01, .02],
    key: .1, stars: .5, moon: .5, disc: 0, rim: ['#ffb070', .8], fill: ['#c0a090', .17], halo: 1.3, vignette: .42 }),
  cathedral: I({ sun: [38, 110, '#fff0d8', 3.4], sky: ['#7890b8', '#e0dcd0', '#fff4e0'], amb: ['#c8b8a0', '#6a5844', .85], hdri: 'cathedral', fog: ['#6a5c4c', .008, .02], fogSun: .8,
    key: .17, vol: 1.4, rim: ['#fff0d8', .7], fill: ['#e0d0c0', .22], bloom: 1.3, glow: 1.3 }),
  cathedral_dusk: I({ sun: [12, 110, '#ffa860', 3.6], sky: ['#6a6488', '#f4b080', '#ffc070'], amb: ['#b098a8', '#6a4a34', .8], hdri: 'cathedral', fog: ['#6a5048', .008, .02], fogSun: 1.2,
    clouds: [.35, '#ffb080', '#6a5878'], key: .17, vol: 1.5, sat: 1.1, gain: [1.06, 1, .94], rim: ['#ffb070', 1.0], fill: ['#d0b0b0', .22], bloom: 1.5, glow: 1.3 }),

  volcano: D({ sun: [30, 140, '#c8cce8', 2.4], sky: ['#2c2e44', '#5c5c74', '#9090b0'], amb: ['#7a7c98', '#3a3034', .9], hdri: 'storm', hdriMix: .6,
    fog: ['#4a4e64', .005, .02], fogSun: .3, clouds: [.85, '#6a6c88', '#24243a'], cirrus: .2, key: .09, ev: [-.6, .7], sat: .9, contrast: 1.1, disc: 0, shadow: .8, soft: 1.8, rim: ['#a0a8d8', .7], fill: ['#9098b8', .2], vol: .3, vignette: .4 }),
  lava: D({ sun: [35, 140, '#a8a0d0', 1.1], sky: ['#26223c', '#4a3448', '#a04830'], amb: ['#706890', '#a04018', .85], hdri: 'forge', hdriMix: .4,
    fog: ['#5a3030', .006, .02], fogSun: .4, mist: ['#a04420', .02, 8], clouds: [.8, '#6a5878', '#221c34'], cirrus: 0, under: ['#ff5a18', 1.6, 14],
    key: .13, sat: 1.1, contrast: 1.1, disc: 0, rim: ['#ff7a40', 1.0], fill: ['#c09090', .2], vol: .3, bloom: 1.6, halo: 1.3, vignette: .4, glow: 1.2 }),
  keep_dark: I({ sun: [55, 130, '#8090d0', 1.3], sky: ['#14142a', '#2a2a44', '#404878'], amb: ['#5868a0', '#40181a', .6], hdri: 'cave', hdriMix: .6, fog: ['#141626', .012, .02],
    under: ['#c02010', .5, 8], key: .07, ev: [-.5, .8], sat: 1.0, lift: [0, .002, .012], rim: ['#7890e0', 1.0], fill: ['#7080b8', .16], vol: 1.0, disc: 0, vignette: .45, clouds: [.7, '#404868', '#14142a'] }),
  tower_room: I({ sun: [30, 120, '#b8d0ff', 2.6], sky: ['#5878a8', '#b0c8e0', '#e0f0ff'], amb: ['#8098b8', '#3a3c40', .75], hdri: 'hall', fog: ['#2c3644', .01, .02], fogSun: .6,
    key: .13, gain: [.96, 1, 1.06], rim: ['#b0d0ff', .9], fill: ['#b0c0d8', .2], vol: 1.2 }),
  lair: I({ sun: [50, 120, '#ffb060', 1.4], sky: ['#140c08', '#2a1810', '#603018'], amb: ['#c08850', '#5a3018', .6], hdri: 'forge', hdriMix: .7, fog: ['#24140c', .012, .02],
    under: ['#ff6018', .5, 6], key: .09, sat: 1.1, gain: [1.08, .98, .88], rim: ['#ffa050', 1.0], fill: ['#d0a080', .17], halo: 1.3, bloom: 1.5, disc: 0, vignette: .45 }),
  windmill_night: I({ sun: [35, 120, '#7090d0', 1.1], sky: ['#03060e', '#0c1624', '#284060'], amb: ['#60708a', '#3a2a18', .5], hdri: 'attic', hdriMix: .6, fog: ['#10141a', .012, .02],
    key: .07, ev: [-.5, .8], stars: .6, moon: .6, disc: 0, rim: ['#80a0e0', .9], fill: ['#a09080', .15], vol: 1.0, halo: 1.3, vignette: .45 }),

  sky_flight: D({ sun: [30, 130, '#ffe8c8', 3.4], sky: ['#3e6c90', '#b8c4c4', '#ffe0b0'], amb: ['#a8c0d0', '#a09888', 1.2], hdri: 'clouds', hdriMix: .6,
    fog: ['#a8b8c0', .0009, .004], fogSun: .8, clouds: [.75, '#fff0d8', '#7088a0'], cirrus: .4, key: .26, sat: 1.05, rim: ['#fff0d8', .8], vol: .2, cloudSea: 1 }),
  magic: I({ sun: [40, 120, '#ffd890', 2.6], sky: ['#6a5878', '#f0c080', '#ffe090'], amb: ['#e0b070', '#8a6030', 1.1], hdri: 'fire', hdriMix: .5, fog: ['#a08050', .012, .02], fogSun: 1,
    key: .24, sat: 1.15, contrast: 1.02, gain: [1.08, 1.02, .88], lift: [.012, .008, 0], bloom: 2.4, rim: ['#ffd070', 1.5], fill: ['#ffd8a0', .3], vol: 1.4, halo: 1.6, glow: 1.4, rays: .5 }),
};
