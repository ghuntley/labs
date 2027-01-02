// sets load eagerly and must be pure data; chapters load on demand.
import { pack } from '../swamp/kit/build.js';
import props from './gen/props.js';
import arena from './sets/arena.js';
import church from './sets/church.js';
import dungeon from './sets/dungeon.js';
import mill from './sets/mill.js';
import millin from './sets/millin.js';
import palace from './sets/palace.js';
import sky from './sets/sky.js';
import town from './sets/town.js';

export const sets = {
  'duloc-arena': arena,
  'duloc-church': church,
  'duloc-dungeon': dungeon,
  'duloc-mill': mill,
  'duloc-millin': millin,
  'duloc-palace': palace,
  'duloc-sky': sky,
  'duloc-town': town,
};
export const models = pack('assets/duloc/props.glb', props.names.join(' '));
export const chapters = {
  gingerbread: () => import('./gingerbread.js'),
  duloc: () => import('./duloc.js'),
  tournament: () => import('./tournament.js'),
  supper: () => import('./supper.js'),
  secret: () => import('./secret.js'),
  sunrise: () => import('./sunrise.js'),
  objection: () => import('./objection.js'),
  trueform: () => import('./trueform.js'),
};
