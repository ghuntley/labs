// Names of models drawn at runtime by kit/live.view.js and kit/things.view.js.
const names = ['k_sign', 'k_card', 'k_orb', 'k_rope', 'k_screen', 'k_ring', 'k_stars', 'k_beam', 'k_cloth'];
const things = ['k_stream', 'k_vessel', 'k_food', 'k_pan', 'k_paint', 'k_onion', 'k_flower', 'k_flame', 'k_warn', 'k_note', 'k_heart', 'k_balloon', 'k_rock', 'k_mushrooms', 'k_flowers', 'k_berries', 'k_grub', 'k_bugs', 'k_dust', 'k_shape', 'k_plant', 'k_wheel'];
export const live = Object.fromEntries([
  ...names.map(n => [n, () => import('./live.view.js').then(m => m.make[n])]),
  ...things.map(n => [n, () => import('./things.view.js').then(m => m.things[n])]),
]);
