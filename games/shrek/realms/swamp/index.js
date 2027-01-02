// sets load eagerly and must be pure data; chapters load on demand.
import { pack } from './kit/build.js';
import props from './gen/props.js';
import book from './sets/book.js';
import cliff from './sets/cliff.js';
import fields from './sets/fields.js';
import home from './sets/home.js';
import hut from './sets/hut.js';
import village from './sets/village.js';
import woods from './sets/woods.js';

export const sets = {
  'swamp-book': book,
  'swamp-cliff': cliff,
  'swamp-fields': fields,
  'swamp-home': home,
  'swamp-hut': hut,
  'swamp-village': village,
  'swamp-woods': woods,
};
import { live } from './live.js';
export const models = { ...pack('assets/swamp/props.glb', props.names.join(' ')), ...live };
export const chapters = {
  storybook: () => import('./storybook.js'),
  mob: () => import('./mob.js'),
  bounty: () => import('./bounty.js'),
  tagalong: () => import('./tagalong.js'),
  squatters: () => import('./squatters.js'),
  onions: () => import('./onions.js'),
  stars: () => import('./stars.js'),
  alone: () => import('./alone.js'),
  apology: () => import('./apology.js'),
  everafter: () => import('./everafter.js'),
};
