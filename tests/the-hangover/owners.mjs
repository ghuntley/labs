// Who owns which paths, and how many megabytes of assets each may ship.
export const ACTS = ['friday', 'morning', 'afternoon', 'homecoming'];
export const BUDGET = { render: 16, people: 34, props: 18, play: 4, sound: 28, bake: 10, friday: 10, morning: 14, afternoon: 11, homecoming: 11 };
export const OWNERS = Object.keys(BUDGET);
export const pathsOf = o => [`games/the-hangover/js/${ACTS.includes(o) ? 'story/' : ''}${o}/`, `games/the-hangover/assets/${o}/`, `tests/the-hangover/${o}/`];
// Helpers that look after several areas at once.
export const TEAMS = { world: ['render', 'props'], cast: ['people'], outbound: ['friday', 'morning'], homebound: ['afternoon', 'homecoming'], lead: ['play', 'sound', 'bake'] };
export const areasOf = o => TEAMS[o] || [o];
