// Shrek, Fiona and Lord Farquaad, and the character runtime shared with beasts and folk.
import * as shared from './shared/index.js';
import { HEROES } from './cast.js';

export async function createCast(R, cast) {
  if (cast) cast.shared = shared;
  return shared.castModule(R, 'assets/heroes/', (c, o) => HEROES[c.id]?.(c.costume, o) || null);
}
