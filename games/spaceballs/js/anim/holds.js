// How each held thing is carried, and how the hands meet it.
// Prop space: grip at the origin, +y out of the thumb side of the fist, +z through the knuckles.
//   kind: carry style. g2: where the other hand holds on, in prop space. len: rough size.
const H = (kind, o = {}) => ({ kind, ...o });
export const HOLDS = {
  blaster: H('pistol'), raygun: H('pistol'), hairdryer: H('pistol', { tool: 1 }), scanner: H('pistol', { tool: 1 }),
  rifle: H('rifle', { g2: [0, 0.03, 0.3] }), flamer: H('rifle', { g2: [0, 0.02, 0.32] }),
  saber: H('blade', { g2: [0, -0.09, 0] }), saberGold: H('blade', { g2: [0, -0.09, 0] }),
  mug: H('cup'), can: H('cup'), aircan: H('cup'), glass: H('cup'), jam: H('cup'), shaving: H('cup'), icecream: H('cup'), popcorn: H('cup'),
  mic: H('mic'), bullhorn: H('bullhorn'), phone: H('phone'), cigar: H('cigar'),
  binoculars: H('scope', { g2: [0.13, 0, 0] }), remote: H('remote'), clipboard: H('read'), book: H('read'), photo: H('show'), notepad: H('read'), map: H('read2', { g2: [0.4, 0, 0.02] }), clapper: H('show'),
  suitcase: H('hang'), lantern: H('hang'),
  parasol: H('parasol'), torch: H('torch'), bouquet: H('cup'), flowers: H('cup'),
  bone: H('small'), medallion: H('show'), ring: H('ring'), cookie: H('small'), minicomb: H('small'), keycard: H('show'), glove: H('small'), tissue: H('small'),
  comb: H('pole', { g2: [0, -0.4, 0] }), boom: H('boom', { g2: [0, -0.45, 0] }),
  doll: H('show'), doll2: H('show'), mirror: H('mirror'),
  cane: H('cane'), hat: H('hat'), mallet: H('tool'), spoon: H('tool'), tray: H('tray'), pizza: H('tray'), ladle: H('tool'), wrench: H('tool'),
};
export const holdOf = id => (id ? HOLDS[id] || HOLDS.bone : null);
export const isGun = id => { const k = HOLDS[id]?.kind; return k === 'pistol' || k === 'rifle'; };
export const isBlade = id => HOLDS[id]?.kind === 'blade';
