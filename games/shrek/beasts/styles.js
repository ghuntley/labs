// Per-creature performance.
import { dragonStyle } from './dragon.js';

export const STYLES = {
  dragon: dragonStyle,
  donkey: {
    speeds: [2.4, 5], talk: 1.4, wagHz: 2.2,
    map: { roar: 'bray', punch: 'headbutt', punch2: 'kick', haymaker: 'buck' },
    fidgets: ['look_around', 'shake_ears', 'sniff', 'shake_off', 'yawn', 'scratch', 'stretch'],
  },
};
