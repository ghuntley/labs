// Loaders for each set's view.
const V = {
  apartment: () => import('./view/apartment.js'),
  impound: () => import('./view/impound.js'),
  mansion: () => import('./view/mansion.js'),
  outskirts: () => import('./view/outskirts.js'),
  pool: () => import('./view/pool.js'),
  roadside: () => import('./view/roadside.js'),
  station: () => import('./view/station.js'),
};
export const VIEWS = name => V[name];
