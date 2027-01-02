// Lighting moods. Colours are sRGB hex. Sky and fog colours are close to what reaches the screen.
// sun: [elevation°, azimuth°, colour, intensity]   azimuth 0 puts the sun toward +Z, 90 toward +X.
// sky: [zenith, horizon, glow around the sun]      amb: [sky fill, ground bounce, strength]
// fog: [colour, density per metre, height falloff]  clouds: [cover, lit, shade, panorama?]
// canopy: [shade, threshold, scale] of broad pools of sun   leaf: [strength, threshold] of gaps in tree crown shadows
// char: [light scale, highlight knee]   ember: crater glow on rock edges
// rig: separate exposure for characters in dim moods { tint, level, clean, lamps, cap, under, flat, key, floor }
// lamps: [gain, reach, saturation] on the set's lamps   beam: [strength, spill, hardness] of light carried by indoor shafts
// balance: how authored levels map in low-key moods (see look.js)

const DAY = {
  sun: [48, 140, '#fff0d8', 3.2], sky: ['#3d62b8', '#a9c2e4', '#fff0d0'], amb: ['#a8c0e8', '#6a5a3a', 1.0], hdri: 'meadow', hdriMix: .5,
  fog: ['#a8bcd4', .0022, .03], fogSun: .5, mist: null, clouds: [.3, '#fff8ee', '#8490ac'], cirrus: .15,
  exposure: 1, key: .2, ev: [-.6, .6], sat: 1.05, contrast: 1.06, lift: [0, 0, 0], gain: [1, 1, 1], bloom: 1, vignette: .28,
  rim: ['#fff0d8', .5], fill: ['#c8d8f0', .22], vol: .25, dapple: 0, stars: 0, moon: 0, disc: 1, under: null, interior: 0, glow: 1, soft: 1, halo: .5, shadow: 1, wet: 0, rays: 0,
};
const NIGHT = {
  ...DAY, sun: [38, 150, '#8fb4ff', 1.25], sky: ['#020a1c', '#0c2c48', '#3a6a9a'], amb: ['#4a6ea8', '#1a2030', .45], hdri: 'night', hdriMix: .4,
  fog: ['#0c2034', .006, .05], fogSun: .3, clouds: [.25, '#3a5878', '#08121f'], cirrus: .15,
  exposure: 1.25, key: .07, ev: [-.5, .7], sat: .95, contrast: 1.08, lift: [0, .004, .012], gain: [.96, 1, 1.06], bloom: 1.5, vignette: .4,
  rim: ['#7aa8ff', .9], fill: ['#6a88c0', .1], char: [.9, .22], leaf: [1, .55], vol: .3, stars: 1, moon: 1, disc: 0, halo: 1.2, glow: 1.2,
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

  swamp_day: D({ sun: [52, 150, '#ffe0a8', 4.6], sky: ['#66765e', '#b4b48c', '#f0dcaa'], amb: ['#7c9a70', '#44481e', .8], hdri: 'swamp', hdriMix: .45,
    fog: ['#4a5a34', .005, .06], fogSun: .6, mist: null, clouds: [.12, '#d8d0b0', '#6a7058'], cirrus: 0,
    key: .11, ev: [-.6, .6], sat: 1.12, contrast: 1.14, gain: [1.01, 1.03, .93], vignette: .38, rim: ['#ffd890', .7], fill: ['#b8c8a0', .16], vol: .4, dapple: .3, canopy: [.7, .53, .011], leaf: [1, .5] }),
  swamp_dusk: D({ sun: [12, 160, '#ffb870', 3.0], sky: ['#6a6070', '#e0b080', '#ffc080'], amb: ['#8a7880', '#4a3420', .7], hdri: 'dusk', hdriMix: .5,
    fog: ['#a08068', .009, .06], fogSun: 1.2, mist: ['#a08870', .025, 2], clouds: [.4, '#f0a878', '#5a4858'], cirrus: .4,
    key: .14, sat: 1.05, contrast: 1.1, lift: [.008, .002, .004], gain: [1.06, .98, .9], vignette: .4, rim: ['#ffb070', .9], fill: ['#b098a0', .2], vol: 1.1, dapple: .3, leaf: [1, .5], bloom: 1.3 }),
  swamp_night: N({ sun: [34, 150, '#90b0d8', 2.0], sky: ['#04080e', '#14222c', '#385870'], amb: ['#46607a', '#161c14', .5], fog: ['#0e1820', .006, .06], mist: ['#14202a', .012, 1.5],
    key: .06, ev: [-.5, .6], contrast: 1.14, sat: .95, lift: [0, .002, .005], gain: [.98, 1.01, 1.03], stars: .5, moon: .7, clouds: [.2, '#22364a', '#05080c'],
    rim: ['#7aa0e0', .9], fill: ['#5870a0', .09], char: [.85, .18], vol: .35, halo: 1.4, dapple: .25, canopy: [.45, .5, .011], leaf: [1, .45] }),
  swamp_party: N({ sun: [45, 150, '#8098d0', .5], sky: ['#05070e', '#1a1a24', '#604028'], amb: ['#6a5868', '#3a2410', .6], hdri: 'fire', hdriMix: .35, fog: ['#1c1410', .01, .06], mist: ['#2a1c14', .02, 2],
    key: .08, stars: .6, moon: .6, sat: 1.12, lift: [.006, .002, 0], gain: [1.08, 1, .92], rim: ['#ffb060', .9], fill: ['#e0a070', .16], halo: 1.5, bloom: 1.7 }),
  hearth: I({ sun: [30, 120, '#ffa860', 1.2], sky: ['#0a0c14', '#1a1a20', '#402818'], amb: ['#b08860', '#4a2e18', .8], hdri: 'fire', hdriMix: .8, fog: ['#1e120a', .01, .02],
    key: .07, ev: [-.5, .4], sat: 1.02, contrast: 1.14, gain: [1.05, .99, .9], vignette: .45, rim: ['#ff9a48', .8], fill: ['#e0a068', .16], halo: 1.1, bloom: 1.3, disc: 0, shadow: .8,
    balance: { amb: .5 }, lamps: [1.1, .8, .9], beam: [1.5, .15], ao: 1.2, rig: { tint: '#ffd8b0', level: 1.0, clean: .4, lamps: .6, key: .8, flat: .5, floor: .15 } }),

  forest_day: D({ sun: [48, 140, '#ffe6c4', 4.4], sky: ['#5a78a8', '#a8b4b8', '#f0dcc0'], amb: ['#98a4a8', '#4e4428', .7], hdri: 'woods', hdriMix: .55,
    fog: ['#4c5440', .004, .05], fogStart: 18, fogMax: .8, fogSun: .35, mist: null, clouds: [.25, '#e8e0d0', '#80848c'], cirrus: 0,
    key: .1, ev: [-.8, .4], contrast: 1.16, sat: 1.06, gain: [1.02, 1.01, .95], vol: .3, shafts: .6, dapple: .35, canopy: [.55, .5, .014], leaf: [1, .52],
    rim: ['#fff0d8', .6], fill: ['#d8d0c0', .22], vignette: .38, bloom: .8 }),
  forest_gold: D({ sun: [16, 160, '#ffc890', 4.2], sky: ['#5c6c90', '#c8a890', '#f0b880'], amb: ['#9a98a0', '#5a4630', 1.05], hdri: 'golden', hdriMix: .5,
    fog: ['#6a5a4c', .003, .05], fogStart: 20, fogMax: .8, fogSun: .5, clouds: [.3, '#e8b890', '#6a6070'], cirrus: .2, key: .1, ev: [-.8, .8], sat: 1.04, contrast: 1.14, gain: [1.03, 1, .96],
    rim: ['#ffc080', .9], fill: ['#c8b0a0', .22], vol: .35, shafts: .5, dapple: .2, canopy: [.4, .5, .014], leaf: [1, .42], bloom: .9, vignette: .38 }),
  forest_night: N({ sun: [50, 150, '#88b0c8', 1.7], sky: ['#020608', '#0c1818', '#284040'], amb: ['#40605e', '#101810', .5], fog: ['#0c1616', .007, .06], mist: ['#122020', .015, 3],
    key: .06, ev: [-.5, .6], contrast: 1.14, stars: .5, moon: .5, rim: ['#70a0b0', .8], fill: ['#58807e', .1], char: [.85, .18], dapple: .3, leaf: [1, .45], vol: .4, lift: [0, .004, .005] }),

  meadow_day: D({ sun: [52, 140, '#fff0d8', 3.6], sky: ['#3458b4', '#8ca8d8', '#fff4e0'], amb: ['#a0b8f0', '#6a6030', .9], hdri: 'field', clouds: [.3, '#f6f4f0', '#7c8cb0'], cirrus: .15, fog: ['#8ca4c8', .0012, .02], key: .15, ev: [-.8, .5], sat: 1.15, contrast: 1.12 }),
  sunrise: D({ sun: [18, 200, '#ffd8a8', 3.6], sky: ['#5a78b0', '#c8c4c0', '#f0c898'], amb: ['#94a8c8', '#54482e', .8], hdri: 'dawn', hdriMix: .5,
    fog: ['#98a0a8', .0022, .04], fogStart: 15, fogMax: .85, fogSun: .5, mist: ['#a0a4a8', .006, 2.5], clouds: [.3, '#f0d8c0', '#7c849c'], cirrus: .2,
    key: .13, ev: [-1, .4], sat: 1.08, contrast: 1.12, vol: .3, shafts: .5, dapple: .3, leaf: [1, .52], rim: ['#ffe0b8', .8], fill: ['#c8d0e0', .2], bloom: .9, rays: .15 }),
  golden: D({ sun: [20, 165, '#ffcc98', 4.0], sky: ['#506eac', '#c0bab8', '#f2c088'], amb: ['#98a8c8', '#5a4a28', .85], hdri: 'golden', hdriMix: .5,
    fog: ['#98a0b4', .0012, .03], fogStart: 30, fogMax: .8, fogSun: .4, clouds: [.3, '#f6d0a8', '#8084a0'], cirrus: .15, key: .12, ev: [-.8, .5], sat: 1.08, contrast: 1.14, gain: [1.02, 1, .97],
    rim: ['#ffc890', .9], fill: ['#d0c0b0', .22], vol: .2, bloom: 1, rays: .15 }),
  sunset: D({ sun: [6, 170, '#ffbc88', 3.2], sky: ['#5a6a98', '#d8a088', '#f8b868'], amb: ['#9898b8', '#5a4430', .9], hdri: 'sunset', hdriMix: .5,
    fog: ['#8a7c88', .0015, .04], fogStart: 30, fogMax: .8, fogSun: .5, clouds: [.45, '#f0a888', '#6a6080'], cirrus: .3, key: .11, ev: [-.8, .5], sat: 1.04, contrast: 1.14, gain: [1.02, 1, .98],
    rim: ['#ffb070', 1.1], fill: ['#c0b0b8', .24], vol: .25, bloom: 1.2, rays: .3, vignette: .36, lamps: [.7, 1, 1],
    rig: { tint: '#ffd4b0', level: 1.6, clean: .45, lamps: .5, key: .65, flat: .45, floor: .2 } }),
  moonlit: N({ sun: [38, 150, '#90b8e8', 1.5], sky: ['#02060f', '#0a1a2a', '#2a4a6a'], amb: ['#4a6a90', '#1a2028', .6], fog: ['#0a1622', .004, .05], fogSun: .2, clouds: [.25, '#2e4660', '#060c16'],
    exposure: 1.05, key: .045, ev: [-.6, .4], contrast: 1.14, lift: [0, .002, .006], gain: [.97, 1.01, 1.04], bloom: 1.2, vol: .2, halo: .8, lamps: [.8, .65, 1],
    balance: { amb: .5 }, rig: { tint: '#b8c8e0', level: .75, clean: .45, lamps: .7, key: .9, flat: .6, floor: .12 } }),
  overcast: D({ sun: [40, 140, '#f0ece8', 1.9], sky: ['#7890b8', '#c4c8cc', '#f0ece4'], amb: ['#b8c0cc', '#6a6058', 1.3], hdri: 'overcast', hdriMix: .6,
    fog: ['#b4b8bc', .004, .03], fogSun: .3, clouds: [.75, '#dcdcdc', '#74787f', 'storm'], cirrus: 0, key: .2, sat: .95, contrast: 1.04, shadow: .75, soft: 2, vol: .2, disc: .3 }),

  duloc_day: D({ sun: [50, 130, '#fff4e4', 3.6], sky: ['#3c4cae', '#a4b0dc', '#ffffff'], amb: ['#b0b8e8', '#7a6a58', 1.0], hdri: 'clear', clouds: [.3, '#fafafa', '#8c96c0'], cirrus: .1,
    fog: ['#a8b0d4', .0012, .02], key: .22, sat: 1.12, contrast: 1.1, vol: .1, vignette: .24 }),
  duloc_dusk: D({ sun: [7, 160, '#ff9a58', 3.0], sky: ['#4c5488', '#f0a878', '#ffb060'], amb: ['#9088b8', '#5a3c30', .8], hdri: 'dusk', fog: ['#b08890', .003, .03], fogSun: 1.2,
    clouds: [.4, '#ffa070', '#5a4c78'], cirrus: .6, key: .17, sat: 1.1, rim: ['#ffa060', 1.1], fill: ['#b0a0c8', .22], bloom: 1.4, vol: .6, rays: .4 }),

  dungeon: I({ sun: [60, 120, '#f0dcc8', 1.6], sky: ['#100c0c', '#201818', '#403028'], amb: ['#8a8c94', '#34302e', .25], hdri: 'cellar', fog: ['#101012', .01, .02],
    exposure: 1.0, key: .06, ev: [-.5, .3], sat: .92, contrast: 1.16, vignette: .45, rim: ['#e8d8c8', .8], fill: ['#c8b0a0', .18], vol: .6, shafts: .7, disc: 0,
    lamps: [.9, .65, .7], beam: [1.4, .1], ao: 1.2, rig: { tint: '#ece0d4', level: 1.0, clean: .55, lamps: .6, key: .9, flat: .55, floor: .12 } }),
  bedchamber: I({ sun: [35, 120, '#90a8e0', 1.0], sky: ['#04060e', '#101828', '#304060'], amb: ['#887868', '#3a2a20', .3], hdri: 'cottage', fog: ['#161210', .01, .02],
    key: .08, ev: [-.5, .4], contrast: 1.14, stars: .5, moon: .5, disc: 0, rim: ['#ffb070', .8], fill: ['#c0a090', .17], halo: 1.1, vignette: .45,
    lamps: [.8, .7, 1], beam: [1.5, .15], ao: 1.2, rig: { tint: '#f4dcc0', level: 1.1, clean: .45, lamps: .6, key: .8, flat: .5, floor: .15 } }),
  cathedral: I({ sun: [38, 110, '#ffe8c8', 3.4], sky: ['#7890b8', '#e0dcd0', '#fff4e0'], amb: ['#a8b4cc', '#5a5660', .85], hdri: 'cathedral', fog: ['#5a5c68', .008, .02], fogSun: .6,
    exposure: .98, key: .12, ev: [-.6, .3], contrast: 1.15, vol: 1.0, rim: ['#fff0d8', .7], fill: ['#e0d0c0', .22], bloom: 1.2, glow: 1.3, vignette: .42,
    balance: { amb: .55, fog: .6 }, lamps: [.5, .7, 1], beam: [4.5, .15, 1], ao: 1.2, rig: { tint: '#f4e4cc', level: 1.5, clean: .45, lamps: .5, key: .8, flat: .5, floor: .18 } }),
  cathedral_dusk: I({ sun: [12, 110, '#a8a8e0', 2.0], sky: ['#3c4478', '#b08898', '#e8a880'], amb: ['#8088c8', '#3c3a58', .8], hdri: 'cathedral', fog: ['#3a3c58', .008, .02], fogSun: .4,
    clouds: [.35, '#c898a8', '#4a4870'], exposure: .95, key: .09, ev: [-.6, .3], contrast: 1.15, vol: .8, sat: 1.0, gain: [.98, .99, 1.04], rim: ['#a0a8f0', .9], fill: ['#d0b0b0', .22], bloom: 1.3, glow: 1.2, vignette: .44,
    balance: { amb: .5, fog: .6, sky: ['#7884c8', .6], ground: ['#3c3a58', .6] }, lamps: [.6, .7, 1], beam: [1.2, .12, .7], ao: 1.2, emit: .45,
    rig: { tint: '#ffd0a0', level: 1.3, clean: .7, lamps: .5, key: .9, flat: .5, floor: .15 } }),

  volcano: D({ sun: [32, 140, '#c4c8e8', 2.0], sky: ['#34384e', '#6a6c88', '#9090b0'], amb: ['#70748e', '#34303a', .85], hdri: 'storm', hdriMix: .5,
    fog: ['#4c5068', .004, .02], fogSun: .2, clouds: [.8, '#7a7c98', '#2c2e44', 'storm'], cirrus: 0, key: .1, ev: [-.5, .5], sat: .95, contrast: 1.14, disc: 0, shadow: .9, soft: 1.5,
    rim: ['#a0a8d8', .6], fill: ['#8088a8', .1], char: [.7, .22], vol: .15, vignette: .4 }),
  lava: D({ sun: [35, 140, '#b0b8dc', 1.8], sky: ['#30344e', '#64667e', '#a06058'], amb: ['#7c8aac', '#3e3c48', 1.0], hdri: 'overcast', hdriMix: .4,
    fog: ['#44485c', .0025, .02], fogSun: .2, mist: ['#6a3028', .006, 6], clouds: [.8, '#8488a8', '#2e3048', 'storm'], cirrus: 0, under: ['#ff4a14', .8, 24], ember: 1.1,
    key: .14, ev: [-.5, .8], sat: 1.0, contrast: 1.16, disc: 0, rim: ['#a0a8e0', .7], fill: ['#a0a0b8', .12], char: [1, .3], vol: .1, bloom: 1.1, halo: .5, vignette: .38, glow: 1.2,
    adapt: [.08, .8], hot: [.6, .8], balance: { under: .6, sun: 1.5, amb: .9 }, rig: { tint: '#c8cce0', level: 1.0, clean: .6, lamps: .35, under: .5, key: .9, flat: .6, floor: .15 } }),
  keep_dark: I({ sun: [55, 130, '#a0b0d8', 1.8], sky: ['#08090e', '#14161e', '#202838'], amb: ['#6878a0', '#2a2a34', .8], hdri: 'cave', hdriMix: .6, fog: ['#0c0e14', .008, .02],
    under: ['#d02810', 1.0, 18], key: .07, ev: [-.5, .3], sat: .95, contrast: 1.15, rim: ['#90a8e0', .8], fill: ['#7080b8', .1], char: [1, .22], vol: .35, shafts: .6, disc: 0, vignette: .45, clouds: [.5, '#262a38', '#0a0b12'], cirrus: 0,
    adapt: [.08, .8], canopy: [.8, .55, .016], poolAmb: .5, lamps: [.8, .65, .75], hot: [.7, .9], bounce: .6, beam: [1.2, .08], halo: .5, pitGlow: .5, ao: 1.3,
    balance: { amb: .9, sun: 1.4, key: .75, exposure: .9, ground: ['#2a3040', 1], sky: ['#6c84b0', .8], fogC: ['#606878', .7] },
    rig: { tint: '#b8c4e0', level: .9, clean: .75, lamps: .35, under: .15, key: 1, flat: .6, floor: .12 } }),
  tower_room: I({ sun: [30, 120, '#a8c4f0', 2.6], sky: ['#5878a8', '#b0c8e0', '#e0f0ff'], amb: ['#6488b8', '#283444', .4], hdri: 'hall', fog: ['#1c2634', .008, .02], fogSun: .4,
    adapt: [.08, .8], key: .09, ev: [-.5, .4], sat: .95, contrast: 1.15, gain: [.94, 1.01, 1.06], rim: ['#a0c4ff', .9], fill: ['#b0c0d8', .2], char: [1, .4], vol: .8, beam: [2, .35], lamps: [.8, .8, 1], emit: 1.2, ao: 1.3, vignette: .42,
    rig: { tint: '#f4dcc8', level: 1.1, clean: .65, lamps: .4, key: 1, flat: .5, floor: .15 } }),
  lair: I({ sun: [50, 120, '#ffb060', 1.4], sky: ['#0c0806', '#1a100c', '#402010'], amb: ['#5c5c80', '#302430', .8], hdri: 'forge', hdriMix: .8, fog: ['#120c0c', .012, .02],
    adapt: [.08, .8], under: null, key: .06, ev: [-.5, .4], sat: 1.0, contrast: 1.15, gain: [1.0, .99, 1.02], rim: ['#ffa860', .8], fill: ['#d0a080', .12], char: [1, .25], halo: .7, bloom: 1.2, disc: 0, vignette: .48,
    lamps: [1.2, .55, .7], down: .75, beam: [2.5, .08], glint: [1, .6], envContrast: 1.4, bounce: .7, ao: 1.3, shafts: .6,
    balance: { amb: .4 }, rig: { tint: '#e8ccc0', level: .9, clean: .6, lamps: .4, key: 1, flat: .6, floor: .12 } }),
  windmill_night: I({ sun: [35, 120, '#7090c0', 1.0], sky: ['#03060e', '#0c1624', '#284060'], amb: ['#5070a0', '#202838', .3], hdri: 'attic', hdriMix: .6, fog: ['#080c12', .01, .02],
    exposure: 1.0, key: .045, ev: [-.5, .3], contrast: 1.16, gain: [.97, 1, 1.04], stars: .6, moon: .6, disc: 0, rim: ['#80a0e0', .9], fill: ['#a09080', .15], vol: .8, halo: 1.1, vignette: .45,
    lamps: [.75, .7, .75], beam: [2, .15], ao: 1.2, rig: { tint: '#e8d0b0', level: .8, clean: .6, lamps: .6, key: 1, flat: .6, floor: .1 } }),

  sky_flight: D({ sun: [30, 130, '#ffe8c8', 3.4], sky: ['#3e6c90', '#b8c4c4', '#ffe0b0'], amb: ['#a8c0d0', '#a09888', 1.2], hdri: 'clouds', hdriMix: .6,
    fog: ['#a8b8c0', .0009, .004], fogSun: .8, clouds: [.55, '#fff0d8', '#7088a0', 'broken'], cirrus: .2, key: .26, sat: 1.05, rim: ['#fff0d8', .8], vol: .2, cloudSea: 1 }),
  magic: I({ sun: [40, 120, '#ffd890', 2.6], sky: ['#6a5878', '#f0c080', '#ffe090'], amb: ['#e0b070', '#8a6030', 1.1], hdri: 'fire', hdriMix: .5, fog: ['#a08050', .012, .02], fogSun: 1,
    key: .24, sat: 1.15, contrast: 1.02, gain: [1.08, 1.02, .88], lift: [.012, .008, 0], bloom: 2.4, rim: ['#ffd070', 1.5], fill: ['#ffd8a0', .3], vol: 1.4, halo: 1.6, glow: 1.4, rays: .5 }),
};
