// Act registry. sets load eagerly (pure data); chapters load on demand.

export const sets = {  };
export const chapters = {
  'plan': () => import('./plan.js'),
  'lobby': () => import('./lobby.js'),
  'bullet-time': () => import('./bullet-time.js'),
  'helicopter': () => import('./helicopter.js'),
};
