// Loaders for each set's view.
const V = {
  casino: () => import('./view/casino.js'),
  crash: () => import('./view/crash.js'),
  garden: () => import('./view/garden.js'),
  lakebed: () => import('./view/lakebed.js'),
  patio: () => import('./view/patio.js'),
  study: () => import('./view/study.js'),
};
export const VIEWS = name => V[name];
