// Per-creature performance.
import { dragonStyle } from './dragon.js';

// Donkey talks and grins with his whole mouthful of teeth.
const DONKEY_FACES = {
  smile: { smile: 1, upperUp: 0.12, lowerDown: 0 },
  grin: { smile: 0.9, upperUp: 1, lowerDown: 0.8, jawOpen: 0.1, stretch: 0.2, squint: 0.2, browUp: 0.5 },
  laugh: { upperUp: 1, lowerDown: 0.8, jawOpen: 0.55, blink: 0.2, squint: 0.6 },
  smirk: { upperUpL: 0.7, lowerDown: 0.3, smileL: 1.1 },
  smug: { upperUp: 0.3, smileR: 0.7 },
  sheepish: { upperUp: 0.9, lowerDown: 0.8, stretch: 0.4, jawOpen: 0.08 },
  angry: { upperUp: 0.7, lowerDown: 0.5, stretch: 0.3, frown: 0.8 },
  shout: { upperUp: 1, lowerDown: 0.8, jawOpen: 0.9 },
  fear: { upperUp: 0.7, lowerDown: 0.7, stretch: 0.5, frown: 0.7 },
  sad: { frown: 1.1, browIn: 1.1, chinUp: 0.8, blink: 0.3 },
  worried: { frown: 0.8, upperUp: 0.3, lowerDown: 0.4 },
  surprise: { jawOpen: 0.6, upperUp: 0.4, funnel: 0.5 },
  shock: { jawOpen: 1, upperUp: 0.5 },
  sly: { upperUpL: 0.5, lowerDown: 0.2 },
  determined: { upperUp: 0.4, lowerDown: 0.3, smile: 0.4, press: 0 },
  love: { upperUp: 0.3, smile: 1 },
  pain: { upperUp: 1, lowerDown: 1 },
  effort: { upperUp: 0.9, lowerDown: 0.9 },
  disgust: { upperUpL: 1, upperUpR: 0.6 },
};

const DONKEY_VISEMES = {
  A: { upperUp: 0.6, lowerDown: 0.5 }, E: { upperUp: 0.7, lowerDown: 0.6, stretch: 0.4 }, I: { upperUp: 0.7, lowerDown: 0.6, stretch: 0.4 },
  L: { upperUp: 0.5, lowerDown: 0.4 }, O: { upperUp: 0.3, lowerDown: 0.3, pucker: 0 }, U: { upperUp: 0.15, lowerDown: 0.1, funnel: 0 }, F: { upperUp: 0.5, roll: 0.3 },
};

export const STYLES = {
  dragon: dragonStyle,
  donkey: {
    speeds: [2.4, 5], talk: 1.4, wagHz: 2.2,
    def: () => ({ faces: DONKEY_FACES, visemes: DONKEY_VISEMES, rest: { smile: 0.4 } }),
    // carries his muzzle a little low
    pre(an, P) { P.hp -= 0.14 * (1 - an.talkW * 0.5); },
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
