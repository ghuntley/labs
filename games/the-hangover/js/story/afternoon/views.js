// Loaders for each set's view.
const V = {
  apartment: () => import('./view/apartment.js'),
};
export const VIEWS = name => V[name];
