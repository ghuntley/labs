// Loaders for each set's view.
const V = {
  casino: () => import('./view/casino.js'),
};
export const VIEWS = name => V[name];
