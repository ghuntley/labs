// Who owns which paths, and how many megabytes of assets each may ship.
export const ACTS = ['friday', 'morning', 'afternoon', 'homecoming'];
export const BUDGET = { render: 14, people: 20, props: 14, play: 3, sound: 30, friday: 12, morning: 14, afternoon: 13, homecoming: 13 };
export const OWNERS = Object.keys(BUDGET);
export const pathsOf = o => [`games/the-hangover/js/${ACTS.includes(o) ? 'story/' : ''}${o}/`, `games/the-hangover/assets/${o}/`, `tests/the-hangover/${o}/`];
// Helpers that look after several areas at once.
export const TEAMS = { world: ['render', 'props'], cast: ['people'], outbound: ['friday', 'morning'], homebound: ['afternoon', 'homecoming'], lead: ['play', 'sound'] };
export const areasOf = o => TEAMS[o] || [o];
