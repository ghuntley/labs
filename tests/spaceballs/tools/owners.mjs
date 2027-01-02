// Which paths belong to each module, and its asset budget in MB.
const G = 'games/spaceballs/', T = 'tests/spaceballs/';
const mod = (m, mb) => ({ mb, paths: [`${G}js/${m}/`, `${G}assets/${m}/`, `${T}${m}/`] });
const act = (m, mb) => ({ mb, paths: [`${G}js/acts/${m}/`, `${G}assets/${m}/`, `${T}${m}/`, `${T}script/${m}/`] });
export const OWNERS = { gfx: mod('gfx', 10), fx: mod('fx', 4), cast: mod('cast', 18), anim: mod('anim', 5), fleet: mod('fleet', 8), sets: mod('sets', 10), play: mod('play', 2), audio: mod('audio', 14),
  runaway: act('runaway', 5), vega: act('vega', 6), city: act('city', 6), maid: act('maid', 8) };
