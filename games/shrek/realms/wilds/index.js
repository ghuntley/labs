// sets load eagerly and must be pure data; chapters load on demand.
import { pack } from '../swamp/kit/build.js';
import props from './gen/props.js';
import crater from './sets/crater.js';
import keep from './sets/keep.js';
import lair from './sets/lair.js';
import meadow from './sets/meadow.js';
import passage from './sets/passage.js';
import slope from './sets/slope.js';
import tower from './sets/tower.js';
import woods from './sets/woods.js';

export const sets = {
  'wilds-crater': crater,
  'wilds-keep': keep,
  'wilds-lair': lair,
  'wilds-meadow': meadow,
  'wilds-passage': passage,
  'wilds-slope': slope,
  'wilds-tower': tower,
  'wilds-woods': woods,
};
export const models = pack('assets/wilds/props.glb', props.names.join(' '));
export const chapters = {
  bridge: () => import('./bridge.js'),
  keep: () => import('./keep.js'),
  tower: () => import('./tower.js'),
  escape: () => import('./escape.js'),
  unmasked: () => import('./unmasked.js'),
  songbird: () => import('./songbird.js'),
  merrymen: () => import('./merrymen.js'),
  arrow: () => import('./arrow.js'),
  courtship: () => import('./courtship.js'),
};
