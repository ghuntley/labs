// Fabric and gear presets for the `cloth` family, and hair colours for the `hair` family.
// Colours here are sRGB hex for authoring; the runtime converts them to linear.

// Detail layers in shared/weave.webp (a grid 6 wide), in order. The value is the physical width of one tile in metres.
export const WEAVES = {
  plain: 0.04, twill: 0.045, denim: 0.05, wool: 0.07, tweed: 0.108, knit: 0.07, jersey: 0.04, rib: 0.08,
  linen: 0.082, canvas: 0.09, burlap: 0.094, silk: 0.04, velvet: 0.08, leather: 0.12, hide: 0.2, suede: 0.08,
  fur: 0.12, fleece: 0.16, nylon: 0.04, ripstop: 0.05, quilt: 0.2, felt: 0.11, webbing: 0.04, brocade: 0.28,
  mail: 0.16, metal: 0.3, paint: 0.3, rubber: 0.08, carbon: 0.04,
};
export const WEAVE_IDS = Object.keys(WEAVES);

// Response classes understood by the shader.
export const CLASSES = ['cloth', 'silk', 'velvet', 'leather', 'fur', 'synth', 'metal', 'paint', 'hard', 'glow'];

// weave, cls, rough, sheen, sheenRough, metal, detail (normal strength), aniso, hex (default), wear (default)
const F = (weave, cls, rough, sheen, o = {}) => ({ weave, cls, rough, sheen, sheenRough: 0.5, metal: 0, detail: 1, aniso: 0, hex: '#6b6b6b', wear: 0.1, ...o });
export const FABRICS = {
  cotton: F('plain', 'cloth', 0.85, 0.3, { hex: '#8a8478' }),
  jersey: F('jersey', 'cloth', 0.9, 0.4, { detail: 0.7, hex: '#7d8085' }),
  shirting: F('plain', 'cloth', 0.7, 0.25, { scale: 0.7, detail: 0.6, hex: '#c9c6bd', wear: 0.04 }),
  twill: F('twill', 'cloth', 0.8, 0.25, { hex: '#8b7d62' }),
  canvas: F('canvas', 'cloth', 0.88, 0.2, { hex: '#5d5a44', wear: 0.25 }),
  sateen: F('twill', 'cloth', 0.68, 0.25, { scale: 0.8, detail: 0.6, tone: 0.5, sheenRough: 0.45, spec: 0.8, hex: '#5f5c45', wear: 0.25 }),
  denim: F('denim', 'cloth', 0.85, 0.2, { scale: 1.2, tone: 0.7, slub: 0.5, hex: '#2f3e57', wear: 0.4, fade: '#66748a' }),
  linen: F('linen', 'cloth', 0.9, 0.25, { hex: '#b5ab95' }),
  wool: F('wool', 'cloth', 0.9, 0.4, { sheenRough: 0.6, detail: 0.8, tone: 0.6, hex: '#5a4c3e' }),
  heavywool: F('wool', 'cloth', 0.92, 0.4, { scale: 1.3, detail: 0.8, tone: 0.45, sheenRough: 0.65, hex: '#5b4a3a', wear: 0.2 }),
  flannel: F('twill', 'cloth', 0.95, 0.6, { sheenRough: 0.6, detail: 0.7, hex: '#7a3a30', wear: 0.2 }),
  suiting: F('twill', 'cloth', 0.72, 0.4, { scale: 0.8, detail: 0.6, hex: '#2e3138', wear: 0.04 }),
  tweed: F('tweed', 'cloth', 0.95, 0.6, { hex: '#6e6250', wear: 0.15 }),
  felt: F('felt', 'cloth', 0.95, 0.6, { hex: '#4a4540' }),
  knit: F('knit', 'cloth', 0.95, 0.7, { detail: 1.3, relief: 0.03, hex: '#7a5a48' }),
  rib: F('rib', 'cloth', 0.95, 0.6, { hex: '#3d4044' }),
  silk: F('silk', 'silk', 0.35, 0.6, { aniso: 0.7, sheenRough: 0.3, detail: 0.4, hex: '#7a2e3a', wear: 0.02 }),
  satin: F('silk', 'silk', 0.28, 0.5, { aniso: 0.8, sheenRough: 0.25, detail: 0.3, hex: '#28365e', wear: 0.02 }),
  velvet: F('velvet', 'velvet', 0.95, 1.0, { sheenRough: 0.35, detail: 0.5, hex: '#5a1424', wear: 0.05 }),
  brocade: F('brocade', 'silk', 0.45, 0.6, { aniso: 0.4, hex: '#6a4a2a', wear: 0.05 }),
  leather: F('leather', 'leather', 0.5, 0, { hex: '#4a3022', wear: 0.3, fade: '#7d5c44' }),
  leather_worn: F('hide', 'leather', 0.62, 0, { detail: 1.4, hex: '#5a4030', wear: 0.55, fade: '#9a7a5c' }),
  suede: F('suede', 'velvet', 0.9, 0.6, { hex: '#8a6a4a', wear: 0.3 }),
  patent: F('rubber', 'synth', 0.18, 0, { detail: 0.2, hex: '#141414', wear: 0.05 }),
  fur: F('fur', 'fur', 0.8, 0.8, { sheenRough: 0.5, detail: 1.2, hex: '#6e5a46' }),
  shearling: F('fleece', 'fur', 0.95, 0.8, { hex: '#b8a888' }),
  burlap: F('burlap', 'cloth', 0.95, 0.3, { relief: 0.02, hex: '#8a7658', wear: 0.4 }),
  corduroy: F('rib', 'velvet', 0.9, 0.6, { hex: '#6a5038' }),
  nylon: F('nylon', 'synth', 0.5, 0.3, { sheenRough: 0.4, hex: '#3e4a52' }),
  ripstop: F('ripstop', 'synth', 0.7, 0.25, { hex: '#55584a', wear: 0.2 }),
  webbing: F('webbing', 'cloth', 0.85, 0.2, { hex: '#6e664c', wear: 0.2 }),
  quilt: F('quilt', 'cloth', 0.85, 0.4, { detail: 1.2, relief: 0.03, hex: '#7a6c58', wear: 0.2 }),
  puffer: F('quilt', 'synth', 0.45, 0.3, { scale: 1.5, relief: 0.04, hex: '#7a3a2a' }),
  mail: F('mail', 'metal', 0.4, 0, { metal: 1, detail: 1.5, relief: 0.03, tone: 1.6, hex: '#8a8c8e', wear: 0.3 }),
  plate: F('metal', 'metal', 0.3, 0, { metal: 1, detail: 0.6, tone: 0.4, hex: '#b4b6b8', wear: 0.3 }),
  steel: F('metal', 'metal', 0.35, 0, { metal: 1, detail: 0.5, hex: '#a8aaac', wear: 0.2 }),
  iron: F('metal', 'metal', 0.5, 0, { metal: 1, detail: 1, hex: '#6a6a6a', wear: 0.4 }),
  gold: F('metal', 'metal', 0.28, 0, { metal: 1, detail: 0.4, hex: '#e0b868', wear: 0.1 }),
  brass: F('metal', 'metal', 0.35, 0, { metal: 1, detail: 0.5, hex: '#c8a060', wear: 0.25 }),
  bronze: F('metal', 'metal', 0.38, 0, { metal: 1, detail: 0.6, hex: '#b08050', wear: 0.3 }),
  chrome: F('metal', 'metal', 0.12, 0, { metal: 1, detail: 0.15, hex: '#d0d2d4', wear: 0.05 }),
  painted: F('paint', 'paint', 0.42, 0, { detail: 0.5, hex: '#b8b4aa', wear: 0.3 }),
  painted_matte: F('paint', 'paint', 0.65, 0, { detail: 0.6, hex: '#55583e', wear: 0.35 }),
  composite: F('carbon', 'hard', 0.38, 0, { detail: 0.5, hex: '#2a2c2e', wear: 0.15 }),
  plastic: F('rubber', 'hard', 0.4, 0, { detail: 0.3, hex: '#303030' }),
  rubber: F('rubber', 'hard', 0.7, 0, { detail: 0.6, hex: '#262626', wear: 0.2 }),
  horn: F('rubber', 'hard', 0.35, 0, { detail: 0.4, hex: '#3a2c22' }),
  wood: F('leather', 'hard', 0.6, 0, { detail: 0.5, hex: '#6a4a30' }),
  glass: F('rubber', 'hard', 0.06, 0, { metal: 0.6, detail: 0, hex: '#20262c', wear: 0 }),
  visor: F('rubber', 'hard', 0.08, 0, { metal: 1, detail: 0, hex: '#c8a050', wear: 0.05 }),
  chiffon: F('silk', 'silk', 0.6, 0.5, { detail: 0.3, hex: '#b8a8b0', wear: 0, sheer: 0.5 }),
  mesh: F('canvas', 'synth', 0.7, 0.2, { scale: 2, hex: '#2a2a2e', wear: 0, sheer: 0.6 }),
  lace: F('brocade', 'cloth', 0.8, 0.3, { hex: '#d8d2c4', wear: 0, sheer: 0.5 }),
  glow: F('rubber', 'glow', 0.4, 0, { detail: 0, glow: 4, hex: '#40c8ff', wear: 0 }),
};

// Natural hair colours (sRGB of the lit mass) and a few dyes.
export const HAIR_COLORS = {
  black: '#1c1917', espresso: '#2a1f19', darkbrown: '#3a2a20', brown: '#55392a', chestnut: '#6e4630',
  auburn: '#7a3a22', ginger: '#a85a2e', copper: '#9a4a2a', strawberry: '#b88058', darkblonde: '#8a6c4a',
  blonde: '#b89a6c', ash: '#a89c88', platinum: '#d8ccb0', grey: '#8e8c88', silver: '#b4b4b2', white: '#d6d4ce',
  red: '#a02818', gold: '#c8a040', blue: '#2a4a9a', pink: '#c05a8a', green: '#3a7a5a', violet: '#5a3a8a',
};
