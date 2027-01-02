// Standalone replays of set pieces, offered from the menu. Same shape as chapters.
export const places = {};
export const MODES = {
  joyride: { title: 'Joyride', blurb: 'Siren on, traffic everywhere. Thread the Strip without wrecking the cruiser.' },
  highroller: { title: 'High Roller', blurb: 'Count cards from $10,000 to $80,000 before the pit boss catches on. No favours.' },
  getaway: { title: 'Desert Dash', blurb: 'Outrun a black SUV down the interstate.' },
};
export const chapters = {
  joyride: () => import('./modes/joyride.js'),
  highroller: () => import('./modes/highroller.js'),
  getaway: () => import('./modes/getaway.js'),
};
