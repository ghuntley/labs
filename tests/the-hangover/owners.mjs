// Who owns which paths, and how many megabytes of assets each may ship.
export const ACTS = ['friday', 'morning', 'afternoon', 'homecoming'];
export const BUDGET = { render: 24, people: 56, props: 28, play: 4, sound: 36, bake: 12, friday: 16, morning: 24, afternoon: 18, homecoming: 18 };
export const OWNERS = Object.keys(BUDGET);
export const pathsOf = o => [`games/the-hangover/js/${ACTS.includes(o) ? 'story/' : ''}${o}/`, `games/the-hangover/assets/${o}/`, `tests/the-hangover/${o}/`];
// Helpers that look after several areas at once.
export const TEAMS = { world: ['render'], props: ['props'], cast: ['people'], outbound: ['friday', 'morning'], homebound: ['afternoon', 'homecoming'], lead: ['play', 'sound', 'bake'] };
export const areasOf = o => TEAMS[o] || [o];
