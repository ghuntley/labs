// Act 3 registry. Sets load eagerly (pure data); chapters load on demand.
import alley from './sets/alley.js';
import drive from './sets/drive.js';
import tenement from './sets/tenement.js';
import oracle from './sets/oracle.js';
import stairs from './sets/stairs.js';
import eighth from './sets/eighth.js';
import walls from './sets/walls.js';
import streets from './sets/streets.js';
import tvshop from './sets/tvshop.js';

export const sets = Object.fromEntries([alley, drive, tenement, oracle, stairs, eighth, walls, streets, tvshop].map(s => [s.id, s]));
export const chapters = {
  'back-in': () => import('./back-in.js'),
  'oracle': () => import('./oracle.js'),
  'ambush': () => import('./ambush.js'),
  'walls': () => import('./walls.js'),
  'unplugged': () => import('./unplugged.js'),
};
const model = name => () => import('./view/models.js').then(m => m[name]);
export const models = { 'btr-cat': model('cat'), 'btr-sedan': model('sedan'), 'btr-kit': model('kit') };
