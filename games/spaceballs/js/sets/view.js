// Views of the shared sets. Each is async (B, def) => ({ update?(dt, g), hooks?, props?, dispose?() }) or nothing.
// Each set's view loads on demand.
const lazy = f => async (B, def) => (await f()).default(B, def);
const booth = lazy(() => import('./booths.js'));

export const sets = {
  space: lazy(() => import('./space.js')),
  bridge: lazy(() => import('./bridge.js')),
  rv: lazy(() => import('./rv.js')),
  car: lazy(() => import('./car.js')),
  office: lazy(() => import('./office.js')),
  control: lazy(() => import('./control.js')),
  chapel: lazy(() => import('./chapel.js')),
  grounds: lazy(() => import('./grounds.js')),
  desert: lazy(() => import('./desert.js')),
  throne: lazy(() => import('./throne.js')),
  lair: booth,
  news: booth,
  royal: booth,
  comms: booth,
};
