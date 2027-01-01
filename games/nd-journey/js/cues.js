// Which sound answers which event. Shared by live play and offline capture.
import { penta } from './synth.js';

// Returns [name, vol, rate, variant?] or null.
export function cueFor(e, mine) {
  const v = mine ? 1 : 0.3;
  switch (e.type) {
    case 'inhale': return mine ? [['inhale', 0.8, 1]] : null;
    case 'sweet': return mine ? [['sweet', 0.7, 1]] : null;
    case 'exhale':
      if (e.grade === 'cough') return [['cough', 0.9 * v, 1]];
      return e.grade === 'clean' && mine ? [['exhale', 0.8, 1], ['clean', 0.7, 1]] : [['exhale', (0.45 + e.power * 0.4) * v, 1.15 - e.power * 0.2]];
    case 'shift': return [['shift', 0.6 * v, 2 ** (penta((e.axis - 2) % 8) / 12) * (e.n > 1 ? 0.94 : 1), (e.dir > 0 ? 0 : 2) + (e.axis % 2)]];
    case 'land': return mine ? [['land', 0.6, 1]] : null;
    case 'refuse': return mine ? [['refuse', 0.6, 1]] : null;
    case 'focus': return mine && !e.auto ? [['focus', 0.6, 2 ** (penta((e.axis - 2) % 8) / 12)]] : null;
    case 'snack': return mine ? [['snack', 0.55, 2 ** (penta(e.combo - 1) / 12)]] : null;
    case 'regain': return mine ? [['snack', 0.4, 1.5]] : null;
    case 'donut': return mine ? [['donut', 0.8, 1]] : null;
    case 'bonk': return [['bonk', 0.85 * v, 1]];
    case 'shove': return mine ? [['shove', 0.6, 1]] : null;
    case 'fading': return mine ? [['fading', 0.5, 1]] : null;
    case 'sober': return mine ? [['sober', 0.5, 1]] : null;
    case 'contact': return mine ? [['contact', 0.7, 1]] : null;
    case 'arrive': return [['arrive', mine ? 0.9 : 0.25, 1]];
  }
  return null;
}
export const DUCK = { arrive: 1, clean: 0.6, donut: 0.6, bonk: 0.5, hotbox: 1 };
