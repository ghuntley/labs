// Per-creature performance.
import { dragonStyle } from './dragon.js';

export const STYLES = {
  dragon: dragonStyle,
  donkey: {
    speeds: [2.4, 5], talk: 1.4, wagHz: 2.2,
    map: { roar: 'bray', punch: 'headbutt', punch2: 'kick', haymaker: 'buck' },
    fidgets: ['look_around', 'shake_ears', 'sniff', 'shake_off', 'yawn', 'scratch', 'stretch'],
  },
  horse: {
    speeds: [1.9, 3.6], talk: 0.6, wagHz: 1.2, amp: 0.7, jaw: 0.6, breathHz: 0.28, maxHz: 3,
    gaits: {
      walk: { ph: [0.25, 0.75, 0, 0.5], duty: 0.62, stride: 1.3, lift: 0.12, bob: 0.015, rock: 0.015, nod: 0.1, sway: 0.02, curl: 0.8 },
      gallop: { ph: [0.55, 0.68, 0, 0.12], duty: 0.36, stride: 3.4, lift: 0.3, bob: 0.06, rock: 0.1, nod: 0.18, sway: 0.01, curl: 1.0, flex: 0.08 },
    },
    map: { roar: 'rear', punch: 'headbutt', punch2: 'kick', haymaker: 'buck', cheer: 'proud', dance: 'proud', dance2: 'proud', dance3: 'proud', sit: 'idle', sit_ground: 'idle', beg: 'idle' },
    fidgets: ['look_around', 'shake_ears', 'shake_head', 'nod', 'stomp_once', 'sniff'],
  },
};
