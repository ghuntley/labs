// sets load eagerly and must be pure data; chapters load on demand.
export const sets = {};
export const models = {};
export const chapters = {
  bridge: () => import('./bridge.js'),
  keep: () => import('./keep.js'),
  tower: () => import('./tower.js'),
  escape: () => import('./escape.js'),
  unmasked: () => import('./unmasked.js'),
  songbird: () => import('./songbird.js'),
  merrymen: () => import('./merrymen.js'),
  arrow: () => import('./arrow.js'),
  courtship: () => import('./courtship.js'),
};
