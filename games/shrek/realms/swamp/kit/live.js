// Names of models drawn at runtime by kit/live.view.js.
const names = ['k_sign', 'k_card', 'k_orb', 'k_rope', 'k_screen', 'k_ring', 'k_stars', 'k_beam'];
export const live = Object.fromEntries(names.map(n => [n, () => import('./live.view.js').then(m => m.make[n])]));
