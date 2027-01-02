// The surface library added for Spaceballs. Pure data, shared by materials, builder and terrain.
//   tile   metres per texture repeat          depth  relief as a share of one repeat      cut  relief breaks the silhouette
//   base   colour when no tint is given; surfaces with `base` are neutral and the tint becomes their colour
//   mask   the height map also carries metalness (g) and emission (b)     emit  strength of that emission
//   r, m, n  roughness scale, metalness, normal strength     kind  hard | paint | metal | soft | stone | gloss
//   tex    reuse another surface's maps       span   [low, high] stretch the used part of the height map over the full depth
export const LIB = {
  // ships and machinery
  hull: { tile: 8, depth: 0.014, span: [0.3, 0.88], cut: 1, base: 0x8c9096, mask: 1, m: 0.35, kind: 'paint', wear: 0.8, age: 0.7 },
  greeble: { tile: 6, depth: 0.04, cut: 1, base: 0x80848a, mask: 1, m: 0.4, kind: 'paint', wear: 0.7, age: 0.7, n: 1.2 },
  panel: { tile: 4, depth: 0.012, cut: 1, base: 0x9a9ea4, mask: 1, m: 0.1, kind: 'paint', wear: 0.5, age: 0.4 },
  deckplate: { tile: 5, depth: 0.008, base: 0x6c7076, mask: 1, m: 0.5, kind: 'metal', wear: 0.8, age: 0.5 },
  grate: { tile: 1.6, depth: 0.03, cut: 1, base: 0x5a5e64, mask: 1, m: 0.7, kind: 'metal' },
  tread: { tile: 1, depth: 0.012, base: 0x9a9ea4, m: 0.85, kind: 'metal' },
  vent: { tile: 1.2, depth: 0.03, cut: 1, base: 0x70747a, mask: 1, m: 0.5, kind: 'metal' },
  rivet: { tile: 3, depth: 0.012, cut: 1, base: 0x6a6c70, mask: 1, m: 0.6, kind: 'metal', age: 0.8 },
  ribs: { tile: 2, depth: 0.012, cut: 1, base: 0xb0aca4, m: 0.2, kind: 'paint' },
  windows: { tile: 12, depth: 0.008, base: 0x6a6e74, mask: 1, m: 0.3, emit: 3, kind: 'paint' },
  facade: { tile: 48, depth: 0.006, base: 0x50545c, mask: 1, m: 0.2, emit: 1.3, kind: 'paint' },
  console: { tile: 1.2, depth: 0.015, mask: 1, m: 0.2, emit: 3.5, blink: 1, kind: 'paint', gain: 1.3 },
  brushed: { tile: 1.2, base: 0xb4b8be, m: 1, kind: 'metal', aniso: 0.6, n: 0.6 },
  paint: { tile: 3, depth: 0, base: 0x8a8e94, mask: 1, m: 0.05, kind: 'paint', wear: 0.9, age: 0.35, flaw: 0.35 },
  // rooms
  carpet: { tile: 1.5, base: 0x6a5a50, kind: 'soft' },
  shag: { tile: 1.2, depth: 0.02, base: 0x8a5a30, kind: 'soft' },
  vinyl: { tile: 0.8, base: 0x6a4030, kind: 'gloss', coat: 0.3 },
  tufted: { tile: 0.9, depth: 0.03, cut: 1, base: 0x7a4a34, kind: 'gloss', coat: 0.25 },
  paneling: { tile: 2.4, depth: 0.014, span: [0.3, 0.82], cut: 1, kind: 'wood', gain: 0.9 },
  veneer: { tile: 1.5, kind: 'wood', gain: 0.9, coat: 0.3 },
  fabric: { tile: 0.6, base: 0x8a8070, kind: 'soft' },
  velvet: { tex: 'fabric', tile: 0.5, base: 0x701828, kind: 'soft', sheen: 1, n: 0.4 },
  plaid: { tile: 0.6, kind: 'soft', gain: 1.2 },
  checker: { tile: 1.6, depth: 0.003, kind: 'gloss', coat: 0.5 },
  formica: { tile: 1, base: 0xc4b8a0, kind: 'gloss', coat: 0.4 },
  ceiling: { tile: 1.2, depth: 0.01, base: 0xa8a49c, kind: 'hard' },
  ivory: { tile: 3, kind: 'gloss', gain: 0.7, sss: 1 },
  wainscot: { tile: 2.6, depth: 0.016, cut: 1, base: 0xc4bcae, kind: 'hard' },
  rug: { tile: 2, kind: 'soft', gain: 1.1 },
  subway: { tile: 1.2, depth: 0.006, base: 0xc0bcb4, kind: 'gloss' },
  // outdoors
  dune: { tile: 4, depth: 0.016, span: [0.17, 0.85], cut: 1, kind: 'stone', gain: 0.8, glint: 1 },
  asphalt: { tile: 4, depth: 0.006, kind: 'stone', gain: 1.2 },
  cinder: { tile: 3, depth: 0.012, cut: 1, kind: 'stone', gain: 1.3 },
  sandstone: { tile: 4, depth: 0.014, cut: 1, kind: 'stone' },
  carved: { tile: 3.5, depth: 0.02, span: [0.25, 0.88], cut: 1, kind: 'stone' },
  regolith: { tile: 8, depth: 0.02, cut: 1, base: 0x8a8680, kind: 'stone' },
};

// Untextured finishes: roughness, metalness, default colour, extras.
export const FINISH = {
  gold: { r: 0.26, m: 1, base: 0xe0b050 },
  brass: { r: 0.36, m: 1, base: 0xc09a50 },
  copper: { r: 0.3, m: 1, base: 0xd08060 },
  gunmetal: { r: 0.42, m: 0.9, base: 0x4a4e54, seam: 1.5 },
  rubber: { r: 0.75, m: 0, base: 0x1c1c1e, bump: 0.12, wear: 0.2 },
  plastic: { r: 0.38, m: 0, base: 0xc8c4b8, bump: 0.03, wear: 0.3 },
  matte: { r: 0.9, m: 0, base: 0x808080, bump: 0.05, wear: 0.3 },
  enamel: { r: 0.3, m: 0, base: 0xd0d0d0, coat: 1, chip: 1, bump: 0.01, wear: 0.4 },
  lacquer: { r: 0.2, m: 0.3, base: 0x101012, coat: 1, bump: 0.005, wear: 0.2 },
  satin: { r: 0.5, m: 0.6, base: 0x9a9ea4, bump: 0.02 },
  ceramic: { r: 0.15, m: 0, base: 0xe8e4dc, coat: 0.6, sss: 1, wear: 0.2, bump: 0.01 },
  wax: { r: 0.45, m: 0, base: 0xe8dcc0, sss: 2, wear: 0, bump: 0.03 },
};

// Default colours of the special surfaces in materials.js.
const SPECIAL = { scrub: 0x7a6a48, drape: 0x701828, screen: 0x50a0ff, holo: 0x60c0ff };

// Other spellings people reach for.
export const ALIAS = {
  greebles: 'greeble', plating: 'hull', hullplate: 'hull', panels: 'panel', wallpanel: 'panel', floorplate: 'deckplate', deckPlate: 'deckplate', grating: 'grate',
  diamondplate: 'tread', vents: 'vent', louver: 'vent', rivets: 'rivet', riveted: 'rivet', siding: 'ribs', corrugated: 'ribs', blinkenlights: 'console', controls: 'console',
  brushedSteel: 'brushed', brushedsteel: 'brushed', painted: 'paint', paintedMetal: 'paint', paintedmetal: 'paint',
  panelling: 'paneling', woodpanel: 'paneling', woodpaneling: 'paneling', walnut: 'veneer', upholstery: 'tufted', quilted: 'tufted', tartan: 'plaid',
  checkerboard: 'checker', checkered: 'checker', lino: 'checker', linoleum: 'checker', laminate: 'formica', whitemarble: 'ivory', dunes: 'dune',
  cinderblock: 'cinder', glyphs: 'carved', hieroglyph: 'carved', road: 'asphalt', moon: 'regolith', carpaint: 'enamel', porcelain: 'ceramic',
  clear: 'glassClear', clearglass: 'glassClear', window: 'glassClear', lamp: 'light', lightbox: 'light',
};
export const canon = n => (typeof n === 'string' && Object.hasOwn(ALIAS, n) ? ALIAS[n] : n);
export const texOf = n => LIB[n]?.tex || n;
// The colour a surface takes when the caller gives none.
export const baseOf = n => { n = canon(n); return LIB[n]?.base ?? FINISH[n]?.base ?? SPECIAL[n]; };
