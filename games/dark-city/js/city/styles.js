// The architectural vocabulary. Each entry is a recipe the generator draws one building from.
// Colours are sRGB; surfaces are named in textures.js.

export const PAL = {
  brick: [0x7a4a3a, 0x6e4034, 0x84583f, 0x5e3a30, 0x74503f, 0x8a5a44],
  dark: [0x4e3a32, 0x54443a, 0x463430, 0x5a4638],
  buff: [0x9a8664, 0x8c7a5c, 0xa08c6c, 0x86785e],
  painted: [0x7c7a68, 0x6a7060, 0x8a7c66, 0x6e6458, 0x7a6a5a, 0x5e6a66],
  stone: [0x9a9280, 0x8a8474, 0xa39a86, 0x7e7a6e, 0x948a74],
  pale: [0xb0a690, 0xa69c88, 0xb4ab98, 0x9e9684],
  grey: [0x6e6c66, 0x62625e, 0x78746a, 0x5c5a56],
  brown: [0x6a4a3c, 0x5e4236, 0x74503e, 0x644a40],
  stucco: [0x8e8670, 0x7e8272, 0x968470, 0x84766a, 0x7a7e78],
  trim: [0xa09884, 0x8e8878, 0xb0a690, 0x7c766a],
  frame: [0x2a2620, 0x1e2a24, 0x3a2a20, 0x8a8474, 0x4a1e1a, 0x6a6458],
  shop: [0x1e3a2c, 0x4a1a18, 0x1c2434, 0x2a2420, 0x5a4420, 0x24383a, 0x3a1e2a],
  awning: [[0x6a1c18, 0xb8ac90], [0x1e4a34, 0xb8ac90], [0x7a5a1c, 0x3a2a18], [0x24344e, 0xa8a8a0], [0x5a1e1e, 0x5a1e1e], [0x2a3a2a, 0x2a3a2a]],
  neon: [0xff4a30, 0xffa040, 0xffd890, 0x50e0c0, 0xff6080, 0x70b0ff, 0xffc860, 0xff5030],
  copper: [0x4e7a68, 0x5a8070, 0x46705e],
  slate: [0x3e4248, 0x4a4440, 0x383c40, 0x4a3a34],
  bronze: [0x6a5030, 0x4a4030, 0x8a6a38, 0x3a3a36],
};

export const WORDS = ['HOTEL', 'BAR', 'DRUGS', 'FOOD', 'BANK', 'ROOMS', 'CAFE', 'LOANS', 'TAILOR', 'DINER', 'BOOKS', 'SHOES', 'EATS', 'LIQUOR', 'PAWN', 'LAUNDRY', 'BAKERY', 'DELI', 'CIGARS', 'HATS', 'MEATS', 'FLORIST', 'GARAGE', 'MARKET', 'TAVERN', 'CLOCKS', 'RADIO', 'FURS'];
// Which interior lies behind which word (10 grocer, 11 bar, 12 diner, 13 barber, 14 lobby, 15 books).
export const ROOM_FOR = { BAR: 11, TAVERN: 11, LIQUOR: 11, CLUB: 11, COCKTAILS: 11, LOUNGE: 11, FOOD: 12, CAFE: 12, DINER: 12, EATS: 12, LUNCH: 12, AUTOMAT: 12, BAKERY: 12, DELI: 12, RESTAURANT: 12,
  DRUGS: 10, MARKET: 10, MEATS: 10, CIGARS: 10, GROCERY: 10, HARDWARE: 10, BARBER: 13, TAILOR: 13, LAUNDRY: 13, HATS: 13, FURS: 13, SHOES: 13, CLEANERS: 13,
  BANK: 14, HOTEL: 14, LOANS: 14, ROOMS: 14, BOOKS: 15, PAWN: 15, CLOCKS: 15, RADIO: 15, NEWS: 15, ANTIQUES: 15 };
export const roomFor = (w, r) => { const k = String(w).toUpperCase().split(/\s+/).find(t => ROOM_FOR[t] !== undefined); return k ? ROOM_FOR[k] : 10 + Math.floor(r() * 6); };

// Field reference
//  walls   [[surface, palette]]          storey, bay   nominal metres
//  ground  height of the street storey   base          'shops' | 'lobby' | 'stoop' | 'dock' | 'portal' | 'grand' | 'marquee' | 'none'
//  win     facade descriptors to pick    cell          near template
//  tiers   setback scheme                crown         roof furniture schemes
export const STYLES = {
  tenement: {
    walls: [['brick', 'brick'], ['brick', 'brick'], ['brickDark', 'dark'], ['brickBuff', 'buff'], ['brickPainted', 'painted']],
    storey: 3.3, bay: [2.5, 3.1], ground: 4.2, base: ['shops', 'shops', 'shops', 'entry'], margin: 0.7,
    win: [{ w: 0.42, h: 0.56, sill: 0.24, px: 1, py: 2, trim: 2 }, { w: 0.4, h: 0.58, sill: 0.22, px: 2, py: 2, trim: 5 }, { w: 0.62, h: 0.54, sill: 0.25, n: 2, gap: 0.3, px: 1, py: 2, trim: 2 }, { w: 0.44, h: 0.55, sill: 0.25, shape: 4, px: 1, py: 2, trim: 1 }],
    cell: ['cellL', 'cellK', 'cellL', 'cellS'], cornice: ['cornice', 'corniceL'], brackets: true, bands: 0.3, parapet: 0.7,
    escape: 0.85, tiers: 'none', crown: ['clutter', 'clutter', 'tank', 'billboard'], tank: 0.6, grime: 1.1, top: 0.9, signs: 0.5,
  },
  deco: {
    walls: [['limestone', 'pale'], ['ashlar', 'stone'], ['brickBuff', 'buff'], ['terracotta', 'pale'], ['limestone', 'stone']],
    storey: 3.6, bay: [2.2, 2.8], ground: 5.4, base: ['lobby', 'portal'], margin: 0.9,
    win: [{ w: 0.56, h: 0.6, sill: 0.22, px: 2, py: 2, type: 1, set: 1, alt: 1, depth: 0.35, dress: 0.7 }, { w: 0.5, h: 0.64, sill: 0.2, px: 2, py: 3, type: 1, set: 1, alt: 1, depth: 0.4 }, { w: 0.6, h: 0.58, sill: 0.24, px: 3, py: 2, type: 1, set: 1, alt: 5, depth: 0.3 }],
    cell: ['cell', 'cellM', 'cell'], piers: [0.5, 0.45], cornice: ['band'], bands: 0, parapet: 1.0,
    tiers: 'ziggurat', crown: ['deco', 'deco', 'spire', 'lantern'], flood: 1, grime: 0.7, top: 1.2, alt: 'bronze', twistStep: 1,
  },
  gothic: {
    walls: [['ashlar', 'grey'], ['limestone', 'grey'], ['brownstone', 'grey'], ['ashlar', 'stone']],
    storey: 3.9, bay: [2.6, 3.2], ground: 5.6, base: ['portal', 'grand'], margin: 1.0,
    win: [{ w: 0.42, h: 0.66, sill: 0.2, shape: 2, px: 2, py: 3, trim: 3, depth: 0.4, set: 4, dress: 0.4 }, { w: 0.6, h: 0.62, sill: 0.22, shape: 2, n: 2, gap: 0.25, px: 1, py: 3, trim: 1, depth: 0.4, alt: 2, set: 1 }, { w: 0.46, h: 0.62, sill: 0.22, shape: 5, px: 2, py: 3, trim: 3, depth: 0.35, alt: 1, set: 1 }],
    cell: ['cellF', 'cell', 'cellF'], piers: [0.6, 0.5], cornice: ['corniceS'], bands: 0.5, parapet: 1.1,
    tiers: 'tower', crown: ['gothic', 'gothic', 'pinnacles'], flood: 0.6, grime: 1.0, top: 1.2, buttress: true,
  },
  victorian: {
    walls: [['brick', 'brick'], ['brickPainted', 'painted'], ['stucco', 'stucco'], ['brickBuff', 'buff']],
    storey: 3.6, bay: [2.8, 3.4], ground: 4.4, base: ['shops', 'entry', 'shops'], margin: 0.8,
    win: [{ w: 0.38, h: 0.62, sill: 0.2, shape: 1, px: 1, py: 2, trim: 3 }, { w: 0.4, h: 0.6, sill: 0.22, px: 2, py: 2, trim: 4 }, { w: 0.4, h: 0.6, sill: 0.22, shape: 4, px: 1, py: 2, trim: 3, alt: 3 }],
    cell: ['cellF', 'cellF', 'cellF'], cornice: ['corniceL'], brackets: true, bands: 1, parapet: 0.6, quoins: true, oriel: 0.7,
    tiers: 'none', crown: ['mansard', 'mansard', 'gable', 'turret'], grime: 0.9, top: 0.8,
  },
  warehouse: {
    walls: [['brickDark', 'dark'], ['brick', 'brick'], ['brickDark', 'brick'], ['concrete', 'grey']],
    storey: 4.0, bay: [3.6, 4.6], ground: 4.6, base: ['dock'], margin: 1.0,
    win: [{ w: 0.62, h: 0.55, sill: 0.25, shape: 4, px: 5, py: 4, type: 3, set: 2, dress: 0, trim: 1, depth: 0.3, room: 7, fw: 0.07 }, { w: 0.7, h: 0.58, sill: 0.24, px: 6, py: 4, type: 3, set: 2, dress: 0, alt: 2, depth: 0.35, room: 7 }, { w: 0.5, h: 0.5, sill: 0.28, shape: 1, px: 4, py: 4, type: 3, set: 2, dress: 0, bars: 1, skip: 0.15, room: 6 }],
    cell: ['cellS', 'cell', 'cell'], cornice: ['ledge', 'band'], bands: 0.4, parapet: 0.9, piers: [0.7, 0.25],
    escape: 0.5, tiers: 'none', crown: ['tank', 'clutter', 'billboard', 'tank'], tank: 0.9, grime: 1.3, top: 1.4, ghost: 0.8, lit: 0.6,
  },
  hotel: {
    walls: [['brickBuff', 'buff'], ['limestone', 'stone'], ['brick', 'brick'], ['brickPainted', 'painted'], ['terracotta', 'pale']],
    storey: 3.3, bay: [2.8, 3.3], ground: 5.0, base: ['lobby'], margin: 0.9,
    win: [{ w: 0.44, h: 0.56, sill: 0.25, px: 2, py: 2, trim: 2, dress: 1 }, { w: 0.64, h: 0.55, sill: 0.25, n: 2, gap: 0.35, px: 1, py: 2, trim: 1, alt: 3, dress: 1 }, { w: 0.46, h: 0.58, sill: 0.24, px: 1, py: 2, trim: 4, dress: 1 }],
    cell: ['cellL', 'cellS', 'cellF'], cornice: ['corniceL'], brackets: true, bands: 0.25, parapet: 1.0, quoins: 0.5, balcony: 0.35,
    tiers: 'shoulder', crown: ['roofsign', 'roofsign', 'clutter', 'cupola'], blade: 1, word: 'HOTEL', grime: 0.8, top: 1.0, flood: 0.3, stoneBase: 2,
  },
  office: {
    walls: [['limestone', 'stone'], ['ashlar', 'stone'], ['granite', 'grey'], ['brickBuff', 'buff'], ['concrete', 'grey']],
    storey: 3.6, bay: [2.4, 3.0], ground: 5.0, base: ['lobby', 'shops'], margin: 0.8,
    win: [{ w: 0.55, h: 0.56, sill: 0.26, px: 2, py: 2, type: 1, set: 1, trim: 1, alt: 7 }, { w: 0.7, h: 0.52, sill: 0.28, px: 3, py: 2, type: 1, set: 1, alt: 8, depth: 0.18 }, { w: 0.6, h: 0.58, sill: 0.24, px: 1, py: 2, n: 2, gap: 0.2, type: 1, set: 1, alt: 1, depth: 0.3 }],
    cell: ['cellS', 'cell', 'cellM'], cornice: ['cornice', 'ledge'], bands: 0.2, parapet: 1.0,
    tiers: 'shoulder', crown: ['clutter', 'tank', 'mast', 'penthouse'], tank: 0.5, grime: 0.8, top: 1.0, stoneBase: 1,
  },
  brownstone: {
    walls: [['brownstone', 'brown'], ['brownstone', 'brown'], ['brick', 'brick'], ['ashlar', 'brown']],
    storey: 3.5, bay: [2.3, 2.8], ground: 4.6, base: ['stoop'], margin: 0.6,
    win: [{ w: 0.44, h: 0.62, sill: 0.2, px: 1, py: 2, trim: 4, dress: 1 }, { w: 0.44, h: 0.62, sill: 0.2, px: 2, py: 2, trim: 2, shape: 4, dress: 1 }, { w: 0.46, h: 0.6, sill: 0.22, px: 1, py: 2, trim: 3, dress: 1 }],
    cell: ['cellF', 'cellL', 'cellF'], cornice: ['cornice'], brackets: true, bands: 0, parapet: 0.4, oriel: 0.5,
    tiers: 'none', crown: ['chimneys', 'chimneys', 'mansard'], grime: 0.8, top: 0.8, row: 7,
  },
  mansion: {
    walls: [['limestone', 'pale'], ['ashlar', 'pale'], ['stucco', 'pale'], ['brick', 'brick']],
    storey: 4.2, bay: [3.4, 4.0], ground: 5.0, base: ['grand'], margin: 1.4,
    win: [{ w: 0.38, h: 0.62, sill: 0.2, px: 2, py: 4, trim: 4, set: 4, alt: 4, depth: 0.3 }, { w: 0.4, h: 0.64, sill: 0.18, shape: 1, px: 2, py: 4, trim: 3, set: 4, depth: 0.3 }, { w: 0.36, h: 0.6, sill: 0.22, px: 2, py: 3, trim: 6, set: 4 }],
    cell: ['cellF', 'cellF', 'cellL'], cornice: ['corniceL'], brackets: true, bands: 1, parapet: 0, balustrade: true, quoins: true,
    tiers: 'none', crown: ['mansard', 'balustrade', 'cupola', 'hip'], grime: 0.6, top: 1.0, flood: 0.35, portico: true,
  },
  theatre: {
    walls: [['terracotta', 'pale'], ['stucco', 'stucco'], ['brickBuff', 'buff'], ['limestone', 'stone']],
    storey: 4.0, bay: [3.2, 4.0], ground: 5.6, base: ['marquee'], margin: 1.2,
    win: [{ w: 0.4, h: 0.62, sill: 0.2, shape: 1, px: 2, py: 3, trim: 3, set: 4, skip: 0.3, dress: 0.6 }, { w: 0.5, h: 0.6, sill: 0.22, shape: 5, n: 3, gap: 0.3, px: 1, py: 3, alt: 5, set: 4, skip: 0.25 }],
    cell: ['cellF', 'cell'], cornice: ['cornice'], bands: 0.5, parapet: 1.4, piers: [0.6, 0.3],
    tiers: 'none', crown: ['theatre', 'theatre', 'falsefront'], blade: 1, word: 'THEATRE', grime: 0.8, top: 1.6, flood: 0.7, blankSides: true,
  },
  industrial: {
    walls: [['brickDark', 'dark'], ['concrete', 'grey'], ['corrugated', 'grey'], ['brick', 'dark']],
    storey: 4.4, bay: [4.0, 5.0], ground: 5.0, base: ['dock'], margin: 0.8,
    win: [{ w: 0.78, h: 0.62, sill: 0.22, px: 8, py: 5, type: 3, set: 2, dress: 0, depth: 0.25, room: 8, warm: 0.5, alt: 2 }, { w: 0.8, h: 0.4, sill: 0.4, px: 8, py: 3, type: 3, set: 2, dress: 0, room: 8, warm: 0.4 }, { w: 0.6, h: 0.66, sill: 0.18, shape: 4, px: 5, py: 6, type: 3, set: 2, dress: 0, depth: 0.4, room: 8 }],
    cell: ['cell', 'cell', 'cell'], cornice: ['band'], bands: 0.5, parapet: 0.6, piers: [0.6, 0.35],
    tiers: 'none', crown: ['works', 'sawtooth', 'works'], grime: 1.4, top: 0.8, ghost: 0.5, lit: 0.8, pipes: true,
  },
  spire: { special: 'spire', walls: [['limestone', 'stone'], ['ashlar', 'grey'], ['granite', 'grey']], storey: 4, ground: 0, flood: 1, grime: 0.7, twistStep: 1 },
  chimney: { special: 'chimney', walls: [['brickDark', 'dark'], ['brick', 'brick'], ['soot', 'dark']], storey: 4, ground: 0, grime: 1.4 },
};
