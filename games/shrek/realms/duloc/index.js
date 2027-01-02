// sets load eagerly and must be pure data; chapters load on demand.
export const sets = {};
export const models = {};
export const chapters = {
  gingerbread: () => import('./gingerbread.js'),
  duloc: () => import('./duloc.js'),
  tournament: () => import('./tournament.js'),
  supper: () => import('./supper.js'),
  secret: () => import('./secret.js'),
  sunrise: () => import('./sunrise.js'),
  objection: () => import('./objection.js'),
  trueform: () => import('./trueform.js'),
};
