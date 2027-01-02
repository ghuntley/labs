// Which paths belong to each module, and its asset budget in MB.
const G = 'games/spaceballs/', T = 'tests/spaceballs/';
const mod = (m, mb) => ({ mb, paths: [`${G}js/${m}/`, `${G}assets/${m}/`, `${T}${m}/`] });
const act = (m, mb) => ({ mb, paths: [`${G}js/acts/${m}/`, `${G}assets/${m}/`, `${T}${m}/`, `${T}script/${m}/`] });
export const OWNERS = { gfx: mod('gfx', 18), fx: mod('fx', 5), cast: mod('cast', 34), anim: mod('anim', 5), fleet: mod('fleet', 9), sets: mod('sets', 10), play: mod('play', 3), audio: mod('audio', 12),
  stage: mod('stage', 12),
  runaway: act('runaway', 1), vega: act('vega', 1), city: act('city', 1), maid: act('maid', 1) };
// The whole game, voices included.
export const TOTAL_MB = 130;
