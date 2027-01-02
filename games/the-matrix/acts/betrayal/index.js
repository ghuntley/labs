// Act registry. sets load eagerly (pure data); chapters load on demand.

export const sets = {  };
export const chapters = {
  'back-in': () => import('./back-in.js'),
  'oracle': () => import('./oracle.js'),
  'ambush': () => import('./ambush.js'),
  'walls': () => import('./walls.js'),
  'unplugged': () => import('./unplugged.js'),
};
