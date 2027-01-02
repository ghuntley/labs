// Act registry. Stages load eagerly (pure data); chapters load on demand.
export const stages = {  };
export const models = {};
export const chapters = {
  'eavesdrop': () => import('./eavesdrop.js'),
  'red-carpet': () => import('./red-carpet.js'),
  'knights': () => import('./knights.js'),
  'tea': () => import('./tea.js'),
  'jailbreak': () => import('./jailbreak.js'),
  'mongo': () => import('./mongo.js'),
  'siege': () => import('./siege.js'),
  'showdown': () => import('./showdown.js'),
  'midnight': () => import('./midnight.js'),
  'fiesta': () => import('./fiesta.js'),
};
