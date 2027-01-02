// Lost snapshots hidden through both acts. Images are rendered in-engine by tests/the-hangover/afternoon/photos.mjs.
export const PHOTOS = {
  veil: ['afternoon', 'Veil of the ball', 'Doug models the bride’s veil outside the chapel.'],
  mugshot: ['afternoon', 'Practice mugshots', 'The four pose for pretend booking photos hours before the real thing.'],
  loafers: ['afternoon', 'Big shoes to fill', 'Alan tries on a stranger’s tiny loafers.'],
  champfan: ['afternoon', 'Title fight', 'Phil shadowboxes a poster of the Champ.'],
  kitty: ['afternoon', 'Room service for one', 'Stu presents a steak to the bathroom door.'],
  splash: ['afternoon', 'Fountain formal', 'Alan floats in a stranger’s fountain, fully dressed.'],
  dice: ['homecoming', 'Blow for luck', 'A flamboyant stranger blows on Alan’s dice.'],
  bags: ['homecoming', 'Twins', 'Two identical satchels side by side on a craps rail.'],
  tower: ['homecoming', 'Chip tower', 'Doug balances a stack of chips on his head.'],
  twodougs: ['homecoming', 'Doug meets Doug', 'Two men named Doug shake hands at the Bellavista.'],
  mattress: ['homecoming', 'Moving day', 'Three friends wrestle a mattress toward the stairs.'],
  joyride: ['homecoming', 'Top down', 'Four friends howl at the moon from the convertible.'],
  conga: ['homecoming', 'Conga for four', 'A four-man conga line crosses the casino floor.'],
  toast: ['homecoming', 'One more toast', 'The wolf pack raises a final glass.'],
};
export const photo = id => { const [act, title, text] = PHOTOS[id]; return { id, title, text, art: `assets/${act}/photos/${id}.webp` }; };
