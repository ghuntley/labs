// sets load eagerly and must be pure data; chapters load on demand.
export const sets = {};
export const models = {};
export const chapters = {
  storybook: () => import('./storybook.js'),
  mob: () => import('./mob.js'),
  bounty: () => import('./bounty.js'),
  tagalong: () => import('./tagalong.js'),
  squatters: () => import('./squatters.js'),
  onions: () => import('./onions.js'),
  stars: () => import('./stars.js'),
  alone: () => import('./alone.js'),
  apology: () => import('./apology.js'),
  everafter: () => import('./everafter.js'),
};
